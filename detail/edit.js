// 스마트스토어 숙박 상세페이지 — 에디토리얼형 (2026-12-03)
//  간결형(detail/short.js)과 같은 데이터·모델(SSD.build)을 쓰고, 화면 구성만 다르다.
//  원칙: 자료에 없는 건 지어내지 않고 [확인 필요]로 표시 (JPG 저장 때는 기본으로 뺌). 가격·날짜·재고는 넣지 않는다.
//  순서: 대표 사진 → 체크인·체크아웃·대표 특징 → 숙소 소개·판매 상품 → 객실 → 부대시설 → 예약 전 확인사항 → 위치
//  SSDE.html(m, { clean }) → <div class="ssde">…</div> · SSDE.checks(m, raw) → 확인할 점
(function (root) {
  const U = root.SSD.util;
  const { esc, blocks, refundTable, chargeSections, infoOf, src, josa, GENERIC_FAC, KEY_NOTICE, CS } = U;
  const NEED = '<span class="need">[확인 필요]</span>';
  const norm = (t) => String(t || '').toLowerCase().replace(/[\s()\[\]{}·.,\/_\-]/g, '');

  // 부대시설 이름과 안내 블록 제목이 겹치면 그 안내는 부대시설 옆으로 (확인사항에 또 싣지 않음)
  function facNotes(m, notice) {
    const used = new Set();
    const out = {};
    for (const f of m.fac) {
      const ks = f.name.split(/[\/·,&]/).map(norm).filter((k) => k.length >= 2);
      if (!ks.length) continue;
      const i = notice.findIndex((b, j) => !used.has(j) && b.title && ks.some((k) => norm(b.title).includes(k)));
      if (i < 0) continue;
      used.add(i);
      out[f.name] = notice[i].items.filter((t) => !/^※.*(홈페이지|공지)/.test(t)).slice(0, 3);
    }
    return { out, used };
  }

  function features(m) {
    const withPh = m.fac.filter((f) => f.images.length).map((f) => f.name);
    const all = [...withPh, ...m.fac.map((f) => f.name)].filter((n) => !GENERIC_FAC.test(n));
    return [...new Set(all)].slice(0, 3);
  }

  function html(m, opt = {}) {
    const im = (u, cls = '') => `<img src="${esc(src(u))}"${cls ? ` class="${cls}"` : ''} alt="" crossorigin="anonymous">`;
    const tidy = (t) => String(t).replace(/^[※*★☆]+\s*/, '').replace(/\s*[※*]+$/, '').trim();
    const list = (arr) => `<ul class="ls">${arr.map(tidy).filter(Boolean).map((t) => `<li>${esc(t)}</li>`).join('')}</ul>`;
    let no = 0;
    const sec = (title, body, gray, cls = '') => `<section class="sec${gray ? ' gray' : ''}${cls ? ' ' + cls : ''}"><div class="hd"><span class="no">${String(++no).padStart(2, '0')}</span><h2>${title}</h2></div>${body}</section>`;
    const h = [];
    const feat = features(m);

    // 1. 대표 사진 — 지역 · 숙소명 · 짧은 소개
    const intro = feat.length && m.type ? `${feat.join('·')}${josa(feat[feat.length - 1], '을', '를')} 갖춘 ${m.type}` : m.type;
    h.push(`<header class="hero">${m.hero ? im(m.hero) : `<div class="hero-empty">${NEED} 대표 사진</div>`}<div class="hero-in">
      <div class="loc">${esc(m.region)}</div>
      <h1>${esc(m.brand)}</h1>${m.branch ? `<div class="branch">${esc(m.branch)}</div>` : ''}
      ${intro ? `<p class="intro">${esc(intro)}</p>` : ''}</div></header>`);

    // 2. 체크인 · 체크아웃 · 대표 특징
    h.push(`<div class="strip">
      <div><small>체크인</small><b>${esc(m.checkIns.join(' / ')) || NEED}</b></div>
      <div><small>체크아웃</small><b>${esc(m.checkOuts.join(' / ')) || NEED}</b></div>
      <div class="wide"><small>대표 시설</small><b>${feat.length ? esc(feat.join(' · ')) : NEED}</b></div></div>`);

    // 3. 숙소 소개 · 판매 중인 상품
    const roomKinds = [...new Set(m.rooms.map((r) => U.roomBase(r.name)))];
    const about = [
      `${m.region}에 있는 ${m.type || '숙소'}입니다.`,
      roomKinds.length ? `${roomKinds.length}가지 객실 유형을 판매하고 있습니다.` : '',
      feat.length ? `${feat.join(', ')} 등 부대시설을 이용할 수 있습니다.` : '',
    ].filter(Boolean).join(' ');
    const gal = m.gallery.slice(0, 2);
    const prods = m.groups.map((g) => {
      const nm = (g.label || '객실 상품').replace(/^\[\s*|\s*\]$/g, '').trim();
      const comp = g.detail && g.detail !== nm ? g.detail : '';
      return `<li class="${comp ? '' : 'need-row'}"><b>${esc(nm)}</b><span>${comp ? esc(comp) : NEED}</span></li>`;
    });
    h.push(sec('숙소 소개', `<p class="lead">${esc(about)}</p>
      ${gal.length ? `<div class="gal n${gal.length}">${gal.map((u) => im(u)).join('')}</div>` : ''}
      <h3>판매 중인 상품</h3><ul class="prod">${prods.join('')}</ul>
      <p class="fine">요금과 판매 일정은 상품 옵션에서 확인해 주세요.</p>`));

    // 4. 객실 — 같은 형식 반복
    const spec = (label, v) => `<div class="${v ? '' : 'need-row'}"><small>${label}</small><b>${v ? esc(v) : NEED}</b></div>`;
    h.push(sec('객실', m.rooms.map((r) => {
      const p = r.p, ph = r.images;
      const am = (p.facilities || []).map((f) => f.name);
      return `<article class="room">
        <h3 class="rn">${esc(r.name)}</h3>
        ${ph.length ? `<div class="rmain">${im(ph[0])}</div>${ph.length > 1 ? `<div class="rsub n${Math.min(ph.length - 1, 3)}">${ph.slice(1, 4).map((u) => im(u)).join('')}</div>` : ''}` : `<div class="rnone need-row">${NEED} 객실 사진</div>`}
        <div class="rspec">${spec('인원', infoOf(p, 'guest_count'))}${spec('면적', infoOf(p, 'square'))}${spec('구조', infoOf(p, 'configuration'))}${spec('침대', p.bed_type?.title || infoOf(p, 'bed_type'))}</div>
        ${am.length ? `<p class="ram"><span>객실 비품</span>${esc(am.join(' · '))}</p>` : ''}
      </article>`;
    }).join(''), true));

    // 5. 부대시설 — 사진과 설명을 나란히
    const today = m.collectedAt;
    const isPast = (txt) => { const ds = [...txt.matchAll(/(20\d{2})\s*[.\-/년]\s*(\d{1,2})\s*[.\-/월]\s*(\d{1,2})/g)].map((x) => `${x[1]}-${x[2].padStart(2, '0')}-${x[3].padStart(2, '0')}`); return ds.length && ds.every((d) => d < today); };
    const allNotice = blocks(m.d.notice_info);
    const notice = allNotice.filter((b) => !isPast([b.title, ...b.items].join(' ')));
    m.droppedNotice = allNotice.length - notice.length;
    const fn = facNotes(m, notice);
    if (m.fac.length) {
      const ph = m.fac.filter((f) => f.images.length).slice(0, 6);
      const rest = m.fac.filter((f) => !ph.includes(f)).map((f) => f.name);
      h.push(sec('부대시설', ph.map((f, i) => `<div class="fac${i % 2 ? ' rev' : ''}">${im(f.images[0])}<div class="ft"><small>${esc(f.group)}</small><b>${esc(f.name)}</b>${(fn.out[f.name] || []).length ? list(fn.out[f.name]) : ''}</div></div>`).join('') +
        (rest.length ? `<div class="fetc"><small>${ph.length ? '그 밖의 시설' : '이용 가능한 시설'}</small><p>${rest.map(esc).join(' · ')}</p></div>` : '')));
    }

    // 6. 예약 전 확인사항
    const rows = [];
    notice.forEach((b, i) => { if (!fn.used.has(i)) rows.push([b.title || '안내', list(b.items)]); });
    const ch = chargeSections(m.d.extra_charge_info);
    if (ch.length) rows.push(['추가 요금', ch.map((s) => `${s.title ? `<h4>${esc(s.title)}</h4>` : ''}${s.pre.length ? list(s.pre) : ''}${s.rows.length ? `<dl class="kv">${s.rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>` : ''}${s.items.length ? list(s.items) : ''}`).join('')]);
    const keyLines = [...new Set(blocks(m.d.important_notice).flatMap((b) => b.items).filter((t) => KEY_NOTICE.test(t)).map((t) => t.replace(/^\d+\s*[.)·]\s*/, '')))].slice(0, 10);
    if (keyLines.length) rows.push(['유의사항', list(keyLines)]);
    const refundHtml = (text) => {
      const { rows: rr, notes } = refundTable(text);
      return (rr.length ? `<table class="rf"><thead><tr><th>취소 시점</th><th>취소 수수료</th></tr></thead><tbody>${rr.map(([w, f]) => `<tr><td>${esc(w)} 취소 시</td><td class="${f !== '0%' ? 'acc' : ''}">${esc(f)} 수수료 부과</td></tr>`).join('')}</tbody></table>` : '') + (notes.length ? list(notes) : '');
    };
    const RF = m.refunds;
    rows.push(['취소 및 환불', RF.length === 1 ? refundHtml(RF[0]) : `<p class="fine0">상품에 따라 아래 규정 중 하나가 적용됩니다. 구매하신 상품의 규정은 상품 안내를 확인해 주세요.</p>` + RF.map((rf, i) => `<h4>규정 ${String.fromCharCode(65 + i)}</h4>${refundHtml(rf)}`).join('')]);
    h.push(sec('예약 전 확인사항', rows.map(([t, b]) => `<div class="chk"><h3>${esc(t)}</h3><div class="cb">${b}</div></div>`).join('')));

    // 7. 위치 · 주소 · 주차
    const parking = m.fac.some((f) => /주차/.test(f.name));
    h.push(sec('위치', (m.map ? `<div class="map"><img src="${m.map}" alt=""></div>` : `<div class="rnone need-row">${NEED} 지도</div>`) +
      `<dl class="loc-dl"><dt>주소</dt><dd>${m.d.address ? esc(m.d.address) : NEED}</dd>
      <dt class="${parking ? '' : 'need-row'}">주차</dt><dd class="${parking ? '' : 'need-row'}">${parking ? '주차시설 있음 (등록 시설 기준)' : NEED}</dd></dl>`, true));

    h.push(`<footer class="ft-cs"><div><small>놀이의발견 고객센터</small><b>${CS.tel}</b><span>${CS.hours}</span></div>
      <p>사진은 이해를 돕기 위한 이미지로 실제와 다를 수 있습니다.</p></footer>`);
    return `<div class="ssde${opt.clean ? ' clean' : ''}">${h.join('\n')}</div>`;
  }

  // 사람이 볼 점 + [확인 필요] 목록
  function checks(m, raw) {
    const w = root.SSD.checks(m, raw).slice();
    if (blocks(m.d.notice_info).some((b) => /취소|환불/.test(b.title || ''))) w.push('숙소 안내에 별도 취소 규정이 있어 환불 규정과 함께 실림 — 내용이 같은지 확인');
    const need = [];
    if (!m.checkIns.filter(Boolean).length) need.push('체크인 시간');
    if (!features(m).length) need.push('대표 시설');
    m.groups.forEach((g) => { if (!(g.detail && g.detail !== (g.label || '객실 상품'))) need.push(`상품 구성: ${g.label || '객실 상품'}`); });
    m.rooms.forEach((r) => {
      const miss = [['인원', infoOf(r.p, 'guest_count')], ['면적', infoOf(r.p, 'square')], ['구조', infoOf(r.p, 'configuration')], ['침대', r.p.bed_type?.title || infoOf(r.p, 'bed_type')]].filter(([, v]) => !v).map(([k]) => k);
      if (miss.length) need.push(`${r.name} ${miss.join('·')}`);
    });
    if (!m.fac.some((f) => /주차/.test(f.name))) need.push('주차 정보');
    return { warn: w, need };
  }

  root.SSDE = { html, checks };
})(typeof window !== 'undefined' ? window : globalThis);
