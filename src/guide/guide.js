import { Stage } from '../cube/stage.js';
import { FACES, apply, clone, invert, lookup, solved } from '../cube/engine.js';
import { COL, crossProj, topView } from '../cube/draw.js';
import { $, scrollT } from '../sheets.js';
import { SIM_FN, moveInfo, nobr, reduceM, rotA } from '../finder/finder.js';
import { view } from '../main.js';

/* ---------- 가이드 (초보자 가이드) ----------
   해법은 docs/beginner-method.md, 말은 CONTEXT.md를 따른다. 각 경우의 시작 상태는 '맞춰진 큐브에 그 동작을 거꾸로 한 상태'로 만든다 */
const LA={4:"F U R U' R' F'",5:"R' U' R U' R' U2 R",'5c':"L U L' U L U2 L'",6:"R' F' L' F R F' L F",7:"R2 U2 R D R' U2 R D' R"};
const R1='노란색 엣지를 윗면으로',R5='노란색 엣지 자리 바꾸기',R6='노란색 코너를 윗면으로',R7='노란색 코너 자리 바꾸기',MORE=n=>'한 번 더, '+n;
const LEARN=[
 {name:'흰 십자가 만들기',goalSide:'R',flow:['가까이 가져오기','센터와 맞추기','돌려서 넣기'],
  cases:[{l:'흰색이 윗면에 있어요',side:'RU',g:[['센터와 맞추기','U'],['돌려서 넣기','F2']]},
   {l:'흰색이 앞면에 있어요',side:'R',g:[['오른쪽으로 옮기기',"U'"],['2층으로 내리기',"R'"],['돌려서 넣기','F'],['되돌리기','R']]},
   {l:'2층이나 1층에 끼어 있어요',side:'R',g:[['가까이 가져오기',"R U R'"],['돌려서 넣기','F2']]}]},
 {name:'1층 코너 넣기',goalSide:'R',flow:['코너 가져오기','흰색이 놓인 면 확인','넣고 되돌리기'],
  cases:[{l:'흰색이 오른쪽 면에 있어요',side:'R',g:[['넣고','F'],['치워 두고',"R'"],['되돌리기',"F' R"]]},
   {l:'흰색이 왼쪽 면에 있어요',side:'L',d:'오른쪽 면에 있을 때와 좌우만 바꿔서 해요.',g:[['넣고',"F'"],['치워 두고','L'],['되돌리기',"F L'"]]},
   {l:'흰색이 윗면에 있어요',side:'RU',d:'먼저 흰색이 오른쪽 면에 놓이도록 옮긴 다음, 오른쪽 면에 있을 때처럼 넣어요.',g:[['코너 비켜 두고',"U'"],['앞면 돌려 두고',"F'"],['코너 싣고','U2'],['앞면 되돌리기','F'],['넣고','F'],['치워 두고',"R'"],['되돌리기',"F' R"]]}]},
 {name:'2층 엣지 넣기',goalSide:'RU',flow:['엣지 찾기','센터와 맞추기','넣을 쪽 확인'],
  cases:[{l:'오른쪽 아래로 넣어요',side:'RU',d:'엣지의 윗면 색이 오른쪽 센터 색과 같을 때예요.',g:[['엣지 비켜 두고','U'],['코너 꺼내고','R'],['엣지와 붙이고',"U' R'"],['넣고','F'],['치워 두고',"R'"],['되돌리기',"F' R"]]},
   {l:'왼쪽 아래로 넣어요',side:'L',d:'엣지의 윗면 색이 왼쪽 센터 색과 같을 때예요.',g:[['엣지 비켜 두고',"U'"],['코너 꺼내고',"L'"],['엣지와 붙이고','U L'],['넣고',"F'"],['치워 두고','L'],['되돌리기',"F L'"]]},
   {l:'2층에 색이 거꾸로 끼어 있어요',side:'RU',d:'3층의 아무 엣지를 그 자리에 넣어, 끼어 있던 엣지를 3층으로 꺼내요.',g:[['꺼내기',"R U' R' F R' F' R"],['센터와 맞추기','U2'],['오른쪽 아래로 넣기',"U R U' R' F R' F' R"]]}]},
 {name:'노란 십자가 만들기',goalSide:'RU',top:'OLL',flow:['모양 확인','그림처럼 잡기','엣지를 윗면으로'],
  cases:[{l:'윗면이 ㄱ자 모양이에요',g:[[R1,LA[4]]]},{l:'윗면이 일자 모양이에요',g:[[R1,LA[4]],[MORE(R1),LA[4]]]},
   {l:'윗면이 점 모양이에요',g:[[R1,LA[4]],[MORE(R1),LA[4]],['윗면 돌리기','U2'],[MORE(R1),LA[4]]]}]},
 {name:'3층 엣지 자리 맞추기',goalSide:'RU',top:'PLLC',flow:['맞는 엣지 찾기','뒤에 두기','엣지 자리 바꾸기'],
  cases:[{l:'1개 맞아요, 시계 방향',cam:'BK',d:'맞는 엣지를 뒤에 두고, 나머지 셋이 위에서 봤을 때 시계 방향으로 자리를 바꿔야 할 때예요.',g:[[R5,LA[5]]]},
   {l:'1개 맞아요, 시계 반대 방향',cam:'BK',d:'맞는 엣지를 뒤에 두고, 나머지 셋이 시계 반대 방향으로 가야 할 때예요.',g:[[R5,LA['5c']]]},
   {l:'이웃한 2개가 맞아요',d:'윗면을 한 번 돌리면 맞는 엣지가 하나만 남아요.',g:[['윗면 돌리기',"U'"],[R5,LA[5]]]},
   {l:'마주 보는 2개가 맞아요',d:'한 번 하고 윗면을 돌리면 맞는 엣지가 하나만 남아요.',g:[[R5,LA[5]],['윗면 돌리기','U'],[MORE(R5),LA[5]]]}]},
 {name:'노란 윗면 완성하기',goalSide:'RU',top:'OLL',flow:['모양 확인','그림처럼 잡기','코너를 윗면으로'],
  cases:[{l:'대각선으로 두 개',g:[[R6,LA[6]]]},{l:'나란히 두 개, 앞면과 뒷면에 하나씩',g:[[R6,LA[6]],[MORE(R6),LA[6]]]},{l:'나란히 두 개, 앞면에 둘',g:[['돌려서 잡기','y'],[R6,LA[6]],['돌려서 잡기','y'],[MORE(R6),LA[6]]]},
   {l:'하나만 위, 앞면 오른쪽 끝이 노란색',g:[['돌려서 잡기','y2'],[R6,LA[6]],['돌려서 잡기',"y'"],[MORE(R6),LA[6]]]},{l:'하나만 위, 앞면 왼쪽 끝이 노란색',g:[[R6,LA[6]],['돌려서 잡기','y2'],[MORE(R6),LA[6]]]},
   {l:'위를 보는 게 없어요, 앞면과 뒷면에 둘씩',g:[[R6,LA[6]],[MORE(R6),LA[6]],['돌려서 잡기',"y'"],[MORE(R6),LA[6]]]},{l:'위를 보는 게 없어요, 양옆에 하나씩',g:[[R6,LA[6]],['돌려서 잡기','y2'],[MORE(R6),LA[6]],[MORE(R6),LA[6]]]}]},
 {name:'3층 코너 자리 맞추기',goalSide:'RU',top:'PLLC',flow:['맞는 코너 찾기','앞면의 왼쪽에 두기','자리 바꾸기'],
  cases:[{l:'맞는 코너가 1개 있어요',cam:'LU',d:'맞는 코너를 앞면의 왼쪽에 두고 한 번 해요. 그래도 안 맞으면 한 번 더 해요.',g:[['눕혀서 잡기',"x'"],[R7,LA[7]],['세워서 잡기','x']]},
   {l:'맞는 코너가 없어요',cam:'LU',d:'아무 방향으로 한 번 하면 맞는 코너가 하나 생겨요.',g:[['눕혀서 잡기',"x'"],[R7,LA[7]],['세워서 잡기','x'],['돌려서 잡기','y'],['눕혀서 잡기',"x'"],[MORE(R7),LA[7]],['세워서 잡기','x']]}]}];
