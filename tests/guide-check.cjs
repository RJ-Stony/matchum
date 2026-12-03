// tests/guide-check.cjs — 큐브 무대 개편 확인. 실행 명령은 계획 문서 참고.
const puppeteer = require('puppeteer');
const URL = 'file:///C:/Users/노준석/Desktop/match/index.html?v=' + Date.now();
const SYM = /(^|[\s(])[RLUDFBxyz][2']?(?=[\s).,]|$)/m;
const results = []; let page;
async function check(name, fn) {
  try { const r = await fn(); results.push([r === true, name, r === true ? '' : JSON.stringify(r).slice(0, 400)]); }
  catch (e) { results.push([false, name, e.message]); }
}
(async () => {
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
    const p = await page.evaluate(() => getComputedStyle(document.querySelector('.bnav')).transitionProperty);
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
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
    await page.evaluate(() => { showView('timer'); Stage.view(...Stage.VIEWS.RU, 0); showView('learn'); });
    await new Promise(r => setTimeout(r, 200));
    await page.evaluate(() => showView('timer'));
    await new Promise(r => setTimeout(r, 1300));
    const c = await page.evaluate(() => Stage._cam());
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    const e = await page.evaluate(() => Stage.VIEWS.RU);
    return (Math.abs(c[0] - e[0]) < .5 && Math.abs(c[1] - e[1]) < .5) || c; });

  await check('판: 주요 상자에 보이는 테두리가 없음(밝은 화면, 어두운 화면)', () => page.evaluate(() => {
    const sel = '.hbtn,.scr,.tstats,.tstats div,.tile,.case,.mini,.chip,.tabs,.mode,.note,.explain,.lcase,.lplay,.lstep,.lgoal,.lwhy,.lintro,.layer,.corec,.demo,.seg,.guide,.mv,.easybtn,.praccase,.praccta,.lnext button,.lbtns button,.pen button,.sbtn,.thist-btn,.hmore,header';
    const bad = [];
    for (const theme of ['light', 'dark']) { document.documentElement.dataset.theme = theme;
      for (const v of ['timer', 'finder', 'learn']) { showView(v);
        document.querySelectorAll(sel).forEach(el => { if (el.offsetParent === null || el.matches('[aria-pressed="true"],.picked,[aria-expanded="true"]')) return; const cs = getComputedStyle(el);
          for (const s of ['Top', 'Right', 'Bottom', 'Left']) if (parseFloat(cs['border' + s + 'Width']) > 0 && !/rgba\(\d+, \d+, \d+, 0\)|transparent/.test(cs['border' + s + 'Color'])) { bad.push(theme + ' ' + v + ' ' + el.className); break; } }); } }
    delete document.documentElement.dataset.theme; showView('timer'); return bad.length === 0 || [...new Set(bad)].slice(0, 15); }));

  await check('타이머 무대: 스크램블 상태와 같음, 흰색이 위', () => page.evaluate(async () => {
    showView('timer'); newScramble(); await new Promise(r => setTimeout(r, 50));
    const a = lookup(Stage.state()), e = lookup(apply(solved(), 'z2 ' + T.scr)); return solved().every(q => a(q.p, q.n) === e(q.p, q.n)) || T.scr; }));
  await check('타이머 숫자 굴러가기: data-v가 새 값, 띠가 새 숫자 위치', () => page.evaluate(async () => {
    showView('timer'); T.solves = [{ t: 15230 }, { t: 12840 }]; tStats(); T.solves.push({ t: 11970 }); tStats(); await new Promise(r => setTimeout(r, 100));
    const b = document.querySelector('#t-stats b'), n = [...b.querySelectorAll('.od i')].map(i => i.style.getPropertyValue('--n')).join('');
    return (b.dataset.v === '11.97' && n === '1197' && b.getAttribute('aria-label') === '11.97') || { v: b.dataset.v, n }; }));

  await check('타이머: 390x844에서 시간과 기록 면이 하단 메뉴 위에 보임', () => page.evaluate(() => {
    showView('timer'); const a = document.querySelector('#t-stats').getBoundingClientRect(), n = document.querySelector('.bnav').getBoundingClientRect();
    const t = document.querySelector('#t-time').getBoundingClientRect(); return (a.bottom <= n.top && t.bottom <= n.top) || { stats: a.bottom, nav: n.top, time: t.bottom }; }));

  await check('무대: 멈춘 직후 탭을 바꿔도 타이머가 공유 무대를 덮어쓰지 않음(모션 켬)', async () => {
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
    try {
      await page.evaluate(() => { showView('timer'); T.prac = null; T.state = 'run'; T.t0 = performance.now() - 5000; stopRun(); });
      await new Promise(r => setTimeout(r, 300));
      const before = await page.evaluate(() => { showView('learn'); return JSON.stringify(Stage.state()); });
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

  /* CHECKS */

  await check('페이지 오류 없음', () => errs.length === 0 || errs);
  await browser.close();
  let fail = 0;
  for (const [ok, name, why] of results) { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + why)); if (!ok) fail++; }
  console.log(fail ? `${fail} FAIL` : 'ALL PASS'); process.exit(fail ? 1 : 0);
})();
