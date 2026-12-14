// 22 네스스 가격비교: 시설을 검색하면 한 달치 룸타입별 놀발·지정 스마트스토어 8곳 가격을 나란히 보여준다.
// 네이버는 자동 조회하지 않는다. 사용자가 복사한 상품 페이지를 이 탭에서 Ctrl+V 하면 상품·가격만 읽어 서버(/api/nss)에 저장하고 모두 함께 본다.
// 값이 없으면 추측하지 않고 비워 둔다.
(() => {
  const STORES = [['종이비행기투어', 'airjonge'], ['쿠폰샵', '9432'], ['이참조은레저', '15889163'], ['아이러브레저', '15880239'],
    ['스테이원', 'stay1cokr'], ['한투어', 'hantour'], ['가자고투어', 'gajagotour'], ['호텔스토리', 'hotelstory']];
  // 붙여넣은 상품이 이 시설 것인지 가르는 말 (모두 들어 있어야 함). 없는 시설은 이름에서 흔하지 않은 낱말로 가른다
  const WORDS = { '한화리조트 설악 쏘라노': ['쏘라노'], '소노펠리체 델피노': ['델피노'], '엘시티 레지던스 와이컬렉션': ['엘시티'], '호텔 포레 더 스파': ['포레', '스파'], '스플라스 리솜': ['스플라스'],
    '여수 라테라스 호텔&리조트': ['라테라스'], '한화리조트 산정호수 안시': ['안시'], '아인티오 키즈펜션': ['아인티오'], '리쳄블리조트앤드호텔 바이홀핀': ['홀핀'], '홈즈스테이 명동': ['홈즈', '명동'] };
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
  const ALIAS = { '스플라스 리솜': [/콘도형?/g] }; // 콘도형 = 놀발 이름에 표시 없는 취사 객실 (두 스토어 객실 설명의 취사·정원 일치)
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
  const core = { STORES, WORDS, price, splitRoom, ownRows, isPage, parsePage, autoLink, roomKey, packKey, dateOf };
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
  let list = [], pick = null, ym = today().slice(0, 7), offers = [], ads = {}, links = {}, got = 0, err = '', all = false;
  const own = {}; // `${PK}|${달}` → { at, o: { 옵션: { 날짜: [가격, 남은 객실] } } } 또는 { wait } / { err }

  async function call(path, body) {
    let j;
    try { j = await (await fetch(BASE + path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {})).json(); } catch (e) { throw new Error('서버에 연결하지 못했어요.'); }
    if (!j.ok) throw new Error(j.error || '불러오지 못했어요.');
    return j;
  }
  async function pull() { // 모두가 함께 보는 경쟁 가격
    const rows = (await call('nss')).rows; offers = []; ads = {}; links = {};
    for (const { stay, t, id, v, at } of rows) {
      if (t === 'page') for (const [date, room, pack, sale, off] of v.o) offers.push({ stay, no: id.split('|')[0], name: v.name, store: nameOf(v.store), shop: v.shop, at, date, room, pack, sale, soldOut: !!off });
      else if (t === 'ad') ads[id] = v; else if (t === 'link') links[`${stay}|${id}`] = v;
      else if (t === 'comp' && v.ad) ads[`${v.store}|${norm(v.name)}`] = v.ad;
    }
    got = Date.now(); err = '';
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

  function blocks() { // 룸타입별 { title, pack, own, st: { 스토어: { 날짜: 가격 } } }
    const c = own[`${pick.id}|${ym}`] || {}, names = Object.keys(c.o || {}), days = new Set(daysOf(ym)), map = new Map();
    for (const n of names) { const q = splitRoom(n); map.set(n, { ...q, own: c.o[n], st: {} }); }
    for (const o of offers) {
      if (o.stay !== String(pick.id) || !days.has(o.date) || adOf(o) === '광고') continue;
      const to = links[`${o.stay}|${o.room}|${o.pack}`] || autoLink(pick.name, o, names), k = map.has(to) ? to : `?${roomKey(pick.name, o.room)}|${packKey(pick.name, o.pack)}`;
      if (!map.has(k)) map.set(k, { room: o.room || o.name, pack: o.pack, own: null, st: {} });
      const s = map.get(k).st, r = s[o.store] = s[o.store] || {}, b = r[o.date];
      if (!b || (b.soldOut && !o.soldOut) || (b.soldOut === o.soldOut && o.sale < b.sale)) r[o.date] = o;
    }
    const low = (b) => Math.min(...Object.values(b.own || {}).map((v) => v[0] || 1e9), 1e9);
    return [...map.values()].sort((a, b) => Object.keys(b.st).length - Object.keys(a.st).length || low(a) - low(b));
  }
  const plain = (p) => p.replace(/\[([^\[\]]*)\]/g, '$1 ').trim();
  function render() {
    const now = today().slice(0, 7); if (ym < now) ym = now;
    $('nssYm').textContent = `${+ym.slice(0, 4)}년 ${+ym.slice(5)}월`;
    $('nssPrev').disabled = ym <= now; $('nssNext').disabled = ym >= addYm(now, AHEAD);
    document.querySelectorAll('#nssMonths [data-ym]').forEach((b) => b.setAttribute('aria-pressed', String(addYm(now, +b.dataset.ym) === ym)));
    const T = $('nssTable'), F = $('nssFoot');
    if (!pick) { T.innerHTML = `<p class="nss-empty">${err ? esc(err) : '시설명을 검색해 주세요.'}</p>`; F.innerHTML = ''; return; }
    const c = own[`${pick.id}|${ym}`] || {}, days = daysOf(ym), bl = blocks(), here = offers.filter((o) => o.stay === String(pick.id) && o.date >= today() && adOf(o) !== '광고');
    const stores = STORES.map(([n]) => n).filter((n) => here.some((o) => o.store === n && o.date.startsWith(ym)));
    const comp = bl.filter((b) => Object.keys(b.st).length), show = all ? bl : bl.slice(0, Math.max(comp.length, 12));
    let win = 0, lose = 0;
    const body = show.map((b) => {
      const mine = days.map((d) => (b.own && b.own[d]) || null), lines = stores.map((n) => b.st[n]).map((r, i) => [stores[i], r]).filter(([, r]) => r);
      const min = days.map((d) => Math.min(...lines.map(([, r]) => (r[d] && !r[d].soldOut && sellerOk(r[d]) ? r[d].sale : 1e9))));
      const ownRow = days.map((d, i) => { const v = mine[i]; if (!v || !v[0]) return '<td class="na">·</td>'; if (!v[1]) return '<td class="na">마감</td>';
        if (min[i] < 1e9) { if (min[i] < v[0]) lose++; else win++; } return `<td class="${min[i] < 1e9 && v[0] <= min[i] ? 'best' : ''}">${won(v[0])}</td>`; }).join('');
      return `<tbody><tr class="hd"><th scope="rowgroup">${esc(b.room)}${b.pack ? `<small>${esc(plain(b.pack))}</small>` : ''}</th>${days.map((d) => { const w = new Date(d + 'T00:00:00Z').getUTCDay(); return `<th scope="col" class="${w === 0 ? 'sun' : w === 6 ? 'sat' : ''}">${+d.slice(8)}<small>${'일월화수목금토'[w]}</small></th>`; }).join('')}</tr>
        <tr class="me"><th scope="row">놀이의발견</th>${b.own ? ownRow : `<td class="na" colspan="${days.length}">${c.wait ? '불러오는 중…' : c.err ? '요금을 불러오지 못했어요' : '같은 객실 없음'}</td>`}</tr>
        ${lines.map(([n, r]) => { const bad = !sellerOk(Object.values(r)[0]); return `<tr><th scope="row">${n}${bad ? '<small>판매처 확인 필요</small>' : ''}</th>${days.map((d, i) => { const o = r[d]; if (!o) return '<td class="na">·</td>'; if (o.soldOut) return '<td class="na">마감</td>'; const v = mine[i]; return `<td class="${!bad && v && v[0] && v[1] && o.sale < v[0] ? 'cheap' : ''}">${won(o.sale)}</td>`; }).join('')}</tr>`; }).join('')}</tbody>`;
    }).join('');
    const months = [...new Set(here.filter((o) => !o.soldOut).map((o) => o.date.slice(0, 7)))].sort().filter((m) => m !== ym && m <= addYm(now, AHEAD));
    $('nssSum').innerHTML = !got ? (err ? esc(err) : '불러오는 중…') : win + lose ? `비교한 ${win + lose}건 중 <b class="${lose ? 'nss-lose' : 'nss-win'}">${lose ? `${lose}건은 스토어가 더 싸요` : '더 싼 스토어는 없어요'}</b>`
      : `${+ym.slice(5)}월에는 비교할 수 있는 스토어 가격이 없어요.${months.map((m) => ` <button type="button" data-go="${m}">${+m.slice(5)}월 보기</button>`).join('')}`;
    T.innerHTML = bl.length ? `<div class="nss-sc"><table>${body}</table></div>${bl.length > show.length ? `<button type="button" class="btn" id="nssAll">객실 ${bl.length - show.length}개 더 보기</button>` : ''}`
      : `<p class="nss-empty">${c.wait || !c.o && !c.err ? '놀발 요금을 불러오는 중…' : c.err ? esc(c.err) + ' <button type="button" class="btn" id="nssRetry">다시 불러오기</button>' : '이 달에 등록된 요금이 없어요.'}</p>`;
    const src = [...new Map(offers.filter((o) => o.stay === String(pick.id)).map((o) => [o.no, o])).values()], none = STORES.map(([n]) => n).filter((n) => !src.some((o) => o.store === n));
    F.innerHTML = (src.length ? `<p>${src.map((o) => `<a href="https://smartstore.naver.com/${esc(o.shop || 'main')}/products/${esc(o.no)}" target="_blank" rel="noopener noreferrer">${o.store} 상품</a> ${esc(o.at)} 기준${adOf(o) === '광고' ? ' (광고라 제외)' : adOf(o) ? '' : ' (광고 여부 확인 필요)'}`).join(' · ')}</p>` : '')
      + (none.length ? `<p>아직 가격이 없는 스토어: ${none.join(', ')}</p>` : '');
  }
  function choose(f, m) {
    pick = f; all = false; ym = m || today().slice(0, 7); $('nssQ').value = f.name; shut(); say('');
    try { localStorage.setItem(KEY, JSON.stringify({ id: f.id, name: f.name })); } catch (e) {}
    render(); loadOwn();
  }
  const go = (m) => { ym = m; all = false; render(); if (pick) loadOwn(); };

  // 시설 검색
  let hits = [], cur = -1;
  const shut = () => { $('nssHits').hidden = true; $('nssQ').setAttribute('aria-expanded', 'false'); $('nssQ').removeAttribute('aria-activedescendant'); cur = -1; };
  function search() {
    const q = norm($('nssQ').value), has = new Set(offers.map((o) => o.stay));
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
    if (b.id === 'nssPrev') go(addYm(ym, -1)); else if (b.id === 'nssNext') go(addYm(ym, 1));
    else if (b.dataset.ym) go(addYm(today().slice(0, 7), +b.dataset.ym)); else if (b.dataset.go) go(b.dataset.go);
    else if (b.id === 'nssAll') { all = true; render(); } else if (b.id === 'nssRetry') loadOwn();
  });

  // 복사한 스마트스토어 상품 페이지를 이 탭 아무 데서나 Ctrl+V
  async function add(html, text) {
    const t = today(), r = parsePage(text, html, t), f = whose(r.name);
    if (!f) return say(`「${r.name || '상품명 없음'}」이 어느 시설인지 알 수 없어요. 시설을 먼저 검색해 고른 뒤 다시 붙여넣어 주세요.`, true);
    const st = r.shop ? STORES.find(([, s]) => s === r.shop) : STORES.find(([n]) => norm(r.seller).includes(norm(n)));
    if (!st) return say(`지정한 8개 스토어의 상품이 아니에요 (${r.seller || r.shop || '판매처 확인 불가'}).`, true);
    if (!r.offers.length) return say('날짜나 객실 목록이 없어요. 옵션에서 날짜를 고르고 객실 목록을 펼친 채 다시 복사해 주세요.', true);
    say('저장하는 중…');
    try {
      await call('nss', { action: 'put', stay: String(f.id), set: [{ t: 'page', id: `${r.no}|${r.kind === 'days' ? 'days' : r.picked}`, v: { name: r.name, store: st[1], shop: r.shop, seller: r.seller, list: r.kind === 'days' ? r.list : null, o: r.offers.map((o) => [o.date, o.room, o.pack, o.sale, o.soldOut ? 1 : 0]) } }] });
      await pull();
    } catch (e) { return say('저장하지 못했어요. ' + e.message, true); }
    const ok = r.offers.filter((o) => !o.soldOut && o.date >= t).map((o) => o.date).sort(), m = ok[0] && !ok.some((d) => f === pick && d.startsWith(ym)) ? ok[0].slice(0, 7) : ym;
    choose(f, m); say(`${f.name} · ${st[0]} ${r.kind === 'days' ? `날짜 ${r.offers.length}개` : `${r.picked} 객실 ${r.offers.length}개`}를 넣었어요.`);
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
    const r = await Promise.allSettled([pull(), j]); const no = r.find((x) => x.status === 'rejected'); if (no) err = no.reason.message;
    if (!pick) {
      let last = null; try { last = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
      const f = list.find((x) => last && x.id === last.id) || list.find((x) => offers.some((o) => o.stay === String(x.id)));
      if (f) return choose(f);
    }
    render();
  }
  render();
  document.addEventListener('click', (e) => { if (e.target.closest('[data-tab="nss"]')) enter(); });
  if ($('sec-nss').offsetParent) enter();
})();
