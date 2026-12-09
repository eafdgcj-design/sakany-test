-- Sakany: parity with Base44 (additive only). Safe to re-run.
-- Adds roommate posts, 4-state interest requests with admin note + contact log,
-- per-user limits, listing admin note, and the support number setting.

-- ---------- helpers ----------
create or replace function public.is_student() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.profiles where id = auth.uid() and account_type = 'student');
$$;
grant execute on function public.is_student() to authenticated, anon;

-- ---------- profiles: per-user limits ----------
alter table public.profiles add column if not exists interest_limit integer;
alter table public.profiles add column if not exists listing_limit integer;

-- ---------- listings: admin note ----------
alter table public.listings add column if not exists admin_note text;

-- ---------- interest requests: 4 states + admin note + whole apartment ----------
alter table public.interest_requests drop constraint if exists interest_requests_status_check;
alter table public.interest_requests add constraint interest_requests_status_check
  check (status in ('pending','reviewing','accepted','declined'));
alter table public.interest_requests add column if not exists admin_note text;
alter table public.interest_requests add column if not exists whole_apartment boolean not null default false;

-- contact log stays admin-only: separate table so students never receive it
create table if not exists public.request_notes (
  request_id uuid primary key references public.interest_requests(id) on delete cascade,
  contact_log text,
  updated_at timestamptz not null default now()
);
alter table public.request_notes enable row level security;
grant select, insert, update on public.request_notes to authenticated;
drop policy if exists "admin manages request notes" on public.request_notes;
create policy "admin manages request notes" on public.request_notes for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------- roommate posts ----------
create table if not exists public.roommate_posts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  title text not null check (char_length(title) between 3 and 120),
  post_kind text not null default 'looking' check (post_kind in ('looking','has_bed')),
  description text,
  area text not null,
  bed_price integer check (bed_price is null or bed_price >= 0),
  partners_needed integer not null default 1 check (partners_needed between 1 and 10),
  gender text not null default 'male' check (gender in ('male','female')),
  images text[] not null default '{}',
  extra_details text,
  student_name text,
  college text,
  status text not null default 'pending' check (status in ('pending','approved','rejected','paused')),
  admin_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.roommate_posts enable row level security;
grant select on public.roommate_posts to anon, authenticated;
grant insert, update, delete on public.roommate_posts to authenticated;

drop policy if exists "public reads approved roommates" on public.roommate_posts;
drop policy if exists "owner reads own roommates" on public.roommate_posts;
drop policy if exists "admin reads all roommates" on public.roommate_posts;
drop policy if exists "student inserts own roommate" on public.roommate_posts;
drop policy if exists "owner updates own roommate" on public.roommate_posts;
drop policy if exists "owner deletes own roommate" on public.roommate_posts;
drop policy if exists "admin writes roommates" on public.roommate_posts;

create policy "public reads approved roommates" on public.roommate_posts for select
  using (status = 'approved');
create policy "owner reads own roommates" on public.roommate_posts for select to authenticated
  using (owner_id = auth.uid());
create policy "admin reads all roommates" on public.roommate_posts for select to authenticated
  using (public.is_admin());
create policy "student inserts own roommate" on public.roommate_posts for insert to authenticated
  with check (owner_id = auth.uid() and status = 'pending' and public.is_student());
create policy "owner updates own roommate" on public.roommate_posts for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "owner deletes own roommate" on public.roommate_posts for delete to authenticated
  using (owner_id = auth.uid());
create policy "admin writes roommates" on public.roommate_posts for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- contact numbers: students and admins only, never providers or guests
create table if not exists public.roommate_contacts (
  post_id uuid primary key references public.roommate_posts(id) on delete cascade,
  whatsapp text,
  phone text,
  updated_at timestamptz not null default now()
);
alter table public.roommate_contacts enable row level security;
grant select, insert, update, delete on public.roommate_contacts to authenticated;
drop policy if exists "students read roommate contacts" on public.roommate_contacts;
drop policy if exists "owner manages roommate contacts" on public.roommate_contacts;
drop policy if exists "admin manages roommate contacts" on public.roommate_contacts;
create policy "students read roommate contacts" on public.roommate_contacts for select to authenticated
  using (public.is_student() or public.is_admin());
create policy "owner manages roommate contacts" on public.roommate_contacts for all to authenticated
  using (exists (select 1 from public.roommate_posts p where p.id = post_id and p.owner_id = auth.uid()))
  with check (exists (select 1 from public.roommate_posts p where p.id = post_id and p.owner_id = auth.uid()));
create policy "admin manages roommate contacts" on public.roommate_contacts for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- edits and resume go back to review; owners cannot self-approve
create or replace function public.protect_roommate_status() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then
    if new.status not in ('pending','paused') then new.status := old.status; end if;
    if new.title is distinct from old.title or new.description is distinct from old.description
       or new.bed_price is distinct from old.bed_price or new.images is distinct from old.images
       or new.area is distinct from old.area then
      new.status := 'pending';
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists trg_protect_roommate_status on public.roommate_posts;
create trigger trg_protect_roommate_status before update on public.roommate_posts
  for each row execute function public.protect_roommate_status();

-- one roommate ad per student (per-user override wins)
create or replace function public.enforce_roommate_limit() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_limit integer; v_count integer;
begin
  if public.is_admin() then return new; end if;
  select coalesce(
    (select p.listing_limit from public.profiles p where p.id = new.owner_id),
    (select (s.value)::text::integer from public.platform_settings s where s.key = 'max_roommate_posts_per_student'),
    1) into v_limit;
  select count(*) into v_count from public.roommate_posts where owner_id = new.owner_id and status <> 'rejected';
  if v_count >= v_limit then
    raise exception 'وصلت للحد المسموح من إعلانات شريك السكن (%)', v_limit;
  end if;
  return new;
