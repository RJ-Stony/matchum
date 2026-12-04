import { Stage } from '../cube/stage.js';
import { FACES, apply, clone, invert, lookup, solved } from '../cube/engine.js';
import { COL, crossProj, topView } from '../cube/draw.js';
import { $, scrollT, smoothB } from '../sheets.js';
import { SIM_FN, moveInfo, nobr, reduceM, rotA } from '../finder/finder.js';
import { view } from '../main.js';
import { KEY_AFTER, KEY_LINE, KO_FACE, KO_MOVE, LEARN, SC, SC_PREV } from './data.js';

/* ---------- 가이드 (초보자 가이드) ----------
   해법은 docs/beginner-method.md, 말은 CONTEXT.md를 따른다. 각 경우의 시작 상태는 '맞춰진 큐브에 그 동작을 거꾸로 한 상태'로 만든다 */
function moveKo(t){const b=t[0];if(t.endsWith('2'))return b==='y'?'큐브를 통째로 반 바퀴 돌려서 잡아요. 뒷면이 앞으로 와요':b==='x'?'큐브를 앞뒤로 반 바퀴 돌려서 잡아요':KO_FACE[b]+'을 두 번 돌려요';return KO_MOVE[b][t.endsWith("'")?1:0];}
let learnStep=null,learnCase=0,learnLast=0,learnMax=0;
try{learnLast=+localStorage.getItem('cube-learn')||0;learnMax=+localStorage.getItem('cube-learn-max')||0;}catch(e){}
learnMax=Math.max(learnMax,learnLast);
const LP={toks:[],grp:[],i:0,st:null,start:null,timer:0,playing:false,pick:false}; // pick: 끝낸 뒤 "다른 상황"으로 상황 카드를 다시 펼침
function learnToks(c){const toks=[],grp=[];c.g.forEach(([t,m],gi)=>m.split(' ').filter(Boolean).forEach(x=>{toks.push(x);grp.push(gi);}));return {toks,grp};}
function learnStart(c){const {toks}=learnToks(c);return apply(solved(),invert(toks.join(' ')));} // 돌려 잡기가 섞인 경우가 있어 방향을 바꾸지 않는다
/* 단계마다 지금 중요한 조각만 색을 보여 주고 나머지는 회색으로. prep(state)로 지금 상태를 다시 읽는다(위에 있는 큐브는 칠할 때마다 부른다) */
function learnTint(step,st){let byP={};const prep=s=>{byP={};for(const q of s)(byP[q.p.join()]=byP[q.p.join()]||[]).push(q.c);};prep(st);
  const f=(p,n,c)=>{const cs=byP[p.join()];const k=cs.length,hasU=cs.includes('U');const G='var(--f2l-u)';
    if(k===1||step>=7)return COL[c];
    if(step===1)return k===2&&cs.includes('D')?COL[c]:G;
    if(step===2)return cs.includes('D')?COL[c]:G;
    if(!hasU)return COL[c];if(step===3)return G;
    if(step===4)return k===2&&c==='U'?COL[c]:G;
    if(step===5)return k===2?COL[c]:G;
    return k===2?COL[c]:(c==='U'?COL[c]:G);};
  f.prep=prep;return f;}
/* 평면 그림: round면 스티커 모서리를 둥글게(첫 화면 단계 카드의 작은 그림, 위에 있는 큐브와 닮게) */
function learnFig(st,tok,ang,step,side,round){const {P,vis,d,outline}=crossProj(side||'RU');const at=lookup(st);const tint=learnTint(step,st);
  let axis=0,test=()=>false;if(tok){const mi=moveInfo(tok);axis=mi.axis;test=mi.test;}const whole=tok&&'xyz'.includes(tok[0]);
  const N=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];const cubies=[];
  for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)for(let z=-1;z<=1;z++){const p=[x,y,z],mv=test(p);const m=mv?rotA(p,axis,ang):p;cubies.push({p,mv,d:d(m)});}
  cubies.sort((a,b)=>a.d-b.d);let o='<svg viewBox="2 0 96 100" aria-hidden="true">'+(whole&&ang?'':outline);
  for(const cb of cubies){const R=v=>cb.mv?rotA(v,axis,ang):v;
    for(const n of N){if(!vis(R(n)))continue;const ax=n.map(v=>v!==0);const u=ax[0]?[0,1,0]:[1,0,0];const w=ax[2]?[0,1,0]:[0,0,1];
      const pts=h=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>P(R([0,1,2].map(i=>cb.p[i]+n[i]*0.5+u[i]*a*h+w[i]*b*h))).map(t=>t.toFixed(2)).join(','));
      o+=`<polygon points="${pts(0.5).join(' ')}" fill="var(--plastic)" stroke="var(--plastic)" stroke-width="1" stroke-linejoin="round"/>`;
      const c=at(cb.p,n);if(c){const f=tint(cb.p,n,c);o+=round?`<polygon points="${pts(0.37).join(' ')}" fill="${f}" stroke="${f}" stroke-width="3.6" stroke-linejoin="round"/>`:`<polygon points="${pts(0.44).join(' ')}" fill="${f}"/>`;}}}
  return o+'</svg>';}
