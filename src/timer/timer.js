import '../guide/guide.js';
import { DATA } from '../finder/data.js';
import { MOVES, apply, caseState, clone, fmt, invert, normalize, parse, rot, simplify, solved } from '../cube/engine.js';
import { isoView, topView } from '../cube/draw.js';
import { $, APP, dragToClose, giveBack, keepOpener, lockPage, sheetTop, smoothB, unlockPage } from '../sheets.js';
import { algHTML, easyPath, easyTokens, fullAlg, mode, nameOf, openSheet, renderSheet, setMode, setR, setTab, simOpen, tab } from '../finder/finder.js';
import { Stage } from '../cube/stage.js';
import { view } from '../main.js';

/* ---------- 타이머 ---------- */
const T={state:'idle',t0:0,inspT0:0,holdTimer:null,raf:0,splits:[],solves:[],split:false,insp:false,scr:'',inspPen:0};
try{const d=JSON.parse(localStorage.getItem('cube-timer-v1')||'{}');T.solves=d.solves||[];T.split=!!d.split;T.insp=!!d.insp;}catch(e){}
/* 구간 선택: 구간 기록 모드에서 기록할 구간. 기본은 모두(4구간), 고른 값은 localStorage에 둔다 */
const SPLITS={full:{names:['Cross','F2L','OLL','PLL'],lb:'모두'},f2l:{names:['Cross+F2L','나머지'],lb:'F2L까지'},ll:{names:['Cross','F2L','OLL+PLL'],lb:'OLL과 PLL을 한 번에 측정'}};
T.splitSet='full';try{const v=localStorage.getItem('cube-split-set');if(SPLITS[v])T.splitSet=v;}catch(e){}
const runNames=()=>SPLITS[T.state==='run'&&T._ss?T._ss:T.splitSet].names;
const jo=(w,a,b)=>{const c=w.charCodeAt(w.length-1);if(c>=0xAC00&&c<=0xD7A3)return (c-0xAC00)%28?b:a;return /[lLmMnN]$/.test(w)?b:a;}; // 받침이 있으면 b(을, 이), 없으면 a(를, 가). Cross는 "크로스", F2L은 "에프투엘"
const tBusy=()=>['hold','ready','insp','run'].includes(T.state);
function tSave(){try{localStorage.setItem('cube-timer-v1',JSON.stringify({solves:T.solves.slice(-500),split:T.split,insp:T.insp}));}catch(e){}}
function genScramble(){const F='URFDLB',AX={U:0,D:0,R:1,L:1,F:2,B:2},SUF=['',"'",'2'];const out=[];
  while(out.length<25){const f=F[Math.floor(Math.random()*6)];const n=out.length;
    if(n&&out[n-1][0]===f)continue;if(n>1&&AX[out[n-1][0]]===AX[f]&&AX[out[n-2][0]]===AX[f])continue;
    out.push(f+SUF[Math.floor(Math.random()*3)]);}return out.join(' ');}
/* 스크램블 글자: 5수씩 묶어 보여준다. faint면 기호마다 옅게 두고, 큐브가 그 동작을 돌 때 왼쪽부터 차례로 진해진다(.stk.on) */
const scrHTML=(mv,faint)=>mv.map((m,i)=>(i%5?'':(i?'</span> ':'')+'<span class="sg">')+(i%5?' ':'')+(faint?`<i class="stk">${m}</i>`:m)).join('')+'</span>';
function scrSet(faint){const el=$('t-scr');el.innerHTML=scrHTML(T.scr.split(' '),faint);el.setAttribute('aria-label','스크램블: '+T.scr);el.classList.remove('fade');T._scrShown=T.scr;tReserve();}
/* 타이머 큐브 모션: 무대는 늘 실제 회전으로 옮긴다. T._cur는 맞춘 큐브(흰색 위, 초록 앞: z2)에서 지금 무대까지 돈 동작이다.
   tCube(o): 진행 중인 회전을 기다리거나(o.wait) 버린 뒤, T._cur를 거꾸로 빠르게 되감아(o.back ms, 마지막 동작은 ease-out) 맞춘 상태에 닿고,
   o.hold ms 그대로 둔 다음 새 스크램블(T.scr)을 따라 돈다(o.fwd ms). 글자는 이전 글자가 옅어진 뒤 새 글자로 바뀐다. 모션 줄이기면 회전 없이 바로 바꾼다.
   새로 누르거나(tHint), 탭을 바꾸거나(T._stk), 다시 부르면(T._sk) 그 자리에서 손을 뗀다 */
const zState=a=>apply(solved(),'z2'+(a&&a.length?' '+a.join(' '):''));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function tCube(o){const tk=T._sk=(T._sk||0)+1,stk=T._stk,live=()=>view==='timer'&&T._sk===tk&&T._stk===stk,toks=T.scr.split(' ');T._scrAnim=true;
  if(view!=='timer'||matchMedia('(prefers-reduced-motion: reduce)').matches){T._cur=toks;Stage.show(zState(toks));scrSet();T._scrAnim=false;return true;}
  const t0=performance.now();if(o.wait)await o.wait;else Stage.show(Stage.state());if(!live())return false; // 버릴 때는 돌던 층이 원래 자리로 돌아간다
  if(JSON.stringify(Stage.state())!==JSON.stringify(zState(T._cur))){T._cur=[];Stage.show(zState([]));} // 기록과 무대가 다르면(연습 상황 등) 맞춘 상태에서 시작
  const bt=Math.max(o.back*.6,o.back-(performance.now()-t0)),fade=()=>$('t-scr').classList.add('fade');
  if(!o.hold)fade();
  if(!await tRewind(T._cur,bt,live))return false;
  if(o.hold){await sleep(o.hold-260);if(!live())return false;fade();await sleep(260);if(!live())return false;}
  scrSet(true);const marks=[...$('t-scr').querySelectorAll('.stk')];
  {const t=performance.now();for(let k=0;k<toks.length;k++){marks[k]&&marks[k].classList.add('on');const ok=await Stage.turn(toks[k],due(t,k,toks.length,o.fwd),'back');if(ok)T._cur.push(toks[k]);if(!ok||!live())return false;}}
  scrSet();T._scrAnim=false;return true;}
/* 동작이 많으면 동작당 시간을 줄인다: k번째 동작이 끝날 시각을 미리 정해 두고 남은 시간만큼 돈다(한 프레임보다 짧으면 바로 넘어간다) */
const due=(t,k,n,tot)=>{const ms=t+tot*(k+1)/n-performance.now();return ms<12?0:ms;};
/* 되감기: A(돈 동작)를 거꾸로 실제 회전으로 bt ms 안에 되돌린다. 마지막 동작은 ease-out으로 내려앉는다. 되돌린 동작은 A에서 뺀다 */
async function tRewind(A,bt,live){const back=A.slice().reverse().map(invert),t=performance.now(),L=back.length>1?Math.min(180,bt*.3):bt,rest=bt-L;
  for(let k=0;k<back.length;k++){const last=k===back.length-1,ms=last?Math.max(L,t+bt-performance.now()):due(t,k,back.length-1,rest);
    const ok=await Stage.turn(back[k],ms,last?'out':'back');if(ok)A.pop();if(!ok||!live())return false;}return true;}
/* 푸는 동안(일반 측정과 연습 모두): 큐브가 쉬지 않고 한 동작 190ms(두 번 돌리기는 220ms)로 돌고, 카메라는 한 바퀴 14초로 천천히 돈다.
   같은 면을 연달아 돌리지 않고, 가끔 두 번 돌리기가 섞인다. 돈 동작은 A에 쌓는다(일반: 맞춘 상태부터 T._cur, 연습: 측정을 시작한 상황부터 T._pw).
   A가 lo~hi 수 사이를 오가게 해(늘리다가, 마주 보는 면 하나를 끼워 순서를 바꾼 뒤 거꾸로 줄인다) 멈출 때 되감을 동작이 hi를 넘지 않는다. 그래서 마무리는 1초 안에 끝난다 */
