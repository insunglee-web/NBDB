// 네스스 가격 저장: 버튼을 눌렀을 때, 보고 있는 탭 하나만 읽는다.
// 다른 페이지는 열지 않는다. 「전체 날짜 자동 수집」을 눌렀을 때만 auto.js 가 그 탭의 날짜를 차례로 고른다. 화면에 없는 날짜·가격은 만들지 않는다.
(() => {
  const P = window.NSS_PARSE, API = 'https://price-scraper-iota.vercel.app/api/';
  const $ = (id) => document.getElementById(id), p2 = (n) => String(n).padStart(2, '0'), won = (n) => n.toLocaleString('ko-KR') + '원';
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; };
  const md = (d) => `${+d.slice(0, 4)}.${+d.slice(5, 7)}.${+d.slice(8)}`;
  let tabId = 0, page = null, store = null, list = [], fac = null, saved = [], turn = 0;

  const say = (t, kind = '') => { $('msg').textContent = t; $('msg').className = kind; };
  const stop = (t) => { $('main').hidden = true; $('again').hidden = false; say(t, 'err'); };
  async function call(path, body) {
    let r, j;
    try { r = await fetch(API + path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}); j = await r.json(); } catch (e) { throw new Error('대시보드 서버에 연결하지 못했어요.'); }
    if (!j.ok) throw new Error(j.error || '서버 오류가 났어요.');
    return j;
  }

  // 탭 안에서 실행: Ctrl+A 로 복사할 때와 같은 글자를 얻고, 원래 선택은 되돌린다
  function grab() {
    const s = getSelection(), keep = Array.from({ length: s.rangeCount }, (_, i) => s.getRangeAt(i).cloneRange());
    s.selectAllChildren(document.body); const copy = s.toString();
    s.removeAllRanges(); keep.forEach((r) => s.addRange(r));
    return { copy, shown: document.body.innerText, url: location.href };
  }

  async function read() {
    $('again').hidden = true; $('main').hidden = true; $('done').hidden = true; say('페이지를 읽는 중…');
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    tabId = tab.id; let got;
    try { [{ result: got }] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: grab }); } catch (e) { return stop('이 페이지는 읽을 수 없어요. 스마트스토어 상품 페이지에서 눌러 주세요.'); }
    const m = got && got.url.match(/^https:\/\/(?:m\.)?smartstore\.naver\.com\/([^/?#]+)\/products\/(\d+)/);
    if (!m) return stop('스마트스토어 상품 페이지가 아니에요. 상품을 연 탭에서 눌러 주세요.');
    store = P.STORES.find(([, s]) => s === m[1]);
    if (!store) return stop(`지정한 8개 스토어가 아니에요 (${m[1]}).`);
    const text = [got.copy, got.shown].find((t) => t && P.isPage(t));
    if (!text) return stop('상품 가격이나 옵션을 찾지 못했어요. 페이지가 다 열린 뒤 다시 눌러 주세요.');
    const r = P.parsePage(text, got.url, today());
    if (r.no !== m[2]) return stop('주소의 상품번호와 화면의 상품번호가 달라요. 새로고침한 뒤 다시 눌러 주세요.');
    if (r.kind === 'chosen') return stop('객실이 이미 선택되어 있어요. 새로고침한 뒤 객실을 고르지 않은 채 다시 눌러 주세요.');
    page = r; show();
    let base; try { list = base = (await call('nolbal-facilities')).facilities; } catch (e) { return stop('시설 목록을 불러오지 못했어요. ' + e.message); }
    try { // 대시보드와 같은 시설 목록. 이름이 같은 시설은 번호를 붙이고, 자동 찾기는 [특가] 시설에서만 한다
      const ids = new Set(base.map((f) => f.id)), more = (await (await fetch('https://insunglee-web.github.io/NBDB/nss/stays.json', { cache: 'no-cache' })).json()).filter(([id]) => !ids.has(id)).map(([id, name]) => ({ id, name })), used = new Set(base.map((f) => f.name));
      for (const f of more) { if (used.has(f.name)) f.name += ` (${f.id})`; used.add(f.name); }
      list = [...base, ...more];
    } catch (e) { /* 못 받으면 [특가] 시설만 */ }
    $('facs').replaceChildren(...list.map((f) => Object.assign(document.createElement('option'), { value: f.name })));
    const last = localStorage.getItem('fac:' + r.no); // 이 상품을 전에 저장한 시설
    const known = last && list.find((f) => String(f.id) === last), auto = known || P.facilityFinder(base)(r.name, null);
    $('main').hidden = false; say('');
    $('fac').value = auto ? auto.name : '';
    await choose(auto, known ? '이 상품을 전에 저장한 시설이에요.' : auto ? '상품명으로 자동으로 찾았어요. 다르면 바꿔 주세요.' : '');
    if (!auto) $('fac').focus();
  }

  function show() {
    const r = page; $('save').hidden = $('roomBox').hidden = !r.offers.length; if (!r.offers.length) $('count').textContent = '';
    const on = r.offers.filter((o) => !o.soldOut), days = r.offers.map((o) => o.date).sort();
    $('product').replaceChildren(r.name, Object.assign(document.createElement('small'), { textContent: `${store[0]}${r.seller ? ` (${r.seller})` : ''} · 상품번호 ${r.no} · 상품 가격 ${won(r.base)}` }));
    if (r.offers.length) $('count').textContent = r.kind === 'days' ? `날짜 ${r.offers.length}개 (${md(days[0])} ~ ${md(days[days.length - 1])}), 판매 중 ${on.length}개` : `${md(r.picked)} 객실 ${r.offers.length}개, 판매 중 ${on.length}개`;
  }

  async function choose(f, note) {
    const my = ++turn; fac = f; saved = []; $('save').disabled = $('auto').disabled = true;
    $('facNote').textContent = f ? note : '자동으로 찾지 못했어요. 시설명을 검색해 목록에서 골라 주세요.'; $('facNote').className = f ? 'note' : 'note need';
    rooms(null); if (!f) return;
    $('matchNote').textContent = '놀발 객실과 맞춰 보는 중…';
    const t = today(), days = page.offers.map((o) => o.date).filter((d) => d >= t).sort();
    let names = null;
    const [a, b] = await Promise.allSettled([call(`nss?stay=${f.id}`), days.length ? call(`nolbal-lowest?q=${f.id}&from=${days[0]}&to=${days[days.length - 1]}`) : Promise.reject()]);
    if (my !== turn) return; // 그사이 다른 시설을 고름
    if (a.status === 'fulfilled') saved = a.value.rows;
    if (b.status === 'fulfilled') names = [...new Set(P.ownRows('', b.value, '').map((x) => x.name))];
    const ad = saved.find((x) => x.t === 'ad' && x.id === page.no);
    document.querySelector(`input[name=ad][value="${ad ? ad.v : ''}"]`).checked = true;
    rooms(names); $('save').disabled = $('auto').disabled = false;
  }

  function rooms(names) {
    const g = new Map(); for (const o of page.offers) { const k = `${o.room}|${o.pack}`; (g.get(k) || g.set(k, []).get(k)).push(o); }
    let ok = 0;
    $('rooms').replaceChildren(...[...g.values()].map((l) => {
      const o = l[0], on = l.filter((x) => !x.soldOut).map((x) => x.sale), row = document.createElement('div'), left = document.createElement('span'), right = document.createElement('span'), s = document.createElement('small');
      const link = fac && saved.find((x) => x.t === 'link' && x.id === `${o.room}|${o.pack}`), to = link ? link.v : names && fac ? P.autoLink(fac.name, o, names) : '';
      if (to) ok++;
      s.textContent = `${o.pack || '패키지 확인 불가'}${!fac || (!names && !link) ? '' : to ? '' : ' · 검토 대기'}`; if (names && !to) s.className = 'need';
      left.append(o.room || '객실 확인 불가', s); right.textContent = !on.length ? '마감' : Math.min(...on) === Math.max(...on) ? won(on[0]) : `${won(Math.min(...on))}부터`;
      row.append(left, right); return row;
    }));
    $('matchNote').textContent = !fac ? '' : names && names.length ? `${g.size}개 중 ${ok}개 자동 연결${g.size > ok ? `, ${g.size - ok}개는 검토 대기로 저장` : ''}` : '놀발 요금이 없어 연결은 대시보드에서 확인해요';
  }

  $('fac').addEventListener('input', () => { const v = $('fac').value.trim(), f = list.find((x) => x.name === v) || null; if (f !== fac || !f) choose(f, '직접 골랐어요.'); });
  $('again').addEventListener('click', () => read().catch(() => stop('페이지를 읽지 못했어요.')));
  $('auto').addEventListener('click', async () => {
    if (!fac) return; $('auto').disabled = true;
    const job = { no: page.no, store: store[1], stay: String(fac.id), facility: fac.name, ad: document.querySelector('input[name=ad]:checked').value }, target = { tabId };
    try {
      await chrome.scripting.executeScript({ target, files: ['lib/match.js', 'lib/parse.js', 'auto.js'] });
      const [{ result }] = await chrome.scripting.executeScript({ target, args: [job], func: (j) => (window.NSS_AUTO.busy() ? 'busy' : (window.NSS_AUTO.start(j), 'ok')) });
      localStorage.setItem('fac:' + page.no, String(fac.id)); $('main').hidden = true;
      say(result === 'busy' ? '이미 수집하고 있어요. 상품 페이지 오른쪽 아래에서 진행 상황을 확인해 주세요.' : '수집을 시작했어요. 상품 페이지 오른쪽 아래에서 진행 상황을 확인해 주세요. 끝날 때까지 그 탭을 닫거나 가리지 마세요.', 'ok');
    } catch (e) { say('자동 수집을 시작하지 못했어요. 페이지를 새로고침한 뒤 다시 눌러 주세요.', 'err'); $('auto').disabled = false; }
  });
  $('save').addEventListener('click', async () => {
    const ad = document.querySelector('input[name=ad]:checked').value, set = [P.pageItem(page, store[1], 'extension')]; if (!fac) return;
    if (ad) set.push({ t: 'ad', id: page.no, v: ad });
    $('save').disabled = true; say('저장하는 중…');
    try { const j = await call('nss', { action: 'put', stay: String(fac.id), set }); localStorage.setItem('fac:' + page.no, String(fac.id)); $('main').hidden = true; $('done').hidden = false; $('again').hidden = false; say(`${fac.name}에 가격 ${page.offers.length}개를 저장했어요 (${j.at}).`, 'ok'); } catch (e) { say('저장하지 못했어요. ' + e.message, 'err'); $('save').disabled = false; }
  });
  // 중간에 끊겨 저장하지 못한 자동 수집 (로그인 화면으로 넘어간 경우에도 보임)
  async function draft() {
    const { draft: d } = await chrome.storage.local.get('draft'); if (!d) return;
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    let on = false; try { on = (await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: () => !!(window.NSS_AUTO && window.NSS_AUTO.busy()) }))[0].result; } catch (e) { /* 로그인 화면 등 읽을 수 없는 탭 */ } if (on) return;
    const o = d.body.items[0].o; $('draft').hidden = false;
    $('draftMsg').textContent = `저장하지 않은 수집이 있어요: ${d.facility}, 날짜 ${new Set(o.map((x) => x[0])).size}개, 가격 ${o.length}개 (${o[o.length - 1][6]})`;
    $('draftDrop').onclick = async () => { await chrome.storage.local.remove('draft'); $('draft').hidden = true; };
    $('draftSave').onclick = async () => {
      $('draftSave').disabled = true;
      try { const j = await call('nss', d.body); await chrome.storage.local.remove('draft'); if (d.ad) await call('nss', { action: 'put', stay: d.body.stay, set: [{ t: 'ad', id: d.no, v: d.ad }] }).catch(() => {}); $('draftMsg').textContent = `${d.facility}에 가격 ${j.saved}개를 저장했어요.`; $('draftSave').hidden = $('draftDrop').hidden = true; } catch (e) { $('draftMsg').textContent = '저장하지 못했어요. ' + e.message; $('draftSave').disabled = false; }
    };
  }
  draft().catch(() => {});
  read().catch(() => stop('페이지를 읽지 못했어요.'));
})();
