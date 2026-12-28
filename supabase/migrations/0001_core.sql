-- Pilani Eats: tables, access rules and every ordering rule.
-- Money is whole paise. The browser never decides prices, status or roles.

create schema if not exists private;
grant usage on schema private to anon, authenticated;

create type public.user_role as enum ('GUEST', 'USER', 'OWNER', 'RIDER', 'ADMIN');
create type public.order_status as enum
  ('AWAITING_PAYMENT', 'PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY',
   'DELIVERED', 'REJECTED', 'CANCELLED', 'EXPIRED');
create type public.pay_method as enum ('UPI', 'CASH');
create type public.pay_status as enum ('UNPAID', 'CLAIMED', 'CONFIRMED', 'NOT_RECEIVED');
create type public.refund_state as enum ('NONE', 'DUE', 'DONE');

-- ---------------------------------------------------------------- tables

create table public.app_settings (
  id boolean primary key default true check (id),
  student_domain text not null default 'pilani.bits-pilani.ac.in',
  max_active_orders int not null default 3,
  max_active_cash_orders int not null default 2
);
insert into public.app_settings default values;

create table public.vendors (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 2 and 60),
  serves text not null default '' check (length(serves) <= 120),
  phone text check (phone ~ '^[6-9][0-9]{9}$'),
  is_pure_veg boolean not null default false,
  image_path text,
  art text not null default 'paratha',
  color text not null default '#f7b21b' check (color ~ '^#[0-9a-fA-F]{6}$'),
  is_active boolean not null default true,
  is_open boolean not null default false,
  paused_until timestamptz,
  delivery_fee_paise int not null default 2000 check (delivery_fee_paise between 0 and 50000),
  min_order_paise int not null default 10000 check (min_order_paise between 0 and 200000),
  eta_min int not null default 25 check (eta_min between 5 and 180),
  eta_max int not null default 35 check (eta_max between 5 and 240),
  allow_cash boolean not null default true,
  allow_upi boolean not null default true,
  rating_sum int not null default 0,
  rating_count int not null default 0,
  created_at timestamptz not null default now(),
  check (eta_max >= eta_min)
);

-- Kept apart from vendors so only people paying that shop can read it.
create table public.vendor_payment (
  vendor_id uuid primary key references public.vendors on delete cascade,
  upi_id text check (upi_id ~ '^[A-Za-z0-9._-]{2,}@[A-Za-z0-9.-]{2,}$'),
  payee_name text check (length(payee_name) <= 60),
  qr_path text
);

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  email text not null unique,
  full_name text not null default '',
  phone text check (phone ~ '^[6-9][0-9]{9}$'),
  role public.user_role not null default 'GUEST',
  vendor_id uuid references public.vendors,
  created_at timestamptz not null default now()
);

create table public.staff_invites (
  email text primary key check (email = lower(email) and email like '%_@_%'),
  role public.user_role not null check (role in ('OWNER', 'RIDER', 'ADMIN')),
  vendor_id uuid references public.vendors,
  full_name text not null default '',
  phone text check (phone ~ '^[6-9][0-9]{9}$'),
  created_at timestamptz not null default now(),
  check ((role = 'ADMIN') = (vendor_id is null))
);

create table public.menu_items (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.vendors,
  name text not null check (length(trim(name)) between 2 and 80),
  description text not null default '' check (length(description) <= 200),
  category text not null default 'Menu' check (length(trim(category)) between 2 and 40),
  price_paise int not null check (price_paise between 100 and 1000000),
  is_veg boolean not null default true,
  is_available boolean not null default true,
  is_deleted boolean not null default false,
  image_path text,
  art text,
  rating_sum int not null default 0,
  rating_count int not null default 0,
  created_at timestamptz not null default now()
);
create index on public.menu_items (vendor_id) where not is_deleted;

create table public.campus_locations (
  id int generated always as identity primary key,
  name text not null unique,
  kind text not null default 'Hostel',
  lat double precision not null,
  lng double precision not null,
  is_active boolean not null default true
);

