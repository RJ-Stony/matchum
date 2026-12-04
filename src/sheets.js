import './cube/draw.js';
import { Stage } from './cube/stage.js';
import { tFit } from './timer/timer.js';

const $=id=>document.getElementById(id);
/* 화면 높이: iOS Safari는 스크롤하면 주소창이 접히며 화면 높이(dvh, innerHeight)가 바뀐다. 배치에는 처음 한 번과 너비가 바뀔 때(화면 회전)만 잰 높이(--app-h)를 쓴다.
   높이만 바뀐 resize(주소창)는 무시해서, 스크롤하는 동안 큐브 판과 페이지 배치를 다시 계산하지 않는다. force는 확인(화면 크기를 직접 바꿀 때)용 */
const APP={w:0,h:0};
function appMeasure(force){const w=innerWidth;if(!force&&w===APP.w)return false;APP.w=w;APP.h=innerHeight;document.documentElement.style.setProperty('--app-h',APP.h+'px');return true;}
appMeasure(true);
let scrollT=-1e9;addEventListener('scroll',()=>{scrollT=performance.now();},{passive:true}); // 스크롤하는 동안 쉬는 그림(작은 큐브 그림 모션)이 본다
function appResize(force){if(!appMeasure(force))return;if(typeof Stage!=='undefined')Stage.measure();if(typeof tFit==='function')tFit(true);}
addEventListener('resize',()=>appResize(false));
/* 시트 잠금: 모든 시트와 모달이 이 두 함수로 뒤의 페이지를 잠근다. 열 때 body를 position:fixed, top:-스크롤위치로 고정하고 닫을 때 되돌린다(겹쳐 열면 마지막이 닫힐 때만 푼다).
   잠긴 동안 시트의 스크롤 영역이 아닌 곳(머리 밖, 가림막, 조작부)에서 시작한 터치와, 스크롤 영역이 맨 위나 맨 아래에 닿은 뒤 더 당기는 터치는 막는다(페이지가 움직이거나 당겨서 새로고침이 되지 않게) */
const LOCK={n:0,y:0};
function lockPage(top){if(LOCK.n++===0){LOCK.y=window.scrollY;document.body.style.top=(-(top??LOCK.y))+'px';document.body.classList.add('lock');}}
function unlockPage(){if(LOCK.n===0)return;if(--LOCK.n===0){document.body.classList.remove('lock');document.body.style.top='';window.scrollTo(0,LOCK.y);}}
{let ty=0,tx=0,sc=null;
  const scroller=t=>{const s=t.closest&&t.closest('.sheet');return s&&s.scrollHeight>s.clientHeight+1?s:null;};
  const hScroll=t=>{for(let e=t;e&&e!==document.body;e=e.parentElement){if(e.scrollWidth>e.clientWidth+1&&/auto|scroll/.test(getComputedStyle(e).overflowX))return true;}return false;};
  document.addEventListener('touchstart',e=>{if(!LOCK.n||e.touches.length>1)return;ty=e.touches[0].clientY;tx=e.touches[0].clientX;sc=scroller(e.target);},{passive:true});
  document.addEventListener('touchmove',e=>{if(!LOCK.n||e.touches.length>1||!e.cancelable)return;const y=e.touches[0].clientY,x=e.touches[0].clientX,dy=y-ty,dx=x-tx;ty=y;tx=x; // 직전 위치와 비교한 이번 움직임의 방향
    if(Math.abs(dx)>Math.abs(dy)&&hScroll(e.target))return; // 칩 줄처럼 가로로 넘기는 곳
    if(!sc){e.preventDefault();return;}
    if((dy>0&&sc.scrollTop<=0)||(dy<0&&sc.scrollTop+sc.clientHeight>=sc.scrollHeight-1))e.preventDefault();},{passive:false});}
function sheetTop(w){const s=$(w).querySelector('.sheet');if(s)s.scrollTop=0;} // 모든 시트는 열 때 맨 위에서 시작한다(이전 스크롤 위치를 남기지 않는다)
/* 시트를 닫으면 연 단추로 초점을 돌려준다(키보드로 쓰는 사람이 그 자리에서 이어 가게) */
const OPENER={};function keepOpener(k){const a=document.activeElement;OPENER[k]=a&&a!==document.body?a:null;}
function giveBack(k,fb){const a=OPENER[k]&&OPENER[k].isConnected&&OPENER[k].offsetParent!==null?OPENER[k]:fb;OPENER[k]=null;if(a)a.focus({preventScroll:true});}
const smoothB=()=>matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'; // 부드러운 스크롤도 모션 줄이기를 따른다
/* 아래로 끌어내려 닫기: 시트 맨 위에서 아래로 끌면 따라 내려오고, 충분히 내리면 닫힌다 */
function dragToClose(sheetEl,scrimEl,close){let y0=null,dy=0,t0=0,drag=false;
  sheetEl.addEventListener('touchstart',e=>{if(e.target.closest('.drag')||sheetEl.scrollTop>2||e.touches.length>1){y0=null;return;}y0=e.touches[0].clientY;dy=0;t0=performance.now();drag=false;},{passive:true});
  sheetEl.addEventListener('touchmove',e=>{if(y0===null)return;dy=e.touches[0].clientY-y0;
    if(dy>4){if(!drag){drag=true;sheetEl.style.transition='none';scrimEl.style.transition='none';}
      sheetEl.style.transform=`translateY(${dy}px)`;scrimEl.style.opacity=String(Math.max(0,1-dy/420));e.preventDefault();}
    else if(!drag&&dy<-4)y0=null;},{passive:false});
  const end=()=>{if(y0===null)return;const v=dy/Math.max(1,performance.now()-t0);sheetEl.style.transition='';scrimEl.style.transition='';sheetEl.style.transform='';scrimEl.style.opacity='';
    if(drag&&(dy>100||(dy>36&&v>0.6)))close();y0=null;drag=false;};
  sheetEl.addEventListener('touchend',end);sheetEl.addEventListener('touchcancel',end);}

export { $, APP, appResize, dragToClose, giveBack, keepOpener, lockPage, scrollT, sheetTop, smoothB, unlockPage };
