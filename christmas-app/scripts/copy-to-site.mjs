// 빌드 결과(dist)를 sylvialab-website/christmas 로 옮겨요.
// 이미 있는 config.js(Supabase 주소와 키)는 절대 덮어쓰지 않아요.
import fs from 'fs'; import path from 'path';
const dist = path.resolve('dist');
const site = path.resolve('../sylvialab-website/christmas');
fs.mkdirSync(site, { recursive: true });
fs.rmSync(path.join(site, 'assets'), { recursive: true, force: true });
for (const f of fs.readdirSync(dist)) {
  if (f === 'config.js' && fs.existsSync(path.join(site, 'config.js'))) continue;
  fs.cpSync(path.join(dist, f), path.join(site, f), { recursive: true });
}
console.log('copied to', site);