create table public.addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  label text not null check (length(trim(label)) between 1 and 30),
  location_id int not null references public.campus_locations,
  detail text not null check (length(trim(detail)) between 1 and 120),
  lat double precision not null,
  lng double precision not null,
  created_at timestamptz not null default now()
);
create index on public.addresses (user_id);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_no bigint generated always as identity (start with 1042) unique,
  order_code text generated always as ('ORD-' || order_no) stored,
  user_id uuid not null references public.profiles,
  vendor_id uuid not null references public.vendors,
  rider_id uuid references public.profiles,
  status public.order_status not null,
  payment_method public.pay_method not null,
  payment_status public.pay_status not null default 'UNPAID',
  upi_ref text,
  refund_status public.refund_state not null default 'NONE',
  refund_ref text,
  vendor_name text not null,
  vendor_phone text,
  customer_name text not null,
  customer_phone text not null,
  rider_name text,
  rider_phone text,
  drop_name text not null,
  drop_detail text not null,
  drop_lat double precision not null,
  drop_lng double precision not null,
  note text not null default '' check (length(note) <= 200),
  subtotal_paise int not null,
  delivery_fee_paise int not null,
  total_paise int not null check (total_paise = subtotal_paise + delivery_fee_paise),
  idempotency_key uuid not null,
  end_reason text,
  created_at timestamptz not null default now(),
  pay_by timestamptz,
  placed_at timestamptz,
  accept_by timestamptz,
  accepted_at timestamptz,
  out_at timestamptz,
  delivered_at timestamptz,
  ended_at timestamptz,
  unique (user_id, idempotency_key)
);
create index on public.orders (vendor_id, created_at desc);
create index on public.orders (user_id, created_at desc);
create index on public.orders (rider_id) where rider_id is not null;
create index on public.orders (status) where status in ('AWAITING_PAYMENT', 'PLACED');
-- The same UPI reference can't be used for two orders at one shop.
create unique index orders_upi_ref_once on public.orders (vendor_id, upi_ref)
  where upi_ref is not null and payment_status <> 'NOT_RECEIVED';

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders on delete cascade,
  menu_item_id uuid not null references public.menu_items,
  item_name_snapshot text not null,
  unit_price_paise int not null,
  quantity int not null check (quantity between 1 and 20),
  is_veg boolean not null
);
create index on public.order_items (order_id);

-- The PIN lives alone so shops and riders can't read it with the order.
create table public.order_secrets (
  order_id uuid primary key references public.orders on delete cascade,
  pin text not null,
  wrong_tries int not null default 0
);

create table public.ratings (
  order_id uuid not null references public.orders on delete cascade,
  menu_item_id uuid not null references public.menu_items,
  user_id uuid not null references public.profiles on delete cascade,
  stars int not null check (stars between 1 and 5),
  primary key (order_id, menu_item_id)
);

create table public.saved_kitchens (
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  vendor_id uuid not null references public.vendors on delete cascade,
  primary key (user_id, vendor_id)
);

create table public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  order_id uuid references public.orders,
  message text not null check (length(trim(message)) between 5 and 1000),
  reply text check (length(reply) <= 1000),
  is_open boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- who is asking

create function private.my_role() returns public.user_role
language sql stable security definer set search_path = '' as
$$ select role from public.profiles where id = (select auth.uid()) $$;

create function private.my_vendor() returns uuid
language sql stable security definer set search_path = '' as
$$ select vendor_id from public.profiles where id = (select auth.uid()) $$;

create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as
$$ select coalesce((select role = 'ADMIN' from public.profiles where id = (select auth.uid())), false) $$;

create function private.owns_vendor(v uuid) returns boolean
language sql stable security definer set search_path = '' as
$$ select coalesce((select role = 'ADMIN' or (role = 'OWNER' and vendor_id = v)
     from public.profiles where id = (select auth.uid())), false) $$;

create function private.is_student_email(e text) returns boolean
language sql stable security definer set search_path = '' as
$$ select lower(split_part(e, '@', 2)) = lower(student_domain) from public.app_settings $$;

