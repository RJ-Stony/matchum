import { $, dragToClose, giveBack, keepOpener, lockPage, sheetTop, smoothB, unlockPage } from '../sheets.js';
import { DATA } from './data.js';
import { MOVES, ORI, apply, caseState, center, clone, fmt, invert, lookup, normalize, parse, simplify, solved } from '../cube/engine.js';
import { COL, GL, GR, W, animIso, crossCol, crossLabel, crossView, cube3, draw, gridIcon, hlIcon, isoView, layerIcon, locIcon, stripIcon, svgOpen, topView } from '../cube/draw.js';
import { Stage, makeStage } from '../cube/stage.js';
import { LI, moveKo, tk } from '../guide/guide.js';
import { T, closeHist, closeSplitPick, closeTHelp, toast } from '../timer/timer.js';
import { view } from '../main.js';

/* ---------- 단계 설명: "○○은 어떤 단계인가요?" 판 ----------
   테두리 없이 면 하나. 단계 이름과 한 줄 뜻, 용어(색 점: 코너 분홍, 엣지 하늘, 슬롯과 들어갈 곳 보라), 1~4단계 칩(지금 단계 강조, 누르면 그 단계로) */
const XDOT={c:'<i class="xdot" style="--c:var(--hl-c)"></i>',e:'<i class="xdot" style="--c:var(--hl-e)"></i>',s:'<i class="xdot sq" style="--c:var(--slot)"></i>',m:'<i class="xdot sq" style="--c:var(--muted)"></i>',p:'<i class="xdot pr"></i>',l:'<i class="xdot ly"></i>'};
const XSTEPS=[['Cross','십자가'],['F2L','두 층'],['OLL','윗면'],['PLL','옆면']];
const EXPLAIN_TX={
  Cross:['십자가','흰 면을 바닥에 두고, 흰색 엣지 4개의 옆 색을 옆면 센터 색에 맞춰 흰 십자가를 만드는 단계예요.',[['e','엣지','두 가지 색이 붙은 조각이에요.\n센터와 센터 사이에 있어요.'],['m','센터','면 한가운데에 있는 조각이에요.\n움직이지 않아, 그 면의 색을 결정해요.'],['s','들어갈 곳','보라색으로 표시한 부분이\n엣지가 들어갈 곳이에요.'],['l','층','바닥(흰 면)부터 1층, 2층, 3층이에요.']]],
  F2L:['First 2 Layers','흰 십자가를 맞춘 뒤, 페어 4개를 슬롯에 넣어 1층과 2층을 함께 맞추는 단계예요.',[['s','슬롯','코너 하나와 그 위 엣지 하나가\n들어갈 곳이에요.'],['c','코너','세 가지 색이 붙은 조각이에요.\n큐브의 여덟 모서리에 있어요.'],['e','엣지','두 가지 색이 붙은 조각이에요.\n센터와 센터 사이에 있어요.'],['p','페어','한 슬롯에 함께 들어갈\n코너와 엣지 한 쌍이에요.']]],
  OLL:['Orientation of the Last Layer','3층 조각의 노란색 면이 모두 위쪽을 향하게 해, 윗면을 모두 노랗게 만드는 단계예요.',[]],
  PLL:['Permutation of the Last Layer','윗면이 노란 상태에서 3층 조각들의 자리를 바꿔, 큐브를 완성하는 단계예요.',[]]};
let aboutAnim=false; // 펼치거나 단계를 바꾼 그리기에서만 줄마다 차례로 올라온다
function explainHTML(t){const [full,mean,terms]=EXPLAIN_TX[t];let d=0;const a=()=>` xa" style="--d:${d++}`;
  let h=`<div class="explain${aboutAnim?' xin':''}"><div class="xhd${a()}"><b>${t}</b><span>${full}</span></div><p class="mean${a()}">${mean}</p>`;
  if(terms.length)h+=`<ul class="xterms">${terms.map(([k,n,v])=>`<li class="${a()}">${XDOT[k]}<b>${n}</b><span>${v}</span></li>`).join('')}</ul>`;
  h+=`<ol class="xsteps${a()}">${XSTEPS.map(([x,ko],i)=>`<li><button data-xtab="${x}"${x===t?' aria-current="step"':''}><i>${i+1}</i><b>${x}</b><span>${ko}</span></button></li>`).join('')}</ol></div>`;
  aboutAnim=false;return h;}
/* ---------- 질문 ---------- */
const SHAPE_CELLS={dot:[4],L:[1,3,4],line:[3,4,5],cross:[1,3,4,5,7]};
const CORNER_CELLS={0:[],1:[8],2:[6,8],4:[0,2,6,8]};
const firstOf=(pool,key,v)=>pool.find(c=>c[key]===v);
function steps(){
  const a=ans[tab];
  if(tab==='Cross'){const pick=(key,v,p)=>{const c=p.find(c=>c[key]===v);return c?draw('Cross',c.a,0):'';};
    const posFig=(v,p)=>{const c=p.find(c=>c.pos===v);return c?crossView(caseState(c.a,0),'R',true):'';}; // 자리 질문: 흰색 방향은 아직 모르니 중립으로
    const s=[{key:'lay',short:'층',title:'맞춰야 할 엣지는 몇 층에 있나요?',note:'흰 면을 바닥에 두고, 맞춰야 할 엣지와 같은 색 센터가 있는 면을 앞면으로 잡아요. 그림의 초록 면 = 지금 내 앞면이에요. 보라색으로 표시한 부분이 엣지가 들어갈 곳이에요.',
      opts:p=>[['top','3층에 있어요'],['mid','2층에 있어요'],['bot','1층에 있어요']].map(([v,l])=>({v,l,icon:layerIcon(v)}))}];
    if(a.lay==='top')s.push({key:'pos',short:'자리',title:'맞춰야 할 엣지는 3층의 어느 자리에 있나요?',note:'하늘색 테두리가 맞춰야 할 엣지예요. 그림의 초록 면 = 지금 내 앞면이에요. 그림에서 보이지 않는 자리는 점선 상자로 표시해요.',
      opts:p=>[['F','앞쪽'],['R','오른쪽'],['B','뒤쪽'],['L','왼쪽']].map(([v,l])=>({v,l,icon:posFig(v,p)}))});
    if(a.lay==='mid')s.push({key:'pos',short:'자리',title:'맞춰야 할 엣지는 2층의 어느 자리에 있나요?',note:'하늘색 테두리가 맞춰야 할 엣지예요. 그림의 초록 면 = 지금 내 앞면이에요. 그림에서 보이지 않는 자리는 점선 상자로 표시해요.',
      opts:p=>[['FR','앞면의 오른쪽'],['FL','앞면의 왼쪽'],['BR','뒷면의 오른쪽'],['BL','뒷면의 왼쪽']].map(([v,l])=>({v,l,icon:posFig(v,p)}))});
    if(a.lay==='bot')s.push({key:'pos',short:'자리',title:'맞춰야 할 엣지는 1층의 어느 자리에 있나요?',note:'하늘색 테두리가 맞춰야 할 엣지예요. 그림의 초록 면 = 지금 내 앞면이에요. 앞쪽에 있으면 자리는 맞지만 흰색 면이 앞쪽을 향해 있는 거예요.',
      opts:p=>[['F','앞쪽 (흰색 면이 앞쪽을 향해 있어요)'],['R','오른쪽'],['B','뒤쪽'],['L','왼쪽']].map(([v,l])=>({v,l,icon:posFig(v,p)}))});
    s.push({key:'wd',short:'흰색',title:'엣지의 흰색 면은 어느 쪽을 향해 있나요?',note:'',
      opts:p=>{const SIDE={F:'앞쪽',R:'오른쪽',B:'뒤쪽',L:'왼쪽',FR:'앞쪽 또는 오른쪽',FL:'앞쪽 또는 왼쪽',BR:'뒤쪽 또는 오른쪽',BL:'뒤쪽 또는 왼쪽'};const L={up:'위쪽',side:SIDE[a.pos]||'옆쪽',down:'아래쪽',F:'앞쪽',R:'오른쪽',L:'왼쪽',B:'뒤쪽'};const ORD=['up','side','down','F','R','B','L'];return [...new Set(p.map(c=>c.wd))].sort((x,y)=>ORD.indexOf(x)-ORD.indexOf(y)).map(v=>({v,l:L[v],icon:pick('wd',v,p)}));}});
    return s;}
  if(tab==='F2L'){ // 질문 4개 + 결과 2개 중 고르기. 답은 실제 큐브 상태에서 계산한 값(f2lList)과 맞춘다
    const DIRL={U:'위쪽',D:'아래쪽',F:'앞쪽',B:'뒤쪽',R:'오른쪽',L:'왼쪽'};
    const s=[{key:'loc',short:'페어',title:'페어(엣지와 코너)는 어디에 있나요?',note:'채울 슬롯이 앞면의 오른쪽에 오게 잡아요. 그림의 초록 면 = 지금 내 앞면이에요. 보라색으로 표시한 부분이 페어가 들어갈 슬롯이에요. 코너나 엣지가 슬롯 안에 있으면 색이 향하는 쪽과 상관없이 슬롯에 있는 것으로 선택해요.',
      opts:()=>[['A','둘 다 3층에 있어요'],['B','엣지만 슬롯에 있어요'],['C','코너만 슬롯에 있어요'],['D','둘 다 슬롯에 있어요']].map(([v,l])=>({v,l,icon:locIcon(v)}))}];
    const cTop=a.loc==='A'||a.loc==='B';
    // 그림(cube3)에서 보이는 칸. 코너는 [위, 앞, 오른쪽], 엣지는 [위, 옆], 슬롯 안은 앞·오른쪽
    const CK={FR:['U:1,1','F:1,1','R:1,1'],FL:['U:-1,1','F:-1,1',null],BL:['U:-1,-1',null,null],BR:['U:1,-1',null,'R:-1,1']};
    const EK={F:['U:0,1','F:0,1'],R:['U:1,0','R:0,1'],B:['U:0,-1',null],L:['U:-1,0',null]};
    const NRM={U:[0,1,0],F:[0,0,1],R:[1,0,0]},TINT={D:W,F:COL.F,R:COL.R};
    // 이 자리·방향일 때 코너의 실제 색(149가지 상황에서 찾아 읽는다)
    const cornerCols=(loc,cpos,wd)=>{const S=f2lList().find(x=>x.loc===loc&&x.cpos===cpos&&x.wd===wd);if(!S)return null;const st=caseState(S.a,S._k);
      const q=st.filter(q=>{const b=st.filter(o=>o.p.join()===q.p.join());return b.length===3&&b.map(o=>o.c).sort().join('')==='DFR';});
      return n=>{const t=q.find(o=>o.n.join()===NRM[n].join());return t?TINT[t.c]:GR;};};
    const corner=(m,hl,wd)=>{if(cTop){const [u,f,r]=CK[a.cpos||'FR'];const col=wd?cornerCols(a.loc,a.cpos||'FR',wd):null;
        m[u]=col?col('U'):GR;hl[u]='c';if(f){m[f]=col?col('F'):GR;hl[f]='c';}if(r){m[r]=col?col('R'):GR;hl[r]='c';}}
      else{const col=wd?cornerCols(a.loc,undefined,wd):null;m['F:1,-1']=col?col('F'):GL;m['R:1,-1']=col?col('R'):GL;hl['F:1,-1']='c';hl['R:1,-1']='c';}};
    const edge=(m,hl,v)=>{if(v){const [u,x]=EK[v];m[u]=GR;hl[u]='e';if(x){m[x]=GR;hl[x]='e';}}else{m['F:1,0']=GL;m['R:1,0']=GL;hl['F:1,0']='e';hl['R:1,0']='e';}};
    if(cTop)s.push({key:'cpos',short:'코너 자리',title:'맞춰야 할 코너는 3층의 어느 자리에 있나요?',note:'분홍 테두리가 맞춰야 할 코너예요. 그림의 초록 면 = 지금 내 앞면이에요.',
      opts:()=>[['FR','앞면의 오른쪽'],['FL','앞면의 왼쪽'],['BL','뒷면의 왼쪽'],['BR','뒷면의 오른쪽']].map(([v,l])=>{const m={},hl={};const [u,f,r]=CK[v];m[u]=GR;hl[u]='c';if(f){m[f]=GR;hl[f]='c';}if(r){m[r]=GR;hl[r]='c';}if(a.loc==='B')edge(m,hl,null);return {v,l,icon:cube3(m,hl)};})});
    if(a.loc==='C')s.push({key:'epos',short:'엣지 자리',title:'맞춰야 할 엣지는 3층의 어느 자리에 있나요?',note:'하늘색 테두리가 맞춰야 할 엣지예요. 그림의 초록 면 = 지금 내 앞면이에요.',
      opts:()=>[['F','앞쪽'],['R','오른쪽'],['B','뒤쪽'],['L','왼쪽']].map(([v,l])=>{const m={},hl={};corner(m,hl,null);edge(m,hl,v);return {v,l,icon:cube3(m,hl)};})});
    s.push({key:'wd',short:'흰색 면',title:'코너의 흰색 면은 어느 쪽을 향해 있나요?',note:'분홍 테두리가 맞춰야 할 코너예요. 흰색 면이 그림에서 보이지 않는 쪽을 향해 있어도, 보이는 칸의 색으로 구분할 수 있어요.',
      opts:()=>{const sp=a.cpos||'FR';const dirs=cTop?['U',...sp.split('')]:['D','F','R'];
        return dirs.map(v=>{const m={},hl={};corner(m,hl,v);if(a.loc==='B'||a.loc==='D')edge(m,hl,null);if(a.loc==='C')edge(m,hl,a.epos);return {v,l:DIRL[v],icon:cube3(m,hl)};});}});
    if(a.loc==='A')s.push({key:'epos',short:'엣지 자리',title:'맞춰야 할 엣지는 3층의 어느 자리에 있나요?',note:'하늘색 테두리가 맞춰야 할 엣지예요. 분홍 테두리는 앞에서 고른 코너예요.',
      opts:()=>[['F','앞쪽'],['R','오른쪽'],['B','뒤쪽'],['L','왼쪽']].map(([v,l])=>{const m={},hl={};corner(m,hl,a.wd);if(Object.values(CK[a.cpos||'FR']).includes(EK[v][0]))return null;edge(m,hl,v);return {v,l,icon:cube3(m,hl)};}).filter(Boolean)});
    return s;}
  if(tab==='OLL')return [
    {key:'shape',short:'모양',title:'노란 면은 어떤 모양을 하고 있나요?',note:'윗면의 구석 칸은 빼고, 센터와 그 위, 아래, 왼쪽, 오른쪽 칸만 봐요.',
     opts:()=>[['dot','점 모양이에요'],['L','ㄱ자 모양이에요'],['line','일자 모양이에요'],['cross','십자가 모양이에요']].map(([v,l])=>({v,l,icon:gridIcon(SHAPE_CELLS[v])}))},
    {key:'corners',short:'구석',title:'구석이 노란 칸은 몇 개인가요?',note:'구석 칸은 윗면의 네 모서리 칸이에요.',
     opts:()=>[0,1,2,4].map(v=>({v,l:v+'개',icon:gridIcon([...SHAPE_CELLS[a.shape||'dot'],...CORNER_CELLS[v]])}))}];
  return [
    {key:'hl',short:'양쪽 끝',title:'양쪽 끝 칸이 같은 색인 곳은 몇 군데인가요?',note:'윗면 둘레의 네 옆면에서, 3층 세 칸 중 양쪽 끝 두 칸의 색을 비교해요. 가운데 엣지는 상관 없어요. 그림에서 분홍 테두리가 양쪽 끝 칸 색이 같은 곳이에요.',
     opts:()=>[[0,'없어요'],[1,'1군데'],[4,'4군데 모두']].map(([v,l])=>({v,l,icon:hlIcon(v)}))},
    {key:'bars',short:'한 줄',title:'세 칸이 모두 같은 색인 곳이 있나요?',note:'윗면 둘레의 네 옆면에서, 3층 세 칸의 색이 모두 같은 곳을 찾아요.',
     opts:()=>[[0,'없어요',['R','B','R']],[1,'있어요',['R','R','R']]].map(([v,l,cs])=>({v,l,icon:stripIcon(cs)}))}];
}
/* ---------- 상태 ---------- */
/* 사용자가 고른 공식(상황마다 여러 공식 중 하나)을 불러온다 */
try{const pref=JSON.parse(localStorage.getItem('cube-algpref')||'{}');for(const t of ['OLL','PLL'])for(const c of DATA[t]){const i=pref[t+c.n];if(c.alts&&c.alts[i])c.a=c.alts[i];}}catch(e){}
let tab='F2L',mode='ask',lastKey=null,dir='fade';const ans={Cross:{},F2L:{},OLL:{},PLL:{}};const turn={};let showAbout=false,showNote=false;
try{const t=localStorage.getItem('cube-tab');if(t&&DATA[t])tab=t;}catch(e){}
const nameOf=(t,c)=>t==='PLL'?c.n+' perm':t+' '+c.n;
const chipsHTML=(alg,pre)=>{const toks=alg.split(' ').filter(Boolean);return `<span class="chips mono">${pre?`<span class="chg"><i class="ch pre ge">${pre}</i></span>`:''}${(toks.length?groupToks(toks):[]).map(g=>`<span class="chg">${g.map((t,i)=>`<i class="ch${i===g.length-1?' ge':''}">${t}</i>`).join('')}</span>`).join('')}</span>`;};
const tokens=a=>a.split(' ').map(t=>`<span class="tk">${t}</span>`).join(' ');
const AUF=["","U'","U2","U"];
/* 방향 보정 동작(U, U2, U')을 공식 첫 동작과 합친다. 예: U' + U2 R ... → U R ... */
function fullAlg(alg,t){return t?simplify(AUF[t]+' '+alg):alg;}

