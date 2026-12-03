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

  /* CHECKS */

  await check('페이지 오류 없음', () => errs.length === 0 || errs);
  await browser.close();
  let fail = 0;
  for (const [ok, name, why] of results) { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + why)); if (!ok) fail++; }
  console.log(fail ? `${fail} FAIL` : 'ALL PASS'); process.exit(fail ? 1 : 0);
})();
