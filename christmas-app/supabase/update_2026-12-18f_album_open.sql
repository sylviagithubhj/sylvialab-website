-- 공동 앨범은 올리자마자 모두가 볼 수 있어요 (편지·오너먼트는 그대로 공개일까지 봉인). 여러 번 실행해도 괜찮아요.
create or replace function public.can_read_parent(p_type text, p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_member() and (
    public.owns_parent(p_type, p_id)
    or (p_type = 'album' and exists (select 1 from public.album_posts where id = p_id and not hidden))
    or (public.revealed() and case p_type
      when 'ornament' then exists (select 1 from public.ornaments where id = p_id and status = 'done' and visibility = 'public' and not hidden)
      when 'letter'   then exists (select 1 from public.letters where id = p_id and status = 'sealed' and recipient_rid = public.my_rid())
      when 'santa'    then exists (select 1 from public.santa_letters s join public.santa_assignments a on a.giver_rid = s.giver_rid
                                   where s.id = p_id and s.status = 'sealed' and a.receiver_rid = public.my_rid())
      else false end))
$$;

create or replace function public.album_wall()
returns table (id uuid, category text, title text, story text, taken_on date, author_name text,
               tags text[], photo_count int, wall_x real, wall_tilt real, is_mine boolean, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare me uuid := public.my_rid();
begin
  if me is null then raise exception 'not_member'; end if;
  return query select p.id, p.category, p.title, p.story, p.taken_on,
      case when p.anonymous then null else r.name end,
      coalesce((select array_agg(tr.name order by tr.name) from public.album_tags t join public.roster tr on tr.id = t.tagged_rid
                where t.post_id = p.id and t.approved), '{}'),
      (select count(*)::int from public.attachments a where a.parent_type = 'album' and a.parent_id = p.id),
      p.wall_x, p.wall_tilt, p.author_rid = me, p.created_at
    from public.album_posts p join public.roster r on r.id = p.author_rid
    where not p.hidden order by p.created_at;
end $$;

-- 앨범 신고 화면에서는 공개 전에도 제목을 볼 수 있게
create or replace function public.admin_reports()
returns table (id uuid, target_type text, target_id uuid, reason text, resolved boolean, preview text, hidden boolean, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admin_only'; end if;
  return query select rp.id, rp.target_type, rp.target_id, rp.reason, rp.resolved,
    case rp.target_type
      when 'ornament' then case when public.revealed() then (select o.content from public.ornaments o where o.id = rp.target_id and o.visibility = 'public') end
      else (select p.title from public.album_posts p where p.id = rp.target_id) end,
    case rp.target_type when 'ornament' then (select o.hidden from public.ornaments o where o.id = rp.target_id)
                        else (select p.hidden from public.album_posts p where p.id = rp.target_id) end,
    rp.created_at
  from public.reports rp order by rp.resolved, rp.created_at desc;
end $$;
