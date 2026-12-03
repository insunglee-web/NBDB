// 스마트스토어 숙박 상세페이지 — 에디토리얼형 (2026-12-03 개편2)
//  간결형(detail/short.js)과 같은 데이터·모델(SSD.build)을 쓰고, 화면 구성만 다르다.
//  원칙: 숙소 고유 정보(시간·인원·면적·요금·규정)는 자료 그대로, 없으면 [확인 필요] (JPG 저장 때 기본으로 뺌).
//        소개·시설 설명 문구는 "등록된 시설 이름"에서만 출발한다 — 시설이 무엇인지 설명할 뿐, 없는 사실(전망·거리·수상 등)은 쓰지 않는다.
//  순서: 대표 사진 → 체크인·체크아웃·즐길 거리 → 숙소 소개(전경 사진) → 객실 → 부대시설 → 예약 전 확인사항 → 오시는 길
//  SSDE.copy(m) → { head, lead } 자동 소개 문구 · SSDE.html(m, { clean, copy }) · SSDE.checks(m, raw)
(function (root) {
  const U = root.SSD.util;
  const { esc, blocks, refundTable, chargeSections, infoOf, src, GENERIC_FAC, KEY_NOTICE, CS } = U;
  const NEED = '<span class="need">[확인 필요]</span>';
  const norm = (t) => String(t || '').toLowerCase().replace(/[\s()\[\]{}·.,\/_\-]/g, '');

  // ── 시설 이름 → 무엇을 하는 곳인지 (일반 설명) ──
  const FAC_COPY = [
    [/실내\s*(수영장|풀)/, '날씨와 계절에 상관없이 물놀이를 즐길 수 있는 실내 수영장입니다.'],
    [/(실외|야외)\s*(수영장|풀)|인피니티/, '하늘이 트인 바깥에서 즐기는 수영장입니다. 운영 시기는 계절에 따라 다를 수 있어요.'],
    [/워터\s*(파크|월드)/, '여러 물놀이 시설을 한곳에서 즐길 수 있는 워터파크입니다.'],
    [/온천/, '따뜻한 온천에 몸을 담그고 여행의 피로를 풀 수 있습니다.'],
    [/스파|월풀|자쿠지/, '따뜻한 물에 몸을 담그고 천천히 쉬어가는 공간입니다. 물놀이 뒤에 들르기 좋아요.'],
    [/사우나|찜질/, '하루를 마무리하며 땀을 빼고 몸을 녹이기 좋은 곳입니다.'],
    [/수영장|풀$/, '숙소 안에서 편하게 물놀이를 즐길 수 있는 수영장입니다.'],
    [/키즈\s*(놀이터|카페|존|클럽|파크)|놀이터|플레이/, '아이들이 마음껏 뛰어놀 수 있는 놀이 공간입니다. 부모는 가까이에서 한숨 돌릴 수 있어요.'],
    [/키즈|유아|베이비/, '어린 아이와 함께 머물며 놀고 쉴 수 있는 아이 전용 공간입니다.'],
    [/바베큐|바비큐|그릴/, '해 질 무렵 함께 고기를 구우며 저녁을 즐길 수 있는 공간입니다.'],
    [/루프탑|전망대|스카이/, '높은 곳에서 주변 풍경을 내려다보며 쉬어갈 수 있는 공간입니다.'],
    [/눈?썰매/, '겨울 시즌, 아이와 함께 신나게 내려오는 썰매장입니다.'],
    [/스키|보드/, '겨울 시즌 스키와 보드를 즐길 수 있습니다.'],
    [/캠핑|글램핑|캠프파이어|불멍/, '바깥 공기를 느끼며 캠핑 분위기를 즐길 수 있습니다.'],
    [/산책|정원|가든|숲/, '천천히 걸으며 바람을 쐬기 좋은 곳입니다.'],
    [/레스토랑|식당|뷔페|다이닝/, '숙소 안에서 식사를 해결할 수 있어 따로 나가지 않아도 됩니다.'],
    [/카페|베이커리/, '커피 한 잔과 함께 잠시 쉬어가기 좋은 곳입니다.'],
    [/라운지/, '편하게 앉아 쉬어갈 수 있는 라운지입니다.'],
    [/오락실|게임|노래방|볼링|당구|탁구|보드게임/, '비 오는 날이나 저녁 시간에도 실내에서 즐길 거리가 있습니다.'],
    [/피트니스|헬스|짐/, '여행 중에도 가볍게 운동할 수 있는 공간입니다.'],
    [/골프/, '골프를 즐길 수 있는 시설입니다.'],
    [/편의점|마트|매점/, '필요한 것을 숙소 안에서 바로 살 수 있습니다.'],
    [/연회|세미나|회의|비즈니스/, '모임과 행사를 위한 공간입니다.'],
  ];
  const facCopy = (n) => (FAC_COPY.find(([re]) => re.test(n)) || [, ''])[1];

  // ── 숙소 성격 (등록 시설·객실 정보에서만) ──
  function traits(m) {
    const names = m.fac.map((f) => f.name).join(' ');
    const has = (re) => re.test(names);
    const inOut = has(/실내\s*(수영장|풀)/) && has(/(실외|야외)\s*(수영장|풀)/);
    const maxP = Math.max(0, ...m.rooms.map((r) => +((infoOf(r.p, 'guest_count').match(/최대\s*(\d+)/) || [])[1] || 0)));
    return {
      inOut,
      pool: has(/수영장|풀|워터/), water: has(/워터\s*(파크|월드)/),
      spa: has(/스파|사우나|온천|찜질|월풀|자쿠지/), onsen: has(/온천/),
      kids: has(/키즈|유아|놀이터|베이비/), bbq: has(/바베큐|바비큐|그릴/),
      roof: has(/루프탑|전망대|스카이/), play: has(/오락실|게임|노래방|볼링|당구|탁구/),
      dine: has(/레스토랑|식당|뷔페|다이닝/), cafe: has(/카페|베이커리/),
      snow: has(/썰매|스키/), camp: has(/캠핑|글램핑|캠프파이어|불멍/),
      living: m.rooms.some((r) => /거실/.test(infoOf(r.p, 'configuration'))), maxP,
    };
  }

  // 체크인 옆 「즐길 거리」 — 시설 이름을 사람 말로
  function fun(m) {
    const t = traits(m), out = [];
    if (t.water) out.push('워터파크');
    if (t.inOut) out.push('실내·야외 수영장'); else if (t.pool && !t.water) out.push(m.fac.find((f) => /수영장|풀/.test(f.name)).name);
    if (t.onsen) out.push('온천'); else if (t.spa) out.push(/스파|월풀/.test(m.fac.map((f) => f.name).join()) ? '스파' : '사우나');
    if (t.kids) out.push('아이 놀이 공간');
    if (t.bbq) out.push('바비큐');
    if (t.snow) out.push('겨울 썰매·스키');
    if (t.roof) out.push('루프탑');
    if (t.camp) out.push('캠핑');
    if (t.play) out.push('실내 놀거리');
    if (out.length < 2) m.fac.map((f) => f.name).filter((n) => !GENERIC_FAC.test(n) && !out.includes(n)).slice(0, 2 - out.length).forEach((n) => out.push(n));
    return out.slice(0, 3);
  }

  // 자동 소개 문구 — 제목 한 줄 + 2~3문장
  function copy(m) {
    const t = traits(m);
    const place = m.region ? `${m.region}의 ${m.type || '숙소'}` : m.type || '숙소';
    const head =
      t.kids && (t.pool || t.water) ? '아이는 물놀이, 어른은 쉼이 되는 하루'
      : t.kids ? '아이와 함께라서 더 편한 곳'
      : (t.pool || t.water) && t.spa ? '물에서 놀고, 따뜻하게 쉬어가는 하루'
      : t.water ? '하루 종일 물놀이로 채우는 여행'
      : t.pool ? '수영장에서 보내는 느긋한 하루'
      : t.spa ? '따뜻한 물에 몸을 담그는 쉼'
      : t.bbq ? '저녁은 바비큐로 마무리하는 여행'
      : t.snow ? '겨울이 기다려지는 곳'
      : t.living && t.maxP >= 5 ? '여럿이 모여도 넉넉한 하루'
      : `${m.region || ''} 여행의 편안한 베이스`.trim();
    const fac = (re) => [...new Set(m.fac.filter((f) => re.test(f.name)).map((f) => f.name))];
    const s = [];
    const water = fac(/수영장|풀|워터/), kids = fac(/키즈|유아|놀이터|베이비/), spa = fac(/스파|사우나|온천|찜질|월풀|자쿠지/);
    const J = (w, a, b) => w + U.josa(w, a, b);
    const and = (arr) => arr.length > 1 ? J(arr[0], '과', '와') + ' ' + arr[1] : arr[0];
    const nm = `${m.brand}${m.branch ? ' ' + m.branch : ''}`;
    s.push(`${J(nm, '은', '는')} ${place}입니다.`);
    if (water.length && kids.length) s.push(`${and(water.slice(0, 2))}, ${J(kids.slice(0, 2).join('·'), '이', '가')} 함께 있어 아이와 숙소 안에서만 하루를 보내도 심심할 틈이 없어요.`);
    else if (water.length) s.push(`${J(and(water.slice(0, 2)), '이', '가')} 있어 짐을 풀자마자 물놀이를 시작할 수 있어요.`);
    else if (kids.length) s.push(`${J(kids.slice(0, 2).join('·'), '이', '가')} 있어 아이와 함께 머물기 편합니다.`);
    if (spa.length) s.push(`${water.length ? '실컷 논 뒤에는 ' : ''}${spa[0].replace(/\//g, '·')}에서 몸을 녹이며 하루를 마무리해 보세요.`);
    if (t.bbq && s.length < 4) s.push('저녁에는 바비큐로 여행 분위기를 더할 수 있습니다.');
    if (t.living && t.maxP >= 5) s.push(`거실과 침실이 나뉜 객실, 최대 ${t.maxP}명까지 머무는 객실이 있어 가족이나 여럿이 함께 오기 좋습니다.`);
    else if (t.maxP >= 5) s.push(`최대 ${t.maxP}명까지 머무는 객실이 있어 여럿이 함께 오기 좋습니다.`);
    return { head, lead: s.join(' ') };
  }

  // 부대시설 이름과 안내 블록 제목이 겹치면 그 안내는 부대시설 옆으로 (확인사항에 또 싣지 않음)
  function facNotes(m, notice) {
    const used = new Set(), out = {};
    for (const f of m.fac) {
      const ks = f.name.split(/[\/·,&]/).map(norm).filter((k) => k.length >= 2);
      if (!ks.length) continue;
      const i = notice.findIndex((b, j) => !used.has(j) && b.title && ks.some((k) => norm(b.title).includes(k)));
      if (i < 0) continue;
      used.add(i);
      out[f.name] = notice[i].items.filter((x) => !/^※.*(홈페이지|공지)/.test(x)).slice(0, 3);
    }
    return { out, used };
  }

  // 전경·분위기 사진: 고른 갤러리 → 숙소 사진 중 대표·객실·시설에 안 쓴 것
  function scenery(m, n) {
    const used = new Set([m.hero, ...m.rooms.flatMap((r) => r.images), ...m.fac.flatMap((f) => f.images)]);
    const out = [];
    for (const u of [...m.gallery, ...m.imgs.filter((x) => !x.video).map((x) => x.url)]) {
      if (out.length >= n) break;
      if (u && !used.has(u)) { used.add(u); out.push(u); }
    }
    return out;
  }

  function html(m, opt = {}) {
    const im = (u, cls = '') => `<img src="${esc(src(u))}"${cls ? ` class="${cls}"` : ''} alt="" crossorigin="anonymous">`;
    const tidy = (t) => String(t).replace(/^[※*★☆]+\s*/, '').replace(/\s*[※*]+$/, '').trim();
    const list = (arr) => `<ul class="ls">${arr.map(tidy).filter(Boolean).map((t) => `<li>${esc(t)}</li>`).join('')}</ul>`;
    const para = (t) => esc(t).replace(/\n+/g, '<br>');
    let no = 0;
    const sec = (title, body, gray, cls = '') => `<section class="sec${gray ? ' gray' : ''}${cls ? ' ' + cls : ''}"><div class="hd"><span class="no">${String(++no).padStart(2, '0')}</span><h2>${title}</h2></div>${body}</section>`;
    const h = [];
    const auto = copy(m), cp = { head: (opt.copy && opt.copy.head) || auto.head, lead: (opt.copy && opt.copy.lead) || auto.lead };
    const joy = fun(m);
    const pics = scenery(m, 6);

    // 1. 대표 사진 — 지역 · 숙소명 · 한 줄 소개
    h.push(`<header class="hero">${m.hero ? im(m.hero) : `<div class="hero-empty">${NEED} 대표 사진</div>`}<div class="hero-in">
      <div class="loc">${esc(m.region)}${m.type ? ' · ' + esc(m.type) : ''}</div>
      <h1>${esc(m.brand)}</h1>${m.branch ? `<div class="branch">${esc(m.branch)}</div>` : ''}
      <p class="intro">${para(cp.head)}</p></div></header>`);

    // 2. 체크인 · 체크아웃 · 즐길 거리
    h.push(`<div class="strip">
      <div><small>체크인</small><b>${esc(m.checkIns.join(' / ')) || NEED}</b></div>
      <div><small>체크아웃</small><b>${esc(m.checkOuts.join(' / ')) || NEED}</b></div>
      <div class="wide"><small>이곳에서 즐길 거리</small><b>${joy.length ? esc(joy.join(' · ')) : NEED}</b></div></div>`);

    // 3. 숙소 소개 + 전경 사진
    const [p1, p2, p3, p4, p5, p6] = pics;
    h.push(sec('숙소 소개', `<p class="lead">${para(cp.lead)}</p>
      ${p1 ? `<div class="bleed">${im(p1)}</div>` : ''}
      ${p2 ? `<div class="duo${p3 ? '' : ' one'}">${im(p2)}${p3 ? im(p3) : ''}</div>` : ''}
      ${p4 ? `<div class="bleed tall">${im(p4)}</div>` : ''}
      ${p5 ? `<div class="duo flip${p6 ? '' : ' one'}">${im(p5)}${p6 ? im(p6) : ''}</div>` : ''}`));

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
      const ph = m.fac.filter((f) => f.images.length).slice(0, 8);
      const rest = m.fac.filter((f) => !ph.includes(f) && !/주차/.test(f.name));
      // 같은 설명이 두 번 나오지 않게 (키즈라운지·유아시설, 실내수영장 뒤의 그냥 「수영장」 등)
      const seenCopy = new Set(ph.map((f) => facCopy(f.name)).filter(Boolean));
      const poolShown = ph.some((f) => /수영장|풀/.test(f.name));
      const described = rest.filter((f) => {
        const c = facCopy(f.name);
        if (!c || GENERIC_FAC.test(f.name) || seenCopy.has(c) || (poolShown && /^수영장$/.test(f.name))) return false;
        seenCopy.add(c); return true;
      }).slice(0, 6);
      const plain = rest.filter((f) => !described.includes(f)).map((f) => f.name);
      h.push(sec('부대시설', ph.map((f, i) => `<div class="fac${i % 2 ? ' rev' : ''}"><div class="fimg">${im(f.images[0])}${f.images[1] ? im(f.images[1], 'f2') : ''}</div><div class="ft"><small>${esc(f.group)}</small><b>${esc(f.name)}</b>${facCopy(f.name) ? `<p>${esc(facCopy(f.name))}</p>` : ''}${(fn.out[f.name] || []).length ? list(fn.out[f.name]) : ''}</div></div>`).join('') +
        (described.length ? `<div class="fgrid">${described.map((f) => `<div><b>${esc(f.name)}</b><p>${esc(facCopy(f.name))}</p>${(fn.out[f.name] || []).length ? list(fn.out[f.name]) : ''}</div>`).join('')}</div>` : '') +
        (plain.length ? `<div class="fetc"><small>${ph.length || described.length ? '그 밖의 시설' : '이용 가능한 시설'}</small><p>${plain.map(esc).join(' · ')}</p></div>` : '')));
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

    // 7. 오시는 길 — 상호명 · 주소지
    h.push(sec('오시는 길', (m.map ? `<div class="map"><img src="${m.map}" alt=""></div>` : `<div class="rnone need-row">${NEED} 지도</div>`) +
      `<dl class="loc-dl"><dt>상호명</dt><dd>${esc(m.brand)}${m.branch ? ' ' + esc(m.branch) : ''}</dd><dt>주소지</dt><dd>${m.d.address ? esc(m.d.address) : NEED}</dd></dl>`, true));

    h.push(`<footer class="ft-cs"><div><small>놀이의발견 고객센터</small><b>${CS.tel}</b><span>${CS.hours}</span></div>
      <p>사진은 이해를 돕기 위한 이미지로 실제와 다를 수 있습니다.</p></footer>`);
    return `<div class="ssde${opt.clean ? ' clean' : ''}">${h.join('\n')}</div>`;
  }

  // 사람이 볼 점 + [확인 필요] 목록
  function checks(m, raw) {
    const w = root.SSD.checks(m, raw).slice();
    if (blocks(m.d.notice_info).some((b) => /취소|환불/.test(b.title || ''))) w.push('숙소 안내에 별도 취소 규정이 있어 환불 규정과 함께 실림 — 내용이 같은지 확인');
    if (scenery(m, 6).length < 3) w.push(`전경 사진이 ${scenery(m, 6).length}장뿐 (숙소 사진이 적음)`);
    const need = [];
    if (!m.checkIns.filter(Boolean).length) need.push('체크인 시간');
    if (!fun(m).length) need.push('즐길 거리');
    m.rooms.forEach((r) => {
      const miss = [['인원', infoOf(r.p, 'guest_count')], ['면적', infoOf(r.p, 'square')], ['구조', infoOf(r.p, 'configuration')], ['침대', r.p.bed_type?.title || infoOf(r.p, 'bed_type')]].filter(([, v]) => !v).map(([k]) => k);
      if (miss.length) need.push(`${r.name} ${miss.join('·')}`);
    });
    return { warn: w, need };
  }

  root.SSDE = { html, checks, copy };
})(typeof window !== 'undefined' ? window : globalThis);
