// 네스스 가격 수집: targets.json 에 적힌 상품만 차례로 열어 가격을 읽고 /api/nss 에 저장한다. 사용법은 README.md
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath, pathToFileURL } from 'node:url';
import { collect, Blocked, WAIT, rest, today, clock } from './collect.mjs';
const need = createRequire(import.meta.url), P = need('../nss/parse.js'), { toCsv } = need('../nss/import.js');
const HERE = path.dirname(fileURLToPath(import.meta.url)), API = 'https://price-scraper-iota.vercel.app/api/';
const HELP = `사용법: node index.mjs [옵션]
  --dry-run          서버에 보내지 않고 out 폴더에 결과만 저장
  --headless         브라우저 창을 띄우지 않음
  --only 번호        상품번호 하나만
  --max-dates N      상품마다 앞에서 N개 날짜만
  --until 날짜       이 투숙일까지만 (예: 2027-02-28)
  --targets 파일     다른 목록 파일 (.json 또는 .csv)
  --browser 이름     chrome(기본) 또는 msedge`;

export function args(a) {
  const o = { dryRun: false, headless: false, only: '', maxDates: Infinity, until: '', targets: path.join(HERE, 'targets.json'), browser: 'chrome' };
  for (let i = 0; i < a.length; i++) {
    const val = () => { const v = a[++i]; if (!v || v.startsWith('--')) throw new Error(`${a[i - 1]} 뒤에 값이 필요해요.`); return v; };
    if (a[i] === '--dry-run') o.dryRun = true; else if (a[i] === '--headless') o.headless = true; else if (a[i] === '--only') o.only = val();
    else if (a[i] === '--max-dates') { o.maxDates = +val(); if (!Number.isInteger(o.maxDates) || o.maxDates < 1) throw new Error('--max-dates 는 1 이상의 정수예요.'); }
    else if (a[i] === '--until') { o.until = val(); if (!/^20\d\d-\d\d-\d\d$/.test(o.until)) throw new Error('--until 은 2027-02-28 형식이에요.'); }
    else if (a[i] === '--targets') o.targets = path.resolve(val()); else if (a[i] === '--browser') o.browser = val();
    else if (a[i] === '--help') o.help = true; else throw new Error(`모르는 옵션이에요: ${a[i]}\n${HELP}`);
  }
  return o;
}

