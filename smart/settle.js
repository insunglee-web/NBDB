// 18 스마트스토어 › 정산 확인: 스마트스토어센터 「판매관리 › 구매확정내역」 엑셀을 올리면
// 고른 달(옵션정보 U열의 날짜 = 체크인)만 골라 어드민 예약(DERIVED, 채널 주문번호)과 대조하고,
// 요약은 화면에, 결과는 엑셀로 내려준다.
// 파일은 이 브라우저 안에서만 읽는다(서버로 보내지 않음). 구매자명·구매자ID·수취인명은 읽지 않는다.
// 네이버가 비밀번호(1234)를 건 파일은 여기서 1234로 풀어서 읽는다(MS-OFFCRYPTO Agile, WebCrypto).
(() => {
  const $ = (id) => document.getElementById(id);
  const PW = '1234';
  const NEED = ['상품주문번호', '주문번호', '주문상태', '상품명', '옵션정보', '수량', '상품가격', '옵션가격', '최종 상품별 할인액', '판매자 부담 할인액',
    '최종 상품별 총 주문금액', '결제일', '네이버페이 주문관리 수수료', '매출연동 수수료', '정산예정금액'];
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const won = (n) => Math.round(n || 0).toLocaleString('ko-KR');
  const sign = (n) => (n > 0 ? '+' : '') + won(n);
  const num = (v) => (v === null || v === undefined || v === '' ? 0 : +String(v).replace(/,/g, '') || 0);
  const pad = (n) => String(n).padStart(2, '0');
  const ymd = (d) => (d instanceof Date ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` : String(d || '').replace(/\./g, '-').slice(0, 10));
  let file = null;  // { name, rows }  — 달을 바꾸면 같은 파일로 다시 대조
  let last = null;  // { name, wb }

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

  // ---------- 지정월 ----------
  const monthEl = () => $('smStMonth');
  function initMonth() {
    const m = monthEl();
    if (!m || m.value) return;
    const t = new Date(); t.setDate(1); t.setMonth(t.getMonth() - 1); // 기본: 지난 달
    m.value = `${t.getFullYear()}-${pad(t.getMonth() + 1)}`;
    hint();
  }
  function range(mon) { // 지정월 마지막 날 기준 이전 6개월 (결제일 검색 기간)
    const [y, m] = mon.split('-').map(Number);
    const end = new Date(y, m, 0), start = new Date(y, m - 6, 1);
    return [ymd(start), ymd(end)];
  }
  function hint() {
    const h = $('smStRange'), m = monthEl();
    if (!h || !m || !m.value) return;
    const [a, b] = range(m.value);
    h.textContent = `${+m.value.slice(5)}월이면 결제일 ${a} ~ ${b}`;
  }

  // ---------- 비밀번호 걸린 엑셀 풀기 (ECMA-376 Agile Encryption) ----------
  const u8 = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
  const le32 = (n) => new Uint8Array([n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255]);
  const fit = (h, n) => (h.length >= n ? h.slice(0, n) : cat(h, new Uint8Array(n - h.length).fill(0x36)));
  async function aesCbcRaw(keyBytes, iv, data) { // 패딩 없는 AES-CBC 복호화
    const key = await crypto.subtle.importKey('raw', keyBytes, 'AES-CBC', false, ['encrypt', 'decrypt']);
    const lastBlock = data.slice(data.length - 16);
    const padBlock = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-CBC', iv: lastBlock }, key, new Uint8Array(0)));
    return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-CBC', iv }, key, cat(data, padBlock)));
  }
  const ALG = { SHA512: 'SHA-512', SHA384: 'SHA-384', SHA256: 'SHA-256', SHA1: 'SHA-1' };
  async function decrypt(buf, password) {
    const cfb = XLSX.CFB.read(new Uint8Array(buf), { type: 'array' });
    const info = XLSX.CFB.find(cfb, 'EncryptionInfo'), pkg = XLSX.CFB.find(cfb, 'EncryptedPackage');
    if (!info || !pkg) return null;
    const xml = new TextDecoder().decode(Uint8Array.from(info.content).slice(8));
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    const kd = doc.getElementsByTagName('keyData')[0];
    const ek = [...doc.getElementsByTagName('*')].find((e) => e.localName === 'encryptedKey');
    const alg = ek && ALG[ek.getAttribute('hashAlgorithm')];
    if (!kd || !alg) throw new Error('이 비밀번호 방식은 읽지 못해요. 엑셀에서 비밀번호를 풀어 저장한 뒤 올려 주세요.');
    const H = async (b) => new Uint8Array(await crypto.subtle.digest(alg, b));
    const pw = new Uint8Array([...password].flatMap((c) => [c.charCodeAt(0) & 255, c.charCodeAt(0) >> 8]));
    let h = await H(cat(u8(ek.getAttribute('saltValue')), pw));
    const spin = +ek.getAttribute('spinCount');
    for (let i = 0; i < spin; i++) h = await H(cat(le32(i), h));
    const kb = +ek.getAttribute('keyBits') / 8;
    const kek = fit(await H(cat(h, new Uint8Array([0x14, 0x6e, 0x0b, 0xe7, 0xab, 0xac, 0xd0, 0xd6]))), kb);
    const key = (await aesCbcRaw(kek, u8(ek.getAttribute('saltValue')), u8(ek.getAttribute('encryptedKeyValue')))).slice(0, kb);
    const raw = Uint8Array.from(pkg.content);
    const size = new DataView(raw.buffer, raw.byteOffset).getUint32(0, true);
    const salt = u8(kd.getAttribute('saltValue')), bs = +kd.getAttribute('blockSize');
    const parts = [];
    for (let off = 8, i = 0; off < raw.length; off += 4096, i++) {
      let seg = raw.slice(off, Math.min(off + 4096, raw.length));
      seg = seg.slice(0, seg.length - (seg.length % 16));
      if (!seg.length) break;
      const iv = fit(await H(cat(salt, le32(i))), bs);
      parts.push(await aesCbcRaw(key, iv, seg));
    }
    return cat(...parts).slice(0, size);
  }
  const BADPW = '파일 비밀번호가 1234가 아니에요. 엑셀에서 비밀번호를 풀어 저장한 뒤 올리거나, 1234로 다시 받아 주세요.';
  async function readBook(buf) {
    const b = new Uint8Array(buf);
    if (b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0) { // 비밀번호 걸린 엑셀(또는 옛 .xls)
      let plain = null;
      try { plain = await decrypt(buf, PW); } catch (e) { throw new Error(/읽지 못해요/.test(e.message) ? e.message : BADPW); }
      if (plain) { try { return XLSX.read(plain, { type: 'array', cellDates: true }); } catch { throw new Error(BADPW); } }
    }
    return XLSX.read(buf, { type: 'array', cellDates: true });
  }

  // ---------- 구매확정내역 → 행 ----------
  function readRows(wb) {
    for (const name of wb.SheetNames) {
      const aoa = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: '' });
      const hi = aoa.findIndex((r) => r.some((c) => String(c).trim() === '상품주문번호'));
      if (hi < 0) continue;
      const H = aoa[hi].map((h) => String(h).trim());
      if (H.includes('정산기준금액(A)')) throw new Error('정산내역(PaySettleDetail) 파일이에요. 「판매관리 › 구매확정내역」에서 받은 파일을 올려 주세요.');
      const miss = NEED.filter((h) => !H.includes(h));
      if (miss.length) throw new Error(`구매확정내역 파일에 이 칸이 없어요: ${miss.join(', ')}`);
      const at = (r, h) => r[H.indexOf(h)];
      return aoa.slice(hi + 1).filter((r) => String(at(r, '상품주문번호')).trim()).map((r) => {
        const opt = String(at(r, '옵션정보') || '');
        const m = opt.match(/(\d{4})[-.](\d{1,2})[-.](\d{1,2})/);
        const qty = num(at(r, '수량')) || 1;
        const fee = num(at(r, '네이버페이 주문관리 수수료')) + num(at(r, '매출연동 수수료'));
        return {
          item: String(at(r, '상품주문번호')).trim(), order: String(at(r, '주문번호')).trim(), state: String(at(r, '주문상태')).trim(),
          name: String(at(r, '상품명')), opt, day: m ? `${m[1]}-${pad(m[2])}-${pad(m[3])}` : '',
          list: (num(at(r, '상품가격')) + num(at(r, '옵션가격'))) * qty, disc: num(at(r, '최종 상품별 할인액')), seller: num(at(r, '판매자 부담 할인액')),
          paid: num(at(r, '최종 상품별 총 주문금액')), payDay: ymd(at(r, '결제일')), fee: -fee, dep: num(at(r, '정산예정금액')),
        };
      });
    }
    throw new Error('「상품주문번호」 칸이 있는 시트를 찾지 못했어요. 스마트스토어 구매확정내역 엑셀이 맞는지 확인해 주세요.');
  }

  // ---------- 대조 ----------
  function compare(all, mon) {
    const ss = DERIVED.filter((d) => SMART_CH.test(d.salesCh || ''));
    const noKey = !ss.some((d) => d.chOrder);
    const by = new Map();
    for (const d of ss) if (d.chOrder) by.set(d.chOrder, [...(by.get(d.chOrder) || []), d]);
    const find = (s) => by.get(s.item) || by.get(s.order) || [];
    const today = ymd(new Date()), recent = ymd(new Date(Date.now() - 10 * 864e5)); // 구매확정은 보통 결제 며칠 뒤
    const S = all.filter((s) => s.day.slice(0, 7) === mon);
    const noDay = all.filter((s) => !s.day).length;
    const res = S.map((s) => {
      const bs = find(s);
      const r = { s, bs, issues: [], notes: [] };
      if (!bs.length) { r.issues.push('어드민에 없음'); return r; }
      const live = bs.filter((d) => !d.cancelled), use = live.length ? live : bs;
      r.price = use.reduce((a, d) => a + d.price, 0);
      r.fee = use.reduce((a, d) => a + (d.chFee || 0), 0);
      r.dep = use.reduce((a, d) => a + (d.chDeposit || 0), 0);
      r.status = [...new Set(bs.map((d) => d.status))].join(', ');
      r.ci = [...new Set(use.map((d) => ymd(d.checkin)))].join(', ');
      if (s.state !== '구매확정') r.issues.push(`네이버 주문상태 「${s.state}」`);
      if (!live.length) r.issues.push('네이버는 구매확정인데 어드민은 취소');
      if (!use.some((d) => ymd(d.checkin) === s.day)) r.issues.push(`체크인 다름 (어드민 ${r.ci})`);
      if (Math.abs(r.price - s.list) >= 1) r.issues.push(`판매가 다름 (어드민 ${sign(r.price - s.list)}원)`);
      const gap = r.dep - s.dep; // 어드민 입금액 − 네이버 정산예정금액
      r.gap = gap;
      if (s.seller > 0 && gap > 2) r.issues.push(`판매자 부담 할인 ${won(s.seller)}원 어드민 미반영 (입금액 어드민이 ${sign(gap)}원)`);
      else if (Math.abs(gap) > 2) r.issues.push(`입금액 다름 (어드민 ${sign(gap)}원)`);
      else if (Math.abs(gap) >= 1) r.notes.push('입금액 1~2원 차이 (반올림)');
      if (!r.fee && !r.dep) r.issues.push('어드민 채널 수수료·입금액 비어 있음');
      if (live.length && !live.some((d) => d.status === '사용 완료')) {
        const co = live.map((d) => ymd(d.checkout)).sort().pop();
        const st = [...new Set(live.map((d) => d.status))].join('/');
        if (co > today) r.notes.push(`숙박 전 구매확정 (체크아웃 ${co}, 어드민 ${st} 정상)`);
        else r.issues.push(`체크아웃이 지났는데 어드민은 아직 ${st}`);
      }
      return r;
    });
    // 어드민: 지정월 체크인 스마트스토어 예약 중 구매확정내역(지정월)에 없는 것
    const inMonth = new Set(res.flatMap((r) => r.bs));
    const extra = ss.filter((d) => ymd(d.checkin).slice(0, 7) === mon && !inMonth.has(d)).map((d) => {
      const s = d.chOrder && all.find((x) => x.item === d.chOrder || x.order === d.chOrder);
      let why;
      if (s) why = `구매확정내역에는 날짜 ${s.day || '없음'}로 있음 → 체크인 다름`;
      else if (d.cancelled) why = '어드민 취소 (구매확정 대상 아님, 정상)';
      else if (ymd(d.checkout) >= today) why = '아직 구매확정 전일 수 있음 (숙박 전·숙박 중)';
      else if (ymd(d.created) >= recent) why = '최근 주문이라 아직 구매확정 전일 수 있음';
      else why = '구매확정내역에 없음 → 확인 필요';
      return { d, why, ok: !s && (d.cancelled || ymd(d.checkout) >= today || ymd(d.created) >= recent) };
    }).sort((a, b) => (a.ok - b.ok) || (a.d.checkin - b.d.checkin));
    return { S, res, extra, noKey, other: all.length - S.length - noDay, noDay };
  }

  function workbook(fileName, mon, all, out) {
    const { S, res, extra, other, noDay } = out;
    const wb = XLSX.utils.book_new();
    const add = (name, aoa, widths) => {
      const ws = XLSX.utils.aoa_to_sheet(aoa);
      ws['!cols'] = widths.map((wch) => ({ wch }));
      for (const a in ws) if (ws[a] && ws[a].t === 'n' && Math.abs(ws[a].v) >= 1000) ws[a].z = '#,##0';
      XLSX.utils.book_append_sheet(wb, ws, name);
    };
    const bad = res.filter((r) => r.issues.length), cnt = (f) => res.filter(f).length, has = (re) => cnt((r) => r.issues.some((i) => re.test(i)));
    const xBad = extra.filter((x) => !x.ok);
    add('요약', [
      ['스마트스토어 구매확정내역 ↔ 놀발 어드민 대조', `${ymd(new Date())} 확인`], ['파일', fileName], ['지정월 (옵션정보 날짜 = 체크인)', mon], [],
      ['파일 전체', all.length], ['지정월 건수', S.length], ['  └ 다른 달이라 뺀 건수', other], ...(noDay ? [['  └ 옵션정보에 날짜가 없어 뺀 건수', noDay]] : []), [],
      ['어드민에서 찾음 (채널 주문번호)', cnt((r) => r.bs.length)], ['모두 일치', res.length - bad.length], ['확인 필요', bad.length],
      ['  └ 판매자 부담 할인 어드민 미반영', has(/판매자 부담/)], ['  └ 입금액 다름', has(/입금액 다름/)], ['  └ 판매가 다름', has(/판매가/)],
      ['  └ 체크인 다름', has(/체크인 다름/)], ['  └ 어드민 취소·상태 다름', has(/취소|주문상태|체크아웃이 지났/)], ['  └ 어드민에 없음', has(/어드민에 없음/)],
      ['참고: 숙박 전 구매확정 (정상)', cnt((r) => r.notes.some((n) => n.includes('숙박 전')))], ['참고: 입금액 1~2원 반올림 차이', cnt((r) => r.notes.some((n) => n.includes('반올림')))], [],
      ['네이버 정산예정금액 합계', S.reduce((a, s) => a + s.dep, 0)], ['어드민 채널 입금금액 합계 (찾은 건)', res.reduce((a, r) => a + (r.dep || 0), 0)],
      ['차이 (어드민 − 네이버, 찾은 건)', res.filter((r) => r.bs.length).reduce((a, r) => a + r.gap, 0)], [],
      ['어드민에만 있는 지정월 체크인 예약', extra.length], ['  └ 확인 필요', xBad.length], ['  └ 취소·숙박 전 (정상일 수 있음)', extra.length - xBad.length],
    ], [40, 60]);
    const join = (r, f) => [...new Set(r.bs.map(f))].join(', ');
    add('대조', [
      ['결과', '확인할 점', '참고', '상품주문번호', '주문번호', '상품명', '옵션정보', '네이버 날짜(체크인)', '어드민 체크인', '어드민 체크아웃', '네이버 주문상태', '어드민 진행상태',
        '네이버 판매가(상품+옵션)', '어드민 판매가', '최종 할인액', '판매자 부담 할인액', '최종 결제금액', '네이버 수수료', '어드민 채널 수수료', '네이버 정산예정금액', '어드민 채널 입금금액', '차이(어드민−네이버)', '결제일', '놀발 예약번호', '숙소명'],
      ...res.map((r) => [r.issues.length ? '확인 필요' : '일치', r.issues.join(' / '), r.notes.join(' / '), r.s.item, r.s.order, r.s.name, r.s.opt, r.s.day, r.ci || '', join(r, (d) => ymd(d.checkout)),
        r.s.state, r.status || '', r.s.list, r.price ?? '', r.s.disc, r.s.seller, r.s.paid, r.s.fee, r.fee ?? '', r.s.dep, r.dep ?? '', r.bs.length ? r.gap : '', r.s.payDay, join(r, (d) => d.bookingNo), join(r, (d) => d.stay)]),
    ], [10, 44, 38, 18, 18, 40, 40, 12, 11, 11, 10, 10, 13, 13, 11, 12, 13, 12, 13, 14, 15, 12, 11, 22, 30]);
    add('어드민에만 있음', [
      ['판단', '채널 주문번호', '놀발 예약번호', '진행상태', '숙소명', '상품명', '주문일', '체크인', '체크아웃', '판매가', '채널 수수료', '채널 입금금액'],
      ...extra.map(({ d, why }) => [why, d.chOrder, d.bookingNo, d.status, d.stay, d.product, ymd(d.created), ymd(d.checkin), ymd(d.checkout), d.price, d.chFee, d.chDeposit]),
    ], [36, 18, 22, 10, 30, 40, 11, 11, 11, 12, 12, 14]);
    return wb;
  }

  function show(fileName, mon, all, out) {
    const { S, res, extra, noKey, other } = out;
    const bad = res.filter((r) => r.issues.length);
    const found = res.filter((r) => r.bs.length);
    const gap = found.reduce((a, r) => a + r.gap, 0);
    const xBad = extra.filter((x) => !x.ok);
    const card = (l, v, d, cls) => `<div class="kpi${cls ? ' ' + cls : ''}"><div class="label">${l}</div><div class="value">${v}</div><div class="delta flat">${d}</div></div>`;
    const kinds = new Map();
    for (const r of bad) for (const i of r.issues) { const k = i.replace(/ \(.*\)$/, '').replace(/ [\d,]+원/, ''); kinds.set(k, (kinds.get(k) || 0) + 1); }
    const mm = +mon.slice(5), ml = `${mon.slice(0, 4)}년 ${mm}월`;
    $('smStMsg').textContent = '';
    $('smStOut').innerHTML = `
      <p class="sm-help" style="margin:0 0 10px;"><b>${esc(fileName)}</b> · 전체 ${all.length}건 중 <b>옵션정보 날짜가 ${ml}</b>인 ${S.length}건만 어드민 예약과 스마트스토어 주문번호로 대조했어요${other ? ` (다른 달 ${other}건 제외)` : ''}.${noKey ? ' <b style="color:var(--coral)">어드민 예약에 채널 주문번호가 아직 없어요. 맨 위 새로고침을 누른 뒤 다시 올려 주세요.</b>' : ''}</p>
      <div class="sm-kpis">
        ${card(`${mm}월 체크인 구매확정`, S.length + '건', `정산예정 ${won(S.reduce((a, s) => a + s.dep, 0))}원`)}
        ${card('어드민에서 찾음', found.length + '건', `못 찾음 ${S.length - found.length}건`)}
        ${card('모두 일치', res.length - bad.length + '건', '날짜·금액·상태')}
        ${card('확인 필요', bad.length + '건', bad.length ? [...kinds].map(([k, n]) => `${esc(k)} ${n}건`).join(' · ') : '없음', bad.length ? 'sm-warn' : '')}
        ${card('입금액 차이 합계', sign(gap) + '원', '어드민 − 네이버 정산예정')}
        ${card('어드민에만 있음', extra.length + '건', `확인 필요 ${xBad.length}건 · 취소·숙박 전 ${extra.length - xBad.length}건`, xBad.length ? 'sm-warn' : '')}
      </div>
      ${bad.length ? `<div class="sm-card"><h3>확인할 주문 ${bad.length}건</h3><div class="sm-scroll"><table><thead><tr><th>확인할 점</th><th>상품주문번호</th><th>숙소·상품</th><th>체크인</th><th class="r">네이버 정산예정</th><th class="r">어드민 입금</th><th>어드민 상태</th></tr></thead><tbody>
        ${bad.map((r) => `<tr><td class="wrap">${esc(r.issues.join(' / '))}</td><td>${esc(r.s.item)}</td><td class="wrap">${esc(r.bs.length ? [...new Set(r.bs.map((d) => d.stay))].join(', ') : r.s.name)}</td><td>${esc(r.s.day)}</td><td class="r">${won(r.s.dep)}</td><td class="r">${r.dep == null ? '-' : won(r.dep)}</td><td>${esc(r.status || '-')}</td></tr>`).join('')}
      </tbody></table></div></div>` : '<p class="sm-help">확인할 주문이 없어요. 모두 일치해요.</p>'}
      ${extra.length ? `<div class="sm-card"><h3>어드민에는 있는데 구매확정내역(${mm}월)에 없는 예약 ${extra.length}건 <span class="note">어드민 스마트스토어 · 체크인 ${ml}</span></h3><div class="sm-scroll"><table><thead><tr><th>판단</th><th>채널 주문번호</th><th>숙소</th><th>체크인</th><th>진행상태</th><th class="r">판매가</th></tr></thead><tbody>
        ${extra.map(({ d, why, ok }) => `<tr${d.cancelled ? ' class="cx"' : ''}><td class="wrap"${ok ? '' : ' style="color:var(--coral);font-weight:600"'}>${esc(why)}</td><td>${esc(d.chOrder)}</td><td class="wrap">${esc(d.stay)}</td><td>${esc(ymd(d.checkin))}</td><td>${esc(d.status)}</td><td class="r">${won(d.price)}</td></tr>`).join('')}
      </tbody></table></div></div>` : `<p class="sm-help">어드민의 ${ml} 체크인 스마트스토어 예약은 모두 구매확정내역에 있어요.</p>`}
      <button class="btn" type="button" id="smStAgain">결과 엑셀 다시 받기</button>`;
  }

  function go(download) {
    const msg = $('smStMsg'), mon = monthEl() && monthEl().value;
    if (!file) return;
    if (!mon) { msg.textContent = '확인할 달을 먼저 골라 주세요.'; return; }
    if (!DERIVED.length) { msg.textContent = '어드민 예약 내역을 아직 불러오는 중이에요. 잠시 뒤 다시 올려 주세요.'; return; }
    const out = compare(file.rows, mon);
    const name = `스마트스토어_구매확정대조_${mon.replace('-', '')}_${ymd(new Date()).replace(/-/g, '')}.xlsx`;
    last = { name, wb: workbook(file.name, mon, file.rows, out) };
    show(file.name, mon, file.rows, out);
    if (download) XLSX.writeFile(last.wb, name);
  }

  async function run(f) {
    if (!f) return;
    const msg = $('smStMsg');
    msg.textContent = '파일을 여는 중… (비밀번호 1234 파일은 몇 초 걸려요)';
    try {
      await loadXlsx();
      const rows = readRows(await readBook(await f.arrayBuffer()));
      if (!rows.length) throw new Error('파일에 주문이 없어요.');
      file = { name: f.name, rows };
      go(true);
    } catch (e) { msg.textContent = String(e.message || e); }
    $('smStFile').value = '';
  }

  document.addEventListener('change', (e) => {
    if (!e.target) return;
    if (e.target.id === 'smStFile') run(e.target.files[0]);
    if (e.target.id === 'smStMonth') { hint(); if (file) go(true); }
  });
  document.addEventListener('click', (e) => { if (e.target && e.target.id === 'smStAgain' && last) XLSX.writeFile(last.wb, last.name); });
  const drop = () => $('smStDrop');
  document.addEventListener('dragover', (e) => { if (drop() && drop().contains(e.target)) { e.preventDefault(); drop().classList.add('on'); } });
  document.addEventListener('dragleave', (e) => { if (drop() && e.target === drop()) drop().classList.remove('on'); });
  document.addEventListener('drop', (e) => {
    if (!drop() || !drop().contains(e.target)) return;
    e.preventDefault(); drop().classList.remove('on');
    run(e.dataTransfer.files[0]);
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initMonth); else initMonth();
})();