/* 공식을 손동작 단위(트리거)로 묶는다. 자주 쓰는 짧은 묶음을 먼저 찾고, 나머지는 이어진 동작끼리 묶는다 */
const TRIGGERS=["F R U R' U' F'","f R U R' U' f'","F' U' L' U L F","R U R' U'","U R U' R'","R' F R F'","F R' F' R","R U' R' U'","U' R U R'","L' U' L U","U L U' L'","R U2 R'","R' U2 R","R U R'","R U' R'","R' U R","R' U' R","L' U L","L' U' L","L U L'","L U' L'","F' U F","F' U' F","F U F'","F U' F'","r U R' U'","r U r'","r' U' r","r U' r'","r' U r","M' U M","M U M'","D R' U R","D' R U' R'"].map(t=>t.split(' '));
function groupToks(toks){const out=[];let i=0,loose=[];const flush=()=>{if(loose.length){out.push(loose);loose=[];}};
  while(i<toks.length){let hit=null;for(const tr of TRIGGERS){if(tr.length<=toks.length-i&&tr.every((t,k)=>toks[i+k]===t)){hit=tr;break;}}
    if(hit){flush();out.push(toks.slice(i,i+hit.length));i+=hit.length;}else{loose.push(toks[i]);i++;if(loose.length>=4)flush();}}
  flush();return out;}
function algHTML(alg,t){const base=alg.split(' ');const full=fullAlg(alg,t).split(' ').filter(Boolean);
  let hl=-1;if(t){if(full.length===base.length+1)hl=0;else if(full.length===base.length&&full[0]!==base[0])hl=0;}
  const head=hl===0?[full[0]]:[];const rest=hl===0?full.slice(1):full;let k=0;const tk=x=>`<span class="tk${k===hl?' pre':''}">${x}</span>`,emit=g=>`<span class="grp">${g.map(x=>{const h=tk(x);k++;return h;}).join(' ')}</span>`;
  return (head.length?emit(head)+' ':'')+groupToks(rest).map(emit).join(' ');}
function moveCount(alg,t){return parse(fullAlg(alg,t)).filter(q=>!'xyz'.includes(q[0])).length;}

/* F2L은 공식 41개 × 3층 돌리기 4가지(=149가지 상황)를 실제 큐브 상태로 펼쳐, 질문의 답(페어 위치·코너 자리·흰색 면·엣지 자리)을 계산해 둔다 */
let _f2l=null;
function f2lAns(st){const byP={};for(const q of st)(byP[q.p.join()]=byP[q.p.join()]||[]).push(q);let C,E;
  for(const k in byP){const qs=byP[k];const cs=qs.map(q=>q.c).sort().join('');if(qs.length===3&&cs==='DFR')C={p:k.split(',').map(Number),qs};if(qs.length===2&&cs==='FR')E={p:k.split(',').map(Number),qs};}
  const N=n=>({'0,1,0':'U','0,-1,0':'D','0,0,1':'F','0,0,-1':'B','1,0,0':'R','-1,0,0':'L'})[n.join()];
  const cSlot=C.p[1]===-1,eSlot=E.p[1]===0;const loc=!cSlot&&!eSlot?'A':!cSlot?'B':!eSlot?'C':'D';
  const cpos=cSlot?undefined:(C.p[2]===1?'F':'B')+(C.p[0]===1?'R':'L');
  const epos=eSlot?undefined:N([E.p[0],0,E.p[2]]);
  const wd=N(C.qs.find(q=>q.c==='D').n);
  const diff=eSlot?(E.qs.find(q=>q.n[2]===1).c==='F'?'엣지의 색이 맞아요':'엣지의 색이 반대가 되어요'):(E.qs.find(q=>q.n[1]===1).c==='F'?'엣지의 위쪽 색 면이 앞면 색이에요':'엣지의 위쪽 색 면이 오른쪽 면 색이에요');
  return {loc,cpos,epos,wd,diff};}
function f2lList(){if(!_f2l){_f2l=[];for(const c of DATA.F2L)for(const k of (c.loc==='D'?[0]:[0,1,2,3]))_f2l.push({...c,...f2lAns(caseState(c.a,k)),_k:k});}return _f2l;}
function pool(upTo){const st=steps();return (tab==='F2L'?f2lList():DATA[tab]).filter(c=>st.every((s,i)=>i>=upTo||s.nofilter||ans[tab][s.key]===undefined||c[s.key]===ans[tab][s.key]));}
function baseTurns(c){if(tab==='F2L')return c._k!==undefined?c._k:(resultK[c.n]||0);return resultK[c.n]||0;}
function turns(c){return (baseTurns(c)+(turn[tab+c.n]||0))%4;}
/* ---------- 방향 맞추기 (OLL, PLL) ----------
   남은 경우를 네 방향으로 돌린 상태까지 모두 후보로 두고, 옆면 윗줄을 묻는 질문으로 하나만 남긴다 */
const SIDES=[['앞면',[[-1,1,1],[0,1,1],[1,1,1]],[0,0,1]],['오른쪽 면',[[1,1,1],[1,1,0],[1,1,-1]],[1,0,0]],['뒷면',[[1,1,-1],[0,1,-1],[-1,1,-1]],[0,0,-1]],['왼쪽 면',[[-1,1,-1],[-1,1,0],[-1,1,1]],[-1,0,0]]];
function stripOf(st,sd){const at=lookup(st);const [,cells,n]=SIDES[sd];return cells.map(p=>at(p,n));}
const OLL_LABEL={'000':'노란 칸 없음','100':'왼쪽 끝 칸','010':'가운데 엣지','001':'오른쪽 끝 칸','110':'왼쪽 두 칸','101':'양쪽 끝 칸','011':'오른쪽 두 칸','111':'세 칸 모두'};
// 보기 순서: 없음 → 한 칸 → 두 칸 → 모두. (Object.keys는 '100' 같은 숫자 모양 키를 앞으로 보내 순서가 섞이므로 배열로 둔다)
const OLL_ORDER=['000','100','010','001','110','101','011','111'];
const PLL_LABEL={all:['세 칸이 같은 색',['R','R','R']],ends:['양쪽 끝 칸만 같은 색',['R','B','R']],left2:['왼쪽 두 칸이 같은 색',['R','R','B']],right2:['오른쪽 두 칸이 같은 색',['B','R','R']],none:['세 칸이 모두 다른 색',['R','B','F']]};
function pllPat(a){const [x,y,z]=a;if(x===y&&y===z)return 'all';if(x===z)return 'ends';if(x===y)return 'left2';if(y===z)return 'right2';return 'none';}
function ollStripIcon(code){return svgOpen('0 0 40 40')+[...code].map((b,i)=>`<rect x="${3+i*12}" y="14" width="10" height="12" rx="2" fill="${b==='1'?'var(--sY)':'var(--off)'}" stroke="var(--plastic)" stroke-width="1"/>`).join('')+'</svg>';}
function ctxIcon(sd,cols){ // 위에서 본 윗면 그림에서 sd 옆면의 윗줄만 칠한다
  const g0=14.5,cell=22,gap=2.5,pos=i=>g0+i*(cell+gap),t=7.5,o1=3;let o='<svg viewBox="0 0 100 100" aria-hidden="true">';
  o+=`<rect x="${g0-2}" y="${g0-2}" width="${3*cell+2*gap+4}" height="${3*cell+2*gap+4}" rx="4" fill="var(--plastic)" opacity=".35"/>`;
  for(let i=0;i<9;i++)o+=`<rect x="${pos(i%3)}" y="${pos(Math.floor(i/3))}" width="${cell}" height="${cell}" rx="2.2" fill="var(--off)" opacity=".45"/>`;
  const slot=[i=>[pos(i),100-o1-t,cell,t],i=>[100-o1-t,pos(2-i),t,cell],i=>[pos(2-i),o1,cell,t],i=>[o1,pos(i),t,cell]];
  for(let k=0;k<4;k++)for(let i=0;i<3;i++){const [x,y,w,h]=slot[k](i);const on=k===sd;
    o+=`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1.6" fill="${on?cols[i]:'var(--off)'}" opacity="${on?1:.3}" ${on?'stroke="var(--plastic)" stroke-width="1.2"':''}/>`;}
  return o+'</svg>';}
