// 22 네스스 가격비교: 놀이의발견 선정 숙소 10곳 × 지정 스마트스토어 8곳.
// 네이버는 자동 조회하지 않는다. 사용자가 복사해 붙여넣은 가격비교 화면이나 조사 엑셀을 이 브라우저 안에서만 읽어 기준대로 판정한다.
// 적히지 않은 값은 추측하지 않는다: 미조사 / 판매처 확인 필요 / 광고 여부 확인 필요 / 확인 불가.
(() => {
  const STORES = [['종이비행기투어', 'airjonge'], ['쿠폰샵', '9432'], ['이참조은레저', '15889163'], ['아이러브레저', '15880239'],
    ['스테이원', 'stay1cokr'], ['한투어', 'hantour'], ['가자고투어', 'gajagotour'], ['호텔스토리', 'hotelstory']];
  const STAYS = [['한화리조트 설악 쏘라노', '강원 속초'], ['소노펠리체 델피노', '강원 고성'], ['엘시티 레지던스 와이컬렉션', '부산 해운대'],
    ['호텔 포레 더 스파', '부산 동구'], ['스플라스 리솜', '충남 예산'], ['여수 라테라스 호텔&리조트', '전남 여수'], ['한화리조트 산정호수 안시', '경기 포천'],
    ['아인티오 키즈펜션', '경기 남양주'], ['리쳄블리조트앤드호텔 바이홀핀', '제주'], ['홈즈스테이 명동', '서울 중구']];
  // 가격비교 결과에서 이 숙소 상품인지 가르는 말 (모두 들어 있어야 함)
  const WORDS = { '한화리조트 설악 쏘라노': ['쏘라노'], '소노펠리체 델피노': ['델피노'], '엘시티 레지던스 와이컬렉션': ['엘시티'], '호텔 포레 더 스파': ['포레', '스파'], '스플라스 리솜': ['스플라스'],
    '여수 라테라스 호텔&리조트': ['라테라스'], '한화리조트 산정호수 안시': ['안시'], '아인티오 키즈펜션': ['아인티오'], '리쳄블리조트앤드호텔 바이홀핀': ['홀핀'], '홈즈스테이 명동': ['홈즈', '명동'] };
  // 선정 숙소 → [놀발 숙소 PK, 놀발 스마트스토어 상품번호] (스마트스토어센터 상품 엑셀 2026-12-14, 판매자상품코드 기준)
  const MINE = { '한화리조트 설악 쏘라노': ['26711', '13854021802'], '소노펠리체 델피노': ['32747', '13851392911'], '엘시티 레지던스 와이컬렉션': ['126594', '13877562380'], '호텔 포레 더 스파': ['81398', '13851376582'], '스플라스 리솜': ['100725', '13853985489'],
    '여수 라테라스 호텔&리조트': ['81400', '13851376336'], '한화리조트 산정호수 안시': ['32193', '13854017498'], '아인티오 키즈펜션': ['30072', '13851402998'], '리쳄블리조트앤드호텔 바이홀핀': ['126678', '13897641695'], '홈즈스테이 명동': ['80747', '13851377502'] };
  const NONE = '지정 스토어 내 비교상품 없음';
  const CONDS = [['date', '투숙일'], ['room', '객실'], ['pack', '패키지']];
  const PRICES = [['list', '정상판매가'], ['sale', '판매가'], ['coupon', '쿠폰가']];
  const COLS = { // 엑셀 열 이름 (뒤쪽은 예전 양식 이름)
    stay: ['숙소명'], store: ['스토어명', '경쟁 스토어명'], result: ['조사 결과'], seller: ['확인한 판매자명'], name: ['상품명', '경쟁 상품명'],
    cmpUrl: ['가격비교 URL'], url: ['스토어 상품 URL', '상품 URL'], room: ['객실명'], pack: ['패키지 구성', '패키지명·구성'],
    date: ['투숙일', '조회 투숙일'], list: ['정상판매가'], sale: ['판매가', '기본 판매가'], coupon: ['쿠폰가', '쿠폰·할인 적용가'],
    couponNote: ['쿠폰 조건'], ad: ['광고 여부'], at: ['조사일시'], judge: ['조건 판정(직접)'], diff: ['다른 점(직접)'], memo: ['메모'],
  };
  const norm = (s) => String(s ?? '').toLowerCase().replace(/[\s()\[\]·.,\/_\-~+&]/g, '');
  const price = (v) => { const n = +String(v ?? '').replace(/[^\d]/g, ''); return n > 0 ? n : null; };

  function readRows(aoa) {
    const h = aoa.findIndex((r) => r.some((c) => String(c).trim() === '숙소명'));
    if (h < 0) return null;
    const head = aoa[h].map((c) => String(c ?? '').trim()), at = {};
    for (const [k, names] of Object.entries(COLS)) at[k] = names.map((n) => head.indexOf(n)).find((i) => i >= 0);
    return aoa.slice(h + 1).map((r) => {
      const o = {};
      for (const k of Object.keys(COLS)) o[k] = at[k] === undefined ? '' : String(r[at[k]] ?? '').trim();
      for (const [k] of PRICES) o[k] = price(o[k]);
      return o;
    }).filter((o) => o.stay);
  }
  // ── 붙여넣은 가격비교 화면 읽기 ── 토큰 [{ t: 글자, h: 링크 }] → 상품 목록
  const fromMd = (md) => { // 링크가 [글자](주소) 꼴로 남은 글
    const out = [], re = /\[((?:[^\[\]]|\[[^\]]*\])*)\]\((https?:[^)\s]+)\)/g; let i = 0, m;
    while ((m = re.exec(md))) { out.push({ t: md.slice(i, m.index) }, { t: m[1], h: m[2] }); i = re.lastIndex; }
    out.push({ t: md.slice(i) });
    return out.map((x) => ({ ...x, t: x.t.replace(/~~/g, '').replace(/\s+/g, ' ').trim() })).filter((x) => x.t || x.h);
  };
  function shopOf(h) { // 판매처 링크가 스마트스토어면 스토어 주소 이름
    try {
      const u = new URL(h), t = u.hostname === 'smartstore.naver.com' && u.pathname === '/inflow/outlink/url' ? new URL(u.searchParams.get('url')) : u;
      const s = t.pathname.split('/')[1] || '';
      return t.hostname === 'smartstore.naver.com' && !['inflow', 'main'].includes(s) ? s : '';
    } catch (e) { return ''; }
  }
  function parseResult(tokens) {
    const all = tokens.map((x) => x.t).join(' ');
    const sel = all.match(/(전체|가격비교|네이버페이|백화점\/홈쇼핑|쇼핑윈도|해외직구)\s*([\d,]+)\s*선택됨/);
    const page = all.match(/현재 페이지\s*(\d+)/);
    const starts = tokens.map((x, i) => (/^찜하기/.test(x.t) ? i : -1)).filter((i) => i >= 0);
    const items = starts.map((a, n) => {
      const b = tokens.slice(a + 1, starts[n + 1] ?? tokens.length);
      const k = b.findIndex((x) => x.h && /[?&]nvMid=\d+/.test(x.h) && x.t && !/^(별점|리뷰|구매)/.test(x.t));
      if (k < 0) return null;
      const rest = b.slice(k + 1), text = rest.map((x) => x.t).join(' ');
      const head = text.split(/배송비|여가\/생활편의/)[0].replace(/할인율\s*\d+\s*%/g, ' ');
      const list = head.match(/정상가\s*([\d,]+)\s*원/);
      const ps = [...head.replace(/정상가\s*[\d,]+\s*원/, ' ').matchAll(/([\d,]{3,})\s*원\s*(최대할인가|쿠폰할인가)?/g)];
      const plain = ps.find((p) => !p[2]), off = ps.find((p) => p[2]);
      const shop = rest.find((x) => x.h && shopOf(x.h));
      const info = rest.findIndex((x) => /^정보/.test(x.t)), before = info > 0 ? rest[info - 1] : null;
      const seller = shop || (before && before.h && !/search\.shopping|adcr/.test(before.h) ? before : null);
      return { id: b[k].h.match(/[?&]nvMid=(\d+)/)[1], name: b[k].t, link: b[k].h, list: list ? price(list[1]) : null, sale: plain ? price(plain[1]) : null,
        coupon: off ? price(off[1]) : null, couponNote: off ? `가격비교에 표시된 ${off[2]}, 적용 조건 확인 필요` : '', seller: seller ? seller.t : '', shop: shop ? shopOf(shop.h) : '',
        stay: /국내숙박/.test(text), ad: b.some((x) => /^광고/.test(x.t)) };
    }).filter(Boolean);
    return { filter: sel ? sel[1] : '', total: sel ? price(sel[2]) : null, page: page ? +page[1] : null, items };
  }
  // 지정 스토어의 이 숙소 숙박상품만 고른다. 같은 화면에 광고 표시가 하나라도 남아 있을 때만 표시 없는 상품을 일반으로 본다.
  function pickItems(res, stay, when) {
    const words = WORDS[stay] || [stay], adSeen = res.items.some((x) => x.ad), skip = { other: 0, notStay: 0 };
    const rows = [];
    for (const x of res.items) {
      const st = STORES.find(([, s]) => s === x.shop); if (!st) continue;
      if (!words.every((w) => norm(x.name).includes(norm(w)))) { skip.other++; continue; }
      if (!x.stay) { skip.notStay++; continue; }
      rows.push({ ...Object.fromEntries(Object.keys(COLS).map((k) => [k, ''])), src: 'paste', id: x.id, stay, store: st[0], shop: x.shop, seller: x.seller, name: x.name, open: x.link,
        cmpUrl: 'https://search.shopping.naver.com/search/all?query=' + encodeURIComponent(stay), list: x.list, sale: x.sale, coupon: x.coupon, couponNote: x.couponNote, ad: x.ad ? '광고' : adSeen ? '일반' : '', at: when });
    }
    return { rows, skip, adSeen };
  }
  // 놀발 옵션 이름 「[패키지] 객실」을 나눈다. 패키지 표시가 없으면 비워 둔다.
  function splitRoom(name) { const m = String(name).trim().match(/^((?:\[[^\]]*\]\s*)+)(.+)$/); return m ? { pack: m[1].trim(), room: m[2].trim() } : { pack: '', room: String(name).trim() }; }
  function ownRows(stay, j, when) {
    return (j.days || []).flatMap((d) => (d.rooms || []).map((r) => ({ stay, src: 'api', name: r.name, ...splitRoom(r.name), date: d.date, list: null, sale: r.price || null, coupon: null, left: r.soldOut ? 0 : r.available, at: when })));
  }
  const sameStay = (a, b) => norm(a) === norm(b);
  const storeOf = (n) => STORES.find(([s]) => norm(s) === norm(n));
  // smartstore.naver.com/<스토어>/products/<번호> 의 <스토어>
  function slugOf(url) {
    try { const u = new URL(url); const m = u.pathname.match(/^\/([^/]+)\/products\/\d+/); return u.hostname.replace(/^m\./, '') === 'smartstore.naver.com' && m ? decodeURIComponent(m[1]) : ''; } catch (e) { return ''; }
  }
  // 조건 대조: 객실이 다르거나 모르면 비교 불가, 전부 적혀 있고 같아야 동일, 나머지는 유사 + 다른 점
  function conds(own, c) {
    const diffs = [], unknown = [];
    for (const [k, label] of CONDS) {
      if (!own[k] || !c[k]) unknown.push(label);
      else if (norm(own[k]) !== norm(c[k])) diffs.push(`${label}: 놀발 「${own[k]}」 / 경쟁 「${c[k]}」`);
    }
    const noRoom = !own.room || !c.room || norm(own.room) !== norm(c.room);
    return { verdict: noRoom ? '비교 불가' : diffs.length || unknown.length ? '유사 조건' : '동일 조건', diffs, unknown };
  }
  const RANK = { '동일 조건': 0, '유사 조건': 1, '비교 불가': 2 };
  function judge(own, comp) {
    return comp.map((c) => {
      const st = storeOf(c.store), hasItem = !!(c.name || c.url || c.sale || c.list || c.coupon);
      const out = { ...c, storeName: st ? st[0] : c.store, own: null, verdict: '', diffs: [], unknown: [], win: null };
      if (!st) return { ...out, state: '제외', why: '지정한 8개 스토어가 아님' };
      if (!hasItem) {
        if (norm(c.result) === norm(NONE) || /없음/.test(c.result)) return c.at ? { ...out, state: NONE } : { ...out, state: '미조사', why: '조사일시가 비어 있음' };
        return { ...out, state: '미조사' };
      }
      if (/^(광고|ad|x)$/i.test(c.ad)) return { ...out, state: '제외', why: '광고 상품' };
      const need = [];
      // 붙여넣은 화면은 네이버가 붙인 판매처 링크(스토어 주소)로, 엑셀은 판매자명 + 상품 URL 로 확인
      const sellerOk = c.src === 'paste' ? c.shop === st[1] : norm(c.seller) === norm(st[0]) && slugOf(c.url) === st[1];
      if (!sellerOk) need.push('판매처 확인 필요');
      if (!/^(일반|일반 상품|o)$/i.test(c.ad)) need.push('광고 여부 확인 필요');
      const pairs = own.filter((o) => sameStay(o.stay, c.stay) && o.room).map((o) => ({ o, r: conds(o, c) }))
        .sort((a, b) => RANK[a.r.verdict] - RANK[b.r.verdict] || a.r.diffs.length - b.r.diffs.length || a.r.unknown.length - b.r.unknown.length);
      if (pairs.length) Object.assign(out, pairs[0].r, { own: c.room ? pairs[0].o : null }); // 경쟁 객실을 모르면 어떤 놀발 객실과도 짝짓지 않음
      else Object.assign(out, { verdict: '비교 불가', unknown: ['놀발 상품 정보'] });
      if (pairs.length && RANK[c.judge] !== undefined) { out.verdict = c.judge; out.manual = true; }
      if (c.diff) out.diffs = [c.diff];
      out.state = need.length ? need.join(' · ') : '확인됨';
      out.ok = !need.length;
      // 가격 우위는 확인된 동일 조건끼리, 같은 종류의 가격끼리만
      if (out.ok && out.verdict === '동일 조건') {
        out.win = PRICES.filter(([k]) => k !== 'list' && out.own[k] && c[k]).map(([k, label]) => ({ label, gap: out.own[k] - c[k] }));
      }
      return out;
    });
  }
  const core = { STORES, STAYS, NONE, readRows, conds, judge, slugOf, price, fromMd, parseResult, pickItems, splitRoom, ownRows, MINE };
  if (typeof module !== 'undefined' && module.exports) { module.exports = core; return; }

  // ---------- 화면 ----------
  const $ = (id) => document.getElementById(id), KEY = 'nbdb-nss';
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const won = (n) => (n ? n.toLocaleString('ko-KR') + '원' : '<span class="nss-na">확인 불가</span>');
  const link = (u, t) => (/^https:\/\/([a-z0-9-]+\.)*naver\.com\//i.test(u || '') ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${t}</a>` : `<span class="nss-na">${t} 주소 없음</span>`);
  const say = (t, bad) => { $('nssMsg').textContent = t; $('nssMsg').className = 'su-msg' + (bad ? ' err' : ''); };
  let data = { own: [], comp: [], file: '', when: '', scan: {}, date: '' }, pick = '', res = [];
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && Array.isArray(s.own) && Array.isArray(s.comp)) data = s; } catch (e) {}
  data.date = data.date || '';
  data.scan = data.scan || {}; // 숙소별로 어디까지 봤는지 { 필터: { total, ids } , at, done }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(data)); return true; } catch (e) { return false; } };
  const now = () => { const d = new Date(), p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; };
  const seen = (stay) => { // 가장 많이 본 필터 기준
    const s = data.scan[stay]; if (!s) return null;
    const f = Object.entries(s.f).map(([k, v]) => ({ k, n: v.ids.length, total: v.total })).sort((a, b) => b.n / (b.total || 1e9) - a.n / (a.total || 1e9))[0];
    return { ...f, at: s.at, done: s.done || (f.total && f.n >= f.total) };
  };

  let xl = null;
  const loadXlsx = () => (window.XLSX ? Promise.resolve() : (xl = xl || new Promise((ok, bad) => {
    const s = document.createElement('script');
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
    s.onload = ok; s.onerror = () => { xl = null; bad(new Error('엑셀 모듈을 불러오지 못했어요.')); };
    document.head.append(s);
  })));

  const stays = () => { // 선정 10곳 + 파일에서 바꾼 숙소
    const l = STAYS.map(([n, r]) => ({ n, r }));
    [...data.own, ...data.comp].forEach((x) => { if (!l.some((s) => sameStay(s.n, x.stay))) l.push({ n: x.stay, r: '선정 10곳 외' }); });
    return l;
  };
  function cell(rows) { // 표 한 칸: 가장 좋은 상태 하나
    const live = rows.filter((r) => r.state !== '제외');
    const items = live.filter((r) => r.verdict);
    if (items.length) {
      const b = items.slice().sort((a, c) => (c.ok ? 1 : 0) - (a.ok ? 1 : 0) || RANK[a.verdict] - RANK[c.verdict])[0];
      if (b.ok && !b.manual && b.verdict === '비교 불가' && (!b.own || !b.room)) return ['조건 확인 필요', 'need', items.length]; // 상품은 찾았지만 객실·놀발 정보가 아직 없음
      return b.ok ? [b.verdict, { '동일 조건': 'same', '유사 조건': 'near', '비교 불가': 'no' }[b.verdict], items.length] : ['확인 필요', 'need', items.length];
    }
    if (live.some((r) => r.state === NONE)) return ['상품 없음', 'none', 0];
    if (rows.some((r) => r.scanning)) return ['일부만 봄', 'todo', 0];
    if (rows.some((r) => r.why === '광고 상품')) return ['광고만 있음', 'ad', 0];
    return ['미조사', 'todo', 0];
  }
  const at = (n, s) => res.filter((r) => sameStay(r.stay, n) && r.storeName === s);
  function winText(r) {
    if (r.verdict !== '동일 조건') return '<span class="nss-na">동일 조건이 아니라 판단 안 함</span>';
    if (!r.ok) return '<span class="nss-na">확인 전이라 판단 안 함</span>';
    if (!r.win.length) return '<span class="nss-na">양쪽에 같은 종류의 가격이 없음</span>';
    return r.win.map((w) => `<div class="${w.gap < 0 ? 'nss-win' : w.gap > 0 ? 'nss-lose' : ''}">${w.label} ${w.gap ? `놀발이 ${Math.abs(w.gap).toLocaleString('ko-KR')}원 ${w.gap < 0 ? '저렴' : '비쌈'}` : '같음'}</div>`).join('');
  }
  function render() {
    // 끝까지 본 숙소에서 안 나온 스토어만 「비교상품 없음」, 덜 봤으면 「일부만 봄」
    const gaps = Object.keys(data.scan).flatMap((stay) => STORES.filter(([n]) => !data.comp.some((c) => sameStay(c.stay, stay) && c.store === n && (c.src === 'paste' || c.name || c.url || c.result)))
      .map(([store]) => { const s = seen(stay); return s.done ? { stay, store, result: NONE, at: s.at, ad: '' } : { stay, store, result: '', at: '', ad: '', scanning: true }; }));
    const blank = (c) => !c.src && !c.name && !c.url && !c.result && gaps.some((g) => sameStay(g.stay, c.stay) && g.store === c.store);
    res = judge(data.own, [...data.comp.filter((c) => !blank(c)), ...gaps]);
    const L = stays(), items = res.filter((r) => r.verdict), same = items.filter((r) => r.ok && r.verdict === '동일 조건');
    const cells = L.flatMap((s) => STORES.map(([n]) => cell(at(s.n, n))));
    const cnt = (k) => cells.filter((c) => c[1] === k).length;
    $('nssKpis').innerHTML = [['조사한 칸', `${cells.length - cnt('todo')} / ${cells.length}`, '숙소 × 스토어'], ['동일 조건', `${same.length}개`, '가격 우위 판단 대상'],
      ['유사 조건', `${items.filter((r) => r.ok && r.verdict === '유사 조건').length}개`, '참고용'], ['확인 필요', `${items.filter((r) => !r.ok).length}개`, '판매처 또는 광고 여부'],
      ['지정 스토어 내 상품 없음', `${cnt('none')}칸`, '조사해서 못 찾은 칸']]
      .map(([a, b, c]) => `<div class="kpi"><div class="label">${a}</div><div class="value">${b}</div><div class="delta flat">${c}</div></div>`).join('');
    $('nssGrid').innerHTML = `<thead><tr><th>숙소</th>${STORES.map(([n, s]) => `<th><a href="https://smartstore.naver.com/${s}" target="_blank" rel="noopener noreferrer">${n}</a></th>`).join('')}</tr></thead><tbody>${
      L.map((s) => `<tr${s.n === pick ? ' class="on"' : ''}><th scope="row"><button type="button" data-stay="${esc(s.n)}">${esc(s.n)}</button><small>${esc(s.r)}</small></th>${STORES.map(([n]) => { const [t, c, k] = cell(at(s.n, n)); return `<td><span class="nss-b ${c}">${t}${k > 1 ? ' ' + k : ''}</span></td>`; }).join('')}</tr>`).join('')}</tbody>`;
    const ex = res.filter((r) => r.state === '제외');
    $('nssInfo').textContent = (data.file ? `${data.file} · ${data.when} 올림` : Object.keys(data.scan).length ? `가격비교 화면 ${Object.keys(data.scan).length}곳 붙여넣음` : '아직 조사한 내용이 없어 모두 「미조사」예요.') + (ex.length ? ` · 제외 ${ex.length}개 (${[...new Set(ex.map((r) => r.why))].join(', ')})` : '');
    $('nssOut').disabled = $('nssClear').disabled = !data.file && !data.comp.length && !data.own.length && !Object.keys(data.scan).length;
    detail(L);
  }
  function detail(L) {
    if (!L.some((s) => s.n === pick)) pick = L[0].n;
    const own = data.own.filter((o) => sameStay(o.stay, pick)), rows = res.filter((r) => sameStay(r.stay, pick));
    const q = encodeURIComponent(pick);
    const cond = (o) => CONDS.map(([k, l]) => `<div><span>${l}</span>${o[k] ? esc(o[k]) : '<i class="nss-na">확인 불가</i>'}</div>`).join('');
    const prices = (o) => PRICES.map(([k]) => `<td class="r">${won(o[k])}${k === 'coupon' && o.couponNote ? `<small>${esc(o.couponNote)}</small>` : ''}</td>`).join('');
    const api = own.filter((o) => o.src === 'api'), file = own.filter((o) => o.src !== 'api'), m = MINE[pick];
    const open1 = api.filter((o) => o.left && o.sale), low = open1.length ? Math.min(...open1.map((o) => o.sale)) : null;
    const apiRow = api.length ? `<tr class="mine"><td><b>놀이의발견</b></td><td>${esc(pick)}<small>${link('https://smartstore.naver.com/main/products/' + m[1], '스토어 상품')}</small></td><td>${esc(api[0].date)} · 옵션 ${api.length}개 중 ${open1.length}개 판매 가능</td><td class="r">${won(null)}</td><td class="r">${low ? `${won(low)}<small>가장 싼 옵션</small>` : '<span class="nss-na">모두 마감</span>'}</td><td class="r">${won(null)}</td><td>기준 상품</td><td>–</td><td>${esc(api[0].at)}</td></tr>` : '';
    const mine = apiRow + (file.length ? file.map((o) => `<tr class="mine"><td><b>놀이의발견</b></td><td>${esc(o.name) || '<span class="nss-na">상품명 미입력</span>'}<small>${link(o.url, '상품')}</small></td><td class="nss-c">${cond(o)}</td>${prices(o)}<td>기준 상품</td><td>–</td><td>${esc(o.at) || '<span class="nss-na">미입력</span>'}</td></tr>`).join('')
      : apiRow ? '' : '<tr class="mine"><td><b>놀이의발견</b></td><td colspan="8"><span class="nss-na">놀발 상품 정보가 아직 없어요. 위에서 투숙일을 고르고 불러와 주세요.</span></td></tr>');
    const comp = STORES.map(([n]) => {
      const rs = rows.filter((r) => r.storeName === n && r.verdict);
      if (!rs.length) { const t = cell(rows.filter((r) => r.storeName === n)), none = rows.find((r) => r.storeName === n && r.state === NONE);
        return `<tr><td>${n}</td><td colspan="7"><span class="nss-na">${t[1] === 'todo' ? (t[0] === '미조사' ? '미조사' : '아직 못 찾음 (결과를 끝까지 보지 않음)') : none ? NONE : '광고 상품만 있어 비교에서 제외'}</span></td><td>${none ? esc(none.at) : '–'}</td></tr>`; }
      return rs.map((r) => `<tr><td>${n}<small>${r.ok ? '판매처·일반 상품 확인됨' : `<b class="nss-need">${esc(r.state)}</b>`}</small></td><td>${esc(r.name) || '<span class="nss-na">상품명 미입력</span>'}<small>${link(r.cmpUrl, '가격비교')} · ${link(r.open || r.url, '스토어 상품')}</small>${r.src === 'paste' && !r.ad ? `<span class="nss-ad">광고 표시가 <button type="button" data-ad="일반" data-id="${esc(r.id)}">없음</button><button type="button" data-ad="광고" data-id="${esc(r.id)}">있음</button></span>` : ''}</td><td class="nss-c">${cond(r)}</td>${prices(r)}
        <td><span class="nss-b ${{ '동일 조건': 'same', '유사 조건': 'near', '비교 불가': 'no' }[r.verdict]}">${r.verdict}</span>${r.manual ? '<small>직접 판정</small>' : ''}${r.verdict === '동일 조건' ? '' : `<small>${r.diffs.map(esc).join('<br>')}${r.unknown.length ? `${r.diffs.length ? '<br>' : ''}확인 불가: ${r.unknown.join(', ')}` : ''}</small>`}${r.memo ? `<small>메모: ${esc(r.memo)}</small>` : ''}</td>
        <td>${winText(r)}</td><td>${esc(r.at) || '<b class="nss-need">조사일시 미입력</b>'}</td></tr>`).join('');
    }).join('');
    $('nssDetail').innerHTML = `<div class="nss-h"><h3>${esc(pick)}</h3></div>
      <div class="card nss-paste"><div class="nss-bar"><label for="nssDate">투숙일</label><input type="date" id="nssDate" value="${esc(data.date)}" min="${now().slice(0, 10)}"><button class="btn su-btn-main" id="nssLoad" type="button"${m ? '' : ' disabled'}>놀발 객실 요금 불러오기</button><span>${m ? '이 날짜에 체크인하는 1박 요금이에요.' : '선정 10곳이 아니라 불러올 수 없어요.'}</span></div>
        ${api.length ? `<details class="nss-own"><summary>${esc(api[0].date)} 놀발 옵션 ${api.length}개 보기</summary><div class="nss-sc"><table class="nss-o"><thead><tr><th>객실</th><th>패키지</th><th class="r">판매가</th><th class="r">남은 객실</th></tr></thead><tbody>${api.slice().sort((a, b) => (b.left ? 1 : 0) - (a.left ? 1 : 0) || a.sale - b.sale).map((o) => `<tr${o.left ? '' : ' class="off"'}><td>${esc(o.room)}</td><td>${esc(o.pack) || '<span class="nss-na">표시 없음</span>'}</td><td class="r">${won(o.sale)}</td><td class="r">${o.left || '마감'}</td></tr>`).join('')}</tbody></table></div></details>` : ''}</div>
      <div class="card nss-paste"><div class="nss-bar"><a class="btn su-btn-main" href="https://search.shopping.naver.com/search/all?query=${q}&productSet=checkout&pagingSize=80" target="_blank" rel="noopener noreferrer">① 네이버 가격비교 열기</a><span>열린 화면을 끝까지 내린 뒤 Ctrl+A, Ctrl+C로 복사하세요. 「네이버페이」 판매처가 골라져 있어야 해요.</span></div>
        <textarea id="nssPaste" rows="2" aria-label="복사한 가격비교 화면 붙여넣기" placeholder="② 여기를 누르고 Ctrl+V (다음 페이지도 이어서 붙여넣으면 합쳐져요)"></textarea>
        <p class="su-hint" id="nssSeen">${(() => { const s = seen(pick); if (!s) return '아직 붙여넣은 화면이 없어요.'; return `${esc(s.k || '전체')} ${s.total ? s.total + '개 중 ' : ''}${s.n}개 확인 · ${esc(s.at)}${s.done ? ' · 끝까지 봄' : ' <button type="button" class="btn" id="nssDone">마지막 페이지까지 다 봤어요</button>'}`; })()}</p></div>
      <div class="nss-sc"><table class="nss-t"><thead><tr><th>판매처</th><th>상품</th><th>조건</th><th class="r">정상판매가</th><th class="r">판매가</th><th class="r">쿠폰가</th><th>조건 판정 · 다른 점</th><th>가격 우위</th><th>조사일시</th></tr></thead><tbody>${mine}${comp}</tbody></table></div>`;
  }
  const API = 'https://price-scraper-iota.vercel.app/api/nolbal-lowest';
  async function loadOwn() { // 놀발 요금·재고 (11 최저가 상품 조회와 같은 조회)
    const stay = pick, d = $('nssDate').value;
    if (!d) return say('투숙일을 먼저 골라 주세요.', true);
    data.date = d; $('nssLoad').disabled = true; say(`${stay} ${d} 요금을 불러오는 중…`);
    try {
      const r = await fetch(`${API}?q=${MINE[stay][0]}&from=${d}&to=${d}`), j = await r.json();
      if (!j.ok) throw new Error(j.error || '요금을 불러오지 못했어요.');
      const rows = ownRows(stay, j, now()).filter((o) => o.date === d);
      data.own = [...data.own.filter((o) => !(o.src === 'api' && o.stay === stay)), ...rows];
      save(); render();
      say(rows.length ? `${stay} ${d} 옵션 ${rows.length}개를 불러왔어요.` : `${stay}에는 ${d} 요금이 등록돼 있지 않아요.`, !rows.length);
    } catch (e) { say(e.message || '요금을 불러오지 못했어요.', true); const b = $('nssLoad'); if (b) b.disabled = false; }
  }
  async function open(f) {
    say('읽는 중…');
    try {
      await loadXlsx();
      const wb = XLSX.read(await f.arrayBuffer(), { cellDates: true });
      const get = (re) => { const n = wb.SheetNames.find((x) => re.test(x)); return n ? readRows(XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: false, defval: '', dateNF: 'yyyy-mm-dd hh:mm' })) : null; };
      const own = get(/놀발|놀이의발견/), comp = get(/경쟁/);
      if (!own || !comp) throw new Error('「놀발 상품」과 「경쟁 상품」 시트를 찾지 못했어요. 조사 양식을 받아서 써 주세요.');
      const trim = (r) => { for (const k of ['date', 'at']) r[k] = r[k].replace(/ 00:00$/, ''); return r; };
      data = { date: data.date, own: [...own.map(trim).filter((o) => o.name || o.url || o.room || o.sale || o.list || o.coupon), ...data.own.filter((o) => o.src === 'api')], comp: [...comp.map(trim), ...data.comp.filter((c) => c.src === 'paste')], scan: data.scan, file: f.name, when: new Date().toLocaleString('ko-KR', { dateStyle: 'short', timeStyle: 'short' }) };
      const kept = save();
      render();
      say(`놀발 상품 ${data.own.length}개, 경쟁 상품 ${res.filter((r) => r.verdict).length}개를 읽었어요.` + (kept ? '' : ' 브라우저에 저장하지 못해 새로고침하면 사라져요.'));
    } catch (e) { say(e.message || '파일을 읽지 못했어요.', true); }
  }
  async function out() {
    try {
      await loadXlsx();
      const sheet = res.map((r) => ({ 숙소명: r.stay, 스토어명: r.storeName, 상태: r.state + (r.why ? ` (${r.why})` : ''), 확인한판매자명: r.seller, 상품명: r.name, 객실명: r.room, 패키지구성: r.pack, 투숙일: r.date,
        정상판매가: r.list ?? '', 판매가: r.sale ?? '', 쿠폰가: r.coupon ?? '', 쿠폰조건: r.couponNote, 광고여부: r.ad, 조건판정: r.verdict, 다른점: [...r.diffs, r.unknown.length ? '확인 불가: ' + r.unknown.join(', ') : ''].filter(Boolean).join(' / '),
        놀발객실: r.own ? r.own.room : '', 놀발패키지: r.own ? r.own.pack : '', 놀발정상판매가: (r.own && r.own.list) ?? '', 놀발판매가: (r.own && r.own.sale) ?? '', 놀발쿠폰가: (r.own && r.own.coupon) ?? '',
        가격우위: (r.win || []).map((w) => `${w.label} ${w.gap ? `놀발 ${Math.abs(w.gap).toLocaleString('ko-KR')}원 ${w.gap < 0 ? '저렴' : '비쌈'}` : '같음'}`).join(' / '), 가격비교URL: r.cmpUrl, 스토어상품URL: r.open || r.url, 조사일시: r.at, 메모: r.memo }));
      const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sheet), '비교 결과');
      const d = new Date(), p = (n) => String(n).padStart(2, '0');
      XLSX.writeFile(wb, `네스스_가격비교_결과_${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}.xlsx`);
    } catch (e) { say(e.message, true); }
  }
  function fromHtml(h) { // 복사한 화면의 HTML → 토큰 (DOMParser 문서라 스크립트·이미지는 실행되지 않음)
    const out = [], clean = (t) => t.replace(/\s+/g, ' ').trim();
    const walk = (n) => {
      if (n.nodeType === 3) { const t = clean(n.data); if (t) out.push({ t }); return; }
      if (n.nodeType !== 1 || /^(SCRIPT|STYLE|NOSCRIPT)$/.test(n.tagName)) return;
      if (n.tagName === 'A' && n.getAttribute('href')) { const t = clean(n.textContent); out.push({ t, h: n.href }); return; }
      n.childNodes.forEach(walk);
    };
    walk(new DOMParser().parseFromString(h, 'text/html').body);
    return out;
  }
  function paste(html, text) {
    const r = parseResult(html ? fromHtml(html) : fromMd(text));
    if (!r.items.length) return say('가격비교 상품을 찾지 못했어요. 네이버 가격비교 화면에서 Ctrl+A, Ctrl+C로 복사했는지 확인해 주세요.', true);
    const words = WORDS[pick] || [pick];
    if (!r.items.some((x) => words.every((w) => norm(x.name).includes(norm(w))))) return say(`「${pick}」 상품이 하나도 없어요. 다른 숙소 화면인지 확인해 주세요.`, true);
    const at = now(), p = pickItems(r, pick, at), sc = data.scan[pick] = data.scan[pick] || { f: {}, at, done: false };
    const f = sc.f[r.filter] = sc.f[r.filter] || { total: null, ids: [] };
    f.total = r.total ?? f.total; f.ids = [...new Set([...f.ids, ...r.items.map((x) => x.id)])]; sc.at = at;
    for (const row of p.rows) { // 같은 상품을 다시 붙이면 새 가격으로, 사람이 확인한 광고 여부는 유지
      const i = data.comp.findIndex((c) => c.src === 'paste' && c.id === row.id && c.stay === row.stay);
      if (i >= 0) data.comp[i] = { ...row, ad: row.ad || data.comp[i].ad }; else data.comp.push(row);
    }
    const kept = save(); render();
    say(`${r.page ? r.page + '페이지 ' : ''}상품 ${r.items.length}개를 읽어 지정 스토어의 숙박상품 ${p.rows.length}개를 찾았어요.` + (p.skip.notStay ? ` 숙박이 아닌 상품 ${p.skip.notStay}개는 뺐어요.` : '') + (p.skip.other ? ` 다른 숙소 상품 ${p.skip.other}개는 뺐어요.` : '') + (kept ? '' : ' 브라우저에 저장하지 못했어요.'));
  }
  $('nssDetail').addEventListener('paste', (e) => {
    if (e.target.id !== 'nssPaste') return;
    e.preventDefault(); paste(e.clipboardData.getData('text/html'), e.clipboardData.getData('text/plain'));
  });
  $('nssDetail').addEventListener('click', (e) => {
    const b = e.target.closest('[data-ad]');
    if (b) { const c = data.comp.find((x) => x.src === 'paste' && x.id === b.dataset.id && sameStay(x.stay, pick)); if (c) { c.ad = b.dataset.ad; save(); render(); } }
    if (e.target.id === 'nssLoad') loadOwn();
    if (e.target.id === 'nssDone') { data.scan[pick].done = true; save(); render(); }
  });
  $('nssFile').addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) open(f); });
  $('nssOut').addEventListener('click', out);
  $('nssClear').addEventListener('click', () => { if (!confirm('이 브라우저에 올려 둔 조사 내용을 지울까요?')) return; localStorage.removeItem(KEY); data = { own: [], comp: [], file: '', when: '', scan: {} }; render(); say('지웠어요.'); });
  $('nssGrid').addEventListener('click', (e) => { const b = e.target.closest('[data-stay]'); if (b) { pick = b.dataset.stay; render(); $('nssDetail').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } });
  render();
})();
