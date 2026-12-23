// 24 업무일지: 네 사람이 날짜별로 쓰는 간단한 일지. 저장: price_scraper lib/worklog.js (/api/worklog), 쓰는 동안 자동 저장.
(() => {
  const API = 'https://price-scraper-iota.vercel.app/api/worklog', DAY = 864e5;
  const PEOPLE = [['insung', '이인성', '팀장'], ['yuju', '오유주', '과장'], ['taeho', '양태호', '과장'], ['jeongyeon', '한정연', '대리']];
  const FIELDS = [['done', '오늘 한 일', '- 농심호텔 1월 공구 요금 협의: 10% 할인 확정\n- 켄싱턴 평창 객실 재고 요청: 답변 대기'], ['plan', '내일 할 일', '- 켄싱턴 평창 재고 확인 후 상품 등록'], ['issue', '이슈·도움 요청 (없으면 비워 두기)', '- 하이원 12/30 재고 부족, 26일까지 결정 필요']];
  const $ = (id) => document.getElementById(id), esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const today = () => new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10), plus = (d, n) => new Date(Date.parse(d) + n * DAY).toISOString().slice(0, 10), dow = (d) => new Date(d).getUTCDay();
  const md = (d) => `${+d.slice(5, 7)}/${+d.slice(8)}(${'일월화수목금토'[dow(d)]})`, hm = (t) => new Date(t).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Seoul' });
  const empty = (l) => !l || !(l.done + l.plan + l.issue).trim(), monday = (d) => plus(d, -((dow(d) + 6) % 7));
  let date = today(), mode = 'day', logs = {}, turn = 0, opened = false;
  const work = {}; // 사람별 { date, rev, timer, busy, dirty, clash }

  const box = $('wlRoot');
  box.innerHTML = `<div class="wl-bar"><button class="btn" type="button" id="wlPrev" aria-label="이전">◀</button><b class="wl-day" id="wlDay" aria-live="polite"></b><button class="btn" type="button" id="wlNext" aria-label="다음">▶</button><button class="btn" type="button" id="wlToday">오늘</button><input type="date" id="wlDate" aria-label="날짜 고르기">
    <span class="wl-seg" role="group" aria-label="보기"><button type="button" data-m="day">하루</button><button type="button" data-m="week">한 주</button></span><button class="btn" type="button" id="wlCopy">글로 복사</button></div>
    <p id="wlMsg" role="status"></p>
    <details class="wl-guide" id="wlGuide"><summary>작성 가이드</summary><div>
      <ul><li><b>한 줄에 한 가지</b>, 하루 3~5줄이면 충분해요. 퇴근 전 5분 안에 써요.</li><li><b>숙소·업체 → 한 일 → 결과</b> 순서로 써요. 결과가 없으면 「답변 대기」처럼 지금 상태를 써요.</li><li>숫자와 날짜가 있으면 꼭 넣어요. (할인율, 객실 수, 마감일)</li><li>「내일 할 일」은 다음 날 <b>그대로 불러와서</b> 결과만 덧붙이면 돼요.</li><li>이슈에는 <b>무엇이 막혔는지, 누가 언제까지</b> 도와줘야 하는지 써요.</li><li>고객 이름·연락처, 계정 비밀번호는 쓰지 않아요.</li></ul>
      <table><tr><th>아쉬운 예</th><th>좋은 예</th></tr><tr><td>농심호텔 미팅</td><td>농심호텔 미팅: 1월 공구 10% 할인 합의, 계약서 26일까지 받기로</td></tr><tr><td>상품 등록</td><td>켄싱턴 평창 상품 등록 3개 완료, 사진 2장 추가 요청</td></tr><tr><td>재고 이슈</td><td>하이원 12/30 재고 5실뿐, 추가 요청함. 26일까지 답 없으면 일정 변경</td></tr></table></div></details>
    <div class="wl-cards" id="wlCards">${PEOPLE.map(([id, n, r]) => `<article class="wl-card" data-w="${id}"><header><h3>${n}<small>${r}</small></h3><span class="wl-st" role="status"></span></header>${FIELDS.map(([f, l, ph]) => `<label class="wl-f">${l}<textarea data-f="${f}" rows="${f === 'done' ? 4 : 2}" maxlength="3000" placeholder="${esc(ph)}"></textarea></label>${f === 'done' ? '<button type="button" class="wl-pull" hidden></button>' : ''}`).join('')}<div class="wl-clash" hidden></div></article>`).join('')}</div>
    <div class="wl-week" id="wlWeek" hidden></div>`;
  const card = (w) => box.querySelector(`[data-w="${w}"]`), area = (w, f) => card(w).querySelector(`[data-f="${f}"]`);
  const grow = (t) => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 2 + 'px'; };
  const say = (t, bad) => { $('wlMsg').textContent = t; $('wlMsg').className = bad ? 'err' : ''; }, state = (w, t, bad) => { const s = card(w).querySelector('.wl-st'); s.textContent = t; s.className = 'wl-st' + (bad ? ' err' : ''); };
  const prevPlan = (w) => { for (let i = 1; i <= 14; i++) { const d = plus(date, -i), l = logs[`${d}|${w}`]; if (!empty(l)) return l.plan.trim() ? [d, l.plan] : null; } return null; };

  function show(w) { // 저장된 내용을 칸에 넣는다
    const l = logs[`${date}|${w}`]; clearTimeout((work[w] || {}).timer); work[w] = { date, rev: l ? l.rev : 0 };
    FIELDS.forEach(([f]) => { const t = area(w, f); t.value = l ? l[f] : ''; grow(t); }); card(w).querySelector('.wl-clash').hidden = true; state(w, l ? `저장됨 ${hm(l.at)}` : ''); pull(w);
  }
  function pull(w) { const p = prevPlan(w), b = card(w).querySelector('.wl-pull'); b.hidden = !p || !!area(w, 'done').value.trim(); if (p) b.textContent = `${md(p[0])}에 적은 「내일 할 일」 가져오기`; }
  const values = (w) => Object.fromEntries(FIELDS.map(([f]) => [f, area(w, f).value]));
  async function send(w, keep) {
    const s = work[w]; clearTimeout(s.timer); if (s.clash) return false; if (!s.dirty && !s.busy) return true; if (s.busy) { await s.busy; return send(w, keep); }
    const v = values(w); s.dirty = false; if (!keep) state(w, '저장하는 중…');
    s.busy = (async () => {
      try {
        const r = await fetch(API, { method: 'POST', keepalive: !!keep, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ date: s.date, who: w, ...v, rev: s.rev }) }), j = await r.json();
        if (r.status === 409) { s.clash = j.log || { done: '', plan: '', issue: '', rev: 0 }; s.dirty = true; clash(w); return false; }
        if (!j.ok) throw new Error(j.error); s.rev = j.log.rev; logs[`${s.date}|${w}`] = j.log; if (work[w] === s && !s.dirty) state(w, `저장됨 ${hm(j.log.at)}`); return true;
      } catch (e) { s.dirty = true; if (work[w] === s) state(w, '저장 못 함 · 다시 시도할게요', true); s.timer = setTimeout(() => send(w), 5000); return false; } finally { s.busy = null; }
    })();
    const ok = await s.busy; s.busy = null; return ok;
  }
  function clash(w) { // 같은 칸을 다른 곳에서 먼저 고쳤을 때: 덮어쓰지 않고 고르게 한다
    const l = work[w].clash, c = card(w).querySelector('.wl-clash'); state(w, '저장 안 됨', true); c.hidden = false;
    c.innerHTML = `<b>다른 곳에서 먼저 고친 내용이 있어요.</b><pre>${esc(FIELDS.filter(([f]) => l[f]).map(([f, n]) => `${n.split(' (')[0]}\n${l[f]}`).join('\n\n') || '(모두 지워짐)')}</pre><button type="button" data-c="mine">내가 쓴 것으로 저장</button><button type="button" data-c="theirs">저쪽 내용으로 바꾸기</button>`;
  }
  const flush = async () => (await Promise.all(PEOPLE.map(([w]) => (work[w] ? send(w) : true)))).every(Boolean);

  function week() {
    const m = monday(date), days = [0, 1, 2, 3, 4, 5, 6].map((i) => plus(m, i)).filter((d) => ![0, 6].includes(dow(d)) || PEOPLE.some(([w]) => !empty(logs[`${d}|${w}`])));
    $('wlWeek').innerHTML = `<table><thead><tr><th>날짜</th>${PEOPLE.map(([, n, r]) => `<th>${n} ${r}</th>`).join('')}</tr></thead><tbody>${days.map((d) => `<tr><th><button type="button" data-go="${d}" class="${[0, 6].includes(dow(d)) ? 'red' : ''}">${md(d)}</button></th>${PEOPLE.map(([w]) => { const l = logs[`${d}|${w}`]; return empty(l) ? '<td class="no">-</td>' : `<td>${FIELDS.filter(([f]) => l[f].trim()).map(([f, n]) => `<p><b>${n.split(' (')[0]}</b>${esc(l[f])}</p>`).join('')}</td>`; }).join('')}</tr>`).join('')}</tbody></table>`;
  }
  function paint() {
    const wk = mode === 'week', m = monday(date); $('wlDay').textContent = wk ? `${md(m)} ~ ${md(plus(m, 4))}` : `${date.slice(0, 4)}. ${md(date)}`; $('wlDay').classList.toggle('red', !wk && [0, 6].includes(dow(date))); $('wlDate').value = date;
    box.querySelectorAll('.wl-seg button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.m === mode))); $('wlCards').hidden = $('wlGuide').hidden = wk; $('wlWeek').hidden = !wk;
  }
  async function load(d = date, m = mode) {
    if (!(await flush())) { $('wlDate').value = date; return say('저장하지 못한 내용이 있어요. 저장된 뒤에 옮겨 주세요.', true); }
    const my = ++turn; date = d; mode = m; paint(); say('불러오는 중…'); if (mode === 'day') box.querySelectorAll('textarea').forEach((t) => { t.disabled = true; });
    try {
      const j = await (await fetch(`${API}?from=${plus(d, -14)}&to=${plus(d, 7)}`)).json(); if (my !== turn) return; if (!j.ok) throw new Error(j.error);
      logs = j.logs; say(''); if (mode === 'week') week(); else { box.querySelectorAll('textarea').forEach((t) => { t.disabled = false; }); PEOPLE.forEach(([w]) => show(w)); }
    } catch (e) { if (my === turn) say('불러오지 못했어요. 새로고침하거나 날짜를 다시 눌러 주세요.', true); }
  }
  async function copy() {
    if (mode === 'day' && !(await flush())) return say('저장하지 못한 내용이 있어 복사하지 않았어요.', true);
    const m = monday(date), days = mode === 'day' ? [date] : [0, 1, 2, 3, 4, 5, 6].map((i) => plus(m, i)), out = [];
    for (const [w, n, r] of PEOPLE) { const part = days.filter((d) => !empty(logs[`${d}|${w}`])).map((d) => `${md(d)}\n` + FIELDS.filter(([f]) => logs[`${d}|${w}`][f].trim()).map(([f, l]) => `[${l.split(' (')[0]}]\n${logs[`${d}|${w}`][f].trim()}`).join('\n')); if (part.length) out.push(`■ ${n} ${r}\n${part.join('\n\n')}`); }
    if (!out.length) return say('복사할 내용이 없어요.', true);
    try { await navigator.clipboard.writeText(out.join('\n\n')); say('복사했어요. 메일이나 슬랙에 붙여넣으세요.'); } catch (e) { say('복사하지 못했어요. 브라우저의 클립보드 권한을 확인해 주세요.', true); }
  }
  box.addEventListener('input', (e) => { if (!e.target.dataset.f) return; const w = e.target.closest('[data-w]').dataset.w, s = work[w]; grow(e.target); pull(w); s.dirty = true; if (s.clash) return; state(w, '쓰는 중'); clearTimeout(s.timer); s.timer = setTimeout(() => send(w), 1200); });
  box.addEventListener('focusout', (e) => { if (e.target.dataset.f) send(e.target.closest('[data-w]').dataset.w); });
  box.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return; const c = b.closest('[data-w]'), w = c && c.dataset.w;
    if (b.dataset.m) load(date, b.dataset.m); else if (b.dataset.go) load(b.dataset.go, 'day');
    else if (b.className === 'wl-pull') { const p = prevPlan(w), t = area(w, 'done'); t.value = p[1]; t.dispatchEvent(new Event('input', { bubbles: true })); t.focus(); }
    else if (b.dataset.c) { const s = work[w], l = s.clash; s.clash = null; c.querySelector('.wl-clash').hidden = true; if (b.dataset.c === 'mine') { s.rev = l.rev; s.dirty = true; send(w); } else { logs[`${s.date}|${w}`] = l; show(w); } }
  });
  const step = (n) => load(plus(date, mode === 'week' ? n * 7 : n));
  $('wlPrev').onclick = () => step(-1); $('wlNext').onclick = () => step(1); $('wlToday').onclick = () => load(today()); $('wlDate').onchange = (e) => { if (e.target.value) load(e.target.value); }; $('wlCopy').onclick = copy;
  // 창을 닫거나 다른 화면으로 갈 때 쓰던 내용을 마저 보낸다
  document.addEventListener('visibilitychange', () => { if (document.hidden) PEOPLE.forEach(([w]) => work[w] && work[w].dirty && send(w, true)); });
  addEventListener('beforeunload', (e) => { if (PEOPLE.some(([w]) => work[w] && (work[w].dirty || work[w].busy))) e.preventDefault(); });
  new IntersectionObserver((x) => { if (x.some((e) => e.isIntersecting) && !opened) { opened = true; load(); } }).observe(box); paint();
})();
