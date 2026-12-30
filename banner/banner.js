// 공동구매 · 슈퍼놀딜 배너 (탭 2개, 사진형 기본 · 쿠폰형) — 숙소 PK → PC 1920×400 · 모바일 750×600 PNG
// 숙소명·지역·시설·사진은 놀발 데이터, 기간은 프로모션 관리의 공구·슈퍼놀딜 일정. 쿠폰 할인은 데이터에 없으므로 직접 입력한 것만 쓴다(지어내지 않음).
(function () {
  const $ = (id) => document.getElementById(id);
  const API = Sogu.API;
  const SIZE = { pc: [1920, 400], mo: [750, 600] };
  // 탭별로 다른 것: 제목·기간 일정·파일 이름·기억 칸 (디자인·색·사진 기능은 같다)
  const MODES = {
    gong: { n: '공동구매', plan: '공구', type: /공구/, head: '공동구매 특가', badge: '한정 수량 · 놀이의발견 단독', file: '쿠폰다운로드', key: 'nbdb-banner-' },
    nol: { n: '슈퍼놀딜', plan: '슈퍼놀딜', type: /^슈퍼놀딜$/, head: '슈퍼놀딜 특가', badge: '', file: '슈퍼놀딜', key: 'nbdb-banner-nol-' },
  };
  let mode = 'gong'; try { if (localStorage.getItem('nbdb-banner-mode') === 'nol') mode = 'nol'; } catch (e) {}
  const M = () => MODES[mode];
  const FILE = { pc: '_PC_1920x400.png', mo: '_모바일_750x600.png' };
  const FIELDS = ['bnWho', 'bnName', 'bnSub', 'bnDate', 'bnOff1', 'bnCond1', 'bnOff2', 'bnCond2', 'bnGo', 'bnEn', 'bnHead', 'bnBadge'];
  // 선택·슬라이더와 기본값
  const OPTS = { bnDesign: 'photo', bnStyle: 'veil', bnPal: 'cream', bnLogo: 'dark', bnLay: 'fade', bnAlign: 'left', bnDim: '60' };
  // 사진형 레이아웃·색 — 새 숙소마다 돌려 가며 시작해 배너가 매번 같아 보이지 않게 한다
  const STYLES = { veil: '사진 위 글자', split: '반반', frame: '액자', center: '가운데 정렬', card: '떠 있는 카드', arch: '아치 창', post: '엽서', ticket: '승차권', wave: '물결', circle: '둥근 창', film: '필름', shop: '가게 차양', diary: '다이어리' };
  const PANEL = ['split', 'frame', 'card', 'arch', 'post', 'ticket', 'wave', 'circle', 'film', 'shop', 'diary']; // 색 판을 쓰는 레이아웃
  const PALS = {
    cream: { n: '크림', bg: '#F5ECDD', ink: '#2A2118', en: '#A0703F', em: '#D2452B', bdbg: '#2A2118', bdink: '#fff', light: 1 },
    sky: { n: '하늘', bg: '#DDEBF6', ink: '#11304F', en: '#3F6E9A', em: '#1E5FD0', bdbg: '#1E5FD0', bdink: '#fff', light: 1 },
    blush: { n: '살구', bg: '#F8DED2', ink: '#3B1D14', en: '#B05A3C', em: '#C8372D', bdbg: '#C8372D', bdink: '#fff', light: 1 },
    forest: { n: '숲', bg: '#1E4636', ink: '#fff', en: '#E6D3A3', em: '#FFD466', bdbg: '#FFD466', bdink: '#1E4636' },
    navy: { n: '밤', bg: '#17233F', ink: '#fff', en: '#C7D2EE', em: '#FFC24D', bdbg: 'linear-gradient(90deg,#FF4F4F,#FF1468)', bdink: '#fff' },
    wine: { n: '와인', bg: '#470F1F', ink: '#FFF6EE', en: '#EBC7AE', em: '#FFC3A0', bdbg: '#FBE6D6', bdink: '#470F1F' },
    citrus: { n: '귤', bg: '#FFC95E', ink: '#38200A', en: '#874009', em: '#B92C06', bdbg: '#1F5137', bdink: '#fff', light: 1 },
    sea: { n: '겨울 바다', bg: '#093D48', ink: '#F3FBFA', en: '#A8DAD5', em: '#FFB48C', bdbg: '#FFB48C', bdink: '#093D48' },
    mint: { n: '민트', bg: '#CDEBDD', ink: '#12382C', en: '#2F7059', em: '#C2341F', bdbg: '#12382C', bdink: '#fff', light: 1 },
    lilac: { n: '라벤더', bg: '#E4DCF5', ink: '#2A1D4A', en: '#6B52A3', em: '#5B2FC0', bdbg: '#5B2FC0', bdink: '#fff', light: 1 },
  };
  const ST = Object.keys(STYLES), PK_ = Object.keys(PALS);
  const style = () => $('bnStyle').value, pal = () => PALS[$('bnPal').value] || PALS.cream;
  const usesPal = () => PANEL.includes(style());
  function nextCombo() { // 지난번 다음 조합 (레이아웃×색을 고르게 돈다)
    let n = 0; try { n = +localStorage.getItem('nbdb-banner-rot') || 0; localStorage.setItem('nbdb-banner-rot', n + 1); } catch (e) {}
    return { bnStyle: ST[n % ST.length], bnPal: PK_[(n * 2 + Math.floor(n / ST.length)) % PK_.length] };
  }
  const CV = { pc: 'bnImgPc', mo: 'bnImgMo' }, ZM = { pc: 'bnZoomPc', mo: 'bnZoomMo' };
  const isPhoto = () => $('bnDesign').value === 'photo';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const br = (s) => esc(s).replace(/\s+\/\s+/g, '<br>');
  const flat = (s) => esc(String(s).replace(/\s+\/\s+/g, ' '));
  const msg = (id, t, err) => { $(id).className = 'su-msg' + (err ? ' err' : ''); $(id).textContent = t; };
  document.body.append($('bnRender')); // 탭이 숨겨져 있어도 크기를 잴 수 있게

  let cur = null, photos = [], pick = 0, color = 'green', seq = 0;
  let img = null, layer = { pc: null, mo: null }; // 지금 사진, 글자층(투명 배경)
  let sides = [], sideAt = 0; // 필름: 옆 사진 두 장, 몇 번째 사진부터 쓸지
  let enAt = 0; // 영문 한 줄: 몇 번째 문구인지
  function nextEn() { let n = 0; try { n = +localStorage.getItem('nbdb-banner-en') || 0; localStorage.setItem('nbdb-banner-en', n + 1); } catch (e) {} return n; }
  function setEn(n) { const l = cur.auto.ens; enAt = n % l.length; cur.auto.bnEn = l[enAt]; $('bnEn').placeholder = cur.auto.bnEn; }
  let view = { pc: null, mo: null }; // 사진 위치 { z: 확대 %, fx·fy: 기준점에 놓인 사진 속 위치(0~1) }, null = 처음 위치

  const viaProxy = (u) => (/^(data|blob):/.test(u) || /^https:\/\/cdn\.nolbal\.com\//.test(u) || u.startsWith(API + '/sogu?') ? u : `${API}/img?url=${encodeURIComponent(u)}`);
  const json = (u) => fetch(u).then((r) => r.json());

  // 오늘 진행 중이거나 가장 가까운 일정 (한 일정에 PK가 여러 개 적힌 경우 포함)
  // 슈퍼놀딜은 PK가 안 적힌 일정이 많아, PK 칸이 빈 일정은 시설명이 똑같을 때만 쓴다
  const same = (x) => String(x || '').replace(/^(\s*\[[^\]]*\])+/, '').replace(/\s+/g, '');
  function planOf(items, pk, name) {
    const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
    const l = (items || []).filter((x) => M().type.test(x.type || '') && x.start && x.end >= today && !/불가|취소/.test(x.confirm || '')).sort((a, b) => a.start.localeCompare(b.start));
    return l.find((x) => String(x.pk || '').split(/\D+/).includes(pk))
      || (mode === 'nol' && same(name) && l.find((x) => !/\d/.test(x.pk || '') && same(x.facility) === same(name))) || null;
  }
  // 영문 한 줄: 지역 + 계절 문구 여러 개를 돌려 쓴다 (숙소 영문명은 데이터에 없어서 지어내지 않는다)
  const EN = { 서울: 'Seoul', 부산: 'Busan', 대구: 'Daegu', 인천: 'Incheon', 광주광역: 'Gwangju', 대전: 'Daejeon', 울산: 'Ulsan', 세종: 'Sejong', 제주: 'Jeju', 서귀포: 'Seogwipo',
    춘천: 'Chuncheon', 원주: 'Wonju', 강릉: 'Gangneung', 동해: 'Donghae', 태백: 'Taebaek', 속초: 'Sokcho', 삼척: 'Samcheok', 홍천: 'Hongcheon', 횡성: 'Hoengseong', 영월: 'Yeongwol', 평창: 'Pyeongchang', 정선: 'Jeongseon', 고성: 'Goseong', 양양: 'Yangyang', 인제: 'Inje', 철원: 'Cheorwon',
    제천: 'Jecheon', 단양: 'Danyang', 충주: 'Chungju', 청주: 'Cheongju', 보은: 'Boeun', 천안: 'Cheonan', 아산: 'Asan', 공주: 'Gongju', 보령: 'Boryeong', 태안: 'Taean', 부여: 'Buyeo', 예산: 'Yesan', 서산: 'Seosan', 당진: 'Dangjin',
    여수: 'Yeosu', 순천: 'Suncheon', 목포: 'Mokpo', 담양: 'Damyang', 진도: 'Jindo', 완도: 'Wando', 해남: 'Haenam', 구례: 'Gurye', 전주: 'Jeonju', 군산: 'Gunsan', 부안: 'Buan', 무주: 'Muju', 남원: 'Namwon',
    경주: 'Gyeongju', 포항: 'Pohang', 문경: 'Mungyeong', 안동: 'Andong', 울진: 'Uljin', 영덕: 'Yeongdeok', 청송: 'Cheongsong', 김천: 'Gimcheon', 거제: 'Geoje', 통영: 'Tongyeong', 남해: 'Namhae', 창원: 'Changwon', 김해: 'Gimhae', 진주: 'Jinju', 하동: 'Hadong', 사천: 'Sacheon', 거창: 'Geochang', 산청: 'Sancheong', 합천: 'Hapcheon', 창녕: 'Changnyeong',
    가평: 'Gapyeong', 양평: 'Yangpyeong', 포천: 'Pocheon', 파주: 'Paju', 고양: 'Goyang', 용인: 'Yongin', 이천: 'Icheon', 여주: 'Yeoju', 화성: 'Hwaseong', 수원: 'Suwon', 안산: 'Ansan', 시흥: 'Siheung', 평택: 'Pyeongtaek', 강화: 'Ganghwa' };
  const PROV = { 강원: 'Gangwon', 경기: 'Gyeonggi', 충북: 'Chungbuk', 충남: 'Chungnam', 전북: 'Jeonbuk', 전남: 'Jeonnam', 경북: 'Gyeongbuk', 경남: 'Gyeongnam', 광주: 'Gwangju' };
  function ensOf(region, start) {
    const w = String(region || '').split(/\s+/).filter(Boolean);
    // 부산·서울 같은 광역시는 시 이름, 도는 시군 이름
    const place = EN[w[0]] || EN[(w[1] || '').replace(/(시|군)$/, '')] || EN[w[1]] || PROV[w[0]];
    const m = +(start || new Date(Date.now() + 9 * 3600e3).toISOString()).slice(5, 7);
    const s = m >= 3 && m <= 5 ? 'Spring' : m >= 6 && m <= 8 ? 'Summer' : m >= 9 && m <= 11 ? 'Autumn' : 'Winter';
    const mood = { Spring: 'Soft Spring Days', Summer: 'Long Summer Days', Autumn: 'Golden Autumn Days', Winter: 'Cozy Winter Days' }[s];
    // 시설·혜택을 말하지 않는 분위기 문구만 (숙소마다 사실인지 알 수 없어서)
    return place
      ? [`${mood} in ${place}`, `Meet Me in ${place}`, `A Little Getaway to ${place}`, `Hello, ${place}`, `${s} Escape to ${place}`, `Stay a While in ${place}`, `Postcards from ${place}`, `Slow Days in ${place}`, `Your ${s} in ${place}`, `Off to ${place}`, `One Fine Day in ${place}`, `${s} Stay in ${place}`]
      : [mood, 'A Little Getaway', `${s} Escape`, 'Stay a While', 'Slow Days, Good Nights', 'One Fine Day', `Hello, ${s}`, `${s} Stay`];
  }
  function autoOf(d, promo) {
    const kids = ((d.facilitySections || []).find((s) => /아이/.test(s.title || '')) || { items: [] }).items;
    const fac = [...new Set([...kids, ...(d.facilities || [])])].filter((x) => !/와이파이|주차|화장실|비즈니스|연회|유아시설|편의점|세탁|흡연|엘리베이터|자판기|ATM/.test(x));
    return {
      bnName: String(d.name || '').replace(/^(\s*\[[^\]]*\])+\s*/, '').trim(),
      bnSub: [d.region, ...fac.slice(0, 2)].filter(Boolean).join(' · '),
      bnDate: promo ? `${Sogu.md(promo.start)} ~ ${Sogu.md(promo.end)}` : '',
      bnGo: '쿠폰 다운로드',
      ens: ensOf(d.region, promo && promo.start), bnHead: M().head, bnBadge: M().badge,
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

  function html(kind) {
    const pc = kind === 'pc';
    const who = val('bnWho'), sub = val('bnSub'), date = val('bnDate'), go = val('bnGo') || '쿠폰 다운로드';
    const cps = [[val('bnOff1'), val('bnCond1')]];
    if (val('bnOff2')) cps.push([val('bnOff2'), val('bnCond2')]);
    const two = cps.length > 1;
    const cp = ([o, c]) => {
      const no = `<div class="bn-no" data-fit>${offHtml(o)}</div>`, cd = c ? `<div class="bn-cd">${br(c)}</div>` : '';
      return `<div class="bn-cp"><div class="bn-lb">${M().n} 전용</div>${pc ? no + cd : `<div class="bn-rw">${no}${cd}</div>`}</div>`;
    };
    const s = sub ? `<div class="bn-sb" data-fit>${flat(sub)}</div>` : '', d = date ? `<div class="bn-dt">${esc(date)}</div>` : '';
    return `<div class="bn bn-${kind}" data-c="${color}">
      <div class="bn-tx"><div class="bn-eb" data-fit>${who ? esc(who) + ' × ' : ''}놀이의발견 ${M().n}</div>
        <div class="bn-nm" data-name>${pc ? br(val('bnName')) : flat(val('bnName'))}</div>
        ${pc ? s + d : `<div class="bn-ln" data-fit>${d}${s.replace(' data-fit', '')}</div>`}</div>
      <div class="bn-tk${two ? ' two' : ''}"><div class="bn-cps">${cps.map(cp).join('')}</div>
        <div class="bn-go">${pc ? `<span>${esc(go)}</span>${ARROW}` : `${ARROW}<span>${esc(go).replace(/\s+/, '<br>')}</span>`}</div></div>
    </div>`;
  }

  // 사진형
  function photoHtml(kind) {
    const line = (id, cls, inner) => (val(id) ? `<div class="${cls}" data-fit data-l="${{ bnEn: '영문 한 줄', bnName: '숙소명', bnHead: '큰 제목' }[id]}">${inner(val(id))}</div>` : '');
    // **강조** 가 있으면 그 부분, 없으면 첫 단어를 노랗게
    const head = (s) => (/\*\*.+?\*\*/.test(s) ? flat(s).replace(/\*\*(.+?)\*\*/g, '<em>$1</em>') : flat(s).replace(/^(\S+)(?=\s)/, '<em>$1</em>'));
    const who = val('bnWho'), badge = $('bnBadge').value.trim() || !who ? val('bnBadge') : `${who} × 놀이의발견`;
    const date = $('bnDateOn').checked ? val('bnDate') : '', lg = $('bnLogo').value, st = style(), P = pal();
    const ft = (badge ? `<span class="bp-bd">${esc(badge)}</span>` : '') + (date ? `<span class="bp-dt">${esc(date)}</span>` : '');
    const vars = usesPal() ? ` style="--ink:${P.ink};--en:${P.en};--em:${P.em};--bdbg:${P.bdbg};--bdink:${P.bdink}"` : '';
    const logo = lg === 'pill' || (usesPal() && P.light) ? 'logo' : 'logo-dark';
    return `<div class="bn bp st-${st}${usesPal() ? ' flat' : ''} bn-${kind}${kind === 'mo' && st === 'veil' && $('bnAlign').value === 'mid' ? ' mid' : ''}"${vars}>
      <div class="bn-tx">${lg === 'none' ? '' : `<img class="bp-lg${lg === 'pill' ? ' pill' : ''}" src="banner/${logo}.png" alt="">`}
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
  // ── 사진 자리 ──
  // 사진형: PC는 오른쪽·위·아래, 모바일은 좌·우·아래가 항상 사진으로 차 있고, 글자가 있는 쪽(PC 왼쪽·모바일 위)만 비어도 된다(배경색으로 스며듦).
  // 쿠폰형: 사진 칸을 항상 꽉 채운다.
  function place(kind, v) {
    const [W, H] = SIZE[kind], pc = kind === 'pc', ph = isPhoto(), iw = img.naturalWidth, ih = img.naturalHeight;
    const veil = ph && style() === 'veil';
    const box = !ph ? (pc ? [1040, 0, 880, 400] : [0, 0, 750, 236]) : veil ? (pc && $('bnLay').value === 'fade' ? [760, 0, 1160, 400] : [0, 0, W, H])
      : ({ split: pc ? [820, 0, 1100, 400] : [0, 0, 750, 280], frame: pc ? [960, 40, 620, 320] : [40, 32, 670, 250], arch: pc ? [942, 32, 658, 368] : [40, 26, 670, 264], post: pc ? [356, 58, 556, 284] : [54, 46, 500, 214], ticket: pc ? [936, 34, 520, 332] : [28, 24, 694, 232],
        wave: pc ? [820, 0, 1100, 400] : [0, 0, 750, 300], circle: pc ? [1010, 0, 580, 400] : [115, 0, 520, 284], film: pc ? [924, 92, 340, 216] : [244, 62, 262, 184],
        shop: pc ? [960, 84, 620, 292] : [40, 74, 670, 204], diary: pc ? [980, 52, 560, 296] : [110, 42, 530, 222] }[style()] || [0, 0, W, H]);
    const base = Math.max(box[2] / iw, box[3] / ih); // 100% = 칸을 꽉 채우는 크기
    const least = !veil ? base : pc ? H / ih : W / iw;
    const min = Math.ceil((least / base) * 100 - 1e-6);
    const z = Math.min(300, Math.max(min, v ? v.z : 100)), k = Math.max(least, (base * z) / 100), dw = iw * k, dh = ih * k;
    const ax = box[0] + box[2] / 2, ay = box[1] + box[3] / 2; // 확대·축소 기준점 = 칸 가운데
    let x = ax - (v ? v.fx : 0.5) * dw, y = ay - (v ? v.fy : 0.5) * dh;
    const lim = (n, a, b) => Math.min(Math.max(a, b), Math.max(Math.min(a, b), n));
    const r = box[0] + box[2] - dw, b = box[1] + box[3] - dh;
    x = lim(x, r, veil && pc ? Math.max(1100, r) : box[0]);
    y = lim(y, b, veil && !pc ? Math.max(260, b) : box[1]);
    return { x, y, dw, dh, k, z, min, box, v: { z, fx: (ax - x) / dw, fy: (ay - y) / dh } };
  }

  // 글자 뒤에 깔 어두운 색: 사진의 글자 쪽(PC 왼쪽·모바일 위쪽) 평균색을 어둡게 → 사진과 자연스럽게 이어진다
  const tiny = document.createElement('canvas'); tiny.width = tiny.height = 8;
  function shade(kind, p) {
    const [W, H] = SIZE[kind], pc = kind === 'pc', g = tiny.getContext('2d', { willReadFrequently: true });
    const x0 = Math.max(0, p.x), y0 = Math.max(0, p.y), x1 = pc ? x0 + (W - x0) * 0.35 : W, y1 = pc ? H : y0 + (H - y0) * 0.45;
    g.drawImage(img, (x0 - p.x) / p.k, (y0 - p.y) / p.k, (x1 - x0) / p.k, (y1 - y0) / p.k, 0, 0, 8, 8);
    const d = g.getImageData(0, 0, 8, 8).data, a = [0, 0, 0];
    for (let i = 0; i < d.length; i += 4) for (let j = 0; j < 3; j++) a[j] += d[i + j] / 64;
    const lum = 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2], k = Math.min(1, 22 / Math.max(lum, 1));
    return a.map((n) => Math.round(n * k)).join(',');
  }

  // 배경 + 사진 + 글자층을 화면의 캔버스에 그린다. 이 캔버스가 그대로 PNG 로 저장된다.
  function paint(kind) {
    const L = layer[kind]; if (!L) return;
    const [W, H] = SIZE[kind], pc = kind === 'pc', g = $(CV[kind]).getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.fillStyle = isPhoto() ? '#12182B' : L.bg; g.fillRect(0, 0, W, H);
    if (img) {
      const p = place(kind, view[kind]);
      if (view[kind]) view[kind] = p.v;
      const s = $(ZM[kind]); s.min = p.min; s.value = p.z; s.nextElementSibling.textContent = Math.round(p.z) + '%';
      if (isPhoto() && style() !== 'veil') paintStyle(g, kind, p);
      else if (isPhoto()) {
        const rgb = shade(kind, p), dim = +$('bnDim').value / 100;
        g.fillStyle = `rgb(${rgb})`; g.fillRect(0, 0, W, H);
        g.drawImage(img, p.x, p.y, p.dw, p.dh);
        // 부드럽게 사라지는 그라데이션 (경계선이 보이지 않게 S자 곡선)
        const veil = (ax, ay, bx, by, from, hold) => {
          const gr = g.createLinearGradient(ax, ay, bx, by);
          for (let i = 0; i <= 20; i++) { const t = i / 20, u = Math.max(0, (t - hold) / (1 - hold)); gr.addColorStop(t, `rgba(${rgb},${(from * (1 - u * u * (3 - 2 * u))).toFixed(3)})`); }
          g.fillStyle = gr; g.fillRect(0, 0, W, H);
        };
        const soft = (gap, full) => Math.min(full, gap); // 빈 폭이 좁으면 스며드는 폭도 좁게
        if (pc) {
          const gap = Math.max(0, p.x);
          if (gap > 0.5) veil(gap, 0, gap + soft(gap, Math.min(300 + 300 * dim, (W - gap) * 0.6)), 0, 1, 0.02);
          const t = Math.min(1, dim * 1.4) * Math.max(0, 1 - gap / 760);
          if (t) veil(0, 0, 1250, 0, t, 0.3);
        } else {
          const gap = Math.max(0, p.y);
          if (gap > 0.5) veil(0, gap, 0, gap + soft(gap, 120 + 120 * dim), 1, 0.02);
          veil(0, 0, 0, 400, Math.min(1, dim * 1.35), 0.3); veil(0, H, 0, H - 170, dim * 0.8, 0);
        }
      } else {
        g.save(); g.beginPath(); g.rect(...p.box); g.clip(); g.drawImage(img, p.x, p.y, p.dw, p.dh); g.restore();
      }
      L.up = p.k;
    } else { L.up = 0; if (usesPal() && isPhoto()) { g.fillStyle = pal().bg; g.fillRect(0, 0, W, H); } }
    g.drawImage(L.c, 0, 0, W, H);
  }
  // 사진 위 글자 외의 레이아웃: 색 판·사진 카드·가운데 테두리·아치 창·엽서·승차권·물결·둥근 창·필름·차양·다이어리·떠 있는 카드
  function paintStyle(g, kind, p) {
    const [W, H] = SIZE[kind], pc = kind === 'pc', P = pal(), dim = +$('bnDim').value / 100, st = style();
    const photo = (clip) => { g.save(); g.beginPath(); clip(); g.clip(); g.drawImage(img, p.x, p.y, p.dw, p.dh); g.restore(); };
    const shadow = (fn) => { g.save(); g.shadowColor = 'rgba(0,0,0,.22)'; g.shadowBlur = 30; g.shadowOffsetY = 10; fn(); g.restore(); };
    if (st === 'split') {
      g.fillStyle = P.bg; g.fillRect(0, 0, W, H);
      photo(() => { if (pc) { g.moveTo(900, 0); g.lineTo(W, 0); g.lineTo(W, H); g.lineTo(820, H); } else { g.moveTo(0, 0); g.lineTo(W, 0); g.lineTo(W, 250); g.lineTo(0, 280); } g.closePath(); });
    } else if (st === 'frame') {
      g.fillStyle = P.bg; g.fillRect(0, 0, W, H);
      const [x, y, w, h] = p.box, r = 24;
      g.fillStyle = P.em; g.globalAlpha = 0.9; g.beginPath(); g.roundRect(x + 16, y + 16, w, h, r); g.fill(); g.globalAlpha = 1;
      shadow(() => { g.fillStyle = P.bg; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); });
      photo(() => g.roundRect(x, y, w, h, r));
    } else if (st === 'center') {
      g.drawImage(img, p.x, p.y, p.dw, p.dh);
      g.fillStyle = `rgba(10,14,24,${(0.22 + 0.45 * dim).toFixed(3)})`; g.fillRect(0, 0, W, H);
      const v = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.2, W / 2, H / 2, Math.max(W, H) * 0.6);
      v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, `rgba(0,0,0,${(0.2 + 0.3 * dim).toFixed(3)})`); g.fillStyle = v; g.fillRect(0, 0, W, H);
      g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 2;
      pc ? g.strokeRect(330, 30, 1260, 340) : g.strokeRect(24, 24, W - 48, H - 48);
    } else if (st === 'arch') { // 사진 한 장이 아치 창 세 칸 너머로 이어져 보인다 (가운데 창이 조금 높다)
      g.fillStyle = P.bg; g.fillRect(0, 0, W, H);
      const [x, y, w, h] = p.box, gap = 14, aw = (w - gap * 2) / 3, low = pc ? 34 : 22;
      photo(() => [low, 0, low].forEach((d, i) => g.roundRect(x + i * (aw + gap), y + d, aw, h - d, [aw / 2, aw / 2, 0, 0])));
    } else if (st === 'post') { // 항공우편 엽서: 위아래 빗금 띠 + 기울어진 우표 사진 + 소인 (PC는 글자가 오른쪽)
      g.fillStyle = P.bg; g.fillRect(0, 0, W, H);
      const t = pc ? 14 : 12, step = 44;
      [0, H - t].forEach((y) => { for (let i = 0, x = -step; x < W + step; x += step, i++) {
        g.fillStyle = i % 2 ? P.en : P.em; g.beginPath(); g.moveTo(x + t, y); g.lineTo(x + t + 26, y); g.lineTo(x + 26, y + t); g.lineTo(x, y + t); g.closePath(); g.fill();
      } });
      const [x, y, w, h] = p.box, m = 16, X = x - m, Y = y - m, w2 = w + m * 2, h2 = h + m * 2;
      g.save(); g.translate(x + w / 2, y + h / 2); g.rotate(-Math.PI / 60); g.translate(-(x + w / 2), -(y + h / 2));
      // 우표 톱니: 네 변을 따라 안쪽으로 반원을 파낸다
      const side = (ax, ay, dx, dy, len, a) => { const n = Math.round(len / 21), s = len / n; for (let i = 0; i < n; i++) { const c = (i + 0.5) * s; g.arc(ax + dx * c, ay + dy * c, 6, a, a + Math.PI, true); } };
      shadow(() => {
        g.fillStyle = '#fff'; g.beginPath(); g.moveTo(X, Y);
        side(X, Y, 1, 0, w2, Math.PI); g.lineTo(X + w2, Y); side(X + w2, Y, 0, 1, h2, -Math.PI / 2); g.lineTo(X + w2, Y + h2);
        side(X + w2, Y + h2, -1, 0, w2, 0); g.lineTo(X, Y + h2); side(X, Y + h2, 0, -1, h2, Math.PI / 2); g.closePath(); g.fill();
      });
      photo(() => g.rect(x, y, w, h));
      g.restore();
      // 소인: 겹동그라미 + 물결 (글자는 넣지 않는다)
      const [cx, cy, r] = pc ? [1500, 88, 44] : [652, 150, 50];
      g.save(); g.globalAlpha = 0.55; g.strokeStyle = P.en; g.lineWidth = 3;
      [r, r - 9].forEach((q) => { g.beginPath(); g.arc(cx, cy, q, 0, Math.PI * 2); g.stroke(); });
      for (let k = -2; k <= 2; k++) { g.beginPath(); for (let q = cx + Math.sqrt(r * r - k * k * 196) + 5, a = q; q <= (pc ? 1720 : W); q += 4) { const yy = cy + k * 14 + Math.sin((q - cx) / 11) * 4; q === a ? g.moveTo(q, yy) : g.lineTo(q, yy); } g.stroke(); }
      g.restore();
    } else if (st === 'ticket') { // 이어진 승차권: 강조색 바탕 + 절취선·바코드 (앞뒤 장이 가장자리에 살짝 보인다)
      g.fillStyle = P.em; g.fillRect(0, 0, W, H);
      const [x, y, w, h] = pc ? [320, 34, 1280, 332] : [28, 24, 694, 552], c = pc ? 1480 : 276, r = 18, q = pc ? 17 : 15; // c = 절취선 자리, q = 홈 반지름
      const shape = () => { // 모서리는 둥글고 절취선 양 끝이 반원으로 파인 표 한 장
        g.beginPath(); g.moveTo(x + r, y);
        if (pc) { g.lineTo(c - q, y); g.arc(c, y, q, Math.PI, 0, true); }
        g.arcTo(x + w, y, x + w, y + h, r);
        if (!pc) { g.lineTo(x + w, c - q); g.arc(x + w, c, q, -Math.PI / 2, Math.PI / 2, true); }
        g.arcTo(x + w, y + h, x, y + h, r);
        if (pc) { g.lineTo(c + q, y + h); g.arc(c, y + h, q, 0, Math.PI, true); }
        g.arcTo(x, y + h, x, y, r);
        if (!pc) { g.lineTo(x, c + q); g.arc(x, c, q, Math.PI / 2, -Math.PI / 2, true); }
        g.arcTo(x, y, x + w, y, r); g.closePath(); g.fill();
      };
      g.fillStyle = '#fff';
      [-1, 1].forEach((d) => { g.save(); g.globalAlpha = 0.34; g.translate(pc ? d * (w + 16) : 0, pc ? 0 : d * (h + 12)); shape(); g.restore(); });
      g.fillStyle = P.bg; shadow(shape);
      photo(() => (pc ? g.rect(...p.box) : g.roundRect(...p.box, [r, r, 0, 0])));
      g.save(); g.strokeStyle = P.en; g.globalAlpha = 0.8; g.lineWidth = 3; g.setLineDash([9, 9]); g.beginPath();
      if (pc) { g.moveTo(c, y + q + 10); g.lineTo(c, y + h - q - 8); } else { g.moveTo(x + q + 10, c); g.lineTo(x + w - q - 8, c); }
      g.stroke(); g.restore();
      // 바코드 무늬 (장식용, 읽히는 값 없음)
      const [bx, by, bw, bh] = pc ? [1512, 72, 56, 256] : [640, 312, 48, 228], bars = [3, 2, 1, 2, 4, 2, 1, 1, 2, 3, 1, 2, 3, 1, 1, 2, 4, 1, 2, 2, 1, 3, 2, 1, 3, 2, 1, 1, 4, 2, 2, 1, 1, 2, 3], u = bh / bars.reduce((a, b) => a + b);
      g.fillStyle = P.ink;
      bars.reduce((t, n, i) => { if (i % 2 === 0) g.fillRect(bx, by + t * u, bw, n * u); return t + n; }, 0);
    } else if (st === 'wave') { // 물결 세 겹이 사진 위로 밀려온 모양
      g.fillStyle = P.bg; g.fillRect(0, 0, W, H);
      photo(() => g.rect(...p.box));
      const edge = (off, ph) => { // PC 는 세로 물결(왼쪽이 색 판), 모바일은 가로 물결(아래가 색 판)
        g.beginPath();
        if (pc) { g.moveTo(0, 0); for (let y = 0; y <= H; y += 4) g.lineTo(868 + off + Math.sin(y / 62 + ph) * 26, y); g.lineTo(0, H); }
        else { g.moveTo(0, H); for (let x = 0; x <= W; x += 5) g.lineTo(x, 270 - off + Math.sin(x / 92 + ph) * 14); g.lineTo(W, H); }
        g.closePath(); g.fill();
      };
      const u = pc ? 1 : 0.62;
      g.globalAlpha = 0.45; g.fillStyle = P.en; edge(64 * u, 1.5);
      g.globalAlpha = 0.9; g.fillStyle = P.em; edge(30 * u, 0.7);
      g.globalAlpha = 1; g.fillStyle = P.bg; edge(0, 0);
    } else if (st === 'circle') { // 큰 동그라미 사진 + 둘레로 퍼지는 고리 (모바일은 위에서 내려온 반원)
      g.fillStyle = P.bg; g.fillRect(0, 0, W, H);
      const [cx, cy, r] = pc ? [1300, 200, 262] : [375, 20, 250];
      g.save(); g.beginPath(); g.rect(0, 0, W, pc ? H : 292); g.clip(); // 모바일은 고리가 글자 위로 지나가지 않게
      g.strokeStyle = P.en; g.lineWidth = 2;
      [0, 1, 2, 3, 4, 5].forEach((i) => { g.globalAlpha = 0.5 - i * 0.075; g.beginPath(); g.arc(cx, cy, r + 46 + i * (pc ? 52 : 34), pc ? -Math.PI / 2 : 0, pc ? Math.PI / 2 : Math.PI); g.stroke(); });
      g.restore(); g.fillStyle = P.em; g.beginPath(); g.arc(cx, cy, r + 14, 0, Math.PI * 2); g.fill();
      photo(() => g.arc(cx, cy, r, 0, Math.PI * 2));
      const dot = (x, y, q, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, q, 0, Math.PI * 2); g.fill(); };
      if (pc) { dot(1616, 92, 20, P.em); dot(1672, 262, 11, P.en); } else { dot(668, 150, 17, P.em); dot(86, 196, 10, P.en); }
    } else if (st === 'film') { // 필름 한 줄에 사진 세 장 (고른 사진 + 옆 사진 두 장)
      g.fillStyle = P.bg; g.fillRect(0, 0, W, H);
      const [x, y, w, h] = p.box, gap = 12, top = y - 42, hh = h + 84, x0 = pc ? x - 20 : 0;
      shadow(() => { g.fillStyle = '#17181C'; g.beginPath(); g.roundRect(x0, top, W - x0 + 30, hh, pc ? [8, 0, 0, 8] : 0); g.fill(); });
      g.fillStyle = P.bg;
      for (let i = x0 + 14; i < W; i += 34) [top + 12, top + hh - 28].forEach((q) => { g.beginPath(); g.roundRect(i, q, 18, 16, 4); g.fill(); });
      photo(() => g.roundRect(x, y, w, h, 4));
      (pc ? [x + w + gap, x + (w + gap) * 2] : [x - w - gap, x + w + gap]).forEach((X, i) => {
        const s = sides[i] || img, k = Math.max(w / s.naturalWidth, h / s.naturalHeight), dw = s.naturalWidth * k, dh = s.naturalHeight * k;
        g.save(); g.beginPath(); g.roundRect(X, y, w, h, 4); g.clip(); g.drawImage(s, X + (w - dw) / 2, y + (h - dh) / 2, dw, dh); g.restore();
      });
    } else if (st === 'shop') { // 줄무늬 차양 아래 진열창
      g.fillStyle = P.bg; g.fillRect(0, 0, W, H);
      const [x, y, w, h] = p.box, s = pc ? 60 : 50, t = pc ? 30 : 28; // s = 줄 하나 폭, t = 곧은 부분 높이
      shadow(() => { g.fillStyle = '#fff'; g.beginPath(); g.roundRect(x - 10, y - 10, w + 20, h + 20, 8); g.fill(); });
      photo(() => g.rect(x, y, w, h));
      g.fillStyle = P.ink; g.beginPath(); g.roundRect(x - 26, y + h + 6, w + 52, 12, 4); g.fill();
      g.save(); g.shadowColor = 'rgba(0,0,0,.25)'; g.shadowBlur = 12; g.shadowOffsetY = 5;
      for (let i = 0; i * s < W; i++) { g.fillStyle = i % 2 ? '#fff' : P.em; g.beginPath(); g.moveTo(i * s, 0); g.lineTo((i + 1) * s, 0); g.lineTo((i + 1) * s, t); g.arc((i + 0.5) * s, t, s / 2, 0, Math.PI); g.closePath(); g.fill(); }
      g.restore();
    } else if (st === 'diary') { // 모눈 다이어리에 마스킹테이프로 붙인 사진
      g.fillStyle = P.bg; g.fillRect(0, 0, W, H);
      g.save(); g.strokeStyle = P.en; g.globalAlpha = 0.2; g.lineWidth = 1; g.beginPath();
      for (let i = 20.5; i < W; i += 32) { g.moveTo(i, 0); g.lineTo(i, H); }
      for (let i = 20.5; i < H; i += 32) { g.moveTo(0, i); g.lineTo(W, i); }
      g.stroke(); g.restore();
      const [x, y, w, h] = p.box, m = 12;
      g.save(); g.translate(x + w / 2, y + h / 2); g.rotate(Math.PI / 72); g.translate(-(x + w / 2), -(y + h / 2));
      shadow(() => { g.fillStyle = '#fff'; g.fillRect(x - m, y - m, w + m * 2, h + m * 2); });
      photo(() => g.rect(x, y, w, h));
      const tape = (tx, ty, a) => { // 반투명 줄무늬 테이프
        const L = pc ? 132 : 108, T = 32;
        g.save(); g.translate(tx, ty); g.rotate(a); g.globalAlpha = 0.86; g.fillStyle = P.em; g.fillRect(-L / 2, -T / 2, L, T);
        g.beginPath(); g.rect(-L / 2, -T / 2, L, T); g.clip(); g.globalAlpha = 0.3; g.strokeStyle = '#fff'; g.lineWidth = 6;
        for (let i = -L; i < L; i += 18) { g.beginPath(); g.moveTo(i, T); g.lineTo(i + T * 2, -T); g.stroke(); }
        g.restore();
      };
      tape(x + 6, y + 4, -0.7); tape(x + w - 6, y + 4, 0.7);
      g.restore();
    } else { // card
      g.drawImage(img, p.x, p.y, p.dw, p.dh);
      if (dim) { g.fillStyle = `rgba(0,0,0,${(0.25 * dim).toFixed(3)})`; g.fillRect(0, 0, W, H); }
      const c = pc ? [320, 44, 660, 312] : [28, 278, 694, 294];
      shadow(() => { g.fillStyle = P.bg; g.globalAlpha = 0.96; g.beginPath(); g.roundRect(...c, 22); g.fill(); });
      g.fillStyle = P.em; g.beginPath(); g.roundRect(c[0], c[1] + 30, 8, c[3] - 60, 4); g.fill();
    }
  }
  function notes() {
    const over = [...new Set([...layer.pc.over, ...layer.mo.over])], w = [];
    if (over.length) w.push(`${over.join('·')} 글자가 길어 넘칠 수 있어요. 줄여 주세요.`);
    const blur = ['pc', 'mo'].filter((k) => layer[k].up > 1.3).map((k) => (k === 'pc' ? 'PC' : '모바일'));
    if (blur.length) w.push(`${blur.join('·')} 배너는 사진을 원본보다 크게 늘려 흐리게 보일 수 있어요. 축소하거나 더 큰 사진을 써 주세요.`);
    if (!isPhoto() && !val('bnOff1')) w.push('쿠폰 할인이 비어 있어 「할인 쿠폰」으로만 나와요.');
    msg('bnMsg2', w.join(' '), over.length > 0);
  }
  let lib = null;
  const loadLib = () => window.htmlToImage ? Promise.resolve() : (lib = lib || new Promise((ok, bad) => {
    const s = document.createElement('script');
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/html-to-image/1.11.11/html-to-image.min.js';
    s.onload = ok; s.onerror = () => { lib = null; bad(new Error('이미지 변환 도구를 불러오지 못했어요.')); };
    document.head.append(s);
  }));

  // 글꼴: 배너에 실제로 쓰인 글자가 든 조각만 그림에 넣는다. (맡겨 두면 바꿀 때마다 한글 글꼴 전체를 다시 넣어 몇 초씩 걸린다)
  const FONTS = /Pretendard Variable|Cormorant Garamond/, fontData = new Map();
  let faces = null;
  function fontFaces() {
    if (faces) return faces;
    const l = [];
    for (const sheet of document.styleSheets) {
      let rules; try { rules = sheet.cssRules; } catch (e) { continue; } // 다른 사이트 글꼴 파일은 못 읽을 수 있다
      for (const x of rules) {
        if (!(x instanceof CSSFontFaceRule) || !FONTS.test(x.style.getPropertyValue('font-family'))) continue;
        const u = (x.style.getPropertyValue('src').match(/url\(["']?([^"')]+)["']?\)/) || [])[1]; if (!u) continue;
        const range = (x.style.getPropertyValue('unicode-range') || 'U+0-10FFFF').split(',').map((t) => {
          const m = t.trim().replace(/^U\+/i, ''), [a, z] = m.includes('?') ? [m.replace(/\?/g, '0'), m.replace(/\?/g, 'F')] : m.split('-');
          return [parseInt(a, 16), parseInt(z || a, 16)];
        });
        l.push({ css: x.cssText, src: x.style.getPropertyValue('src'), family: x.style.getPropertyValue('font-family'), url: new URL(u, sheet.href || location.href).href, range });
      }
    }
    return (faces = l);
  }
  function fontFile(url) {
    if (!fontData.has(url)) {
      const p = fetch(url).then((r) => { if (!r.ok) throw new Error(); return r.blob(); }).then((b) => new Promise((ok, bad) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = bad; f.readAsDataURL(b); }));
      p.catch(() => fontData.delete(url)); fontData.set(url, p);
    }
    return fontData.get(url);
  }
  async function fontCss(text) {
    const codes = [...new Set(text + ' ')].map((c) => c.codePointAt(0)), all = fontFaces();
    if (!all.some((f) => /Pretendard/.test(f.family))) return undefined; // 못 찾으면 예전 방식(전체 넣기)
    try {
      return (await Promise.all(all.filter((f) => codes.some((c) => f.range.some(([a, z]) => c >= a && c <= z)))
        .map(async (f) => f.css.replace(/src:[^;]+;/, `src: url("${await fontFile(f.url)}") format("woff2");`)))).join('\n');
    } catch (e) { return undefined; }
  }

  // 글자층: 배경을 투명하게 해서 따로 만든다 → 사진을 끌 때는 다시 안 만들어도 된다
  const made = new Map();
  async function make(kind) {
    const [W, H] = SIZE[kind], src = isPhoto() ? photoHtml(kind) : html(kind), key = kind + src;
    if (made.has(key)) return made.get(key); // 글자가 그대로면(사진·어둡기만 바꾼 경우) 다시 만들지 않는다
    const host = document.createElement('div');
    host.innerHTML = src;
    $('bnRender').append(host);
    try {
      const text = host.textContent;
      await Promise.all(['500', '600', '700', '800'].map((w) => document.fonts.load(`${w} 40px "Pretendard Variable"`, text))).catch(() => {});
      if (isPhoto()) await document.fonts.load('italic 500 36px "Cormorant Garamond"', 'Winter Stay').catch(() => {});
      await Promise.all([...host.querySelectorAll('img')].map((i) => i.decode().catch(() => {})));
      await document.fonts.ready;
      const over = fit(host, kind), el = host.firstElementChild, bg = getComputedStyle(el).backgroundColor;
      el.style.background = 'transparent';
      const c = await htmlToImage.toCanvas(el, { pixelRatio: 1, width: W, height: H, skipAutoScale: true, fontEmbedCSS: await fontCss(text) });
      const out = { c, over, bg, up: 0 };
      if (made.size >= 40) made.delete(made.keys().next().value);
      made.set(key, out);
      return out;
    } finally { host.remove(); }
  }

  // 필름의 옆 사진: 고른 사진 다음부터 크기가 충분한 가로 사진 두 장. 모자라면 고른 사진으로 채운다
  async function sidePhotos() {
    if (!isPhoto() || style() !== 'film' || photos.length < 2) return [];
    const near = Array.from({ length: Math.min(photos.length - 1, 12) }, (_, i) => photos[(pick + 1 + i) % photos.length]);
    const got = (await Promise.all(near.map((p) => Promise.race([image(p.url), new Promise((ok) => setTimeout(ok, 8000))]).catch(() => null))))
      .filter((i) => i && i.naturalWidth >= 500 && i.naturalWidth / i.naturalHeight >= 1.15);
    return got.length ? [0, 1].map((i) => got[(sideAt * 2 + i) % got.length]) : [];
  }

  let timer = null, job = Promise.resolve();
  function later(wait) { if (!cur) return; seq++; busy(true); clearTimeout(timer); timer = setTimeout(draw, wait); }
  function busy(b) { ['bnDown', 'bnDownPc', 'bnDownMo'].forEach((id) => { $(id).disabled = b; }); }
  function draw() {
    clearTimeout(timer);
    const my = ++seq;
    busy(true);
    job = job.then(async () => {
      if (my !== seq) return;
      try {
        await loadLib();
        const src = photos[pick] && photos[pick].url;
        const [i, pc, mo, sd] = await Promise.all([src ? image(src) : null, make('pc'), make('mo'), sidePhotos()]), r = { pc, mo };
        if (my !== seq) return;
        img = i; layer = r; sides = sd;
        paint('pc'); paint('mo'); notes();
        $('bnEmpty').hidden = true; $('bnViews').hidden = false;
        busy(false);
      } catch (e) { if (my === seq) msg('bnMsg2', '배너를 만들지 못했어요: ' + ((e && e.message) || '이미지 변환 오류'), true); }
    });
  }

  function thumbs() {
    $('bnThumbs').innerHTML = photos.map((p, i) => `<div class="su-th"><button type="button" data-i="${i}" aria-pressed="${i === pick}" aria-label="사진 ${i + 1}"><img src="${esc(viaProxy(p.url))}" alt="" loading="lazy" decoding="async"><i>${esc(p.tag || i + 1)}</i></button></div>`).join('');
  }
  function colors() { document.querySelectorAll('#bnColors button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.c === color)); }

  // 입력은 이 브라우저에 PK별로 기억 (올린 사진은 기억하지 않음)
  const KEY = (pk) => M().key + pk;
  function remember() {
    if (!cur) return;
    const v = { color, photo: photos[pick] && !/^blob:/.test(photos[pick].url) ? photos[pick].url : '', dateOn: $('bnDateOn').checked, view, sideAt, enAt };
    Object.keys(OPTS).forEach((f) => { v[f] = $(f).value; });
    FIELDS.forEach((f) => { v[f] = $(f).value; });
    try { localStorage.setItem(KEY(cur.pk), JSON.stringify(v)); } catch (e) {}
  }
  function apply(v) {
    FIELDS.forEach((f) => { $(f).value = (v && v[f]) || ''; });
    const combo = v && v.bnStyle ? null : nextCombo(); // 처음(또는 예전에 저장한) 숙소는 지난번과 다른 조합으로
    Object.keys(OPTS).forEach((f) => { $(f).value = (v && v[f]) || (combo && combo[f]) || OPTS[f]; });
    $('bnDateOn').checked = mode === 'gong' || !v || !!v.dateOn; // 공동구매는 항상 기간을 넣은 채로 연다(12/30 요청, 전에 뺐던 숙소도). 슈퍼놀딜은 뺀 것을 기억
    which();
    color = (v && v.color) || 'green'; sideAt = (v && v.sideAt) || 0;
    setEn(v && v.enAt >= 0 ? v.enAt : nextEn()); // 새 숙소는 지난번과 다른 문구로
    pick = photos.findIndex((p) => v && p.url === v.photo);
    if (pick < 0) pick = Math.max(0, photos.findIndex((p) => p.url === cur.bestUrl));
    // 올린 사진에 맞춰 둔 위치는 다른 사진에 쓰지 않는다
    view = v && v.view && v.photo && photos[pick] && photos[pick].url === v.photo ? v.view : { pc: null, mo: null };
    thumbs(); colors();
  }

  // 디자인에 맞는 입력칸만 보이기
  function which() {
    document.querySelectorAll('#sec-banner [data-d]').forEach((e) => { e.hidden = e.dataset.d !== $('bnDesign').value; });
    document.querySelectorAll('#sec-banner [data-m]').forEach((e) => { e.hidden = e.dataset.m !== mode; });
    document.querySelectorAll('#sec-banner [data-st]').forEach((e) => { e.hidden = !e.dataset.st.split(' ').includes(style()); });
  }

  // 처음 고를 사진: 앞쪽 12장 중 크기가 충분한 첫 가로 사진 (세로 포스터·작은 사진은 넓은 배너에서 잘리고 흐려진다)
  async function bestPhoto(list) {
    const wait = list.slice(0, 12).map((p) => Promise.race([image(p.url), new Promise((ok) => setTimeout(ok, 8000))])
      .then((i) => (i ? { r: i.naturalWidth / i.naturalHeight, w: i.naturalWidth } : null), () => null));
    const s = [];
    for (const w of wait) { const x = await w; s.push(x); if (x && x.r >= 1.3 && x.w >= 1160) break; } // 앞에서부터 보다가 맞는 사진이 나오면 뒤 사진은 기다리지 않는다
    const find = (w) => s.findIndex((x) => x && x.r >= 1.3 && x.w >= w);
    const k = find(1160) >= 0 ? find(1160) : find(900);
    return (list[Math.max(0, k)] || {}).url;
  }

  // 불러온 숙소를 지금 탭의 자동 문구·일정·지난 입력으로 채운다
  function fill() {
    const { pk, detail, promo } = cur, g = planOf(promo && promo.items, pk, detail.name), n = M().plan;
    cur.auto = autoOf(detail, g);
    $('bnName').placeholder = cur.auto.bnName; $('bnSub').placeholder = cur.auto.bnSub || '예: 강원 양양 · 실내수영장';
    $('bnDate').placeholder = cur.auto.bnDate || '예: 12.14(월) ~ 12.18(금)';
    let v = null; try { v = JSON.parse(localStorage.getItem(KEY(pk))); } catch (e) {}
    apply(v);
    const old = v && ['bnDate', 'bnOff1', 'bnCond1', 'bnOff2', 'bnCond2'].some((f) => v[f]);
    msg('bnMsg', `${cur.auto.bnName} · 사진 ${photos.length}장 · ` + (g ? `${n} 일정 ${cur.auto.bnDate}` : !promo ? `${n} 일정을 불러오지 못했어요. 기간은 직접 넣어 주세요.` : `등록된 ${n} 일정이 없어요. 기간은 직접 넣어 주세요.`)
      + (old ? ' · 지난번에 쓴 쿠폰·기간을 그대로 넣었으니 이번에도 맞는지 확인해 주세요.' : ''));
  }
  // 탭 (공동구매 · 슈퍼놀딜)
  function showMode() {
    document.querySelectorAll('#bnMode button').forEach((b) => { const on = b.dataset.mode === mode; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on); });
    $('bnHead').placeholder = M().head; $('bnBadge').placeholder = M().badge || '비워 두면 안 들어가요';
    which();
  }
  function setMode(m) {
    if (m === mode) return;
    remember(); mode = m; // 지금 탭에 넣은 것은 그 탭에 남긴다
    try { localStorage.setItem('nbdb-banner-mode', m); } catch (e) {}
    showMode();
    if (cur) { fill(); later(0); }
  }

  let loading = 0;
  async function load() {
    const pk = $('bnPk').value.trim(), my = ++loading;
    if (!/^\d+$/.test(pk)) return msg('bnMsg', 'PK 번호(숫자)를 입력하세요.', true);
    msg('bnMsg', '불러오는 중…'); $('bnLoad').disabled = true;
    loadLib().catch(() => {}); // 숙소 정보를 받는 동안 미리
    try {
      const [d, promo, saved] = await Promise.all([
        json(`${API}/stay-detail?id=${pk}&days=1`), json(`${API}/promotions`).catch(() => null), json(`${API}/sogu?pk=${pk}`).catch(() => null)]);
      if (my !== loading) return;
      if (!d.ok) throw new Error(d.error || '숙소 정보를 불러오지 못했어요.');
      photos.forEach((p) => { if (/^blob:/.test(p.url)) URL.revokeObjectURL(p.url); });
      imgCache.clear();
      photos = [...(d.detail.images || []).map((url) => ({ url })),
        ...((saved && saved.photos) || []).map((p, i) => ({ url: typeof p === 'string' ? p : p.url, tag: '내' + (i + 1) })).filter((p) => p.url)];
      cur = null; // 사진을 고르는 동안 이전 숙소 입력이 섞이지 않게
      const bestUrl = await bestPhoto(photos);
      if (my !== loading) return;
      cur = { pk, bestUrl, detail: d.detail, promo };
      fill();
      $('bnFields').hidden = false;
      draw();
    } catch (e) { if (my === loading) msg('bnMsg', '불러오기 실패: ' + (e.message || e), true); }
    finally { if (my === loading) $('bnLoad').disabled = false; }
  }

  async function save(k) {
    const blob = await new Promise((ok) => $(CV[k]).toBlob(ok, 'image/png'));
    if (!blob) return msg('bnMsg2', 'PNG 저장에 실패했어요. 다시 눌러 주세요.', true);
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = M().file + FILE[k];
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 20000);
  }

  // ── 사진 끌기·확대 ── (busy 중 = 사진·글자를 새로 만드는 중에는 받지 않는다)
  const ready = (k) => img && layer[k] && !$('bnDown').disabled;
  let frame = 0, rest = null;
  function moved(k, v) {
    view[k] = v; view[k] = place(k, v).v;
    if (!frame) frame = requestAnimationFrame(() => { frame = 0; paint('pc'); paint('mo'); });
    clearTimeout(rest); rest = setTimeout(() => { if (ready(k)) { remember(); notes(); } }, 250);
  }
  const shift = (k, dx, dy) => { const p = place(k, view[k]); moved(k, { z: p.z, fx: p.v.fx - dx / p.dw, fy: p.v.fy - dy / p.dh }); };
  const zoom = (k, z) => { const p = place(k, view[k]); moved(k, { ...p.v, z }); };
  ['pc', 'mo'].forEach((k) => {
    const c = $(CV[k]); let from = null;
    c.addEventListener('pointerdown', (e) => {
      if (!ready(k) || e.button) return;
      const p = place(k, view[k]);
      from = { x: e.clientX, y: e.clientY, p, s: SIZE[k][0] / c.getBoundingClientRect().width };
      c.setPointerCapture(e.pointerId); c.classList.add('grab');
    });
    c.addEventListener('pointermove', (e) => {
      if (!from || !ready(k)) return;
      const { p, s } = from;
      moved(k, { z: p.z, fx: p.v.fx - ((e.clientX - from.x) * s) / p.dw, fy: p.v.fy - ((e.clientY - from.y) * s) / p.dh });
    });
    const end = () => { from = null; c.classList.remove('grab'); };
    c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end);
    c.addEventListener('keydown', (e) => {
      const d = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[e.key];
      if (d && ready(k)) { e.preventDefault(); shift(k, ...d); }
    });
    $(ZM[k]).addEventListener('input', (e) => { if (ready(k)) zoom(k, +e.target.value); });
    c.closest('.bn-view').addEventListener('click', (e) => {
      const b = e.target.closest('[data-z]'); if (!b || !ready(k)) return;
      if (b.dataset.z === '0') { view[k] = null; paint(k); remember(); notes(); } else zoom(k, place(k, view[k]).z + +b.dataset.z);
    });
  });
  const home = () => { view = { pc: null, mo: null }; };
  // 글자를 치는 동안은 잠깐 기다렸다 한 번에, 고르기·버튼은 바로
  const changed = (e) => { remember(); later(e && e.target && e.target.matches('input[type=text]') ? 250 : 0); };
  $('bnMode').addEventListener('click', (e) => { const b = e.target.closest('[data-mode]'); if (b) setMode(b.dataset.mode); });
  showMode();
  $('bnLoad').addEventListener('click', load);
  $('bnPk').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); load(); } });
  // 디자인·PC 사진 배치가 바뀌면 사진 칸이 달라지므로 위치를 처음으로
  $('bnDesign').addEventListener('input', home);
  $('bnStyle').addEventListener('input', () => { home(); which(); });
  $('bnShuffle').addEventListener('click', () => {
    if (!cur) return;
    let s, c; do { s = ST[Math.floor(Math.random() * ST.length)]; c = PK_[Math.floor(Math.random() * PK_.length)]; } while (s === style() && (c === $('bnPal').value || !PANEL.includes(s)));
    $('bnStyle').value = s; $('bnPal').value = c; setEn(enAt + 1); home(); which(); changed();
    msg('bnMsg2', `${STYLES[s]}${PANEL.includes(s) ? ' · ' + PALS[c].n : ''} 스타일로 바꿨어요.`);
  });
  $('bnEnNext').addEventListener('click', () => { if (!cur) return; $('bnEn').value = ''; setEn(enAt + 1); changed(); });
  $('bnSide').addEventListener('click', () => { if (!cur) return; sideAt++; changed(); });
  $('bnLay').addEventListener('input', () => { view.pc = null; });
  [...FIELDS, ...Object.keys(OPTS), 'bnDateOn'].forEach((f) => $(f).addEventListener('input', changed));
  $('bnDesign').addEventListener('input', which);
  $('bnColors').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { color = b.dataset.c; colors(); changed(); } });
  $('bnThumbs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { pick = +b.dataset.i; home(); thumbs(); changed(); } });
  $('bnUpload').addEventListener('change', (e) => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f || !cur) return;
    photos.unshift({ url: URL.createObjectURL(f), tag: '올림' }); pick = 0; home(); thumbs(); changed();
  });
  $('bnReset').addEventListener('click', () => { if (!cur) return; try { localStorage.removeItem(KEY(cur.pk)); } catch (e) {} apply(null); draw(); });
  $('bnDownPc').addEventListener('click', () => save('pc'));
  $('bnDownMo').addEventListener('click', () => save('mo'));
  $('bnDown').addEventListener('click', () => { save('pc'); setTimeout(() => save('mo'), 600); });
})();
