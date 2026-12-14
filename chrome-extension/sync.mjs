// 대시보드의 매칭·읽기 규칙을 확장프로그램에 복사한다.  node chrome-extension/sync.mjs        (복사)
//                                                        node chrome-extension/sync.mjs --check (같은지만 확인)
import { copyFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const at = (p) => fileURLToPath(new URL(p, import.meta.url));
let bad = 0;
mkdirSync(at('lib'), { recursive: true });
for (const f of ['match.js', 'parse.js']) {
  const from = at(`../nss/${f}`), to = at(`lib/${f}`);
  if (process.argv.includes('--check')) {
    const same = existsSync(to) && readFileSync(from, 'utf8').replace(/\r/g, '') === readFileSync(to, 'utf8').replace(/\r/g, '');
    if (!same) bad++;
    console.log(f, same ? '같음' : '다름');
  } else { copyFileSync(from, to); console.log(f, '복사'); }
}
process.exit(bad ? 1 : 0);
