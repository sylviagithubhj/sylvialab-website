-- 12월 11일 이전 버전의 schema.sql을 이미 실행했다면 이 파일만 한 번 더 실행하세요.
-- (처음 설치라면 schema.sql에 이미 들어 있어서 실행하지 않아도 돼요. 여러 번 실행해도 괜찮아요.)
create table if not exists public.access_attempts (
  email text not null,
  at    timestamptz not null default now()
);
alter table public.access_attempts enable row level security;
revoke all on public.access_attempts from anon, authenticated;

create or replace function public.check_access(p_email text, p_code text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare v_email text := lower(trim(coalesce(p_email, ''))); ok boolean;
begin
  if (select count(*) from public.access_attempts where email = v_email and at > now() - interval '10 minutes') >= 10 then
    raise exception 'too_many_attempts';
  end if;
  ok := exists (select 1 from public.roster where email = v_email and access_code = upper(trim(coalesce(p_code, ''))));
  if not ok then insert into public.access_attempts (email) values (v_email); end if;
  return ok;
end $$;

revoke execute on function public.check_access(text, text) from public;
grant execute on function public.check_access(text, text) to anon, authenticated;

create or replace function public.gen_access_code() returns text
language sql volatile set search_path = public, extensions as $$
  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + (get_byte(b, i) % 32), 1), '')
  from (select gen_random_bytes(8) b) x, generate_series(0, 7) i
$$;