function oQuestions(){const order=[0,1,3,2];const qs=[];
  for(const sd of order){const nm=SIDES[sd][0];
    if(tab==='OLL')qs.push({key:'o'+sd,short:nm,title:`${nm}의 3층은 어디가 노란 칸인가요?`,note:`큐브를 돌리지 않고 ${nm}의 3층(맨 위 가로 세 칸)을 봐요. 왼쪽과 오른쪽은 ${nm}을 마주 봤을 때 기준이에요. 그림의 아래쪽이 앞면이에요.`,
      ev:st=>stripOf(st,sd).map(c=>c==='U'?1:0).join(''),label:v=>OLL_LABEL[v],icon:v=>ctxIcon(sd,[...v].map(b=>b==='1'?'var(--sY)':'var(--off)'))});
    else qs.push({key:'o'+sd,short:nm,title:`${nm}의 3층은 어떤 모양인가요?`,note:`큐브를 돌리지 않고 ${nm}의 3층(맨 위 가로 세 칸) 색을 비교해요. 왼쪽과 오른쪽은 ${nm}을 마주 봤을 때 기준이에요. 그림의 아래쪽이 앞면이에요.`,
      ev:st=>pllPat(stripOf(st,sd)),label:v=>PLL_LABEL[v][0],icon:v=>ctxIcon(sd,PLL_LABEL[v][1].map(c=>COL[c]))});}
  if(tab==='PLL')qs.push({key:'pc',short:'가운데 엣지',title:'앞면 3층의 가운데 엣지와 같은 색은 어디에 있나요?',note:'앞면 3층의 가운데 엣지 색이, 왼쪽 면과 오른쪽 면 중 어느 쪽 양쪽 끝 칸 색과 같은지 봐요.',
    ev:st=>{const m=stripOf(st,0)[1],L=stripOf(st,3),R=stripOf(st,1);if(L[0]===L[2]&&L[0]===m)return 'L';if(R[0]===R[2]&&R[0]===m)return 'R';return 'N';},
    label:v=>({L:'왼쪽 면 끝 칸과 같아요',R:'오른쪽 면 끝 칸과 같아요',N:'둘 다 아니에요'})[v],icon:()=>''});
  return qs;}
function viewSig(st){if(tab==='OLL'){const at=lookup(st);let o='';for(let z=-1;z<=1;z++)for(let x=-1;x<=1;x++)o+=at([x,1,z],[0,1,0])==='U'?1:0;return o+[0,1,2,3].map(sd=>stripOf(st,sd).map(c=>c==='U'?1:0).join('')).join('');}
  const all=[0,1,2,3].flatMap(sd=>stripOf(st,sd));const mp={};let i=0;return all.map(c=>mp[c]??(mp[c]=i++)).join('');}
const _candBase=new Map();
function candBase(c){const key=tab+'|'+c.n;let v=_candBase.get(key);if(!v){v=[];for(let k=0;k<4;k++){const st=caseState(c.a,k);v.push({c,k,st,sig:viewSig(st),ev:{}});}_candBase.set(key,v);}return v;}
function candidates(){if(tab==='F2L'||tab==='Cross')return null;const seen=new Set(),out=[];
  for(const c of pool(99))for(const p of candBase(c)){if(seen.has(p.sig))continue;seen.add(p.sig);out.push(p);}
  const qs=oQuestions();const ev=(p,q)=>p.ev[q.key]!==undefined?p.ev[q.key]:(p.ev[q.key]=q.ev(p.st));return out.filter(p=>qs.every(q=>ans[tab][q.key]===undefined||ev(p,q)===ans[tab][q.key])&&(ans[tab].pick===undefined||p.c.n+'|'+p.k===ans[tab].pick));}
const PICK_MAX=9;
function pickStep(cand){const q={key:'pick',short:'모양',title:'내 큐브와 같은 그림을 선택해 주세요',
    note:tab==='OLL'?'큐브를 돌리지 않은 상태에서 확인해요. 그림의 아래쪽이 앞면이에요. 윗면과 옆면 3층의 노란 칸 위치가 같은 그림을 선택해요.':'큐브를 돌리지 않은 상태에서 확인해요. 그림의 아래쪽이 앞면이에요. 색은 달라도, 같은 색끼리 놓인 무늬가 같은 그림을 선택해요.',
    label:()=>'그림 선택',icon:v=>{const p=cand.find(x=>x.c.n+'|'+x.k===v)||{st:caseState(DATA[tab].find(c=>c.n===v.split('|')[0]).a,+v.split('|')[1])};return topView(p.st,tab==='OLL'?'OLL':'PLLC');}};
  return {q,opts:cand.map(p=>({v:p.c.n+'|'+p.k,l:'',icon:topView(p.st,tab==='OLL'?'OLL':'PLLC'),n:null}))};}
function orientStep(){const cand=candidates();if(!cand||cand.length<=1)return null;
  if(cand.length<=PICK_MAX&&ans[tab].pick===undefined)return pickStep(cand);
  const qs=oQuestions().filter(q=>ans[tab][q.key]===undefined);let best=null;
  for(const q of qs){const vals=[...new Set(cand.map(p=>q.ev(p.st)))];if(vals.length>=2&&(!best||vals.length>best.vals.length))best={q,vals};if(best&&best.vals.length===cand.length)break;}
  if(!best)return null;const q=best.q;const order=tab==='OLL'?OLL_ORDER:['none','ends','left2','right2','all','L','R','N'];best.vals.sort((a,b)=>order.indexOf(a)-order.indexOf(b));
  return {q,opts:best.vals.map(v=>({v,l:q.label(v),icon:q.icon(v),n:null}))};}
const resultK={};
/* 다음에 물을 질문. 남은 경우가 2개 이하이면 바로 결과로 간다 */
function current(){const st=steps();const filtersAnswered=st.some(s=>!s.nofilter&&ans[tab][s.key]!==undefined);
  for(let i=0;i<st.length;i++){const s=st[i];if(ans[tab][s.key]!==undefined)continue;
    if(filtersAnswered&&pool(i).length<=2&&!(s.key==='pos'))break;
    const p=pool(i);const opts=s.opts(p).map(o=>({...o,n:s.nofilter?null:p.filter(c=>c[s.key]===o.v).length})).filter(o=>o.n===null||o.n>0);
    if(opts.length<2&&!s.nofilter)continue;return {i,s,opts,total:st.length};}
  const o=orientStep();if(o){const n=Object.keys(ans[tab]).length;return {i:n,s:o.q,opts:o.opts};}
  return null;}
/* 공식 찾기 무대: 지금 답으로 남은 경우 중 첫 번째 모양을 보여 준다. 바뀔 때만 흩어졌다 맞물린다 */
const FVIEW={Cross:'DOWN',F2L:'RU',OLL:'TOP',PLL:'HI'}; // PLL은 옆면 3층의 색을 봐야 해서 위에서가 아니라 옆면이 보이게
function finderPreview(){if(mode==='all')return (DATA[tab]||[])[0];const cur=current();if(cur)return pool(cur.i)[0];const cand=candidates();return cand?cand[0]?.c:pool(99)[0];}
/* 공식 찾기 무대 색: 답 고르기 그림과 같은 규칙. 관련 없는 조각은 회색 */
function finderTint(t,st){
  if(t==='Cross')return crossCol(st);
  if(t==='OLL')return (p,n,c)=>p[1]===1&&c==='U'?COL.U:'var(--off)';
  if(t==='F2L'){const byP={};for(const q of st)(byP[q.p.join()]=byP[q.p.join()]||[]).push(q.c);const tg=new Set();for(const k in byP){const cs=byP[k].slice().sort().join('');if(cs==='DFR'||cs==='FR')tg.add(k);}
    return (p,n,c)=>{const ctr=p.filter(v=>v!==0).length===1,k=p.join();if(tg.has(k)||(ctr&&(c==='F'||c==='R')))return COL[c];if(k==='1,-1,1'||k==='1,0,1')return 'var(--slot)';return p[1]===1?'var(--f2l-u)':'var(--f2l-lo)';};} // 슬롯(앞 오른쪽 1층 코너, 2층 엣지 자리)은 보라. 페어 조각이 들어 있으면 그 조각 색 그대로
  return null;}
/* Cross: 엣지가 있는 층을 고른 뒤에는 위에 있는 큐브를 맞춰야 할 엣지의 두 색 면이 모두 보이는 각도로 옮긴다(들어갈 곳도 보이면 더 좋다, 둘 다는 안 되면 엣지 먼저).
   답 카드 그림의 시점(아래 오른쪽, 아래 왼쪽, 위 오른쪽, 위 왼쪽)을 먼저 보고, 엣지가 뒤쪽을 보면 더 돌린 각도까지 찾는다 */
const CROSS_CAMS=(()=>{const o=[[58,-38],[58,38],[-26,-38],[-26,38]];for(const x of [58,30,-10,-26,-45])for(let y=-180;y<180;y+=20)o.push([x,y]);return o;})();
function crossCam(st){const col=crossCol(st);if(!col.target)return Stage.VIEWS.DOWN;const p=col.target.split(',').map(Number);const own=st.filter(q=>q.p.join()===col.target);
  const slot=[[0,-1,0],[0,0,1]],V=Stage.faceVis,dv=Stage.VIEWS.DOWN;let best=null,bs=-1e9;
  for(const [x,y] of CROSS_CAMS){const e=Math.min(...own.map(q=>V(q.n,x,y))),sl=Math.min(...slot.map(n=>V(n,x,y)));
    const sc=(e>.3?10:e*33)+(sl>.15?3:Math.max(0,sl)*20)-(Math.abs(x-dv[0])+Math.abs(((y-dv[1]+540)%360)-180))/400;if(sc>bs){bs=sc;best=[x,y];}}
  return best;}
function fView(st){return tab==='Cross'&&Object.keys(ans.Cross||{}).length&&st?crossCam(st):Stage.VIEWS[FVIEW[tab]];} // 위에 있는 큐브의 각도(Cross는 층을 고른 뒤 엣지가 보이게)
let fLast=null; // null이면 아직 공식 찾기 화면을 연 적 없음(첫 그리기에서는 Stage가 없다)
/* 경우 상태를 맞춰진 큐브에서 가는 동작으로: caseState와 같게 거꾸로 한 공식, 세워 잡기, 윗면 돌리기 순서 */
function caseSeq(alg,r){const inv=invert(alg),s=apply(solved(),inv);const o=ORI.find(o=>{const t=apply(clone(s),o);return center(t,'U')==='U'&&center(t,'F')==='F';})||'';return (inv+' '+o+' '+'U '.repeat(r||0)).trim();}
let fSeq=null,fReset=false; // fSeq: 무대가 가고 있는(또는 도착한) 경우의 동작. fReset: 처음부터, 단계 탭 바꾸기 때만 옅어지며 바꾸기(morph)
function finderStage(){if(fLast===null||view!=='finder'||$('sheetwrap').classList.contains('open'))return;const c=finderPreview();if(!c)return;const k=tab+c.n+turns(c);if(k===fLast)return;const first=!fLast;fLast=k;
  const live=()=>fLast===k&&view==='finder'&&!$('sheetwrap').classList.contains('open');
  const st=caseState(c.a,turns(c)),seq=caseSeq(c.a,turns(c)),prev=fSeq,reset=fReset;fSeq=seq;fReset=false;
  const go=()=>{Stage.show(st,finderTint(tab,st));Stage.view(...fView(st),400);}; // 하단 메뉴로 올 때 흩어짐의 앞 절반(0.45초) 안에 도착 각도로
  if(first||prev===null){go();return;}
  if(reset){Stage.morph(st,finderTint(tab,st),fView(st),400);return;} // 단계 탭 바꾸기, 처음부터: 흩어지지 않고 옅어지며 바뀌고, 카메라는 같은 시간에 새 각도로(--dur-3)
  /* 답을 고를 때마다: 지금 보이는 경우에서 새 경우로 실제로 돌려서 간다. 길면 바로 바꾸고 살짝 나타나게 */
  const path=tk(simplify(invert(prev)+' '+seq));const from=apply(solved(),prev);Stage.show(from,finderTint(tab,from));
  if(path.length>24){go();const sc=Stage.el;sc.classList.remove('swap');void sc.offsetWidth;sc.classList.add('swap');return;}
  Stage.play(path,Math.min(80,1600/Math.max(1,path.length))).then(ok=>{if(ok&&live())go();});}
