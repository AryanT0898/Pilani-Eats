-- Razorpay: an extra way to pay. Each shop uses its own Razorpay account.
-- The secret key is encrypted in Supabase Vault and never leaves the database.
-- An order counts as paid only after the database has asked Razorpay itself.

create extension if not exists http with schema extensions;

alter type public.pay_method add value if not exists 'RAZORPAY';
alter table public.vendors add column razorpay_mode text check (razorpay_mode in ('test', 'live'));
alter table public.orders add column razorpay_payment_id text unique;
-- Real money stays off until an admin turns this on in the database.
alter table public.app_settings add column razorpay_live_allowed boolean not null default false;

-- Old keys are kept, so orders started with them can still be checked and refunded.
create table private.razorpay_keys (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.vendors on delete cascade,
  key_id text not null,
  secret_id uuid not null,
  created_at timestamptz not null default now()
);
create table private.razorpay_orders (
  order_id uuid primary key references public.orders on delete cascade,
  key_row uuid not null references private.razorpay_keys,
  razorpay_order_id text not null unique,
  checked_at timestamptz not null default now()
);
create index on private.razorpay_orders (checked_at);
alter table private.razorpay_keys enable row level security;
alter table private.razorpay_orders enable row level security;
revoke all on private.razorpay_keys, private.razorpay_orders from public, anon, authenticated;

