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
    const e = await page.evaluate(() => Stage.VIEWS.RU); let c;
    for (let i = 0; i < 40; i++) { await new Promise(r => setTimeout(r, 100)); c = await page.evaluate(() => Stage._cam()); if (i >= 12 && Math.abs(c[0] - e[0]) < .5 && Math.abs(c[1] - e[1]) < .5) break; } // 가라앉을 때까지 최대 4초
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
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
    const AVOID = ['가운데 칸', '향해 있어요', '보는 쪽', '옆을 보면', '뒤집', '비틀', '다시 잡기', '1번째', '2번째', '3번째', '눕히기', '세우기', '가운데 한 칸뿐', '돌려 잡'];
    const all = JSON.stringify(LEARN) + JSON.stringify(SC) + JSON.stringify(SC_PREV) + KEY_LINE + JSON.stringify(KO_MOVE) + moveKo('y2'); const hit = AVOID.filter(w => all.includes(w)); return hit.length === 0 || hit; }));
  await check('5, 7단계 자리 바꾸기 장면에 화살표 그림', () => page.evaluate(async () => {
    showView('learn'); const r = []; for (const [s, k] of [[5, 2], [7, 2]]) { learnStep = s; learnScene = k; renderLearn(); for (let w = 0; w < 40 && !document.querySelector('#larrow svg path'); w++) await new Promise(z => setTimeout(z, 50)); r.push(!!document.querySelector('#larrow svg path')); } return r.every(Boolean) || r; }));
  await check('3, 7단계 첫 장면에 앞 단계 다시 보기 카드', () => page.evaluate(() => {
    showView('learn'); const r = []; for (const s of [3, 7]) { learnStep = s; learnScene = 0; renderLearn(); r.push(!!document.querySelector('.lprev svg')); } return r.every(Boolean) || r; }));
  await check('4단계 마지막 장면 뒤 핵심 문장', () => page.evaluate(() => {
    showView('learn'); learnStep = 4; learnScene = SC[4].length; renderLearn(); return (document.querySelector('.lkey') || {}).textContent?.includes('바꾼 곳만 달라져요') || 'no key'; }));
  await check('장면을 다 보면 상황 카드 목록', () => page.evaluate(() => {
    showView('learn'); learnStep = 2; learnScene = learnSceneCount(2); renderLearn(); return document.querySelectorAll('.lcase').length === LEARN[1].cases.length || 'no cases'; }));

  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
  try {
    await check('모션 켜고: 장면을 빨리 넘기면 새 장면만 재생', async () => {
      await page.evaluate(() => { showView('learn'); learnStep = 2; learnScene = 0; renderLearn(); setTimeout(() => { learnScene = 2; renderLearn(); }, 150); });
      await new Promise(r => setTimeout(r, 3200));
      return page.evaluate(() => { const x = SC[2][2]; const want = JSON.stringify(apply(apply(scStart(x), x.m), '')); return JSON.stringify(Stage.state()) === want || 'stale scene'; }); });
    await check('모션 켜고: 센터 장면 뒤 다음 장면에 흐려짐이 남지 않음', async () => {
      await page.evaluate(() => { showView('learn'); learnStep = 1; learnScene = 0; renderLearn(); });
      await new Promise(r => setTimeout(r, 700));
      await page.evaluate(() => { learnScene = 1; renderLearn(); });
      await new Promise(r => setTimeout(r, 1000));
      return page.evaluate(() => { const o = [...document.querySelectorAll('#learnview .st-sc [class*=face], #learnview .st-sc *')].map(e => +getComputedStyle(e).opacity).filter(v => v < .95); return o.length === 0 || o.length; }); });
    await check('모션 켜고: 장면 도중 타이머로 가도 타이머 무대가 그대로', async () => {
      await page.evaluate(() => { showView('learn'); learnStep = 2; learnScene = 0; renderLearn(); setTimeout(() => showView('timer'), 200); });
      await new Promise(r => setTimeout(r, 3200));
      return page.evaluate(() => JSON.stringify(Stage.state()) === JSON.stringify(apply(solved(), 'z2 ' + T.scr)) || 'timer stage changed'); });
  } finally { await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]); }

  await check('첫 화면: "N단계 - 이름" 7줄, 원리 이름 쉼표, 이어서 하기', () => page.evaluate(() => {
    showView('learn'); learnStep = null; renderLearn();
    document.querySelector('.lpath [data-lstep="3"]').click(); document.getElementById('lback').click();
    const rows = [...document.querySelectorAll('.lpath .lstep')].map(b => b.innerText.replace(/\s+/g, ' ').trim()), t = document.getElementById('learnview').innerText;
    return (rows.length === 7 && rows[1] === '2단계 - 1층 코너 넣기' && t.includes('치워 두고, 넣고, 되돌리기') && !t.includes('·') && document.querySelector('#lcont')?.textContent.includes('3단계부터 이어서 하기')) || { rows, t }; }));

  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
  try {
    await check('모션 켜고: 가이드 탭을 여러 번 눌러도 큐브가 한 번의 속도로 돈다', async () => {
      await page.evaluate(() => { showView('learn'); showView('learn'); showView('learn'); });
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
  await check('시트: 스크롤한 채 열어도 큐브가 시트 위 보이는 곳에, 위 빈 곳을 누르면 닫히고 다시 열리지 않음', async () => {
    await page.evaluate(async () => { showView('finder'); document.querySelector('.tabs button[data-tab=OLL]').click(); await new Promise(r => setTimeout(r, 300)); document.body.style.minHeight = '2000px'; window.scrollTo(0, 400); await new Promise(r => setTimeout(r, 100)); openSheet(DATA.OLL[0], null); await new Promise(r => setTimeout(r, 600)); });
    const a = await page.evaluate(() => { let ok = true; document.querySelectorAll('.stage .st-fc').forEach(f => { const q = f.getBoundingClientRect(); if (q.top < 0 || q.bottom > innerHeight * .38 + 1) ok = false; }); return { ok, open: document.getElementById('sheetwrap').classList.contains('open'), ans: JSON.stringify(ans) }; });
    await page.mouse.click(60, 400 * 0 + 150); await new Promise(r => setTimeout(r, 500));
    const b = await page.evaluate(() => ({ open: document.getElementById('sheetwrap').classList.contains('open'), ans: JSON.stringify(ans), y: scrollY }));
    await page.evaluate(() => { document.body.style.minHeight = ''; window.scrollTo(0, 0); });
    return (a.ok && a.open && !b.open && a.ans === b.ans && b.y === 400) || { a, b }; });

  await check('23가지 경우: 끝까지 하면 완성', () => page.evaluate(() => {
    const done = st => st.every(q => { const f = Object.keys(FACES).find(F => FACES[F].join() === q.n.join()); return q.c === center(st, f); });
    const bad = []; let n = 0; LEARN.forEach((S, si) => S.cases.forEach((c, ci) => { n++; if (!done(apply(learnStart(c), learnToks(c).toks.join(' ')))) bad.push([si + 1, ci]); }));
    return (n >= 23 && bad.length === 0) || { n, bad }; })); // 계획은 23가지로 적었지만 지금 경우 수는 25

  await check('기록 시트: 흐름 그래프, 숨은 단추, 한 줄만 펼침, 분홍 최고 기록 알약, 기능 유지', () => page.evaluate(async () => {
    showView('timer'); const now = Date.now(); T.solves = []; for (let i = 0; i < 14; i++) T.solves.push({ t: 14000 - i * 150 + (i % 3) * 400, pen: 0, at: now - (14 - i) * 3600e3 });
    T.solves[5].pen = 2; T.solves[8].pen = 'DNF'; tSave(); tStats(); openHist(); await new Promise(r => setTimeout(r, 50));
    const q = s => [...document.querySelectorAll(s)], vis = el => el.offsetParent !== null, r = {};
    r.poly = q('#histwrap svg polyline').length > 0;
    r.pen0 = q('#histwrap [data-pen]').filter(vis).length === 0;
    const rows = () => q('#histwrap .hrm'); rows()[0].click();
    r.open1 = q('#histwrap [data-pen]').filter(vis).length === 3 && q('#histwrap .hx').length === 1;
    rows()[1].click(); r.only1 = q('#histwrap .hx').length === 1 && rows()[0].getAttribute('aria-expanded') === 'false';
    rows()[1].click(); r.closed = q('#histwrap [data-pen]').filter(vis).length === 0;
    const pill = document.querySelector('#histwrap .bpill'); r.pill = !!pill && pill.textContent === '최고 기록' && !/rgb\(0, 155, 72\)/.test(getComputedStyle(pill).backgroundColor);
    r.green = q('#histwrap *').every(el => !/rgb\(0, 155, 72\)/.test(getComputedStyle(el).backgroundColor));
    r.sum = q('#histwrap .hsum div').length === 4;
    rows()[0].click(); const n0 = T.solves.length; q('#histwrap [data-hp="2"]')[0].click(); r.p2 = T.solves[n0 - 1].pen === 2; q('#histwrap [data-hp="DNF"]')[0].click(); r.dnf = T.solves[n0 - 1].pen === 'DNF';
    q('#histwrap [data-hp="del"]')[0].click(); r.del = T.solves.length === n0 - 1;
    document.getElementById('hist-clear').click(); r.arm = document.getElementById('hist-clear').textContent.includes('한 번 더'); document.getElementById('hist-clear').click(); r.clr = T.solves.length === 0;
    closeHist(); return Object.values(r).every(Boolean) || r; }));
  await check('기록 시트: 기록 2개 미만이면 그래프 숨김, 더 보기 동작', () => page.evaluate(async () => {
    T.solves = [{ t: 12000 }]; openHist(); await new Promise(r => setTimeout(r, 30)); const a = !document.querySelector('#histwrap svg'); closeHist();
    T.solves = Array.from({ length: 40 }, (_, i) => ({ t: 10000 + i * 10 })); openHist(); await new Promise(r => setTimeout(r, 30));
    const b = document.querySelectorAll('#histwrap .hrm').length === 30; document.getElementById('hist-more').click(); const c = document.querySelectorAll('#histwrap .hrm').length === 40; closeHist(); T.solves = []; tStats();
    return (a && b && c) || { a, b, c }; }));

  /* ---------- 모션 체계 ---------- */
  const SRC = require('fs').readFileSync('C:/Users/노준석/Desktop/match/index.html', 'utf8');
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
  await check('모션: 시트는 열 때 스프링(--dur-3), 닫을 때 빠르게 ease-in(--dur-2), 아래가 비지 않게 시트 색을 깔아 둠', async () => {
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
    try {
      return await page.evaluate(async () => { const wait = ms => new Promise(r => setTimeout(r, ms)), sh = document.getElementById('sheetwrap').querySelector('.sheet'); const g = () => { const c = getComputedStyle(sh); return [c.transitionTimingFunction.match(/^(cubic-bezier\([^)]*\)|[\w-]+)/)[0], c.transitionDuration.split(',')[0].trim()]; };
        showView('finder'); await wait(100); openSheet(DATA.Cross[0], null); await wait(60); const open = g(); const shadow = getComputedStyle(sh).boxShadow !== 'none';
        await wait(500); closeSheet(); await wait(30); const close = g(); await wait(400); showView('timer');
        return (open[0] === 'cubic-bezier(0.3, 1.4, 0.5, 1)' && open[1] === '0.4s' && close[0] === 'cubic-bezier(0.4, 0, 1, 1)' && close[1] === '0.26s' && shadow) || { open, close, shadow }; });
    } finally { await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]); } });
  await check('모션: 탭을 바꾸면 타이머 판이 rise로 올라옴(모션 줄이기에서는 없음)', async () => {
    const run = async () => page.evaluate(async () => { showView('learn'); await new Promise(r => setTimeout(r, 40)); showView('timer'); await new Promise(r => setTimeout(r, 20)); return getComputedStyle(document.querySelector('#timerview .tpad')).animationName; });
    const off = await run();
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
    let on; try { on = await run(); } finally { await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]); }
    return (on === 'rise' && off === 'none') || { on, off }; });
  await check('기록 시트: 펼침 모션은 연 클릭에서만, 접을 때도 모션, 다시 그려도 포커스 유지, 누르는 영역 44px 이상', async () => {
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
    try {
      return await page.evaluate(async () => { const wait = ms => new Promise(r => setTimeout(r, ms)), r = {};
        showView('timer'); const now = Date.now(); T.solves = []; for (let i = 0; i < 14; i++) T.solves.push({ t: 14000 - i * 150, pen: 0, at: now - (14 - i) * 3600e3 }); tSave(); tStats(); openHist(); await wait(700);
        const row = () => document.querySelector('#histwrap .hrm'); row().focus(); row().click(); await wait(20);
        const an = () => { const x = document.querySelector('#histwrap .hx'); return x ? getComputedStyle(x).animationName : null; };
        r.openAnim = an() === 'hopen'; r.focusRow = document.activeElement === row() && row().getAttribute('aria-expanded') === 'true'; await wait(350);
        const p2 = document.querySelector('#histwrap [data-pen="2"]'); p2.focus(); p2.click(); await wait(20);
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
        showView('timer'); await wait(700); showView('learn'); await wait(30); r.lintro = an('#learn>.lintro'); r.lcont = an('#learn>.lcont'); r.lpath = an('#learn>.lpath');
        await wait(800); r.gone = !document.getElementById('learnview').classList.contains('vin'); showView('timer');
        return (r.about === 'rise' && r.enter === 'rise' && r.enterVin === '0.26s' && r.lintro === 'rise' && r.lcont === 'rise' && r.lpath === 'none' && r.gone) || r; });
    } finally { await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]); } });
  await check('모션: 숨김 visibility 지연은 토큰, 기록 줄 위 5px 죽은 영역 없음, 그래프 길이는 --dur-4', () => {
    const bad = [...SRC.matchAll(/visibility 0s[^;}]*?\s(\.\d+s)[;}]/g)].map(m => m[0]);
    const nohard = !/const D=\.6;/.test(SRC) && /\.hx\{pointer-events:none\}\.hx>\*\{pointer-events:auto\}/.test(SRC);
    return (bad.length === 0 && nohard) || { bad, nohard }; });

  /* CHECKS */

  await check('페이지 오류 없음', () => errs.length === 0 || errs);
  await browser.close();
  let fail = 0;
  for (const [ok, name, why] of results) { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + why)); if (!ok) fail++; }
  console.log(fail ? `${fail} FAIL` : 'ALL PASS'); process.exit(fail ? 1 : 0);
})();