function learnCaseFig(step,c){const S=LEARN[step-1];const st=learnStart(c);return S.top?topView(st,S.top):learnFig(st,null,0,step,c.side);}
/* 단계 카드의 작은 그림: 그 단계가 끝난 모습. 1, 2단계는 흰 면이 보이게 아래에서, 나머지는 위에서 본 모습. 한 번만 그려 둔다 */
const learnThumb=step=>learnThumb[step]||(learnThumb[step]=learnFig(solved(),null,0,step,step<=2?'RD':'RU',true));
const tk=a=>a.split(' ').filter(Boolean);
function scStart(s){return apply(apply(solved(),invert(s.full)),s.pre||'');}
function restOf(s){return tk(s.full).slice(tk(s.pre||'').length+tk(s.m).length).join(' ');}
function scPhrases(s){return s.t.split('|');}
/* 글 묶기: 문장(\n으로 나눈 덩어리)마다 끝의 두 낱말 사이를 줄바꿈 없는 띄어쓰기로(마지막 줄에 낱말 하나만 남지 않게). 수를 세는 말과 가리키는 말(한, 두, 세, 네, 그, 이)은 뒤 낱말과, 글 전체의 마지막 문장에서는 "수"(넣을 수 있어요)도 앞 낱말과 묶는다(글의 마지막 줄이 너무 짧지 않게) */
const NBSP=' ';
function bindEnd(t){const bs=t.split('\n');return bs.map((b,k)=>{b=b.replace(/(^|[\s*|])(한|두|세|네|그|이) (?=\S)/g,'$1$2'+NBSP);if(k===bs.length-1)b=b.replace(/(\S) 수 /g,'$1'+NBSP+'수 ');const i=b.lastIndexOf(' ');return i<0?b:b.slice(0,i)+NBSP+b.slice(i+1);}).join('\n');}
/* 줄 재기: 글자마다 놓인 줄을 모아 줄마다 글자가 차지한 너비와, 문장 끝(<br> 바로 앞) 줄인지 */
function textLines(el){const w=el.getBoundingClientRect().width,rg=document.createRange(),L=[];let cur=null;
  const walk=n=>{for(const c of n.childNodes){if(c.nodeType===3){for(let i=0;i<c.data.length;i++){if(/\s/.test(c.data[i]))continue;rg.setStart(c,i);rg.setEnd(c,i+1);const r=rg.getClientRects()[0];if(!r||!r.width)continue;const y=r.top+r.height/2;
        if(!cur||Math.abs(y-cur.y)>r.height/2){cur={y,l:r.left,r:r.right,end:false,t:''};L.push(cur);}else{cur.l=Math.min(cur.l,r.left);cur.r=Math.max(cur.r,r.right);}cur.t+=c.data[i];}}
      else if(c.nodeName==='BR'){if(cur)cur.end=true;}else walk(c);}};
  walk(el);return {w,L};}
/* 줄 채움: 마지막 줄과 문장 끝 줄이 아닌 줄이 상자 너비의 70% 미만이거나 max 줄을 넘으면 글자 사이를 0.01em씩(최대 0.04em) 좁혀 다시 흐르게 한다 */
const fillOK=(el,max)=>{const {w,L}=textLines(el);return (!max||L.length<=max)&&L.every((x,i)=>i===L.length-1||x.end||x.r-x.l>=.7*w);};
function fitText(el,max){if(!el)return;for(const ls of [0,-.01,-.02,-.03,-.04]){el.style.letterSpacing=ls?ls+'em':'';if(fillOK(el,max))return;}el.style.letterSpacing='';}
function fitLearn(){const m=$('learn');if(!m)return;fitText(m.querySelector('.lstx .lsi,.lstx .lwt'),3);fitText(m.querySelector('.ldesc'));}
{let lw=innerWidth;addEventListener('resize',()=>{if(innerWidth===lw)return;lw=innerWidth;fitLearn();});if(document.fonts)document.fonts.ready.then(fitLearn);}
/* 문장 그리기: **구절** = 굵은 글자 + 하늘색 형광펜(주의 장면은 굵은 분홍 글자), \n = 문장 사이 줄바꿈, | = 구절 나눔. 굵지 않은 글자에는 형광펜을 칠하지 않는다 */
function scText(s){return scPhrases({t:bindEnd(s.t)}).map((p,i)=>`<span class="lph" data-i="${i}">${p.replace(/\*\*([\s\S]+?)\*\*/g,s.warn?'<b class="wk">$1</b>':'<mark class="hl"><b>$1</b></mark>').replace(/\n/g,'<br>')}</span>`).join('');}
function scTint(s,st){if(s.plain)return null;const b=learnTint(learnStep,st);if(!s.only&&!s.slot)return b;let by={};const prep=t=>{by={};for(const q of t)(by[q.p.join()]=by[q.p.join()]||[]).push(q.c);b.prep(t);};prep(st);const want=s.only?[...s.only].sort().join(''):'';
  const f=(p,n,c)=>{const k=p.join();if(s.slot&&k===s.slot)return 'var(--slot)';const cs=by[k];if(s.only&&cs&&cs.length===3&&cs.slice().sort().join('')!==want)return 'var(--f2l-u)';return b(p,n,c);};f.prep=prep;return f;} // only: 그 장면에서 넣는 코너만 색, 다른 코너는 회색(흰색이 엉뚱한 곳에 보이지 않게). slot: 들어갈 곳을 보라로(공식 찾기와 같은 표시)
function learnSceneCount(step){return SC[step].length+(step===KEY_AFTER?1:0);}
let learnScene=0,miniStop=null;
/* 앞 단계 다시 보기 카드: 작은 SVG로 그 단계 첫 상황을 반복 재생 */
function miniLoop(el,step){const c=LEARN[step-1].cases[0],toks=learnToks(c).toks;let dead=false,tm=0,raf=0;
  const loop=()=>{const st=learnStart(c);let i=0;el.innerHTML=learnFig(st,null,0,step,c.side||'RU');
    const next=()=>{if(dead)return;if(i>=toks.length){tm=setTimeout(loop,1200);return;}const tok=toks[i],{th}=moveInfo(tok);let t0=performance.now(),pv=t0;
      const f=now=>{if(dead)return;if(now-scrollT<200){t0+=now-pv;pv=now;raf=requestAnimationFrame(f);return;}pv=now; // 페이지를 스크롤하는 동안은 그림을 다시 그리지 않고 쉰다
        const k=Math.min(1,(now-t0)/480);el.innerHTML=learnFig(st,tok,th*(k<.5?2*k*k:1-Math.pow(-2*k+2,2)/2),step,c.side||'RU');if(k<1)raf=requestAnimationFrame(f);else{apply(st,tok);i++;tm=setTimeout(next,200);}};raf=requestAnimationFrame(f);};
    tm=setTimeout(next,500);};
  if(matchMedia('(prefers-reduced-motion: reduce)').matches){el.innerHTML=learnFig(solved(),null,0,step,c.side||'RU');return ()=>{};}
  loop();return ()=>{dead=true;clearTimeout(tm);cancelAnimationFrame(raf);};}