const RUN_MS=190,RUN_MS2=220,RUN_CAM=360/14000,OPP={R:'L',L:'R',U:'D',D:'U',F:'B',B:'F'};
function runStep(R){const A=R.A,f=t=>t&&t[0],last=A[A.length-1];
  if(R.swap){R.swap=false;R.mode='in';const a=A[A.length-2];return {tok:invert(a),op:()=>A.splice(A.length-2,1)};} // 끼운 면(b)과 바뀐 a를 먼저 되돌린다(a b a' = b)
  if(R.mode==='in'){if(A.length<=R.lo)R.mode='out';else{const tok=invert(last);if(f(tok)!==R.prev)return {tok,op:()=>A.pop()};R.mode='out';}}
  if(A.length>=R.hi&&A.length>=2&&f(A[A.length-2])!==OPP[f(last)]){const b=OPP[f(last)]+(Math.random()<.18?'2':Math.random()<.5?"'":'');R.swap=true;return {tok:b,op:()=>A.push(b)};}
  const fs='URFDLB'.split('').filter(x=>x!==R.prev&&x!==f(last));const tok=fs[Math.floor(Math.random()*fs.length)]+(Math.random()<.18?'2':Math.random()<.5?"'":'');return {tok,op:()=>A.push(tok)};}
function tRunCube(){if(view!=='timer'||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  if(!T.prac&&JSON.stringify(Stage.state())!==JSON.stringify(zState(T._cur)))return;
  const A=T.prac?(T._pw=[]):T._cur,R=T._run={busy:null,A,mode:T.prac?'out':'in',prev:null,swap:false,lo:T.prac?2:6,hi:T.prac?14:18};Stage.idle(true,RUN_CAM);
  (async()=>{while(T._run===R&&T.state==='run'&&view==='timer'){const {tok,op}=runStep(R);
    R.busy=Stage.turn(tok,tok.endsWith('2')?RUN_MS2:RUN_MS,'sine').then(ok=>{if(ok){op();R.prev=tok[0];}return ok;});if(!await R.busy)return;R.busy=null;}})();}
/* 새 스크램블: 지금 섞인 큐브를 빠르게 되감아 맞춘 뒤(약 0.4초) 멈춤 없이 새 스크램블을 따라 돈다(약 0.6초). 연속으로 누르면 진행 중 모션을 버리고 마지막 스크램블로 */
function newScramble(){T.scr=genScramble();if(T._quiet)return; // stopRun은 새 스크램블을 만든 뒤 직접 tCube로 옮긴다
  tCube({back:400,hold:0,fwd:600});}
const fmtT=ms=>{if(ms==null)return '-';const t=Math.floor(ms/10)/100;if(t<60)return t.toFixed(2);const m=Math.floor(t/60);return m+':'+(t-m*60).toFixed(2).padStart(5,'0');};
const solveMs=sv=>sv.pen==='DNF'?Infinity:sv.t+(sv.pen===2?2000:0);
const showSolve=sv=>sv.pen==='DNF'?'DNF':fmtT(solveMs(sv))+(sv.pen===2?'+':'');
function aoN(n){if(T.solves.length<n)return null;const xs=T.solves.slice(-n).map(solveMs).sort((a,b)=>a-b);const cut=Math.ceil(n*0.05)||1;const mid=xs.slice(cut,n-cut);
  if(mid.some(x=>x===Infinity))return Infinity;return mid.reduce((a,b)=>a+b,0)/mid.length;}
function tStats(){const valid=T.solves.map(solveMs).filter(x=>x!==Infinity);const best=valid.length?Math.min(...valid):null;
  const b=$('t-histbtn'),n=T.solves.length,v=best==null?null:fmtT(best),pv=(b.querySelector('.tbest')||{dataset:{}}).dataset.v;
  b.innerHTML=(v?`<span class="tbl">최고 기록</span><b class="tbest" data-v="${v}"><span class="tbv${pv&&pv!==v?' up':''}">${v}</span></b><span class="tsep" aria-hidden="true">·</span>`:'')+`<span>기록 확인${n?` (${n})`:''}</span>`;
  const u=b.querySelector('.tbv.up');if(u)requestAnimationFrame(()=>requestAnimationFrame(()=>u.classList.remove('up')));} // 값이 바뀔 때만: 아래 6px에서 시작해 다음 프레임에 원래 자리로
let histN=30,histClear=false,histOpen=-1,histAnim=false,histMenu=-1,histMenuY=0; // histMenu: 벌점 알약을 펼친 줄(한 번에 한 줄)
const relT=at=>{if(!at)return '';const d=Date.now()-at;if(d<6e4)return '방금';if(d<36e5)return Math.floor(d/6e4)+'분 전';if(d<864e5)return Math.floor(d/36e5)+'시간 전';const D=new Date(at);return (D.getMonth()+1)+'월 '+D.getDate()+'일';};
/* 흐름 그래프: 최근 최대 30회. 빠를수록 위. DNF는 선을 끊고, 5회 평균은 가로 점선, 최고 기록은 분홍 점 */
function histChart(best,box){const sl=T.solves.slice(-30);if(sl.length<2)return '';
  const ms=sl.map(solveMs),fin=ms.filter(x=>x!==Infinity);if(!fin.length)return '';
  const W=Math.max(200,(box.clientWidth||344)-24),H=64,px=6,py=8,a5=aoN(5),a5ok=a5!==null&&a5!==Infinity;
  const ys=a5ok?fin.concat(a5):fin;const lo=Math.min(...ys);let hi=Math.max(...ys);if(hi-lo<1)hi=lo+1;
  const X=i=>px+(W-2*px)*i/(sl.length-1),Y=v=>py+(H-2*py)*(hi-v)/(hi-lo),f=n=>n.toFixed(1);
  const segs=[];let cur=[];ms.forEach((v,i)=>{if(v===Infinity){if(cur.length)segs.push(cur);cur=[];}else cur.push([i,v]);});if(cur.length)segs.push(cur);
  const D=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--dur-4'))||.6;let g='';
  segs.forEach(sg=>{const x0=X(sg[0][0]),x1=X(sg[sg.length-1][0]);
    if(sg.length===1)g+=`<circle class="hcp" cx="${f(x0)}" cy="${f(Y(sg[0][1]))}" r="2.5" style="--dl:${(x0/W*D).toFixed(2)}s"/>`;
    else g+=`<polyline class="hcl" pathLength="1" points="${sg.map(([i,v])=>f(X(i))+','+f(Y(v))).join(' ')}" style="--dl:${(x0/W*D).toFixed(2)}s;--d:${Math.max(.05,(x1-x0)/W*D).toFixed(2)}s"/>`;});
  if(a5ok)g+=`<line class="hca" x1="${px}" x2="${W-px}" y1="${f(Y(a5))}" y2="${f(Y(a5))}"/>`;
  const bi=best==null?-1:ms.indexOf(best);if(bi>=0)g+=`<circle class="hcb" cx="${f(X(bi))}" cy="${f(Y(best))}" r="4.5"/>`;
  return `<div class="hchart"><svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="최근 ${sl.length}회 기록 흐름">${g}</svg><div class="hleg"><span><i class="l1"></i>기록</span>${a5ok?'<span><i class="l2"></i>5회 평균</span>':''}${bi>=0?'<span><i class="l3"></i>최고 기록</span>':''}</div></div>`;}
let histPlay=-1,hxBusy=false,hxTok=0; // histPlay: 방금 눌러서 연 줄만 펼침 모션을 한 번 준다. 다시 그릴 때마다 되풀이하지 않는다
function focusKey(a){if(!a)return null;if(a.id)return '#'+a.id;const d=a.dataset;if(d.row!==undefined)return `[data-row="${d.row}"]`;if(d.menu!==undefined)return `[data-menu="${d.menu}"]`;if(d.pen!==undefined)return `[data-pen="${d.pen}"][data-i="${d.i}"]`;return null;} // 다시 그리면 눌러 둔 버튼이 사라지므로, 같은 단추를 찾아 포커스를 돌려준다
function tHist(){const box=$('hist-body');if(!box||!$('histwrap').classList.contains('open'))return;
  const sh=$('hist-sheet'),sy=sh.scrollTop,a=document.activeElement,fk=a&&box.contains(a)?focusKey(a):null;try{tHist2(box);}finally{sh.scrollTop=sy;}
  if(fk){const t=box.querySelector(fk);if(t)t.focus({preventScroll:true});}}
function tHist2(box){
  const n=T.solves.length;let h='';
  const valid=T.solves.map(solveMs).filter(x=>x!==Infinity);const best=valid.length?Math.min(...valid):null;const ao=k=>{const v=aoN(k);return v===null?'-':v===Infinity?'DNF':fmtT(v);};
  h+=`<div class="hsum"><div><span>최고 기록</span><b>${best==null?'-':fmtT(best)}</b></div><div><span>5회 평균</span><b>${ao(5)}</b></div><div><span>12회 평균</span><b>${ao(12)}</b></div><div><span>횟수</span><b>${n}</b></div></div>`;
  if(!n){box.innerHTML=h+'<p class="hempty">아직 기록이 없어요. 타이머로 기록을 측정해 보세요.</p>';return;}
  const noAnim=!histAnim;h+=histChart(best,box);histAnim=false;
  const bestI=best==null?-1:T.solves.findIndex(sv=>solveMs(sv)===best);
  const stag=!noAnim;const rows=T.solves.map((sv,i)=>({sv,i})).reverse().slice(0,histN);const play=histPlay;histPlay=-1;
  h+='<div class="hrecs">'+rows.map(({sv,i},k)=>{const isBest=i===bestI,sg=segsOf(sv),open=sg&&i===histOpen,menu=i===histMenu;
    const seg=open?sg.map(x=>x.v):null;const slow=seg?seg.indexOf(Math.max(...seg)):-1;
    const sp=seg?`<span class="hsp"><span class="hbar">${seg.map((v,k)=>`<i style="flex:${v}" class="${k===slow?'o':''}"></i>`).join('')}</span><span class="hsl">${sg[slow].n}${jo(sg[slow].n,'가','이')} 가장 오래 걸렸어요</span></span>`:'';
    const bt=(p,l)=>`<button data-hp="${p}" data-pen="${p}" data-i="${i}" aria-pressed="${p===2?sv.pen===2:sv.pen==='DNF'}">${l}</button>`;
    return `<div class="hrw${open?' open':''}${menu?' menu':''}${stag?' hst':''}" data-i="${i}"${stag?` style="--d:${Math.min(k,12)}"`:''}><div class="hrl"><button class="hrm" data-row="${i}"${sg?` aria-expanded="${!!open}"`:''}><span class="no">${i+1}</span><span class="tm"><b>${showSolve(sv)}</b>${isBest?'<em class="bpill">최고 기록</em>':''}</span><span class="rt">${relT(sv.at)}</span></button>`+
      `<div class="ha hpm"${menu?'':' inert'}>${bt(2,'+2')}${bt('DNF','DNF')}<button class="dl" data-hp="del" data-pen="del" data-i="${i}">삭제</button></div>`+
      `<button class="hmo" data-menu="${i}" aria-expanded="${menu}" aria-label="${menu?'메뉴 닫기':'벌점과 삭제'}"><i class="mo" aria-hidden="true">⋯</i><svg class="mx" viewBox="0 0 20 20" aria-hidden="true"><path d="M5.5 5.5l9 9M14.5 5.5l-9 9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button></div>`+
      (open?`<div class="hx${i===play?' hin':''}">${sp}</div>`:'')+'</div>';}).join('')+'</div>';
  if(n>histN)h+=`<button class="hmore" id="hist-more">이전 기록 ${Math.min(30,n-histN)}개 더 보기</button>`;
  h+=`<button class="hclear" id="hist-clear">${histClear?'한 번 더 누르면 모든 기록을 삭제해요':'모든 기록 삭제'}</button>`;
  box.innerHTML=h;if(noAnim)box.querySelectorAll('.hchart svg *').forEach(e=>{e.style.animation='none';});}
function openHist(){keepOpener('hist');histN=30;histClear=false;histOpen=-1;histMenu=-1;histAnim=true;$('hist-sheet').scrollTop=0;lockPage();$('histwrap').classList.add('open');tHist();$('hist-close').focus({preventScroll:true,focusVisible:false});}
function closeHist(){if(!$('histwrap').classList.contains('open'))return;$('histwrap').classList.remove('open');unlockPage();giveBack('hist',$('t-histbtn'));}
$('t-histbtn').onclick=openHist;$('hist-close').onclick=closeHist;$('hist-scrim').onclick=closeHist;
/* 줄 메뉴: …를 누르면 같은 줄 안에서 날짜가 옅어지고 +2, DNF, 삭제 알약이 들어온다. 줄 높이는 그대로, 다시 그리지 않고 클래스만 바꾼다 */
function histMenuSet(i){histMenu=i;histMenuY=$('hist-sheet').scrollTop;$('hist-body').querySelectorAll('.hrw').forEach(w=>{const on=+w.dataset.i===i,m=w.querySelector('.hmo');w.classList.toggle('menu',on);w.querySelector('.hpm').inert=!on;m.setAttribute('aria-expanded',on);m.setAttribute('aria-label',on?'메뉴 닫기':'벌점과 삭제');});}
$('hist-sheet').addEventListener('scroll',()=>{if(histMenu>=0&&Math.abs($('hist-sheet').scrollTop-histMenuY)>4)histMenuSet(-1);},{passive:true}); // 시트를 스크롤하면 닫는다
$('hist-body').addEventListener('click',e=>{const mb=e.target.closest('[data-menu]');if(mb){const i=+mb.dataset.menu;histMenuSet(histMenu===i?-1:i);return;}
  const rw=e.target.closest('[data-row]');if(rw&&!segsOf(T.solves[+rw.dataset.row]||{})){const i=+rw.dataset.row;histMenuSet(histMenu===i?-1:i);return;} // 구간 기록이 없는 줄은 줄을 눌러도 메뉴
  if(rw){if(hxBusy)return;const i=+rw.dataset.row;
    const flip=()=>{histOpen=histOpen===i?-1:i;histPlay=histOpen===i?i:-1;tHist();};
    const hx=histOpen===i&&!matchMedia('(prefers-reduced-motion: reduce)').matches?rw.closest('.hrw').querySelector('.hx'):null;
    if(hx){hxBusy=true;const tk=++hxTok;hx.classList.add('hout');const end=()=>{if(!hxBusy||tk!==hxTok)return;hxBusy=false;flip();};hx.addEventListener('animationend',end,{once:true});setTimeout(end,320);return;} // 닫을 때는 접히는 모션이 끝난 뒤에 다시 그린다
    flip();return;}const b=e.target.closest('button');if(!b)return;
  if(b.id==='hist-more'){histN+=30;tHist();return;}
  if(b.id==='hist-clear'){if(!histClear){histClear=true;tHist();setTimeout(()=>{histClear=false;tHist();},3000);return;}T.solves=[];histClear=false;T.state='idle';$('t-time').textContent='0.00';tSave();tStats();tHist();tResult();tHint();toast('모든 기록을 삭제했어요.');return;}
  const i=+b.dataset.i,sv=T.solves[i];if(!sv)return;const p=b.dataset.hp;
  if(p==='del'){T.solves.splice(i,1);histOpen=-1;histMenu=-1;toast('기록을 삭제했어요.');}else{const v=p==='DNF'?'DNF':2;sv.pen=sv.pen===v?0:v;}
  tSave();tStats();tHist();if(p==='del'){const nx=$('hist-body').querySelector(`[data-row="${Math.min(i,T.solves.length-1)}"]`);(nx||$('hist-close')).focus({preventScroll:true});}if(i===T.solves.length-1||p==='del')tResult();});
const STAGE=['Cross','F2L','OLL','PLL'];
function segsOf(sv){if(!sv.sp)return null;const pts=[0,...sv.sp,sv.t];const names=sv.ss&&SPLITS[sv.ss]?SPLITS[sv.ss].names:sv.sp.length===3?STAGE:STAGE.slice(1);return names.map((n,i)=>({n,v:pts[i+1]-pts[i]}));}
function tHint(y0){if(y0==null)y0=$('t-time').getBoundingClientRect().top;const nm=runNames(),k=T.splits.length;
  const h={idle:T.insp?'화면을 터치하면 15초 관찰을 시작해요':'화면을 길게 눌렀다 떼면 시작해요',done:'',
    hold:'초록색이 되면 화면에서 손가락을 떼요',ready:'화면에서 손가락을 떼면 시작해요',insp:'준비되면 화면을 길게 눌렀다 떼서 시작해요',
    run:T.split&&!T.prac?(k<nm.length-1?nm[k]+jo(nm[k],'를','을')+' 끝내면 화면을 터치해요':'다 맞추면 화면을 터치해 시간을 멈춰요'):(T.prac?(T.prac.stage==='Cross'?'흰 십자가':T.prac.stage)+'까지 맞추면 화면을 터치해 멈춰요':'화면을 터치하면 멈춰요')}[T.state==='pending'?T._prev:T.state]||'';
  $('t-hint').textContent=h;const stEl=$('t-stage');
  const ensure=()=>{if(stEl.dataset.k!==nm.join()||!stEl.classList.contains('steps')){stEl.dataset.k=nm.join();stEl.innerHTML=nm.map(x=>`<span><b>${x}</b><em class="mono"></em></span>`).join('');}};
  const on=T.state==='run'||T.state==='insp'||T.state==='ready'||T.state==='hold';
  if(on&&T.split&&!T.prac){const n=T.state==='run'?T.splits.length:-1;ensure();stEl.className='tstage steps'+(T.state==='run'?'':' pre');
    [...stEl.children].forEach((sp,i)=>{sp.className=i<n?'done':i===n?'now':'';const em=sp.querySelector('em');if(i<n&&!em.textContent)em.textContent=fmtT(T.splits[i]-(i?T.splits[i-1]:0));if(i>=n)em.textContent='';});}
  else{stEl.className='tstage';stEl.dataset.k='';stEl.textContent=T.prac&&T.state==='run'?T.prac.stage+' 연습 중':'';}
  const pad=$('tpad');pad.classList.toggle('hold',T.state==='hold');pad.classList.toggle('ready',T.state==='ready');pad.classList.toggle('insp',T.state==='insp');
  document.body.classList.toggle('running',on);document.body.classList.toggle('trun',T.state==='run');$('t-result').classList.toggle('faded',on);if(view==='timer'){if(T._scrAnim&&T.state!=='idle'&&T.state!=='done'){T._scrAnim=false;T._sk=(T._sk||0)+1;Stage.show(tStageState());if(!T.prac){T._cur=T.scr.split(' ');scrSet();}Stage.view(...tHome(),0);} // 멈춘 뒤 모션이나 섞는 중에 새로 시작하면 모션을 끝 상태(새 스크램블)로 건너뛴다
    // 쉬는 동안(idle, done)에는 섞인 큐브를 손으로 돌려 볼 수 있다. 누르기 시작하면(hold, ready, insp, run) 끄고 카메라를 처음 각도로 부드럽게 돌린다
    const busy=tBusy(),home=tHome();Stage.drag(!busy);
    if(busy&&!T._busy&&!T._scrAnim){const c=Stage._cam();if(Math.abs(c[0]-home[0])>.5||Math.abs(c[1]-home[1])>.5)Stage.view(...home,400);}T._busy=busy;}if(!on&&T._lifted)tFit();liftCore(on,y0);} // 멈춘 순간(running을 뗀 같은 프레임)에 화면 맞춤을 먼저 하고 숫자를 옮긴다
/* 화면에 한 번에 들어오게: 쉬는 상태(대기, 결과, 새 최고 기록, 벌점 선택, 연습)에서 타이머 내용이 하단 메뉴 위로 다 들어오지 않으면 큐브 판을 먼저 줄인다(최소 높이까지).
   그래도 넘치면 페이지가 스크롤되고, 맨 아래 내용은 하단 메뉴 위 12px까지 올라온다(body 아래 여백). 높이는 --app-h(처음 잰 화면 높이)라 스크롤 중에는 다시 계산하지 않는다.
   상태가 바뀔 때와 너비가 바뀔 때만 부른다. 측정 중(running)에는 큐브 판을 그대로 둔다 */
const T_STAGE={max:()=>APP.w<390?276:256,min:184,pmin:170}; // pmin: 연습 모드는 숫자가 처음 화면에 다 보이도록 판을 더 줄인다(큐브 100px 이상)
function tFit(){const tv=$('timerview');if(view!=='timer'||tv.hidden||document.body.classList.contains('running'))return;
  tv.classList.toggle('tcompact',APP.h<820&&!!$('t-result').querySelector('.segs')); // 구간 기록 결과는 작은 화면(아이폰 Safari의 보이는 높이)에서도 한 화면에: 큰 숫자와 여백을 화면 높이에 맞춰 줄인다. 높이는 처음 잰 값(APP.h)만 쓴다
  tv.classList.toggle('pdone',!!T.prac&&T.state==='done'&&!!T.prac.last);
  const pa=tv.querySelector('.pa-card');if(pa)pa.style.maxHeight='';
  const max=T_STAGE.max(),min=T.prac?T_STAGE.pmin:T_STAGE.min,prev=tv.style.getPropertyValue('--stage-h');tv.classList.add('tmeasure'); // 내용의 원래 높이(늘이지 않은 높이)를 큐브 판이 가장 클 때로 잰다. 판 높이는 건드리지 않는다(바뀌는 중이어도)
  const cs=getComputedStyle(document.body),padB=parseFloat(cs.paddingBottom)||0,top=parseFloat(getComputedStyle(document.documentElement).paddingTop)||0,sh=tv.querySelector('.stage'),d=(sh?sh.offsetHeight:max)-max+document.body.getBoundingClientRect().top-top; // d: 판이 가장 클 때 문서 좌표로 바꾸는 값
  const over=tv.getBoundingClientRect().bottom-d-(APP.h-padB);
  const tOver=T.prac?$('t-time').getBoundingClientRect().bottom-d-(APP.h-padB+12-8):0; // 연습: 숫자는 처음 화면(스크롤 0)에서 하단 메뉴 8px 위까지
  const need=Math.max(over,tOver),h=need>.5?Math.max(min,Math.floor(max-need)):max;tv.classList.remove('tmeasure');tv.style.setProperty('--stage-h',h+'px');
  if(pa&&tOver-(max-h)>.5)pa.style.maxHeight=Math.max(40,Math.floor(pa.offsetHeight-(tOver-(max-h))))+'px'; // 판을 최소로 줄여도 숫자가 가려지면 펼친 공식 칸을 줄이고 안에서 스크롤
  if(prev&&prev!==h+'px'&&!matchMedia('(prefers-reduced-motion: reduce)').matches){const t0=performance.now(),el=Stage.el;let lh=-1;const f=()=>{if(view!=='timer')return;const h=el.clientHeight;if(h!==lh){lh=h;Stage.measure();}if(performance.now()-t0<660)requestAnimationFrame(f);};requestAnimationFrame(f);} // 큐브 판 높이가 바뀌는 동안(--dur-4) 큐브도 판에 맞춰 함께 줄어든다
  else Stage.measure();tReserve();} // 연습을 켜고 끄면 카메라 높이(--stage-cam-top)도 바뀌므로 늘 다시 잰다
/* 스크램블(상황 만들기) 글자는 큐브 판 아래쪽에 겹쳐 놓인다. 글자 줄 수만큼 큐브가 비켜 서게(--stage-res-b) 실제 글자 높이로 잡는다(두 줄이 되어도 겹치지 않게) */
function tReserve(){const tv=$('timerview'),tx=$('t-scr');if(!tx.offsetHeight)return;const h=parseFloat(tv.style.getPropertyValue('--stage-h'))||T_STAGE.max(),m=.1*Math.min(tv.clientWidth-32,h); // 무대 자동 맞춤은 가장자리 여백 m을 따로 둔다
  const v=Math.max(0,Math.ceil(tx.offsetHeight+12+8-m))+'px'; // 글자 위 8px 띄움
  tv.style.setProperty('--stage-floor-b',Math.ceil(tx.offsetHeight+12+8)+'px'); // 큐브 바닥 그림자는 글자 위 8px부터(두 줄이어도 겹치지 않게)
  if(tv.style.getPropertyValue('--stage-res-b')===v)return;tv.style.setProperty('--stage-res-b',v);if(view==='timer')Stage.measure();}
function liftCore(on,y0){const c=$('tcore');if(!c)return; // 실행 중에는 타이머를 화면 가운데로 올린다
  // 단계 상자가 생기거나 없어져 레이아웃이 바뀌어도, 지금 보이는 위치에서 이어서 움직이게 한다(튀지 않게)
  const tt=$('t-time').getBoundingClientRect();const m=getComputedStyle(c).transform;const ty=m&&m!=='none'?new DOMMatrix(m).m42:0;
  const jump=y0==null?0:y0-tt.top;if(on===!!T._lifted&&Math.abs(jump)<0.5)return;T._lifted=on;
  const vh=window.visualViewport?window.visualViewport.height:window.innerHeight;let target=on?Math.round(vh/2-(tt.top-ty+tt.height/2)):0;
  if(on){const sb=Stage.el.getBoundingClientRect().bottom,st=$('t-stage').getBoundingClientRect().top-ty;target=Math.max(target,Math.ceil(sb+16-st));} // 구간 칩(또는 연습 중 글자)은 큐브 판 아래 16px 이상
  const prev=c.style.transition;c.style.transition='none';c.style.setProperty('--lift',(ty+jump)+'px');void c.offsetWidth;c.style.transition=prev;c.style.setProperty('--lift',target+'px');}
function tResult(){tResult0();tFit();}
function tResult0(){const box=$('t-result');
  if(T.state==='run'||T.state==='hold'||T.state==='ready'||T.state==='insp'){box.classList.add('faded');return;}box.classList.remove('faded');
  if(T.prac){if(T.state!=='done'||!T.prac.last){box.innerHTML='';return;}const L=T.prac.last;let h='';
    if(L.c){const m=T.prac.stage;h+=`<div class="praccase"><span class="pc-fig">${m==='F2L'?isoView(caseState(L.c.a,L.k)):topView(caseState(L.c.a,L.k),m==='OLL'?'OLL':'PLL')}</span><div><b>방금 상황: ${nameOf(m,L.c)}</b><div class="mono pc-alg">${algHTML(L.c.a,L.k)}</div></div></div>
      <div class="pen"><button data-pnext="1" class="pmain">다음 상황</button><button data-pdetail="1">공식 자세히</button></div>`;}
    else h+='<div class="pen"><button data-pnext="1" class="pmain">다음 스크램블</button></div>';
    box.innerHTML=h;return;}
  if(T.state!=='done'||!T.solves.length){box.innerHTML='';return;}const sv=T.solves[T.solves.length-1];
  let h=T._newBest&&sv===T.solves[T.solves.length-1]?'<span class="newbest">최고 기록</span>':'';
  const sg=segsOf(sv);if(sg){const seg=sg.map(x=>x.v);const tot=seg.reduce((a,b)=>a+b,0)||1;const slow=seg.indexOf(Math.max(...seg));
    const col=i=>i===slow?'var(--hl-e)':`color-mix(in srgb,var(--muted) ${[26,40,54,68][i]}%,transparent)`; // 구간마다 다른 옅은 회색, 가장 오래 걸린 구간만 하늘색
    h+=`<div class="segs"><div class="segbar">${sg.map((x,i)=>`<i class="${i===slow?'o':''}" style="--c:${col(i)};flex-grow:${x.v};animation-delay:${i*70}ms"></i>`).join('')}</div>
      <div class="seglb" style="--n:${sg.length}">${sg.map((x,i)=>`<span class="${i===slow?'o':''}" style="--c:${col(i)}"><i class="sd" aria-hidden="true"></i><b>${x.n}</b><em class="mono">${fmtT(x.v)}</em></span>`).join('')}</div></div>
      `+(STAGE.includes(sg[slow].n)?`<button class="praccta" data-prac="${sg[slow].n}"><span><b>${sg[slow].n}</b>${jo(sg[slow].n,'가','이')} 가장 오래 걸렸어요</span><span class="go">연습하기<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3.5l4.5 4.5L6 12.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></span></button>`:`<p class="slownote"><b>${sg[slow].n}</b>${jo(sg[slow].n,'가','이')} 가장 오래 걸렸어요</p>`);}
  h+=`<div class="ha"><button data-pen="2" aria-pressed="${sv.pen===2}">+2</button><button data-pen="DNF" aria-pressed="${sv.pen==='DNF'}">DNF</button><button class="dl" data-pen="del">삭제</button></div>`;
  box.innerHTML=h;}
$('t-result').addEventListener('pointerdown',e=>{if(e.target.closest('button'))e.stopPropagation();});
$('t-result').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;e.stopPropagation();const sv=T.solves[T.solves.length-1];const y0=$('t-time').getBoundingClientRect().top; // 배치가 바뀌기 전 숫자 위치: 숫자는 여기서 새 자리로 한 방향으로만 옮겨 간다
  if(b.dataset.prac){startPrac(b.dataset.prac,y0);return;}
  if(b.dataset.pnext){T.state='idle';$('t-time').textContent='0.00';newPrac(true);tResult();tHint(y0);return;}
  if(b.dataset.pdetail){const L=T.prac.last;T._backToTimer={tab,mode};setTab(T.prac.stage);setMode('all');openSheet(L.c,null);setR(L.k);renderSheet();return;}
  const p=b.dataset.pen;if(p==='del'){T.solves.pop();T.state='idle';$('t-time').textContent='0.00';}else{const v=p==='DNF'?'DNF':2;sv.pen=sv.pen===v?0:v;$('t-time').textContent=showSolve(sv);}
  tSave();tStats();tHist();tResult();tHint(y0);});
