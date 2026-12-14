// 모의 상품 페이지로 시험. 네이버에는 접속하지 않고(모든 요청을 가로챔) 운영 서버에도 보내지 않는다.
// 실제 저장 코드까지 시험: NSS_LIB=C:/price_scraper/lib/nss.js node test/test.mjs
import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import assert from 'node:assert/strict'; import { pathToFileURL } from 'node:url';
import { run, args } from '../index.mjs'; import { WAIT, today } from '../collect.mjs';
WAIT.page = [10, 20]; WAIT.date = [5, 15]; WAIT.load = 3000; WAIT.open = 1500;
const add = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d; }, W = '일월화수목금토', p2 = (n) => String(n).padStart(2, '0');
const md = (d) => `${p2(d.getMonth() + 1)}월${p2(d.getDate())}일(${W[d.getDay()]})`;
const D = [1, 2, 3, 4, 40].map(add);
const ROOMS = [['S20 스테이 [2026] 스플라스 워터파크', 0], ['S25 스테이 [2026] 스플라스 워 (+18,240원)', 0], ['S30 플렉스 (-10,000원)', 0], ['G40 스테이 [2026] 스플라스 워터파크 (+128,820원) (품절)', 1]];
const html = (no, name, boxes, base = '259,920') => `<!doctype html><meta charset=utf-8><body><h3>${name}</h3><div>상품 가격<b>${base}</b>원</div><fieldset id=box><legend>옵션 선택 (필수)</legend></fieldset><a href="#" id=buy>구매하기</a>
<div>판매 요금제</div><div>[2026] 스플라스 워터파크 2인 패키지</div><div>상호명</div><div>시험상사</div><div>상품번호 ${no}</div><div id=sticky>옵션 선택 (필수)<div><a role=button aria-haspopup=listbox href="#">투숙일</a></div></div>
<script>const B=${JSON.stringify(boxes)},sel=[],box=document.getElementById('box');let op=-1;window.buy=0;document.getElementById('buy').onclick=()=>{window.buy=1;document.title='BUY'};
function draw(){box.querySelectorAll('div').forEach(x=>x.remove());B.forEach((b,i)=>{const w=document.createElement('div'),t=document.createElement('a');t.href='#';t.setAttribute('role','button');t.setAttribute('aria-haspopup','listbox');t.textContent=sel[i]?b.t+' / '+sel[i]:b.t;
t.onclick=e=>{e.preventDefault();if(i>sel.length)return;op=op===i?-1:i;draw()};w.append(t);if(op===i){const u=document.createElement('ul');u.setAttribute('role','listbox');(typeof b.o[0]==='string'?b.o:b.o[0][sel[b.by]]||b.o[0]['*']).forEach(o=>{const l=document.createElement('li'),a=document.createElement('a');a.setAttribute('role','option');a.href='#';a.textContent=o;a.onclick=e=>{e.preventDefault();if(/품절/.test(o))return;if(b.last)document.title='ROOM';sel.length=i;sel[i]=o;op=-1;draw()};l.append(a);u.append(l)});w.append(u)}box.append(w)})}draw()</script>`;
const dates = D.map((d, i) => md(d) + (i === 1 ? ' (품절)' : '')), rooms = { '*': ROOMS.map((r) => r[0]), [dates[2]]: ['S20 스테이 [2026] 스플라스 워터파크 (+5,000원)'], [dates[3]]: ['S20 스테이 [가] ', 'S20 스테이 [가] (+1,000원)', 'S30 플렉스'] };
const iso = (d) => today(d), days = D.map((d, i) => `${iso(d)}(${W[d.getDay()]})${i ? ' (+1,000원)' : ''}${i === 1 ? ' (품절)' : ''}`);
const agree = { t: '취소규정 확인여부', o: ['확인했으며 동의합니다.'] };
const PAGES = {
  10000001: html('10000001', '스플라스 리솜', [{ t: '투숙일', o: dates }, { t: '객실타입(확정예약)', o: [rooms], by: 0, last: 1 }]),
  10000002: html('10000002', '덕산 스플라스 리솜 - 스테이타워(S25 클린형B)+스플라스워터파크2인', [agree, { t: '체크인 날짜선택', o: days }]),
  10000003: html('10000003', '스플라스 리솜', [agree, { t: '투숙일', o: dates }, { t: '객실타입', o: [rooms], by: 1 }]),
  10000004: html('10000004', '스플라스 리솜', [{ t: '투숙일', o: dates }, { t: '객실타입', o: [rooms], by: 0 }, { t: '인원', o: ['2인', '3인'] }]),
  10000005: html('10000005', '여수 라테라스 호텔&리조트', [{ t: '투숙일', o: dates.slice(0, 1) }, { t: '객실타입', o: [rooms], by: 0 }]),
  10000006: html('99999999', '스플라스 리솜', [{ t: '투숙일', o: dates }, { t: '객실타입', o: [rooms], by: 0 }]),
  10000007: '<meta charset=utf-8><body>보안 확인을 완료해 주세요',
  10000008: 'STATUS429', 10000009: 'LOGIN',
};
const opened = []; let bought = 0;
async function prepare(ctx) {
  await ctx.route('**/*', (r) => {
    const u = r.request().url(), no = (u.match(/products\/(\d+)/) || [])[1], b = PAGES[no];
    if (no) opened.push(no); if (/nid\.naver\.com/.test(u)) return r.fulfill({ contentType: 'text/html', body: 'login' });
    if (!b) return r.abort(); if (b === 'STATUS429') return r.fulfill({ status: 429, contentType: 'text/html', body: 'x' });
    if (b === 'LOGIN') return r.fulfill({ contentType: 'text/html', body: '<script>location.href="https://nid.naver.com/nidlogin.login"</script>' });
    return r.fulfill({ contentType: 'text/html; charset=utf-8', body: b });
  });
  ctx.on('page', (p) => { const c = p.close.bind(p); p.close = async () => { if (/BUY|ROOM/.test(await p.title().catch(() => ''))) bought++; return c(); }; });
}
// 저장 서버 흉내 (NSS_LIB 가 있으면 실제 저장 코드를 메모리 저장소로 돌림)
const posts = [], H = new Map(), L = {}, lib = process.env.NSS_LIB && (await import(pathToFileURL(process.env.NSS_LIB).href)).nss;
const redis = async ([o, k, ...a]) => { const l = (L[k] ??= []); if (o === 'HGETALL') return [...H].flat(); if (o === 'HGET') return H.get(a[0]) ?? null; if (o === 'HLEN') return H.size; if (o === 'LLEN') return l.length; if (o === 'LRANGE') return l; if (o === 'RPUSH') return l.push(...a); if (o === 'HSET') for (let i = 0; i < a.length; i += 2) H.set(a[i], a[i + 1]); return 'OK'; };
const srv = http.createServer(async (q, r) => {
  const u = new URL(q.url, 'http://x'), json = (j) => { r.setHeader('Content-Type', 'application/json'); r.end(JSON.stringify(j)); };
  if (u.pathname === '/nolbal-facilities') return json({ ok: true, facilities: [{ id: 100725, name: '스플라스 리솜' }, { id: 81400, name: '여수 라테라스 호텔&리조트' }] });
  if (u.pathname === '/nolbal-lowest') return json({ ok: true, days: [{ date: iso(D[0]), rooms: [{ name: '[2026 스플라스 워터파크 2인 패키지] S20 스테이', price: 250000, available: 3 }] }] });
  let b = ''; for await (const c of q) b += c; if (b) posts.push(JSON.parse(b));
  if (lib) { r.status = (n) => ((r.statusCode = n), r); r.json = json; q.body = b || undefined; q.query = Object.fromEntries(u.searchParams); return lib(q, r, redis); }
  return json(b ? { ok: true, at: 'x', saved: JSON.parse(b).items[0].o.length } : { ok: true, rows: [], stays: [] });
}).listen(0, '127.0.0.1'); await new Promise((ok) => srv.once('listening', ok));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nss-')), api = `http://127.0.0.1:${srv.address().port}/`;
const go = async (l, o = []) => { const f = path.join(tmp, 't.json'); fs.writeFileSync(f, JSON.stringify(l)); opened.length = 0; posts.length = 0; return run(args(['--targets', f, '--headless', ...o]), { api, prepare, outDir: tmp }); };
const T = (no, x = {}) => ({ facility_id: '100725', store_name: '종이비행기투어', product_url: `https://smartstore.naver.com/airjonge/products/${no}`, ...x }), pre = { pre_select: { '취소규정 확인여부': '확인했으며 동의합니다.' } };
try {
  // 2단 조합형, 시험 실행
  let { results: [r], dir } = await go([T(10000001)], ['--dry-run']);
  assert.equal(posts.length, 0, '시험 실행은 보내지 않음'); assert.equal(r.option_type, '2단 조합형'); assert.equal(r.status, '일부 성공'); assert.deepEqual(r.sold_out_dates, [iso(D[1])]);
  const on = (i) => r.offers.filter((o) => o.date === iso(D[i])); assert.deepEqual([0, 1, 2, 3, 4].map((i) => on(i).length), [4, 0, 1, 1, 4]);
  assert.deepEqual(on(0).map((o) => [o.room, o.pack, o.sale, o.soldOut]), [['S20 스테이', '[2026] 스플라스 워터파크 2인 패키지', 259920, false], ['S25 스테이', '[2026] 스플라스 워터파크 2인 패키지', 278160, false], ['S30 플렉스', '', 249920, false], ['G40 스테이', '[2026] 스플라스 워터파크 2인 패키지', 388740, true]]);
  assert.equal(on(2)[0].sale, 264920); assert.equal(on(3)[0].room, 'S30 플렉스'); assert.match(r.failures[0].reason, /구분할 수 없는 옵션 2개/); assert.deepEqual([r.match.linked, r.match.total], [1, 4]);
  assert.equal(fs.readFileSync(path.join(dir, 'result.csv'), 'utf8').trim().split('\r\n').length, 11);
  // 1단 날짜형 + 먼저 고를 옵션, 저장
  ({ results: [r] } = await go([T(10000002, pre)])); assert.equal(r.status, '성공', r.reason); assert.equal(r.offers.length, 5); assert.deepEqual(r.offers.slice(0, 2).map((o) => [o.date, o.sale, o.soldOut]), [[iso(D[0]), 259920, false], [iso(D[1]), 260920, true]]);
  assert.equal(posts[0].collection_method, 'local_playwright'); assert.equal(posts[0].stay, '100725'); assert.equal(posts[0].items[0].product_url, 'https://smartstore.naver.com/airjonge/products/10000002'); assert.equal(r.saved, 5);
  // 저장 → 다시 저장: 바뀐 것만 이력, 사라진 객실은 빠짐
  ({ results: [r] } = await go([T(10000001)])); assert.equal(r.saved, 10);
  if (lib) {
    const hist = () => (L['nbdb:nss:h:100725'] || []).map((x) => JSON.parse(x)), n = hist().length; await go([T(10000001)]); assert.equal(hist().length, n, '그대로면 이력이 늘지 않음');
    const was = rooms['*']; rooms['*'] = [was[0], 'S25 스테이 [2026] 스플라스 워 (+20,000원)']; PAGES[10000001] = html('10000001', '스플라스 리솜', [{ t: '투숙일', o: dates }, { t: '객실타입(확정예약)', o: [rooms], by: 0 }]);
    await go([T(10000001)], ['--max-dates', '1']); const h = hist(); assert.equal(h.length, n + 1); assert.deepEqual(h.at(-1).o.map((o) => [o[1], o[3]]), [['S25 스테이', 279920]]);
    const all = [...H].filter(([k]) => k.includes('10000001')).flatMap(([, v]) => JSON.parse(v).v.o); assert.equal(all.filter((o) => o[0] === iso(D[0])).length, 2); assert.equal(all.length, 8); assert.equal(JSON.parse([...H][0][1]).v.method, 'local_playwright'); console.log('실제 저장 코드 확인 완료');
  }
  // 확인되지 않는 경우는 저장하지 않음
  ({ results: r } = await go([T(10000003), T(10000004), T(10000005), T(10000006)])); console.log(r.map((x) => x.reason)); assert.equal(posts.length, 0);
  assert.match(r[0].reason, /pre_select/); assert.match(r[1].reason, /2단계/); assert.match(r[2].reason, /라테라스/); assert.match(r[3].reason, /상품번호/);
  // 막히면 그 자리에서 멈춤
  for (const no of [10000007, 10000008, 10000009]) { ({ results: r } = await go([T(no), T(10000002, pre)])); assert.equal(r.length, 1); assert.equal(r[0].status, '차단', r[0].reason); assert.equal(posts.length, 0); assert.ok(!opened.includes('10000002')); }
  assert.equal(bought, 0, '객실 선택·구매는 누르지 않음'); console.log('\n모두 통과');
} finally { srv.close(); }