-- Order rows a person may see: the student, the shop, admin, and the assigned
-- rider while the delivery is running (and for that evening's cash check).
create function private.can_see_order(o uuid) returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (
     select 1 from public.orders x where x.id = o and (
       x.user_id = (select auth.uid())
       or private.owns_vendor(x.vendor_id)
       or (x.rider_id = (select auth.uid()) and (
             x.status in ('ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY')
             or x.delivered_at > now() - interval '18 hours'))
     )) $$;

-- ---------------------------------------------------------------- roles

-- The role always comes from the invite list or the verified email address.
create function private.sync_profile(p_user uuid, p_email text, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  inv public.staff_invites;
  e text := lower(p_email);
  r public.user_role;
begin
  select * into inv from public.staff_invites where email = e;
  r := case when inv.email is not null then inv.role
            when private.is_student_email(e) then 'USER'
            else 'GUEST' end;
  insert into public.profiles (id, email, full_name, phone, role, vendor_id)
  values (p_user, e, coalesce(nullif(inv.full_name, ''), left(p_name, 60), ''), inv.phone, r, inv.vendor_id)
  on conflict (id) do update set
    email = excluded.email, role = excluded.role, vendor_id = excluded.vendor_id,
    phone = coalesce(public.profiles.phone, excluded.phone);
end $$;

create function private.on_auth_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.email is not null and new.email_confirmed_at is not null then
    perform private.sync_profile(new.id, new.email,
      coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''));
  end if;
  return new;
end $$;
create trigger pilani_on_auth_user after insert or update of email, email_confirmed_at
  on auth.users for each row execute function private.on_auth_user();

create function private.on_invite_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare p public.profiles;
begin
  select * into p from public.profiles where email = coalesce(new.email, old.email);
  if found then perform private.sync_profile(p.id, p.email, p.full_name); end if;
  return null;
end $$;
create trigger on_invite_change after insert or update or delete
  on public.staff_invites for each row execute function private.on_invite_change();

create function public.add_staff(p_email text, p_role public.user_role, p_vendor uuid, p_name text, p_phone text)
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
  update public.profiles set phone = coalesce(nullif(trim(p_phone), ''), phone),
    full_name = coalesce(nullif(left(trim(p_name), 60), ''), full_name) where email = e;
end $$;

create function public.remove_staff(p_email text) returns void
language plpgsql security definer set search_path = '' as $$
declare inv public.staff_invites;
begin
  select * into inv from public.staff_invites where email = lower(trim(p_email));
  if not found then raise exception 'Person not found.'; end if;
  if not (private.is_admin() or (inv.role = 'RIDER' and private.owns_vendor(inv.vendor_id))) then
    raise exception 'You are not allowed to remove this person.';
  end if;
  if inv.role = 'ADMIN' and (select count(*) from public.staff_invites where role = 'ADMIN') = 1 then
    raise exception 'The last admin can''t be removed.';
  end if;
  if exists (select 1 from public.orders o join public.profiles p on p.id = o.rider_id
             where p.email = inv.email and o.status in ('ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY')) then
    raise exception 'This rider has an active order. Give it to someone else first.';
  end if;
  delete from public.staff_invites where email = inv.email;
end $$;

create function public.set_my_profile(p_name text, p_phone text) returns void
language plpgsql security definer set search_path = '' as $$
declare ph text := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
begin
  if length(ph) = 12 and left(ph, 2) = '91' then ph := right(ph, 10); end if;
  if length(ph) = 11 and left(ph, 1) = '0' then ph := right(ph, 10); end if;
  if ph !~ '^[6-9][0-9]{9}$' then raise exception 'Enter a 10-digit Indian mobile number.'; end if;
  if length(trim(coalesce(p_name, ''))) < 2 then raise exception 'Enter your name.'; end if;
  update public.profiles set full_name = left(trim(p_name), 60), phone = ph where id = auth.uid();
  if not found then raise exception 'Please sign in again.'; end if;
end $$;

-- ---------------------------------------------------------------- ordering

create function public.place_order(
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
  if (p_method = 'CASH' and not v.allow_cash) or (p_method = 'UPI' and not v.allow_upi) then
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
  values (me.id, v.id, case when p_method = 'UPI' then 'AWAITING_PAYMENT' else 'PLACED' end::public.order_status,
    p_method, v.name, v.phone, me.full_name, me.phone, loc.name, trim(p_detail), p_lat, p_lng,
    left(trim(coalesce(p_note, '')), 200), sub, v.delivery_fee_paise, sub + v.delivery_fee_paise, p_key,
    case when p_method = 'UPI' then now() + interval '15 minutes' end,
    case when p_method = 'CASH' then now() end,
    case when p_method = 'CASH' then now() + interval '5 minutes' end)
  returning id into oid;

  insert into public.order_items (order_id, menu_item_id, item_name_snapshot, unit_price_paise, quantity, is_veg)
  select oid, m.id, m.name, m.price_paise, i.qty, m.is_veg
    from jsonb_to_recordset(p_items) as i(id uuid, qty int) join public.menu_items m on m.id = i.id;
  insert into public.order_secrets (order_id, pin) values (oid, private.new_pin());
  return oid;
end $$;

-- Four digits taken from a secure random UUID, not from random().
create function private.new_pin() returns text language sql volatile set search_path = '' as
$$ select lpad(((('x' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 7))::bit(28)::int) % 10000)::text, 4, '0') $$;

create function public.submit_upi_ref(p_order uuid, p_ref text) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.orders; r text := regexp_replace(coalesce(p_ref, ''), '\s', '', 'g');
begin
  if r !~ '^[0-9]{12}$' then
    raise exception 'The UPI reference is a 12-digit number. Look for "UTR" or "UPI Ref No" in your UPI app.';
  end if;
  select * into o from public.orders where id = p_order and user_id = auth.uid() for update;
  if not found then raise exception 'Order not found.'; end if;
  if o.status = 'AWAITING_PAYMENT' and o.pay_by > now() then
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

create function public.cancel_order(p_order uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.orders set status = 'CANCELLED', ended_at = now(), end_reason = 'Cancelled by student',
    refund_status = case when payment_status in ('CLAIMED', 'CONFIRMED') then 'DUE' else 'NONE' end::public.refund_state
   where id = p_order and user_id = auth.uid() and status in ('AWAITING_PAYMENT', 'PLACED');
  if not found then raise exception 'The restaurant has already started. Please call them to cancel.'; end if;
end $$;

-- p_paid is required when accepting a UPI order: true means "I can see the money".
create function public.owner_set_status(p_order uuid, p_to public.order_status, p_reason text default null, p_paid boolean default null)
returns void language plpgsql security definer set search_path = '' as $$
declare o public.orders;
begin
  select * into o from public.orders where id = p_order for update;
  if not found or not private.owns_vendor(o.vendor_id) then raise exception 'Order not found.'; end if;

  if o.status = 'PLACED' and p_to = 'ACCEPTED' then
    if o.accept_by <= now() then raise exception 'The 5 minutes to accept have passed.'; end if;
    if o.payment_method = 'UPI' and p_paid is distinct from true then
      raise exception 'Check that the money has reached your UPI app first.';
    end if;
    update public.orders set status = 'ACCEPTED', accepted_at = now(),
      payment_status = case when payment_method = 'UPI' then 'CONFIRMED' else payment_status end::public.pay_status
      where id = o.id;
  elsif (o.status = 'PLACED' and p_to = 'REJECTED') or (o.status in ('ACCEPTED', 'PREPARING') and p_to = 'CANCELLED') then
    if length(trim(coalesce(p_reason, ''))) < 3 then raise exception 'Give a reason so the student knows.'; end if;
    update public.orders set status = p_to, ended_at = now(), end_reason = left(trim(p_reason), 200),
      payment_status = case when o.payment_status = 'CLAIMED' and p_paid is false then 'NOT_RECEIVED' else payment_status end::public.pay_status,
      refund_status = case when o.payment_status = 'CONFIRMED' or (o.payment_status = 'CLAIMED' and p_paid is distinct from false)
                           then 'DUE' else 'NONE' end::public.refund_state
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

create function public.assign_rider(p_order uuid, p_rider uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.orders; r public.profiles;
begin
  select * into o from public.orders where id = p_order for update;
  if not found or not private.owns_vendor(o.vendor_id) then raise exception 'Order not found.'; end if;
  if o.status not in ('ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY') then
    raise exception 'Accept the order before choosing a rider.';
  end if;
  select * into r from public.profiles where id = p_rider and role = 'RIDER' and vendor_id = o.vendor_id;
  if not found then raise exception 'This rider does not work for this restaurant.'; end if;
  update public.orders set rider_id = r.id, rider_name = r.full_name, rider_phone = r.phone where id = o.id;
end $$;

-- Returns {ok, tries_left}. A wrong PIN is not an error, or the count would be undone.
create function public.complete_with_pin(p_order uuid, p_pin text, p_cash_collected boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare o public.orders; s public.order_secrets;
begin
  select * into o from public.orders where id = p_order for update;
  if not found or o.rider_id is distinct from auth.uid() then raise exception 'Order not found.'; end if;
  if o.status = 'DELIVERED' then return jsonb_build_object('ok', true, 'tries_left', 0); end if;
  if o.status <> 'OUT_FOR_DELIVERY' then raise exception 'This order is not out for delivery.'; end if;
  if o.payment_method = 'CASH' and p_cash_collected is distinct from true then
    raise exception 'Collect the cash first.';
  end if;
  select * into s from public.order_secrets where order_id = o.id for update;
  if s.wrong_tries >= 5 then return jsonb_build_object('ok', false, 'tries_left', 0); end if;
  if trim(coalesce(p_pin, '')) <> s.pin then
    update public.order_secrets set wrong_tries = wrong_tries + 1 where order_id = o.id;
    return jsonb_build_object('ok', false, 'tries_left', 4 - s.wrong_tries);
  end if;
  update public.orders set status = 'DELIVERED', delivered_at = now(), ended_at = now(),
    payment_status = 'CONFIRMED' where id = o.id;
  return jsonb_build_object('ok', true, 'tries_left', 5 - s.wrong_tries);
end $$;

-- After 5 wrong tries the shop calls the student, then unlocks with a fresh PIN.
create function public.reset_pin(p_order uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.orders where id = p_order and status = 'OUT_FOR_DELIVERY'
                 and private.owns_vendor(vendor_id)) then
    raise exception 'Order not found.';
  end if;
  update public.order_secrets set pin = private.new_pin(), wrong_tries = 0 where order_id = p_order;
end $$;

create function public.mark_refunded(p_order uuid, p_ref text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if length(trim(coalesce(p_ref, ''))) < 4 then raise exception 'Enter the refund''s UPI reference number.'; end if;
  update public.orders set refund_status = 'DONE', refund_ref = left(trim(p_ref), 40)
   where id = p_order and refund_status = 'DUE' and private.owns_vendor(vendor_id);
  if not found then raise exception 'No refund is due on this order.'; end if;
end $$;

create function public.rate_item(p_order uuid, p_item uuid, p_stars int) returns void
language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  select o.vendor_id into v from public.orders o join public.order_items i on i.order_id = o.id
   where o.id = p_order and o.user_id = auth.uid() and o.status = 'DELIVERED' and i.menu_item_id = p_item;
  if not found then raise exception 'You can rate food after it is delivered.'; end if;
  if p_stars is null or p_stars not between 1 and 5 then raise exception 'Choose 1 to 5 stars.'; end if;
  insert into public.ratings values (p_order, p_item, auth.uid(), p_stars) on conflict do nothing;
  if found then
    update public.menu_items set rating_sum = rating_sum + p_stars, rating_count = rating_count + 1 where id = p_item;
    update public.vendors set rating_sum = rating_sum + p_stars, rating_count = rating_count + 1 where id = v;
  end if;
end $$;

-- Runs every minute.
create function private.expire_orders() returns void
language sql security definer set search_path = '' as $$
  update public.orders set status = 'EXPIRED', ended_at = now(),
    end_reason = case when status = 'PLACED' then 'The restaurant did not respond in time' else 'Payment was not completed' end,
    refund_status = case when payment_status = 'CLAIMED' then 'DUE' else 'NONE' end::public.refund_state
  where (status = 'PLACED' and accept_by <= now()) or (status = 'AWAITING_PAYMENT' and pay_by <= now());
$$;

create function public.admin_day_totals(p_day date)
returns table (vendor_id uuid, vendor_name text, delivered bigint, upi_paise bigint, cash_paise bigint, refunds_due bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Admins only.'; end if;
  return query
    select v.id, v.name,
      count(o.id) filter (where o.status = 'DELIVERED' and (o.delivered_at at time zone 'Asia/Kolkata')::date = p_day),
      coalesce(sum(o.total_paise) filter (where o.status = 'DELIVERED' and o.payment_method = 'UPI' and (o.delivered_at at time zone 'Asia/Kolkata')::date = p_day), 0)::bigint,
      coalesce(sum(o.total_paise) filter (where o.status = 'DELIVERED' and o.payment_method = 'CASH' and (o.delivered_at at time zone 'Asia/Kolkata')::date = p_day), 0)::bigint,
      count(o.id) filter (where o.refund_status = 'DUE')
    from public.vendors v left join public.orders o on o.vendor_id = v.id
    group by v.id, v.name order by v.name;
end $$;

create function public.rider_cash_summary(p_vendor uuid, p_day date)
returns table (rider_id uuid, rider_name text, deliveries bigint, cash_paise bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.owns_vendor(p_vendor) then raise exception 'Not your restaurant.'; end if;
  return query
    select o.rider_id, max(o.rider_name), count(*),
      coalesce(sum(o.total_paise) filter (where o.payment_method = 'CASH'), 0)::bigint
    from public.orders o
    where o.vendor_id = p_vendor and o.status = 'DELIVERED'
      and (o.delivered_at at time zone 'Asia/Kolkata')::date = p_day
    group by o.rider_id order by 2;
end $$;

-- ---------------------------------------------------------------- live map

-- Topic looks like track:<order id>. Only open while the order is on its way.
create function private.can_track(p_topic text, p_sending boolean) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.orders o
    where p_topic = 'track:' || o.id::text and o.status = 'OUT_FOR_DELIVERY'
      and case when p_sending then o.rider_id = (select auth.uid())
               else o.user_id = (select auth.uid()) or o.rider_id = (select auth.uid())
                    or private.owns_vendor(o.vendor_id) end)
$$;

-- ---------------------------------------------------------------- access rules

do $$ declare t text; begin
  foreach t in array array['app_settings','vendors','vendor_payment','profiles','staff_invites','menu_items',
    'campus_locations','addresses','orders','order_items','order_secrets','ratings','saved_kitchens','support_tickets'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

grant select on public.vendors, public.menu_items, public.campus_locations, public.app_settings to anon, authenticated;
grant select on public.vendor_payment, public.profiles, public.staff_invites, public.addresses, public.orders,
  public.order_items, public.order_secrets, public.ratings, public.saved_kitchens, public.support_tickets to authenticated;

create policy read_settings on public.app_settings for select using (true);
create policy admin_settings on public.app_settings for update to authenticated using (private.is_admin()) with check (private.is_admin());
grant update (student_domain, max_active_orders, max_active_cash_orders) on public.app_settings to authenticated;

create policy read_vendors on public.vendors for select using (is_active or private.owns_vendor(id));
create policy add_vendors on public.vendors for insert to authenticated with check (private.is_admin());
create policy edit_vendors on public.vendors for update to authenticated using (private.owns_vendor(id)) with check (private.owns_vendor(id));
grant insert (name, serves, phone, is_pure_veg, art, color) on public.vendors to authenticated;
grant update (name, serves, phone, is_pure_veg, image_path, art, color, is_open, paused_until, delivery_fee_paise,
  min_order_paise, eta_min, eta_max, allow_cash, allow_upi) on public.vendors to authenticated;

create function public.admin_set_vendor_active(p_vendor uuid, p_active boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Admins only.'; end if;
  update public.vendors set is_active = p_active, is_open = is_open and p_active where id = p_vendor;
end $$;

create policy read_payment on public.vendor_payment for select to authenticated using (
  private.owns_vendor(vendor_id)
  or exists (select 1 from public.orders o where o.vendor_id = vendor_payment.vendor_id
             and o.user_id = (select auth.uid()) and o.status = 'AWAITING_PAYMENT'));
create policy add_payment on public.vendor_payment for insert to authenticated with check (private.owns_vendor(vendor_id));
create policy edit_payment on public.vendor_payment for update to authenticated using (private.owns_vendor(vendor_id)) with check (private.owns_vendor(vendor_id));
grant insert (vendor_id, upi_id, payee_name, qr_path), update (vendor_id, upi_id, payee_name, qr_path) on public.vendor_payment to authenticated;

create policy read_profiles on public.profiles for select to authenticated using (
  id = (select auth.uid()) or private.is_admin() or (role = 'RIDER' and private.owns_vendor(vendor_id)));
create policy read_invites on public.staff_invites for select to authenticated using (
  private.is_admin() or (role = 'RIDER' and private.owns_vendor(vendor_id)));

create policy read_menu on public.menu_items for select using (not is_deleted or private.owns_vendor(vendor_id));
create policy add_menu on public.menu_items for insert to authenticated with check (private.owns_vendor(vendor_id));
create policy edit_menu on public.menu_items for update to authenticated using (private.owns_vendor(vendor_id)) with check (private.owns_vendor(vendor_id));
grant insert (vendor_id, name, description, category, price_paise, is_veg, image_path, art) on public.menu_items to authenticated;
grant update (name, description, category, price_paise, is_veg, is_available, is_deleted, image_path, art) on public.menu_items to authenticated;

create policy read_locations on public.campus_locations for select using (true);
create policy add_locations on public.campus_locations for insert to authenticated with check (private.is_admin());
create policy edit_locations on public.campus_locations for update to authenticated using (private.is_admin()) with check (private.is_admin());
grant insert (name, kind, lat, lng), update (name, kind, lat, lng, is_active) on public.campus_locations to authenticated;

create policy my_addresses on public.addresses for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant insert (label, location_id, detail, lat, lng), delete on public.addresses to authenticated;

create policy read_orders on public.orders for select to authenticated using (
  user_id = (select auth.uid()) or private.owns_vendor(vendor_id)
  or (rider_id = (select auth.uid()) and (status in ('ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY')
      or delivered_at > now() - interval '18 hours')));
create policy read_order_items on public.order_items for select to authenticated using (private.can_see_order(order_id));
create policy read_pin on public.order_secrets for select to authenticated using (
  exists (select 1 from public.orders o where o.id = order_id and o.user_id = (select auth.uid())));

create policy read_ratings on public.ratings for select to authenticated using (user_id = (select auth.uid()));
create policy my_saved on public.saved_kitchens for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant insert (vendor_id), delete on public.saved_kitchens to authenticated;

create policy read_tickets on public.support_tickets for select to authenticated using (user_id = (select auth.uid()) or private.is_admin());
create policy add_ticket on public.support_tickets for insert to authenticated with check (
  user_id = (select auth.uid()) and (order_id is null or private.can_see_order(order_id)));
create policy answer_ticket on public.support_tickets for update to authenticated using (private.is_admin()) with check (private.is_admin());
grant insert (order_id, message), update (reply, is_open) on public.support_tickets to authenticated;

-- Functions are callable by everyone unless this is taken away first.
revoke execute on all functions in schema public from public, anon;
revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.my_role(), private.my_vendor(), private.is_admin(), private.owns_vendor(uuid),
  private.can_see_order(uuid), private.can_track(text, boolean) to anon, authenticated;
grant execute on function public.add_staff(text, public.user_role, uuid, text, text), public.remove_staff(text),
  public.set_my_profile(text, text),
  public.place_order(uuid, jsonb, public.pay_method, int, text, double precision, double precision, text, uuid),
  public.submit_upi_ref(uuid, text), public.cancel_order(uuid),
  public.owner_set_status(uuid, public.order_status, text, boolean), public.assign_rider(uuid, uuid),
  public.complete_with_pin(uuid, text, boolean), public.reset_pin(uuid), public.mark_refunded(uuid, text),
  public.rate_item(uuid, uuid, int), public.admin_day_totals(date), public.rider_cash_summary(uuid, date),
  public.admin_set_vendor_active(uuid, boolean) to authenticated;
