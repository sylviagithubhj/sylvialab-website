-- 같은 질문에 오너먼트를 여러 개 달 수 있게 (한 사람당 최대 40개). 여러 번 실행해도 괜찮아요.
alter table public.ornaments drop constraint if exists ornaments_author_rid_kind_key;

create or replace function public.limit_ornaments() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.ornaments where author_rid = new.author_rid) >= 40 then
    raise exception '오너먼트는 한 사람당 40개까지 달 수 있어요.';
  end if;
  return new;
end $$;
drop trigger if exists ornaments_limit on public.ornaments;
create trigger ornaments_limit before insert on public.ornaments
for each row execute function public.limit_ornaments();