/* ---------- 렌더 ---------- */
/* 줄바꿈: 떨어지면 안 되는 구절(조사, 괄호, 단위가 붙은 말)을 줄바꿈 없는 묶음으로 감싼다. 글자는 그대로 */
const NOBR=['들어갈 곳으로 내려가요','십자가에 가까워져요','할 수는 없어요','그 면의 색을 결정해요','2층으로 내리고','이미 넣은 코너를','앞면을 돌린 다음','코너를 앞면에 싣고','두 개,','세 칸)을','세 칸)','어느 쪽을','같은 색인 곳은','마주 봤을 때','끝 두 칸의','두 칸','옆면 센터 색에','1층과 2층을','오른쪽 면 색이에요','사용할 수 있어요','2는 방향과','보이는 칸의','오른쪽 칸만'];
const NOBR_RE=new RegExp(NOBR.map(x=>x.replace(/[()]/g,'\\$&')).join('|'),'g');
function nobr(root){if(!root)return;const w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT,{acceptNode:n=>n.parentElement.closest('svg,.nb,.stage,.mono,button.mv')?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT});const ns=[];let n;while((n=w.nextNode()))if(n.data.search(NOBR_RE)>=0)ns.push(n);
  for(const t of ns){const f=document.createDocumentFragment();let i=0;t.data.replace(NOBR_RE,(m,o)=>{if(o>i)f.appendChild(document.createTextNode(t.data.slice(i,o)));const sp=document.createElement('span');sp.className='nb';sp.textContent=m;f.appendChild(sp);i=o+m.length;return m;});if(i<t.data.length)f.appendChild(document.createTextNode(t.data.slice(i)));t.replaceWith(f);}}
function render(anim){
  document.querySelectorAll('.tabs button').forEach(b=>b.setAttribute('aria-selected',b.dataset.tab===tab));
  document.querySelector('.tabs').style.setProperty('--i',['Cross','F2L','OLL','PLL'].indexOf(tab));
  $('allbtn').setAttribute('aria-pressed',mode==='all');
  const m=$('main');let h='';
  h+=`<button class="about" id="about" aria-expanded="${showAbout}"><svg class="info" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8.25" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="10" cy="6.2" r="1.15" fill="currentColor"/><rect x="9.2" y="8.6" width="1.6" height="5.8" rx=".8" fill="currentColor"/></svg>${tab}${tab==='Cross'?'는':'은'} 어떤 단계인가요?</button>`;
  if(showAbout)h+=explainHTML(tab);
  if(mode==='all'){h+=allView();}
  else{
    const st=steps();const answered=st.filter(s=>ans[tab][s.key]!==undefined);
    if(Object.keys(ans[tab]).length){let cn=0;
      const RE='<svg class="re" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 6.5A5 5 0 1 1 3.8 10" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><path d="M3 3v3.8h3.8" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      const chip=(key,icon,k,v)=>`<button class="chip${key===lastKey?' newchip':''}" data-undo="${key}" aria-label="${++cn}번 답 ${k}: ${v}. 이 질문부터 다시 선택하기"><span class="ci">${icon||''}</span><span class="kv"><span class="k">${cn}. ${k}</span><span class="v">${v}</span></span>${RE}</button>`;
      h+='<div class="trailbox"><div class="trailhead"><span>선택한 답 <em>누르면 그 질문부터 다시 선택해요</em></span><button class="restart" id="restart">처음부터</button></div><div class="trail" id="trail">';
      for(const s of answered){const o=s.opts(pool(st.indexOf(s))).find(o=>o.v===ans[tab][s.key]);h+=chip(s.key,o&&o.icon,s.short,o?o.l:'');}
      if(tab==='OLL'||tab==='PLL')for(const q of oQuestions())if(ans[tab][q.key]!==undefined){const v=ans[tab][q.key];h+=chip(q.key,q.icon(v),q.short,q.label(v));}
      if((tab==='OLL'||tab==='PLL')&&ans[tab].pick!==undefined){const v=ans[tab].pick;const [n,k]=v.split('|');h+=chip('pick',topView(caseState(DATA[tab].find(c=>c.n===n).a,+k),tab==='OLL'?'OLL':'PLLC'),'모양','그림 선택');}
      h+='</div></div>';}
    const cur=current();
    if(cur){const {s,opts,i}=cur;
      h+=`<div class="enter"><p class="stepno">질문 ${i+1}</p><div class="qtitle"><h2>${s.title}</h2>${s.note?`<button class="help" id="help" aria-expanded="${showNote}" aria-label="설명 보기">?</button>`:''}</div>${showNote&&s.note?`<div class="note"><ul>${s.note.split(/(?<=[다요]\.)\s+/).map(x=>`<li>${x}</li>`).join('')}</ul></div>`:''}
        <div class="tiles${s.key==='pick'?' pick':''}">${opts.map((o,k)=>`<button class="tile" style="--d:${k}" data-key="${s.key}" data-v="${o.v}">${o.icon}<span class="lb">${o.l}</span></button>`).join('')}</div></div>`;}
    else{const cand=candidates();for(const k in resultK)delete resultK[k];if(cand)cand.forEach(p=>resultK[p.c.n]=p.k);const list=cand?cand.map(p=>p.c):pool(99);if(tab==='F2L')list.forEach(c=>resultK[c.n]=c._k);
      h+=`<div class="enter"><div class="reshead"><b>${list.length===1?'공식':'공식 '+list.length+'개'}</b></div>${tab==='PLL'?'<p class="reshint">공식을 마친 뒤 윗면을 돌려 옆면 색을 맞춰요.</p>':''}${tab==='F2L'&&list.length>1?'<p class="reshint">두 공식은 엣지 방향만 달라요. 내 큐브와 같은 그림을 골라요.</p>':''}<div class="list">`;
      list.forEach((c,ix)=>{const t=turns(c);const vl=tab==='Cross'?crossLabel(c.a,t):'';h+=`<button class="case" style="--d:${ix}" data-open="${c.n}"><span class="fig">${draw(tab,c.a,t)}${vl?`<span class="vl">${vl}</span>`:''}</span><span class="body"><div class="nm"><b>${nameOf(tab,c)}</b></div><div class="alg mono">${algHTML(c.a,t)}</div>${tab==='F2L'&&list.length>1&&c.diff?`<div class="diff">${c.diff}</div>`:''}</span></button>`;});
      h+=`</div><button class="again" id="restart2">다른 상황 찾기</button></div>`;}
  }
  m.innerHTML=h;nobr(m);lastKey=null;const tr=$('trail');if(tr){tr.scrollLeft=tr.scrollWidth;const upd=()=>{tr.classList.toggle('fl',tr.scrollLeft>2);tr.classList.toggle('fr',tr.scrollLeft+tr.clientWidth<tr.scrollWidth-2);};upd();tr.addEventListener('scroll',upd,{passive:true});}m.dataset.dir=dir;dir='fwd';finderStage();
  if(anim){m.classList.remove('tabin');void m.offsetWidth;}
}
let allMode='map';
function mapView(){const m=tab;const d=easyDepth(m);const first={};const layers={};
  for(const c of DATA[m]){const st=caseState(c.a,0);const lv=d.get(easyKey(st,m));(layers[lv]=layers[lv]||[]).push(c);if(lv===1){const p=easyPath(st,m);first[p.steps[0].A.id]=(first[p.steps[0].A.id]||0)+1;}}
  const total=DATA[m].length;
  let h=`<div class="mapintro enter"><b>주요 공식 ${EASY[m].length}개로 ${m} ${total}개를 모두 맞춰요</b></div>`;
  h+=`<div class="core${EASY[m].every(A=>A.alg.split(' ').length<=4)?' compact':''}">${EASY[m].map((A,i)=>`<div class="corec"><div class="cn"><span class="no">${i+1}</span><b>${A.name}</b></div>${chipsHTML(A.alg)}</div>`).join('')}</div>`;
  h+='<div class="layer done0"><div class="lh"><b>완성</b></div></div>';let k=0;
  Object.keys(layers).map(Number).sort((a,b)=>a-b).forEach(lv=>{h+=`<div class="lup" aria-hidden="true">↑</div><section class="layer"><div class="lh"><b>공식 ${lv}번이면 끝나요</b><span>${layers[lv].length}개</span></div><div class="grid">${layers[lv].map(c=>`<button class="mini" style="--d:${Math.min(k++,12)}" data-open="${c.n}">${draw(m,c.a,0)}<b>${nameOf(m,c)}</b></button>`).join('')}</div></section>`;});
  return h;}
function allView(){
  if(tab==='Cross')return allList();
  {const seg=`<div class="seg enter"><button data-am="map" aria-pressed="${allMode==='map'}">주요 공식</button><button data-am="num" aria-pressed="${allMode==='num'}">모양별 목록</button></div>`;if(allMode==='map')return seg+mapView();return seg+allList();}
  return allList();}
function allList(){
  const groups={Cross:['lay',{top:'3층에 있어요',mid:'2층에 있어요',bot:'1층에 있어요'}],F2L:['loc',{A:'페어가 둘 다 3층에 있어요',B:'엣지만 슬롯에 있어요',C:'코너만 슬롯에 있어요',D:'페어가 둘 다 슬롯에 있어요'}],OLL:['shape',{dot:'점 모양이에요',L:'ㄱ자 모양이에요',line:'일자 모양이에요',cross:'십자가 모양이에요'}],PLL:['hl',{0:'양쪽 끝 칸이 같은 색인 곳 없음',1:'양쪽 끝 칸이 같은 색인 곳 1군데',4:'양쪽 끝 칸이 같은 색인 곳 4군데'}]}[tab];
  let h='';let d=0;
  for(const k in groups[1]){const list=DATA[tab].filter(c=>String(c[groups[0]])===k);if(!list.length)continue;
    h+=`<section class="group"><h3>${groups[1][k]}<span>${list.length}개</span></h3><div class="grid">${list.map(c=>`<button class="mini" style="--d:${Math.min(d++,12)}" data-open="${c.n}">${draw(tab,c.a,0)}${tab==='Cross'&&crossLabel(c.a,0)?`<span class="vl">${crossLabel(c.a,0)}</span>`:''}<b>${nameOf(tab,c)}</b></button>`).join('')}</div></section>`;} // Cross 그림에는 답 카드처럼 시점 표시
  return h;}
