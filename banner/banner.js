// 스마트스토어 공동구매 배너 (사진형 기본 · 쿠폰형) — 숙소 PK → PC 1920×400 · 모바일 750×600 PNG
// 숙소명·지역·시설·사진은 놀발 데이터, 기간은 프로모션 관리의 공구 일정. 쿠폰 할인은 데이터에 없으므로 직접 입력한 것만 쓴다(지어내지 않음).
(function () {
  const $ = (id) => document.getElementById(id);
  const API = Sogu.API;
  const SIZE = { pc: [1920, 400, 880, 400], mo: [750, 600, 750, 236] }; // 배너 폭·높이, 사진 폭·높이
  const FILE = { pc: '쿠폰다운로드_PC_1920x400.png', mo: '쿠폰다운로드_모바일_750x600.png' };
  const FIELDS = ['bnWho', 'bnName', 'bnSub', 'bnDate', 'bnOff1', 'bnCond1', 'bnOff2', 'bnCond2', 'bnGo', 'bnEn', 'bnHead', 'bnBadge'];
  // 선택·슬라이더와 기본값
  const OPTS = { bnDesign: 'photo', bnLogo: 'dark', bnLay: 'fade', bnAlign: 'left', bnDim: '60', bnPosPc: '50', bnPosMo: '50', bnXPc: '50', bnXMo: '50' };
  const isPhoto = () => $('bnDesign').value === 'photo';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const br = (s) => esc(s).replace(/\s+\/\s+/g, '<br>');
  const flat = (s) => esc(String(s).replace(/\s+\/\s+/g, ' '));
  const msg = (id, t, err) => { $(id).className = 'su-msg' + (err ? ' err' : ''); $(id).textContent = t; };
  document.body.append($('bnRender')); // 탭이 숨겨져 있어도 크기를 잴 수 있게

  let cur = null, photos = [], pick = 0, color = 'green', seq = 0, out = {};

  const viaProxy = (u) => (/^(data|blob):/.test(u) || /^https:\/\/cdn\.nolbal\.com\//.test(u) || u.startsWith(API + '/sogu?') ? u : `${API}/img?url=${encodeURIComponent(u)}`);
  const json = (u) => fetch(u).then((r) => r.json());

  // 오늘 진행 중이거나 가장 가까운 공구 일정 (한 일정에 PK가 여러 개 적힌 경우 포함)
  function gongguOf(items, pk) {
    const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
    return (items || [])
      .filter((x) => String(x.pk || '').split(/\D+/).includes(pk) && /공구/.test(x.type || '') && x.start && x.end >= today && !/불가|취소/.test(x.confirm || ''))
      .sort((a, b) => a.start.localeCompare(b.start))[0] || null;
  }
  // 영문 한 줄: 지역 + 계절 (숙소 영문명은 데이터에 없어서 지어내지 않는다)
  const EN = { 서울: 'Seoul', 부산: 'Busan', 대구: 'Daegu', 인천: 'Incheon', 광주광역: 'Gwangju', 대전: 'Daejeon', 울산: 'Ulsan', 세종: 'Sejong', 제주: 'Jeju', 서귀포: 'Seogwipo',
    춘천: 'Chuncheon', 원주: 'Wonju', 강릉: 'Gangneung', 동해: 'Donghae', 태백: 'Taebaek', 속초: 'Sokcho', 삼척: 'Samcheok', 홍천: 'Hongcheon', 횡성: 'Hoengseong', 영월: 'Yeongwol', 평창: 'Pyeongchang', 정선: 'Jeongseon', 고성: 'Goseong', 양양: 'Yangyang', 인제: 'Inje', 철원: 'Cheorwon',
    제천: 'Jecheon', 단양: 'Danyang', 충주: 'Chungju', 청주: 'Cheongju', 보은: 'Boeun', 천안: 'Cheonan', 아산: 'Asan', 공주: 'Gongju', 보령: 'Boryeong', 태안: 'Taean', 부여: 'Buyeo', 예산: 'Yesan', 서산: 'Seosan', 당진: 'Dangjin',
    여수: 'Yeosu', 순천: 'Suncheon', 목포: 'Mokpo', 담양: 'Damyang', 진도: 'Jindo', 완도: 'Wando', 해남: 'Haenam', 구례: 'Gurye', 전주: 'Jeonju', 군산: 'Gunsan', 부안: 'Buan', 무주: 'Muju', 남원: 'Namwon',
    경주: 'Gyeongju', 포항: 'Pohang', 문경: 'Mungyeong', 안동: 'Andong', 울진: 'Uljin', 영덕: 'Yeongdeok', 청송: 'Cheongsong', 김천: 'Gimcheon', 거제: 'Geoje', 통영: 'Tongyeong', 남해: 'Namhae', 창원: 'Changwon', 김해: 'Gimhae', 진주: 'Jinju', 하동: 'Hadong', 사천: 'Sacheon', 거창: 'Geochang', 산청: 'Sancheong', 합천: 'Hapcheon', 창녕: 'Changnyeong',
    가평: 'Gapyeong', 양평: 'Yangpyeong', 포천: 'Pocheon', 파주: 'Paju', 고양: 'Goyang', 용인: 'Yongin', 이천: 'Icheon', 여주: 'Yeoju', 화성: 'Hwaseong', 수원: 'Suwon', 안산: 'Ansan', 시흥: 'Siheung', 평택: 'Pyeongtaek', 강화: 'Ganghwa' };
  const PROV = { 강원: 'Gangwon', 경기: 'Gyeonggi', 충북: 'Chungbuk', 충남: 'Chungnam', 전북: 'Jeonbuk', 전남: 'Jeonnam', 경북: 'Gyeongbuk', 경남: 'Gyeongnam', 광주: 'Gwangju' };
  function enOf(region, start) {
    const w = String(region || '').split(/\s+/).filter(Boolean);
    // 부산·서울 같은 광역시는 시 이름, 도는 시군 이름
    const place = EN[w[0]] || EN[(w[1] || '').replace(/(시|군)$/, '')] || EN[w[1]] || PROV[w[0]];
    const m = +(start || new Date(Date.now() + 9 * 3600e3).toISOString()).slice(5, 7);
    const s = m >= 3 && m <= 5 ? 'Spring' : m >= 6 && m <= 8 ? 'Summer' : m >= 9 && m <= 11 ? 'Autumn' : 'Winter';
    return place ? `${s} Stay in ${place}` : `${s} Stay`;
  }
  function autoOf(d, promo) {
    const kids = ((d.facilitySections || []).find((s) => /아이/.test(s.title || '')) || { items: [] }).items;
    const fac = [...new Set([...kids, ...(d.facilities || [])])].filter((x) => !/와이파이|주차|화장실|비즈니스|연회|유아시설|편의점|세탁|흡연|엘리베이터|자판기|ATM/.test(x));
    return {
      bnName: String(d.name || '').replace(/^(\s*\[[^\]]*\])+\s*/, '').trim(),
      bnSub: [d.region, ...fac.slice(0, 2)].filter(Boolean).join(' · '),
      bnDate: promo ? `${Sogu.md(promo.start)} ~ ${Sogu.md(promo.end)}` : '',
      bnGo: '쿠폰 다운로드',
      bnEn: enOf(d.region, promo && promo.start), bnHead: '공동구매 특가', bnBadge: '한정 수량 · 놀이의발견 단독',
    };
  }
  // 빈칸 = 자동, '없음' = 빼기
  const val = (id) => { const v = $(id).value.trim(); return v === '없음' ? '' : v || (cur && cur.auto[id]) || ''; };

  // "10%", "10", "30000", "30,000원", "3만원" → 큰 숫자 + 단위
  function offHtml(s) {
    const t = s.replace(/\s*할인\s*$/, '').trim();
    if (!t) return '할인 쿠폰';
    const n = /^[\d,]+$/.test(t) ? +t.replace(/,/g, '') : null;
    if (n != null) return n <= 100 ? `${n}<small>% 할인</small>` : `${n.toLocaleString('ko-KR')}<small>원 할인</small>`;
    const m = t.match(/^([\d,.]+(?:만|천)?)\s*(%|원)$/);
    if (!m) return esc(t);
    const num = /^\d{4,}$/.test(m[1]) ? (+m[1]).toLocaleString('ko-KR') : m[1];
    return `${num}<small>${m[2]} 할인</small>`;
  }
  const ARROW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/></svg>';

  function html(kind, photo) {
    const pc = kind === 'pc';
    const who = val('bnWho'), sub = val('bnSub'), date = val('bnDate'), go = val('bnGo') || '쿠폰 다운로드';
    const cps = [[val('bnOff1'), val('bnCond1')]];
    if (val('bnOff2')) cps.push([val('bnOff2'), val('bnCond2')]);
    const two = cps.length > 1;
    const cp = ([o, c]) => {
      const no = `<div class="bn-no" data-fit>${offHtml(o)}</div>`, cd = c ? `<div class="bn-cd">${br(c)}</div>` : '';
      return `<div class="bn-cp"><div class="bn-lb">공동구매 전용</div>${pc ? no + cd : `<div class="bn-rw">${no}${cd}</div>`}</div>`;
    };
    const s = sub ? `<div class="bn-sb" data-fit>${flat(sub)}</div>` : '', d = date ? `<div class="bn-dt">${esc(date)}</div>` : '';
    return `<div class="bn bn-${kind}" data-c="${color}">
      ${photo ? `<img class="bn-ph" src="${photo}" alt="">` : ''}
      <div class="bn-tx"><div class="bn-eb" data-fit>${who ? esc(who) + ' × ' : ''}놀이의발견 공동구매</div>
        <div class="bn-nm" data-name>${pc ? br(val('bnName')) : flat(val('bnName'))}</div>
        ${pc ? s + d : `<div class="bn-ln" data-fit>${d}${s.replace(' data-fit', '')}</div>`}</div>
      <div class="bn-tk${two ? ' two' : ''}"><div class="bn-cps">${cps.map(cp).join('')}</div>
        <div class="bn-go">${pc ? `<span>${esc(go)}</span>${ARROW}` : `${ARROW}<span>${esc(go).replace(/\s+/, '<br>')}</span>`}</div></div>
    </div>`;
  }

  // 사진형
  function photoHtml(kind, bg) {
    const line = (id, cls, inner) => (val(id) ? `<div class="${cls}" data-fit data-l="${{ bnEn: '영문 한 줄', bnName: '숙소명', bnHead: '큰 제목' }[id]}">${inner(val(id))}</div>` : '');
    // **강조** 가 있으면 그 부분, 없으면 첫 단어를 노랗게
    const head = (s) => (/\*\*.+?\*\*/.test(s) ? flat(s).replace(/\*\*(.+?)\*\*/g, '<em>$1</em>') : flat(s).replace(/^(\S+)(?=\s)/, '<em>$1</em>'));
    const who = val('bnWho'), badge = $('bnBadge').value.trim() || !who ? val('bnBadge') : `${who} × 놀이의발견`;
    const date = $('bnDateOn').checked ? val('bnDate') : '', lg = $('bnLogo').value;
    const ft = (badge ? `<span class="bp-bd">${esc(badge)}</span>` : '') + (date ? `<span class="bp-dt">${esc(date)}</span>` : '');
    return `<div class="bn bp bn-${kind}${kind === 'mo' && $('bnAlign').value === 'mid' ? ' mid' : ''}">
      <img class="bn-ph" src="${bg}" alt="">
      <div class="bn-tx">${lg === 'none' ? '' : `<img class="bp-lg${lg === 'pill' ? ' pill' : ''}" src="banner/${lg === 'pill' ? 'logo' : 'logo-dark'}.png" alt="">`}
        ${line('bnEn', 'bp-en', flat)}${line('bnName', 'bp-nm', flat)}${line('bnHead', 'bp-hd', head)}
        ${ft ? `<div class="bp-ft" data-fit data-l="알약 문구·기간">${ft}</div>` : ''}</div>
    </div>`;
  }

  // 칸보다 길면 글자를 줄인다. 끝까지 줄여도 넘치면 이름을 돌려줘서 화면에 알린다.
  function fit(root, kind) {
    const over = [];
    const shrink = (el, bad, min) => {
      let n = parseFloat(getComputedStyle(el).fontSize);
      while (bad() && n > min) { n -= 1; el.style.fontSize = n + 'px'; }
      return !bad();
    };
    const wide = (el) => { // 글자 실제 폭 vs 부모 안쪽 폭
      const p = el.closest('.bn-cp') || el.closest('.bn-tx'), cs = getComputedStyle(p);
      return () => {
        const r = document.createRange(); r.selectNodeContents(el);
        return r.getBoundingClientRect().width > p.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) + 0.5;
      };
    };
    if (isPhoto()) {
      root.querySelectorAll('[data-fit]').forEach((el) => {
        const els = el.classList.contains('bp-ft') ? [...el.children] : [el];
        if (!els.map((x) => x).every((x) => (els.length > 1 || x !== el ? shrink(x, wide(el), 17) : shrink(el, wide(el), 24)))) over.push(el.dataset.l);
      });
      return over;
    }
    const nm = root.querySelector('[data-name]');
    const lh = () => parseFloat(getComputedStyle(nm).lineHeight);
    const nmBad = kind === 'pc' ? () => nm.offsetHeight > lh() * 2.2 || wide(nm)() : wide(nm);
    // PC: 한 줄로 58px까지 줄여 보고, 안 되면 두 줄
    if (kind === 'pc') shrink(nm, () => nm.offsetHeight > lh() * 1.2 || wide(nm)(), 58);
    if (!shrink(nm, nmBad, 30)) over.push('숙소명');
    root.querySelectorAll('[data-fit]').forEach((el) => {
      if (el.classList.contains('bn-ln')) {
        const kids = [...el.children];
        let n = 26; while (wide(el)() && n > 19) { n -= 1; kids.forEach((k) => { k.style.fontSize = n + 'px'; }); }
        if (wide(el)()) over.push('한 줄 소개');
      } else if (!shrink(el, wide(el), 18)) over.push(el.classList.contains('bn-no') ? '할인' : el.classList.contains('bn-sb') ? '한 줄 소개' : '인플루언서 이름');
    });
    root.querySelectorAll('.bn-cp').forEach((c) => {
      const cd = c.querySelector('.bn-cd'); if (!cd) return;
      const box = c.getBoundingClientRect();
      const bad = () => {
        const ks = [...c.querySelectorAll('.bn-lb,.bn-no,.bn-cd')].map((k) => k.getBoundingClientRect()).filter((k) => k.height);
        return Math.min(...ks.map((k) => k.top)) < box.top + 8 || Math.max(...ks.map((k) => k.bottom)) > box.bottom - 8 || Math.max(...ks.map((k) => k.right)) > box.right - 6;
      };
      if (!shrink(cd, bad, 16)) over.push('쿠폰 조건');
    });
    return over;
  }

  const imgCache = new Map();
  function image(url) {
    if (!imgCache.has(url)) {
      const p = new Promise((ok, bad) => {
        const i = new Image(); i.crossOrigin = 'anonymous';
        i.onload = () => ok(i); i.onerror = () => bad(new Error('사진을 읽지 못했어요. 다른 사진을 골라 주세요.'));
        i.src = viaProxy(url);
      });
      p.catch(() => imgCache.delete(url));
      imgCache.set(url, p);
    }
    return imgCache.get(url);
  }
  // 사진 칸 크기에 맞춰 자르기 (x: 0 왼쪽 ~ 100 오른쪽, y: 0 위 ~ 100 아래)
  async function cut(url, w, h, x, y) {
    const i = await image(url), k = Math.max(w / i.naturalWidth, h / i.naturalHeight);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
    const dw = i.naturalWidth * k, dh = i.naturalHeight * k;
    g.drawImage(i, (w - dw) * (x / 100), (h - dh) * (y / 100), dw, dh);
    return { c, up: k };
  }
  // 글자 뒤에 깔 어두운 색: 사진 왼쪽(모바일은 위쪽) 평균색을 어둡게 → 사진과 자연스럽게 이어진다
  function shade(c, kind) {
    const s = document.createElement('canvas'); s.width = s.height = 8;
    const g = s.getContext('2d');
    if (kind === 'pc') g.drawImage(c, 0, 0, c.width * 0.35, c.height, 0, 0, 8, 8); else g.drawImage(c, 0, 0, c.width, c.height * 0.45, 0, 0, 8, 8);
    const d = g.getImageData(0, 0, 8, 8).data, a = [0, 0, 0];
    for (let i = 0; i < d.length; i += 4) for (let j = 0; j < 3; j++) a[j] += d[i + j] / 64;
    const lum = 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2], k = Math.min(1, 22 / Math.max(lum, 1));
    return a.map((v) => Math.round(v * k)).join(',');
  }
  async function backdrop(kind, url) {
    const [W, H] = SIZE[kind], pc = kind === 'pc', fade = pc && $('bnLay').value === 'fade';
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    if (!url) { g.fillStyle = '#12182B'; g.fillRect(0, 0, W, H); return { url: c.toDataURL(), up: 0 }; }
    const x0 = fade ? 760 : 0;
    const p = await cut(url, W - x0, H, +$(pc ? 'bnXPc' : 'bnXMo').value, +$(pc ? 'bnPosPc' : 'bnPosMo').value);
    const rgb = shade(p.c, kind), dim = +$('bnDim').value / 100;
    g.fillStyle = `rgb(${rgb})`; g.fillRect(0, 0, W, H);
    g.drawImage(p.c, x0, 0);
    // 부드럽게 사라지는 그라데이션 (경계선이 보이지 않게 S자 곡선)
    const veil = (ax, ay, bx, by, from, hold) => {
      const gr = g.createLinearGradient(ax, ay, bx, by);
      for (let i = 0; i <= 20; i++) { const t = i / 20, u = Math.max(0, (t - hold) / (1 - hold)); gr.addColorStop(t, `rgba(${rgb},${(from * (1 - u * u * (3 - 2 * u))).toFixed(3)})`); }
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
    };
    if (fade) veil(x0, 0, x0 + 300 + 300 * dim, 0, 1, 0.02);
    else if (pc) veil(0, 0, 1250, 0, Math.min(1, dim * 1.4), 0.3);
    else { veil(0, 0, 0, 400, Math.min(1, dim * 1.35), 0.3); veil(0, H, 0, H - 170, dim * 0.8, 0); }
    return { url: c.toDataURL('image/jpeg', 0.95), up: p.up };
  }
  let lib = null;
  const loadLib = () => window.htmlToImage ? Promise.resolve() : (lib = lib || new Promise((ok, bad) => {
    const s = document.createElement('script');
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/html-to-image/1.11.11/html-to-image.min.js';
    s.onload = ok; s.onerror = () => { lib = null; bad(new Error('이미지 변환 도구를 불러오지 못했어요.')); };
    document.head.append(s);
  }));

  async function make(kind) {
    const [W, H, pw, ph] = SIZE[kind];
    const src = photos[pick] && photos[pick].url, pc = kind === 'pc';
    let p = null;
    if (isPhoto()) p = await backdrop(kind, src);
    else if (src) { const r = await cut(src, pw, ph, +$(pc ? 'bnXPc' : 'bnXMo').value, +$(pc ? 'bnPosPc' : 'bnPosMo').value); p = { url: r.c.toDataURL('image/jpeg', 0.95), up: r.up }; }
    const host = document.createElement('div');
    host.innerHTML = isPhoto() ? photoHtml(kind, p.url) : html(kind, p && p.url);
    $('bnRender').append(host);
    try {
      const text = host.textContent;
      await Promise.all(['500', '600', '700', '800'].map((w) => document.fonts.load(`${w} 40px "Pretendard Variable"`, text))).catch(() => {});
      if (isPhoto()) await document.fonts.load('italic 500 36px "Cormorant Garamond"', 'Winter Stay').catch(() => {});
      await Promise.all([...host.querySelectorAll('img')].map((i) => i.decode().catch(() => {})));
      await document.fonts.ready;
      const over = fit(host, kind);
      const c = await htmlToImage.toCanvas(host.firstElementChild, { pixelRatio: 1, width: W, height: H, skipAutoScale: true });
      const blob = await new Promise((ok, bad) => c.toBlob((b) => (b ? ok(b) : bad(new Error('PNG 변환에 실패했어요.'))), 'image/png'));
      return { blob, over, up: p ? p.up : 0 };
    } finally { host.remove(); }
  }

  // 미리보기 = 실제로 저장될 PNG 그 자체
  let timer = null, job = Promise.resolve();
  function later() { if (!cur) return; seq++; busy(true); clearTimeout(timer); timer = setTimeout(draw, 350); }
  function busy(b) { ['bnDown', 'bnDownPc', 'bnDownMo'].forEach((id) => { $(id).disabled = b; }); }
  function draw() {
    clearTimeout(timer);
    const my = ++seq;
    busy(true);
    job = job.then(async () => {
      if (my !== seq) return;
      try {
        await loadLib();
        const r = { pc: await make('pc'), mo: await make('mo') };
        if (my !== seq) return;
        for (const k of ['pc', 'mo']) {
          if (out[k]) URL.revokeObjectURL(out[k].url);
          out[k] = { ...r[k], url: URL.createObjectURL(r[k].blob) };
          $(k === 'pc' ? 'bnImgPc' : 'bnImgMo').src = out[k].url;
        }
        $('bnEmpty').hidden = true; $('bnViews').hidden = false;
        const over = [...new Set([...r.pc.over, ...r.mo.over])], w = [];
        if (over.length) w.push(`${over.join('·')} 글자가 길어 넘칠 수 있어요. 줄여 주세요.`);
        if (Math.max(r.pc.up, r.mo.up) > 1.3) w.push('사진이 작아 흐리게 보일 수 있어요. 더 큰 사진을 고르거나 올려 주세요.');
        if (!isPhoto() && !val('bnOff1')) w.push('쿠폰 할인이 비어 있어 「할인 쿠폰」으로만 나와요.');
        msg('bnMsg2', w.join(' '), over.length > 0);
        busy(false);
      } catch (e) { if (my === seq) msg('bnMsg2', '배너를 만들지 못했어요: ' + ((e && e.message) || '이미지 변환 오류'), true); }
    });
  }

  function thumbs() {
    $('bnThumbs').innerHTML = photos.map((p, i) => `<div class="su-th"><button type="button" data-i="${i}" aria-pressed="${i === pick}" aria-label="사진 ${i + 1}"><img src="${esc(viaProxy(p.url))}" alt="" loading="lazy"><i>${esc(p.tag || i + 1)}</i></button></div>`).join('');
  }
  function colors() { document.querySelectorAll('#bnColors button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.c === color)); }

  // 입력은 이 브라우저에 PK별로 기억 (올린 사진은 기억하지 않음)
  const KEY = (pk) => 'nbdb-banner-' + pk;
  function remember() {
    if (!cur) return;
    const v = { color, photo: photos[pick] && !/^blob:/.test(photos[pick].url) ? photos[pick].url : '', dateOn: $('bnDateOn').checked };
    Object.keys(OPTS).forEach((f) => { v[f] = $(f).value; });
    FIELDS.forEach((f) => { v[f] = $(f).value; });
    try { localStorage.setItem(KEY(cur.pk), JSON.stringify(v)); } catch (e) {}
  }
  function apply(v) {
    FIELDS.forEach((f) => { $(f).value = (v && v[f]) || ''; });
    Object.keys(OPTS).forEach((f) => { $(f).value = (v && v[f]) || OPTS[f]; });
    $('bnDateOn').checked = !!(v && v.dateOn);
    which();
    color = (v && v.color) || 'green';
    pick = photos.findIndex((p) => v && p.url === v.photo);
    if (pick < 0) pick = Math.max(0, photos.findIndex((p) => p.url === cur.bestUrl));
    thumbs(); colors();
  }

  // 디자인에 맞는 입력칸만 보이기
  function which() { document.querySelectorAll('#sec-banner [data-d]').forEach((e) => { e.hidden = e.dataset.d !== $('bnDesign').value; }); }

  // 처음 고를 사진: 앞쪽 12장 중 크기가 충분한 첫 가로 사진 (세로 포스터·작은 사진은 넓은 배너에서 잘리고 흐려진다)
  async function bestPhoto(list) {
    const s = await Promise.all(list.slice(0, 12).map((p) => Promise.race([image(p.url), new Promise((ok) => setTimeout(ok, 8000))])
      .then((i) => (i ? { r: i.naturalWidth / i.naturalHeight, w: i.naturalWidth } : null), () => null)));
    const find = (w) => s.findIndex((x) => x && x.r >= 1.3 && x.w >= w);
    const k = find(1160) >= 0 ? find(1160) : find(900);
    return (list[Math.max(0, k)] || {}).url;
  }

  let loading = 0;
  async function load() {
    const pk = $('bnPk').value.trim(), my = ++loading;
    if (!/^\d+$/.test(pk)) return msg('bnMsg', 'PK 번호(숫자)를 입력하세요.', true);
    msg('bnMsg', '불러오는 중…'); $('bnLoad').disabled = true;
    try {
      const [d, promo, saved] = await Promise.all([
        json(`${API}/stay-detail?id=${pk}&days=1`), json(`${API}/promotions`).catch(() => null), json(`${API}/sogu?pk=${pk}`).catch(() => null)]);
      if (my !== loading) return;
      if (!d.ok) throw new Error(d.error || '숙소 정보를 불러오지 못했어요.');
      const g = gongguOf(promo && promo.items, pk);
      photos.forEach((p) => { if (/^blob:/.test(p.url)) URL.revokeObjectURL(p.url); });
      imgCache.clear();
      photos = [...(d.detail.images || []).map((url) => ({ url })),
        ...((saved && saved.photos) || []).map((p, i) => ({ url: typeof p === 'string' ? p : p.url, tag: '내' + (i + 1) })).filter((p) => p.url)];
      cur = null; // 사진을 고르는 동안 이전 숙소 입력이 섞이지 않게
      const bestUrl = await bestPhoto(photos);
      if (my !== loading) return;
      cur = { pk, bestUrl, auto: autoOf(d.detail, g) };
      $('bnName').placeholder = cur.auto.bnName; $('bnSub').placeholder = cur.auto.bnSub || '예: 강원 양양 · 실내수영장';
      $('bnDate').placeholder = cur.auto.bnDate || '예: 12.14(월) ~ 12.18(금)';
      $('bnEn').placeholder = cur.auto.bnEn;
      let v = null; try { v = JSON.parse(localStorage.getItem(KEY(pk))); } catch (e) {}
      apply(v);
      $('bnFields').hidden = false;
      const old = v && ['bnDate', 'bnOff1', 'bnCond1', 'bnOff2', 'bnCond2'].some((f) => v[f]);
      msg('bnMsg', `${cur.auto.bnName} · 사진 ${photos.length}장 · ` + (g ? `공구 일정 ${cur.auto.bnDate}` : !promo ? '공구 일정을 불러오지 못했어요. 기간은 직접 넣어 주세요.' : '등록된 공구 일정이 없어요. 기간은 직접 넣어 주세요.')
        + (old ? ' · 지난번에 쓴 쿠폰·기간을 그대로 넣었으니 이번에도 맞는지 확인해 주세요.' : ''));
      draw();
    } catch (e) { if (my === loading) msg('bnMsg', '불러오기 실패: ' + (e.message || e), true); }
    finally { if (my === loading) $('bnLoad').disabled = false; }
  }

  function save(k) {
    const a = document.createElement('a'); a.href = out[k].url; a.download = FILE[k];
    document.body.append(a); a.click(); a.remove();
  }
  const changed = () => { remember(); later(); };
  $('bnLoad').addEventListener('click', load);
  $('bnPk').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); load(); } });
  [...FIELDS, ...Object.keys(OPTS), 'bnDateOn'].forEach((f) => $(f).addEventListener('input', changed));
  $('bnDesign').addEventListener('input', which);
  $('bnColors').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { color = b.dataset.c; colors(); changed(); } });
  $('bnThumbs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { pick = +b.dataset.i; thumbs(); changed(); } });
  $('bnUpload').addEventListener('change', (e) => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f || !cur) return;
    photos.unshift({ url: URL.createObjectURL(f), tag: '올림' }); pick = 0; thumbs(); changed();
  });
  $('bnReset').addEventListener('click', () => { if (!cur) return; try { localStorage.removeItem(KEY(cur.pk)); } catch (e) {} apply(null); draw(); });
  $('bnDownPc').addEventListener('click', () => save('pc'));
  $('bnDownMo').addEventListener('click', () => save('mo'));
  $('bnDown').addEventListener('click', () => { save('pc'); setTimeout(() => save('mo'), 600); });
})();