function tickRun(){if(T.state!=='run')return;$('t-time').textContent=fmtT(performance.now()-T.t0);T.raf=requestAnimationFrame(tickRun);}
function tickInsp(){if(T.state!=='insp'&&T.state!=='hold'&&T.state!=='ready')return;if(!T.inspT0)return;const el=(performance.now()-T.inspT0)/1000;
  if(T.state==='insp')$('t-time').textContent=el>=17?'DNF':el>=15?'+2':String(Math.ceil(15-el));requestAnimationFrame(tickInsp);}
/* 입력 시각: 이벤트의 timeStamp는 performance.now()와 같은 시계다. 처리(긴 프레임)가 늦어도 실제로 누르고 뗀 순간으로 잰다. 이상한 값이면 지금 */
function evT(e){const n=performance.now(),t=e&&e.timeStamp;return typeof t==='number'&&t>0&&t<=n&&n-t<1000?t:n;}
function startRun(at){const now=at??performance.now();T.inspPen=0;if(T.inspT0){const el=(now-T.inspT0)/1000;T.inspPen=el>=17?'DNF':el>=15?2:0;}T.inspT0=0;
  T.state='run';T.splits=[];T._ss=T.splitSet;T._lastTap=-1e9;T.t0=now;tHint();tResult();tickRun();tRunCube();if(T.split&&!T.prac)Snd.start();}
