-- Fixes from the audit, and the new order flow:
-- the shop has no time limit to accept, and may reject only food that has sold out.

alter table public.profiles add column is_blocked boolean not null default false;
-- Paid with Razorpay test keys, so no real money moved.
alter table public.orders add column is_test boolean not null default false;
update public.orders o set is_test = true from private.razorpay_orders ro join private.razorpay_keys k on k.id = ro.key_row
  where ro.order_id = o.id and k.key_id like 'rzp_test_%';

-- ---------------------------------------------------------------- people

-- Being added as staff never changes the name or phone of someone who already has an account.
create or replace function private.sync_profile(p_user uuid, p_email text, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  inv public.staff_invites;
  e text := lower(p_email);
  student boolean := private.is_student_email(e);
  r public.user_role;
begin
  select * into inv from public.staff_invites where email = e;
  r := case when inv.email is not null then inv.role when student then 'USER' else 'GUEST' end;
  insert into public.profiles (id, email, full_name, phone, role, vendor_id)
  values (p_user, e, coalesce(case when not student then nullif(inv.full_name, '') end, left(p_name, 60), ''),
          case when not student then inv.phone end, r, inv.vendor_id)
  on conflict (id) do update set email = excluded.email, role = excluded.role, vendor_id = excluded.vendor_id;
end $$;

create or replace function public.add_staff(p_email text, p_role public.user_role, p_vendor uuid, p_name text, p_phone text)
returns void language plpgsql security definer set search_path = '' as $$
declare e text := lower(trim(p_email));
begin
  if not (private.is_admin() or (p_role = 'RIDER' and private.owns_vendor(p_vendor))) then
    raise exception 'You are not allowed to add this person.';
  end if;
  if e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Enter a full email address.'; end if;
  if p_role in ('RIDER') and coalesce(p_phone, '') = '' then
    raise exception 'A rider needs a phone number.';
  end if;
  if exists (select 1 from public.staff_invites where email = e) then
    raise exception 'This email already has a staff role. Remove it there first.';
  end if;
  insert into public.staff_invites (email, role, vendor_id, full_name, phone)
  values (e, p_role, case when p_role = 'ADMIN' then null else p_vendor end,
          left(trim(coalesce(p_name, '')), 60), nullif(trim(p_phone), ''));
end $$;

-- A shop sees which of its riders have signed in, but not their own profile details.
drop policy read_profiles on public.profiles;
create policy read_profiles on public.profiles for select to authenticated using (id = (select auth.uid()) or private.is_admin());
create function public.shop_riders(p_vendor uuid) returns table (id uuid, email text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.owns_vendor(p_vendor) then raise exception 'Not your restaurant.'; end if;
  return query select p.id, p.email from public.profiles p where p.role = 'RIDER' and p.vendor_id = p_vendor;
end $$;

-- Orders show the rider name and phone that the shop entered.
create or replace function public.assign_rider(p_order uuid, p_rider uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.orders; r public.profiles; inv public.staff_invites;
begin
  select * into o from public.orders where id = p_order for update;
  if not found or not private.owns_vendor(o.vendor_id) then raise exception 'Order not found.'; end if;
  if o.status not in ('ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY') then
    raise exception 'Accept the order before choosing a rider.';
  end if;
  select * into r from public.profiles where id = p_rider and (
    (role = 'RIDER' and vendor_id = o.vendor_id)
    or (role = 'ADMIN' and id = auth.uid()));
  if not found then raise exception 'This rider does not work for this restaurant.'; end if;
  if r.role = 'RIDER' then select * into inv from public.staff_invites where email = r.email; end if;
  update public.orders set rider_id = r.id, rider_name = coalesce(nullif(inv.full_name, ''), r.full_name),
    rider_phone = coalesce(inv.phone, r.phone) where id = o.id;
end $$;

create function public.admin_set_blocked(p_user uuid, p_blocked boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Admins only.'; end if;
  update public.profiles set is_blocked = p_blocked where id = p_user;
  if not found then raise exception 'Person not found.'; end if;
end $$;

-- ---------------------------------------------------------------- ordering

-- p_expected is the total the student saw, so nobody is charged a price they weren't shown.
drop function public.place_order(uuid, jsonb, public.pay_method, int, text, double precision, double precision, text, uuid);
create function public.place_order(
  p_vendor uuid, p_items jsonb, p_method public.pay_method, p_location int,
  p_detail text, p_lat double precision, p_lng double precision, p_note text, p_key uuid,
  p_expected int default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles; v public.vendors; loc public.campus_locations; cfg public.app_settings;
  oid uuid; sub bigint; n int; wanted int;
begin
  -- Locking the profile makes a double tap wait for the first tap to finish.
  select * into me from public.profiles where id = auth.uid() for update;
  if not found then raise exception 'Please sign in first.'; end if;

  select id into oid from public.orders where user_id = me.id and idempotency_key = p_key;
  if found then return oid; end if;

  if not private.is_student_email(me.email) then
    raise exception 'Only BITS Pilani student emails can order.';
  end if;
  if me.phone is null then raise exception 'Add your phone number before ordering.'; end if;

  if me.is_blocked then raise exception 'This account can''t place orders. Please contact the admin.'; end if;
  -- Orders that reach a shop and are then cancelled waste its time.
  if (select count(*) from public.orders where user_id = me.id and end_reason = 'Cancelled by student'
        and placed_at > now() - interval '1 hour') >= 3 then
    raise exception 'You cancelled 3 orders in the last hour. Please wait a while before ordering again.';
  end if;
  if (select count(*) from public.orders where user_id = me.id and created_at > now() - interval '1 hour') >= 10 then
    raise exception 'That is a lot of orders in one hour. Please wait a while.';
  end if;
  if p_method = 'UPI' and (select count(*) from public.orders where user_id = me.id and payment_status = 'NOT_RECEIVED'
        and created_at > now() - interval '7 days') >= 3 then
    raise exception 'Shops could not find 3 of your recent UPI payments. Please choose another way to pay.';
  end if;

  select * into cfg from public.app_settings;
  if (select count(*) from public.orders where user_id = me.id
        and status in ('AWAITING_PAYMENT', 'PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY')) >= cfg.max_active_orders then
    raise exception 'You already have % orders running. Wait for one to finish.', cfg.max_active_orders;
  end if;
  if p_method = 'CASH' and (select count(*) from public.orders where user_id = me.id and payment_method = 'CASH'
        and status in ('PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY')) >= cfg.max_active_cash_orders then
    raise exception 'You already have % cash orders running. Pay by UPI or wait for one to arrive.', cfg.max_active_cash_orders;
  end if;

  select * into v from public.vendors where id = p_vendor and is_active;
  if not found then raise exception 'This restaurant is not available.'; end if;
  if not v.is_open or v.paused_until > now() then
    raise exception '% is not taking orders right now.', v.name;
  end if;
  if (p_method = 'CASH' and not v.allow_cash) or (p_method = 'UPI' and not v.allow_upi)
     or (p_method = 'RAZORPAY' and v.razorpay_mode is null) then
    raise exception '% does not accept this payment method.', v.name;
  end if;
  if p_method = 'UPI' and not exists (select 1 from public.vendor_payment
       where vendor_id = v.id and (upi_id is not null or qr_path is not null)) then
    raise exception '% has not set up UPI yet. Please choose cash.', v.name;
  end if;

  select * into loc from public.campus_locations where id = p_location and is_active;
  if not found then raise exception 'Choose where to deliver.'; end if;
  if length(trim(coalesce(p_detail, ''))) not between 1 and 120 then
    raise exception 'Add your room number or a landmark.';
  end if;
  -- About 1 km: enough to fix the pin, not enough to send a rider elsewhere.
  if p_lat is null or p_lng is null or abs(p_lat - loc.lat) > 0.01 or abs(p_lng - loc.lng) > 0.01 then
    raise exception 'The map pin is too far from %.', loc.name;
  end if;

  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 40 then
    raise exception 'Your cart is empty.';
  end if;
  select count(*), count(distinct i.id) into wanted, n from jsonb_to_recordset(p_items) as i(id uuid, qty int);
  if wanted <> n then raise exception 'The cart lists an item twice.'; end if;
  if exists (select 1 from jsonb_to_recordset(p_items) as i(id uuid, qty int)
             where i.qty is null or i.qty not between 1 and 20) then
    raise exception 'You can order 1 to 20 of each item.';
  end if;
  select count(*), sum(m.price_paise::bigint * i.qty) into n, sub
    from jsonb_to_recordset(p_items) as i(id uuid, qty int)
    join public.menu_items m on m.id = i.id
   where m.vendor_id = v.id and m.is_available and not m.is_deleted;
  if n <> wanted then raise exception 'Something in your cart just sold out. Please check the menu again.'; end if;
  if sub < v.min_order_paise then
    raise exception 'The minimum order here is ₹%.', trim_scale(v.min_order_paise / 100.0);
  end if;
  if p_expected is distinct from sub + v.delivery_fee_paise and p_expected is not null then
    raise exception 'The price has changed. The new total is ₹%. Please check it and order again.',
      trim_scale((sub + v.delivery_fee_paise) / 100.0);
  end if;
  if sub > 2000000 then raise exception 'This order is too large to place online.'; end if;

  insert into public.orders (user_id, vendor_id, status, payment_method, vendor_name, vendor_phone,
    customer_name, customer_phone, drop_name, drop_detail, drop_lat, drop_lng, note,
    subtotal_paise, delivery_fee_paise, total_paise, idempotency_key, pay_by, placed_at, is_test)
  values (me.id, v.id, case when p_method <> 'CASH' then 'AWAITING_PAYMENT' else 'PLACED' end::public.order_status,
    p_method, v.name, v.phone, me.full_name, me.phone, loc.name, trim(p_detail), p_lat, p_lng,
    left(trim(coalesce(p_note, '')), 200), sub, v.delivery_fee_paise, sub + v.delivery_fee_paise, p_key,
    case when p_method <> 'CASH' then now() + interval '15 minutes' end,
    case when p_method = 'CASH' then now() end,
    p_method = 'RAZORPAY' and v.razorpay_mode = 'test')
  returning id into oid;

  insert into public.order_items (order_id, menu_item_id, item_name_snapshot, unit_price_paise, quantity, is_veg)
  select oid, m.id, m.name, m.price_paise, i.qty, m.is_veg
    from jsonb_to_recordset(p_items) as i(id uuid, qty int) join public.menu_items m on m.id = i.id;
  insert into public.order_secrets (order_id, pin) values (oid, private.new_pin());
  return oid;
end $$;

-- Why an unpaid order shouldn't be paid any more, or null if it can be.
create function private.payment_block(o public.orders) returns text
language plpgsql stable security definer set search_path = '' as $$
declare gone text;
begin
  if not exists (select 1 from public.vendors v where v.id = o.vendor_id and v.is_active and v.is_open
                 and (v.paused_until is null or v.paused_until <= now())) then
    return o.vendor_name || ' has stopped taking orders for now.';
  end if;
  select string_agg(i.item_name_snapshot, ', ') into gone from public.order_items i
    join public.menu_items m on m.id = i.menu_item_id
   where i.order_id = o.id and (m.is_deleted or not m.is_available);
  return gone || ' just sold out.';
end $$;

create function public.why_not_pay(p_order uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
declare o public.orders;
begin
  select * into o from public.orders where id = p_order and user_id = auth.uid();
  if not found then raise exception 'Order not found.'; end if;
  return private.payment_block(o);
end $$;

create or replace function public.submit_upi_ref(p_order uuid, p_ref text) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.orders; r text := regexp_replace(coalesce(p_ref, ''), '\s', '', 'g');
begin
  if r !~ '^[0-9]{12}$' then
    raise exception 'The UPI reference is a 12-digit number. Look for "UTR" or "UPI Ref No" in your UPI app.';
  end if;
  select * into o from public.orders where id = p_order and user_id = auth.uid() for update;
  if not found then raise exception 'Order not found.'; end if;
  if o.payment_method = 'UPI' and o.status = 'AWAITING_PAYMENT' and o.pay_by > now() then
    update public.orders set upi_ref = r, payment_status = 'CLAIMED', status = 'PLACED',
      placed_at = now() where id = o.id;
  elsif o.status in ('AWAITING_PAYMENT', 'EXPIRED', 'CANCELLED') and o.payment_method = 'UPI'
        and o.payment_status = 'UNPAID' and o.created_at > now() - interval '1 day' then
    -- Paid too late: keep the claim so the shop can check it and send it back.
    update public.orders set upi_ref = r, payment_status = 'CLAIMED', refund_status = 'DUE',
      status = case when status = 'AWAITING_PAYMENT' then 'EXPIRED' else status end,
      end_reason = coalesce(end_reason, 'Payment came in too late'), ended_at = coalesce(ended_at, now())
      where id = o.id;
  else
    raise exception 'This order is not waiting for payment.';
  end if;
exception when unique_violation then
  raise exception 'This UPI reference was already used for another order.';
end $$;

create or replace function public.razorpay_start(p_order uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare o public.orders; k private.razorpay_keys; ro private.razorpay_orders; r jsonb; why text;
begin
  select * into o from public.orders where id = p_order and user_id = auth.uid() for update;
  if not found or o.payment_method <> 'RAZORPAY' then raise exception 'Order not found.'; end if;
  if o.status <> 'AWAITING_PAYMENT' or o.pay_by <= now() then raise exception 'This order is not waiting for payment.'; end if;
  why := private.payment_block(o);
  if why is not null then raise exception '%', why; end if;
  select * into ro from private.razorpay_orders where order_id = o.id;
  if not found then
    select * into k from private.razorpay_keys where vendor_id = o.vendor_id order by created_at desc limit 1;
    r := private.razorpay_ask(k.id, 'POST', '/orders',
      jsonb_build_object('amount', o.total_paise, 'currency', 'INR', 'receipt', o.order_code || '-' || left(gen_random_uuid()::text, 8)));
    if (r ->> 'status')::int is distinct from 200 or r -> 'body' ->> 'id' is null then
      raise exception 'Could not reach Razorpay. Try again in a minute.';
    end if;
    insert into private.razorpay_orders (order_id, key_row, razorpay_order_id)
      values (o.id, k.id, r -> 'body' ->> 'id') returning * into ro;
  end if;
  select * into k from private.razorpay_keys where id = ro.key_row;
  update public.orders set is_test = k.key_id like 'rzp_test_%' where id = o.id;
  return jsonb_build_object('key_id', k.key_id, 'razorpay_order_id', ro.razorpay_order_id, 'amount', o.total_paise);
end $$;

create or replace function private.razorpay_settle(p_order uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare o public.orders; ro private.razorpay_orders; r jsonb; pay jsonb;
begin
  select * into ro from private.razorpay_orders where order_id = p_order;
  if not found then return false; end if;
  select * into o from public.orders where id = p_order;
  if o.payment_status = 'CONFIRMED' then return true; end if;
  r := private.razorpay_ask(ro.key_row, 'GET', '/orders/' || ro.razorpay_order_id || '/payments');
  update private.razorpay_orders set checked_at = clock_timestamp() where order_id = p_order;
  if (r ->> 'status')::int is distinct from 200 then return false; end if;
  select p into pay from jsonb_array_elements(coalesce(r -> 'body' -> 'items', '[]'::jsonb)) p
   where p ->> 'status' in ('captured', 'authorized') and (p ->> 'amount')::bigint = o.total_paise and p ->> 'currency' = 'INR'
   order by p ->> 'status' = 'captured' desc limit 1;
  if pay is null then return false; end if;
  if pay ->> 'status' = 'authorized' then
    r := private.razorpay_ask(ro.key_row, 'POST', '/payments/' || (pay ->> 'id') || '/capture',
      jsonb_build_object('amount', o.total_paise, 'currency', 'INR'));
    if (r ->> 'status')::int is distinct from 200 or r -> 'body' ->> 'status' is distinct from 'captured' then return false; end if;
  end if;
  update public.orders set payment_status = 'CONFIRMED', razorpay_payment_id = pay ->> 'id',
      status = 'PLACED', placed_at = now()
    where id = p_order and payment_status = 'UNPAID' and status = 'AWAITING_PAYMENT';
  if not found then
    -- Paid after the order had already ended, so the money goes back.
    update public.orders set payment_status = 'CONFIRMED', razorpay_payment_id = pay ->> 'id', refund_status = 'DUE'
      where id = p_order and payment_status = 'UNPAID' and status in ('EXPIRED', 'CANCELLED');
  end if;
  return true;
end $$;

-- Accept, cook, send out, or end an order. "REJECTED" here is only for UPI money that never came;
-- sold-out food goes through reject_sold_out.
create or replace function public.owner_set_status(p_order uuid, p_to public.order_status, p_reason text default null, p_paid boolean default null)
returns void language plpgsql security definer set search_path = '' as $$
declare o public.orders;
begin
  select * into o from public.orders where id = p_order for update;
  if not found or not private.owns_vendor(o.vendor_id) then raise exception 'Order not found.'; end if;

  if o.status = 'PLACED' and p_to = 'ACCEPTED' then
    if o.payment_method = 'UPI' and p_paid is distinct from true then
      raise exception 'Check that the money has reached your UPI app first.';
    end if;
    update public.orders set status = 'ACCEPTED', accepted_at = now(),
      payment_status = case when payment_method = 'UPI' then 'CONFIRMED' else payment_status end::public.pay_status
      where id = o.id;
  elsif o.status = 'PLACED' and p_to = 'REJECTED' then
    if o.payment_status <> 'CLAIMED' or p_paid is distinct from false then
      raise exception 'You can reject an order only if something in it is sold out.';
    end if;
    update public.orders set status = 'REJECTED', ended_at = now(), end_reason = 'Payment not received',
      payment_status = 'NOT_RECEIVED' where id = o.id;
  elsif o.status in ('ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY') and p_to = 'CANCELLED' then
    if length(trim(coalesce(p_reason, ''))) < 3 then raise exception 'Give a reason so the student knows.'; end if;
    update public.orders set status = 'CANCELLED', ended_at = now(), end_reason = left(trim(p_reason), 200),
      refund_status = case when o.payment_status = 'CONFIRMED' then 'DUE' else 'NONE' end::public.refund_state
      where id = o.id;
  elsif o.status = 'ACCEPTED' and p_to = 'PREPARING' then
    update public.orders set status = 'PREPARING' where id = o.id;
  elsif o.status = 'PREPARING' and p_to = 'OUT_FOR_DELIVERY' then
    if o.rider_id is null then raise exception 'Choose a rider first.'; end if;
    update public.orders set status = 'OUT_FOR_DELIVERY', out_at = now() where id = o.id;
  else
    raise exception 'This order can''t move from % to %.', o.status, p_to;
  end if;
end $$;

-- Rejects the order and marks those items sold out on the menu, so nobody else orders them.
create function public.reject_sold_out(p_order uuid, p_items uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.orders; names text;
begin
  select * into o from public.orders where id = p_order for update;
  if not found or not private.owns_vendor(o.vendor_id) then raise exception 'Order not found.'; end if;
  if o.status <> 'PLACED' then raise exception 'This order has already been answered.'; end if;
  select string_agg(item_name_snapshot, ', ') into names from public.order_items
   where order_id = o.id and menu_item_id = any(p_items);
  if names is null then raise exception 'Choose what is sold out.'; end if;
  update public.menu_items set is_available = false where vendor_id = o.vendor_id
    and id in (select menu_item_id from public.order_items where order_id = o.id and menu_item_id = any(p_items));
  update public.orders set status = 'REJECTED', ended_at = now(), end_reason = left('Sold out: ' || names, 200),
    refund_status = case when o.payment_status in ('CLAIMED', 'CONFIRMED') then 'DUE' else 'NONE' end::public.refund_state
    where id = o.id;
end $$;

-- For a typed UPI reference whose money never reached the shop.
create function public.dismiss_refund(p_order uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.orders set refund_status = 'NONE', payment_status = 'NOT_RECEIVED'
   where id = p_order and refund_status = 'DUE' and payment_status = 'CLAIMED' and private.owns_vendor(vendor_id);
  if not found then raise exception 'This payment was already confirmed, so it has to be refunded.'; end if;
end $$;

-- Uses the server's clock, so a wrong clock on the shop's phone doesn't matter.
create function public.pause_shop(p_vendor uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.owns_vendor(p_vendor) then raise exception 'Not your restaurant.'; end if;
  update public.vendors set paused_until = now() + interval '15 minutes' where id = p_vendor;
end $$;

-- Only unpaid orders time out now.
create or replace function private.expire_orders() returns void
language sql security definer set search_path = '' as $$
  update public.orders set status = 'EXPIRED', ended_at = now(), end_reason = 'Payment was not completed'
  where status = 'AWAITING_PAYMENT' and pay_by <= now();
$$;

create or replace function public.admin_day_totals(p_day date)
returns table (vendor_id uuid, vendor_name text, delivered bigint, upi_paise bigint, cash_paise bigint, refunds_due bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Admins only.'; end if;
  return query
    select v.id, v.name,
      count(o.id) filter (where o.status = 'DELIVERED' and (o.delivered_at at time zone 'Asia/Kolkata')::date = p_day),
      coalesce(sum(o.total_paise) filter (where o.status = 'DELIVERED' and o.payment_method <> 'CASH' and not o.is_test and (o.delivered_at at time zone 'Asia/Kolkata')::date = p_day), 0)::bigint,
      coalesce(sum(o.total_paise) filter (where o.status = 'DELIVERED' and o.payment_method = 'CASH' and (o.delivered_at at time zone 'Asia/Kolkata')::date = p_day), 0)::bigint,
      count(o.id) filter (where o.refund_status = 'DUE')
    from public.vendors v left join public.orders o on o.vendor_id = v.id
    group by v.id, v.name order by v.name;
end $$;

revoke execute on function private.payment_block(public.orders), public.shop_riders(uuid), public.admin_set_blocked(uuid, boolean),
  public.place_order(uuid, jsonb, public.pay_method, int, text, double precision, double precision, text, uuid, int),
  public.why_not_pay(uuid), public.reject_sold_out(uuid, uuid[]), public.dismiss_refund(uuid), public.pause_shop(uuid)
  from public, anon, authenticated;
grant execute on function public.shop_riders(uuid), public.admin_set_blocked(uuid, boolean),
  public.place_order(uuid, jsonb, public.pay_method, int, text, double precision, double precision, text, uuid, int),
  public.why_not_pay(uuid), public.reject_sold_out(uuid, uuid[]), public.dismiss_refund(uuid), public.pause_shop(uuid)
  to authenticated;

notify pgrst, 'reload schema';