/* ---------- 이벤트 ---------- */
document.querySelector('.tabs').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(tab!==b.dataset.tab)fReset=true;tab=b.dataset.tab;showNote=false;dir='fade';try{localStorage.setItem('cube-tab',tab);}catch(err){}render(true);window.scrollTo({top:0,behavior:smoothB()});});
$('allbtn').addEventListener('click',()=>{mode=mode==='all'?'ask':'all';dir='fade';render(true);window.scrollTo({top:0});});
window.addEventListener('scroll',()=>document.querySelector('header').classList.toggle('scrolled',window.scrollY>4),{passive:true});
$('main').addEventListener('click',e=>{
  const t=e.target.closest('button');if(!t)return;
  if(t.dataset.am){allMode=t.dataset.am;dir='fade';render();return;}
  if(t.id==='about'){showAbout=!showAbout;aboutAnim=showAbout;dir='none';render();return;}
  if(t.dataset.xtab){if(t.dataset.xtab!==tab){aboutAnim=true;document.querySelector(`.tabs button[data-tab=${t.dataset.xtab}]`).click();}return;}
  if(t.id==='help'){showNote=!showNote;dir='none';render();return;}
  if(t.id==='restart'||t.id==='restart2'){fReset=true;dir='back';ans[tab]={};for(const k in turn)delete turn[k];showNote=false;render();window.scrollTo({top:0,behavior:smoothB()});return;}
  if(t.dataset.undo){dir='back';const st=steps();const keys=Object.keys(ans[tab]);const ki=keys.indexOf(t.dataset.undo);const i=st.findIndex(s=>s.key===t.dataset.undo);if(i>=0){st.slice(i).forEach(s=>delete ans[tab][s.key]);keys.filter(k=>/^(o\d|pc|pick)$/.test(k)).forEach(k=>delete ans[tab][k]);}else keys.slice(ki).forEach(k=>delete ans[tab][k]);if(t.dataset.undo==='loc')delete ans[tab].pos;for(const k in turn)delete turn[k];showNote=false;render();return;}
  if(t.dataset.key){const raw=t.dataset.v;const key=t.dataset.key;t.classList.add('picked');t.parentElement.classList.add('locked');const go=()=>{ans[tab][key]=(isNaN(+raw)||/^(o\d|pc|pick)$/.test(key))?raw:+raw;lastKey=key;showNote=false;render();if(window.scrollY>40)window.scrollTo(0,0);};if(matchMedia('(prefers-reduced-motion: reduce)').matches)go();else setTimeout(go,110);return;}
  if(t.dataset.rot){const c=DATA[tab].find(x=>x.n===t.dataset.rot);spin(t,c,()=>{turn[tab+c.n]=((turn[tab+c.n]||0)+1)%4;render();});return;}
  if(t.dataset.open){openSheet(DATA[tab].find(x=>x.n===t.dataset.open),t);}
});
/* 그림 돌리기 모션: F2L은 윗층만 3D로, OLL과 PLL은 윗면 그림 전체를 돌린다 */
let busy=false;
function spin(holder,c,done){
  if(busy)return;const fin=()=>{busy=false;done();};
  if(matchMedia('(prefers-reduced-motion: reduce)').matches){fin();return;}
  busy=true;const svg=holder.querySelector('svg');
  if(tab==='F2L'){const st=caseState(c.a,turns(c)),t0=performance.now(),D=420;
    const step=now=>{const k=Math.min(1,(now-t0)/D),e=k<.5?4*k*k*k:1-Math.pow(-2*k+2,3)/2;
      const tmp=document.createElement('div');tmp.innerHTML=animIso(st,-Math.PI/2*e);const ns=tmp.firstChild;ns.removeAttribute('class');
      holder.querySelector('svg').replaceWith(ns);if(k<1)requestAnimationFrame(step);else fin();};
    requestAnimationFrame(step);}
  else{const a=svg.animate([{transform:'rotate(0deg) scale(1)'},{transform:'rotate(45deg) scale(.84)',offset:.5},{transform:'rotate(90deg) scale(1)'}],{duration:480,easing:getComputedStyle(document.documentElement).getPropertyValue('--ease-io').trim()});a.onfinish=fin;}
}
/* ---------- 상세 시트 ---------- */
let cur=null,r=0,lastBtn=null,fitT=0;
function renderSheet(){
  $('sh-title').textContent=nameOf(tab,cur);
  /* 큐브 그림: 공식 찾기에서는 위에 있는 큐브가 이 경우를 보여 주므로 시트 안에는 그리지 않는다. 타이머 연습에서 연 시트는 시트 안 작은 큐브로 */
  const fig=$('sh-fig'),fin=view==='finder',st=caseState(cur.a,r);fig.hidden=fin;
  if(!fin){if(!SheetCube){SheetCube=makeStage({cls:'mstage'});SheetCube.drag(true);}SheetCube.mount(fig);if(!sim.on){SheetCube.show(st,finderTint(tab,st));SheetCube.view(...Stage.VIEWS[FVIEW[tab]],0);}}
  $('sh-rot').innerHTML=`<span class="rotbadge"><span>방향이 다르다면, 아래 버튼으로 큐브를 돌려 보세요</span></span>`;
  $('sh-alg').innerHTML=algHTML(cur.a,r);
  $('sh-src').textContent='출처 - 직접 탐색해 제작한 공식';
  $('rotate').hidden=tab==='Cross';$('sh-rot').hidden=tab==='Cross';
  $('sh-easy').innerHTML=tab==='Cross'?'':easyHTML(caseState(cur.a,r),tab);
  const others=(cur.alts||[]).filter(a=>a!==cur.a);
  $('sh-alts').innerHTML=others.length?`<div class="alts"><div class="easy-h"><b>다른 공식</b><span>본인 손에 맞는 공식으로 변경해 사용할 수 있어요</span></div>${others.map(a=>`<div class="altrow"><div>${chipsHTML(a)}</div><div class="altbtns"><button class="altsim" data-altsim="${a}"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M6 4v12l10-6z" fill="currentColor"/></svg>시뮬레이션</button><button class="altuse" data-altuse="${a}">이 공식 사용</button></div></div>`).join('')}</div>`:'';
  if(fin&&!sim.on){Stage.show(st,finderTint(tab,st));Stage.view(...fView(st));}
  if(!sim.on)$('simbtn').querySelector('span').textContent=simLabel();
  nobr($('sheetwrap').querySelector('.sheet'));
}
/* 공식 찾기에서 시트를 열면 무대를 시트 위 보이는 영역 안으로 옮기고 줄인다. 보이는 영역은 화면 위쪽 38% */
function sheetFit(){const R=Stage.el.getBoundingClientRect(),avail=window.innerHeight*.38-R.top;const sc=$('scrim');[['--hx',R.left],['--hy',R.top],['--hw',R.width],['--hh',R.height]].forEach(([k,v])=>sc.style.setProperty(k,v+'px'));
  if(avail>60)Stage.fit((R.top+avail/2)-(R.top+R.height/2),Math.min(1,(avail-6)/(R.height*.95)));else Stage.fit(0,1);}
function openSheet(c,btn){if($('sheetwrap').classList.contains('open'))return;if(sim.on||sim.closing)simReset();
  const fin=view==='finder';if(fin)Stage.stop();cur=c;r=mode==='all'?0:turns(c);lastBtn=btn;renderSheet();
  const y0=window.scrollY;let y1=y0;if(fin){const top=Stage.el.getBoundingClientRect().top+y0;y1=Math.min(y0,Math.max(0,top-12));} // 스크롤했어도 무대가 시트 위에 보이게 잠금 위치만 위로 당긴다
  sheetTop('sheetwrap');lockPage(y1);$('sheetwrap').classList.add('open');
  if(fin){clearTimeout(fitT);$('sheetwrap').classList.add('fs');sheetFit();}$('close').focus({preventScroll:true,focusVisible:false});}
function closeSheet(){if(!$('sheetwrap').classList.contains('open'))return;if(T&&T._backToTimer){const b=T._backToTimer;T._backToTimer=false;tab=b.tab;mode=b.mode;}if(sim.on||sim.closing)simReset();if(SheetCube)SheetCube.stop();$('sheetwrap').classList.remove('open');unlockPage();fLast='';finderStage();Stage.fit(0,1);clearTimeout(fitT);fitT=setTimeout(()=>$('sheetwrap').classList.remove('fs'),320);
  if(mode==='ask'&&cur&&$('main').querySelector('.case')&&r!==turns(cur)){turn[tab+cur.n]=((r-baseTurns(cur))%4+4)%4;render();}else if(lastBtn)lastBtn.focus({preventScroll:true});}
$('scrim').onclick=()=>{if(!$('sheetwrap').classList.contains('simming'))closeSheet();};$('close').onclick=closeSheet; // 시뮬레이션 중 가림막을 눌러도 닫지 않는다(시뮬레이션 종료 단추로)
/* 윗면 돌리기: 보이는 큐브(위에 있는 큐브 또는 시트 안 큐브)의 윗면을 실제로 한 번 돌린다 */
let rotBusy=false;$('rotate').onclick=()=>{const c=simCube();if(rotBusy||!c||!cur||sim.on)return;rotBusy=true;c.turn('U',420).then(()=>{rotBusy=false;if(!$('sheetwrap').classList.contains('open')||sim.on)return;r=(r+1)%4;renderSheet();});};

/* ---------- 주요 공식으로 맞추기: 적은 수의 공식만으로 맞추는 순서 ----------
   OLL은 공식 4개, PLL은 공식 3개만으로 모든 경우를 맞출 수 있다.
   완성 상태에서 거꾸로 넓혀 가며 경우마다 "남은 단계 수"를 계산하고, 한 단계씩 줄어드는 순서를 선택한다. */
const EASY={
  OLL:[{id:'ea',name:'엣지 공식 1',alg:"F R U R' U' F'"},{id:'eb',name:'엣지 공식 2',alg:"f R U R' U' f'"},{id:'su',name:'수네',alg:"R U R' U R U2 R'"},{id:'as',name:'안티 수네',alg:"R U2 R' U' R U' R'"}],
  F2L:[{id:'r1',name:'R 공식 1',alg:"R U R'"},{id:'r2',name:'R 공식 2',alg:"R U' R'"},{id:'r3',name:'R 공식 3',alg:"R U2 R'"},{id:'f1',name:'F 공식 1',alg:"F' U' F"},{id:'f2',name:'F 공식 2',alg:"F' U F"},{id:'f3',name:'F 공식 3',alg:"F' U2 F"}],
  PLL:[{id:'t',name:'T 공식',alg:"R U R' U' R' F R2 U' R' U' R U R' F'"},{id:'ua',name:'Ua 공식',alg:"R U' R U R U R U' R' U' R2"},{id:'ub',name:'Ub 공식',alg:"R2 U R U R' U' R' U' R' U R'"}]};
const PRE=['',"U","U2","U'"];
function easySig(s,m){if(m==='F2L'){const P={};for(const q of s)(P[q.p.join()]=P[q.p.join()]||[]).push(q);const out=[];for(const k in P){const cs=P[k].map(q=>q.c).sort().join('');if(cs==='DFR'||cs==='FR')P[k].forEach(q=>out.push(q.c+q.p+'/'+q.n));}return out.sort().join(';');}
  const at=lookup(s);if(m==='OLL'){let o='';for(let z=-1;z<=1;z++)for(let x=-1;x<=1;x++)o+=at([x,1,z],[0,1,0])==='U'?1:0;for(let sd=0;sd<4;sd++)o+=stripOf(s,sd).map(c=>c==='U'?1:0).join('');return o;}
  const all=[0,1,2,3].flatMap(sd=>stripOf(s,sd));const mp={};let i=0;return all.map(c=>mp[c]??(mp[c]=i++)).join('');}
