import './styles/tokens.css';
import './styles/base.css';
import './styles/timer.css';
import './styles/guide.css';
import './styles/sheets.css';
import './styles/layout.css';
/* 모듈은 원래 한 파일의 줄 순서대로 실행되어야 한다. 그래서 모든 모듈은 바로 앞 모듈을 맨 먼저 가져온다(data, engine, draw, sheets, finder, stage, guide, timer, main) */
import { Snd, T, newScramble, scrSet, syncTog, tBusy, tFit, tHome, tStageState, tStats } from './timer/timer.js';
import { DATA } from './finder/data.js';
import { draw } from './cube/draw.js';
import { $ } from './sheets.js';
import { candBase, render, setFLast, setTab, tab } from './finder/finder.js';
import { Stage } from './cube/stage.js';
import { learnStop, renderLearn } from './guide/guide.js';
import './test-hooks.js';

/* ---------- 화면 전환 (타이머 / 공식 찾기) ---------- */
let view='learn'; // 앱을 열면 늘 가이드가 첫 화면(하단 메뉴 순서는 그대로)
function showView(v){view=v;$('timerview').hidden=v!=='timer';$('finder').hidden=v!=='finder';$('learnview').hidden=v!=='learn';if(v!=='learn')learnStop();Stage.fit(0,1);
  document.querySelectorAll('.bnav button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.view===v));
  document.querySelector('.bnav').style.setProperty('--i',['timer','learn','finder'].indexOf(v));
  const slot=document.querySelector('#'+({timer:'timerview',learn:'learnview',finder:'finder'})[v]+' .stage-slot');Stage.stop();Stage.idle(false);Stage.focus(null,0);Stage.drag(v!=='timer'||!tBusy());Stage.mount(slot);if(v!=='timer'&&typeof Snd!=='undefined')Snd.stop();if(v==='timer')Stage.view(...tHome(),0); // 자동 회전으로 어긋난 각도를 타이머의 기본 각도로
  const anim=showView._init;showView._init=true;
  if(anim){const vw=$({timer:'timerview',learn:'learnview',finder:'finder'}[v]);vw.classList.remove('vin');void vw.offsetWidth;vw.classList.add('vin');const tk=showView._tk=(showView._tk||0)+1;setTimeout(()=>{if(showView._tk===tk)vw.classList.remove('vin');},600);} // 판이 올라오는 모션을 큐브가 흩어지는 순간과 같이 시작
  try{localStorage.setItem('cube-view',v);}catch(e){}window.scrollTo(0,0);if(v==='timer')T._stk=(T._stk||0)+1;if(v==='timer'){Stage.show(tStageState());T._scrAnim=false;if(!T.prac){T._cur=T.scr.split(' ');if(T._scrShown!==T.scr)scrSet();}tFit();}if(v==='finder'){setFLast('');render(true);}if(v==='learn')renderLearn();
  if(anim)Stage.burst();} // 탭 내용을 먼저 그린 뒤 흩어진다(가이드를 그리며 무대를 멈춰도 흩어짐이 끊기지 않게)
document.querySelector('.bnav').addEventListener('click',e=>{const b=e.target.closest('button');if(b)showView(b.dataset.view);});

newScramble();tStats();syncTog();showView(view);
/* 쉬는 시간에 그림과 후보를 미리 계산해 두어, 처음 누를 때도 바로 열리게 한다 */
(function warm(){const jobs=[];for(const m of ['OLL','PLL','F2L','Cross'])for(const c of DATA[m]){jobs.push(()=>{draw(m,c.a,0);if(m==='OLL'||m==='PLL'){const t0=tab;setTab(m);candBase(c);setTab(t0);}});}
  let i=0;const idle=window.requestIdleCallback||(f=>setTimeout(()=>f({timeRemaining:()=>8}),60));
  const run=dl=>{const end=performance.now()+Math.min(12,dl.timeRemaining());while(i<jobs.length&&performance.now()<end)jobs[i++]();if(i<jobs.length)idle(run);};
  setTimeout(()=>idle(run),700);})();
/* 손으로 쓸 때는 초점 테두리를 숨기고, 키보드를 쓸 때만 보여 준다 */
document.addEventListener('pointerdown',()=>document.documentElement.classList.add('touch'),true);
document.addEventListener('keydown',e=>{if(e.key==='Tab')document.documentElement.classList.remove('touch');},true);

/* 라이트, 다크, 기기 설정 따르기 전환 */
const THEME_ICON={auto:'<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="6.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M10 3.5a6.5 6.5 0 0 1 0 13z" fill="currentColor"/></svg>',
  light:'<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="3.6" fill="currentColor"/><g stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M10 2v2M10 16v2M2 10h2M16 10h2M4.3 4.3l1.4 1.4M14.3 14.3l1.4 1.4M4.3 15.7l1.4-1.4M14.3 5.7l1.4-1.4"/></g></svg>',
  dark:'<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M15.5 12.6A6.5 6.5 0 0 1 7.4 4.5a6.5 6.5 0 1 0 8.1 8.1z" fill="currentColor" transform="translate(.86 -.86)"/></svg>'};
const THEME_LB={auto:'기기 설정을 따라요',light:'라이트 모드로 바꿨어요',dark:'다크 모드로 바꿨어요'};
let theme=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';try{const t=localStorage.getItem('cube-theme');if(t==='light'||t==='dark')theme=t;}catch(e){}
function applyTheme(){const r=document.documentElement;r.setAttribute('data-theme',theme);const mc=document.querySelector('meta[name=theme-color]');if(mc)mc.setAttribute('content',theme==='dark'?'#0F1114':'#F6F5F2');
  document.querySelectorAll('.themebtn').forEach(b=>{b.innerHTML=THEME_ICON[theme];b.setAttribute('aria-label',theme==='dark'?'다크 모드. 누르면 라이트 모드로 바뀌어요':'라이트 모드. 누르면 다크 모드로 바뀌어요');});}
document.querySelectorAll('.themebtn').forEach(b=>b.addEventListener('click',()=>{theme=theme==='dark'?'light':'dark';try{localStorage.setItem('cube-theme',theme);}catch(e){}applyTheme();}));
applyTheme();


// 첫 화면: 글꼴이 다 오면(최대 1초) 보여준다
Promise.race([document.fonts.ready,new Promise(r=>setTimeout(r,1000))]).then(()=>requestAnimationFrame(()=>document.documentElement.classList.remove('boot')));

export { applyTheme, showView, view };
