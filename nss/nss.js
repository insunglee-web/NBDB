// 22 네스스 가격비교: 놀이의발견 선정 숙소 10곳 × 지정 스마트스토어 8곳.
// 네이버는 자동 조회하지 않는다. 사람이 조사해 적은 엑셀을 이 브라우저 안에서만 읽어 기준대로 판정한다.
// 적히지 않은 값은 추측하지 않는다: 미조사 / 판매처 확인 필요 / 광고 여부 확인 필요 / 확인 불가.
(() => {
  const STORES = [['종이비행기투어', 'airjonge'], ['쿠폰샵', '9432'], ['이참조은레저', '15889163'], ['아이러브레저', '15880239'],
    ['스테이원', 'stay1cokr'], ['한투어', 'hantour'], ['가자고투어', 'gajagotour'], ['호텔스토리', 'hotelstory']];
  const STAYS = [['한화리조트 설악 쏘라노', '강원 속초'], ['소노펠리체 델피노', '강원 고성'], ['엘시티 레지던스 와이컬렉션', '부산 해운대'],
    ['호텔 포레 더 스파', '부산 동구'], ['스플라스 리솜', '충남 예산'], ['여수 라테라스 호텔&리조트', '전남 여수'], ['한화리조트 산정호수 안시', '경기 포천'],
    ['아인티오 키즈펜션', '경기 남양주'], ['리쳄블리조트앤드호텔 바이홀핀', '제주'], ['홈즈스테이 명동', '서울 중구']];
  const NONE = '지정 스토어 내 비교상품 없음';
  const CONDS = [['room', '객실명'], ['pack', '패키지 구성'], ['pax', '투숙 인원'], ['period', '투숙 가능 기간'], ['dow', '요일 조건'], ['date', '조회 투숙일']];
  const PRICES = [['list', '정상판매가'], ['sale', '판매가'], ['coupon', '쿠폰가']];
  const COLS = { // 엑셀 열 이름 (뒤쪽은 예전 양식 이름)
    stay: ['숙소명'], store: ['스토어명', '경쟁 스토어명'], result: ['조사 결과'], seller: ['확인한 판매자명'], name: ['상품명', '경쟁 상품명'],
    cmpUrl: ['가격비교 URL'], url: ['스토어 상품 URL', '상품 URL'], room: ['객실명'], pack: ['패키지 구성', '패키지명·구성'], pax: ['투숙 인원', '기준 인원'],
    period: ['투숙 가능 기간'], dow: ['요일 조건'], date: ['조회 투숙일'], list: ['정상판매가'], sale: ['판매가', '기본 판매가'], coupon: ['쿠폰가', '쿠폰·할인 적용가'],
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
      const sellerOk = norm(c.seller) === norm(st[0]) && slugOf(c.url) === st[1];
      if (!sellerOk) need.push('판매처 확인 필요');
      if (!/^(일반|일반 상품|o)$/i.test(c.ad)) need.push('광고 여부 확인 필요');
      const pairs = own.filter((o) => sameStay(o.stay, c.stay) && o.room).map((o) => ({ o, r: conds(o, c) }))
        .sort((a, b) => RANK[a.r.verdict] - RANK[b.r.verdict] || a.r.diffs.length - b.r.diffs.length || a.r.unknown.length - b.r.unknown.length);
      if (pairs.length) Object.assign(out, pairs[0].r, { own: pairs[0].o });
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
  const core = { STORES, STAYS, NONE, readRows, conds, judge, slugOf, price };
  if (typeof module !== 'undefined' && module.exports) { module.exports = core; return; }

  // ---------- 화면 ----------
  const $ = (id) => document.getElementById(id), KEY = 'nbdb-nss';
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const won = (n) => (n ? n.toLocaleString('ko-KR') + '원' : '<span class="nss-na">확인 불가</span>');
  const link = (u, t) => (/^https:\/\/([a-z0-9-]+\.)*naver\.com\//i.test(u || '') ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${t}</a>` : `<span class="nss-na">${t} 주소 없음</span>`);
  const say = (t, bad) => { $('nssMsg').textContent = t; $('nssMsg').className = 'su-msg' + (bad ? ' err' : ''); };
  let data = { own: [], comp: [], file: '', when: '' }, pick = '', res = [];
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && Array.isArray(s.own) && Array.isArray(s.comp)) data = s; } catch (e) {}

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
      return b.ok ? [b.verdict, { '동일 조건': 'same', '유사 조건': 'near', '비교 불가': 'no' }[b.verdict], items.length] : ['확인 필요', 'need', items.length];
    }
    if (live.some((r) => r.state === NONE)) return ['상품 없음', 'none', 0];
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
    res = judge(data.own, data.comp);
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
    $('nssInfo').textContent = (data.file ? `${data.file} · ${data.when} 올림` : '아직 올린 조사 파일이 없어 모두 「미조사」예요.') + (ex.length ? ` · 제외 ${ex.length}개 (${[...new Set(ex.map((r) => r.why))].join(', ')})` : '');
    $('nssOut').disabled = $('nssClear').disabled = !data.file;
    detail(L);
  }
  function detail(L) {
    if (!L.some((s) => s.n === pick)) pick = L[0].n;
    const own = data.own.filter((o) => sameStay(o.stay, pick)), rows = res.filter((r) => sameStay(r.stay, pick));
    const q = encodeURIComponent(pick);
    const cond = (o) => CONDS.map(([k, l]) => `<div><span>${l}</span>${o[k] ? esc(o[k]) : '<i class="nss-na">확인 불가</i>'}</div>`).join('');
    const prices = (o) => PRICES.map(([k]) => `<td class="r">${won(o[k])}${k === 'coupon' && o.couponNote ? `<small>${esc(o.couponNote)}</small>` : ''}</td>`).join('');
    const mine = own.length ? own.map((o) => `<tr class="mine"><td><b>놀이의발견</b></td><td>${esc(o.name) || '<span class="nss-na">상품명 미입력</span>'}<small>${link(o.url, '상품')}</small></td><td class="nss-c">${cond(o)}</td>${prices(o)}<td>기준 상품</td><td>–</td><td>${esc(o.at) || '<span class="nss-na">미입력</span>'}</td></tr>`).join('')
      : '<tr class="mine"><td><b>놀이의발견</b></td><td colspan="8"><span class="nss-na">놀발 상품 정보가 아직 없어요</span></td></tr>';
    const comp = STORES.map(([n]) => {
      const rs = rows.filter((r) => r.storeName === n && r.verdict);
      if (!rs.length) { const t = cell(rows.filter((r) => r.storeName === n)), none = rows.find((r) => r.storeName === n && r.state === NONE);
        return `<tr><td>${n}</td><td colspan="7"><span class="nss-na">${t[1] === 'todo' ? '미조사' : none ? NONE : '광고 상품만 있어 비교에서 제외'}</span></td><td>${none ? esc(none.at) : '–'}</td></tr>`; }
      return rs.map((r) => `<tr><td>${n}<small>${r.ok ? '판매처·일반 상품 확인됨' : `<b class="nss-need">${esc(r.state)}</b>`}</small></td><td>${esc(r.name) || '<span class="nss-na">상품명 미입력</span>'}<small>${link(r.cmpUrl, '가격비교')} · ${link(r.url, '스토어 상품')}</small></td><td class="nss-c">${cond(r)}</td>${prices(r)}
        <td><span class="nss-b ${{ '동일 조건': 'same', '유사 조건': 'near', '비교 불가': 'no' }[r.verdict]}">${r.verdict}</span>${r.manual ? '<small>직접 판정</small>' : ''}${r.verdict === '동일 조건' ? '' : `<small>${r.diffs.map(esc).join('<br>')}${r.unknown.length ? `${r.diffs.length ? '<br>' : ''}확인 불가: ${r.unknown.join(', ')}` : ''}</small>`}${r.memo ? `<small>메모: ${esc(r.memo)}</small>` : ''}</td>
        <td>${winText(r)}</td><td>${esc(r.at) || '<b class="nss-need">조사일시 미입력</b>'}</td></tr>`).join('');
    }).join('');
    $('nssDetail').innerHTML = `<div class="nss-h"><h3>${esc(pick)}</h3><a class="btn" href="https://search.shopping.naver.com/search/all?query=${q}" target="_blank" rel="noopener noreferrer">네이버 가격비교에서 찾기</a></div>
      <div class="nss-sc"><table class="nss-t"><thead><tr><th>판매처</th><th>상품</th><th>조건</th><th class="r">정상판매가</th><th class="r">판매가</th><th class="r">쿠폰가</th><th>조건 판정 · 다른 점</th><th>가격 우위</th><th>조사일시</th></tr></thead><tbody>${mine}${comp}</tbody></table></div>`;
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
      data = { own: own.map(trim).filter((o) => o.name || o.url || o.room || o.sale || o.list || o.coupon), comp: comp.map(trim), file: f.name, when: new Date().toLocaleString('ko-KR', { dateStyle: 'short', timeStyle: 'short' }) };
      let kept = true; try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { kept = false; }
      render();
      say(`놀발 상품 ${data.own.length}개, 경쟁 상품 ${res.filter((r) => r.verdict).length}개를 읽었어요.` + (kept ? '' : ' 브라우저에 저장하지 못해 새로고침하면 사라져요.'));
    } catch (e) { say(e.message || '파일을 읽지 못했어요.', true); }
  }
  async function out() {
    try {
      await loadXlsx();
      const sheet = res.map((r) => ({ 숙소명: r.stay, 스토어명: r.storeName, 상태: r.state + (r.why ? ` (${r.why})` : ''), 확인한판매자명: r.seller, 상품명: r.name, 객실명: r.room, 패키지구성: r.pack, 투숙인원: r.pax, 투숙가능기간: r.period, 요일조건: r.dow, 조회투숙일: r.date,
        정상판매가: r.list ?? '', 판매가: r.sale ?? '', 쿠폰가: r.coupon ?? '', 쿠폰조건: r.couponNote, 광고여부: r.ad, 조건판정: r.verdict, 다른점: [...r.diffs, r.unknown.length ? '확인 불가: ' + r.unknown.join(', ') : ''].filter(Boolean).join(' / '),
        놀발객실: r.own ? r.own.room : '', 놀발정상판매가: (r.own && r.own.list) ?? '', 놀발판매가: (r.own && r.own.sale) ?? '', 놀발쿠폰가: (r.own && r.own.coupon) ?? '',
        가격우위: (r.win || []).map((w) => `${w.label} ${w.gap ? `놀발 ${Math.abs(w.gap).toLocaleString('ko-KR')}원 ${w.gap < 0 ? '저렴' : '비쌈'}` : '같음'}`).join(' / '), 가격비교URL: r.cmpUrl, 스토어상품URL: r.url, 조사일시: r.at, 메모: r.memo }));
      const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sheet), '비교 결과');
      const d = new Date(), p = (n) => String(n).padStart(2, '0');
      XLSX.writeFile(wb, `네스스_가격비교_결과_${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}.xlsx`);
    } catch (e) { say(e.message, true); }
  }
  $('nssFile').addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) open(f); });
  $('nssOut').addEventListener('click', out);
  $('nssClear').addEventListener('click', () => { if (!confirm('이 브라우저에 올려 둔 조사 내용을 지울까요?')) return; localStorage.removeItem(KEY); data = { own: [], comp: [], file: '', when: '' }; render(); say('지웠어요.'); });
  $('nssGrid').addEventListener('click', (e) => { const b = e.target.closest('[data-stay]'); if (b) { pick = b.dataset.stay; render(); $('nssDetail').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } });
  render();
})();
