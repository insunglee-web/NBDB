// 상품 페이지 하나에서 날짜·객실별 가격 읽기. 화면에 보이는 글자만 쓰고, 해석은 대시보드와 같은 nss/parse.js 가 한다.
// 자동화 표시를 숨기거나 로그인·보안 확인을 대신하지 않는다. 막히면 Blocked 로 끝낸다. 객실은 고르지 않고(목록만 펼침) 구매·장바구니도 누르지 않는다.
import { createRequire } from 'node:module';
const P = createRequire(import.meta.url)('../nss/parse.js');

export class Blocked extends Error {}
export const WAIT = { page: [5000, 10000], date: [800, 1500], load: 20000, open: 5000 };
export const rest = ([a, b]) => new Promise((ok) => setTimeout(ok, a + Math.random() * (b - a)));
const p2 = (n) => String(n).padStart(2, '0');
export const today = (d = new Date()) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export const clock = (d = new Date()) => `${today(d)} ${p2(d.getHours())}:${p2(d.getMinutes())}`;
const tidy = (s) => String(s).replace(/\s+/g, ' ').trim();

// Ctrl+A 로 복사할 때와 같은 글자 (안 되면 보이는 글자)
async function textOf(page) {
  const got = await page.evaluate(() => {
    const s = getSelection(); s.selectAllChildren(document.body); const copy = s.toString(); s.removeAllRanges();
    return [copy, document.body.innerText];
  });
  return got.find((t) => P.isPage(t)) || got[1];
}

async function checkBlocked(page, res) {
  const u = new URL(page.url()), code = res ? res.status() : 200;
  if (/(^|\.)nid\.naver\.com$/.test(u.hostname)) throw new Blocked('로그인을 요구함');
  if ([401, 403, 429, 490].includes(code)) throw new Blocked(`접근이 제한됨 (응답 ${code})`);
  const t = await page.evaluate(() => document.body ? document.body.innerText : '');
  if (P.isPage(t)) return;
  const m = t.match(/보안 ?확인|자동 ?입력 ?방지|캡차|captcha|비정상적인 (?:접근|접속|요청)|접속이 (?:일시적으로 )?(?:제한|차단)|접근이 (?:제한|차단)|서비스 접속이 불가|로그인이 필요/i);
  if (m) throw new Blocked(`화면에 「${m[0]}」 안내가 나옴`);
  if (await page.locator('iframe[src*="captcha" i], img[src*="captcha" i]').count()) throw new Blocked('보안 문자(CAPTCHA)가 나옴');
}

