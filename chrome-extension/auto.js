// 전체 날짜 자동 수집: 사용자가 버튼을 눌렀을 때, 보고 있는 상품 페이지 안에서만 날짜를 하나씩 골라 객실 목록을 읽고 마지막에 한 번 저장한다.
// 다른 페이지를 열지 않고, 객실 선택·구매·장바구니는 누르지 않는다. 로그인·보안 확인이 나오면 멈춘다. 화면에 없는 날짜·가격은 만들지 않는다.
(() => {
  if (window.NSS_AUTO) return;
  const P = window.NSS_PARSE, API = 'https://price-scraper-iota.vercel.app/api/nss', WAIT = { gap: [1000, 1500], open: 5000 };
  const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms)), p2 = (n) => String(n).padStart(2, '0'), tidy = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; }, clock = () => { const d = new Date(); return `${today()} ${p2(d.getHours())}:${p2(d.getMinutes())}`; };
  const shown = (e) => e.getClientRects().length > 0, label = (e) => tidy(e.innerText || e.textContent);
  const DATE = /날짜|투숙|체크인|숙박일|이용일|입실|\d{1,2}월\s*\d{1,2}일|20\d\d-\d\d-\d\d/, NOT = /^(구매|찜|장바구니|톡톡|선물|도움말|수량|닫기|펼치기)|구매하기/;
  class Halt extends Error {}
  let running = false, stop = false, saveNow = false, ui = null;

  // ── 진행 표시: body 밖의 닫힌 칸이라 상품 페이지 글자에 섞이지 않는다 ──
  function panel() {
    document.getElementById('nss-auto')?.remove();
    const host = Object.assign(document.createElement('div'), { id: 'nss-auto' }); document.documentElement.append(host);
    const r = host.attachShadow({ mode: 'closed' });
    r.innerHTML = `<style>section{position:fixed;right:20px;bottom:20px;z-index:2147483647;width:300px;padding:16px;background:#fff;color:#1c2530;border:1px solid #9aa6b5;border-radius:10px;box-shadow:0 6px 24px rgba(20,30,45,.18);font:14px/1.5 "Malgun Gothic",sans-serif;font-variant-numeric:tabular-nums}
      h2{margin:0 0 6px;font-size:15px}p{margin:0 0 8px;overflow-wrap:anywhere}small{display:block;max-height:110px;overflow:auto;color:#8a5606;font-size:12.5px;white-space:pre-line}progress{width:100%;height:8px;accent-color:#0b6f65}
      button,a{display:inline-block;margin:8px 6px 0 0;padding:7px 12px;border:1px solid #9aa6b5;border-radius:8px;background:#fff;color:inherit;font:inherit;text-decoration:none;cursor:pointer}.go{background:#0b6f65;border-color:#0b6f65;color:#fff}[hidden]{display:none}:focus-visible{outline:2px solid #0b6f65;outline-offset:2px}</style>
      <section role="region" aria-label="네스스 가격 자동 수집"><h2>전체 날짜 자동 수집</h2><p role="status"></p><progress max="1" value="0"></progress><small></small><button type="button" data-b="stop">중지</button><button type="button" data-b="half" hidden>중지 후 지금까지 저장</button><button type="button" class="go" data-b="save" hidden></button><a class="go" target="_blank" rel="noopener" href="https://insunglee-web.github.io/NBDB/" hidden>대시보드 열기</a><button type="button" data-b="close" hidden>닫기</button></section>`;
    const q = (s) => r.querySelector(s); q('[data-b=close]').onclick = () => host.remove(); const halt = (s) => () => { stop = true; saveNow = s; q('[data-b=stop]').disabled = q('[data-b=half]').disabled = true; }; q('[data-b=stop]').onclick = halt(false); q('[data-b=half]').onclick = halt(true);
    return { say: (t) => { q('p').textContent = t; }, some: () => { q('[data-b=half]').hidden = false; }, note: (t) => { q('small').textContent = t; }, bar: (n, m) => { q('progress').max = m || 1; q('progress').value = n; },
      end: (link) => { q('[data-b=stop]').hidden = q('[data-b=half]').hidden = true; q('[data-b=close]').hidden = false; q('progress').hidden = true; q('a').hidden = !link; },
      offer: (t, fn) => { const b = q('[data-b=save]'); b.textContent = t; b.hidden = false; b.disabled = false; b.onclick = () => { b.disabled = true; fn(); }; }, done: () => { q('[data-b=save]').hidden = true; } };
  }

  // ── 화면 읽기 ──
  function text() { const s = getSelection(); s.selectAllChildren(document.body); const t = s.toString(); s.removeAllRanges(); return [t, document.body.innerText].find((x) => P.isPage(x)) || document.body.innerText; }
  function guard() {
    const t = document.body.innerText, m = !P.isPage(t) && t.match(/보안 ?확인|자동 ?입력 ?방지|captcha|비정상적인 (?:접근|접속|요청)|(?:접속|접근)이 (?:일시적으로 )?(?:제한|차단)|로그인이 필요/i);
    if (m) throw new Halt(`네이버가 「${m[0]}」 안내를 띄워서 멈췄어요.`);
    if ([...document.querySelectorAll('iframe[src*="captcha" i], img[src*="captcha" i]')].some(shown)) throw new Halt('보안 문자가 나와서 멈췄어요.');
    if (stop) throw new Halt('멈췄어요.');
  }
  // 첫 번째 「옵션 선택」 칸과 그 안의 펼침 버튼들 (화면 아래 구매 막대에도 같은 칸이 있음)
  function boxes() {
    const own = (e) => [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim();
    for (const l of [...document.querySelectorAll('body *')].filter((e) => /^옵션 선택/.test(own(e)))) {
      for (let b = l.parentElement; b && b !== document.body; b = b.parentElement) {
        const all = (q) => [...b.querySelectorAll(q)].filter((e) => shown(e) && !e.closest('li, [role="option"]') && label(e) && !NOT.test(label(e)));
        let t = all('[aria-haspopup="listbox"], [role="combobox"]'); if (!t.length) t = all('a[role="button"], a[href="#"], a[href$="#"], button');
        if (t.some((e) => DATE.test(label(e)))) return { root: b, t };
        if (b.querySelector('a, button') && /구매하기/.test(b.innerText)) break; // 옵션 칸을 벗어남
      }
    }
    return { root: null, t: [] };
  }
  function items(i) { // i번째 칸의 펼친 목록: 그 칸 다음부터 다음 칸 앞까지
    const { root, t } = boxes(), a = t[i], b = t[i + 1]; if (!a) return [];
    const id = a.getAttribute('aria-controls') || a.getAttribute('aria-owns'), c = id && document.getElementById(id);
    const pick = (r) => { const o = [...r.querySelectorAll('[role="option"]')].filter(shown); return (o.length ? o : [...r.querySelectorAll('li')].filter(shown)).filter((e) => label(e)); };
    if (c && pick(c).length) return pick(c);
    return pick(root).filter((e) => a.compareDocumentPosition(e) & 4 && (!b || b.compareDocumentPosition(e) & 2));
  }
  const until = async (fn, why, ms = WAIT.open) => { for (const end = Date.now() + ms; ;) { const v = fn(); if (v) return v; if (Date.now() > end) throw new Error(why); await sleep(120); } };
  const rows = (i) => { const l = items(i); return l.length && l; };
  async function open(i) { // 다른 칸의 목록이 열려 있으면 첫 클릭이 그 목록을 닫기만 할 수 있어, 안 열렸으면 다시 누른다
    for (let n = 0; n < 3 && !rows(i); n++) { const t = boxes().t[i]; if (!t) throw new Error('옵션 칸을 찾지 못함'); t.click(); await until(() => rows(i), '', 800).catch(() => {}); }
    if (!rows(i)) throw new Error('옵션 목록이 펼쳐지지 않음'); return items(i);
  }
  async function settled() { let a = text(); for (let i = 0; i < 10; i++) { await sleep(200); const b = text(); if (a === b) return b; a = b; } throw new Error('화면 내용이 계속 바뀜'); }
  const press = (e) => (e.matches('a, button') ? e : e.querySelector('a, button') || e).click();

  async function collect(job, out) {
    const day = today(), read = async () => P.parsePage(await settled(), location.href, day), dateOf = (x) => (/^(20\d\d|\d{1,2}월)/.test(x) ? P.dateOf(x, day) : '');
    const t0 = text(), a = t0.lastIndexOf('상품 가격', t0.indexOf('옵션 선택')), part = t0.slice(Math.max(a, 0), t0.indexOf('구매하기', Math.max(a, 0)));
    if (/(^|\n)\s*(총 ?\d+ ?개|총 ?(상품 ?)?금액)/.test(part)) throw new Halt('객실이 이미 선택되어 있어요. 페이지를 새로고침하고 객실을 고르지 않은 채 다시 눌러 주세요.');
    const { t } = boxes(); if (!t.length) throw new Halt('날짜 옵션 칸을 찾지 못했어요. 이 상품은 날짜 목록을 펼친 뒤 「지금 화면만 저장」을 써 주세요.');
    let d = 0, list = null;
    for (; d < t.length && !list; d++) { // 날짜보다 앞에 있는 칸은 사용자가 이미 고른 것만 지나간다. 대신 고르지 않는다
      const x = label(t[d]), picked = x.split(' / ').slice(1).join(' / '); if (picked && !dateOf(picked)) continue;
      const l = (await open(d)).map(label); if (l.every(dateOf)) { list = l; break; }
      throw new Halt(`「${x}」을 먼저 골라 주세요. 그다음 확장프로그램을 다시 눌러 주세요.`);
    }
    if (!list) throw new Halt('날짜 목록을 찾지 못했어요.');
    const n = boxes().t.length - d - 1; if (n > 1) throw new Halt(`날짜 뒤에 고를 옵션이 ${n}단계라 객실 가격을 확정할 수 없어요.`);
    const first = await read(); if (first.no !== job.no) throw new Halt('주소와 화면의 상품번호가 달라요. 새로고침한 뒤 다시 눌러 주세요.');
    out.name = first.name; out.seller = first.seller;
    if (!n) { // 날짜만 고르는 상품은 목록 하나가 전부
      if (first.kind !== 'days' || first.offers.length !== list.length) throw new Halt('날짜 목록을 모두 읽지 못했어요.');
      const at = clock(); out.o = first.offers.map((o) => ({ ...o, at })); return;
    }
    const all = list.map((x) => ({ x, date: dateOf(x), off: /품절/.test(x) })), todo = all.filter((x) => !x.off); out.off = all.length - todo.length; let bad = 0, again = 0;
    for (const [i, { x, date }] of todo.entries()) {
      guard(); ui.bar(i, todo.length); ui.say(`진행 중 (${i + 1} / ${todo.length}일) · ${+date.slice(5, 7)}월 ${+date.slice(8)}일 · 가격 ${out.o.length}개`);
      for (again = 1; again >= 0; again--) try { // 못 읽은 날짜는 한 번만 더 본다
        await sleep(WAIT.gap[0] + Math.random() * (WAIT.gap[1] - WAIT.gap[0])); guard();
        const e = (await open(d)).find((y) => label(y) === x); if (!e) throw new Error('날짜가 목록에서 사라짐');
        press(e); await until(() => { const b = boxes().t[d]; return b && dateOf(label(b).split(' / ').pop()) === date; }, '날짜가 선택되지 않음');
        const c = (await open(d + 1)).length, r = await read();
        if (r.no !== job.no || r.kind !== 'rooms' || r.picked !== date) throw new Error('고른 날짜의 객실 목록을 확인하지 못함');
        if (r.offers.length !== c) throw new Error(`객실 ${c}개 중 ${r.offers.length}개만 읽힘`);
        const at = clock(), k = (o) => `${o.room}|${o.pack}`, m = new Map(); for (const o of r.offers) m.set(k(o), (m.get(k(o)) || 0) + 1);
        const same = r.offers.filter((o) => m.get(k(o)) > 1).length; if (same) out.bad.push(`${date}: 이름이 같아 구분할 수 없는 옵션 ${same}개 제외`);
        out.o.push(...r.offers.filter((o) => m.get(k(o)) === 1).map((o) => ({ ...o, at }))); bad = 0; await keep(job, out); if (out.o.length) ui.some(); break;
      } catch (e) { guard(); if (again) continue; out.bad.push(`${date}: ${e.message}`); if (++bad >= 3) throw new Halt('3번 연속 읽지 못해 멈췄어요.'); }
      ui.note(out.bad.join('\n'));
    }
  }

  // 페이지가 로그인 화면 등으로 넘어가도 읽은 값이 남도록 이 PC에 잠시 둔다. 저장하면 지우고, 남아 있으면 팝업에서 저장하거나 지울 수 있다
  const body = (job, out) => ({ stay: job.stay, action: 'import', collection_method: 'extension', items: [{ no: job.no, store: job.store, name: out.name, seller: out.seller, product_url: `https://smartstore.naver.com/${job.store}/products/${job.no}`, o: out.o.map((o) => [o.date, o.room, o.pack, o.sale, o.soldOut ? 1 : 0, '옵션가', o.at, '']) }] });
  const keep = (job, out) => chrome.storage.local.set({ draft: { facility: job.facility, no: job.no, ad: job.ad, body: body(job, out) } }).catch(() => {});
  async function send(job, out) {
    ui.done(); ui.say('저장하는 중…');
    const post = async (b) => { let j; try { j = await (await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) })).json(); } catch (e) { throw new Error('대시보드 서버에 연결하지 못했어요.'); } if (!j.ok) throw new Error(j.error || '서버 오류가 났어요.'); return j; };
    try {
      const j = await post(body(job, out)); await chrome.storage.local.remove('draft').catch(() => {});
      let ad = ''; if (job.ad) await post({ stay: job.stay, action: 'put', set: [{ t: 'ad', id: job.no, v: job.ad }] }).catch(() => { ad = ' 광고 표시는 저장하지 못했으니 대시보드에서 골라 주세요.'; });
      ui.say(`${job.facility}에 날짜 ${new Set(out.o.map((o) => o.date)).size}개, 가격 ${j.saved}개를 저장했어요.${out.off ? ` 품절 날짜 ${out.off}개는 객실을 볼 수 없어 뺐어요.` : ''}${out.bad.length ? ` 읽지 못한 항목 ${out.bad.length}건이 있어요.` : ''}${ad}`); ui.end(true);
    } catch (e) { ui.say(`저장하지 못했어요. ${e.message}`); ui.end(); ui.offer('다시 저장', () => send(job, out)); }
  }

  async function start(job) { // job: { no, store, stay, facility, ad }
    if (running) return 'running'; running = true; stop = saveNow = false; ui = panel(); ui.say('날짜 목록을 여는 중…');
    const out = { name: '', seller: '', o: [], off: 0, bad: [] };
    const leave = (e) => e.preventDefault(); addEventListener('beforeunload', leave);
    try { guard(); await collect(job, out); if (out.o.length) await send(job, out); else { ui.say('읽은 가격이 없어요.'); ui.end(); } } catch (e) {
      ui.say(`${e instanceof Halt ? e.message : '읽지 못했어요. ' + e.message}${out.o.length ? ` 지금까지 날짜 ${new Set(out.o.map((o) => o.date)).size}개, 가격 ${out.o.length}개를 읽었어요.` : ''}`);
      ui.end(); if (out.o.length) ui.offer('여기까지 저장', () => send(job, out));
      if (saveNow && out.o.length) await send(job, out);
    } finally { running = false; removeEventListener('beforeunload', leave); ui.note(out.bad.join('\n')); }
  }
  window.NSS_AUTO = { start, busy: () => running };
})();