/* 자리 바꾸기 화살표: 장면 전후로 윗면 조각이 어디서 어디로 갔는지 위에서 본 3x3 그림에 화살표로 */
function swapArrows(before,after,kind){  const ids=st=>{const m={};const l=lookup(st);for(let x=-1;x<=1;x++)for(let z=-1;z<=1;z++){if(!x&&!z)continue;const p=[x,1,z];const cs=[[0,1,0],[1,0,0],[-1,0,0],[0,0,1],[0,0,-1]].map(n=>l(p,n)).filter(Boolean).sort().join('');m[cs]=p;}return m;};
  const A=ids(before),B=ids(after),cx=x=>18+(x+1)*28,cy=z=>18+(z+1)*28;let o='<svg viewBox="0 0 92 92" aria-hidden="true"><defs><marker id="ah" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L8 4L0 8z" fill="var(--ink)"/></marker></defs>';
  const mv=[],hot=new Set();for(const k in A){const p=A[k],q=B[k];if(!q||p.join()===q.join())continue;if(kind&&(p[0]===0||p[2]===0)!==(kind==='e'))continue;mv.push([p,q]);hot.add(p[0]+','+p[2]);hot.add(q[0]+','+q[2]);}
  for(let x=-1;x<=1;x++)for(let z=-1;z<=1;z++)o+=`<rect x="${cx(x)-12}" y="${cy(z)-12}" width="24" height="24" rx="5" fill="${COL[lookup(after)([x,1,z],[0,1,0])]}"${hot.has(x+','+z)?'':' opacity=".35"'}/>`;
  for(const [p,q] of mv){const x1=cx(p[0]),y1=cy(p[2]),x2=cx(q[0]),y2=cy(q[2]),dx=x2-x1,dy=y2-y1,L=Math.hypot(dx,dy),ux=dx/L,uy=dy/L;
    let nx=-uy,ny=ux;const mx=(x1+x2)/2,my=(y1+y2)/2;if((mx-46)*nx+(my-46)*ny<-0.01||(Math.abs(mx-46)<.5&&Math.abs(my-46)<.5&&nx+ny<0)){nx=-nx;ny=-ny;}
    const a1=[x1+ux*9,y1+uy*9],a2=[x2-ux*10,y2-uy*10];
    o+=`<path d="M${a1[0].toFixed(1)} ${a1[1].toFixed(1)}Q${(mx+nx*20).toFixed(1)} ${(my+ny*20).toFixed(1)} ${a2[0].toFixed(1)} ${a2[1].toFixed(1)}" fill="none" stroke="var(--ink)" stroke-width="2" stroke-linecap="round" marker-end="url(#ah)"/>`;}
  return o+'</svg>';}
/* 돌리는 동작이 없는 장면: 문장이 말하는 조각만 살짝 들어 올려 보여 준다(cue: k = 조각 칸 수, c = 그 색이 있는(not이면 없는) 조각 중 들어갈 곳에 있지 않은 것) */
function scCue(cue,st){const at=lookup(st),sol=lookup(solved());
  return p=>{const nz=[0,1,2].filter(i=>p[i]);if(nz.length!==cue.k)return false;const ns=nz.map(i=>{const n=[0,0,0];n[i]=p[i];return n;});
    const has=ns.some(n=>at(p,n)===cue.c);return (cue.not?!has:has)&&ns.some(n=>at(p,n)!==sol(p,n));};}
/* 조각 찾기: 색 묶음(c)으로 지금 놓인 자리와 색 면들 */
function pieceAt(st,cols){const want=[...cols].sort().join(''),by={};for(const q of st)(by[q.p.join()]=by[q.p.join()]||[]).push(q);
  for(const k in by)if(by[k].map(q=>q.c).sort().join('')===want)return {p:by[k][0].p,s:by[k].map(q=>({n:q.n,c:q.c}))};return null;}
/* 주의 장면에서 분홍으로 표시할 색 면들: ring = 테두리, x = × 표시 */
function scBad(b,st){let ps;if(b.c){const q=pieceAt(st,b.c);ps=q?[q]:[];}
  else{const by={};for(const q of st)(by[q.p.join()]=by[q.p.join()]||[]).push(q);ps=Object.values(by).filter(qs=>qs.length===b.k&&qs.some(q=>q.c===b.f&&q.n[1]!==1)&&qs[0].p[1]===1).map(qs=>({p:qs[0].p,s:qs.map(q=>({n:q.n,c:q.c}))}));}
  return {face:ps.flatMap(q=>q.s.filter(x=>x.c===b.f).map(x=>({p:q.p,n:x.n}))),all:ps.flatMap(q=>q.s.map(x=>({p:q.p,n:x.n,x:b.x!==false&&x.c===b.f})))};}
/* 주의 장면의 분홍 표시: 피해를 보는 조각(c)의 색 면들에 테두리, 그 조각의 f색 면이 있어야 했던 곳(맞춘 큐브에서의 자리)에 점선(h), x면 f색 면에 ×.
   있어야 했던 곳과 조각이 겹치는 색 면은 점선만 */
