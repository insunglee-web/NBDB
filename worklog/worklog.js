// 24 업무일지: 팀(폴더)별로 날짜마다 쓰는 간단한 일지. 저장: price_scraper lib/worklog.js (/api/worklog), 쓰는 동안 자동 저장.
//   폴더는 비밀번호를 넣어야 열리고, 접거나 새로고침하면 다시 잠긴다. 사람을 바꾸면 lib/worklog.js 의 TEAMS 도 같이 고친다.
//   따로 여는 주소 nolwork.vercel.app 은 worklog/index.html (같은 js·css 를 쓴다).
(() => {
  const API = 'https://price-scraper-iota.vercel.app/api/worklog', DAY = 864e5;
  const TEAMS = [ // [묶음 이름, 사람들]
    { id: 'stay', name: '숙박팀', groups: [['', [['insung', '이인성', '팀장'], ['yuju', '오유주', '과장'], ['taeho', '양태호', '과장'], ['jeongyeon', '한정연', '대리']]]] },
    { id: 'settle', name: '정산파트', groups: [['', [['yunsang', '이윤상', '대리'], ['yunseo', '오윤서', '과장']]]], ex: { done: '- 11월 정산서 발송: 2개 업체 답변 대기', plan: '- 답변 온 업체부터 세금계산서 확인', issue: '- 정산 금액이 다른 업체 1개, 26일까지 확인 필요' } },
    { id: 'leisure', name: '레저총판팀', groups: [['레저', [['haegyu', '박해규', '과장'], ['mingyeong', '권민경', '사원'], ['juyeong', '박주영', '사원']]], ['총판', [['jihye', '남지혜', '대리'], ['nuri', '정누리', '사원']]]], ex: { done: '- 눈썰매장 1월 판매가 협의: 답변 대기', plan: '- 판매가 확정되면 상품 등록', issue: '- 12/30 입장권 수량 부족, 26일까지 결정 필요' } },
  ];
  TEAMS.forEach((t) => { t.people = t.groups.flatMap(([g, p]) => p.map((x) => [...x, g])); t.token = ''; });
  const teamOf = (w) => TEAMS.find((t) => t.people.some(([x]) => x === w)), open_ = () => TEAMS.filter((t) => t.token);
  const FIELDS = [['done', '오늘 한 일', '- 농심호텔 1월 공구 요금 협의: 10% 할인 확정\n- 켄싱턴 평창 객실 재고 요청: 답변 대기'], ['plan', '내일 할 일', '- 켄싱턴 평창 재고 확인 후 상품 등록'], ['issue', '이슈·도움 요청 (없으면 비워 두기)', '- 하이원 12/30 재고 부족, 26일까지 결정 필요']];
  const $ = (id) => document.getElementById(id), esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const today = () => new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10), plus = (d, n) => new Date(Date.parse(d) + n * DAY).toISOString().slice(0, 10), dow = (d) => new Date(d).getUTCDay();
  const md = (d) => `${+d.slice(5, 7)}/${+d.slice(8)}(${'일월화수목금토'[dow(d)]})`, hm = (t) => new Date(t).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Seoul' });
  const empty = (l) => !l || !(l.done + l.plan + l.issue).trim(), monday = (d) => plus(d, -((dow(d) + 6) % 7));
  let date = today(), mode = 'day', logs = {}, turn = 0;
  const work = {}; // 사람별 { date, rev, timer, busy, dirty, clash }

  const box = $('wlRoot');
  box.innerHTML = `<div class="wl-bar"><button class="btn" type="button" id="wlPrev" aria-label="이전">◀</button><b class="wl-day" id="wlDay" aria-live="polite"></b><button class="btn" type="button" id="wlNext" aria-label="다음">▶</button><button class="btn" type="button" id="wlToday">오늘</button><input type="date" id="wlDate" aria-label="날짜 고르기">
    <span class="wl-seg" role="group" aria-label="보기"><button type="button" data-m="day">하루</button><button type="button" data-m="week">한 주</button></span><button class="btn" type="button" id="wlCopy">글로 복사</button></div>
    <p id="wlMsg" role="status"></p>
    <details class="wl-guide" id="wlGuide"><summary>작성 가이드</summary><div>
      <ul><li><b>팀 폴더를 누르고 비밀번호를 넣으면</b> 열려요. 다시 접거나 화면을 새로고침하면 잠겨요.</li><li><b>한 줄에 한 가지</b>, 하루 3~5줄이면 충분해요. 퇴근 전 5분 안에 써요.</li><li><b>숙소·업체 → 한 일 → 결과</b> 순서로 써요. 결과가 없으면 「답변 대기」처럼 지금 상태를 써요.</li><li>숫자와 날짜가 있으면 꼭 넣어요. (할인율, 객실 수, 마감일)</li><li>「내일 할 일」은 다음 날 <b>그대로 불러와서</b> 결과만 덧붙이면 돼요.</li><li>이슈에는 <b>무엇이 막혔는지, 누가 언제까지</b> 도와줘야 하는지 써요.</li><li>고객 이름·연락처, 계정 비밀번호는 쓰지 않아요.</li></ul>
      <table><tr><th>아쉬운 예</th><th>좋은 예</th></tr><tr><td>농심호텔 미팅</td><td>농심호텔 미팅: 1월 공구 10% 할인 합의, 계약서 26일까지 받기로</td></tr><tr><td>상품 등록</td><td>켄싱턴 평창 상품 등록 3개 완료, 사진 2장 추가 요청</td></tr><tr><td>재고 이슈</td><td>하이원 12/30 재고 5실뿐, 추가 요청함. 26일까지 답 없으면 일정 변경</td></tr></table></div></details>
    ${TEAMS.map((t) => `<section class="wl-team" data-t="${t.id}"><header><button type="button" class="wl-fold" aria-expanded="false" aria-controls="wlIn-${t.id}"><i aria-hidden="true"></i><b>${t.name}</b><small>${t.groups.map(([g, p]) => (g ? g + ': ' : '') + p.map(([, n]) => n).join(', ')).join(' / ')}</small></button><span class="wl-tools"><button type="button" class="btn" data-act="change">비밀번호 변경</button><button type="button" class="btn" data-act="reset">비밀번호 초기화</button></span></header>
      <p class="wl-tm" role="status"></p><form class="wl-pw" hidden></form>
      <div class="wl-in" id="wlIn-${t.id}" hidden><div class="wl-cards">${t.groups.map(([g, p]) => (g ? `<h3 class="wl-g">${g}</h3>` : '') + p.map(([id, n, r]) => `<article class="wl-card" data-w="${id}"><header><h3>${n}<small>${r}</small></h3><span class="wl-st" role="status"></span></header>${FIELDS.map(([f, l, ph]) => `<label class="wl-f">${l}<textarea data-f="${f}" rows="${f === 'done' ? 4 : 2}" maxlength="3000" placeholder="${esc(t.ex ? t.ex[f] : ph)}" disabled></textarea></label>${f === 'done' ? '<button type="button" class="wl-pull" hidden></button>' : ''}`).join('')}<div class="wl-clash" hidden></div></article>`).join('')).join('')}</div><div class="wl-week" hidden></div></div></section>`).join('')}`;
  const card = (w) => box.querySelector(`[data-w="${w}"]`), area = (w, f) => card(w).querySelector(`[data-f="${f}"]`);
  const grow = (t) => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 2 + 'px'; };
  const el = (t, q) => box.querySelector(`[data-t="${t.id}"] ${q}`), tell = (t, m, bad) => { const p = el(t, '.wl-tm'); p.textContent = m; p.className = 'wl-tm' + (bad ? ' err' : ''); };
  const say = (t, bad) => { $('wlMsg').textContent = t; $('wlMsg').className = bad ? 'err' : ''; }, state = (w, t, bad) => { const s = card(w).querySelector('.wl-st'); s.textContent = t; s.className = 'wl-st' + (bad ? ' err' : ''); };
  const prevPlan = (w) => { for (let i = 1; i <= 14; i++) { const d = plus(date, -i), l = logs[`${d}|${w}`]; if (!empty(l)) return l.plan.trim() ? [d, l.plan] : null; } return null; };

  function show(w) { // 저장된 내용을 칸에 넣는다
    const l = logs[`${date}|${w}`]; clearTimeout((work[w] || {}).timer); work[w] = { date, rev: l ? l.rev : 0 };
    FIELDS.forEach(([f]) => { const t = area(w, f); t.value = l ? l[f] : ''; grow(t); }); card(w).querySelector('.wl-clash').hidden = true; state(w, l ? `저장됨 ${hm(l.at)}` : ''); pull(w);
  }
  function pull(w) { const p = prevPlan(w), b = card(w).querySelector('.wl-pull'); b.hidden = !p || !!area(w, 'done').value.trim(); if (p) b.textContent = `${md(p[0])}에 적은 「내일 할 일」 가져오기`; }
  const values = (w) => Object.fromEntries(FIELDS.map(([f]) => [f, area(w, f).value]));
  async function send(w, keep) {
    const s = work[w], t = teamOf(w); clearTimeout(s.timer); if (s.clash) return false; if (!s.dirty && !s.busy) return true; if (s.busy) { await s.busy; return send(w, keep); }
    if (!t.token) return false; // 다시 잠긴 폴더: 비밀번호를 넣으면 이어서 저장한다
    const v = values(w); s.dirty = false; if (!keep) state(w, '저장하는 중…');
    s.busy = (async () => {
      try {
        const r = await fetch(API, { method: 'POST', keepalive: !!keep, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t.token}` }, body: JSON.stringify({ date: s.date, who: w, ...v, rev: s.rev }) }), j = await r.json();
        if (r.status === 409) { s.clash = j.log || { done: '', plan: '', issue: '', rev: 0 }; s.dirty = true; clash(w); return false; }
        if (r.status === 401) { s.dirty = true; state(w, '아직 저장 안 됨', true); expire(t); return false; }
        if (!j.ok) throw new Error(j.error); s.rev = j.log.rev; logs[`${s.date}|${w}`] = j.log; if (work[w] === s && !s.dirty) state(w, `저장됨 ${hm(j.log.at)}`); return true;
      } catch (e) { s.dirty = true; if (work[w] === s) state(w, '저장 못 함 · 다시 시도할게요', true); s.timer = setTimeout(() => send(w), 5000); return false; } finally { s.busy = null; }
    })();
    const ok = await s.busy; s.busy = null; return ok;
  }
  function clash(w) { // 같은 칸을 다른 곳에서 먼저 고쳤을 때: 덮어쓰지 않고 고르게 한다
    const l = work[w].clash, c = card(w).querySelector('.wl-clash'); state(w, '저장 안 됨', true); c.hidden = false;
    c.innerHTML = `<b>다른 곳에서 먼저 고친 내용이 있어요.</b><pre>${esc(FIELDS.filter(([f]) => l[f]).map(([f, n]) => `${n.split(' (')[0]}\n${l[f]}`).join('\n\n') || '(모두 지워짐)')}</pre><button type="button" data-c="mine">내가 쓴 것으로 저장</button><button type="button" data-c="theirs">저쪽 내용으로 바꾸기</button>`;
  }
  const flushTeam = async (t) => (await Promise.all(t.people.map(([w]) => (work[w] ? send(w) : true)))).every(Boolean);
  const flush = async () => (await Promise.all(TEAMS.map(flushTeam))).every(Boolean), dirty = (t) => t.people.some(([w]) => work[w] && (work[w].dirty || work[w].clash));

  // ── 폴더 열기·접기와 비밀번호
  const post = async (b) => { const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }); return r.json(); };
  const ASK = {
    open: ['열기', () => [['pw', '비밀번호']], () => ''],
    change: ['바꾸기', () => [['pw', '지금 비밀번호'], ['next', '새 비밀번호'], ['again', '새 비밀번호 한 번 더']], () => '띄어쓰기 없이 4~30자로 정해 주세요. 바꾸면 이 폴더를 열어 둔 다른 사람은 새 비밀번호를 넣어야 해요.'],
    reset: ['1234로 초기화', () => [['pw', '숙박팀 비밀번호']], (t) => `${t.name} 비밀번호를 1234로 되돌려요. 적어 둔 일지는 지워지지 않아요. 아무나 초기화하지 못하게 숙박팀 비밀번호를 물어요.`],
  };
  function ask(t, act, msg, bad) {
    const f = el(t, '.wl-pw'), [go, rows, note] = ASK[act]; f.dataset.act = act; f.hidden = false; tell(t, msg || '', bad);
    f.innerHTML = `${note(t) ? `<p>${note(t)}</p>` : ''}${rows().map(([k, l]) => `<label>${l}<input type="password" name="${k}" autocomplete="${act === 'change' && k !== 'pw' ? 'new-password' : 'off'}" maxlength="50" required></label>`).join('')}<button type="submit" class="btn wl-go">${go}</button><button type="button" class="btn" data-act="cancel">취소</button>`;
    f.querySelector('input').focus();
  }
  const unask = (t) => { const f = el(t, '.wl-pw'); f.hidden = true; f.innerHTML = ''; };
  function fold(t) { // 잠그고 화면에 있던 내용도 지운다
    t.token = ''; t.people.forEach(([w]) => { clearTimeout((work[w] || {}).timer); delete work[w]; card(w).querySelectorAll('textarea').forEach((a) => { a.value = ''; a.disabled = true; }); card(w).querySelector('.wl-clash').innerHTML = ''; state(w, ''); });
    Object.keys(logs).forEach((k) => { if (t.people.some(([w]) => k.endsWith(`|${w}`))) delete logs[k]; });
    el(t, '.wl-week').innerHTML = ''; el(t, '.wl-in').hidden = true; el(t, '.wl-fold').setAttribute('aria-expanded', 'false');
  }
  function expire(t) { // 하루가 지났거나 다른 사람이 비밀번호를 바꿨을 때. 저장 못 한 글이 있으면 그대로 둔다
    t.token = ''; const keep = dirty(t); if (!keep) fold(t); if (el(t, '.wl-pw').hidden) ask(t, 'open', keep ? '비밀번호를 다시 넣으면 쓰던 내용을 이어서 저장해요.' : '비밀번호가 바뀌었거나 연 지 하루가 지나 다시 잠겼어요.', true);
  }
  async function submit(t, f) {
    const act = f.dataset.act, v = Object.fromEntries(new FormData(f)), go = f.querySelector('.wl-go'); if (go.disabled) return;
    if (act === 'change' && v.next !== v.again) return tell(t, '새 비밀번호 두 칸이 서로 달라요.', true);
    go.disabled = true; tell(t, '확인하는 중…');
    try {
      if (act !== 'open' && t.token && !(await flushTeam(t))) return tell(t, '저장하지 못한 내용이 있어요. 저장된 뒤에 다시 해 주세요.', true);
      const j = await post({ act, team: t.id, pw: v.pw, next: v.next });
      if (!j.ok) { tell(t, j.error, true); const i = f.querySelector('input'); if (i) { i.value = ''; i.focus(); } return; }
      unask(t); tell(t, ''); say('');
      if (act === 'reset') { if (dirty(t)) { t.token = ''; return ask(t, 'open', '1234로 초기화했어요. 비밀번호를 넣으면 쓰던 내용을 이어서 저장해요.'); } fold(t); return tell(t, '비밀번호를 1234로 초기화했어요.'); }
      if (act === 'change') { if (t.token || dirty(t)) { t.token = j.token; flushTeam(t); } return tell(t, '비밀번호를 바꿨어요.'); }
      t.token = j.token; if (await flushTeam(t)) await fill(t);
    } catch (e) { tell(t, '연결하지 못했어요. 잠시 뒤 다시 해 주세요.', true); } finally { go.disabled = false; }
  }
  async function fill(t) { // 열린 폴더 하나를 불러와 채운다
    const my = turn, key = t.token, inn = el(t, '.wl-in'); el(t, '.wl-fold').setAttribute('aria-expanded', 'true'); inn.hidden = false; paint(); tell(t, '불러오는 중…'); inn.querySelectorAll('textarea').forEach((a) => { a.disabled = true; });
    try {
      const r = await fetch(`${API}?team=${t.id}&from=${plus(date, -14)}&to=${plus(date, 7)}`, { headers: { Authorization: `Bearer ${key}` } }), j = await r.json(); if (my !== turn || t.token !== key) return;
      if (r.status === 401) return expire(t); if (!j.ok) throw new Error(j.error);
      Object.keys(logs).forEach((k) => { if (t.people.some(([w]) => k.endsWith(`|${w}`))) delete logs[k]; }); Object.assign(logs, j.logs); tell(t, '');
      if (mode === 'week') week(t); else { inn.querySelectorAll('textarea').forEach((a) => { a.disabled = false; }); t.people.forEach(([w]) => show(w)); }
    } catch (e) { if (my === turn && t.token === key) tell(t, '불러오지 못했어요. 날짜를 다시 누르거나 폴더를 접었다 열어 주세요.', true); }
  }

  function week(t) {
    const m = monday(date), days = [0, 1, 2, 3, 4, 5, 6].map((i) => plus(m, i)).filter((d) => ![0, 6].includes(dow(d)) || t.people.some(([w]) => !empty(logs[`${d}|${w}`])));
    el(t, '.wl-week').innerHTML = `<table style="min-width:${92 + t.people.length * 200}px"><thead><tr><th>날짜</th>${t.people.map(([, n, r, g]) => `<th>${g ? `<small>${g}</small> ` : ''}${n} ${r}</th>`).join('')}</tr></thead><tbody>${days.map((d) => `<tr><th><button type="button" data-go="${d}" class="${[0, 6].includes(dow(d)) ? 'red' : ''}">${md(d)}</button></th>${t.people.map(([w]) => { const l = logs[`${d}|${w}`]; return empty(l) ? '<td class="no">-</td>' : `<td>${FIELDS.filter(([f]) => l[f].trim()).map(([f, n]) => `<p><b>${n.split(' (')[0]}</b>${esc(l[f])}</p>`).join('')}</td>`; }).join('')}</tr>`).join('')}</tbody></table>`;
  }
  function paint() {
    const wk = mode === 'week', m = monday(date); $('wlDay').textContent = wk ? `${md(m)} ~ ${md(plus(m, 4))}` : `${date.slice(0, 4)}. ${md(date)}`; $('wlDay').classList.toggle('red', !wk && [0, 6].includes(dow(date))); $('wlDate').value = date;
    box.querySelectorAll('.wl-seg button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.m === mode))); $('wlGuide').hidden = wk; box.querySelectorAll('.wl-cards').forEach((c) => { c.hidden = wk; }); box.querySelectorAll('.wl-week').forEach((c) => { c.hidden = !wk; });
  }
  async function load(d = date, m = mode) {
    if (!(await flush())) { $('wlDate').value = date; return say('저장하지 못한 내용이 있어요. 저장된 뒤에 옮겨 주세요.', true); }
    ++turn; date = d; mode = m; paint(); say(''); await Promise.all(open_().map(fill));
  }
  async function copy() {
    if (!open_().length) return say('복사할 팀 폴더를 먼저 열어 주세요.', true);
    if (mode === 'day' && !(await flush())) return say('저장하지 못한 내용이 있어 복사하지 않았어요.', true);
    const m = monday(date), days = mode === 'day' ? [date] : [0, 1, 2, 3, 4, 5, 6].map((i) => plus(m, i)), out = [];
    for (const t of open_()) { const from = out.length; for (const [w, n, r, g] of t.people) { const part = days.filter((d) => !empty(logs[`${d}|${w}`])).map((d) => `${md(d)}\n` + FIELDS.filter(([f]) => logs[`${d}|${w}`][f].trim()).map(([f, l]) => `[${l.split(' (')[0]}]\n${logs[`${d}|${w}`][f].trim()}`).join('\n')); if (part.length) out.push(`■ ${n} ${r}${g ? ` (${g})` : ''}\n${part.join('\n\n')}`); } if (open_().length > 1 && out.length > from) out[from] = `[${t.name}]\n\n${out[from]}`; }
    if (!out.length) return say('복사할 내용이 없어요.', true);
    try { await navigator.clipboard.writeText(out.join('\n\n')); say('복사했어요. 메일이나 슬랙에 붙여넣으세요.'); } catch (e) { say('복사하지 못했어요. 브라우저의 클립보드 권한을 확인해 주세요.', true); }
  }
  box.addEventListener('input', (e) => { if (!e.target.dataset.f) return; const w = e.target.closest('[data-w]').dataset.w, s = work[w]; grow(e.target); pull(w); s.dirty = true; if (s.clash) return; state(w, '쓰는 중'); clearTimeout(s.timer); s.timer = setTimeout(() => send(w), 1200); });
  box.addEventListener('focusout', (e) => { if (e.target.dataset.f && work[e.target.closest('[data-w]').dataset.w]) send(e.target.closest('[data-w]').dataset.w); });
  box.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return; const c = b.closest('[data-w]'), w = c && c.dataset.w, t = TEAMS.find((x) => x.id === (b.closest('[data-t]') || { dataset: {} }).dataset.t);
    if (b.dataset.m) load(date, b.dataset.m); else if (b.dataset.go) load(b.dataset.go, 'day');
    else if (b.classList.contains('wl-fold')) toggle(t);
    else if (b.dataset.act === 'cancel') { unask(t); tell(t, dirty(t) ? '저장하지 못한 내용이 있어요. 폴더 이름을 눌러 비밀번호를 넣어 주세요.' : '', dirty(t)); }
    else if (b.dataset.act) ask(t, b.dataset.act);
    else if (b.className === 'wl-pull') { const p = prevPlan(w), t = area(w, 'done'); t.value = p[1]; t.dispatchEvent(new Event('input', { bubbles: true })); t.focus(); }
    else if (b.dataset.c) { const s = work[w], l = s.clash; s.clash = null; c.querySelector('.wl-clash').hidden = true; if (b.dataset.c === 'mine') { s.rev = l.rev; s.dirty = true; send(w); } else { logs[`${s.date}|${w}`] = l; show(w); } }
  });
  async function toggle(t) {
    const f = el(t, '.wl-pw'); if (!t.token) { if (!f.hidden && f.dataset.act === 'open') { if (!dirty(t)) { unask(t); tell(t, ''); } return; } return ask(t, 'open'); }
    if (!(await flushTeam(t))) return tell(t, '저장하지 못한 내용이 있어요. 저장된 뒤에 접어 주세요.', true); unask(t); fold(t); tell(t, '');
  }
  box.addEventListener('submit', (e) => { e.preventDefault(); submit(TEAMS.find((x) => x.id === e.target.closest('[data-t]').dataset.t), e.target); });
  const step = (n) => load(plus(date, mode === 'week' ? n * 7 : n));
  $('wlPrev').onclick = () => step(-1); $('wlNext').onclick = () => step(1); $('wlToday').onclick = () => load(today()); $('wlDate').onchange = (e) => { if (e.target.value) load(e.target.value); }; $('wlCopy').onclick = copy;
  // 창을 닫거나 다른 화면으로 갈 때 쓰던 내용을 마저 보낸다
  const all = TEAMS.flatMap((t) => t.people);
  document.addEventListener('visibilitychange', () => { if (document.hidden) all.forEach(([w]) => work[w] && work[w].dirty && send(w, true)); });
  addEventListener('beforeunload', (e) => { if (all.some(([w]) => work[w] && (work[w].dirty || work[w].busy))) e.preventDefault(); });
  paint();
})();
