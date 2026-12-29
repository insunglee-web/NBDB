// 마케팅 › 일자별 분석: 마케팅 시트의 일자별 지표(DAU·가입수·레저·총판·숙박)와 에어브릿지 채널 성과
// 데이터: /api/mktday (price_scraper lib/mktday.js — 열 뜻은 그 파일 머리말). 위쪽 기간·공급사 필터와는 따로 움직인다.
(() => {
  const API = 'https://price-scraper-iota.vercel.app/api/mktday';
  const root = document.getElementById('mkDay'); if (!root) return;
  const DAU = 1, JOIN = 2, XC = 15, XA = 16;
  const BIZ = [ // c 건수, a 금액, nc 신규 건수, na 신규 금액
    { k: 'l', n: '레저', color: '#257DE0', c: 3, a: 4, nc: 9, na: 10 },
    { k: 's', n: '숙박', color: '#F47230', c: 7, a: 8, nc: 13, na: 14 },
    { k: 'c', n: '총판', color: '#00B894', c: 5, a: 6, nc: 11, na: 12 },
  ];
  const SLOT = ['#257DE0', '#F47230', '#00B894'];
  const NAMES = { 'naver.searchad': '네이버 검색광고', 'naver.shoppingsearch': '네이버 쇼핑검색', naverbrandsearch: '네이버 브랜드검색', 'google.adwords': '구글 광고', google_demandgen: '구글 디맨드젠', 'facebook.business': '메타 광고', 'apple.searchads': '애플 검색광고', influencer: '인플루언서', unattributed: '경로 확인 안 됨', 'nolbal.com': '놀발 웹', nolbal_app: '놀발 앱', 'airbridge.websdk': '에어브릿지 웹 SDK', 'link.inpock.co.kr': '인포크링크', 'chatgpt.com': 'ChatGPT', 'www.google.com': '구글 검색', kakaoplus: '카카오톡 채널', kakaoalarm: '카카오 알림톡', kakao: '카카오 광고', 'm.blog.naver.com': '네이버 블로그(모바일)', 'blog.naver.com': '네이버 블로그', 'm.search.naver.com': '네이버 검색(모바일)', 'search.naver.com': '네이버 검색', 'm.cafe.naver.com': '네이버 카페(모바일)', buzzscreen: '버즈스크린', youtube: '유튜브', instagram: '인스타그램' };
  const nameOf = (k) => NAMES[k] || k;
  let D = null, busy = false;
  const S = { view: 'day', q: '30', from: '', to: '', unit: 'd', cmp: 'prev', money: true, cq: '14', cf: '', ct: '', cm: 'amt', sel: [null, null, null], touched: false, sort: 'amt', dir: -1, all: false };
  const charts = {};

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const int = (n) => (n == null ? '-' : Math.round(n).toLocaleString('ko-KR'));
  const won = (n) => { if (n == null) return '-'; const a = Math.abs(n); return a >= 1e8 ? (n / 1e8).toFixed(2) + '억' : a >= 1e4 ? Math.round(n / 1e4).toLocaleString('ko-KR') + '만' : int(n); };
  const pct = (n, d = 1) => (n == null || !isFinite(n) ? '-' : (n * 100).toFixed(d) + '%');
  const ms = (s) => Date.parse(s + 'T00:00:00Z'), iso = (t) => new Date(t).toISOString().slice(0, 10);
  const add = (s, n) => iso(ms(s) + n * 864e5), span = (a, b) => Math.round((ms(b) - ms(a)) / 864e5) + 1;
  const wd = (s) => (new Date(ms(s)).getUTCDay() + 6) % 7, WD = '월화수목금토일';
  const md = (s) => `${+s.slice(5, 7)}/${+s.slice(8)}`, long = (s) => `${s.slice(2).replace(/-/g, '.')}`;
  const moveMonth = (s, n) => { const y = +s.slice(0, 4), m = +s.slice(5, 7) - 1 + n, last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(); return iso(Date.UTC(y, m, Math.min(+s.slice(8), last))); };
  const monthEnd = (s) => iso(Date.UTC(+s.slice(0, 4), +s.slice(5, 7), 0));

  const sum = (rows, i) => { let t = 0, n = 0; for (const r of rows) if (r[i] != null) { t += r[i]; n++; } return n ? t : null; };
  const avg = (rows, i) => { const v = rows.filter((r) => r[i] != null); return v.length ? sum(v, i) / v.length : null; };
  // MAU: 시트의 MAU는 쓰지 않고, 그 달 1일부터 그날까지 DAU를 더한다 (같은 사람이 여러 날 오면 여러 번 셈)
  // YAU: 같은 방식으로 그해 1월 1일부터 더한다
  let MAU = new Map(), YAU = new Map();
  const buildMau = () => { MAU = new Map(); YAU = new Map(); let m = '', t = 0, y = '', yt = 0; for (const r of D.days) { if (r[0].slice(0, 7) !== m) { m = r[0].slice(0, 7); t = 0; } if (r[0].slice(0, 4) !== y) { y = r[0].slice(0, 4); yt = 0; } if (r[DAU] != null) { t += r[DAU]; yt += r[DAU]; MAU.set(r[0], t); YAU.set(r[0], yt); } } };
  const lastOf = (map, rows) => { for (let i = rows.length - 1; i >= 0; i--) if (map.has(rows[i][0])) return map.get(rows[i][0]); return null; };
  const mau = (rows) => lastOf(MAU, rows), yau = (rows) => lastOf(YAU, rows);
  const tot = (rows, key) => { const v = BIZ.map((b) => sum(rows, b[key])); return v.every((x) => x == null) ? null : v.reduce((a, x) => a + (x || 0), 0); };
  const cut = (rows, a, b) => rows.filter((r) => r[0] >= a && r[0] <= b);
  const lastFull = () => { for (let i = D.days.length - 1; i >= 0; i--) if (D.days[i][3] != null && D.days[i][7] != null) return D.days[i][0]; return D.days[D.days.length - 1][0]; };

  // ---- 기간 ----
  function quick(q, end, first) {
    let f = add(end, 1 - (+q || 30)), t = end;
    if (q === 'm') f = end.slice(0, 8) + '01';
    if (q === 'lm') { f = moveMonth(end, -1).slice(0, 8) + '01'; t = monthEnd(f); }
    if (q === 'y') f = end.slice(0, 5) + '01-01';
    if (q === 'all') f = first;
    return [f < first ? first : f, t];
  }
  // 비교 기간: 이번 달·지난달은 한 달 전 같은 날짜, 올해는 작년 같은 날짜, 그 밖에는 바로 앞 같은 길이. 자료가 처음부터 다 있지 않으면 비교하지 않는다.
  function base(f, t, q, cmp, first) {
    let a, b;
    if (cmp === 'year' || q === 'y') [a, b] = [moveMonth(f, -12), moveMonth(t, -12)];
    else if (q === 'm') [a, b] = [moveMonth(f, -1), moveMonth(t, -1)];
    else if (q === 'lm') { a = moveMonth(f, -1); b = monthEnd(a); }
    else { b = add(f, -1); a = add(b, 1 - span(f, t)); }
    return a >= first ? [a, b] : null;
  }
  const delta = (now, was, flat) => { if (now == null || !was) return ''; const v = now / was - 1; return `<div class="delta ${flat || Math.abs(v) < 0.0005 ? 'flat' : v > 0 ? 'up' : 'down'}">${v > 0 ? '▲' : v < 0 ? '▼' : ''} ${pct(Math.abs(v))}</div>`; };
  const seg = (act, list, on) => `<div class="seg" role="group">${list.map(([v, n]) => `<button type="button" class="seg-btn${v === on ? ' active' : ''}" aria-pressed="${v === on}" data-act="${act}" data-v="${v}">${n}</button>`).join('')}</div>`;

  // ---- 차트 ----
  function chart(id, type, labels, datasets, fmt, tick, titles, stacked) {
    const el = document.getElementById(id); if (!el || !window.Chart) return;
    charts[id] = new Chart(el, { type, data: { labels, datasets }, options: {
      responsive: true, maintainAspectRatio: false, animation: false, interaction: { mode: 'index', intersect: false },
      plugins: {
        datalabels: { display: false },
        legend: { display: datasets.length > 1, align: 'start', labels: { boxWidth: 10, boxHeight: 10, color: '#1E2633', font: { size: 12 } } },
        tooltip: { backgroundColor: '#1E2633', padding: 10, callbacks: { title: (c) => titles[c[0].dataIndex], label: (c) => ` ${c.dataset.label}  ${c.raw == null ? '미입력' : fmt(c.raw)}`, footer: (c) => (stacked && c.length > 1 ? `합계  ${fmt(c.reduce((a, x) => a + (x.raw || 0), 0))}` : '') } },
      },
      scales: { x: { stacked, grid: { display: false }, ticks: { color: '#5F6B7D', font: { size: 11 }, maxRotation: 0, autoSkipPadding: 12 } }, y: { stacked, beginAtZero: true, border: { display: false }, grid: { color: '#EDF0F4' }, ticks: { color: '#5F6B7D', font: { size: 11 }, maxTicksLimit: 6, callback: tick || fmt } } },
    } });
  }
  const bar = (label, data, color, stacked) => ({ label, data, backgroundColor: color, maxBarThickness: 24, borderRadius: stacked ? 2 : { topLeft: 4, topRight: 4 }, borderColor: '#fff', borderWidth: stacked ? { top: 2 } : 0, borderSkipped: false });
  const line = (label, data, color, dots) => ({ label, data, borderColor: color, backgroundColor: color, borderWidth: 2, tension: 0, pointRadius: dots ? 4 : 0, pointHoverRadius: 5, pointBorderColor: '#fff', pointBorderWidth: dots ? 2 : 0, spanGaps: false });

  // ---- 평소와 달랐던 날과 이유 ----
  // 지표마다 앞선 4주 같은 요일 평균보다 30% 넘게 차이 난 날을 2개까지 고르고, 우리가 가진 자료(예약 내역·채널·마케팅팀 기록)로 무엇이 달랐는지 붙인다. 추정은 쓰지 않는다.
  const HOL = { '01-01': '새해 첫날', '03-01': '삼일절', '05-05': '어린이날', '06-06': '현충일', '08-15': '광복절', '10-03': '개천절', '10-09': '한글날', '12-24': '크리스마스 전날', '12-25': '크리스마스' };
  const LUNAR = [['2025-01-28', '2025-01-30', '설 연휴'], ['2025-10-05', '2025-10-07', '추석 연휴'], ['2026-02-16', '2026-02-18', '설 연휴'], ['2026-09-24', '2026-09-26', '추석 연휴'], ['2027-02-06', '2027-02-08', '설 연휴'], ['2027-09-14', '2027-09-16', '추석 연휴']];
  const holiday = (d) => LUNAR.find(([a, b]) => d >= a && d <= b)?.[2] || HOL[d.slice(5)] || '';
  const usual = (d, i) => { const w = [7, 14, 21, 28].map((x) => D.at.get(add(d, -x))?.[i]); return w.some((x) => x == null) ? null : w.reduce((x, y) => x + y, 0) / 4; };
  function oddDays(rows) {
    const by = new Map(), end = lastFull();
    for (const [k, n, i, fm] of [['u', 'DAU', DAU, int], ['j', '가입수', JOIN, int], ...BIZ.map((b) => [b.k, `${b.n} 거래액`, b.a, won])]) {
      rows.map((r) => { const a = r[0] <= end && r[i] != null ? usual(r[0], i) : null; return a ? { k, n, d: r[0], v: fm(r[i]), a: fm(a), p: r[i] / a - 1 } : null; }).filter((x) => x && Math.abs(x.p) >= 0.3)
        .sort((a, b) => Math.abs(b.p) - Math.abs(a.p)).slice(0, 2).forEach((x) => { if (!by.has(x.d)) by.set(x.d, []); by.get(x.d).push(x); });
    }
    return [...by].sort((a, b) => (a[0] < b[0] ? 1 : -1));
  }
  // 채널에서 그날 유난히 늘어난 것 (다른 날 평균 대비)
  function chUp(d, val, fm, u) {
    const day = D.ch.filter((r) => r[0] === d); if (!day.length) return '';
    const n = new Set(D.ch.map((r) => r[0])).size - 1, all = new Map(); for (const r of D.ch) if (r[0] !== d) all.set(r[1], (all.get(r[1]) || 0) + val(r));
    const up = day.map((r) => ({ k: r[1], v: val(r), a: (all.get(r[1]) || 0) / Math.max(1, n) })).filter((x) => x.v >= x.a * 1.3).sort((a, b) => b.v - b.a - (a.v - a.a)).slice(0, 2).filter((x) => x.v - x.a > 0);
    return up.map((x) => `${esc(nameOf(x.k))} <b>${fm(x.v)}${u}</b> (평소 ${fm(x.a)}${u})`).join(', ');
  }
  const booked = () => { try { return DERIVED; } catch { return []; } }; // index.html 의 예약 내역
  function stays(d) {
    const m = new Map(); let n = 0, t = 0;
    for (const r of booked()) { const c = r.created; if (!c || `${c.getFullYear()}-${String(c.getMonth() + 1).padStart(2, '0')}-${String(c.getDate()).padStart(2, '0')}` !== d) continue; const k = String(r.stay || '이름 없음').replace(/^\s*\[[^\]]*\]\s*/, ''), o = m.get(k) || { k, n: 0, t: 0 }; o.n++; o.t += r.price || 0; n++; t += r.price || 0; m.set(k, o); }
    return { n, t, top: [...m.values()].sort((a, b) => b.t - a.t).slice(0, 3) };
  }
  function reasons(d, list) {
    const out = [], has = (k) => list.some((x) => x.k === k), r = D.at.get(d), w = D.why?.[d] || {}, h = holiday(d);
    if (h) out.push(['달력', `<b>${h}</b>`]);
    if (has('u') || has('j')) {
      const j = chUp(d, (x) => x[5] + x[6], int, '명'), i = chUp(d, (x) => x[4], int, '건'), c = chUp(d, (x) => x[2], won, '원');
      if (j) out.push(['가입이 늘어난 채널', j]); if (i) out.push(['앱 설치가 늘어난 채널', i]); if (c) out.push(['광고비가 늘어난 채널', c]);
    }
    if (has('s')) {
      const s = stays(d), g = s.top.filter((x) => x.t >= s.t * 0.1);
      out.push(['숙박에서 많이 팔린 곳', s.n ? g.map((x) => `${esc(x.k)} <b>${won(x.t)}원</b> (${x.n}건)`).join(', ') || '한곳에 몰리지 않았어요' : booked().length ? '이 날짜의 예약 내역이 없어요' : '예약 내역을 불러오는 중이에요…']);
    }
    if (has('c')) {
      const own = r[6] - (r[XA] || 0), ue = usual(d, XA), uc = usual(d, 6);
      out.push(['총판 나눠 보기', `외부채널 <b>${won(r[XA])}원</b> (평소 ${won(ue)}), 놀발 판매분 <b>${won(own)}원</b> (평소 ${won(uc - ue)})`]);
    }
    if (has('l')) {
      const un = usual(d, 10), u = usual(d, 4), a = chUp(d, (x) => x[13] + x[14], won, '원');
      out.push(['레저 나눠 보기', `신규 <b>${won(r[10])}원</b> (평소 ${won(un)}), 재구매 <b>${won(r[4] - r[10])}원</b> (평소 ${won(u - un)})`]);
      if (a) out.push(['구매가 늘어난 채널 (전체 사업)', a]);
    }
    for (const [k, n] of [['u', 'DAU·가입'], ['l', '레저'], ['s', '숙박'], ['c', '총판']]) if (w[k] && (has(k) || (k === 'u' && has('j')))) out.push([`마케팅팀 기록 · ${n}`, `<span class="mk-pre">${esc(w[k])}</span>`]);
    return out;
  }
  let oddWait = 0;
  function oddCard(odd) {
    if (odd.length && !booked().length && !oddWait) { // 예약 내역은 대시보드가 따로 불러온다 → 다 받으면 이 칸만 다시 그린다
      let n = 0; oddWait = setInterval(() => { if (!booked().length && ++n < 60) return; clearInterval(oddWait); oddWait = 0; const el = root.querySelector('#mkOdd'); if (el && booked().length) el.innerHTML = oddCard(oddDays(cut(D.days, S.from, S.to))); }, 1500);
    }
    return `<div class="mk-h"><h3>평소와 달랐던 날</h3><small>앞선 4주 같은 요일 평균보다 30% 넘게 차이 난 날, 지표마다 2개까지. 이유는 예약 내역·에어브릿지·마케팅팀 기록에서 찾은 것만 적어요.</small></div>
      ${odd.length ? odd.map(([d, list]) => `<div class="mk-odd"><div class="d"><b>${md(d)} (${WD[wd(d)]})</b></div><div class="m">${list.map((o) => `<div>${o.n} <b>${o.v}</b> <span class="${o.p > 0 ? 'up' : 'dn'}">${o.p > 0 ? '▲' : '▼'} ${pct(Math.abs(o.p), 0)}</span><span class="mk-raw">평소 ${o.a}</span></div>`).join('')}</div><dl>${reasons(d, list).map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('') || '<dd>자료에서 이유를 찾지 못했어요.</dd>'}</dl></div>`).join('') : '<p class="mk-note">이 기간에는 크게 달랐던 날이 없어요.</p>'}`;
  }

  // ---- 일자별 지표 ----
  function buckets(rows) {
    const m = new Map();
    for (const r of rows) {
      const k = S.unit === 'd' ? r[0] : S.unit === 'w' ? add(r[0], -wd(r[0])) : r[0].slice(0, 7);
      if (!m.has(k)) m.set(k, []); m.get(k).push(r);
    }
    return [...m].map(([k, rs]) => ({ k, rs,
      label: S.unit === 'd' ? md(k) : S.unit === 'w' ? `${md(k)}~` : `${k.slice(2, 4)}.${+k.slice(5)}월`,
      title: S.unit === 'd' ? `${k} (${WD[wd(k)]})` : `${rs[0][0]} ~ ${rs[rs.length - 1][0]} (${rs.length}일)` }));
  }
  function dayView() {
    const rows = cut(D.days, S.from, S.to), cr = base(S.from, S.to, S.q, S.cmp, D.days[0][0]), prev = cr ? cut(D.days, ...cr) : [];
    const bs = buckets(rows), m = S.money, f = m ? won : int, u = m ? '원' : '건', ck = m ? 'a' : 'c', nk = m ? 'na' : 'nc';
    const kpi = (label, val, unit, d, sub, color) => `<div class="kpi"><div class="label">${color ? `<i style="background:${color}"></i>` : ''}${label}</div><div class="value">${val}<small style="font-size:.6em; font-weight:600;">${unit}</small></div>${d}<div class="sub">${sub}</div></div>`;
    const own = (b, rs) => { const c = sum(rs, b.c); return b.k === 'c' && c != null ? c - (sum(rs, XC) || 0) : c; }; // 신규 비중의 분모: 총판은 놀발에서 팔린 것만
    const missing = rows.filter((r) => r[3] == null || r[5] == null || r[7] == null || r[JOIN] == null).map((r) => md(r[0]));
    const odd = oddDays(rows);
    const wk = [...WD].map((_, i) => rows.filter((r) => wd(r[0]) === i)), wc = [[DAU, int], [JOIN, int], ...BIZ.map((b) => [b.a, won])];
    const wv = wk.map((rs) => wc.map(([i]) => avg(rs, i))), wmax = wc.map((_, j) => Math.max(...wv.map((v) => v[j] ?? -1)));
    const two = (x, y, c, t) => `<td${c ? ` class="${c}"` : ''}${t ? ` title="${t}"` : ''}>${x}<span class="mk-raw">${y || '&nbsp;'}</span></td>`, D1 = S.unit === 'd';
    const amt = (rs, ai, ci, c) => { const v = sum(rs, ai); return two(won(v), v == null ? '' : int(sum(rs, ci)) + '건', c, v == null ? '' : int(v) + '원'); };
    const cells = (rs, all) => { const many = all || !D1, e = rs.filter((x) => MAU.has(x[0])).pop(); return `${two(int(avg(rs, DAU)), many ? '하루 평균' : '')}${two(int(mau(rs)), many && e ? `${md(e[0])}까지` : '')}${two(int(yau(rs)), many && e ? `${md(e[0])}까지` : '')}${two(int(sum(rs, JOIN)), many ? `하루 ${int(avg(rs, JOIN))}` : '')}${BIZ.map((b) => amt(rs, b.a, b.c, 'g') + amt(rs, b.na, b.nc)).join('')}${two(won(tot(rs, 'a')), tot(rs, 'c') == null ? '' : int(tot(rs, 'c')) + '건', 'g', tot(rs, 'a') == null ? '' : int(tot(rs, 'a')) + '원')}`; };
    const fullLen = (b) => (S.unit === 'w' ? 7 : +monthEnd(b.k + '-01').slice(8)), part = (b) => (!D1 && b.rs.length < fullLen(b) ? `${b.rs.length}일치만` : '');
    const mEnd = rows.filter((x) => MAU.has(x[0])).pop(), mb = mEnd && moveMonth(mEnd[0], S.cmp === 'year' ? -12 : -1);
    root.querySelector('#mkBody').innerHTML = `
      <div class="mk-bar">${seg('q', [['7', '7일'], ['30', '30일'], ['m', '이번 달'], ['lm', '지난달'], ['y', '올해'], ['all', '전체']], S.q)}
        <input type="date" data-in="from" value="${S.from}" min="${D.days[0][0]}" max="${D.days[D.days.length - 1][0]}" aria-label="시작일"> ~ <input type="date" data-in="to" value="${S.to}" min="${D.days[0][0]}" max="${D.days[D.days.length - 1][0]}" aria-label="종료일">
        ${seg('unit', [['d', '일별'], ['w', '주별'], ['m', '월별']], S.unit)}
        <select data-in="cmp" aria-label="비교 기간"><option value="prev"${S.cmp === 'prev' ? ' selected' : ''}>직전 기간과 비교</option><option value="year"${S.cmp === 'year' ? ' selected' : ''}>작년 같은 기간과 비교</option></select></div>
      <p class="mk-note">${S.from} ~ ${S.to} (${span(S.from, S.to)}일) · ${cr ? `비교 ${cr[0]} ~ ${cr[1]}` : '비교할 이전 자료가 없어요 (시트는 2025년 1월 1일부터)'}${missing.length ? ` · 아직 다 입력되지 않은 날 ${missing.length > 5 ? missing.length + '일' : missing.join(', ')}` : ''}</p>
      <div class="mk-kpis k7">
        ${kpi('하루 평균 DAU', int(avg(rows, DAU)), '명', delta(avg(rows, DAU), avg(prev, DAU)), '')}
        ${kpi('MAU (DAU 누적)', int(mau(rows)), '명', delta(mau(rows), mb && MAU.get(mb)), mEnd ? `${+mEnd[0].slice(5, 7)}월 1~${+mEnd[0].slice(8)}일 DAU 합계<br>${S.cmp === 'year' ? '작년' : '지난달'} 같은 날짜까지와 비교` : '')}
        ${kpi('가입수', int(sum(rows, JOIN)), '명', delta(sum(rows, JOIN), sum(prev, JOIN)), `하루 평균 ${int(avg(rows, JOIN))}명`)}
        ${kpi('세 사업 합계', won(tot(rows, 'a')), '원', delta(tot(rows, 'a'), tot(prev, 'a')), `${int(tot(rows, 'c'))}건<br>신규 <b>${int(tot(rows, 'nc'))}건</b> · ${won(tot(rows, 'na'))}원`)}
        ${BIZ.map((b) => kpi(`${b.n} 거래액`, won(sum(rows, b.a)), '원', delta(sum(rows, b.a), sum(prev, b.a)), `${int(sum(rows, b.c))}건<br>신규 <b>${int(sum(rows, b.nc))}건</b> · ${won(sum(rows, b.na))}원<br>신규 비중 ${pct(sum(rows, b.nc) / own(b, rows))}${b.k === 'c' ? ' (놀발 판매분)' : ''}`, b.color)).join('')}
      </div>
      <div class="mk-bar">${seg('money', [['1', '금액으로 보기'], ['0', '건수로 보기']], m ? '1' : '0')}</div>
      <div class="mk-g2">
        <div class="card"><div class="mk-h"><h3>사업별 거래${m ? '액' : '건수'}</h3></div><div class="chart-box"><canvas id="mkC1" role="img" aria-label="사업별 거래 추이, 값은 아래 표에 있어요"></canvas></div></div>
        <div class="card"><div class="mk-h"><h3>사업별 신규 거래${m ? '액' : '건수'}</h3><small>시트의 「신규」 기준</small></div><div class="chart-box"><canvas id="mkC2" role="img" aria-label="사업별 신규 거래 추이, 값은 아래 표에 있어요"></canvas></div></div>
        <div class="card"><div class="mk-h"><h3>DAU</h3><small>${S.unit === 'd' ? '하루 방문자' : '하루 평균'}</small></div><div class="chart-box"><canvas id="mkC3" role="img" aria-label="DAU 추이, 값은 아래 표에 있어요"></canvas></div></div>
        <div class="card"><div class="mk-h"><h3>MAU (DAU 누적)</h3><small>매달 1일부터 더해요</small></div><div class="chart-box"><canvas id="mkC6" role="img" aria-label="DAU 누적 MAU 추이, 값은 아래 표에 있어요"></canvas></div></div>
        <div class="card"><div class="mk-h"><h3>가입수</h3></div><div class="chart-box"><canvas id="mkC4" role="img" aria-label="가입수 추이, 값은 아래 표에 있어요"></canvas></div></div>
        <div class="card"><div class="mk-h"><h3>요일별 하루 평균</h3><small>굵은 글씨가 가장 높은 요일</small></div><div class="table-scroll"><table style="min-width:420px;"><thead><tr><th>요일</th><th>DAU</th><th>가입수</th>${BIZ.map((b) => `<th>${b.n}</th>`).join('')}</tr></thead><tbody>${wv.map((v, i) => `<tr><td>${WD[i]}</td>${v.map((x, j) => `<td class="${x != null && x === wmax[j] ? 'top' : ''}">${wc[j][1](x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>
      </div>
      <div class="card" id="mkOdd">${oddCard(odd)}</div>
      <div class="card"><div class="mk-h"><h3>${{ d: '일자', w: '주', m: '월' }[S.unit]}별 표</h3><small>${D1 ? '맨 위 줄은 기간 전체예요. DAU는 하루 평균, MAU·YAU는 마지막 날까지 누적, 나머지는 합계예요.' : 'DAU는 하루 평균, MAU는 그 달 1일부터, YAU는 그해 1월 1일부터 누적, 가입수와 거래는 합계예요.'} 금액에 마우스를 올리면 원 단위까지 나와요.</small><button type="button" class="btn mk-sp" data-act="csvDay">엑셀용 CSV 내려받기</button></div>
        <div class="table-scroll"><table class="mk-t2"><thead><tr><th rowspan="2">${{ d: '날짜', w: '주 (월~일)', m: '월' }[S.unit]}</th><th rowspan="2">DAU${D1 ? '' : '<span class="mk-raw">하루 평균</span>'}</th><th rowspan="2">MAU<span class="mk-raw">DAU 월 누적</span></th><th rowspan="2">YAU<span class="mk-raw">DAU 연 누적</span></th><th rowspan="2">가입수${D1 ? '' : '<span class="mk-raw">합계</span>'}</th>${BIZ.map((b) => `<th class="g" colspan="2"><span class="mk-dot" style="background:${b.color}"></span>${b.n}</th>`).join('')}<th class="g" rowspan="2">세 사업 합계</th></tr>
          <tr class="g2">${BIZ.map(() => '<th class="g">전체</th><th>그중 신규</th>').join('')}</tr></thead>
          <tbody><tr class="sum">${two('기간 전체', `${rows.length}일`)}${cells(rows, true)}</tr>${bs.slice().reverse().map((b) => `<tr>${D1 ? two(`${long(b.k)} <span class="${wd(b.k) > 4 ? 'we' : ''}">${WD[wd(b.k)]}</span>`, '') : S.unit === 'w' ? two(`${long(b.rs[0][0])} ~ ${md(b.rs[b.rs.length - 1][0])}`, part(b)) : two(b.k.replace('-', '.'), part(b))}${cells(b.rs)}</tr>`).join('')}</tbody></table></div></div>
      <p class="mk-note"><b>기준</b> · 레저는 총판 상품을 뺀 금액이고, 총판은 놀발 판매분과 외부채널을 더한 금액이라 세 사업이 겹치지 않아요. 이 합계에는 총판 외부채널(이 기간 ${won(sum(rows, XA))}원)이 들어 있어, 외부채널을 뺀 시트의 「총 거래금액」보다 커요.<br>총판 신규는 놀발에서 팔린 것만 알 수 있어요. 외부채널은 시트에 신규 구분이 없어요. MAU는 시트 숫자를 쓰지 않고 그 달 1일부터, YAU는 그해 1월 1일부터 DAU를 더한 값이에요. 같은 사람이 여러 날 들어오면 여러 번 세므로 실제 방문자 수보다 커요. 「-」는 시트에 아직 입력되지 않은 칸이에요.</p>`;
    const L = bs.map((b) => b.label), T = bs.map((b) => b.title), n = (v) => f(v) + u;
    chart('mkC1', 'bar', L, BIZ.map((b) => bar(b.n, bs.map((x) => sum(x.rs, b[ck])), b.color, true)), n, f, T, true);
    chart('mkC2', 'bar', L, BIZ.map((b) => bar(b.n, bs.map((x) => sum(x.rs, b[nk])), b.color, true)), n, f, T, true);
    chart('mkC3', 'line', L, [line('DAU', bs.map((x) => avg(x.rs, DAU)), '#257DE0', bs.length === 1)], (v) => int(v) + '명', int, T);
    chart('mkC6', 'line', L, [line('MAU (DAU 누적)', bs.map((x) => mau(x.rs)), '#257DE0', bs.length === 1)], (v) => int(v) + '명', int, T);
    chart('mkC4', 'bar', L, [bar('가입수', bs.map((x) => sum(x.rs, JOIN)), '#257DE0')], (v) => int(v) + '명', int, T);
    root._csvDay = () => [['기간', '일수', 'DAU(하루 평균)', 'MAU(DAU 월 누적)', 'YAU(DAU 연 누적)', '가입수', ...BIZ.flatMap((b) => [`${b.n} 건수`, `${b.n} 거래액`, `${b.n} 신규 건수`, `${b.n} 신규 거래액`]), '총판 외부채널 건수', '총판 외부채널 거래액', '합계 건수', '합계 거래액'],
      ...bs.map((b) => [b.k, b.rs.length, avg(b.rs, DAU) == null ? null : Math.round(avg(b.rs, DAU)), mau(b.rs), yau(b.rs), sum(b.rs, JOIN), ...BIZ.flatMap((z) => [z.c, z.a, z.nc, z.na].map((i) => sum(b.rs, i))), sum(b.rs, XC), sum(b.rs, XA), tot(b.rs, 'c'), tot(b.rs, 'a')])];
  }

  // ---- 채널 분석 ----
  const METRIC = { amt: ['구매액', won, '원'], buy: ['구매 완료', int, '건'], first: ['첫 구매 (앱)', int, '건'], join: ['회원가입', int, '명'], inst: ['앱 설치', int, '건'], clk: ['광고 클릭', int, '회'], cost: ['광고비', won, '원'], roas: ['ROAS', (v) => pct(v, 0), ''] };
  function pack(rows) {
    const s = (i) => rows.reduce((a, r) => a + (r[i] || 0), 0);
    const o = { cost: s(2), clk: s(3), inst: s(4), join: s(5) + s(6), joinW: s(6), first: s(7), re: s(10), buyA: s(11), buyW: s(12), amtA: s(13), amtW: s(14) };
    o.buy = o.buyA + o.buyW; o.amt = o.amtA + o.amtW;
    const per = (n) => (o.cost && n ? o.cost / n : null);
    o.cpc = per(o.clk); o.cpj = per(o.join); o.cpb = per(o.buy); o.roas = o.cost ? o.amt / o.cost : null;
    o.appOnly = o.cost > 0 && !o.joinW && !o.buyW && !o.amtW;
    return o;
  }
  const group = (rows) => { const m = new Map(); for (const r of rows) { if (!m.has(r[1])) m.set(r[1], []); m.get(r[1]).push(r); } return m; };
  function chView() {
    if (!D.ch.length) { root.querySelector('#mkBody').innerHTML = '<div class="card mk-msg">에어브릿지 시트에 채널 자료가 없어요.</div>'; return; }
    const rows = cut(D.ch, S.cf, S.ct), cr = base(S.cf, S.ct, 'n', 'prev', D.chFrom), prev = cr ? cut(D.ch, ...cr) : [], pg = group(prev);
    const list = [...group(rows)].map(([k, rs]) => ({ k, ...pack(rs), was: cr ? pack(pg.get(k) || []).amt : null })), T = pack(rows), P = pack(prev);
    const paid = (rs) => pack(rs.filter((r) => rs.costly.has(r[1]))), mark = (rs) => { rs.costly = new Set(rs.filter((r) => r[2] > 0).map((r) => r[1])); return rs; };
    const R = paid(mark(rows)), RP = paid(mark(prev));
    list.forEach((x) => { x.share = T.amt ? x.amt / T.amt : 0; x.diff = x.was ? x.amt / x.was - 1 : null; });
    if (!S.touched) { const top = list.slice().sort((a, b) => b.amt - a.amt).filter((x) => x.k !== 'unattributed').slice(0, 3); S.sel = [0, 1, 2].map((i) => top[i]?.k || null); }
    const [mn, mf, mu] = METRIC[S.cm], ranked = list.filter((x) => x[S.cm]).sort((a, b) => b[S.cm] - a[S.cm]).slice(0, 12), mx = ranked[0]?.[S.cm] || 1;
    const COLS = [['cost', '광고비', int], ['clk', '클릭', int], ['cpc', '클릭당 비용', int], ['inst', '앱 설치', int], ['join', '가입', int], ['cpj', '가입당 비용', int], ['first', '첫 구매(앱)', int], ['re', '재구매(앱)', int], ['buy', '구매 완료', int], ['cpb', '구매당 비용', int], ['amt', '구매액', int], ['amtA', '앱 구매액', int], ['amtW', '웹 구매액', int], ['share', '비중', pct], ['roas', 'ROAS', (v) => pct(v, 0)], ['diff', '직전 대비', (v) => (v == null ? '-' : `<span class="${v >= 0 ? 'up' : 'dn'}">${v >= 0 ? '▲' : '▼'} ${pct(Math.abs(v), 0)}</span>`)]];
    const zero = (c, v) => (v === 0 && c === 'cost' ? '-' : null);
    const sorted = list.slice().sort((a, b) => S.sort === 'k' ? nameOf(a.k).localeCompare(nameOf(b.k), 'ko') * -S.dir : ((a[S.sort] ?? -Infinity) === (b[S.sort] ?? -Infinity) ? b.amt - a.amt : ((a[S.sort] ?? -Infinity) - (b[S.sort] ?? -Infinity)) * S.dir));
    const shown = S.all ? sorted : sorted.slice(0, 15), days = []; for (let d = S.cf; d <= S.ct; d = add(d, 1)) days.push(d);
    const color = (k) => { const i = S.sel.indexOf(k); return i < 0 ? '' : SLOT[i]; }, dot = (k) => (color(k) ? `<span class="mk-dot" style="background:${color(k)}"></span>` : '');
    const tile = (label, v, unit, d, sub) => `<div class="kpi"><div class="label">${label}</div><div class="value">${v}<small style="font-size:.6em; font-weight:600;">${unit}</small></div>${d}<div class="sub">${sub}</div></div>`;
    const sel = S.sel.filter(Boolean), selRows = rows.filter((r) => sel.includes(r[1])).sort((a, b) => (a[0] < b[0] ? 1 : a[0] > b[0] ? -1 : sel.indexOf(a[1]) - sel.indexOf(b[1])));
    const appOnly = list.filter((x) => x.appOnly).map((x) => nameOf(x.k));
    root.querySelector('#mkBody').innerHTML = `
      <div class="mk-bar">${seg('cq', [['7', '7일'], ['14', '14일'], ['30', '30일'], ['all', '전체']], S.cq)}
        <input type="date" data-in="cf" value="${S.cf}" min="${D.chFrom}" max="${D.chTo}" aria-label="시작일"> ~ <input type="date" data-in="ct" value="${S.ct}" min="${D.chFrom}" max="${D.chTo}" aria-label="종료일">
        <button type="button" class="btn mk-sp" data-act="csvRaw">로우 데이터 CSV 내려받기</button></div>
      <p class="mk-note">${S.cf} ~ ${S.ct} (${days.length}일) · ${cr ? `비교 ${cr[0]} ~ ${cr[1]}` : '비교할 이전 자료가 부족해요'} · 자료 있는 기간 ${D.chFrom} ~ ${D.chTo}</p>
      <div class="mk-kpis">
        ${tile('광고비', won(T.cost), '원', delta(T.cost, P.cost, true), `클릭 ${int(T.clk)}회`)}
        ${tile('ROAS', pct(R.roas, 0), '', delta(R.roas, RP.roas), '광고비가 잡힌 채널만')}
        ${tile('구매액', won(T.amt), '원', delta(T.amt, P.amt), `앱 ${won(T.amtA)} · 웹 ${won(T.amtW)}`)}
        ${tile('구매 완료', int(T.buy), '건', delta(T.buy, P.buy), `앱 ${int(T.buyA)} · 웹 ${int(T.buyW)}`)}
        ${tile('첫 구매', int(T.first), '건', delta(T.first, P.first), `앱만 집계 · 재구매 ${int(T.re)}건`)}
        ${tile('회원가입', int(T.join), '명', delta(T.join, P.join), `앱 설치 ${int(T.inst)}건`)}
      </div>
      <div class="mk-bar"><label>보는 값 <select data-in="cm">${Object.entries(METRIC).map(([k, v]) => `<option value="${k}"${k === S.cm ? ' selected' : ''}>${v[0]}</option>`).join('')}</select></label></div>
      <div class="mk-g2">
        <div class="card"><div class="mk-h"><h3>채널 순위 · ${mn}</h3><small>누르면 옆 그래프에 넣고 빼요 (3개까지)</small></div>
          ${ranked.length ? `<div class="mk-hb">${ranked.map((x) => `<button type="button" data-act="pick" data-v="${esc(x.k)}" aria-pressed="${!!color(x.k)}"><span class="n" title="${esc(x.k)}">${esc(nameOf(x.k))}</span><span class="b"><i style="width:${Math.max(0.5, x[S.cm] / mx * 72).toFixed(1)}%;${color(x.k) ? `background:${color(x.k)}` : ''}"></i>${mf(x[S.cm])}${mu}</span></button>`).join('')}</div>` : '<p class="mk-note">이 기간에는 값이 없어요.</p>'}</div>
        <div class="card"><div class="mk-h"><h3>고른 채널 일자별 ${mn}</h3></div>${sel.length ? '<div class="chart-box" style="height:360px;"><canvas id="mkC5" role="img" aria-label="고른 채널의 일자별 추이, 값은 아래 표에 있어요"></canvas></div>' : '<p class="mk-note">왼쪽에서 채널을 눌러 주세요.</p>'}</div>
      </div>
      <div class="card"><div class="mk-h"><h3>채널별 성과</h3><small>제목을 누르면 정렬 · 금액 단위 원</small><button type="button" class="btn mk-sp" data-act="csvCh">엑셀용 CSV 내려받기</button></div>
        <div class="table-scroll"><table><thead><tr>${[['k', '채널'], ...COLS].map(([k, n]) => `<th data-s="${k}" tabindex="0" aria-sort="${S.sort === k ? (S.dir < 0 ? 'descending' : 'ascending') : 'none'}">${n}${S.sort === k ? (S.dir < 0 ? ' ▼' : ' ▲') : ''}</th>`).join('')}</tr></thead><tbody>
          <tr class="sum"><td>전체 ${list.length}개 채널</td>${COLS.map(([k, , fm]) => `<td>${k === 'share' ? '100%' : k === 'diff' ? fm(P.amt ? T.amt / P.amt - 1 : null) : ['roas', 'cpc', 'cpj', 'cpb'].includes(k) ? fm(R[k]) : fm(T[k])}</td>`).join('')}</tr>
          ${shown.map((x) => `<tr><td><button type="button" class="mk-pick" data-act="pick" data-v="${esc(x.k)}">${dot(x.k)}${esc(nameOf(x.k))}${x.appOnly ? '<span class="mk-tag">앱 성과만</span>' : ''}${NAMES[x.k] ? `<span class="mk-raw">${esc(x.k)}</span>` : ''}</button></td>${COLS.map(([k, , fm]) => `<td>${zero(k, x[k]) || fm(x[k])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
        ${list.length > 15 ? `<p style="margin-top:12px;"><button type="button" class="btn" data-act="all">${S.all ? '15개만 보기' : `전체 ${list.length}개 채널 보기`}</button></p>` : ''}</div>
      ${sel.length ? `<div class="card"><div class="mk-h"><h3>고른 채널 일자별 로우</h3><small>${sel.map((k) => esc(nameOf(k))).join(', ')}</small></div><div class="table-scroll"><table><thead><tr><th>날짜</th><th style="text-align:left;">채널</th><th>광고비</th><th>클릭</th><th>앱 설치</th><th>가입(앱)</th><th>가입(웹)</th><th>첫 구매(앱)</th><th>재구매(앱)</th><th>구매(앱)</th><th>구매(웹)</th><th>구매액(앱)</th><th>구매액(웹)</th></tr></thead><tbody>${selRows.map((r) => `<tr><td>${long(r[0])} ${WD[wd(r[0])]}</td><td style="text-align:left;">${dot(r[1])}${esc(nameOf(r[1]))}</td>${[2, 3, 4, 5, 6, 7, 10, 11, 12, 13, 14].map((i) => `<td>${int(r[i])}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>` : ''}
      <p class="mk-note"><b>기준</b> · 에어브릿지가 채널에 연결한 성과라 일자별 지표의 실제 거래액과 다를 수 있어요. 광고비는 에어브릿지에 비용이 들어오는 매체만 있어요. 전체 줄의 ROAS와 비용은 광고비가 잡힌 채널만으로 계산해요.${appOnly.length ? `<br>「앱 성과만」 표시(${esc(appOnly.join(', '))})는 웹 가입·구매가 모두 0으로 들어오는 채널이에요. 웹 성과가 빠졌을 수 있어 ROAS가 낮게 보일 수 있어요.` : ''}<br>네이버 쇼핑검색은 시트의 「쇼검」 묶음에서 비용(naver.searchad)과 성과(navershopping)를 합친 값이에요. 시트에는 최근 30일만 남아서, 우리 저장소에 매일 밤 날짜별로 쌓아요.</p>`;
    if (sel.length) {
      const by = new Map(rows.map((r) => [r[0] + '|' + r[1], r])), has = new Set(rows.map((r) => r[0]));
      chart('mkC5', 'line', days.map(md), S.sel.map((k, i) => k && line(nameOf(k), days.map((d) => { const r = by.get(d + '|' + k); return r ? pack([r])[S.cm] : has.has(d) && S.cm !== 'roas' ? 0 : null; }), SLOT[i], days.length < 2)).filter(Boolean), (v) => mf(v) + mu, mf, days.map((d) => `${d} (${WD[wd(d)]})`));
    }
    root._csvCh = () => [['채널', '원래 이름', ...COLS.map((c) => c[1])], ...sorted.map((x) => [nameOf(x.k), x.k, ...COLS.map(([k]) => (x[k] == null ? null : ['share', 'roas', 'diff'].includes(k) ? +x[k].toFixed(4) : Math.round(x[k])))])];
    root._csvRaw = () => [['날짜', '채널', '원래 이름', '광고비', '클릭', '앱 설치', '가입(앱)', '가입(웹)', '첫 구매(앱)', '첫 구매액(앱)', '재구매액(앱)', '재구매(앱)', '구매(앱)', '구매(웹)', '구매액(앱)', '구매액(웹)'], ...rows.map((r) => [r[0], nameOf(r[1]), r[1], ...r.slice(2)])];
  }

  function draw() {
    const keep = [...root.querySelectorAll('.table-scroll')].map((x) => x.scrollLeft);
    Object.keys(charts).forEach((k) => { charts[k].destroy(); delete charts[k]; });
    root.innerHTML = `<div class="mk-bar"><div class="mk-view">${seg('view', [['day', '일자별 지표'], ['ch', '채널 분석 (에어브릿지)']], S.view)}</div>
      <span class="mk-note" style="margin:0;">${new Date(D.sheetAt || Date.now()).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })} 시트 기준 · 위쪽 조회기간·공급사 필터와 상관없이 전체 사업 기준이에요</span>
      <button type="button" class="btn mk-sp" data-act="reload">새로 불러오기</button></div>${D.lost?.some((x) => x !== '변동 사유') ? `<p class="mk-warn" role="alert">마케팅 시트에서 ${esc(D.lost.filter((x) => x !== '변동 사유').join(', '))} 탭을 읽지 못해 우리 저장소에 쌓아 둔 자료를 보여 드려요. 시트가 지워졌거나 공유가 바뀌었는지 확인해 주세요.</p>` : ''}${D.saved ? '' : '<p class="mk-warn" role="alert">저장소에 연결되지 않아 지금은 시트 값만 보여 드려요. 새 자료가 저장되지 않고 있어요.</p>'}<div id="mkBody"></div>`;
    (S.view === 'day' ? dayView : chView)();
    root.querySelectorAll('.table-scroll').forEach((x, i) => { if (keep[i]) x.scrollLeft = keep[i]; });
  }
  function save(name, table) {
    const cell = (v) => { let s = v == null ? '' : String(v); if (typeof v === 'string' && /^[=+\-@]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + table.map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  async function load() {
    if (busy) return; busy = true;
    if (!D) root.innerHTML = '<div class="card mk-msg" role="status">마케팅 시트를 불러오는 중이에요…</div>';
    try {
      const j = await (await fetch(API, { signal: AbortSignal.timeout(45000) })).json();
      if (!j.ok) throw new Error(j.error || '불러오지 못했어요.');
      if (!j.days.length) throw new Error('시트에 일자별 자료가 없어요.');
      D = j; D.at = new Map(D.days.map((r) => [r[0], r])); buildMau();
      if (S.q) [S.from, S.to] = quick(S.q, lastFull(), D.days[0][0]);
      if (S.cq && D.ch.length) [S.cf, S.ct] = quick(S.cq, D.chTo, D.chFrom);
      draw();
    } catch (e) {
      const m = e.name === 'TimeoutError' ? '응답이 늦어요. 잠시 뒤 다시 눌러 주세요.' : e.message === 'Failed to fetch' ? '서버에 연결하지 못했어요. 인터넷 연결을 확인해 주세요.' : e.message;
      if (D) { draw(); root.insertAdjacentHTML('afterbegin', `<p class="mk-note dn" role="alert">새로 불러오지 못해 앞서 받은 자료를 보여 드려요. ${esc(m)}</p>`); }
      else root.innerHTML = `<div class="card mk-msg err" role="alert">${esc(m)}<br><br><button type="button" class="btn" data-act="reload">다시 불러오기</button></div>`;
    } finally { busy = false; }
  }
  const sortBy = (k) => { if (S.sort === k) S.dir *= -1; else { S.sort = k; S.dir = -1; } draw(); };
  root.addEventListener('click', (e) => {
    const h = e.target.closest('th[data-s]'); if (h) return sortBy(h.dataset.s);
    const b = e.target.closest('[data-act]'); if (!b) return;
    const v = b.dataset.v, act = b.dataset.act;
    if (act === 'reload') return load();
    if (act === 'csvDay') return save(`일자별지표_${S.from}_${S.to}.csv`, root._csvDay());
    if (act === 'csvCh') return save(`채널별성과_${S.cf}_${S.ct}.csv`, root._csvCh());
    if (act === 'csvRaw') return save(`에어브릿지_로우_${S.cf}_${S.ct}.csv`, root._csvRaw());
    if (act === 'view') S.view = v;
    if (act === 'q') { S.q = v; [S.from, S.to] = quick(v, lastFull(), D.days[0][0]); if (v === 'y' || v === 'all') { if (S.unit === 'd') S.unit = v === 'y' ? 'w' : 'm'; } }
    if (act === 'cq') { S.cq = v; [S.cf, S.ct] = quick(v, D.chTo, D.chFrom); }
    if (act === 'unit') S.unit = v;
    if (act === 'money') S.money = v === '1';
    if (act === 'all') S.all = !S.all;
    if (act === 'pick') { S.touched = true; const i = S.sel.indexOf(v), free = S.sel.indexOf(null); if (i >= 0) S.sel[i] = null; else S.sel[free >= 0 ? free : 2] = v; }
    draw();
    root.querySelector(`[data-act="${act}"][data-v="${window.CSS.escape(v || '')}"]`)?.focus({ preventScroll: true });
  });
  root.addEventListener('keydown', (e) => { const h = e.target.closest('th[data-s]'); if (h && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); sortBy(h.dataset.s); root.querySelector(`th[data-s="${h.dataset.s}"]`)?.focus({ preventScroll: true }); } });
  root.addEventListener('change', (e) => {
    const k = e.target.dataset.in, v = e.target.value; if (!k) return;
    if (k === 'cmp' || k === 'cm') S[k] = v;
    else {
      const [a, b, q, lo, hi] = k === 'from' || k === 'to' ? ['from', 'to', 'q', D.days[0][0], D.days[D.days.length - 1][0]] : ['cf', 'ct', 'cq', D.chFrom, D.chTo];
      if (!v) return draw();
      S[k] = v < lo ? lo : v > hi ? hi : v; S[q] = '';
      if (S[a] > S[b]) S[k === a ? b : a] = S[k];
    }
    draw();
  });
  document.getElementById('tabs').addEventListener('click', (e) => { if (e.target.closest('.tab')?.dataset.tab === 'mktday' && !D) load(); });
})();
