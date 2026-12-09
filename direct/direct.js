// 직계약 현황 탭. 대시보드 전역(DERIVED, activeRows, FILTERS, escapeHtml)은 읽기만 한다.
(() => {
  const API = 'https://price-scraper-iota.vercel.app/api/nolbal-facilities?scope=special';
  const STEPS = [['contact', '컨택 예정'], ['meeting', '담당자 미팅 완료'], ['nego', '계약 중'], ['signed', '계약 완료'], ['setup', '상품 등록 중'], ['open', '판매 시작']];
  const STATE = { on: '최근 판매 있음', slow: '최근 판매 없음', none: '판매 이력 없음' };
  const VENDOR = /아고다|agoda|온다|웹투어|호텔스토리/i; // 같은 이름으로 들어오는 벤더 예약은 직계약 실적이 아님 ([특가] 로 팔린 건은 공급사와 상관없이 직계약)
  const SPECIAL = /^\s*\[\s*특가/;
  const TYPE = { DIRECT_DEAL: '직계약', DIRECT_AGENCY: '대행사' };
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

  // ---------- 저장 (팀 공유: price_scraper lib/direct.js, 비밀번호로 잠김) ----------
  const STORE = 'https://price-scraper-iota.vercel.app/api/direct';
  const TOKEN = 'nbdb-direct-token';
  try { localStorage.removeItem('nbdb-direct-draft'); } catch (e) { /* 초안 때 쓰던 저장본 */ }
  let box = { items: [], goals: {} }, opened = false, mode = ''; // mode: '' 확인 전 · setup · login · change
  let token = '';
  try { token = localStorage.getItem(TOKEN) || ''; } catch (e) { /* 저장 불가 브라우저 */ }
  const keep = (t) => { token = t; try { if (t) localStorage.setItem(TOKEN, t); else localStorage.removeItem(TOKEN); } catch (e) { /* 이번만 열림 */ } };
  const say = (t) => { $('dcMsg').textContent = t; };
  async function call(body) {
    let j;
    try {
      const r = await fetch(STORE, body ? { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-direct-token': token }, body: JSON.stringify(body) } : {});
      j = await r.json();
    } catch (e) { throw new Error('서버에 연결하지 못했어요'); }
    if (!j.ok) throw Object.assign(new Error(j.error || '저장소 오류가 났어요'), { code: j.code });
    return j;
  }
  function lockView(m, msg) {
    mode = m;
    opened = opened && m === 'change';
    if (!opened) box = { items: [], goals: {} };
    $('dcLock').hidden = false; $('dcOpen').hidden = true;
    const fresh = m !== 'login';
    $('dcLockForm').hidden = !m;
    $('dcPw').value = ''; $('dcPw2').value = '';
    $('dcPw').placeholder = fresh ? '새 비밀번호 (6자 이상)' : '비밀번호';
    $('dcPw').autocomplete = fresh ? 'new-password' : 'current-password';
    $('dcPw2').hidden = !fresh;
    $('dcPwCancel').hidden = m !== 'change';
    $('dcPwBtn').textContent = m === 'setup' ? '비밀번호 정하기' : m === 'change' ? '바꾸기' : '열기';
    $('dcLockMsg').textContent = msg || { setup: '아직 비밀번호가 없어요. 팀에서 같이 쓸 비밀번호를 정하면 신규 계약 목록이 열려요.', login: '협의 중인 숙소가 있어 잠가 뒀어요. 팀 비밀번호를 넣으면 이 브라우저에서는 계속 열려 있어요.', change: '바꾸면 다른 사람은 새 비밀번호를 다시 넣어야 해요.' }[m];
    renderKpis(); renderNew();
  }
  async function openList() {
    const j = await call({ action: 'list' });
    box = { items: j.items, goals: j.goals }; opened = true; mode = 'open';
    $('dcLock').hidden = true; $('dcOpen').hidden = false;
    renderKpis(); renderNew();
  }
  async function enter() {
    if (mode) return;
    mode = 'wait';
    try {
      if (token) { try { await openList(); return; } catch (e) { if (e.code !== 'locked') throw e; keep(''); } }
      lockView((await call()).hasPassword ? 'login' : 'setup');
    } catch (e) { lockView('', `${e.message}. 맨 위 새로고침을 눌러 주세요.`); }
  }
  // 화면은 이미 바꿔 두고 서버에 저장한다. 한 번에 하나씩 보내서 순서가 뒤바뀌지 않게 한다.
  let queue = Promise.resolve();
  function send(body, done) {
    say('저장하는 중…');
    queue = queue.then(() => call(body)).then((j) => { say('저장했어요'); if (done) done(j); }).catch(async (e) => {
      if (e.code === 'locked') { keep(''); lockView('login', '비밀번호가 바뀌었어요. 다시 넣어 주세요. 방금 입력은 저장되지 않았어요.'); return; }
      try { await openList(); } catch (x) { /* 화면 그대로 */ }
      say(`저장하지 못했어요. ${e.message}`);
    });
    return queue;
  }

  let stays = null, stayErr = '', loading = false, rows = [], total = 0;
  let year = thisYear(), sort = 'gmv', dir = -1, stepPick = '', openPk = null;

  async function loadStays() {
    if (loading) return;
    loading = true;
    try {
      const j = await (await fetch(API)).json();
      if (!j.ok || !j.facilities.length) throw new Error(j.error || '목록이 비어 있어요');
      stays = merge(j.facilities);
    } catch (e) { stayErr = String(e.message || e); }
    loading = false;
    render();
  }

  // 같은 숙소가 번호(PK)만 다르게 여러 번 등록돼 있어 이름으로 합친다. 대표는 노출 중 > 직계약 > 최근 번호.
  function merge(list) {
    const by = new Map();
    for (const s of list) { const k = nameKey(s.name); if (!by.has(k)) by.set(k, []); by.get(k).push(s); }
    const rank = (s) => (s.display ? 2 : 0) + (s.type === 'DIRECT_DEAL' ? 1 : 0);
    return [...by.values()].map((g) => {
      g.sort((a, b) => rank(b) - rank(a) || b.id - a.id);
      return { ...g[0], pks: g.map((s) => s.id) };
    });
  }

  // ---------- 기계약 집계 ----------
  function compute() {
    const now = new Date();
    // 올해면 전년 같은 날까지, 지난 해면 전년 전체와 비교
    const prevEnd = year === now.getFullYear() ? new Date(year - 1, now.getMonth(), now.getDate() + 1) : new Date(year, 0, 1);
    const from90 = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 90);
    const by = new Map();
    rows = (stays || []).map((s) => {
      const r = { pk: s.id, pks: s.pks, name: s.name, show: s.display ? '노출 중' : '숨김', type: TYPE[s.type] || s.type || '-', region: '', supplier: s.vendor || '', gmv: 0, n: 0, prev: 0, first: null, last: null, prods: new Map() };
      by.set(nameKey(s.name), r);
      return r;
    });
    total = 0;
    for (const d of activeRows(DERIVED)) {
      const y = d.created.getFullYear();
      if (y === year) total += d.price;
      if (VENDOR.test(d.supplier) && !SPECIAL.test(d.stay)) continue;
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
  const shown = () => rows.filter((r) => r.show === '노출 중').length;
  const countState = (k) => rows.filter((r) => r.state === k).length;

  function shownOld() {
    const squash = (s) => s.toLowerCase().replace(/\s+/g, '');
    const q = squash($('dcQ').value), st = $('dcState').value, rg = $('dcRegion').value, sh = $('dcShow').value, ty = $('dcType').value;
    const blank = (v) => v === null || v === '';
    const val = (r) => (r[sort] instanceof Date ? +r[sort] : r[sort]);
    return rows
      .filter((r) => (!st || r.state === st) && (!rg || r.region === rg) && (!sh || r.show === sh) && (!ty || r.type === ty) && (!q || squash(r.name + r.supplier + r.pks.join(' ')).includes(q)))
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
    $('dcOldSum').textContent = `${rows.length}곳 · 노출 중 ${shown()} · 숨김 ${rows.length - shown()}`;
    const rg = $('dcRegion').value;
    const regions = [...new Set(rows.map((r) => r.region).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ko'));
    $('dcRegion').innerHTML = '<option value="">지역 전체</option>' + regions.map((x) => `<option${x === rg ? ' selected' : ''}>${esc(x)}</option>`).join('');
    const list = shownOld();
    $('dcOldN').textContent = `${list.length}곳 · 거래액 ${num(list.reduce((a, r) => a + r.gmv, 0))}원`;
    if (!list.length) { $('dcOld').innerHTML = '<div class="dc-empty">조건에 맞는 숙소가 없어요.</div>'; return; }

    const H = [['name', '숙소명'], ['region', '지역'], ['supplier', '계약처'], ['type', '유형'], ['show', '노출'], ['state', '판매 상태'], ['gmv', `${year}년 거래액`, 1], ['n', '예약', 1],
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
        + `<td>${esc(r.type)}</td><td>${r.show}</td><td><span class="dc-tag ${r.state}">${STATE[r.state]}</span></td><td class="r">${num(r.gmv)}</td><td class="r">${num(r.n)}</td>`
        + `<td class="r">${num(r.prev)}</td><td class="r">${diff}</td><td class="r">${r.pc}</td><td>${day(r.first)}</td><td>${day(r.last)}</td></tr>`;
      if (on) {
        const ps = prodsOf(r);
        html += `<tr class="dc-prod"><td colspan="${H.length}">`
          + (ps.length ? `<ul>${ps.slice(0, 15).map(([p, v]) => `<li><span>${esc(p)}</span><span>${num(v.n)}건</span><span>${num(v.gmv)}원</span></li>`).join('')}</ul>` : `${year}년에 팔린 상품이 없어요. `)
          + (ps.length > 15 ? `<small>그 밖의 상품 ${ps.length - 15}개는 엑셀에 있어요.</small> ` : '')
          + `<a href="https://nolbal.com/stay/detail/${r.pk}" target="_blank" rel="noopener">놀발 페이지 열기</a>${r.pks.length > 1 ? ` <small>합친 번호: ${r.pks.join(', ')}</small>` : ''}</td></tr>`;
      }
      return html;
    }).join('');
    $('dcOld').innerHTML = `<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
  }
  const prodsOf = (r) => [...r.prods].sort((a, b) => b[1].gmv - a[1].gmv);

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
    if (!opened) { $('dcNew').textContent = ''; $('dcSteps').textContent = ''; $('dcNewSum').textContent = mode === 'setup' ? '비밀번호를 정해 주세요' : mode === 'login' ? '잠김' : ''; return; }
    const act = box.items.filter(live);
    const rest = box.items.length - act.length;
    $('dcNewSum').textContent = box.items.length ? `진행 ${act.length}곳${rest ? ` · 보류·무산 ${rest}곳` : ''}` : '아직 없음';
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
        + `<td class="sm"><select data-f="status" aria-label="${esc(it.name)} 상태">${status}</select></td>${txt('memo', '메모', 'me', 500)}<td><button type="button" class="dc-del">삭제</button></td></tr>`;
    }).join('');
    $('dcNew').innerHTML = `<table class="dc-new"><thead><tr><th>숙소명</th><th>지역</th><th>우리 담당</th>${STEPS.map(([, l]) => `<th>${l}</th>`).join('')}<th>상태</th><th>메모</th><th></th></tr></thead><tbody>${body}</tbody></table>`;
  }

  // ---------- 요약 ----------
  function renderKpis() {
    const ok = !!stays;
    const sold = rows.filter((r) => r.n > 0).length;
    const gmv = rows.reduce((a, r) => a + r.gmv, 0);
    const done = signedIn(year).length, goal = box.goals[year];
    const card = (l, v, d) => `<div class="kpi"><div class="label">${l}</div><div class="value">${v}</div><div class="delta">${d}</div></div>`;
    // 전년 대비는 넣지 않는다: 지금 노출 중인 숙소만 있어서 그사이 빠진 숙소만큼 부풀려진다
    $('dcKpis').innerHTML = card('기계약 숙소', ok ? `${rows.length}곳` : '-', ok ? `노출 중 ${shown()} · 숨김 ${rows.length - shown()}` : '')
      + card(`${year}년 판매된 숙소`, ok ? `${sold}곳` : '-', ok ? `기계약의 ${pct(sold, rows.length)}%` : '')
      + card(`${year}년 직계약 거래액`, ok ? short(gmv) : '-', ok ? `전체 거래액의 ${pct(gmv, total)}%` : '')
      + (!opened ? card('신규 진행 중', '-', '비밀번호를 넣으면 보여요') + card(`${year}년 신규 계약 완료`, '-', '비밀번호를 넣으면 보여요') : card('신규 진행 중', `${box.items.filter((it) => live(it) && !signed(it)).length}곳`, '계약 완료 전 단계')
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
    compute(); renderKpis(); renderNew(); renderOld();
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
  $('dcLockForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const pw = $('dcPw').value, m = mode;
    const tell = (t) => { $('dcLockMsg').textContent = t; };
    if (m !== 'login') {
      if (pw.length < 6) { tell('비밀번호는 6자 이상으로 정해 주세요.'); return; }
      if (pw !== $('dcPw2').value) { tell('두 칸이 서로 달라요.'); return; }
    } else if (!pw) { tell('비밀번호를 넣어 주세요.'); return; }
    $('dcPwBtn').disabled = true; tell('확인하는 중…');
    try {
      keep((await call({ action: m === 'change' ? 'password' : m, password: pw })).token);
      await openList();
      if (m !== 'login') say(m === 'setup' ? '비밀번호를 정했어요' : '비밀번호를 바꿨어요');
      $('dcPw').value = ''; $('dcPw2').value = '';
    } catch (x) { if (x.code === 'has_password') lockView('login', '방금 다른 사람이 비밀번호를 정했어요. 그 비밀번호를 넣어 주세요.'); else tell(x.message); }
    $('dcPwBtn').disabled = false;
  });
  $('dcPwChange').addEventListener('click', () => { lockView('change'); $('dcPw').focus(); });
  $('dcPwCancel').addEventListener('click', () => { mode = 'open'; $('dcLock').hidden = true; $('dcOpen').hidden = false; renderNew(); });
  $('dcOut').addEventListener('click', () => { keep(''); lockView('login'); });
  $('dcReload').addEventListener('click', async () => {
    say('불러오는 중…');
    try { await queue; await openList(); say('새로 불러왔어요'); } catch (x) { if (x.code === 'locked') { keep(''); lockView('login'); } else say(x.message); }
  });
  $('dcSteps').addEventListener('click', (e) => {
    const b = e.target.closest('[data-step]'); if (!b) return;
    const k = b.dataset.step;
    stepPick = stepPick === k ? '' : k;
    renderNew(); $('dcSteps').querySelector(`[data-step="${k}"]`).focus();
  });
  const itemOf = (n) => { const tr = n.closest('tr[data-id]'); return tr && box.items.find((x) => x.id === tr.dataset.id); };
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
  for (const id of ['dcState', 'dcShow', 'dcType']) $(id).addEventListener('change', renderOld);
  $('dcRegion').addEventListener('change', renderOld);
  $('dcOld').addEventListener('click', (e) => {
    if (e.target.closest('[data-retry]')) { stayErr = ''; render(); return; }
    const s = e.target.closest('[data-sort]'), p = e.target.closest('[data-pk]');
    if (!s && !p) return;
    if (s) {
      const k = s.dataset.sort;
      if (sort === k) dir = -dir; else { sort = k; dir = ['name', 'region', 'supplier', 'type', 'show', 'state'].includes(k) ? 1 : -1; }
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
      ['항목', '값'], ['기계약 숙소 ([특가], 같은 이름은 한 곳)', rows.length], ['노출 중', shown()], ['숨김', rows.length - shown()], ['최근 판매 있음 (90일 안 예약)', countState('on')], ['최근 판매 없음', countState('slow')], ['판매 이력 없음', countState('none')],
      [`${year}년 직계약 거래액`, rows.reduce((a, r) => a + r.gmv, 0)], [`${year}년 전체 거래액`, total], [],
      ...(!opened ? [] : [['신규 계약 단계', '진행 숙소'], ...STEPS.map(([, l], i) => [l, box.items.filter((it) => live(it) && stepOf(it) === i).length]), [],
      [`${year}년 신규 계약 완료`, signedIn(year).length], [`${year}년 신규 계약 목표`, box.goals[year] ?? '']]),
    ], [38, 34]);
    if (opened) add('신규 계약', [
      ['숙소명', '지역', '우리 담당', '현재 단계', ...STEPS.map(([, l]) => l), '상태', '메모'],
      ...box.items.map((it) => [it.name, it.region, it.owner, STEPS[stepOf(it)][1], ...STEPS.map(([k]) => it.dates[k] || ''), it.status, it.memo]),
    ], [28, 12, 12, 16, 12, 16, 12, 12, 14, 12, 8, 40]);
    add('기계약', [
      ['PK', '숙소명', '지역', '계약처', '유형', '노출', '판매 상태', `${year}년 거래액`, '예약 건수', `${prevLabel()} 거래액`, '증감(%)', '판매 상품 수', '첫 예약(2023년부터)', '마지막 예약', '합친 PK'],
      ...all.map((r) => [r.pk, r.name, r.region, r.supplier, r.type, r.show, STATE[r.state], r.gmv, r.n, r.prev, r.diff === null ? '' : Math.round(r.diff * 100), r.pc, day(r.first), day(r.last), r.pks.length > 1 ? r.pks.join(', ') : '']),
    ], [9, 32, 14, 32, 8, 9, 15, 16, 10, 20, 9, 12, 19, 12, 24]);
    add('기계약 상품별', [
      ['PK', '숙소명', '상품명', '예약 건수', `${year}년 거래액`],
      ...all.flatMap((r) => prodsOf(r).map(([p, v]) => [r.pk, r.name, p, v.n, v.gmv])),
    ], [9, 32, 60, 10, 16]);
    return wb;
  }
  $('dcXlsx').addEventListener('click', async () => {
    if (!stays) { say('기계약 목록을 아직 못 불러왔어요'); return; }
    say('만드는 중…');
    try {
      await loadXlsx();
      XLSX.writeFile(workbook(), `직계약현황_${today().replace(/-/g, '')}.xlsx`);
      say(opened ? '엑셀을 내려받았어요' : '기계약만 내려받았어요. 신규 계약은 비밀번호를 넣어야 들어가요');
    } catch (e) { say(String(e.message || e)); }
  });
})();
