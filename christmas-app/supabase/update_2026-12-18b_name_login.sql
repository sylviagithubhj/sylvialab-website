-- 이메일 없이 "이름 + 입장 코드"로 들어오게 바꾸는 업데이트 (여러 번 실행해도 괜찮아요)

-- 1. 이메일은 선택 사항으로, 로그인용 주소(login_email)는 자동으로 만들어요
alter table public.roster alter column email drop not null;
alter table public.roster add column if not exists login_email text;

create or replace function public.set_login_email() returns trigger
language plpgsql as $$
begin
  if new.email is not null then new.email := lower(trim(new.email)); end if;
  if new.email = '' then new.email := null; end if;
  new.name := trim(new.name);
  if tg_op = 'INSERT' or new.email is distinct from old.email then
    new.login_email := coalesce(new.email, 's' || substr(replace(new.id::text, '-', ''), 1, 16) || '@students.sylvialab.kr');
  end if;
  return new;
end $$;

drop trigger if exists roster_login_email on public.roster;
create trigger roster_login_email before insert or update on public.roster
for each row execute function public.set_login_email();

update public.roster set login_email = coalesce(email, 's' || substr(replace(id::text, '-', ''), 1, 16) || '@students.sylvialab.kr') where login_email is null;
alter table public.roster alter column login_email set not null;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'roster_login_email_key') then
    alter table public.roster add constraint roster_login_email_key unique (login_email);
  end if;
end $$;

-- 2. 이름 + 코드가 맞으면 로그인용 주소를 알려줘요 (틀리면 아무것도 알려주지 않아요)
create or replace function public.resolve_login(p_name text, p_code text) returns text
language plpgsql volatile security definer set search_path = public as $$
declare v_key text := lower(regexp_replace(coalesce(p_name, ''), '\s', '', 'g')); v text;
begin
  if (select count(*) from public.access_attempts where email = v_key and at > now() - interval '10 minutes') >= 10 then
    raise exception 'too_many_attempts';
  end if;
  select login_email into v from public.roster
   where lower(regexp_replace(name, '\s', '', 'g')) = v_key and access_code = upper(trim(coalesce(p_code, '')))
   limit 1;
  if v is null then insert into public.access_attempts (email) values (v_key); end if;
  return v;
end $$;
revoke execute on function public.resolve_login(text, text) from public;
grant execute on function public.resolve_login(text, text) to anon, authenticated;

-- 3. 로그인 후 명단 연결은 login_email 기준으로
create or replace function public.claim_profile(p_code text default null)
returns table (roster_id uuid, name text, role text)
language plpgsql security definer set search_path = public as $$
declare
  v_email text := lower(auth.jwt() ->> 'email');
  r public.roster;
  v_email_verified boolean;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if exists (select 1 from public.profiles where id = auth.uid()) then
    return query select ro.id, ro.name, ro.role from public.profiles p join public.roster ro on ro.id = p.roster_id where p.id = auth.uid();
    return;
  end if;
  select * into r from public.roster where login_email = v_email;
  if not found then raise exception 'not_registered'; end if;
  v_email_verified := exists (select 1 from jsonb_array_elements(coalesce(auth.jwt() -> 'amr', '[]'::jsonb)) e
                              where e ->> 'method' in ('otp', 'magiclink'));
  if not v_email_verified and upper(trim(coalesce(p_code, ''))) <> r.access_code then
    raise exception 'bad_code';
  end if;
  if exists (select 1 from public.profiles where profiles.roster_id = r.id) then
    raise exception 'already_claimed';
  end if;
  insert into public.profiles (id, roster_id) values (auth.uid(), r.id);
  return query select r.id, r.name, r.role;
end $$;

-- 4. 관리자 화면: 이메일 없는 학생도 보이게
drop function if exists public.admin_overview();
create function public.admin_overview()
returns table (roster_id uuid, name text, email text, role text, access_code text, joined boolean,
               wish_done boolean, santa_done boolean, has_assignment boolean, note text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admin_only'; end if;
  return query select r.id, r.name, coalesce(r.email, ''), r.role, r.access_code,
    exists (select 1 from public.profiles p where p.roster_id = r.id),
    exists (select 1 from public.ornaments o where o.author_rid = r.id and o.kind = 'wish' and o.status = 'done'),
    exists (select 1 from public.santa_letters s where s.giver_rid = r.id and s.status = 'sealed'),
    exists (select 1 from public.santa_assignments a where a.giver_rid = r.id),
    coalesce((select n.note from public.instructor_notes n where n.roster_id = r.id), '')
  from public.roster r order by r.role desc, r.name;
end $$;
revoke execute on function public.admin_overview() from public, anon;
grant execute on function public.admin_overview() to authenticated;

-- 명단의 로그인용 주소는 관리자 외에는 바꿀 수 없어요 (roster 자체가 관리자 전용)