end $$;
drop trigger if exists trg_roommate_limit on public.roommate_posts;
create trigger trg_roommate_limit before insert on public.roommate_posts
  for each row execute function public.enforce_roommate_limit();

-- notifications for roommate posts
create or replace function public.on_roommate_created() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.notify_admins('roommate_new', 'إعلان شريك سكن بانتظار المراجعة', new.title, 'admin', new.id);
  return new;
end $$;
drop trigger if exists trg_roommate_created on public.roommate_posts;
create trigger trg_roommate_created after insert on public.roommate_posts
  for each row execute function public.on_roommate_created();

create or replace function public.on_roommate_status_changed() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = old.status then return new; end if;
  insert into public.notifications (user_id, type, title, body, link_view, link_id)
  values (new.owner_id, 'roommate_' || new.status,
          case new.status when 'approved' then 'تم اعتماد إعلان شريك السكن'
                          when 'rejected' then 'تم رفض إعلان شريك السكن'
                          else 'تم إيقاف إعلان شريك السكن' end,
          coalesce(new.admin_note, new.title), 'roommates', new.id);
  return new;
end $$;
drop trigger if exists trg_roommate_status on public.roommate_posts;
create trigger trg_roommate_status after update on public.roommate_posts
  for each row execute function public.on_roommate_status_changed();

-- ---------- provider listing limit (2 by default, per-user override) ----------
create or replace function public.enforce_listing_limit() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_limit integer; v_count integer;
begin
  if public.is_admin() then return new; end if;
  select coalesce(
    (select p.listing_limit from public.profiles p where p.id = new.owner_id),
    (select (s.value)::text::integer from public.platform_settings s where s.key = 'max_listings_per_provider'),
    2) into v_limit;
  select count(*) into v_count from public.listings where owner_id = new.owner_id and status <> 'rejected';
  if v_count >= v_limit then
    raise exception 'وصلت للحد المسموح من الإعلانات (%)', v_limit;
  end if;
  return new;
end $$;
drop trigger if exists trg_listing_limit on public.listings;
create trigger trg_listing_limit before insert on public.listings
  for each row execute function public.enforce_listing_limit();

-- ---------- interest request limit (server side) ----------
create or replace function public.enforce_interest_limit() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_limit integer; v_count integer;
begin
  if public.is_admin() then return new; end if;
  select coalesce(
    (select p.interest_limit from public.profiles p where p.id = new.student_id),
    (select (s.value)::text::integer from public.platform_settings s where s.key = 'max_interest_requests_per_student'),
    1) into v_limit;
  select count(*) into v_count from public.interest_requests
   where student_id = new.student_id and status in ('pending','reviewing','accepted');
  if v_count >= v_limit then
    raise exception 'وصلت للحد المسموح من طلبات الاهتمام (%)', v_limit;
  end if;
  return new;
end $$;
drop trigger if exists trg_interest_limit on public.interest_requests;
create trigger trg_interest_limit before insert on public.interest_requests
  for each row execute function public.enforce_interest_limit();

-- ---------- 4-state notifications with the admin note ----------
create or replace function public.on_request_status_changed() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_owner uuid; v_title text;
begin
  if new.status = old.status then return new; end if;
  select owner_id, title into v_owner, v_title from public.listings where id = new.listing_id;
  insert into public.notifications (user_id, type, title, body, link_view, link_id)
  values (new.student_id, 'request_' || new.status,
          case new.status when 'accepted' then 'تمت الموافقة على طلب اهتمامك'
                          when 'declined' then 'تم رفض طلب اهتمامك'
                          when 'reviewing' then 'طلب اهتمامك تحت المراجعة'
                          else 'تم استلام طلب اهتمامك' end,
          coalesce(nullif(new.admin_note, ''), v_title), 'listing', new.listing_id);
  if v_owner is not null and v_owner <> new.student_id then
    insert into public.notifications (user_id, type, title, body, link_view, link_id)
    values (v_owner, 'request_' || new.status,
            case new.status when 'accepted' then 'الإدارة وافقت على طلب اهتمام بإعلانك'
                            when 'declined' then 'الإدارة رفضت طلب اهتمام بإعلانك'
                            else 'طلب اهتمام قيد المراجعة على إعلانك' end,
            v_title, 'add', new.id);
  end if;
  return new;
end $$;

-- listing decision: carry the admin note to the provider
create or replace function public.on_listing_status_changed() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = old.status then return new; end if;
  insert into public.notifications (user_id, type, title, body, link_view, link_id)
  values (new.owner_id, 'listing_' || new.status,
          case new.status when 'approved' then 'تم اعتماد إعلانك'
                          when 'rejected' then 'تم رفض إعلانك'
                          else 'تم إيقاف إعلانك' end,
          coalesce(nullif(new.admin_note, ''), new.title), 'add', new.id);
  return new;
end $$;

-- ---------- provider sees the student behind an approved request ----------
create or replace function public.get_request_student(p_request_id uuid)
returns table (full_name text, college text, year_level text)
language sql stable security definer set search_path = public as $$
  select p.full_name, p.college, p.year_level
  from public.interest_requests r
  join public.profiles p on p.id = r.student_id
  where r.id = p_request_id
    and (public.is_admin()
      or exists (select 1 from public.listings l
                 where l.id = r.listing_id and l.owner_id = auth.uid() and r.status = 'accepted'));
$$;
grant execute on function public.get_request_student(uuid) to authenticated;

-- ---------- settings ----------
insert into public.platform_settings (key, value) values
  ('max_roommate_posts_per_student', '1'::jsonb),
  ('support_whatsapp', '"201080776894"'::jsonb)
on conflict (key) do nothing;
