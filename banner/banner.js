// 스마트스토어 공동구매 쿠폰 배너 — 숙소 PK → PC 1920×400 · 모바일 750×600 PNG
// 숙소명·지역·시설·사진은 놀발 데이터, 기간은 프로모션 관리의 공구 일정. 쿠폰 할인은 데이터에 없으므로 직접 입력한 것만 쓴다(지어내지 않음).
(function () {
  const $ = (id) => document.getElementById(id);
  const API = Sogu.API;
  const SIZE = { pc: [1920, 400, 880, 400], mo: [750, 600, 750, 236] }; // 배너 폭·높이, 사진 폭·높이
  const FILE = { pc: '쿠폰다운로드_PC_1920x400.png', mo: '쿠폰다운로드_모바일_750x600.png' };
  const FIELDS = ['bnWho', 'bnName', 'bnSub', 'bnDate', 'bnOff1', 'bnCond1', 'bnOff2', 'bnCond2', 'bnGo'];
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
  function autoOf(d, promo) {
    const kids = ((d.facilitySections || []).find((s) => /아이/.test(s.title || '')) || { items: [] }).items;
    const fac = [...new Set([...kids, ...(d.facilities || [])])].filter((x) => !/와이파이|주차|화장실|비즈니스|연회|유아시설|편의점|세탁|흡연|엘리베이터|자판기|ATM/.test(x));
    return {
      bnName: String(d.name || '').replace(/^(\s*\[[^\]]*\])+\s*/, '').trim(),
      bnSub: [d.region, ...fac.slice(0, 2)].filter(Boolean).join(' · '),
      bnDate: promo ? `${Sogu.md(promo.start)} ~ ${Sogu.md(promo.end)}` : '',
      bnGo: '쿠폰 다운로드',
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
  // 사진 칸 크기에 맞춰 자르기 (y: 0 위 ~ 100 아래)
  async function crop(url, w, h, y) {
    const i = await image(url), k = Math.max(w / i.naturalWidth, h / i.naturalHeight);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
    const dw = i.naturalWidth * k, dh = i.naturalHeight * k;
    g.drawImage(i, (w - dw) / 2, (h - dh) * (y / 100), dw, dh);
    return { url: c.toDataURL('image/jpeg', 0.95), up: k };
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
    const p = photos[pick] ? await crop(photos[pick].url, pw, ph, +$(kind === 'pc' ? 'bnPosPc' : 'bnPosMo').value) : null;
    const host = document.createElement('div');
    host.innerHTML = html(kind, p && p.url);
    $('bnRender').append(host);
    try {
      const text = host.textContent;
      await Promise.all(['500', '600', '700', '800'].map((w) => document.fonts.load(`${w} 40px "Pretendard Variable"`, text))).catch(() => {});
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
        if (!val('bnOff1')) w.push('쿠폰 할인이 비어 있어 「할인 쿠폰」으로만 나와요.');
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
    const v = { color, photo: photos[pick] && !/^blob:/.test(photos[pick].url) ? photos[pick].url : '', pc: $('bnPosPc').value, mo: $('bnPosMo').value };
    FIELDS.forEach((f) => { v[f] = $(f).value; });
    try { localStorage.setItem(KEY(cur.pk), JSON.stringify(v)); } catch (e) {}
  }
  function apply(v) {
    FIELDS.forEach((f) => { $(f).value = (v && v[f]) || ''; });
    $('bnPosPc').value = (v && v.pc) || 50; $('bnPosMo').value = (v && v.mo) || 50;
    color = (v && v.color) || 'green';
    pick = Math.max(0, photos.findIndex((p) => v && p.url === v.photo));
    thumbs(); colors();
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
      cur = { pk, auto: autoOf(d.detail, g) };
      $('bnName').placeholder = cur.auto.bnName; $('bnSub').placeholder = cur.auto.bnSub || '예: 강원 양양 · 실내수영장';
      $('bnDate').placeholder = cur.auto.bnDate || '예: 12.14(월) ~ 12.18(금)';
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
  [...FIELDS, 'bnPosPc', 'bnPosMo'].forEach((f) => $(f).addEventListener('input', changed));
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