create function private.razorpay_call(p_key_id text, p_secret text, p_method text, p_path text, p_body jsonb default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r extensions.http_response;
begin
  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT_MS', '5000');
  select * into r from extensions.http((p_method, 'https://api.razorpay.com/v1' || p_path,
    array[extensions.http_header('Authorization',
      'Basic ' || replace(encode(convert_to(p_key_id || ':' || p_secret, 'UTF8'), 'base64'), E'\n', ''))],
    case when p_body is not null then 'application/json' end, p_body::text)::extensions.http_request);
  return jsonb_build_object('status', r.status, 'body',
    case when r.content is json then r.content::jsonb else '{}'::jsonb end);
exception when others then
  return jsonb_build_object('status', 0, 'body', '{}'::jsonb);
end $$;

create function private.razorpay_ask(p_key uuid, p_method text, p_path text, p_body jsonb default null)
returns jsonb language sql security definer set search_path = '' as $$
  select private.razorpay_call(k.key_id, s.decrypted_secret, p_method, p_path, p_body)
    from private.razorpay_keys k join vault.decrypted_secrets s on s.id = k.secret_id where k.id = p_key
$$;

create function public.save_razorpay(p_vendor uuid, p_key_id text, p_secret text) returns text
language plpgsql security definer set search_path = '' as $$
declare k text := trim(coalesce(p_key_id, '')); s text := trim(coalesce(p_secret, '')); mode text; code int;
begin
  if not private.owns_vendor(p_vendor) then raise exception 'Not your restaurant.'; end if;
  if k !~ '^rzp_(test|live)_[A-Za-z0-9]{8,40}$' then raise exception 'The Key ID starts with rzp_test_. Copy it from Razorpay again.'; end if;
  if s !~ '^[A-Za-z0-9_-]{10,100}$' then raise exception 'That Key Secret doesn''t look right. Copy it from Razorpay again.'; end if;
  mode := split_part(k, '_', 2);
  if mode = 'live' and not (select razorpay_live_allowed from public.app_settings) then
    raise exception 'Only test keys work for now. Use the key that starts with rzp_test_.';
  end if;
  code := (private.razorpay_call(k, s, 'GET', '/orders?count=1') ->> 'status')::int;
  if code = 401 then raise exception 'Razorpay did not accept these keys. Check both and try again.'; end if;
  if code <> 200 then raise exception 'Could not reach Razorpay. Try again in a minute.'; end if;
  insert into private.razorpay_keys (vendor_id, key_id, secret_id) values (p_vendor, k, vault.create_secret(s));
  update public.vendors set razorpay_mode = mode where id = p_vendor;
  return mode;
end $$;

create function public.turn_off_razorpay(p_vendor uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.owns_vendor(p_vendor) then raise exception 'Not your restaurant.'; end if;
  update public.vendors set razorpay_mode = null where id = p_vendor;
end $$;

-- What the student's browser needs to open Razorpay's payment window.
create function public.razorpay_start(p_order uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare o public.orders; k private.razorpay_keys; ro private.razorpay_orders; r jsonb;
begin
  select * into o from public.orders where id = p_order and user_id = auth.uid() for update;
  if not found or o.payment_method <> 'RAZORPAY' then raise exception 'Order not found.'; end if;
  if o.status <> 'AWAITING_PAYMENT' or o.pay_by <= now() then raise exception 'This order is not waiting for payment.'; end if;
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
  return jsonb_build_object('key_id', k.key_id, 'razorpay_order_id', ro.razorpay_order_id, 'amount', o.total_paise);
end $$;

-- Asks Razorpay whether an order was paid, and records it once.
create function private.razorpay_settle(p_order uuid) returns boolean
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
      status = 'PLACED', placed_at = now(), accept_by = now() + interval '5 minutes'
    where id = p_order and payment_status = 'UNPAID' and status = 'AWAITING_PAYMENT';
  if not found then
    -- Paid after the order had already ended, so the money goes back.
    update public.orders set payment_status = 'CONFIRMED', razorpay_payment_id = pay ->> 'id', refund_status = 'DUE'
      where id = p_order and payment_status = 'UNPAID' and status in ('EXPIRED', 'CANCELLED');
  end if;
  return true;
end $$;

create function public.razorpay_check(p_order uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.orders where id = p_order and user_id = auth.uid()) then raise exception 'Order not found.'; end if;
  -- A short wait between checks, so nobody can flood Razorpay through us.
  if exists (select 1 from private.razorpay_orders where order_id = p_order and checked_at > clock_timestamp() - interval '2 seconds') then
    return (select payment_status = 'CONFIRMED' from public.orders where id = p_order);
  end if;
  return private.razorpay_settle(p_order);
end $$;

create function public.razorpay_refund(p_order uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.orders; r jsonb;
begin
  select * into o from public.orders where id = p_order for update;
  if not found or not private.owns_vendor(o.vendor_id) or o.razorpay_payment_id is null or o.refund_status <> 'DUE' then
    raise exception 'No refund is due on this order.';
  end if;
  r := private.razorpay_ask((select key_row from private.razorpay_orders where order_id = o.id), 'POST',
    '/payments/' || o.razorpay_payment_id || '/refund', jsonb_build_object('amount', o.total_paise));
  if (r ->> 'status')::int is distinct from 200 or r -> 'body' ->> 'id' is null then
    raise exception 'Razorpay did not send the refund: %', coalesce(r -> 'body' -> 'error' ->> 'description', 'no reply. Check your Razorpay dashboard first.');
  end if;
  update public.orders set refund_status = 'DONE', refund_ref = left(r -> 'body' ->> 'id', 40) where id = o.id;
end $$;

-- Catches students who paid and then closed the page. Runs every minute.
create function private.razorpay_sweep() returns void
language plpgsql security definer set search_path = '' as $$
declare id uuid;
begin
  for id in
    select o.id from private.razorpay_orders ro join public.orders o on o.id = ro.order_id
     where o.payment_status = 'UNPAID' and o.created_at > now() - interval '1 day'
       and ro.checked_at < now() - case when o.status = 'AWAITING_PAYMENT' then interval '45 seconds' else interval '10 minutes' end
     order by o.status = 'AWAITING_PAYMENT' desc, ro.checked_at limit 5
  loop
    perform private.razorpay_settle(id);
  end loop;
end $$;

-- ---------------------------------------------------------------- existing rules, updated

create or replace function public.place_order(
  p_vendor uuid, p_items jsonb, p_method public.pay_method, p_location int,
  p_detail text, p_lat double precision, p_lng double precision, p_note text, p_key uuid)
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
  if sub > 2000000 then raise exception 'This order is too large to place online.'; end if;

  insert into public.orders (user_id, vendor_id, status, payment_method, vendor_name, vendor_phone,
    customer_name, customer_phone, drop_name, drop_detail, drop_lat, drop_lng, note,
    subtotal_paise, delivery_fee_paise, total_paise, idempotency_key, pay_by, placed_at, accept_by)
  values (me.id, v.id, case when p_method <> 'CASH' then 'AWAITING_PAYMENT' else 'PLACED' end::public.order_status,
    p_method, v.name, v.phone, me.full_name, me.phone, loc.name, trim(p_detail), p_lat, p_lng,
    left(trim(coalesce(p_note, '')), 200), sub, v.delivery_fee_paise, sub + v.delivery_fee_paise, p_key,
    case when p_method <> 'CASH' then now() + interval '15 minutes' end,
    case when p_method = 'CASH' then now() end,
    case when p_method = 'CASH' then now() + interval '5 minutes' end)
  returning id into oid;

  insert into public.order_items (order_id, menu_item_id, item_name_snapshot, unit_price_paise, quantity, is_veg)
  select oid, m.id, m.name, m.price_paise, i.qty, m.is_veg
    from jsonb_to_recordset(p_items) as i(id uuid, qty int) join public.menu_items m on m.id = i.id;
  insert into public.order_secrets (order_id, pin) values (oid, private.new_pin());
  return oid;
end $$;

-- Only UPI orders take a typed reference. Razorpay orders are never confirmed by hand.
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
      placed_at = now(), accept_by = now() + interval '5 minutes' where id = o.id;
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

create or replace function private.expire_orders() returns void
language sql security definer set search_path = '' as $$
  update public.orders set status = 'EXPIRED', ended_at = now(),
    end_reason = case when status = 'PLACED' then 'The restaurant did not respond in time' else 'Payment was not completed' end,
    refund_status = case when payment_status in ('CLAIMED', 'CONFIRMED') then 'DUE' else 'NONE' end::public.refund_state
  where (status = 'PLACED' and accept_by <= now()) or (status = 'AWAITING_PAYMENT' and pay_by <= now());
$$;

-- upi_paise now means everything paid online.
create or replace function public.admin_day_totals(p_day date)
returns table (vendor_id uuid, vendor_name text, delivered bigint, upi_paise bigint, cash_paise bigint, refunds_due bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Admins only.'; end if;
  return query
    select v.id, v.name,
      count(o.id) filter (where o.status = 'DELIVERED' and (o.delivered_at at time zone 'Asia/Kolkata')::date = p_day),
      coalesce(sum(o.total_paise) filter (where o.status = 'DELIVERED' and o.payment_method <> 'CASH' and (o.delivered_at at time zone 'Asia/Kolkata')::date = p_day), 0)::bigint,
      coalesce(sum(o.total_paise) filter (where o.status = 'DELIVERED' and o.payment_method = 'CASH' and (o.delivered_at at time zone 'Asia/Kolkata')::date = p_day), 0)::bigint,
      count(o.id) filter (where o.refund_status = 'DUE')
    from public.vendors v left join public.orders o on o.vendor_id = v.id
    group by v.id, v.name order by v.name;
end $$;

revoke execute on function private.razorpay_call(text, text, text, text, jsonb), private.razorpay_ask(uuid, text, text, jsonb),
  private.razorpay_settle(uuid), private.razorpay_sweep(), public.save_razorpay(uuid, text, text), public.turn_off_razorpay(uuid),
  public.razorpay_start(uuid), public.razorpay_check(uuid), public.razorpay_refund(uuid) from public, anon, authenticated;
grant execute on function public.save_razorpay(uuid, text, text), public.turn_off_razorpay(uuid),
  public.razorpay_start(uuid), public.razorpay_check(uuid), public.razorpay_refund(uuid) to authenticated;

select cron.schedule('pilani-razorpay', '* * * * *', 'select private.razorpay_sweep()');