function stopRun(at){const t=(at??performance.now())-T.t0;const y0=$('t-time').getBoundingClientRect().top;cancelAnimationFrame(T.raf);Snd.stop();
  {const R=T._run;T._run=null;Stage.idle(false);if(view==='timer')Stage.view(...tHome(),600); // 멈추면 카메라는 처음 각도로
  if(T.prac){const P=T.prac;P.times.push(Math.round(t));P.last=P.cur||{}; // Cross는 상황(cur)이 없다: 빈 기록으로 남겨 결과(다음 스크램블 단추)를 보인다
    T.state='done';const stk=T._stk,live=()=>view==='timer'&&T._stk===stk&&T.prac===P&&T.state==='done';
    (async()=>{if(R&&R.busy)await R.busy;if(live()&&T._pw)await tRewind(T._pw,600,live);})(); // 돈 동작을 실제 회전으로 되감아 방금 연습한 상황으로 돌아온다(1초 안)
    $('t-time').textContent=fmtT(t);const tt=$('t-time');tt.classList.remove('stopped');void tt.offsetWidth;tt.classList.add('stopped');pracUI();tResult();tHint(y0);return;}
  const sv={t:Math.round(t),pen:T.inspPen||0,scr:T.scr,at:Date.now()};const nm=SPLITS[T._ss||T.splitSet].names;if(T.split&&T.splits.length===nm.length-1){sv.sp=T.splits.map(Math.round);sv.ss=T._ss||T.splitSet;}
  const prevBest=T.solves.map(solveMs).filter(x=>x!==Infinity);T._newBest=prevBest.length>0&&solveMs(sv)<Math.min(...prevBest);
  T.solves.push(sv);T.state='done';$('t-time').textContent=showSolve(sv);const tt=$('t-time');tt.classList.remove('stopped');void tt.offsetWidth;tt.classList.add('stopped');tSave();tStats();tHist();T._quiet=true;try{newScramble();}finally{T._quiet=false;}tCube({wait:R&&R.busy,back:600,hold:900,fwd:1000});tResult();tHint(y0);}} // 멈추면: 남은 역순을 실제 회전으로 빠르게 돌아 맞춘 상태에 닿고, 0.9초 쉰 뒤 새 스크램블을 따라 돈다

