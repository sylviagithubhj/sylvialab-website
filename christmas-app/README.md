# Dear, Our Christmas

코드잇 프로덕트 디자인 12기 34명이 함께 만드는 디지털 크리스마스 타임캡슐이에요.
화면은 **https://sylvialab.kr/christmas/** 에서 열리고, 데이터는 Supabase에 저장돼요.

- 화면(완성본): **sylvia-site** 저장소의 `christmas/` 폴더 — sylvialab.kr(GitHub Pages)이 그대로 올려요
- 소스 코드: 이 폴더 `christmas-app/` — 웹에는 공개되지 않아요
- Supabase 프로젝트: Sylvia 조직의 `dear-our-christmas`

## 처음 한 번만 하는 설정 (약 20분)

### 1. Supabase 프로젝트와 데이터베이스

1. supabase.com 에서 **New project** (지역: Northeast Asia (Seoul)).
2. **SQL Editor**에 `supabase/schema.sql` 전체를 붙여 넣고 **Run**.
   - 12월 11일 버전을 이미 실행했다면 schema.sql 대신 `supabase/update_2026-12-18.sql`만 실행하면 돼요.
3. `supabase/add_admin.sql`의 이메일과 이름을 희주님 것으로 바꿔 **Run**. 결과의 `access_code`가 관리자 입장 코드예요.
   - 이미 설치한 프로젝트라면 `update_2026-12-18b_name_login.sql`, `update_2026-12-18c_class_code.sql`을 차례로 한 번씩 실행하면 돼요.

### 2. 로그인 설정

**Authentication → Sign In / Providers → Email**

- Enable Email provider: 켬
- **Confirm email: 끔** (입장 코드 로그인에 꼭 필요해요)
- Allow new users to sign up: 켬

**Authentication → Rate Limits**: "sign-ups and sign-ins"를 100 이상으로 올려 주세요. 같은 와이파이에서 34명이 한꺼번에 들어와도 막히지 않아요.

### 3. 사이트에 연결하기

1. Supabase **Project Settings → API**에서 **Project URL**과 **anon public** 키를 복사해요.
2. GitHub **sylvia-site** 저장소에서 `christmas/config.js`를 열고 연필(Edit) 버튼을 눌러 두 값을 붙여 넣은 뒤 **Commit changes**.
   **service_role 키는 절대 넣지 마세요.** anon 키는 공개돼도 괜찮아요. 실제 보호는 데이터베이스 규칙이 해요.
3. 1~2분 뒤 https://sylvialab.kr/christmas/ 에 로그인 화면이 보이면 끝이에요.

### 4. 명단과 입장 코드

1. 관리자 이름과 코드로 로그인 → 상단 **관리**.
2. **명단 → 여러 명 한 번에 넣기**에 학생 이름을 한 줄에 하나씩 붙여 넣고 등록해요. 이메일은 몰라도 돼요.
3. **반 코드·공개 설정** 탭의 반 코드를 단톡방에 한 번 올려요. 학생은 처음에 *이름 + 반 코드 + 자기 이메일 + 비밀번호*로 들어오고, 다음부터는 이메일과 비밀번호로 들어와요.
4. 명단이 확정되면 **시크릿 산타 → 배정하기**. "이상 없음"이 뜨면 돼요.
5. **강사님 편지**에 공통 편지와 학생별 한두 문장을 적어 두면 크리스마스 아침에만 도착해요.

## 운영 중에 생길 수 있는 일

- **"이 이름은 이미 다른 계정과 연결되어 있어요"** 또는 **비밀번호를 잊은 경우**: 관리 → 명단에서 그 학생의 **연결 풀기**를 누르면, 학생이 "처음 들어와요"로 다시 연결할 수 있어요. 작성한 내용은 이름에 붙어 있어서 그대로 남아요.
- **코드를 여러 번 틀린 경우**: 10분 동안 그 이름은 잠겨요. 10분 뒤 다시 시도하면 돼요.
- **공개 시각 테스트**: 관리 → 반 코드·공개 설정에서 바꾼 뒤, 꼭 **2027-01-31 09:00**으로 되돌려 주세요. 공개 시각이 지나면 모든 작성과 수정이 서버에서 막혀요.
- **이메일 인증코드 로그인을 켜고 싶을 때**: Supabase에 메일 발송(SMTP)을 연결하고, Authentication → URL Configuration의 Site URL을 `https://sylvialab.kr/christmas/`로 바꾼 뒤 `config.js`의 `EMAIL_OTP`를 `true`로 바꿔요.

## 코드를 고치고 다시 올릴 때

```bash
cd christmas-app
npm install
npm run build:site   # 옆에 받아 둔 sylvia-site/christmas 를 새로 만들어요 (config.js는 그대로 둬요)
```

그 다음 sylvia-site 저장소에서 커밋하고 푸시하면 1~2분 뒤 sylvialab.kr에 반영돼요.

## 확인한 것

실제 Supabase와 같은 방식(Postgres의 `authenticated` 역할과 행 단위 보안)으로 띄운 테스트 서버에서, 브라우저로 관리자 1명과 학생 3명을 동시에 움직이며 38가지 시나리오를 처음부터 끝까지 돌렸어요.

- 명단에 없는 이메일이나 틀린 코드로는 들어올 수 없고, 오타로 남의 계정이 잘못 만들어지지 않아요.
- 오너먼트 작성, 사진 2장 업로드(자동 압축), 자동 저장, 익명, 나만 보기가 모두 의도대로 저장돼요.
- 공개 전에는 다른 학생 화면에 장식과 이름표만 보이고 내용과 사진은 보이지 않아요. 우편함은 봉인돼요.
- 동료 편지, 익명 편지, 시크릿 산타, 미래의 나에게, 앨범(사진·동료 태그 동의)이 모두 봉인됐다가 공개 후에 받는 사람에게만 열려요.
- 공개 후에는 작성자도 수정할 수 없고, 강사님 편지가 학생별 문장과 함께 도착해요.

실시간 트리는 Supabase Realtime으로 바로 반영되고, 연결이 끊겨도 15초마다 다시 확인해서 트리가 계속 자라요. Realtime 서버 자체는 테스트 환경에 없어서, 실제 Supabase에서 두 기기로 한 번 확인해 보시길 추천해요.