const KO_FACE={R:'오른쪽 면',L:'왼쪽 면',U:'윗면',D:'아랫면',F:'앞면',B:'뒷면'};
const KO_MOVE={R:['오른쪽 면을 위로 올려요','오른쪽 면을 아래로 내려요'],L:['왼쪽 면을 아래로 내려요','왼쪽 면을 위로 올려요'],U:['윗면을 왼쪽으로 돌려요','윗면을 오른쪽으로 돌려요'],D:['아랫면을 오른쪽으로 돌려요','아랫면을 왼쪽으로 돌려요'],
  F:['앞면을 시계 방향으로 돌려요','앞면을 시계 반대 방향으로 돌려요'],B:['뒷면을 (뒤에서 봤을 때) 시계 방향으로 돌려요','뒷면을 (뒤에서 봤을 때) 시계 반대 방향으로 돌려요'],
  y:['큐브를 통째로 왼쪽으로 돌려서 잡아요. 오른쪽 면이 앞으로 와요','큐브를 통째로 오른쪽으로 돌려서 잡아요. 왼쪽 면이 앞으로 와요'],
  x:['큐브를 다시 세워서 잡아요','큐브를 나 쪽으로 눕혀서 잡아요. 윗면이 나를 봐요']};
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
/* 원리 장면: 단계마다 '왜'를 무대 모션과 한 문장으로. full = 그 장면이 속한 상황의 전체 동작, pre = 이미 한 부분, m = 이 장면에서 돌리는 부분.
   t: **구절**은 굵은 글자와 하늘색 형광펜(주의 장면은 굵은 분홍 글자), \n은 줄바꿈, |는 구절 나눔. mp: 구절마다 돌리는 동작(구절이 나타나고, 그 동작만 돌고, 형광펜이 칠해진 뒤 다음 구절로).
   plain: 회색 없이 모든 색. focus: center/edge/corner 그 조각만 또렷하게(하나는 살짝 들어 올림).
   bad(주의 장면): c = 잘못 놓이는 조각의 색, f = 분홍 테두리가 깜빡이는 색 면, w = 그대로 했을 때의 잘못된 동작(돌려 보이고 0.8초 뒤 되감음), k와 f만 있으면 그 색 면이 위를 보지 않는 k칸 조각들, x:false면 × 없이 테두리만 */