function warnMarks(b,st,x){const q=pieceAt(st,b.c),hp=pieceAt(solved(),b.c).p,hn=FACES[b.f],hole={p:hp,n:hn,h:true},same=n=>q.p.join()===hp.join()&&n.join()===hn.join();
  return [hole,...q.s.filter(z=>!same(z.n)).map(z=>({p:q.p,n:z.n,x:!!x&&z.c===b.f}))];}
const SC_FOCUS={center:p=>p.filter(v=>v).length===1,edge:p=>p.filter(v=>v).length===2?(p.join()==='0,1,1'?true:'v'):false,corner:p=>p.filter(v=>v).length===3?(p.join()==='1,1,1'?true:'v'):false};
/* 노란색이 옆을 보는 3층 조각(k = 2 엣지, 3 코너)을 들어 올리고, 나머지 3층은 또렷하게, 아래 두 층은 옅게 */
function scSide(k,st){const at=lookup(st);return p=>p[1]!==1?false:p.filter(v=>v).length===k&&at(p,[0,1,0])!=='U'?true:'v';}
/* 동작 없는 구절에서 강조할 칸: em ['조각의 색:칸의 색'] → 무대 표시 목록 */
function scEm(em,st){return (em||[]).map(x=>{const [pc,c]=x.split(':'),q=pieceAt(st,pc),z=q&&q.s.find(z=>z.c===c);return z?{p:q.p,n:z.n,e:true}:null;}).filter(Boolean);}
/* 장면에서 도는 면이 보이게: 지금 각도에서 이 동작의 면이 보이면 그대로, 아니면 남은 동작의 면이 모두 보이는(안 되면 이 동작의 면이 보이는) 가장 가까운 각도 */
function scAimFor(toks,cam){const fn=t=>'xyz'.includes(t[0])?null:SIM_FN[t[0]],vis=(n,v)=>!n||Stage.faceVis(n,...v)>=.3;if(vis(fn(toks[0]),cam))return null;
  const V=Stage.VIEWS,shade=v=>Stage.faceVis([0,0,1],...v)<.2||Stage.faceBr([0,0,1],...v)>=.75,d=v=>Math.abs(v[0]-cam[0])+Math.abs((((v[1]-cam[1])%360)+540)%360-180);
  const near=ok=>{let b=null;for(const k of LAIM)if(ok(V[k])&&(!b||d(V[k])<d(b)))b=V[k];return b;};
  return near(v=>toks.every(t=>vis(fn(t),v))&&shade(v))||near(v=>vis(fn(toks[0]),v)&&shade(v))||near(v=>vis(fn(toks[0]),v));}
async function scTurns(toks,live,first){for(let j=0;j<toks.length;j++){const v=scAimFor(toks.slice(j),Stage._cam());if(v&&(!await Stage.view(v[0],v[1],400)||!live()))return false;
    if(j===0&&first)first();if(!await Stage.turn(toks[j],460)||!live())return false;}return true;}
function scOk(k,st){const at=lookup(st);return p=>{const nz=[0,1,2].filter(i=>p[i]);if(nz.length===1)return 'v';if(nz.length!==k||p[1]!==1)return false;return nz.every(i=>{const n=[0,0,0];n[i]=p[i];return at(p,n)===at(n,n);})?true:false;};}
let scTok=0;
const wait=ms=>new Promise(r=>setTimeout(r,ms));
/* 장면 재생: 앞 장면의 끝과 이 장면의 시작이 다르면 옅어지며 바뀌고 카메라는 부드럽게 돈다. 동작이 끝나면 끝난 모습 그대로 둔다(주의 장면의 잘못된 동작만 되감는다).
   again(다시 확인)이면 처음 모습부터 다시 */
