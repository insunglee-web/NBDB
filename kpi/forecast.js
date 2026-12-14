// 이번 달 거래액·매출 예상 (NBDB 월별 KPI) — 브라우저와 Node(검증)에서 같이 쓴다.
//   StayForecast.run({ rows, promos, pkNames, asOf }) → { gmv, gmvLow, gmvHigh, rev, revLow, revHigh, items, check, … }
//   rows: 예약 { created, checkout, cancelDate (Date), price, profit, cancelled, stay } · promos: /api/promotions items · pkNames: { PK: 숙소명 }
//   거래액(예약 생성일·취소 포함) = 지금까지 + 공구별 남은 몫 + 공구 외 평소 판매
//   매출(체크아웃일·취소 제외·VAT 별도) = 이미 잡힌 예약 × 안 취소되고 남는 비율 + 남은 거래액 × 그달 매출이 되는 비율
(function (root) {
  const DAY = 864e5, PAST_DAYS = 130, RERUN_DAYS = 60, BASE_DAYS = 28;
  const key = (s) => String(s || '').toLowerCase().replace(/\[[^\]]*\]/g, '').replace(/[\s()\[\]{}·.,\/_\-&+]/g, '');
  const GENERIC = /^(리조트|호텔|펜션|풀빌라|전지점|기획전|공구|플스|웹투어|제주|부산|양평|양양|여수|강릉|속초|경주|아산|평창|단양|서울|가평|프리모)$/;
  const day = (s) => { const [y, m, d] = s.split('-').map(Number); return +new Date(y, m - 1, d); };
  const sum = (a, f) => { let s = 0; for (const x of a) s += f(x); return s; };
  const quant = (a, q) => { if (!a.length) return 0; const b = [...a].sort((x, y) => x - y), i = (b.length - 1) * q, l = Math.floor(i); return b[l] + (b[Math.min(l + 1, b.length - 1)] - b[l]) * (i - l); };
  const median = (a) => quant(a, 0.5);
  const man = (n) => Math.round(n / 1e4).toLocaleString('ko-KR') + '만';
  const md = (s) => `${+s.slice(5, 7)}/${+s.slice(8, 10)}`;
  // 대표값: 처음 하는 공구 = 최근 공구의 중간값, 재진행 = 직전의 절반. 아래·위는 범위용
  const CASES = { mid: { typ: median, rerun: 0.5 }, low: { typ: (a) => quant(a, 0.25), rerun: 0.2 }, high: { typ: (a) => (a.length ? sum(a, (x) => x) / a.length : 0), rerun: 1 } };

  function matcher(p, pkNames) {
    const names = String(p.pk || '').split(/[,\s]+/).map((k) => pkNames[k]).filter(Boolean).map(key).filter((k) => k.length >= 3);
    const words = (String(p.facility || '').replace(/\([^)]*\)?/g, ' ').match(/[가-힣]+|[A-Za-z]{2,}/g) || [])
      .map((w) => w.replace(/(리조트|호텔|전지점|지점)$/g, '')).filter((w) => w.length >= 2 && !GENERIC.test(w)).map(key);
    return names.length ? (k) => names.includes(k) : (k) => words.some((w) => k.includes(w));
  }

  function prepare(rows) {
    const keys = new Map();
    const k = (s) => { let v = keys.get(s); if (v === undefined) keys.set(s, v = key(s)); return v; };
    let f = 0, p = 0;
    for (const r of rows) if (!r.cancelled) { f += r.profit || 0; p += r.price || 0; }
    const rate = p ? f / p : 0;
    // 취소된 예약은 수수료가 0으로 바뀌어 있어, 취소 전 시점을 되돌려 볼 때는 평균 수수료율로 채운다
    return rows.filter((r) => r.created).map((r) => ({ c: +r.created, o: r.checkout ? +r.checkout : 0, x: r.cancelled ? (r.cancelDate ? +r.cancelDate : +r.created) : Infinity,
      price: r.price || 0, fee: (r.cancelled ? Math.max(r.profit || 0, (r.price || 0) * rate) : r.profit || 0) / 1.1, k: k(r.stay) })).sort((a, b) => a.c - b.c);
  }

  function core(all, promos, pkNames, asOf) {
    const at = new Date(asOf), y = at.getFullYear(), m = at.getMonth(), mStart = +new Date(y, m, 1), mEnd = +new Date(y, m + 1, 1);
    const known = all.filter((r) => r.c <= asOf);
    const recent = known.filter((r) => asOf - r.c < (PAST_DAYS + 20) * DAY), names = [...new Set(recent.map((r) => r.k))];

    // 공구 일정 (취소·불가·미정 제외, 같은 숙소가 겹쳐 두 번 적힌 건 하나로)
    const evs = [];
    for (const p of promos) {
      if (!/공구/.test(p.type || '') || !p.start || /취소|불가|미뤄|미정/.test((p.confirm || '') + (p.setting || ''))) continue;
      const from = day(p.start), to = day(p.end || p.start) + DAY;
      if (asOf - from > PAST_DAYS * DAY || from >= mEnd) continue;
      const stays = new Set(names.filter(matcher(p, pkNames))), word = key(p.facility).slice(0, 2);
      if (evs.some((e) => e.from < to && from < e.to && ([...stays].some((s) => e.stays.has(s)) || e.word === word))) continue;
      const win = recent.filter((r) => r.c >= from && r.c < to && stays.has(r.k));
      evs.push({ name: p.facility, start: p.start, end: p.end || p.start, from, to, stays, word, win, amt: sum(win, (r) => r.price) });
    }
    const past = evs.filter((e) => e.to <= asOf && e.amt > 0), amts = past.map((e) => e.amt);

    // 공구 외 평소 판매: 최근 4주에서 공구 기간의 그 숙소 예약을 뺀 하루 평균
    const inEv = new Set(evs.flatMap((e) => e.win));
    const perDay = sum(known.filter((r) => asOf - r.c < BASE_DAYS * DAY && !inEv.has(r)), (r) => r.price) / BASE_DAYS;
    const days = (mEnd - asOf) / DAY, base = perDay * days, now = sum(known.filter((r) => r.c >= mStart), (r) => r.price);

    const part = (a, b) => Math.max(0, Math.min(b, mEnd) - a) / Math.max(1, b - a); // 이번 달에 들어오는 날짜 비율
    const left = (cs) => evs.filter((e) => e.to > asOf).map((e) => {
      const prev = past.filter((q) => e.from - q.to < RERUN_DAYS * DAY && [...q.stays].some((s) => e.stays.has(s))).sort((a, b) => b.from - a.from)[0];
      const plan = prev ? prev.amt * cs.rerun : cs.typ(amts);
      const planWhy = prev ? `직전 공구(${md(prev.start)}~${md(prev.end)}) ${man(prev.amt)}의 절반` : `최근 공구 ${past.length}건의 중간값 ${man(cs.typ(amts))}`;
      const o = { name: e.name, start: e.start, end: e.end };
      if (e.from > asOf) return { ...o, state: '예정', so: 0, left: plan * part(e.from, e.to), why: planWhy + (e.to > mEnd ? ' · 이번 달 날짜만큼만' : '') };
      const gone = asOf - e.from;
      // 지난 공구들이 같은 시간이 지났을 때보다 몇 배로 끝났는지
      const ratios = past.map((q) => { const s = sum(q.win.filter((r) => r.c - q.from <= gone), (r) => r.price); return s > q.amt * 0.03 ? q.amt / s : 0; }).filter(Boolean);
      const mult = ratios.length ? median(ratios) : 1, w = Math.min(1, gone / DAY); // 첫날은 지금 속도와 계획값을 섞는다
      const total = Math.max(e.amt, w * e.amt * Math.min(mult, 5) + (1 - w) * plan);
      return { ...o, state: '진행 중', so: e.amt, left: (total - e.amt) * part(asOf, e.to), why: (w < 1 ? `시작한 지 하루가 안 돼 지금 속도와 ${planWhy}을 섞음` : `지난 공구는 이때보다 ${mult.toFixed(1)}배로 끝남`) };
    }).filter((i) => i.left > 0 || i.so > 0);
    const items = left(CASES.mid), ev = (c) => sum(left(c), (i) => i.left);
    const gLeft = base + sum(items, (i) => i.left);

    // 매출: 지난 12개월이 같은 날짜·시각에 어땠는지로 남는 비율·전환 비율을 구한다
    const keep = [], conv = [];
    for (let i = 1; i <= 12; i++) {
      const a = +new Date(y, m - i, 1), b = +new Date(y, m - i + 1, 1), t = Math.min(a + (asOf - mStart), b - DAY);
      let on = 0, ok = 0, add = 0, g = 0;
      for (const r of known) {
        if (r.c >= b) break;
        const out = r.o >= a && r.o < b;
        if (out && r.o > t && r.c <= t && r.x > t) { on += r.fee; if (r.x > asOf) ok += r.fee; }
        if (r.c > t) { g += r.price; if (out && r.x > asOf) add += r.fee; }
      }
      if (on) keep.push(ok / on); if (g) conv.push(add / g);
    }
    const book = known.filter((r) => r.o >= mStart && r.o < mEnd && r.x > asOf);
    const used = sum(book.filter((r) => r.o <= asOf), (r) => r.fee), open = sum(book.filter((r) => r.o > asOf), (r) => r.fee);
    const kp = keep.length ? median(keep) : 1, cv = median(conv);
    return { asOf: at, month: m, gmvNow: now, gmvLeft: gLeft, gmv: now + gLeft, gmvLow: now + base + ev(CASES.low), gmvHigh: now + base + Math.max(ev(CASES.high), sum(items, (i) => i.left)),
      base, perDay, days, items, past: past.length, used, open, keep: kp, conv: cv, add: gLeft * cv, rev: used + open * kp + gLeft * cv };
  }

  function run({ rows, promos, pkNames, asOf }) {
    const all = prepare(rows), ps = [...promos].sort((a, b) => String(a.start).localeCompare(String(b.start))), t0 = +asOf;
    const out = core(all, ps, pkNames || {}, t0), y = asOf.getFullYear(), m = asOf.getMonth(), mStart = +new Date(y, m, 1);
    // 같은 방식으로 지난달들을 같은 날짜에 예상했다면 얼마나 빗나갔는지
    out.check = [];
    for (let i = 1; i <= 6; i++) {
      const a = +new Date(y, m - i, 1), b = +new Date(y, m - i + 1, 1);
      const f = core(all, ps, pkNames || {}, Math.min(a + (t0 - mStart), b - DAY));
      out.check.push({ y: new Date(a).getFullYear(), m: new Date(a).getMonth(), past: f.past, gmv: f.gmv, gmvReal: sum(all.filter((r) => r.c >= a && r.c < b), (r) => r.price),
        rev: f.rev, revReal: sum(all.filter((r) => r.o >= a && r.o < b && r.x === Infinity), (r) => r.fee) });
    }
    out.gmvCheck = out.check.filter((c) => c.past >= 3); // 공구 일정이 등록돼 있던 달만 비교가 된다
    out.revErr = sum(out.check, (c) => Math.abs(c.rev / c.revReal - 1)) / out.check.length;
    out.revLow = Math.max(out.used, out.rev * (1 - out.revErr)); out.revHigh = out.rev * (1 + out.revErr);
    return out;
  }
  root.StayForecast = { run };
})(typeof window !== 'undefined' ? window : globalThis);