const F2="U R U' R' F R' F' R",F7S="x' R2 U2 R D R' U2 R D' R' R2 x",C2U="U' F' U2 F F R' F' R"; // F7S: F7과 같은 동작. 장면에서는 마지막 R을 R' R2로 나눠, 넣은 동작 되돌리기(R D' R')와 처음 두 번 돌린 것 되돌리기(R2)를 구절마다 맞춘다
const SC={
 1:[{full:'',m:'',t:'면 한가운데에 있는 조각은 **센터**예요.\n센터는 움직이지 않아, 그 면의 색을 결정해요.',side:'RU',plain:true,focus:'center'},
    {full:'',m:'',t:'두 가지 색이 붙은 조각은 **엣지**예요.\n센터와 센터 사이에 있어요.',side:'RU',plain:true,focus:'edge'},
    {full:'',m:'',t:'세 가지 색이 붙은 조각은 **코너**예요.\n큐브의 여덟 모서리에 있어요.',side:'RU',plain:true,focus:'corner'},
    {full:'',m:'',t:'큐브는 아래부터 **1층, 2층, 3층**이에요.',side:'RU',plain:true,focus:'layers'},
    {full:'U U U F2',m:'U',t:'면을 돌리면 엣지는\n**다른 엣지의 자리로** 옮겨 가요.',side:'RU'},
    {full:'U U U F2',pre:'U',m:'U',t:'맞춰야 할 엣지를 찾았다면,\n먼저 **들어갈 곳의 가까이로** 가져와요.',side:'RU',slot:'0,-1,1'},
    {full:'U U U F2',pre:'U U',m:'U F2',mp:['U','F2'],t:'흰색과 초록색에 해당하는 엣지는\n**초록색 센터와 색을 맞추고**| 내려요.',side:'RU'},
    {full:"U' R' F R",m:'',t:'**흰색이 옆면에 놓인** 엣지는\n그대로 내려도 흰색이 옆면에 남아요.',warn:true,side:'FD',bad:{c:'DF',f:'D',w:['F2']}},
    {full:"U' R' F R",m:"U' R' F R",mp:["U'","R'",'F','R'],t:'그래서 오른쪽으로 옮겨| **2층으로 내리고,**| **돌려서 넣고,**| **되돌려요.**',side:'R'}],
 2:[{full:"F R' F' R",m:'F',t:'코너의 흰색이 오른쪽 면에 놓였을 때\n앞면을 돌리면 **코너가 들어갈 곳으로 내려가요.**',side:'R',only:'DFR'},
    {full:"F R' F' R",pre:'F',m:'',t:'그런데 앞면을 돌리면 **십자가의 흰색 엣지도 밀려나요.**',warn:true,side:'LD',only:'DFR',bad:{c:'DF',f:'D',w:['F'],back:true}},
    {full:"F R' F' R",pre:'F',m:"R' F' R",mp:["R'","F'",'R'],t:'앞면을 그냥 되돌리면 코너도 함께 나와요.\n그래서 **오른쪽 면을 돌려 코너를 치워 두고,**| **엣지를 되돌린 다음,**| **코너도 되돌려요.**',side:'R',only:'DFR'},
    {full:C2U,m:'',t:'흰색이 윗면에 놓이면,\n어느 쪽으로 내려도\n**아랫면으로 가지 않아요.**',warn:true,side:'RU',bad:{c:'DFR',f:'D',w:["R'",'F'],cam:'FD'}},
    {full:C2U,m:'',demo:'U',t:'윗면만 돌려서는 **흰색이 계속 윗면에 남아요.**',side:'RU'},
    {full:C2U,m:"U' F' U2 F",mp:["U' F'",'U2','F'],t:'그래서 코너를 비켜 두고 앞면을 돌린 다음,| **코너를 앞면에 싣고**| 되돌리면 **흰색이 오른쪽 면에 놓여요.**',side:'RU',endSide:'RR'}],
 3:[{full:F2,m:'',t:'2층 자리로는\n**엣지만 따로 내려보낼 길이 없어요.**',side:'RU',cue:{k:2,c:'U',not:true}},
    {full:F2,m:"U R U' R'",mp:['U','R',"U' R'"],t:'그래서 엣지를 잠깐 비켜 두고,| **이미 넣은 코너를 꺼내**| 엣지와 **붙여 둬요.**',side:'RU'},
    {full:F2,pre:"U R U' R'",m:"F R' F' R",t:'2단계와 같은 동작으로 **엣지도 따라 들어가요.**',side:'RU'}],
 4:[{full:LA[4]+' '+LA[4],m:LA[4],t:'윗면이 점, 일자, ㄱ자 모양이면\n**같은 동작으로 한 단계씩** 십자가에 가까워져요.',side:'TOP'},
    {full:LA[4],m:'',t:'노란색 엣지 **하나만**\n노란색이 윗면에 놓이도록 할 수는 없어요.',warn:true,side:'TOP',bad:{k:2,f:'U',x:false}},
    {full:LA[4],m:"F U R U' R'",mp:['F',"U R U' R'"],t:'앞면을 돌려 **앞쪽 엣지를 2층으로 내리고,**| 그사이 오른쪽 엣지와 바꿔 넣으면\n**먼저 내린 엣지는 노란색이 위로 올라와요.**',side:'RU'},
    {full:LA[4],pre:"F U R U' R'",m:"F'",t:'앞면을 되돌리면 **바꿔 넣은 엣지도\n노란색이 위로 올라와요.**',side:'TOP'},
    {full:LA[4],m:'',t:'ㄱ자를 뒤쪽과 왼쪽에 두는 건,\n**노란색이 올라오는 두 엣지가\n앞쪽과 오른쪽이라서**예요.',side:'TOP',cue:{k:2,c:'U'}}],
 5:[{full:LA[5],m:'',t:'옆 색이 센터 색과 같은 엣지가 **맞는 엣지**예요.',side:'BK',focus:'okEdge'},
    {full:LA[5],m:"R'",t:'오른쪽 면을 내리면\n노란색 엣지 하나가 **2층으로 잠깐 내려가요.**',side:'RU'},
    {full:LA[5],pre:"R'",m:"U' R U' R'",mp:["U'","R U' R'"],t:'내려가 있는 동안 **윗면을 돌려 두면,**|\n올렸다 다시 내리면\n**다른 노란색 엣지가 내려가요.**',side:'RU'},
    {full:LA[5],pre:"R' U' R U' R'",m:'U2 R',t:'그래서 **노란색 엣지 셋만** 서로 자리를 바꿔요.\n뒤쪽 엣지는 그대로예요.',side:'TOP',arrows:'e'}],
 6:[{full:LA[6],m:"R'",t:'오른쪽 면을 내려 **앞면의 오른쪽 코너를\n아래로 치워 두면,**\n그 자리에 다른 코너를 넣을 수 있어요.',side:'RU'},
    {full:LA[6],pre:"R'",m:"F' L' F R F' L F",mp:["F' L' F",'R',"F' L F"],t:'**다른 코너를 그 자리에 넣고,**|\n치워 둔 코너를 되돌린 다음,|\n**앞면과 왼쪽 면도 되돌려 두 층을 맞춰요.**',side:'RU'},
    {full:LA[6],m:LA[6],t:'되돌아올 때 **옆을 보던 코너 두 개의\n노란색이 윗면으로 올라와요.**\n뒷면의 왼쪽 코너만 그대로예요.',side:'LB',endSide:'TOP'}],
 7:[{full:F7S,m:'',t:'두 옆 색이 이웃한 센터 색과 같은 코너가\n**맞는 코너**예요.',side:'L',focus:'okCorner'},
    {full:F7S,m:"x' R2",mp:["x'",'R2'],t:'큐브를 눕혀서 잡고\n|오른쪽 면을 두 번 돌리면,\n**바꿀 코너 하나가 1층으로 내려가요.**',side:'RU'},
    {full:F7S,pre:"x' R2",m:"U2 R D R'",mp:['U2',"R D R'"],t:'윗면을 두 번 돌려 **코너 하나를 치워 두고,**|\n그 자리에 **아래 코너를 넣어요.**',side:'RU'},
    {full:F7S,pre:"x' R2 U2 R D R'",m:"U2 R D' R'",mp:['U2',"R D' R'"],t:'윗면을 되돌린 다음| **넣은 동작도 되돌리면,**\n치워 둔 사이 바뀐 코너 셋만 자리를 바꿔요.',side:'RU'},
    {full:F7S,pre:"x' R2 U2 R D R' U2 R D' R'",m:'R2 x',mp:['R2','x'],t:'오른쪽 면을 다시 두 번 돌리고|\n세워서 잡으면\n**노란색 코너 셋만** 자리를 바꿔요.',side:'RU',arrows:'c'}]};