async function scPlay(again){const s=SC[learnStep]?.[learnScene];if(!s)return;const my=++scTok,live=()=>my===scTok&&view==='learn'&&SC[learnStep]?.[learnScene]===s;
  const st=scStart(s),end=apply(clone(st),s.m),ph=[...document.querySelectorAll('.lscene .lph')],marks=el=>[...(el||document.querySelector('.lscene')||document).querySelectorAll('.hl')];
  const on1=()=>marks().forEach(m=>m.classList.add('on')),focusFn=f=>f==='okEdge'?scOk(2,Stage.state()):f==='okCorner'?scOk(3,Stage.state()):f==='sideEdge'?scSide(2,Stage.state()):f==='sideCorner'?scSide(3,Stage.state()):SC_FOCUS[f];
  const fin=()=>{on1();if(s.arrows&&$('larrow'))$('larrow').innerHTML=swapArrows(apply(solved(),invert(s.full)),solved(),s.arrows);
    if(s.focus==='layers')Stage.focus(p=>p[1]===1?'v':false);else if(s.focus)Stage.focus(focusFn(s.focus));else if(s.cue)Stage.focus(scCue(s.cue,Stage.state()),500,0);};
  marks().forEach(m=>m.classList.remove('on'));Stage.mark(null);
  if(!s.m&&!s.bad&&!s.demo)on1(); // 동작이 없는 장면: 장면을 열 때 형광펜
  if(reduceM()){const b=s.bad;let fs=end;if(b&&b.c&&!b.back)fs=apply(clone(st),b.w[0]);Stage.show(fs,scTint(s,fs),'s'+learnStep+(s.plain?'p':''));Stage.view(...Stage.VIEWS[b&&b.c&&b.cam||s.endSide||s.side],0);
    if(b)Stage.mark(b.c?warnMarks(b,fs,true):scBad(b,end).all);fin();return;}
  const faded=await Stage.swap(st,scTint(s,st),'s'+learnStep+(s.plain?'p':''),Stage.VIEWS[s.side],again);if(!live())return;
  await wait(faded?260:420);if(!live())return;
  if(s.focus==='layers'){for(const y of [-1,0,1]){Stage.focus(p=>p[1]===y?'v':false);await wait(900);if(!live())return;}fin();return;} // 층을 아래부터 차례로 또렷하게(다른 층은 옅게)
  if(s.focus){fin();return;}
  if(s.demo){on1();if(!await Stage.turn(s.demo,460)||!live())return;await wait(800);if(!live())return;if(!await Stage.turn(invert(s.demo),460)||!live())return;fin();return;} // 돌려 보이고 되감는다(풀이의 일부로 남기지 않는다)
  if(s.bad&&!s.bad.c){const b=scBad(s.bad,st);for(let i=0;i<2;i++){Stage.mark(b.face);await wait(220);if(!live())return;Stage.mark(null);await wait(160);if(!live())return;}
    marks().forEach(m=>m.classList.add('on'));await wait(300);if(live())Stage.mark(b.all);return;}
  if(s.bad){const b=s.bad;marks().forEach(m=>m.classList.add('on'));
    if(b.back){for(const w of [...b.w].reverse()){if(!await Stage.turn(invert(w),460)||!live())return;}await wait(300);if(!live())return;} // 앞 장면에서 이미 돈 동작은 그 전으로 되감은 뒤 다시 돈다
    for(let i=0;i<b.w.length;i++){const w=b.w[i];
      Stage.mark(pieceAt(Stage.state(),b.c).s.map(z=>({p:pieceAt(Stage.state(),b.c).p,n:z.n})));await wait(360);if(!live())return; // 피해를 보는 조각에 분홍 테두리, 도는 동안 따라간다
      if(!await Stage.turn(w,520)||!live())return;
      Stage.mark(warnMarks(b,Stage.state()));if(b.cam&&!await Stage.view(...Stage.VIEWS[b.cam],500)||!live())return; // 빈 곳(점선)과 밀려난 조각
      await wait(b.cam?100:360);if(!live())return;Stage.mark(warnMarks(b,Stage.state(),true));await wait(1200);if(!live())return;
      if(b.back)return; // 앞 장면에서 실제로 하는 동작이면 되감지 않고 다음 장면이 이어 받는다
      Stage.mark(null);const back=[Stage.turn(invert(w),460)];if(b.cam)back.push(Stage.view(...Stage.VIEWS[s.side],460));if((await Promise.all(back)).includes(false)||!live())return;
      if(i<b.w.length-1){await wait(360);if(!live())return;}}
    {const q=pieceAt(Stage.state(),b.c);Stage.mark(q.s.map(z=>({p:q.p,n:z.n})));}return;}
  if(s.mp&&ph.length>1){for(let i=0;i<ph.length;i++){const on=()=>marks(ph[i]).forEach(m=>m.classList.add('on')); // 구절의 동작이 시작될 때 그 구절의 굵은 글자에 형광펜(장면이 끝날 때까지 남는다)
      if(!s.mp[i]){on();Stage.mark(scEm(s.em,Stage.state()));await wait(600);if(!live())return;Stage.mark(null);} // 동작 없는 구절: 말하는 칸을 0.6초 강조
      else if(!await scTurns(tk(s.mp[i]),live,on))return;
      if(i<ph.length-1){await wait(260);if(!live())return;}}}
  else if(!await scTurns(tk(s.m),live,on1))return; // 구절이 하나뿐이어도 동작이 시작될 때 형광펜
  if(s.endSide&&!await Stage.view(...Stage.VIEWS[s.endSide],500)||!live())return; // 문장이 말하는 면이 그늘지지 않게 끝 각도로
  fin();}
/* 가이드 첫 화면 등장: 원리 이름이 어절마다 하나씩 나타나고, 그때마다 위에 있는 큐브가 그 낱말에 맞는 짧은 동작을 한 뒤 형광펜이 칠해진다.
   치워 두고 = 오른쪽 면 내리기(R'), 넣고 = 앞면 돌리기(F), 되돌리기 = 오른쪽 면 올리고 앞면 되돌리기(R F'). 끝나면 거꾸로 빠르게 돌려 처음 상태로.
   페이지를 연 뒤 처음 들어올 때 한 번만. 다시 들어오면 바로 최종 모습. 모션 줄이기면 늘 바로 최종 모습 */
let lIntroDone=false;
async function learnIntro(){const ws=[...document.querySelectorAll('#learn .lprin .lw')],ms=[...document.querySelectorAll('#learn .lprin .hl')];
  const fin=()=>{ws.forEach(w=>w.classList.add('in'));ms.forEach(x=>x.classList.add('on'));};
  if(lIntroDone||reduceM()){lIntroDone=true;fin();return;}lIntroDone=true;
  const my=++scTok,live=()=>my===scTok&&view==='learn'&&learnStep===null;
  const MV=[["R'"],['F'],['R',"F'"]];await wait(620);
  for(let i=0;i<3;i++){if(!live())return fin();ws[i].classList.add('in');await wait(160);
    for(const t of MV[i])if(!live()||!await Stage.turn(t,460))return fin();
    if(!live())return fin();ms[i].classList.add('on');await wait(260);}
  await wait(700);if(live())await Stage.play(tk(invert(MV.flat().join(' '))),240);}
