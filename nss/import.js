// 네스스 가격비교: 엑셀/CSV 가격표 읽기·검사. 화면에 의존하지 않는 함수만 둔다.
// 값은 고치거나 채우지 않는다. 틀린 줄은 사유를 붙여 빼고, 비어 있는 판매 여부·가격 기준은 「확인 불가」로 남긴다.
(() => {
  const RULES = typeof module !== 'undefined' && module.exports ? require('./match.js') : window.NSS_RULES;
  const COLS = ['facility_id', 'facility_name', 'store_name', 'product_name', 'product_url', 'room_type', 'package_name', 'stay_date', 'price', 'availability', 'price_basis', 'collected_at'];
  const EXTRA = ['condition_notes'];
  const norm = (s) => String(s ?? '').toLowerCase().replace(/[\s()\[\]·.,\/_\-~+&]/g, '');
  function parseCsv(t) {
    const rows = []; let r = [], c = '', q = false; t = t.replace(/^﻿/, '');
    const sep = (t.split(/\r?\n/, 1)[0].match(/\t/g) || []).length > 3 ? '\t' : ',';
    for (let i = 0; i < t.length; i++) {
      const ch = t[i];
      if (q) { if (ch === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += ch; }
      else if (ch === '"' && c === '') q = true;
      else if (ch === sep) { r.push(c); c = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && t[i + 1] === '\n') i++; r.push(c); rows.push(r); r = []; c = ''; }
      else c += ch;
    }
    if (c !== '' || r.length) { r.push(c); rows.push(r); }
    return rows.filter((x) => x.some((y) => String(y).trim()));
  }
  const pad = (n) => String(n).padStart(2, '0');
  function day(v) { // 2027-01-05, 2027.1.5, 2027/1/5, 20270105
    const m = String(v).trim().match(/^(20\d\d)[-./]?\s*(\d{1,2})[-./]?\s*(\d{1,2})\.?$/); if (!m) return '';
    const d = `${m[1]}-${pad(m[2])}-${pad(m[3])}`, t = new Date(d + 'T00:00:00Z');
    return !isNaN(t) && t.toISOString().slice(0, 10) === d ? d : '';
  }
  function stamp(v) { // 날짜만 있으면 00:00
    const m = String(v).trim().match(/^(\S+?)(?:[T\s]+(\d{1,2}):(\d{2})(?::\d{2})?(?:\.\d+)?)?$/), d = m && day(m[1]); if (!d) return '';
    if (m[2] && (+m[2] > 23 || +m[3] > 59)) return ''; return `${d} ${m[2] ? pad(m[2]) : '00'}:${m[3] || '00'}`;
  }
  const AVAIL = [[/^(판매중|판매|가능|예약가능|y|yes|o|true|available|instock)$/, 0], [/^(품절|마감|불가|예약불가|매진|n|no|x|false|soldout|unavailable|outofstock)$/, 1], [/^(|확인불가|unknown)$/, 2]];
  const BASIS = { 옵션가: '옵션가', option: '옵션가', 쿠폰적용가: '쿠폰적용가', 쿠폰가: '쿠폰적용가', coupon: '쿠폰적용가', 상품가: '상품가', 시작가: '시작가', 최저가: '시작가', start: '시작가', 확인불가: '확인 불가', '': '확인 불가' };
  // aoa: 첫 줄부터의 표, ctx: { facilities: [{id,name}], now: 'YYYY-MM-DD HH:mm' }
  function check(aoa, ctx) {
    const h = aoa.findIndex((r) => r.filter((c) => COLS.includes(String(c).trim().toLowerCase())).length >= 3);
    if (h < 0) return { fatal: '열 이름을 찾지 못했어요. 첫 줄에 ' + COLS.join(', ') + ' 이 있어야 해요.' };
    const head = aoa[h].map((c) => String(c ?? '').trim().toLowerCase()), miss = COLS.filter((c) => !head.includes(c));
    if (miss.length) return { fatal: '빠진 열이 있어요: ' + miss.join(', ') };
    const rows = [], seen = new Map();
    aoa.slice(h + 1).forEach((r, i) => {
      const raw = {}; for (const c of [...COLS, ...EXTRA]) raw[c] = head.includes(c) ? String(r[head.indexOf(c)] ?? '').trim() : '';
      if (!COLS.some((c) => raw[c])) return;
      const e = [], x = { line: h + i + 2, raw, errors: e };
      const byId = ctx.facilities.find((f) => String(f.id) === raw.facility_id), byName = ctx.facilities.filter((f) => norm(f.name) === norm(raw.facility_name));
      if (raw.facility_id && !byId) e.push('facility_id가 놀발 시설 목록에 없음');
      else if (byId && raw.facility_name && norm(byId.name) !== norm(raw.facility_name)) e.push(`facility_id와 facility_name이 다름 (${byId.id} = ${byId.name})`);
      else if (!raw.facility_id && byName.length !== 1) e.push(raw.facility_name ? 'facility_name이 놀발 시설 목록에 없음' : '시설이 비어 있음');
      x.facility = byId || byName[0] || null;
      const st = RULES.STORES.find(([n, s]) => norm(n) === norm(raw.store_name) || s === raw.store_name);
      if (!st) e.push(raw.store_name ? '지정한 8개 스토어가 아님' : 'store_name이 비어 있음');
      let u = null; try { u = new URL(raw.product_url); } catch (err) { /* 아래에서 처리 */ }
      const m = u && /^(m\.)?smartstore\.naver\.com$/.test(u.hostname) && u.pathname.match(/^\/([^/]+)\/products\/(\d{5,20})\/?$/);
      if (!m) e.push('product_url이 smartstore.naver.com/스토어/products/번호 형태가 아님');
      else if (st && m[1] !== st[1]) e.push(`product_url의 스토어(${m[1]})가 ${st[0]}(${st[1]})와 다름`);
      if (!raw.product_name) e.push('product_name이 비어 있음');
      if (!raw.room_type) e.push('room_type이 비어 있음');
      x.date = day(raw.stay_date); if (!x.date) e.push(raw.stay_date ? 'stay_date 형식이 맞지 않음 (예: 2027-01-05)' : 'stay_date가 비어 있음');
      const av = AVAIL.find(([re]) => re.test(norm(raw.availability))); x.off = av ? av[1] : 2; if (!av) e.push('availability는 판매중·품절·확인 불가 중 하나');
      const p = raw.price.replace(/원$/, '').trim();
      if (p === '') { x.price = null; if (x.off !== 1) e.push('price가 비어 있음'); }
      else if (!/^(\d+|\d{1,3}(,\d{3})+)(\.0+)?$/.test(p)) e.push('price가 숫자가 아님');
      else { x.price = Math.round(+p.replace(/,/g, '')); if (x.price < 1000 || x.price > 1e8) e.push('price가 1,000원~1억 원 범위를 벗어남'); }
      x.basis = BASIS[norm(raw.price_basis)]; if (!x.basis) e.push('price_basis는 옵션가·쿠폰적용가·상품가·시작가·확인 불가 중 하나');
      x.at = stamp(raw.collected_at); if (!x.at) e.push(raw.collected_at ? 'collected_at 형식이 맞지 않음 (예: 2026-12-14 13:50)' : 'collected_at이 비어 있음'); else if (x.at > ctx.now) e.push('collected_at이 미래임');
      Object.assign(x, { store: st ? st[1] : '', storeName: st ? st[0] : '', no: m ? m[2] : '', room: raw.room_type, pack: raw.package_name, name: raw.product_name, notes: raw.condition_notes });
      if (!e.length) {
        const k = JSON.stringify([x.facility.id, x.no, x.room, x.pack, x.date, x.basis]), y = seen.get(k);
        if (!y) seen.set(k, x);
        else if (y.at === x.at && (y.price !== x.price || y.off !== x.off)) { e.push(`중복인데 값이 다름 (${y.line}행)`); if (!y.errors.length) y.errors.push(`중복인데 값이 다름 (${x.line}행)`); }
        else if (x.at > y.at) { y.errors.push(`중복: 더 최근에 수집한 ${x.line}행을 씀`); seen.set(k, x); }
        else e.push(`중복 (${y.line}행과 같은 조건)`);
      }
      rows.push(x);
    });
    if (!rows.length) return { fatal: '가격이 적힌 줄이 없어요.' };
    return { rows, ok: rows.filter((x) => !x.errors.length), bad: rows.filter((x) => x.errors.length) };
  }
  const safe = (v) => { const s = String(v ?? ''), t = /^[=+\-@\t]/.test(s) ? "'" + s : s; return /[",\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  const toCsv = (rows) => '﻿' + rows.map((r) => r.map(safe).join(',')).join('\r\n') + '\r\n';
  const badCsv = (bad) => toCsv([['행', ...COLS, ...EXTRA, '오류 사유'], ...bad.map((x) => [x.line, ...[...COLS, ...EXTRA].map((c) => x.raw[c]), x.errors.join(' / ')])]);
  // 저장 묶음: 시설 → 상품별 가격 줄
  function group(ok) {
    const f = new Map();
    for (const x of ok) {
      const g = f.get(x.facility.id) || f.set(x.facility.id, { stay: String(x.facility.id), name: x.facility.name, items: new Map() }).get(x.facility.id);
      const it = g.items.get(x.no) || g.items.set(x.no, { no: x.no, store: x.store, name: x.name, o: [] }).get(x.no);
      it.o.push([x.date, x.room, x.pack, x.price, x.off, x.basis, x.at, x.notes || '']);
    }
    return [...f.values()].map((g) => ({ ...g, items: [...g.items.values()] }));
  }
  const api = { COLS, EXTRA, parseCsv, day, stamp, check, toCsv, badCsv, group };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else window.NSS_IMPORT = api;
})();
