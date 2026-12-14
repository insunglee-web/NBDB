// 22 네스스 가격비교: 놀이의발견 선정 숙소 10곳 × 지정 스마트스토어 8곳.
// 네이버는 자동 조회하지 않는다. 복사해 붙여넣은 가격비교 화면과 상품 페이지를 브라우저에서 읽고, 상품·가격만 서버(/api/nss)에 저장해 모두 함께 본다.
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
  const norm = (s) => String(s ?? '').toLowerCase().replace(/[\s()\[\]·.,\/_\-~+&]/g, '');
  const price = (v) => { const n = +String(v ?? '').replace(/[^\d]/g, ''); return n > 0 ? n : null; };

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
      rows.push({ src: 'paste', id: x.id, stay, store: st[0], shop: x.shop, seller: x.seller, name: x.name, open: x.link,
        cmpUrl: 'https://search.shopping.naver.com/search/all?query=' + encodeURIComponent(stay), list: x.list, sale: x.sale, coupon: x.coupon, couponNote: x.couponNote, ad: x.ad ? '광고' : adSeen ? '일반' : '', at: when });
    }
    return { rows, skip, adSeen };
  }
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
  // 이어지지 않은 옵션: 객실은 같은데 패키지가 다르면 유사 조건, 객실도 못 찾으면 비교 불가
  function likeness(stay, o, names) {
    const a = roomKey(stay, o.room), same = names.map(splitRoom).filter((q) => a && roomKey(stay, q.room) === a);
    return same.length ? { verdict: '유사 조건', why: o.pack ? `패키지가 달라요 (놀발: ${[...new Set(same.map((q) => q.pack || '표시 없음'))].join(', ')})` : '패키지를 확인할 수 없어요' } : { verdict: '비교 불가', why: '같은 객실을 못 찾았어요' };
  }
  const sameStay = (a, b) => norm(a) === norm(b);
  const storeOf = (n) => STORES.find(([s]) => norm(s) === norm(n));
  const core = { STORES, STAYS, price, fromMd, parseResult, pickItems, splitRoom, ownRows, MINE, isPage, parsePage, autoLink, likeness, dateOf };
  if (typeof module !== 'undefined' && module.exports) { module.exports = core; return; }

  // ---------- 화면 ----------
  const $ = (id) => document.getElementById(id), KEY = 'nbdb-nss';
  const API = 'https://price-scraper-iota.vercel.app/api/nolbal-lowest';
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (n) => n.toLocaleString('ko-KR') + '원';
  const won = (n) => (n ? num(n) : '<span class="nss-na">확인 불가</span>');
  const link = (u, t) => (/^https:\/\/([a-z0-9-]+\.)*naver\.com\//i.test(u || '') ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${t}</a>` : t);
  const say = (t, bad) => { $('nssMsg').textContent = t; $('nssMsg').className = 'su-msg' + (bad ? ' err' : ''); };
  const now = () => { const d = new Date(), p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; };
  const wd = (d) => `${+d.slice(5, 7)}/${+d.slice(8)}(${'일월화수목금토'[new Date(d + 'T00:00:00Z').getUTCDay()]})`;
  // comp: 가격비교 화면에서 찾은 지정 스토어 상품, scan: 어디까지 봤는지, offers: 상품 페이지의 날짜·객실별 가격,
  // cal: 놀발 요금(숙소별 압축), ads: 상품별 광고 여부, links: 사용자가 이은 객실
  const STORE = 'https://price-scraper-iota.vercel.app/api/nss';
  let data = { date: '', comp: [], scan: {}, offers: [], cal: {}, ads: {}, links: {} }, pick = '', opt = '', got = 0, listErr = '';
  let old = null; // 서버 저장 전, 이 브라우저에만 있던 내용
  try { const x = JSON.parse(localStorage.getItem(KEY)) || {}; data.date = x.date || ''; data.cal = x.cal || {}; if ((x.offers || []).length || (x.comp || []).length) old = x; } catch (e) {}
  // 놀발 요금과 고른 날짜만 이 브라우저에 둔다
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ ...(old || {}), date: data.date, cal: data.cal })); } catch (e) {} };
  async function call(body) {
    let j;
    try { j = await (await fetch(STORE, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {})).json(); } catch (e) { throw new Error('서버에 연결하지 못했어요. 인터넷 연결을 확인해 주세요.'); }
    if (!j.ok) throw new Error(j.error || '저장소 오류가 났어요.');
    return j;
  }
  const slug = (store) => STORES.find(([n]) => n === store)[1], nameOf = (s) => (STORES.find(([, x]) => x === s) || [''])[0];
  function unpack(rows) { // 서버의 칸들을 화면용으로
    data.offers = []; data.comp = []; data.scan = {}; data.ads = {}; data.links = {};
    for (const { stay, t, id, v, at } of rows) {
      const sc = () => (data.scan[stay] = data.scan[stay] || { f: {}, at: '', done: false });
      if (t === 'page') { const no = id.split('|')[0], url = `https://smartstore.naver.com/${v.shop || v.store}/products/${no}`; for (const [date, room, pack, sale, off] of v.o) data.offers.push({ stay, no, name: v.name, store: nameOf(v.store), shop: v.shop, seller: v.seller, list: v.list, url, at, date, room, pack, sale, soldOut: !!off }); }
      else if (t === 'comp') data.comp.push({ ...v, id, stay, store: nameOf(v.store), at });
      else if (t === 'ad') data.ads[id] = v;
      else if (t === 'link') data.links[`${stay}|${id}`] = v;
      else if (t === 'done') sc().done = true;
      else if (t === 'scan') { const s = sc(), k = id.split('|')[0], f = s.f[k] = s.f[k] || { total: null, ids: [] }; f.total = v.total ?? f.total; f.ids = [...new Set([...f.ids, ...v.ids])]; if (at > s.at) s.at = at; }
    }
    data.offers.sort((a, b) => (a.at < b.at ? 1 : -1));
  }
  async function pull() { unpack((await call()).rows); got = Date.now(); listErr = ''; }
  async function put(stay, set) { await call({ action: 'put', stay, set }); await pull(); }
  const pagePut = (no, key, first, offers) => ({ t: 'page', id: `${no}|${key}`, v: { name: first.name, store: slug(first.store), shop: first.shop || '', seller: first.seller || '', list: first.list || null, o: offers.map((o) => [o.date, o.room, o.pack, o.sale, o.soldOut ? 1 : 0]) } });
  const compPut = (c) => ({ t: 'comp', id: c.id, v: { store: slug(c.store), shop: c.shop, seller: c.seller || '', name: c.name, open: c.open || '', list: c.list || null, sale: c.sale || null, coupon: c.coupon || null, ad: c.ad || '' } });
  async function moveOld() { // 이 브라우저에만 있던 내용을 한 번 올린다. 서버에 이미 있는 상품은 건드리지 않음
    const x = old, has = new Set([...data.offers.map((o) => o.no), ...data.comp.map((c) => c.id)]);
    for (const [stay] of STAYS) {
      const set = [], mine = (x.offers || []).filter((o) => o.stay === stay && !has.has(o.no));
      for (const no of new Set(mine.map((o) => o.no))) {
        const l = mine.filter((o) => o.no === no), oneRoom = new Set(l.map((o) => o.room + o.pack)).size === 1;
        if (oneRoom) set.push(pagePut(no, 'days', l[0], l)); else for (const d of new Set(l.map((o) => o.date))) set.push(pagePut(no, d, l[0], l.filter((o) => o.date === d)));
        if ((x.ads || {})[no]) set.push({ t: 'ad', id: no, v: x.ads[no] });
      }
      for (const c of (x.comp || []).filter((y) => y.src === 'paste' && y.stay === stay && !has.has(y.id))) set.push(compPut(c));
      for (const [k, v] of Object.entries(x.links || {})) if (k.startsWith(stay + '|') && !(k in data.links)) set.push({ t: 'link', id: k.slice(stay.length + 1), v });
      for (let i = 0; i < set.length; i += 100) await call({ action: 'put', stay, set: set.slice(i, i + 100) });
    }
    old = null; save(); await pull();
  }
  async function enter() { // 탭을 열 때마다 최신 내용 (30초 안에 다시 열면 그대로)
    if (Date.now() - got < 30000) return;
    const first = !got;
    try { await pull(); if (old) await moveOld().catch(() => {}); } catch (e) { listErr = e.message; }
    if (first && !chosen) pick = ''; // 가격이 있는 숙소부터
    render(); if (first) $('nssIn').open = !listErr && !data.offers.some((o) => o.stay === pick);
    needOwn();
  }
  // 경쟁 가격이 있는 숙소를 볼 때 놀발 요금이 없거나 3시간 넘었으면 새로 불러온다
  let chosen = false; const tried = {};
  function needOwn() {
    const c = data.cal[pick], mine = data.offers.filter((o) => o.stay === pick); if (!mine.length || Date.now() - (tried[pick] || 0) < 60000) return;
    const t = now(), fresh = c && c.from === t.slice(0, 10) && Date.parse(t.replace(' ', 'T')) - Date.parse(c.at.replace(' ', 'T')) < 3 * 3600e3 && !mine.some((o) => o.date > c.to && o.date <= addDays(c.from, 120));
    if (!fresh) loadOwn(pick);
  }
  const seen = (stay) => { // 가장 많이 본 필터 기준
    const s = data.scan[stay]; if (!s) return null;
    const f = Object.entries(s.f).map(([k, v]) => ({ k, n: v.ids.length, total: v.total })).sort((a, b) => b.n / (b.total || 1e9) - a.n / (a.total || 1e9))[0];
    return { ...f, at: s.at, done: s.done || (f.total && f.n >= f.total) };
  };
  const linkKey = (o) => `${o.stay}|${o.room}|${o.pack}`;
  const linkOf = (o) => { const c = data.cal[o.stay], k = linkKey(o); return k in data.links ? data.links[k] : c ? autoLink(o.stay, o, Object.keys(c.o)) : ''; };
  const adOf = (o) => data.ads[o.no] || data.comp.filter((c) => c.store === o.store && norm(c.name) === norm(o.name)).map((c) => data.ads[c.id] || c.ad).find(Boolean) || '';
  const sellerOk = (o) => STORES.some(([n, s]) => n === o.store && s === o.shop);
  const best = (list) => list.sort((a, b) => (a.soldOut ? 1 : 0) - (b.soldOut ? 1 : 0) || a.sale - b.sale)[0];
  const showTop = () => $('nssCmp').scrollIntoView({ block: 'start', behavior: 'smooth' });
  // 가격 차이는 판매처가 확인된 같은 날짜·객실·패키지끼리, 둘 다 판매 중일 때만
  const gapOf = (own, r) => (own && own.sale && own.left && r && !r.soldOut && sellerOk(r) ? own.sale - r.sale : null);
  function priceCell(own, r) {
    if (!r) return '<td class="r"><span class="nss-na">–</span></td>';
    if (r.soldOut) return '<td class="r"><span class="nss-na">마감</span></td>';
    const g = gapOf(own, r);
    if (g === null) return `<td class="r">${num(r.sale)}<small>${sellerOk(r) ? '' : '판매처 확인 필요'}</small></td>`;
    return `<td class="r${g > 0 ? ' nss-cheap' : ''}">${num(r.sale)}<small>${g ? `${Math.abs(g).toLocaleString('ko-KR')}원 ${g > 0 ? '더 쌈' : '더 비쌈'}` : '같음'}</small></td>`;
  }
  const ownCell = (o) => `<td class="r nss-me">${o ? (o.left ? `<b>${num(o.sale)}</b>` : '<span class="nss-na">마감</span>') : '<span class="nss-na">요금 없음</span>'}</td>`;
  const ownOn = (name, d) => { const c = data.cal[pick], v = c && c.o[name] && c.o[name][d]; return v ? { sale: v[0], left: v[1] } : null; };

  function render() {
    const today = now().slice(0, 10);
    if (!STAYS.some(([n]) => n === pick)) pick = (STAYS.find(([n]) => data.offers.some((o) => o.stay === n)) || STAYS[0])[0];
    $('nssStays').innerHTML = STAYS.map(([n, r]) => { const k = new Set(data.offers.filter((o) => o.stay === n).map((o) => o.store)).size;
      return `<button type="button" data-stay="${esc(n)}" aria-pressed="${n === pick}"><b>${esc(n)}</b><small>${k ? `스토어 ${k}곳 비교` : esc(r)}</small></button>`; }).join('');
    const all = data.offers.filter((o) => o.stay === pick && o.date >= today), live = all.filter((o) => adOf(o) !== '광고');
    compare(live); stores();
    const s = seen(pick);
    $('nssSearch').href = `https://search.shopping.naver.com/search/all?query=${encodeURIComponent(pick)}&productSet=checkout&pagingSize=80`;
    $('nssSeen').innerHTML = s ? `가격비교 화면 ${s.total ? s.total.toLocaleString('ko-KR') + '개 중 ' : ''}${s.n}개 확인${s.done ? ' · 끝까지 봄' : ' · <button type="button" id="nssDone">마지막 페이지까지 다 봤어요</button>'}` : '';
    $('nssPickName').textContent = pick;
  }
  let busy = '';
  function compare(live) {
    if (!got) { $('nssCmp').innerHTML = `<h3>${esc(pick)}</h3><p class="nss-empty">${listErr ? esc(listErr) + ' <button type="button" class="btn" id="nssRetry">다시 불러오기</button>' : '불러오는 중…'}</p>`; return; }
    const days = [...new Set(live.filter((o) => !o.soldOut).map((o) => o.date))].sort(), cal = data.cal[pick];
    if (!days.length) { $('nssCmp').innerHTML = `<h3>${esc(pick)}</h3><p class="nss-empty">${live.length ? '경쟁 스토어가 판매 중인 날짜가 없어요.' : '아직 비교할 가격이 없어요. 아래 「가격 넣기」에서 스마트스토어 상품 페이지를 붙여넣어 주세요.'}</p>`; return; }
    const day = days.includes(data.date) ? data.date : days[0], on = live.filter((o) => o.date === day);
    const cols = STORES.map(([n]) => n).filter((n) => live.some((o) => o.store === n));
    const linked = on.map((o) => ({ ...o, link: linkOf(o) })).filter((o) => o.link), loose = on.filter((o) => !linkOf(o));
    const rows = [...new Set(linked.map((o) => o.link))].map((name) => { const own = ownOn(name, day), c = cols.map((s) => best(linked.filter((o) => o.link === name && o.store === s))); return { name, own, c, worst: Math.max(...c.map((r) => gapOf(own, r) ?? -1e9)) }; })
      .sort((a, b) => b.worst - a.worst || (a.own ? a.own.sale : 1e9) - (b.own ? b.own.sale : 1e9));
    const judged = rows.filter((r) => r.worst > -1e9), lose = judged.filter((r) => r.worst > 0).length;
    const head = (t) => `<thead><tr><th>${t}</th><th class="r nss-me">놀이의발견</th>${cols.map((n) => `<th class="r">${n}</th>`).join('')}</tr></thead>`;
    const names = Object.keys((cal && cal.o) || {});
    const every = [...new Set(live.map(linkOf).filter(Boolean))]; if (!every.includes(opt)) opt = rows[0] ? rows[0].name : every[0] || '';
    const mine = live.filter((o) => opt && linkOf(o) === opt), byDay = [...new Set(mine.filter((o) => !o.soldOut).map((o) => o.date))].sort(), q = splitRoom(opt);
    $('nssCmp').innerHTML = `<h3>${esc(pick)}</h3>
      <div class="nss-days" role="group" aria-label="투숙일">${days.map((d) => `<button type="button" data-day="${d}" aria-pressed="${d === day}">${wd(d)}</button>`).join('')}</div>
      ${judged.length ? `<p class="nss-sum">${wd(day)} 비교한 객실 ${judged.length}개 중 ${lose ? `<b class="nss-lose">${lose}개는 더 싼 곳이 있어요</b>` : '<b class="nss-win">더 싼 곳은 없어요</b>'}</p>` : ''}
      ${rows.length ? `<div class="nss-sc"><table class="nss-o">${head('객실')}<tbody>${rows.map((r) => { const x = splitRoom(r.name); return `<tr><th scope="row">${esc(x.room)}${x.pack ? `<small>${esc(x.pack.replace(/^\[([^\[\]]*)\]$/, '$1'))}</small>` : ''}</th>${ownCell(r.own)}${r.c.map((c) => priceCell(r.own, c)).join('')}</tr>`; }).join('')}</tbody></table></div>`
        : `<p class="nss-empty">${cal ? '이 날짜에는 같은 객실로 이어진 상품이 없어요.' : busy === pick ? '놀발 요금을 불러오는 중…' : '놀발 요금을 아직 불러오지 못했어요. 아래 「놀발 요금 새로고침」을 눌러 주세요.'}</p>`}
      ${cal && loose.length ? `<details><summary>같은 조건이 아니라 비교에서 뺀 상품 ${loose.length}개</summary>${loose.map((o) => { const l = likeness(pick, o, names); return `<div class="nss-lk"><div>${o.store} · ${esc(o.room)}${o.pack ? ' · ' + esc(o.pack) : ''} · ${o.soldOut ? '마감' : num(o.sale)}<small>${l.verdict}: ${esc(l.why)}</small></div><select data-link="${esc(linkKey(o))}" aria-label="같은 놀발 객실 고르기"><option value="">같은 객실이면 고르기</option>${names.map((n) => `<option>${esc(n)}</option>`).join('')}</select></div>`; }).join('')}</details>` : ''}
      ${byDay.length > 1 ? `<details id="nssByDay"><summary>날짜별로 보기</summary><select id="nssOpt" aria-label="날짜별로 볼 객실">${every.sort().map((n) => `<option${n === opt ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>
        <div class="nss-sc"><table class="nss-o">${head('투숙일')}<tbody>${byDay.map((d) => { const own = ownOn(opt, d); return `<tr><th scope="row">${wd(d)}</th>${ownCell(own)}${cols.map((s) => priceCell(own, best(mine.filter((o) => o.store === s && o.date === d)))).join('')}</tr>`; }).join('')}</tbody></table></div></details>` : ''}`;
  }
  function stores() { // 스토어 8곳 조사 현황
    if (!got) { $('nssStores').innerHTML = ''; return; }
    const s = seen(pick), todo = [], none = [], part = [];
    const adAsk = (id, ad) => `<span class="nss-ad">${ad ? (ad === '광고' ? '광고 상품이라 제외' : '일반 상품') : '광고 여부 확인 필요'} <button type="button" data-ad="일반" data-id="${esc(id)}" aria-pressed="${ad === '일반'}">광고 아님</button><button type="button" data-ad="광고" data-id="${esc(id)}" aria-pressed="${ad === '광고'}">광고</button></span>`;
    const body = STORES.map(([n]) => {
      const prods = [...new Map(data.offers.filter((o) => o.stay === pick && o.store === n).map((o) => [o.no, o])).values()];
      const found = data.comp.filter((c) => sameStay(c.stay, pick) && c.store === n && !prods.some((o) => norm(o.name) === norm(c.name)));
      if (!prods.length && !found.length) { (s ? (s.done ? none : part) : todo).push(n); return ''; }
      return prods.map((o) => `<li><b>${n}</b><div>${link(o.url, esc(o.name))}<small>${esc(o.at)} 확인${sellerOk(o) ? '' : ' · <b class="nss-need">판매처 확인 필요</b>'}</small></div>${adAsk(o.no, adOf(o))}</li>`).join('')
        + found.map((c) => `<li><b>${n}</b><div>${link(c.open, esc(c.name))}<small>${c.sale ? num(c.sale) + '부터 · ' : ''}${c.coupon ? `최대할인가 ${num(c.coupon)} (조건 확인 필요) · ` : ''}${esc(c.at)} 확인 · <b class="nss-need">상품 페이지를 붙여넣어야 비교돼요</b></small></div>${adAsk(c.id, data.ads[c.id] || c.ad)}</li>`).join('');
    }).join('');
    const rest = [['지정 스토어 내 비교상품 없음', none], ['아직 못 찾음 (결과를 끝까지 보지 않음)', part], ['미조사', todo]].filter(([, l]) => l.length).map(([t, l]) => `<p>${t}: ${l.join(', ')}</p>`).join('');
    $('nssStores').innerHTML = `${body ? `<ul>${body}</ul>` : ''}${rest}`;
  }
  const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
  async function loadOwn(stay = pick) { // 놀발 요금·재고 (11 최저가 상품 조회와 같은 조회). 오늘부터 60일, 고른 날·경쟁 날짜가 더 뒤면 거기까지(최대 120일)
    const from = now().slice(0, 10), far = [addDays(from, 60), ...data.offers.filter((o) => o.stay === stay).map((o) => o.date)].sort().pop(), max = addDays(from, 120), to = far > max ? max : far;
    if (!MINE[stay]) return;
    const b = $('nssLoad'); if (b) b.disabled = true; tried[stay] = Date.now(); busy = stay; render();
    try {
      const r = await fetch(`${API}?q=${MINE[stay][0]}&from=${from}&to=${to}`), j = await r.json();
      if (!j.ok) throw new Error(j.error || '요금을 불러오지 못했어요.');
      const o = {}; for (const x of ownRows(stay, j, '')) (o[x.name] = o[x.name] || {})[x.date] = [x.sale, x.left];
      const n = Object.keys(o).length;
      if (n) data.cal[stay] = { at: now(), from, to, o }; else delete data.cal[stay];
      busy = ''; save(); render(); if (b) b.disabled = false;
      say((n ? `${stay} 놀발 옵션 ${n}개의 ${from} ~ ${to} 요금을 불러왔어요.` : `${stay}에 등록된 요금이 없어요.`), !n);
      return n;
    } catch (e) { busy = ''; render(); say(e.message || '요금을 불러오지 못했어요.', true); if (b) b.disabled = false; }
  }
  async function pastePage(html, text) {
    const r = parsePage(text, html, now().slice(0, 10)), stay = pick, ws = WORDS[stay] || [stay];
    if (!ws.every((w) => norm(r.name).includes(norm(w)))) return say(`「${stay}」 상품이 아니에요 (${r.name || '상품명 없음'}). 숙소를 먼저 골라 주세요.`, true);
    const st = r.shop ? STORES.find(([, s]) => s === r.shop) : STORES.find(([n]) => norm(r.seller).includes(norm(n)));
    if (!st) return say(`지정한 8개 스토어의 상품이 아니에요 (${r.seller || r.shop || '판매처 확인 불가'}).`, true);
    if (!r.offers.length) return say(r.kind === 'days' ? '객실이 상품명에 없는 상품이에요. 날짜를 고르고 객실 목록을 펼친 채 다시 복사해 주세요.' : r.kind === 'nodate' ? '어느 날짜의 가격인지 알 수 없어요. 날짜를 먼저 고른 뒤 객실 목록을 펼쳐 복사해 주세요.' : '옵션 목록을 찾지 못했어요. 옵션을 펼친 채로 다시 복사해 주세요.', true);
    const at = now();
    const ok = r.offers.filter((o) => !o.soldOut), today = at.slice(0, 10);
    if (r.kind === 'rooms') data.date = r.picked; else if (ok.length && !ok.some((o) => o.date === data.date)) data.date = ok.map((o) => o.date).filter((d) => d >= today).sort()[0] || data.date;
    say('저장하는 중…');
    try { await put(stay, [pagePut(r.no, r.kind === 'days' ? 'days' : r.picked, { name: r.name, store: st[0], shop: r.shop, seller: r.seller, list: r.kind === 'days' ? r.list : null }, r.offers)]); } catch (e) { return say('저장하지 못했어요. ' + e.message, true); }
    save(); render();
    const cal = data.cal[stay]; let bad = false;
    if (!cal || cal.from !== today || r.offers.some((o) => o.date > cal.to)) bad = (await loadOwn(stay)) === undefined;
    say(`${st[0]} ${r.kind === 'days' ? `날짜 ${r.offers.length}개` : `${r.picked} 객실 ${r.offers.length}개`}를 저장했어요 (판매 중 ${ok.length}개).` + (bad ? ' 놀발 요금은 불러오지 못했으니 「놀발 요금 새로고침」을 다시 눌러 주세요.' : ''), bad);
    if (!bad && pick === stay) showTop();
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
  async function paste(html, text) {
    if (isPage(text)) return pastePage(html, text);
    const r = parseResult(html ? fromHtml(html) : fromMd(text));
    if (!r.items.length) return say('읽을 수 있는 상품이 없어요. 네이버 가격비교 화면이나 스마트스토어 상품 페이지에서 Ctrl+A, Ctrl+C로 복사해 주세요.', true);
    const ws = WORDS[pick] || [pick];
    if (!r.items.some((x) => ws.every((w) => norm(x.name).includes(norm(w))))) return say(`「${pick}」 상품이 하나도 없어요. 숙소를 맞게 골랐는지 확인해 주세요.`, true);
    const stay = pick, p = pickItems(r, stay, '');
    say('저장하는 중…');
    try { await put(stay, [{ t: 'scan', id: `${r.filter}|${r.page || 0}`, v: { total: r.total, ids: [...new Set(r.items.map((x) => x.id))].slice(0, 200) } }, ...p.rows.slice(0, 99).map(compPut)]); } catch (e) { return say('저장하지 못했어요. ' + e.message, true); }
    render();
    say(`상품 ${r.items.length}개 중 지정 스토어의 숙박상품 ${p.rows.length}개를 찾았어요.` + (p.rows.length ? ' 위 목록에서 상품을 열어 상품 페이지도 붙여넣어 주세요.' : ''));
  }
  // 화면은 먼저 바꾸고 서버에 저장, 실패하면 서버 내용으로 되돌린다
  async function keep(stay, item) { render(); try { await call({ action: 'put', stay, set: [item] }); } catch (e) { await pull().catch(() => {}); render(); say('저장하지 못했어요. ' + e.message, true); $('nssIn').open = true; } }
  $('nssPaste').addEventListener('paste', (e) => { e.preventDefault(); paste(e.clipboardData.getData('text/html'), e.clipboardData.getData('text/plain')); });
  $('sec-nss').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.stay) { pick = d.stay; chosen = true; say(''); render(); $('nssIn').open = !!got && !data.offers.some((o) => o.stay === pick); needOwn(); }
    else if (d.day) { data.date = d.day; save(); render(); }
    else if (d.ad) { data.ads[d.id] = d.ad; keep(pick, { t: 'ad', id: d.id, v: d.ad }); }
    else if (b.id === 'nssDone') { data.scan[pick].done = true; keep(pick, { t: 'done', id: 'x', v: 1 }); }
    else if (b.id === 'nssRetry') { got = 0; enter(); }
    else if (b.id === 'nssLoad') loadOwn();
    else if (b.id === 'nssClear' && confirm(`「${pick}」에 넣은 가격을 지울까요? 다른 사람 화면에서도 지워져요.`)) {
      const stay = pick; say('지우는 중…');
      call({ action: 'clear', stay }).then(pull).then(() => { render(); say('지웠어요.'); }).catch((x) => say('지우지 못했어요. ' + x.message, true));
    }
  });
  $('nssCmp').addEventListener('change', (e) => {
    if (e.target.dataset.link && e.target.value) { const k = e.target.dataset.link, v = e.target.value; data.links[k] = v; keep(pick, { t: 'link', id: k.slice(pick.length + 1), v }); }
    if (e.target.id === 'nssOpt') { opt = e.target.value; render(); $('nssByDay').open = true; $('nssOpt').focus(); }
  });
  render();
  document.addEventListener('click', (e) => { if (e.target.closest('[data-tab="nss"]')) enter(); });
  if ($('sec-nss').classList.contains('active') || $('sec-nss').offsetParent) enter();
})();
