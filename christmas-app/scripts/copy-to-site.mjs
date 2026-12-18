// 빌드 결과(dist)를 sylvia-site/christmas (sylvialab.kr을 실제로 서비스하는 저장소) 로 옮겨요.
// 이미 있는 config.js(Supabase 주소와 키)는 절대 덮어쓰지 않아요.
import fs from 'fs'; import path from 'path';
const dist = new URL('../dist', import.meta.url).pathname;
if (!fs.existsSync(path.join(dist, 'index.html'))) { console.error('dist 폴더에 빌드 결과가 없어요. 먼저 npm run build 를 실행하세요.'); process.exit(1); }
const site = path.resolve(process.env.SITE_DIR || '../../sylvia-site/christmas');
fs.mkdirSync(site, { recursive: true });
fs.rmSync(path.join(site, 'assets'), { recursive: true, force: true });
for (const f of fs.readdirSync(dist)) {
  if (f === 'config.js' && fs.existsSync(path.join(site, 'config.js'))) continue;
  fs.cpSync(path.join(dist, f), path.join(site, f), { recursive: true });
}
console.log('copied to', site);