// 「옵션 선택」 칸의 펼침 버튼들. 화면 아래 따라다니는 구매 막대에도 같은 칸이 있어 첫 번째 칸만 쓴다
async function triggers(page) {
  const h = await page.evaluateHandle(() => {
    const own = (e) => [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim();
    const Q = '[aria-haspopup="listbox"], [role="combobox"]';
    for (const l of [...document.querySelectorAll('body *')].filter((e) => /^옵션 선택/.test(own(e)))) {
      for (let b = l.parentElement; b && b !== document.body; b = b.parentElement) {
        const t = [...b.querySelectorAll(Q)].filter((e) => e.getClientRects().length);
        if (t.length) return t;
      }
    }
    return [];
  });
  const n = await h.evaluate((a) => a.length), out = [];
  for (let i = 0; i < n; i++) { const el = (await h.evaluateHandle((a, j) => a[j], i)).asElement(); out.push({ el, text: tidy(await el.evaluate((e) => e.innerText || e.textContent)) }); }
  return out;
}

// 펼친 목록의 항목들 [{ el, text }]. 닫혀 있으면 빈 배열
async function items(el) {
  const h = await el.evaluateHandle((t) => {
    const vis = (e) => e.getClientRects().length > 0, id = t.getAttribute('aria-controls') || t.getAttribute('aria-owns'), c = id && document.getElementById(id);
    const pickFrom = (b) => { const o = [...b.querySelectorAll('[role="option"]')].filter(vis); return o.length ? o : [...b.querySelectorAll('[role="listbox"] li, ul li')].filter(vis); };
    if (c && pickFrom(c).length) return pickFrom(c);
    for (let b = t.parentElement, i = 0; b && i < 3; b = b.parentElement, i++) {
      if (b.querySelectorAll('[aria-haspopup="listbox"], [role="combobox"]').length > 1) return []; // 옆 칸의 목록을 잘못 읽지 않게
      const o = pickFrom(b); if (o.length) return o;
    }
    return [];
  });
  const texts = await h.evaluate((a) => a.map((e) => e.innerText || e.textContent || ''));
  return { texts: texts.map(tidy), at: async (i) => (await h.evaluateHandle((a, j) => a[j].querySelector('a, button') || a[j], i)).asElement() };
}
async function open(page, get) { // get: 펼칠 칸을 매번 새로 찾음 (고를 때마다 화면이 다시 그려질 수 있음)
  let l = await items((await get()).el); if (l.texts.length) return l;
  await (await get()).el.click({ timeout: WAIT.open });
  for (const end = Date.now() + WAIT.open; Date.now() < end;) { await page.waitForTimeout(150); l = await items((await get()).el); if (l.texts.length) return l; }
  throw new Error('옵션 목록이 펼쳐지지 않음');
}
async function settled(page) { // 글자가 두 번 연속 같을 때까지
  let a = await textOf(page);
  for (let i = 0; i < 10; i++) { await page.waitForTimeout(300); const b = await textOf(page); if (a === b) return b; a = b; }
  throw new Error('화면 내용이 계속 바뀜');
}

/** 상품 하나. 돌려주는 값: { no, name, seller, base, kind, offers:[{date,room,pack,sale,soldOut,at}], soldOutDates, failures } */
export async function collect(page, t, { log = () => {}, maxDates = Infinity, until = '', verify = () => {} } = {}) {
  let res;
  try { res = await page.goto(t.url, { waitUntil: 'domcontentloaded', timeout: WAIT.load * 2 }); } catch (e) { throw new Error('페이지를 열지 못함: ' + e.message.split('\n')[0]); }
  for (const end = Date.now() + WAIT.load; ;) {
    await checkBlocked(page, res); res = null;
    if (P.isPage(await textOf(page)) && (await triggers(page)).length) break;
    if (Date.now() > end) throw new Error('상품 가격이나 옵션 칸을 찾지 못함 (판매 종료이거나 화면 구조가 다름)');
    await page.waitForTimeout(500);
  }
  const day = today(), read = async () => P.parsePage(await settled(page), t.url, day);
  const dated = (x) => /^(20\d\d|\d{1,2}월)/.test(x) && P.dateOf(x, day);

  // 날짜보다 먼저 골라야 하는 칸은 targets.json 의 pre_select 에 적힌 값만 고른다
  let d = 0, dates;
  for (; ; d++) {
    const l = await triggers(page); if (!l[d]) throw new Error('날짜 옵션을 찾지 못함');
    dates = await open(page, async () => (await triggers(page))[d]);
    if (dates.texts.every(dated)) break;
    const rule = Object.entries(t.pre || {}).find(([k]) => l[d].text.includes(k));
    const i = rule ? dates.texts.indexOf(rule[1]) : -1;
    if (i < 0) throw new Error(`날짜보다 먼저 골라야 하는 옵션이 있음 (「${l[d].text}」: ${dates.texts.slice(0, 5).join(', ')}). targets.json 의 pre_select 에 값을 적어 주세요`);
    await (await dates.at(i)).click({ timeout: WAIT.open }); await rest(WAIT.date);
  }
  const trig = async (i) => { const x = (await triggers(page))[i]; if (!x) throw new Error('객실 옵션 칸을 찾지 못함'); return x; };
  const first = await read();
  if (first.no !== t.no) throw new Error(`화면의 상품번호(${first.no})가 주소(${t.no})와 다름`);
  verify(first.name);
  const out = { no: first.no, name: first.name, seller: first.seller, base: first.base, kind: '', offers: [], soldOutDates: [], failures: [] };
  const after = (await triggers(page)).length - d - 1;

  if (after === 0) { // 1단: 날짜 목록이 곧 가격표
    if (first.kind !== 'days' || !first.offers.length) throw new Error('날짜 목록은 있으나 상품명에서 객실을 확인하지 못함');
    if (first.offers.length !== dates.texts.length) throw new Error(`화면의 날짜 ${dates.texts.length}개 중 ${first.offers.length}개만 읽힘`);
    const at = clock(); out.kind = 'days'; out.offers = first.offers.filter((o) => !until || o.date <= until).map((o) => ({ ...o, at })); return out;
  }
  if (after > 1) throw new Error(`날짜 뒤에 고를 옵션이 ${after}단계라 객실 가격을 확정할 수 없음`);

  // 2단: 날짜를 하나씩 고르고 객실 목록만 펼쳐 읽음
  out.kind = 'rooms';
  const all = dates.texts.map((x) => ({ text: x, date: P.dateOf(x, day), off: /품절/.test(x) }));
  out.soldOutDates = all.filter((x) => x.off).map((x) => x.date);
  const todo = all.filter((x) => !x.off && x.date && (!until || x.date <= until)).slice(0, maxDates);
  log(`날짜 ${all.length}개 중 선택 가능 ${all.length - out.soldOutDates.length}개, 이번에 볼 날짜 ${todo.length}개`);
  let bad = 0;
  for (const [n, x] of todo.entries()) {
    try {
      await rest(WAIT.date);
      const l = await open(page, () => trig(d)), i = l.texts.indexOf(x.text); if (i < 0) throw new Error('날짜가 목록에서 사라짐');
      await (await l.at(i)).click({ timeout: WAIT.open });
      for (const end = Date.now() + WAIT.open; P.dateOf((await trig(d)).text, day) !== x.date;) { if (Date.now() > end) throw new Error('날짜가 선택되지 않음'); await page.waitForTimeout(150); }
      const rooms = await open(page, () => trig(d + 1)), r = await read();
      if (r.no !== t.no || r.kind !== 'rooms' || r.picked !== x.date) throw new Error('고른 날짜와 화면의 날짜가 다르거나 객실 목록을 읽지 못함');
      if (r.offers.length !== rooms.texts.length) throw new Error(`객실 ${rooms.texts.length}개 중 ${r.offers.length}개만 읽힘`);
      const at = clock(), key = (o) => `${o.room}|${o.pack}`, cnt = new Map(); for (const o of r.offers) cnt.set(key(o), (cnt.get(key(o)) || 0) + 1);
      const same = r.offers.filter((o) => cnt.get(key(o)) > 1); // 이름이 잘려 구분되지 않는 옵션은 저장하지 않는다
      if (same.length) out.failures.push({ date: x.date, reason: `이름이 같아 구분할 수 없는 옵션 ${same.length}개 제외 (${[...new Set(same.map((o) => o.room))].join(', ')})` });
      const ok = r.offers.filter((o) => cnt.get(key(o)) === 1);
      out.offers.push(...ok.map((o) => ({ ...o, at })));
      bad = 0; log(`  ${n + 1}/${todo.length} ${x.date} 객실 ${ok.length}개 (판매 중 ${ok.filter((o) => !o.soldOut).length}개)`);
    } catch (e) {
      await checkBlocked(page).catch((b) => { b.partial = out; throw b; });
      const reason = e.message.split('\n')[0]; out.failures.push({ date: x.date, reason }); log(`  ${n + 1}/${todo.length} ${x.date} 실패: ${reason}`);
      if (++bad >= 3) { out.failures.push({ date: '', reason: '3번 연속 실패해 이 상품은 멈춤' }); log('  3번 연속 실패해 이 상품은 멈춰요.'); break; }
    }
  }
  return out;
}