function easyKey(s,m){const ks=[];for(let k=0;k<4;k++){const t=clone(s);if(k)apply(t,'U '.repeat(k));ks.push(easySig(t,m));}return ks.sort()[0];}
const EASY_PRE={"F2L": [["D1,-1,1/0,-1,0;F1,-1,1/0,0,1;F1,0,1/0,0,1;R1,-1,1/1,0,0;R1,0,1/1,0,0", 0], ["D-1,1,-1/-1,0,0;F-1,1,-1/0,0,-1;F0,1,1/0,1,0;R-1,1,-1/0,1,0;R0,1,1/0,0,1", 1], ["D-1,1,-1/0,0,-1;F-1,1,-1/0,1,0;F-1,1,0/0,1,0;R-1,1,-1/-1,0,0;R-1,1,0/-1,0,0", 1], ["D-1,1,-1/0,0,-1;F-1,1,-1/0,1,0;F1,1,0/1,0,0;R-1,1,-1/-1,0,0;R1,1,0/0,1,0", 1], ["D-1,1,-1/-1,0,0;F-1,1,-1/0,0,-1;F0,1,-1/0,0,-1;R-1,1,-1/0,1,0;R0,1,-1/0,1,0", 1], ["D1,-1,1/1,0,0;F-1,1,0/0,1,0;F1,-1,1/0,-1,0;R-1,1,0/-1,0,0;R1,-1,1/0,0,1", 2], ["D-1,1,-1/-1,0,0;F-1,1,-1/0,0,-1;F1,0,1/0,0,1;R-1,1,-1/0,1,0;R1,0,1/1,0,0", 2], ["D-1,1,-1/-1,0,0;F-1,1,-1/0,0,-1;F1,1,0/0,1,0;R-1,1,-1/0,1,0;R1,1,0/1,0,0", 2], ["D-1,1,-1/0,1,0;F-1,1,-1/-1,0,0;F1,1,0/0,1,0;R-1,1,-1/0,0,-1;R1,1,0/1,0,0", 2], ["D-1,1,-1/-1,0,0;F-1,1,-1/0,0,-1;F-1,1,0/0,1,0;R-1,1,-1/0,1,0;R-1,1,0/-1,0,0", 2], ["D-1,1,-1/0,1,0;F-1,1,-1/-1,0,0;F-1,1,0/0,1,0;R-1,1,-1/0,0,-1;R-1,1,0/-1,0,0", 2], ["D-1,1,-1/-1,0,0;F-1,1,-1/0,0,-1;F1,0,1/1,0,0;R-1,1,-1/0,1,0;R1,0,1/0,0,1", 2], ["D1,-1,1/0,-1,0;F-1,1,0/0,1,0;F1,-1,1/0,0,1;R-1,1,0/-1,0,0;R1,-1,1/1,0,0", 2], ["D-1,1,-1/0,0,-1;F-1,1,-1/0,1,0;F0,1,-1/0,1,0;R-1,1,-1/-1,0,0;R0,1,-1/0,0,-1", 2], ["D-1,1,-1/0,1,0;F-1,1,-1/-1,0,0;F1,0,1/1,0,0;R-1,1,-1/0,0,-1;R1,0,1/0,0,1", 2], ["D-1,1,-1/-1,0,0;F-1,1,-1/0,0,-1;F0,1,-1/0,1,0;R-1,1,-1/0,1,0;R0,1,-1/0,0,-1", 2], ["D-1,1,-1/0,0,-1;F-1,1,-1/0,1,0;F0,1,1/0,1,0;R-1,1,-1/-1,0,0;R0,1,1/0,0,1", 2], ["D-1,1,-1/0,0,-1;F-1,1,-1/0,1,0;F1,0,1/0,0,1;R-1,1,-1/-1,0,0;R1,0,1/1,0,0", 2], ["D1,-1,1/0,0,1;F-1,1,0/0,1,0;F1,-1,1/1,0,0;R-1,1,0/-1,0,0;R1,-1,1/0,-1,0", 2], ["D-1,1,-1/0,0,-1;F-1,1,-1/0,1,0;F1,1,0/0,1,0;R-1,1,-1/-1,0,0;R1,1,0/1,0,0", 2], ["D-1,1,-1/0,1,0;F-1,1,-1/-1,0,0;F0,1,1/0,1,0;R-1,1,-1/0,0,-1;R0,1,1/0,0,1", 2], ["D-1,1,-1/0,1,0;F-1,1,-1/-1,0,0;F0,1,1/0,0,1;R-1,1,-1/0,0,-1;R0,1,1/0,1,0", 2], ["D1,-1,1/0,-1,0;F-1,1,0/-1,0,0;F1,-1,1/0,0,1;R-1,1,0/0,1,0;R1,-1,1/1,0,0", 2], ["D-1,1,-1/0,0,-1;F-1,1,-1/0,1,0;F0,1,1/0,0,1;R-1,1,-1/-1,0,0;R0,1,1/0,1,0", 2], ["D-1,1,-1/0,0,-1;F-1,1,-1/0,1,0;F1,0,1/1,0,0;R-1,1,-1/-1,0,0;R1,0,1/0,0,1", 2], ["D1,-1,1/0,0,1;F-1,1,0/-1,0,0;F1,-1,1/1,0,0;R-1,1,0/0,1,0;R1,-1,1/0,-1,0", 2], ["D-1,1,-1/-1,0,0;F-1,1,-1/0,0,-1;F-1,1,0/-1,0,0;R-1,1,-1/0,1,0;R-1,1,0/0,1,0", 2], ["D-1,1,-1/0,0,-1;F-1,1,-1/0,1,0;F-1,1,0/-1,0,0;R-1,1,-1/-1,0,0;R-1,1,0/0,1,0", 2], ["D-1,1,-1/0,0,-1;F-1,1,-1/0,1,0;F0,1,-1/0,0,-1;R-1,1,-1/-1,0,0;R0,1,-1/0,1,0", 2], ["D-1,1,-1/0,1,0;F-1,1,-1/-1,0,0;F0,1,-1/0,0,-1;R-1,1,-1/0,0,-1;R0,1,-1/0,1,0", 2], ["D1,-1,1/1,0,0;F-1,1,0/-1,0,0;F1,-1,1/0,-1,0;R-1,1,0/0,1,0;R1,-1,1/0,0,1", 2], ["D-1,1,-1/-1,0,0;F-1,1,-1/0,0,-1;F1,1,0/1,0,0;R-1,1,-1/0,1,0;R1,1,0/0,1,0", 2], ["D-1,1,-1/0,1,0;F-1,1,-1/-1,0,0;F1,1,0/1,0,0;R-1,1,-1/0,0,-1;R1,1,0/0,1,0", 2], ["D-1,1,-1/-1,0,0;F-1,1,-1/0,0,-1;F0,1,1/0,0,1;R-1,1,-1/0,1,0;R0,1,1/0,1,0", 2], ["D-1,1,-1/0,1,0;F-1,1,-1/-1,0,0;F1,0,1/0,0,1;R-1,1,-1/0,0,-1;R1,0,1/1,0,0", 3], ["D-1,1,-1/0,1,0;F-1,1,-1/-1,0,0;F0,1,-1/0,1,0;R-1,1,-1/0,0,-1;R0,1,-1/0,0,-1", 3], ["D-1,1,-1/0,1,0;F-1,1,-1/-1,0,0;F-1,1,0/-1,0,0;R-1,1,-1/0,0,-1;R-1,1,0/0,1,0", 3], ["D1,-1,1/1,0,0;F1,-1,1/0,-1,0;F1,0,1/1,0,0;R1,-1,1/0,0,1;R1,0,1/0,0,1", 3], ["D1,-1,1/0,0,1;F1,-1,1/1,0,0;F1,0,1/1,0,0;R1,-1,1/0,-1,0;R1,0,1/0,0,1", 3], ["D1,-1,1/1,0,0;F1,-1,1/0,-1,0;F1,0,1/0,0,1;R1,-1,1/0,0,1;R1,0,1/1,0,0", 3], ["D1,-1,1/0,0,1;F1,-1,1/1,0,0;F1,0,1/0,0,1;R1,-1,1/0,-1,0;R1,0,1/1,0,0", 3], ["D1,-1,1/0,-1,0;F1,-1,1/0,0,1;F1,0,1/1,0,0;R1,-1,1/1,0,0;R1,0,1/0,0,1", 3]], "OLL": [["111111111000000000000", 0], ["001111001010000010101", 1], ["000110111000010111000", 1], ["010111011000001001001", 1], ["010111011100000100100", 1], ["000011010100101011010", 2], ["000011011000001011011", 2], ["101011111000000010010", 2], ["000110011100010110100", 2], ["010111010000100101001", 2], ["000010001010011011011", 2], ["000010001110010110110", 2], ["001110011000010010101", 2], ["001011110001000010110", 2], ["000011010001000110111", 2], ["001110110001010010100", 2], ["000011110000100110110", 2], ["000010000010110111011", 2], ["000110011000011011001", 2], ["000011011100000110110", 2], ["000111000011000110101", 2], ["101111101010000010000", 2], ["000111000010100111001", 2], ["001111100010100011000", 2], ["011010110000110001010", 2], ["000111101010000111000", 2], ["000111001010001011001", 2], ["000011010101001010110", 2], ["001110010001010011001", 2], ["010111010000101000101", 2], ["010111111000000101000", 2], ["011111110000100001000", 2], ["010111111000001000100", 2], ["000111100010100110100", 2], ["000011010000100111011", 2], ["000011111000000111010", 2], ["001011110000100011010", 2], ["000010101010010111010", 3], ["000111000010101010101", 3], ["000111001110000110100", 3], ["010011101010001000110", 3], ["000111000111000111000", 3], ["001111001110000011000", 3], ["001110110000110011000", 3], ["000111100011001011000", 3], ["000111101010001010100", 3], ["000011010101000111010", 3], ["000011110001001011010", 3], ["010011101010000101010", 3], ["001110010100110010100", 3], ["000010000010111010111", 3], ["000010101010011010110", 3], ["101010101010010010010", 3], ["001010100010110011010", 3], ["000110111000011010100", 3], ["000011010000101010111", 3], ["000011111000001010110", 3], ["001110011100010011000", 3]], "PLL": [["000111222333", 0], ["001230122313", 1], ["000121232313", 1], ["000121313232", 1], ["001230313122", 2], ["012103230321", 2], ["001212320133", 2], ["010102321233", 2], ["001210323132", 2], ["000112331223", 2], ["001232310123", 2], ["000122311233", 2], ["010231322103", 2], ["001210132323", 2], ["010233102321", 2], ["010101232323", 2], ["010232101323", 2], ["000123231312", 3], ["011233100322", 3], ["001233120312", 3], ["001213130322", 3], ["001223110332", 3]]};
const EASYD={};for(const m in EASY_PRE)EASYD[m]=new Map(EASY_PRE[m]);
function easyDepth(m){if(EASYD[m])return EASYD[m];const s0=solved();const d=new Map([[easyKey(s0,m),0]]);let fr=[s0];
  for(let lv=1;fr.length&&lv<8;lv++){const nx=[];for(const cur of fr)for(const A of EASY[m])for(const a of PRE){
      const P=normalize(apply(clone(cur),(a+' '+invert(A.alg)).trim()));const k=easyKey(P,m);if(!d.has(k)){d.set(k,lv);nx.push(P);}}fr=nx;}
  return EASYD[m]=d;}
const FACE_OF2=n=>n[0]>0?'R':n[0]<0?'L':n[1]>0?'U':n[1]<0?'D':n[2]>0?'F':'B';
const _epCache=new Map();
function easyPath(st,m){const key=m+'|'+st.map(q=>q.c).join('')+st.map(q=>q.p.join('')+q.n.join('')).join('');const hit=_epCache.get(key);if(hit)return hit;const v=_easyPath(st,m);_epCache.set(key,v);return v;}
function _easyPath(st,m){const d=easyDepth(m);let S=clone(st);const steps=[];let guard=0;
  while(d.get(easyKey(S,m))>0&&guard++<8){const cd=d.get(easyKey(S,m));let found=null;
    for(const a of PRE){for(const A of EASY[m]){const T2=apply(clone(S),(a+' '+A.alg).trim());if(d.get(easyKey(T2,m))===cd-1){found={pre:a,A,before:S,after:T2};break;}}if(found)break;}
    if(!found)break;steps.push(found);S=found.after;}
  let fin='';if(m==='PLL'){for(let k=0;k<4;k++){const t=clone(S);if(k)apply(t,PRE[k]);if(t.every(q=>q.c===FACE_OF2(q.n))){fin=PRE[k];break;}}}
  return {steps,fin,end:S};}
function easyTokens(p){return simplify(p.steps.map(x=>(x.pre+' '+x.A.alg).trim()).join(' ')+(p.fin?' '+p.fin:''));}
function easyHTML(st,m){const p=easyPath(st,m);if(!p.steps.length)return '';const fig=s=>m==='F2L'?isoView(s):topView(s,m==='OLL'?'OLL':'PLLC');
  let h=`<div class="easy"><div class="easy-h"><b>주요 공식으로 맞추기</b><span>${p.steps.length}번이면 끝나요</span></div><div class="easy-steps">`;
  p.steps.forEach((x,i)=>{h+=`<div class="es"><span class="es-fig">${fig(x.before)}</span><div class="es-t"><b>${i+1}. ${x.A.name}</b><div class="es-alg">${chipsHTML(x.A.alg,x.pre)}</div></div></div>`;});
  h+=`<div class="es done"><span class="es-fig">${fig(p.end)}</span><div class="es-t"><b>완성</b>${p.fin?`<div class="es-alg es-fin">${chipsHTML('',p.fin)}<span>돌려서 옆면을 맞춰요</span></div>`:''}</div></div></div>
    <button class="btn easybtn" id="easysim"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M6 4v12l10-6z" fill="currentColor"/></svg><span>주요 공식 시뮬레이션 재생</span></button></div>`;
  return h;}
/* ---------- 시뮬레이션: 공식의 동작을 하나씩 실제 큐브로 돌려 보여 준다 ----------
   공식 찾기에서는 위에 있는 큐브(Stage)를 돌린다. 시트는 아래로 비키고, 조작부(#simpanel)가 큐브 판 바로 아래에 붙어 자라난다.
   카메라는 동작마다 돌아가는 면이 보이는 각도로 먼저 옮긴 뒤 돌린다(simViewFor). 타이머 연습에서 연 시트는 타이머 무대를 건드리지 않게 시트 안 작은 큐브(SheetCube)와 시트 안 조작부(#simctl)를 쓴다.
   시뮬레이션을 시작하면 그 순간(같은 프레임)부터 평범한 색으로 칠한다(finderTint는 조각 자리로 칠해서 돌리면 맞지 않고, 회색 칸이 섞여 있다). 끝내면 공식 찾기 색의 처음 그림으로 돌아온다 */
const sim={on:false,toks:[],i:0,st:null,playing:false,busy:false,speed:1,cam:null};
let SheetCube=null;
const simCube=()=>view==='finder'?Stage:SheetCube;
const simLabel=()=>'시뮬레이션 재생';
const reduceM=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const simPanel=()=>view==='finder'; // 공식 찾기: 큐브 판 아래 조작부
function simSeq(){return parse(fullAlg(cur.a,r)).map(m=>fmt([m]));}
function simShow(){const c=simCube();if(!c||!sim.st)return;c.show(sim.st);} // 시뮬레이션 중에는 처음(0번째)부터 평범한 색. 상태와 색을 한 번에(같은 프레임에) 바꿔, 회색이나 다른 색 배치가 한 프레임도 보이지 않게
function simDur(tok){const {th}=moveInfo(tok);return (Math.abs(th)>2?480:440)/sim.speed;}
/* 지금 동작을 말로: 가이드의 손동작 문장(moveKo)을 쓰고, 가이드에 없는 기호(두 줄, 가운데 줄, 큐브 전체 z, 앞으로 눕히기 x)만 따로 둔다 */
const SIM_KO={r:['오른쪽의 두 줄을 함께 위로 올려요','오른쪽의 두 줄을 함께 아래로 내려요'],l:['왼쪽의 두 줄을 함께 아래로 내려요','왼쪽의 두 줄을 함께 위로 올려요'],
  u:['위쪽의 두 줄을 함께 왼쪽으로 돌려요','위쪽의 두 줄을 함께 오른쪽으로 돌려요'],d:['아래쪽의 두 줄을 함께 오른쪽으로 돌려요','아래쪽의 두 줄을 함께 왼쪽으로 돌려요'],
  f:['앞쪽의 두 줄을 함께 시계 방향으로 돌려요','앞쪽의 두 줄을 함께 시계 반대 방향으로 돌려요'],b:['뒤쪽의 두 줄을 함께 (뒤에서 봤을 때) 시계 방향으로 돌려요','뒤쪽의 두 줄을 함께 (뒤에서 봤을 때) 시계 반대 방향으로 돌려요'],
  M:['세로의 가운데 줄을 아래로 내려요','세로의 가운데 줄을 위로 올려요'],E:['가로의 가운데 줄을 오른쪽으로 돌려요','가로의 가운데 줄을 왼쪽으로 돌려요'],S:['앞뒤의 가운데 줄을 시계 방향으로 돌려요','앞뒤의 가운데 줄을 시계 반대 방향으로 돌려요'],
  x:['큐브를 통째로 뒤로 눕히면 앞면이 위로 가게 돼요','큐브를 통째로 앞으로 눕히면 윗면이 앞으로 가게 돼요'],z:['큐브를 통째로 시계 방향으로 돌리면 왼쪽 면이 위로 가게 돼요','큐브를 통째로 시계 반대 방향으로 돌리면 오른쪽 면이 위로 가게 돼요']};
