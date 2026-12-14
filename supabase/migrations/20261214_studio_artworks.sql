-- Run once in the existing Studio Masengesho Supabase project.
-- Does not assign any administrator. Grant access separately to the verified
-- existing admin account's UUID. No existing tables or auth settings are changed.
begin;

create table public.studio_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.studio_admins enable row level security;
revoke all on public.studio_admins from public, anon, authenticated;
grant select on public.studio_admins to authenticated;
create policy "Studio admin can see own membership" on public.studio_admins
  for select to authenticated using ((select auth.uid()) = user_id);

create function public.studio_is_admin()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (
    select 1 from public.studio_admins where user_id = (select auth.uid())
  );
$$;
revoke all on function public.studio_is_admin() from public, anon, authenticated;
grant execute on function public.studio_is_admin() to authenticated;

create table public.studio_artworks (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  medium text not null check (char_length(btrim(medium)) between 1 and 120),
  description text not null default '' check (char_length(description) <= 2000),
  status text not null default 'draft' check (status in ('draft','published')),
  image_path text not null unique check (image_path ~ '^artworks/[0-9a-f-]{36}\.(jpg|png|webp|gif)$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index studio_artworks_status_created_idx on public.studio_artworks(status, created_at desc);
alter table public.studio_artworks enable row level security;
revoke all on public.studio_artworks from public, anon, authenticated;
grant select on public.studio_artworks to anon, authenticated;
grant insert, update, delete on public.studio_artworks to authenticated;
create policy "Studio public reads published artwork" on public.studio_artworks
  for select to anon, authenticated using (status = 'published');
create policy "Studio admin reads all artwork" on public.studio_artworks
  for select to authenticated using ((select public.studio_is_admin()));
create policy "Studio admin creates artwork" on public.studio_artworks
  for insert to authenticated with check ((select public.studio_is_admin()));
create policy "Studio admin edits artwork" on public.studio_artworks
  for update to authenticated using ((select public.studio_is_admin()))
  with check ((select public.studio_is_admin()));
create policy "Studio admin deletes artwork" on public.studio_artworks
  for delete to authenticated using ((select public.studio_is_admin()));

-- A private bucket prevents guessing a draft's URL to view it.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('studio-artworks', 'studio-artworks', false, 10485760,
        array['image/jpeg','image/png','image/webp','image/gif']);

create policy "Studio public reads published images" on storage.objects
  for select to anon, authenticated using (
    bucket_id = 'studio-artworks' and exists (
      select 1 from public.studio_artworks a
      where a.image_path = storage.objects.name and a.status = 'published'
    )
  );
create policy "Studio admin reads images" on storage.objects
  for select to authenticated using (
    bucket_id = 'studio-artworks' and (select public.studio_is_admin())
  );
create policy "Studio admin uploads images" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'studio-artworks' and (select public.studio_is_admin())
    and name ~ '^artworks/[0-9a-f-]{36}\.(jpg|png|webp|gif)$'
  );
create policy "Studio admin removes images" on storage.objects
  for delete to authenticated using (
    bucket_id = 'studio-artworks' and (select public.studio_is_admin())
  );

commit;
