-- Parts that only exist on Supabase: file storage, live updates and the timer.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('images', 'images', true, 3145728, array['image/jpeg', 'image/png', 'image/webp']),
  ('qr', 'qr', false, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- Files are stored as <vendor id>/<file name>.
create function private.owns_folder(p_name text) returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.vendors v where v.id::text = split_part(p_name, '/', 1) and private.owns_vendor(v.id)) $$;
create function private.can_see_qr(p_name text) returns boolean
language sql stable security definer set search_path = '' as
$$ select private.owns_folder(p_name) or exists (select 1 from public.orders o
     where o.vendor_id::text = split_part(p_name, '/', 1) and o.user_id = (select auth.uid()) and o.status = 'AWAITING_PAYMENT') $$;
revoke execute on function private.owns_folder(text), private.can_see_qr(text) from public, anon;
grant execute on function private.owns_folder(text), private.can_see_qr(text) to authenticated;

create policy pilani_upload on storage.objects for insert to authenticated
  with check (bucket_id in ('images', 'qr') and private.owns_folder(name));
create policy pilani_remove on storage.objects for delete to authenticated
  using (bucket_id in ('images', 'qr') and private.owns_folder(name));
create policy pilani_read on storage.objects for select to authenticated
  using ((bucket_id = 'images' and private.owns_folder(name)) or (bucket_id = 'qr' and private.can_see_qr(name)));

-- Rider location: only the rider sends; only that student, shop and rider listen.
create policy pilani_track_listen on realtime.messages for select to authenticated
  using (extension = 'broadcast' and private.can_track((select realtime.topic()), false));
create policy pilani_track_send on realtime.messages for insert to authenticated
  with check (extension = 'broadcast' and private.can_track((select realtime.topic()), true));

alter publication supabase_realtime add table public.orders;

create extension if not exists pg_cron;
select cron.schedule('pilani-expire-orders', '* * * * *', 'select private.expire_orders()');