const SIM_KO2={r:'오른쪽의 두 줄을 함께 두 번 돌려요',l:'왼쪽의 두 줄을 함께 두 번 돌려요',u:'위쪽의 두 줄을 함께 두 번 돌려요',d:'아래쪽의 두 줄을 함께 두 번 돌려요',f:'앞쪽의 두 줄을 함께 두 번 돌려요',b:'뒤쪽의 두 줄을 함께 두 번 돌려요',M:'세로의 가운데 줄을 두 번 돌려요',E:'가로의 가운데 줄을 두 번 돌려요',S:'앞뒤의 가운데 줄을 두 번 돌려요',z:'큐브를 통째로 반 바퀴 돌려서 잡아요'};
function simKo(t){const b=t[0];if(SIM_KO[b])return t.endsWith('2')?(SIM_KO2[b]||moveKo(t)):SIM_KO[b][t.endsWith("'")?1:0];return moveKo(t);}
/* 동작마다 카메라: 오른쪽 면, 윗면, 앞면, 아랫면과 큐브 전체(x, y, z)는 그 상황의 기본 각도. 왼쪽 면은 왼쪽에서 본 각도.
   뒷면은 뒤로 돌아가지 않고 앞면을 앞에 둔 채 카메라를 위로(아래에서 보는 상황이면 더 아래로) 올려, 뒷면 층이 윗면과 오른쪽 면에서 도는 것이 보이게.
   지금 머문 특별 각도에서도 돌아가는 면이 보이면 그 각도에 머문다(한 동작 걸러 왔다 갔다 하지 않게) */
const SIM_FN={R:[1,0,0],r:[1,0,0],U:[0,1,0],u:[0,1,0],D:[0,-1,0],d:[0,-1,0],F:[0,0,1],f:[0,0,1],L:[-1,0,0],l:[-1,0,0],B:[0,0,-1],b:[0,0,-1]};
function simViewFor(tok){const base=Stage.VIEWS[FVIEW[tab]],b=tok[0],low=base[0]>0;
  if('Ll'.includes(b))return low?[30,44]:[-22,44];
  if('Bb'.includes(b))return low?[Math.max(base[0],72),base[1]]:[Math.min(base[0],-60),base[1]];
  if('xyz'.includes(b))return base;
  const now=sim.cam||base;if(now===base)return base;const n=SIM_FN[b];
  return !n||Stage.faceVis(n,now[0],now[1])>.2?now:base;}
const camAt=v=>{const c=Stage._cam(),d=(a,b)=>Math.abs(((a-b)%360+540)%360-180);return d(c[0],v[0])<.5&&d(c[1],v[1])<.5;};
async function simAim(tok){if(!simPanel())return;const v=simViewFor(tok);sim.cam=v;if(!camAt(v))await Stage.view(v[0],v[1],reduceM()?0:400);}
function simUI(){const end=sim.i>=sim.toks.length;
  $('simcount').textContent=`${sim.i} / ${sim.toks.length}`;$('simdone').hidden=!end;
  $('sim-play').innerHTML=sim.playing?'<svg viewBox="0 0 20 20"><rect x="5" y="4" width="3.4" height="12" rx="1" fill="currentColor"/><rect x="11.6" y="4" width="3.4" height="12" rx="1" fill="currentColor"/></svg>':'<svg viewBox="0 0 20 20"><path d="M6.5 4v12l9.5-6z" fill="currentColor"/></svg>';
  $('sim-play').setAttribute('aria-label',sim.playing?'일시정지':'재생');
  $('sim-prev').disabled=sim.i===0;$('sim-first').disabled=sim.i===0;$('sim-next').disabled=end;
  $('sim-speed').textContent=sim.speed===1?'1×':sim.speed===2?'2×':'½×';
  const tks=$('sh-alg').querySelectorAll('.tk');tks.forEach((t,k)=>{t.classList.toggle('done',k<sim.i);t.classList.toggle('cur',k===sim.i&&!end);});
  if(sim.groups){let k=0;$('sh-alg').querySelectorAll('.sgrp').forEach((g,gi)=>{const n=g.querySelectorAll('.tk').length;g.classList.toggle('now',!end&&sim.i>=k&&sim.i<k+n);g.classList.toggle('past',!end&&sim.i>=k+n);k+=n;});}
  if(!simPanel())return;
  const chs=[...$('sm-chips').querySelectorAll('.ch')];chs.forEach((t,k)=>{t.classList.toggle('done',k<sim.i);t.classList.toggle('cur',k===sim.i&&!end);});
  const cc=chs[Math.min(sim.i,chs.length-1)],box=$('sm-chips');if(cc&&box.scrollWidth>box.clientWidth)box.scrollLeft=Math.max(0,cc.offsetLeft-box.offsetLeft-box.clientWidth/2+cc.offsetWidth/2);
  const say=end?'완성':simKo(sim.toks[sim.i]);if($('sm-say').textContent!==say)$('sm-say').textContent=say;
  if(sim.groups){let k=0,nm='';for(const g of sim.groups){const n=(g.pre?1:0)+g.toks.length;if(sim.i<k+n||(end&&g===sim.groups[sim.groups.length-1])){nm=g.name;break;}k+=n;}$('sm-cap').textContent=end?'':nm;}else $('sm-cap').textContent='';
  const pl=$('sm-play');pl.innerHTML=sim.playing?LI.pause:end?LI.again:LI.play;pl.setAttribute('aria-label',sim.playing?'멈춤':end?'다시':'재생');
  $('sm-first').disabled=sim.i===0;$('sm-prev').disabled=sim.i===0;$('sm-next').disabled=end;}
/* 멈춰 있을 때도 다음 동작의 면이 보이는 각도로 가 있는다. 사용자가 손가락으로 돌렸으면 다음 동작을 시작할 때까지 그 각도를 둔다 */
function simRest(){if(!sim.on||sim.playing||sim.busy||sim.closing||sim.dragged||sim.i>=sim.toks.length)return;simAim(sim.toks[sim.i]);}
document.addEventListener('pointerdown',e=>{if(sim.on&&e.target.closest&&e.target.closest('.stage'))sim.dragged=true;},true);
function simNext(after){if(sim.closing)return;if(sim.busy||sim.i>=sim.toks.length){after&&after();return;}const c=simCube();if(!c)return;sim.busy=true;sim.dragged=false;const tok=sim.toks[sim.i];
  simUI();simAim(tok).then(()=>{if(!sim.on||sim.closing){sim.busy=false;return;}
    c.turn(tok,simDur(tok),undefined,simPanel()?.09:0).then(ok=>{sim.busy=false;if(!ok||!sim.on||sim.closing)return;apply(sim.st,tok);sim.i++;simShow();simUI();after&&after();if(!sim.playing)simRest();});});}
function simPrev(){if(sim.closing||sim.busy||sim.i===0)return;const c=simCube();if(!c)return;sim.playing=false;sim.busy=true;sim.dragged=false;sim.i--;const tok=sim.toks[sim.i];apply(sim.st,invert(tok));simUI();
  simAim(tok).then(()=>{if(!sim.on||sim.closing){sim.busy=false;return;}c.turn(invert(tok),simDur(tok),undefined,simPanel()?.09:0).then(()=>{sim.busy=false;if(!sim.on||sim.closing)return;simShow();simUI();simRest();});});}
function simLoop(){if(!sim.playing||!sim.on)return;if(sim.i>=sim.toks.length){sim.playing=false;simUI();return;}
  simNext(()=>{if(sim.playing)setTimeout(simLoop,140/sim.speed);});}
/* 조작부를 큐브 판 바로 아래에 둔다. 화면 아래로 넘치면 잠근 페이지를 그만큼 위로 올린다(큐브 판 위쪽이 화면 안에 남는 만큼만) */
let simLockTop=null;
function simPlace(){const p=$('simpanel'),b=document.body;let R=Stage.el.getBoundingClientRect();const H=p.offsetHeight,over=R.bottom+H+12-window.innerHeight;
  if(over>0){if(simLockTop===null)simLockTop=b.style.top;const d=Math.min(over,Math.max(0,R.top-8));b.style.top=(parseFloat(b.style.top||'0')-d)+'px';R=Stage.el.getBoundingClientRect();}
  // 조작부는 큐브 판 아래 1px에 겹쳐 둔다(소수점 위치에서 두 면 사이에 머리카락 같은 줄이 보이지 않게)
  p.style.setProperty('--px',R.left+'px');p.style.setProperty('--py',(R.bottom-1)+'px');p.style.setProperty('--pw',R.width+'px');
  const sc=$('scrim');[['--hx',R.left],['--hy',R.top],['--hw',R.width],['--hh',R.height]].forEach(([k,v])=>sc.style.setProperty(k,v+'px'));
  const x1=R.left,y1=R.top,x2=R.right,y2=R.bottom;sc.style.setProperty('--sclip',`polygon(evenodd,0 0,100% 0,100% 100%,0 100%,0 0,${x1}px ${y1}px,${x2}px ${y1}px,${x2}px ${y2}px,${x1}px ${y2}px,${x1}px ${y1}px)`);}
let simFoldT=0;
function simPanelOpen(){const p=$('simpanel');clearTimeout(simFoldT);sim.speed=1;
  if(!$('sm-btns').innerHTML)$('sm-btns').innerHTML=`<button class="lic" id="sm-first" aria-label="처음">${LI.first}</button><button class="lic" id="sm-prev" aria-label="이전">${LI.prev}</button><button class="lpl" id="sm-play" aria-label="재생">${LI.play}</button><button class="lic" id="sm-next" aria-label="다음">${LI.next}</button>`;
  let gi=0;const starts=new Set();if(sim.groups)for(const g of sim.groups){starts.add(gi);gi+=(g.pre?1:0)+g.toks.length;}
  const pre=new Set();if(sim.groups){let k=0;for(const g of sim.groups){if(g.pre)pre.add(k);k+=(g.pre?1:0)+g.toks.length;}}
  $('sm-chips').innerHTML=sim.toks.map((t,k)=>`<i class="ch${k&&starts.has(k)?' gs':''}${pre.has(k)?' pre':''}">${t}</i>`).join('');$('sm-chips').scrollLeft=0;
  Stage.fit(0,1);$('sheetwrap').classList.add('simming');Stage.el.classList.add('simon');simUI();simPlace();p.classList.add('on');}
function simPanelClose(){const p=$('simpanel');if(!p.classList.contains('on')&&!$('sheetwrap').classList.contains('simming'))return;
  p.classList.remove('on');Stage.el.classList.remove('simon');if(simLockTop!==null){document.body.style.top=simLockTop;simLockTop=null;}
  clearTimeout(simFoldT);const back=()=>{$('sheetwrap').classList.remove('simming');if($('sheetwrap').classList.contains('open')&&view==='finder')sheetFit();};
  if(reduceM())back();else simFoldT=setTimeout(back,200);} // 조작부가 큐브 판으로 접혀 들어가는 것이 보이게 시트는 조금 늦게 돌아온다
function simOpen(seq,groups){sim.on=true;sim.closing=false;sim.groups=groups||null;sim.toks=groups?groups.flatMap(g=>(g.pre?[g.pre]:[]).concat(g.toks)):seq?parse(seq).map(m=>fmt([m])):simSeq();sim.i=0;sim.st=caseState(cur.a,r);sim.playing=false;sim.busy=false;
  $('sh-alg').innerHTML=groups?`<div class="sgroups">${groups.map(g=>`<div class="sgrp"><span class="sgl">${g.name}</span><span class="sgt">${g.pre?`<span class="tk pre">${g.pre}</span> `:''}${g.toks.map(t=>`<span class="tk">${t}</span>`).join(' ')}</span></div>`).join('')}</div>`:groupToks(sim.toks).map(g=>`<span class="grp">${g.map(t=>`<span class="tk">${t}</span>`).join(' ')}</span>`).join(' ');
  $('sh-alg').classList.toggle('grouped',!!groups);
  $('rotate').hidden=true;$('sh-rot').classList.add('off');
  $('simbtn').classList.add('on');$('simbtn').querySelector('span').textContent='시뮬레이션 종료';$('simbtn').querySelector('svg').innerHTML='<path d="M5.5 5.5l9 9M14.5 5.5l-9 9" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>';
  simShow();
  if(simPanel()){const base=Stage.VIEWS[FVIEW[tab]];sim.cam=base;Stage.view(base[0],base[1],reduceM()?0:400);simPanelOpen();} // 사용자가 돌려 둔 각도를 버리고 상황의 기본 각도로
  else{$('simctl').hidden=false;simUI();}
  sim.playing=true;simUI(); // 누르면 바로 재생되는 상태(일시정지 단추)로 보이고, 큐브는 시트가 올라오거나 카메라가 도착한 뒤 돌기 시작한다
  setTimeout(()=>{if(sim.on&&sim.i===0&&!sim.closing&&sim.playing&&!sim.busy)simLoop();},reduceM()?250:600);}
