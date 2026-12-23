-- 2026-12-23: 편지가 사라지거나 엉뚱하게 열리지 않도록 지키는 장치 (여러 번 실행해도 안전)

-- 1) 지워지는 글은 모두 비공개 보관함에 먼저 복사해 둔다 (어떤 경로로 지워지든 되살릴 수 있게)
create schema if not exists private;
revoke all on schema private from public;
revoke all on schema private from anon, authenticated;

create table if not exists private.deleted_archive (
  id          bigserial primary key,
  table_name  text not null,
  row_data    jsonb not null,
  deleted_at  timestamptz not null default now(),
  deleted_by  uuid default auth.uid()
);
revoke all on private.deleted_archive from public, anon, authenticated;

create or replace function private.archive_deleted() returns trigger
language plpgsql security definer set search_path = public, private as $$
begin
  insert into private.deleted_archive (table_name, row_data) values (tg_table_name, to_jsonb(old));
  return old;
end $$;
revoke all on function private.archive_deleted() from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['letters','santa_letters','future_letters','ornaments','album_posts','instructor_letter','instructor_notes','attachments'] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop trigger if exists zz_archive_deleted on public.%I', t);
      execute format('create trigger zz_archive_deleted before delete on public.%I for each row execute function private.archive_deleted()', t);
    end if;
  end loop;
end $$;

-- 2) 편지·산타 짝·글이 있는 사람은 명단에서 지울 수 없다 (지우면 남이 써 준 편지까지 함께 사라지기 때문)
create or replace function public.guard_roster_delete() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.letters where sender_rid = old.id or recipient_rid = old.id)
     or exists (select 1 from public.santa_assignments where giver_rid = old.id or receiver_rid = old.id)
     or exists (select 1 from public.santa_letters where giver_rid = old.id)
     or exists (select 1 from public.future_letters where author_rid = old.id)
     or exists (select 1 from public.ornaments where author_rid = old.id)
     or exists (select 1 from public.album_posts where author_rid = old.id) then
    raise exception 'roster_has_content';
  end if;
  return old;
end $$;
drop trigger if exists roster_guard_delete on public.roster;
create trigger roster_guard_delete before delete on public.roster for each row execute function public.guard_roster_delete();

-- 3) 산타 편지가 하나라도 있으면 산타를 다시 섞을 수 없다 (편지가 엉뚱한 사람에게 가지 않게)
create or replace function public.admin_assign_santa(p_force boolean default false) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.is_admin() then raise exception 'admin_only'; end if;
  if public.revealed() then raise exception '공개 시각 이후에는 다시 배정할 수 없어요.'; end if;
  if exists (select 1 from public.santa_letters) then raise exception 'santa_letters_exist'; end if;
  select count(*) into n from public.roster where in_santa;
  if n < 2 then raise exception '2명 이상 있어야 배정할 수 있어요.'; end if;
  delete from public.santa_assignments where true;
  with s as (select id, row_number() over (order by random()) rn from public.roster where in_santa)
  insert into public.santa_assignments (giver_rid, receiver_rid)
  select a.id, b.id from s a join s b on b.rn = (a.rn % n) + 1;
  update public.event_settings set santa_assigned_at = now() where id = 1;
  return n;
end $$;

-- 4) 공개 시각은 이미 지난 시각으로 바꿀 수 없다 (잘못 눌러서 바로 열리지 않게)
create or replace function public.admin_set_reveal(p_at timestamptz) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admin_only'; end if;
  if p_at is null then raise exception 'reveal_invalid'; end if;
  if not public.revealed() and p_at <= now() + interval '1 minute' then raise exception 'reveal_in_past'; end if;
  update public.event_settings set reveal_at = p_at, updated_at = now() where id = 1;
end $$;
