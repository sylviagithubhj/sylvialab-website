-- =====================================================================
-- Dear, Our Christmas — Supabase 데이터베이스 전체 설정
-- Supabase 대시보드 > SQL Editor 에 이 파일 전체를 붙여 넣고 Run 하세요.
-- 한 번만 실행하면 됩니다. (다시 실행하면 이미 있는 테이블 때문에 오류가 나요)
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- 1. 명단 / 프로필 / 설정
-- ---------------------------------------------------------------------

create or replace function public.gen_access_code() returns text
language sql volatile set search_path = public, extensions as $$
  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + (get_byte(b, i) % 32), 1), '')
  from (select gen_random_bytes(8) b) x, generate_series(0, 7) i
$$;

create table public.roster (
  id          uuid primary key default gen_random_uuid(),
  email       text not null unique check (email = lower(trim(email)) and email like '%@%'),
  name        text not null check (char_length(name) between 1 and 40),
  role        text not null default 'student' check (role in ('student', 'admin')),
  access_code text not null default public.gen_access_code(),
  created_at  timestamptz not null default now()
);

-- 로그인한 계정(auth.users) ↔ 명단 연결
create table public.profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  roster_id  uuid not null unique references public.roster(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.event_settings (
  id         int primary key default 1 check (id = 1),
  reveal_at  timestamptz not null default '2026-12-31 09:00:00+09',
  santa_assigned_at timestamptz,
  updated_at timestamptz not null default now()
);
insert into public.event_settings (id) values (1);

-- 강사님 편지 (공통 + 학생별 한두 문장). 공개 전에는 관리자만 볼 수 있어요.
create table public.instructor_letter (
  id         int primary key default 1 check (id = 1),
  content    text not null default '' check (char_length(content) <= 3000),
  updated_at timestamptz not null default now()
);
insert into public.instructor_letter (id) values (1);

create table public.instructor_notes (
  roster_id  uuid primary key references public.roster(id) on delete cascade,
  note       text not null default '' check (char_length(note) <= 600),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 2. 권한 도우미 함수
-- ---------------------------------------------------------------------

create or replace function public.my_rid() returns uuid
language sql stable security definer set search_path = public as $$
  select roster_id from public.profiles where id = auth.uid()
$$;

create or replace function public.is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select public.my_rid() is not null
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.roster r join public.profiles p on p.roster_id = r.id
                 where p.id = auth.uid() and r.role = 'admin')
$$;

-- 공개 여부는 항상 서버(데이터베이스) 시간으로 판단해요.
create or replace function public.revealed() returns boolean
language sql stable security definer set search_path = public as $$
  select now() >= (select reveal_at from public.event_settings where id = 1)
$$;

create or replace function public.is_roster_id(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.roster where id = p)
$$;

-- ---------------------------------------------------------------------
-- 3. 오너먼트 (+ 가벼운 질문들도 같은 테이블)
-- ---------------------------------------------------------------------

create table public.ornaments (
  id               uuid primary key default gen_random_uuid(),
  author_rid       uuid not null default public.my_rid() references public.roster(id) on delete cascade,
  kind             text not null check (kind in
                     ('wish','praise','moment','leave','together',
                      'meme','quote','emoji3','prophecy','ability','song')),
  content          text not null default '' check (char_length(content) <= 300),
  shape            text not null default 'round' check (shape in ('round','star','heart','snowflake','ribbon','bell','gingerbread','gift')),
  color            text not null default 'red' check (color in ('red','gold','pink','blue','silver','ivory')),
  finish           text not null default 'matte' check (finish in ('matte','glitter','glass','velvet')),
  pattern          text not null default 'simple' check (pattern in ('dot','stripe','snow','check','simple')),
  emoji            text not null default '' check (char_length(emoji) <= 8),
  anonymous        boolean not null default false,
  show_name_before boolean not null default false,
  visibility       text not null default 'public' check (visibility in ('public','private')),
  status           text not null default 'draft' check (status in ('draft','done')),
  pos_x            real check (pos_x between 0 and 1),
  pos_y            real check (pos_y between 0 and 1),
  hidden           boolean not null default false,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (author_rid, kind)
);

-- 트리에 보여 줄 "장식 정보만" 담는 별도 테이블 (실시간 전송용)
-- 내용, 사진, 실제 작성자 ID 는 절대 들어가지 않아요.
create table public.tree_decor (
  ornament_id  uuid primary key references public.ornaments(id) on delete cascade,
  kind         text not null,
  shape        text not null,
  color        text not null,
  finish       text not null,
  pattern      text not null,
  emoji        text not null,
  pos_x        real,
  pos_y        real,
  display_name text,
  created_at   timestamptz not null default now()
);

create or replace function public.sync_tree_decor() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_name text;
begin
  if tg_op = 'DELETE' then
    delete from public.tree_decor where ornament_id = old.id;
    return old;
  end if;
  if new.status = 'done' and new.visibility = 'public' and not new.hidden then
    v_name := case when new.show_name_before and not new.anonymous
                   then (select name from public.roster where id = new.author_rid) end;
    insert into public.tree_decor (ornament_id, kind, shape, color, finish, pattern, emoji, pos_x, pos_y, display_name)
    values (new.id, new.kind, new.shape, new.color, new.finish, new.pattern, new.emoji, new.pos_x, new.pos_y, v_name)
    on conflict (ornament_id) do update set
      kind = excluded.kind, shape = excluded.shape, color = excluded.color, finish = excluded.finish,
      pattern = excluded.pattern, emoji = excluded.emoji, pos_x = excluded.pos_x, pos_y = excluded.pos_y,
      display_name = excluded.display_name;
  else
    delete from public.tree_decor where ornament_id = new.id;
  end if;
  return new;
end $$;

create trigger ornaments_decor after insert or update or delete on public.ornaments
for each row execute function public.sync_tree_decor();

create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at := now(); return new; end $$;

create trigger ornaments_touch before update on public.ornaments
for each row execute function public.touch_updated_at();

create table public.reactions (
  roster_id   uuid not null default public.my_rid() references public.roster(id) on delete cascade,
  ornament_id uuid not null references public.ornaments(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (roster_id, ornament_id)
);

-- ---------------------------------------------------------------------
-- 4. 편지 / 시크릿 산타 / 미래의 나에게
-- ---------------------------------------------------------------------

create table public.letters (
  id            uuid primary key default gen_random_uuid(),
  sender_rid    uuid not null default public.my_rid() references public.roster(id) on delete cascade,
  recipient_rid uuid not null references public.roster(id) on delete cascade,
  letter_type   text not null default 'free' check (letter_type in ('thanks','cool','cheer','friend','nextyear','free')),
  content       text not null default '' check (char_length(content) <= 1500),
  paper         text not null default 'ivory' check (paper in ('ivory','snow','kraft','rose','mint','night')),
  theme         text not null default 'classic' check (theme in ('classic','pine','starry','candy','vintage')),
  envelope      text not null default 'burgundy' check (envelope in ('burgundy','forest','ivory','navy','gold')),
  stamp         text not null default 'tree' check (stamp in ('tree','star','deer','snowman','bell','gift')),
  wax           text not null default 'gold' check (wax in ('gold','red','green','silver')),
  stickers      text[] not null default '{}' check (cardinality(stickers) <= 8),
  anonymous     boolean not null default false,
  status        text not null default 'draft' check (status in ('draft','sealed')),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check (sender_rid <> recipient_rid)
);
create trigger letters_touch before update on public.letters
for each row execute function public.touch_updated_at();

create table public.santa_assignments (
  giver_rid    uuid primary key references public.roster(id) on delete cascade,
  receiver_rid uuid not null unique references public.roster(id) on delete cascade,
  created_at   timestamptz not null default now(),
  check (giver_rid <> receiver_rid)
);

create table public.santa_letters (
  id         uuid primary key default gen_random_uuid(),
  giver_rid  uuid not null unique default public.my_rid() references public.santa_assignments(giver_rid) on delete cascade,
  content    text not null default '' check (char_length(content) <= 1500),
  gift       text check (gift in ('confidence','courage','luck','rest','pass','happiness','colleague','newstart')),
  anonymous  boolean not null default true,
  status     text not null default 'draft' check (status in ('draft','sealed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger santa_touch before update on public.santa_letters
for each row execute function public.touch_updated_at();

create table public.future_letters (
  id         uuid primary key default gen_random_uuid(),
  author_rid uuid not null unique default public.my_rid() references public.roster(id) on delete cascade,
  content    text not null default '' check (char_length(content) <= 2000),
  status     text not null default 'draft' check (status in ('draft','sealed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger future_touch before update on public.future_letters
for each row execute function public.touch_updated_at();

create table public.mail_reads (
  roster_id  uuid not null default public.my_rid() references public.roster(id) on delete cascade,
  item_id    text not null,
  read_at    timestamptz not null default now(),
  primary key (roster_id, item_id)
);

-- ---------------------------------------------------------------------
-- 5. 공동 앨범
-- ---------------------------------------------------------------------

create table public.album_posts (
  id          uuid primary key default gen_random_uuid(),
  author_rid  uuid not null default public.my_rid() references public.roster(id) on delete cascade,
  category    text not null check (category in ('first_meet','project','laugh','team','remember','meme','free')),
  title       text not null check (char_length(title) between 1 and 60),
  story       text not null default '' check (char_length(story) <= 300),
  taken_on    date,
  anonymous   boolean not null default false,
  wall_x      real check (wall_x between 0 and 1),
  wall_tilt   real check (wall_tilt between -12 and 12),
  hidden      boolean not null default false,
  created_at  timestamptz not null default now()
);

create table public.album_tags (
  post_id    uuid not null references public.album_posts(id) on delete cascade,
  tagged_rid uuid not null references public.roster(id) on delete cascade,
  approved   boolean,            -- null: 대기, true: 동의, false: 거절
  primary key (post_id, tagged_rid)
);

create table public.reports (
  id          uuid primary key default gen_random_uuid(),
  reporter_rid uuid not null default public.my_rid() references public.roster(id) on delete cascade,
  target_type text not null check (target_type in ('ornament','album')),
  target_id   uuid not null,
  reason      text not null default '' check (char_length(reason) <= 300),
  resolved    boolean not null default false,
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 6. 첨부 사진
-- ---------------------------------------------------------------------

create table public.attachments (
  id           uuid primary key default gen_random_uuid(),
  uploader_id  uuid not null default public.my_rid() references public.roster(id) on delete cascade,
  parent_type  text not null check (parent_type in ('ornament','letter','santa','future','album')),
  parent_id    uuid not null,
  storage_path text not null unique,
  file_type    text not null check (file_type in ('image/jpeg','image/png','image/webp','image/gif')),
  file_size    int  not null check (file_size > 0 and file_size <= 10485760),
  caption      text not null default '' check (char_length(caption) <= 100),
  sort_order   int  not null default 0,
  created_at   timestamptz not null default now()
);
create index attachments_parent on public.attachments (parent_type, parent_id);

-- 내가 이 콘텐츠의 주인인가 (사진을 붙일 수 있는가)
create or replace function public.owns_parent(p_type text, p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select case p_type
    when 'ornament' then exists (select 1 from public.ornaments where id = p_id and author_rid = public.my_rid())
    when 'letter'   then exists (select 1 from public.letters where id = p_id and sender_rid = public.my_rid())
    when 'santa'    then exists (select 1 from public.santa_letters where id = p_id and giver_rid = public.my_rid())
    when 'future'   then exists (select 1 from public.future_letters where id = p_id and author_rid = public.my_rid())
    when 'album'    then exists (select 1 from public.album_posts where id = p_id and author_rid = public.my_rid())
    else false end
$$;

-- 원본 콘텐츠의 공개 범위와 공개 시각을 그대로 따르는 열람 권한
create or replace function public.can_read_parent(p_type text, p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_member() and (
    public.owns_parent(p_type, p_id) or (public.revealed() and case p_type
      when 'ornament' then exists (select 1 from public.ornaments where id = p_id and status = 'done' and visibility = 'public' and not hidden)
      when 'letter'   then exists (select 1 from public.letters where id = p_id and status = 'sealed' and recipient_rid = public.my_rid())
      when 'santa'    then exists (select 1 from public.santa_letters s join public.santa_assignments a on a.giver_rid = s.giver_rid
                                   where s.id = p_id and s.status = 'sealed' and a.receiver_rid = public.my_rid())
      when 'album'    then exists (select 1 from public.album_posts where id = p_id and not hidden)
      else false end))
$$;

create or replace function public.path_parent_owned(p_name text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare parts text[] := string_to_array(p_name, '/');
begin
  if array_length(parts, 1) <> 3 then return false; end if;
  return public.owns_parent(parts[1], parts[2]::uuid);
exception when others then return false;
end $$;

create or replace function public.can_read_object(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.attachments a where a.storage_path = p_name
                 and (a.uploader_id = public.my_rid() or public.can_read_parent(a.parent_type, a.parent_id)))
$$;

create or replace function public.check_attachment() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.attachments where parent_type = new.parent_type and parent_id = new.parent_id) >= 5 then
    raise exception '사진은 콘텐츠 하나에 최대 5장까지 첨부할 수 있어요.';
  end if;
  if new.storage_path not like new.parent_type || '/' || new.parent_id || '/%' then
    raise exception 'invalid_storage_path';
  end if;
  return new;
end $$;
create trigger attachments_check before insert on public.attachments
for each row execute function public.check_attachment();

-- 콘텐츠가 지워지면 연결된 첨부 기록도 지워요 (파일 자체는 앱이 먼저 지워요)
create or replace function public.cleanup_attachments() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from public.attachments where parent_type = tg_argv[0] and parent_id = old.id;
  return old;
end $$;
create trigger ornaments_cleanup after delete on public.ornaments for each row execute function public.cleanup_attachments('ornament');
create trigger letters_cleanup   after delete on public.letters   for each row execute function public.cleanup_attachments('letter');
create trigger santa_cleanup     after delete on public.santa_letters for each row execute function public.cleanup_attachments('santa');
create trigger future_cleanup    after delete on public.future_letters for each row execute function public.cleanup_attachments('future');
create trigger album_cleanup     after delete on public.album_posts for each row execute function public.cleanup_attachments('album');

-- ---------------------------------------------------------------------
-- 7. Row Level Security
-- ---------------------------------------------------------------------

alter table public.roster            enable row level security;
alter table public.profiles          enable row level security;
alter table public.event_settings    enable row level security;
alter table public.instructor_letter enable row level security;
alter table public.instructor_notes  enable row level security;
alter table public.ornaments         enable row level security;
alter table public.tree_decor        enable row level security;
alter table public.reactions         enable row level security;
alter table public.letters           enable row level security;
alter table public.santa_assignments enable row level security;
alter table public.santa_letters     enable row level security;
alter table public.future_letters    enable row level security;
alter table public.mail_reads        enable row level security;
alter table public.album_posts       enable row level security;
alter table public.album_tags        enable row level security;
alter table public.reports           enable row level security;
alter table public.attachments       enable row level security;

-- 기본 권한을 모두 거둔 뒤, 필요한 것만 다시 열어요.
revoke all on all tables in schema public from anon, authenticated;

-- 명단: 관리자만 (학생은 classmates() 함수로 이름만 봐요)
grant select, insert, update, delete on public.roster to authenticated;
create policy roster_admin on public.roster for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

grant select on public.profiles to authenticated;
create policy profiles_self on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());

grant select on public.event_settings to authenticated;
create policy settings_read on public.event_settings for select to authenticated using (public.is_member());

grant select, update on public.instructor_letter, public.instructor_notes to authenticated;
grant insert, delete on public.instructor_notes to authenticated;
create policy il_admin on public.instructor_letter for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy in_admin on public.instructor_notes  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- 오너먼트: 내 것만. 다른 사람 것은 public_ornaments() 로만.
grant select, delete on public.ornaments to authenticated;
grant insert (kind, content, shape, color, finish, pattern, emoji, anonymous, show_name_before, visibility, status, pos_x, pos_y)
  on public.ornaments to authenticated;
grant update (content, shape, color, finish, pattern, emoji, anonymous, show_name_before, visibility, status, pos_x, pos_y)
  on public.ornaments to authenticated;
create policy orn_select on public.ornaments for select to authenticated using (author_rid = public.my_rid());
create policy orn_insert on public.ornaments for insert to authenticated
  with check (author_rid = public.my_rid() and not public.revealed());
create policy orn_update on public.ornaments for update to authenticated
  using (author_rid = public.my_rid() and not public.revealed())
  with check (author_rid = public.my_rid() and not public.revealed());
create policy orn_delete on public.ornaments for delete to authenticated
  using (author_rid = public.my_rid() and not public.revealed());

grant select on public.tree_decor to authenticated;
create policy decor_read on public.tree_decor for select to authenticated using (public.is_member());

grant select, insert, delete on public.reactions to authenticated;
create policy react_select on public.reactions for select to authenticated using (roster_id = public.my_rid());
create policy react_insert on public.reactions for insert to authenticated
  with check (roster_id = public.my_rid() and public.can_read_parent('ornament', ornament_id) and public.revealed());
create policy react_delete on public.reactions for delete to authenticated using (roster_id = public.my_rid());

-- 편지: 보낸 사람만 직접 조회. 받은 편지는 my_mailbox() 로만.
grant select, delete on public.letters to authenticated;
grant insert (recipient_rid, letter_type, content, paper, theme, envelope, stamp, wax, stickers, anonymous, status) on public.letters to authenticated;
grant update (recipient_rid, letter_type, content, paper, theme, envelope, stamp, wax, stickers, anonymous, status) on public.letters to authenticated;
create policy let_select on public.letters for select to authenticated using (sender_rid = public.my_rid());
create policy let_insert on public.letters for insert to authenticated
  with check (sender_rid = public.my_rid() and public.is_roster_id(recipient_rid) and not public.revealed());
create policy let_update on public.letters for update to authenticated
  using (sender_rid = public.my_rid() and not public.revealed())
  with check (sender_rid = public.my_rid() and public.is_roster_id(recipient_rid) and not public.revealed());
create policy let_delete on public.letters for delete to authenticated
  using (sender_rid = public.my_rid() and not public.revealed());

grant select on public.santa_assignments to authenticated;
create policy santa_a_select on public.santa_assignments for select to authenticated using (giver_rid = public.my_rid());

grant select, delete on public.santa_letters to authenticated;
grant insert (content, gift, anonymous, status) on public.santa_letters to authenticated;
grant update (content, gift, anonymous, status) on public.santa_letters to authenticated;
create policy santa_select on public.santa_letters for select to authenticated using (giver_rid = public.my_rid());
create policy santa_insert on public.santa_letters for insert to authenticated
  with check (giver_rid = public.my_rid() and not public.revealed());
create policy santa_update on public.santa_letters for update to authenticated
  using (giver_rid = public.my_rid() and not public.revealed())
  with check (giver_rid = public.my_rid() and not public.revealed());
create policy santa_delete on public.santa_letters for delete to authenticated
  using (giver_rid = public.my_rid() and not public.revealed());

grant select, delete on public.future_letters to authenticated;
grant insert (content, status) on public.future_letters to authenticated;
grant update (content, status) on public.future_letters to authenticated;
create policy fut_select on public.future_letters for select to authenticated using (author_rid = public.my_rid());
create policy fut_insert on public.future_letters for insert to authenticated
  with check (author_rid = public.my_rid() and not public.revealed());
create policy fut_update on public.future_letters for update to authenticated
  using (author_rid = public.my_rid() and not public.revealed())
  with check (author_rid = public.my_rid() and not public.revealed());
create policy fut_delete on public.future_letters for delete to authenticated
  using (author_rid = public.my_rid() and not public.revealed());

grant select, insert on public.mail_reads to authenticated;
create policy reads_own on public.mail_reads for all to authenticated
  using (roster_id = public.my_rid()) with check (roster_id = public.my_rid());

grant select, delete on public.album_posts to authenticated;
grant insert (category, title, story, taken_on, anonymous, wall_x, wall_tilt) on public.album_posts to authenticated;
grant update (category, title, story, taken_on, anonymous) on public.album_posts to authenticated;
create policy album_select on public.album_posts for select to authenticated using (author_rid = public.my_rid());
create policy album_insert on public.album_posts for insert to authenticated
  with check (author_rid = public.my_rid() and not public.revealed());
create policy album_update on public.album_posts for update to authenticated
  using (author_rid = public.my_rid() and not public.revealed())
  with check (author_rid = public.my_rid() and not public.revealed());
create policy album_delete on public.album_posts for delete to authenticated
  using (author_rid = public.my_rid() and not public.revealed());

grant select, insert, delete on public.album_tags to authenticated;
create policy tags_author on public.album_tags for all to authenticated
  using (exists (select 1 from public.album_posts p where p.id = post_id and p.author_rid = public.my_rid()))
  with check (exists (select 1 from public.album_posts p where p.id = post_id and p.author_rid = public.my_rid())
              and approved is null and tagged_rid <> public.my_rid() and not public.revealed());

grant select, insert, update on public.reports to authenticated;
create policy reports_insert on public.reports for insert to authenticated
  with check (reporter_rid = public.my_rid());
create policy reports_admin on public.reports for select to authenticated using (public.is_admin());
create policy reports_admin_upd on public.reports for update to authenticated using (public.is_admin()) with check (public.is_admin());

grant select, delete on public.attachments to authenticated;
grant insert (parent_type, parent_id, storage_path, file_type, file_size, caption, sort_order) on public.attachments to authenticated;
grant update (caption, sort_order) on public.attachments to authenticated;
create policy att_select on public.attachments for select to authenticated using (uploader_id = public.my_rid());
create policy att_insert on public.attachments for insert to authenticated
  with check (uploader_id = public.my_rid() and public.owns_parent(parent_type, parent_id) and not public.revealed());
create policy att_update on public.attachments for update to authenticated
  using (uploader_id = public.my_rid() and not public.revealed())
  with check (uploader_id = public.my_rid() and not public.revealed());
create policy att_delete on public.attachments for delete to authenticated
  using (uploader_id = public.my_rid() and not public.revealed());

-- ---------------------------------------------------------------------
-- 8. 앱이 부르는 서버 함수 (RPC)
-- ---------------------------------------------------------------------

-- 로그인 후 명단과 계정을 연결해요. 입장 코드 로그인이면 코드가 맞아야 해요.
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
  select * into r from public.roster where email = v_email;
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

-- 로그인 전 입장 코드 확인 (오타로 다른 학생 계정이 잘못 만들어지는 것을 막아요)
create table public.access_attempts (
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

create or replace function public.server_now() returns timestamptz
language sql stable as $$ select now() $$;

-- 이름 목록 (이메일은 보여 주지 않아요)
create or replace function public.classmates()
returns table (id uuid, name text, role text)
language sql stable security definer set search_path = public as $$
  select r.id, r.name, r.role from public.roster r
  where public.is_member() and r.id <> public.my_rid()
  order by r.role desc, r.name
$$;

create or replace function public.event_info()
returns table (reveal_at timestamptz, server_now timestamptz, is_revealed boolean)
language sql stable security definer set search_path = public as $$
  select e.reveal_at, now(), public.revealed() from public.event_settings e where e.id = 1
$$;

-- 전체 집계만 공개해요
create or replace function public.public_stats()
returns table (students int, participants int, public_ornaments int, sealed_letters int, wishes int)
language sql stable security definer set search_path = public as $$
  with s as (select id from public.roster where role = 'student')
  select
    (select count(*) from s)::int,
    (select count(distinct x.rid) from (
        select author_rid rid from public.ornaments where status = 'done'
        union select sender_rid from public.letters where status = 'sealed'
        union select giver_rid from public.santa_letters where status = 'sealed'
        union select author_rid from public.future_letters where status = 'sealed'
        union select author_rid from public.album_posts) x where x.rid in (select id from s))::int,
    (select count(*) from public.tree_decor)::int,
    ((select count(*) from public.letters where status = 'sealed') + (select count(*) from public.santa_letters where status = 'sealed'))::int,
    (select count(distinct author_rid) from public.ornaments where kind = 'wish' and status = 'done' and author_rid in (select id from s))::int
  where public.is_member()
$$;

-- 공동 트리: 공개 전에는 장식 정보만, 공개 후에는 내용까지 (실제 작성자 ID 는 절대 내보내지 않음)
create or replace function public.public_ornaments()
returns table (id uuid, kind text, shape text, color text, finish text, pattern text, emoji text,
               pos_x real, pos_y real, author_name text, content text, photo_count int, hearted boolean, is_mine boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_member() then raise exception 'not_member'; end if;
  if not public.revealed() then
    return query select d.ornament_id, d.kind, d.shape, d.color, d.finish, d.pattern, d.emoji, d.pos_x, d.pos_y,
      d.display_name, null::text, 0, false, false
      from public.tree_decor d order by d.created_at;
    return;
  end if;
  return query select o.id, o.kind, o.shape, o.color, o.finish, o.pattern, o.emoji, o.pos_x, o.pos_y,
      case when o.anonymous then null else r.name end,
      o.content,
      (select count(*)::int from public.attachments a where a.parent_type = 'ornament' and a.parent_id = o.id),
      exists (select 1 from public.reactions x where x.ornament_id = o.id and x.roster_id = public.my_rid()),
      o.author_rid = public.my_rid()
    from public.ornaments o join public.roster r on r.id = o.author_rid
    where o.status = 'done' and o.visibility = 'public' and not o.hidden
    order by o.created_at;
end $$;

-- 사진 목록 (업로더 정보 없이)
create or replace function public.attachments_for(p_type text, p_id uuid)
returns table (id uuid, storage_path text, file_type text, caption text, sort_order int)
language sql stable security definer set search_path = public as $$
  select a.id, a.storage_path, a.file_type, a.caption, a.sort_order from public.attachments a
  where a.parent_type = p_type and a.parent_id = p_id and public.can_read_parent(p_type, p_id)
  order by a.sort_order, a.created_at
$$;

-- 내 시크릿 산타 대상
create or replace function public.my_santa()
returns table (receiver_rid uuid, receiver_name text)
language sql stable security definer set search_path = public as $$
  select a.receiver_rid, r.name from public.santa_assignments a join public.roster r on r.id = a.receiver_rid
  where a.giver_rid = public.my_rid()
$$;

-- 우편함: 공개 시각 이후, 나에게 온 것만. 보낸 사람 ID 는 내보내지 않아요.
create or replace function public.my_mailbox()
returns table (item_id text, item_kind text, parent_id uuid, letter_type text, content text, paper text, theme text,
               envelope text, stamp text, wax text, stickers text[], gift text, sender_name text,
               created_at timestamptz, is_read boolean)
language plpgsql stable security definer set search_path = public as $$
declare me uuid := public.my_rid();
begin
  if me is null then raise exception 'not_member'; end if;
  if not public.revealed() then raise exception 'sealed'; end if;
  return query
    select 'letter:' || l.id, 'letter', l.id, l.letter_type, l.content, l.paper, l.theme, l.envelope, l.stamp, l.wax, l.stickers,
           null::text, case when l.anonymous then null else r.name end, l.created_at,
           exists (select 1 from public.mail_reads m where m.roster_id = me and m.item_id = 'letter:' || l.id)
      from public.letters l join public.roster r on r.id = l.sender_rid
      where l.recipient_rid = me and l.status = 'sealed'
    union all
    select 'santa:' || s.id, 'santa', s.id, 'santa', s.content, 'snow', 'classic', 'forest', 'gift', 'red', '{}'::text[],
           s.gift, case when s.anonymous then null else r.name end, s.created_at,
           exists (select 1 from public.mail_reads m where m.roster_id = me and m.item_id = 'santa:' || s.id)
      from public.santa_letters s join public.santa_assignments a on a.giver_rid = s.giver_rid
      join public.roster r on r.id = s.giver_rid
      where a.receiver_rid = me and s.status = 'sealed'
    union all
    select 'instructor', 'instructor', null::uuid, 'instructor',
           trim(both e'\n' from coalesce((select note from public.instructor_notes n where n.roster_id = me), '')
                 || e'\n\n' || coalesce((select il.content from public.instructor_letter il where il.id = 1), '')),
           'ivory', 'vintage', 'gold', 'star', 'gold', '{}'::text[], null, '강사 희주', now(),
           exists (select 1 from public.mail_reads m where m.roster_id = me and m.item_id = 'instructor')
      where coalesce((select il.content from public.instructor_letter il where il.id = 1), '') <> ''
         or exists (select 1 from public.instructor_notes n where n.roster_id = me and n.note <> '');
end $$;

-- 공동 앨범 벽: 공개 전에는 폴라로이드 뒷면(장식 정보)만
create or replace function public.album_wall()
returns table (id uuid, category text, title text, story text, taken_on date, author_name text,
               tags text[], photo_count int, wall_x real, wall_tilt real, is_mine boolean, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare me uuid := public.my_rid();
begin
  if me is null then raise exception 'not_member'; end if;
  if not public.revealed() then
    return query select p.id, null::text, null::text, null::text, null::date, null::text, '{}'::text[], 0,
      p.wall_x, p.wall_tilt, p.author_rid = me, p.created_at
      from public.album_posts p where not p.hidden order by p.created_at;
    return;
  end if;
  return query select p.id, p.category, p.title, p.story, p.taken_on,
      case when p.anonymous then null else r.name end,
      coalesce((select array_agg(tr.name order by tr.name) from public.album_tags t join public.roster tr on tr.id = t.tagged_rid
                where t.post_id = p.id and t.approved), '{}'),
      (select count(*)::int from public.attachments a where a.parent_type = 'album' and a.parent_id = p.id),
      p.wall_x, p.wall_tilt, p.author_rid = me, p.created_at
    from public.album_posts p join public.roster r on r.id = p.author_rid
    where not p.hidden order by p.created_at;
end $$;

-- 사진 속 동료 태그: 태그된 사람이 동의해야 표시돼요
create or replace function public.my_tag_requests()
returns table (post_id uuid, title text, author_name text, approved boolean)
language sql stable security definer set search_path = public as $$
  select t.post_id, p.title, case when p.anonymous then null else r.name end, t.approved
  from public.album_tags t join public.album_posts p on p.id = t.post_id join public.roster r on r.id = p.author_rid
  where t.tagged_rid = public.my_rid()
$$;

create or replace function public.answer_tag(p_post uuid, p_ok boolean) returns void
language sql security definer set search_path = public as $$
  update public.album_tags set approved = p_ok where post_id = p_post and tagged_rid = public.my_rid()
$$;

-- ---------- 관리자 전용 ----------

create or replace function public.admin_overview()
returns table (roster_id uuid, name text, email text, role text, access_code text, joined boolean,
               wish_done boolean, santa_done boolean, has_assignment boolean, note text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admin_only'; end if;
  return query select r.id, r.name, r.email, r.role, r.access_code,
    exists (select 1 from public.profiles p where p.roster_id = r.id),
    exists (select 1 from public.ornaments o where o.author_rid = r.id and o.kind = 'wish' and o.status = 'done'),
    exists (select 1 from public.santa_letters s where s.giver_rid = r.id and s.status = 'sealed'),
    exists (select 1 from public.santa_assignments a where a.giver_rid = r.id),
    coalesce((select n.note from public.instructor_notes n where n.roster_id = r.id), '')
  from public.roster r order by r.role desc, r.name;
end $$;

create or replace function public.admin_counts()
returns table (label text, value int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admin_only'; end if;
  return query
    select 'ornament:' || o.kind, count(*)::int from public.ornaments o where o.status = 'done' group by o.kind
    union all select 'letters_sealed', (select count(*)::int from public.letters where status = 'sealed')
    union all select 'santa_sealed', (select count(*)::int from public.santa_letters where status = 'sealed')
    union all select 'future_sealed', (select count(*)::int from public.future_letters where status = 'sealed')
    union all select 'album_posts', (select count(*)::int from public.album_posts)
    union all select 'reports_open', (select count(*)::int from public.reports where not resolved);
end $$;

-- 시크릿 산타 배정: 무작위 순서로 한 바퀴 원을 만들어 자기 자신·중복 없이 배정해요.
create or replace function public.admin_assign_santa(p_force boolean default false) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.is_admin() then raise exception 'admin_only'; end if;
  if public.revealed() then raise exception '공개 시각 이후에는 다시 배정할 수 없어요.'; end if;
  select count(*) into n from public.roster where role = 'student';
  if n < 2 then raise exception '학생이 2명 이상 있어야 배정할 수 있어요.'; end if;
  if not p_force and exists (select 1 from public.santa_letters) then
    raise exception 'santa_letters_exist';
  end if;
  delete from public.santa_assignments where true;
  with s as (select id, row_number() over (order by random()) rn from public.roster where role = 'student')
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
    (select count(*)::int from public.roster where role = 'student'),
    (select count(*)::int from public.santa_assignments),
    (select count(distinct receiver_rid)::int from public.santa_assignments),
    (select count(*)::int from public.santa_assignments where giver_rid = receiver_rid),
    (select count(*)::int from public.roster r where r.role = 'student'
       and (not exists (select 1 from public.santa_assignments a where a.giver_rid = r.id)
         or not exists (select 1 from public.santa_assignments a where a.receiver_rid = r.id))),
    -- 아직 시크릿 산타 편지를 받지 못할 예정인 학생 (배정된 산타가 봉인을 안 함)
    coalesce((select array_agg(rr.name order by rr.name) from public.santa_assignments a
       join public.roster rr on rr.id = a.receiver_rid
       where not exists (select 1 from public.santa_letters s where s.giver_rid = a.giver_rid and s.status = 'sealed')), '{}');
end $$;

create or replace function public.admin_set_reveal(p_at timestamptz) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admin_only'; end if;
  update public.event_settings set reveal_at = p_at, updated_at = now() where id = 1;
end $$;

create or replace function public.admin_set_hidden(p_type text, p_id uuid, p_hidden boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admin_only'; end if;
  if p_type = 'ornament' then update public.ornaments set hidden = p_hidden where id = p_id;
  elsif p_type = 'album' then update public.album_posts set hidden = p_hidden where id = p_id;
  end if;
  update public.reports set resolved = true where target_type = p_type and target_id = p_id;
end $$;

-- 신고 목록: 신고된 공개 콘텐츠만 (공개 전에는 내용 없이)
create or replace function public.admin_reports()
returns table (id uuid, target_type text, target_id uuid, reason text, resolved boolean, preview text, hidden boolean, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admin_only'; end if;
  return query select rp.id, rp.target_type, rp.target_id, rp.reason, rp.resolved,
    case when public.revealed() then
      case rp.target_type when 'ornament' then (select o.content from public.ornaments o where o.id = rp.target_id and o.visibility = 'public')
                          else (select p.title || ' — ' || p.story from public.album_posts p where p.id = rp.target_id) end end,
    case rp.target_type when 'ornament' then (select o.hidden from public.ornaments o where o.id = rp.target_id)
                        else (select p.hidden from public.album_posts p where p.id = rp.target_id) end,
    rp.created_at
  from public.reports rp order by rp.resolved, rp.created_at desc;
end $$;

-- 함수 실행 권한: 로그인한 사용자만
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
grant execute on function public.check_access(text, text) to anon;

-- ---------------------------------------------------------------------
-- 9. 실시간 트리 (장식 정보 테이블만 방송)
-- ---------------------------------------------------------------------
alter publication supabase_realtime add table public.tree_decor;

-- ---------------------------------------------------------------------
-- 10. 사진 저장소 (비공개 버킷 + 접근 정책)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('attachments', 'attachments', false, 10485760, array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do nothing;

create policy "att objects insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'attachments' and public.path_parent_owned(name) and not public.revealed());
create policy "att objects select" on storage.objects for select to authenticated
  using (bucket_id = 'attachments' and (public.path_parent_owned(name) or public.can_read_object(name)));
create policy "att objects delete" on storage.objects for delete to authenticated
  using (bucket_id = 'attachments' and public.path_parent_owned(name) and not public.revealed());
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
-- 개인 코드 없이 "이름 + 반 공통 코드 + 내 이메일/비밀번호"로 들어오게 바꾸는 업데이트
-- 그리고 공개일을 2027년 1월 31일 오전 9시로 바꿔요. (여러 번 실행해도 괜찮아요)

alter table public.event_settings add column if not exists class_code text;
update public.event_settings set class_code = public.gen_access_code() where id = 1 and class_code is null;
alter table public.event_settings alter column reveal_at set default '2026-12-31 09:00:00+09';
update public.event_settings set reveal_at = '2026-12-31 09:00:00+09' where id = 1 and reveal_at = '2026-12-25 09:00:00+09';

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
-- 시크릿 산타에서 빠질 사람 표시 (명단·편지에는 그대로 남아요). 여러 번 실행해도 괜찮아요.
alter table public.roster add column if not exists in_santa boolean not null default true;

create or replace function public.admin_assign_santa(p_force boolean default false) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.is_admin() then raise exception 'admin_only'; end if;
  if public.revealed() then raise exception '공개 시각 이후에는 다시 배정할 수 없어요.'; end if;
  select count(*) into n from public.roster where in_santa;
  if n < 2 then raise exception '2명 이상 있어야 배정할 수 있어요.'; end if;
  if not p_force and exists (select 1 from public.santa_letters) then
    raise exception 'santa_letters_exist';
  end if;
  delete from public.santa_assignments where true;
  with s as (select id, row_number() over (order by random()) rn from public.roster where in_santa)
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
    (select count(*)::int from public.roster where in_santa),
    (select count(*)::int from public.santa_assignments),
    (select count(distinct receiver_rid)::int from public.santa_assignments),
    (select count(*)::int from public.santa_assignments where giver_rid = receiver_rid),
    (select count(*)::int from public.roster r
       where r.in_santa and (not exists (select 1 from public.santa_assignments a where a.giver_rid = r.id)
          or not exists (select 1 from public.santa_assignments a where a.receiver_rid = r.id))),
    coalesce((select array_agg(rr.name order by rr.name) from public.santa_assignments a
       join public.roster rr on rr.id = a.receiver_rid
       where not exists (select 1 from public.santa_letters s where s.giver_rid = a.giver_rid and s.status = 'sealed')), '{}');
end $$;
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