/* 끝내기: 돌린 만큼 빠르게 되감은 뒤 처음 모습(공식 찾기 색)으로. 공식 찾기에서는 조작부가 접히고 시트가 돌아온다 */
function simClose(){if(sim.closing)return;const c=simCube();
  if(sim.on&&!reduceM()&&cur&&c&&sim.i>0){sim.closing=true;sim.playing=false;const per=Math.max(50,Math.min(110,420/sim.i));
    (async()=>{while(sim.busy)await new Promise(z=>setTimeout(z,40));
      while(sim.closing&&sim.i>0){sim.i--;const tok=sim.toks[sim.i];apply(sim.st,invert(tok));simUI();if(!await c.turn(invert(tok),per))break;}
      if(!sim.closing)return;sim.closing=false;simCloseNow();})();return;}
  simCloseNow();}
function simReset(){sim.groups=null;sim.dragged=false;$('sh-alg').classList.remove('grouped');sim.on=false;sim.playing=false;sim.busy=false;sim.closing=false;sim.cam=null;$('simctl').hidden=true;$('rotate').hidden=tab==='Cross';$('sh-rot').classList.remove('off');
  $('simbtn').classList.remove('on');$('simbtn').querySelector('span').textContent=simLabel();$('simbtn').querySelector('svg').innerHTML='<path d="M6 4v12l10-6z" fill="currentColor"/>';simPanelClose();}
function simCloseNow(){simReset();if(cur)renderSheet();}

$('sh-alts').addEventListener('click',e=>{const b=e.target.closest('button');if(!b||!cur)return;
  if(b.dataset.altsim){const a=b.dataset.altsim;if(sim.on||sim.closing)simReset();const st=caseState(cur.a,r);
    // 다른 공식은 같은 상황을 풀지만 시작 방향이 다를 수 있어, 지금 그림 상태에서 맞는 윗면 돌리기를 찾아 붙인다
    let seq=a;for(const pre of ['',"U","U2","U'"]){const t=apply(clone(st),(pre+' '+a).trim());const F=n=>n[0]>0?'R':n[0]<0?'L':n[1]>0?'U':n[1]<0?'D':n[2]>0?'F':'B';
      const ok=tab==='OLL'?t.every(q=>q.p[1]===1&&q.n[1]===1?q.c==='U':q.p[1]===1||q.c===F(q.n)):[0,1,2,3].some(k=>{const u=k?apply(clone(t),'U '.repeat(k)):t;return u.every(q=>q.c===F(q.n));});
      if(ok){seq=simplify((pre+' '+a).trim());break;}}
    simOpen(seq);document.querySelector('#sheetwrap .sheet').scrollTo({top:0,behavior:smoothB()});return;}
  if(b.dataset.altuse){const a=b.dataset.altuse;const i=cur.alts.indexOf(a);cur.a=a;_candBase.delete(tab+'|'+cur.n);
    try{const pref=JSON.parse(localStorage.getItem('cube-algpref')||'{}');pref[tab+cur.n]=i;localStorage.setItem('cube-algpref',JSON.stringify(pref));}catch(err){}
    if(sim.on||sim.closing)simReset();
    const row=b.closest('.altrow');if(row)row.classList.add('picked');
    const sheet=document.querySelector('#sheetwrap .sheet');
    setTimeout(()=>{r=mode==='all'?0:turns(cur);renderSheet();render();
      const al=$('sh-alg');al.classList.remove('swapin');void al.offsetWidth;al.classList.add('swapin');
      sheet.scrollTo({top:0,behavior:smoothB()});
      toast('공식을 바꿨어요. 다음부터 이 공식으로 보여 줘요.');},220);}});
$('simbtn').onclick=()=>{sim.on?simClose():simOpen();};
$('sh-easy').addEventListener('click',e=>{if(!e.target.closest('#easysim'))return;const p=easyPath(caseState(cur.a,r),tab);if(sim.on||sim.closing)simReset();
  // 단계마다 따로 묶어 보여 준다. 단계 사이의 동작은 합치지 않는다
  const groups=p.steps.map((x,i)=>({name:`${i+1}. ${x.A.name}`,pre:x.pre,toks:parse(x.A.alg).map(m=>fmt([m]))}));if(p.fin)groups.push({name:'마무리',pre:p.fin,toks:[]});
  simOpen(null,groups);document.querySelector('#sheetwrap .sheet').scrollTo({top:0,behavior:smoothB()});});
$('sim-play').onclick=()=>{if(sim.closing)return;if(sim.i>=sim.toks.length&&!sim.busy){sim.st=caseState(cur.a,r);sim.i=0;simShow();}sim.playing=!sim.playing;simUI();if(sim.playing)simLoop();else simRest();};
$('sim-next').onclick=()=>{sim.playing=false;simNext();};
$('sim-prev').onclick=simPrev;
$('sim-first').onclick=()=>{if(sim.busy||sim.closing)return;sim.playing=false;sim.dragged=false;sim.st=caseState(cur.a,r);sim.i=0;simShow();simUI();simRest();};
$('sim-speed').onclick=()=>{sim.speed=sim.speed===1?2:sim.speed===2?.5:1;simUI();};
$('sm-btns').addEventListener('click',e=>{const b=e.target.closest('button');if(!b||!sim.on)return;({'sm-first':$('sim-first'),'sm-prev':$('sim-prev'),'sm-play':$('sim-play'),'sm-next':$('sim-next')})[b.id]?.onclick();});
$('sm-end').onclick=()=>{if(sim.on)simClose();};

/* ---------- 기호 설명: 큐브를 직접 돌려 보여 준다 ---------- */
function rotA(v,axis,th){const c=Math.cos(th),sn=Math.sin(th);let [x,y,z]=v;
  if(axis===0)return [x,y*c-z*sn,y*sn+z*c];if(axis===1)return [x*c+z*sn,y,-x*sn+z*c];return [x*c-y*sn,x*sn+y*c,z];}
function moveInfo(tok){const [[b,n]]=parse(tok);const [axis,test,dir]=MOVES[b];const q=n===3?-1:n;return {axis,test,th:dir*q*Math.PI/2};}
const HELP=[
  ['한 면 돌리기','시계 방향은 그 면을 마주 봤을 때 기준이에요.',[['R','오른쪽 면'],['L','왼쪽 면'],['U','윗면'],['D','아랫면'],['F','앞면'],['B','뒷면']]],
  ['기호 뒤에 붙는 표시','기호 뒤에 \'가 붙으면 반대 방향으로, 2가 붙으면 180° 돌려요. 2는 방향과 상관없어요.',[["R","시계 방향"],["R'","반대 방향"],["R2","180°"]]],
  ['두 줄 함께 돌리기','소문자는 그 면과 바로 옆 가운데 줄을 함께 돌려요.',[['r','오른쪽 두 줄'],['l','왼쪽 두 줄'],['f','앞쪽 두 줄']]],
  ['가운데 줄만 돌리기','',[['M','세로 가운데 줄'],['E','가로 가운데 줄'],['S','앞뒤 가운데 줄']]],
  ['큐브 전체 돌려서 잡기','큐브 전체의 방향만 바꾸고, 조각의 배치는 그대로 둬요.',[['x','R 방향으로'],['y','U 방향으로'],['z','F 방향으로']]]];
/* 기호 설명 시연 큐브: 위에 있는 큐브와 같은 모습의 작은 큐브 하나를 시트 위쪽에 붙여 두고, 기호를 누르면 그 동작을 돌렸다가 되돌린다.
   돌리는 층만 제 색으로, 나머지는 회색으로 칠한다. 왼쪽 면 동작은 왼쪽에서 본 각도로, 뒷면 동작은 앞면을 앞에 둔 채 카메라를 위로 올려
   뒷면 층이 윗면 맨 뒷줄과 오른쪽 면에서 도는 것이 보이게 한다(뒤로 돌아가 보면 앞면 동작과 똑같아 보인다). 아랫면은 기본 각도에서 아래층 옆면이 도는 것으로 보인다 */
let HelpCube=null,helpTok=0;
const HVIEW={L:[-20,40],l:[-20,40],B:[-60,-38]};
function buildHelp(){let h=`<div class="hdemo"><div id="hdcube"></div><p class="hdcap" id="hdcap" aria-live="polite">기호를 누르면 큐브가 그 방향으로 돌아요</p></div>`;
  h+=`<div class="hlist"><div><span class="lic"><svg viewBox="0 0 28 20" aria-hidden="true"><text x="14" y="15" text-anchor="middle" font-size="13" font-weight="500" font-family="IBM Plex Mono,monospace" fill="var(--ink)">R U</text></svg></span><b>읽는 순서</b><span>왼쪽부터 하나씩 돌려요</span></div></div>`;
  for(const [t,d,items] of HELP){h+=`<div class="hsec"><h4>${t}</h4>${d?`<p>${d}</p>`:''}<div class="mvgrid">${items.map(([k,l])=>`<button class="mv" data-mv="${k}" data-l="${l}" aria-pressed="false" aria-label="${k} 돌려 보기, ${l}"><b>${k}</b><span>${l}</span></button>`).join('')}</div></div>`;}
  $('help-body').innerHTML=h;nobr($('help-body'));HelpCube=makeStage({cls:'mstage'});HelpCube.drag(true);HelpCube.mount($('hdcube'));HelpCube.view(...Stage.VIEWS.RU,0);}
document.addEventListener('click',e=>{const b=e.target.closest('.mv');if(!b||!HelpCube)return;const tok=b.dataset.mv,my=++helpTok,C=HelpCube,rd=reduceM();
  document.querySelectorAll('.mv[aria-pressed="true"]').forEach(x=>x.setAttribute('aria-pressed','false'));b.setAttribute('aria-pressed','true');
  $('hdcap').innerHTML=`<b class="mono">${tok}</b><span>${b.dataset.l}</span>`;
  const {test,th}=moveInfo(tok);C.show(solved(),(p,n,c)=>test(p)?COL[c]:'var(--f2l-u)');const v=HVIEW[tok[0]]||Stage.VIEWS.RU;
  const D=Math.abs(th)>2?480:460,live=()=>my===helpTok&&$('helpwrap').classList.contains('open');
  (async()=>{await C.view(v[0],v[1],rd?0:320);if(!live())return;if(!await C.turn(tok,D)||!live())return;await new Promise(z=>setTimeout(z,700));if(!live())return;
    await C.turn(invert(tok),D);if(live())b.setAttribute('aria-pressed','false');})();});
function openHelp(){keepOpener('help');const first=!$('help-body').innerHTML;if(first)buildHelp();sheetTop('helpwrap');lockPage();$('helpwrap').classList.add('open');$('help-close').focus({preventScroll:true,focusVisible:false});}
function closeHelp(){if(!$('helpwrap').classList.contains('open'))return;$('helpwrap').classList.remove('open');unlockPage();giveBack('help');}
$('openhelp').onclick=openHelp;$('sh-help').onclick=openHelp;$('help-close').onclick=closeHelp;$('help-scrim').onclick=closeHelp;
document.addEventListener('keydown',e=>{if(e.key!=='Escape')return;const o=id=>$(id).classList.contains('open'); // 열린 시트 하나만 닫는다(위에 겹친 것부터)
  if(o('helpwrap'))closeHelp();else if(o('spwrap'))closeSplitPick();else if(o('thelpwrap'))closeTHelp();else if(o('histwrap'))closeHist();else if(o('sheetwrap'))closeSheet();});
dragToClose(document.querySelector('#sheetwrap .sheet'),$('scrim'),()=>closeSheet());
dragToClose($('help-sheet'),$('help-scrim'),()=>closeHelp());

render(true);

/* 다른 모듈과 확인 스크립트(test-hooks.js)가 이 상태를 바꿀 때 쓴다 */
function setTab(v){tab=v;}
function setMode(v){mode=v;}
function setR(v){r=v;}
function setFLast(v){fLast=v;}
function setAboutAnim(v){aboutAnim=v;}
function setAllMode(v){allMode=v;}
function setShowAbout(v){showAbout=v;}
function setShowNote(v){showNote=v;}

export { EXPLAIN_TX, FVIEW, HelpCube, SIM_FN, SheetCube, aboutAnim, algHTML, allMode, ans, candBase, closeHelp, closeSheet, current, easyPath, easyTokens, f2lList, fLast, fReset, fSeq, finderPreview, finderTint, fullAlg, mode, moveInfo, nameOf, nobr, openHelp, openSheet, r, reduceM, render, renderSheet, rotA, setAboutAnim, setAllMode, setFLast, setMode, setR, setShowAbout, setShowNote, setTab, showAbout, showNote, sim, simClose, simDur, simKo, simNext, simOpen, simReset, simRest, stripOf, tab, turns };
