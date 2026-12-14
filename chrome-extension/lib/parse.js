// 네스스 가격비교: 스마트스토어 상품 페이지 글자 읽기와 시설·객실 이름 맞추기. 화면과 저장에는 관여하지 않는다.
// 대시보드(nss.js)와 Chrome 확장프로그램(chrome-extension/lib)이 같은 파일을 쓴다. 고치면 chrome-extension/sync.mjs 를 실행한다.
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
    const raw = L.slice(a + 1, b < 0 ? a + 1 : b), cut = raw.findIndex((x) => /^(상품명|수량|총 ?\d+ ?개|총 ?(상품 ?)?금액|[\d,]+원$)/.test(x)), box = cut < 0 ? raw : raw.slice(0, cut), has = (x) => / \/ /.test(x) && !/\([+-][\d,]+원\)/.test(x);
    let k = -1, picked = '', chosen = false; // 옵션 칸 아래 「상품명… 총 금액」은 이미 고른 상품의 요약이라 뺐다
    box.forEach((x, i) => { if (has(x) && i === k + 1) { k = i; chosen = !!picked && !dateOf(x, today); picked = dateOf(x, today) || picked; } });
    const items = box.slice(k + 2).filter((x) => !/(선택|하세요|주세요)$/.test(x)).map((x) => { // k+1 은 펼친 옵션의 제목
      const d = x.match(/\(([+-])([\d,]+)원\)/), add = d ? (d[1] === '-' ? -1 : 1) * price(d[2]) : 0;
      return { t: x.replace(/\([+-][\d,]+원\)/, '').replace(/\(?품절\)?/, '').trim(), sale: base + add, soldOut: /품절/.test(x) };
    }).filter((x) => x.t);
    const dated = items.filter((x) => dateOf(x.t, today) && /^(20\d\d|\d{1,2}월)/.test(x.t));
    let kind = '', offers = [];
    if (chosen) kind = 'chosen'; // 객실까지 고른 화면은 목록의 시작을 확정할 수 없어 읽지 않는다
    else if (items.length && dated.length === items.length) {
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
  // 상품명이 어느 시설인지: list = 놀발 시설 [{ id, name }], pick = 지금 보는 시설(없어도 됨)
  function facilityFinder(list) {
    const tk = (n) => [...new Set(n.split(/[\s()\[\]&·,\/]+/).filter((w) => w.length > 1))];
    const rare = (f) => WORDS[f.name] || tk(f.name).filter((w) => list.filter((x) => tk(x.name).includes(w)).length <= 2 && !/^(호텔|리조트|펜션|풀빌라|글램핑|앤|더|the|hotel|resort)$/i.test(w));
    const isHere = (name, f) => { const n = norm(name), w = rare(f); return n.includes(norm(f.name)) || (WORDS[f.name] ? w.every((x) => n.includes(norm(x))) : w.some((x) => n.includes(norm(x)))); };
    return (name, pick) => { // 시설명이 그대로 들어 있는 곳(가장 긴 이름) → 지금 보는 시설 → 낱말이 맞는 곳이 하나뿐일 때
      const full = list.filter((x) => norm(name).includes(norm(x.name))).sort((p, q) => q.name.length - p.name.length)[0], some = list.filter((x) => isHere(name, x));
      return full || (pick && isHere(name, pick) ? pick : some.length === 1 ? some[0] : null);
    };
  }
  // 읽은 상품 페이지를 저장 요청(/api/nss action:put)의 칸으로
  const pageItem = (r, store, method) => ({ t: 'page', id: `${r.no}|${r.kind === 'days' ? 'days' : r.picked}`, v: { name: r.name, store, shop: r.shop, seller: r.seller, method, list: r.kind === 'days' ? r.list : null, o: r.offers.map((o) => [o.date, o.room, o.pack, o.sale, o.soldOut ? 1 : 0]) } });
  const api = { STORES, WORDS, ALIAS, norm, price, splitRoom, ownRows, isPage, parsePage, autoLink, roomKey, packKey, dateOf, nearest, facilityFinder, pageItem };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else window.NSS_PARSE = api;
})();
