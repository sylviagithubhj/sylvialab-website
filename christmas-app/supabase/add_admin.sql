-- 관리자(강사) 계정 등록: 아래 이메일과 이름을 바꾼 뒤 SQL Editor에서 Run 하세요.
insert into public.roster (email, name, role)
values (lower('여기에-희주님-이메일@example.com'), '강희주', 'admin')
on conflict (email) do update set role = 'admin';

-- 방금 만든 관리자 입장 코드 확인
select name, email, access_code from public.roster where role = 'admin';