function learnStop(){scTok++;clearTimeout(LP.timer);LP.playing=false;Stage.stop();Stage.focus(null,0);Stage.mark(null);if(miniStop){miniStop();miniStop=null;}}
const LI={ /* 가이드 아이콘(20칸 격자) */
  first:'<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="3.5" y="4.5" width="2.2" height="11" rx="1" fill="currentColor"/><path d="M15.5 4.8v10.4L7.6 10z" fill="currentColor"/></svg>',
  prev:'<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M12.5 4.5L7 10l5.5 5.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  next:'<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M7.5 4.5L13 10l-5.5 5.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  play:'<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M7 4.2v11.6L16 10z" fill="currentColor" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/></svg>',
  pause:'<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="5.2" y="4.2" width="3.4" height="11.6" rx="1.1" fill="currentColor"/><rect x="11.4" y="4.2" width="3.4" height="11.6" rx="1.1" fill="currentColor"/></svg>',
  again:'<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4.6 10a5.4 5.4 0 1 0 1.6-3.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M5.6 2.8v3.8h3.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  back:'<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M16 10H4.5M9 5l-5 5 5 5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  check:'<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 10.5l3.2 3.2L15 6.8" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>'};
function renderLearn(){learnStop();const m=$('learn');let h='';$('learnview').classList.toggle('lfollow',learnStep!==null&&learnScene>=learnSceneCount(learnStep));learnTop(); // 따라 하기: 큐브 판이 화면 위에 붙어 있다
  if(learnStep===null){$('lhd').innerHTML='<h1>큐브 가이드</h1>';const fill=Math.max(0,learnMax-1);Stage.swap(solved(),null,'home',Stage.VIEWS.RU);Stage.idle(true);
    const TT='공식 없이, 원리 하나로';let ci=0;const tt=TT.split(' ').reduce((a,w,i)=>{const s=`<span class="lwd">${[...w].map(ch=>`<span class="lt" style="--d:${ci++}">${ch}</span>`).join('')}</span>`;return a+(i===2?'<br>':i?' ':'')+s;},'');
    h+=`<div class="lintro${lIntroDone?' seen':''}"><b class="ltt"><span class="sr">${TT}</span><span aria-hidden="true">${tt}</span></b><p class="lsub">이 세 가지만 하면 큐브를 맞출 수 있어요.</p><p class="lprin">${['치워 두고','넣고','되돌리기'].map((w,i)=>`<span class="lw"><i class="lno" aria-hidden="true">${i+1}</i><mark class="hl"><b>${w}</b></mark>${i<2?',':''}</span>`).join(' ')}</p></div>`;
    h+=`<ol class="lcards">${LEARN.map((S,i)=>`<li><button class="lstep${i<fill?' dn':''}${i+1===learnLast?' now':''}" style="--d:${i}" data-lstep="${i+1}"><span class="lsf">${learnThumb(i+1)}</span><span class="lsn"><small>${i+1}단계</small><b>${S.name}</b></span>${i<fill?`<span class="lsk">${LI.check}<span class="sr">끝낸 단계</span></span>`:''}<span class="lsa" aria-hidden="true">›</span></button></li>`).join('')}</ol>`;
    h+=`<button class="lcont" id="lcont" data-lstep="${learnLast||1}">${learnLast?learnLast+'단계부터 이어서 하기':'1단계부터 시작하기'}</button>`;
    m.innerHTML=h;learnIntro();return;}
  Stage.idle(false);
  const S=LEARN[learnStep-1],n=learnSceneCount(learnStep);
  $('lhd').innerHTML=`<button class="lback" id="lback" aria-label="단계 목록으로"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5.5L8 12l6.5 6.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button><h1 class="st">${learnStep}단계 - ${S.name}</h1>`;
  if(learnScene<n){const key=learnStep===KEY_AFTER&&learnScene===SC[learnStep].length,s=SC[learnStep][learnScene],pv=SC_PREV[learnStep];
    h+=`<div class="lscene" id="lscene">`;
    if(pv&&learnScene===pv[2])h+=`<div class="lprev"><div class="lpvfig" id="lpvfig"></div><span>${pv[1]}</span></div>`;
    h+=key?`<div class="lkey"><p class="lstx"><span class="lsi">${bindEnd(KEY_LINE)}</span></p></div>`:s.warn?`<p class="lstx lwarn"><span class="wi" aria-hidden="true">!</span><span class="lwt">${scText(s)}</span></p>`:`<p class="lstx"><span class="lsi">${scText(s)}</span></p>${s.arrows?'<div class="larrow" id="larrow"></div>':''}`;
    const moving=!key&&(s.m||s.bad&&s.bad.w);
    h+=`<div class="ldots">${Array.from({length:n},(_,k)=>`<i class="${k===learnScene?'on':''}"></i>`).join('')}</div>
      <div class="lsbtns"><button class="lsic" id="lsprev" aria-label="이전"${learnScene===0?' disabled':''}>${LI.prev}</button>${moving?`<button class="lsag" id="lsagain">${LI.again}<span>다시 확인</span></button>`:''}${learnScene===n-1?'<button class="pr" id="lsnext">내 큐브는?</button>':`<button class="lsic" id="lsnext" aria-label="다음">${LI.next}</button>`}</div>
      <button class="lskip" id="lskip">원리는 됐어! 바로 맞춰볼래</button></div>`;
    m.innerHTML=h;nobr(m);fitLearn();if(pv&&learnScene===pv[2])miniStop=miniLoop($('lpvfig'),pv[0]);
    if(key){Stage.swap(solved(),learnTint(learnStep,solved()),'s'+learnStep,Stage.VIEWS.RU);}else scPlay();return;}
  const c=S.cases[Math.min(learnCase,S.cases.length-1)];
  h+=`<div class="lpick" id="lpick"><div><p class="lflow" aria-label="순서: ${S.flow.join(', ')}">${S.flow.map(x=>`<span>${x}</span>`).join('<i aria-hidden="true">›</i>')}</p><div class="lcases">${S.cases.map((x,i)=>`<button class="lcase${S.bare?' bare':''}" style="--d:${i}" data-lcase="${i}" aria-pressed="${i===learnCase}"${S.bare?` aria-label="${x.l}"`:''}>${learnCaseFig(learnStep,x)}${S.bare?'':`<span>${x.l}</span>`}</button>`).join('')}</div></div></div>`; // 순서 칩과 상황 카드: 따라 하기를 끝내면 접혀 완료 카드가 큐브 판 바로 아래에 온다
  h+=`<div class="lplay">${c.d?`<p class="ldesc">${bindEnd(c.d)}</p>`:''}<div class="lmove" id="lmove"></div><div class="lprog" id="lprog"></div>
    <div class="lbtns"><button class="lic" id="lfirst" aria-label="처음">${LI.first}</button><button class="lic" id="lprev" aria-label="이전">${LI.prev}</button><button class="lpl" id="lplaybtn" aria-label="재생">${LI.play}</button><button class="lic" id="lnextm" aria-label="다음">${LI.next}</button></div><div class="ldone" id="ldone" hidden></div></div>`;
  h+=`<button class="lskip" id="lwhyagain">원리 다시 확인</button>`;
  h+=`<div class="lnext">${learnStep>1?`<button data-lstep="${learnStep-1}">‹ ${learnStep-1}단계</button>`:''}${learnStep<7?`<button data-lstep="${learnStep+1}">${learnStep+1}단계 ›</button>`:'<button data-lstep="0">처음으로</button>'}</div>`;
  m.innerHTML=h;nobr(m);fitLearn();const t=learnToks(c);LP.toks=t.toks;LP.grp=t.grp;LP.c=c;LP.start=learnStart(c);const cam=Stage.VIEWS[c.cam||(S.top?'TOP':learnSide(c.side||'RU'))];learnSeek(0,cam);} // cam: 설명(d)이 말하는 면이 보이는 처음 각도
