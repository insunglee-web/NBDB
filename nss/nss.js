// 22 네스스 가격비교: 시설을 검색하면 한 달치 룸타입별 놀발·지정 스마트스토어 8곳 가격을 나란히 보여준다.
// 매칭 규칙은 match.js, 엑셀/CSV 검사는 import.js. 네이버는 자동 조회하지 않는다. 사용자가 올린 가격표와 복사한 상품 페이지(이 탭에서 Ctrl+V)에서 상품·가격만 읽어 서버(/api/nss)에 저장하고 모두 함께 본다.
// 값이 없으면 추측하지 않고 비워 둔다.
(() => {
  const { STORES, WORDS, ALIAS } = typeof module !== 'undefined' && module.exports ? require('./match.js') : window.NSS_RULES;
  const norm = (s) => String(s ?? '').toLowerCase().replace(/[\s()\[\]·.,\/_\-~+&]/g, '');
  const price = (v) => { const n = +String(v ?? '').replace(/[^\d]/g, ''); return n > 0 ? n : null; };

  // 놀발 옵션 이름 「[패키지] 객실」을 나눈다. 패키지 표시가 없으면 비워 둔다.
  function splitRoom(name) { const m = String(name).trim().match(/^((?:\[[^\]]*\]\s*)+)(.+)$/); return m ? { pack: m[1].trim(), room: m[2].trim() } : { pack: '', room: String(name).trim() }; }
  function ownRows(stay, j, when) {
    return (j.days || []).flatMap((d) => (d.rooms || []).map((r) => ({ stay, src: 'api', name: r.name, ...splitRoom(r.name), date: d.date, list: null, sale: r.price || null, coupon: null, left: r.soldOut ? 0 : r.available, at: when })));
  }
  // ── 붙여넣은 스마트스토어 상품 페이지 읽기 ──
  // 두 가지 꼴: ① 객실은 상품명, 옵션이 날짜 목록 ② 날짜를 고른 뒤 펼친 객실 목록
  const isPage = (t) => /상품 가격\s*[\d,]+원/.test(t) && /옵션 선택/.test(t) && /상품번호\s*\d{8,}/.test(t);
  function dateOf(t, today) { // 2027-01-05(화) 또는 01월05일(화). 해가 없으면 오늘 이후에서 요일이 맞는 해
    let m = t.match(/(20\d\d)[-.년]\s*(\d{1,2})[-.월]\s*(\d{1,2})/); const p = (n) => String(n).padStart(2, '0');
    if (m) return `${m[1]}-${p(m[2])}-${p(m[3])}`;
    m = t.match(/(\d{1,2})월\s*(\d{1,2})일\s*(?:\(([일월화수목금토])\))?/); if (!m) return '';
    for (let y = +today.slice(0, 4); y < +today.slice(0, 4) + 2; y++) {
      const d = `${y}-${p(m[1])}-${p(m[2])}`;
      if (d >= today && (!m[3] || '일월화수목금토'[new Date(d + 'T00:00:00Z').getUTCDay()] === m[3])) return d;
    }
    return '';
  }
  function splitItem(t) { // 「S25 스테이 클린B [2026] 워터파크」 → 객실 / 패키지
    if (/^\[/.test(t)) return splitRoom(t);
    const i = t.indexOf('['); return i > 0 ? { room: t.slice(0, i).trim(), pack: t.slice(i).trim() } : { room: t, pack: '' };
  }
  function parsePage(text, html, today) {
    const L = text.replace(/\[((?:[^\[\]]|\[[^\]]*\])*)\]\((?:https?:[^)\s]*)\)/g, '$1').split(/\r?\n/).map((x) => x.replace(/^\s*\*\s*/, '').replace(/\s+/g, ' ').trim()).filter(Boolean);
    const all = L.join('\n'), no = all.match(/상품번호\s*(\d{8,})/)[1], pi = L.findIndex((x) => /상품 가격\s*[\d,]+원/.test(x));
    const base = price(L[pi].match(/상품 가격\s*([\d,]+)원/)[1]);
    let n = pi - 1; while (n >= 0 && /^(평점|[\d(),.%\s]+$|최근 |도움말|할인|.*리뷰$)/.test(L[n])) n--;
    const name = L[n] || '', near = L.slice(Math.max(0, pi - 3), pi + 4).join(' ').match(/(?:정상가|원래 가격|할인 전)[^\d]{0,10}([\d,]+)원/);
    const slug = `${html}\n${text}`.match(new RegExp(`smartstore\\.naver\\.com/([^/"'\\s?#]+)/products/${no}`));
    const biz = all.match(/상호명\s*\n?\s*([^\n(]+)/), seller = biz ? biz[1].trim() : '';
    const a = L.findIndex((x) => /^옵션 선택/.test(x)), b = L.findIndex((x, i) => i > a && /^구매하기/.test(x));
    const box = L.slice(a + 1, b < 0 ? a + 1 : b), has = (x) => / \/ /.test(x) && !/\([+-][\d,]+원\)/.test(x);
    let k = -1, picked = ''; box.forEach((x, i) => { if (has(x) && i === k + 1) { k = i; picked = dateOf(x, today) || picked; } });
    const items = box.slice(k + 2).filter((x) => !/(선택|하세요|주세요)$/.test(x)).map((x) => { // k+1 은 펼친 옵션의 제목
      const d = x.match(/\(([+-])([\d,]+)원\)/), add = d ? (d[1] === '-' ? -1 : 1) * price(d[2]) : 0;
      return { t: x.replace(/\([+-][\d,]+원\)/, '').replace(/\(?품절\)?/, '').trim(), sale: base + add, soldOut: /품절/.test(x) };
    }).filter((x) => x.t);
    const dated = items.filter((x) => dateOf(x.t, today) && /^(20\d\d|\d{1,2}월)/.test(x.t));
    let kind = '', offers = [];
    if (items.length && dated.length === items.length) {
      kind = 'days'; const m = name.match(/\s[-–]\s(.+)$/);
      if (m) { // 상품명 「숙소 - 객실+패키지」, 괄호 밖의 첫 + 에서 나눔
        let dep = 0, c = -1; [...m[1]].some((ch, i) => { if (ch === '(') dep++; if (ch === ')') dep--; if (ch === '+' && !dep) { c = i; return true; } return false; });
        const rp = c < 0 ? { room: m[1].trim(), pack: '' } : { room: m[1].slice(0, c).trim(), pack: m[1].slice(c + 1).trim() };
        offers = items.map((x) => ({ date: dateOf(x.t, today), ...rp, sale: x.sale, soldOut: x.soldOut }));
      }
    } else if (items.length && picked) {
      kind = 'rooms';
      const plans = new Set(); L.forEach((x, i) => { if (x === '판매 요금제') for (let j = i + 1; j < L.length && /^\[/.test(L[j]); j++) plans.add(L[j]); });
      offers = items.map((x) => { // 네이버가 잘라 보여준 패키지 이름은 같은 페이지의 요금제 이름 하나와만 맞을 때 되살린다
        const rp = splitItem(x.t), full = [...plans].filter((q) => rp.pack && q.startsWith(rp.pack));
        return { date: picked, room: rp.room, pack: full.length === 1 ? full[0] : full.length ? '' : rp.pack, sale: x.sale, soldOut: x.soldOut };
      });
    } else if (items.length) kind = 'nodate';
    return { no, name, base, list: near ? price(near[1]) : null, seller, shop: slug ? slug[1] : '', kind, picked, offers };
  }
  // 이름 표기만 다른 같은 객실·패키지 찾기: 낱말이 모두 같고 놀발 옵션이 딱 하나일 때만 자동으로 잇는다
  const words = (t) => (String(t).toLowerCase().match(/[a-z]+\d*|[가-힣]+|\d+/g) || []).sort().join('|');
  const roomKey = (stay, t) => words((ALIAS[stay] || []).reduce((x, re) => x.replace(re, ' '), t).replace(/타워/g, ' ').replace(/형/g, ''));
  function packKey(stay, t) {
    let x = String(t).toLowerCase().replace(/\[?20\d\d년?\]?/g, ' ').replace(/패키지|pkg|package/g, ' ');
    for (const w of WORDS[stay] || []) x = x.split(w.toLowerCase()).join(' ');
    const n = (x.match(/\d+\s*인/g) || []).map((v) => v.replace(/\s/g, '')); return [...words(x.replace(/\d+\s*인/g, ' ')).split('|').filter(Boolean), ...n].sort().join('|');
  }
  function autoLink(stay, o, names) {
    const a = roomKey(stay, o.room), b = packKey(stay, o.pack); if (!a || !b) return '';
    const hit = names.filter((n) => { const q = splitRoom(n); return roomKey(stay, q.room) === a && packKey(stay, q.pack) === b; });
    return hit.length === 1 ? hit[0] : '';
  }
  // 자동으로 못 이은 옵션의 후보: 객실·패키지 낱말이 겹치는 비율 (0~1)
  function nearest(stay, o, names) {
    const bag = (room, pack) => new Set([...roomKey(stay, room).split('|'), ...packKey(stay, pack).split('|')].filter(Boolean)), a = bag(o.room, o.pack);
    return names.map((n) => { const q = splitRoom(n), b = bag(q.room, q.pack), both = [...a].filter((x) => b.has(x)).length; return { name: n, score: both / (new Set([...a, ...b]).size || 1) }; }).sort((x, y) => y.score - x.score)[0] || null;
  }
  const core = { STORES, WORDS, price, splitRoom, ownRows, isPage, parsePage, autoLink, roomKey, packKey, dateOf, nearest };
  if (typeof module !== 'undefined' && module.exports) { module.exports = core; return; }

  // ---------- 화면 ----------
  const $ = (id) => document.getElementById(id), KEY = 'nbdb-nss', BASE = 'https://price-scraper-iota.vercel.app/api/';
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const won = (n) => n.toLocaleString('ko-KR'), p2 = (n) => String(n).padStart(2, '0');
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; };
  const addYm = (ym, n) => { const d = new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5) - 1 + n, 1)); return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}`; };
  const daysOf = (ym) => { const n = new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5), 0)).getUTCDate(), t = today(); return Array.from({ length: n }, (_, i) => `${ym}-${p2(i + 1)}`).filter((d) => d >= t); };
  const say = (t, bad) => { $('nssMsg').textContent = t; $('nssMsg').className = 'su-msg' + (bad ? ' err' : ''); };
  const sellerOk = (o) => STORES.some(([n, s]) => n === o.store && s === o.shop), nameOf = (s) => (STORES.find(([, x]) => x === s) || [''])[0];
  const AHEAD = 5; // 몇 달 뒤까지 넘길 수 있나
  const IMP = window.NSS_IMPORT;
  let has = new Set(), hist = null, draft = null, list = [], pick = null, ym = today().slice(0, 7), offers = [], ads = {}, links = {}, got = 0, err = '', all = false;
  const own = {}; // `${PK}|${달}` → { at, o: { 옵션: { 날짜: [가격, 남은 객실] } } } 또는 { wait } / { err }

  async function call(path, body) {
    let j;
    try { j = await (await fetch(BASE + path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {})).json(); } catch (e) { throw new Error('서버에 연결하지 못했어요.'); }
    if (!j.ok) throw new Error(j.error || '불러오지 못했어요.');
    return j;
  }
  async function pull(stay = pick && pick.id) { // 모두가 함께 보는 경쟁 가격
    const j = await call('nss' + (stay ? `?stay=${stay}` : '')); if (pick && String(stay) !== String(pick.id)) { has = new Set(j.stays); return; } // 그사이 다른 시설로 바뀜
    offers = []; ads = {}; links = {}; has = new Set(j.stays || []); const last = new Map();
    for (const { stay: id0, t, id, v, at } of j.rows) {
      if (t === 'page') for (const [date, room, pack, sale, off, basis, got0, notes] of v.o) {
        const o = { stay: id0, no: id.split('|')[0], name: v.name, store: nameOf(v.store), shop: v.shop, method: v.method || 'paste', date, room, pack, sale, off, soldOut: off === 1, basis: basis || '옵션가', at: got0 || at, notes: notes || '' };
        const k = [o.stay, o.no, room, pack, date, o.basis].join('\t'), p = last.get(k); if (!p || o.at >= p.at) last.set(k, o); // 붙여넣기와 파일이 겹치면 최근 것
      }
      else if (t === 'ad') ads[id] = v; else if (t === 'link') links[`${id0}|${id}`] = v;
      else if (t === 'comp' && v.ad) ads[`${v.store}|${norm(v.name)}`] = v.ad;
    }
    offers = [...last.values()]; got = Date.now(); err = '';
  }
  const adOf = (o) => ads[o.no] || ads[`${(STORES.find(([n]) => n === o.store) || [])[1]}|${norm(o.name)}`] || '';
  async function loadOwn() { // 놀발 요금: 보고 있는 달만
    const k = `${pick.id}|${ym}`, c = own[k], d = daysOf(ym);
    if (!d.length || c && (c.wait || c.o && Date.now() - c.at < 1800e3)) return;
    own[k] = { wait: true }; render();
    try {
      const j = await call(`nolbal-lowest?q=${pick.id}&from=${d[0]}&to=${d[d.length - 1]}`), o = {};
      for (const x of ownRows('', j, '')) (o[x.name] = o[x.name] || {})[x.date] = [x.sale, x.left];
      own[k] = { at: Date.now(), o };
    } catch (e) { own[k] = { err: e.message }; }
    render();
  }
  // 시설 이름에서 흔하지 않은 낱말: 상품이 이 시설 것인지 확인할 때, 패키지 이름에서 시설명을 뺄 때
  function rare(f) {
    if (WORDS[f.name]) return WORDS[f.name];
    const tk = (n) => [...new Set(n.split(/[\s()\[\]&·,\/]+/).filter((w) => w.length > 1))];
    return tk(f.name).filter((w) => list.filter((x) => tk(x.name).includes(w)).length <= 2 && !/^(호텔|리조트|펜션|풀빌라|글램핑|앤|더|the|hotel|resort)$/i.test(w));
  }
  const isHere = (name, f) => { const n = norm(name), w = rare(f); return n.includes(norm(f.name)) || (WORDS[f.name] ? w.every((x) => n.includes(norm(x))) : w.some((x) => n.includes(norm(x)))); };

  function whose(name) { // 시설명이 그대로 들어 있는 곳(가장 긴 이름) → 지금 보는 시설 → 낱말이 맞는 곳이 하나뿐일 때
    const full = list.filter((x) => norm(name).includes(norm(x.name))).sort((a, b) => b.name.length - a.name.length)[0], some = list.filter((x) => isHere(name, x));
    return full || (pick && isHere(name, pick) ? pick : some.length === 1 ? some[0] : null);
  }

  const linkKey = (o) => `${o.stay}|${o.room}|${o.pack}`;
  const ownNames = () => [...new Set(Object.keys(own).filter((k) => k.startsWith(pick.id + '|')).flatMap((k) => Object.keys(own[k].o || {})))];
  function match(o, names) { // { to, status, confidence }
    const l = links[linkKey(o)]; if (l) return { to: l, status: '사람 확인', confidence: 1 };
    const a = autoLink(pick.name, o, names);
    if (a) return { to: a, status: '자동 확정', confidence: (ALIAS[pick.name] || []).some((re) => new RegExp(re.source).test(o.room)) ? 0.9 : 1 };
    const n = nearest(pick.name, o, names); return { to: '', status: '검토 대기', confidence: n ? Math.round(n.score * 100) / 100 : 0, near: n && n.score >= 0.4 ? n.name : '' };
  }
  // 빨강·초록 비교에서 빼는 사유. 빈 글자면 비교 대상
  function why(o, linked) {
    if (o.soldOut) return '마감';
    if (adOf(o) !== '일반') return adOf(o) ? '광고 상품' : '광고 여부 확인 필요';
    if (!sellerOk(o)) return '판매처 확인 필요';
    if (!linked) return '객실·패키지 확인 필요';
    if (o.basis !== '옵션가') return o.basis === '확인 불가' ? '가격 기준 확인 불가' : o.basis;
    return o.off === 2 ? '판매 여부 확인 불가' : '';
  }
  function blocks() { // 룸타입별 { room, pack, own, st: { 스토어: { 날짜: [가격들] } } }
    const c = own[`${pick.id}|${ym}`] || {}, names = Object.keys(c.o || {}), known = ownNames(), days = new Set(daysOf(ym)), map = new Map();
    for (const n of names) map.set(n, { ...splitRoom(n), own: c.o[n], linked: true, st: {} });
    for (const o of offers) {
      if (o.stay !== String(pick.id) || !days.has(o.date) || adOf(o) === '광고') continue;
      const to = match(o, known).to, k = to || `?${roomKey(pick.name, o.room)}|${packKey(pick.name, o.pack)}`;
      if (!map.has(k)) map.set(k, to ? { ...splitRoom(to), own: null, linked: true, st: {} } : { room: o.room || o.name, pack: o.pack, own: null, linked: false, st: {} });
      const s = map.get(k).st, d = s[o.store] = s[o.store] || {}; (d[o.date] = d[o.date] || []).push(o);
    }
    const low = (b) => Math.min(...Object.values(b.own || {}).map((v) => v[0] || 1e9), 1e9);
    return [...map.values()].sort((a, b) => Object.keys(b.st).length - Object.keys(a.st).length || low(a) - low(b));
  }
  const plain = (p) => p.replace(/\[([^\[\]]*)\]/g, '$1 ').trim();
  const when = (at) => `${+at.slice(5, 7)}/${+at.slice(8, 10)} ${at.slice(11, 16)}`;
  const urlOf = (o) => `https://smartstore.naver.com/${esc(o.shop || 'main')}/products/${esc(o.no)}`;
  const HOW = { paste: '상품 페이지 붙여넣기', upload: '엑셀·CSV' }, SHORT = { 쿠폰적용가: '쿠폰가', '가격 기준 확인 불가': '기준 확인 불가', '판매 여부 확인 불가': '판매 확인 불가' };
  function render() {
    const now = today().slice(0, 7); if (ym < now) ym = now;
    $('nssYm').textContent = `${+ym.slice(0, 4)}년 ${+ym.slice(5)}월`;
    $('nssPrev').disabled = ym <= now; $('nssNext').disabled = ym >= addYm(now, AHEAD);
    document.querySelectorAll('#nssMonths [data-ym]').forEach((b) => b.setAttribute('aria-pressed', String(addYm(now, +b.dataset.ym) === ym)));
    const T = $('nssTable'), F = $('nssFoot');
    if (!pick) { T.innerHTML = `<p class="nss-empty">${err ? esc(err) : '시설명을 검색해 주세요.'}</p>`; F.innerHTML = ''; manage(); return; }
    const c = own[`${pick.id}|${ym}`] || {}, days = daysOf(ym), bl = blocks(), here = offers.filter((o) => o.stay === String(pick.id) && o.date >= today() && adOf(o) !== '광고');
    const comp = bl.filter((b) => Object.keys(b.st).length), show = all ? bl : bl.slice(0, Math.max(comp.length, 12)), out = {};
    let win = 0, lose = 0;
    const body = show.map((b) => {
      const lines = STORES.map(([n]) => [n, b.st[n]]).filter(([, r]) => r).map(([n, r]) => {
        const cells = days.map((d) => { // 비교되는 가격 → 나머지 순으로 하나를 크게, 쿠폰가는 작게 함께
          const l = (r[d] || []).map((o) => ({ o, no: why(o, b.linked) })); if (!l.length) return null;
          for (const x of l) if (x.no) out[x.no] = (out[x.no] || 0) + 1;
          l.sort((x, y) => !!x.no - !!y.no || x.o.soldOut - y.o.soldOut || (x.o.basis !== '옵션가') - (y.o.basis !== '옵션가') || x.o.sale - y.o.sale);
          const cp = l.slice(1).find((x) => x.o.basis === '쿠폰적용가' && !x.o.soldOut); return { ...l[0], cp: cp && cp.o };
        });
        return { n, cells, any: cells.find(Boolean).o, last: cells.filter(Boolean).map((x) => x.o.at).sort().pop() };
      });
      const mine = days.map((d) => (b.own && b.own[d]) || null), min = days.map((d, i) => Math.min(...lines.map((l) => (l.cells[i] && !l.cells[i].no ? l.cells[i].o.sale : 1e9))));
      const ownRow = days.map((d, i) => { const v = mine[i]; if (!v || !v[0]) return '<td class="na">·</td>'; if (!v[1]) return '<td class="na">마감</td>';
        if (min[i] < 1e9) { if (min[i] < v[0]) lose++; else win++; } return `<td class="${min[i] < 1e9 && v[0] <= min[i] ? 'best' : ''}">${won(v[0])}</td>`; }).join('');
      return `<tbody><tr class="hd"><th scope="rowgroup">${esc(b.room)}${b.pack ? `<small>${esc(plain(b.pack))}</small>` : ''}</th>${days.map((d) => { const w = new Date(d + 'T00:00:00Z').getUTCDay(); return `<th scope="col" class="${w === 0 ? 'sun' : w === 6 ? 'sat' : ''}">${+d.slice(8)}<small>${'일월화수목금토'[w]}</small></th>`; }).join('')}</tr>
        <tr class="me"><th scope="row">놀이의발견</th>${b.own ? ownRow : `<td class="na" colspan="${days.length}">${c.wait ? '불러오는 중…' : c.err ? '요금을 불러오지 못했어요' : b.linked ? '이 달 요금 없음' : '같은 객실 없음 · 검토 대기'}</td>`}</tr>
        ${lines.map(({ n, cells, any, last }) => { const bad = /^(광고|판매처)/.test(why({ ...any, soldOut: false }, true)) ? why({ ...any, soldOut: false }, true) : '';
          return `<tr><th scope="row"><a href="${urlOf(any)}" target="_blank" rel="noopener noreferrer">${n}</a><small>${when(last)} 수집${bad ? ` · <b class="nss-need">${bad}</b>` : ''}</small></th>${cells.map((x, i) => { if (!x) return '<td class="na">·</td>'; const { o, no, cp } = x, v = mine[i];
            const tip = esc([`${o.name}`, `${o.basis} · ${o.at} 수집 · ${HOW[o.method]}`, no && `비교 제외: ${no}`, o.notes].filter(Boolean).join('\n'));
            if (o.soldOut) return `<td class="na" title="${tip}">마감</td>`;
            return `<td class="${no ? 'ex' : v && v[0] && v[1] && o.sale < v[0] ? 'cheap' : ''}" title="${tip}">${won(o.sale)}${no && no !== bad && b.linked ? `<small>${SHORT[no] || no}</small>` : ''}${cp ? `<small>쿠폰 ${won(cp.sale)}</small>` : ''}</td>`; }).join('')}</tr>`; }).join('')}</tbody>`;
    }).join('');
    const months = [...new Set(here.filter((o) => !o.soldOut).map((o) => o.date.slice(0, 7)))].sort().filter((m) => m !== ym && m <= addYm(now, AHEAD));
    $('nssSum').innerHTML = !got ? (err ? esc(err) : '불러오는 중…') : win + lose ? `비교한 ${win + lose}건 중 <b class="${lose ? 'nss-lose' : 'nss-win'}">${lose ? `${lose}건은 스토어가 더 싸요` : '더 싼 스토어는 없어요'}</b>`
      : `${+ym.slice(5)}월에는 비교할 수 있는 스토어 가격이 없어요.${months.map((m) => ` <button type="button" data-go="${m}">${+m.slice(5)}월 보기</button>`).join('')}`;
    T.innerHTML = bl.length ? `<div class="nss-sc"><table>${body}</table></div>${bl.length > show.length ? `<button type="button" class="btn" id="nssAll">객실 ${bl.length - show.length}개 더 보기</button>` : ''}`
      : `<p class="nss-empty">${c.wait || !c.o && !c.err ? '놀발 요금을 불러오는 중…' : c.err ? esc(c.err) + ' <button type="button" class="btn" id="nssRetry">다시 불러오기</button>' : '이 달에 등록된 요금이 없어요.'}</p>`;
    const none = STORES.map(([n]) => n).filter((n) => !offers.some((o) => o.store === n)), ex = Object.entries(out);
    F.innerHTML = (ex.length ? `<p>비교에서 뺀 가격: ${ex.map(([k, v]) => `${k} ${v}건`).join(', ')}</p>` : '') + (got && none.length ? `<p>아직 가격이 없는 스토어: ${none.join(', ')}</p>` : '');
    manage();
  }

  // ---------- 가격 데이터 관리 ----------
  function manage() {
    $('nssOut').disabled = !offers.length;
    const names = pick ? ownNames() : [], src = [...new Map(offers.map((o) => [o.no, o])).values()];
    $('nssSrc').innerHTML = src.length ? `<h4>${esc(pick.name)} 출처</h4><ul>${src.map((o) => { const mine = offers.filter((x) => x.no === o.no), ad = adOf(o);
      return `<li><div><b>${o.store}</b> <a href="${urlOf(o)}" target="_blank" rel="noopener noreferrer">${esc(o.name)}</a><small>가격 ${mine.length}개 · 마지막 수집 ${esc(mine.map((x) => x.at).sort().pop())} · ${HOW[o.method]}</small></div><span>${ad ? '' : '<b class="nss-need">광고 여부 확인 필요</b> '}${['일반', '광고'].map((v) => `<button type="button" data-ad="${v}" data-no="${esc(o.no)}" aria-pressed="${ad === v}">${v === '일반' ? '광고 아님' : '광고'}</button>`).join('')}</span></li>`; }).join('')}</ul>` : '';
    const wait = names.length ? [...new Map(offers.filter((o) => adOf(o) !== '광고').map((o) => [linkKey(o), o])).values()].map((o) => ({ o, m: match(o, names) })).filter((x) => !x.m.to) : [];
    $('nssWait').innerHTML = wait.length ? `<h4>검토 대기 ${wait.length}개 <small>같은 객실·패키지인지 자동으로 확정하지 못한 옵션이에요. 맞는 놀발 객실을 고르면 비교에 들어가요.</small></h4><ul>${wait.slice(0, 60).map(({ o, m }) => `<li><div><b>${o.store}</b> ${esc(o.room)}<small>${o.pack ? esc(o.pack) : '패키지 확인 불가'}${m.near ? ` · 비슷한 객실: ${esc(m.near)} (일치도 ${Math.round(m.confidence * 100)}%)` : ''}</small></div><select data-link="${esc(linkKey(o))}" aria-label="${esc(o.room)}과 같은 놀발 객실"><option value="">놀발 객실 고르기</option>${names.map((n) => `<option>${esc(n)}</option>`).join('')}</select></li>`).join('')}</ul>` : '';
    history();
  }
  async function history() { // 수집할 때마다 쌓인 기록에서 이 달 변동
    const box = $('nssHist'); if (!pick || !$('nssMng').open) return;
    if (!hist || hist.id !== pick.id) { hist = { id: pick.id, l: null }; const id = pick.id; box.innerHTML = '<p>수집 기록을 불러오는 중…</p>'; try { const l = (await call(`nss?history=${id}`)).history; if (hist.id !== id) return; hist.l = l; } catch (e) { if (hist.id === id) { hist = null; box.innerHTML = `<p>수집 기록을 불러오지 못했어요. ${esc(e.message)}</p>`; } return; } }
    if (!hist.l) return;
    const prev = new Map(), rows = [];
    for (const s of hist.l) {
      const g = new Map(); for (const [date, room, pack, sale, off, basis] of s.o) if (date.startsWith(ym)) { const k = [s.no, room, pack, basis || '옵션가'].join('\t'); (g.get(k) || g.set(k, []).get(k)).push({ date, sale, off, at: s.at }); }
      for (const [k, l] of g) {
        const p = prev.get(k) || new Map(), up = [], down = []; let same = 0;
        for (const x of l) { const y = p.get(x.date); if (y && y.sale && x.sale) { if (x.sale > y.sale) up.push(x.sale - y.sale); else if (x.sale < y.sale) down.push(y.sale - x.sale); else same++; } p.set(x.date, x); }
        prev.set(k, p); const [, room, pack, basis] = k.split('\t'), v = l.map((x) => x.sale).filter(Boolean), max = (a) => won(Math.max(...a));
        rows.push(`<tr><td>${esc(s.at)}</td><td>${nameOf(s.store)}</td><td>${esc(room)}<small>${esc(pack) || '패키지 확인 불가'} · ${basis}</small></td><td>${v.length ? (Math.min(...v) === Math.max(...v) ? won(v[0]) : `${won(Math.min(...v))} ~ ${won(Math.max(...v))}`) : '확인 불가'}</td><td>${up.length || down.length ? [up.length && `${up.length}일 오름 (최대 ${max(up)})`, down.length && `${down.length}일 내림 (최대 ${max(down)})`].filter(Boolean).join(', ') : same ? '변동 없음' : '첫 수집'}</td></tr>`);
      }
    }
    box.innerHTML = `<h4>${+ym.slice(5)}월 수집 기록</h4>` + (rows.length ? `<div class="nss-sc nss-log"><table><thead><tr><th>저장 시각</th><th>스토어</th><th>객실</th><th>이 달 가격(원)</th><th>직전 수집 대비</th></tr></thead><tbody>${rows.reverse().slice(0, 200).join('')}</tbody></table></div>` : '<p>이 달에 저장된 기록이 없어요.</p>');
  }
  const save = (name, text) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
  const clock = () => { const d = new Date(); return `${today()} ${p2(d.getHours())}:${p2(d.getMinutes())}`; };
  function exportAll() {
    const names = ownNames(), H = ['facility_id', 'facility_name', 'room_type', 'package_name', 'stay_date', 'store_name', 'product_name', 'product_url', 'price', 'availability', 'price_basis', 'collected_at', 'collection_method', 'match_status', 'match_confidence', 'matched_room', 'ad_status', 'condition_notes'];
    save(`네스스_수집가격_${pick.name}_${today().replace(/-/g, '')}.csv`, IMP.toCsv([H, ...offers.slice().sort((a, b) => (a.store + a.room + a.date < b.store + b.room + b.date ? -1 : 1)).map((o) => { const m = match(o, names);
      return [pick.id, pick.name, o.room, o.pack, o.date, o.store, o.name, `https://smartstore.naver.com/${o.shop || 'main'}/products/${o.no}`, o.sale ?? '', ['판매중', '품절', '확인 불가'][o.off || 0], o.basis, o.at, HOW[o.method], m.status, m.confidence, m.to, adOf(o) || '확인 필요', o.notes]; })]));
  }
  let xl = null;
  const loadXlsx = () => (window.XLSX ? Promise.resolve() : (xl = xl || new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'; s.onload = ok; s.onerror = () => { xl = null; no(new Error('엑셀을 읽는 모듈을 불러오지 못했어요. CSV로 저장해 올려 주세요.')); }; document.head.append(s); })));
  async function readFile(f) {
    if (f.size > 8e6) throw new Error('파일이 8MB를 넘어요. 나눠서 올려 주세요.');
    const b = await f.arrayBuffer();
    if (!/\.xlsx?$/i.test(f.name)) { let t; try { t = new TextDecoder('utf-8', { fatal: true }).decode(b); } catch (e) { t = new TextDecoder('euc-kr').decode(b); } return IMP.parseCsv(t); }
    await loadXlsx(); const wb = XLSX.read(b, { cellDates: true });
    const sheets = wb.SheetNames.map((n) => XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: '' }).map((r) => r.map((v) => (v instanceof Date ? ((d) => d.toISOString().slice(0, 16).replace('T', ' ').replace(/ 00:00$/, ''))(new Date(Math.round((v.getTime() - v.getTimezoneOffset() * 60000) / 60000) * 60000)) : v))));
    return sheets.find((s) => s.some((r) => r.some((c) => String(c).trim().toLowerCase() === 'stay_date'))) || sheets[0] || [];
  }
  async function openFile(f) {
    const P = $('nssPv'); draft = null; P.innerHTML = '<p>파일을 확인하는 중…</p>';
    try {
      if (!list.length) list = (await call('nolbal-facilities')).facilities;
      const r = IMP.check(await readFile(f), { facilities: list, now: clock() }); if (r.fatal) throw new Error(r.fatal);
      draft = { file: f.name, ...r, map: null }; preview();
      // 놀발 객실과 이어지는지: 파일에 나온 시설·달의 놀발 요금을 한 번에 하나씩 확인
      const d = draft, need = [...new Set(r.ok.map((x) => `${x.facility.id}|${x.date.slice(0, 7)}`))].filter((k) => daysOf(k.split('|')[1]).length).slice(0, 12), names = {};
      for (const k of need) { const [id, m] = k.split('|'), days = daysOf(m); if (!(own[k] && own[k].o)) { try { const o = {}; for (const x of ownRows('', await call(`nolbal-lowest?q=${id}&from=${days[0]}&to=${days[days.length - 1]}`), '')) (o[x.name] = o[x.name] || {})[x.date] = [x.sale, x.left]; own[k] = { at: Date.now(), o }; } catch (e) { /* 확인 못 한 시설은 그대로 표시 */ } } if (own[k] && own[k].o) names[id] = [...new Set([...(names[id] || []), ...Object.keys(own[k].o)])]; }
      if (draft !== d) return;
      const m = new Map(); for (const x of r.ok) { const k = `${x.facility.name} · ${x.room}${x.pack ? ' / ' + x.pack : ''}`; if (m.has(k)) continue; const n = names[x.facility.id]; m.set(k, !n || !n.length ? '?' : links[`${x.facility.id}|${x.room}|${x.pack}`] || autoLink(x.facility.name, x, n)); }
      d.map = m; preview();
    } catch (e) { draft = null; P.innerHTML = `<p class="nss-need">${esc(e.message || '파일을 읽지 못했어요.')}</p>`; }
  }
  function preview() {
    const d = draft, n = (x) => x.toLocaleString('ko-KR'), no = d.map && [...d.map].filter(([, v]) => !v).map(([k]) => k), unk = d.map && [...d.map].filter(([, v]) => v === '?').length;
    const t = (rows, last) => `<div class="nss-sc nss-log"><table><thead><tr><th>행</th><th>시설</th><th>스토어</th><th>객실</th><th>투숙일</th><th>가격</th><th>${last}</th></tr></thead><tbody>${rows.slice(0, 20).map((x) => `<tr><td>${x.line}</td><td>${esc(x.raw.facility_name || x.raw.facility_id)}</td><td>${esc(x.raw.store_name)}</td><td>${esc(x.raw.room_type)}<small>${esc(x.raw.package_name)}</small></td><td>${esc(x.raw.stay_date)}</td><td>${esc(x.raw.price)}</td><td>${x.errors.length ? esc(x.errors.join(', ')) : `${x.basis} · ${['판매중', '품절', '확인 불가'][x.off]}`}</td></tr>`).join('')}</tbody></table></div>${rows.length > 20 ? `<p>처음 20행만 보여요. 전체 ${n(rows.length)}행</p>` : ''}`;
    $('nssPv').innerHTML = `<h4>${esc(d.file)} 미리보기</h4><p>전체 ${n(d.rows.length)}행 중 <b>저장할 수 있는 행 ${n(d.ok.length)}개</b>, 오류로 빼는 행 ${n(d.bad.length)}개</p>
      <p>${!d.map ? '놀발 객실과 이어지는지 확인하는 중…' : `객실·패키지 ${d.map.size}종 중 ${d.map.size - no.length - unk}종 자동 연결${no.length ? `, <b class="nss-need">${no.length}종 검토 대기</b> (${esc(no.slice(0, 5).join(', '))}${no.length > 5 ? ' 외' : ''})` : ''}${unk ? `, ${unk}종은 놀발 요금이 없어 확인 불가` : ''}`}</p>
      <div class="nss-act">${d.ok.length ? `<button type="button" class="btn" id="nssPut">${n(d.ok.length)}행 저장</button>` : ''}${d.bad.length ? '<button type="button" class="btn" id="nssBad">오류 행 받기 (CSV)</button>' : ''}<button type="button" class="btn" id="nssDrop">취소</button></div>
      ${d.bad.length ? `<p><b>오류 행</b></p>${t(d.bad, '오류 사유')}` : ''}${d.ok.length ? `<p><b>저장할 행</b></p>${t(d.ok, '가격 기준 · 판매 여부')}` : ''}`;
  }
  async function putFile() {
    const d = draft, b = $('nssPut'); b.disabled = true; b.textContent = '저장하는 중…'; let n = 0; const done = [];
    try {
      for (const g of IMP.group(d.ok)) { // 한 번에 4,000줄까지
        for (const it of g.items) for (let i = 0; i < it.o.length; i += 4000) { const o = it.o.slice(i, i + 4000); await call('nss', { action: 'import', stay: g.stay, items: [{ ...it, o }] }); n += o.length; }
        done.push(g);
      }
      draft = null; hist = null; $('nssPv').innerHTML = `<p><b>${n.toLocaleString('ko-KR')}행을 저장했어요.</b> ${done.map((g) => esc(g.name)).join(', ')}${d.bad.length ? ` · 오류로 뺀 행 ${d.bad.length}개` : ''}</p>`;
      const g = done.find((x) => pick && x.stay === String(pick.id)) || done[0], first = d.ok.filter((x) => String(x.facility.id) === g.stay && x.date >= today()).map((x) => x.date).sort()[0];
      await choose(d.ok.find((x) => String(x.facility.id) === g.stay).facility, first ? first.slice(0, 7) : ym);
    } catch (e) { if (n) { hist = null; pull().then(render, () => {}); } preview(); $('nssPv').insertAdjacentHTML('afterbegin', `<p class="nss-need">저장하다 멈췄어요 (${n}행 저장됨). ${esc(e.message)} 다시 저장을 눌러도 같은 행은 겹치지 않아요.</p>`); }
  }
  async function choose(f, m) {
    const other = !pick || pick.id !== f.id; pick = f; all = false; ym = m || today().slice(0, 7); $('nssQ').value = f.name; shut(); say('');
    try { localStorage.setItem(KEY, JSON.stringify({ id: f.id, name: f.name })); } catch (e) {}
    if (other) { offers = []; got = 0; hist = null; } render(); loadOwn();
    try { await pull(); } catch (e) { err = e.message; } if (pick === f) render();
  }
  const go = (m) => { ym = m; all = false; render(); if (pick) loadOwn(); };

  // 시설 검색
  let hits = [], cur = -1;
  const shut = () => { $('nssHits').hidden = true; $('nssQ').setAttribute('aria-expanded', 'false'); $('nssQ').removeAttribute('aria-activedescendant'); cur = -1; };
  function search() {
    const q = norm($('nssQ').value);
    hits = list.filter((f) => !q || norm(f.name).includes(q)).sort((a, b) => has.has(String(b.id)) - has.has(String(a.id)) || (norm(b.name).startsWith(q) - norm(a.name).startsWith(q)) || a.name.localeCompare(b.name, 'ko')).slice(0, 30);
    $('nssHits').innerHTML = hits.map((f, i) => `<li role="option" id="nssH${i}" data-i="${i}" aria-selected="${i === cur}">${esc(f.name)}${has.has(String(f.id)) ? '<small>스토어 가격 있음</small>' : ''}</li>`).join('') || `<li class="no">${list.length ? '찾는 시설이 없어요' : '시설 목록을 불러오는 중…'}</li>`;
    $('nssHits').hidden = false; $('nssQ').setAttribute('aria-expanded', 'true');
    if (cur >= 0) { $('nssQ').setAttribute('aria-activedescendant', 'nssH' + cur); $('nssH' + cur).scrollIntoView({ block: 'nearest' }); }
  }
  $('nssQ').addEventListener('focus', () => { $('nssQ').select(); cur = -1; const v = $('nssQ').value; if (pick && v === pick.name) { $('nssQ').value = ''; search(); $('nssQ').value = v; $('nssQ').select(); } else search(); });
  $('nssQ').addEventListener('input', () => { cur = -1; search(); });
  $('nssQ').addEventListener('blur', () => { shut(); if (pick) $('nssQ').value = pick.name; });
  $('nssQ').addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    if (e.key === 'Escape') shut();
    else if (e.key === 'Enter') { const f = hits[Math.max(cur, 0)]; if (f && !$('nssHits').hidden) { choose(f); $('nssQ').blur(); } }
    else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && hits.length) { e.preventDefault(); cur = (cur + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length; [...$('nssHits').children].forEach((x, i) => x.setAttribute('aria-selected', String(i === cur))); $('nssQ').setAttribute('aria-activedescendant', 'nssH' + cur); $('nssH' + cur).scrollIntoView({ block: 'nearest' }); }
  });
  $('nssHits').addEventListener('pointerdown', (e) => { e.preventDefault(); });
  $('nssHits').addEventListener('click', (e) => { const l = e.target.closest('[data-i]'); if (l) { choose(hits[+l.dataset.i]); $('nssQ').blur(); } });

  $('sec-nss').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.ad) { const no = b.dataset.no, v = b.dataset.ad; ads[no] = v; render(); keep({ t: 'ad', id: no, v }); return; }
    if (b.id === 'nssPut') return putFile(); if (b.id === 'nssDrop') { draft = null; $('nssPv').innerHTML = ''; return; }
    if (b.id === 'nssBad') return save(`네스스_오류행_${today().replace(/-/g, '')}.csv`, IMP.badCsv(draft.bad)); if (b.id === 'nssOut') return exportAll();
    if (b.id === 'nssPrev') go(addYm(ym, -1)); else if (b.id === 'nssNext') go(addYm(ym, 1));
    else if (b.dataset.ym) go(addYm(today().slice(0, 7), +b.dataset.ym)); else if (b.dataset.go) go(b.dataset.go);
    else if (b.id === 'nssAll') { all = true; render(); } else if (b.id === 'nssRetry') loadOwn();
  });

  async function keep(item) { // 화면은 먼저 바꾸고 저장, 실패하면 되돌린다
    const id = String(pick.id); try { await call('nss', { action: 'put', stay: id, set: [item] }); } catch (e) { await pull().catch(() => {}); render(); say('저장하지 못했어요. ' + e.message, true); }
  }
  $('nssWait').addEventListener('change', (e) => { const k = e.target.dataset.link, v = e.target.value; if (!k || !v) return; links[k] = v; render(); keep({ t: 'link', id: k.slice(String(pick.id).length + 1), v }); });
  $('nssMng').addEventListener('toggle', () => history());
  $('nssFile').addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) openFile(f); });

  // 복사한 스마트스토어 상품 페이지를 이 탭 아무 데서나 Ctrl+V
  async function add(html, text) {
    const t = today(), r = parsePage(text, html, t), f = whose(r.name);
    if (!f) return say(`「${r.name || '상품명 없음'}」이 어느 시설인지 알 수 없어요. 시설을 먼저 검색해 고른 뒤 다시 붙여넣어 주세요.`, true);
    const st = r.shop ? STORES.find(([, s]) => s === r.shop) : STORES.find(([n]) => norm(r.seller).includes(norm(n)));
    if (!st) return say(`지정한 8개 스토어의 상품이 아니에요 (${r.seller || r.shop || '판매처 확인 불가'}).`, true);
    if (!r.offers.length) return say('날짜나 객실 목록이 없어요. 옵션에서 날짜를 고르고 객실 목록을 펼친 채 다시 복사해 주세요.', true);
    say('저장하는 중…');
    try {
      await call('nss', { action: 'put', stay: String(f.id), set: [{ t: 'page', id: `${r.no}|${r.kind === 'days' ? 'days' : r.picked}`, v: { name: r.name, store: st[1], shop: r.shop, seller: r.seller, method: 'paste', list: r.kind === 'days' ? r.list : null, o: r.offers.map((o) => [o.date, o.room, o.pack, o.sale, o.soldOut ? 1 : 0]) } }] });
      hist = null;
    } catch (e) { return say('저장하지 못했어요. ' + e.message, true); }
    const ok = r.offers.filter((o) => !o.soldOut && o.date >= t).map((o) => o.date).sort(), m = ok[0] && !ok.some((d) => f === pick && d.startsWith(ym)) ? ok[0].slice(0, 7) : ym;
    await choose(f, m); say(`${f.name} · ${st[0]} ${r.kind === 'days' ? `날짜 ${r.offers.length}개` : `${r.picked} 객실 ${r.offers.length}개`}를 넣었어요.`);
  }
  document.addEventListener('paste', (e) => {
    if (!$('sec-nss').offsetParent) return;
    const t = e.clipboardData.getData('text/plain');
    if (isPage(t)) { e.preventDefault(); add(e.clipboardData.getData('text/html'), t); }
    else if (t.length > 300) { e.preventDefault(); say('스마트스토어 상품 페이지가 아니에요.', true); }
  });

  async function enter() { // 탭을 열 때마다 최신 내용
    if (Date.now() - got < 30000) return;
    const j = list.length ? null : call('nolbal-facilities').then((x) => { list = x.facilities && x.facilities.length ? x.facilities : Object.values(x).find(Array.isArray) || []; });
    const r = await Promise.allSettled([pull(), j]); hist = null; const no = r.find((x) => x.status === 'rejected'); if (no) err = no.reason.message;
    if (!pick) {
      let last = null; try { last = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
      const f = list.find((x) => last && x.id === last.id) || list.find((x) => has.has(String(x.id)));
      if (f) return choose(f);
    }
    render();
  }
  render();
  document.addEventListener('click', (e) => { if (e.target.closest('[data-tab="nss"]')) enter(); });
  if ($('sec-nss').offsetParent) enter();
})();
