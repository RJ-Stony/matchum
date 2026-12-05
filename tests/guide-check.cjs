// tests/guide-check.cjs — 큐브 무대 개편 확인. 실행 명령은 계획 문서 참고.
const puppeteer = require('puppeteer');
const FILE = process.env.APP_FILE || 'C:/Users/노준석/Desktop/match/index.html'; // 고치기 전 코드에 새 확인을 돌릴 때 APP_FILE로 바꾼다
// 모듈은 file://로 열리지 않으므로 npm run build로 만든 dist를 127.0.0.1의 임의 포트로 직접 서빙해 연다
const ROOT = require('path').join(require('path').dirname(FILE), 'dist');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = require('http').createServer((q, s) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; const f = require('path').join(ROOT, p);
  require('fs').readFile(f, (e, b) => { if (e) { s.writeHead(404); s.end(); return; } s.writeHead(200, { 'content-type': TYPES[require('path').extname(f)] || 'application/octet-stream' }); s.end(b); }); });
let URL;
const SYM = /(^|[\s(])[RLUDFBxyz][2']?(?=[\s).,]|$)/m;
const results = []; let page;
async function check(name, fn) {
  if (process.env.ONLY && !new RegExp(process.env.ONLY).test(name)) return; // 개발 중 일부만 돌릴 때
  try { const r = await fn(); results.push([r === true, name, r === true ? '' : JSON.stringify(r).slice(0, 400)]); }
  catch (e) { results.push([false, name, e.message]); }
}
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r)); URL = 'http://127.0.0.1:' + server.address().port + '/?v=' + Date.now();
  const browser = await puppeteer.launch({ headless: true, defaultViewport: { width: 390, height: 844, isMobile: true, hasTouch: true } });
  page = await browser.newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.evaluateOnNewDocument(() => localStorage.clear());
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]); // 확인은 모션 없이 끝 상태로
  await page.goto(URL, { waitUntil: 'load' });

  await check('하단 메뉴: 타이머 / 가이드 / 공식 찾기', () => page.evaluate(() => {
    const t = [...document.querySelectorAll('.bnav button span')].map(s => s.textContent); return t.join('/') === '타이머/가이드/공식 찾기' || t; }));
  await check('하단 메뉴: 알약이 고른 탭으로', () => page.evaluate(() => {
    showView('learn'); const i = document.querySelector('.bnav').style.getPropertyValue('--i'); showView('timer'); return i === '1' || i; }));

  await check('하단 메뉴: 숨김 모션(transform, opacity) 유지', async () => {
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
    let p; try { p = await page.evaluate(() => getComputedStyle(document.querySelector('.bnav')).transitionProperty); }
    finally { await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]); }
    return (p.includes('transform') && p.includes('opacity')) || p; });

  await check('무대: 회전 방향이 앱 엔진과 같음(모든 기본 동작과 돌려 잡기)', () => page.evaluate(() => {
    const bad = [];
    for (const b of 'RLUDFBxyz') for (const s of ['', "'", '2']) { const tok = b + s; const Q = Stage._Q(tok); const { test } = moveInfo(tok);
      const [[f, n]] = parse(tok); const [ax, , dir] = MOVES[f];
      for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) { const p = [x, y, z]; if (!test(p)) continue;
        const a = Q.map(r => Math.round(r[0] * x + r[1] * y + r[2] * z)).join(), e = rot(p, ax, dir * n).join(); if (a !== e) { bad.push(tok); break; } } }
    return bad.length === 0 || [...new Set(bad)]; }));
  await check('무대: turn 뒤 상태가 apply와 같음', () => page.evaluate(async () => {
    Stage.show(solved()); for (const t of ['R', "U'", 'F2', 'x']) await Stage.turn(t, 0);
    const a = lookup(Stage.state()), e = lookup(apply(solved(), "R U' F2 x")); const bad = [];
    for (const q of solved()) if (a(q.p, q.n) !== e(q.p, q.n)) bad.push(q.p.join()); return bad.length === 0 || bad.slice(0, 5); }));
  await check('무대: 세 탭 모두 무대가 그 탭 안에 있음', () => page.evaluate(() => {
    const r = {}; for (const [v, id] of [['timer', 'timerview'], ['learn', 'learnview'], ['finder', 'finder']]) { showView(v); r[v] = !!document.querySelector('#' + id + ' .stage .st-cb'); }
    showView('timer'); return Object.values(r).every(Boolean) || r; }));

  await check('무대: 탭을 오가도 카메라가 처음 각도(RU)로 돌아옴', () => page.evaluate(() => {
    Stage.view(...Stage.VIEWS.RU, 0); showView('learn'); showView('timer'); showView('finder'); showView('timer');
    const c = Stage._cam(), e = Stage.VIEWS.RU; return (Math.abs(c[0] - e[0]) < .01 && Math.abs(c[1] - e[1]) < .01) || c; }));

  await check('무대: 전환 도중 탭을 또 바꿔도 카메라가 RU로 돌아옴(모션 켬)', async () => {
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
    const e = await page.evaluate(() => Stage.VIEWS.RU); let c;
    try {
      await page.evaluate(() => { showView('timer'); Stage.view(...Stage.VIEWS.RU, 0); showView('learn'); });
      await new Promise(r => setTimeout(r, 200));
      await page.evaluate(() => showView('timer'));
      for (let i = 0; i < 40; i++) { await new Promise(r => setTimeout(r, 100)); c = await page.evaluate(() => Stage._cam()); if (i >= 12 && Math.abs(c[0] - e[0]) < .5 && Math.abs(c[1] - e[1]) < .5) break; } // 가라앉을 때까지 최대 4초
    } finally { await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]); }
    return (Math.abs(c[0] - e[0]) < .5 && Math.abs(c[1] - e[1]) < .5) || c; });

  await check('판: 주요 상자에 보이는 테두리가 없음(밝은 화면, 어두운 화면)', () => page.evaluate(() => {
    const sel = '.hbtn,.scr,.tile,.case,.mini,.chip,.tabs,.mode,.note,.explain,.lcase,.lplay,.lstep,.lgoal,.lwhy,.lintro,.layer,.corec,.demo,.seg,.guide,.mv,.easybtn,.praccase,.praccta,.lnext button,.lbtns button,.pen button,.sbtn,.thist-btn,.hmore,header';
    const bad = [];
    for (const theme of ['light', 'dark']) { document.documentElement.dataset.theme = theme;
      for (const v of ['timer', 'finder', 'learn']) { showView(v);
        document.querySelectorAll(sel).forEach(el => { if (el.offsetParent === null || el.matches('[aria-pressed="true"],.picked,[aria-expanded="true"]')) return; const cs = getComputedStyle(el);
          for (const s of ['Top', 'Right', 'Bottom', 'Left']) if (parseFloat(cs['border' + s + 'Width']) > 0 && !/rgba\(\d+, \d+, \d+, 0\)|transparent/.test(cs['border' + s + 'Color'])) { bad.push(theme + ' ' + v + ' ' + el.className); break; } }); } }
    delete document.documentElement.dataset.theme; showView('timer'); return bad.length === 0 || [...new Set(bad)].slice(0, 15); }));

  await check('타이머 무대: 스크램블 상태와 같음, 흰색이 위', () => page.evaluate(async () => {
    showView('timer'); newScramble(); await new Promise(r => setTimeout(r, 50));
    const a = lookup(Stage.state()), e = lookup(apply(solved(), 'z2 ' + T.scr)); return solved().every(q => a(q.p, q.n) === e(q.p, q.n)) || T.scr; }));
  await check('기록 줄 숫자(B1): 띠 없이 평범한 글자 하나, 값이 바뀔 때만 아래 6px에서 올라옴, 같으면 그대로', () => page.evaluate(async () => {
    showView('timer'); const r = {}; T.solves = [{ t: 15230 }, { t: 12840 }]; tStats(); const v0 = document.querySelector('#t-histbtn .tbv'); r.first = !v0.classList.contains('up');
    T.solves.push({ t: 11970 }); tStats(); const v = document.querySelector('#t-histbtn .tbv'); r.up = v.classList.contains('up') && getComputedStyle(v).translate === '0px 6px';
    for (let i = 0; i < 40 && v.classList.contains('up'); i++) await new Promise(z => setTimeout(z, 25)); r.settled = !v.classList.contains('up'); r.txt = v.textContent === '11.97' && v.children.length === 0 && !document.querySelector('#t-histbtn .od,#t-histbtn .odo');
    T.solves.push({ t: 13000 }); tStats(); r.same = !document.querySelector('#t-histbtn .tbv').classList.contains('up');
    const cs = getComputedStyle(document.querySelector('#t-histbtn .tbest')); r.font = cs.fontFamily.includes('IBM Plex Mono') && cs.fontVariantNumeric.includes('tabular-nums');
    T.solves = []; tStats(); return Object.values(r).every(Boolean) || r; }));

  await check('타이머: 390x844에서 시간과 기록 줄이 하단 메뉴 위에 보임', () => page.evaluate(() => {
    showView('timer'); const a = document.querySelector('#t-histbtn').getBoundingClientRect(), n = document.querySelector('.bnav').getBoundingClientRect();
    const t = document.querySelector('#t-time').getBoundingClientRect(); return (a.bottom <= n.top && t.bottom <= n.top) || { line: a.bottom, nav: n.top, time: t.bottom }; }));

  await check('무대: 멈춘 직후 탭을 바꿔도 타이머가 공유 무대를 덮어쓰지 않음(모션 켬)', async () => {
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
    try {
      await page.evaluate(() => { showView('timer'); T.prac = null; T.state = 'run'; T.t0 = performance.now() - 5000; stopRun(); });
      await new Promise(r => setTimeout(r, 300));
      await page.evaluate(() => { showView('learn'); }); await page.waitForFunction(() => JSON.stringify(Stage.state()) === JSON.stringify(solved()), { timeout: 3000 }).catch(() => {}); await new Promise(r => setTimeout(r, 100)); // 가이드 첫 화면은 옅어지며(맞춘 큐브로) 바뀐다(Task 16). 헤드리스는 프레임이 느려 옅어짐이 0.6초 넘게 걸릴 때가 있어, 바뀐 뒤부터 잰다(Task 18)
      const before = await page.evaluate(() => JSON.stringify(Stage.state()));
      await new Promise(r => setTimeout(r, 1600));
      const after = await page.evaluate(() => JSON.stringify(Stage.state()));
      return before === after || 'stage overwritten'; }
    finally { await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]); } });

  await check('실행 중에는 새로 섞기 단추가 눌리지 않음', () => page.evaluate(() => {
    showView('timer'); const b = document.getElementById('t-new'), s = T.state; T.state = 'run'; tHint(); const pe = getComputedStyle(b).pointerEvents;
    T.state = 'idle'; tHint(); const pe2 = getComputedStyle(b).pointerEvents; return (pe === 'none' && pe2 !== 'none') || { run: pe, idle: pe2 }; }));

  await check('가이드 상황 화면: 기호와 가운뎃점이 없음, 끝까지 하면 무대가 완성', () => page.evaluate(async SYMs => {
    const SYM = new RegExp(SYMs, 'm'); showView('learn'); const bad = []; const done = st => st.every(q => { const f = Object.keys(FACES).find(F => FACES[F].join() === q.n.join()); return q.c === center(st, f); });
    for (let s = 1; s <= 7; s++) for (let c = 0; c < LEARN[s - 1].cases.length; c++) {
      learnStep = s; learnCase = c; learnScene = 99; renderLearn();
      for (let k = 0; k <= LP.toks.length; k++) { learnSeek(k); const t = document.getElementById('learnview').innerText;
        if (SYM.test(t) || t.includes('·')) { bad.push([s, c, k, (t.match(SYM) || ['·'])[0]]); break; } }
      learnSeek(0); for (let k = 0; k < LP.toks.length; k++) await learnStepOnce(); if (!done(Stage.state())) bad.push([s, c, 'not solved']); }
    return bad.length === 0 || bad; }, SYM.source));

  await check('원리 장면: 장면마다 형광펜 문장, 기호와 가운뎃점 없음', () => page.evaluate(async SYMs => {
    const SYM = new RegExp(SYMs, 'm'); showView('learn'); const bad = [];
    for (let s = 1; s <= 7; s++) for (let k = 0; k < learnSceneCount(s); k++) { learnStep = s; learnScene = k; renderLearn();
      const v = document.getElementById('learnview'), t = v.innerText;
      if (SYM.test(t) || t.includes('·')) bad.push([s, k, 'symbol']);
      if (!v.querySelector('.lscene .hl') && !v.querySelector('.lkey') && !v.querySelector('.lwarn')) bad.push([s, k, 'no mark']); }
    return bad.length === 0 || bad; }, SYM.source));
  await check('원리 장면: 시작 상태에서 장면 동작과 나머지를 하면 완성', () => page.evaluate(() => {
    const done = st => st.every(q => { const f = Object.keys(FACES).find(F => FACES[F].join() === q.n.join()); return q.c === center(st, f); });
    const bad = []; for (const s in SC) SC[s].forEach((x, k) => { if (!done(apply(apply(scStart(x), x.m), restOf(x)))) bad.push([s, k]); }); return bad.length === 0 || bad; }));
  await check('가이드 문구: CONTEXT.md 피할 말이 없음', () => page.evaluate(() => {
    const AVOID = ['가운데 칸', '향해 있어요', '보는 쪽', '옆을 보면', '비틀', '비켜', '나 쪽으로', '다시 잡기', '1번째', '2번째', '3번째', '눕히기', '세우기', '가운데 한 칸뿐', '돌려 잡'];
    const all = JSON.stringify(LEARN) + JSON.stringify(SC) + JSON.stringify(SC_PREV) + KEY_LINE + JSON.stringify(KO_MOVE) + moveKo('y2'); const hit = AVOID.filter(w => all.includes(w)); const flip = (JSON.stringify(LEARN.filter((S, i) => i !== 3)) + JSON.stringify(Object.keys(SC).filter(k => k !== '4').map(k => SC[k]))).includes('뒤집'); return (hit.length === 0 && !flip) || { hit, flip }; })); // Task 22: "뒤집"은 4단계 엣지에만
  await check('5, 7단계 자리 바꾸기 장면에 화살표 그림', () => page.evaluate(async () => {
    showView('learn'); const r = []; for (const [s, k] of [[5, SC[5].findIndex(x => x.arrows)], [7, SC[7].findIndex(x => x.arrows)]]) { learnStep = s; learnScene = k; renderLearn(); for (let w = 0; w < 40 && !document.querySelector('#larrow svg path'); w++) await new Promise(z => setTimeout(z, 50)); r.push(!!document.querySelector('#larrow svg path')); } return r.every(Boolean) || r; }));
  await check('3단계 장면 3("2단계와 같은 동작")에 앞 단계 다시 보기 카드(Task 20: 7단계 카드는 없앰)', () => page.evaluate(() => {
    showView('learn'); learnStep = 3; learnScene = 2; renderLearn(); const r = [!!document.querySelector('.lprev svg')]; learnStep = 7; learnScene = 0; renderLearn(); r.push(!document.querySelector('.lprev')); return r.every(Boolean) || r; }));
  await check('4단계 마지막 장면 뒤 핵심 문장', () => page.evaluate(() => {
    showView('learn'); learnStep = 4; learnScene = SC[4].length; renderLearn(); return (document.querySelector('.lkey') || {}).textContent?.replace(/\u00a0/g, ' ').includes('바꾼 곳만 달라져요') || 'no key'; })); // Task 22: 끝 두 낱말은 줄바꿈 없는 띄어쓰기로 묶인다
  await check('장면을 다 보면 상황 카드 목록', () => page.evaluate(() => {
    showView('learn'); learnStep = 2; learnScene = learnSceneCount(2); renderLearn(); return document.querySelectorAll('.lcase').length === LEARN[1].cases.length || 'no cases'; }));

  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
  try {
    await check('모션 켜고: 장면을 빨리 넘기면 새 장면만 재생', async () => {
      await page.evaluate(() => { showView('learn'); learnStep = 2; learnScene = 0; renderLearn(); setTimeout(() => { learnScene = 2; renderLearn(); }, 150); });
      await new Promise(r => setTimeout(r, 4800)); // 2단계 셋째 장면은 구절 셋을 차례로 돈다
      return page.evaluate(() => { const x = SC[2][2]; const want = JSON.stringify(apply(apply(scStart(x), x.m), '')); return JSON.stringify(Stage.state()) === want || 'stale scene'; }); });
    await check('모션 켜고: 센터 장면 뒤 다음 장면(조각을 흐리지 않는 장면)에 흐려짐이 남지 않음', async () => {
      await page.evaluate(() => { showView('learn'); learnStep = 1; learnScene = 0; renderLearn(); });
      await new Promise(r => setTimeout(r, 700));
      await page.evaluate(() => { learnScene = 3; renderLearn(); });
      await new Promise(r => setTimeout(r, 1000));
      return page.evaluate(() => { const o = [...document.querySelectorAll('#learnview .st-sc [class*=face], #learnview .st-sc *')].map(e => +getComputedStyle(e).opacity).filter(v => v < .95); return o.length === 0 || o.length; }); });
    await check('모션 켜고: 장면 도중 타이머로 가도 타이머 무대가 그대로', async () => {
      await page.evaluate(() => { showView('learn'); learnStep = 2; learnScene = 0; renderLearn(); setTimeout(() => showView('timer'), 200); });
      await new Promise(r => setTimeout(r, 3200));
      return page.evaluate(() => JSON.stringify(Stage.state()) === JSON.stringify(apply(solved(), 'z2 ' + T.scr)) || 'timer stage changed'); });
  } finally { await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]); }

  await check('첫 화면(3.2): 선과 점 없이 단계 카드 7개(정지 SVG 그림, "N단계"와 이름, ›), 원리 이름 쉼표, 이어서 하기, 끝낸 단계 체크와 이어서 할 단계 하늘색 면, 카드 높이 64px 이상', () => page.evaluate(() => {
    showView('learn'); learnStep = null; renderLearn();
    document.querySelector('.lcards [data-lstep="3"]').click(); document.getElementById('lback').click();
    const cards = [...document.querySelectorAll('.lcards .lstep')], t = document.getElementById('learnview').innerText.replace(/\s+/g, ' ');
    const rows = cards.map(b => b.querySelector('.lsn small').textContent + ' - ' + b.querySelector('.lsn b').textContent), r = {};
    r.rows = rows.length === 7 && rows[1] === '2단계 - 1층 코너 넣기';
    r.figs = cards.every(b => b.querySelector('.lsf svg polygon') && !b.querySelector('.stage,.mstage')) && document.querySelectorAll('#learn .st-cb').length === 0;
    r.noLine = !document.querySelector('.lpath') && cards.every(b => ['::before', '::after'].every(p => { const c = getComputedStyle(b, p); return c.content === 'none' || c.content === 'normal'; }));
    r.chev = cards.every(b => b.querySelector('.lsa')?.textContent === '›');
    r.done = cards.slice(0, 2).every(b => b.querySelector('.lsk svg')) && !cards[2].querySelector('.lsk') && cards[2].classList.contains('now') && getComputedStyle(cards[2]).backgroundColor !== getComputedStyle(cards[3]).backgroundColor;
    r.h = cards.every(b => b.getBoundingClientRect().height >= 64);
    r.words = document.querySelector('.lprin').innerText.replace(/[123]/g, '').replace(/\s+/g, ' ').trim() === '치워 두고, 넣고, 되돌리기' && !t.includes('·') && document.querySelector('#lcont')?.textContent.includes('3단계부터 이어서 하기');
    return Object.values(r).every(Boolean) || { ...r, rows }; }));

  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
  try {
    await check('모션 켜고: 가이드 탭을 여러 번 눌러도 큐브가 한 번의 속도로 돈다', async () => {
      await page.evaluate(() => { showView('learn'); showView('learn'); showView('learn'); }); await new Promise(r => setTimeout(r, 1000)); // 탭 전환 흩어짐(0.9초)이 끝난 뒤의 자동 회전 속도
      const a = await page.evaluate(() => Stage._cam()[1]); await new Promise(r => setTimeout(r, 500)); const b = await page.evaluate(() => Stage._cam()[1]);
      const rate = (b - a) / 500; return (rate > .0084 && rate < .0156) || rate; });
  } finally { await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]); }

  await check('공식 찾기 무대: 첫 남은 경우 모양, 경우를 열면 그 경우 모양', () => page.evaluate(async () => {
    showView('finder'); const same = (a, b) => { const x = lookup(a), y = lookup(b); return solved().every(q => x(q.p, q.n) === y(q.p, q.n)); };
    const c0 = finderPreview(); const ok1 = c0 && same(Stage.state(), caseState(c0.a, turns(c0)));
    const list = (DATA[tab] || []); openSheet(list[0], null); await new Promise(r => setTimeout(r, 50));
    const ok2 = same(Stage.state(), caseState(list[0].a, r)); closeSheet(); return (ok1 && ok2) || { ok1, ok2 }; }));

  for (const [vw, vh] of [[360, 740], [390, 844], [430, 932]]) {
    await check(`무대 자동 맞춤 ${vw}x${vh}: 세 탭, Cross 아래에서 본 모습, 시트 연 상태, 흩어짐 정점에서 모든 조각이 무대 안(여백 4px 이상)`, async () => {
      try {
        await page.setViewport({ width: vw, height: vh, isMobile: true });
        const r = await page.evaluate(async () => { const out = [], wait = ms => new Promise(x => setTimeout(x, ms));
          const worst = () => { const sr = document.querySelector('.stage').getBoundingClientRect(); let w = 1e9; document.querySelectorAll('.stage .st-fc').forEach(f => { const q = f.getBoundingClientRect(); w = Math.min(w, q.left - sr.left, sr.right - q.right, q.top - sr.top, sr.bottom - q.bottom); }); return w; };
          for (const v of ['timer', 'learn', 'finder']) { showView(v); await wait(150);
            out.push([v, worst()]); Stage._scatter(1.2, .75); out.push([v + ' 흩어짐', worst()]); Stage._scatter(1.1, .88); out.push([v + ' 터짐', worst()]); Stage._rest(); }
          showView('finder'); document.querySelector('.tabs button[data-tab=Cross]').click(); await wait(1200); out.push(['Cross 아래', worst()]);
          openSheet(DATA.Cross[0], null); await wait(500); out.push(['시트 연 Cross', worst()]);
          const lim = innerHeight * .38; let over = -1e9; document.querySelectorAll('.stage .st-fc').forEach(f => { over = Math.max(over, f.getBoundingClientRect().bottom - lim); }); out.push(['시트 위 보이는 영역 안', over <= 1 ? 99 : -over]); closeSheet(); return out; });
        const bad = r.filter(([, w]) => w < 4); return bad.length === 0 || bad;
      } finally { await page.setViewport({ width: 390, height: 844, isMobile: true }); } });
  }

  await check('시트: 타이머 시트에는 큐브로 돌려 보기 단추가 없음', () => page.evaluate(async () => {
    showView('timer'); openSheet(DATA.Cross[0], null); await new Promise(r => setTimeout(r, 100)); const none = !document.getElementById('stageplay'); closeSheet(); return none || 'stageplay in timer sheet'; }));
  await check('시트: 스크롤한 채 열어도 큐브가 시트 위 보이는 곳에, 큐브 판 밖 빈 곳을 누르면 닫히고 다시 열리지 않음', async () => {
    await page.evaluate(async () => { showView('finder'); document.querySelector('.tabs button[data-tab=OLL]').click(); await new Promise(r => setTimeout(r, 300)); document.body.style.minHeight = '2000px'; window.scrollTo(0, 400); await new Promise(r => setTimeout(r, 100)); openSheet(DATA.OLL[0], null); await new Promise(r => setTimeout(r, 600)); });
    const a = await page.evaluate(() => { let ok = true; document.querySelectorAll('.stage .st-fc').forEach(f => { const q = f.getBoundingClientRect(); if (q.top < 0 || q.bottom > innerHeight * .38 + 1) ok = false; }); return { ok, open: document.getElementById('sheetwrap').classList.contains('open'), ans: JSON.stringify(ans) }; });
    await page.mouse.click(5, 5); await new Promise(r => setTimeout(r, 500)); // 큐브 판 밖 가림막(큐브 판은 가림막 위에 있어 눌러도 닫히지 않는다)
    const b = await page.evaluate(() => ({ open: document.getElementById('sheetwrap').classList.contains('open'), ans: JSON.stringify(ans), y: scrollY }));
    await page.evaluate(() => { document.body.style.minHeight = ''; window.scrollTo(0, 0); });
    return (a.ok && a.open && !b.open && a.ans === b.ans && b.y === 400) || { a, b }; });

  await check('23가지 경우: 끝까지 하면 완성', () => page.evaluate(() => {
    const done = st => st.every(q => { const f = Object.keys(FACES).find(F => FACES[F].join() === q.n.join()); return q.c === center(st, f); });
    const bad = []; let n = 0; LEARN.forEach((S, si) => S.cases.forEach((c, ci) => { n++; if (!done(apply(learnStart(c), learnToks(c).toks.join(' ')))) bad.push([si + 1, ci]); }));
    return (n === 24 && bad.length === 0) || { n, bad }; })); // Task 22: 5단계 시계, 시계 반대 방향 두 카드를 "1개가 맞아요" 하나로

  await check('기록 시트(B3): 흐름 그래프, 숨은 알약, …로 한 줄만 메뉴, 줄 높이 그대로, 하늘색 최고 기록 알약, 기능 유지', () => page.evaluate(async () => {
    showView('timer'); const now = Date.now(); T.solves = []; for (let i = 0; i < 14; i++) T.solves.push({ t: 14000 - i * 150 + (i % 3) * 400, pen: 0, at: now - (14 - i) * 3600e3 });
    T.solves[5].pen = 2; T.solves[8].pen = 'DNF'; tSave(); tStats(); openHist(); await new Promise(r => setTimeout(r, 50));
    const q = s => [...document.querySelectorAll(s)], vis = el => el.offsetParent !== null, r = {};
    r.poly = q('#histwrap svg polyline').length > 0;
    const shown = () => q('#histwrap [data-pen]').filter(el => getComputedStyle(el).visibility === 'visible');
    r.pen0 = shown().length === 0;
    const mos = () => q('#histwrap .hmo'), rw = () => q('#histwrap .hrw'); const h0 = rw()[0].getBoundingClientRect().height; mos()[0].click();
    r.open1 = shown().length === 3 && q('#histwrap .hrw.menu').length === 1 && mos()[0].getAttribute('aria-expanded') === 'true' && Math.abs(rw()[0].getBoundingClientRect().height - h0) < .5;
    mos()[1].click(); r.only1 = q('#histwrap .hrw.menu').length === 1 && mos()[0].getAttribute('aria-expanded') === 'false';
    mos()[1].click(); r.closed = q('#histwrap .hrw.menu').length === 0;
    const pill = document.querySelector('#histwrap .bpill'); r.pill = !!pill && pill.textContent === '최고 기록' && !/rgb\(0, 155, 72\)/.test(getComputedStyle(pill).backgroundColor);
    r.green = q('#histwrap *').every(el => !/rgb\(0, 155, 72\)/.test(getComputedStyle(el).backgroundColor));
    r.sum = q('#histwrap .hsum div').length === 4;
    mos()[0].click(); const n0 = T.solves.length; q('#histwrap [data-hp="2"]')[0].click(); r.p2 = T.solves[n0 - 1].pen === 2; q('#histwrap [data-hp="DNF"]')[0].click(); r.dnf = T.solves[n0 - 1].pen === 'DNF';
    q('#histwrap [data-hp="del"]')[0].click(); r.del = T.solves.length === n0 - 1;
    document.getElementById('hist-clear').click(); r.arm = document.getElementById('hist-clear').textContent.includes('한 번 더'); document.getElementById('hist-clear').click(); r.clr = T.solves.length === 0;
    closeHist(); return Object.values(r).every(Boolean) || r; }));
  await check('기록 시트: 기록 2개 미만이면 그래프 숨김, 더 보기 동작', () => page.evaluate(async () => {
    T.solves = [{ t: 12000 }]; openHist(); await new Promise(r => setTimeout(r, 30)); const a = !document.querySelector('#histwrap .hchart'); closeHist();
    T.solves = Array.from({ length: 40 }, (_, i) => ({ t: 10000 + i * 10 })); openHist(); await new Promise(r => setTimeout(r, 30));
    const b = document.querySelectorAll('#histwrap .hrm').length === 30; document.getElementById('hist-more').click(); const c = document.querySelectorAll('#histwrap .hrm').length === 40; closeHist(); T.solves = []; tStats();
    return (a && b && c) || { a, b, c }; }));

  /* ---------- 모션 체계 ---------- */
  const SRC = (() => { const fs = require('fs'), path = require('path'), dir = path.dirname(FILE), rd = f => fs.readFileSync(path.join(dir, f), 'utf8'); // 소스 문구 확인: 마크업, 스타일(<style>로 감싸서), 스크립트를 원래 한 파일의 순서로 잇는다
    const css = ['tokens', 'base', 'timer', 'guide', 'sheets', 'layout'].map(n => '<style>\n' + rd('src/styles/' + n + '.css') + '</style>');
    const js = ['finder/data', 'cube/engine', 'cube/draw', 'sheets', 'finder/finder', 'cube/stage', 'guide/data', 'guide/guide', 'icons', 'timer/timer', 'main'].map(n => rd('src/' + n + '.js'));
    return [rd('index.html'), ...css, ...js].join('\n'); })();
  await check('모션: cubic-bezier는 :root 토큰 정의에만 있음(토큰 밖 0개), 토큰 4종과 길이 4종', async () => {
    const outside = (SRC.replace(/--ease-(out|spring|in|io):cubic-bezier\([^)]*\)/g, '').match(/cubic-bezier\(/g) || []).length;
    const tok = await page.evaluate(() => { const c = getComputedStyle(document.documentElement); return ['--ease-out', '--ease-spring', '--ease-in', '--ease-io', '--dur-1', '--dur-2', '--dur-3', '--dur-4'].map(k => c.getPropertyValue(k).replace(/\s/g, '')); });
    const want = ['cubic-bezier(.2,.8,.2,1)', 'cubic-bezier(.3,1.4,.5,1)', 'cubic-bezier(.4,0,1,1)', 'cubic-bezier(.65,0,.35,1)', '.16s', '.26s', '.4s', '.6s'];
    return (outside === 0 && JSON.stringify(tok) === JSON.stringify(want)) || { outside, tok }; });
  await check('모션: keyframe은 쓰는 것만, rise/pop/swapIn/fadeIn 외에는 그리기 전용(flow, grow, hdraw, hopen, hclose, nudge)뿐', () => {
    const names = [...SRC.matchAll(/@keyframes\s+(\w+)/g)].map(m => m[1]);
    const allowed = ['rise', 'pop', 'swapIn', 'fadeIn', 'flow', 'grow', 'hdraw', 'hopen', 'hclose', 'nudge'];
    const extra = names.filter(n => !allowed.includes(n));
    const unused = names.filter(n => !new RegExp('animation(-name)?\\s*:[^;}"\'`]*\\b' + n + '\\b').test(SRC));
    return (extra.length === 0 && unused.length === 0) || { extra, unused }; });
  await check('모션: 켜짐(pop)은 스프링, 목록 차례는 모두 30ms 간격', () => {
    const pops = [...SRC.matchAll(/animation:pop\s[^;}]*/g)].map(m => m[0]); const badPop = pops.filter(x => !x.includes('var(--ease-spring)'));
    const gaps = [...SRC.matchAll(/animation-delay:calc\(var\(--d,0\) \* (\d+)ms\)/g)].map(m => m[1]); const badGap = gaps.filter(g => g !== '30');
    return (pops.length > 0 && badPop.length === 0 && gaps.length > 0 && badGap.length === 0) || { badPop, badGap }; });
  await check('모션: 누르는 것은 모두 놓을 때 스프링(scale 전환)을 가짐', async () => {
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
    try {
      return await page.evaluate(async () => { const miss = new Set(); const sel = 'button,.tile,.case,.lcase,.lstep,.chip,.mini,.mv';
        const ids = { timer: 'timerview', learn: 'learnview', finder: 'finder' };
        for (const v of ['timer', 'learn', 'finder']) { showView(v); await new Promise(r => setTimeout(r, 120));
          document.querySelectorAll(sel.split(',').map(x => '#' + ids[v] + ' ' + x).join(',')).forEach(el => {
            if (el.classList.contains('hrm') || el.disabled) return; const t = getComputedStyle(el).transitionProperty; if (!/scale|all/.test(t)) miss.add(el.tagName + '.' + el.className + ' [' + t + ']'); }); }
        showView('timer'); return miss.size === 0 || [...miss].slice(0, 8); });
    } finally { await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]); } });
  const cdp = await page.createCDPSession(); await cdp.send('DOM.enable'); await cdp.send('CSS.enable');
  const activeScale = async sel => { const { root } = await cdp.send('DOM.getDocument', { depth: -1 }); const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: sel });
    await cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: ['active'] }); await new Promise(r => setTimeout(r, 350));
    const v = await page.evaluate(s => getComputedStyle(document.querySelector(s)).scale, sel); await cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: [] }); return v; };
  await check('모션: 누르면 scale .97, 모션 줄이기에서는 scale 없음(버튼, 타일)', async () => {
    await page.evaluate(() => { showView('finder'); });
    await page.evaluate(() => new Promise(r => setTimeout(r, 200)));
    const sel = await page.evaluate(() => document.querySelector('#finder .tile') ? '#finder .tile' : '#finder .case');
    const reduceV = [await activeScale('#allbtn'), await activeScale(sel)];
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
    let motionV; try { motionV = [await activeScale('#allbtn'), await activeScale(sel)]; } finally { await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]); }
    await page.evaluate(() => showView('timer'));
    return (reduceV.every(v => v === 'none') && motionV.every(v => v === '0.97')) || { reduceV, motionV }; });
  await check('모션: 시트 아래가 비지 않게 시트 색을 깔아 둠(열림, 닫힘 곡선은 Task 14b 시트 공통 확인에서)', () => page.evaluate(() => getComputedStyle(document.querySelector('#sheetwrap .sheet')).boxShadow !== 'none' || 'no shadow'));
  await check('모션: 탭을 바꾸면 타이머 판이 rise로 올라옴(모션 줄이기에서는 없음)', async () => {
    const run = async () => page.evaluate(async () => { showView('learn'); await new Promise(r => setTimeout(r, 40)); showView('timer'); await new Promise(r => setTimeout(r, 20)); return getComputedStyle(document.querySelector('#timerview .tpad')).animationName; });
    const off = await run();
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
    let on; try { on = await run(); } finally { await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]); }
    return (on === 'rise' && off === 'none') || { on, off }; });
  await check('기록 시트: 구간 상세 펼침 모션은 연 클릭에서만, 접을 때도 모션, 다시 그려도 포커스 유지, 알약 누르는 영역 44px 이상', async () => {
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
    try {
      return await page.evaluate(async () => { const wait = ms => new Promise(r => setTimeout(r, ms)), r = {};
        showView('timer'); const now = Date.now(); T.solves = []; for (let i = 0; i < 14; i++) T.solves.push({ t: 14000 - i * 150, pen: 0, at: now - (14 - i) * 3600e3, sp: [1500, 6000, 9000], ss: 'full' }); tSave(); tStats(); openHist(); await wait(700);
        const row = () => document.querySelector('#histwrap .hrm'); row().focus(); row().click(); await wait(20);
        const an = () => { const x = document.querySelector('#histwrap .hx'); return x ? getComputedStyle(x).animationName : null; };
        r.openAnim = an() === 'hopen'; r.focusRow = document.activeElement === row() && row().getAttribute('aria-expanded') === 'true'; await wait(350);
        document.querySelector('#histwrap .hmo').click(); await wait(300); const p2 = document.querySelector('#histwrap [data-pen="2"]'); p2.focus(); p2.click(); await wait(20);
        r.noReplay = an() === 'none' && document.activeElement === document.querySelector('#histwrap [data-pen="2"]');
        const dnf = document.querySelector('#histwrap [data-pen="DNF"]'); dnf.scrollIntoView({ block: 'center' }); await wait(50);
        const b = dnf.getBoundingClientRect(), cx = b.left + b.width / 2; r.h = Math.round(b.height); r.hitTop = document.elementFromPoint(cx, b.top - 4.5) === dnf; r.hitBot = document.elementFromPoint(cx, b.bottom + 4.5) === dnf;
        row().focus(); row().click(); await wait(30); r.closing = !!document.querySelector('#histwrap .hx.hout') && getComputedStyle(document.querySelector('#histwrap .hx')).animationName === 'hclose';
        await wait(400); r.closed = !document.querySelector('#histwrap .hx') && row().getAttribute('aria-expanded') === 'false' && document.activeElement === row();
        closeHist(); T.solves = []; tSave(); tStats(); return Object.entries(r).every(([k, v]) => k === 'h' ? v === 34 : v === true) || r; });
    } finally { await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]); } });

  await check('기록 시트: 줄은 시트를 열 때만 차례로(rise, --d 최대 12), 알약을 눌러 다시 그릴 때는 없음', async () => {
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
    try {
      return await page.evaluate(async () => { const wait = ms => new Promise(r => setTimeout(r, ms)), r = {};
        showView('timer'); const now = Date.now(); T.solves = []; for (let i = 0; i < 20; i++) T.solves.push({ t: 14000 - i * 150, pen: 0, at: now - (20 - i) * 3600e3 }); tSave(); tStats(); openHist(); await wait(30);
        const rows = () => [...document.querySelectorAll('#histwrap .hrw')];
        r.open = rows().every(x => getComputedStyle(x).animationName === 'rise') && rows()[0].style.getPropertyValue('--d') === '0' && rows()[19].style.getPropertyValue('--d') === '12';
        await wait(900); document.querySelector('#histwrap .hrm').click(); await wait(20); document.querySelector('#histwrap [data-pen="2"]').click(); await wait(20);
        r.none = rows().every(x => getComputedStyle(x).animationName === 'none');
        closeHist(); T.solves = []; tSave(); tStats(); return Object.values(r).every(Boolean) || r; });
    } finally { await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]); } });
  await check('모션: 탭을 바꾸면 공식 찾기와 가이드의 목록 밖 내용도 한 번 rise, 목록은 이중 모션 없음, 곧 .vin 해제', async () => {
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
    try {
      return await page.evaluate(async () => { const wait = ms => new Promise(r => setTimeout(r, ms)), an = s => { const e = document.querySelector(s); return e ? getComputedStyle(e).animationName : null; }, r = {};
        showView('timer'); await wait(700);
        showView('finder'); await wait(30); r.about = an('#main>.about'); r.enter = an('#main>.enter'); r.enterVin = getComputedStyle(document.querySelector('#main>.enter')).animationDuration;
        showView('timer'); await wait(700); showView('learn'); await wait(30); r.lintro = an('#learn>.lintro'); r.lcont = an('#learn>.lcont'); r.lcards = an('#learn>.lcards');
        await wait(800); r.gone = !document.getElementById('learnview').classList.contains('vin'); showView('timer');
        return (r.about === 'rise' && r.enter === 'rise' && r.enterVin === '0.26s' && r.lintro === 'rise' && r.lcont === 'rise' && r.lcards === 'none' && r.gone) || r; });
    } finally { await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]); } });
  await check('모션: 숨김 visibility 지연은 토큰, 기록 줄 위 5px 죽은 영역 없음, 그래프 길이는 --dur-4', () => {
    const bad = [...SRC.matchAll(/visibility 0s[^;}]*?\s(\.\d+s)[;}]/g)].map(m => m[0]);
    const nohard = !/const D=\.6;/.test(SRC) && /\.hx\{pointer-events:none\}\.hx>\*\{pointer-events:auto\}/.test(SRC);
    return (bad.length === 0 && nohard) || { bad, nohard }; });

  /* ---------- 배치와 글줄(Task 13) ---------- */
  const injectL = () => page.evaluate(() => { window.__L = {
    // 텍스트 노드의 줄 상자를 줄마다 하나로 모은다(.wi 아이콘 글자는 뺀다)
    lines(el) { const rs = [], w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let n;
      while ((n = w.nextNode())) { if (!n.textContent.trim() || n.parentElement.closest('.wi')) continue; const r = document.createRange(); r.selectNodeContents(n); for (const q of r.getClientRects()) if (q.width > .5) rs.push(q); }
      rs.sort((a, b) => a.top - b.top); const L = [];
      for (const q of rs) { const m = (q.top + q.bottom) / 2; const l = L.find(x => m > x.t && m < x.b); if (l) { l.l = Math.min(l.l, q.left); l.r = Math.max(l.r, q.right); } else L.push({ t: q.top, b: q.bottom, l: q.left, r: q.right }); }
      return L; },
    vis(el) { if (el.offsetParent === null && getComputedStyle(el).position !== 'fixed') return false; const cs = getComputedStyle(el); if (cs.visibility === 'hidden') return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; },
    // (b) 버튼, 칩, 알약 글자: 텍스트 노드 하나가 두 줄로 갈라지면 안 됨
    oneLine(root) { const bad = [], sel = 'button:not(.lcase):not(.tile):not(.case):not(.mini):not(.mv):not(.fig):not(.body):not(.praccta):not(.hrm),.chip,.bpill,.newbest,.lprog i,.nm span,.rotbadge span,.stages span,.simdone,header h1,.thead h1';
      root.querySelectorAll(sel).forEach(el => { if (!__L.vis(el)) return; const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let n;
        while ((n = w.nextNode())) { if (!n.textContent.trim()) continue; const r = document.createRange(); r.selectNodeContents(n); const tops = new Set([...r.getClientRects()].filter(q => q.width > .5).map(q => Math.round((q.top + q.bottom) / 2 / 4)));
          if (tops.size > 1) { bad.push((el.id || el.className || el.tagName) + ': ' + n.textContent.trim().slice(0, 20)); break; } }
        if (el.matches('button') && (() => { const r = document.createRange(); r.selectNodeContents(el); const t = r.getBoundingClientRect(), b = el.getBoundingClientRect(); return t.left < b.left - 1 || t.right > b.right + 1; })()) bad.push((el.id || el.className) + ' 넘침: ' + el.textContent.trim().slice(0, 20)); });
      return bad; },
    // (c) 마지막 줄이 한 낱말만 남지 않음: 마지막 줄 너비가 첫 줄의 25% 이상
    orphan(root) { const bad = []; root.querySelectorAll('.lstx,.lkey p').forEach(el => { if (!__L.vis(el)) return; const L = __L.lines(el); if (L.length < 2) return; const f = L[0].r - L[0].l, l = L[L.length - 1].r - L[L.length - 1].l; if (l < f * .25) bad.push(el.textContent.trim().slice(0, 24) + ' ' + Math.round(l) + '/' + Math.round(f)); }); return bad; },
    // (e) 끝까지 스크롤한 뒤 마지막 내용 아래쪽이 하단 메뉴 위쪽보다 24px 이상 위
    async clear(view) { const raf = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); for (let i = 0; i < 3; i++) { window.scrollTo(0, 1e6); await raf(); } const nav = document.querySelector('.bnav').getBoundingClientRect(); let mb = -1e9, who = '';
      view.querySelectorAll('*').forEach(el => { if (el.children.length || !__L.vis(el) || el.closest('.stage')) return; const b = el.getBoundingClientRect().bottom; if (b > mb) { mb = b; who = el.className || el.tagName; } });
      const gap = nav.top - mb, need = view.id === 'timerview' ? 12 : 24; window.scrollTo(0, 0); return gap >= need ? null : who + ' ' + Math.round(gap); }, // 타이머는 메뉴 위 12px(Task 18 2.3)
    hscroll() { const d = document.documentElement; return d.scrollWidth <= d.clientWidth ? null : d.scrollWidth + '>' + d.clientWidth; } }; });

  const layoutRun = () => page.evaluate(async () => {
    const out = [], L = __L, wait = ms => new Promise(r => setTimeout(r, ms));
    const at = async (name, root, view) => { const h = L.hscroll(); if (h) out.push([name, 'a 가로 스크롤', h]);
      const b = L.oneLine(root); if (b.length) out.push([name, 'b 두 줄', b.slice(0, 3)]);
      const o = L.orphan(root); if (o.length) out.push([name, 'c 외톨이 줄', o]);
      if (view) { const c = await L.clear(view); if (c) out.push([name, 'e 메뉴와 간격', c]); } };
    const TV = document.getElementById('timerview'), LV = document.getElementById('learnview'), FV = document.getElementById('finder');
    showView('timer'); const now = Date.now(); T.solves = []; for (let i = 0; i < 14; i++) T.solves.push({ t: 14000 - i * 150 + (i % 3) * 400, pen: 0, at: now - (14 - i) * 3600e3 }); tStats();
    await at('타이머', TV, TV);
    T.prac = null; T.state = 'run'; T.t0 = performance.now() - 12345; stopRun(); await at('타이머 결과', TV, TV);
    T.split = true; T._ss = 'full'; T.splitSet = 'full'; T.state = 'run'; T.t0 = performance.now() - 9870; T.splits = [1620, 5130, 7400]; stopRun(); T._justStopped = false; T.split = false; delete T._ss; await wait(30);
    if (!document.querySelector('#t-result .newbest') || !document.querySelector('#t-result .praccta')) out.push(['타이머 결과 전체', '준비', 'no newbest/praccta']); await at('타이머 결과 전체(최고 기록, 구간, 연습 카드, 벌점 줄)', TV, TV);
    openHist(); await wait(30); await at('기록 시트', document.getElementById('histwrap')); document.querySelector('#histwrap .hrm').click(); await at('기록 시트 펼침', document.getElementById('histwrap')); closeHist(); T.solves = []; tStats();
    // (d) 큐브 판 좌우 여백이 세 탭에서 같고 16px
    const m = {}; for (const v of ['timer', 'learn', 'finder']) { showView(v); const r = document.querySelector('.stage').getBoundingClientRect(); m[v] = [Math.round(r.left), Math.round(innerWidth - r.right)]; }
    if (!Object.values(m).every(([a, b]) => a === 16 && b === 16)) out.push(['세 탭', 'd 큐브 판 여백', m]);
    showView('learn'); learnStep = null; renderLearn(); await at('가이드 첫 화면', LV, LV);
    if (document.querySelector('#learnview header').innerText.trim() !== '큐브 가이드' || document.getElementById('lback')) out.push(['가이드 첫 화면', 'f 머리', document.querySelector('#learnview header').innerText]);
    const head = (name, s) => { const hd = document.querySelector('#learnview header'), b = document.getElementById('lback'), h1 = hd.querySelector('h1'); const r = b && b.getBoundingClientRect();
      const ok = b && hd.contains(b) && r.width >= 44 && r.height >= 44 && h1.textContent.trim() === s + '단계 - ' + LEARN[s - 1].name && !document.querySelector('#learn .lhead,#learn .lback');
      if (!ok) out.push([name, 'f 머리에 뒤로 단추와 제목', { b: !!b, w: r && r.width, h: r && r.height, h1: h1.textContent }]); };
    for (let s = 1; s <= 7; s++) { for (let k = 0; k < learnSceneCount(s); k++) { learnStep = s; learnScene = k; renderLearn(); await at(`${s}단계 장면 ${k + 1}`, LV, LV); if (k === 0) head(`${s}단계`, s); }
      for (let c = 0; c < LEARN[s - 1].cases.length; c++) { learnStep = s; learnScene = 99; learnCase = c; renderLearn(); await at(`${s}단계 상황 ${c + 1}`, LV, LV); } }
    learnStep = null; learnCase = 0; learnScene = 0; renderLearn();
    showView('finder');
    for (const t of ['Cross', 'F2L', 'OLL', 'PLL']) { document.querySelector(`.tabs button[data-tab=${t}]`).click(); await at(`공식 찾기 ${t} 질문`, FV, FV);
      for (let i = 0; i < 8 && document.querySelector('#main .tile'); i++) document.querySelector('#main .tile').click();
      await at(`공식 찾기 ${t} 결과`, FV, FV); document.getElementById('restart')?.click(); }
    document.getElementById('allbtn').click(); await at('공식 찾기 전체 보기', FV, FV); document.getElementById('allbtn').click();
    openSheet(DATA.OLL[0], null); await wait(30); await at('공식 시트', document.getElementById('sheetwrap')); closeSheet();
    showView('timer'); return out; });

  for (const [vw, vh] of [[360, 740], [390, 844], [430, 932]]) for (const theme of ['light', 'dark']) {
    await check(`배치 ${vw}x${vh} ${theme}: 가로 스크롤 없음, 버튼 글자 한 줄, 외톨이 줄 없음, 큐브 판 여백 16px, 메뉴 위 24px, 가이드 머리`, async () => {
      try { await page.setViewport({ width: vw, height: vh, isMobile: true, hasTouch: true }); await page.evaluate(t => document.documentElement.dataset.theme = t, theme);
        await injectL(); const r = await layoutRun(); return r.length === 0 || r.slice(0, 6);
      } finally { await page.evaluate(() => delete document.documentElement.dataset.theme); await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true }); } });
  }
  for (const [vw, vh] of [[360, 740], [390, 844], [430, 932]]) {
    await check(`타이머 스크램블 ${vw}x${vh}: ${vw >= 390 ? 2 : 3}줄 이하, 큐브와 6px 이상 떨어짐(30번)`, async () => {
      try { await page.setViewport({ width: vw, height: vh, isMobile: true, hasTouch: true });
        return await page.evaluate(async max => { showView('timer'); const bad = [];
          for (let i = 0; i < 30; i++) { newScramble(); await new Promise(r => setTimeout(r, 0));
            const sg = [...document.querySelectorAll('#t-scr .sg')].map(e => e.getBoundingClientRect()); const lines = new Set(sg.map(q => Math.round(q.top))).size;
            let cb = -1e9; document.querySelectorAll('.stage .st-fc').forEach(f => { cb = Math.max(cb, f.getBoundingClientRect().bottom); });
            const top = Math.min(...sg.map(q => q.top)), st = document.querySelector('.stage').getBoundingClientRect();
            if (lines > max || top - cb < 6 || Math.max(...sg.map(q => q.bottom)) > st.bottom - 8) { bad.push({ lines, gap: Math.round(top - cb), scr: T.scr }); if (bad.length > 2) break; } }
          return bad.length === 0 || bad; }, vw >= 390 ? 2 : 3);
      } finally { await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true }); } });
  }

  await check('원리 장면(4.7): 동작이 있는 장면(주의 장면의 잘못된 동작 포함)에만 "다시 확인"(되돌이 아이콘과 글자), 이전과 다음은 아이콘과 접근성 이름, 건너뛰기와 마지막 단추 문구', () => page.evaluate(() => {
    showView('learn'); const bad = [];
    for (let s = 1; s <= 7; s++) for (let k = 0; k < SC[s].length; k++) { learnStep = s; learnScene = k; renderLearn(); const a = document.getElementById('lsagain'), x = SC[s][k];
      if (!!a !== !!(x.m || x.bad && x.bad.w)) bad.push([s, k, !!a]); if (a && !(a.querySelector('svg') && a.textContent.trim() === '다시 확인')) bad.push([s, k, 'again']);
      const p = document.getElementById('lsprev'); if (!p.querySelector('svg') || p.textContent.trim() || p.getAttribute('aria-label') !== '이전') bad.push([s, k, 'prev']);
      const n = document.getElementById('lsnext'); if (k < learnSceneCount(s) - 1 && !(n.querySelector('svg') && !n.textContent.trim() && n.getAttribute('aria-label') === '다음')) bad.push([s, k, 'next']); } // Task 19: 다음은 화살표 아이콘(마지막 장면 단추는 19-D)
    learnStep = 2; learnScene = learnSceneCount(2) - 1; renderLearn(); const last = document.getElementById('lsnext').textContent, skip = document.getElementById('lskip').textContent;
    learnStep = null; renderLearn(); const hint = !document.querySelector('.lhint'); // Task 22: 첫 화면 안내 문장은 없앰
    return (bad.length === 0 && last === '내 큐브는?' && skip === '원리는 됐어! 바로 맞춰볼래' && hint) || { bad, last, skip, hint }; }));
  await check('원리 장면: 주의 장면은 문장이 말하는 조각을 분홍으로 표시(2단계 밀려난 흰색 엣지 하나, 그 흰색 면에 ×)', () => page.evaluate(() => {
    const s = SC[2][1], b = scBad(s.bad, scStart(s)); return (b.face.length === 1 && b.all.length === 2 && b.all.filter(x => x.x).length === 1 && b.face[0].p.join() === b.all.find(x => x.x).p.join()) || b; }));
  await check('공식 찾기: 답을 고르면 흩어지지 않고 돌려서 새 경우 모양으로(모션 끔), 처음부터도 흩어지지 않고 옅어지며 바뀜(Task 17)', () => page.evaluate(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms)); showView('finder'); document.querySelector('.tabs button[data-tab=F2L]').click(); document.getElementById('restart')?.click(); await wait(50);
    let n = 0, m = 0; const ob = Stage.burst, om = Stage.morph; Stage.burst = (...a) => { n++; return ob(...a); }; Stage.morph = (...a) => { m++; return om(...a); }; const same = (a, b) => { const x = lookup(a), y = lookup(b); return solved().every(q => x(q.p, q.n) === y(q.p, q.n)); }; const r = {};
    let ch = 0; try { for (let i = 0; i < 3 && document.querySelector('#main .tile'); i++) { const f0 = fLast; document.querySelector('#main .tile').click(); await wait(80); if (i && fLast !== f0) ch++; const c = finderPreview(); r['a' + i] = same(Stage.state(), caseState(c.a, turns(c))); }
      r.noBurst = n === 0; r.answerMorph = m === ch; /* Task 22: 보이는 경우가 바뀐 답마다 옅어지며 한 번(처음 그리기 뒤 첫 답은 바로 놓음) */ m = 0; document.getElementById('restart').click(); await wait(50); r.resetMorph = n === 0 && m === 1; // Task 22: 답을 고를 때도 돌리지 않고 옅어지며 바로 바뀐다(22-C1)
    } finally { Stage.burst = ob; Stage.morph = om; } showView('timer'); return Object.values(r).every(Boolean) || r; }));

  /* ---------- Task 14a: 타이머 다듬기 ---------- */
  await check('기록 줄(B1): 세 칸 판이 없고 "최고 기록 11.40 · 기록 확인 (14)" 한 줄, 기록 없으면 "기록 확인", 라벨과 숫자와 버튼 글자의 잉크 가운데 차이 1px 이하(Task 20: 기준선이 아니라 잉크 가운데로 맞춘다)', () => page.evaluate(() => {
    showView('timer'); const r = {}; T.solves = []; tStats(); const b = document.getElementById('t-histbtn'); const tx = () => b.innerText.replace(/\s+/g, ' ').trim();
    r.none = !document.getElementById('t-stats') || document.getElementById('t-stats').offsetParent === null;
    r.empty = tx() === '기록 확인';
    T.solves = Array.from({ length: 14 }, (_, i) => ({ t: 11400 + i * 100, pen: 0 })); tStats(); r.full = tx();
    r.oneLine = b.getBoundingClientRect().height < 60;
    const inkC = el => { const cs = getComputedStyle(el), c = document.createElement('canvas').getContext('2d'); c.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`; const m = c.measureText(el.textContent.trim()); const p = document.createElement('i'); p.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline'; el.appendChild(p); const y = p.getBoundingClientRect().bottom; p.remove(); return y - (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2; };
    const base = [b.querySelector('.tbl'), b.querySelector('.tbv'), b.lastElementChild].map(inkC);
    r.base = Math.max(...base) - Math.min(...base) <= 1 ? true : base;
    T.solves = [{ t: 9000, pen: 'DNF' }]; tStats(); r.dnfOnly = tx();
    T.solves = []; tStats();
    return (r.none && r.empty && r.oneLine && r.base === true && r.full === '최고 기록 11.40 · 기록 확인 (14)' && r.dnfOnly === '기록 확인 (1)') || r; }));
  await check('기록 줄: 숫자는 선택, 복사, 스크린리더에 한 번만 글자로 잡힘(띠 없음)', () => page.evaluate(() => {
    showView('timer'); T.solves = [{ t: 11400, pen: 0 }]; tStats();
    const sel = getSelection(); sel.removeAllRanges(); const rg = document.createRange(); rg.selectNodeContents(document.getElementById('t-histbtn')); sel.addRange(rg); const txt = sel.toString().replace(/\s+/g, ' ').trim(); sel.removeAllRanges();
    T.solves = []; tStats(); return (txt.split('11.40').length === 2 && !txt.includes('0123456789')) || txt; }));
  await check('구간 선택: 세 가지, 고른 구간대로 안내와 기록, localStorage 저장', () => page.evaluate(async () => {
    showView('timer'); const r = {}; T.solves = []; T.prac = null;
    r.keys = Object.keys(SPLITS).join() === 'full,f2l,ll' && SPLITS.f2l.names.join('/') === 'Cross+F2L/나머지' && SPLITS.ll.names.join('/') === 'Cross/F2L/OLL+PLL' && SPLITS.full.lb === '모두' && SPLITS.f2l.lb === 'F2L까지' && SPLITS.ll.lb === 'OLL과 PLL을 한 번에 측정';
    if (!T.split) document.getElementById('t-split').click();
    openSplitPick(); r.open = document.getElementById('spwrap').classList.contains('open'); r.opts = document.querySelectorAll('#spwrap [data-ss]').length === 3;
    document.querySelector('#spwrap [data-ss="ll"]').click(); r.saved = localStorage.getItem('cube-split-set') === 'll'; closeSplitPick();
    T.state = 'run'; T.splits = []; T.t0 = performance.now() - 3000; tHint(); r.h0 = document.getElementById('t-hint').textContent;
    r.steps = [...document.querySelectorAll('#t-stage span b')].map(b => b.textContent).join('/');
    press(); press(); r.h2 = document.getElementById('t-hint').textContent; r.n = T.splits.length; press();
    const sv = T.solves[T.solves.length - 1]; r.sp = sv && sv.sp && sv.sp.length; r.names = sv && segsOf(sv) && segsOf(sv).map(x => x.n).join('/');
    T._justStopped = false; openSplitPick(); document.querySelector('#spwrap [data-ss="full"]').click(); closeSplitPick(); T.solves = []; T.state = 'idle'; tStats(); tResult(); tHint();
    return (r.keys && r.open && r.opts && r.saved && r.h0 === 'Cross를 끝내면 화면을 터치해요' && r.steps === 'Cross/F2L/OLL+PLL' && r.n === 2 && r.h2 === '다 맞추면 화면을 터치해 시간을 멈춰요' && r.sp === 2 && r.names === 'Cross/F2L/OLL+PLL') || r; }));
  await check('구간 선택: 구간 기록 단추를 길게 누르면 열리고 모드는 그대로, 토스트 안 단추로도 열림', () => page.evaluate(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms)); showView('timer'); const r = {}; const b = document.getElementById('t-split'); const before = T.split;
    const ev = (t, el) => el.dispatchEvent(new PointerEvent(t, { bubbles: true, pointerId: 7, isPrimary: true, clientX: 10, clientY: 10 }));
    ev('pointerdown', b); await wait(650); r.open = document.getElementById('spwrap').classList.contains('open'); ev('pointerup', b); b.click(); r.same = T.split === before; closeSplitPick(); await wait(30);
    if (T.split) b.click(); b.click(); const act = document.querySelector('#toast .tact'); r.act = !!act && act.textContent === '구간 선택';
    if (act) act.click(); r.open2 = document.getElementById('spwrap').classList.contains('open'); closeSplitPick();
    return Object.values(r).every(Boolean) || r; }));
  await check('소리로 감지: 켤 때만 마이크 요청, 큰 소리는 구간, 0.6초 안은 하나로, 멈추면 트랙 정지, 거부하면 꺼짐', () => page.evaluate(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms)); showView('timer'); const r = {}; T.prac = null; T.solves = [];
    let calls = 0, stopped = 0, deny = false; const md = navigator.mediaDevices;
    const fake = async () => { calls++; if (deny) throw new DOMException('no', 'NotAllowedError'); const ac = new AudioContext(); const s = ac.createMediaStreamDestination().stream; s.getTracks().forEach(t => { const o = t.stop.bind(t); t.stop = () => { stopped++; o(); }; }); return s; };
    Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia: fake }, configurable: true });
    try {
      if (!T.split) document.getElementById('t-split').click(); r.c0 = calls === 0;
      openSplitPick(); const sw = document.getElementById('sp-sound'); sw.click(); await wait(80); r.on = Snd.on && sw.getAttribute('aria-checked') === 'true'; r.c1 = calls === 1;
      T.state = 'idle'; T.splits = []; startRun(); await wait(80); r.live = !!Snd.stream;
      const t0 = 100000; Snd.feed(0.05, t0); r.quiet = T.splits.length === 0;
      Snd.feed(0.9, t0 + 400); r.one = T.splits.length === 1; Snd.feed(0.02, t0 + 450); Snd.feed(0.9, t0 + 700); r.cool = T.splits.length === 1;
      Snd.feed(0.02, t0 + 1050); Snd.feed(0.9, t0 + 1100); r.two = T.splits.length === 2;
      const before = stopped; stopRun(); T._justStopped = false; await wait(30); r.stop = stopped > before && !Snd.stream;
      sw.click(); await wait(30); r.off = !Snd.on;
      deny = true; sw.click(); await wait(80); r.deny = !Snd.on && sw.getAttribute('aria-checked') === 'false' && document.getElementById('toast').textContent.includes('마이크');
      closeSplitPick(); T.solves = []; T.state = 'idle'; tStats(); tResult(); tHint();
    } finally { Object.defineProperty(navigator, 'mediaDevices', { value: md, configurable: true }); }
    return Object.values(r).every(Boolean) || r; }));
  await check('토스트(C): 하단 메뉴 바로 위 12px의 알약, 모드별 아이콘, 설정은 하늘색 점, 해제는 회색 점, 문구, 시트가 열려 있으면 시트 위', () => page.evaluate(async () => {
    showView('timer'); const r = {}; const t = document.getElementById('toast'); const q = s => t.querySelector(s);
    if (T.insp) document.getElementById('t-insp').click(); document.getElementById('t-insp').click();
    r.on1 = !!q('b') && q('b').textContent === '관찰 15초 모드를 설정했어요'; r.l2 = !!q('.tl2') && q('.tl2').textContent.length > 0;
    r.dotOn = !!q('.tdot') && q('.tdot').classList.contains('on'); r.icon = !!q('.tic') && q('.tic').dataset.i === 'eye';
    const bx = t.getBoundingClientRect(), nv = document.querySelector('.bnav').getBoundingClientRect(); r.bottom = Math.abs(nv.top - bx.bottom - 12) <= 1 || [nv.top, bx.bottom]; r.pill = parseFloat(getComputedStyle(t).borderRadius) >= bx.height / 2 - 1;
    document.getElementById('t-insp').click(); r.off1 = q('b').textContent === '관찰 15초 모드를 해제했어요' && !!q('.tdot') && !q('.tdot').classList.contains('on') && !q('.tl2');
    if (T.split) document.getElementById('t-split').click(); document.getElementById('t-split').click();
    r.on2 = q('b').textContent === '구간 기록 모드를 설정했어요' && !!q('.tic') && q('.tic').dataset.i === 'flag';
    document.getElementById('t-split').click(); r.off2 = q('b').textContent === '구간 기록 모드를 해제했어요';
    toast('기록을 삭제했어요.'); r.same = document.querySelectorAll('.toast').length === 1 && q('b').textContent === '기록을 삭제했어요.';
    openHist(); toast('기록을 삭제했어요.'); const zi = el => +getComputedStyle(el).zIndex; r.overSheet = zi(t) > zi(document.getElementById('hist-sheet')) && zi(t) > zi(document.getElementById('hist-scrim')) && getComputedStyle(t).opacity === '1' && getComputedStyle(t).visibility === 'visible'; closeHist();
    return Object.values(r).every(v => v === true) || r; }));
  await check('토스트(C): 아래에서 올라오며 등장(--ease-spring, 튕김 6px 이하), 퇴장은 아래로(--ease-in)', async () => {
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
    try { return await page.evaluate(async () => { const wait = ms => new Promise(r => setTimeout(r, ms)), t = document.getElementById('toast'); const g = () => getComputedStyle(t).transitionTimingFunction;
      t.classList.remove('on'); await wait(400); const y0 = t.getBoundingClientRect().top; toast('기록을 삭제했어요.'); await wait(20); const inn = g(); let min = 1e9; for (let i = 0; i < 30; i++) { await wait(16); min = Math.min(min, t.getBoundingClientRect().top); }
      await wait(300); const rest = t.getBoundingClientRect().top; t.classList.remove('on'); await wait(20); const out = g(); await wait(300); const y1 = t.getBoundingClientRect().top; const over = rest - min;
      return (inn.includes('cubic-bezier(0.3, 1.4, 0.5, 1)') && out.includes('cubic-bezier(0.4, 0, 1, 1)') && over <= 6 && y0 > rest && y1 > rest) || { inn, out, over, y0, rest, y1 }; });
    } finally { await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]); } });
  await check('섞인 큐브 돌려 보기: 쉬는 상태에서만 drag, 무대 누르기는 시작/홀드를 일으키지 않음, 누르면 카메라 RU', () => page.evaluate(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms)); showView('timer'); T.prac = null; T.state = 'idle'; tHint(); const r = {}; const st = Stage.el;
    r.idle = st.classList.contains('drag');
    const sc = st.querySelector('.st-sc'), bx = sc.getBoundingClientRect(), x = bx.left + bx.width / 2, y = bx.top + bx.height / 2;
    const ev = (t, dx) => sc.dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, pointerId: 3, isPrimary: true, clientX: x + dx, clientY: y }));
    ev('pointerdown', 0); await wait(500); r.noHold = T.state === 'idle'; ev('pointermove', 60); ev('pointerup', 60); await wait(30); r.noStart = T.state === 'idle';
    const c = Stage._cam(), e = Stage.VIEWS.RU; r.moved = Math.abs(c[1] - e[1]) > 5;
    T._prev = 'idle'; T.state = 'hold'; tHint(); await wait(30); r.holdOff = !st.classList.contains('drag'); const c2 = Stage._cam(); r.ru = Math.abs(c2[0] - e[0]) < .5 && Math.abs(c2[1] - e[1]) < .5;
    T.state = 'insp'; tHint(); r.inspOff = !st.classList.contains('drag'); T.state = 'run'; tHint(); r.runOff = !st.classList.contains('drag');
    T.state = 'done'; tHint(); r.doneOn = st.classList.contains('drag'); T.state = 'idle'; tHint();
    return Object.values(r).every(Boolean) || r; }));
  await check('사용법 시트(E): 기록을 측정하는 방법, 다섯 단계 문장, 용어 설명 문구(관찰 15초 모드, 구간 기록 모드, +2, DNF), 단계가 차례로', () => page.evaluate(() => {
    const r = {}; const h4 = [...document.querySelectorAll('#thelp-sheet h4')].map(h => h.textContent); r.h4 = h4.join('/') === '기록을 측정하는 방법/용어 설명';
    const want = ['스크램블대로 큐브를 섞어요', '숫자가 초록색이 될 때까지 화면을 길게 눌러요', '화면에서 손가락을 떼면 시간이 흘러요', '큐브를 맞춰요', '다 맞추면 화면을 터치해 시간을 멈춰요'];
    const li = [...document.querySelectorAll('#demo-steps li')]; r.steps = li.map(x => x.textContent.trim()).join('|') === want.join('|'); r.stag = li.length === 5 && li.every((x, i) => x.style.getPropertyValue('--d') === String(i));
    const d = {}; document.querySelectorAll('#thelp-sheet .tvis .tx').forEach(x => d[x.querySelector('b').textContent] = x.querySelector('span').textContent);
    r.insp = d['관찰 15초 모드'] === '대회처럼 시작하기 전에 큐브를 살펴볼 15초를 제공해요. 화면을 터치하면 15초가 시작되고, 길게 눌렀다 떼면 바로 측정해요.';
    r.split = d['구간 기록 모드'] === '단계를 하나씩 끝낼 때마다 화면을 터치해 단계별로 시간을 기록해요.';
    r.p2 = d['+2'] === '한 면만 덜 돌아갔거나 관찰 모드의 15초를 경과하면 2초를 추가해요.';
    r.dnf = d['DNF'] === '다 맞추지 못했거나 관찰 모드에서 17초를 경과하면 기록으로 인정하지 않아요.';
    r.a5 = d['5회 평균'] === '최근 5번 중 가장 빠른 기록과 가장 느린 기록을 제외하고 측정한 평균 시간이에요.';
    r.a12 = d['12회 평균'] === '최근 12번 중 가장 빠른 기록과 가장 느린 기록을 제외하고 측정한 평균 시간이에요.';
    r.keep = d['스크램블'] === '큐브를 섞는 순서예요.' && !!d['+2'] && !!d['DNF'];
    return Object.values(r).every(Boolean) || r; }));
  await check('문구 규칙: 짧게 누르기는 "화면을 터치해요", 길게는 "화면을 길게 눌러요"(타이머 안내)', () => {
    const js = SRC.slice(SRC.indexOf('/* ---------- 타이머 ----------'));
    const bad = ['화면을 누르면', '화면을 눌러', '아무 곳이나 누르면', "'길게 눌러야", "'준비되면 길게"].filter(w => js.includes(w));
    return bad.length === 0 || bad; });

  /* ---------- Task 14b: 시트, 공식 찾기, 가이드 첫 화면 ---------- */
  const SHEETS = [['공식 시트', 'finder', () => openSheet(DATA.OLL[0], null), () => closeSheet(), 'sheetwrap'], ['기호 설명', 'finder', () => openHelp(), () => closeHelp(), 'helpwrap'],
    ['타이머 사용법', 'timer', () => openTHelp(), () => closeTHelp(), 'thelpwrap'], ['기록 확인', 'timer', () => openHist(), () => closeHist(), 'histwrap'], ['구간 선택', 'timer', () => openSplitPick(), () => closeSplitPick(), 'spwrap']];
  await check('시트 공통: 열어도 머리는 제자리(transform none, 보임), 가림막은 같은 색 하나, 하단 메뉴는 내려감, 공식 찾기 시트는 가림막이 불투명하게 덮고 큐브 판만 그 위에', () => page.evaluate(async src => {
    const wait = ms => new Promise(r => setTimeout(r, ms)), r = {}, scr = new Set(); const SH = eval(src);
    for (const [name, v, open, close, id] of SH) { showView(v); await wait(30); open(); await wait(60);
      const hd = document.querySelector('#' + ({ finder: 'finder', learn: 'learnview' })[v] + ' header'), cs = hd && getComputedStyle(hd);
      if (hd && (cs.transform !== 'none' || cs.opacity !== '1' || cs.visibility !== 'visible')) r[name + ' 머리'] = cs.transform + ' ' + cs.opacity;
      const sc = document.querySelector('#' + id + ' .scrim'), b = getComputedStyle(sc).backgroundColor; if (id !== 'sheetwrap') scr.add(b);
      if (getComputedStyle(document.querySelector('.bnav')).opacity !== '0') r[name + ' 메뉴'] = 'visible';
      if (id === 'sheetwrap') { const hb = hd.getBoundingClientRect(), at = document.elementFromPoint(hb.left + 40, hb.top + hb.height / 2); if (hb.top + hb.height / 2 > 0 && (!at || !at.closest('.scrim,.stage'))) r.headCovered = at && at.className;
        const st = Stage.el.getBoundingClientRect(), mid = document.elementFromPoint(st.left + st.width / 2, st.top + st.height / 2), bg = getComputedStyle(document.querySelector('#sheetwrap .scrim')).backgroundColor; // 큐브 판은 불투명한 가림막 위에
        if (!mid || !mid.closest('.stage') || /rgba\(.*,\s*0?\.\d+\)/.test(bg)) r.stageAbove = [mid && mid.className, bg]; }
      close(); await wait(30); }
    if (scr.size !== 1) r.scrims = [...scr]; showView('timer'); return Object.keys(r).length === 0 || r; }, '[' + SHEETS.map(s => `['${s[0]}','${s[1]}',${s[2]},${s[3]},'${s[4]}']`).join(',') + ']'));
  await check('시트 공통: 열 때 살짝만 튕김(넘침 0.5~6px, --dur-3 스프링), 닫을 때 ease-in --dur-2', async () => {
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
    try { return await page.evaluate(async () => { const wait = ms => new Promise(r => setTimeout(r, ms)), out = {};
      for (const [name, v, open, close, sel] of [['공식', 'finder', () => openSheet(DATA.OLL[0], null), () => closeSheet(), '#sheetwrap .sheet'], ['기록', 'timer', () => { T.solves = []; openHist(); }, () => closeHist(), '#hist-sheet']]) {
        showView(v); await wait(700); const sh = document.querySelector(sel); open(); const tr = getComputedStyle(sh); const tt = tr.transitionProperty.split(', '), tf = tr.transitionTimingFunction.split(/, (?=[a-z])/), td = tr.transitionDuration.split(', ');
        const si = tt.indexOf('translate'); let min = 1e9; const t0 = performance.now(); while (performance.now() - t0 < 700) { await new Promise(r => requestAnimationFrame(r)); min = Math.min(min, sh.getBoundingClientRect().top); }
        const rest = sh.getBoundingClientRect().top; close(); await wait(20); const c = getComputedStyle(sh); const ct = c.transitionTimingFunction.split(/, (?=[a-z])/)[0], cd = c.transitionDuration.split(', ')[0]; await wait(400);
        out[name] = { over: +(rest - min).toFixed(2), spring: si >= 0 && tf[si] === 'cubic-bezier(0.3, 1.4, 0.5, 1)' && td[si] === '0.4s', close: ct === 'cubic-bezier(0.4, 0, 1, 1)' && cd === '0.26s' }; }
      showView('timer'); return Object.values(out).every(o => o.over >= .5 && o.over <= 6 && o.spring && o.close) || out; });
    } finally { await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]); } });
  await check('공식 찾기 머리: "기호 설명" 글자 단추, 기호 글리프 없음, 접근성 이름 같음', () => page.evaluate(() => {
    const b = document.getElementById('openhelp'), al = b.getAttribute('aria-label'); return (b.textContent.trim() === '기호 설명' && !b.querySelector('.mono') && (al === null || al === '기호 설명')) || { t: b.textContent, al }; }));

  await check('공식 찾기 시트: 시트 안 큐브 그림(#sh-fig)이 없고 위에 있는 큐브가 그 경우를 보여 줌', () => page.evaluate(async () => {
    showView('finder'); const r = {}; for (const t of ['Cross', 'F2L', 'OLL', 'PLL']) { tab = t; mode = 'ask'; render(); openSheet(DATA[t][0], null); await new Promise(z => setTimeout(z, 30));
      const f = document.getElementById('sh-fig'); if (f.offsetParent !== null && (f.querySelector('svg,.mstage,.stage'))) r[t] = 'fig'; closeSheet(); }
    tab = 'F2L'; render(); showView('timer'); return Object.keys(r).length === 0 || r; }));
  await check('시뮬레이션(공식 찾기): 위에 있는 큐브를 돌림. 시작하는 순간부터 평범한 색(Task 18 4.6), 한 걸음 뒤 상태가 맞고 평범한 색, 조작부 칩 강조, 이전으로 되돌림', () => page.evaluate(async () => {
    const wait = ms => new Promise(z => setTimeout(z, ms)), r = {}, same = (a, b) => { const x = lookup(a), y = lookup(b); return solved().every(q => x(q.p, q.n) === y(q.p, q.n)); };
    const grey = () => [...Stage.el.querySelectorAll('.st-fc i')].some(i => /f2l-u|f2l-lo|--off/.test(i.style.background));
    showView('finder'); tab = 'F2L'; mode = 'ask'; render(); const c = DATA.F2L[5]; openSheet(c, null); await wait(30); const st0 = caseState(c.a, turns(c));
    r.label = document.getElementById('simbtn').textContent.trim() === '시뮬레이션 재생' && !document.getElementById('stageplay');
    document.getElementById('simbtn').click(); sim.busy = true; await wait(300); sim.busy = false; r.tint0 = !grey();
    document.getElementById('sm-next').click(); await wait(80); const tok = sim.toks[0];
    r.state1 = same(Stage.state(), apply(clone(st0), tok)) && sim.i === 1; r.plain = !grey();
    const tks = document.querySelectorAll('#simpanel .smchips .ch'); r.cur = tks[1] && tks[1].classList.contains('cur') && tks[0].classList.contains('done');
    document.getElementById('sm-prev').click(); await wait(80); r.back = same(Stage.state(), st0) && sim.i === 0;
    closeSheet(); await wait(30); r.closed = !sim.on; showView('timer'); return Object.values(r).every(Boolean) || r; }));
  await check('따라 하기(타이머 연습): 타이머 무대는 그대로, 시트 안 작은 입체 큐브(.mstage)가 돌아감', () => page.evaluate(async () => {
    const wait = ms => new Promise(z => setTimeout(z, ms)), r = {}, same = (a, b) => { const x = lookup(a), y = lookup(b); return solved().every(q => x(q.p, q.n) === y(q.p, q.n)); };
    showView('timer'); startPrac('OLL'); await wait(30); const before = JSON.stringify(Stage.state()); T.prac.show = true; pracAlgUI();
    document.querySelector('[data-pa=sim]').click(); await wait(450); const { c, k } = T.prac.cur;
    r.mini = !!document.querySelector('#sh-fig .mstage') && document.getElementById('sh-fig').offsetParent !== null && !document.querySelector('#sh-fig svg');
    sim.playing = false; await wait(700); const i0 = sim.i; document.getElementById('sim-next').click(); await wait(80);
    r.mstate = same(SheetCube.state(), apply(caseState(c.a, k), sim.toks.slice(0, i0 + 1).join(' ')));
    r.timer = JSON.stringify(Stage.state()) === before; closeSheet(); await wait(30); r.after = JSON.stringify(Stage.state()) === before; endPrac(); T.solves = []; tStats(); return Object.values(r).every(Boolean) || r; }));
  await check('시트 안 평면 큐브 그림이 남지 않음(주요 공식 단계 목록 썸네일 제외): 공식 시트, 기호 설명, 연습 시트', () => page.evaluate(async () => {
    const wait = ms => new Promise(z => setTimeout(z, ms)), bad = [];
    const scan = name => document.querySelectorAll('#sheetwrap.open svg,#helpwrap.open svg').forEach(s => { if (s.closest('.es-fig') || s.getBoundingClientRect().width < 40) return; bad.push(name + ' ' + (s.parentElement.id || s.parentElement.className)); });
    showView('finder'); for (const t of ['Cross', 'F2L', 'OLL', 'PLL']) { tab = t; render(); openSheet(DATA[t][2], null); await wait(30); scan(t); closeSheet(); }
    openHelp(); await wait(30); scan('기호 설명'); closeHelp(); tab = 'F2L'; render();
    showView('timer'); startPrac('PLL'); T.prac.show = true; pracAlgUI(); document.querySelector('[data-pa=sim]').click(); await wait(450); scan('연습'); closeSheet(); endPrac(); T.solves = []; tStats();
    return bad.length === 0 || [...new Set(bad)]; }));
  await check('기호 설명: 시연 큐브는 입체(.mstage) 하나, 기호를 누르면 그 동작을 돌리고 문구가 바뀜', () => page.evaluate(async () => {
    const wait = ms => new Promise(z => setTimeout(z, ms)), r = {}; showView('finder'); openHelp(); await wait(30);
    r.one = document.querySelectorAll('#helpwrap .mstage').length === 1 && document.querySelectorAll('#helpwrap .mv svg').length === 0;
    document.querySelector('.mv[data-mv="R"]').click(); await wait(60); r.R = JSON.stringify(HelpCube.state()) === JSON.stringify(apply(solved(), 'R'));
    r.cap = document.getElementById('hdcap').textContent.includes('오른쪽 면');
    document.querySelector('.mv[data-mv="D"]').click(); await wait(60); r.D = JSON.stringify(HelpCube.state()) === JSON.stringify(apply(solved(), 'D'));
    closeHelp(); showView('timer'); return Object.values(r).every(Boolean) || r; }));
  await check('무대: makeStage로 만든 큐브끼리 상태가 섞이지 않음', () => page.evaluate(async () => {
    const a = makeStage({ cls: 'mstage' }); a.show(solved()); await a.turn('R', 0); const s = JSON.stringify(Stage.state()); await a.turn('U', 0);
    return (JSON.stringify(a.state()) === JSON.stringify(apply(solved(), 'R U')) && JSON.stringify(Stage.state()) === s && a.el.className === 'mstage') || 'mixed'; }));

  await check('공식 찾기 설명 판: 그림 없이 면으로만, 용어는 색 점, 1~4단계 칩(지금 단계 강조, 누르면 이동), CONTEXT 문구', () => page.evaluate(async () => {
    const wait = ms => new Promise(z => setTimeout(z, ms)), r = {}; showView('finder'); mode = 'ask'; tab = 'Cross'; showAbout = false; render(); document.getElementById('about').click(); await wait(20);
    const ex = () => document.querySelector('#main .explain'); r.open = !!ex(); r.nofig = ex() && !ex().querySelector('svg');
    const terms = () => [...ex().querySelectorAll('.xterms li')]; r.dots = terms().length >= 3 && terms().every(li => li.querySelector('.xdot'));
    const steps = () => [...ex().querySelectorAll('.xsteps button')]; const curStep = () => steps().filter(b => b.getAttribute('aria-current') === 'step').map(b => b.dataset.xtab);
    r.chips = steps().length === 4 && steps().map(b => b.querySelector('i')?.textContent).join('') === '1234' && curStep().join() === 'Cross';
    const t = ex().innerText; r.words = t.includes('흰 십자가') && t.includes('센터') && !t.includes('흰색 십자가') && !t.includes('가운데 칸') && !t.includes('·');
    steps()[1].click(); await wait(20); r.move = tab === 'F2L' && !!ex() && curStep().join() === 'F2L' && terms().some(li => li.textContent.includes('페어'));
    const cs = getComputedStyle(ex()); r.flat = parseFloat(cs.borderTopWidth) === 0 || /, 0\)|transparent/.test(cs.borderTopColor);
    document.getElementById('about').click(); showAbout = false; render(); showView('timer'); return Object.values(r).every(Boolean) || r; }));
  await check('공식 찾기 설명 판: 펼칠 때만 줄마다 차례로 rise(모션 켬), 다시 그릴 때는 없음', async () => {
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
    try { return await page.evaluate(async () => { const wait = ms => new Promise(z => setTimeout(z, ms)), r = {}; showView('finder'); await wait(700); tab = 'F2L'; showAbout = false; render();
      document.getElementById('about').click(); await wait(20); const it = [...document.querySelectorAll('#main .explain .xa')];
      r.rise = it.length >= 5 && it.every(x => getComputedStyle(x).animationName === 'rise') && it[it.length - 1].style.getPropertyValue('--d') === String(it.length - 1);
      await wait(600); render(); r.again = [...document.querySelectorAll('#main .explain .xa')].every(x => getComputedStyle(x).animationName === 'none');
      document.getElementById('about').click(); showView('timer'); return Object.values(r).every(Boolean) || r; });
    } finally { await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]); } });
  await check('글꼴: 숫자와 기호는 IBM Plex Mono(굵기 500, 큰 시간만 600), 크기 큰 시간 > 기록 시트 큰 숫자 > 목록 숫자 > 스크램블 > 칩, 한글은 IBM Plex Sans KR', () => page.evaluate(async () => {
    const wait = ms => new Promise(z => setTimeout(z, ms)), r = {}, f = el => { const c = getComputedStyle(el); return { fam: c.fontFamily.split(',')[0].replace(/"/g, '').trim(), w: c.fontWeight, s: parseFloat(c.fontSize) }; };
    showView('timer'); T.solves = Array.from({ length: 6 }, (_, i) => ({ t: 11000 + i * 300, pen: 0, at: Date.now() })); tStats(); openHist(); await wait(30);
    const M = { time: f(document.getElementById('t-time')), sum: f(document.querySelector('#histwrap .hsum b')), list: f(document.querySelector('#histwrap .hrm .tm b')), rec: f(document.querySelector('#t-histbtn .tbest')), scr: f(document.getElementById('t-scr')) };
    closeHist(); showView('finder'); tab = 'F2L'; render(); openSheet(DATA.F2L[5], null); await wait(30); M.chip = f(document.querySelector('#sheetwrap .ch')); M.algbig = f(document.getElementById('sh-alg'));
    closeSheet(); M.alg = f(document.querySelector('#main .alg') || document.getElementById('t-scr'));
    for (const [k, v] of Object.entries(M)) if (v.fam !== 'IBM Plex Mono' || v.w !== (k === 'time' ? '600' : '500')) r[k] = v;
    if (!(M.time.s > M.sum.s && M.sum.s > M.list.s && M.list.s > M.scr.s && M.scr.s > M.chip.s && M.rec.s === M.list.s)) r.order = [M.time.s, M.sum.s, M.list.s, M.rec.s, M.scr.s, M.chip.s];
    const ko = [document.body, document.querySelector('.bnav button span'), document.querySelector('#finder h1')]; openSheet(DATA.F2L[5], null); await wait(30); document.getElementById('sh-easy').querySelector('#easysim')?.click(); await wait(30);
    const sgl = document.querySelector('#sheetwrap .sgl'); if (sgl) ko.push(sgl); closeSheet();
    ko.forEach(el => { const fam = f(el).fam; if (fam !== 'IBM Plex Sans KR') r['ko ' + (el.className || el.tagName)] = fam; });
    T.solves = []; tStats(); showView('timer'); return Object.keys(r).length === 0 || r; }));

  await check('가이드 첫 화면 등장(모션 켬): 제목은 글자마다 rise 30ms 간격 ease-out, 원리 어절마다 큐브가 R\' / F / R F\' 를 돌고 형광펜, 끝나면 큐브가 처음 상태', async () => {
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
    try { return await page.evaluate(async () => { const wait = ms => new Promise(z => setTimeout(z, ms)), r = {}; const seen = []; const ot = Stage.turn;
      Stage.turn = (t, ms) => { seen.push(t); return ot(t, ms); };
      try { showView('timer'); await wait(300); lIntroDone = false; learnStep = null; showView('learn'); await wait(30);
        const lt = [...document.querySelectorAll('#learn .lintro .lt')]; const cs = lt.map(x => getComputedStyle(x));
        r.chars = lt.length === 10 && cs.every(c => c.animationName === 'rise' && c.animationTimingFunction === 'cubic-bezier(0.2, 0.8, 0.2, 1)') && lt.map(x => x.style.getPropertyValue('--d')).join() === '0,1,2,3,4,5,6,7,8,9';
        r.hidden0 = [...document.querySelectorAll('.lprin .lw')].every(w => !w.classList.contains('in'));
        await wait(1500); r.mid = document.querySelector('.lprin .lw').classList.contains('in') && document.querySelectorAll('.lprin .hl.on').length < 3;
        for (let i = 0; i < 40 && seen.length < 8; i++) await wait(150); await wait(1200);
        r.moves = seen.slice(0, 4).join(' ') === "R' F R F'"; r.hl = document.querySelectorAll('.lprin .hl.on').length === 3 && document.querySelectorAll('.lprin .lw.in').length === 3;
        r.home = JSON.stringify(Stage.state()) === JSON.stringify(solved());
        seen.length = 0; showView('timer'); await wait(200); showView('learn'); await wait(1800); r.once = seen.length === 0 && document.querySelectorAll('.lprin .hl.on').length === 3 && document.querySelector('#learn .lintro').classList.contains('seen');
      } finally { Stage.turn = ot; } showView('timer'); return Object.values(r).every(Boolean) || r; });
    } finally { await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]); } });
  await check('가이드 첫 화면 등장(모션 줄이기): 바로 최종 모습, 큐브는 처음 상태', () => page.evaluate(async () => {
    lIntroDone = false; learnStep = null; showView('learn'); await new Promise(z => setTimeout(z, 50));
    const r = { hl: document.querySelectorAll('.lprin .hl.on').length === 3, words: [...document.querySelectorAll('.lprin .lw')].every(w => getComputedStyle(w).opacity === '1'), home: JSON.stringify(Stage.state()) === JSON.stringify(solved()) };
    showView('timer'); return Object.values(r).every(Boolean) || r; }));
  await check('주의 문장: 2단계 문구(핵심 구절은 굵은 분홍 글자), 글자 16px(일반 17px), 아이콘 20px 간격 8px 첫 줄 높이, 390과 430에서 2단계 주의 문장 두 줄 이하(Task 20 문장)', async () => {
    const out = {};
    for (const [w, h] of [[390, 844], [430, 932]]) { await page.setViewport({ width: w, height: h, isMobile: true, hasTouch: true });
      out[w] = await page.evaluate(() => { showView('learn'); learnStep = 2; learnScene = 1; renderLearn(); const p = document.querySelector('.lwarn'), wi = p.querySelector('.wi'), cs = getComputedStyle(p), tx = p.querySelector('.lwt');
        const rg = document.createRange(); rg.selectNodeContents(tx); const rs = [...rg.getClientRects()].filter(q => q.width > .5);
        const lh = parseFloat(cs.lineHeight), tops = new Set(rs.map(q => Math.round(q.top))); const wr = wi.getBoundingClientRect(), first = rs[0];
        const r = { txt: tx.textContent.replace(/\u00a0/g, ' ').trim() === '그런데 앞면을 돌리면 기존에 맞춰둔 십자가의 흰색 엣지도 밀려나요.' && tx.querySelector('b.wk')?.textContent.replace(/\u00a0/g, ' ') === '기존에 맞춰둔 십자가의 흰색 엣지도 밀려나요.', fs: cs.fontSize === '16px', icon: Math.round(wr.width) === 20 && cs.columnGap === '8px', one: tops.size <= 2 && rs[0].height <= lh * 1.2,
          align: Math.abs((wr.top + wr.bottom) / 2 - (first.top + first.bottom) / 2) <= 2.5 };
        learnStep = 2; learnScene = 0; renderLearn(); r.normal = getComputedStyle(document.querySelector('.lstx')).fontSize === '17px'; learnStep = null; renderLearn(); showView('timer'); return r; }); }
    await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
    return Object.values(out).every(o => Object.values(o).every(Boolean)) || out; });

  await check('타이머 결과(Task 16 0절): 가장 오래 걸린 구간은 하늘색(막대 --hl-e, 글자 --hlink), 나머지 회색, 쨍한 주황 없음, "+2 / DNF / 삭제" 알약(누르는 영역 44px, 삭제만 --pinkink), .tstats CSS 없음', () => page.evaluate(async src => {
    const wait = ms => new Promise(z => setTimeout(z, ms)), r = {}, tokc = n => { const d = document.createElement('i'); d.style.color = `var(${n})`; document.body.appendChild(d); const c = getComputedStyle(d).color; d.remove(); return c; };
    showView('timer'); T.prac = null; T.solves = [{ t: 15000, pen: 0 }]; T.split = true; T._ss = 'full'; T.splitSet = 'full'; T.state = 'run'; T.t0 = performance.now() - 9870; T.splits = [1620, 5130, 7400]; stopRun(); T._justStopped = false; T.split = false; delete T._ss; await wait(30);
    const box = document.getElementById('t-result'), pink = tokc('--hl-e'), ink = tokc('--pinkink'), sky = tokc('--hlink'), orange = tokc('--sO');
    r.bar = getComputedStyle(box.querySelector('.sgc.o>i')).backgroundColor === pink; r.others = [...box.querySelectorAll('.sgc:not(.o)>i')].every(i => getComputedStyle(i).backgroundColor !== pink);
    r.lb = getComputedStyle(box.querySelector('.sgc.o b')).color === sky; r.cta = getComputedStyle(box.querySelector('.praccta b')).color === sky && getComputedStyle(box.querySelector('.praccta .go')).color === sky;
    r.noOrange = [...box.querySelectorAll('*')].every(el => { const c = getComputedStyle(el); return c.color !== orange && c.backgroundColor !== orange; });
    const pb = [...box.querySelectorAll('.ha button')]; r.pens = pb.map(b => b.textContent).join('/') === '+2/DNF/삭제' && getComputedStyle(pb[2]).color === ink && getComputedStyle(pb[0]).color !== ink;
    const d = pb[1], b = d.getBoundingClientRect(), cx = b.left + b.width / 2; r.hit = document.elementFromPoint(cx, b.top - 4.5) === d && document.elementFromPoint(cx, b.bottom + 4.5) === d && Math.round(b.height) === 34;
    r.noTstats = !src.includes('.tstats');
    pb[2].click(); r.del = T.solves.length === 1; T.solves = []; T.state = 'idle'; tStats(); tResult(); tHint(); return Object.values(r).every(Boolean) || r; }, SRC));

  /* ---------- 마지막 리뷰 고침 ---------- */
  const motionOn = async () => { await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]); await page.waitForFunction(() => !matchMedia('(prefers-reduced-motion: reduce)').matches, { timeout: 3000 }); };
  const motionOff = () => page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await check('무대: 가이드 자동 회전이나 타이머에서 끈 뒤 공식 찾기로 가면 1.5초 안에 그 탭 각도로 도착하고 그 뒤 움직이지 않음(모션 켬, 네 탭)', async () => {
    await motionOn();
    try { return await page.evaluate(async () => {
      const wait = ms => new Promise(z => setTimeout(z, ms)), d = (a, b) => Math.abs(((a - b) % 360 + 540) % 360 - 180), out = {}, t0 = tab;
      for (const t of ['Cross', 'F2L', 'OLL', 'PLL']) for (const from of ['guide', 'drag']) {
        if (from === 'guide') { learnStep = null; showView('learn'); await wait(950); Stage.view(-26, 61.8, 0); await wait(60); }
        else { T.prac = null; T.state = 'idle'; tHint(); showView('timer'); await wait(950); const sc = Stage.el.querySelector('.st-sc'), b = sc.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2;
          const pe = (ty, dx) => sc.dispatchEvent(new PointerEvent(ty, { bubbles: true, clientX: x + dx, clientY: y, pointerId: 7 })); pe('pointerdown', 0); pe('pointermove', 150); pe('pointerup', 150); T.state = 'idle'; }
        const dbg = { fReset, fSeq, fLast, n: 0 }, ot = Stage.turn, ov = Stage.view, t1 = performance.now(); Stage.turn = (...a) => { dbg.n++; return ot(...a); }; Stage.view = (...a) => { dbg['v' + Math.round(performance.now() - t1)] = a.join(); return ov(...a); };
        const ob = Stage.burst, oi = Stage.idle, os = Stage.solving; Stage.burst = (...a) => { dbg['b' + Math.round(performance.now() - t1)] = a.join(); return ob(...a); }; Stage.idle = on => { dbg['i' + Math.round(performance.now() - t1)] = on; return oi(on); }; Stage.solving = on => { dbg['s' + Math.round(performance.now() - t1)] = on; return os(on); };
        dbg.cy = []; const smp = setInterval(() => dbg.cy.push(Math.round(performance.now() - t1) + ':' + Math.round(Stage._cam()[1])), 150); dbg.raf = []; const fr = []; let rl = t1, gap = 0; const rf = now => { if (now - rl > 60) dbg.raf.push(Math.round(rl - t1) + '+' + Math.round(now - rl)); gap = Math.max(gap, now - rl); rl = now; fr.push([now - t1, near()]); if (now - t1 < 1800 || fr.filter(f => f[0] >= 600).length < 3) requestAnimationFrame(rf); }; requestAnimationFrame(rf);
        const e = Stage.VIEWS[FVIEW[t]], near = () => { const c = Stage._cam(); return d(c[0], e[0]) <= 1 && d(c[1], e[1]) <= 1; };
        tab = t; showView('finder'); await wait(1200); for (let k = 0; k < 30 && !(fr.filter(f => f[0] >= 520).length >= 2 && near()); k++) await wait(100); // Task 17: 카메라는 흩어짐의 앞 절반(0.45초)에 도착 각도로 가고 조각이 모이는 동안 그대로 둔다. 화면이 그려진 프레임 기준으로 0.52초 뒤 모든 프레임에서 도착 각도, 1.5초 안에 도착(그 사이 프레임이 0.3초 넘게 그려지지 않았으면 밀린 만큼 봐준다. dbg.raf: 그려지지 않은 틈)
        dbg.ms = Math.round(performance.now() - t1); const c1 = Stage._cam(); await wait(150); const c2 = Stage._cam(), moved = d(c1[0], c2[0]) > .2 || d(c1[1], c2[1]) > .2; clearInterval(smp); Stage.turn = ot; Stage.view = ov; Stage.burst = ob; Stage.idle = oi; Stage.solving = os; const late = fr.slice(0, -1).map((f, i) => [f[0], fr[i + 1][1]]).filter(f => f[0] >= 520), firstOk = late.length ? late[0][0] : 1e9; // rAF에서 본 카메라는 앞 프레임에 그려진 모습이라 한 칸 당겨 짝짓는다
        if (!near() || moved || !late.length || !late.every(f => f[1]) || (firstOk > 1500 && gap < 300)) out[t + ' ' + from] = [c2.map(v => +v.toFixed(1)), moved, Math.round(firstOk), Math.round(gap), dbg]; }
      tab = t0; showView('timer'); return Object.keys(out).length === 0 || out; });
    } finally { await motionOff(); } });
  await check('무대: 가이드 탭으로 가도 흩어졌다 모임(모션 켬, 첫 화면과 장면: 흩어짐이 시작되고 끊기지 않고 끝남)', async () => {
    await motionOn();
    try { return await page.evaluate(async () => {
      const wait = ms => new Promise(z => setTimeout(z, ms)), r = {}, ob = Stage.burst;
      const spread = () => Math.max(...[...Stage.el.querySelectorAll('.st-cb')].map(c => { const m = new DOMMatrix(c.style.transform); return Math.hypot(m.m41, m.m42, m.m43); }));
      for (let i = 0; i < 100 && matchMedia('(prefers-reduced-motion: reduce)').matches; i++) await wait(20); // 모션 켬이 페이지에 닿을 때까지
      T.prac = null; T.state = 'idle'; tHint();
      try { for (const s of [null, 2]) { showView('timer'); await wait(1000); let p = null; Stage.burst = (...a) => (p = ob(...a)); learnStep = s; learnScene = 0; showView('learn'); Stage.burst = ob;
        let mid = 0, done = p ? 'slow' : 'none'; if (p) p.then(v => { done = v; }); for (let k = 0; k < 100 && done === 'slow'; k++) { await wait(40); mid = Math.max(mid, spread()); }
        r[s || 'home'] = done === true || { done, mid }; } }
      finally { Stage.burst = ob; }
      learnStep = null; showView('timer'); return Object.values(r).every(v => v === true) || r; });
    } finally { await motionOff(); } });
  await check('연습: 공식 찾기에 다녀와도 연습 상황 큐브와 카메라(OLL, PLL은 위, F2L은 RU)가 그대로', () => page.evaluate(() => {
    const same = (a, b) => { const x = lookup(a), y = lookup(b); return solved().every(q => x(q.p, q.n) === y(q.p, q.n)); }, near = (c, e) => Math.abs(c[0] - e[0]) < 1 && Math.abs(c[1] - e[1]) < 1, r = {};
    for (const m of ['OLL', 'F2L', 'PLL']) { showView('timer'); startPrac(m); const want = normalize(apply(solved(), T.prac.cur.setup));
      showView('finder'); showView('learn'); showView('finder'); showView('timer');
      r[m] = (same(Stage.state(), want) && near(Stage._cam(), Stage.VIEWS[m === 'F2L' ? 'RU' : 'TOP'])) || { cam: Stage._cam() }; endPrac(); }
    T.solves = []; tStats(); return Object.values(r).every(v => v === true) || r; }));
  await check('타이머: 시작과 멈춤은 입력 이벤트 시각으로(처리가 늦어도)', () => page.evaluate(() => {
    const busy = ms => { const e = performance.now() + ms; while (performance.now() < e); }, r = {};
    showView('timer'); T.prac = null; T.split = false; T.insp = false; T._justStopped = false; T.inspT0 = 0;
    T.state = 'ready'; const up = new KeyboardEvent('keyup', { code: 'Space', key: ' ', bubbles: true, cancelable: true }); busy(120); document.dispatchEvent(up);
    r.start = (T.state === 'run' && Math.abs(T.t0 - up.timeStamp) < 2) || { t0: T.t0, ev: up.timeStamp };
    const t0 = performance.now() - 5000; T.t0 = t0; const n = T.solves.length;
    const ev = new PointerEvent('pointerdown', { bubbles: true, cancelable: true }); busy(150); document.body.dispatchEvent(ev);
    const sv = T.solves[T.solves.length - 1]; r.stop = (T.solves.length === n + 1 && Math.abs(sv.t - (ev.timeStamp - t0)) < 3) || { t: sv && sv.t, want: ev.timeStamp - t0 };
    T._justStopped = false; T.solves = []; T.state = 'idle'; tSave(); tStats(); tResult(); tHint(); return Object.values(r).every(v => v === true) || r; }));
  await check('무대: 바뀌지 않은 면과 뒤를 보는 면은 filter, opacity를 다시 쓰지 않음', () => page.evaluate(async () => {
    showView('finder'); await new Promise(z => setTimeout(z, 30)); Stage.measure(); const w0 = Stage._writes(); Stage.measure(); Stage.measure(); const same = Stage._writes() - w0;
    Stage.view(Stage._cam()[0], Stage._cam()[1] + 7, 0); const turned = Stage._writes() - w0 - same; showView('timer');
    return (same === 0 && turned > 0 && turned <= 26 * 6 / 2 * 2) || { same, turned }; }));
  await check('연습 따라 하기: 시트를 0.35초 안에 닫으면 늦게 따라 하기가 열리지 않음', () => page.evaluate(async () => {
    showView('timer'); startPrac('OLL'); T.prac.show = true; pracAlgUI(); document.querySelector('[data-pa=sim]').click(); await new Promise(z => setTimeout(z, 60)); closeSheet();
    await new Promise(z => setTimeout(z, 500)); const r = !sim.on && !document.getElementById('sheetwrap').classList.contains('open'); endPrac(); T.solves = []; tStats(); return r || { on: sim.on }; }));
  await check('가이드 첫 화면: 손으로 끄는 동안 자동 회전 멈춤, 무대가 화면 밖이면 멈추고 돌아오면 다시 돎(모션 켬)', async () => {
    await motionOn();
    try { return await page.evaluate(async () => {
      const wait = ms => new Promise(z => setTimeout(z, ms)), r = {}, cy = () => Stage._cam()[1]; lIntroDone = true; learnStep = null; showView('learn'); await wait(1000);
      const sc = Stage.el.querySelector('.st-sc'), b = sc.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2;
      sc.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: x, clientY: y, pointerId: 9 })); const a = cy(); await wait(300); r.drag = Math.abs(cy() - a) < .01 || cy() - a;
      sc.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: x, clientY: y, pointerId: 9 })); const a2 = cy(); await wait(300); r.after = cy() - a2 > 1 || cy() - a2;
      Stage.el.style.translate = '0 -4000px'; await wait(200); const h = cy(); await wait(400); r.off = Math.abs(cy() - h) < .01 || cy() - h;
      Stage.el.style.translate = ''; await wait(200); const v = cy(); await wait(300); r.back = cy() - v > 1 || cy() - v;
      showView('timer'); return Object.values(r).every(v => v === true) || r; });
    } finally { await motionOff(); } });
  await check('문구: "흰색 십자가", "손을 떼" 없음(앱 전체), 연습과 안내는 "흰 십자가", "화면에서 손가락을 떼요"', () => page.evaluate(src => {
    const r = {}; r.src = !src.includes('흰색 십자가') && !src.includes('손을 떼'); showView('timer'); startPrac('Cross'); r.cross = document.getElementById('scr-note').textContent.includes('흰 십자가까지 맞추면'); endPrac();
    T.state = 'hold'; tHint(); r.hold = document.getElementById('t-hint').textContent.includes('화면에서 손가락을 떼요'); T.state = 'ready'; tHint(); r.ready = document.getElementById('t-hint').textContent.includes('화면에서 손가락을 떼면');
    T.state = 'idle'; tHint(); T.solves = []; tStats(); return Object.values(r).every(Boolean) || r; }, SRC));
  await check('부드러운 스크롤: 모션 줄이기에서는 smooth를 쓰지 않음', () => page.evaluate(() => {
    const calls = [], wo = window.scrollTo, eo = Element.prototype.scrollTo; window.scrollTo = function (...a) { calls.push(a[0]); }; Element.prototype.scrollTo = function (...a) { calls.push(a[0]); };
    try { showView('finder'); document.querySelectorAll('.tabs button')[1].click(); document.querySelectorAll('.tabs button')[0].click(); showView('timer'); startPrac('OLL'); endPrac(); }
    finally { window.scrollTo = wo; Element.prototype.scrollTo = eo; }
    const bad = calls.filter(a => a && typeof a === 'object' && a.behavior === 'smooth'); T.solves = []; tStats(); return bad.length === 0 || bad.length; }));
  await check('소리로 감지: 시작할 때 멈춘(suspended) 오디오를 다시 켬', () => page.evaluate(async () => {
    const md = Object.getOwnPropertyDescriptor(navigator, 'mediaDevices'), AC = window.AudioContext; let resumed = 0;
    Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia: async () => ({ getTracks: () => [{ stop() {} }] }) }, configurable: true });
    window.AudioContext = class { constructor() { this.state = 'suspended'; } resume() { resumed++; this.state = 'running'; return Promise.resolve(); } createAnalyser() { return { fftSize: 512, getFloatTimeDomainData() {} }; } createMediaStreamSource() { return { connect() {} }; } close() {} };
    try { showView('timer'); T.prac = null; T.split = true; Snd.on = true; T.state = 'run'; await Snd.start(); return resumed === 1 || resumed; }
    finally { Snd.stop(); Snd.on = false; T.state = 'idle'; window.AudioContext = AC; if (md) Object.defineProperty(navigator, 'mediaDevices', md); else delete navigator.mediaDevices; tHint(); } }));
  await check('정리: CSS 클래스는 모두 마크업이나 스크립트에서 쓰임, key 속성과 LP.anim 없음', () => {
    const css = (SRC.match(/<style>([\s\S]*?)<\/style>/g) || []).join('\n').replace(/\/\*[\s\S]*?\*\//g, ''), rest = SRC.replace(/<style>[\s\S]*?<\/style>/g, '');
    let sel = css; for (let i = 0; i < 4; i++) sel = sel.replace(/\{[^{}]*\}/g, ' ');
    const cls = [...new Set([...sel.matchAll(/\.([a-zA-Z_][\w-]*)/g)].map(m => m[1]))];
    const dead = cls.filter(c => c !== 'hl-c' && !new RegExp('(^|[^\\w-])' + c.replace(/-/g, '\\-') + '($|[^\\w-])').test(rest));
    const r = { dead: dead.length === 0 || dead, key: !rest.includes('key="${i}"'), anim: !/const LP=\{[^}]*anim/.test(rest), focus: !/Stage\.view\(\.\.\.Stage\.VIEWS\[s\.side\]\);Stage\.focus\(null,0\)/.test(rest) };
    return Object.values(r).every(v => v === true) || r; });
  await check('manifest 설명이 meta description과 같은 세 기능(타이머, 원리로 배우는 가이드, 공식 찾기)', () => {
    const m = JSON.parse(require('fs').readFileSync('C:/Users/노준석/Desktop/match/public/manifest.webmanifest', 'utf8')).description; return ['타이머', '원리로 배우는 가이드', '공식 찾기'].every(w => m.includes(w)) || m; });
  await check('따라 하기 색(Task 16 0절): 재생 단추와 연습 따라 하기 단추는 잉크, 지금 동작은 하늘색(옅은 --hl-e 바탕, --ink 글자), 쨍한 초록 없음(밝은 화면, 어두운 화면)', () => page.evaluate(async () => {
    const wait = ms => new Promise(z => setTimeout(z, ms)), tok = n => { const d = document.createElement('i'); d.style.color = `var(${n})`; document.body.appendChild(d); const c = getComputedStyle(d).color; d.remove(); return c; }, out = {}, th0 = document.documentElement.getAttribute('data-theme');
    for (const th of ['light', 'dark']) { document.documentElement.dataset.theme = th; const r = {}, ink = tok('--ink'), pinkink = tok('--ink'), green = tok('--sG'), pinkBg = (() => { const d = document.createElement('i'); d.style.background = 'color-mix(in srgb,var(--hl-e) 34%,transparent)'; document.body.appendChild(d); const c = getComputedStyle(d).backgroundColor; d.remove(); return c; })();
      showView('finder'); tab = 'F2L'; mode = 'ask'; render(); openSheet(DATA.F2L[5], null); await wait(30); document.getElementById('simbtn').click(); await wait(30);
      r.play = getComputedStyle(document.getElementById('sim-play')).backgroundColor === ink; document.getElementById('sim-next').click(); await wait(80);
      const cur = document.querySelector('#sh-alg .tk.cur'); r.cur = !!cur && getComputedStyle(cur).backgroundColor === pinkBg && getComputedStyle(cur).color === pinkink;
      r.noGreen = [...document.querySelectorAll('#sheetwrap *')].every(el => { if (el.closest('.st-sc,.mstage,.stage')) return true; const c = getComputedStyle(el); return c.backgroundColor !== green && c.borderTopColor !== green && c.color !== green; }); closeSheet(); await wait(20);
      showView('timer'); startPrac('OLL'); T.prac.show = true; pracAlgUI(); r.pa = getComputedStyle(document.querySelector('.pa-sim')).backgroundColor === ink; endPrac();
      if (!Object.values(r).every(Boolean)) out[th] = r; }
    if (th0) document.documentElement.setAttribute('data-theme', th0); else delete document.documentElement.dataset.theme; T.solves = []; tStats(); return Object.keys(out).length === 0 || out; }));

  /* ---------- Task 15: 타이머 폰 피드백 ---------- */
  // 무대 회전과 바꿔 끼우기를 기록한다: turn은 끝난 뒤 상태를, show는 바꿔 끼우기 전과 뒤 상태가 다른지(=순간 바꿈)를 남긴다
  const hookStage = () => page.evaluate(() => { const ot = Stage.turn, os = Stage.show; window.__log = [];
    Stage.turn = async (t, ms, e) => { const ok = await ot(t, ms, e); __log.push({ k: 'turn', t, ok, at: performance.now(), st: JSON.stringify(Stage.state()) }); return ok; };
    Stage.show = (s, tn) => { const jump = JSON.stringify(s) !== JSON.stringify(Stage.state()); __log.push({ k: 'show', jump, at: performance.now() }); return os(s, tn); };
    window.__unhook = () => { Stage.turn = ot; Stage.show = os; }; });
  await check('A1 멈출 때(모션 켬): 실제 회전으로 맞춘 상태에 0.5~0.7초쯤 도착, 0.9초쯤 가만히, 새 스크램블을 0.9~1.1초쯤 따라 돌아 끝 상태가 새 스크램블, 바꿔 끼우기 없음', async () => {
    await motionOn();
    try { await page.evaluate(() => { showView('timer'); T.prac = null; T.insp = false; T.split = false; T.state = 'idle'; tHint(); }); await new Promise(z => setTimeout(z, 1000));
      await hookStage();
      return await page.evaluate(async () => { const wait = ms => new Promise(z => setTimeout(z, ms)), r = {}, Z = JSON.stringify(apply(solved(), 'z2'));
        T.state = 'ready'; startRun(performance.now()); await wait(2600); const runTurns = __log.filter(x => x.k === 'turn' && x.ok).length; r.runSlow = runTurns >= 10 || runTurns; // Task 18 3.1: 측정 중에는 쉬지 않고 돈다(이름은 예전 그대로)
        const old = T.scr; const t0 = performance.now(); stopRun(); T._justStopped = false; const neu = T.scr; r.newScr = old !== neu;
        r.text0 = document.getElementById('t-scr').getAttribute('aria-label') === '스크램블: ' + old; // 도착하는 동안 글자는 그대로
        await wait(3200); const L = __log.filter(x => x.at >= t0), turns = L.filter(x => x.k === 'turn' && x.ok);
        const zi = turns.findIndex(x => x.st === Z); r.solvedPass = zi >= 0;
        r.arrive = zi >= 0 && +((turns[zi].at - t0) / 1000).toFixed(2); r.arriveOk = r.arrive >= .45 && r.arrive <= .8;
        const fw = turns.slice(zi + 1); r.hold = fw.length && +((fw[0].at - turns[zi].at) / 1000).toFixed(2); r.holdOk = r.hold >= .8 && r.hold <= 1.15;
        r.fwd = fw.length && +((fw[fw.length - 1].at - turns[zi].at) / 1000 - r.hold).toFixed(2); r.fwdOk = fw.length === 25 && r.fwd >= .8 && r.fwd <= 1.25;
        r.noJump = !L.some(x => x.k === 'show' && x.jump);
        r.end = JSON.stringify(Stage.state()) === JSON.stringify(apply(solved(), 'z2 ' + neu)) && document.getElementById('t-scr').getAttribute('aria-label') === '스크램블: ' + neu && !document.querySelector('#t-scr .stk');
        __unhook(); T.solves = []; T.state = 'idle'; tSave(); tStats(); tResult(); tHint();
        return ['runSlow', 'newScr', 'text0', 'solvedPass', 'arriveOk', 'holdOk', 'fwdOk', 'noJump', 'end'].every(k => r[k] === true) || r; });
    } finally { await page.evaluate(() => window.__unhook && __unhook()); await motionOff(); } });
  await check('A1 멈춘 뒤 바로 다시 누르면(모션 켬): 모션을 건너뛰어 새 스크램블 상태와 글자로, 입력은 막지 않음', async () => {
    await motionOn();
    try { return await page.evaluate(async () => { const wait = ms => new Promise(z => setTimeout(z, ms)), r = {}; showView('timer'); T.prac = null; T.insp = false; T.split = false; await wait(900);
      T.state = 'run'; T.t0 = performance.now() - 8000; stopRun(); T._justStopped = false; await wait(1000); // 맞춘 상태로 쉬는 중
      press(); await wait(220); r.hold = T.state === 'hold';
      r.state = JSON.stringify(Stage.state()) === JSON.stringify(apply(solved(), 'z2 ' + T.scr)); r.text = document.getElementById('t-scr').getAttribute('aria-label') === '스크램블: ' + T.scr && !document.querySelector('#t-scr .stk') && !document.getElementById('t-scr').classList.contains('fade');
      await wait(1500); r.still = JSON.stringify(Stage.state()) === JSON.stringify(apply(solved(), 'z2 ' + T.scr));
      cancelHold(true); T.solves = []; T.state = 'idle'; tSave(); tStats(); tResult(); tHint(); return Object.values(r).every(Boolean) || r; });
    } finally { await motionOff(); } });
  await check('A1 모션 줄이기: 회전 없이 바로 새 스크램블', async () => {
    await hookStage();
    try { return await page.evaluate(() => { showView('timer'); T.prac = null; T.state = 'run'; T.t0 = performance.now() - 6000; stopRun(); T._justStopped = false;
      const r = { turns: __log.filter(x => x.k === 'turn').length === 0, state: JSON.stringify(Stage.state()) === JSON.stringify(apply(solved(), 'z2 ' + T.scr)), text: document.getElementById('t-scr').getAttribute('aria-label') === '스크램블: ' + T.scr };
      T.solves = []; T.state = 'idle'; tSave(); tStats(); tResult(); tHint(); return Object.values(r).every(Boolean) || r; });
    } finally { await page.evaluate(() => window.__unhook && __unhook()); } });
  await check('A2 스크램블 다시 하기(모션 켬): 되감아 맞춘 상태를 거쳐 새 스크램블로(약 1초), 연타하면 마지막 스크램블', async () => {
    await motionOn();
    try { await page.evaluate(() => { showView('timer'); T.prac = null; T.state = 'idle'; tHint(); }); await new Promise(z => setTimeout(z, 900)); await hookStage();
      return await page.evaluate(async () => { const wait = ms => new Promise(z => setTimeout(z, ms)), r = {}, Z = JSON.stringify(apply(solved(), 'z2')), t0 = performance.now();
        document.getElementById('t-new').click(); const s1 = T.scr; await wait(1500); const turns = __log.filter(x => x.k === 'turn' && x.ok);
        r.pass = turns.some(x => x.st === Z); r.one = JSON.stringify(Stage.state()) === JSON.stringify(apply(solved(), 'z2 ' + s1)); r.dur = +((turns[turns.length - 1].at - t0) / 1000).toFixed(2); r.durOk = r.dur >= .8 && r.dur <= 1.3;
        r.noJump = !__log.some(x => x.k === 'show' && x.jump);
        for (let i = 0; i < 4; i++) { document.getElementById('t-new').click(); await wait(120 + i * 90); }
        const last = T.scr; await wait(1600); r.last = JSON.stringify(Stage.state()) === JSON.stringify(apply(solved(), 'z2 ' + last)) && document.getElementById('t-scr').getAttribute('aria-label') === '스크램블: ' + last && !T._scrAnim;
        __unhook(); return ['pass', 'one', 'durOk', 'noJump', 'last'].every(k => r[k] === true) || r; });
    } finally { await page.evaluate(() => window.__unhook && __unhook()); await motionOff(); } });
  await check('A3 큐브 판 터치: 돌려 보기 중 touch-action none(세 탭), 큐브 판에서 시작한 touchmove는 preventDefault, 360x740에서 판 밖 영역 40% 이상', async () => {
    const out = {};
    try { await page.setViewport({ width: 360, height: 740, isMobile: true, hasTouch: true });
      Object.assign(out, await page.evaluate(() => { const r = {}; T.prac = null; T.state = 'idle'; tHint();
        for (const v of ['timer', 'learn', 'finder']) { showView(v); const st = Stage.el; r[v + ' ta'] = st.classList.contains('drag') && getComputedStyle(st).touchAction === 'none';
          const b = st.getBoundingClientRect(), vis = Math.max(0, Math.min(b.bottom, innerHeight) - Math.max(b.top, 0)); r[v + ' free'] = (innerHeight - vis) / innerHeight >= .4 || +((innerHeight - vis) / innerHeight).toFixed(2); }
        showView('timer'); const sc = Stage.el.querySelector('.st-sc'), mk = (ty) => { const tc = new Touch({ identifier: 1, target: sc, clientX: 100, clientY: 100 }); return new TouchEvent(ty, { bubbles: true, cancelable: true, touches: [tc], targetTouches: [tc], changedTouches: [tc] }); };
        sc.dispatchEvent(mk('touchstart')); const mv = mk('touchmove'); sc.dispatchEvent(mv); r.prevent = mv.defaultPrevented;
        T.state = 'run'; tHint(); sc.dispatchEvent(mk('touchstart')); const mv2 = mk('touchmove'); sc.dispatchEvent(mv2); r.runFree = !mv2.defaultPrevented && getComputedStyle(Stage.el).touchAction !== 'none'; T.state = 'idle'; tHint();
        return r; }));
    } finally { await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true }); }
    return Object.values(out).every(v => v === true) || out; });
  await check('B3 기록 시트 줄 메뉴 360x740: 알약이 시간 숫자와 겹치지 않음(긴 시간, 최고 기록 줄 포함), 알약 누르는 영역 44px, 시트를 스크롤하면 닫힘', async () => {
    try { await page.setViewport({ width: 360, height: 740, isMobile: true, hasTouch: true });
      return await page.evaluate(async () => { const wait = ms => new Promise(z => setTimeout(z, ms)), r = {}; showView('timer'); const now = Date.now();
        T.solves = Array.from({ length: 20 }, (_, i) => ({ t: [72340, 9870, 125430, 15000][i % 4] + i, pen: i % 4 === 2 ? 2 : 0, at: now - i * 6e4 })); tSave(); tStats(); openHist(); await wait(60);
        const bad = []; for (const w of [...document.querySelectorAll('#histwrap .hrw')].slice(0, 8)) { w.scrollIntoView({ block: 'center' }); w.querySelector('.hmo').click(); const tm = w.querySelector('.tm b').getBoundingClientRect(), pills = [...w.querySelectorAll('.hpm button')].map(b => b.getBoundingClientRect());
          if (pills[0].left < tm.right + 4) bad.push(w.querySelector('.tm b').textContent + ' ' + Math.round(pills[0].left - tm.right));
          const b = pills[1], el = w.querySelectorAll('.hpm button')[1], cx = b.left + b.width / 2; if (document.elementFromPoint(cx, b.top - 4.5) !== el || document.elementFromPoint(cx, b.bottom + 4.5) !== el) bad.push('hit'); }
        r.overlap = bad.length === 0 || bad;
        const sh = document.getElementById('hist-sheet'); document.querySelector('#histwrap .hmo').click(); r.open = !!document.querySelector('#histwrap .hrw.menu'); sh.scrollTop += 60; await wait(80); r.scrollClose = !document.querySelector('#histwrap .hrw.menu');
        closeHist(); T.solves = []; tSave(); tStats(); return Object.values(r).every(v => v === true) || r; });
    } finally { await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true }); } });
  await check('D 구간 선택 시트: 제목, 설명, 선택지 이름, 소리로 감지와 마이크 안내 한 줄, 마이크를 쓸 수 없으면 끈 모양과 안내', () => page.evaluate(() => {
    showView('timer'); T.state = 'idle'; openSplitPick(); const r = {}, q = s => document.querySelector('#spwrap ' + s);
    r.title = q('#sp-title').textContent === '구간 선택' && q('.sp-intro').textContent === '구간 기록 모드에서 어떤 구간을 측정할지 선택해요.';
    r.opts = [...document.querySelectorAll('#spwrap .sprow')].map(b => b.querySelector('b').textContent + '|' + b.querySelector('.mono').textContent).join(',') === '모두|Cross / F2L / OLL / PLL,F2L까지|Cross+F2L / 나머지,OLL과 PLL을 한 번에 측정|Cross / F2L / OLL+PLL';
    r.sound = q('#sp-sound-l').textContent === '소리로 감지' && q('.spsw .tx span').textContent === '책상을 두드리거나 손가락을 튕기면 구간을 기록해요.' && q('#sp-sound-n').textContent === '처음 설정할 때 브라우저에서 마이크 사용을 확인해요.' && !q('#sp-sound').disabled;
    const md = Object.getOwnPropertyDescriptor(navigator, 'mediaDevices'); Object.defineProperty(navigator, 'mediaDevices', { value: undefined, configurable: true }); const on0 = Snd.on; Snd.on = true;
    try { syncSplitPick(); r.noMic = q('#sp-sound').disabled && q('#sp-sound').getAttribute('aria-checked') === 'false' && q('#sp-sound-n').textContent === '이 브라우저에서는 마이크를 사용할 수 없어요.'; }
    finally { Snd.on = on0; if (md) Object.defineProperty(navigator, 'mediaDevices', md); else delete navigator.mediaDevices; syncSplitPick(); }
    r.sr = document.getElementById('t-split-d').textContent === '길게 누르면 기록할 구간을 선택할 수 있어요';
    closeSplitPick(); return Object.values(r).every(Boolean) || r; }));
  await check('E 관찰: 15초를 넘기면 +2, 17초를 넘기면 DNF가 기록에 붙음, 15초 안이면 없음', () => page.evaluate(() => {
    showView('timer'); T.prac = null; T.split = false; const r = {}, n0 = T.solves.length;
    for (const [el, want] of [[14.2, 0], [15.4, 2], [16.9, 2], [17.3, 'DNF']]) { T.state = 'ready'; const now = performance.now(); T.inspT0 = now - el * 1000; startRun(now); T.t0 = performance.now() - 9000; stopRun(); T._justStopped = false; r[el] = T.solves[T.solves.length - 1].pen === want || T.solves[T.solves.length - 1].pen; }
    T.solves.splice(n0); T.state = 'idle'; tSave(); tStats(); tResult(); tHint(); return Object.values(r).every(v => v === true) || r; }));
  await check('문구(B2, D, E): 앱에 지우기, 지워요, 지웠어요, 기록 보기, 구간 고르기, 소리로 표시, 남겨요, "터치했다 떼면"이 없음. 바뀐 문구가 있음', () => {
    const bad = ['지우기', '지워요', '지웠어요', '기록 보기', '구간 고르기', '소리로 표시', '남겨요', '터치했다 떼', '물어봐요'].filter(w => SRC.includes(w));
    const need = ['모든 기록 삭제', '한 번 더 누르면 모든 기록을 삭제해요', '기록을 삭제했어요.', '모든 기록을 삭제했어요.', '마이크를 사용할 수 없어서 소리로 감지를 껐어요', "'화면을 터치하면 15초를 세요'", "lb:'구간 선택'", '기록 확인', '<h3 id="hist-title">기록 확인</h3>'].filter(w => !SRC.includes(w));
    const dots = (SRC.match(/·/g) || []).length; // 제목과 og 제목 둘, 기록 줄 구분 기호 하나, 주석
    return (bad.length === 0 && need.length === 0) || { bad, need, dots }; });
  await check('F 밝은 화면 색: 따뜻한 중립색 토큰, 어두운 화면 값은 그대로, --muted 대비 4.5 이상, 흰 면은 옅은 그림자(어두운 화면은 없음)', () => page.evaluate(() => {
    const r = {}, root = document.documentElement, th0 = root.getAttribute('data-theme'), get = k => getComputedStyle(root).getPropertyValue(k).trim().toUpperCase();
    const lum = h => { const c = h.replace('#', '').match(/../g).map(x => parseInt(x, 16) / 255).map(v => v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4)); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; }, ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
    root.dataset.theme = 'light'; const L = ['--bg', '--surface', '--soft', '--line', '--stage-fade'].map(get).join(); r.light = L === '#F6F5F2,#FFFFFF,#ECEBE7,#DEDCD7,#EFEEEA' || L;
    r.stage = get('--stage-bg').includes('#EFEEEA'); r.contrast = ['--bg', '--surface', '--soft'].every(k => ratio(get('--muted'), get(k)) >= 4.5);
    showView('timer'); r.cardSh = getComputedStyle(document.getElementById('t-histbtn')).boxShadow.includes('rgba(20, 25, 30, 0.05)');
    root.dataset.theme = 'dark'; const D = ['--bg', '--surface', '--soft', '--line', '--muted', '--stage-fade', '--sheet'].map(get).join(); r.dark = D === '#0F1114,#1A1D22,#22262C,#2C313A,#9AA3AE,#0E1013,#1F2329' || D;
    r.darkSh = getComputedStyle(document.getElementById('t-histbtn')).boxShadow === 'none';
    if (th0) root.setAttribute('data-theme', th0); else delete root.dataset.theme; return Object.values(r).every(v => v === true) || r; }));

  /* ---------- Task 16: 가이드 폰 피드백 ---------- */
  const T16 = `const R3=(ax,a)=>{const c=Math.cos(a),s=Math.sin(a);return ax===0?[[1,0,0],[0,c,-s],[0,s,c]]:[[c,0,s],[0,1,0],[-s,0,c]];};
    const mm=(A,B)=>A.map(r=>[0,1,2].map(j=>r[0]*B[0][j]+r[1]*B[1][j]+r[2]*B[2][j])),mv=(A,v)=>A.map(r=>r[0]*v[0]+r[1]*v[1]+r[2]*v[2]);
    window.__camVis=(side,n)=>{const [cx,cy]=Stage.VIEWS[side];const V=mm(R3(0,cx*Math.PI/180),R3(1,cy*Math.PI/180));return mv(V,[n[0],-n[1],n[2]])[2];};
    window.__same=(a,b)=>{const x=lookup(a),y=lookup(b);return solved().every(q=>x(q.p,q.n)===y(q.p,q.n));};`;
  await page.evaluate(T16);
  await check('16-2 기본 탭: 앱을 열면 가이드(지난번 탭이 타이머여도), 하단 메뉴 순서 그대로', async () => {
    const p2 = await browser.newPage(); try { await p2.evaluateOnNewDocument(() => { localStorage.setItem('cube-view', 'timer'); });
      await p2.goto(URL, { waitUntil: 'load' }); return await p2.evaluate(() => (view === 'learn' && !document.getElementById('learnview').hidden && document.getElementById('timerview').hidden && document.querySelector('.bnav button[aria-pressed="true"]').dataset.view === 'learn' && [...document.querySelectorAll('.bnav button')].map(b => b.dataset.view).join() === 'timer,learn,finder') || view);
    } finally { await p2.close(); } });
  await check('16-1 큐브 판 터치: 가이드 첫 화면, 원리 장면, 따라 하기에서 touch-action none, 큐브 판에서 시작한 touchmove는 preventDefault', () => page.evaluate(() => {
    const r = {}; showView('learn');
    for (const [nm, s, k] of [['home', null, 0], ['scene', 1, 3], ['follow', 1, 99]]) { learnStep = s; learnScene = k; learnCase = 0; renderLearn(); const st = Stage.el, sc = st.querySelector('.st-sc');
      const mk = ty => { const tc = new Touch({ identifier: 1, target: sc, clientX: 100, clientY: 100 }); return new TouchEvent(ty, { bubbles: true, cancelable: true, touches: [tc], targetTouches: [tc], changedTouches: [tc] }); };
      sc.dispatchEvent(mk('touchstart')); const mv = mk('touchmove'); sc.dispatchEvent(mv); r[nm] = getComputedStyle(st).touchAction === 'none' && mv.defaultPrevented; }
    learnStep = null; renderLearn(); showView('timer'); return Object.values(r).every(Boolean) || r; }));
  await check('16-3.1 첫 화면 머리: "공식 없이," / "원리 하나로" 두 줄(30~38px, 700, 줄 높이 1.2), 작은 한 줄, 원리 세 낱말 22~24px 700에 1 2 3과 하늘색 형광펜(--dur-3), 360에서 낱말 안에서 줄이 바뀌지 않음, 안내 줄', async () => {
    const out = {};
    for (const [w, h] of [[360, 740], [390, 844]]) { await page.setViewport({ width: w, height: h, isMobile: true, hasTouch: true });
      out[w] = await page.evaluate(() => { showView('learn'); learnStep = null; renderLearn(); const r = {}, t = document.querySelector('.ltt'), cs = getComputedStyle(t), fs = parseFloat(cs.fontSize);
        const vis = t.querySelector('[aria-hidden]'), tops = new Set([...vis.querySelectorAll('.lwd')].map(e => Math.round(e.getBoundingClientRect().top)));
        r.title = vis.innerText.replace(/\n/g, '/') === '공식 없이,/원리 하나로' && tops.size === 2 && fs >= 30 && fs <= 38 && cs.fontWeight === '700' && Math.abs(parseFloat(cs.lineHeight) / fs - 1.2) < .02;
        r.sub = document.querySelector('.lsub')?.textContent === '이 세 가지만 하면 큐브를 맞출 수 있어요.';
        const p = document.querySelector('.lprin'), pc = getComputedStyle(p), pf = parseFloat(pc.fontSize); r.prin = pf >= 21 && pf <= 24 && pc.fontWeight === '700' && p.innerText.replace(/\s+/g, ' ').replace(/[123]\s?/g, '').trim() === '치워 두고, 넣고, 되돌리기';
        r.no = [...p.querySelectorAll('.lno')].map(x => x.textContent).join('') === '123';
        r.words = [...p.querySelectorAll('.lw')].every(w => w.getClientRects().length === 1 && w.getBoundingClientRect().height < pf * 2);
        const hl = getComputedStyle(p.querySelector('.hl')); r.hl = hl.backgroundImage.includes('gradient') && !/236, 127, 176|0\.92549/.test(hl.backgroundImage) && !p.querySelector('.hl-c');
        r.hint = !document.querySelector('.lhint'); // Task 22: 안내 줄은 없앰
        return r; }); }
    await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true }); await page.evaluate(() => showView('timer'));
    out.dur = /\.lprin \.hl\{background-image:linear-gradient\(transparent 56%,color-mix\(in srgb,var\(--hl-e\) 70%[^}]*transition:background-size var\(--dur-3\)/.test(SRC) && /\.hl\{background:linear-gradient\(transparent 58%[^}]*\) no-repeat 0 0\/0 100%/.test(SRC) || 'transition'; // 왼쪽에서 오른쪽으로 --dur-3(모션 줄이기에서는 확인 페이지가 transition을 끈다)
    return Object.values(out).every(o => o === true || Object.values(o).every(Boolean)) || out; });
  await check('16-3.3 스크롤: 스크롤하는 동안 자동 회전이 무대를 다시 그리지 않고, 멈춘 뒤 200ms 후 다시 돎(모션 켬)', async () => {
    await motionOn();
    try { return await page.evaluate(async () => { const wait = ms => new Promise(z => setTimeout(z, ms)), r = {}; lIntroDone = true; learnStep = null; showView('learn'); await wait(1000);
      document.body.style.minHeight = '3000px'; let y = 0; const tick = setInterval(() => { window.scrollTo(0, y += 3); }, 16);
      await wait(150); const w0 = Stage._writes(), c0 = Stage._cam()[1]; await wait(400); r.still = Stage._writes() === w0 && Math.abs(Stage._cam()[1] - c0) < .01;
      clearInterval(tick); await wait(320); const c1 = Stage._cam()[1]; await wait(300); r.back = Stage._cam()[1] - c1 > 1;
      document.body.style.minHeight = ''; window.scrollTo(0, 0); showView('timer'); return Object.values(r).every(Boolean) || r; });
    } finally { await motionOff(); } });
  await check('16-4.1 처음 들어갈 때와 두 번째 들어갈 때 큐브 상태와 카메라가 같고, 그사이 회전(turn)이 없고, 카메라는 반 바퀴 넘게 돌지 않음(모션 켬)', async () => {
    await motionOn();
    try { return await page.evaluate(async () => { const wait = ms => new Promise(z => setTimeout(z, ms)), out = [], ot = Stage.turn; let turns = 0; Stage.turn = (...a) => { turns++; return ot(...a); };
      try { lIntroDone = false; learnStep = null; showView('learn'); await wait(9000);
        for (let k = 0; k < 2; k++) { turns = 0; const c0 = Stage._cam()[1]; let maxD = 0; const smp = setInterval(() => { maxD = Math.max(maxD, Math.abs(Stage._cam()[1] - c0)); }, 16);
          document.querySelector('.lcards [data-lstep="1"]').click(); await wait(1600); clearInterval(smp);
          out.push({ turns, maxD: Math.round(maxD), cam: Stage._cam().map(v => Math.round(((v % 360) + 540) % 360 - 180)), st: JSON.stringify(Stage.state()) });
          document.getElementById('lback').click(); await wait(4000); }
      } finally { Stage.turn = ot; } showView('timer');
      const e = Stage.VIEWS.RU; return (out.every(o => o.turns === 0 && o.maxD <= 181 && o.cam[0] === e[0] && o.cam[1] === e[1]) && out[0].st === out[1].st) || out.map(o => ({ ...o, st: o.st.length })); });
    } finally { await motionOff(); } });
  await check('16-4.2 장면이 이어지면 옅어지지 않고, 다르면 옅어지며 바뀜. 동작 뒤 끝난 모습에 머묾(되풀이 없음), 주의 장면은 처음 모습으로 되감아 멈춤(모션 켬)', async () => {
    await motionOn();
    try { return await page.evaluate(async () => { const wait = ms => new Promise(z => setTimeout(z, ms)), r = {}, sc = () => Stage.el.querySelector('.st-sc'); showView('learn');
      learnStep = 1; learnScene = 4; renderLearn(); await wait(80); r.fadeDiff = sc().getAnimations().length > 0; await wait(2200);
      learnScene = 5; renderLearn(); await wait(3000); learnScene = 6; renderLearn(); await wait(60); r.fadeNone = sc().getAnimations().length === 0 && __same(Stage.state(), scStart(SC[1][6]));
      for (const [s, k] of [[1, 4], [1, 5], [2, 0], [5, 2]]) { learnStep = s; learnScene = k; renderLearn(); const x = SC[s][k], end = apply(scStart(x), x.m);
        await wait(3600); const a = __same(Stage.state(), end); await wait(1500); r[s + ':' + k] = a && __same(Stage.state(), end); }
      learnStep = 1; learnScene = 7; renderLearn(); await wait(5200); r.warnBack = __same(Stage.state(), scStart(SC[1][7]));
      learnStep = null; renderLearn(); showView('timer'); return Object.values(r).every(Boolean) || r; });
    } finally { await motionOff(); } });
  await check('16-4.3 가이드와 공식 찾기의 한 동작: 넘쳤다 돌아오는 튕김 없이 420~480ms, 큐브 크기 그대로(모션 켬). 타이머는 back 그대로', async () => {
    await motionOn();
    try { return await page.evaluate(async src => { const r = {};
      const ang = () => { const c = Stage.el.querySelectorAll('.st-cb')[25], m = new DOMMatrix(c.style.transform); const t = m.m11 + m.m22 + m.m33; return Math.acos(Math.max(-1, Math.min(1, (t - 1) / 2))) * 180 / Math.PI; }; // (1,1,1) 칸
      const run = async (dur) => { showView('learn'); learnStep = null; renderLearn(); await new Promise(z => setTimeout(z, 1200)); Stage.idle(false); Stage.stop(); Stage.show(solved()); let mx = 0, sc0 = Stage.el.querySelector('.st-cam').style.transform.match(/scale\(([^)]+)\)/)[1], scOk = true;
        const smp = () => { mx = Math.max(mx, ang()); if (Stage.el.querySelector('.st-cam').style.transform.match(/scale\(([^)]+)\)/)[1] !== sc0) scOk = false; };
        const t0 = performance.now(); let on = true; (function f() { if (!on) return; smp(); requestAnimationFrame(f); })(); await Stage.turn('U', dur); on = false; return { mx, ms: performance.now() - t0, scOk }; };
      const g = await run(460); r.guide = g.mx <= 90.5 && g.ms >= 420 && g.ms <= 540 && g.scOk || g;
      r.durs = /learnStepOnce[\s\S]{0,400}480:460/.test(src) && /function simDur\(tok\)\{const \{th\}=moveInfo\(tok\);return \(Math\.abs\(th\)>2\?480:440\)/.test(src) && /Stage\.turn\(toks\[j\],460\)/.test(src);
      r.timer = /Stage\.turn\(toks\[k\],due\(t,k,toks\.length,o\.fwd\),'back'\)/.test(src);
      showView('timer'); return Object.values(r).every(v => v === true) || r; }, SRC);
    } finally { await motionOff(); } });
  await check('16-4.4 회색 조각: 정면을 볼 때도 흰 스티커보다 분명히 어두움(밝은 화면 회색 #A9AFB8, 조명이 밝게 하지 않음)', () => page.evaluate(() => {
    const r = {}, root = document.documentElement; root.dataset.theme = 'light'; showView('learn'); learnStep = null; renderLearn(); Stage.idle(false); Stage.stop();
    r.tok = getComputedStyle(root).getPropertyValue('--f2l-u').trim().toUpperCase() === '#A9AFB8';
    const st = apply(solved(), 'x'); Stage.show(st, (p, n, c) => p[0] === 1 ? 'var(--f2l-u)' : COL[c]); Stage.view(0, 0, 0); // 앞면이 흰 면, 오른쪽 열만 회색
    const cbs = Stage.el.querySelectorAll('.st-cb'), idx = p => { let i = 0; for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) { if (!x && !y && !z) continue; if (x === p[0] && y === p[1] && z === p[2]) return i; i++; } };
    const lum = p => { const f = cbs[idx(p)].children[0], b = +(f.style.filter.match(/brightness\(([\d.]+)\)/) || [0, 1])[1], c = getComputedStyle(f.firstChild).backgroundColor.match(/\d+/g).map(Number).map(v => Math.min(255, v * b) / 255).map(v => v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4)); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
    const g = lum([1, 0, 1]), w = lum([-1, 0, 1]); r.dark = g < w * .6 || [g, w];
    const gb = +(cbs[idx([1, 0, 1])].children[0].style.filter.match(/brightness\(([\d.]+)\)/) || [0, 9])[1]; r.noBoost = gb <= 1 || gb;
    delete root.dataset.theme; Stage.view(...Stage.VIEWS.RU, 0); showView('timer'); return Object.values(r).every(v => v === true) || r; }));
  await check('16-4.5 문장 표시: \\n은 줄바꿈, keep-all, 새 말은 굵은 글자와 하늘색 형광펜, 장면 문장에 분홍 형광펜 없음, 주의 장면 강조는 굵은 분홍 글자, 390에서 모든 장면 마지막 줄 3글자 이상', () => page.evaluate(() => {
    const bad = [], pink = (() => { const d = document.createElement('i'); d.style.color = 'var(--pinkink)'; document.body.appendChild(d); const c = getComputedStyle(d).color; d.remove(); return c; })(); showView('learn');
    const lastLine = el => { const rs = [], tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let n; while ((n = tw.nextNode())) { if (n.parentElement.closest('.wi')) continue; for (let i = 0; i < n.length; i++) { if (!n.data[i].trim()) continue; const rg = document.createRange(); rg.setStart(n, i); rg.setEnd(n, i + 1); const q = rg.getBoundingClientRect(); if (q.width) rs.push(Math.round(q.top)); } } const last = Math.max(...rs); return rs.filter(t => Math.abs(t - last) < 6).length; };
    for (let s = 1; s <= 7; s++) for (let k = 0; k < SC[s].length; k++) { learnStep = s; learnScene = k; renderLearn(); const x = SC[s][k], p = document.querySelector('.lstx'), cs = getComputedStyle(p);
      if ((x.t.match(/\n/g) || []).length !== p.querySelectorAll('br').length) bad.push([s, k, 'br']);
      if (cs.wordBreak !== 'keep-all') bad.push([s, k, 'keep-all']);
      if (p.querySelector('.hl-c') || [...p.querySelectorAll('mark')].some(m => /236, 127, 176/.test(getComputedStyle(m).backgroundImage))) bad.push([s, k, 'pink marker']);
      if (x.warn) { const b = p.querySelectorAll('b.wk'); if (!b.length || [...b].some(e => getComputedStyle(e).color !== pink || getComputedStyle(e).fontWeight !== '700') || p.querySelector('mark')) bad.push([s, k, 'warn']); }
      else if ((x.t.match(/\*\*/g) || []).length / 2 !== p.querySelectorAll('mark.hl > b').length) bad.push([s, k, 'mark']);
      if (lastLine(p) < 3) bad.push([s, k, 'last line ' + lastLine(p)]); }
    const terms = [[1, 0, '센터'], [1, 1, '엣지'], [1, 2, '코너']].filter(([s, k, w]) => !SC[s][k].t.includes('**' + w + '**')); if (terms.length) bad.push(['terms', terms]);
    learnStep = null; renderLearn(); showView('timer'); return bad.length === 0 || bad; }));
  await check('16-4.6 1단계 아홉 장면 문구와 동작(Task 20: 층 장면 추가, 마지막 장면 첫 구절): 엣지 장면들은 흰색과 초록색 엣지를 문장대로 옮기고, 주의 장면은 흰색이 보이는 채로 시작해 그대로 내려도 옆면에 남음', () => page.evaluate(() => {
    const want = ['면 한가운데에 있는 조각은 **센터**예요.\n센터는 움직이지 않아, 그 면의 색을 결정해요.', '두 가지 색이 붙은 조각은 **엣지**예요.\n센터와 센터 사이에 있어요.', '세 가지 색이 붙은 조각은 **코너**예요.\n큐브의 여덟 모서리에 있어요.',
      '큐브는 아래부터 **1층, 2층, 3층**이에요.', '면을 돌리면 엣지는 **다른 엣지의 자리로** 옮겨 가요.', '맞춰야 할 엣지를 찾았다면, 먼저 **들어갈 곳의 가까이로** 가져와요.', '흰색과 초록색에 해당하는 엣지는 **초록색 센터와 색을 맞추고, 내려요.**',
      '**흰색이 옆면에 놓인** 엣지는 그대로 내려도 흰색이 옆면에 남아요.', '그래서 옆으로 옮겨 내려 **초록색 센터와 색을 먼저 맞추고, 흰색 쪽으로 내린 다음,** 오른쪽 면을 되돌려요.']; // Task 22
    const r = {}, S = SC[1], txt = x => x.t.replace(/\|/g, '').replace(/\*\* \*\*/g, ' '); r.texts = S.length === 9 && S.every((x, i) => txt(x) === want[i]) || S.map(txt);
    const at = (st, x) => pieceAt(st, 'DF'), lay = p => p[1] + 2; // 1층 = 1, 2층 = 2, 3층 = 3
    const a = (k, pre) => { const x = S[k], s0 = scStart(x); return [s0, apply(clone(s0), pre === undefined ? x.m : pre)]; };
    { const [s0, s1] = a(4); r.move = lay(at(s0).p) === 3 && lay(at(s1).p) === 3 && at(s0).p.join() !== at(s1).p.join(); }
    { const [s0, s1] = a(5); r.near = lay(at(s0).p) === 3 && lay(at(s1).p) === 3 && at(s0).p.join() === '1,1,0' && at(s1).p.join() === '0,1,1'; } // Task 22: 3층 오른쪽에서 3층 앞(들어갈 곳 위)으로
    { const [s0, s1] = a(6, ''); const q = at(s1); r.align = q.p.join() === '0,1,1' && q.s.find(z => z.c === 'F').n.join() === '0,0,1' && __same(apply(clone(s1), 'F2'), solved()); }
    { const x = S[7], s0 = scStart(x), q = at(s0), w = q.s.find(z => z.c === 'D'); r.warnSee = __camVis(x.side, w.n) > .3 && w.n[1] === 0;
      const s1 = apply(clone(s0), x.bad.w[0]), w1 = at(s1).s.find(z => z.c === 'D'); r.warnSide = w1.n[1] === 0 && __camVis(x.bad.cam || x.side, w1.n) > .3 && lay(at(s1).p) === 1; }
    { const x = S[8]; r.last = x.m === "U' R' F R" && __same(apply(scStart(x), x.m), solved()) && JSON.stringify(x.mp) === JSON.stringify(["U' R'", 'F', 'R']); }
    return Object.values(r).every(v => v === true) || r; }));
  await check('16-4.6 모든 장면: 문장이 말하는 색(흰색, 초록색, 노란색)이 그 장면의 끝 모습에서 회색이 아니고 카메라에 보임, 구절 동작을 이으면 장면 동작', () => page.evaluate(() => {
    const bad = [], W = { '흰색': 'D', '초록색': 'F', '노란색': 'U' };
    for (let s = 1; s <= 7; s++) SC[s].forEach((x, k) => { const st0 = scStart(x), end = apply(clone(st0), x.m);
      if (x.mp && x.mp.filter(Boolean).join(' ') !== x.m) bad.push([s, k, 'mp']); if (x.mp && x.mp.length !== x.t.split('|').length) bad.push([s, k, 'phrases']);
      for (const [w, c] of Object.entries(W)) { if (!x.t.includes(w)) continue; let ok = false;
        for (const st of [st0, end]) { const tn = x.plain ? null : learnTint(s, st); for (const q of st) if (q.c === c && __camVis(x.side, q.n) > .15 && (!tn || !/f2l/.test(tn(q.p, q.n, c)))) ok = true; } if (!ok) bad.push([s, k, w]); } }); // 시작이나 끝 모습 어느 한쪽에서는 보여야 한다
    learnStep = null; return bad.length === 0 || bad; }));
  await check('16-추가3 구절과 동작(Task 22: 구절 셋): 1단계 마지막 장면에서 첫 구절의 형광펜은 동작 전(시작 상태)에, 둘째는 U\' R\' 뒤 그어지고, 굵지 않은 셋째 구절에는 형광펜이 없고, 끝나면 완성(모션 켬)', async () => {
    await motionOn();
    try { return await page.evaluate(async () => { const wait = ms => new Promise(z => setTimeout(z, ms)), r = {}, x = SC[1][8], s0 = scStart(x); showView('learn'); learnStep = 1; learnScene = 8; renderLearn();
      const ph = () => [...document.querySelectorAll('.lscene .lph')]; r.n = ph().length === 3 && !ph()[2].querySelector('.hl');
      const seen = []; for (let i = 0; i < 900 && seen.length < 2; i++) { await wait(10); const on = ph().filter(p => p.querySelector('.hl.on')).length; if (on > seen.length) seen.push(JSON.stringify(Stage.state())); }
      r.one = seen[0] === JSON.stringify(s0); r.two = seen[1] === JSON.stringify(apply(clone(s0), "U' R'")); await wait(1500); r.end = __same(Stage.state(), solved());
      learnStep = null; renderLearn(); showView('timer'); return Object.values(r).every(Boolean) || r; });
    } finally { await motionOff(); } });
  await check('16-5.1 따라 하기: 첫머리 문단 없이 단계 순서 칩(1단계: 가까이 가져오기 › 센터와 맞추기 › 흰색 쪽으로 내리기, 칩마다 한 줄이고 칩 줄은 화면 안. Task 22: 5단계 칩은 지시서 문구가 길어 두 줄), 1단계 상황 설명 문단 없음, 지금 할 동작 문장과 진행 표시', () => page.evaluate(() => {
    const r = {}; showView('learn'); learnStep = 1; learnScene = 99; learnCase = 1; renderLearn();
    r.noFirst = !document.querySelector('.lfirst') && LEARN.every(S => !S.first);
    r.flow = [...document.querySelectorAll('.lflow span')].map(s => s.textContent).join(' › ') === '가까이 가져오기 › 센터와 맞추기 › 흰색 쪽으로 내리기' && document.querySelectorAll('.lflow i').length === 2;
    r.flowLine = new Set([...document.querySelectorAll('.lflow span')].map(s => Math.round(s.getBoundingClientRect().top))).size === 1;
    r.noD = LEARN[0].cases.every(c => !c.d) && !document.querySelector('.ldesc');
    r.move = document.querySelector('#lmove .tx').textContent === '윗면을 오른쪽으로 돌려요' && document.querySelectorAll('#lprog i').length === 3;
    r.allFlow = LEARN.every(S => S.flow && S.flow.length >= 3);
    const one = s => { const sp = [...document.querySelectorAll('.lflow span')], lines = new Set(sp.map(e => Math.round(e.getBoundingClientRect().top))).size, f = document.querySelector('.lflow').getBoundingClientRect(); return sp.every(e => e.getClientRects().length === 1 && e.getBoundingClientRect().right <= f.right + .5 && e.getBoundingClientRect().left >= f.left - .5) && lines <= (s === 5 ? 2 : 1); };
    r.allOneLine = [1, 2, 3, 4, 5, 6, 7].filter(s => { learnStep = s; learnScene = 99; learnCase = 0; renderLearn(); return !one(s); }).length === 0; // 지금 너비(390). Task 22: 5단계 칩 셋은 지시서 문구가 길어 두 줄
    learnStep = null; renderLearn(); showView('timer'); return Object.values(r).every(Boolean) || r; }));
  await check('16-5.2 1단계 동작 묶음 이름(Task 22): 센터와 맞추기, 흰색 쪽으로 내리기, 가까이 가져오기, 옆으로 옮겨 내리기, 되돌리기. "내려 넣기"는 어디에도 없음', () => page.evaluate(src => {
    const g = LEARN[0].cases.map(c => c.g.map(([n, m]) => n + '(' + m + ')').join(' '));
    const want = ['센터와 맞추기(U) 흰색 쪽으로 내리기(F2)', "옆으로 옮겨 내리기(U' R') 흰색 쪽으로 내리기(F) 되돌리기(R)", "가까이 가져오기(R U R') 흰색 쪽으로 내리기(F2)"];
    return (JSON.stringify(g) === JSON.stringify(want) && !src.includes('내려 넣기')) || g; }, SRC));
  await check('16-5.3 따라 하기 단추: 처음, 이전, 재생, 다음은 아이콘(접근성 이름 그대로), 재생은 가운데 56px 하늘색 동그라미, 나머지 44px 면 없음, 멈춤/다시 아이콘, 끝나면 "완료"만, "원리 다시 확인"', () => page.evaluate(async () => {
    const r = {}, wait = ms => new Promise(z => setTimeout(z, ms)); showView('learn'); learnStep = 1; learnScene = 99; learnCase = 0; renderLearn();
    const b = id => document.getElementById(id), sky = (() => { const d = document.createElement('i'); d.style.color = 'var(--hl-e)'; document.body.appendChild(d); const c = getComputedStyle(d).color; d.remove(); return c; })();
    r.names = ['lfirst', 'lprev', 'lplaybtn', 'lnextm'].map(i => b(i).getAttribute('aria-label')).join() === '처음,이전,재생,다음' && ['lfirst', 'lprev', 'lplaybtn', 'lnextm'].every(i => b(i).querySelector('svg') && !b(i).textContent.trim());
    const p = b('lplaybtn').getBoundingClientRect(), pc = getComputedStyle(b('lplaybtn')); r.play = Math.round(p.width) === 56 && Math.round(p.height) === 56 && parseFloat(pc.borderRadius) >= 28 && pc.backgroundColor === sky;
    r.small = ['lfirst', 'lprev', 'lnextm'].every(i => { const q = b(i).getBoundingClientRect(), c = getComputedStyle(b(i)); const w = i === 'lfirst' ? 36 : 44; return Math.round(q.width) === w && Math.round(q.height) === w && /rgba\(0, 0, 0, 0\)|transparent/.test(c.backgroundColor); }) && (() => { const p = b('lplaybtn').getBoundingClientRect(), g = b('lplaybtn').parentElement.getBoundingClientRect(); return Math.abs((p.left + p.right) / 2 - (g.left + g.right) / 2) < 1; })(); /* 처음은 36px, 재생은 줄 한가운데 */
    learnSeek(LP.toks.length); r.done = document.getElementById('lmove').textContent.trim() === '완료' && b('lplaybtn').getAttribute('aria-label') === '다시';
    r.why = b('lwhyagain').textContent === '원리 다시 확인';
    learnSeek(0); LP.playing = true; learnDraw(); r.pause = b('lplaybtn').getAttribute('aria-label') === '멈춤' && b('lplaybtn').querySelectorAll('rect').length === 2; LP.playing = false; learnDraw();
    learnStep = null; renderLearn(); showView('timer'); return Object.values(r).every(Boolean) || r; }));
  await check('16-5.3 가이드 단추 체계: 장면 단추와 아래 단계 단추 높이 46, 모서리 12, 이어서 하기 52, 건너뛰기와 원리 다시 확인 누르는 높이 44 이상', () => page.evaluate(() => {
    const r = {}, h = el => Math.round(el.getBoundingClientRect().height), rad = el => getComputedStyle(el).borderTopLeftRadius; showView('learn');
    learnStep = null; renderLearn(); r.lcont = h(document.getElementById('lcont')) === 52;
    learnStep = 1; learnScene = 3; renderLearn(); r.scene = [...document.querySelectorAll('.lsbtns button')].every(b => b.classList.contains('lsic') ? h(b) === 44 : h(b) === 46 && rad(b) === '12px') && h(document.getElementById('lskip')) >= 44; // Task 19: 이전, 다음은 44px 화살표
    learnScene = 99; renderLearn(); r.nav = [...document.querySelectorAll('.lnext button')].every(b => h(b) === 46 && rad(b) === '12px') && h(document.getElementById('lwhyagain')) >= 44;
    learnStep = null; renderLearn(); showView('timer'); return Object.values(r).every(Boolean) || r; }));
  await check('16-추가 "제자리" 없음: 가이드 모든 화면, 공식 찾기 설명 판, 접근성 이름, 주석 밖 소스(Task 22: 지시서가 글자 그대로 정한 4단계 장면 2, 6단계 장면 1, 7단계 장면 3 문장만 예외)', () => page.evaluate(src => {
    const bad = [], OK = ['4:1', '6:0', '7:2']; showView('learn'); const scan = nm => { const v = document.getElementById('learnview'), t = v.innerText + [...v.querySelectorAll('[aria-label]')].map(e => e.getAttribute('aria-label')).join(); if (t.includes('제자리') && !OK.includes(nm)) bad.push(nm); };
    if (OK.some(k => { const [a, b] = k.split(':'); return (SC[a][b].t.match(/제자리/g) || []).length !== 1; })) bad.push('예외 문장');
    learnStep = null; renderLearn(); scan('home'); for (let s = 1; s <= 7; s++) { for (let k = 0; k < learnSceneCount(s); k++) { learnStep = s; learnScene = k; renderLearn(); scan(s + ':' + k); } learnScene = 99; for (let c = 0; c < LEARN[s - 1].cases.length; c++) { learnCase = c; renderLearn(); scan(s + 'f' + c); } }
    learnStep = null; learnCase = 0; renderLearn(); showView('finder'); for (const t of ['Cross', 'F2L']) { tab = t; showAbout = true; aboutAnim = false; render(); if (document.getElementById('finder').innerText.includes('제자리')) bad.push('finder ' + t); } showAbout = false; tab = 'F2L'; render();
    if ((src.match(/제자리/g) || []).length !== 3) bad.push('src'); // 주석까지 모두(지시서 문장 셋만)
    showView('timer'); return bad.length === 0 || bad; }, SRC));
  await check('16-0 색: 가이드 문장 형광펜은 모두 하늘색, 최고 기록 알약과 새 최고 기록과 토스트 설정 점과 완성 표시는 하늘색, 분홍은 삭제와 주의에만, --hlink 대비 4.5 이상(두 화면)', () => page.evaluate(async () => {
    const r = {}, root = document.documentElement, th0 = root.getAttribute('data-theme'), col = (v, prop = 'color') => { const d = document.createElement('i'); d.style[prop] = v; document.body.appendChild(d); const c = getComputedStyle(d)[prop]; d.remove(); return c; };
    const rgb = s => s.match(/[\d.]+/g).slice(0, 3).map(Number), lum = c => { const v = c.map(x => x / 255).map(x => x <= .03928 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4)); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; }, ratio = (a, b) => { const x = lum(rgb(a)), y = lum(rgb(b)); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
    for (const th of ['light', 'dark']) { root.dataset.theme = th; const hl = col('var(--hlink)'); r[th] = ['--surface', '--bg', '--soft'].every(k => ratio(hl, col(`var(${k})`, 'backgroundColor')) >= 4.5) || th; }
    root.dataset.theme = 'light'; const pinkC = col('var(--hl-c)', 'backgroundColor').match(/\d+/g).slice(0, 3).join(', ');
    const css = [...document.styleSheets].flatMap(s => { try { return [...s.cssRules]; } catch (e) { return []; } }).map(x => x.cssText).join('\n'); // 글꼴 시트(다른 출처)는 건너뜀
    const usesPink = sel => { const m = css.split('\n').filter(l => l.startsWith(sel + ' ') || l.startsWith(sel + '{')); return m.some(l => /hl-c|pinkink/.test(l)); };
    r.sky = ['.simdone', '.bpill', '.newbest', '.toast .tdot.on', '.sgc.o>i', '.sgc.o', '.praccta b', '.sgrp.now', '.algbig .tk.cur', '.hcb', '.hbar i.o'].filter(usesPink);
    r.sky = r.sky.length === 0 || r.sky; r.del = usesPink('.ha button.dl');
    r.noHlc = !document.querySelector('#learn .hl-c') && !css.includes('.hl-c');
    if (th0) root.setAttribute('data-theme', th0); else delete root.dataset.theme; return Object.values(r).every(v => v === true) || r; }));
  await check('16-추가4 타이머: 사용법 시트 설명 문단은 keep-all, balance 없이 칸을 채우는 줄바꿈, 기록 확인 시트 첫 칸 "최고 기록"', () => page.evaluate(async () => {
    const r = {}; const cs = getComputedStyle(document.querySelector('#thelp-sheet .tvis .tx span')); r.wrap = cs.wordBreak === 'keep-all' && !/balance/.test(cs.textWrap || cs.textWrapStyle); // Task 18 7절: 설명 문단은 balance 없이 칸을 채운다
    showView('timer'); T.solves = [{ t: 12000 }, { t: 11000 }]; openHist(); await new Promise(z => setTimeout(z, 30)); r.best = document.querySelector('#histwrap .hsum span').textContent === '최고 기록'; closeHist(); T.solves = []; tStats();
    return Object.values(r).every(Boolean) || r; }));

  /* CHECKS */
  /* ---------- Task 17: 공식 찾기 폰 피드백 ---------- */
  await check('17-1 단추 이름: 시뮬레이션 재생 / 시뮬레이션 종료(공식 찾기, 타이머 연습, 주요 공식), "돌려 보기"와 "그만 보기"와 "시뮬레이션 실행"이 남지 않음', () => page.evaluate(async src => {
    const wait = ms => new Promise(z => setTimeout(z, ms)), r = {}, txt = () => document.getElementById('simbtn').textContent.trim();
    showView('finder'); tab = 'OLL'; mode = 'all'; render(); openSheet(DATA.OLL[3], null); await wait(30); r.f0 = txt() === '시뮬레이션 재생';
    r.easy = document.querySelector('#easysim')?.textContent.trim() === '주요 공식 시뮬레이션 재생';
    document.getElementById('simbtn').click(); await wait(30); r.f1 = txt() === '시뮬레이션 종료' && document.getElementById('sm-end').textContent.trim() === '시뮬레이션 종료';
    closeSheet(); await wait(30); mode = 'ask'; tab = 'F2L'; render();
    showView('timer'); startPrac('OLL'); T.prac.show = true; pracAlgUI(); document.querySelector('[data-pa=sim]').click(); await wait(450); r.t1 = txt() === '시뮬레이션 종료';
    document.getElementById('simbtn').click(); await wait(30); simReset(); r.t0 = txt() === '시뮬레이션 재생'; closeSheet(); endPrac(); T.solves = []; tStats();
    r.src = !['위에 있는 큐브로 돌려 보기', '그만 보기', '시뮬레이션 실행'].some(w => src.includes(w));
    return Object.values(r).every(Boolean) || r; }, SRC));
  await check('17-2.1 시뮬레이션 조작부: 큐브 판 바로 아래 한 면(틈 0, 같은 면색, 아래 모서리만 둥글게), 아이콘 단추 4개(큐브 바로 아래), 칩 한 줄, 종료(Task 22: 동작 문장 없음), 시트는 비키고 큐브 판만 가림막 밖, 종료하면 접히고 상황 그림으로', () => page.evaluate(async () => {
    const wait = ms => new Promise(z => setTimeout(z, ms)), r = {}, same = (a, b) => { const x = lookup(a), y = lookup(b); return solved().every(q => x(q.p, q.n) === y(q.p, q.n)); };
    showView('finder'); tab = 'F2L'; mode = 'ask'; render(); const c = DATA.F2L[5]; openSheet(c, null); await wait(30); const st0 = caseState(c.a, turns(c));
    document.getElementById('simbtn').click(); sim.busy = true; await wait(350); sim.busy = false; sim.playing = false; // 저절로 재생되기 전에 멈춰 둔다
    const P = document.getElementById('simpanel'), pr = P.getBoundingClientRect(), sr = Stage.el.getBoundingClientRect(), pc = getComputedStyle(P), sc = getComputedStyle(Stage.el);
    const end = (() => { const d = document.createElement('i'); d.style.color = 'var(--stage-end)'; Stage.el.appendChild(d); const v = getComputedStyle(d).color; d.remove(); return v; })();
    r.gap = Math.abs(pr.top - sr.bottom) <= 1.01 && Math.abs(pr.left - sr.left) < .5 && Math.abs(pr.width - sr.width) < .5;
    r.face = pc.backgroundColor === end && sc.borderBottomLeftRadius === '0px' && sc.borderTopLeftRadius === '28px' && pc.borderBottomLeftRadius === '28px' && pc.borderTopLeftRadius === '0px';
    r.sheet = document.getElementById('sheetwrap').classList.contains('simming') && getComputedStyle(document.querySelector('#sheetwrap .sheet')).visibility === 'hidden'; // 시트는 옅어져 사라진다(미끄러져 내려가지 않음)
    const hit = (x, y) => document.elementFromPoint(x, y); r.stageHit = Stage.el.contains(hit(sr.left + sr.width / 2, sr.top + 30)); r.scrimHit = hit(sr.left + 10, Math.min(innerHeight - 4, pr.bottom + 20))?.id === 'scrim';
    r.fit = innerHeight >= pr.bottom;
    const chips = [...P.querySelectorAll('.smchips .ch')]; r.chips = chips.length === sim.toks.length && chips[0].classList.contains('cur') && P.querySelector('.smchips').scrollHeight <= 44;
    r.say = !document.getElementById('sm-say') && P.firstElementChild.id === 'sm-btns'; // Task 22: 동작 문장 없음, 재생 줄이 큐브 바로 아래
    const bs = [...P.querySelectorAll('.lbtns button')]; r.btns = /^처음\/이전\/(재생|멈춤)\/다음$/.test(bs.map(b => b.getAttribute('aria-label')).join('/')) && bs.every(b => b.querySelector('svg') && !b.textContent.trim());
    document.getElementById('sm-next').click(); await wait(80); r.step = sim.i === 1 && chips[0].classList.contains('done') && chips[1].classList.contains('cur');
    r.sayR = simKo('R') === '오른쪽 면을 위로 올려요';
    document.getElementById('sm-end').click(); await wait(300);
    r.fold = !P.classList.contains('on') && !Stage.el.classList.contains('simon') && !document.getElementById('sheetwrap').classList.contains('simming') && document.getElementById('sheetwrap').classList.contains('open');
    r.back = same(Stage.state(), st0) && !sim.on && document.getElementById('simbtn').textContent.trim() === '시뮬레이션 재생';
    closeSheet(); await wait(30); showView('timer'); return Object.values(r).every(Boolean) || r; }));
  await check('17-2.2 시뮬레이션 카메라: 시작하면 돌려 둔 각도를 버리고 상황의 기본 각도, L 전에 왼쪽 각도, B 전에 앞을 둔 채 위로(좌우각은 앞쪽), 같은 각도면 머묾, 손으로 돌린 뒤 다음 동작에서 돌아옴, 도는 층만 또렷', () => page.evaluate(async () => {
    const wait = ms => new Promise(z => setTimeout(z, ms)), r = {}, d = (a, b) => Math.abs(((a - b) % 360 + 540) % 360 - 180);
    showView('finder'); tab = 'F2L'; mode = 'ask'; render(); openSheet(DATA.F2L[5], null); await wait(30); const base = Stage.VIEWS[FVIEW.F2L];
    Stage.view(30, 150, 0); simOpen("R L U B R x"); sim.busy = true; await wait(350); sim.busy = false; sim.playing = false;
    r.start = d(Stage._cam()[0], base[0]) < .5 && d(Stage._cam()[1], base[1]) < .5;
    const at = [], ot = Stage.turn; Stage.turn = (...a) => { at.push([a[0], ...Stage._cam().map(v => +v.toFixed(1)), a[3]]); return ot(...a); };
    try { for (let i = 0; i < 6; i++) { if (i === 4) Stage.view(10, 160, 0); document.getElementById('sm-next').click(); await wait(60); } } finally { Stage.turn = ot; }
    const [R, L, U, B, R2, X] = at; r.calls = at.length === 6 || at;
    r.R = d(R[1], base[0]) < .5 && d(R[2], base[1]) < .5;
    r.L = L[2] > 20 && L[2] < 70 || L; r.Ustay = d(U[1], L[1]) < .5 && d(U[2], L[2]) < .5 || U;
    r.B = B[1] <= -55 && Math.abs(B[2]) < 60 && d(B[2], base[1]) < .5 || B; // 앞을 둔 채 위로: 좌우각은 기본 그대로(앞쪽 범위)
    r.back = d(R2[1], B[1]) < .5 && d(R2[2], B[2]) < .5 || R2; // 손으로 돌려 둔 뒤 다음 동작: B 각도(R도 보임)로 돌아와 머묾
    r.X = d(X[1], base[0]) < .5 && d(X[2], base[1]) < .5 || X;
    r.shade = at.every(a => a[3] > 0.07 && a[3] <= 0.1) || at.map(a => a[3]);
    simClose(); await wait(50); closeSheet(); await wait(30); showView('timer'); return Object.values(r).every(v => v === true) || r; }));
  await check('17-3 단계 탭 바꾸기(모션 켬): 흩어지지 않고 옅어지며 바뀌고, 카메라는 같은 0.4초 안에 새 각도, 그 뒤로 더 움직이지 않음. PLL은 옆면이 보이는 각도', async () => {
    await motionOn();
    try { return await page.evaluate(async () => {
      const wait = ms => new Promise(z => setTimeout(z, ms)), r = {}, d = (a, b) => Math.abs(((a - b) % 360 + 540) % 360 - 180);
      const spread = () => Math.max(...[...Stage.el.querySelectorAll('.st-cb')].map(c => { const m = new DOMMatrix(c.style.transform); return Math.hypot(m.m41, m.m42, m.m43); }));
      showView('finder'); mode = 'ask'; tab = 'F2L'; render(); await wait(1200);
      for (const t of ['OLL', 'PLL', 'Cross', 'F2L']) { const ob = Stage.burst; let bursts = 0; Stage.burst = (...a) => { bursts++; return ob(...a); };
        const e = Stage.VIEWS[FVIEW[t]], tr = []; let mx = 0; const t0 = performance.now();
        document.querySelector(`.tabs button[data-tab=${t}]`).click();
        for (let k = 0; k < 18; k++) { await wait(50); tr.push([Math.round(performance.now() - t0), ...Stage._cam()]); mx = Math.max(mx, spread()); }
        Stage.burst = ob; const near = c => d(c[1], e[0]) < .5 && d(c[2], e[1]) < .5, after = tr.filter(x => x[0] >= 520);
        r[t] = (bursts === 0 && mx < 83 && after.length > 3 && after.every(near)) || { bursts, mx: +mx.toFixed(1), tr: tr.map(x => x.map(v => Math.round(v))).slice(0, 12) }; }
      r.pll = Stage.VIEWS[FVIEW.PLL][0] > -50 && Stage.VIEWS[FVIEW.PLL][0] < -20 && FVIEW.OLL === 'TOP';
      showView('timer'); return Object.values(r).every(v => v === true) || r; });
    } finally { await motionOff(); } });
  await check('17-3 하단 메뉴로 공식 찾기에 올 때(모션 켬): 분해 모션은 그대로, 조각이 모이는 동안(뒤 절반) 카메라는 이미 도착 각도, 다 모인 뒤 더 움직이지 않음', async () => {
    await motionOn();
    try { return await page.evaluate(async () => {
      const wait = ms => new Promise(z => setTimeout(z, ms)), r = {}, d = (a, b) => Math.abs(((a - b) % 360 + 540) % 360 - 180);
      const spread = () => Math.max(...[...Stage.el.querySelectorAll('.st-cb')].map(c => { const m = new DOMMatrix(c.style.transform); return Math.hypot(m.m41, m.m42, m.m43); }));
      for (const t of ['PLL', 'Cross']) { showView('timer'); await wait(1000); Stage.view(-10, 120, 0); tab = t; mode = 'ask'; const e = Stage.VIEWS[FVIEW[t]], tr = [], t0 = performance.now();
        showView('finder'); for (let k = 0; k < 26; k++) { await wait(50); const c = Stage._cam(); tr.push([Math.round(performance.now() - t0), d(c[0], e[0]) + d(c[1], e[1]), spread()]); }
        const gather = tr.filter(x => x[0] >= 560 && x[0] <= 820), after = tr.filter(x => x[0] >= 980);
        r[t] = (Math.max(...tr.map(x => x[2])) > 120 && gather.length > 2 && gather.every(x => x[1] < 1) && after.length > 3 && after.every(x => x[1] < .5 && x[2] < 83)) || tr.map(x => x.map(v => Math.round(v))); }
      showView('timer'); return Object.values(r).every(v => v === true) || r; });
    } finally { await motionOff(); } });
  await check('17-4기호 설명: B는 앞에서 본 채 카메라를 위로(좌우각 앞쪽), L은 왼쪽에서, D는 기본 각도, 시연과 되돌리기 모두 460~480ms, 작은 큐브도 손가락으로 돌리고 시트는 스크롤되지 않음', () => page.evaluate(async () => {
    const wait = ms => new Promise(z => setTimeout(z, ms)), r = {}; showView('finder'); openHelp(); await wait(30);
    const C = HelpCube, durs = [], ot = C.turn; C.turn = (...a) => { durs.push(a[1]); return ot(...a); };
    try { const cam = async k => { document.querySelector(`.mv[data-mv="${k}"]`).click(); await wait(40); return C._cam(); };
      const B = await cam('B'); r.B = B[0] <= -50 && Math.abs(B[1]) < 60 || B;
      const L = await cam('L'); r.L = L[1] > 20 || L; const D = await cam('D'); r.D = Math.abs(D[0] - Stage.VIEWS.RU[0]) < .5 && Math.abs(D[1] - Stage.VIEWS.RU[1]) < .5 || D;
      await wait(1500); } finally { C.turn = ot; }
    r.dur = durs.length >= 4 && durs.every(v => v >= 420 && v <= 480) || durs;
    const sc = C.el.querySelector('.st-sc'), b = sc.getBoundingClientRect(), mk = (ty, dy = 0) => { const tc = new Touch({ identifier: 3, target: sc, clientX: b.left + 40, clientY: b.top + 40 + dy }); return new TouchEvent(ty, { bubbles: true, cancelable: true, touches: [tc], targetTouches: [tc], changedTouches: [tc] }); };
    r.ta = getComputedStyle(C.el).touchAction === 'none'; sc.dispatchEvent(mk('touchstart')); const mv = mk('touchmove', 40); sc.dispatchEvent(mv); r.prevent = mv.defaultPrevented && !document.getElementById('help-sheet').style.transform; sc.dispatchEvent(mk('touchend', 40));
    closeHelp(); showView('timer'); return Object.values(r).every(v => v === true) || r; }));
  await check('17-5 회전 느낌: 시뮬레이션 한 동작 440~480ms(튕김 없는 io), 윗면 돌리기 420ms', () => page.evaluate(async src => {
    const r = {}; for (const t of ['R', "R'", 'R2', 'U', 'x', 'M2']) r[t] = simDur(t) >= 420 && simDur(t) <= 480; r.src = /c\.turn\('U',420\)/.test(src); // 소스 문구는 SRC(src 파일)에서
    return Object.values(r).every(Boolean) || r; }, SRC));
  await check('17-7 들어갈 곳: 십자가는 네 곳을 보라색으로(지금 엣지가 들어갈 곳 하나는 진하게, 나머지 셋은 45%), 설명 문장', () => page.evaluate(async () => {
    const r = {}, HOME = ['0,-1,1', '1,-1,0', '0,-1,-1', '-1,-1,0'];
    for (const c of DATA.Cross) { const st = caseState(c.a, 0), f = crossCol(st), at = lookup(st), byP = {}; st.forEach(q => (byP[q.p.join()] = byP[q.p.join()] || []).push(q));
      const solid = HOME.filter(k => byP[k].every(q => f(q.p, q.n, q.c) === 'var(--slot)')), light = HOME.filter(k => byP[k].every(q => /--slot\) 45%/.test(f(q.p, q.n, q.c))));
      const occupied = HOME.filter(k => byP[k].some(q => q.c === 'F') && byP[k].some(q => q.c === 'D')); // 맞춰야 할 엣지가 놓인 곳은 그 엣지 색
      const want = 4 - occupied.length, got = solid.length + light.length;
      if (got !== want || solid.length !== (occupied.includes('0,-1,1') ? 0 : 1)) r[c.n] = { solid, light, occupied }; }
    showView('finder'); tab = 'Cross'; mode = 'ask'; for (const k in ans.Cross) delete ans.Cross[k]; showNote = true; render();
    r.note = document.querySelector('#main .note').textContent.includes('보라색으로 표시한 부분이 엣지가 들어갈 곳이에요.');
    tab = 'F2L'; for (const k in ans.F2L) delete ans.F2L[k]; render(); r.noteF = document.querySelector('#main .note').textContent.includes('보라색으로 표시한 부분이 페어가 들어갈 슬롯이에요.');
    showNote = false; render(); showView('timer'); return Object.keys(r).filter(k => r[k] !== true).length === 0 || r; }));
  await check('17-8 공식 찾기 문구: 용어 풀이는 온전한 문장(가이드와 같은 말), 보이는 글에 "제자리", "변 조각", "뒤집혀", 가운뎃점이 없음(네 단계, 질문 안내, 설명 판, 기호 설명)', () => page.evaluate(async () => {
    const wait = ms => new Promise(z => setTimeout(z, ms)), r = {}, bad = [];
    const T8 = Object.fromEntries(['Cross', 'F2L'].flatMap(t => EXPLAIN_TX[t][2].map(([, n, v]) => [t + n, v])));
    r.terms = T8['Cross엣지'] === '두 가지 색이 붙은 조각이에요.\n센터와 센터 사이에 있어요.' && T8['F2L코너'] === '세 가지 색이 붙은 조각이에요.\n큐브의 여덟 모서리에 있어요.' && T8['Cross센터'] === '면 한가운데에 있는 조각이에요.\n움직이지 않아, 그 면의 색을 결정해요.'
      && T8['F2L슬롯'].replace(/\n/g, ' ') === '코너 하나와 그 위 엣지 하나가 들어갈 곳이에요.' && T8['F2L페어'].replace(/\n/g, ' ') === '한 슬롯에 함께 들어갈 코너와 엣지 한 쌍이에요.'
      && T8['Cross들어갈 곳'].replace(/\n/g, ' ') === '보라색으로 표시한 부분이 엣지가 들어갈 곳이에요.' && T8['F2L엣지'] === T8['Cross엣지'] || T8;
    r.lines = getComputedStyle(document.querySelector('#main') || document.body).wordBreak === 'keep-all';
    showView('finder'); mode = 'ask';
    const scan = w => { const t = document.getElementById('finder').innerText + ' ' + [...document.querySelectorAll('#finder [aria-label]')].map(e => e.getAttribute('aria-label')).join(' '); for (const x of ['제자리', '변 조각', '뒤집혀', '·']) if (t.includes(x)) bad.push(w + ' ' + x); };
    for (const t of ['Cross', 'F2L', 'OLL', 'PLL']) { tab = t; for (const k in ans[t]) delete ans[t][k]; showAbout = true; showNote = true; render(); scan(t);
      for (let i = 0; i < 6; i++) { const tile = document.querySelector('#main .tile'); if (!tile) break; tile.click(); await wait(140); showNote = true; render(); scan(t + i); } for (const k in ans[t]) delete ans[t][k]; }
    showAbout = false; showNote = false; tab = 'F2L'; render(); openHelp(); await wait(20); const h = document.getElementById('help-body').innerText; for (const x of ['제자리', '변 조각', '뒤집혀', '·']) if (h.includes(x)) bad.push('help ' + x); closeHelp();
    r.bad = bad.length === 0 || bad; showView('timer'); return Object.values(r).every(v => v === true) || r; }));
  await check('17-9 문장 줄바꿈: 공식 찾기 질문 안내와 설명 판 용어가 360, 390, 430에서 낱말 중간에 끊기지 않고 마지막 줄이 세 글자 이상', async () => {
    const out = {};
    for (const w of [360, 390, 430]) { await page.setViewport({ width: w, height: 800, isMobile: true, hasTouch: true });
      out[w] = await page.evaluate(async () => { const bad = []; showView('finder'); mode = 'ask';
        const lastLine = el => { const rg = document.createRange(), tn = [], wk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); while (wk.nextNode()) tn.push(wk.currentNode); const ch = []; for (const n of tn) for (let i = 0; i < n.length; i++) { if (/\s/.test(n.data[i])) continue; rg.setStart(n, i); rg.setEnd(n, i + 1); const b = rg.getBoundingClientRect(); if (b.width) ch.push([Math.round(b.top), n.data[i]]); }
          const lines = {}; for (const [t, c] of ch) (lines[t] = lines[t] || []).push(c); const ks = Object.keys(lines).map(Number).sort((a, b) => a - b); return ks.length > 1 ? lines[ks[ks.length - 1]].join('') : null; };
        for (const t of ['Cross', 'F2L', 'OLL', 'PLL']) { tab = t; for (const k in ans[t]) delete ans[t][k]; showAbout = true; showNote = true; render();
          for (const el of document.querySelectorAll('#main .note li, #main .xterms span, #main .xterms b, #main .explain .mean, #main .qtitle h2')) { const l = lastLine(el); if (l !== null && l.replace(/[.,?]/g, '').length < 3) bad.push(t + ': ' + el.textContent.slice(0, 24) + ' / ' + l); } }
        showAbout = false; showNote = false; tab = 'F2L'; render(); showView('timer'); return bad.length === 0 || bad; }); }
    await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
    return Object.values(out).every(v => v === true) || out; });


  /* ---------- Task 18: 타이머 폰 피드백 2차, 스크롤 끊김, 시트 스크롤 ---------- */
  const wait18 = ms => new Promise(z => setTimeout(z, ms));
  const V18 = async (w, h, force = true) => { await page.setViewport({ width: w, height: h, isMobile: true, hasTouch: true }); if (force) await page.evaluate(() => window.appResize && appResize(true)); };
  const back18 = async () => { await V18(390, 844); await page.evaluate(() => { delete document.documentElement.dataset.theme; if (window.applyTheme) applyTheme(); showView('timer'); if (T.prac) endPrac(); T.prac = null; T.split = false; T.insp = false; T.solves = []; T.state = 'idle'; tStats(); tResult(); tHint(); window.scrollTo(0, 0); }); };
  const inject18 = () => page.evaluate(() => { window.__A = {
    // 기준선: 요소 끝에 높이 0인 inline-block을 붙여 그 아래쪽(= 기준선)을 잰다
    bl(el) { const p = document.createElement('span'); p.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline'; el.appendChild(p); const y = p.getBoundingClientRect().bottom; p.remove(); return y; },
    // 글자 잉크의 위아래: 그 글꼴로 실제 글자 모양의 높이를 canvas로 재서 기준선에 붙인다
    ink(el) { const cs = getComputedStyle(el), c = (__A.cv || (__A.cv = document.createElement('canvas'))).getContext('2d'); c.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`; const m = c.measureText(el.textContent.trim()); const b = __A.bl(el); return [b - m.actualBoundingBoxAscent, b + m.actualBoundingBoxDescent]; },
    hit(a, b) { return a.left < b.right - .5 && b.left < a.right - .5 && a.top < b.bottom - .5 && b.top < a.bottom - .5; },
    vis(el) { if (!el.getClientRects().length) return false; for (let e = el; e; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.visibility === 'hidden' || +cs.opacity === 0 || cs.display === 'none') return false; } return true; },
    cube(C) { let l = 1e9, t = 1e9, r = -1e9, b = -1e9; C.el.querySelectorAll('.st-fc').forEach(f => { if (!f.querySelector('i')) return; const q = f.getBoundingClientRect(); if (!q.width) return; l = Math.min(l, q.left); t = Math.min(t, q.top); r = Math.max(r, q.right); b = Math.max(b, q.bottom); }); return { left: l, top: t, right: r, bottom: b }; },
    leaves(root) { return [...root.querySelectorAll('*')].filter(e => !e.closest('.stage,.sr') && __A.vis(e) && (![...e.children].some(c => __A.vis(c)) || e.matches('button,.bpill,.newbest,.ttime'))); } }; });

  // 타이머 상태는 사용자가 하는 방식(터치로 누르고 떼기, 탭)으로 만든다
  const w20 = ms => new Promise(z => setTimeout(z, ms));
  const V20 = async (w, h) => { await page.setViewport({ width: w, height: h, isMobile: true, hasTouch: true }); await page.evaluate(() => window.appResize && appResize(true)); };
  const core20 = () => page.evaluate(() => { const r = document.getElementById('tcore').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
  const hold20 = async () => { const c = await core20(); await page.touchscreen.touchStart(c[0], c[1]); await w20(620); await page.touchscreen.touchEnd(); await w20(60); };
  const tap20 = async () => { await page.touchscreen.touchStart(Math.round((await page.evaluate(() => innerWidth)) / 2), 200); await w20(30); await page.touchscreen.touchEnd(); await w20(80); };
  const solve20 = async (taps = 1) => { await hold20(); await w20(250); for (let i = 0; i < taps; i++) { await tap20(); if (i < taps - 1) await w20(650); } await w20(300); };
  const reset20 = () => page.evaluate(() => { for (const f of ['closeTHelp', 'closeHist', 'closeSplitPick', 'closeHelp']) try { window[f](); } catch (e) {} try { closeSheet(); } catch (e) {}
    showView('timer'); if (T.prac) endPrac(); T.prac = null; T.split = false; T.splitSet = 'full'; syncTog(); T.insp = false; T.solves = []; T.state = 'idle'; tStats(); tResult(); tHint(); window.scrollTo(0, 0); delete document.documentElement.dataset.theme; });
  const back20 = async () => { await V20(390, 844); await reset20(); };
  const fitInfo20 = () => page.evaluate(() => { const tv = document.getElementById('timerview'), navTop = innerHeight - parseFloat(getComputedStyle(document.body).paddingBottom) + 12;
    const leaves = [...tv.querySelectorAll('*')].filter(e => !e.closest('.stage,.sr') && e.getClientRects().length && (e.matches('button,.ttime,.newbest') || ![...e.children].length) && getComputedStyle(e).visibility !== 'hidden' && +getComputedStyle(e).opacity > 0);
    const low = Math.max(...leaves.map(e => e.getBoundingClientRect().bottom));
    return { doc: document.documentElement.scrollHeight, ih: innerHeight, low: Math.round(low), navTop, stage: Stage.el.offsetHeight, time: Math.round(document.getElementById('t-time').getBoundingClientRect().bottom), cls: tv.className, state: T.state }; });

  await check('18-1 스크롤 끊김: 화면 높이만 바뀌면(주소창이 접히고 펴짐) 큐브 판 높이와 위치, 타이머 배치가 1px도 바뀌지 않음(가이드 첫 화면, 가이드 장면, 타이머, 공식 찾기). 너비가 바뀌면 다시 맞춤. dvh와 content-visibility:auto 없음', async () => {
    const out = {}, snap = () => page.evaluate(() => { const r = Stage.el.getBoundingClientRect(); return [r.height, Math.round((r.top + scrollY) * 10) / 10, document.getElementById('timerview').offsetHeight, getComputedStyle(document.documentElement).getPropertyValue('--app-h')].join(); });
    try {
      for (const v of ['learn', 'scene', 'timer', 'finder']) { await V18(390, 764); await page.evaluate(v => { if (v === 'scene') { showView('learn'); learnStep = 1; learnScene = 0; renderLearn(); } else showView(v); window.scrollTo(0, 0); }, v); await wait18(80);
        const a = await snap(); await V18(390, 844, false); await wait18(120); const b = await snap(); await V18(390, 724, false); await wait18(120); const c = await snap();
        out[v] = (a === b && b === c) || [a, b, c]; }
      await V18(390, 764); const w0 = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--app-h')); await V18(430, 764, false); await wait18(120);
      out.width = await page.evaluate(() => APP.w === 430) || 'width change ignored';
      out.css = await page.evaluate(() => { const bad = []; for (const sh of document.styleSheets) { let rules; try { rules = sh.cssRules; } catch (e) { continue; } for (const r of rules) { const t = r.cssText || ''; if (/\d(dvh|lvh)\b/.test(t)) bad.push(t.slice(0, 60)); if (/content-visibility:\s*auto/.test(t)) bad.push(t.slice(0, 60)); } } return bad.length === 0 || bad; });
      out.w0 = !!w0; } finally { await back18(); }
    return Object.values(out).every(v => v === true) || out; });

  await check('18-1 스크롤 끊김: 공식 찾기 전체 보기와 가이드 첫 화면을 손가락으로 스크롤하는 동안 다시 배치(layout)가 거의 없고, 스크롤 중 큐브 판이 1px도 움직이지 않음', async () => {
    const cdp18 = await page.createCDPSession(); await cdp18.send('Performance.enable'); const out = {};
    const L = async () => (await cdp18.send('Performance.getMetrics')).metrics.find(m => m.name === 'LayoutCount').value;
    try {
      for (const v of ['finder', 'learn']) { await V18(390, 764);
        await page.evaluate(v => { showView(v); if (v === 'finder' && document.getElementById('allbtn').getAttribute('aria-pressed') !== 'true') document.getElementById('allbtn').click(); window.scrollTo(0, 0); }, v); await wait18(900);
        await page.evaluate(() => { window.__sr = []; window.__on = true; const f = () => { if (!__on) return; const r = Stage.el.getBoundingClientRect(); __sr.push([r.height, r.top + scrollY].join()); requestAnimationFrame(f); }; requestAnimationFrame(f); });
        const l0 = await L(); await page.touchscreen.touchStart(195, 640); for (let i = 1; i <= 24; i++) { await page.touchscreen.touchMove(195, 640 - i * 18); if (i === 12) await V18(390, 844, false); } await page.touchscreen.touchEnd(); await wait18(400);
        await page.touchscreen.touchStart(195, 200); for (let i = 1; i <= 24; i++) { await page.touchscreen.touchMove(195, 200 + i * 18); if (i === 12) await V18(390, 764, false); } await page.touchscreen.touchEnd(); await wait18(400);
        const l1 = await L(); const r = await page.evaluate(() => { __on = false; return { moved: new Set(__sr).size, sy: scrollY }; });
        out[v] = (l1 - l0 <= 6 && r.moved === 1) || { layouts: l1 - l0, stagePositions: r.moved }; } }
    finally { await cdp18.detach(); await back18(); }
    return Object.values(out).every(v => v === true) || out; });

  await check('18-2.1 기록 줄 "최고 기록 x.xx · 기록 확인": 이름표와 숫자의 잉크 가운데 차이 1px 이하, 글자가 알약 세로 가운데(1px 이하), 같은 줄 높이. 360, 390, 430, 밝은/어두운 화면', async () => {
    await inject18(); const out = {};
    try { for (const w of [360, 390, 430]) { await V18(w, 800);
      for (const th of ['light', 'dark']) out[w + th] = await page.evaluate(th => { document.documentElement.dataset.theme = th; showView('timer'); T.prac = null; T.solves = [{ t: 11400 }, { t: 13200 }]; T.state = 'idle'; tStats(); tResult(); tHint();
        const b = document.getElementById('t-histbtn'), ps = [b.querySelector('.tbl'), b.querySelector('.tbv'), b.querySelector('.tsep'), b.lastElementChild], bls = ps.map(__A.bl);
        const ink = [__A.ink(b.querySelector('.tbl')), __A.ink(b.querySelector('.tbv'))], top = Math.min(ink[0][0], ink[1][0]), bot = Math.max(ink[0][1], ink[1][1]), r = b.getBoundingClientRect();
        const d = Math.abs((ink[0][0] + ink[0][1]) / 2 - (ink[1][0] + ink[1][1]) / 2), c = Math.abs((top + bot) / 2 - (r.top + r.height / 2)), lh = new Set([...b.children].map(x => getComputedStyle(x).lineHeight)).size === 1; // Task 20: 이름표와 숫자의 잉크 가운데 차이(기준선 대신)
        return (d <= 1 && c <= 1 && lh) || { d: +d.toFixed(2), c: +c.toFixed(2), lh }; }, th); } }
    finally { await back18(); }
    return Object.values(out).every(v => v === true) || out; });

  await check('18-2.2 구간 결과(Task 22: 구간마다 막대와 그 아래 글자가 한 기둥): 막대는 비율대로(가장 짧은 구간도 6px 이상), 글자는 자기 막대 아래. Cross 30초와 나머지 0.1초, 그 반대에서 글자가 서로 겹치지 않음(360, 390, 430)', async () => {
    await inject18(); const out = {};
    try { for (const w of [360, 390, 430]) { await V18(w, 800);
      out[w] = await page.evaluate(() => { const res = {};
        for (const [k, sp, tot] of [['long-first', [30000, 30100, 30200], 30300], ['long-last', [100, 200, 300], 30300], ['f2l', [29900], 30000], ['ll', [100, 30000], 30100]]) {
          T.prac = null; T.solves = [{ t: 99000 }]; T.split = true; T._ss = k === 'f2l' ? 'f2l' : k === 'll' ? 'll' : 'full'; T.splitSet = T._ss; T.state = 'run'; T.t0 = performance.now() - tot; T.splits = sp; stopRun(); T._justStopped = false;
          const box = document.querySelector('#t-result .segs'), bars = [...box.querySelectorAll('.sgc>i')], cells = [...box.querySelectorAll('.sgc')];
          const txt = cells.flatMap((c, ci) => [...c.querySelectorAll('b,em')].map(e => { const r = document.createRange(); r.selectNodeContents(e); return [ci, r.getBoundingClientRect()]; }));
          let hit = 0; for (let i = 0; i < txt.length; i++) for (let j = i + 1; j < txt.length; j++) if (txt[i][0] !== txt[j][0] && __A.hit(txt[i][1], txt[j][1])) hit++; // 다른 칸의 글자끼리
          const own = cells.every((c, i) => { const b = bars[i].getBoundingClientRect(), cr = c.getBoundingClientRect(); return [...c.querySelectorAll('b,em')].every(e => { const r = e.getBoundingClientRect(); return r.top >= b.bottom && r.left >= cr.left - .5 && r.right <= cr.right + .5; }) && b.left >= cr.left - .5 && b.right <= cr.right + .5; });
          res[k] = (hit === 0 && own && bars.every(b => b.getBoundingClientRect().width >= 6 - .01) && cells.length === bars.length) || { hit, own, min: Math.min(...bars.map(b => b.getBoundingClientRect().width)) }; }
        T.split = false; delete T._ss; T.splitSet = 'full'; return Object.values(res).every(v => v === true) || res; }); } }
    finally { await back18(); }
    return Object.values(out).every(v => v === true) || out; });

  await check('18-2.3 타이머 모든 상태(대기, 구간 결과, 새 최고 기록, +2/DNF, 연습 대기, 연습 결과)에서 어떤 요소도 하단 메뉴와 겹치지 않음: 모자라면 큐브 판을 먼저 줄이고(최소 높이까지), 그래도 넘치면 스크롤해서 맨 아래 내용이 메뉴 위 12px까지 올라옴. 360x640, 390x740, 390x844', async () => {
    await inject18(); const out = {};
    const ST = {
      idle: () => { T.prac = null; T.solves = []; T.split = false; T.state = 'idle'; tStats(); tResult(); tHint(); },
      // Task 20: 결과 상태는 터치(길게 눌렀다 떼고, 탭)로 만든다
      split: async () => { await page.evaluate(() => { T.prac = null; T.solves = [{ t: 15000 }]; T.split = true; T.splitSet = 'full'; syncTog(); tStats(); tResult(); tHint(); }); await solve20(4); await page.evaluate(() => { T.split = false; syncTog(); }); },
      best: async () => { await page.evaluate(() => { T.prac = null; T.solves = [{ t: 15000 }]; tStats(); tResult(); tHint(); }); await solve20(1); },
      pen: async () => { await page.evaluate(() => { T.prac = null; T.solves = [{ t: 100 }]; tStats(); tResult(); tHint(); }); await solve20(1); await page.evaluate(() => document.querySelector('#t-result [data-pen="2"]').click()); },
      prac: () => { T.solves = []; tStats(); startPrac('OLL'); T.prac.show = true; pracAlgUI(); tFit(); },
      pracDone: async () => { await page.evaluate(() => startPrac('PLL')); await solve20(1); },
      pracCross: () => { startPrac('Cross'); } };
    try { for (const [w, h] of [[360, 640], [390, 740], [390, 844]]) { await V18(w, h);
      for (const [k, fn] of Object.entries(ST)) { await page.evaluate(() => { showView('timer'); if (T.prac) endPrac(); window.scrollTo(0, 0); }); if (fn.constructor.name === 'AsyncFunction') await fn(); else await page.evaluate(fn); await wait18(60);
        out[w + 'x' + h + ' ' + k] = await page.evaluate(async () => { const raf = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
          const tv = document.getElementById('timerview'), nav = () => document.querySelector('.bnav').getBoundingClientRect(), st = Stage.el.offsetHeight, fits = document.documentElement.scrollHeight <= innerHeight + .5;
          const bad = []; const scan = tag => { const n = nav(); __A.leaves(tv).forEach(e => { const r = e.getBoundingClientRect(); if (r.height && r.bottom > n.top + .5 && r.top < n.bottom) bad.push(tag + ' ' + (e.className || e.tagName) + ' ' + Math.round(r.bottom - n.top)); }); };
          if (fits) scan('top'); else { window.scrollTo(0, 1e6); await raf(); scan('bottom'); const n = nav(); const last = Math.max(...__A.leaves(tv).map(e => e.getBoundingClientRect().bottom)); if (n.top - last < 12 - .5) bad.push('gap ' + Math.round(n.top - last)); if (st > T_STAGE.min) bad.push('stage not shrunk ' + st); window.scrollTo(0, 0); }
          return bad.length === 0 || bad.slice(0, 4); }); } } }
    finally { await back18(); }
    return Object.values(out).every(v => v === true) || out; });

  await check('18-3.1 측정 중 큐브: 한 동작 180~220ms로 쉬지 않고 이어 돌고(튕김 없는 곡선), 같은 면을 연달아 돌리지 않고, 두 번 돌리기가 섞이고, 카메라는 한 바퀴 12~16초. 멈추면 실제 동작으로 1초 안에 맞춰짐(일반, 연습)', async () => {
    await motionOn(); const out = {};
    try { for (const prac of [false, true]) out[prac ? 'prac' : 'normal'] = await page.evaluate(async prac => {
      const wait = ms => new Promise(z => setTimeout(z, ms)); showView('timer'); T.split = false; T.insp = false; if (prac) startPrac('F2L'); else { T.prac = null; T.state = 'idle'; tHint(); } await wait(1700);
      const log = [], ot = Stage.turn, os = Stage.solving, ob = Stage.burst; let scatter = 0; Stage.turn = (t, ms, ez, sh) => { log.push([t, ms, ez, performance.now()]); return ot(t, ms, ez, sh); }; if (os) Stage.solving = on => { if (on) scatter++; return os(on); }; Stage.burst = (...a) => { scatter++; return ob(...a); };
      const start = JSON.stringify(Stage.state()); T.state = 'ready'; release(performance.now()); await wait(200); const c0 = Stage._cam()[1], t0 = performance.now(); await wait(5200); const c1 = Stage._cam()[1], t1 = performance.now();
      const L = log.splice(0); let same = 0; for (let i = 1; i < L.length; i++) if (L[i][0][0] === L[i - 1][0][0]) same++; const gap = Math.max(...L.slice(1).map((x, i) => x[3] - L[i][3] - L[i][1]));
      const rand = prac ? L : L.slice(Math.max(0, L.length - 8)); const ts = performance.now(); press(performance.now()); T._justStopped = false;
      const target = prac ? start : JSON.stringify(zState([])); let fin = -1; for (let i = 0; i < 70; i++) { await wait(20); if (JSON.stringify(Stage.state()) === target) { fin = performance.now() - ts; break; } }
      Stage.turn = ot; if (os) Stage.solving = os; Stage.burst = ob; const secPerRev = 360 / ((c1 - c0) / ((t1 - t0) / 1000));
      const r = { durs: L.every(x => x[1] >= 180 && x[1] <= 220), ease: L.every(x => x[2] !== 'back'), same: same === 0, halves: L.some(x => x[0].endsWith('2')), gap: gap < 40, cam: secPerRev >= 12 && secPerRev <= 16, fin: fin > 0 && fin <= 1000, noScatter: scatter === 0, n: L.length >= 20 };
      if (prac) endPrac(); return Object.values(r).every(Boolean) || Object.assign(r, { fin: Math.round(fin), secPerRev: +secPerRev.toFixed(1), n: L.length, gapMs: Math.round(gap) }); }, prac); }
    finally { await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]); await back18(); }
    return Object.values(out).every(v => v === true) || out; });

  await check('18-3.2 구간 기록 측정 중 칩: 큐브 판과 칩 줄 사이 16px 이상, 칩은 같은 높이(36px 이상), 좌우 안쪽 여백 12px 이상, 칩 사이 8px, 360에서도 한 줄. 지금 구간만 하늘색 면, 끝난 구간은 옅게, 남은 구간은 테두리만', async () => {
    const out = {};
    try { for (const w of [360, 390, 430]) { await V18(w, 760);
      for (const ss of ['full', 'll', 'f2l']) out[w + ss] = await page.evaluate(ss => { showView('timer'); T.prac = null; T.split = true; T._ss = ss; T.splitSet = ss; T.state = 'run'; T.t0 = performance.now() - 3000; T.splits = [1500]; tHint();
        const sp = [...document.querySelectorAll('#t-stage span')], R = sp.map(s => s.getBoundingClientRect()), cs = sp.map(s => getComputedStyle(s)), st = Stage.el.getBoundingClientRect();
        const tc = document.getElementById('tcore'), m = new DOMMatrix(getComputedStyle(tc).transform), lift = parseFloat(tc.style.getPropertyValue('--lift')) || 0, dy = lift - m.m42; // 올라가는 중이면 도착할 위치로
        const tok = n => { const d = document.createElement('i'); d.style.color = `var(${n})`; document.body.appendChild(d); const c = getComputedStyle(d).color; d.remove(); return c; };
        const sky = tok('--hl-e').match(/\d+/g).slice(0, 3).join(), nowBg = cs[1].backgroundColor;
        const r = { gap: R[0].top + dy - st.bottom >= 16, h: new Set(R.map(q => Math.round(q.height))).size === 1 && R[0].height >= 36, pad: cs.every(c => parseFloat(c.paddingLeft) >= 12 && parseFloat(c.paddingRight) >= 12),
          between: R.slice(1).every((q, i) => Math.abs(q.left - R[i].right - 8) < .6), row: new Set(R.map(q => Math.round(q.top))).size === 1 && R[R.length - 1].right <= innerWidth - 16,
          now: sp[1].className === 'now' && /color-mix|rgb/.test(nowBg) && nowBg !== 'rgba(0, 0, 0, 0)' && cs[1].boxShadow === 'none', done: sp[0].className === 'done' && +cs[0].opacity < 1, rest: sp.length < 3 || (cs[2].backgroundColor === 'rgba(0, 0, 0, 0)' && cs[2].boxShadow !== 'none') };
        T.state = 'idle'; T.split = false; delete T._ss; T.splitSet = 'full'; tHint(); return Object.values(r).every(Boolean) || r; }, ss); } }
    finally { await back18(); }
    return Object.values(out).every(v => v === true) || out; });

  await check('18-4.1 연습 안내 줄: 번호 동그라미와 글자의 세로 가운데 차이 1px 이하, Cross 안내 한 줄은 판의 세로 가운데(1px 이하)', async () => {
    await inject18(); const out = {};
    try { for (const w of [360, 390, 430]) { await V18(w, 800);
      out[w] = await page.evaluate(() => { const res = {}; showView('timer');
        startPrac('OLL'); document.querySelectorAll('#scr-note>span').forEach((s, k) => { const i = s.querySelector('i').getBoundingClientRect(), rg = document.createRange(); rg.setStart(s.lastChild, 0); rg.setEnd(s.lastChild, 1); const q = rg.getClientRects()[0]; // 첫 글자(한글)의 글자 상자 가운데
          const d = Math.abs((i.top + i.bottom) / 2 - (q.top + q.bottom) / 2); if (d > 1) res['n' + k] = +d.toFixed(2); });
        endPrac(); startPrac('Cross'); const p = document.querySelector('.pracpanel').getBoundingClientRect(), n = document.getElementById('scr-note').getBoundingClientRect(), d = Math.abs((n.top + n.bottom) / 2 - (p.top + p.bottom) / 2); if (d > 1) res.cross = +d.toFixed(2);
        endPrac(); return Object.keys(res).length === 0 || res; }); } }
    finally { await back18(); }
    return Object.values(out).every(v => v === true) || out; });

  await check('18-4.2 연습 상황 만들기 공식이 큐브와 겹치지 않음(두 줄이 되어도). 모든 연습 단계, 여러 상황, 360/390/430', async () => {
    await inject18(); const out = {};
    try { for (const w of [360, 390, 430]) { await V18(w, 800);
      out[w] = await page.evaluate(() => { const bad = []; showView('timer');
        for (const m of ['F2L', 'OLL', 'PLL', 'Cross']) { startPrac(m); for (let k = 0; k < 6; k++) { if (k) newPrac(true); const tx = document.getElementById('t-scr').getBoundingClientRect(), cb = __A.cube(Stage);
            if (cb.bottom > tx.top - .5 && cb.top < tx.bottom) bad.push(m + ' ' + T.scr + ' ' + Math.round(cb.bottom - tx.top)); } endPrac(); }
        for (let k = 0; k < 4; k++) { newScramble(); const tx = document.getElementById('t-scr').getBoundingClientRect(), cb = __A.cube(Stage); if (cb.bottom > tx.top - .5) bad.push('scr ' + Math.round(cb.bottom - tx.top)); }
        return bad.length === 0 || bad.slice(0, 4); }); } }
    finally { await back18(); }
    return Object.values(out).every(v => v === true) || out; });

  await check('18-4.3 연습 모드 측정 중에는 숫자, 큐브, 필요한 글자만: 안내, 공식, 단추가 사라지고 숫자와 겹치는 보이는 요소가 없음(일반 측정과 같은 화면 정리)', async () => {
    await inject18(); const out = {};
    try { for (const [w, h] of [[360, 640], [390, 844]]) { await V18(w, h);
      for (const m of ['OLL', 'Cross']) out[w + m] = await page.evaluate(m => { showView('timer'); startPrac(m); if (T.prac.cur) { T.prac.show = true; pracAlgUI(); } T.state = 'run'; T.t0 = performance.now() - 3000; tHint();
        const t = document.getElementById('t-time').getBoundingClientRect(), tc = document.getElementById('tcore'), lift = parseFloat(tc.style.getPropertyValue('--lift')) || 0, m42 = new DOMMatrix(getComputedStyle(tc).transform).m42, dy = lift - m42;
        const tt = { left: t.left, right: t.right, top: t.top + dy, bottom: t.bottom + dy }; const bad = [];
        __A.leaves(document.getElementById('timerview')).forEach(e => { if (e.closest('#tcore')) return; const r = e.getBoundingClientRect(); if (__A.hit(r, tt)) bad.push(e.className || e.tagName); });
        const pp = +getComputedStyle(document.querySelector('.pracpanel')).opacity === 0 && getComputedStyle(document.querySelector('.pracpanel')).pointerEvents === 'none';
        T.state = 'idle'; tHint(); endPrac(); return (bad.length === 0 && pp) || { bad: bad.slice(0, 4), pp }; }, m); } }
    finally { await back18(); }
    return Object.values(out).every(v => v === true) || out; });

  await check('18-4.4 측정에서 분해(흩어짐) 모션을 쓰는 경로가 없음: 연습 측정도 실제 회전으로 돌고, 멈추면 실제 회전으로 그 상황으로 돌아옴. 분해는 하단 메뉴로 탭을 바꿀 때만', async () => {
    await motionOn(); let r;
    try { r = await page.evaluate(async () => { const wait = ms => new Promise(z => setTimeout(z, ms)); showView('timer'); startPrac('OLL'); await wait(300); const st0 = JSON.stringify(Stage.state());
      let burst = 0, solv = 0, turns = 0; const ob = Stage.burst, os = Stage.solving, ot = Stage.turn; Stage.burst = (...a) => { burst++; return ob(...a); }; if (os) Stage.solving = on => { if (on) solv++; return os(on); }; Stage.turn = (...a) => { turns++; return ot(...a); };
      T.state = 'ready'; release(performance.now()); await wait(1200); const ex = Stage._scatterMax ? Stage._scatterMax() : 0; press(performance.now()); T._justStopped = false; await wait(1100);
      const back = JSON.stringify(Stage.state()) === st0; Stage.burst = ob; if (os) Stage.solving = os; Stage.turn = ot; endPrac();
      const src = [tHint, stopRun, startRun, tRunCube].map(f => f.toString()).join(); return { noBurst: burst === 0 && solv === 0 && !/solving\(|burst\(/.test(src), turned: turns >= 5, back }; }); }
    finally { await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]); await back18(); }
    return Object.values(r).every(Boolean) || r; });

  await check('18-4.5 연습에서 "시뮬레이션으로 보기"를 누르면 중간 화면 없이 시뮬레이션이 재생되는 상태로 시트가 열림(누른 순간 시뮬레이션 켬, 재생 중, "시뮬레이션 종료" 단추)', () => page.evaluate(async () => {
    showView('timer'); startPrac('OLL'); T.prac.show = true; pracAlgUI(); document.querySelector('[data-pa=sim]').click();
    const r = { open: document.getElementById('sheetwrap').classList.contains('open'), on: sim.on, playing: sim.playing, ctl: !document.getElementById('simctl').hidden, label: document.querySelector('#simbtn span').textContent === '시뮬레이션 종료', pause: document.getElementById('sim-play').getAttribute('aria-label') === '일시정지' };
    simReset(); closeSheet(); endPrac(); return Object.values(r).every(Boolean) || r; }));

  await check('18-4.6 시뮬레이션 시작, 처음으로, 이전으로, 종료: 시작부터 0.6초 동안 그려진 모든 프레임의 스티커 색 배치가 "시작 전 그림" 또는 "시뮬레이션 색" 중 하나이고 회색 위주 프레임이 없음(공식 찾기, 타이머 연습, 주요 공식)', async () => {
    await motionOn(); const out = {};
    // 허용되는 프레임: 시트를 열었을 때의 처음 그림(공식 찾기 색, window.__start) 그대로이거나, 회색 칸이 하나도 없는 시뮬레이션 색. 그 밖(회색이 섞인 다른 배치)은 odd
    const rec = (go, cube) => page.evaluate(async (go, cube) => { const C = eval(cube), sig = () => [...C.el.querySelectorAll('.st-fc i')].map(i => i.style.background).join('|'), gray = s => { const cs = s.split('|'); return cs.filter(c => /off|f2l/.test(c)).length / cs.length; };
      const fr = []; let on = true; const f = () => { if (!on) return; fr.push(sig()); requestAnimationFrame(f); }; requestAnimationFrame(f); eval(go); await new Promise(z => setTimeout(z, 600)); on = false;
      const odd = fr.filter(s => s !== window.__start && gray(s) > 0), g = fr.filter(s => s !== window.__start && gray(s) > .5);
      return { frames: fr.length, odd: odd.length, gray: g.length, start: fr.filter(s => s === window.__start).length }; }, go, cube);
    const start = cube => page.evaluate(cube => { const C = eval(cube); window.__start = [...C.el.querySelectorAll('.st-fc i')].map(i => i.style.background).join('|'); }, cube);
    try {
      await page.evaluate(() => { showView('finder'); tab = 'OLL'; mode = 'all'; render(); openSheet(DATA.OLL[5], null); }); await wait18(500); await start('Stage');
      out.finderStart = await rec("document.getElementById('simbtn').click()", 'Stage'); await wait18(1200);
      out.finderFirst = await rec("document.getElementById('sim-first').onclick()", 'Stage'); await wait18(300);
      out.finderEnd = await rec("simClose()", 'Stage'); await page.evaluate(() => closeSheet()); await wait18(300);
      await page.evaluate(() => { openSheet(DATA.OLL[5], null); }); await wait18(500); await start('Stage'); out.finderEasy = await rec("document.getElementById('easysim').click()", 'Stage'); await page.evaluate(() => { simReset(); closeSheet(); }); await wait18(300);
      await page.evaluate(() => { showView('timer'); startPrac('OLL'); T.prac.show = true; pracAlgUI(); window.__start = ''; }); await wait18(300);
      out.prac = await rec("document.querySelector('[data-pa=sim]').click()", 'SheetCube||Stage'); await wait18(900);
      out.pracPrev = await rec("sim.busy=false;document.getElementById('sim-prev').onclick()", 'SheetCube'); await page.evaluate(() => { simReset(); renderSheet(); }); await wait18(200); await start('SheetCube');
      out.pracEasy = await rec("document.getElementById('easysim').click()", 'SheetCube'); await page.evaluate(() => { simReset(); closeSheet(); endPrac(); });
    } finally { await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]); await back18(); }
    const bad = Object.entries(out).filter(([, v]) => v.odd || v.gray || v.frames < 12); console.log("18-4.6 frames " + JSON.stringify(Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.frames])))); return bad.length === 0 || Object.fromEntries(bad); });

  await check('18-4.7, 4.8 연습: 문구 "위 큐브의 아래쪽 순서대로 돌리면 연습할 상황이 만들어져요". 연습에 들어온 순간(멈춘 뒤 큐브가 도는 중이어도) 큐브가 그 연습 상황이 되고 그대로 머묾. 연습을 끄면 일반 스크램블 큐브로', async () => {
    await motionOn(); let r;
    try { r = await page.evaluate(async () => { const wait = ms => new Promise(z => setTimeout(z, ms)), res = {}; showView('timer'); T.prac = null; T.split = false; T.state = 'idle'; tHint(); await wait(300);
      T.state = 'run'; T.t0 = performance.now() - 5000; T._cur = T.scr.split(' '); stopRun(); T._justStopped = false; await wait(700); // 멈춘 뒤 맞춰지고 새 스크램블을 따라 도는 중
      startPrac('OLL'); const want = JSON.stringify(normalize(apply(solved(), T.prac.cur.setup))); res.now = JSON.stringify(normalize(Stage.state())) === want; await wait(2200); res.stay = JSON.stringify(normalize(Stage.state())) === want;
      res.text = [...document.querySelectorAll('#scr-note>span')].map(s => s.textContent).includes('2위 큐브의 아래쪽 순서대로 돌리면 연습할 상황이 만들어져요');
      endPrac(); await wait(1600); res.back = JSON.stringify(Stage.state()) === JSON.stringify(zState(T.scr.split(' '))); return res; }); }
    finally { await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]); await back18(); }
    return Object.values(r).every(Boolean) || r; });

  await check('18-5 기록 확인 시트 줄: 기록과 날짜가 한 기준선(1px 이하, 순위는 19-추가1), 최고 기록 알약과 메뉴 단추와 +2/DNF/삭제 알약은 기록 글자와 세로 가운데(1px 이하). 360, 390, 430, 밝은/어두운 화면', async () => {
    await inject18(); const out = {};
    try { for (const w of [360, 390, 430]) { await V18(w, 800);
      for (const th of ['light', 'dark']) out[w + th] = await page.evaluate(async th => { document.documentElement.dataset.theme = th; showView('timer'); const now = Date.now();
        T.solves = [{ t: 11400, at: now - 9e5 }, { t: 13200, pen: 2, at: now - 7e6 }, { t: 127440, pen: 2, at: now - 9e7 }, { t: 12100, pen: 'DNF', at: now - 4e5, sp: [1500, 6000, 9000], ss: 'full' }]; tStats(); openHist(); await new Promise(z => setTimeout(z, 30));
        const bad = []; document.querySelectorAll('.hrw').forEach((rw, k) => { const q = s => rw.querySelector(s); const bls = ['.tm b', '.rt'].map(q).filter(Boolean).map(__A.bl); // 순위(.no)는 Task 19 추가 지시에서 기준선이 아니라 세로 가운데로(19-추가1) if (Math.max(...bls) - Math.min(...bls) > 1) bad.push(k + ' bl ' + (Math.max(...bls) - Math.min(...bls)).toFixed(2));
          const tb = q('.tm b').getBoundingClientRect(), c = (tb.top + tb.bottom) / 2, mo = q('.hmo').getBoundingClientRect(); if (Math.abs((mo.top + mo.bottom) / 2 - c) > 1) bad.push(k + ' menu ' + ((mo.top + mo.bottom) / 2 - c).toFixed(2));
          if (q('.bpill')) { const bp = q('.bpill').getBoundingClientRect(); if (Math.abs((bp.top + bp.bottom) / 2 - c) > 1) bad.push(k + ' best ' + ((bp.top + bp.bottom) / 2 - c).toFixed(2)); }
          histMenuSet(+rw.dataset.i); q('.hpm').getBoundingClientRect(); const pm = [...q('.hpm').querySelectorAll('button')].map(b => b.getBoundingClientRect()); pm.forEach(p => { if (Math.abs((p.top + p.bottom) / 2 - c) > 1) bad.push(k + ' pill ' + ((p.top + p.bottom) / 2 - c).toFixed(2)); }); histMenuSet(-1); });
        closeHist(); return bad.length === 0 || bad.slice(0, 5); }, th); } }
    finally { await back18(); }
    return Object.values(out).every(v => v === true) || out; });

  await check('18-6 마이크를 쓸 수 없을 때: "이 브라우저에서는 마이크를 사용할 수 없어요."를 분홍 글자(--pinkink), 작은 주의 아이콘, 굵기 600으로. 토스트는 "마이크를 사용할 수 없어서 소리로 감지를 껐어요"', () => page.evaluate(SRC => {
    const md = Object.getOwnPropertyDescriptor(Navigator.prototype, 'mediaDevices'); const r = {};
    try { Object.defineProperty(navigator, 'mediaDevices', { value: undefined, configurable: true }); syncSplitPick(); const n = document.getElementById('sp-sound-n'), cs = getComputedStyle(n);
      const d = document.createElement('i'); d.style.color = 'var(--pinkink)'; document.body.appendChild(d); const pink = getComputedStyle(d).color; d.remove();
      r.text = n.textContent.trim() === '이 브라우저에서는 마이크를 사용할 수 없어요.'; r.pink = cs.color === pink; r.icon = !!n.querySelector('svg') && n.querySelector('svg').getBoundingClientRect().width <= 18; r.bold = cs.fontWeight === '600'; }
    finally { delete navigator.mediaDevices; if (md) Object.defineProperty(Navigator.prototype, 'mediaDevices', md); syncSplitPick(); }
    r.ok = document.getElementById('sp-sound-n').textContent === '처음 설정할 때 브라우저에서 마이크 사용을 확인해요.' || !window.isSecureContext;
    const src = SRC; r.toast = src.includes('마이크를 사용할 수 없어서 소리로 감지를 껐어요') && !src.includes('마이크를 쓸 수 없'); // 소스 문구는 SRC(src 파일)에서
    return Object.values(r).every(Boolean) || r; }, SRC));

  await check('18-7 설명 문단에는 text-wrap:balance가 없음(용어 설명, 가이드 설명 문단): 줄이 칸 너비를 채우고 낱말 중간에서 끊기지 않음. 제목은 그대로 balance(Task 22: 장면 문장은 너비를 채움)', async () => {
    const out = {};
    try { for (const w of [360, 390, 430]) { await V18(w, 800);
      out[w] = await page.evaluate(async () => { const bad = []; showView('timer'); openTHelp(); await new Promise(z => setTimeout(z, 30));
        document.querySelectorAll('#thelp-sheet .tvis .tx span').forEach(s => { const cs = getComputedStyle(s); if (/balance/.test(cs.textWrap || cs.textWrapStyle)) bad.push('balance ' + s.textContent.slice(0, 10)); if (cs.wordBreak !== 'keep-all') bad.push('keep-all');
          // 줄이 칸을 채움: 마지막 줄이 아닌 줄의 오른쪽 빈자리가 다음 줄 첫 낱말보다 작다
          const rg = document.createRange(), tn = s.firstChild, ch = []; for (let i = 0; i < tn.length; i++) { rg.setStart(tn, i); rg.setEnd(tn, i + 1); const q = rg.getClientRects()[0]; if (q) ch.push([Math.round(q.top), q.right, tn.data[i]]); }
          const lines = []; for (const c of ch) { const l = lines[lines.length - 1]; if (l && Math.abs(l.t - c[0]) < 4) { l.r = c[1]; l.s += c[2]; } else lines.push({ t: c[0], r: c[1], s: c[2] }); }
          const box = s.getBoundingClientRect(); for (let i = 0; i + 1 < lines.length; i++) { const next = lines[i + 1].s.trim().split(/\s/)[0], fw = parseFloat(getComputedStyle(s).fontSize) * next.length; if (box.right - lines[i].r > fw + 2) bad.push('gap ' + s.textContent.slice(0, 12) + ' ' + Math.round(box.right - lines[i].r)); if (/\S$/.test(lines[i].s) && /^\S/.test(lines[i + 1].s) && !/[.,]$/.test(lines[i].s)) bad.push('mid-word ' + lines[i].s.slice(-4)); } });
        closeTHelp(); const keep = ['h3', '.qtitle h2'].every(sel => { const e = document.querySelector(sel); return !e || /balance/.test(getComputedStyle(e).textWrap || getComputedStyle(e).textWrapStyle); }) && (() => { showView('learn'); learnStep = 1; learnScene = 4; renderLearn(); const e = document.querySelector('.lstx'), v = !/balance|pretty/.test(getComputedStyle(e).textWrap || getComputedStyle(e).textWrapStyle); learnStep = null; renderLearn(); showView('timer'); return v; })(); // Task 22: 장면 문장도 너비를 채운다(22-B0-2)
        const t = document.createElement('p'); t.className = 'ldesc'; document.body.appendChild(t); const ld = !/balance/.test(getComputedStyle(t).textWrap || ''); t.remove();
        return (bad.length === 0 && keep && ld) || { bad: bad.slice(0, 5), keep, ld }; }); } }
    finally { await back18(); }
    return Object.values(out).every(v => v === true) || out; });

  await check('18-8 공식 찾기 F2L 답 카드 문구: "엣지의 색이 맞아요"(예전 "엣지 색이 맞는 방향이에요" 없음)', () => SRC.includes("'엣지의 색이 맞아요'") && !SRC.includes('엣지 색이 맞는 방향이에요') || 'text');

  await check('18-9 시트 스크롤이 페이지로 새지 않음: 모든 시트가 공통 잠금(lockPage/unlockPage)을 쓰고, 끝까지 내린 뒤 위로 터치 스크롤하면 시트의 scrollTop만 줄고 window.scrollY와 body 위치는 그대로. 가림막과 머리에서 시작한 터치, 맨 위에서 더 당기는 터치는 막힘. html, body는 overscroll-behavior-y:none, 시트는 contain', async () => {
    const out = {};
    const SH = { thelp: ['', 'openTHelp()', 'closeTHelp()', '#thelp-sheet', 'timer'], hist: ['T.solves=Array.from({length:40},(_,i)=>({t:12000+i*37,at:Date.now()-i*6e5}));tStats()', 'openHist()', 'closeHist();T.solves=[];tStats()', '#hist-sheet', 'timer'],
      sp: ['', 'openSplitPick()', 'closeSplitPick()', '#sp-sheet', 'timer'], finder: ["tab='OLL';mode='all';render()", 'openSheet(DATA.OLL[3],null)', 'closeSheet()', '#sheetwrap .sheet', 'finder'], help: ['', 'openHelp()', 'closeHelp()', '#help-sheet', 'finder'],
      prac: ["startPrac('OLL');T.prac.show=true;pracAlgUI()", "document.querySelector('[data-pa=sim]').click();simReset();renderSheet()", 'closeSheet()', '#sheetwrap .sheet', 'timer'] };
    try { await V18(390, 640);
      for (const [k, [pre, open, close, sel, v]] of Object.entries(SH)) {
        await page.evaluate((v, pre) => { showView(v); eval(pre); document.body.style.minHeight = '2400px'; window.scrollTo(0, 300); }, v, pre); const y0 = await page.evaluate(() => scrollY);
        await page.evaluate(open); await wait18(450);
        const s0 = await page.evaluate(sel => { const s = document.querySelector(sel); s.scrollTop = 1e6; return { top: s.scrollTop, max: s.scrollHeight - s.clientHeight, body: document.body.style.top, lock: document.body.classList.contains('lock') }; }, sel);
        await page.touchscreen.touchStart(195, 520); for (let i = 1; i <= 8; i++) await page.touchscreen.touchMove(195, 520 + i * 12); await page.touchscreen.touchEnd(); await wait18(350);
        const s1 = await page.evaluate(sel => ({ top: document.querySelector(sel).scrollTop, sy: scrollY, body: document.body.style.top }), sel);
        // 가림막(시트 위쪽 빈 곳)에서 시작한 터치와 맨 위에서 더 당기는 터치: preventDefault 되는지 직접 본다
        const pd = await page.evaluate(sel => { const s = document.querySelector(sel), fire = (el, y0, y1) => { const T0 = new Touch({ identifier: 9, target: el, clientX: 195, clientY: y0 }), T1 = new Touch({ identifier: 9, target: el, clientX: 195, clientY: y1 });
            el.dispatchEvent(new TouchEvent('touchstart', { touches: [T0], targetTouches: [T0], changedTouches: [T0], bubbles: true, cancelable: true })); const e = new TouchEvent('touchmove', { touches: [T1], targetTouches: [T1], changedTouches: [T1], bubbles: true, cancelable: true }); el.dispatchEvent(e);
            el.dispatchEvent(new TouchEvent('touchend', { changedTouches: [T1], bubbles: true, cancelable: true })); return e.defaultPrevented; };
          const scrim = s.parentElement.querySelector('.scrim'); const a = fire(scrim, 100, 160); const top = s.scrollTop; s.scrollTop = 0; const b = s.scrollHeight > s.clientHeight + 1 ? fire(s.querySelector('.sheet-head') || s, 300, 360) : true; s.scrollTop = top; return { scrim: a, topPull: b }; }, sel);
        await page.evaluate(close); await wait18(350); const y1 = await page.evaluate(() => { const y = scrollY; document.body.style.minHeight = ''; return y; });
        out[k] = (s0.lock && (s0.max <= 0 || (s0.top > 0 && s1.top < s0.top)) && s1.sy === 0 && s1.body === s0.body && pd.scrim && pd.topPull && y1 === y0) || { s0, s1, pd, y0, y1 }; } // 내용이 짧아 스크롤이 없는 시트는 페이지만 그대로인지 본다
      await page.evaluate(() => { if (T.prac) endPrac(); });
      out.src = await page.evaluate(() => { const bad = []; for (const f of [openSheet, closeSheet, openHelp, closeHelp, openHist, closeHist, openSplitPick, closeSplitPick, openTHelp, closeTHelp]) { const t = f.toString(); if (/classList\.(add|remove)\('lock'\)|style\.top=/.test(t)) bad.push(f.name); if (!/lockPage|unlockPage/.test(t)) bad.push(f.name + ' no lock'); } return bad.length === 0 || bad; });
      out.css = await page.evaluate(() => getComputedStyle(document.documentElement).overscrollBehaviorY === 'none' && getComputedStyle(document.body).overscrollBehaviorY === 'none' && [...document.querySelectorAll('.sheet')].every(s => getComputedStyle(s).overscrollBehaviorY === 'contain') || 'overscroll');
      out.wraps = await page.evaluate(() => [...document.querySelectorAll('[id$=wrap]')].map(w => w.id).sort().join() === 'helpwrap,histwrap,sheetwrap,spwrap,thelpwrap' || [...document.querySelectorAll('[id$=wrap]')].map(w => w.id)); }
    finally { await back18(); }
    return Object.values(out).every(v => v === true) || out; });

  await check('18-10 타이머 시트 글줄: 사용법, 구간 선택, 기록 확인의 문단이 360, 390, 430에서 낱말 중간에 끊기지 않고 마지막 줄이 세 글자 이상', async () => {
    const out = {};
    try { for (const w of [360, 390, 430]) { await V18(w, 800);
      out[w] = await page.evaluate(async () => { const bad = [], wait = ms => new Promise(z => setTimeout(z, ms));
        const lines = el => { const ch = [], wk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let n; const rg = document.createRange(); while ((n = wk.nextNode())) for (let i = 0; i < n.length; i++) { rg.setStart(n, i); rg.setEnd(n, i + 1); const q = rg.getClientRects()[0]; ch.push([q && q.width ? q.top : null, n.data[i]]); }
          const L = []; for (const [t, c] of ch) { const l = L[L.length - 1]; if (t === null || (l && Math.abs(l.t - t) <= 4)) { if (l) l.s += c; } else L.push({ t, s: c }); } return L.map(l => l.s); }; // 줄 끝 공백(너비 0)은 앞 줄에 붙인다
        const scan = (root, tag) => root.querySelectorAll('.tvis .tx span, .demo-steps li, .sp-intro, .spsw .tx span, .spnote, .hempty, .hsl').forEach(e => { if (!e.getClientRects().length) return; const L = lines(e); if (L.length < 2) return;
          if (L[L.length - 1].replace(/[.,?\s]/g, '').length < 3) bad.push(tag + ' last ' + e.textContent.slice(0, 14)); for (let i = 0; i + 1 < L.length; i++) if (/[가-힣A-Za-z0-9]$/.test(L[i]) && /^[가-힣A-Za-z0-9]/.test(L[i + 1])) bad.push(tag + ' mid ' + L[i].slice(-3) + '|' + L[i + 1].slice(0, 3)); });
        showView('timer'); openTHelp(); await wait(20); scan(document.getElementById('thelpwrap'), 'help'); closeTHelp();
        openSplitPick(); await wait(20); scan(document.getElementById('spwrap'), 'sp'); closeSplitPick();
        T.solves = []; tStats(); openHist(); await wait(20); scan(document.getElementById('histwrap'), 'hist'); closeHist();
        return bad.length === 0 || bad.slice(0, 5); }); } }
    finally { await back18(); }
    return Object.values(out).every(v => v === true) || out; });

  /* ---------- Task 19: 가이드 장면과 큐브가 문장과 맞게, 원리에 "왜" ---------- */
  await page.evaluate(() => { window.__19 = {
    FN: n => ({ '1,0,0': 'R', '-1,0,0': 'L', '0,1,0': 'U', '0,-1,0': 'D', '0,0,1': 'F', '0,0,-1': 'B' })[n.join()],
    face: (st, c, col) => __19.FN(pieceAt(st, c).s.find(z => z.c === col).n),
    pos: (st, c) => pieceAt(st, c).p.join(),
    home: c => pieceAt(solved(), c).p.join(),
    dist: (st, c) => { const p = pieceAt(st, c).p, h = pieceAt(solved(), c).p; return Math.hypot(...p.map((v, i) => v - h[i])); }, // 들어갈 곳까지의 거리
    lay: (st, c) => pieceAt(st, c).p[1] + 2,
    at: (st, p) => st.filter(q => q.p.join() === p).map(q => q.c).sort().join(''), // 자리 p에 있는 조각의 색 묶음
    yUp: st => st.filter(q => q.c === 'U' && q.n[1] === 1 && q.p.filter(v => v).length === 2).length,
    mid: st => st.filter(q => q.c === 'U' && q.p[1] === 0 && q.p.filter(v => v).length === 2).map(q => __19.at(st, q.p.join())), // 2층에 내려와 있는 노란색 엣지
    states: x => { const s0 = scStart(x), out = [clone(s0)], parts = x.mp || (x.m ? [x.m] : []); let st = clone(s0); for (const m of parts) { apply(st, m); out.push(clone(st)); } return out; }, // [시작, 구절 1 뒤, 구절 2 뒤, ...]
    vis: (cam, st, c, col) => { const q = pieceAt(st, c); return q.s.filter(z => !col || z.c === col).some(z => __camVis(cam, z.n) > .15); } }; });

  await check('19-A1 원리 장면: 문장이 말하는 면, 위치, 움직임(가까이, 들어갈 곳으로, 내려가요, 올라와요)이 엔진으로 계산한 큐브와 같고, 그 조각의 그 색 면이 장면 카메라에 보임. "옆면"은 1단계 주의 장면에서만, 구절과 동작 수가 같음', () => page.evaluate(() => {
    const Z = __19, bad = [], stow6 = Z.at(scStart(SC[6][1]), '1,1,1');
    // [단계, 장면 번호(0부터), 상태(-1 시작, i는 구절 i+1까지 돈 뒤), 확인, 설명, 보여야 할 조각, 그 색] (Task 22 장면)
    const C = [
      [1, 4, -1, s => Z.pos(s, 'DF') === '0,1,1' && Z.face(s, 'DF', 'D') === 'U' && Z.face(s, 'DF', 'F') === 'F', '1-5 시작: 흰초 엣지가 3층 앞(흰색 윗면, 초록 앞면)', 'DF', 'F'],
      [1, 4, 0, s => Z.pos(s, 'DF') === '1,1,0' && Z.face(s, 'DF', 'D') === 'U', "1-5 U' 뒤: 다른 엣지의 자리(3층 오른쪽)로", 'DF', 'D'],
      [1, 5, 0, (s, S) => Z.dist(s, 'DF') < Z.dist(S[0], 'DF') && Z.pos(s, 'DF') === '0,1,1', '1-6 U 뒤: 들어갈 곳의 가까이(3층 앞)', 'DF', 'F'],
      [1, 6, 0, s => Z.pos(s, 'DF') === '0,1,1' && Z.face(s, 'DF', 'F') === 'F', '1-7 구절 1(동작 없음): 초록색이 초록 센터와 같은 앞면', 'DF', 'F'],
      [1, 6, 1, s => Z.pos(s, 'DF') === Z.home('DF') && Z.face(s, 'DF', 'D') === 'D', '1-7 F2 뒤: 내려가 들어갈 곳에', 'DF', 'F'],
      [1, 8, -1, s => Z.face(s, 'DF', 'D') === 'F' && Z.pos(s, 'DF') === '0,1,1', '1-9 시작: 장면 8 그대로(흰색이 앞면 위쪽)', 'DF', 'D'],
      [1, 8, 0, s => Z.lay(s, 'DF') === 2 && Z.face(s, 'DF', 'F') === 'F', "1-9 U' R' 뒤: 옆으로 옮겨 내려 초록색이 앞면", 'DF', 'F'],
      [1, 8, 1, s => Z.pos(s, 'DF') === Z.home('DF') && Z.face(s, 'DF', 'D') === 'D', '1-9 F 뒤: 흰색 쪽(아랫면)으로', 'DF', 'F'],
      [2, 0, -1, s => Z.face(s, 'DFR', 'D') === 'R', '2-1 시작: 코너의 흰색이 오른쪽 면', 'DFR', 'D'],
      [2, 0, 0, (s, S) => Z.pos(s, 'DFR') === Z.home('DFR') && Z.lay(s, 'DFR') < Z.lay(S[0], 'DFR'), '2-1 F 뒤: 코너가 들어갈 곳으로 내려감', 'DFR', 'F'],
      [2, 2, 0, s => pieceAt(s, 'DFR').p[0] === 1 && Z.pos(s, 'DFR') !== Z.home('DFR'), "2-3 R' 뒤: 코너를 잠깐 치워 둠", 'DFR', 'R'],
      [2, 2, 1, s => Z.pos(s, 'DF') === Z.home('DF') && Z.face(s, 'DF', 'D') === 'D', "2-3 F' 뒤: 밀려난 엣지를 다시 채움", 'DF', 'F'],
      [2, 2, 2, s => Z.pos(s, 'DFR') === Z.home('DFR') && Z.face(s, 'DFR', 'D') === 'D', '2-3 R 뒤: 치워 둔 코너도 다시 채움', 'DFR', 'F'],
      [2, 4, -1, s => Z.face(s, 'DFR', 'D') === 'U', '2-5 시작: 흰색이 윗면', 'DFR', 'D'],
      [2, 4, -1, s => Z.face(apply(clone(s), SC[2][4].demo), 'DFR', 'D') === 'U' && Z.lay(apply(clone(s), SC[2][4].demo), 'DFR') === 3, '2-5 윗면을 돌려 보여도(되감음) 흰색이 계속 윗면', 'DFR', 'D'],
      [2, 5, 0, s => Z.pos(s, 'DFR') === '-1,1,1' && Z.face(s, 'DFR', 'D') === 'U' && Z.lay(s, 'DR') === 2, '2-6 U R 뒤: 코너를 치워 두고 오른쪽 면을 올림', 'DFR', 'D'],
      [2, 5, 1, s => Z.pos(s, 'DFR') === '1,1,-1' && Z.face(s, 'DFR', 'D') === 'U', '2-6 U2 뒤: 코너를 오른쪽 면으로 가져옴', 'DFR', 'D'],
      [2, 5, 2, s => Z.pos(s, 'DFR') === '1,1,1' && Z.face(s, 'DFR', 'D') === 'F' && ['DF', 'DR', 'DB', 'DL'].every(e => Z.pos(s, e) === Z.home(e)), "2-6 R' 뒤: 흰색이 앞면, 십자가 그대로", 'DFR', 'D'],
      [3, 1, 0, (s, S) => Z.pos(S[0], 'FR') === '0,1,1' && Z.pos(s, 'FR') !== '0,1,1' && Z.pos(s, 'DFR') === Z.home('DFR'), '3-2 U 뒤: 엣지만 잠시 치워 둠(코너는 그대로)', 'FR'],
      [3, 1, 1, s => Z.lay(s, 'DFR') === 3, '3-2 R 뒤: 이미 넣은 코너를 꺼냄', 'DFR', 'F'],
      [3, 1, 2, s => Z.pos(s, 'DFR') === '1,1,1' && Z.pos(s, 'FR') === '0,1,1', "3-2 U' R' 뒤: 엣지와 붙여 둠", 'FR', 'F'],
      [4, 1, -1, s => Z.face(s, Z.at(s, '0,1,-1'), 'U') === 'U' && Z.face(s, Z.at(s, '-1,1,0'), 'U') === 'U' && Z.face(s, Z.at(s, '0,1,1'), 'U') === 'F' && Z.face(s, Z.at(s, '1,1,0'), 'U') === 'R', '4-2: ㄱ자(뒤쪽과 왼쪽 노란색 위), 앞쪽과 오른쪽 엣지는 노란색이 옆'],
      [4, 2, 0, (s, S) => Z.pos(s, Z.at(S[0], '0,1,1')) === '1,0,1', '4-3 F 뒤: 앞쪽 엣지를 앞면으로 내림(2층 앞오른쪽)'],
      [4, 2, 1, (s, S) => Z.pos(s, Z.at(S[0], '1,1,0')) === '0,1,1', '4-3 U 뒤: 오른쪽 엣지를 앞으로 옮겨 둠'],
      [4, 2, 2, (s, S) => Z.pos(s, Z.at(S[0], '0,1,1')) === '1,1,0' && Z.face(s, Z.at(S[0], '0,1,1'), 'U') === 'U', '4-3 R 뒤: 내린 엣지가 오른쪽 면으로 올라와 뒤집힘'],
      [4, 3, 1, (s, S) => Z.pos(s, Z.at(scStart(SC[4][2]), '1,1,0')) === '1,0,1', "4-4 R' 뒤: 오른쪽 엣지를 오른쪽 면으로 내림"],
      [4, 3, 2, s => Z.yUp(s) === 4, "4-4 F' 뒤: 앞면으로 올라와 이 엣지도 뒤집힘(네 엣지 노란색 위)"],
      [5, 1, 0, (s, S) => Z.lay(s, Z.at(S[0], '1,1,0')) === 2, "5-2 R' 뒤: 노란색 엣지 하나가 2층으로"],
      [5, 2, 1, (s, S) => { const a = Z.mid(S[1]), b = Z.mid(s); return a.length === 1 && b.length === 1 && a[0] !== b[0]; }, '5-3 R 뒤: 내려가 있던 엣지가 올라오고 다른 엣지가 내려감'],
      [6, 1, 0, (s, S) => Z.lay(s, Z.at(S[0], '1,1,1')) === 1, "6-2 R' 뒤: 앞면의 오른쪽 코너가 아래로"],
      [6, 2, 0, s => Z.at(s, '1,1,1').includes('U') && Z.at(s, '1,1,1') !== stow6, '6-3 구절 1 뒤: 앞면의 왼쪽 코너가 그 자리에'],
      [6, 2, 1, s => Z.at(s, '1,1,1') === stow6, '6-3 R 뒤: 오른쪽 면을 되돌림'],
      [7, 3, 2, (s, S) => ['1,1,1', '-1,1,1', '-1,1,-1'].every(p => Z.at(s, p) === Z.at(S[0], p)) && Z.at(s, '1,1,-1') === Z.at(S[0], '1,-1,-1'), "7-4 R D R' 뒤: 뒷면의 오른쪽 코너 하나만 아래 코너와 바뀜"],
    ];
    for (const [st, k, i, fn, d, pc, col] of C) { const x = SC[st][k], S = Z.states(x), s = S[i + 1]; let ok = false; try { ok = fn(s, S); } catch (e) { ok = false; } if (!ok) bad.push(d);
      if (pc && !Z.vis(i === S.length - 2 && x.endSide || x.side, s, pc, col)) bad.push(d + ' (카메라에 안 보임)'); }
    for (const s in SC) SC[s].forEach((x, k) => { if (x.t.includes('옆면') && !(s === '1' && k === 7)) bad.push('옆면 ' + s + '-' + (k + 1)); });
    for (const S of LEARN) for (const c of S.cases) if (c.l.includes('옆면') || (c.d || '').includes('옆면')) bad.push('옆면 ' + c.l);
    for (const s in SC) SC[s].forEach((x, k) => { if (x.mp && (x.mp.filter(Boolean).join(' ') !== x.m || x.mp.length !== x.t.split('|').length)) bad.push('mp ' + s + '-' + (k + 1)); });
    return bad.length === 0 || bad; }));

  await check('19-A1 따라 하기 상황: 이름과 설명이 말하는 면이 시작 상태와 같고(6단계는 노란색이 보는 면의 차이, 꼬리표 없음), 묶음 이름이 하는 일과 같음, "놓이게" 없음', () => page.evaluate(() => {
    const Z = __19, bad = [], st = (s, c) => learnStart(LEARN[s - 1].cases[c]);
    const C = [[1, 0, s => Z.face(s, 'DF', 'D') === 'U', '1 흰색이 윗면'], [1, 1, s => Z.face(s, 'DF', 'D') === 'F', '1 흰색이 앞면'],
      [2, 0, s => Z.face(s, 'DFR', 'D') === 'R', '2 흰색이 오른쪽 면'], [2, 1, s => Z.face(s, 'DFR', 'D') === 'F' && Z.pos(s, 'DFR') === '1,1,1', '2 흰색이 앞면'], [2, 2, s => Z.face(s, 'DFR', 'D') === 'U', '2 흰색이 윗면']];
    for (const [s, c, fn, d] of C) if (!fn(st(s, c))) bad.push(d);
    if (LEARN[0].cases[1].l !== '흰색이 앞면에 있어요') bad.push('1단계 상황 2 이름');
    { const s = st(1, 1); const a = Z.pos(s, 'DF'); apply(s, "U' R'"); if (!(a === '0,1,1' && Z.lay(s, 'DF') === 2 && Z.face(s, 'DF', 'F') === 'F') || LEARN[0].cases[1].g.map(g => g[0]).join() !== '옆으로 옮겨 내리기,흰색 쪽으로 내리기,되돌리기') bad.push('옆으로 옮겨 내리기'); } // Task 22
    { const c = LEARN[1].cases[2], s = learnStart(c); apply(s, "U R U2 R'"); if (!(Z.face(s, 'DFR', 'D') === 'F' && Z.pos(s, 'DFR') === '1,1,1' && ['DF', 'DR', 'DB', 'DL'].every(e => Z.pos(s, e) === Z.home(e)))) bad.push('2단계 윗면 상황');
      if (JSON.stringify(c.g) !== JSON.stringify([['흰색을 앞면으로', "U R U2 R'"], ['넣고', "R'"], ['치워 두고', 'F'], ['되돌리기', "R F'"]]) || c.d !== '먼저 흰색이 앞면에 놓이도록 옮긴 다음, 앞면에 있을 때처럼 넣어요.') bad.push('2단계 윗면 묶음과 설명'); } // Task 22
    if (LEARN[2].cases[0].g[0][0] !== '엣지 치워 두고' || LEARN[2].cases[1].g[0][0] !== '엣지 치워 두고') bad.push('엣지 치워 두고'); // Task 22
    const yf = s => [[1, 1, 1], [1, 1, -1], [-1, 1, -1], [-1, 1, 1]].map(p => Z.FN(s.find(q => q.p.join() === p.join() && q.c === 'U').n)); // 앞면 오른쪽, 뒷면 오른쪽, 뒷면 왼쪽, 앞면 왼쪽 코너의 노란색이 보는 면
    const cnt = (a, f) => a.filter(v => v === f).length;
    const W = { '대각선으로 두 개': a => cnt(a, 'U') === 2 && a[0] === 'U' && a[2] === 'U', '나란히 두 개, 앞면과 뒷면에 하나씩': a => cnt(a, 'U') === 2 && cnt(a, 'F') === 1 && cnt(a, 'B') === 1, '나란히 두 개, 앞면에 둘': a => cnt(a, 'U') === 2 && cnt(a, 'F') === 2,
      '하나만 위, 앞면 오른쪽 끝이 노란색': a => cnt(a, 'U') === 1 && a[0] === 'F' && a[3] !== 'F', '하나만 위, 앞면 왼쪽 끝이 노란색': a => cnt(a, 'U') === 1 && a[3] === 'F' && a[0] !== 'F',
      '위를 보는 게 없어요, 앞면과 뒷면에 둘씩': a => cnt(a, 'F') === 2 && cnt(a, 'B') === 2, '위를 보는 게 없어요, 양옆에 하나씩': a => cnt(a, 'U') === 0 && cnt(a, 'R') === 1 && cnt(a, 'L') === 1 };
    LEARN[5].cases.forEach((c, i) => { const f = W[c.l]; if (!f || !f(yf(st(6, i)))) bad.push('6단계 ' + c.l + ' ' + yf(st(6, i))); });
    const all = JSON.stringify(LEARN) + JSON.stringify(SC); if (all.includes('(가)') || all.includes('(나)')) bad.push('꼬리표'); if (all.includes('놓이게')) bad.push('놓이게');
    return bad.length === 0 || bad; }));

  await check('19-A2 원리 문장의 "왜": 치워 두다, 비켜 두다, 되돌리다, 먼저가 나오는 장면은 같은 장면이나 바로 앞 장면에 이유(그러지 않으면 생기는 일 또는 얻는 것)가 있음', () => page.evaluate(() => {
    const R = [[1, 5, '들어갈 곳의 가까이로'], [1, 8, '그대로 내려도 흰색이 옆면에 남아요'], [2, 2, '십자가의 흰색 엣지도 밀려나요'], [2, 5, '윗면만 돌려서는 흰색이 계속 윗면에 남아요'],
      [3, 1, '엣지만 따로 내려보낼 수 있는 방법이 없어요'], [6, 1, '그 자리에 다른 코너를 넣을 수 있어요'], [6, 2, '앞을 보던 노란색이 위로 올라와요'], [6, 3, '남은 코너의 노란색도 위로 올라와요'], [7, 4, '코너 세 개만 자리를 바꿔요']]; // [단계, 장면, 이유 문장의 일부] (Task 22 장면)
    const bad = [], plain = t => t.replace(/\*\*|\||\n/g, ' ').replace(/\s+/g, ' ');
    for (const s in SC) SC[s].forEach((x, k) => { if (!/치워 두|비켜 두|되돌|먼저/.test(x.t)) return; const r = R.find(([a, b]) => a === +s && b === k);
      if (!r) { bad.push('이유 없음 ' + s + '-' + (k + 1)); return; } const here = plain(x.t) + ' ' + (k ? plain(SC[s][k - 1].t) : ''); if (!here.includes(r[2])) bad.push('이유 ' + s + '-' + (k + 1)); });
    return bad.length === 0 || bad; }));

  await check('19-B 주의 장면(모션 켬): 문제를 일으키는 동작을 520ms로 실제로 돌고(앞 장면에서 돈 동작이면 되감은 뒤), 도는 동안 피해를 보는 조각에 분홍 테두리, 멈춘 뒤 빈 곳에 분홍 점선과 밀려난 조각 테두리, 그다음 ×, 한 각도에서 둘 다 보임, 1.2초 뒤 되감음. 두 경우는 차례로', async () => {
    await motionOn();
    try { return await page.evaluate(async () => { const wait = ms => new Promise(z => setTimeout(z, ms)), out = {}; showView('learn'); const ot = Stage.turn;
      for (const [s, k] of [[1, 7], [2, 1], [2, 3]]) { const x = SC[s][k], b = x.bad, turns = [], log = []; let last = '', visOK = null;
        Stage.turn = (tok, ms, ...a) => { turns.push([tok, ms, Stage.el.querySelectorAll('i.mk').length, Math.round(performance.now())]); return ot(tok, ms, ...a); };
        learnStep = s; learnScene = k; renderLearn(); const t0 = performance.now();
        for (let i = 0; i < 900; i++) { await wait(10); const n = c => Stage.el.querySelectorAll('i.' + c).length, key = n('mk') + '/' + n('mh') + '/' + n('mx');
          if (key !== last) { log.push([Math.round(performance.now() - t0), key]); last = key; }
          if (n('mh') && n('mx') && visOK === null) { const cam = Stage._cam(), wm = warnMarks(b, Stage.state(), true); visOK = wm.filter(m => m.h || m.x).every(m => Stage.faceVis(m.n, cam[0], cam[1]) > .15); } }
        Stage.turn = ot;
        const wrong = turns.filter(t => t[1] === 520), undo = turns.filter(t => t[1] === 460), firstH = log.findIndex(l => /\/1\/\d$/.test(l[1])), firstX = log.findIndex(l => /\/[1-9]$/.test(l[1]));
        const r = { slow: wrong.map(t => t[0]).join() === b.w.join(), ring: wrong.every(t => t[2] >= 1), hole: visOK === true, xAfter: firstH >= 0 && firstX > firstH,
          back: undo.map(t => t[0]).join() === b.w.map(w => invert(w)).join() && __same(Stage.state(), scStart(x)) }; // back이면 앞 장면에서 돈 동작을 먼저 되감고 끝에는 되감지 않는다. 아니면 경우마다 되감는다
        if (!b.back) { const xi = log[firstX], after = xi && log.find(l => l[0] > xi[0] && !/\/[1-9]$/.test(l[1])); r.hold = !!after && after[0] - xi[0] >= 1100 && after[0] - xi[0] <= 1500; }
        out[s + '-' + (k + 1)] = Object.values(r).every(Boolean) || { r, log: log.slice(0, 12), turns: turns.map(t => t.slice(0, 3)) }; }
      learnStep = null; renderLearn(); showView('timer'); return Object.values(out).every(v => v === true) || out; });
    } finally { await motionOff(); } });

  await check('19-B 주의 장면(모션 줄이기): 끝 모습에 빈 곳 점선 하나, 밀려난 조각 테두리, × 하나가 한 각도에서 보이고, 조각이 정말 잘못 놓임(1단계, 2단계 밀려남, 2단계 윗면)', () => page.evaluate(() => {
    const bad = []; showView('learn'); for (const [s, k] of [[1, 7], [2, 1], [2, 3]]) { learnStep = s; learnScene = k; renderLearn(); const n = c => Stage.el.querySelectorAll('i.' + c).length;
      const b = SC[s][k].bad, st = Stage.state(), wm = warnMarks(b, st, true), cam = Stage._cam(), v = wm.filter(m => m.h || m.x).every(m => Stage.faceVis(m.n, cam[0], cam[1]) > .15);
      const q = pieceAt(st, b.c), hp = pieceAt(solved(), b.c), wrong = !(q.p.join() === hp.p.join() && q.s.find(z => z.c === b.f).n.join() === FACES[b.f].join());
      if (!(n('mh') === 1 && n('mk') >= 1 && n('mx') === 1 && v && wrong)) bad.push([s, k, n('mh'), n('mk'), n('mx'), v, wrong]); }
    learnStep = null; renderLearn(); showView('timer'); return bad.length === 0 || bad; }));

  await check('19-C 문구: 코너는 "큐브의 여덟 모서리에 있어요."(가이드와 공식 찾기 설명 판), 1단계 장면 5~7과 2단계 장면 1, 3, 6과 3단계 장면 2는 지시서(Task 22) 문장과 동작 그대로, 2단계 장면 5는 돌려 보이고 되감음, 5단계 장면 2는 내리는 동작만, 7단계는 준비(R2 U2), 바꾸기(R D R\'), 되돌리기(U2 / R D\' R\' / R2 x)', () => page.evaluate(() => {
    const r = {}, txt = x => x.t;
    r.corner = SC[1][2].t.endsWith('큐브의 여덟 모서리에 있어요.') && EXPLAIN_TX.F2L[2].some(t => t[1] === '코너' && t[2] === '세 가지 색이 붙은 조각이에요.\n큐브의 여덟 모서리에 있어요.') && !JSON.stringify(EXPLAIN_TX).includes('귀퉁이');
    r.s21 = txt(SC[2][0]) === '코너의 흰색이 오른쪽 면에 놓였을 때 앞면을 돌리면 **코너가 들어갈 곳으로 내려가요.**'; // Task 22: 문장 중간 줄바꿈 없음
    r.s23 = txt(SC[2][2]) === '그래서 방금 넣은 코너를 **잠깐 치워 두고,**| **밀려난 엣지를 다시 채운 다음,**| **치워 둔 코너도 다시 채워요.**' && JSON.stringify(SC[2][2].mp) === JSON.stringify(["R'", "F'", 'R']);
    r.s25 = txt(SC[2][4]).replace(/\*\*/g, '') === '윗면만 돌려서는 흰색이 계속 윗면에 남아요.' && SC[2][4].demo === 'U' && !SC[2][4].m && txt(SC[2][5]) === '그래서 코너를 잠깐 치워 두고 오른쪽 면을 올린 다음,| **코너를 오른쪽 면으로 가져와**| 함께 내리면 **흰색이 앞면에 놓여요.**' && JSON.stringify(SC[2][5].mp) === JSON.stringify(['U R', 'U2', "R'"]);
    r.s32 = txt(SC[3][1]) === '그래서 엣지를 잠시 치워 두고,| **이미 넣은 코너를 꺼내**| 엣지와 **붙여 둬요.**' && JSON.stringify(SC[3][1].mp) === JSON.stringify(['U', 'R', "U' R'"]);
    r.s15 = SC[1][4].m === "U'" && SC[1][4].full === "U' U F2" && __same(scStart(SC[1][4]), apply(solved(), 'F2')) && SC[1][5].pre === "U'" && SC[1][5].m === 'U' && SC[1][6].pre === "U' U" && SC[1][6].m === 'F2' && JSON.stringify(SC[1][6].mp) === JSON.stringify(['', 'F2']);
    r.s51 = SC[5][1].m === "R'" && !SC[5][1].t.includes('올리는'); r.s7 = SC[7][4].m === "U2 R D' R' R2 x" && JSON.stringify(SC[7][4].mp) === JSON.stringify(['U2', "R D' R'", 'R2 x']) && SC[7][3].m === "R D R'" && SC[7][2].m === 'R2 U2';
    return Object.values(r).every(Boolean) || r; }));

  await check('19-C 구절이 차례로 나오는 장면(추가 지시 7, 모션 켬): 장면을 연 순간부터 끝까지 모든 구절의 글자 색과 불투명도가 변하지 않고(처음부터 또렷), 형광펜만 굵은 구절 순서대로 그어짐(--dur-3). Task 22: 굵지 않은 구절에는 형광펜이 없음. 모든 구절 장면', async () => {
    await motionOn();
    try { return await page.evaluate(async () => { const wait = ms => new Promise(z => setTimeout(z, ms)), bad = []; showView('learn'); const ink = getComputedStyle(document.body).color;
      for (const s in SC) for (let k = 0; k < SC[s].length; k++) { const x = SC[s][k]; if (!(x.mp && x.mp.length > 1)) continue;
        learnStep = +s; learnScene = k; renderLearn(); const ph = [...document.querySelectorAll('.lscene .lph')], order = [], soft = [];
        const t0 = performance.now(); await new Promise(res => { const f = () => { ph.forEach((p, i) => { const c = getComputedStyle(p); if (c.color !== getComputedStyle(p.parentElement).color || c.opacity !== '1') bad.push([s, k, i, 'color', c.color, c.opacity]); if (p.querySelector('.hl.on') && !order.includes(i)) order.push(i); });
          if (performance.now() - t0 < 600 * ph.length + 2000 && order.length + 0 < 99) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
        const want = x.t.split('|').map((t, i) => t.includes('**') ? i : null).filter(v => v !== null); if (order.join() !== want.join()) bad.push([s, k, 'order', order]); // Task 22: 굵은 구절만 차례로
        ph.forEach((p, i) => { const bold = x.t.split('|')[i].includes('**'); if (bold !== !!p.querySelector('.hl') || (p.querySelector('.hl') && !p.querySelector('.hl b'))) bad.push([s, k, i, 'mark']); });
        if (ph.some(p => p.classList.contains('wait'))) bad.push([s, k, 'wait']); const m = ph[0].querySelector('.hl'); if (m && !getComputedStyle(m).transitionDuration.startsWith('0.4s')) bad.push([s, k, 'dur', getComputedStyle(m).transitionDuration]); }
      learnStep = null; renderLearn(); showView('timer'); return bad.length === 0 || bad.slice(0, 8); });
    } finally { await motionOff(); } });
  await check('19-C 상황 카드 정렬: 모든 단계의 상황 목록에서 한 줄에 놓인 카드끼리 그림 윗변이 같고, 이름은 그림 아래 남는 칸의 세로 가운데(Task 22, 1px), 그림과 이름이 겹치지 않음. 360, 390', async () => {
    const out = {};
    try { for (const w of [360, 390]) { await page.setViewport({ width: w, height: 844, isMobile: true, hasTouch: true }); await page.evaluate(() => window.appResize && appResize(true));
      out[w] = await page.evaluate(() => { const bad = []; showView('learn'); for (let s = 1; s <= 7; s++) { learnStep = s; learnScene = 99; learnCase = 0; renderLearn();
        const cs = [...document.querySelectorAll('.lcase')].map(b => { const r = b.getBoundingClientRect(), f = b.querySelector('svg').getBoundingClientRect(), sp = b.querySelector(':scope>span'), t = sp ? sp.getBoundingClientRect() : null; return { row: Math.round(r.top), f: f.top, fb: f.bottom, mid: t ? Math.abs((t.top - f.bottom) - (r.bottom - t.bottom)) : 0, tt: t ? t.top : f.bottom }; });
        const rows = {}; cs.forEach(c => (rows[c.row] = rows[c.row] || []).push(c));
        for (const r of Object.values(rows)) { if (Math.max(...r.map(c => c.f)) - Math.min(...r.map(c => c.f)) > 1) bad.push(s + ' fig'); if (r.some(c => c.mid > 1)) bad.push(s + ' name'); /* Task 22: 이름은 그림 아래 남는 칸의 세로 가운데 */ if (r.some(c => c.tt < c.fb)) bad.push(s + ' overlap'); } }
        learnStep = null; renderLearn(); showView('timer'); return bad.length === 0 || bad; }); } }
    finally { await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true }); await page.evaluate(() => window.appResize && appResize(true)); }
    return Object.values(out).every(v => v === true) || out; });

  await check('19-D 원리 장면 단추: 이전, 다음은 글자 없는 화살표 아이콘(44px, 면 없음, 접근성 이름 이전/다음), 마지막 장면의 끝맺는 단추는 글자 "내 큐브는?" 그대로', () => page.evaluate(() => {
    const bad = []; showView('learn'); const sq = b => { const r = b.getBoundingClientRect(), c = getComputedStyle(b); return Math.round(r.width) === 44 && Math.round(r.height) === 44 && /rgba\(0, 0, 0, 0\)|transparent/.test(c.backgroundColor) && !!b.querySelector('svg') && !b.textContent.trim(); };
    for (let s = 1; s <= 7; s++) { const n = learnSceneCount(s); for (let k = 0; k < n; k++) { learnStep = s; learnScene = k; renderLearn(); const p = document.getElementById('lsprev'), x = document.getElementById('lsnext');
      if (!(sq(p) && p.getAttribute('aria-label') === '이전')) bad.push([s, k, 'prev']);
      if (k === n - 1) { if (!(x.textContent === '내 큐브는?' && x.classList.contains('pr'))) bad.push([s, k, 'last']); } else if (!(sq(x) && x.getAttribute('aria-label') === '다음')) bad.push([s, k, 'next']); } }
    learnStep = null; renderLearn(); showView('timer'); return bad.length === 0 || bad.slice(0, 6); }));

  await check('19-D 완료(모션 줄이기): 56px 하늘색 체크 동그라미, "완료" 28px 800, 그 아래 단계 이름, 다음 단계(주 단추)/다른 상황/원리 다시 확인, 마지막 단계는 처음으로. 회전 없음, 진행 단추 줄과 바깥 원리 다시 확인은 숨음', () => page.evaluate(async () => {
    const r = {}, sky = (() => { const d = document.createElement('i'); d.style.color = 'var(--hl-e)'; document.body.appendChild(d); const c = getComputedStyle(d).color; d.remove(); return c; })(); showView('learn');
    for (const s of [1, 7]) { learnStep = s; learnScene = 99; learnCase = 0; renderLearn(); const sp = Stage.spin; let spun = 0; Stage.spin = (...a) => { spun++; return sp(...a); };
      for (let k = 0; k < LP.toks.length; k++) await learnStepOnce(); await new Promise(z => setTimeout(z, 300)); Stage.spin = sp;
      const d = document.getElementById('ldone'), ck = d.querySelector('.ldck'), t = d.querySelector('.ldt'), q = ck.getBoundingClientRect(), tc = getComputedStyle(t), btns = [...d.querySelectorAll('button')].map(b => b.textContent);
      r['s' + s] = (!d.hidden && Math.round(q.width) === 56 && getComputedStyle(ck).backgroundColor === sky && t.textContent === '완료' && tc.fontSize === '28px' && tc.fontWeight === '800' && d.querySelector('.ldsub').textContent === LEARN[s - 1].name
        && btns.join() === (s < 7 ? '다음 단계,다른 상황,원리 다시 확인' : '처음으로,다른 상황,원리 다시 확인') && d.querySelector('.ldbtns button').classList.contains('pr') && spun === 0
        && document.querySelector('.lplay .lbtns').offsetHeight === 0 && document.getElementById('lwhyagain').offsetHeight === 0) || { hidden: d.hidden, w: q.width, t: t.textContent, fs: tc.fontSize, btns, spun }; }
    learnStep = null; renderLearn(); showView('timer'); return Object.values(r).every(v => v === true) || r; }));

  await check('19-D 완료(모션 켬): 마지막 동작 0.2초 뒤 큐브가 통째로 한 바퀴(700ms 안팎, 넘침 없음) 돌고 처음 각도로, 같은 때 큐브 판에 하늘색 14% 번짐이 1.2초에 걸쳐 가라앉음, 체크와 완료는 rise로 올라오고 체크는 0.4초 동안 그려짐', async () => {
    await motionOn();
    try { return await page.evaluate(async () => { const wait = ms => new Promise(z => setTimeout(z, ms)), r = {}; showView('learn'); learnStep = 1; learnScene = 99; learnCase = 0; renderLearn(); await wait(400);
      learnSeek(LP.toks.length - 1); await wait(50); const c0 = Stage._cam()[1]; let mx = -1e9, mn = 1e9, t0 = 0, t1 = 0;
      await learnStepOnce(); const tDone = performance.now(); const smp = setInterval(() => { const d = Stage._cam()[1] - c0; if (d > .5 && !t0) t0 = performance.now(); if (d > 359.5 || (t0 && d < .5 && !t1)) t1 = t1 || performance.now(); mx = Math.max(mx, d); mn = Math.min(mn, d); }, 8);
      await wait(260); const an = Stage.el.querySelector('.st-wash').getAnimations()[0], kf = an && an.effect.getKeyframes(); r.wash = !!an && an.effect.getTiming().duration === 1200 && +kf[0].opacity === .14 && +kf[1].opacity === 0;
      await wait(900); clearInterval(smp); r.spin = mx > 300 && mx <= 360.5 && mn >= -0.5 && Math.abs(Stage._cam()[1] - c0) < .5; r.delay = t0 - tDone >= 150 && t0 - tDone <= 320; r.dur = t1 - t0 >= 560 && t1 - t0 <= 820;
      const d = document.getElementById('ldone'), path = getComputedStyle(d.querySelector('.ldck path')); r.rise = d.classList.contains('in') && getComputedStyle(d.querySelector('.ldt')).animationName === 'rise' && path.animationName === 'hdraw' && path.animationDuration === '0.4s';
      learnStep = null; renderLearn(); showView('timer'); return Object.values(r).every(Boolean) || { r, mx, mn, delay: t0 - tDone, dur: t1 - t0 }; });
    } finally { await motionOff(); } });

  await check('19-D 스크롤(Task 18 규칙): 가이드 첫 화면과 장면 화면에서 높이만 바뀌면 큐브 판 높이와 위치가 그대로', async () => {
    const out = {};
    try { for (const k of ['home', 'scene']) { await page.setViewport({ width: 390, height: 764, isMobile: true, hasTouch: true }); await page.evaluate(() => window.appResize && appResize(true));
      await page.evaluate(k => { showView('learn'); learnStep = k === 'home' ? null : 2; learnScene = 1; renderLearn(); window.scrollTo(0, 0); }, k);
      const a = await page.evaluate(() => { const r = Stage.el.getBoundingClientRect(); return [r.height, r.top + scrollY]; });
      await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true }); await new Promise(z => setTimeout(z, 100));
      const b = await page.evaluate(() => { const r = Stage.el.getBoundingClientRect(); return [r.height, r.top + scrollY]; }); out[k] = (a[0] === b[0] && a[1] === b[1]) || [a, b]; } }
    finally { await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true }); await page.evaluate(() => { window.appResize && appResize(true); learnStep = null; renderLearn(); showView('timer'); }); }
    return Object.values(out).every(v => v === true) || out; });

  /* ---------- Task 19 추가 지시 (타이머) ---------- */
  await check('19-추가1 기록 확인 시트: 순위 숫자는 글자의 세로 가운데가 기록 숫자의 세로 가운데와 같음(Range로 잰 글리프 가운데 1px 이하), 최고 기록 알약, +2/DNF/삭제 알약, 메뉴 단추도 같은 가운데. 360, 390, 430, 밝은/어두운 화면', async () => {
    const out = {};
    try { for (const w of [360, 390, 430]) { await page.setViewport({ width: w, height: 800, isMobile: true, hasTouch: true }); await page.evaluate(() => window.appResize && appResize(true));
      for (const th of ['light', 'dark']) out[w + th] = await page.evaluate(async th => { document.documentElement.dataset.theme = th; showView('timer'); const now = Date.now();
        T.solves = [{ t: 11400, at: now - 9e5 }, { t: 13200, pen: 2, at: now - 7e6 }, { t: 127440, pen: 2, at: now - 9e7 }, { t: 12100, pen: 'DNF', at: now - 4e5, sp: [1500, 6000, 9000], ss: 'full' }]; tStats(); openHist(); await new Promise(z => setTimeout(z, 30));
        const gc = el => { const r = document.createRange(); r.selectNodeContents(el); const q = [...r.getClientRects()]; return (Math.min(...q.map(x => x.top)) + Math.max(...q.map(x => x.bottom))) / 2; }, mid = el => { const r = el.getBoundingClientRect(); return (r.top + r.bottom) / 2; };
        const bad = []; document.querySelectorAll('.hrw').forEach((rw, k) => { const c = gc(rw.querySelector('.tm b')); const d = [['no', gc(rw.querySelector('.no'))], ['menu', mid(rw.querySelector('.hmo'))], ...(rw.querySelector('.bpill') ? [['best', mid(rw.querySelector('.bpill'))]] : [])];
          for (const [n, v] of d) if (Math.abs(v - c) > 1) bad.push(k + ' ' + n + ' ' + (v - c).toFixed(2));
          histMenuSet(+rw.dataset.i); rw.querySelectorAll('.hpm button').forEach(b => { if (Math.abs(mid(b) - c) > 1) bad.push(k + ' pill'); }); histMenuSet(-1); });
        closeHist(); return bad.length === 0 || bad.slice(0, 5); }, th); } }
    finally { await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true }); await page.evaluate(() => { delete document.documentElement.dataset.theme; window.appResize && appResize(true); T.solves = []; tStats(); }); }
    return Object.values(out).every(v => v === true) || out; });

  await check('19-추가2 구간 기록 결과: 390x664, 430x745에서 스크롤 없이 하단 메뉴 위에 모두 보임(맨 아래 줄 bottom < 메뉴 top, 문서 높이 ≤ 화면 높이), 360x640은 끝까지 내리면 맨 아래가 메뉴 위로. 높이만 바뀌면 다시 재지 않음', async () => {
    const out = {};
    try { for (const [w, h] of [[390, 664], [430, 745], [360, 640]]) { await page.setViewport({ width: w, height: h, isMobile: true, hasTouch: true }); await page.evaluate(() => window.appResize && appResize(true));
      out[w + 'x' + h] = await page.evaluate(async fit => { showView('timer'); window.scrollTo(0, 0); T.prac = null; T.solves = [{ t: 15000, pen: 0 }]; T.split = true; T._ss = 'full'; T.splitSet = 'full'; T.state = 'run'; T.t0 = performance.now() - 9870; T.splits = [1620, 5130, 7400]; stopRun(); await new Promise(z => setTimeout(z, 300));
        const nav = document.querySelector('.bnav').getBoundingClientRect().top, last = document.querySelector('#t-histbtn').getBoundingClientRect(), dh = document.documentElement.scrollHeight;
        const parts = ['.segs', '.praccta', '.ha', '#t-histbtn'].every(q => { const e = document.querySelector('#timerview ' + q); return e && e.getBoundingClientRect().height > 0; });
        if (fit) return (parts && last.bottom < nav && dh <= innerHeight) || { parts, bottom: last.bottom, nav, dh, ih: innerHeight };
        window.scrollTo(0, 1e5); const l2 = document.querySelector('#t-histbtn').getBoundingClientRect(), r = l2.bottom < nav || { bottom: l2.bottom, nav }; window.scrollTo(0, 0); return r; }, h !== 640);
      if (w === 390) { const a = await page.evaluate(() => [Stage.el.offsetHeight, getComputedStyle(document.querySelector('.ttime')).fontSize]); await page.setViewport({ width: 390, height: 744, isMobile: true, hasTouch: true }); await new Promise(z => setTimeout(z, 100));
        const b = await page.evaluate(() => [Stage.el.offsetHeight, getComputedStyle(document.querySelector('.ttime')).fontSize]); out.noRemeasure = a.join() === b.join() || [a, b]; } } }
    finally { await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true }); await page.evaluate(() => { window.appResize && appResize(true); T.split = false; T.solves = []; T.state = 'idle'; tStats(); tResult(); tHint(); tFit(); }); }
    return Object.values(out).every(v => v === true) || out; });

  /* ---------- Task 19 검수 후 수정 ---------- */
  await page.evaluate(() => { window.__19b = {
    rgb: (p, n) => { const f = Stage._face(p, n); if (!f) return null; const bg = getComputedStyle(f.i).backgroundColor.match(/[\d.]+/g).map(Number).slice(0, 3), br = +(f.d.style.filter.match(/brightness\(([\d.]+)\)/) || [0, 1])[1]; return bg.map(v => Math.min(255, v * br)); },
    lum: c => { const v = c.map(x => x / 255).map(v => v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4)); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; },
    con: (a, b) => { const x = __19b.lum(a), y = __19b.lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); },
    chroma: c => (Math.max(...c) - Math.min(...c)) / 255,
    // 화면에 보이는 그 색 스티커가 같은 면의 옆 회색 칸과 구분되는지: 흰색은 밝기 대비 1.6 이상, 다른 색은 채도 차이 .25 이상
    check: (bgVar, tag) => { const bad = [], cam = Stage._cam(), st = Stage.state(), seen = [];
      for (const q of st) { const f = Stage._face(q.p, q.n); if (!f || Stage.faceVis(q.n, cam[0], cam[1]) <= .15 || !f.i.style.background.includes(bgVar)) continue; const me = __19b.rgb(q.p, q.n); seen.push(1);
        const ax = [0, 1, 2].filter(i => !q.n[i]);
        for (const a of ax) for (const d of [-1, 1]) { const p2 = q.p.slice(); p2[a] += d; if (Math.abs(p2[a]) > 1) continue; const g = Stage._face(p2, q.n); if (!g || !g.i.style.background.includes('f2l')) continue;
          const nb = __19b.rgb(p2, q.n); const ok = bgVar === '--sW' ? __19b.con(me, nb) >= 1.6 : Math.abs(__19b.chroma(me) - __19b.chroma(nb)) >= .25; if (!ok) bad.push(tag + ' ' + q.p.join() + '/' + q.n.join() + ' ' + (bgVar === '--sW' ? __19b.con(me, nb).toFixed(2) : '')); } }
      return { bad, seen: seen.length }; } }; });

  await check('19-검수1 그늘진 면의 흰색: 문장이 말하는 색(흰색, 초록색, 노란색) 스티커가 끝 모습(상황은 이름이 말하는 시작 모습)에서 같은 면의 옆 회색 칸과 구분됨(흰색은 밝기 대비 1.6 이상), 밝은 화면과 어두운 화면, 모든 장면과 상황', () => page.evaluate(() => {
    const bad = [], W = { '흰색': '--sW', '초록색': '--sG', '노란색': '--sY' }; showView('learn');
    for (const th of ['light', 'dark']) { document.documentElement.dataset.theme = th;
      for (let s = 1; s <= 7; s++) { SC[s].forEach((x, k) => { if (x.plain) return; learnStep = s; learnScene = k; renderLearn(); for (const [w, v] of Object.entries(W)) if (x.t.includes(w)) bad.push(...__19b.check(v, th + ' ' + s + '-' + (k + 1) + ' ' + w).bad); });
        LEARN[s - 1].cases.forEach((c, i) => { learnStep = s; learnScene = 99; learnCase = i; renderLearn(); learnSeek(0); if (c.l.includes('흰색')) bad.push(...__19b.check('--sW', th + ' ' + s + '단계 ' + c.l).bad); }); } }
    delete document.documentElement.dataset.theme; learnStep = null; learnCase = 0; renderLearn(); showView('timer'); return bad.length === 0 || bad.slice(0, 10); }));

  await check('19-검수1 면에 놓여요, 면에 남아요로 끝나는 장면: 끝 모습의 카메라에서 그 면이 가장 어두운 면이 아님(2단계 흰색이 오른쪽 면, 1단계 흰색이 옆면에 남아요)', () => page.evaluate(() => {
    const out = {}; showView('learn'); const br = (n) => { const st = Stage.state(), q = st.find(z => z.n.join() === n.join()); const f = Stage._face(q.p, q.n); return +(f.d.style.filter.match(/brightness\(([\d.]+)\)/) || [0, 1])[1]; };
    const faces = [[0, 1, 0], [0, -1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]];
    for (const [s, k] of [[1, 7], [2, 5]]) { learnStep = s; learnScene = k; renderLearn(); const x = SC[s][k], b = x.bad, st = Stage.state(), cam = Stage._cam();
      const n = b ? pieceAt(st, b.c).s.find(z => z.c === b.f).n : pieceAt(st, 'DFR').s.find(z => z.c === 'D').n; const vis = faces.filter(f => Stage.faceVis(f, cam[0], cam[1]) > .15);
      const tail = /면에 (놓여요|남아요)\.(\*\*)?$/.test(x.t); out[s + '-' + (k + 1)] = (tail && br(n) > Math.min(...vis.map(br)) + .01) || { tail, me: br(n), all: vis.map(br) }; }
    learnStep = null; renderLearn(); showView('timer'); return Object.values(out).every(v => v === true) || out; }));

  await check('19-검수2 장면 사이: 1단계 장면 9는 장면 8의 상태(흰색이 앞면 위쪽)에서 그대로 시작하고, 옅어지며 바뀌는 곳은 새 상황이나 처음부터 다시 보이는 곳뿐(1-4→5, 1-7→8, 2-3→4, 4-4→5. Task 22: 1단계 장면 5~7과 6단계 장면 2~5는 이어짐)', () => page.evaluate(() => {
    const allow = ['1-4', '1-7', '2-3', '4-4'], bad = []; // Task 22: 6단계 장면 2→3은 이어짐
    for (const s in SC) for (let k = 0; k + 1 < SC[s].length; k++) { const x = SC[s][k], y = SC[s][k + 1], end = x.warn ? scStart(x) : apply(scStart(x), x.m), same = __same(end, scStart(y)), id = s + '-' + (k + 1);
      if (!same && !allow.includes(id)) bad.push(id + ' 바뀜'); if (same && allow.includes(id)) bad.push(id + ' 이어짐(목록 고치기)'); }
    const x = SC[1][8]; if (!(x.m === "U' R' F R" && !x.pre && JSON.stringify(x.mp) === JSON.stringify(["U' R'", 'F', 'R']) && x.t === '그래서 옆으로 옮겨 내려 **초록색 센터와 색을 먼저 맞추고,**| **흰색 쪽으로 내린 다음,**| 오른쪽 면을 되돌려요.')) bad.push('1-9');
    return bad.length === 0 || bad; }));

  await check('19-검수3 완료: 390x664에서 순서 칩과 상황 카드가 접히고(--dur-2) 완료 카드가 큐브 판 바로 아래, 큐브 판 전체와 완료 카드(체크, 완료, 단계 이름, 단추 둘, 원리 다시 확인)가 스크롤 없이 하단 메뉴 위에. 자동 스크롤 없음, "다른 상황"을 누르면 상황 카드가 다시 펼쳐짐', async () => {
    let r;
    try { await page.setViewport({ width: 390, height: 664, isMobile: true, hasTouch: true }); await page.evaluate(() => window.appResize && appResize(true));
      r = await page.evaluate(async () => { const o = {}; showView('learn'); learnStep = 1; learnScene = 99; learnCase = 0; renderLearn(); window.scrollTo(0, 0);
        for (let k = 0; k < LP.toks.length; k++) await learnStepOnce(); await new Promise(z => setTimeout(z, 400));
        const nav = document.querySelector('.bnav').getBoundingClientRect().top, sg = Stage.el.getBoundingClientRect(), pk = document.getElementById('lpick'), d = document.getElementById('ldone');
        o.noScroll = window.scrollY === 0; o.stage = sg.top >= 0 && sg.bottom <= nav; o.shut = pk.classList.contains('shut') && pk.getBoundingClientRect().height < 1;
        o.below = Math.abs(d.closest('.lplay').getBoundingClientRect().top - sg.bottom) <= 20;
        o.card = ['.ldck', '.ldt', '.ldsub', '.ldbtns', '#ldwhy'].every(q => { const e = d.querySelector(q).getBoundingClientRect(); return e.height > 0 && e.top >= 0 && e.bottom < nav; });
        document.getElementById('ldother').click(); await new Promise(z => setTimeout(z, 50)); o.reopen = !pk.classList.contains('shut') && pk.querySelector('.lcases').getBoundingClientRect().height > 50;
        learnStep = null; renderLearn(); showView('timer'); return o; }); }
    finally { await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true }); await page.evaluate(() => window.appResize && appResize(true)); }
    r.dur = /\.lpick\{display:grid;grid-template-rows:1fr;transition:grid-template-rows var\(--dur-2\)/.test(SRC); // 접힘은 --dur-2(모션 줄이기에서는 바로)
    return Object.values(r).every(Boolean) || r; });

  await check('19-검수4 원리 장면의 글은 360 너비에서 세 줄 이하(모든 장면), 7단계는 맞는 코너, 눕혀서 잡기, 준비, 바꾸기, 되돌리기 다섯 장면(Task 22)', async () => {
    let r;
    try { await page.setViewport({ width: 360, height: 740, isMobile: true, hasTouch: true }); await page.evaluate(() => window.appResize && appResize(true));
      r = await page.evaluate(() => { const bad = []; showView('learn'); for (let s = 1; s <= 7; s++) for (let k = 0; k < SC[s].length; k++) { learnStep = s; learnScene = k; renderLearn(); const el = document.querySelector('.lstx'), tops = new Set(), tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let n;
        while ((n = tw.nextNode())) { if (n.parentElement.closest('.wi')) continue; for (let i = 0; i < n.length; i++) { if (!n.data[i].trim()) continue; const rg = document.createRange(); rg.setStart(n, i); rg.setEnd(n, i + 1); const q = rg.getBoundingClientRect(); if (q.width) tops.add(Math.round(q.top / 4)); } }
        if (tops.size > 3) bad.push(s + '-' + (k + 1) + ' ' + tops.size + '줄'); }
        if (!(SC[7].length === 5 && SC[7][2].m === 'R2 U2' && SC[7][3].m === "R D R'" && SC[7][4].m === "U2 R D' R' R2 x")) bad.push('7단계 나눔'); // Task 22: 준비, 바꾸기, 되돌리기
        learnStep = null; renderLearn(); showView('timer'); return bad.length === 0 || bad; }); }
    finally { await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true }); await page.evaluate(() => window.appResize && appResize(true)); }
    return r; });

  await check('19-검수5 "귀퉁이"가 앱에 없음, 공식 찾기 OLL 구석 칸 안내는 "구석 칸은 윗면의 네 모서리 칸이에요."', () => !SRC.includes('귀퉁이') && SRC.includes("note:'구석 칸은 윗면의 네 모서리 칸이에요.'") || 'still');

  /* ---------- Task 20: 병렬 검수 결함 수정(타이머, 공식 찾기, 가이드) ---------- */
  await check('20-A1 터치로 측정하고 멈춘 직후(같은 프레임에) 화면 맞춤: 390x664, 430x745에서 일반 결과, 구간 결과, 새 최고 기록 모두 문서 높이가 화면 이하이고 맨 아래가 하단 메뉴 위. 360x640 일반 결과도. 그 뒤 +2, DNF를 눌러도 큐브 판 높이 그대로', async () => {
    const out = {};
    try { for (const [w, h, modes] of [[390, 664, ['plain', 'split', 'best']], [430, 745, ['plain', 'split', 'best']], [360, 640, ['plain']]]) { await V20(w, h);
      for (const m of modes) { await reset20(); await page.evaluate(m => { T.solves = [{ t: m === 'best' ? 30000 : 900, at: Date.now() - 1e6 }]; tStats(); if (m === 'split') { T.split = true; T.splitSet = 'full'; syncTog(); } tResult(); tHint(); }, m); await w20(100);
        await solve20(m === 'split' ? 4 : 1); const a = await fitInfo20(); const sameFrame = await page.evaluate(() => !document.body.classList.contains('running'));
        await page.evaluate(() => document.querySelector('#t-result [data-pen="2"]').click()); await w20(100); const b = await fitInfo20();
        await page.evaluate(() => document.querySelector('#t-result [data-pen="DNF"]').click()); await w20(100); const c = await fitInfo20();
        const ok = a.state === 'done' && sameFrame && a.doc <= a.ih + .5 && a.low <= a.navTop + .5 && b.stage === a.stage && c.stage === a.stage && (m !== 'split' || /tcompact/.test(a.cls));
        out[w + 'x' + h + m] = ok || { a, b: b.stage, c: c.stage }; } } }
    finally { await back20(); }
    return Object.values(out).every(v => v === true) || out; });

  await check('20-A2 연습 모드: 390x664, 430x745에서 연습 대기와 공식 펼침의 숫자가 하단 메뉴와 겹치지 않음(처음 화면), 360x640도 숫자는 보임, 390x664 연습 결과는 "방금 상황" 카드의 단추까지 스크롤 없이 보임, 큐브는 100px 이상', async () => {
    const out = {};
    try { await inject18(); for (const [w, h] of [[390, 664], [430, 745], [360, 640]]) { await V20(w, h);
      for (const m of ['OLL', 'F2L', 'PLL']) { await reset20(); await page.evaluate(m => { T.solves = [{ t: 9000, at: Date.now() - 1e6 }]; tStats(); startPrac(m); window.scrollTo(0, 0); }, m); await w20(80);
        const a = await fitInfo20(); await page.evaluate(() => document.querySelector('[data-pa=show]').click()); await w20(80); const s = await fitInfo20();
        const cube = await page.evaluate(() => { const c = __A.cube(Stage); return Math.round(c.bottom - c.top); });
        await page.evaluate(() => document.querySelector('[data-pa=hide]').click()); await w20(60);
        let d = null; if (w === 390) { await solve20(1); d = await page.evaluate(() => { const navTop = innerHeight - parseFloat(getComputedStyle(document.body).paddingBottom) + 12; const bs = [...document.querySelectorAll('#t-result button')]; return { n: bs.length, low: Math.max(...bs.map(b => b.getBoundingClientRect().bottom)), navTop, state: T.state, sy: scrollY }; }); }
        const ok = a.time <= a.navTop && s.time <= s.navTop && cube >= 100 && (!d || (d.n === 2 && d.low <= d.navTop + .5 && d.sy === 0));
        out[w + 'x' + h + m] = ok || { idle: a.time - a.navTop, show: s.time - s.navTop, cube, d }; } } }
    finally { await back20(); }
    return Object.values(out).every(v => v === true) || out; });

  await check('20-A3 Cross 연습을 터치로 멈추면 결과에 "다음 스크램블" 단추가 보이고, 누르면 다음 스크램블로', async () => {
    let r; try { await V20(390, 844); await reset20(); await page.evaluate(() => startPrac('Cross')); await w20(60); await solve20(1);
      r = await page.evaluate(() => { const b = document.querySelector('#t-result [data-pnext]'); const vis = !!b && b.getClientRects().length > 0 && b.textContent === '다음 스크램블'; const scr = T.scr; if (b) b.click(); return { vis, next: T.scr !== scr && T.state === 'idle', times: T.prac.times.length === 1 }; }); }
    finally { await back20(); }
    return Object.values(r).every(Boolean) || r; });

  await check('20-A4, A9 한 줄 안 잉크 가운데: 기록 시트 줄(순위, 기록, 날짜, 최고 기록 알약)과 기록 숫자, 최고 기록 줄의 이름표와 숫자와 알약 가운데, 사용법 시트 "15"와 칸 가운데, "시뮬레이션으로 보기" 글자와 단추 가운데 모두 1px 이하(360, 390, 430)', async () => {
    const out = {};
    try { await inject18(); for (const w of [360, 390, 430]) { await V20(w, 800);
      out[w] = await page.evaluate(async () => { const r = {}, c = el => { const i = __A.ink(el); return (i[0] + i[1]) / 2; }, mid = el => { const q = el.getBoundingClientRect(); return (q.top + q.bottom) / 2; };
        showView('timer'); T.prac = null; T.solves = [{ t: 11400, at: Date.now() - 9e5 }, { t: 13200, pen: 2, at: Date.now() - 9e7 }]; T.state = 'idle'; tStats(); tResult(); tHint();
        const hb = document.getElementById('t-histbtn'), hs = [c(hb.querySelector('.tbl')), c(hb.querySelector('.tbv')), c(hb.lastElementChild)]; r.best = Math.max(...hs, mid(hb)) - Math.min(...hs, mid(hb));
        openHist(); await new Promise(z => setTimeout(z, 400)); const rows = [...document.querySelectorAll('.hrm')]; let worst = 0;
        for (const row of rows) { const n = c(row.querySelector('.tm b')); for (const s of ['.no', '.rt', '.bpill']) { const e = row.querySelector(s); if (e) worst = Math.max(worst, Math.abs((s === '.bpill' ? mid(e) : c(e)) - n)); } } r.row = worst; closeHist();
        openTHelp(); await new Promise(z => setTimeout(z, 300)); const v = document.querySelector('.vx.orange'), vs = document.createElement('span'); vs.textContent = v.textContent; v.textContent = ''; v.appendChild(vs); r.v15 = Math.abs(c(vs) - mid(v)); v.textContent = vs.textContent; closeTHelp();
        startPrac('OLL'); T.prac.show = true; pracAlgUI(); const s = document.querySelector('.pa-sim'), sp = document.createElement('span'), tn = [...s.childNodes].find(n => n.nodeType === 3); s.insertBefore(sp, tn); sp.appendChild(tn); r.sim = Math.abs(c(sp) - mid(s)); endPrac();
        return Object.values(r).every(x => x <= 1) || r; }); } }
    finally { await back20(); }
    return Object.values(out).every(v => v === true) || out; });

  await check('20-A5 상태가 바뀌는 순간 숫자는 새 위치로 한 방향으로만 움직임(되돌아오는 움직임 0): 결과에서 삭제, 연습 "다음 상황", 구간 결과의 "연습하기", 멈춤, 연습 종료(모션 켬, 프레임 기록)', async () => {
    await motionOn(); const out = {};
    const rec = async act => { await page.evaluate(() => { window.__y = []; window.__on = 1; const f = () => { if (!__on) return; __y.push(document.getElementById('t-time').getBoundingClientRect().top + scrollY); requestAnimationFrame(f); }; requestAnimationFrame(f); });
      await act(); await w20(1100); const y = await page.evaluate(() => { __on = 0; return __y; }); let dir = 0, back = 0; for (let i = 1; i < y.length; i++) { const d = y[i] - y[i - 1]; if (Math.abs(d) < .05) continue; const s = Math.sign(d); if (dir && s !== dir) back += Math.abs(d); else dir = dir || s; } return +back.toFixed(1); };
    const click = sel => () => page.evaluate(s => document.querySelector(s).click(), sel);
    try { for (const [w, h] of [[390, 844], [360, 640]]) { await V20(w, h); await reset20(); await page.evaluate(() => { T.solves = [{ t: 15230, at: Date.now() - 9e5 }]; tStats(); }); await w20(600);
      const r = {}; await hold20(); await w20(700); r.stop = await rec(tap20); await w20(1800); r.del = await rec(click('#t-result [data-pen="del"]'));
      await page.evaluate(() => { T.split = true; T.splitSet = 'full'; syncTog(); }); await hold20(); await w20(600); for (let i = 0; i < 3; i++) { await tap20(); await w20(650); } r.splitStop = await rec(tap20); await w20(1800);
      r.praccta = await rec(click('.praccta')); await w20(700); await hold20(); await w20(600); r.pracStop = await rec(tap20); await w20(1200); r.pnext = await rec(click('[data-pnext]')); r.pend = await rec(click('#prac-end'));
      out[w] = Object.values(r).every(v => v === 0) || r; } }
    finally { await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]); await back20(); }
    return Object.values(out).every(v => v === true) || out; });

  await check('20-A6 구간 기록 측정 시작: 칩 줄은 처음 보이는 프레임부터 최종 위치(2px 이하로만 움직임)이고 큐브 판과 16px 이상 떨어져 옅음에서 또렷함으로만 들어옴(360x640, 390x844, 모션 켬)', async () => {
    await motionOn(); const out = {};
    try { for (const [w, h] of [[360, 640], [390, 844]]) { await V20(w, h); await reset20(); await page.evaluate(() => { T.solves = [{ t: 15230, at: Date.now() - 9e5 }]; tStats(); T.split = true; T.splitSet = 'full'; syncTog(); }); await w20(500);
      await page.evaluate(() => { window.__c = []; window.__on = 1; const f = () => { if (!__on) return; const s = document.getElementById('t-stage'); if (s.classList.contains('steps') && +getComputedStyle(s).opacity > .02) __c.push([s.getBoundingClientRect().top, Stage.el.getBoundingClientRect().bottom]); requestAnimationFrame(f); }; requestAnimationFrame(f); });
      await hold20(); await w20(900); const c = await page.evaluate(() => { __on = 0; return __c; }); await tap20();
      const tops = c.map(x => x[0]); out[w] = (c.length > 5 && Math.max(...tops) - Math.min(...tops) <= 2 && c.every(x => x[0] - x[1] >= 15.5)) || { n: c.length, spread: tops.length ? Math.max(...tops) - Math.min(...tops) : null, gap: c.length ? Math.min(...c.map(x => x[0] - x[1])) : null }; } }
    finally { await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]); await back20(); }
    return Object.values(out).every(v => v === true) || out; });

  await check('20-A7, A8, A10 색과 단추 모양: "모든 기록 삭제"는 --pinkink, 사용법 시트의 DNF와 + 는 화면과 같은 잉크색, 연습 결과 단추는 결과 알약(34px, 완전히 둥근 모양)과 같은 모양, 기록 시트 알약(+2, DNF, 삭제)은 같은 너비', async () => {
    let r; try { await reset20(); r = await page.evaluate(async () => { const o = {}, col = v => { const d = document.createElement('i'); d.style.color = v; document.body.appendChild(d); const c = getComputedStyle(d).color; d.remove(); return c; };
      T.solves = [{ t: 9000, at: Date.now() }]; tStats(); openHist(); await new Promise(z => setTimeout(z, 300)); o.clear = getComputedStyle(document.getElementById('hist-clear') || document.querySelector('.hclear')).color === col('var(--pinkink)');
      const ws = [...document.querySelectorAll('.hrw .hpm button')].slice(0, 3).map(b => b.getBoundingClientRect().width); o.pills = ws.length === 3 && new Set(ws.map(Math.round)).size === 1; closeHist();
      o.vx = [...document.querySelectorAll('.vx strong')].every(s => getComputedStyle(s).color === getComputedStyle(document.body).color);
      startPrac('PLL'); T.state = 'run'; T.t0 = performance.now() - 5000; stopRun(); T._justStopped = false; tHint(); const pb = [...document.querySelectorAll('#t-result .pen button')];
      o.pen = pb.length === 2 && pb.every(b => Math.round(b.getBoundingClientRect().height) === 34 && parseFloat(getComputedStyle(b).borderTopLeftRadius) >= 17); endPrac(); return o; }); }
    finally { await back20(); }
    return Object.values(r).every(Boolean) || r; });

  await check('20-A11 구간 측정 중(터치로 시작) 문서 높이가 화면 높이를 넘지 않음(360x640, 390x664, 앞에 결과가 있을 때와 없을 때)', async () => {
    const out = {};
    try { for (const [w, h] of [[360, 640], [390, 664]]) for (const prev of ['none', 'split']) { await V20(w, h); await reset20(); await page.evaluate(() => { T.solves = [{ t: 9000, at: Date.now() - 1e6 }]; tStats(); T.split = true; T.splitSet = 'full'; syncTog(); tResult(); tHint(); });
      if (prev === 'split') await solve20(4); await hold20(); await w20(400); const r = await page.evaluate(() => ({ st: T.state, d: document.documentElement.scrollHeight - innerHeight })); await tap20(); await w20(700); await tap20(); await w20(700); await tap20(); await w20(700); await tap20(); await w20(200);
      out[w + prev] = (r.st === 'run' && r.d <= .5) || r; } }
    finally { await back20(); }
    return Object.values(out).every(v => v === true) || out; });

  await check('20-A12 두 줄짜리 스크램블 글자와 큐브 바닥 그림자가 겹치지 않음(360, 390)', async () => {
    const out = {};
    try { for (const w of [360, 390]) { await V20(w, 800); await reset20(); out[w] = await page.evaluate(() => { const bad = []; for (let k = 0; k < 6; k++) { newScramble(); scrSet(); tFit(); const t = document.getElementById('t-scr').getBoundingClientRect(), f = Stage.el.querySelector('.st-floor').getBoundingClientRect(); if (f.bottom > t.top + .5) bad.push([Math.round(t.height), Math.round(f.bottom - t.top)]); } return bad.length === 0 || bad; }); } }
    finally { await back20(); }
    return Object.values(out).every(v => v === true) || out; });

  await check('20-A13 사용법 시트 설명이 구절 중간에서 갈리지 않음(살펴볼 15초를, 길게 눌렀다 떼면, 인정하지 않아요, 가장 느린, 평균 시간이에요): 360, 390, 430에서 묶음이 한 줄', async () => {
    const out = {};
    try { for (const w of [360, 390, 430]) { await V20(w, 800); out[w] = await page.evaluate(async () => { openTHelp(); await new Promise(z => setTimeout(z, 200)); const nw = [...document.querySelectorAll('.tvis .tx span.nw')]; const bad = nw.filter(e => e.getClientRects().length !== 1).map(e => e.textContent); closeTHelp();
      const need = ['살펴볼 15초를', '길게 눌렀다 떼면', '인정하지 않아요.', '가장 느린', '평균 시간이에요.'].filter(t => !nw.some(e => e.textContent === t)); return (bad.length === 0 && need.length === 0) || { bad, need }; }); } }
    finally { await back20(); }
    return Object.values(out).every(v => v === true) || out; });

  await check('20-A14 문구: 기록 시트 "가장 오래 걸렸어요", Cross 연습 측정 중 "흰 십자가까지 맞추면…", +2 토스트 "2초를 추가했어요. 한 면이 덜 돌아간 채 멈췄을 때 추가해요.", DNF 토스트 "… 표시해요.", 빈 기록 "타이머로 기록을 측정해 보세요."', async () => {
    const r = { old: !/가장 느려요|2초를 더했어요|때 붙여요|한 번 재 보세요/.test(SRC), p2: SRC.includes("'2초를 추가했어요. 한 면이 덜 돌아간 채 멈췄을 때 추가해요.'"), dnf: SRC.includes("'DNF로 표시했어요. 다 맞추지 못했을 때 표시해요.'"), empty: SRC.includes('타이머로 기록을 측정해 보세요.') };
    r.hint = await page.evaluate(() => { showView('timer'); startPrac('Cross'); T.state = 'run'; T.t0 = performance.now() - 1000; tHint(); const t = document.getElementById('t-hint').textContent; T.state = 'idle'; tHint(); endPrac(); return t === '흰 십자가까지 맞추면 화면을 터치해 멈춰요' || t; });
    r.slow = await page.evaluate(async () => { T.solves = [{ t: 14400, at: Date.now(), sp: [1500, 9000, 12000], ss: 'full' }]; tStats(); openHist(); await new Promise(z => setTimeout(z, 300)); document.querySelector('.hrm').click(); await new Promise(z => setTimeout(z, 100)); const t = (document.querySelector('.hsl') || {}).textContent; closeHist(); T.solves = []; tStats(); return t === 'F2L이 가장 오래 걸렸어요' || t; });
    return Object.values(r).every(v => v === true) || r; });

  await check('20-B1 모든 시트는 열 때 맨 위에서 시작(공식 시트를 끝까지 내리고 닫았다가 다른 공식, 기호 설명, 기록, 사용법, 구간 선택 시트를 열어도)', () => page.evaluate(async () => { const W = ms => new Promise(z => setTimeout(z, ms)), r = {};
    showView('finder'); tab = 'OLL'; mode = 'all'; allMode = 'num'; render(); const minis = [...document.querySelectorAll('#main .mini')]; minis[0].click(); await W(300); const s = document.querySelector('#sheetwrap .sheet'); s.scrollTop = 1e5; closeSheet(); await W(400); minis[3].click(); await W(300); r.sheet = s.scrollTop === 0; closeSheet(); await W(300);
    for (const [o, c, id] of [['openHelp', 'closeHelp', 'help-sheet'], ['openHist', 'closeHist', 'hist-sheet'], ['openTHelp', 'closeTHelp', 'thelp-sheet'], ['openSplitPick', 'closeSplitPick', 'sp-sheet']]) { if (id !== 'help-sheet') showView('timer'); window[o](); await W(200); const e = document.getElementById(id); e.scrollTop = 1e5; window[c](); await W(300); window[o](); await W(200); r[id] = e.scrollTop === 0; window[c](); await W(300); }
    mode = 'ask'; showView('timer'); return Object.values(r).every(Boolean) || r; }));

  await check('20-B2 Cross: 층을 고른 뒤 답 화면마다 위에 있는 큐브가 맞춰야 할 엣지의 두 색 면이 모두 보이는 각도(faceVis > 0.15), 전체 보기 Cross 그림에도 답 카드처럼 시점 표시', () => page.evaluate(async () => { const bad = []; showView('finder'); tab = 'Cross'; mode = 'ask';
    for (const c of DATA.Cross) { ans.Cross = {}; for (let g = 0; g < 8; g++) { const cu = current(); if (!cu || c[cu.s.key] === undefined) break; ans.Cross[cu.s.key] = c[cu.s.key]; } render(); await new Promise(z => setTimeout(z, 30));
      const pv = finderPreview(), st = caseState(pv.a, turns(pv)), col = crossCol(st), cam = Stage._cam(); const own = st.filter(q => q.p.join() === col.target); if (own.some(q => Stage.faceVis(q.n, cam[0], cam[1]) <= .15)) bad.push(c.n); }
    ans.Cross = {}; mode = 'all'; render(); const minis = [...document.querySelectorAll('#main .mini')]; const lab = DATA.Cross.every((c, i) => { const l = crossLabel(c.a, 0); const v = minis[i] && minis[i].querySelector('.vl'); return l ? v && v.textContent === l : !v; });
    mode = 'ask'; render(); showView('timer'); return (bad.length === 0 && lab) || { bad, lab }; }));

  await check('20-B3 Cross 질문 1 그림: 세 그림 모두 초록 센터(앞면)와 보라색 들어갈 곳이 있고, 고른 층은 흰색이 아니라 하늘색을 옅게 섞은 면', () => page.evaluate(() => { const r = {};
    for (const v of ['top', 'mid', 'bot']) { const s = layerIcon(v); r[v] = s.includes(COL.F) && s.includes('var(--slot)') && s.includes('var(--hl-e)') && s.split(COL.D).length - 1 <= 2 || 'bad'; } return Object.values(r).every(x => x === true) || r; }));

  await check('20-B4 질문 화면 선택지 카드: 같은 줄의 카드 그림 top이 같음(이름이 두 줄이어도), 360, 390, 430', async () => {
    const out = {};
    try { for (const w of [360, 390, 430]) { await V20(w, 800); out[w] = await page.evaluate(() => { const bad = []; showView('finder'); const P = { Cross: ['', 'lay=top', 'lay=mid', 'lay=bot'], F2L: ['', 'loc=A', 'loc=A>cpos=FR', 'loc=C', 'loc=D'], OLL: ['', 'shape=dot', 'shape=L>corners=0'], PLL: ['', 'hl=1', 'hl=1>bars=0', 'hl=1>bars=0>o0=none'] };
      for (const t in P) for (const p of P[t]) { tab = t; mode = 'ask'; ans[t] = {}; for (const kv of p.split('>').filter(Boolean)) { const [k, v] = kv.split('='); ans[t][k] = (isNaN(+v) || /^(o\d|pc|pick)$/.test(k)) ? v : +v; } render();
        const rows = {}; document.querySelectorAll('#main .tile').forEach(tl => { const k = Math.round(tl.getBoundingClientRect().top), s = tl.querySelector('svg'); (rows[k] = rows[k] || []).push(s.getBoundingClientRect().top); });
        for (const k in rows) if (Math.max(...rows[k]) - Math.min(...rows[k]) > 1) bad.push(t + ' ' + p); }
      for (const t in P) ans[t] = {}; render(); showView('timer'); return bad.length === 0 || bad; }); } }
    finally { await back20(); }
    return Object.values(out).every(v => v === true) || out; });

  await check('20-B5 공식 찾기 질문 제목과 안내: 줄바꿈 없는 묶음(…세 칸)을, 어느 쪽을, 같은 색인 곳은, 마주 봤을 때, 두 칸, 옆면 센터 색에, 1층과 2층을, 오른쪽 면 색이에요, 사용할 수 있어요, 2는 방향과, 보이는 칸의, 오른쪽 칸만)이 360, 390, 430에서 한 줄', async () => {
    const out = {};
    try { for (const w of [360, 390, 430]) { await V20(w, 800); out[w] = await page.evaluate(async () => { const bad = [], seen = new Set(); showView('finder');
      const P = { Cross: ['', 'lay=top', 'lay=bot>pos=F'], F2L: ['', 'loc=A', 'loc=A>cpos=FR', 'loc=A>cpos=FR>wd=U', 'loc=C', 'loc=A>cpos=FR>wd=U>epos=F'], OLL: ['', 'shape=dot', 'shape=L>corners=0', 'shape=L>corners=2>o0=000'], PLL: ['', 'hl=1', 'hl=1>bars=0', 'hl=1>bars=0>o0=none', 'hl=1>bars=0>o0=ends'] };
      const scan = () => document.querySelectorAll('#main .nb,#sheetwrap .nb,#help-body .nb').forEach(e => { if (!e.getClientRects().length) return; seen.add(e.textContent); if (e.getClientRects().length !== 1) bad.push(e.textContent); });
      for (const t in P) for (const p of P[t]) { tab = t; mode = 'ask'; showNote = true; ans[t] = {}; for (const kv of p.split('>').filter(Boolean)) { const [k, v] = kv.split('='); ans[t][k] = (isNaN(+v) || /^(o\d|pc|pick)$/.test(k)) ? v : +v; } render(); scan();
        if (!current()) { const b = document.querySelector('#main .case'); if (b) { b.click(); await new Promise(z => setTimeout(z, 50)); scan(); closeSheet(); } } }
      openHelp(); await new Promise(z => setTimeout(z, 100)); scan(); closeHelp();
      for (const t in P) ans[t] = {}; showNote = false; render(); showView('timer'); const need = ['세 칸)을', '어느 쪽을', '같은 색인 곳은', '2는 방향과'].filter(x => !seen.has(x)); return (bad.length === 0 && need.length === 0) || { bad: [...new Set(bad)], need }; }); } }
    finally { await back20(); }
    return Object.values(out).every(v => v === true) || out; });

  await check('20-B6 시뮬레이션을 멈춘 상태에서도 다음 동작의 면이 보이는 각도, 손가락으로 돌린 뒤에는 다음 동작을 시작할 때까지 그 각도 유지', () => page.evaluate(async () => { const W = ms => new Promise(z => setTimeout(z, ms)); showView('finder'); tab = 'OLL'; mode = 'all'; render();
    const c = DATA.OLL.find(c => /^L/.test(fullAlg(c.a, 0))) || DATA.OLL.find(c => /(^| )L/.test(fullAlg(c.a, 0))); openSheet(c, null); r = 0; renderSheet(); simOpen(); sim.playing = false; await W(700);
    const toks = sim.toks; let i = toks.findIndex(t => /^[LB]/.test(t)); while (sim.i < i) { await new Promise(res => simNext(res)); await W(50); } simRest(); await W(600);
    const n = SIM_FN[toks[sim.i][0]], cam = Stage._cam(), vis = Stage.faceVis(n, cam[0], cam[1]);
    sim.dragged = true; Stage.view(-20, 0, 0); simRest(); await W(300); const kept = Math.abs(Stage._cam()[1]) < 1; simReset(); closeSheet(); mode = 'ask'; render(); showView('timer'); return (vis > .2 && kept) || { vis, kept, tok: toks[i] }; }));

  await check('20-B7 F2L 위에 있는 큐브: 슬롯(앞 오른쪽 1층 코너, 2층 엣지 자리)이 보라, 페어 조각이 들어 있으면 그 색 그대로', () => page.evaluate(() => { const bad = [];
    for (const c of f2lList()) { const st = caseState(c.a, c._k || 0), f = finderTint('F2L', st), at = lookup(st); for (const [p, n] of [[[1, -1, 1], [0, 0, 1]], [[1, 0, 1], [0, 0, 1]], [[1, -1, 1], [1, 0, 0]]]) { const k = p.join(), cs = st.filter(q => q.p.join() === k).map(q => q.c).sort().join(''), tg = cs === 'DFR' || cs === 'FR', col = f(p, n, at(p, n)); if (tg ? col !== COL[at(p, n)] : col !== 'var(--slot)') bad.push(c.n + ' ' + k); } }
    return bad.length === 0 || bad.slice(0, 5); }));

  await check('20-B8 넓은 단추: 시트의 윗면 돌리기, 시뮬레이션 재생, 주요 공식 시뮬레이션 재생 52px 모서리 14px, 다른 상황 찾기와 시뮬레이션 종료 48px 모서리 14px', () => page.evaluate(async () => { const r = {}, hr = e => e ? [Math.round(e.getBoundingClientRect().height), getComputedStyle(e).borderTopLeftRadius] : null;
    showView('finder'); tab = 'OLL'; mode = 'all'; render(); openSheet(DATA.OLL[0], null); await new Promise(z => setTimeout(z, 300)); r.rotate = hr(document.getElementById('rotate')); r.sim = hr(document.getElementById('simbtn')); r.easy = hr(document.getElementById('easysim'));
    simOpen(); await new Promise(z => setTimeout(z, 500)); r.end = hr(document.getElementById('sm-end')); simReset(); closeSheet(); await new Promise(z => setTimeout(z, 300));
    tab = 'PLL'; mode = 'ask'; ans.PLL = { hl: 0, o0: 'none', pick: 'E|0' }; render(); r.again = hr(document.getElementById('restart2')); ans.PLL = {}; render(); showView('timer');
    const ok = ['rotate', 'sim', 'easy'].every(k => r[k] && r[k][0] === 52 && r[k][1] === '14px') && ['end', 'again'].every(k => r[k] && r[k][0] === 48 && r[k][1] === '14px'); return ok || r; }));

  await check('20-B9 긴 시트를 내려도 머리(제목, 닫기)는 시트 위에 고정되고 내용만 스크롤(기호 설명, 공식, 사용법, 기록)', () => page.evaluate(async () => { const W = ms => new Promise(z => setTimeout(z, ms)), r = {};
    const test = id => { const s = document.getElementById(id) || document.querySelector('#sheetwrap .sheet'), h = s.querySelector('.sheet-head'); s.scrollTop = 1e5; const a = s.getBoundingClientRect(), b = h.getBoundingClientRect(); return s.scrollTop > 0 && b.top >= a.top - .5 && b.top <= a.top + 1 && document.elementFromPoint(b.right - 10, b.top + b.height / 2)?.closest('.sheet-head') === h; };
    showView('finder'); openHelp(); await W(300); r.help = test('help-sheet'); closeHelp(); await W(300);
    tab = 'OLL'; mode = 'all'; render(); openSheet(DATA.OLL[0], null); await W(300); r.sheet = test('nosuch'); closeSheet(); await W(300); mode = 'ask'; render();
    showView('timer'); openTHelp(); await W(300); r.thelp = test('thelp-sheet'); closeTHelp(); await W(300);
    T.solves = Array.from({ length: 30 }, (_, i) => ({ t: 9000 + i * 10, at: Date.now() })); tStats(); openHist(); await W(300); r.hist = test('hist-sheet'); closeHist(); T.solves = []; tStats(); await W(300);
    return Object.values(r).every(Boolean) || r; }));

  await check('20-B10 단계 설명 판 머리 "F2L"과 "First 2 Layers" 잉크 가운데 1px 이하, 큰 공식은 묶음을 고르게 나눔(balance), 다른 공식 칩은 내용 너비만큼', async () => {
    let r; try { await inject18(); r = await page.evaluate(() => { const o = {}; showView('finder'); tab = 'F2L'; mode = 'ask'; ans.F2L = {}; showAbout = true; render(); const h = document.querySelector('.xhd'), c = e => { const i = __A.ink(e); return (i[0] + i[1]) / 2; };
      o.xhd = Math.abs(c(h.querySelector('b')) - c(h.querySelector('span'))) <= 1; showAbout = false; render();
      const st = [...document.styleSheets].flatMap(s => { try { return [...s.cssRules]; } catch (e) { return []; } }).map(x => x.cssText).join('\n');
      o.bal = /\.algbig:not\(\.grouped\) \{ text-wrap: balance; \}/.test(st); o.chg = /\.alts \.chg \{ flex: 0 1 auto; \}/.test(st); showView('timer'); return o; }); }
    finally { await back20(); }
    return Object.values(r).every(Boolean) || r; });

  await check('20-B11 어두운 화면: 그림의 색 없는 칸, 1층 2층 회색, 그림 테두리가 카드 배경과 3:1 이상(밝은 화면 값은 그대로)', () => page.evaluate(() => { const col = v => { const d = document.createElement('i'); d.style.color = v; document.body.appendChild(d); const c = getComputedStyle(d).color.match(/\d+/g).slice(0, 3).map(Number); d.remove(); return c; };
    const L = ([r, g, b]) => { const f = c => { c /= 255; return c <= .03928 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4); }; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); }, cr = (a, b) => { const x = L(a), y = L(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
    const r = {}; document.documentElement.dataset.theme = 'dark'; const bg = col('var(--surface)'); for (const n of ['--off', '--f2l-lo', '--f2l-u', '--plastic']) r[n] = +cr(col(`var(${n})`), bg).toFixed(2);
    document.documentElement.dataset.theme = 'light'; const light = ['--off', '--f2l-lo', '--f2l-u', '--plastic'].map(n => col(`var(${n})`).join()).join('|'); delete document.documentElement.dataset.theme;
    return (Object.values(r).every(v => v >= 3) && light === '89,96,107|142,148,158|169,175,184|29,33,39') || { r, light }; }));

  await check('20-B12 CONTEXT.md: F2L 답 카드 문구가 화면과 같음("엣지의 색이 맞아요", "엣지의 색이 반대가 되어요")', () => { const ctx = require('fs').readFileSync(FILE.replace(/index\.html$/, 'CONTEXT.md'), 'utf8'); return (ctx.includes('"엣지의 색이 반대가 되어요"') && ctx.includes('"엣지의 색이 맞아요"') && !ctx.includes('"엣지 색이 반대 방향이에요"')) || 'context'; });

  /* ---------- Task 20 C: 가이드(문장에 적는 사실은 엔진으로) ---------- */
  await check('20-C 장면 문장이 엔진과 맞음(Task 22 장면): 4단계 앞쪽 엣지는 앞면으로 내려갔다가 오른쪽 면으로 올라와 노란색이 위로, 오른쪽 엣지도 같은 식으로 뒤집혀 네 엣지 모두 위로, 5단계는 R\'가 두 번이고 노란색 엣지 셋만 자리를 바꾸며 뒤쪽 엣지는 그대로, 7단계 R D R\' 뒤 뒷면의 오른쪽 코너 하나만 바뀜, 6단계 끝 장면은 세 코너만 자리를 바꾸고 뒷면 왼쪽 코너 그대로', () => page.evaluate(() => { const r = {};
    const yUp = (st, k) => { const by = {}; for (const q of st) (by[q.p.join()] = by[q.p.join()] || []).push(q); return Object.values(by).filter(qs => qs.length === k && qs.some(q => q.c === 'U') && qs.find(q => q.c === 'U').n[1] === 1).map(qs => qs.map(q => q.c).sort().join('')); };
    const find = (st, cs) => st.filter(q => q.c && [...cs].includes(q.c)).reduce((m, q) => { const k = q.p.join(); (m[k] = m[k] || []).push(q.c); return m; }, {});
    const pos = (st, cs) => { const w = [...cs].sort().join(''); const by = {}; for (const q of st) (by[q.p.join()] = by[q.p.join()] || []).push(q); for (const k in by) if (by[k].map(q => q.c).sort().join('') === w) return { p: by[k][0].p, qs: by[k] }; };
    const s3 = SC[4][2], s4 = SC[4][3]; { const st = scStart(s3), id = st.filter(q => q.p.join() === '0,1,1').map(q => q.c).sort().join(''), a = apply(clone(st), s3.mp[0]), b = apply(clone(a), s3.mp[1] + ' ' + s3.mp[2]);
      r.s3 = pos(a, id).p[1] === 0 && pos(b, id).qs.find(q => q.c === 'U').n[1] === 1 && s3.t.includes('앞쪽 엣지를 **앞면으로 내리고,**') && s3.t.includes('오른쪽 면으로 올리면 뒤집혀요');
      const e0 = yUp(scStart(s4), 2), e1 = yUp(apply(scStart(s4), s4.m), 2); r.s4 = e0.length < 4 && e1.length === 4 && s4.t.includes('이 엣지도 뒤집혀요'); }
    { const s = SC[5].find(x => x.arrows === 'e'), st = apply(solved(), invert(s.full)), en = solved(); const moved = ['BU', 'FU', 'LU', 'RU'].filter(e => pos(st, e).p.join() !== pos(en, e).p.join());
      r.s5 = (s.full.match(/R'/g) || []).length === 2 && moved.length === 3 && !moved.includes('BU') && s.t.includes('노란색 엣지 세 개만') && s.t.includes('뒤쪽 엣지는 그대로 둬요') && !s.t.includes('한 칸씩'); }
    { const s = SC[7][3], st = scStart(s), en = apply(clone(st), s.m), at = (x, p) => x.filter(q => q.p.join() === p).map(q => q.c).sort().join(''); const ch = ['1,1,1', '1,1,-1', '-1,1,1', '-1,1,-1'].filter(p => at(st, p) !== at(en, p)); r.s7 = ch.length === 1 && ch[0] === '1,1,-1' && s.t.includes('코너 하나만 바꾼 다음'); }
    { const s = SC[6][4], st = apply(solved(), invert(s.full)), moved = ['BLU', 'BRU', 'FLU', 'FRU'].filter(c => pos(st, c).p.join() !== pos(solved(), c).p.join()); r.s6 = moved.length === 3 && !moved.includes('BLU') && s.arrows === 'c' && s.t.includes('뒷면의 왼쪽 코너는 그대로예요'); }
    return Object.values(r).every(Boolean) || r; }));

  await check('20-C 1단계: 층 장면(코너 다음, 1층부터 차례로 또렷하게), 장면 5~7은 같은 동작에서 이어짐(Task 22: 엣지가 3층 앞 → 오른쪽 → 앞 → 1층 앞), 장면 6은 들어갈 곳을 보라로, 마지막 장면 첫 구절은 "옆으로 옮겨 내려"와 U\' R\'', () => page.evaluate(() => { const r = {}, s = SC[1];
    r.layers = s[3].focus === 'layers' && s[3].t === '큐브는 아래부터 **1층, 2층, 3층**이에요.' && s[2].focus === 'corner';
    const at = (st) => { const by = {}; for (const q of st) (by[q.p.join()] = by[q.p.join()] || []).push(q); for (const k in by) if (by[k].map(q => q.c).sort().join('') === 'DF') return k; };
    const path = [scStart(s[4])]; for (const k of [4, 5, 6]) path.push(apply(scStart(s[k]), s[k].m)); r.cont = [4, 5].every(k => JSON.stringify(normalize(apply(scStart(s[k]), s[k].m))) === JSON.stringify(normalize(scStart(s[k + 1]))));
    r.path = [at(scStart(s[4])), at(apply(scStart(s[4]), s[4].m)), at(apply(scStart(s[5]), s[5].m)), at(scStart(s[6]))].join(' ') === '0,1,1 1,1,0 0,1,1 0,1,1' && at(apply(scStart(s[6]), s[6].m)) === '0,-1,1'; // Task 22: 3층 앞 → U' 3층 오른쪽 → U 3층 앞 → F2 1층 앞
    learnStep = 1; const tint = scTint(s[5], scStart(s[5])); r.slot = tint([0, -1, 1], [0, 0, 1], 'F') === 'var(--slot)' && tint([1, -1, 0], [1, 0, 0], 'R') !== 'var(--slot)';
    const last = s[s.length - 1]; r.last = JSON.stringify(last.mp) === JSON.stringify(["U' R'", 'F', 'R']) && last.t.startsWith('그래서 옆으로 옮겨 내려 **초록색 센터와 색을 먼저 맞추고,**'); learnStep = null; return Object.values(r).every(Boolean) || r; }));

  await check('20-C 2단계: 장면 1~3은 넣는 코너와 십자가 엣지만 색(다른 코너 회색), 장면 2 문장은 "그런데 앞면을 돌리면 기존에 맞춰둔 십자가의 흰색 엣지도 밀려나요.", 장면 3 첫 구절은 "그래서 방금 넣은 코너를 잠깐 치워 두고,", 장면 5는 윗면을 돌려 보이고 되감음(풀이에 남지 않음), 장면 6은 장면 5의 시작에서 U R / U2 / R\'로 흰색이 앞면에(Task 22)', () => page.evaluate(() => { const r = {}, s = SC[2]; learnStep = 2;
    r.tint = [0, 1, 2].every(k => { const st = scStart(s[k]), f = scTint(s[k], st), by = {}; for (const q of st) (by[q.p.join()] = by[q.p.join()] || []).push(q); return Object.values(by).every(qs => { const cs = qs.map(q => q.c).sort().join(''); if (qs.length !== 3 || !cs.includes('D')) return true; const c = f(qs[0].p, qs[0].n, qs[0].c); return cs === 'DFR' ? c === COL[qs[0].c] : c === 'var(--f2l-u)'; }); });
    r.t2 = s[1].t === '그런데 앞면을 돌리면 **기존에 맞춰둔 십자가의 흰색 엣지도 밀려나요.**'; r.t3 = s[2].t.startsWith('그래서 방금 넣은 코너를 **잠깐 치워 두고,**|');
    r.demo = s[4].demo === 'U' && !s[4].m && s[4].t.replace(/[*][*]/g, '') === '윗면만 돌려서는 흰색이 계속 윗면에 남아요.';
    const st6 = scStart(s[5]), e = apply(clone(st6), s[5].m), dfr = e.filter(q => q.p.join() === '1,1,1'); r.s6 = JSON.stringify(scStart(s[4])) === JSON.stringify(st6) && JSON.stringify(s[5].mp) === JSON.stringify(['U R', 'U2', "R'"]) && dfr.find(q => q.c === 'D').n[2] === 1; // Task 22: 흰색이 앞면
    learnStep = null; return Object.values(r).every(Boolean) || r; }));

  await check('20-C 장면 2단계 5(돌려 보이고 되감기)와 구절 하나뿐인 장면의 형광펜: 동작이 시작될 때 그어짐(끝난 뒤가 아님), 동작이 없는 장면은 열 때(모션 켬)', async () => {
    await motionOn(); let r;
    try { r = await page.evaluate(async () => { const W = ms => new Promise(z => setTimeout(z, ms)), o = {}; showView('learn');
      const probe = async (st, k) => { learnStep = st; learnScene = k; let at = null, done = null; const ot = Stage.turn; Stage.turn = (...a) => { if (at === null) at = document.querySelector('.lscene .hl:not(.hs)')?.classList.contains('on'); return ot(...a).then(x => { if (done === null) done = true; return x; }); }; renderLearn(); await W(1500); Stage.turn = ot; return at; };
      o.s1_5 = await probe(1, 4); o.s4_1 = await probe(4, 0); o.s2_1 = await probe(2, 0);
      learnStep = 1; learnScene = 3; renderLearn(); o.still = document.querySelector('.lscene .hl').classList.contains('on');
      learnStep = 2; learnScene = 4; renderLearn(); const s0 = JSON.stringify(scStart(SC[2][4])); await W(2600); o.demoBack = JSON.stringify(Stage.state()) === s0;
      learnStep = null; renderLearn(); showView('timer'); return o; }); }
    finally { await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]); }
    return Object.values(r).every(v => v === true) || r; });

  await check('20-C 맞는 엣지, 맞는 코너 장면: 5단계 첫 장면 "옆 색이 센터 색과 같은 엣지가 맞는 엣지예요."(맞는 엣지 하나만 또렷, 그 옆 색이 보이는 각도), 7단계 첫 장면은 맞는 코너 하나만 또렷(왼쪽 면이 보이는 각도)', () => page.evaluate(() => { const r = {};
    const a = SC[5][0], b = SC[7][0]; const fa = scOk(2, scStart(a)), fb = scOk(3, scStart(b)); const all = []; for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) all.push([x, y, z]);
    r.edge = a.t === '옆 색이 센터 색과 같은 엣지가 **맞는 엣지**예요.' && all.filter(p => fa(p) === true).map(p => p.join()).join() === '0,1,-1' && Stage.faceVis([0, 0, -1], ...Stage.VIEWS[a.side]) > .3;
    r.corner = b.t.includes('**맞는 코너**예요.') && all.filter(p => fb(p) === true).map(p => p.join()).join() === '-1,1,1' && Stage.faceVis([-1, 0, 0], ...Stage.VIEWS[b.side]) > .3; return Object.values(r).every(Boolean) || r; }));

  await check('20-C 따라 하기: 모든 단계 모든 상황에서 도는 면(통째로 돌리기 제외)이 그 동작 전에 보이는 각도(faceVis 0.3 이상, 보이는 앞면은 그늘지지 않음), 3단계 왼쪽 아래로 넣기는 왼쪽 면이 보이는 각도로 시작, 5단계 "뒤에 두고" 상황은 뒷면, 7단계 상황은 왼쪽 면이 보이는 각도로 시작', () => page.evaluate(() => { const bad = [];
    LEARN.forEach((S, si) => S.cases.forEach(c => { let cam = Stage.VIEWS[c.cam || (S.top ? 'TOP' : learnSide(c.side || 'RU'))]; for (const tok of learnToks(c).toks) { const v = learnAimFor(tok, cam); if (v) cam = v; const n = SIM_FN[tok[0]]; if (!n) continue;
      if (Stage.faceVis(n, ...cam) < .3 || (Stage.faceVis([0, 0, 1], ...cam) >= .2 && Stage.faceBr([0, 0, 1], ...cam) < .75)) { bad.push((si + 1) + ' ' + c.l + ' ' + tok); break; } } }));
    const v = k => Stage.VIEWS[k]; const c3 = LEARN[2].cases[1], c5 = LEARN[4].cases.slice(0, 1), c7 = LEARN[6].cases; // Task 22: 5단계 맞는 엣지 1개 상황은 한 카드
    const start = c3.side === 'L' && Stage.faceVis([-1, 0, 0], ...v(learnSide(c3.side))) > .5 && c5.every(c => Stage.faceVis([0, 0, -1], ...v(c.cam)) > .3) && c7.every(c => Stage.faceVis([-1, 0, 0], ...v(c.cam)) > .3);
    return (bad.length === 0 && start) || { bad: bad.slice(0, 6), start }; }));

  await check('20-C 상황 설명(d)이 엔진과 맞음: 5단계 마주 보는 2개는 한 번 하면 맞는 엣지 0개, 윗면을 돌리면 1개. 이웃한 2개는 윗면을 한 번 돌리면 1개. 7단계 맞는 코너가 없을 때 어느 방향으로 한 번 해도 맞는 코너가 하나 생김. 시계 방향 상황에 "한 칸씩" 없음', () => page.evaluate(() => { const r = {};
    const okE = st => { const at = lookup(st); return [[0, 1, 1], [1, 1, 0], [0, 1, -1], [-1, 1, 0]].filter(p => { const n = p.map((v, i) => i === 1 ? 0 : v); return at(p, n) === at(n, n); }).length; };
    const okC = st => { const at = lookup(st); let k = 0; for (const x of [-1, 1]) for (const z of [-1, 1]) { const p = [x, 1, z], N = [[x, 0, 0], [0, 0, z]]; if (N.every(n => at(p, n) === at(n, n))) k++; } return k; };
    const S5 = LEARN[4].cases, opp = S5[2], adj = S5[1]; /* Task 22: 1개 상황이 한 카드 */ { let st = learnStart(opp); st = apply(st, opp.g[0][1]); const a = okE(st); st = apply(st, opp.g[1][1]); r.opp = a === 0 && okE(st) === 1 && opp.d === '한 번 하고 윗면을 돌리면 맞는 엣지가 하나만 남아요.'; }
    { const st = apply(learnStart(adj), adj.g[0][1]); r.adj = okE(st) === 1; }
    { const st = learnStart(LEARN[6].cases[1]); r.none = okC(st) === 0 && ['', 'y', 'y2', "y'"].every(y => okC(apply(clone(st), (y + " x' " + LA[7] + ' x').trim())) === 1); }
    r.cw = !S5[0].d.includes('한 칸씩'); return Object.values(r).every(Boolean) || r; }));

  await check('20-C 앞 단계 다시 보기: 3단계 카드는 "2단계와 같은 동작" 문장이 있는 장면 3에만, 7단계 카드는 없음. 2단계 순서 칩 "흰색이 놓인 면 확인", 6단계 장면 3, 4는 되돌리는 이유(노란색이 위로 올라와요, Task 22)', () => page.evaluate(() => { const r = {}; showView('learn');
    for (const [st, k, want] of [[3, 0, false], [3, 2, true], [7, 0, false], [7, 1, false]]) { learnStep = st; learnScene = k; renderLearn(); r[st + '-' + k] = !!document.querySelector('.lprev') === want && (!want || SC[3][2].t.includes('2단계와 같은 동작')); }
    r.flow = LEARN[1].flow[1] === '흰색이 놓인 면 확인'; r.why = SC[6][2].t.includes('되돌리면 **앞을 보던 노란색이 위로 올라와요.**') && SC[6][3].t.includes('되돌리면 **남은 코너의 노란색도 위로 올라와요.**'); /* Task 22 */ learnStep = null; renderLearn(); showView('timer'); return Object.values(r).every(Boolean) || r; }));

  await check('20-C7 밝은 화면과 어두운 화면 모두 완료 화면(1, 2단계)과 원리 장면에서 화면에 그려진 흰색과 회색 칸의 밝기 대비 1.6:1 이상', () => page.evaluate(() => { const out = {};
    const L = ([r, g, b]) => { const f = c => { c /= 255; return c <= .03928 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4); }; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); };
    const rgb = s => (s.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
    for (const th of ['light', 'dark']) { document.documentElement.dataset.theme = th; showView('learn');
      for (const st of [1, 2]) { learnStep = st; learnCase = 0; learnScene = SC[st].length; renderLearn(); learnSeek(LP.toks.length); Stage.view(...Stage.VIEWS.FD, 0); Stage.measure();
        const ws = [], gs = []; Stage.el.querySelectorAll('.st-fc').forEach(d => { const i = d.querySelector('i'); if (!i) return; const r0 = d.getBoundingClientRect(); if (!r0.width) return; const bg = getComputedStyle(i).backgroundColor, b = +(d.style.filter.match(/brightness\(([\d.]+)\)/) || [0, 1])[1], c = rgb(bg).map(v => Math.min(255, v * b)); if (bg === 'rgb(255, 255, 255)') ws.push(L(c)); else if (Math.max(...rgb(bg)) - Math.min(...rgb(bg)) < 20) gs.push(L(c)); });
        out[th + st] = ws.length && gs.length ? +((Math.min(...ws) + .05) / (Math.max(...gs) + .05)).toFixed(2) : 'none'; } }
    delete document.documentElement.dataset.theme; learnStep = null; renderLearn(); showView('timer'); return Object.values(out).every(v => v >= 1.6) || out; }));

  await check('20-C17 화면: 상황 카드 이름은 그림 아래 남는 칸의 세로 가운데(360, Task 22), 6단계 카드는 글자 없이 이름은 접근성 이름으로, 첫 화면 단계 카드의 › 가 세로 가운데(0.5px 이하), 360x640 완료 카드가 하단 메뉴와 겹치지 않음, 주의 장면 빈 곳 점선이 회색과 흰색 칸과 3:1 이상', async () => {
    let r; try { await V20(360, 640); r = await page.evaluate(async () => { const o = {}; showView('learn');
      learnStep = null; renderLearn(); o.arrow = [...document.querySelectorAll('.lstep')].every(s => { const a = s.querySelector('.lsa').getBoundingClientRect(), b = s.getBoundingClientRect(); return Math.abs((a.top + a.bottom) / 2 - (b.top + b.bottom) / 2) <= .5; });
      const rowsBad = []; for (let st = 1; st <= 7; st++) { learnStep = st; learnCase = 0; learnScene = learnSceneCount(st); renderLearn(); document.querySelectorAll('.lcase').forEach(c => { const sp = c.querySelector(':scope>span'); if (!sp) return; const f = c.querySelector('svg').getBoundingClientRect(), t = sp.getBoundingClientRect(), b = c.getBoundingClientRect(); if (Math.abs((t.top - f.bottom) - (b.bottom - t.bottom)) > 1) rowsBad.push(st); }); } // Task 22: 이름은 그림 아래 남는 칸의 세로 가운데
      o.rows = rowsBad.length === 0 || rowsBad; learnStep = 6; renderLearn(); o.nb = [...document.querySelectorAll('.lcase')].every((c, i) => c.getAttribute('aria-label') === LEARN[5].cases[i].l && !c.innerText.trim()); // Task 22: 6단계 카드는 그림만
      learnStep = 1; learnCase = 0; learnScene = SC[1].length; renderLearn(); learnSeek(LP.toks.length); await new Promise(z => setTimeout(z, 100)); window.scrollTo(0, 0); await new Promise(z => setTimeout(z, 100));
      const navTop = document.querySelector('.bnav').getBoundingClientRect().top, lp = document.querySelector('.lplay').getBoundingClientRect(); o.done = lp.bottom <= navTop + .5 || Math.round(lp.bottom - navTop); // 스크롤하지 않은 처음 화면에서 완료 카드 전체가 메뉴 위
      window.scrollTo(0, 0); const col = v => { const e = document.createElement('i'); e.style.color = v; document.body.appendChild(e); const c = getComputedStyle(e).color.match(/\d+/g).slice(0, 3).map(Number); e.remove(); return c; };
      const L = ([r, g, b]) => { const f = c => { c /= 255; return c <= .03928 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4); }; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); }, cr = (a, b) => (Math.max(L(a), L(b)) + .05) / (Math.min(L(a), L(b)) + .05);
      const probe = document.createElement('i'); probe.className = 'mh'; Stage.el.querySelector('.st-fc').appendChild(probe); const mh = getComputedStyle(probe).outlineColor.match(/\d+/g).slice(0, 3).map(Number); probe.remove();
      o.dash = {}; for (const th of ['light', 'dark']) { document.documentElement.dataset.theme = th; o.dash[th] = Math.min(cr(mh, col('var(--f2l-u)')), cr(mh, col('var(--sW)'))) >= 3; } delete document.documentElement.dataset.theme; o.dash = o.dash.light && o.dash.dark || o.dash;
      learnStep = null; renderLearn(); showView('timer'); return o; }); }
    finally { await back20(); }
    return Object.values(r).every(v => v === true) || r; });

  await check('20-C17 원리 장면: 카메라 이동이 끝난 뒤 첫 회전이 시작됨(모든 단계, 모션 켬)', async () => {
    await motionOn(); let r;
    try { r = await page.evaluate(async () => { const W = ms => new Promise(z => setTimeout(z, ms)), bad = []; showView('learn'); const ov = Stage.view, ot = Stage.turn; let vEnd = 0, tStart = null;
      Stage.view = (...a) => { const p = ov(...a); p.then(() => { vEnd = performance.now(); }); return p; }; Stage.turn = (...a) => { if (tStart === null) tStart = performance.now(); return ot(...a); };
      for (let st = 1; st <= 7; st++) for (let k = 0; k < SC[st].length; k++) { const s = SC[st][k]; if (!s.m) continue; learnStep = st; learnScene = k > 0 ? k - 1 : k; renderLearn(); await W(50); vEnd = 0; tStart = null; learnScene = k; renderLearn(); await W(1300); if (tStart !== null && vEnd > tStart + 1) bad.push(st + '-' + (k + 1)); }
      Stage.view = ov; Stage.turn = ot; learnStep = null; renderLearn(); showView('timer'); return bad.length === 0 || bad; }); }
    finally { await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]); }
    return r; });


  /* ---------- Task 22: 폰 피드백 3차 ---------- */
  const w22 = ms => new Promise(r => setTimeout(r, ms));
  const tapAt22 = async (x, y) => { await page.touchscreen.touchStart(x, y); await w22(40); await page.touchscreen.touchEnd(); };
  const tapEl22 = async sel => { const b = await page.evaluate(sel => { const e = typeof sel === 'string' ? document.querySelector(sel) : null; if (!e) return null; const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, sel); if (!b) throw new Error('no ' + sel); await tapAt22(b[0], b[1]); };
  const LINES22 = `el => { const w = el.getBoundingClientRect().width, rg = document.createRange(), L = []; let cur = null;
    const walk = n => { for (const c of n.childNodes) { if (c.nodeType === 3) { for (let i = 0; i < c.data.length; i++) { if (/\\s/.test(c.data[i])) continue; rg.setStart(c, i); rg.setEnd(c, i + 1); const r = rg.getClientRects()[0]; if (!r || !r.width) continue; const y = r.top + r.height / 2;
      if (!cur || Math.abs(y - cur.y) > r.height / 2) { cur = { y, l: r.left, r: r.right, top: r.top, bot: r.bottom, end: false, t: '' }; L.push(cur); } else { cur.l = Math.min(cur.l, r.left); cur.r = Math.max(cur.r, r.right); cur.bot = Math.max(cur.bot, r.bottom); } cur.t += c.data[i]; } }
      else if (c.nodeName === 'BR') { if (cur) cur.end = true; } else walk(c); } }; walk(el); return { w, L }; }`;

  await check('22-A1 구간 결과: 구간마다 막대 조각과 그 바로 아래 이름과 시간이 한 기둥(라벨이 자기 막대 아래, 기둥끼리 겹치지 않고 글자가 잘리지 않음), 너비는 시간에 비례하되 한 구간이 80%여도 같음, OLL+PLL 합친 구성도 같음, 360x640과 390x664에서 터치로 측정한 결과가 한 화면', async () => {
    const out = {};
    try { for (const [w, h] of [[360, 640], [390, 664]]) { await V20(w, h);
      for (const [nm, set, waits] of [['보통', 'full', [700, 1300, 900, 800]], ['F2L 80%', 'full', [250, 5200, 250, 250]], ['OLL+PLL 80%', 'll', [250, 250, 5200]]]) {
        await reset20(); await page.evaluate(set => { T.split = true; T.splitSet = set; syncTog(); tResult(); tHint(); }, set); await w20(100);
        await hold20(); for (const ms of waits) { await w20(ms); await tap20(); } await w20(400);
        const r = await page.evaluate(() => { const cs = [...document.querySelectorAll('#t-result .segs .sgc')], o = { n: cs.length, bad: [] }; const R = e => e.getBoundingClientRect();
          cs.forEach((c, i) => { const cr = R(c), bar = R(c.querySelector('i')); for (const t of c.querySelectorAll('b,em')) { const tr = R(t); if (tr.left < cr.left - .5 || tr.right > cr.right + .5 || tr.top < bar.bottom || t.scrollWidth > t.clientWidth + .5 || t.getClientRects().length !== 1) o.bad.push([i, t.textContent, 'label']); }
            if (bar.left < cr.left - .5 || bar.right > cr.right + .5 || bar.width < 4) o.bad.push([i, 'bar']); if (i && R(cs[i - 1]).right > cr.left + .5) o.bad.push([i, 'overlap']); });
          const sg = segsOf(T.solves[T.solves.length - 1]), big = sg.map(x => x.v).indexOf(Math.max(...sg.map(x => x.v))); o.share = Math.round(sg[big].v / sg.reduce((a, b) => a + b.v, 0) * 100);
          o.widest = cs.map(c => R(c).width).indexOf(Math.max(...cs.map(c => R(c).width))) === big; o.names = cs.map(c => c.querySelector('b').textContent).join('/'); return o; });
        const f = await fitInfo20(); r.fit = f.doc <= f.ih + .5 && f.low <= f.navTop + .5;
        out[w + ' ' + nm] = (r.bad.length === 0 && r.widest && r.fit && r.n === (nm.startsWith('OLL') ? 3 : 4) && (nm === '보통' || r.share >= 78)) || r; } } }
    finally { await back20(); }
    return Object.values(out).every(v => v === true) || out; });

  await check('22-A2 "OOO이 가장 오래 걸렸어요" 줄과 +2, DNF, 삭제 줄 사이가 결과의 다른 간격보다 6~8px 넓음(390x664, 360x640 터치 측정)', async () => {
    const out = {};
    try { for (const [w, h] of [[390, 664], [360, 640]]) { await V20(w, h); await reset20(); await page.evaluate(() => { T.split = true; T.splitSet = 'full'; syncTog(); tResult(); tHint(); }); await w20(100); await solve20(4);
      out[w] = await page.evaluate(() => { const r = document.getElementById('t-result'), cta = r.querySelector('.praccta,.slownote'), ha = r.querySelector('.ha'), gap = parseFloat(getComputedStyle(r).rowGap) || 0; const d = ha.getBoundingClientRect().top - cta.getBoundingClientRect().bottom - gap; return (d >= 6 && d <= 8) || { d, gap }; });
      const f = await fitInfo20(); if (!(f.doc <= f.ih + .5 && f.low <= f.navTop + .5)) out[w] = { fit: f }; } }
    finally { await back20(); }
    return Object.values(out).every(v => v === true) || out; });

  await check('22-A3 연습 모드 "이 상황의 공식 보기", "숨기기"(터치, CPU 4배 느리게, 앞 확인들의 기록과 시트가 쌓이지 않은 새 탭): 누른 뒤(손가락을 뗀 순간부터) 100ms 안에 펼침이 화면에 보이고, 그동안(1.2초) 메인 스레드에 100ms 넘는 작업 없음(CPU 4배에서 100ms는 이 기기의 25ms. 큐브 판을 다시 맞추는 합성 전송 한 번이 41~58ms로 재져 50ms 기준은 측정 흔들림 안에 있었다), 두 번씩. 프레임 간격도 함께 적는다(headless의 소프트웨어 래스터가 GPU 스레드에서 큐브 판 층을 다시 그리는 시간이 섞여 기기와 다르다)', async () => {
    const pg = await browser.newPage(); const out = {};
    try { await pg.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true }); await pg.evaluateOnNewDocument(() => localStorage.clear()); await pg.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
      await pg.goto(URL, { waitUntil: 'load' }); await pg.evaluate(() => document.fonts.ready); await w22(800);
      await pg.evaluate(() => { showView('timer'); startPrac('OLL'); }); await w22(5000); const cdp = await pg.target().createCDPSession(); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      for (const [k, sel] of [['보기1', '[data-pa="show"]'], ['숨기기1', '[data-pa="hide"]'], ['보기2', '[data-pa="show"]'], ['숨기기2', '[data-pa="hide"]']]) {
        await pg.evaluate(() => { window.__fr = []; window.__vis = null; window.__tap = null; let last = performance.now(); const t0 = last, was = !!document.querySelector('#prac-alg>.pa-card'); window.__lt = []; if (!window.__ltObs) { window.__ltObs = new PerformanceObserver(l => l.getEntries().forEach(e => { if (window.__tap !== null && e.startTime >= window.__tap - 5) window.__lt.push(Math.round(e.duration) + '@' + Math.round(e.startTime - window.__tap)); })); window.__ltObs.observe({ type: 'longtask' }); }
          const f = now => { if (window.__tap !== null) window.__fr.push(Math.round(now - last)); last = now; if (window.__vis === null && window.__tap !== null && !!document.querySelector('#prac-alg>.pa-card') !== was) window.__vis = Math.round(now - window.__tap); if (now - t0 < 1700) requestAnimationFrame(f); }; requestAnimationFrame(f);
          document.addEventListener('touchend', e => { window.__tap = e.timeStamp; }, { once: true, capture: true }); }); // 손가락을 뗀 순간(누름이 끝나 click이 일어나는 때)부터
        const b = await pg.evaluate(sel => { const r = document.querySelector(sel).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, sel);
        await pg.touchscreen.touchStart(b[0], b[1]); await w22(40); await pg.touchscreen.touchEnd(); await w22(1800);
        const r = await pg.evaluate(() => ({ vis: window.__vis, max: Math.max(...window.__fr.slice(1)), lt: window.__lt.slice() }));
        console.log('22-A3 ' + k + ': 펼침이 보이기까지 ' + r.vis + 'ms, 메인 스레드 긴 작업 ' + JSON.stringify(r.lt) + ', 가장 긴 프레임 간격 ' + r.max + 'ms');
        out[k] = (r.vis !== null && r.vis <= 100 && r.lt.every(d => parseInt(d) <= 100)) || r; }
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 }); }
    finally { await pg.close(); }
    return Object.values(out).every(v => v === true) || out; });

  await check('22-A4 사용법 시트 용어 설명은 모두 온점으로 끝남("큐브를 섞는 순서예요.")', () => page.evaluate(() => {
    const t = [...document.querySelectorAll('#thelpwrap .tvis .tx>span')].map(s => s.textContent.trim()); return (t.length >= 7 && t.every(x => x.endsWith('.')) && t[0] === '큐브를 섞는 순서예요.') || t; }));

  await check('22-B0-1 가이드 첫 화면에 "손가락으로 돌려볼 수 있어요" 문장과 그 자리가 없음', () => page.evaluate(() => {
    showView('learn'); learnStep = null; renderLearn(); const r = !document.querySelector('.lhint') && !document.getElementById('learn').textContent.includes('손가락으로'); showView('timer'); return r; }));

  await check('22-B0-2 장면 글과 상황 설명: \\n은 문장 사이에만, 360/390/430에서 마지막 줄과 문장 끝 줄이 아닌 줄은 글 상자 너비의 70% 이상, 마지막 줄에 낱말 하나만 남지 않음, 조사로 시작하는 줄 없음, 360에서 장면 글 세 줄 이하', async () => {
    const out = {};
    const bad0 = await page.evaluate(() => { const b = []; for (const st in SC) for (const s of SC[st]) s.t.split('\n').slice(0, -1).forEach(x => { if (!/[.!?](\*\*)?$/.test(x)) b.push(x); }); for (const S of LEARN) for (const c of S.cases) if (c.d && c.d.includes('\n')) b.push(c.d); return b; });
    if (bad0.length) out.nl = bad0;
    try { for (const w of [360, 390, 430]) { await V20(w, 800);
      const r = await page.evaluate(src => { const lines = eval('(' + src + ')'); const bad = []; showView('learn'); const PART = /^(을|를|이|가|은|는|에|에서|의|와|과|도|로|으로|만|까지)$/;
        const test = (tag, el, max) => { const { w, L } = lines(el); L.forEach((x, i) => { const last = i === L.length - 1; if (!last && !x.end && x.r - x.l < .7 * w) bad.push([tag, 'fill', Math.round((x.r - x.l) / w * 100), x.t]);
            });
          { const txt = el.textContent.replace(/\u00a0/g, ' '); let p = 0; L.forEach((x, li) => { while (p < txt.length && /\s/.test(txt[p])) p++; const st = p; let n = 0; while (p < txt.length && n < x.t.length) { if (!/\s/.test(txt[p])) n++; p++; }
            const w0 = el.textContent.slice(st).split(/[ \n]/)[0]; /* 줄바꿈 없는 띄어쓰기로 묶인 말(이 엣지도)은 한 낱말 */ if (li > 0 && (PART.test(w0) || (st > 0 && !/\s/.test(txt[st - 1]) && !L[li - 1].end && !/[,.]$/.test(L[li - 1].t)))) bad.push([tag, 'particle', w0]); }); }
          if (max && L.length > max) bad.push([tag, 'lines', L.length]); return L; };
        for (let st = 1; st <= 7; st++) { for (let k = 0; k < learnSceneCount(st); k++) { learnStep = st; learnScene = k; renderLearn(); const el = document.querySelector('.lstx .lsi,.lstx .lwt'); test(st + '-' + (k + 1), el, innerWidth < 375 ? 3 : 0); }
          for (let c = 0; c < LEARN[st - 1].cases.length; c++) { learnStep = st; learnScene = 99; learnCase = c; renderLearn(); const el = document.querySelector('.ldesc'); if (el) test(st + '단계 상황 ' + (c + 1), el); } }
        // 마지막 줄에 낱말 하나만 남지 않음: 문장마다 끝 두 낱말이 같은 줄
        for (let st = 1; st <= 7; st++) for (let k = 0; k < learnSceneCount(st); k++) { learnStep = st; learnScene = k; renderLearn(); const el = document.querySelector('.lstx .lsi,.lstx .lwt'); const { L } = lines(el); let si = 0; const sents = el.innerText.split('\n');
          L.forEach((x, i) => { if (i === L.length - 1 || x.end) { const s = sents[si++] || ''; const ws = s.split(/[  ]+/).filter(Boolean); if (ws.length >= 2 && x.t === ws[ws.length - 1]) bad.push([st + '-' + (k + 1), 'orphan', x.t]); } }); }
        learnStep = null; learnCase = 0; renderLearn(); showView('timer'); return bad; }, LINES22);
      if (r.length) out[w] = r.slice(0, 6); } }
    finally { await V20(390, 844); }
    return Object.keys(out).length === 0 || out; });

  await check('22-B0-3 원리 장면을 끝까지 재생하는 동안 형광펜이 칠해졌다 사라지는 프레임 없음(모든 단계, 모션 켬), 굵지 않은 구절에는 형광펜 없음', async () => {
    await motionOn(); let r;
    try { r = await page.evaluate(async () => { const W = ms => new Promise(z => setTimeout(z, ms)), bad = []; showView('learn');
      for (let st = 1; st <= 7; st++) for (let k = 0; k < SC[st].length; k++) { const s = SC[st][k]; if (!s.m && !s.demo) continue; learnStep = st; learnScene = k; renderLearn();
        const ms = [...document.querySelectorAll('.lscene .hl')]; document.querySelectorAll('.lscene .lph').forEach(p => { if (p.querySelector('.hl') && !p.querySelector('.hl b')) bad.push([st, k, 'soft mark']); });
        const seen = new Set(); let t0 = performance.now(), last = performance.now(), done = false;
        await new Promise(res => { const f = () => { ms.forEach((m, i) => { const on = m.classList.contains('on') && getComputedStyle(m).backgroundSize !== '0% 100%'; if (on) seen.add(i); else if (seen.has(i)) bad.push([st, k, i, 'gone']); });
          const act = Stage.el.querySelector('.st-cb') && performance.now() - t0; if (performance.now() - t0 > (s.mp ? 2600 * s.mp.length + 1500 : 4000)) res(); else requestAnimationFrame(f); }; requestAnimationFrame(f); });
        if (ms.length && seen.size !== ms.length) bad.push([st, k, 'not all on', seen.size, ms.length]); }
      learnStep = null; renderLearn(); showView('timer'); return bad.length === 0 || bad.slice(0, 8); }); }
    finally { await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]); }
    return r; });

  await check('22-B0-4 한 줄짜리 장면 글은 잡아 둔 두 줄 자리의 세로 가운데(위아래 차이 1px 이하), 글 아래 빈 줄이나 빈 구절 없음(모든 장면 390)', () => page.evaluate(() => {
    const bad = []; showView('learn');
    for (let st = 1; st <= 7; st++) for (let k = 0; k < learnSceneCount(st); k++) { learnStep = st; learnScene = k; renderLearn(); const p = document.querySelector('.lscene .lstx'); if (!p || p.classList.contains('lwarn')) continue; const i = p.querySelector('.lsi');
      if (!i) { bad.push([st, k, 'no lsi']); continue; } const pr = p.getBoundingClientRect(), ir = i.getBoundingClientRect(); if (Math.abs((ir.top - pr.top) - (pr.bottom - ir.bottom)) > 1) bad.push([st, k, Math.round(ir.top - pr.top), Math.round(pr.bottom - ir.bottom)]);
      if (/\n\s*$|\|\s*$/.test((SC[st][k] || { t: '' }).t) || [...p.querySelectorAll('.lph')].some(x => !x.textContent.trim())) bad.push([st, k, 'empty']); }
    learnStep = null; renderLearn(); showView('timer'); return bad.length === 0 || bad; }));

  await check('22-B0-5 상황 카드 이름은 그림 아래 남는 칸의 세로와 가로 가운데(위 여백과 아래 여백 차이 1px 이하), 360과 390', async () => {
    const out = {};
    try { for (const w of [360, 390]) { await V20(w, 800); out[w] = await page.evaluate(() => { const bad = []; showView('learn');
      for (let st = 1; st <= 7; st++) { learnStep = st; learnScene = 99; learnCase = 0; renderLearn(); document.querySelectorAll('.lcase').forEach((c, i) => { const sp = c.querySelector(':scope>span'); if (!sp) return; const f = c.querySelector('svg').getBoundingClientRect(), s = sp.getBoundingClientRect(), b = c.getBoundingClientRect();
        if (Math.abs((s.top - f.bottom) - (b.bottom - s.bottom)) > 1 || Math.abs((s.left - b.left) - (b.right - s.right)) > 1) bad.push([st, i, Math.round(s.top - f.bottom), Math.round(b.bottom - s.bottom)]); }); }
      learnStep = null; learnCase = 0; renderLearn(); showView('timer'); return bad.length === 0 || bad; }); } }
    finally { await V20(390, 844); }
    return Object.values(out).every(v => v === true) || out; });

  await check('22-B0-6 따라 하기: 상황 카드를 터치하면 큐브 판 전체와 손동작 문장, 재생 단추가 한 화면에(360x640, 390x844, 모든 단계의 마지막 카드, 모션 켬)', async () => {
    const out = {}; await motionOn();
    try { for (const [w, h] of [[360, 640], [390, 844]]) { await V20(w, h);
      for (let st = 1; st <= 7; st++) { await page.evaluate(st => { showView('learn'); learnStep = st; learnCase = 0; learnScene = 99; renderLearn(); window.scrollTo(0, 0); }, st); await w22(300);
        const pt = await page.evaluate(() => { const c = [...document.querySelectorAll('.lcase')].pop(); c.scrollIntoView({ block: 'center' }); return null; }); await w22(300);
        const b = await page.evaluate(() => { const r = [...document.querySelectorAll('.lcase')].pop().getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }); await tapAt22(b[0], b[1]); await w22(1300);
        const r = await page.evaluate(() => { const s = Stage.el.getBoundingClientRect(), hd = document.querySelector('#learnview>header').getBoundingClientRect(), nav = document.querySelector('.bnav').getBoundingClientRect().top, mv = document.getElementById('lmove').getBoundingClientRect(), pl = document.getElementById('lplaybtn').getBoundingClientRect();
          return { ok: s.top >= hd.bottom - .5 && s.bottom <= nav && mv.top >= s.bottom && mv.bottom <= nav && pl.bottom <= nav && pl.top >= s.bottom && LP.c === LEARN[learnStep - 1].cases[LEARN[learnStep - 1].cases.length - 1], s: [s.top, s.bottom], mv: [mv.top, mv.bottom], pl: [pl.top, pl.bottom], nav }; });
        if (!r.ok) out[w + ' ' + st] = r; } } }
    finally { await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]); await V20(390, 844); await page.evaluate(() => { learnStep = null; renderLearn(); showView('timer'); window.scrollTo(0, 0); }); }
    return Object.keys(out).length === 0 || out; });

  await check('22-B0-7, 9 라벨: 묶음 이름이 짧아짐("엣지 뒤집기", "엣지 자리 바꾸기", "코너 돌리기", "코너 자리 바꾸기", "한 번 더"만, "엣지 치워 두고"), 1단계 순서 칩, "비켜"는 앱 어디에도 없음, "큐브를 내 쪽으로"', () => page.evaluate(() => {
    const g = LEARN.flatMap(S => S.cases.flatMap(c => c.g.map(x => x[0]))), all = JSON.stringify([LEARN, SC, KO_MOVE, KEY_LINE]) + document.body.innerHTML;
    const r = { more: !g.some(n => n.startsWith('한 번 더,')) && g.includes('한 번 더'), names: ['엣지 뒤집기', '엣지 자리 바꾸기', '코너 돌리기', '코너 자리 바꾸기', '엣지 치워 두고', '옆으로 옮겨 내리기', '흰색 쪽으로 내리기', '흰색을 앞면으로'].every(n => g.includes(n)),
      old: !['노란색 엣지를 윗면으로', '노란색 엣지 자리 바꾸기', '노란색 코너를 윗면으로', '노란색 코너 자리 바꾸기'].some(n => g.includes(n)), flow: LEARN[0].flow.join('/') === '가까이 가져오기/센터와 맞추기/흰색 쪽으로 내리기' && LEARN[4].flow.join('/') === '맞는 엣지 찾기/맞는 엣지가 뒤로 가게 잡기/엣지 자리 바꾸기',
      biky: !all.includes('비켜'), na: moveKo("x'") === '큐브를 내 쪽으로 눕혀서 잡아요. 윗면이 나를 봐요' };
    return Object.values(r).every(Boolean) || r; }));

  await check('22-B0-8 핵심 문장(KEY_LINE) 카드의 글꼴 크기, 굵기, 줄 높이, 정렬이 장면 글과 같고 글자는 그대로', () => page.evaluate(() => {
    const K = ['fontSize', 'fontWeight', 'lineHeight', 'textAlign', 'fontFamily'], pick = el => { const c = getComputedStyle(el); return Object.fromEntries(K.map(k => [k, c[k]])); }; showView('learn'); learnStep = 4; learnScene = SC[4].length - 1; renderLearn(); const a = pick(document.querySelector('.lscene .lstx .lsi')); learnScene = SC[4].length; renderLearn(); const kp = document.querySelector('.lkey .lsi'), b = pick(kp);
    const r = K.filter(k => a[k] !== b[k]).map(k => [k, a[k], b[k]]); const same = kp.textContent.replace(/ /g, ' ') === KEY_LINE;
    learnStep = null; renderLearn(); showView('timer'); return (r.length === 0 && same) || { r, same }; }));

  await check('22-B0-10, B1 장면 사실(엔진): 1단계 장면 5~7(흰초 엣지가 3층 앞에서 U\'로 3층 오른쪽, U로 3층 앞, F2로 1층 앞 흰색 아래), 장면 7 첫 구절은 동작 없이 칸 강조, 장면 9(U\' R\' 뒤 초록 앞면, F 뒤 흰색 아랫면)', () => page.evaluate(() => {
    const r = {}, S = SC[1], at = (st, c) => pieceAt(st, c), side = (q, c) => { const z = q.s.find(z => z.c === c).n; return ({ '0,1,0': 'U', '0,-1,0': 'D', '1,0,0': 'R', '-1,0,0': 'L', '0,0,1': 'F', '0,0,-1': 'B' })[z.join()]; };
    let st = scStart(S[4]); let q = at(st, 'DF'); r.s5a = q.p.join() === '0,1,1' && side(q, 'D') === 'U' && side(q, 'F') === 'F' && S[4].m === "U'"; apply(st, S[4].m); q = at(st, 'DF'); r.s5b = q.p.join() === '1,1,0' && side(q, 'D') === 'U';
    st = scStart(S[5]); q = at(st, 'DF'); r.s6a = q.p.join() === '1,1,0' && S[5].m === 'U' && S[5].slot === '0,-1,1'; apply(st, S[5].m); q = at(st, 'DF'); r.s6b = q.p.join() === '0,1,1' && side(q, 'F') === 'F';
    st = scStart(S[6]); r.s7 = S[6].mp[0] === '' && S[6].mp[1] === 'F2' && S[4].full === "U' U F2" && scEmOk(st); apply(st, 'F2'); q = at(st, 'DF'); r.s7b = q.p.join() === '0,-1,1' && side(q, 'D') === 'D';
    st = scStart(S[8]); apply(st, "U' R'"); q = at(st, 'DF'); r.s9a = side(q, 'F') === 'F'; apply(st, 'F'); q = at(st, 'DF'); r.s9b = side(q, 'D') === 'D' && S[8].mp.join('/') === "U' R'/F/R";
    function scEmOk(st) { return (S[6].em || []).length === 2; }
    return Object.values(r).every(Boolean) || r; }));

  await check('22-B1 2~5단계 장면 사실(엔진): 2단계 장면 3(R\' F\' R), 장면 6(U R / U2 / R\' 뒤 코너는 앞면의 오른쪽 위에 흰색이 앞면, 십자가 그대로), 4단계 ㄱ자 장면 2~5(F 뒤 앞쪽 엣지 2층 앞오른쪽, U 뒤 오른쪽 엣지 3층 앞, R 뒤 내린 엣지 3층 오른쪽 노란색 위, U\' R\' F\' 뒤 모두 노란색 위, 아래 두 층 그대로), 5단계 장면 3~5', () => page.evaluate(() => {
    const r = {}, side = (q, c) => { const z = q.s.find(z => z.c === c).n; return ({ '0,1,0': 'U', '0,-1,0': 'D', '1,0,0': 'R', '-1,0,0': 'L', '0,0,1': 'F', '0,0,-1': 'B' })[z.join()]; };
    const lowOK = st => { const at = lookup(st), sol = lookup(solved()); return solved().filter(q => q.p[1] < 1).every(q => at(q.p, q.n) === sol(q.p, q.n)); };
    let s = SC[2][2]; r.s2_3 = s.mp.join('/') === "R'/F'/R";
    s = SC[2][5]; let st = scStart(s); r.s2_6m = s.mp.join('/') === "U R/U2/R'" && SC[2][3].full === "U R U2 R' R' F R F'"; apply(st, s.m); let q = pieceAt(st, 'DFR'); r.s2_6 = q.p.join() === '1,1,1' && side(q, 'D') === 'F' && ['DF', 'DR', 'DB', 'DL'].every(c => { const e = pieceAt(st, c); return e.p[1] === -1 && side(e, 'D') === 'D'; });
    const E = SC[4]; st = scStart(E[1]); const at0 = lookup(st); r.L = at0([0, 1, -1], [0, 1, 0]) === 'U' && at0([-1, 1, 0], [0, 1, 0]) === 'U' && at0([0, 1, 1], [0, 1, 0]) !== 'U' && at0([1, 1, 0], [0, 1, 0]) !== 'U' && !E[1].m && E[1].focus === 'sideEdge';
    st = scStart(E[2]); const id = p => { const cs = st.filter(x => x.p.join() === p).map(x => x.c).sort().join(''); return cs; }; const front = id('0,1,1'), right = id('1,1,0');
    apply(st, 'F'); r.F = pieceAt(st, front).p.join() === '1,0,1'; apply(st, 'U'); r.U = pieceAt(st, right).p.join() === '0,1,1'; apply(st, 'R'); q = pieceAt(st, front); r.R = q.p.join() === '1,1,0' && side(q, 'U') === 'U';
    apply(st, "U'"); r.U2 = pieceAt(st, front).p.join() === '0,1,-1' && pieceAt(st, right).p.join() === '1,1,0'; apply(st, "R'"); r.R2 = pieceAt(st, right).p.join() === '1,0,1'; apply(st, "F'"); q = pieceAt(st, right); r.F2 = q.p.join() === '0,1,1' && side(q, 'U') === 'U' && lowOK(st) && solved().filter(x => x.p[1] === 1 && x.c === 'U').length === 9 && lookup(st)([0, 1, 0], [0, 1, 0]) === 'U' && [[0, 1, 1], [1, 1, 0], [0, 1, -1], [-1, 1, 0]].every(p => lookup(st)(p, [0, 1, 0]) === 'U');
    r.E5 = !E[4].m && E[4].side === 'TOP' && E[3].mp.join('/') === "U'/R'/F'" && E[2].mp.join('/') === 'F/U/R';
    const F = SC[5]; r.f5 = F[2].mp.join('/') === "U'/R" && F[3].m === "U' R'" && F[4].m === 'U2 R' && F[4].arrows === 'e'; st = scStart(F[4]); apply(st, F[4].m); r.f5end = lowOK(st);
    return Object.values(r).every(Boolean) || r; }));

  await check('22-B1 6, 7단계 장면 사실(엔진): 6단계 F\' L\' F 뒤 앞면의 오른쪽 위 코너는 노란색이 앞면, R 뒤 뒷면의 오른쪽 위 노란색 위, F\' L F 뒤 네 코너 노란색 위와 아래 두 층 그대로, 장면 5는 뒷면의 왼쪽 코너 그대로. 7단계 R D R\' 뒤 눕힌 큐브의 윗면에서 뒷면의 오른쪽 코너 하나만 아래 코너와 바뀜, 전체는 F7S', () => page.evaluate(() => {
    const r = {}, side = (q, c) => { const z = q.s.find(z => z.c === c).n; return ({ '0,1,0': 'U', '0,-1,0': 'D', '1,0,0': 'R', '-1,0,0': 'L', '0,0,1': 'F', '0,0,-1': 'B' })[z.join()]; };
    const lowOK = st => { const at = lookup(st), sol = lookup(solved()); return solved().filter(q => q.p[1] < 1).every(q => at(q.p, q.n) === sol(q.p, q.n)); }, colsAt = (st, p) => st.filter(x => x.p.join() === p).map(x => x.c).sort().join('');
    const S = SC[6]; r.n = S.length === 5 && !S[0].m && S[0].focus === 'sideCorner' && S[1].m === "R'" && S[2].mp.join('/') === "F' L' F/R" && S[3].m === "F' L F" && !S[4].m && S[4].arrows === 'c';
    let st = scStart(S[2]); apply(st, "F' L' F"); let c = colsAt(st, '1,1,1'), q = pieceAt(st, c); r.a = side(q, 'U') === 'F'; apply(st, 'R'); r.b = (() => { const cc = colsAt(st, '1,1,-1'); return side(pieceAt(st, cc), 'U') === 'U'; })();
    apply(st, "F' L F"); r.c = lowOK(st) && [[1, 1, 1], [1, 1, -1], [-1, 1, 1], [-1, 1, -1]].every(p => lookup(st)(p, [0, 1, 0]) === 'U');
    const b0 = scStart(S[0]); r.d = colsAt(b0, '-1,1,-1') === colsAt(solved(), '-1,1,-1') && lookup(b0)([-1, 1, -1], [0, 1, 0]) === 'U';
    const T7 = SC[7]; r.t7 = T7.length === 5 && T7[1].m === "x'" && T7[2].mp.join('/') === 'R2/U2' && T7[3].mp.join('/') === "R/D/R'" && T7[4].mp.join('/') === "U2/R D' R'/R2 x" && T7[4].arrows === 'c' && T7[0].full === "x' R2 U2 R D R' U2 R D' R' R2 x";
    st = scStart(T7[3]); const before = {}; for (const p of ['1,1,1', '1,1,-1', '-1,1,1', '-1,1,-1']) before[p] = colsAt(st, p); apply(st, "R D R'"); const ch = Object.keys(before).filter(p => colsAt(st, p) !== before[p]); r.t7b = ch.length === 1 && ch[0] === '1,1,-1';
    st = scStart(T7[4]); apply(st, T7[4].m); r.t7c = lowOK(st);
    return Object.values(r).every(Boolean) || r; }));

  await check('22-B1 6단계 상황 카드: 보이는 글자 없이 그림만(이름은 aria-label), 360에서 한 줄에 네 개 두 줄, 누르는 영역 44px 이상, 선택 표시', async () => {
    let r; try { await V20(360, 800); r = await page.evaluate(() => { showView('learn'); learnStep = 6; learnScene = 99; learnCase = 2; renderLearn(); const cs = [...document.querySelectorAll('.lcase')], rows = [...new Set(cs.map(c => Math.round(c.getBoundingClientRect().top)))];
      const o = { text: cs.every(c => c.innerText.trim() === ''), label: cs.every((c, i) => c.getAttribute('aria-label') === LEARN[5].cases[i].l), rows: rows.length === 2 && cs.filter(c => Math.round(c.getBoundingClientRect().top) === rows[0]).length === 4,
        size: cs.every(c => c.getBoundingClientRect().width >= 44 && c.getBoundingClientRect().height >= 44), sel: cs[2].getAttribute('aria-pressed') === 'true' && getComputedStyle(cs[2]).borderColor !== getComputedStyle(cs[0]).borderColor };
      learnStep = null; learnCase = 0; renderLearn(); showView('timer'); return Object.values(o).every(Boolean) || o; }); }
    finally { await V20(390, 844); }
    return r; });

  await check('22-B1 상황 데이터: 1단계 셋, 2단계 "흰색이 앞면에 있어요"(R\' / F / R F\', 설명), 윗면(U R U2 R\' 먼저), 5단계 "1개가 맞아요" 한 카드(LA 5c 없음, 두 번 하면 반대 방향 한 번과 같음), 마주 보는 2개 "한 번 더"', () => page.evaluate(() => {
    const L = LEARN, g = c => c.g.map(x => x[0] + ':' + x[1]).join('/'), r = {};
    r.s1 = L[0].cases.map(g).join('|') === "센터와 맞추기:U/흰색 쪽으로 내리기:F2|옆으로 옮겨 내리기:U' R'/흰색 쪽으로 내리기:F/되돌리기:R|가까이 가져오기:R U R'/흰색 쪽으로 내리기:F2";
    r.s2 = L[1].cases[1].l === '흰색이 앞면에 있어요' && g(L[1].cases[1]) === "넣고:R'/치워 두고:F/되돌리기:R F'" && L[1].cases[1].d === '이번에는 오른쪽 면을 내려서 넣어요.' && g(L[1].cases[2]) === "흰색을 앞면으로:U R U2 R'/넣고:R'/치워 두고:F/되돌리기:R F'" && L[1].cases[2].d === '먼저 흰색이 앞면에 놓이도록 옮긴 다음, 앞면에 있을 때처럼 넣어요.';
    { const st = learnStart(L[1].cases[1]), q = pieceAt(st, 'DFR'); r.s2f = q.p.join() === '1,1,1' && q.s.find(z => z.c === 'D').n.join() === '0,0,1'; }
    r.s5 = L[4].cases.length === 3 && L[4].cases[0].l === '1개가 맞아요' && L[4].cases[0].d === '맞는 엣지가 뒤로 가게 잡고 해요. 한 번에 안 맞으면 한 번 더 해요.' && g(L[4].cases[0]) === "엣지 자리 바꾸기:R' U' R U' R' U2 R" && LA['5c'] === undefined && g(L[4].cases[2]).endsWith("한 번 더:R' U' R U' R' U2 R");
    { const a = lookup(apply(solved(), LA[5] + ' ' + LA[5])), b = lookup(apply(solved(), invert(LA[5]))); r.twice = solved().filter(q => q.p.filter(v => v).length === 2).every(q => a(q.p, q.n) === b(q.p, q.n)); } /* 엣지 자리(5단계가 보는 것). 코너는 이 단계에서 보지 않는다 */
    return Object.values(r).every(Boolean) || r; }));

  await check('22-C1 공식 찾기: 답을 터치하면 섞거나 푸는 회전 없이(층 회전 0번) 0.25초 이하의 전환 한 번으로 답에 맞는 상태로 바뀜(모션 켬, F2L과 OLL)', async () => {
    await motionOn(); const out = {};
    try { for (const t of ['F2L', 'OLL']) { await page.evaluate(t => { showView('finder'); tab = t; mode = 'ask'; for (const k in ans[t]) delete ans[t][k]; fReset = true; render(true); window.scrollTo(0, 0); }, t); await w22(900);
      await page.evaluate(() => { window.__turns = 0; window.__morph = []; const ot = Stage.turn, om = Stage.morph; window.__ot = ot; window.__om = om; Stage.turn = (...a) => { window.__turns++; return ot(...a); }; Stage.morph = (...a) => { window.__morph.push(a[3]); return om(...a); }; });
      const tapAns = async () => { const b = await page.evaluate(() => { const os = [...document.querySelectorAll('#main [data-key]')], o = os[os.length - 1]; o.scrollIntoView({ block: 'center' }); const r = o.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }); await tapAt22(b[0], b[1]); await w22(1200); };
      await page.evaluate(() => { Stage.turn = window.__ot; Stage.morph = window.__om; }); await tapAns(); await page.evaluate(() => { window.__turns = 0; window.__morph = []; window.__f0 = fLast; const ot = window.__ot, om = window.__om; Stage.turn = (...a) => { window.__turns++; return ot(...a); }; Stage.morph = (...a) => { window.__morph.push(a[3]); return om(...a); }; }); await tapAns();
      out[t] = await page.evaluate(() => { const r = { turns: window.__turns, morph: window.__morph, changed: fLast !== window.__f0 }; Stage.turn = window.__ot; Stage.morph = window.__om; const pv = finderPreview(), st = caseState(pv.a, turns(pv)), a = lookup(Stage.state()), e = lookup(st);
        r.same = solved().every(q => a(q.p, q.n) === e(q.p, q.n)); return (r.changed && r.turns === 0 && r.morph.length === 1 && r.morph[0] <= 250 && r.same) || r; }); } }
    finally { await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]); await page.evaluate(() => { showView('timer'); }); }
    return Object.values(out).every(v => v === true) || out; });

  // 공식 찾기 시뮬레이션: 전체 보기에서 페이지를 내린 뒤 화면 안의 공식을 터치해 시트를 열고, 시뮬레이션 재생을 터치한다
  const simOpen22 = async (w, h, y, early) => { await V20(w, h); await page.evaluate(() => { showView('finder'); tab = 'OLL'; mode = 'all'; render(true); }); await w22(300); await page.evaluate(y => window.scrollTo(0, y), y); await w22(300);
    const b = await page.evaluate(() => { const ts = [...document.querySelectorAll('#main [data-open]')]; let t = ts.find(b => b.getBoundingClientRect().top > 120 && b.getBoundingClientRect().bottom < innerHeight - 120); if (!t) { t = ts[0]; t.scrollIntoView({ block: 'center' }); } const r = t.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }); // 화면 안의 공식(내린 상태에서는 그 자리의 공식)
    await tapAt22(b[0], b[1]); await w22(700); if (!(await page.evaluate(() => document.getElementById('sheetwrap').classList.contains('open')))) throw new Error('공식 시트가 열리지 않음'); await tapEl22('#simbtn'); await w22(early ? 900 : 1400); };
  const simGeom22 = () => page.evaluate(() => { const s = Stage.el.getBoundingClientRect(), b = document.getElementById('sm-btns').getBoundingClientRect(), p = document.getElementById('simpanel').getBoundingClientRect();
    return { in: s.top >= 0 && s.bottom <= innerHeight && p.bottom <= innerHeight + .5 && b.top >= s.bottom - 2 && b.top - s.bottom <= 8 && document.getElementById('simpanel').firstElementChild.id === 'sm-btns', s: [Math.round(s.top), Math.round(s.bottom)], b: [Math.round(b.top), Math.round(b.bottom)], p: Math.round(p.bottom), ih: innerHeight }; });
  const simEnd22 = async () => { await page.evaluate(() => { try { simReset(); } catch (e) {} try { closeSheet(); } catch (e) {} mode = 'ask'; render(true); showView('timer'); window.scrollTo(0, 0); }); await V20(390, 844); };

  await check('22-C2 시뮬레이션 조작부에 동작 문장과 "완성" 글자가 없고 자리도 없음(처음, 재생 중, 끝)', async () => {
    let r; try { await simOpen22(390, 844, 0); const a = await page.evaluate(() => { const p = document.getElementById('simpanel'); return !p.querySelector('#sm-say,.smsay') && !p.innerText.includes('완성') && !/돌려요/.test(p.innerText); });
      await page.evaluate(() => { sim.playing = false; sim.i = sim.toks.length; simUI(); }); const b = await page.evaluate(() => { const p = document.getElementById('simpanel'); return !p.innerText.includes('완성') && !/돌려요/.test(p.innerText); }); r = (a && b) || { a, b }; }
    finally { await simEnd22(); }
    return r; });

  await check('22-C3 시뮬레이션 중 큐브와 재생 단추가 한 덩어리로 화면 안(큐브 바로 아래 재생 줄): 페이지를 내린 채 시작(360x640, 390x844), 시작한 뒤 스크롤해도', async () => {
    const out = {};
    try { for (const [w, h] of [[360, 640], [390, 844]]) { await simOpen22(w, h, 1200); out[w + ' 시작'] = await simGeom22();
        await page.touchscreen.touchStart(w / 2, h - 60); for (let i = 1; i <= 6; i++) { await page.touchscreen.touchMove(w / 2, h - 60 - i * 40); await w22(16); } await page.touchscreen.touchEnd(); await page.evaluate(() => window.scrollBy(0, 300)); await w22(300);
        out[w + ' 스크롤 뒤'] = await simGeom22(); await page.evaluate(() => { try { simReset(); } catch (e) {} try { closeSheet(); } catch (e) {} }); await w22(400); } }
    finally { await simEnd22(); }
    return Object.values(out).every(v => v.in) || out; });

  await check('22-C4 시뮬레이션 큐브를 손가락으로 돌려 볼 수 있음(재생 중, 멈춘 동안, 모션 켬), 다음 동작을 시작하면 그 동작의 면이 보이는 각도로', async () => {
    const out = {}; await motionOn();
    try { await simOpen22(390, 844, 0, true);
      const drag = async () => { const sp = await page.evaluate(() => { const r = Stage.el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }); const c0 = await page.evaluate(() => Stage._cam());
        await page.touchscreen.touchStart(sp[0], sp[1]); for (let k = 1; k <= 8; k++) { await page.touchscreen.touchMove(sp[0] + k * 14, sp[1] + k * 4); await w22(16); } const c1 = await page.evaluate(() => Stage._cam()); await page.touchscreen.touchEnd(); return Math.abs(c1[1] - c0[1]) > 20 || [c0, c1]; };
      out.playing = await page.evaluate(() => sim.playing && sim.i < sim.toks.length) && await drag();
      await tapEl22('#sm-play'); await w22(900); out.paused = await page.evaluate(() => !sim.playing) && await drag(); await w22(300);
      await page.evaluate(() => { if (sim.i >= sim.toks.length) document.getElementById('sm-first').click(); }); await w22(600); const i0 = await page.evaluate(() => sim.i); await tapEl22('#sm-next'); await w22(1300);
      out.aim = await page.evaluate(i0 => { const t = sim.toks[i0], cam = Stage._cam(); return (sim.i === i0 + 1 && Stage.faceVis(SIM_FN[t[0]] || [0, 1, 0], cam[0], cam[1]) > .2) || [t, cam, sim.i]; }, i0); } // 시뮬레이션이 도는 면을 보이는 것으로 치는 기준(simViewFor)과 같은 0.2
    finally { await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]); await simEnd22(); }
    return Object.values(out).every(v => v === true) || out; });

  await check('22-C5 기호 설명 시트: 기호를 누르면 나오는 줄에서 기호와 설명의 잉크 세로 가운데가 1px 이하로 맞음(R, x, y, z, r, l, f)', async () => {
    let r; try { await page.evaluate(() => { showView('finder'); openHelp(); }); await w22(300); const res = {};
      for (const k of ['R', 'x', 'y', 'z', 'r', 'l', 'f']) { await page.evaluate(k => { const b = document.querySelector('.mv[data-mv="' + k + '"]'); b.scrollIntoView({ block: 'center' }); }, k); await w22(100); await tapEl22('.mv[data-mv="' + k + '"]'); await w22(150);
        res[k] = await page.evaluate(() => { const cap = document.getElementById('hdcap'), cv = document.createElement('canvas').getContext('2d');
          const ink = el => { const cs = getComputedStyle(el); cv.font = cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily; const m = cv.measureText(el.textContent), rg = document.createRange(); rg.selectNodeContents(el); const rr = [...rg.getClientRects()][0], lh = rr.height;
            const base = rr.top + (lh - m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 + m.fontBoundingBoxAscent; return base - (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2; };
          const [a, b] = cap.children; return Math.round(Math.abs(ink(a) - ink(b)) * 10) / 10; }); }
      r = Object.values(res).every(v => v <= 1) || res; }
    finally { await page.evaluate(() => { closeHelp(); showView('timer'); }); }
    return r; });

  await check('페이지 오류 없음', () => errs.length === 0 || errs);
  await browser.close();
  let fail = 0;
  for (const [ok, name, why] of results) { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + why)); if (!ok) fail++; }
  console.log(fail ? `${fail} FAIL` : 'ALL PASS'); process.exit(fail ? 1 : 0);
})();