/* ---------- 단계 연습: 다 맞춘 큐브에 준비 동작을 돌려 그 단계의 상황을 바로 만든다 ---------- */
/* 공식 안의 큐브 전체 회전(x, y, z)을 없애고, 같은 효과의 면 동작으로 바꾼다 */
const VEC={R:[1,0,0],L:[-1,0,0],U:[0,1,0],D:[0,-1,0],F:[0,0,1],B:[0,0,-1]};
const vecName=v=>Object.keys(VEC).find(k=>VEC[k].join()===v.join());
function derotate(alg,mode){let map=v=>v;const out=[];
  for(const [b,n] of parse(alg)){
    if('xyz'.includes(b)){const [ax,,dir]=MOVES[b];const prev=map;const q=dir*n*(mode?1:-1);map=v=>prev(rot(v,ax,q));continue;}
    const up=b.toUpperCase();
    if('RLUDFB'.includes(up)){const nb=vecName(map(VEC[up]));out.push([b===up?nb:nb.toLowerCase(),n]);continue;}
    const fol={M:'L',E:'D',S:'F'}[b];const v=map(VEC[fol]);const nb=vecName(v);const sl={L:['M',1],R:['M',-1],D:['E',1],U:['E',-1],F:['S',1],B:['S',-1]}[nb];
    out.push([sl[0],sl[1]===1?n:(4-n)%4]);}
  return fmt(out.filter(x=>x[1]));}
