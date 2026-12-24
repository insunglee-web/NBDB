// 직계약 현황 탭. 대시보드 전역(DERIVED, activeRows, FILTERS, escapeHtml)은 읽기만 한다.
(() => {
  const API = 'https://price-scraper-iota.vercel.app/api/nolbal-facilities?scope=special';
  const STEPS = [['contact', '컨택 예정'], ['meeting', '담당자 미팅 완료'], ['nego', '계약 중'], ['signed', '계약 완료'], ['setup', '상품 등록 중'], ['open', '판매 시작']];
  // [비노출 PK, 합칠 PK, 근거]
  const DUP = [
    ...[[17865, 79524], [30124, 30125], [29839, 79361], [30330, 81466], [30157, 104093], [30355, 42941], [30350, 42919], [32188, 80697]].map((x) => [...x, '이름·지역 같음']),
    ...[[30329, 81400], [28003, 81400], [28064, 103995], [28011, 92932], [32018, 29707], [30265, 29707], [30061, 104026], [30361, 79395], [30131, 105433], [32856, 98352], [30175, 36856],
      [104094, 92934], [34540, 80315], [29697, 104028], [17863, 104028], [32949, 79048], [79838, 96608], [30165, 79135], [30147, 26710]].map((x) => [...x, '주소 같음']),
    ...[[30146, 33197], [66658, 32214], [30017, 30448], [29751, 103708], [32015, 75731], [30381, 32035], [29153, 78750], [29139, 78750], [29184, 78750], [27699, 78750]].map((x) => [...x, '동별로 나뉘기 전']),
    // 비노출끼리
    ...[[30354, 30387], [103714, 103715], [28273, 30063], [30126, 30127], [65854, 87710], [74003, 30134], [69978, 66135], [28283, 28287], [27864, 105558]].map((x) => [...x, '주소 같음']),
    ...[[66547, 34420], [30338, 42757], [30348, 66135]].map((x) => [...x, '이름·지역 같음']),
  ];
  const OTHER = new Set([92930, 92933, 30111]); // 주소만 같고 다른 숙소 (제주신화월드 메리어트관·서머셋)
  const STATE = { on: '최근 판매 있음', slow: '최근 판매 없음', none: '판매 이력 없음' };
  // 직계약 판단은 채널 분석과 같은 함수(index.html classifyChannel)로 한다. 중개 공급사는 [특가] 라도 직계약이 아님(2026-12-15 결정)
  const isDirect = (supplier) => classifyChannel(supplier) === '직계약';
  const $ = (id) => document.getElementById(id);
  const esc = (s) => escapeHtml(s);
  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const today = () => iso(new Date());
  const nameKey = (s) => String(s || '').replace(/^\s*(\[[^\]]*\]\s*)+/, '').replace(/\s+/g, '').toLowerCase();
  const num = (n) => Math.round(n).toLocaleString('ko-KR');
  const short = (n) => (n >= 1e8 ? (n / 1e8).toFixed(1) + '억' : num(n / 1e4) + '만');
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
  const thisYear = () => new Date().getFullYear();

  // ---------- 저장 (팀 공유: price_scraper lib/direct.js, 누구나 보고 고칠 수 있음) ----------
  const STORE = 'https://price-scraper-iota.vercel.app/api/direct';
  try { localStorage.removeItem('nbdb-direct-token'); } catch (e) { /* 비밀번호가 있던 때의 값 */ }
  let box = { items: [], goals: {} }, opened = false, listErr = '', listing = false;
  const say = (t) => { $('dcMsg').textContent = t; };
  async function call(body) {
    let j;
    try {
      const r = await fetch(STORE, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {});
      j = await r.json();
    } catch (e) { throw new Error('서버에 연결하지 못했어요'); }
    if (!j.ok) throw new Error(j.error || '저장소 오류가 났어요');
    return j;
  }
  async function openList() {
    const j = await call();
    box = { items: j.items, goals: j.goals }; opened = true; listErr = '';
    renderKpis(); renderNew();
  }
  async function enter() {
    if (opened || listing) return;
    listing = true;
    try { await openList(); } catch (e) { listErr = e.message; renderNew(); }
    listing = false;
  }
  // 화면은 이미 바꿔 두고 서버에 저장한다. 한 번에 하나씩 보내서 순서가 뒤바뀌지 않게 한다.
  let wide = false; try { wide = localStorage.getItem('nbdb-direct-memo') === '1'; } catch (e) { /* 처음 상태로 */ }
  let queue = Promise.resolve();
  function send(body, done) {
    say('저장하는 중…');
    queue = queue.then(() => call(body)).then((j) => { say('저장했어요'); if (done) done(j); }).catch(async (e) => {
      try { await openList(); } catch (x) { /* 화면 그대로 */ }
      say(`저장하지 못했어요. ${e.message}`);
    });
    return queue;
  }

  let stays = null, stayErr = '', loading = false, rows = [], total = 0;
  let year = thisYear(), sort = 'gmv', dir = -1, stepPick = '', openPk = null, cut = 0;

  async function loadStays() {
    if (loading) return;
    loading = true;
    try {
      const j = await (await fetch(API)).json();
      if (!j.ok || !j.facilities.length) throw new Error(j.error || '목록이 비어 있어요');
      const own = j.facilities.filter((s) => s.type !== 'DIRECT_AGENCY' && isDirect(s.vendor));
      cut = j.facilities.length - own.length;
      stays = merge(own);
      $('dcCut').textContent = `(${cut}개)`;
    } catch (e) { stayErr = String(e.message || e); }
    loading = false;
    render();
  }

  // 같은 숙소가 CMS 쓰기 전·후로 번호(PK)를 나눠 여러 번 등록돼 있어 하나로 합친다.
  //  1) 이름이 같으면 합침  2) 이름이 바뀐 것은 DUP(2026-12-09 주소·이름을 하나씩 대조)  대표는 노출 > 직계약 > 최근 번호.
  function merge(list) {
    const by = new Map(), home = new Map();
    for (const s of list) {
      const k = nameKey(s.name);
      if (!by.has(k)) by.set(k, { items: [], why: new Map() });
      by.get(k).items.push(s); home.set(s.id, by.get(k));
    }
    const groups = new Set(by.values());
    for (const [from, to, why] of DUP) {
      const a = home.get(from), b = home.get(to);
      if (!a || !b || a === b) continue;
      if (a.items.some((s) => s.display)) continue; // 다시 노출되면 따로 센다
      for (const s of a.items) { b.items.push(s); b.why.set(s.id, why); home.set(s.id, b); }
      groups.delete(a);
    }
    const rank = (s) => (s.display ? 2 : 0) + (s.type === 'DIRECT_DEAL' ? 1 : 0);
    return [...groups].map(({ items: g, why }) => {
      g.sort((x, y) => rank(y) - rank(x) || y.id - x.id);
      return { ...g[0], pks: g.map((s) => s.id), dups: g.slice(1).map((s) => ({ ...s, why: nameKey(s.name) === nameKey(g[0].name) ? '이름 같음' : why.get(s.id) || [...why.values()][0] })) };
    });
  }
  // 합치지 않았지만 노출 숙소와 도로명 주소가 같은 비노출 숙소
  const road = (v) => { const m = String(v || '').replace(/\(.*?\)/g, ' ').match(/([가-힣0-9·]+(?:로|길|리|동))\s*(\d+(?:-\d+)?)/); return m ? m[1] + m[2] : ''; };
  function suspects(g) {
    const at = new Map();
    for (const s of g) if (s.display && road(s.address)) at.set(road(s.address), [...(at.get(road(s.address)) || []), s]);
    return g.filter((s) => !s.display && !OTHER.has(s.id) && at.has(road(s.address))).map((s) => ({ s, near: at.get(road(s.address)) }));
  }

  // ---------- 기계약 집계 ----------
  function compute() {
    const now = new Date();
    // 올해면 전년 같은 날까지, 지난 해면 전년 전체와 비교
    const prevEnd = year === now.getFullYear() ? new Date(year - 1, now.getMonth(), now.getDate() + 1) : new Date(year, 0, 1);
    const from90 = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 90);
    const by = new Map();
    rows = (stays || []).map((s) => {
      const r = { pk: s.id, pks: s.pks, dups: s.dups, cms: s.cms || '', name: s.name, show: s.display ? '노출' : '비노출', region: '', supplier: s.vendor || '', gmv: 0, n: 0, prev: 0, first: null, last: null, prods: new Map() };
      for (const x of [s, ...s.dups]) by.set(nameKey(x.name), r);
      return r;
    });
    total = 0;
    for (const d of activeRows(DERIVED)) {
      const y = d.created.getFullYear();
      if (y === year) total += d.price;
      if (d.channel !== '직계약') continue;
      const r = by.get(nameKey(d.stay));
      if (!r) continue;
      if (!r.first || d.created < r.first) r.first = d.created;
      if (!r.last || d.created > r.last) { r.last = d.created; r.region = d.region1; }
      if (y === year) {
        r.gmv += d.price; r.n++;
        const p = r.prods.get(d.product) || { n: 0, gmv: 0 };
        p.n++; p.gmv += d.price; r.prods.set(d.product, p);
      } else if (y === year - 1 && d.created < prevEnd) r.prev += d.price;
    }
    for (const r of rows) {
      r.state = !r.last ? 'none' : r.last >= from90 ? 'on' : 'slow';
      r.pc = r.prods.size;
      r.diff = r.prev ? (r.gmv - r.prev) / r.prev : null;
    }
  }

  const prevLabel = () => (year === thisYear() ? '전년 같은 기간' : '전년');
  const shown = () => rows.filter((r) => r.show === '노출').length;
  const countState = (k) => rows.filter((r) => r.state === k).length;

  function shownOld() {
    const squash = (s) => s.toLowerCase().replace(/\s+/g, '');
    const q = squash($('dcQ').value), st = $('dcState').value, rg = $('dcRegion').value, sh = $('dcShow').value;
    const blank = (v) => v === null || v === '';
    const val = (r) => (r[sort] instanceof Date ? +r[sort] : r[sort]);
    return rows
      .filter((r) => (!st || r.state === st) && (!rg || r.region === rg) && (!sh || r.show === sh) && (!q || squash(r.name + r.supplier + r.cms + r.dups.map((x) => x.name).join(' ') + r.pks.join(' ')).includes(q)))
      .sort((a, b) => {
        const x = val(a), y = val(b);
        if (blank(x) || blank(y)) return blank(x) - blank(y); // 빈 값은 늘 아래
        return (typeof x === 'string' ? x.localeCompare(y, 'ko') : x - y) * dir || a.name.localeCompare(b.name, 'ko');
      });
  }

  function renderOld() {
    if (!stays) {
      $('dcOldSum').textContent = stayErr ? '목록을 불러오지 못했어요' : '불러오는 중…';
      $('dcOldN').textContent = '';
      $('dcOld').innerHTML = `<div class="dc-empty">${stayErr
        ? `직계약 목록을 불러오지 못했어요. ${esc(stayErr)}<br><br><button class="btn" type="button" data-retry>다시 불러오기</button>`
        : '직계약 목록을 불러오는 중…'}</div>`;
      return;
    }
    $('dcOldSum').textContent = `${rows.length}개 · 노출 ${shown()} · 비노출 ${rows.length - shown()}`;
    const rg = $('dcRegion').value;
    const regions = [...new Set(rows.map((r) => r.region).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ko'));
    $('dcRegion').innerHTML = '<option value="">지역 전체</option>' + regions.map((x) => `<option${x === rg ? ' selected' : ''}>${esc(x)}</option>`).join('');
    const list = shownOld();
    $('dcOldN').textContent = `${list.length}개 · 거래액 ${num(list.reduce((a, r) => a + r.gmv, 0))}원`;
    if (!list.length) { $('dcOld').innerHTML = '<div class="dc-empty">조건에 맞는 숙소가 없어요.</div>'; return; }

    const H = [['name', '숙소명'], ['region', '지역'], ['supplier', '계약처'], ['cms', '연동 CMS'], ['show', '노출'], ['state', '판매 상태'], ['gmv', `${year}년 거래액`, 1], ['n', '예약', 1],
      ['prev', prevLabel(), 1], ['diff', '증감', 1], ['pc', '판매 상품', 1], ['first', '첫 예약'], ['last', '마지막 예약']];
    const head = H.map(([k, l, r]) => {
      const on = sort === k;
      return `<th class="${r ? 'r' : ''}"${on ? ` aria-sort="${dir > 0 ? 'ascending' : 'descending'}"` : ''}><button type="button" data-sort="${k}">${l}${on ? (dir > 0 ? ' ▲' : ' ▼') : ''}</button></th>`;
    }).join('');
    const day = (d) => (d ? iso(d) : '-');
    const body = list.map((r) => {
      const on = openPk === r.pk;
      const diff = r.diff === null ? '-' : `${r.diff > 0 ? '+' : ''}${Math.round(r.diff * 100)}%`;
      let html = `<tr><td><button type="button" class="dc-name" data-pk="${r.pk}" aria-expanded="${on}">${esc(r.name)}</button> <small>${r.pk}${r.pks.length > 1 ? ` 외 ${r.pks.length - 1}` : ''}</small></td>`
        + `<td>${esc(r.region) || '-'}</td><td class="dc-sup" title="${esc(r.supplier)}">${esc(r.supplier) || '-'}</td>`
        + `<td>${esc(r.cms) || '-'}</td><td>${r.show}</td><td><span class="dc-tag ${r.state}">${STATE[r.state]}</span></td><td class="r">${num(r.gmv)}</td><td class="r">${num(r.n)}</td>`
        + `<td class="r">${num(r.prev)}</td><td class="r">${diff}</td><td class="r">${r.pc}</td><td>${day(r.first)}</td><td>${day(r.last)}</td></tr>`;
      if (on) {
        const ps = prodsOf(r);
        html += `<tr class="dc-prod"><td colspan="${H.length}">`
          + (ps.length ? `<ul>${ps.slice(0, 15).map(([p, v]) => `<li><span>${esc(p)}</span><span>${num(v.n)}건</span><span>${num(v.gmv)}원</span></li>`).join('')}</ul>` : `${year}년에 팔린 상품이 없어요. `)
          + (ps.length > 15 ? `<small>그 밖의 상품 ${ps.length - 15}개는 엑셀에 있어요.</small> ` : '')
          + `<a href="https://nolbal.com/stay/detail/${r.pk}" target="_blank" rel="noopener">놀발 페이지 열기</a>${r.pks.length > 1 ? `<br><small>합친 중복 등록: ${r.dups.map((x) => `${esc(x.name)} (${x.id})`).join(', ')}</small>` : ''}</td></tr>`;
      }
      return html;
    }).join('');
    $('dcOld').innerHTML = `<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
  }
  const prodsOf = (r) => [...r.prods].sort((a, b) => b[1].gmv - a[1].gmv);

  // ---------- 중복 등록 ----------
  function dupRows() {
    if (!stays) return [];
    const out = suspects(stays).map(({ s, near }) => ({ kind: '확인 필요', s, to: near, why: '주소만 같음' }));
    for (const g of stays) for (const s of g.dups) out.push({ kind: g.display ? '노출과 중복' : '비노출끼리', s, to: [g], why: s.why });
    const order = ['확인 필요', '노출과 중복', '비노출끼리'];
    return out.sort((x, y) => order.indexOf(x.kind) - order.indexOf(y.kind) || x.to[0].name.localeCompare(y.to[0].name, 'ko'));
  }
  function renderDup() {
    const all = dupRows(), n = (k) => all.filter((x) => x.kind === k).length;
    $('dcDupSum').textContent = stays ? `노출과 중복 ${n('노출과 중복')}개 · 비노출끼리 ${n('비노출끼리')}개 · 확인 필요 ${n('확인 필요')}개` : '';
    const k = $('dcDupKind').value, q = $('dcDupQ').value.toLowerCase().replace(/\s+/g, '');
    const list = all.filter((x) => (!k || x.kind === k) && (!q || [x.s, ...x.to].map((t) => t.name + t.id + (t.cms || '')).join(' ').toLowerCase().replace(/\s+/g, '').includes(q)));
    $('dcDupN').textContent = `${list.length}개`;
    const cell = (t) => !t.display ? `${esc(t.name)} <small>${t.id}</small>` : `<a href="https://nolbal.com/stay/detail/${t.id}" target="_blank" rel="noopener">${esc(t.name)}</a> <small>${t.id}</small>`;
    $('dcDup').innerHTML = !list.length ? '<div class="dc-empty">해당하는 숙소가 없어요.</div>' : `<table><thead><tr><th>구분</th><th>중복 등록된 숙소</th><th>CMS</th><th>노출</th><th>남긴 숙소</th><th>CMS</th><th>근거</th></tr></thead><tbody>${list.map((x) => `<tr><td><span class="dc-tag ${x.kind === '확인 필요' ? 'slow' : x.kind === '노출과 중복' ? 'on' : ''}">${x.kind}</span></td><td>${cell(x.s)}</td><td>${esc(x.s.cms) || '-'}</td><td>${x.s.display ? '노출' : '비노출'}</td><td>${x.to.map(cell).join('<br>')}</td><td>${esc([...new Set(x.to.map((t) => t.cms).filter(Boolean))].join(', ')) || '-'}</td><td>${x.why}</td></tr>`).join('')}</tbody></table>`;
  }

  // ---------- 신규 계약 ----------
  // 지금 단계 = 날짜가 오늘까지인 칸 중 가장 뒤. 미래 날짜는 예정으로만 보인다.
  function stepOf(it) {
    let at = 0;
    STEPS.forEach(([k], i) => { if (it.dates[k] && it.dates[k] <= today()) at = i; });
    return at;
  }
  const live = (it) => it.status === '진행';
  const signed = (it) => stepOf(it) >= 3;
  const signedIn = (y) => box.items.filter((it) => it.status !== '무산' && it.dates.signed && it.dates.signed <= today() && it.dates.signed.startsWith(y + '-'));

  function renderNew() {
    $('dcAdd').hidden = $('dcSteps').hidden = !opened;
    if (!opened) {
      $('dcNewSum').textContent = listErr ? '불러오지 못했어요' : '불러오는 중…';
      $('dcNew').innerHTML = `<div class="dc-empty">${listErr ? `신규 계약을 불러오지 못했어요. ${esc(listErr)}<br>아래 새로고침을 눌러 주세요.` : '불러오는 중…'}</div>`;
      return;
    }
    const act = box.items.filter(live);
    const rest = box.items.length - act.length;
    $('dcNewSum').textContent = box.items.length ? `진행 ${act.length}개${rest ? ` · 보류·무산 ${rest}개` : ''}` : '아직 없음';
    $('dcSteps').innerHTML = STEPS.map(([k, l], i) => `<button type="button" data-step="${k}" aria-pressed="${stepPick === k}"><b>${act.filter((it) => stepOf(it) === i).length}</b>${l}</button>`).join('');
    const list = box.items
      .filter((it) => !stepPick || (live(it) && STEPS[stepOf(it)][0] === stepPick))
      .sort((a, b) => live(b) - live(a) || String(b.createdAt).localeCompare(String(a.createdAt)));
    if (!list.length) {
      $('dcNew').innerHTML = `<div class="dc-empty">${stepPick ? '이 단계에 있는 숙소가 없어요.' : '컨택할 숙소를 추가하면 여기에 진행 단계가 보여요.'}</div>`;
      return;
    }
    const t = today();
    const body = list.map((it) => {
      const at = stepOf(it);
      const txt = (f, l, cls, max) => `<td class="${cls}"><input type="text" data-f="${f}" maxlength="${max}" value="${esc(it[f])}" aria-label="${esc(it.name)} ${l}"></td>`;
      const cells = STEPS.map(([k, l], i) => {
        const v = it.dates[k] || '';
        const cls = i === at ? 'now' : !v ? '' : v > t ? 'plan' : 'done';
        const label = v ? `${v.slice(2, 4)}.${v.slice(5, 7)}.${v.slice(8)}` : i === at ? '날짜 미정' : '+';
        return `<td><span class="dc-cell ${cls}">${label}<input type="date" data-d="${k}" value="${esc(v)}" min="2020-01-01" max="2035-12-31" aria-label="${esc(it.name)} ${l} 날짜"></span></td>`;
      }).join('');
      const status = ['진행', '보류', '무산'].map((s) => `<option${it.status === s ? ' selected' : ''}>${s}</option>`).join('');
      return `<tr data-id="${esc(it.id)}" class="${live(it) ? '' : 'off'}">${txt('name', '숙소명', 'nm', 120)}${txt('region', '지역', 'sm', 30)}${txt('owner', '우리 담당', 'sm', 30)}${cells}`
        + `<td class="sm"><select data-f="status" aria-label="${esc(it.name)} 상태">${status}</select></td><td class="me"><textarea data-f="memo" rows="1" maxlength="500" title="${esc(it.memo)}" aria-label="${esc(it.name)} 메모">${esc(it.memo)}</textarea></td><td><button type="button" class="dc-del">삭제</button></td></tr>`;
    }).join('');
    $('dcNew').innerHTML = `<table class="dc-new"><thead><tr><th>숙소명</th><th>지역</th><th>우리 담당</th>${STEPS.map(([, l]) => `<th>${l}</th>`).join('')}<th>상태</th><th class="me">메모 <button type="button" id="dcWide" aria-pressed="${wide}">${wide ? '접기' : '모두 펼치기'}</button></th><th></th></tr></thead><tbody>${body}</tbody></table>`;
    $('dcNew').firstChild.classList.toggle('wide', wide); fitAll();
  }

  // ---------- 요약 ----------
  function renderKpis() {
    const ok = !!stays;
    const sold = rows.filter((r) => r.n > 0).length;
    const gmv = rows.reduce((a, r) => a + r.gmv, 0);
    const done = signedIn(year).length, goal = box.goals[year];
    const card = (l, v, d) => `<div class="kpi"><div class="label">${l}</div><div class="value">${v}</div><div class="delta">${d}</div></div>`;
    // 합계의 전년 대비는 넣지 않는다: 이름이 바뀐 숙소의 옛 예약이 빠질 수 있다
    $('dcKpis').innerHTML = card('기계약 숙소', ok ? `${rows.length}개` : '-', ok ? `노출 ${shown()} · 비노출 ${rows.length - shown()}` : '')
      + card(`${year}년 판매된 숙소`, ok ? `${sold}개` : '-', ok ? `기계약의 ${pct(sold, rows.length)}%` : '')
      + card(`${year}년 직계약 거래액`, ok ? short(gmv) : '-', ok ? `전체 거래액의 ${pct(gmv, total)}%` : '')
      + (!opened ? card('신규 진행 중', '-', '') + card(`${year}년 신규 계약 완료`, '-', '') : card('신규 진행 중', `${box.items.filter((it) => live(it) && !signed(it)).length}개`, '계약 완료 전 단계')
      + card(`${year}년 신규 계약 완료`, `${done}건`, `목표 <input type="number" id="dcGoal" min="0" max="9999" value="${goal ?? ''}" aria-label="${year}년 신규 계약 목표"> 건${goal ? ` · ${pct(done, goal)}%` : ''}`));
  }

  function render() {
    if (!stays && !stayErr) loadStays();
    enter();
    if (!$('dcYear').options.length) {
      const y = thisYear();
      $('dcYear').innerHTML = [y + 1, y, y - 1, y - 2].map((v) => `<option value="${v}"${v === year ? ' selected' : ''}>${v}년</option>`).join('');
    }
    $('dcNote').textContent = FILTERS.includeCancelled ? '취소 포함' : '취소 제외';
    compute(); renderKpis(); renderNew(); renderOld(); renderDup();
  }
  window.renderDirect = render;

  // ---------- 조작 ----------
  $('dcYear').addEventListener('change', (e) => { year = +e.target.value; render(); });
  $('dcKpis').addEventListener('change', (e) => {
    if (e.target.id !== 'dcGoal') return;
    const v = Math.floor(+e.target.value);
    if (v > 0) box.goals[year] = v; else delete box.goals[year];
    send({ action: 'goal', year, value: v > 0 ? v : 0 }); renderKpis();
  });
  $('dcAdd').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = $('dcAddName').value.trim();
    if (!name) { say('숙소명을 넣어 주세요'); $('dcAddName').focus(); return; }
    if (box.items.some((x) => nameKey(x.name) === nameKey(name))) { say('신규 계약에 이미 있는 숙소예요'); return; }
    const had = rows.find((r) => nameKey(r.name) === nameKey(name));
    const btn = e.target.querySelector('[type=submit]');
    btn.disabled = true;
    send({ action: 'add', name, region: had ? had.region : '' }, (j) => {
      box.items.push(j.item);
      $('dcAddName').value = ''; stepPick = '';
      if (had) say('추가했어요. 기계약에도 같은 이름이 있어요');
      renderKpis(); renderNew();
    }).then(() => { btn.disabled = false; });
  });
  $('dcReload').addEventListener('click', async () => {
    say('불러오는 중…');
    try { await queue; await openList(); say('새로 불러왔어요'); } catch (x) { say(x.message); }
  });
  $('dcSteps').addEventListener('click', (e) => {
    const b = e.target.closest('[data-step]'); if (!b) return;
    const k = b.dataset.step;
    stepPick = stepPick === k ? '' : k;
    renderNew(); $('dcSteps').querySelector(`[data-step="${k}"]`).focus();
  });
  const itemOf = (n) => { const tr = n.closest('tr[data-id]'); return tr && box.items.find((x) => x.id === tr.dataset.id); };
  // 메모: 누르면 그 칸이 오른쪽·아래로 커져 전체가 보이고, 「모두 펼치기」는 이 브라우저에 기억한다
  const fit = (t) => { t.style.height = ''; if (wide || t === document.activeElement) t.style.height = t.scrollHeight + 2 + 'px'; };
  function fitAll() { $('dcNew').querySelectorAll('textarea').forEach(fit); }
  $('dcNew').addEventListener('focusin', (e) => { if (!e.target.matches('textarea')) return; e.target.closest('table').classList.add('open'); fitAll(); e.target.closest('td').scrollIntoView({ block: 'nearest', inline: 'nearest' }); });
  $('dcNew').addEventListener('focusout', (e) => { if (!e.target.matches('textarea')) return; const t = e.target.closest('table'); setTimeout(() => { if (!t.contains(document.activeElement) || !document.activeElement.matches('textarea')) t.classList.remove('open'); fitAll(); }, 120); });
  $('dcNew').addEventListener('input', (e) => { if (e.target.matches('textarea')) { e.target.title = e.target.value; fit(e.target); } });
  $('dcNew').addEventListener('keydown', (e) => { if (e.target.matches('textarea') && (e.key === 'Escape' || (e.key === 'Enter' && e.ctrlKey))) e.target.blur(); });
  new ResizeObserver(() => { if (wide && $('dcNew').offsetWidth) fitAll(); }).observe($('dcNew'));
  $('dcNew').addEventListener('click', (e) => { if (!e.target.closest('#dcWide')) return; wide = !wide; try { localStorage.setItem('nbdb-direct-memo', wide ? '1' : ''); } catch (x) { /* 기억만 못 함 */ } renderNew(); $('dcWide').focus(); });
  $('dcNew').addEventListener('click', (e) => {
    if (e.target.matches('input[type=date]')) { try { e.target.showPicker(); } catch (x) { /* 직접 입력 */ } return; }
    const b = e.target.closest('.dc-del'); if (!b) return;
    if (!b.classList.contains('armed')) {
      b.classList.add('armed'); b.textContent = '정말 삭제';
      setTimeout(() => { b.classList.remove('armed'); b.textContent = '삭제'; }, 3000);
      return;
    }
    const it = itemOf(b);
    box.items = box.items.filter((x) => x !== it);
    send({ action: 'delete', id: it.id }); renderKpis(); renderNew();
  });
  $('dcNew').addEventListener('change', (e) => {
    const it = itemOf(e.target); if (!it) return;
    const { d, f } = e.target.dataset;
    const v = e.target.value.trim();
    if (d) {
      if (v && !/^20[23]\d-/.test(v)) return; // 연도를 치는 중
      if (v) it.dates[d] = v; else delete it.dates[d];
    } else if (f === 'name' && !v) { e.target.value = it.name; say('숙소명은 비울 수 없어요'); return; } else it[f] = v;
    send({ action: 'patch', id: it.id, set: d ? { dates: { [d]: v } } : { [f]: v } });
    if (!d && f !== 'status') return;
    renderKpis(); renderNew();
    const n = $('dcNew').querySelector(`tr[data-id="${it.id}"] [data-${d ? 'd' : 'f'}="${d || f}"]`);
    if (n) n.focus();
  });
  $('dcQ').addEventListener('input', renderOld);
  for (const id of ['dcState', 'dcShow']) $(id).addEventListener('change', renderOld);
  $('dcRegion').addEventListener('change', renderOld);
  $('dcDupKind').addEventListener('change', renderDup);
  $('dcDupQ').addEventListener('input', renderDup);
  $('dcOld').addEventListener('click', (e) => {
    if (e.target.closest('[data-retry]')) { stayErr = ''; render(); return; }
    const s = e.target.closest('[data-sort]'), p = e.target.closest('[data-pk]');
    if (!s && !p) return;
    if (s) {
      const k = s.dataset.sort;
      if (sort === k) dir = -dir; else { sort = k; dir = ['name', 'region', 'supplier', 'type', 'cms', 'show', 'state'].includes(k) ? 1 : -1; }
    } else openPk = openPk === +p.dataset.pk ? null : +p.dataset.pk;
    const y = $('dcOld').scrollTop;
    renderOld();
    $('dcOld').scrollTop = s ? 0 : y;
    const n = $('dcOld').querySelector(s ? `[data-sort="${s.dataset.sort}"]` : `[data-pk="${p.dataset.pk}"]`);
    if (n) n.focus({ preventScroll: true });
  });

  // ---------- 엑셀 ----------
  let xl = null;
  const loadXlsx = () => {
    if (window.XLSX) return Promise.resolve();
    if (!xl) xl = new Promise((ok, bad) => {
      const s = document.createElement('script');
      s.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
      s.onload = ok; s.onerror = () => { xl = null; bad(new Error('엑셀 모듈을 불러오지 못했어요')); };
      document.head.append(s);
    });
    return xl;
  };
  function workbook() {
    const wb = XLSX.utils.book_new();
    const add = (name, aoa, widths) => {
      const ws = XLSX.utils.aoa_to_sheet(aoa);
      ws['!cols'] = widths.map((wch) => ({ wch }));
      for (const a in ws) if (ws[a].t === 'n' && !/^A\d/.test(a)) ws[a].z = '#,##0';
      XLSX.utils.book_append_sheet(wb, ws, name);
    };
    const all = [...rows].sort((a, b) => b.gmv - a.gmv);
    const day = (d) => (d ? iso(d) : '');
    add('요약', [
      ['직계약 현황', `${today()} 기준`], ['거래액 기준', `예약 생성일 ${year}년, ${FILTERS.includeCancelled ? '취소 포함' : '취소 제외'}`], [],
      ['항목', '값'], ['기계약 숙소 ([특가], 중복 등록은 하나로)', rows.length], ['노출', shown()], ['비노출', rows.length - shown()], ['뺀 중개 공급사 등록', cut], ['합친 중복 등록', rows.reduce((n, r) => n + r.dups.length, 0)], ['최근 판매 있음 (90일 안 예약)', countState('on')], ['최근 판매 없음', countState('slow')], ['판매 이력 없음', countState('none')],
      [`${year}년 직계약 거래액`, rows.reduce((a, r) => a + r.gmv, 0)], [`${year}년 전체 거래액`, total], [],
      ...(!opened ? [] : [['신규 계약 단계', '진행 숙소'], ...STEPS.map(([, l], i) => [l, box.items.filter((it) => live(it) && stepOf(it) === i).length]), [],
      [`${year}년 신규 계약 완료`, signedIn(year).length], [`${year}년 신규 계약 목표`, box.goals[year] ?? '']]),
    ], [38, 34]);
    if (opened) add('신규 계약', [
      ['숙소명', '지역', '우리 담당', '현재 단계', ...STEPS.map(([, l]) => l), '상태', '메모'],
      ...box.items.map((it) => [it.name, it.region, it.owner, STEPS[stepOf(it)][1], ...STEPS.map(([k]) => it.dates[k] || ''), it.status, it.memo]),
    ], [28, 12, 12, 16, 12, 16, 12, 12, 14, 12, 8, 40]);
    add('기계약', [
      ['PK', '숙소명', '지역', '계약처', '연동 CMS', '노출', '판매 상태', `${year}년 거래액`, '예약 건수', `${prevLabel()} 거래액`, '증감(%)', '판매 상품 수', '첫 예약', '마지막 예약', '합친 PK'],
      ...all.map((r) => [r.pk, r.name, r.region, r.supplier, r.cms, r.show, STATE[r.state], r.gmv, r.n, r.prev, r.diff === null ? '' : Math.round(r.diff * 100), r.pc, day(r.first), day(r.last), r.pks.length > 1 ? r.pks.join(', ') : '']),
    ], [9, 32, 14, 32, 12, 9, 15, 16, 10, 20, 9, 12, 19, 12, 24]);
    add('기계약 상품별', [
      ['PK', '숙소명', '상품명', '예약 건수', `${year}년 거래액`],
      ...all.flatMap((r) => prodsOf(r).map(([p, v]) => [r.pk, r.name, p, v.n, v.gmv])),
    ], [9, 32, 60, 10, 16]);
    add('중복 등록', [
      ['구분', '중복 PK', '중복 숙소명', '중복 CMS', '중복 노출', '남긴 PK', '남긴 숙소명', '남긴 CMS', '남긴 쪽 노출', '근거'],
      ...dupRows().map((x) => [x.kind, x.s.id, x.s.name, x.s.cms, x.s.display ? '노출' : '비노출', x.to.map((t) => t.id).join(', '), x.to.map((t) => t.name).join(', '), [...new Set(x.to.map((t) => t.cms).filter(Boolean))].join(', '), x.to[0].display ? '노출' : '비노출', x.why]),
    ], [12, 10, 34, 12, 10, 14, 34, 12, 12, 18]);
    return wb;
  }
  $('dcXlsx').addEventListener('click', async () => {
    if (!stays) { say('기계약 목록을 아직 못 불러왔어요'); return; }
    say('만드는 중…');
    try {
      await loadXlsx();
      XLSX.writeFile(workbook(), `직계약현황_${today().replace(/-/g, '')}.xlsx`);
      say(opened ? '엑셀을 내려받았어요' : '신규 계약을 못 불러와서 기계약만 내려받았어요');
    } catch (e) { say(String(e.message || e)); }
  });
})();
