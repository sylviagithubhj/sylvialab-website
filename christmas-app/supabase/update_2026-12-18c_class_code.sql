-- 개인 코드 없이 "이름 + 반 공통 코드 + 내 이메일/비밀번호"로 들어오게 바꾸는 업데이트
-- 그리고 공개일을 2027년 1월 31일 오전 9시로 바꿔요. (여러 번 실행해도 괜찮아요)

alter table public.event_settings add column if not exists class_code text;
update public.event_settings set class_code = public.gen_access_code() where id = 1 and class_code is null;
alter table public.event_settings alter column reveal_at set default '2027-01-31 09:00:00+09';
update public.event_settings set reveal_at = '2027-01-31 09:00:00+09' where id = 1 and reveal_at = '2026-12-25 09:00:00+09';

-- 학생에게는 반 코드가 보이지 않도록 설정 읽기는 공개일 정보만
revoke select on public.event_settings from authenticated;
grant select (id, reveal_at, santa_assigned_at, updated_at) on public.event_settings to authenticated;

-- 이름 비교: 띄어쓰기와 괄호 표시(예: 김보민(B))는 무시해요
create or replace function public.norm_name(p text) returns text
language sql immutable as $$
  select lower(regexp_replace(regexp_replace(coalesce(p, ''), '\([^)]*\)', '', 'g'), '\s', '', 'g'))
$$;

-- 처음 들어오기 전에 확인: ok / bad_code / no_name / taken
create or replace function public.join_check(p_name text, p_class_code text) returns text
language plpgsql volatile security definer set search_path = public as $$
declare v_key text := 'join:' || public.norm_name(p_name);
begin
  if (select count(*) from public.access_attempts where email = v_key and at > now() - interval '10 minutes') >= 10 then
    raise exception 'too_many_attempts';
  end if;
  if upper(trim(coalesce(p_class_code, ''))) <> (select class_code from public.event_settings where id = 1) then
    insert into public.access_attempts (email) values (v_key);
    return 'bad_code';
  end if;
  if not exists (select 1 from public.roster where public.norm_name(name) = public.norm_name(p_name)) then
    insert into public.access_attempts (email) values (v_key);
    return 'no_name';
  end if;
  if not exists (select 1 from public.roster r where public.norm_name(r.name) = public.norm_name(p_name)
                 and not exists (select 1 from public.profiles p where p.roster_id = r.id)) then
    return 'taken';
  end if;
  return 'ok';
end $$;

-- 로그인한 계정을 이름에 연결해요 (반 코드가 맞고, 아직 아무도 연결하지 않은 이름만)
create or replace function public.claim_by_name(p_name text, p_class_code text)
returns table (roster_id uuid, name text, role text)
language plpgsql security definer set search_path = public as $$
declare r public.roster;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if exists (select 1 from public.profiles where id = auth.uid()) then
    return query select ro.id, ro.name, ro.role from public.profiles p join public.roster ro on ro.id = p.roster_id where p.id = auth.uid();
    return;
  end if;
  if upper(trim(coalesce(p_class_code, ''))) <> (select class_code from public.event_settings where id = 1) then
    raise exception 'bad_class_code';
  end if;
  select * into r from public.roster ro
   where ro.role = 'student' and public.norm_name(ro.name) = public.norm_name(p_name)
     and not exists (select 1 from public.profiles p where p.roster_id = ro.id)
   order by ro.created_at limit 1;
  if not found then
    -- 관리자(강사) 이름은 명단에 등록된 이메일로 들어온 경우에만 연결돼요
    select * into r from public.roster ro
     where ro.role = 'admin' and public.norm_name(ro.name) = public.norm_name(p_name)
       and ro.login_email = lower(auth.jwt() ->> 'email')
       and not exists (select 1 from public.profiles p where p.roster_id = ro.id)
     limit 1;
  end if;
  if not found then
    if exists (select 1 from public.roster ro where ro.role = 'student' and public.norm_name(ro.name) = public.norm_name(p_name)) then raise exception 'already_claimed'; end if;
    raise exception 'not_registered';
  end if;
  insert into public.profiles (id, roster_id) values (auth.uid(), r.id);
  return query select r.id, r.name, r.role;
end $$;

-- 관리자: 반 코드 보기·바꾸기, 잘못 연결된 이름 풀기
create or replace function public.admin_class_code() returns text
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admin_only'; end if;
  return (select class_code from public.event_settings where id = 1);
end $$;

create or replace function public.admin_set_class_code(p_code text) returns text
language plpgsql security definer set search_path = public as $$
declare v text := upper(regexp_replace(coalesce(p_code, ''), '\s', '', 'g'));
begin
  if not public.is_admin() then raise exception 'admin_only'; end if;
  if char_length(v) < 4 then v := public.gen_access_code(); end if;
  update public.event_settings set class_code = v, updated_at = now() where id = 1;
  return v;
end $$;

create or replace function public.admin_unlink(p_roster uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admin_only'; end if;
  if exists (select 1 from public.roster where id = p_roster and role = 'admin') then raise exception 'cannot_unlink_admin'; end if;
  delete from public.profiles where roster_id = p_roster;
end $$;

revoke execute on function public.join_check(text, text) from public;
grant execute on function public.join_check(text, text) to anon, authenticated;
revoke execute on function public.claim_by_name(text, text), public.admin_class_code(), public.admin_set_class_code(text), public.admin_unlink(uuid), public.norm_name(text) from public, anon;
grant execute on function public.claim_by_name(text, text), public.admin_class_code(), public.admin_set_class_code(text), public.admin_unlink(uuid), public.norm_name(text) to authenticated;