function noRot(alg){if(!/[xyz]/.test(alg))return alg;const target=normalize(apply(solved(),alg));const key=s=>s.map(q=>q.p+'/'+q.n+'/'+q.c).sort().join(';');const tk=key(target);
  for(const mode of [0,1]){const d=derotate(alg,mode);if(key(normalize(apply(solved(),d)))===tk)return d;}return null;}
function pracSetup(m,c,k){ // 큐브 전체 회전(x, y, z)이 없는 것 중 가장 짧은 준비 동작
  const cands=[];const own=noRot(fullAlg(c.a,k));if(own)cands.push(simplify(invert(own)));
  const st=caseState(c.a,k);cands.push(simplify(invert(easyTokens(easyPath(st,m)))));
  cands.sort((a,b)=>parse(a).length-parse(b).length);return cands[0];}
/* 타이머 무대가 보여 줄 상태와 각도: 연습 중이면 만든 상황(P.st, 노란 면 위는 위에서 본 각도), 아니면 지금 스크램블 */
function tStageState(){const P=T.prac;return P&&P.st?clone(P.st):apply(solved(),'z2 '+T.scr);}
function tHome(){const P=T.prac;return P&&P.cur&&P.stage!=='F2L'?Stage.VIEWS.TOP:Stage.VIEWS.RU;}
/* 새 연습 상황. 진행 중인 타이머 큐브 모션(멈춘 뒤 맞추기, 새 스크램블 따라 돌기)은 버리고, 큐브는 그 자리에서 바로 연습 상황이 된다(now: 연습에 들어온 순간). Cross는 새 스크램블 */
function newPrac(now){const P=T.prac;if(!P)return;const m=P.stage;T._sk=(T._sk||0)+1;T._scrAnim=false;T._run=null;
  if(m==='Cross'){P.cur=null;P.st=null;if(now){T.scr=genScramble();T._cur=T.scr.split(' ');Stage.show(zState(T._cur));scrSet();Stage.view(...tHome(),0);}else newScramble();pracAlgUI();tFit();return;}
  const list=DATA[m];const c=list[Math.floor(Math.random()*list.length)];const k=Math.floor(Math.random()*4);
  const setup=pracSetup(m,c,k);P.cur={c,k,setup};T.scr=setup;const mv=setup.split(' ');
  $('t-scr').innerHTML=scrHTML(mv);$('t-scr').setAttribute('aria-label','준비 동작: '+setup);
  P.st=normalize(apply(solved(),setup));Stage.show(P.st);Stage.view(...tHome(),0);pracAlgUI();tFit();}
function pracUI(){pracUI0();tFit();}
function pracUI0(){const P=T.prac;$('pracbar').hidden=!P;document.body.classList.toggle('prac',!!P);
  if(!P){$('scr-lb').textContent='스크램블';$('scr-note').hidden=true;$('t-new').lastChild.textContent='새로 섞기';$('t-new').setAttribute('aria-label','새 스크램블');return;}
  $('prac-name').textContent=P.stage+' 연습';const n=P.times.length;$('prac-stat').textContent=n?` ${n}회, 평균 ${fmtT(P.times.reduce((a,b)=>a+b,0)/n)}`:' 아직 기록이 없어요';
  if(P.stage==='Cross'){$('scr-lb').textContent='스크램블';$('scr-note').hidden=false;$('scr-note').innerHTML='<span>흰 십자가까지 맞추면 화면을 터치해 멈춰요</span>';$('t-new').lastChild.textContent='새로 섞기';$('t-new').setAttribute('aria-label','새 스크램블');}
  else{$('scr-lb').textContent='상황 만들기';$('scr-note').hidden=false;$('scr-note').innerHTML='<span><i>1</i><span>맞춘 큐브를 노란 면이 위, <span class="nw">초록 면이 앞으로 오게 잡아요</span></span></span><span><i>2</i><span>위 큐브의 아래쪽 순서대로 돌리면 <span class="nw">연습할 상황이 만들어져요</span></span></span>';$('t-new').lastChild.textContent='다른 상황';$('t-new').setAttribute('aria-label','다른 상황');}}

/* 연습: 만든 상황의 공식을 바로 볼 수 있게 한다. 한 번 펼치면 다음 상황에서도 펼친 채로 둔다 */
function pracAlgUI(){const box=$('prac-alg');const P=T.prac;if(!P||!P.cur){box.hidden=true;box.innerHTML='';return;}box.hidden=false;const {c,k}=P.cur;const m=P.stage;
  if(!P.show){box.innerHTML='<button class="pa-open" data-pa="show"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M2.5 10s2.7-5 7.5-5 7.5 5 7.5 5-2.7 5-7.5 5-7.5-5-7.5-5z" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="10" cy="10" r="2.3" fill="currentColor"/></svg>이 상황의 공식 보기</button>';return;}
  box.innerHTML=`<div class="pa-card"><div class="pa-head"><b>${nameOf(m,c)}</b><button class="pa-hide" data-pa="hide">숨기기</button></div>
    <div class="mono pa-alg">${algHTML(c.a,k)}</div>
    <button class="pa-sim" data-pa="sim"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M6 4v12l10-6z" fill="currentColor"/></svg>시뮬레이션으로 보기</button></div>`;}
$('prac-alg').addEventListener('click',e=>{const b=e.target.closest('[data-pa]');if(!b||!T.prac)return;const a=b.dataset.pa;
  if(a==='show'||a==='hide'){T.prac.show=a==='show';pracAlgUI();tFit();return;}
  if(a==='sim'){const {c,k}=T.prac.cur;T._backToTimer={tab,mode};setTab(T.prac.stage);setMode('all');openSheet(c,null);setR(k);renderSheet();simOpen();}}); // 시트는 처음부터 시뮬레이션이 재생되는 모습으로 열린다(중간 화면 없이 한 번에)

function startPrac(stage,y0){if(y0==null)y0=$('t-time').getBoundingClientRect().top;T.prac={stage,times:[],cur:null,last:null};T.state='idle';$('t-time').textContent='0.00';newPrac(true);pracUI();tResult();tHint(y0);window.scrollTo({top:0,behavior:smoothB()});}
function endPrac(){const y0=$('t-time').getBoundingClientRect().top;T.prac=null;pracUI();pracAlgUI();newScramble();T.state=T.solves.length?'done':'idle';$('t-time').textContent=T.solves.length?showSolve(T.solves[T.solves.length-1]):'0.00';tResult();tHint(y0);}
$('prac-end').onclick=endPrac;
function press(at){ // 누르는 순간(at: 입력 이벤트 시각)
  if(T.state==='run'){if(T.split&&!T.prac&&T.splits.length<runNames().length-1){const now=at??performance.now();if(now-Snd.lastAt<600)return; // 방금 소리로 남긴 구간을 같은 손길로 또 남기지 않는다
      T._lastTap=now;tSplit(now);return;}stopRun(at);T._justStopped=true;return;}
  if(T.state==='idle'||T.state==='done'){if(T.insp){T._prevIdle=T.state;T.state='insp-pre';return;}}
  if(T.state==='idle'||T.state==='done'||T.state==='insp'){ // 바로 반응하지 않고, 0.15초 이상 누르고 있을 때부터 준비 상태로 바꾼다
    T._prev=T.state;T.state='pending';clearTimeout(T.holdTimer);
    T.holdTimer=setTimeout(()=>{if(T.state!=='pending')return;T.state='hold';if(!T.inspT0)$('t-time').textContent='0.00';tHint();
      T.holdTimer=setTimeout(()=>{if(T.state==='hold'){T.state='ready';tHint();}},300);},150);}}