const SC_PREV={3:[2,'2단계에서 코너를 넣던 동작이에요',2]}; // [단계, 문장, 보여 줄 장면]: 같은 동작이라고 말하는 장면에
const KEY_LINE='움직인 건 꼭 되돌려요. 되돌리기 전에 하나만 바꿔 두면, 바꾼 곳만 달라져요.',KEY_AFTER=4;
const tk=a=>a.split(' ').filter(Boolean);
function scStart(s){return apply(apply(solved(),invert(s.full)),s.pre||'');}
function restOf(s){return tk(s.full).slice(tk(s.pre||'').length+tk(s.m).length).join(' ');}
function scPhrases(s){return s.t.split('|');}
/* 문장 그리기: **구절** = 굵은 글자 + 하늘색 형광펜(주의 장면은 굵은 분홍 글자), \n = 줄바꿈, | = 구절 나눔(구절마다 동작이 있으면 차례가 오기 전까지 옅게) */
function scText(s){const ps=scPhrases(s),seq=!!(s.mp&&ps.length>1);
  return ps.map((p,i)=>`<span class="lph" data-i="${i}">${(seq&&!p.includes('**')?'<mark class="hl hs">'+p+'</mark>':p).replace(/\*\*([\s\S]+?)\*\*/g,s.warn?'<b class="wk">$1</b>':'<mark class="hl"><b>$1</b></mark>').replace(/\n/g,'<br>')}</span>`).join('');}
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
function scOk(k,st){const at=lookup(st);return p=>{const nz=[0,1,2].filter(i=>p[i]);if(nz.length===1)return 'v';if(nz.length!==k||p[1]!==1)return false;return nz.every(i=>{const n=[0,0,0];n[i]=p[i];return at(p,n)===at(n,n);})?true:false;};}
let scTok=0;
const wait=ms=>new Promise(r=>setTimeout(r,ms));
/* 장면 재생: 앞 장면의 끝과 이 장면의 시작이 다르면 옅어지며 바뀌고 카메라는 부드럽게 돈다. 동작이 끝나면 끝난 모습 그대로 둔다(주의 장면의 잘못된 동작만 되감는다).
   again(다시 확인)이면 처음 모습부터 다시 */
