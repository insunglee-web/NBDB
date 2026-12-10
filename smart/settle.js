// 18 스마트스토어 › 정산 확인: 네이버 스마트스토어 정산내역 엑셀(PaySettleDetail)을 올리면
// 어드민 예약(DERIVED, 채널 주문번호)과 대조해 요약을 보여 주고 결과 엑셀을 내려준다.
// 파일은 이 브라우저 안에서만 읽는다(서버로 보내지 않음). 구매자명은 읽지 않는다.
(() => {
  const $ = (id) => document.getElementById(id);
  const NEED = ['주문번호', '상품주문번호', '상품명', '정산기준일', '정산예정일', '정산완료일', '정산기준금액(A)', 'Npay 수수료(B)', '매출연동 수수료 합계(C)', '무이자할부 수수료(D)', '정산상태'];
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const won = (n) => Math.round(n || 0).toLocaleString('ko-KR');
  const sign = (n) => (n > 0 ? '+' : '') + won(n);
  const num = (v) => (v === null || v === undefined || v === '' ? 0 : +String(v).replace(/,/g, '') || 0);
  const pad = (n) => String(n).padStart(2, '0');
  const ymd = (d) => (d instanceof Date ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` : String(d || '').replace(/\./g, '-').slice(0, 10));
  let last = null; // { name, wb }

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

  // 정산 파일 → [{주문번호, 상품주문번호, …, A, B, C, D}]
  function readSettle(wb) {
    for (const name of wb.SheetNames) {
      const aoa = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: '' });
      const hi = aoa.findIndex((r) => r.some((c) => String(c).trim() === '상품주문번호'));
      if (hi < 0) continue;
      const H = aoa[hi].map((h) => String(h).trim());
      const miss = NEED.filter((h) => !H.includes(h));
      if (miss.length) throw new Error(`정산 파일에 이 칸이 없어요: ${miss.join(', ')}`);
      const at = (r, h) => r[H.indexOf(h)];
      return aoa.slice(hi + 1).filter((r) => String(at(r, '상품주문번호')).trim()).map((r) => {
        const A = num(at(r, '정산기준금액(A)')), B = num(at(r, 'Npay 수수료(B)')), C = num(at(r, '매출연동 수수료 합계(C)')), D = num(at(r, '무이자할부 수수료(D)'));
        return {
          order: String(at(r, '주문번호')).trim(), item: String(at(r, '상품주문번호')).trim(), name: String(at(r, '상품명')),
          base: ymd(at(r, '정산기준일')), due: ymd(at(r, '정산예정일')), done: ymd(at(r, '정산완료일')), state: String(at(r, '정산상태')).trim(),
          A, fee: B + C + D, dep: A + B + C + D,
        };
      });
    }
    throw new Error('「상품주문번호」 칸이 있는 시트를 찾지 못했어요. 스마트스토어 정산내역 엑셀이 맞는지 확인해 주세요.');
  }

  function compare(S) {
    const ss = DERIVED.filter((d) => SMART_CH.test(d.salesCh || ''));
    const noKey = !ss.some((d) => d.chOrder);
    const by = new Map();
    for (const d of ss) if (d.chOrder) by.set(d.chOrder, [...(by.get(d.chOrder) || []), d]);
    const used = new Set();
    const res = S.map((s) => {
      const bs = by.get(s.item) || by.get(s.order) || [];
      const r = { s, bs, issues: [], notes: [] };
      if (!bs.length) { r.issues.push('어드민에 없음'); return r; }
      bs.forEach((d) => used.add(d));
      const live = bs.filter((d) => !d.cancelled), use = live.length ? live : bs;
      r.price = use.reduce((a, d) => a + d.price, 0);
      r.fee = use.reduce((a, d) => a + (d.chFee || 0), 0);
      r.dep = use.reduce((a, d) => a + (d.chDeposit || 0), 0);
      r.status = [...new Set(bs.map((d) => d.status))].join(', ');
      if (s.state !== '일반정산') { r.issues.push(`정산상태 「${s.state}」 ${sign(s.A)}원 → 어드민 반영 확인`); return r; }
      if (!live.length) r.issues.push('정산됐는데 어드민은 취소');
      if (Math.abs(r.price - s.A) >= 1) r.issues.push(`어드민 판매가가 ${sign(r.price - s.A)}원 (네이버 정산기준금액과 다름)`);
      else if (r.fee && Math.abs(r.fee + s.fee) > 2) r.issues.push(`수수료 다름 (어드민 ${sign(r.fee + s.fee)}원)`);
      else if (Math.abs(r.fee + s.fee) >= 1) r.notes.push('수수료 1원 차이 (반올림)');
      if (!r.fee && !r.dep) r.issues.push('어드민 채널 수수료·입금액 비어 있음');
      if (live.length && !live.some((d) => d.status === '사용 완료')) {
        const co = live.map((d) => ymd(d.checkout)).sort().pop();
        const st = [...new Set(live.map((d) => d.status))].join('/');
        if (co >= (s.done || s.due)) r.notes.push(`숙박 전 정산 (체크아웃 ${co}, 어드민 ${st} 정상)`);
        else r.issues.push(`체크아웃이 지났는데 어드민은 아직 ${st}`);
      }
      return r;
    });
    const lo = S.map((s) => s.base).filter(Boolean).sort()[0] || '', hi = S.map((s) => s.done || s.due).filter(Boolean).sort().pop() || '';
    const extra = ss.filter((d) => !used.has(d) && !d.cancelled && d.checkout && ymd(d.checkout) >= lo && ymd(d.checkout) <= hi)
      .sort((a, b) => a.checkout - b.checkout);
    return { res, extra, lo, hi, noKey };
  }

  function workbook(fileName, S, { res, extra, lo, hi }) {
    const wb = XLSX.utils.book_new();
    const add = (name, aoa, widths) => {
      const ws = XLSX.utils.aoa_to_sheet(aoa);
      ws['!cols'] = widths.map((wch) => ({ wch }));
      for (const a in ws) if (ws[a] && ws[a].t === 'n' && Math.abs(ws[a].v) >= 1000) ws[a].z = '#,##0';
      XLSX.utils.book_append_sheet(wb, ws, name);
    };
    const bad = res.filter((r) => r.issues.length), cnt = (f) => res.filter(f).length;
    const ok = res.filter((r) => r.bs.length && r.s.state === '일반정산');
    add('요약', [
      ['스마트스토어 정산내역 ↔ 놀발 어드민 대조', `${ymd(new Date())} 확인`], ['정산 파일', fileName], [],
      ['정산 건수', S.length], ['어드민에서 찾음 (채널 주문번호)', cnt((r) => r.bs.length)], ['모두 일치', res.length - bad.length], ['확인 필요', bad.length],
      ['  └ 어드민 판매가가 네이버와 다름', cnt((r) => r.issues.some((i) => i.includes('판매가')))], ['  └ 어드민에 없음', cnt((r) => r.issues.includes('어드민에 없음'))],
      ['참고: 숙박 전 정산 (어드민 예약 확정, 정상)', cnt((r) => r.notes.some((n) => n.includes('숙박 전')))], ['참고: 수수료 1원 반올림 차이', cnt((r) => r.notes.some((n) => n.includes('반올림')))], [],
      ['정산기준금액 합계 (A)', S.reduce((a, s) => a + s.A, 0)], ['수수료 합계 (B+C+D)', S.reduce((a, s) => a + s.fee, 0)], ['정산 입금 합계', S.reduce((a, s) => a + s.dep, 0)],
      ['어드민 판매가 합계 (찾은 일반정산 건)', ok.reduce((a, r) => a + r.price, 0)], ['어드민 채널 입금금액 합계 (찾은 일반정산 건)', ok.reduce((a, r) => a + r.dep, 0)], [],
      ['참고: 정산 파일에 없는 스마트스토어 예약', extra.length], ['', `체크아웃 ${lo} ~ ${hi}, 취소 아님. 아직 정산 전이거나 파일 기간 밖일 수 있어요.`],
    ], [40, 60]);
    const join = (r, f) => [...new Set(r.bs.map(f))].join(', ');
    add('대조', [
      ['결과', '확인할 점', '참고', '주문번호', '상품주문번호', '상품명', '정산상태', '정산기준일', '정산완료일', '정산기준금액(A)', '어드민 판매가', '수수료(B+C+D)', '어드민 채널 수수료', '정산 입금', '어드민 채널 입금금액', '어드민 진행상태', '놀발 예약번호', '숙소명', '체크인', '체크아웃'],
      ...res.map((r) => [r.issues.length ? '확인 필요' : '일치', r.issues.join(' / '), r.notes.join(' / '), r.s.order, r.s.item, r.s.name, r.s.state, r.s.base, r.s.done,
        r.s.A, r.price ?? '', -r.s.fee, r.fee ?? '', r.s.dep, r.dep ?? '', r.status || '', join(r, (d) => d.bookingNo), join(r, (d) => d.stay), join(r, (d) => ymd(d.checkin)), join(r, (d) => ymd(d.checkout))]),
    ], [10, 40, 38, 18, 18, 40, 10, 11, 11, 13, 13, 12, 14, 12, 15, 14, 22, 30, 11, 11]);
    add('정산 파일에 없는 예약', [
      ['채널 주문번호', '놀발 예약번호', '진행상태', '숙소명', '상품명', '주문일', '체크인', '체크아웃', '판매가', '채널 수수료', '채널 입금금액'],
      ...extra.map((d) => [d.chOrder, d.bookingNo, d.status, d.stay, d.product, ymd(d.created), ymd(d.checkin), ymd(d.checkout), d.price, d.chFee, d.chDeposit]),
    ], [18, 22, 10, 30, 40, 11, 11, 11, 12, 12, 14]);
    return wb;
  }

  function show(fileName, S, out) {
    const { res, extra, noKey } = out;
    const bad = res.filter((r) => r.issues.length), cnt = (f) => res.filter(f).length;
    const diff = bad.filter((r) => r.issues.some((i) => i.includes('판매가')));
    const gap = diff.reduce((a, r) => a + (r.price - r.s.A), 0);
    const pre = cnt((r) => r.notes.some((n) => n.includes('숙박 전')));
    const card = (l, v, d, cls) => `<div class="kpi${cls ? ' ' + cls : ''}"><div class="label">${l}</div><div class="value">${v}</div><div class="delta flat">${d}</div></div>`;
    const kinds = new Map();
    for (const r of bad) for (const i of r.issues) { const k = /판매가/.test(i) ? '판매가 다름' : /수수료/.test(i) ? '수수료 다름' : /정산상태/.test(i) ? '정산 후 취소 등' : i.replace(/ \(.*\)/, ''); kinds.set(k, (kinds.get(k) || 0) + 1); }
    $('smStMsg').textContent = '';
    $('smStOut').innerHTML = `
      <p class="sm-help" style="margin:0 0 10px;"><b>${esc(fileName)}</b> · 정산 ${S.length}건을 어드민 예약과 스마트스토어 주문번호로 대조했어요.${noKey ? ' <b style="color:var(--coral)">어드민 예약에 채널 주문번호가 아직 없어요. 맨 위 새로고침을 누른 뒤 다시 올려 주세요.</b>' : ''}</p>
      <div class="sm-kpis">
        ${card('정산 건수', S.length + '건', `입금 ${won(S.reduce((a, s) => a + s.dep, 0))}원`)}
        ${card('어드민에서 찾음', cnt((r) => r.bs.length) + '건', `못 찾음 ${cnt((r) => !r.bs.length)}건`)}
        ${card('모두 일치', res.length - bad.length + '건', '금액·수수료·상태')}
        ${card('확인 필요', bad.length + '건', bad.length ? [...kinds].map(([k, n]) => `${k} ${n}건`).join(' · ') : '없음', bad.length ? 'sm-warn' : '')}
        ${card('판매가 차이 합계', diff.length ? sign(gap) + '원' : '0원', diff.length ? `어드민이 네이버보다 · ${diff.length}건` : '')}
        ${card('숙박 전 정산', pre + '건', '어드민 예약 확정, 정상')}
      </div>
      ${bad.length ? `<div class="sm-card"><h3>확인할 주문 ${bad.length}건</h3><div class="sm-scroll"><table><thead><tr><th>확인할 점</th><th>상품주문번호</th><th>숙소·상품</th><th>정산완료일</th><th class="r">네이버 정산기준</th><th class="r">어드민 판매가</th><th>어드민 상태</th></tr></thead><tbody>
        ${bad.map((r) => `<tr><td class="wrap">${esc(r.issues.join(' / '))}</td><td>${esc(r.s.item)}</td><td class="wrap">${esc(r.bs.length ? [...new Set(r.bs.map((d) => d.stay))].join(', ') : r.s.name)}</td><td>${esc(r.s.done)}</td><td class="r">${won(r.s.A)}</td><td class="r">${r.price == null ? '-' : won(r.price)}</td><td>${esc(r.status || '-')}</td></tr>`).join('')}
      </tbody></table></div></div>` : '<p class="sm-help">확인할 주문이 없어요. 모두 일치해요.</p>'}
      ${extra.length ? `<p class="sm-help">참고: 같은 기간에 체크아웃한 스마트스토어 예약 중 정산 파일에 없는 것 ${extra.length}건 — 아직 정산 전이거나 파일 기간 밖일 수 있어요(엑셀 셋째 시트).</p>` : ''}
      <button class="btn" type="button" id="smStAgain">결과 엑셀 다시 받기</button>`;
  }

  async function run(file) {
    if (!file) return;
    const msg = $('smStMsg');
    if (!DERIVED.length) { msg.textContent = '어드민 예약 내역을 아직 불러오는 중이에요. 잠시 뒤 다시 올려 주세요.'; return; }
    msg.textContent = '대조하는 중…';
    try {
      await loadXlsx();
      const S = readSettle(XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true }));
      if (!S.length) throw new Error('정산 파일에 주문이 없어요.');
      const out = compare(S);
      const name = `스마트스토어_정산대조_${ymd(new Date()).replace(/-/g, '')}.xlsx`;
      last = { name, wb: workbook(file.name, S, out) };
      show(file.name, S, out);
      XLSX.writeFile(last.wb, name);
    } catch (e) { msg.textContent = String(e.message || e); }
    $('smStFile').value = '';
  }

  document.addEventListener('change', (e) => { if (e.target && e.target.id === 'smStFile') run(e.target.files[0]); });
  document.addEventListener('click', (e) => { if (e.target && e.target.id === 'smStAgain' && last) XLSX.writeFile(last.wb, last.name); });
  const drop = () => $('smStDrop');
  document.addEventListener('dragover', (e) => { if (drop() && drop().contains(e.target)) { e.preventDefault(); drop().classList.add('on'); } });
  document.addEventListener('dragleave', (e) => { if (drop() && e.target === drop()) drop().classList.remove('on'); });
  document.addEventListener('drop', (e) => {
    if (!drop() || !drop().contains(e.target)) return;
    e.preventDefault(); drop().classList.remove('on');
    run(e.dataTransfer.files[0]);
  });
})();