function tSplit(at){T.splits.push((at??performance.now())-T.t0);tHint();}
function cancelHold(quiet){clearTimeout(T.holdTimer);const back=T.state==='insp-pre'?(T._prevIdle||'idle'):(T._prev||(T.solves.length?'done':'idle'));T.state=T.inspT0?'insp':back;T._py=null;tHint();if(T.inspT0)tickInsp();
  if(!quiet&&T.state!=='insp'){const h=$('t-hint');h.classList.remove('nudge');void h.offsetWidth;h.classList.add('nudge');}}
function release(at){ // 화면에서 손가락을 떼는 순간(at: 입력 이벤트 시각)
  if(T._justStopped){T._justStopped=false;return;}
  if(T.state==='insp-pre'){T.state='insp';T.inspT0=at??performance.now();tHint();tResult();tickInsp();return;}
  if(T.state==='ready'){startRun(at);return;}
  if(T.state==='pending'){cancelHold(true);showTapHint();return;}
  if(T.state==='hold')cancelHold(false);}
let tapHintT=0;function showTapHint(){const h=$('t-hint');if(T.state==='done'&&!h.textContent){h.textContent='화면을 길게 눌러야 시작해요';clearTimeout(tapHintT);tapHintT=setTimeout(()=>{if(T.state==='done')tHint();},1500);}
  h.classList.remove('nudge');void h.offsetWidth;h.classList.add('nudge');}
$('tpad').addEventListener('pointerdown',e=>{if(T.state==='run')return;if(e.target.closest('button')||e.target.closest('.tresult'))return;T._py=e.clientY;T._px=e.clientX;if(T.state==='idle'||T.state==='done')T._prevIdle=T.state;try{$('tpad').setPointerCapture(e.pointerId);}catch(_){}press(evT(e));}); // 손가락이 타이머 밖으로 나가도 이 누름을 계속 따라간다
// 누른 직후(0.15초 안)에 10px 넘게 움직이면 화면을 넘기려는 것으로 보고 취소한다. 준비 상태부터는 손이 흔들려도 유지한다
$('tpad').addEventListener('pointermove',e=>{if((T.state==='pending'||T.state==='insp-pre')&&T._py!=null&&Math.hypot(e.clientX-T._px,e.clientY-T._py)>10)cancelHold(true);});
$('tpad').addEventListener('pointerup',e=>{T._py=null;if(e.target.closest('button'))return;release(evT(e));});
$('tpad').addEventListener('pointercancel',()=>{if(T.state==='pending'||T.state==='hold'||T.state==='ready'||T.state==='insp-pre')cancelHold(true);});
// 맞추는 중에는 화면 어디를 눌러도 기록하거나 멈춘다
document.addEventListener('pointerdown',e=>{if(view==='timer'&&T.state==='run'){e.preventDefault();e.stopPropagation();press(evT(e));}},true);
document.addEventListener('pointerup',e=>{if(view==='timer'&&T._justStopped){T._justStopped=false;}},true);
document.addEventListener('keydown',e=>{if(view!=='timer'||e.code!=='Space'||e.repeat||document.body.classList.contains('lock'))return;e.preventDefault();press(evT(e));}); // 시트가 열려 있으면(body.lock) 스페이스로 시작하거나 멈추지 않는다
document.addEventListener('keyup',e=>{if(view!=='timer'||e.code!=='Space'||document.body.classList.contains('lock'))return;e.preventDefault();release(evT(e));});
$('t-new').onclick=()=>{if(T.prac)newPrac();else newScramble();};
const syncTog=()=>{$('t-split').setAttribute('aria-pressed',T.split);$('t-insp').setAttribute('aria-pressed',T.insp);tHint();};
{let lp=0,lpFired=false;const b=$('t-split');
  b.addEventListener('pointerdown',()=>{lpFired=false;clearTimeout(lp);lp=setTimeout(()=>{lpFired=true;openSplitPick();},500);});
  for(const t of ['pointerup','pointerleave','pointercancel'])b.addEventListener(t,()=>clearTimeout(lp));
  b.addEventListener('contextmenu',e=>e.preventDefault());
  b.onclick=()=>{if(lpFired){lpFired=false;return;}T.split=!T.split;tSave();syncTog();
    toast(T.split?'구간 기록 모드를 설정했어요':'구간 기록 모드를 해제했어요',{icon:'flag',on:T.split,l2:T.split?'단계를 끝낼 때마다 화면을 터치해요':'',act:T.split?{lb:'구간 선택',fn:openSplitPick}:null});};}
$('t-insp').onclick=()=>{T.insp=!T.insp;tSave();syncTog();
  toast(T.insp?'관찰 15초 모드를 설정했어요':'관찰 15초 모드를 해제했어요',{icon:'eye',on:T.insp,l2:T.insp?'화면을 터치하면 15초를 세요':''});};
/* 구간 선택 시트 */
const micOK=()=>!!(window.isSecureContext&&navigator.mediaDevices&&navigator.mediaDevices.getUserMedia); // 보안 연결이 아니거나 mediaDevices가 없으면 마이크를 사용할 수 없다
function syncSplitPick(){document.querySelectorAll('#spwrap [data-ss]').forEach(b=>b.setAttribute('aria-checked',b.dataset.ss===T.splitSet));const ok=micOK(),sw=$('sp-sound');sw.disabled=!ok;sw.setAttribute('aria-checked',ok&&Snd.on);
  const n=$('sp-sound-n');n.classList.toggle('warn',!ok);n.innerHTML=ok?'처음 설정할 때 브라우저에서 마이크 사용을 확인해요.':'<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M10 5.8v5.2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="10" cy="14" r="1.2" fill="currentColor"/></svg><span>이 브라우저에서는 마이크를 사용할 수 없어요.</span>';}
function openSplitPick(){if(tBusy())return;keepOpener('sp');$('toast').classList.remove('on');syncSplitPick();sheetTop('spwrap');lockPage();$('spwrap').classList.add('open');$('sp-close').focus({preventScroll:true,focusVisible:false});}
function closeSplitPick(){if(!$('spwrap').classList.contains('open'))return;$('spwrap').classList.remove('open');unlockPage();giveBack('sp',$('t-split'));}
$('sp-close').onclick=closeSplitPick;$('sp-scrim').onclick=closeSplitPick;
$('spwrap').addEventListener('click',e=>{const b=e.target.closest('[data-ss]');if(!b)return;T.splitSet=b.dataset.ss;try{localStorage.setItem('cube-split-set',T.splitSet);}catch(err){}syncSplitPick();tHint();});
$('sp-sound').onclick=()=>Snd.toggle();
/* 소리로 감지: 구간 기록 모드에서 짧고 큰 소리(책상 두드림, 손가락 튕기기)를 구간으로 남긴다.
   마이크는 스위치를 켤 때 허용을 묻고 바로 닫는다. 실제로 듣는 건 푸는 동안(run)뿐이고, 멈추면 트랙을 정지한다.
   한 번 크게 난 소리는 작아질 때까지 다시 세지 않고(무장 해제), 0.6초 안의 소리는 하나로 친다 */