export function readTargets(file, facilities) {
  let rows = fs.readFileSync(file, 'utf8').replace(/^﻿/, '');
  if (/\.csv$/i.test(file)) { const [h, ...b] = need('../nss/import.js').parseCsv(rows), k = h.map((x) => x.trim()); rows = b.map((r) => Object.fromEntries(k.map((c, i) => [c, (r[i] || '').trim()]))); } else rows = JSON.parse(rows);
  const seen = new Set();
  return rows.filter((r) => r.enabled !== false && !/^(false|0|n)$/i.test(r.enabled ?? '')).map((r, i) => {
    const bad = (m) => new Error(`목록 ${i + 1}번째 (${r.product_url || '주소 없음'}): ${m}`);
    const st = P.STORES.find(([n, s]) => P.norm(n) === P.norm(r.store_name) || s === r.store_name); if (!st) throw bad('store_name 이 지정한 8개 스토어가 아니에요.');
    const m = String(r.product_url).match(/^https:\/\/(?:m\.)?smartstore\.naver\.com\/([^/?#]+)\/products\/(\d{5,20})\/?(?:[?#].*)?$/); if (!m || m[1] !== st[1]) throw bad(`product_url 이 ${st[0]}(${st[1]}) 상품 주소가 아니에요.`);
    const f = r.facility_id ? facilities.find((x) => String(x.id) === String(r.facility_id)) : facilities.find((x) => P.norm(x.name) === P.norm(r.facility_name));
    if (!f) throw bad('놀발 시설 목록에 없는 시설이에요.'); if (r.facility_id && r.facility_name && P.norm(f.name) !== P.norm(r.facility_name)) throw bad(`facility_id 는 「${f.name}」이에요.`);
    if (seen.has(m[2])) throw bad('같은 상품이 두 번 있어요.'); seen.add(m[2]);
    return { facility: f, store: st[0], slug: st[1], no: m[2], url: `https://smartstore.naver.com/${st[1]}/products/${m[2]}`, pre: typeof r.pre_select === 'string' && r.pre_select ? JSON.parse(r.pre_select) : r.pre_select || {} };
  });
}

// 저장 요청. 가격 줄: [투숙일, 객실, 패키지, 가격, 0 판매중·1 마감, 가격 기준, 수집 시각, 메모]
export const toBody = (t, r) => ({ action: 'import', stay: String(t.facility.id), collection_method: 'local_playwright', items: [{ no: t.no, store: t.slug, name: r.name, seller: r.seller, product_url: t.url, o: r.offers.map((o) => [o.date, o.room, o.pack, o.sale, o.soldOut ? 1 : 0, '옵션가', o.at, '']) }] });

export async function run(opt, { api = API, prepare, outDir = path.join(HERE, 'out') } = {}) {
  const dir = path.join(outDir, `${clock().replace(/[-:]/g, '').replace(' ', '_')}${String(new Date().getSeconds()).padStart(2, '0')}` + (opt.dryRun ? '_dry-run' : '')); fs.mkdirSync(dir, { recursive: true });
  const log = (m) => { console.log(m); fs.appendFileSync(path.join(dir, 'log.txt'), `${clock()} ${m}\n`); };
  const call = async (p, body) => {
    let j; try { j = await (await fetch(api + p, { signal: AbortSignal.timeout(60000), ...(body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}) })).json(); } catch { throw new Error('대시보드 서버에 연결하지 못했어요.'); }
    if (!j.ok) throw new Error(j.error || '서버 오류가 났어요.'); return j;
  };
  const facilities = (await call('nolbal-facilities')).facilities, find = P.facilityFinder(facilities);
  const list = readTargets(opt.targets, facilities).filter((t) => !opt.only || t.no === opt.only); if (!list.length) throw new Error('수집할 상품이 없어요. targets 파일을 확인해 주세요.');
  log(`${opt.dryRun ? '[시험: 서버에 보내지 않음] ' : ''}상품 ${list.length}개를 시작해요.`);
  const { chromium } = await import('playwright-core');
  const br = await chromium.launch({ channel: opt.browser, headless: opt.headless }).catch((e) => { throw new Error(`${opt.browser} 를 열지 못했어요. 설치되어 있는지 확인하거나 --browser msedge 로 실행해 주세요. (${e.message.split('\n')[0]})`); });
  const results = [];
  try {
    const ctx = await br.newContext({ locale: 'ko-KR', timezoneId: 'Asia/Seoul', viewport: { width: 1360, height: 900 } }); if (prepare) await prepare(ctx);
    for (const [i, t] of list.entries()) {
      if (i) await rest(WAIT.page);
      log(`\n[${i + 1}/${list.length}] ${t.store} · ${t.facility.name} · ${t.url}`);
      const x = { facility_id: String(t.facility.id), facility_name: t.facility.name, store_name: t.store, product_url: t.url, collection_method: 'local_playwright', status: '', reason: '' }; results.push(x);
      const page = await ctx.newPage(); page.on('dialog', (d) => d.dismiss().catch(() => {}));
      let r = null, blocked = false;
      try { r = await collect(page, t, { log, maxDates: opt.maxDates, until: opt.until, verify: (name) => { const f = find(name, t.facility); if (f && f.id !== t.facility.id) throw new Error(`상품명이 「${f.name}」으로 보여 목록의 시설과 달라요. 저장하지 않음`); } }); } catch (e) { blocked = e instanceof Blocked; r = e.partial || null; x.status = blocked ? '차단' : '실패'; x.reason = e.message.split('\n')[0]; log(`${x.status}: ${x.reason}`); }
      await page.close().catch(() => {});
      if (r) {
        Object.assign(x, { product_name: r.name, seller: r.seller, base_price: r.base, option_type: r.kind === 'days' ? '1단 날짜형' : '2단 조합형', sold_out_dates: r.soldOutDates, failures: r.failures, offers: r.offers });
        if (!r.offers.length) { x.status ||= '실패'; x.reason ||= '읽은 가격이 없음'; log('읽은 가격이 없어요.'); }
        else {
          const on = r.offers.filter((o) => !o.soldOut).length, days = new Set(r.offers.map((o) => o.date)); x.status ||= r.failures.length ? '일부 성공' : '성공';
          log(`읽음: 날짜 ${days.size}개, 가격 ${r.offers.length}개 (판매 중 ${on}, 품절 ${r.offers.length - on})`);
          x.match = await matches(call, t, r.offers).catch(() => null);
          log(x.match ? `객실·패키지 ${x.match.total}종 중 ${x.match.linked}종 자동 연결, ${x.match.waiting.length}종 검토 대기` : '놀발 객실과의 연결은 확인하지 못했어요. 대시보드에서 확인해 주세요.');
          if (!opt.dryRun) { try { const j = await call('nss', toBody(t, r)); x.saved = j.saved; log(`저장: ${j.saved}개 (${j.at})`); } catch (e) { x.status = '저장 실패'; x.reason = e.message; log('저장하지 못했어요. ' + e.message); } }
        }
      }
      write(dir, results);
      if (blocked) { log('\n네이버가 막아서 남은 상품도 열지 않고 멈춰요. 우회하지 않아요.'); break; }
    }
  } finally { await br.close().catch(() => {}); }
  write(dir, results); log(`\n결과: ${dir}`);
  return { dir, results };
}

async function matches(call, t, offers) { // 저장은 대시보드가 다시 판단하므로 여기서는 알려 주기만 한다
  const d = offers.map((o) => o.date).sort(), [a, b] = await Promise.all([call(`nss?stay=${t.facility.id}`), call(`nolbal-lowest?q=${t.facility.id}&from=${d[0]}&to=${d[d.length - 1]}`)]);
  const names = [...new Set(P.ownRows('', b, '').map((x) => x.name))]; if (!names.length) return null;
  const links = new Set(a.rows.filter((x) => x.t === 'link').map((x) => x.id)), kinds = [...new Map(offers.map((o) => [`${o.room}|${o.pack}`, o]))], waiting = kinds.filter(([k, o]) => !links.has(k) && !P.autoLink(t.facility.name, o, names)).map(([k]) => k.replace('|', ' / '));
  return { total: kinds.length, linked: kinds.length - waiting.length, waiting };
}
function write(dir, results) {
  fs.writeFileSync(path.join(dir, 'result.json'), JSON.stringify(results, null, 2));
  const H = ['facility_id', 'facility_name', 'store_name', 'product_name', 'product_url', 'room_type', 'package_name', 'stay_date', 'price', 'availability', 'price_basis', 'collected_at', 'collection_method'];
  fs.writeFileSync(path.join(dir, 'result.csv'), toCsv([H, ...results.flatMap((x) => (x.offers || []).map((o) => [x.facility_id, x.facility_name, x.store_name, x.product_name, x.product_url, o.room, o.pack, o.date, o.sale, o.soldOut ? '품절' : '판매중', '옵션가', o.at, x.collection_method]))]));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const o = args(process.argv.slice(2));
    if (o.help) console.log(HELP); else { const { results } = await run(o); if (results.some((x) => x.status !== '성공')) process.exitCode = 1; }
  } catch (e) { console.error(e.message); process.exitCode = 1; }
}
