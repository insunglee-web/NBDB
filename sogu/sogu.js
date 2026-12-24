// 특가 소구 이미지 엔진 — NBDB "특가 소구 이미지" 탭과 자동 생성 스크립트(sogu/make.mjs)가 함께 쓴다.
//  Sogu.load(pk)            → 놀발 숙소 데이터(+프로모션 일정) 가져오기
//  Sogu.build(data, over)   → 자동 소구포인트/문구 + 사용자 입력(over)을 합친 모델
//  Sogu.render(el, model)   → 1000px 폭 이미지용 HTML 그리기 (sogu.css 필요)
// 원칙: 문구는 놀발 데이터에 있는 사실로만 만든다(시설 설명을 지어내지 않음). 과장 표현(최저가/역대급) 금지.
(function (root) {
  const API = 'https://price-scraper-iota.vercel.app/api';
  const DOW = ['일', '월', '화', '수', '목', '금', '토'];

  const esc = (s) =>
    String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // **강조** → 노란 글씨
  const mark = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<em>$1</em>');
  const won = (n) => Number(n).toLocaleString('ko-KR');
  const cleanName = (s) => String(s || '').replace(/^\s*\[[^\]]*\]\s*/, '').trim();
  const md = (iso) => {
    if (!iso) return '';
    const d = new Date(iso + 'T00:00:00+09:00');
    return `${d.getMonth() + 1}.${d.getDate()}(${DOW[d.getDay()]})`;
  };
  // 10월 18일 (배지·하단 마감 문구용)
  const mdKo = (iso) => {
    if (!iso) return '';
    const d = new Date(iso + 'T00:00:00+09:00');
    return `${d.getMonth() + 1}월 ${d.getDate()}일`;
  };
  const shortPrice = (n) => (n >= 10000 ? `${Math.floor(n / 10000)}만원대` : `${won(n)}원`);
  const season = (m) => (m >= 3 && m <= 5 ? '봄' : m >= 6 && m <= 8 ? '여름' : m >= 9 && m <= 11 ? '가을' : '겨울');
  const nightsOf = (tag) => {
    const m = String(tag || '').match(/(\d)\s*박/);
    return m ? +m[1] : 1;
  };

  // 시설/테마 → 아이콘
  const ICON = [
    [/닭|치킨|야식/, '🍗'],
    [/씨푸드|해산물|랍스터|크랩|대게/, '🦞'],
    [/체크아웃|체크인|레이트|얼리/, '🛏️'],
    [/워터|수영|풀|물놀이|스파|온천|사우나/, '🌊'],
    [/미취학|유아|아동|소인/, '👶'],
    [/키즈|놀이|아이|어린이|티니핑|캐릭터/, '🧸'],
    [/바베큐|BBQ|그릴/i, '🍖'],
    [/조식|뷔페|식당|레스토랑|올인클루시브/, '🍳'],
    [/오션|바다|해변|비치/, '🏖️'],
    [/골프/, '⛳'],
    [/스키|썰매|눈/, '⛷️'],
    [/카페|베이커리/, '☕'],
    [/편의점|마트/, '🛒'],
    [/주차/, '🅿️'],
    [/반려|펫/, '🐶'],
  ];
  const iconOf = (s, d = '🎁') => (ICON.find(([re]) => re.test(s)) || [null, d])[1];

  // 놀발 CDN·저장한 내 사진(/api/sogu)은 CORS 허용 → 그대로, 나머지(공급사 이미지 서버 등)는 price-scraper 중계로
  const viaProxy = (u) => (!u || /^data:/.test(u) || /^https:\/\/cdn\.nolbal\.com\//.test(u) || u.startsWith(API + '/sogu?') ? u : `${API}/img?url=${encodeURIComponent(u)}`);

  async function getJSON(url) {
    const r = await fetch(url);
    return r.json();
  }

  async function load(pk) {
    pk = String(pk || '').trim();
    if (!/^\d+$/.test(pk)) throw new Error('PK 번호(숫자)를 입력하세요.');
    const [d, promo, saved] = await Promise.all([
      getJSON(`${API}/stay-detail?id=${pk}&days=92`),
      getJSON(`${API}/promotions`).catch(() => null),
      // 탭에서 저장해 둔 설정·내 사진 (없거나 실패하면 빈 값)
      getJSON(`${API}/sogu?pk=${pk}`).then((j) => (j.ok ? j : null)).catch(() => null),
    ]);
    if (!d.ok) throw new Error(d.error || '숙소 정보를 불러오지 못했어요.');
    // 프로모션 관리 DB에서 같은 PK의 일정(오늘 진행 중 → 가장 가까운 예정 순)
    let promotion = null;
    const items = (promo && promo.items) || [];
    const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
    const mine = items
      .filter((x) => String(x.pk || '').trim() === pk && x.end && x.end >= today && !/불가|취소/.test(x.confirm || ''))
      .sort((a, b) => (a.start || '').localeCompare(b.start || ''));
    promotion = mine.find((x) => x.start <= today) || mine[0] || null;
    return { ...d, promotion, pk, saved: { setup: (saved && saved.setup) || null, photos: (saved && saved.photos) || [], writeLocked: !!(saved && saved.writeLocked) } };
  }

  // 판매 상품명 머리말([추캉스 올인클루시브 1박_10월])별 최저가 = 패키지
  function packagesOf(sales) {
    const map = new Map();
    for (const p of (sales && sales.products) || []) {
      const tag = (p.tag || '기본 객실').replace(/★/g, ' ').replace(/\s+/g, ' ').trim();
      if (nightsOf(tag) !== 1) continue; // 2박 이상 상품은 1박 가격과 비교가 안 돼서 뺀다
      const cur = map.get(tag) || { tag, price: null, rooms: new Set() };
      if (cur.price == null || p.minPrice < cur.price) cur.price = p.minPrice;
      cur.rooms.add(p.room);
      map.set(tag, cur);
    }
    return [...map.values()]
      .map((x) => ({ tag: x.tag, price: x.price, rooms: [...x.rooms] }))
      .sort((a, b) => a.price - b.price);
  }

  // 데이터 → 자동 소구포인트 후보 (사실만)
  function autoPoints(data, pkgs) {
    const d = data.detail;
    const pts = [];
    const sec = (re) => (d.facilitySections || []).find((s) => re.test(s.title || ''));
    const kids = sec(/아이/);
    const fam = sec(/가족|모두/);
    const kidItems = kids ? kids.items : [];
    if (kidItems.length) {
      pts.push({
        key: 'kids',
        icon: iconOf(kidItems.join(' '), '🧸'),
        chip: `${kidItems[0]}`,
        title: `아이와 함께 즐기는 ${kidItems.join(' · ')}`,
        desc: `숙소 안 '아이와 함께 하는 시설'로 ${kidItems.join(', ')}이(가) 있습니다.`,
      });
    }
    const themes = (d.themes || []).filter((t) => !kidItems.includes(t));
    if (themes.length) {
      pts.push({
        key: 'theme',
        icon: iconOf(themes.join(' ')),
        chip: themes[0],
        title: `${themes.join(' · ')} 테마 숙소`,
        desc: `놀이의발견 테마 분류: ${themes.join(', ')}`,
      });
    }
    // 인원 추가 무료 조건
    // '무료' 조건 + 그 줄이 속한 안내 제목([인원 추가 요금], 📢 조식 안내 …)을 함께 — 맥락 없이 쓰면 오해 소지
    let head = '';
    let freeLine = null;
    let freeHead = '';
    for (const raw of (d.extraChargeInfo || '').split('\n')) {
      const l = raw.replace(/^[-*•✅\s]+/, '').trim();
      if (!l) continue;
      const hm = l.match(/^\[(.+)\]$/) || (/(안내|요금|정보)\s*$/.test(l) && !/\d+\s*원/.test(l) ? [l, l] : null);
      if (hm) {
        head = hm[1].replace(/[^\p{L}\p{N}\s]/gu, '').replace(/\s*(안내|요금|정보)\s*$/, '').trim();
        continue;
      }
      if (!freeLine && /무료/.test(l)) {
        freeLine = l;
        freeHead = head;
      }
    }
    if (freeLine) {
      const isPeople = !freeHead || /인원/.test(freeHead);
      const title = isPeople ? freeLine : `${freeHead} ${freeLine}`;
      pts.push({
        key: 'free',
        icon: isPeople ? '👶' : iconOf(freeHead, '🎁'),
        chip: title.length <= 12 ? title : isPeople ? '아이 추가 무료' : `${freeHead} 아이 무료`,
        title,
        desc: isPeople ? '인원 추가 요금 안내 기준입니다. (기준·최대 인원은 객실마다 다릅니다)' : `숙소 추가요금 안내의 '${freeHead}' 항목 기준입니다.`,
      });
    }
    const pkgHi = pkgs.find((p) => /올인|조식|뷔페|패키지|워터|키즈|입장/.test(p.tag));
    if (pkgHi) {
      pts.push({
        key: 'package',
        icon: iconOf(pkgHi.tag, '🎁'),
        chip: '혜택 패키지',
        title: /패키지/.test(pkgHi.tag) ? pkgHi.tag : `${pkgHi.tag} 패키지`,
        desc: `${pkgHi.rooms.length}개 객실 타입 · 1박 ${won(pkgHi.price)}원부터`,
      });
    }
    const rv = d.reviews || {};
    if (rv.rating >= 4.3 && rv.count >= 3) {
      pts.push({
        key: 'review',
        icon: '⭐',
        chip: `평점 ${rv.rating}`,
        title: `실제 투숙객 평점 ${rv.rating}점`,
        desc: `놀이의발견 후기 ${rv.count}개 기준` + ((rv.ratings || []).length ? ` · ${(rv.ratings || []).map((r) => `${r.name} ${r.rating}`).join(' / ')}` : ''),
      });
    }
    const famItems = fam ? fam.items.filter((x) => !/와이파이|wifi/i.test(x)) : (d.facilities || []).filter((x) => !kidItems.includes(x));
    if (famItems.length) {
      pts.push({
        key: 'facility',
        icon: iconOf(famItems.join(' '), '🏨'),
        chip: famItems[0],
        title: `${famItems.slice(0, 4).join(' · ')}까지 숙소 안에서`,
        desc: `가족 모두 이용할 수 있는 시설: ${famItems.join(', ')}`,
      });
    }
    const roomNames = [...new Set(((data.sales && data.sales.products) || []).map((p) => p.room))];
    if (roomNames.length >= 4) {
      pts.push({
        key: 'rooms',
        icon: '🛏️',
        chip: `객실 ${roomNames.length}타입`,
        title: `골라 묵는 객실 ${roomNames.length}가지 타입`,
        desc: roomNames.slice(0, 5).join(' · ') + (roomNames.length > 5 ? ' 외' : ''),
      });
    }
    return pts;
  }

  // 자동 문구 + 사용자 입력 합치기
  function build(data, over) {
    over = over || {};
    const d = data.detail;
    const sales = data.sales || {};
    const pkgs = packagesOf(sales);
    const name = over.name ? String(over.name).trim() : cleanName(d.name);
    const region = d.region || '';
    const city = region.split(' ').pop() || region;
    const now = new Date(Date.now() + 9 * 3600e3);
    const priceIn = over.price ? +String(over.price).replace(/[^\d]/g, '') : 0; // 탭에서 직접 넣은 판매가
    const minPrice = priceIn || (pkgs.length ? pkgs[0].price : sales.minPrice || null);

    const auto = autoPoints(data, pkgs);
    const hidden = new Set(over.hide || []);
    const autoUse = auto.filter((p) => !hidden.has(p.key));
    const stars = (over.stars || []).filter((s) => s && s.title).map((s, i) => ({ ...s, key: 'star' + i, star: true, icon: s.icon || '🔥' }));
    // 사용자가 추가한 일반 소구포인트(PICK 강조 없이 자동 포인트 뒤에 붙음)
    const extras = (over.extras || [])
      .filter((s) => s && s.title)
      .map((s, i) => ({ ...s, key: 'extra' + i, icon: s.icon || iconOf(s.title + ' ' + (s.desc || '')), chip: s.chip || s.title }));
    // 포인트별 사진 지정: 강조 포인트의 imageIndex 또는 over.pointImages[key] (사진 번호, 'none'=사진 없음)
    const pim = over.pointImages || {};
    // 사진 목록 = 놀발 사진 + 사용자가 올린 사진(over.uploads, data URL) — 번호는 이어서 매김
    const allImages = [...(d.images || []), ...(over.uploads || [])];
    const pick = (i) => {
      if (i === 'none') return 'none';
      if (/^u\d+$/.test(String(i))) return (over.uploads || [])[+String(i).slice(1) - 1] || null; // 'u1' = 내 사진 1
      return i != null && i !== '' && allImages[+i] ? allImages[+i] : null;
    };
    const points = [...stars, ...autoUse, ...extras].map((p) => {
      const img = pick(p.imageIndex != null ? p.imageIndex : pim[p.key]);
      return img ? { ...p, image: img } : p;
    });

    // 첫 화면 훅
    const kid = auto.find((p) => p.key === 'kids');
    const feature = stars.length
      ? stars[0].hook || stars[0].title
      : kid
        ? `${(d.facilitySections.find((s) => /아이/.test(s.title)) || {}).items?.[0] || ''} 품은 ${d.type || '숙소'}`
        : `${(d.themes || [])[0] ? d.themes[0] + ' ' : ''}${d.type || '숙소'}`;
    const hook1 = over.hook1 != null && over.hook1 !== '' ? over.hook1 : `${city}에서 즐기는 ${season(now.getMonth() + 1)} 여행`;
    const hook2 =
      over.hook2 != null && over.hook2 !== ''
        ? over.hook2
        : minPrice
          ? `${feature} **1박 ${shortPrice(minPrice)}**`
          : stars.length
            ? `**${feature}**`
            : `놀발에서만 만나는 **${d.type || '숙소'} 특가**`;

    const promo = data.promotion;
    const due = (over.due != null ? over.due : promo && promo.end ? `${mdKo(promo.end)}까지` : '').replace(/\s*특가\s*$/, '');
    const stayFrom = sales.firstOpen;
    const stayTo = sales.lastOpen;
    const stay =
      over.stay != null
        ? over.stay
        : stayFrom
          ? `투숙 ${md(stayFrom)} ~ ${stayTo && stayTo < sales.to ? md(stayTo) : ''}`.trim()
          : '';

    const images = allImages;
    // heroIndex: 사진 번호 또는 'u1'(내 사진 1)
    const heroRaw = /^u\d+$/.test(String(over.heroIndex)) ? (d.images || []).length + +String(over.heroIndex).slice(1) - 1 : +over.heroIndex || 0;
    const heroIdx = Math.min(Math.max(heroRaw, 0), Math.max(images.length - 1, 0));
    const hero = over.heroImage || images[heroIdx] || '';
    const rest = images.filter((_, i) => i !== heroIdx);

    const autoChips = points.slice(0, 3).map((p) => ({ icon: p.star || p.key.startsWith('extra') ? iconOf(p.chip || p.title) : p.icon, label: (p.chip || p.title).replace(/\*\*/g, '') }));
    // chipSlots: 탭의 칩 3칸 (비운 칸은 소구포인트 순서대로)
    const slotChips = over.chipSlots ? [0, 1, 2].map((i) => over.chipSlots[i] || autoChips[i]).filter(Boolean) : null;
    const chips = (slotChips || (over.chips && over.chips.length ? over.chips : null) || autoChips)
      .slice(0, 3)
      .map((c) => (typeof c === 'string' ? { icon: iconOf(c), label: c } : { ...c, icon: c.icon || iconOf(c.label || '') }));

    // 후기: 별 5개 + 20자 이상, 글자 수 적당한 것 3개 (작성자 이름은 쓰지 않음)
    const quotes = ((d.reviews && d.reviews.items) || [])
      .filter((r) => r.rating >= 4.5 && r.text && r.text.replace(/\s/g, '').length >= 15)
      .map((r) => ({ text: r.text.replace(/\s+/g, ' ').trim(), room: r.room }))
      .sort((a, b) => Math.abs(a.text.length - 60) - Math.abs(b.text.length - 60))
      .slice(0, 3);

    // 추가요금 안내: [머리말]과 함께, 인원·조식·주차·체크인 관련 줄과 '무료' 조건만
    const infos = [];
    let head = '';
    for (const raw of (d.extraChargeInfo || '').split('\n')) {
      const l = raw.trim();
      const hm = l.match(/^\[(.+)\]$/);
      if (hm) {
        head = hm[1].replace(/\s*요금$/, '');
        continue;
      }
      const t = l.replace(/^[-*•\s]+/, '').trim();
      if (!t || /^※/.test(t)) continue;
      if (/인원|조식|주차|체크|반려|취사/.test(head) || /무료/.test(t)) infos.push(head ? `${head}: ${t}` : t);
    }
    infos.splice(5);

    const listPrice = over.listPrice ? +String(over.listPrice).replace(/[^\d]/g, '') : null;
    return {
      pk: data.pk,
      url: data.url,
      name,
      region,
      type: d.type,
      badge: over.badge || '놀발 단독특가',
      due,
      stay,
      hook1,
      hook2,
      hero,
      images: rest,
      chips,
      points: points.slice(0, over.maxPoints || 10),
      autoPoints: auto,
      price: minPrice,
      priceText: over.priceText || '',
      listPrice: listPrice && minPrice && listPrice > minPrice ? listPrice : null,
      // over.packages: 탭에서 직접 넣은 상품 목록(빈 배열 = 섹션 빼기) → 1개여도 보여줌
      packages: over.packages ? over.packages.slice(0, 6) : pkgs.slice(0, 4),
      pkManual: !!over.packages,
      infos: (over.infos || infos).map((l) => l.replace(/\*+/g, '').trim()).filter((l) => l && !/^예약\s*전\s*(꼭\s*)?확인/.test(l)),
      reviews: { rating: d.reviews && d.reviews.rating, count: d.reviews && d.reviews.count, quotes },
      cta: over.cta || '특별한 가격으로 만나보세요',
      crops: over.crops || {}, // 사진 위치·크기 { 'hero|주소' 또는 'pt|주소': { z: 확대 %, fx, fy } } — 없으면 가운데를 꽉 차게
      promotion: promo,
    };
  }

  function render(el, m) {
    const pct = m.listPrice ? Math.round((1 - m.price / m.listPrice) * 100) : null;
    const imgAt = (i) => (m.images.length ? m.images[i % m.images.length] : m.hero);
    // 사진 칸: 실제 자르기는 ready() 에서 data-slot 으로 찾아서 한다
    const photo = (kind, raw) => {
      const key = `${kind}|${raw}`, c = (m.crops || {})[key];
      return `<img src="${esc(viaProxy(raw))}" crossorigin="anonymous" alt="" data-slot="${esc(key)}"${c ? ` data-crop="${esc(JSON.stringify(c))}"` : ''}>`;
    };
    const stars = (r) => '★★★★★'.slice(0, Math.round(r || 0)) + '☆☆☆☆☆'.slice(0, 5 - Math.round(r || 0));
    const h = [];
    h.push(`<div class="sg-cv">`);
    // HERO — 위 350px(접힌 화면)에 배지·마감·훅 2줄·숙소명
    h.push(`<section class="sg-hero">${m.hero ? photo('hero', m.hero) : ''}
      <div class="sg-hero-in">
        <span class="sg-badge">${esc(m.due ? m.due + ' ' + m.badge : m.badge)}</span>
        <p class="sg-hname sg-fit">${esc(m.name)}</p>
        <p class="sg-h2 sg-fit">${mark(m.hook2)}</p>
        <p class="sg-h1 sg-fit">${mark(m.hook1)}</p>
      </div>
      ${m.chips.length ? `<div class="sg-chips">${m.chips.map((c) => `<div class="sg-chip"><i aria-hidden="true"></i><b>${esc(c.label).replace(/\n/g, '<br>')}</b></div>`).join('')}</div>` : ''}
    </section>`);
    // PRICE
    if (m.price || m.priceText) {
      h.push(`<section class="sg-price"><span class="lbl">놀이의발견 특가</span>
        <div class="row">${m.listPrice ? `<span class="old">${won(m.listPrice)}원</span><span class="pct">${pct}%</span>` : ''}
        <span class="now">${m.priceText ? esc(m.priceText) : `${won(m.price)}<small>원~</small>`}</span></div>
        <p class="note">1박 · 객실 1개 기준 판매가 중 최저가 (날짜·객실별 요금 상이)</p>
        ${m.stay || m.due ? `<div class="stay">${m.due ? `<span>판매 ${esc(m.due)}</span>` : ''}${m.stay ? `<span>${esc(m.stay)}</span>` : ''}</div>` : ''}
      </section>`);
    }
    // POINTS
    if (m.points.length) {
      h.push(`<section class="sg-sec"><div class="sg-sec-h"><small>WHY HERE</small><h3>${esc(m.name)},<br>여기라서 좋은 이유</h3></div>`);
      m.points.forEach((p, i) => {
        const img = p.image || imgAt(i);
        h.push(`<div class="sg-pt${p.star ? ' star' : ''}">${p.star ? '<span class="sg-pick">놀발 PICK</span>' : ''}
          <div class="sg-pt-head"><span class="sg-pt-no">${i + 1}</span>
          <div><p class="sg-pt-t">${mark(p.title)}</p>${p.desc ? `<p class="sg-pt-d">${mark(p.desc)}</p>` : ''}</div></div>
          ${img && img !== 'none' ? photo('pt', img) : ''}</div>`);
      });
      h.push(`</section>`);
    }
    // PACKAGES
    if (m.packages.length > (m.pkManual ? 0 : 1)) {
      h.push(`<section class="sg-sec"><div class="sg-sec-h"><small>PACKAGE</small><h3>지금 판매 중인 상품</h3></div><div class="sg-pk">`);
      m.packages.forEach((p, i) => {
        h.push(`<div class="sg-pk-i"><div><small>PACKAGE ${i + 1}</small><b>${esc(p.tag)}</b>${p.desc != null ? (p.desc ? `<p>${esc(p.desc)}</p>` : '') : `<p>${esc(p.rooms.slice(0, 3).join(' · '))}${p.rooms.length > 3 ? ` 외 ${p.rooms.length - 3}개` : ''}</p>`}</div>
          ${p.price ? `<div class="pr">${won(p.price)}<small>원~</small></div>` : p.priceText ? `<div class="pr">${esc(p.priceText)}</div>` : ''}</div>`);
      });
      h.push(`</div></section>`);
    }
    // INFO
    if (m.infos.length) {
      h.push(`<section class="sg-sec gap"><div class="sg-sec-h"><small>CHECK</small><h3>예약 전 확인해주세요</h3></div><ul class="sg-info">${m.infos.map((l) => `<li>${esc(l)}</li>`).join('')}</ul></section>`);
    }
    // REVIEWS
    if (m.reviews.rating && m.reviews.count >= 3) {
      h.push(`<section class="sg-sec"><div class="sg-sec-h"><small>REVIEW</small><h3>먼저 다녀온 분들 이야기</h3></div>
        <div class="sg-rv-score"><span class="stars">${stars(m.reviews.rating)}</span><b>${m.reviews.rating}</b>놀이의발견 후기 ${m.reviews.count}개</div>
        ${m.reviews.quotes.length ? `<div class="sg-rv-list">${m.reviews.quotes.map((q) => `<div class="sg-rv">${esc(q.text)}${q.room ? `<small>${esc(q.room)} 투숙</small>` : ''}</div>`).join('')}</div>` : ''}
      </section>`);
    }
    h.push(`<section class="sg-cta">${m.due ? `<small>${esc(m.due)}</small>` : ''}<h3>${mark(m.cta)}</h3><svg class="arrow" viewBox="0 0 24 24" fill="none" stroke="#14161F" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 5l6 6 6-6M6 12l6 6 6-6"/></svg></section>`);
    const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
    h.push(`<p class="sg-foot">가격은 ${today.slice(0, 4)}년 ${mdKo(today)} 놀이의발견 판매가 기준이며, 객실 및 날짜에 따라 달라질 수 있습니다. 사진은 이해를 돕기 위한 이미지로 실제와 다를 수 있습니다.</p>`);
    h.push(`</div>`);
    el.innerHTML = h.join('');
    fit(el);
    return el.firstElementChild;
  }

  // 한 줄 문구가 폭을 넘으면 글자 크기를 줄인다
  function fit(el) {
    el.querySelectorAll('.sg-fit').forEach((p) => {
      p.style.fontSize = '';
      let size = parseFloat(getComputedStyle(p).fontSize);
      const max = 888;
      let guard = 60;
      while (p.scrollWidth > max && size > 28 && guard--) {
        size -= 2;
        p.style.fontSize = size + 'px';
      }
    });
  }

  // ── 사진 칸에 맞추기 ──
  // 100% = 칸을 꽉 채우는 크기. 줄이면 사진 전체가 들어올 때까지 작아지고, 남는 자리는 같은 사진을 흐리게 깔아 채운다.
  function place(iw, ih, W, H, v) {
    const base = Math.max(W / iw, H / ih), min = Math.ceil((Math.min(W / iw, H / ih) / base) * 100 - 1e-6);
    const z = Math.min(300, Math.max(min, v ? +v.z || 100 : 100));
    const k = z <= min ? Math.min(W / iw, H / ih) : (base * z) / 100, dw = iw * k, dh = ih * k;
    const lim = (n, room) => Math.min(Math.max(0, room), Math.max(Math.min(0, room), n));
    const x = lim(W / 2 - (v ? v.fx : 0.5) * dw, W - dw), y = lim(H / 2 - (v ? v.fy : 0.5) * dh, H - dh);
    return { x, y, dw, dh, k, z, min, v: { z, fx: (W / 2 - x) / dw, fy: (H / 2 - y) / dh } };
  }
  function paint(c, img, v) {
    const W = c.width, H = c.height, iw = img.naturalWidth, ih = img.naturalHeight, g = c.getContext('2d');
    const p = place(iw, ih, W, H, v);
    g.imageSmoothingQuality = 'high';
    if (p.dw < W - 0.5 || p.dh < H - 0.5) {
      // 흐린 배경: 아주 작게 줄였다가 크게 늘린다
      const f = place(iw, ih, W, H, null), t = document.createElement('canvas');
      t.width = 24; t.height = Math.max(1, Math.round((24 * H) / W));
      const r = t.width / W;
      t.getContext('2d').drawImage(img, f.x * r, f.y * r, f.dw * r, f.dh * r);
      g.drawImage(t, 0, 0, W, H);
      g.fillStyle = 'rgba(20,22,31,.18)'; g.fillRect(0, 0, W, H);
    }
    g.drawImage(img, p.x, p.y, p.dw, p.dh);
    return p;
  }

  // 이미지가 다 로드될 때까지 (폰트 포함).
  //  - 그래도 못 읽은 이미지는 지운다(저장이 통째로 실패하지 않게) → 반환값 failed 에 주소
  //  - 큰 원본은 폭 1000px JPEG 로 줄여 넣는다(저장 파일·변환 메모리 절약)
  async function ready(el) {
    const imgs = [...el.querySelectorAll('img')];
    await Promise.all(
      imgs.map((i) => (i.complete ? null : new Promise((r) => { i.addEventListener('load', r, { once: true }); i.addEventListener('error', r, { once: true }); })))
    );
    const failed = [];
    for (const i of imgs) {
      if (!i.naturalWidth) {
        failed.push(i.src);
        i.remove();
        continue;
      }
      if (i.dataset.slot && i.offsetWidth) {
        // 사진 칸은 원본에서 바로 칸 크기로 잘라 넣는다 (위치·크기를 안 정했으면 가운데를 꽉 차게)
        try {
          const c = document.createElement('canvas');
          c.width = i.offsetWidth; c.height = i.offsetHeight;
          paint(c, i, i.dataset.crop ? JSON.parse(i.dataset.crop) : null);
          const url = c.toDataURL('image/jpeg', 0.92);
          await new Promise((r) => { i.addEventListener('load', r, { once: true }); i.addEventListener('error', r, { once: true }); i.src = url; });
          continue;
        } catch (_) { /* 안 되면 아래 방식으로 */ }
      }
      if (/^data:/.test(i.src) || i.naturalWidth <= 1000) continue;
      try {
        const w = 1000;
        const h = Math.round((i.naturalHeight * w) / i.naturalWidth);
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        c.getContext('2d').drawImage(i, 0, 0, w, h);
        const url = c.toDataURL('image/jpeg', 0.9);
        await new Promise((r) => { i.addEventListener('load', r, { once: true }); i.addEventListener('error', r, { once: true }); i.src = url; });
      } catch (_) {
        /* 줄이기 실패하면 원본 그대로 */
      }
    }
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    fit(el);
    return { failed };
  }

  // "제목 | 설명 | 사진번호" 줄 → 강조 포인트 (사진번호는 선택: 숫자 또는 '없음')
  function parseStars(text) {
    return String(text || '')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => {
        const parts = l.split('|').map((s) => s.trim());
        const last = parts.length >= 3 ? parts[parts.length - 1] : null;
        let imageIndex;
        if (last != null && /^(\d+|내\s*\d+|없음|none)$/.test(last)) {
          imageIndex = /^\d+$/.test(last) ? last : /^내/.test(last) ? 'u' + last.replace(/\D/g, '') : 'none';
          parts.pop();
        }
        const s = { title: parts[0], desc: parts.slice(1).join(' | ') };
        if (imageIndex != null) s.imageIndex = imageIndex;
        return s;
      });
  }

  // 판매 상품 직접 입력: 한 줄에 하나 · 상품명 | 구성·객실 | 가격  ('없음' 한 줄 = 섹션 빼기)
  function parsePackages(text) {
    const lines = String(text || '').split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length === 1 && /^(없음|none)$/.test(lines[0])) return [];
    return lines.map((l) => {
      const parts = l.split('|').map((x) => x.trim());
      const last = parts.length >= 2 ? parts[parts.length - 1] : '';
      const num = /^[\d,\s]+(원~?)?$/.test(last) ? +last.replace(/[^\d]/g, '') : 0;
      const priceText = !num && parts.length >= 3 ? last : '';
      if (num || priceText) parts.pop();
      return { tag: parts[0], desc: parts.slice(1).join(' | '), price: num || null, priceText, rooms: [] };
    });
  }

  // ── 큰 이미지를 여러 장으로 (특가 소구 이미지·스마트스토어 상세페이지 공용) ──
  // 나눠 저장 규칙: 한 장이 1MB 를 넘거나 세로 5,000px 를 넘으면, 장마다 1MB·4,000px 이하로 나눈다.
  // (2026-12-07 스마트스토어에 860×14,619px 1.8MB 한 장을 올렸더니 폭 94px 로 줄어서 나옴. 1000×6,436px 1.1MB 는 정상)
  const ONE = { bytes: 1000000, h: 5000 }, PART = { bytes: 1000000, h: 4000 };
  const jpg = (c) => new Promise((ok, bad) => c.toBlob(b => (b ? ok(b) : bad(new Error('이미지가 너무 커서 만들지 못했어요.'))), 'image/jpeg', 0.9));
  // 가로 한 줄이 통째로 같은 색인 빈 띠(24px 이상)들 → 여기서 자르면 글자·사진이 안 잘린다
  function gaps(c){
    const W = c.width, H = c.height, g = c.getContext('2d'), out = [];
    let from = -1;
    for (let y0 = 0; y0 < H; y0 += 1000) {
      const h = Math.min(1000, H - y0), d = g.getImageData(0, y0, W, h).data;
      for (let y = 0; y < h; y++) {
        const o = y * W * 4; let flat = true;
        for (let x = 1; x < W && flat; x++) { const p = o + x * 4; flat = Math.abs(d[p] - d[o]) < 7 && Math.abs(d[p + 1] - d[o + 1]) < 7 && Math.abs(d[p + 2] - d[o + 2]) < 7; }
        // 배경색이 바뀌는 줄에서도 띠를 끊는다
        const same = flat && from >= 0 && y > 0 ? Math.abs(d[o] - d[o - W * 4]) + Math.abs(d[o + 1] - d[o + 1 - W * 4]) + Math.abs(d[o + 2] - d[o + 2 - W * 4]) < 12 : true;
        if (from >= 0 && (!flat || !same)) { if (y0 + y - from >= 24) out.push({ y: Math.round((from + y0 + y) / 2), w: y0 + y - from }); from = -1; }
        if (flat && from < 0) from = y0 + y;
      }
    }
    return out;
  }
  async function split(c){
    const W = c.width, H = c.height, whole = H <= 60000 ? await jpg(c) : null;
    if (whole && whole.size <= ONE.bytes && H <= ONE.h) return [{ blob: whole, h: H }];
    const gs = gaps(c), parts = [];
    for (let y = 0; y < H;) {
      const left = H - y;
      let n = Math.max(1, Math.ceil(left / (PART.h * 0.93))), got = null;
      for (let t = 0; t < 12 && !got; t++, n++) {
        // 남은 길이를 고르게 나눈 자리에서 가까운 빈 띠 (띠가 넓을수록 = 구역 사이일수록 우선)
        const aim = y + left / n, score = (q) => Math.abs(q.y - aim) - Math.min(q.w, 120) * 5;
        const cand = gs.filter(q => q.y > y + 400 && q.y <= y + PART.h && H - q.y > 300).sort((a, b) => score(a) - score(b));
        const end = n === 1 ? H : cand.length ? cand[0].y : Math.min(H, Math.round(aim));
        const p = document.createElement('canvas'); p.width = W; p.height = end - y;
        p.getContext('2d').drawImage(c, 0, y, W, end - y, 0, 0, W, end - y);
        const blob = await jpg(p);
        if (blob.size <= PART.bytes || t === 11) got = { blob, h: end - y };
      }
      parts.push(got); y += got.h;
    }
    return parts;
  }

  root.Sogu = { API, viaProxy, place, paint, load, build, render, ready, split, fit, parseStars, parsePackages, packagesOf, autoPoints, md, mdKo, won };
})(typeof window !== 'undefined' ? window : globalThis);