/* 상황 카드를 누르면: 큐브 판 전체와 손동작 문장, 재생 단추가 한 화면에 보이게 부드럽게 스크롤한다(큐브 판은 화면 위에 붙어 있고, 카드는 그 아래로 지나간다) */
function learnTop(){const sl=document.querySelector('#learnview>.stage-slot'),hd=document.querySelector('#learnview>header');if(!sl||!hd)return 0;const t=(parseFloat(getComputedStyle(hd).top)||0)+hd.offsetHeight;sl.style.top=t+'px';return t;} // 붙는 자리: 머리(제목 줄) 바로 아래
function learnReveal(){const lp=document.querySelector('#learn .lplay'),sl=document.querySelector('#learnview>.stage-slot'),bt=lp&&lp.querySelector('.lbtns'),mv=lp&&lp.querySelector('.lmove');if(!bt)return;
  const sb=learnTop()+sl.offsetHeight,nav=document.querySelector('.bnav').getBoundingClientRect().top;
  const low=lp.getBoundingClientRect().top-(sb+10),need=bt.getBoundingClientRect().bottom-(nav-12),most=mv.getBoundingClientRect().top-(sb+6); // low: 판 전체가 판 바로 아래, need: 재생 단추가 메뉴 위로, most: 손동작 문장이 판에 가리지 않는 한계
  const dy=Math.max(need,Math.min(low,most));if(Math.abs(dy)>.5)window.scrollTo({top:window.scrollY+Math.min(dy,most),behavior:smoothB()});}
const learnSide=s=>({R:'R',L:'L',RU:'RU'})[s]||'RU';
function learnSeek(i,cam){learnStop();LP.i=i;LP.st=apply(clone(LP.start),LP.toks.slice(0,i).join(' '));if(cam)Stage.swap(LP.st,learnTint(learnStep,LP.st),'f'+learnStep,cam);else Stage.show(LP.st,learnTint(learnStep,LP.st));learnDraw();}
function learnDraw(){const c=LP.c,i=LP.i,done=i>=LP.toks.length,dn=$('ldone');dn.parentElement.classList.toggle('done',done);dn.hidden=!done;if(!done)LP.pick=false;$('lpick').classList.toggle('shut',done&&!LP.pick);
  if(!done)dn.innerHTML='';else if(!dn.childElementCount)dn.innerHTML=`<span class="ldck" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M6.5 12.5l3.8 3.8L17.8 8.6" pathLength="1"/></svg></span><b class="ldt">완료</b><span class="ldsub">${LEARN[learnStep-1].name}</span>
    <div class="ldbtns">${learnStep<7?`<button class="pr" data-lstep="${learnStep+1}">다음 단계</button>`:'<button class="pr" data-lstep="0">처음으로</button>'}<button id="ldother">다른 상황</button></div><button class="lskip" id="ldwhy">원리 다시 확인</button>`; // 끝낸 모습: 체크, 완료, 그 단계가 이룬 것, 다음 할 일
  $('lmove').innerHTML=done?'<span class="tx">완료</span>':`<span class="ph">${i+1} / ${LP.toks.length}</span><span class="tx">${moveKo(LP.toks[i])}</span>`;
  const g=done?-1:LP.grp[i];$('lprog').innerHTML=c.g.map(([n],k)=>`<i class="${k===g?'on':k<g||done?'dn':''}">${n}</i>`).join('');
  $('lprev').disabled=i===0;$('lfirst').disabled=i===0;$('lnextm').disabled=done;const pb=$('lplaybtn'),k=LP.playing?'pause':done?'again':'play';
  if(pb.dataset.k!==k){pb.dataset.k=k;pb.innerHTML=LI[k];pb.setAttribute('aria-label',LP.playing?'멈춤':done?'다시':'재생');}}
const LAIM=['RU','R','L','HI','LU','TOP','FD','LD','RR','LB','BK'];
function learnAimFor(tok,cam){const n=SIM_FN[tok[0]];if(!n||'xyz'.includes(tok[0]))return null;const V=Stage.VIEWS,ok=v=>Stage.faceVis(n,...v)>=.3&&(Stage.faceVis([0,0,1],...v)<.2||Stage.faceBr([0,0,1],...v)>=.75);
  if(ok(cam))return null;const d=v=>Math.abs(v[0]-cam[0])+Math.abs((((v[1]-cam[1])%360)+540)%360-180);let best=null;for(const k of LAIM)if(ok(V[k])&&(!best||d(V[k])<d(best)))best=V[k];return best;} // 도는 면이 보이지 않으면 보이는 각도 중 가장 가까운 곳(앞면이 보이면 그늘지지 않는 곳)
