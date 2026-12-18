-- 강사님도 시크릿 산타에 참여하도록 (명단 전체로 배정). 여러 번 실행해도 괜찮아요.
create or replace function public.admin_assign_santa(p_force boolean default false) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.is_admin() then raise exception 'admin_only'; end if;
  if public.revealed() then raise exception '공개 시각 이후에는 다시 배정할 수 없어요.'; end if;
  select count(*) into n from public.roster;
  if n < 2 then raise exception '2명 이상 있어야 배정할 수 있어요.'; end if;
  if not p_force and exists (select 1 from public.santa_letters) then
    raise exception 'santa_letters_exist';
  end if;
  delete from public.santa_assignments where true;
  with s as (select id, row_number() over (order by random()) rn from public.roster)
  insert into public.santa_assignments (giver_rid, receiver_rid)
  select a.id, b.id from s a join s b on b.rn = (a.rn % n) + 1;
  update public.event_settings set santa_assigned_at = now() where id = 1;
  return n;
end $$;

create or replace function public.admin_santa_check()
returns table (students int, givers int, unique_receivers int, self_assigned int, unassigned int,
               waiting_receivers text[])
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admin_only'; end if;
  return query select
    (select count(*)::int from public.roster),
    (select count(*)::int from public.santa_assignments),
    (select count(distinct receiver_rid)::int from public.santa_assignments),
    (select count(*)::int from public.santa_assignments where giver_rid = receiver_rid),
    (select count(*)::int from public.roster r
       where not exists (select 1 from public.santa_assignments a where a.giver_rid = r.id)
          or not exists (select 1 from public.santa_assignments a where a.receiver_rid = r.id)),
    coalesce((select array_agg(rr.name order by rr.name) from public.santa_assignments a
       join public.roster rr on rr.id = a.receiver_rid
       where not exists (select 1 from public.santa_letters s where s.giver_rid = a.giver_rid and s.status = 'sealed')), '{}');
end $$;
