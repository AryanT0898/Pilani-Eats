-- The site admin can deliver an order personally, for any restaurant.
-- Only an admin can pick this, and only for themselves.
create or replace function public.assign_rider(p_order uuid, p_rider uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.orders; r public.profiles;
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
  update public.orders set rider_id = r.id, rider_name = r.full_name, rider_phone = r.phone where id = o.id;
end $$;