async function learnAim(tok){const v=learnAimFor(tok,Stage._cam());if(v)await Stage.view(v[0],v[1],reduceM()?0:400);}
async function learnStepOnce(){if(LP.i>=LP.toks.length){LP.playing=false;learnDraw();return false;}const tok=LP.toks[LP.i],tk0=scTok;await learnAim(tok);if(tk0!==scTok)return false; // 카메라가 도는 사이 멈추거나 처음으로 가면 돌지 않는다
  const ok=await Stage.turn(tok,'xyz'.includes(tok[0])?480:460);if(!ok)return false;apply(LP.st,tok);LP.i++;Stage.show(LP.st,learnTint(learnStep,LP.st));learnDraw();if(LP.i>=LP.toks.length)learnCelebrate();return true;}
/* 따라 하기를 끝낸 순간: 0.2초 쉬고 큐브가 통째로 한 바퀴(700ms, 튕김 없음), 같은 때 큐브 판에 하늘색이 옅게 번졌다가 1.2초에 걸쳐 가라앉고, 체크와 완료가 아래에서 올라온다. 모션 줄이기면 끝낸 모습만 */
async function learnCelebrate(){const dn=$('ldone'),low=learnStep<=2;if(!dn)return; // 1, 2단계는 맞춘 흰 십자가와 1층이 보이게 아래에서 본다
  if(reduceM()){if(low)Stage.view(...Stage.VIEWS.FD,0);return;}const my=scTok;dn.classList.remove('in');void dn.offsetWidth;dn.classList.add('in');
  await (low?Stage.view(...Stage.VIEWS.FD,200):wait(200));if(my!==scTok||view!=='learn')return;
  Stage.wash();Stage.spin(700);}
async function learnPlay(){if(LP.playing){learnStop();learnDraw();return;}if(LP.i>=LP.toks.length)learnSeek(0);LP.playing=true;learnDraw();
  while(LP.playing&&LP.i<LP.toks.length){if(!await learnStepOnce())break;await new Promise(r=>LP.timer=setTimeout(r,380));}LP.playing=false;learnDraw();}
$('learn').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
  if(b.dataset.lstep!==undefined){learnStep=+b.dataset.lstep||null;learnCase=0;learnScene=0;if(learnStep){learnLast=learnStep;learnMax=Math.max(learnMax,learnStep);try{localStorage.setItem('cube-learn',learnStep);localStorage.setItem('cube-learn-max',learnMax);}catch(err){}}renderLearn();window.scrollTo(0,0);return;}
  const n=learnStep?learnSceneCount(learnStep):0;
  if(b.id==='lsnext'||b.id==='lskip'){learnScene=b.id==='lskip'?n:learnScene+1;renderLearn();window.scrollTo(0,0);return;}
  if(b.id==='lsprev'){learnScene=Math.max(0,learnScene-1);renderLearn();return;}
  if(b.id==='lsagain'){scPlay(true);return;}
  if(b.id==='lwhyagain'||b.id==='ldwhy'){learnScene=0;renderLearn();window.scrollTo(0,0);return;}
  if(b.id==='ldother'){LP.pick=true;$('lpick').classList.remove('shut');return;} // 접어 둔 상황 카드를 다시 펼친다
  if(b.dataset.lcase!==undefined){learnCase=+b.dataset.lcase;const y=window.scrollY;renderLearn();window.scrollTo(0,y);learnReveal();return;}
  if(b.id==='lfirst')learnSeek(0);else if(b.id==='lprev'){learnStop();if(LP.i>0)learnSeek(LP.i-1);}else if(b.id==='lnextm'){learnStop();learnStepOnce();}else if(b.id==='lplaybtn')learnPlay();});
$('lhd').addEventListener('click',e=>{if(e.target.closest('#lback')){learnStep=null;renderLearn();window.scrollTo(0,0);}}); // 머리의 뒤로 단추: 단계 목록으로
/* 원리 장면은 옆으로 밀어서도 넘긴다(큐브 판에서 시작한 터치는 큐브를 돌리므로 넘기지 않는다) */
{let x0=null,y0=0;$('learn').addEventListener('touchstart',e=>{x0=e.target.closest('.lscene')?e.touches[0].clientX:null;y0=e.touches[0].clientY;},{passive:true});
 $('learn').addEventListener('touchend',e=>{if(x0===null)return;const dx=e.changedTouches[0].clientX-x0,dy=e.changedTouches[0].clientY-y0;x0=null;
   if(Math.abs(dx)<50||Math.abs(dy)>Math.abs(dx))return;const b=$(dx<0?'lsnext':'lsprev');if(b&&!b.disabled)b.click();});}

/* 다른 모듈과 확인 스크립트(test-hooks.js)가 이 상태를 바꿀 때 쓴다 */
function setLearnStep(v){learnStep=v;}
function setLearnCase(v){learnCase=v;}
function setLearnScene(v){learnScene=v;}
function setLIntroDone(v){lIntroDone=v;}

export { LI, LP, lIntroDone, learnAimFor, learnCase, learnDraw, learnScene, learnSceneCount, learnSeek, learnSide, learnStart, learnStep, learnStepOnce, learnStop, learnTint, learnToks, moveKo, pieceAt, renderLearn, restOf, scBad, scOk, scStart, scTint, setLIntroDone, setLearnCase, setLearnScene, setLearnStep, tk, wait, warnMarks };
