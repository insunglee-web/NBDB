// 네스스 가격비교 묶음 규칙: 옵션 이름에서 객실과 패키지를 갈라, 같은 객실을 하나로 모으고 그 안을 패키지로 나눈다.
// 「패밀리디럭스(룸온니)」「패밀리디럭스+2인 아쿠아나」 → 객실 「패밀리 디럭스」 / 패키지 「룸온리」「2인 아쿠아나」. 저장된 원본 이름은 바꾸지 않는다.
(() => {
  const P = typeof module !== 'undefined' && module.exports ? require('./parse.js') : window.NSS_PARSE;
  const ONLY = /[(\[]?\s*(?:룸\s*온\s*[리니]|room\s*only)\s*[)\]]?/i, ROOM_ONLY = '룸온리';
  const JUNK = /^(상품명\S*월|총 ?\d+ ?개|총 ?(상품 ?)?금액|[\d,]+원$)/; // 확장프로그램 1.0.0 이 객실로 잘못 저장한 선택 요약 줄
  const trim = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  function split(room, pack) { // 스토어 옵션 → { room, pack }
    let r = String(room || ''), p = String(pack || ''), extra = '';
    const only = ONLY.test(r) || ONLY.test(p); r = r.replace(ONLY, ' '); p = p.replace(ONLY, ' ');
    let dep = 0; const at = [...r].findIndex((c) => { if (c === '(' || c === '[') dep++; else if (c === ')' || c === ']') dep--; return c === '+' && !dep; });
    if (at > 0) { const c = [...r]; extra = c.slice(at + 1).join(''); r = c.slice(0, at).join(''); }
    if (only && trim(p)) { r += ' ' + p; p = ''; } // 「힐 펫룸 [애견전용](40형) room only」의 대괄호는 객실 설명
    return { room: trim(r), pack: trim(`${extra} ${p}`) || (only ? ROOM_ONLY : '') };
  }
  function splitOwn(name) { // 놀발 옵션 「[패키지] 객실」
    const s = /^(\s*\[[^\]]*\])+\s*$/.test(name) ? { room: '', pack: trim(name) } : P.splitRoom(name);
    return { room: s.room, pack: ONLY.test(s.pack) && !trim(s.pack.replace(ONLY, '')) ? ROOM_ONLY : s.pack };
  }
  // 객실 비교용: 평형·영문 코드·띄어쓰기·끝의 「룸」은 표기 차이로 본다
  const bare = (stay, t) => (P.ALIAS[stay] || []).reduce((x, re) => x.replace(re, ' '), String(t)).replace(/\(\s*\d+\s*(?:형|평)?\s*\)/g, ' ').replace(/\([A-Z]{2,4}\)/g, ' ').replace(/\[애견전용\]/g, ' ');
  const keys = (stay, t) => [P.norm(bare(stay, t)).replace(/룸$/, ''), P.roomKey(stay, bare(stay, t))].filter(Boolean);
  const sameRoom = (a, b) => a.some((x) => b.includes(x));
  const packKey = (stay, p) => (!p ? '' : p === ROOM_ONLY ? ROOM_ONLY : P.packKey(stay, p));
  const label = (p) => trim(p.replace(/[\[\]]/g, ' ').replace(/(^|\s)20\d\d년?(?=\s|$)/g, ' ').replace(/패키지|PKG/gi, ' ')) || trim(p.replace(/[\[\]]/g, ' '));
  // 놀발 옵션 이름들 → [{ room, keys, packs: [{ key, pack, name, plain }] }]. plain = 패키지 표기가 없는 놀발 기본 옵션
  function rooms(stay, names) {
    const out = new Map();
    for (const name of names) {
      const s = splitOwn(name), k = P.norm(s.room); // 놀발 객실끼리는 띄어쓰기·괄호만 다를 때 하나로
      if (!out.has(k)) out.set(k, { room: s.room || '객실명 표기 없음', keys: s.room ? keys(stay, s.room) : [], packs: [] });
      const g = out.get(k), key = packKey(stay, s.pack) || ROOM_ONLY, dup = g.packs.some((x) => x.key === key);
      g.packs.push({ key: dup ? `${key}\t${name}` : key, pack: s.pack, name, plain: !s.pack });
    }
    return [...out.values()];
  }
  // 스토어 옵션이 들어갈 객실·패키지. 놀발 객실이 딱 하나 맞을 때만 묶는다. to = 같은 조건의 놀발 옵션 이름
  function place(stay, o, list) {
    const s = split(o.room, o.pack), k = keys(stay, s.room), hit = k.length ? list.filter((g) => sameRoom(g.keys, k)) : [], key = packKey(stay, s.pack);
    const room = hit.length === 1 ? hit[0] : null, own = room && key ? room.packs.filter((x) => x.key === key) : [];
    return { ...s, keys: k, key, group: room, to: own.length === 1 ? own[0].name : '', plain: own.length === 1 && own[0].plain };
  }
  const api = { split, splitOwn, rooms, place, label, sameRoom, JUNK, ROOM_ONLY };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else window.NSS_GROUP = api;
})();