async function scPlay(again){const s=SC[learnStep]?.[learnScene];if(!s)return;const my=++scTok,live=()=>my===scTok&&view==='learn'&&SC[learnStep]?.[learnScene]===s;
  const st=scStart(s),end=apply(clone(st),s.m),ph=[...document.querySelectorAll('.lscene .lph')],marks=el=>[...(el||document.querySelector('.lscene')||document).querySelectorAll('.hl')];
  const on1=()=>marks().forEach(m=>m.classList.toggle('on',!m.classList.contains('hs'))),focusFn=f=>f==='okEdge'?scOk(2,Stage.state()):f==='okCorner'?scOk(3,Stage.state()):SC_FOCUS[f];
  const fin=()=>{on1();if(s.arrows&&$('larrow'))$('larrow').innerHTML=swapArrows(apply(solved(),invert(s.full)),solved(),s.arrows);
    if(s.focus==='layers')Stage.focus(p=>p[1]===1?'v':false);else if(s.focus)Stage.focus(focusFn(s.focus));else if(s.cue)Stage.focus(scCue(s.cue,Stage.state()),500,0);};
  marks().forEach(m=>m.classList.remove('on','gone'));Stage.mark(null);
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
  if(s.mp&&ph.length>1){for(let i=0;i<ph.length;i++){const ms=marks(ph[i]);ms.forEach(m=>m.classList.add('on')); // 구절의 동작이 시작될 때 그 구절에 형광펜
      if(!await Stage.play(tk(s.mp[i]),460)||!live())return;ms.filter(m=>m.classList.contains('hs')).forEach(m=>m.classList.add('gone'));if(i<ph.length-1){await wait(260);if(!live())return;}}}
  else{on1();if(!await Stage.play(tk(s.m),460)||!live())return;} // 구절이 하나뿐이어도 동작이 시작될 때 형광펜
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
function renderLearn(){learnStop();const m=$('learn');let h='';
  if(learnStep===null){$('lhd').innerHTML='<h1>큐브 가이드</h1>';const fill=Math.max(0,learnMax-1);Stage.swap(solved(),null,'home',Stage.VIEWS.RU);Stage.idle(true);
    const TT='공식 없이, 원리 하나로';let ci=0;const tt=TT.split(' ').reduce((a,w,i)=>{const s=`<span class="lwd">${[...w].map(ch=>`<span class="lt" style="--d:${ci++}">${ch}</span>`).join('')}</span>`;return a+(i===2?'<br>':i?' ':'')+s;},'');
    h+=`<div class="lintro${lIntroDone?' seen':''}"><b class="ltt"><span class="sr">${TT}</span><span aria-hidden="true">${tt}</span></b><p class="lsub">이 세 가지만 하면 큐브를 맞출 수 있어요.</p><p class="lprin">${['치워 두고','넣고','되돌리기'].map((w,i)=>`<span class="lw"><i class="lno" aria-hidden="true">${i+1}</i><mark class="hl"><b>${w}</b></mark>${i<2?',':''}</span>`).join(' ')}</p><p class="lhint">화면의 큐브는 손가락으로 돌려볼 수 있어요</p></div>`;
    h+=`<ol class="lcards">${LEARN.map((S,i)=>`<li><button class="lstep${i<fill?' dn':''}${i+1===learnLast?' now':''}" style="--d:${i}" data-lstep="${i+1}"><span class="lsf">${learnThumb(i+1)}</span><span class="lsn"><small>${i+1}단계</small><b>${S.name}</b></span>${i<fill?`<span class="lsk">${LI.check}<span class="sr">끝낸 단계</span></span>`:''}<span class="lsa" aria-hidden="true">›</span></button></li>`).join('')}</ol>`;
    h+=`<button class="lcont" id="lcont" data-lstep="${learnLast||1}">${learnLast?learnLast+'단계부터 이어서 하기':'1단계부터 시작하기'}</button>`;
    m.innerHTML=h;learnIntro();return;}
  Stage.idle(false);
  const S=LEARN[learnStep-1],n=learnSceneCount(learnStep);
  $('lhd').innerHTML=`<button class="lback" id="lback" aria-label="단계 목록으로"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5.5L8 12l6.5 6.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button><h1 class="st">${learnStep}단계 - ${S.name}</h1>`;
  if(learnScene<n){const key=learnStep===KEY_AFTER&&learnScene===SC[learnStep].length,s=SC[learnStep][learnScene],pv=SC_PREV[learnStep];
    h+=`<div class="lscene" id="lscene">`;
    if(pv&&learnScene===pv[2])h+=`<div class="lprev"><div class="lpvfig" id="lpvfig"></div><span>${pv[1]}</span></div>`;
    h+=key?`<div class="lkey"><p>${KEY_LINE}</p></div>`:s.warn?`<p class="lstx lwarn"><span class="wi" aria-hidden="true">!</span><span class="lwt">${scText(s)}</span></p>`:`<p class="lstx">${scText(s)}</p>${s.arrows?'<div class="larrow" id="larrow"></div>':''}`;
    const moving=!key&&(s.m||s.bad&&s.bad.w);
    h+=`<div class="ldots">${Array.from({length:n},(_,k)=>`<i class="${k===learnScene?'on':''}"></i>`).join('')}</div>
      <div class="lsbtns"><button class="lsic" id="lsprev" aria-label="이전"${learnScene===0?' disabled':''}>${LI.prev}</button>${moving?`<button class="lsag" id="lsagain">${LI.again}<span>다시 확인</span></button>`:''}${learnScene===n-1?'<button class="pr" id="lsnext">내 큐브는?</button>':`<button class="lsic" id="lsnext" aria-label="다음">${LI.next}</button>`}</div>
      <button class="lskip" id="lskip">원리는 됐어! 바로 맞춰볼래</button></div>`;
    m.innerHTML=h;nobr(m);if(pv&&learnScene===pv[2])miniStop=miniLoop($('lpvfig'),pv[0]);
    if(key){Stage.swap(solved(),learnTint(learnStep,solved()),'s'+learnStep,Stage.VIEWS.RU);}else scPlay();return;}
  const c=S.cases[Math.min(learnCase,S.cases.length-1)];
  h+=`<div class="lpick" id="lpick"><div><p class="lflow" aria-label="순서: ${S.flow.join(', ')}">${S.flow.map(x=>`<span>${x}</span>`).join('<i aria-hidden="true">›</i>')}</p><div class="lcases">${S.cases.map((x,i)=>`<button class="lcase" style="--d:${i}" data-lcase="${i}" aria-pressed="${i===learnCase}">${learnCaseFig(learnStep,x)}<span>${x.l}</span></button>`).join('')}</div></div></div>`; // 순서 칩과 상황 카드: 따라 하기를 끝내면 접혀 완료 카드가 큐브 판 바로 아래에 온다
  h+=`<div class="lplay">${c.d?`<p class="ldesc">${c.d}</p>`:''}<div class="lmove" id="lmove"></div><div class="lprog" id="lprog"></div>
    <div class="lbtns"><button class="lic" id="lfirst" aria-label="처음">${LI.first}</button><button class="lic" id="lprev" aria-label="이전">${LI.prev}</button><button class="lpl" id="lplaybtn" aria-label="재생">${LI.play}</button><button class="lic" id="lnextm" aria-label="다음">${LI.next}</button></div><div class="ldone" id="ldone" hidden></div></div>`;
  h+=`<button class="lskip" id="lwhyagain">원리 다시 확인</button>`;
  h+=`<div class="lnext">${learnStep>1?`<button data-lstep="${learnStep-1}">‹ ${learnStep-1}단계</button>`:''}${learnStep<7?`<button data-lstep="${learnStep+1}">${learnStep+1}단계 ›</button>`:'<button data-lstep="0">처음으로</button>'}</div>`;
  m.innerHTML=h;nobr(m);const t=learnToks(c);LP.toks=t.toks;LP.grp=t.grp;LP.c=c;LP.start=learnStart(c);const cam=Stage.VIEWS[c.cam||(S.top?'TOP':learnSide(c.side||'RU'))];learnSeek(0,cam);} // cam: 설명(d)이 말하는 면이 보이는 처음 각도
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
  if(b.dataset.lcase!==undefined){learnCase=+b.dataset.lcase;const y=window.scrollY;renderLearn();window.scrollTo(0,y);return;}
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

export { KEY_LINE, KO_MOVE, LA, LEARN, LI, LP, SC, SC_PREV, lIntroDone, learnAimFor, learnCase, learnDraw, learnScene, learnSceneCount, learnSeek, learnSide, learnStart, learnStep, learnStepOnce, learnStop, learnTint, learnToks, moveKo, pieceAt, renderLearn, restOf, scBad, scOk, scStart, scTint, setLIntroDone, setLearnCase, setLearnScene, setLearnStep, tk, wait, warnMarks };
