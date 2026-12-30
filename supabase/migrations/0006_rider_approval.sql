-- A rider added by a shop gets no access until the admin approves them.
-- Everyone already on the list stays approved.
alter table public.staff_invites add column approved boolean not null default true;

create or replace function private.sync_profile(p_user uuid, p_email text, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  inv public.staff_invites;
  e text := lower(p_email);
  student boolean := private.is_student_email(e);
  r public.user_role;
begin
  select * into inv from public.staff_invites where email = e and approved;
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
    raise exception 'This email is already on the staff list. Remove it there first.';
  end if;
  insert into public.staff_invites (email, role, vendor_id, full_name, phone, approved)
  values (e, p_role, case when p_role = 'ADMIN' then null else p_vendor end,
          left(trim(coalesce(p_name, '')), 60), nullif(trim(p_phone), ''), private.is_admin());
end $$;

-- To reject someone, the admin uses remove_staff.
create function public.approve_staff(p_email text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Admins only.'; end if;
  update public.staff_invites set approved = true where email = lower(trim(p_email));
  if not found then raise exception 'Person not found.'; end if;
end $$;

-- Lets the sign-in page say "waiting for approval" instead of "not allowed".
create function public.waiting_for_approval() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.staff_invites i join public.profiles p on p.email = i.email
                 where p.id = (select auth.uid()) and not i.approved) $$;

revoke execute on function public.approve_staff(text), public.waiting_for_approval() from public, anon, authenticated;
grant execute on function public.approve_staff(text), public.waiting_for_approval() to authenticated;

notify pgrst, 'reload schema';