const Snd={on:false,stream:null,ac:null,raf:0,armed:true,floor:.02,last:-1e9,lastAt:-1e9,tok:0,
  save(){try{localStorage.setItem('cube-split-sound',Snd.on?'1':'0');}catch(e){}},
  async toggle(){if(Snd.on){Snd.on=false;Snd.stop();Snd.save();syncSplitPick();return;}
    try{if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia)throw new Error('no mic');const st=await navigator.mediaDevices.getUserMedia({audio:true});st.getTracks().forEach(t=>t.stop());Snd.on=true;}
    catch(e){Snd.on=false;toast('마이크를 사용할 수 없어서 소리로 감지를 껐어요',{icon:'mic',on:false,l2:'브라우저 설정에서 마이크를 허용하면 다시 켤 수 있어요'});}
    Snd.save();syncSplitPick();},
  async start(){if(!Snd.on||Snd.stream)return;const my=++Snd.tok;Snd.armed=true;Snd.last=-1e9;
    try{const st=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}});
      if(my!==Snd.tok||T.state!=='run'){st.getTracks().forEach(t=>t.stop());return;}Snd.stream=st;
      const AC=window.AudioContext||window.webkitAudioContext;const ac=Snd.ac=new AC();if(ac.state==='suspended'&&ac.resume)ac.resume().catch(()=>{}); // 사용자 동작 밖에서 만들어져 멈춘 채로 시작하면 다시 켠다
      const an=ac.createAnalyser();an.fftSize=512;ac.createMediaStreamSource(st).connect(an);const buf=new Float32Array(an.fftSize);
      const loop=()=>{if(Snd.stream!==st)return;an.getFloatTimeDomainData(buf);let pk=0;for(let i=0;i<buf.length;i++){const a=Math.abs(buf[i]);if(a>pk)pk=a;}Snd.feed(pk,performance.now());Snd.raf=requestAnimationFrame(loop);};loop();}
    catch(e){if(my!==Snd.tok)return;Snd.on=false;Snd.save();toast('마이크를 사용할 수 없어서 소리로 감지를 껐어요',{icon:'mic',on:false});}},
  stop(){Snd.tok++;cancelAnimationFrame(Snd.raf);if(Snd.stream)Snd.stream.getTracks().forEach(t=>t.stop());Snd.stream=null;if(Snd.ac){try{Snd.ac.close();}catch(e){}Snd.ac=null;}},
  feed(v,t){const th=Math.max(.3,Snd.floor*5); // 문턱값: 0.3 또는 주변 소리의 5배 중 큰 쪽
    if(v<th*.5){Snd.armed=true;Snd.floor+=(Math.min(v,.2)-Snd.floor)*.02;}
    if(view!=='timer'||T.state!=='run'||!T.split||T.prac||!Snd.armed||v<th)return;
    Snd.armed=false;if(t-Snd.last<600||performance.now()-(T._lastTap||-1e9)<600)return; // 쿨다운 0.6초. 화면을 터치한 소리도 겹쳐 남지 않게
    Snd.last=t;if(T.splits.length<runNames().length-1){Snd.lastAt=performance.now();tSplit();}}};
try{if(localStorage.getItem('cube-split-sound')==='1'&&navigator.permissions)navigator.permissions.query({name:'microphone'}).then(r=>{if(r.state==='granted'){Snd.on=true;syncSplitPick();}}).catch(()=>{});}catch(e){} // 허용이 남아 있을 때만 이어서 켠다. 다시 묻지 않는다
addEventListener('pagehide',()=>Snd.stop());
dragToClose($('sp-sheet'),$('sp-scrim'),closeSplitPick);
/* 짧은 안내: 처음 쓰는 기능을 누르면 한 문장으로 알려 준다 */

/* 토스트: 모든 알림이 이 알약 하나를 쓴다. o.icon(모드 아이콘), o.on(설정이면 분홍 점, 해제면 회색 점), o.l2(둘째 줄), o.act({lb, fn}: 안의 단추) */
const TOAST_IC={eye:'<svg viewBox="0 0 20 20"><path d="M2.5 10s2.7-5 7.5-5 7.5 5 7.5 5-2.7 5-7.5 5-7.5-5-7.5-5z" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="10" cy="10" r="2.3" fill="currentColor"/></svg>',
  flag:'<svg viewBox="0 0 20 20"><path d="M5 17.5V3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M5 3.5h9.5l-2.2 3.2 2.2 3.3H5z" fill="currentColor"/></svg>',
  mic:'<svg viewBox="0 0 20 20"><rect x="7.2" y="2.5" width="5.6" height="9.5" rx="2.8" fill="currentColor"/><path d="M4.5 9.5a5.5 5.5 0 0 0 11 0M10 15v2.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>'};
let toastTimer=0;function toast(msg,o={}){const t=$('toast');let l1=msg,l2=o.l2||'';if(!o.l2){const m=msg.match(/^(.+?[요다]\.)\s+(.+)$/);if(m){l1=m[1];l2=m[2];}}
  const ic=o.icon&&TOAST_IC[o.icon]?`<span class="tic" data-i="${o.icon}" aria-hidden="true">${TOAST_IC[o.icon]}${o.on===undefined?'':`<i class="tdot${o.on?' on':''}"></i>`}</span>`:'';
  t.innerHTML=ic+`<span class="ttx"><b>${l1}</b>${l2?`<span class="tl2">${l2}</span>`:''}</span>`+(o.act?`<button class="tact">${o.act.lb}</button>`:'');
  t.classList.toggle('ic',!!ic);t.classList.toggle('act',!!o.act);if(o.act)t.querySelector('.tact').onclick=e=>{e.stopPropagation();t.classList.remove('on');o.act.fn();};
  t.classList.remove('on');void t.offsetWidth;t.classList.add('on');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('on'),o.act?4200:2800);}
const TIPS={
  p2:['2초를 추가했어요. 한 면이 덜 돌아간 채 멈췄을 때 추가해요.','+2를 취소했어요.'],
  dnf:['DNF로 표시했어요. 다 맞추지 못했을 때 표시해요.','DNF를 취소했어요.']};
$('t-result').addEventListener('click',e=>{const b=e.target.closest('[data-pen]');if(!b||b.dataset.pen==='del')return;const sv=T.solves[T.solves.length-1];if(!sv)return;
  if(b.dataset.pen==='2')toast(TIPS.p2[sv.pen===2?0:1]);else toast(TIPS.dnf[sv.pen==='DNF'?0:1]);});
/* 타이머 사용법 시트 */

/* 시연: 다섯 단계 문장과 같은 순서로. s는 강조할 단계, 시간이 흐르는 동안 4단계(맞추기)로 넘어간다 */
const DEMO=[{s:0,c:'',t:'0.00',d:2400},{s:1,c:'hold press',t:'0.00',d:1100},{s:1,c:'ready press',t:'0.00',d:1100},
  {s:2,c:'run',t:'run',d:4200},{s:4,c:'run press',t:'9.87',d:2800}];
let demoTimer=0;function demoPlay(i){const el=$('demo');if(!el||!$('thelpwrap').classList.contains('open'))return;const f=DEMO[i%DEMO.length];
  const on=k=>[...$('demo-steps').children].forEach((x,j)=>x.classList.toggle('on',j===k));el.className='demo '+f.c;on(f.s);
  if(f.t==='run'){const t0=performance.now();const tick=()=>{const k=(performance.now()-t0)/f.d;if(k<1&&el.classList.contains('run')&&!el.classList.contains('press')){$('demo-time').textContent=(9.87*k).toFixed(2);on(k<.3?2:3);requestAnimationFrame(tick);}};tick();}else $('demo-time').textContent=f.t;
  demoTimer=setTimeout(()=>demoPlay(i+1),f.d);}
function openTHelp(){keepOpener('thelp');clearTimeout(demoTimer);setTimeout(()=>demoPlay(0),250);$('toast').classList.remove('on');sheetTop('thelpwrap');lockPage();$('thelpwrap').classList.add('open');$('thelp-close').focus({preventScroll:true,focusVisible:false});}
function closeTHelp(){if(!$('thelpwrap').classList.contains('open'))return;clearTimeout(demoTimer);$('thelpwrap').classList.remove('open');unlockPage();giveBack('thelp',$('t-help'));}
$('t-help').onclick=openTHelp;$('thelp-close').onclick=closeTHelp;$('thelp-scrim').onclick=closeTHelp;
dragToClose($('thelp-sheet'),$('thelp-scrim'),closeTHelp);
dragToClose($('hist-sheet'),$('hist-scrim'),closeHist);

export { SPLITS, Snd, T, T_STAGE, cancelHold, closeHist, closeSplitPick, closeTHelp, endPrac, histMenuSet, newPrac, newScramble, openHist, openSplitPick, openTHelp, pracAlgUI, press, release, scrSet, segsOf, startPrac, startRun, stopRun, syncSplitPick, syncTog, tBusy, tFit, tHint, tHome, tResult, tRunCube, tSave, tStageState, tStats, toast, zState };
