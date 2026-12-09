-- Admin-only internal notes + provider request visibility.
-- Run after schema-parity.sql. Safe to re-run.

create table if not exists public.listing_notes (
  listing_id uuid primary key references public.listings(id) on delete cascade,
  admin_note text,
  updated_at timestamptz not null default now()
);
alter table public.listing_notes enable row level security;
grant select, insert, update, delete on public.listing_notes to authenticated;
grant all on public.listing_notes to service_role;
drop policy if exists "admin manages listing notes" on public.listing_notes;
create policy "admin manages listing notes" on public.listing_notes for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
drop policy if exists "owner reads own listing note" on public.listing_notes;
create policy "owner reads own listing note" on public.listing_notes for select to authenticated
  using (exists (select 1 from public.listings l where l.id = listing_notes.listing_id and l.owner_id = auth.uid()));

create table if not exists public.roommate_notes (
  post_id uuid primary key references public.roommate_posts(id) on delete cascade,
  admin_note text,
  updated_at timestamptz not null default now()
);
alter table public.roommate_notes enable row level security;
grant select, insert, update, delete on public.roommate_notes to authenticated;
grant all on public.roommate_notes to service_role;
drop policy if exists "admin manages roommate notes" on public.roommate_notes;
create policy "admin manages roommate notes" on public.roommate_notes for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
drop policy if exists "owner reads own roommate note" on public.roommate_notes;
create policy "owner reads own roommate note" on public.roommate_notes for select to authenticated
  using (exists (select 1 from public.roommate_posts p where p.id = roommate_notes.post_id and p.owner_id = auth.uid()));

-- move any existing notes across, then drop the public columns
insert into public.listing_notes(listing_id, admin_note)
  select id, admin_note from public.listings
  where admin_note is not null and btrim(admin_note) <> ''
  on conflict (listing_id) do update set admin_note = excluded.admin_note, updated_at = now();

insert into public.roommate_notes(post_id, admin_note)
  select id, admin_note from public.roommate_posts
  where admin_note is not null and btrim(admin_note) <> ''
  on conflict (post_id) do update set admin_note = excluded.admin_note, updated_at = now();

alter table public.listings drop column if exists admin_note;
alter table public.roommate_posts drop column if exists admin_note;

-- the provider sees who applied on their own listings in every status (name, college, year only, never phone)
create or replace function public.get_request_student(p_request_id uuid)
returns table(full_name text, college text, year_level text)
language sql stable security definer set search_path to 'public'
as $$
  select p.full_name, p.college, p.year_level
  from public.interest_requests r
  join public.profiles p on p.id = r.student_id
  where r.id = p_request_id
    and (public.is_admin()
      or exists (select 1 from public.listings l
                 where l.id = r.listing_id and l.owner_id = auth.uid()));
$$;
