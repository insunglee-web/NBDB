// 스마트스토어 숙박 상세페이지 — 간결형 최종본 (2026-11-24 개편2) 브라우저 엔진
//  NOLBAL_SMARTSTORE_DETAIL/_template/render_short.mjs 의 model()·html() 를 그대로 옮긴 것. 문구·순서·규칙이 같아야 한다.
//  데이터: price-scraper /api/detail-raw?id=<PK>  (collect.mjs + maps.mjs 와 같은 원문)
//  사진 선택: detail/picks.json  (일괄 제작 때 고른 _batch/picks/<PK>.json 모음 — 없으면 첫 사진 대표)
//  SSD.load(pk) → raw · SSD.build(raw, picks) → 모델 · SSD.html(m) → <div class="ssd">…</div> · SSD.checks(m, raw) → 확인할 점
(function (root) {
  const API = 'https://price-scraper-iota.vercel.app/api';
  const CS = { tel: '1566-0286', hours: '오전 10:00~19:00 / 연중무휴' };

  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const lines = (t) => String(t || '').replace(/\r/g, '').split('\n').map((l) => l.trim());
  // 목록 기호·강조 기호(**)만 정리, 문구는 그대로
  const clean = (l) => l.replace(/\*\*/g, '').replace(/^[-–•·ㆍ*ㄴ└▶▷>]+\s*/, '').trim();
  const isRefHead = (l) => { const t = l.replace(/^※\s*/, '').trim(); return /^※/.test(l) && t.length > 0 && t.length <= 16 && !/[\d:：]/.test(t) && /(정보|안내|요금|비용|기준|청소료?|시설|유의\s*사항|운영\s*시간)$/.test(t); };
  const isHead = (l) => /^[\[【<].+[\]】>]$/.test(l) || /^■\s*/.test(l) || isRefHead(l);
  const headText = (l) => l.replace(/^[■※]\s*/, '').replace(/^[\[【<]\s*|\s*[\]】>]$/g, '').trim();
  const KV = /^[-*·•ㆍ]?\s*(.{1,40}?)\s*(?<!\d)[:：](?!\d)\s*(.+)$/;

  function blocks(text) {
    const out = [];
    let cur = { title: null, items: [] };
    for (const l of lines(text)) {
      if (!l) continue;
      if (isHead(l)) { if (cur.title || cur.items.length) out.push(cur); cur = { title: headText(l), items: [] }; continue; }
      cur.items.push(clean(l));
    }
    if (cur.title || cur.items.length) out.push(cur);
    return out.filter((b) => b.items.length || b.title);
  }
  function refundTable(text) {
    const rows = [], notes = [];
    for (const l of lines(text)) {
      if (!l) continue;
      let m;
      if ((m = l.match(/^-?\s*이용일\s*(당일\s*)?취소\s*시\s*(\d+)\s*%\s*수수료\s*부과/))) rows.push(['이용일', m[2] + '%']);
      else if ((m = l.match(/^-?\s*(\d+)\s*일\s*전\s*까지\s*취소\s*시\s*(\d+)\s*%\s*수수료\s*부과/))) rows.push([`${m[1]}일 전까지`, m[2] + '%']);
      // 웹투어 환불 문구: 「이용일 N일전 취소 시, N% 부과」「이용일 N일 이상 남은 경우 전액 환불」
      else if ((m = l.match(/^-?\s*이용일\s*취소\s*시,?\s*(\d+)\s*%\s*부과$/))) rows.push(['이용일', m[1] + '%']);
      else if ((m = l.match(/^-?\s*이용일\s*(\d+)\s*일\s*전\s*취소\s*시,?\s*(\d+)\s*%\s*부과$/))) rows.push([`${m[1]}일 전`, m[2] + '%']);
      else if ((m = l.match(/^-?\s*이용일\s*(\d+)\s*일\s*이상\s*남은\s*경우\s*전액\s*환불$/))) rows.push([`${m[1]}일 이상 남은 때`, '0%']);
      else if (/^※\s*아래 환불 정책이 적용됩니다/.test(l) || /^\[기본 환불 정책\]$/.test(l)) continue;
      else notes.push(clean(l));
    }
    return { rows, notes };
  }
  function chargeSections(text) {
    const out = [];
    let cur = { title: null, rows: [], items: [], pre: [] };
    const push = () => { if (cur.title || cur.rows.length || cur.items.length || cur.pre.length) out.push(cur); };
    let blank = false;
    for (const l of lines(text)) {
      if (!l) { blank = true; continue; }
      const afterBlank = blank; blank = false;
      let m;
      if (isHead(l)) {
        const t = headText(l);
        if (cur.title && !cur.rows.length && !cur.items.length && !cur.pre.length) cur.title += ' · ' + t;
        else { push(); cur = { title: t, rows: [], items: [], pre: [] }; }
      }
      else if ((m = l.match(/^\d+\s*\.\s*([^:]+?)\s*:\s*(.+)$/))) { push(); cur = { title: null, rows: [[m[1], m[2]]], items: [], pre: [] }; }
      else if ((m = l.match(/^\d+\s*\.\s*(.+)$/))) { push(); cur = { title: m[1], rows: [], items: [], pre: [] }; }
      else if ((m = clean(l).match(/^이용\s*요금\s*\(([^/()]+)\/[^/()]*\/\s*(\d{1,2}:\d{2})\s*[-~]\s*(\d{1,2}:\d{2})\s*\)$/))) cur.items.unshift(`장소 : ${m[1].trim()}`, `운영 : ${m[2]}~${m[3]}`);
      else if (/^※/.test(l) && afterBlank && (cur.title || cur.rows.length)) { push(); cur = { title: null, rows: [], items: [l], pre: [] }; }
      else if (/^※/.test(l)) cur.items.push(l);
      else if ((m = l.match(KV)) && !/(?<!\d)[:：](?!\d)/.test(m[2].replace(/\([^()]*\)/g, ''))) cur.rows.push([clean(m[1]), m[2]]);
      else (cur.rows.length ? cur.items : cur.pre).push(clean(l));
    }
    push();
    const merged = [];
    for (const s of out) {
      const prev = merged[merged.length - 1];
      if (!s.title && prev && !prev.title && !prev.items.length && !s.pre.length && s.rows.length) { prev.rows.push(...s.rows); prev.items.push(...s.items); } else merged.push(s);
    }
    return merged;
  }
  const infoOf = (p, key) => (p.info || []).find((x) => (x.icon_light || '').includes(key))?.title || '';

  function compFromExtra(ex) {
    const t = String(ex || '').replace(/\r/g, '');
    const h = t.match(/[\[【]\s*상품\s*(안내|구성)\s*[\]】]\s*\n/);
    const body = h ? t.slice(h.index + h[0].length) : /^\s*-/.test(t) ? t : '';
    const ls = [];
    for (const l of body.split('\n')) { const x = l.trim(); if (!x || /^(※|\[|【)/.test(x)) break; ls.push(x); }
    if (!ls.length) return '';
    const strip = (x) => x.replace(/^[-·•ㄴ]\s*/, '').trim();
    const first = strip(ls[0]);
    const only = first.match(/객실만\s*제공[^()]*?(\([^)]*\))?\s*(되는\s*상품입니다\.?)?$/) || (/객실만\s*제공/.test(first) ? [] : null);
    const out = [only ? '객실만 제공' + (only[1] ? ' ' + only[1] : '') : first];
    const sub = [];
    for (const l of ls.slice(1)) {
      const x = strip(l);
      if (/기준|불가|배정|부과|변경|문의/.test(x)) continue;
      if (/^ㄴ/.test(l)) sub.push(x); else if (/포함|조식|석식|중식|이용권|입장권|\+/.test(x)) out.push(x);
    }
    return out.join(' + ') + (sub.length ? ` (${sub.join(', ')})` : '');
  }
  const roomBase = (n) => n.replace(/\s*\([^()]*\)\s*$/, '').trim() || n;

  function build(raw, picks) {
    picks = picks || {};
    const d = raw.detail;
    const name = d.name;
    const disp = name.replace(/^(\[[^\]]*\]\s*)+/, '').trim();
    const bm = disp.match(/^(.*\S)\s*\(([^()]+)\)$/);
    const brand = bm ? bm[1] : disp, branch = bm ? bm[2] : '';
    const imgs = (d.images || []).map((x, i) => ({ i, url: x.image, video: x.media_type === 'VIDEO' }));
    const usable = imgs.filter((x) => !x.video);
    // picks.json 은 사진 주소(놀발이 사진 순서를 바꿔도 고른 사진 그대로). 숫자면 지금 순서의 번호
    const pick = (i) => (typeof i === 'string' ? i : imgs[i] && imgs[i].url);
    const hero = picks.hero != null ? pick(picks.hero) : usable[0]?.url;
    const gallery = (picks.gallery || usable.slice(1, 4).map((x) => x.i)).map(pick).filter(Boolean);

    const prods = Object.entries(raw.rooms || {}).map(([id, p0]) => {
      const p = { ...p0 };
      const sp = (t) => String(t || '').replace(/[   ]/g, ' ').replace(/\s+/g, ' ').trim();
      p.name = sp(p.name); p.room_name = sp(p.room_name);
      const label = p.name.endsWith(p.room_name) ? p.name.slice(0, -p.room_name.length).trim() : p.name === p.room_name ? '' : p.name;
      return { id, p, label, room: p.room_name };
    });
    const norm = (t) => lines(t).join('\n').replace(/\n{3,}/g, '\n\n').trim();
    const groups = [];
    for (const x of prods) {
      const key = [x.label, norm(x.p.refund_info)].join('¦');
      let g = groups.find((g) => g.key === key);
      if (!g) groups.push((g = { key, label: x.label, refund: norm(x.p.refund_info), rooms: [], names: [], sales: [] }));
      g.rooms.push(x); g.names.push(x.p.name); g.sales.push(x.p.sales_end_date);
    }
    for (const g of groups) {
      const per = g.rooms.map((x) => lines(x.p.extra_info));
      const common = per[0].filter((l) => !l || per.every((ls) => ls.includes(l)));
      g.extra = common.join('\n');
      g.detail = [...new Set(g.rooms.map((x) => x.p.detail_info?.title).filter(Boolean))].join(' / ');
      if (!g.detail) g.detail = [...new Set(g.rooms.map((x) => compFromExtra(x.p.extra_info)).filter(Boolean))].join(' / ');
    }
    const seen = {};
    for (const g of groups) {
      g.title = g.label || g.detail || (blocks(g.extra).flatMap((b) => b.items)[0] || '객실 상품');
      g.titleIsName = !!g.label;
      seen[g.title] = (seen[g.title] || 0) + 1;
    }
    const cnt = {};
    for (const g of groups) if (seen[g.title] > 1) g.title += ` (${(cnt[g.title] = (cnt[g.title] || 0) + 1)})`;

    const rooms = [];
    for (const x of prods) {
      let r = rooms.find((r) => r.name === x.room);
      if (!r) rooms.push((r = { name: x.room, p: x.p, images: [], cands: [] }));
      r.cands.push(x);
    }
    for (const r of rooms) {
      const imgsOf = (x) => (x.p.images || []).map((i) => i.image);
      const base = r.cands.find((x) => !x.label) || [...r.cands].sort((a, b) => imgsOf(a).length - imgsOf(b).length)[0];
      r.p = base.p; r.images = imgsOf(base); delete r.cands;
    }
    const fac = (d.accommodation_facilities_section || []).flatMap((s) => (s.facilities || []).map((f) => ({ name: f.name, group: s.title, images: ((picks.facilities || {})[f.name] || []).map(pick).filter(Boolean) })));
    const checkIns = [...new Set(prods.map((x) => x.p.check_in))], checkOuts = [...new Set(prods.map((x) => x.p.check_out))];
    const refunds = [...new Set(groups.map((g) => g.refund))];
    return {
      pk: String(raw.pk), d, name, brand, branch, region: [d.short_address?.sido, d.short_address?.gugun].filter(Boolean).join(' '), type: d.type?.name || '',
      hero, gallery, imgs, groups, rooms, fac, checkIns, checkOuts, refunds, prods, collectedAt: raw.collectedAt, map: raw.map || null,
    };
  }

  const GENERIC_FAC = /^(와이파이|주차시설|공용화장실|공용샤워실|비즈니스센터|세탁실|편의점)$/;
  const josa = (w, a, b) => { const c = w.charCodeAt(w.length - 1); return c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 ? a : b; };
  const KEY_NOTICE = /(최대\s*인원|기준\s*인원|미성년|보호자|반려|애견|취사|화기|신분증|개런티|입실\s*불가|현장\s*결제|흡연|금연)/;

  // 이미지 주소: 놀발 CDN 은 CORS 허용이라 그대로, 그 밖의 서버는 price-scraper 중계(JPG 변환 때 캔버스가 막히지 않게)
  const src = (u) => (!u || /^data:/.test(u) || /^https:\/\/cdn\.nolbal\.com\//.test(u) ? u : `${API}/img?url=${encodeURIComponent(u)}`);

  function html(m) {
    const im = (u, cls = '') => `<img src="${esc(src(u))}"${cls ? ` class="${cls}"` : ''} alt="" crossorigin="anonymous">`;
    const list = (arr) => `<ul class="list">${arr.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>`;
    const sec = (en, title, body, gray) => `<section class="sec${gray ? ' gray' : ''}"><div class="sec-h"><small>${en}</small><h2>${title}</h2></div>${body}</section>`;
    const table = (rows) => `<table class="t">${rows.map(([k, v, cls]) => `<tr><th>${esc(k)}</th><td${cls ? ` class="${cls}"` : ''}>${v}</td></tr>`).join('')}</table>`;
    const h = [];

    // 1. 대표 영역
    const facNames = [...m.fac.filter((f) => f.images.length), ...m.fac.filter((f) => !f.images.length)].map((f) => f.name).filter((n) => !GENERIC_FAC.test(n));
    const top = [...new Set(facNames)].slice(0, 3);
    const intro = top.length && m.type ? `${top.join('·')}${josa(top[top.length - 1], '을', '를')} 갖춘 ${m.region}의 ${m.type}` : '';
    h.push(`<header class="hero">${m.hero ? im(m.hero) : ''}<div class="hero-in"><div class="loc">${esc(m.region)}${m.type ? ' · ' + esc(m.type) : ''}</div>
    <h1>${esc(m.brand)}${m.branch ? `<span class="branch">${esc(m.branch)}</span>` : ''}</h1>${intro ? `<p class="intro">${esc(intro)}</p>` : ''}</div></header>`);

    // 2. 기본 정보
    const rgroups = [];
    for (const r of m.rooms) { const b = roomBase(r.name); let g = rgroups.find((x) => x.base === b); if (!g) rgroups.push((g = { base: b, rooms: [] })); g.rooms.push(r); }
    h.push(sec('INFORMATION', '기본 정보', table([
      ['체크인 · 체크아웃', `${esc(m.checkIns.join(' / '))} · ${esc(m.checkOuts.join(' / '))}`],
      ['객실 유형', esc(rgroups.map((g) => g.base).join(' / '))],
    ]), true));

    // 3. 객실
    const spec = (p) => [infoOf(p, 'guest_count'), p.bed_type?.title || infoOf(p, 'bed_type'), infoOf(p, 'square'), infoOf(p, 'configuration')].filter(Boolean).join(' · ');
    h.push(sec('ROOMS', '객실', rgroups.map((g) => {
      const shown = g.rooms.find((r) => r.images.length) || g.rooms[0];
      const ph = shown.images.slice(0, 3);
      const multi = g.rooms.length > 1;
      const am = [...new Set(g.rooms.flatMap((r) => (r.p.facilities || []).map((f) => f.name)))];
      return `<div class="card room"><div class="card-h">${esc(multi ? g.base : g.rooms[0].name)}${multi ? `<small>${g.rooms.length}개 유형</small>` : ''}</div>
      ${ph.length ? `<div class="room-ph n${ph.length}">${ph.map((u, i) => im(u, i === 0 ? 'wide' : '')).join('')}</div>${multi ? `<p class="cap-note">사진: ${esc(shown.name)}</p>` : ''}` : ''}
      <div class="card-b">${multi ? `<ul class="specs">${g.rooms.map((r) => `<li><b>${esc(r.name)}</b><span>${esc(spec(r.p))}</span></li>`).join('')}</ul>` : `<p class="spec1">${esc(spec(g.rooms[0].p))}</p>`}
      ${am.length ? `<p class="amen">${esc(am.join(' · '))}</p>` : ''}</div></div>`;
    }).join(''), true));

    // 4. 부대시설
    if (m.fac.length) {
      const ph = m.fac.filter((f) => f.images.length).slice(0, 6);
      const rest = m.fac.filter((f) => !ph.includes(f)).map((f) => f.name);
      h.push(sec('FACILITIES', '부대시설', (ph.length ? `<div class="fac-grid">${ph.map((f) => `<div class="card fac-one">${im(f.images[0])}<div class="cap"><b>${esc(f.name)}</b><small>${esc(f.group)}</small></div></div>`).join('')}</div>` : '') +
        (rest.length ? `<div class="fac-etc"><b>${ph.length ? '그 밖의 시설' : '시설'}</b>${rest.map(esc).join(' · ')}</div>` : '')));
    }

    // 5. 꼭 확인해 주세요
    const today = m.collectedAt;
    const must = [];
    const isPast = (txt) => { const ds = [...txt.matchAll(/(20\d{2})\s*[.\-/년]\s*(\d{1,2})\s*[.\-/월]\s*(\d{1,2})/g)].map((x) => `${x[1]}-${x[2].padStart(2, '0')}-${x[3].padStart(2, '0')}`); return ds.length && ds.every((d) => d < today); };
    const notice = blocks(m.d.notice_info).filter((b) => !isPast([b.title, ...b.items].join(' ')));
    m.droppedNotice = blocks(m.d.notice_info).length - notice.length;
    notice.forEach((b) => must.push(`<div class="card"><div class="card-h">${esc(b.title || '안내')}</div><div class="card-b">${list(b.items)}</div></div>`));
    const ch = chargeSections(m.d.extra_charge_info);
    if (ch.length) must.push(`<div class="card"><div class="card-h">추가 요금</div><div class="card-b">${ch.map((s) => `${s.title ? `<h4>${esc(s.title)}</h4>` : ''}${s.pre.length ? list(s.pre) : ''}${s.rows.length ? table(s.rows.map(([k, v]) => [k, esc(v)])) : ''}${s.items.length ? list(s.items) : ''}`).join('')}</div></div>`);
    const keyLines = [...new Set(blocks(m.d.important_notice).flatMap((b) => b.items).filter((t) => KEY_NOTICE.test(t)).map((t) => t.replace(/^\d+\s*[.)·]\s*/, '')))].slice(0, 10);
    if (keyLines.length) must.push(`<div class="card"><div class="card-h">유의사항</div><div class="card-b">${list(keyLines)}</div></div>`);
    const refundHtml = (text) => {
      const { rows, notes } = refundTable(text);
      return (rows.length ? `<table class="t"><thead><tr><th>취소 시점</th><th class="c">취소 수수료</th></tr></thead>${rows.map(([w, f]) => `<tr><td>${esc(w)} 취소 시</td><td class="c${f !== '0%' ? ' acc' : ''}">${esc(f)} 수수료 부과</td></tr>`).join('')}</table>` : '') + (notes.length ? list(notes) : '');
    };
    const RF = m.refunds;
    must.push(`<div class="card"><div class="card-h">취소 및 환불 규정</div><div class="card-b">${RF.length === 1 ? refundHtml(RF[0]) : `<p class="rf-note">상품에 따라 아래 규정 중 하나가 적용됩니다. 구매하신 상품의 규정은 상품 안내를 확인해 주세요.</p>` + RF.map((rf, i) => `<h4>규정 ${String.fromCharCode(65 + i)}</h4>${refundHtml(rf)}`).join('')}</div></div>`);
    h.push(sec('BEFORE YOU BOOK', '꼭 확인해 주세요', must.join(''), true));

    // 6. 오시는 길 · 고객센터
    const parking = m.fac.some((f) => f.name === '주차시설');
    h.push(sec('LOCATION', '오시는 길', (m.map ? `<div class="map"><img src="${m.map}" alt=""></div>` : '') + table([['주소', esc(m.d.address)], ...(parking ? [['주차', '주차시설 있음 (등록 시설 기준)']] : [])])));
    h.push(sec('CUSTOMER CENTER', '고객센터', `<div class="cs"><b>놀이의발견 고객센터</b><div class="cs-tel">${CS.tel}</div><p>${CS.hours}</p></div>`, true));
    h.push(`<div class="foot">사진은 이해를 돕기 위한 이미지로 실제와 다를 수 있습니다.</div>`);
    return `<div class="ssd">${h.join('\n')}</div>`;
  }

  // 사람이 봐야 할 점만 (render_short 의 자동 검수 중 화면에 필요한 것)
  function checks(m, raw) {
    const w = [];
    if (!m.hero) w.push('대표 사진 없음');
    m.rooms.filter((r) => !r.images.length).forEach((r) => w.push(`객실 사진 없음: ${r.name}`));
    if (m.fac.length && !m.fac.some((f) => f.images.length)) w.push('부대시설 사진 미지정 (시설 이름만 표기)');
    if (!m.map) w.push('지도 없음 (주소만)');
    if (m.refunds.some((r) => /%/.test(r) && !refundTable(r).rows.length)) w.push('환불 규정을 표로 옮기지 못해 원문 그대로 실음');
    if ((raw.errors || []).length) w.push('수집 오류: ' + raw.errors.join(' / '));
    return w;
  }

  let picksP = null;
  const picks = () => (picksP ||= fetch('detail/picks.json?v=20261124b').then((r) => (r.ok ? r.json() : {})).catch(() => ({})));
  async function load(pk) {
    const r = await fetch(`${API}/detail-raw?id=${encodeURIComponent(pk)}`);
    const j = await r.json().catch(() => ({ ok: false, error: `서버 응답 오류 (${r.status})` }));
    if (!j.ok) throw new Error(j.error || '불러오지 못했어요.');
    // 공급사(웹투어 등) 숙소는 서버가 객실을 읽지 못한다 → 놀발 화면에서 미리 모아 손질해 둔 자료(detail/supplier/<PK>.json)가 있으면 쓴다
    if (!Object.keys(j.rooms || {}).length && j.detail.is_ota) {
      const s = await fetch(`detail/supplier/${encodeURIComponent(pk)}.json?t=${Date.now()}`).then((x) => (x.ok ? x.json() : null)).catch(() => null);
      if (s) { Object.assign(j.detail, s.detail); j.rooms = s.rooms; j.supplier = { at: s.collectedAt, copy: s.copy, picks: s.picks }; delete j.status; }
      else (j.status = `${j.detail.vendor?.name || '공급사'} 상품은 이 화면에서 객실을 읽지 못해요. Claude에게 PK를 알려 주시면 객실 자료를 넣어 드려요.`), j.ota = true;
    }
    return j;
  }

  root.SSD = { load, build, html, checks, picks, util: { esc, blocks, refundTable, chargeSections, infoOf, src, roomBase, josa, GENERIC_FAC, KEY_NOTICE, CS } };
})(typeof window !== 'undefined' ? window : globalThis);
