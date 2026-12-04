import { moveInfo } from '../finder/finder.js';
import { apply, clone, lookup, solved } from './engine.js';
import { COL } from './draw.js';

/* ---------- 큐브 무대 ----------
   진짜 3D 큐브 하나를 탭마다 옮겨 쓴다. 상태는 앱 엔진 형식을 그대로 받고, 층 회전은 moveInfo의 축·방향으로 애니메이션한 뒤 새 상태로 다시 칠한다.
   좌표는 엔진과 같다(x 오른쪽, y 위, z 앞). CSS는 y가 아래라서 행렬을 diag(1,-1,1)로 감싸 넣는다.
   makeStage(o): 같은 모습(실시간 조명, 둥근 칸, 플라스틱 검정, 바닥 그림자)의 큐브를 하나 더 만든다. o.cls는 바깥 상자 이름(시트 안 작은 큐브는 'mstage').
   세 탭이 함께 쓰는 큐브는 Stage 하나이고, 시트 안 큐브(SheetCube, HelpCube)는 따로 상태를 가진다 */
function makeStage(o={}){
  const S=44,I3=[[1,0,0],[0,1,0],[0,0,1]],TAU=Math.PI*2;
  const R3=(ax,a)=>{const c=Math.cos(a),s=Math.sin(a);return ax===0?[[1,0,0],[0,c,-s],[0,s,c]]:ax===1?[[c,0,s],[0,1,0],[-s,0,c]]:[[c,-s,0],[s,c,0],[0,0,1]];};
  const RA=(u,a)=>{const c=Math.cos(a),s=Math.sin(a),C=1-c,[x,y,z]=u;return [[c+x*x*C,x*y*C-z*s,x*z*C+y*s],[y*x*C+z*s,c+y*y*C,y*z*C-x*s],[z*x*C-y*s,z*y*C+x*s,c+z*z*C]];};
  const mm=(A,B)=>A.map(r=>[0,1,2].map(j=>r[0]*B[0][j]+r[1]*B[1][j]+r[2]*B[2][j]));
  const mv=(A,v)=>A.map(r=>r[0]*v[0]+r[1]*v[1]+r[2]*v[2]);
  const unit=()=>{const u=[Math.random()-.5,Math.random()-.5,Math.random()-.5],l=Math.hypot(...u)||1;return u.map(v=>v/l);};
  const el=document.createElement('div');el.className=o.cls||'stage';el.innerHTML='<div class="st-wash"></div><div class="st-floor"></div><div class="st-sc"><div class="st-cam"></div></div>';
  const cam=el.querySelector('.st-cam'),floor=el.querySelector('.st-floor');
  const FD=[[[0,0,1],'rotateY(0deg)'],[[0,0,-1],'rotateY(180deg)'],[[1,0,0],'rotateY(90deg)'],[[-1,0,0],'rotateY(-90deg)'],[[0,1,0],'rotateX(90deg)'],[[0,-1,0],'rotateX(-90deg)']];
  const cubies=[];
  for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)for(let z=-1;z<=1;z++){if(!x&&!y&&!z)continue;const p=[x,y,z],c=document.createElement('div');c.className='st-cb';const faces=[];
    for(const [n,r] of FD){const d=document.createElement('div');d.className='st-fc';d.style.transform=r+' translateZ('+S/2+'px)';let i=null;
      if(n[0]*x+n[1]*y+n[2]*z>0){i=document.createElement('i');d.appendChild(i);}c.appendChild(d);faces.push({d,n,i});}
    cam.appendChild(c);cubies.push({c,p,faces,Q:null,ex:0,spin:I3,ax:[0,1,0],ang:0,dim:0,lift:0,sh:0});}
  let nW=0,vis=true,parked=null,bt=0,home=null,cx=-26,cy=-38,cs=1,st=solved(),tint=null,tkey=null,gen=0,dragOn=false,idleOn=false,idleSp=.012,idleTok=0,sol=false,lastScroll=-1e9,swapTok=0;
  addEventListener('scroll',()=>{lastScroll=performance.now();},{passive:true}); // 페이지를 스크롤하는 동안 자동 회전은 쉰다(멈춘 뒤 200ms 후 다시)
  const L=(v=>{const l=Math.hypot(...v);return v.map(x=>x/l);})([-.3,-.5,.81]); // 화면 기준 왼쪽 위, 거의 정면에서 오는 빛(카메라가 위든 아래든 나를 보는 면은 밝다)
  const reduce=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
  /* 자바스크립트로 그리는 곡선: back은 CSS의 --ease-spring(살짝 넘쳤다 돌아옴), io는 --ease-io(천천히-빠르게-천천히)와 같은 뜻이다. 층 회전과 흩어짐처럼 프레임마다 직접 계산해야 해서 따로 둔다 */
  const back=k=>1+2.5*Math.pow(k-1,3)+1.5*Math.pow(k-1,2),io=k=>k<.5?4*k*k*k:1-Math.pow(-2*k+2,3)/2,out=k=>1-Math.pow(1-k,3),sine=k=>.5-.5*Math.cos(Math.PI*k); // out은 --ease-out(빠르게 와서 내려앉음), sine은 측정 중 쉬지 않고 이어 도는 회전(튕김 없이 부드럽게)
  /* 자동 맞춤: 지금 카메라 각도와 흩어진 정도로 큐브가 화면에 닿는 범위를 계산해, 무대 안(가장자리 여백 안)에 통째로 들어오게 줄이고 가운데로 옮긴다.
     위아래로 가리는 면(--stage-res-t, --stage-res-b)을 피해서 놓는다. 마운트와 창 크기가 바뀔 때 무대 크기를 다시 잰다 */
  let MW=0,MH=0,MRT=0,MRB=0,MCY=0;
  function measure(to,rb){if(to&&MW&&MH){MCY=(MCY+MH/2)*to/MH-to/2;MH=to;if(rb!=null)MRB=rb;return;} // rb: 아래를 가리는 높이(--stage-res-b)를 새로 정했으면 그 값 // to: 판 높이가 바뀌는 중이면 레이아웃을 다시 읽지 않고 도착할 높이로 미리 맞춘다(카메라 높이는 판 높이의 비율)
    const w=el.clientWidth,h=el.clientHeight;if(!w||!h)return;const cs0=getComputedStyle(el);MW=w;MH=h;MRT=parseFloat(cs0.getPropertyValue('--stage-res-t'))||0;MRB=parseFloat(cs0.getPropertyValue('--stage-res-b'))||0;MCY=cam.offsetTop-h/2;}
  function fitCam(V,pts){if(!MW)measure();if(!MW)return [1,0];const m=.1*Math.min(MW,MH),hx=MW/2-m,top=-MH/2+m+MRT,bot=MH/2-m-MRB,mid=(top+bot)/2,hh=(bot-top)/2;let fit=1,dy=0;
    for(let it=0;it<5;it++){const s=cs*fit;let x1=0,y0=1e9,y1=-1e9,i0=1e9,i1=-1e9;const sx_=Math.sin(cx*Math.PI/180),cx_=Math.cos(cx*Math.PI/180);
      for(const [a,b,c,k] of pts){const u=mv(V,[a*s,b*s,c*s]),pf=900/Math.max(200,900-u[2]),rr=(.87*S+1)*s*pf,sx=Math.hypot(a,c)*s*pf+rr,yy=(u[1]+MCY+dy)*pf;x1=Math.max(x1,sx);y0=Math.min(y0,yy-rr);y1=Math.max(y1,yy+rr);
        const rho=Math.hypot(a,c)*s,pi=900/Math.max(200,900-(Math.abs(b*s*sx_)+rho*Math.abs(cx_))),yc=b*s*cx_,sp=rho*Math.abs(sx_);i0=Math.min(i0,(yc-sp+MCY+dy)*pi-rr);i1=Math.max(i1,(yc+sp+MCY+dy)*pi+rr);} // i0, i1: 좌우로 돌아도 변하지 않는 위아래 범위(자동 회전 때 위아래로 출렁이지 않게 가운데 맞춤에만 쓴다)
      dy+=mid-(i0+i1)/2;const w=x1,h=Math.max(y1-mid,mid-y0);fit=Math.min(1,fit*Math.min(hx/w,hh/h));}
    return [fit,dy];}
  function render(){
    const V=mm(R3(0,cx*Math.PI/180),R3(1,cy*Math.PI/180));let mx=0;const pts=[];
    for(const q of cubies){let R=q.Q||I3;const t=q.Q?mv(q.Q,q.p):q.p;R=mm(q.spin,R);const k=(1.03+q.ex+q.lift)*S;mx=Math.max(mx,q.ex);pts.push([t[0]*k,-t[1]*k,t[2]*k,k]);
      const m=[];for(let j=0;j<3;j++)for(let i=0;i<3;i++)m.push((R[i][j]*(i===1?-1:1)*(j===1?-1:1)).toFixed(4));
      {const tf=`matrix3d(${m[0]},${m[1]},${m[2]},0,${m[3]},${m[4]},${m[5]},0,${m[6]},${m[7]},${m[8]},0,${(t[0]*k).toFixed(2)},${(-t[1]*k).toFixed(2)},${(t[2]*k).toFixed(2)},1)`;if(q.tf!==tf){q.tf=tf;q.c.style.transform=tf;}} // 바뀐 조각만 다시 쓴다(같은 값을 다시 쓰면 그 조각의 층을 다시 보낸다)
      for(const f of q.faces){const w=mv(R,f.n),v=mv(V,[w[0],-w[1],w[2]]);if(v[2]<-.15)continue; // 뒤를 보는 면은 보이지 않으니 건너뛴다(다시 앞으로 오면 값이 달라 새로 쓴다)
        const d=Math.max(0,v[0]*L[0]+v[1]*L[1]+v[2]*L[2]),br=(.42+.78*d+.25*Math.pow(d,12))*(1-q.sh),fl=`brightness(${(f.g?Math.min(1,br):f.w&&br<1?1-(1-br)*.2:br).toFixed(3)})`+(q.dim>.01?` grayscale(${q.dim.toFixed(2)})`:''),op=(1-.6*q.dim).toFixed(2);
        if(f.fl!==fl){f.fl=fl;f.d.style.filter=fl;nW++;}if(f.op!==op){f.op=op;f.d.style.opacity=op;nW++;}}}
    {const [ft,fdy]=fitCam(V,pts),ct=`translateY(${fdy.toFixed(2)}px) scale(${(cs*ft).toFixed(4)}) rotateX(${cx.toFixed(2)}deg) rotateY(${cy.toFixed(2)}deg)`;if(cam._t!==ct){cam._t=ct;cam.style.transform=ct;}}
    floor.style.transform=`scale(${(1+mx*.8).toFixed(3)},${(1+mx*.3).toFixed(3)})`;floor.style.opacity=(1-mx*.5).toFixed(2);}
  function paint(){const at=lookup(st);if(tint&&tint.prep)tint.prep(st); // 색칠 함수가 지금 상태로 다시 셈한다(돌리는 도중 조각 색이 엇갈리지 않게)
    for(const q of cubies)for(const f of q.faces)if(f.i){const c=at(q.p,f.n),bg=c?(tint?tint(q.p,f.n,c):COL[c]):'transparent',g=/f2l-|--off/.test(bg),w=bg===COL.D;f.i.style.background=bg;if(g!==!!f.g||w!==!!f.w){f.g=g;f.w=w;f.fl=null;}}} // 회색 칸(g)은 조명으로 밝아지지 않게(흰 스티커와 헷갈리지 않게), 흰 칸(w)은 그늘을 약하게(그늘진 면에서도 흰색으로 읽히게)
  let fgen=0;
  let tws=0; // 지금 도는 tween 수: 자동 회전은 tween이 이미 그리는 프레임에는 따로 그리지 않는다(한 프레임에 두 번 그리지 않게)
  const tween=(ms,fn,g)=>new Promise(res=>{if(reduce()||!ms){fn(1);render();res(true);return;}const t0=performance.now();tws++;
    const f=now=>{if(g!==undefined&&g!==gen){tws--;res(false);return;}const k=Math.min(1,(now-t0)/ms);fn(k);render();if(k<1)requestAnimationFrame(f);else{tws--;res(true);}};requestAnimationFrame(f);});
  const endBurst=snap=>{if(home===null)return;bt++;cubies.forEach(q=>{q.ex=0;q.spin=I3;});cs=1;if(snap)cy=home;home=null;}; // 흩어지는 중이면 멈추고 처음 각도로(snap) 또는 지금 각도에 둔다
  const sc=el.querySelector('.st-sc');let dr=null;
  let vg=0; // 카메라 이동(view) 차례표: 손으로 끌기 시작하면 진행 중인 이동을 멈춘다(섞는 동안 도는 카메라와 다투지 않게). 손가락이 닿아 있는 동안 시작된 이동도 카메라를 움직이지 않는다(시뮬레이션 재생 중 돌려 보기)
  sc.addEventListener('pointerdown',e=>{if(!dragOn)return;endBurst(false);vg++;dr=[e.clientX,e.clientY,cx,cy];try{sc.setPointerCapture(e.pointerId);}catch(_){}});
  sc.addEventListener('pointermove',e=>{if(!dr)return;cy=dr[3]+(e.clientX-dr[0])*.5;cx=Math.max(-80,Math.min(80,dr[2]-(e.clientY-dr[1])*.5));render();});
  const up=()=>{dr=null;};sc.addEventListener('pointerup',up);sc.addEventListener('pointercancel',up);
  let tch=false;sc.addEventListener('touchstart',()=>{tch=dragOn;},{passive:true});sc.addEventListener('touchmove',e=>{if(tch&&e.cancelable)e.preventDefault();},{passive:false}); // iOS Safari는 touch-action만으로는 스크롤을 다 막지 못한다
  const setSt=(s,t,key)=>{cubies.forEach(q=>{q.dim=0;q.lift=0;q.sh=0;q.Q=null;});st=clone(s);tint=t||null;tkey=key||null;API.mark(null);paint();};
  const API={el,VIEWS:{RU:[-26,-38],R:[-12,-46],L:[-12,46],TOP:[-62,-30],DOWN:[58,-38],HI:[-40,-38],FD:[24,-38],LD:[24,40],RR:[-16,-72],LB:[-30,135],BK:[-40,165],LU:[-36,40]}, // LU: 왼쪽 위(윗면, 앞면, 왼쪽 면) // LB: 왼쪽 면과 뒷면, 윗면이 함께(6단계 장면에서 옆을 보던 노란색). BK: 뒷면과 윗면(5단계 맞는 엣지) // RR: 빛이 왼쪽에서 와서 오른쪽 면이 늘 가장 어두우므로, 오른쪽 면이 가장 어둡지 않게 오른쪽으로 더 돌린 각도. FD, LD: 앞쪽 아래에서 오른쪽 면이나 왼쪽 면과 아랫면이 함께 보이게(주의 장면) // HI: 기본(RU)보다 조금 위. 윗면과 앞면, 오른쪽 면의 3층이 함께 보인다(PLL)
    mount(slot){if(slot&&el.parentNode!==slot)slot.appendChild(el);measure();render();},
    measure(to,rb){measure(to,rb);render();},
    show(s,t,key){gen++;fgen++;setSt(s,t,key);render();},
    /* 옅어지며 바꾸기: 카메라는 처음부터 ms 동안 새 각도로 돌고, 같은 시간 안에 큐브가 옅어졌다가 새 상태로 나타난다(흩어지지 않고, 도착한 뒤 더 움직이지 않는다) */
    async morph(s,t,c,ms=400){gen++;fgen++;const my=++swapTok;sc.getAnimations().forEach(a=>a.cancel());endBurst(false);
      const pv=c?API.view(c[0],c[1],reduce()?0:ms):null;
      if(reduce()){setSt(s,t);render();await pv;return true;}
      try{await sc.animate([{opacity:1},{opacity:.08}],{duration:ms*.4,easing:'ease-in',fill:'forwards'}).finished;}catch(_){return false;}
      if(my!==swapTok)return false;setSt(s,t);render();
      sc.getAnimations().forEach(a=>a.cancel());try{await sc.animate([{opacity:.08},{opacity:1}],{duration:ms*.6,easing:'ease-out'}).finished;}catch(_){}await pv;return my===swapTok;},
    /* 면이 지금 카메라(또는 x, y 각도)에서 보이는 정도: 1이면 정면, 0 아래면 보이지 않는다 */
    faceVis(n,x=cx,y=cy){const V=mm(R3(0,x*Math.PI/180),R3(1,y*Math.PI/180));return mv(V,[n[0],-n[1],n[2]])[2];},
    /* 면의 밝기(조명): 그리기와 같은 셈. 1 아래면 그늘 */
    faceBr(n,x=cx,y=cy){const V=mm(R3(0,x*Math.PI/180),R3(1,y*Math.PI/180)),v=mv(V,[n[0],-n[1],n[2]]),d=Math.max(0,v[0]*L[0]+v[1]*L[1]+v[2]*L[2]);return .42+.78*d+.25*Math.pow(d,12);},
    /* 바꿔 보이기: 지금 상태와 색칠(key)이 같고 카메라가 가까우면 그대로 두고 카메라만 부드럽게. 다르면 옅어졌다가(--dur-2를 반씩) 새 모습과 카메라로 나타난다. 옅어졌으면 true */
    async swap(s,t,key,c){const A=lookup(st),B=lookup(s),same=key===tkey&&solved().every(q=>A(q.p,q.n)===B(q.p,q.n));
      const far=c&&(Math.abs(c[0]-cx)>45||Math.abs((((c[1]-(home!==null?home:cy))%360)+540)%360-180)>60);const my=++swapTok;
      sc.getAnimations().forEach(a=>a.cancel());
      if(reduce()||(same&&!far)){API.show(s,t,key);if(c)await API.view(c[0],c[1],reduce()?0:500);return false;}
      try{await sc.animate([{opacity:1},{opacity:0}],{duration:130,easing:'ease-in',fill:'forwards'}).finished;}catch(_){return false;}
      if(my!==swapTok)return false;API.show(s,t,key);if(c)API.view(c[0],c[1],0);
      sc.getAnimations().forEach(a=>a.cancel());try{await sc.animate([{opacity:0},{opacity:1}],{duration:130,easing:'ease-out'}).finished;}catch(_){}return my===swapTok;},
    /* 분홍 표시(주의 장면): [{p,n,x}] 자리 p의 n 쪽 스티커에 분홍 테두리, x면 ×도. null이면 모두 지운다 */
    mark(L){for(const q of cubies)for(const f of q.faces)if(f.i)f.i.classList.remove('mk','mx','mh','me');
      if(L)for(const m of L){const q=cubies.find(c=>c.p.join()===m.p.join()),f=q&&q.faces.find(f=>f.n.join()===m.n.join());if(f&&f.i){f.i.classList.add(m.h?'mh':m.e?'me':'mk');if(m.x)f.i.classList.add('mx');}}}, // h: 조각이 있어야 했던 곳(분홍 점선), e: 말하는 칸(하늘색 테두리, 가이드의 동작 없는 구절)
    state:()=>clone(st),
    async turn(tok,ms=520,ez,sh){const g=gen;const {axis,test,th}=moveInfo(tok);const layer=cubies.filter(q=>test(q.p)),rest=sh?cubies.filter(q=>!test(q.p)):[];const e=ez==='out'?out:ez==='back'?back:ez==='sine'?sine:io; // 가이드와 공식 찾기는 튕김 없는 io(실제 큐브처럼), 타이머의 빠른 회전만 back
      // sh: 도는 동안만 나머지 층을 그만큼 어둡게(처음과 끝 20%에서 서서히). 도는 층이 살짝 또렷해 보인다
      const ok=await tween(ms,k=>{const a=k<1?th*e(k):th;layer.forEach(q=>q.Q=k<1?R3(axis,a):null);if(sh){const v=k<1?sh*Math.min(1,k/.2,(1-k)/.2):0;rest.forEach(q=>q.sh=v);}},g);
      layer.forEach(q=>q.Q=null);rest.forEach(q=>q.sh=0);if(!ok||g!==gen){render();return false;}apply(st,tok);paint();render();return true;},
    async play(toks,ms){const g=gen;for(const t of toks){if(g!==gen)return false;if(!await API.turn(t,ms))return false;}return true;},
    stop(){gen++;fgen++;swapTok++;sc.getAnimations().forEach(a=>a.cancel());cubies.forEach(q=>{q.Q=null;q.dim=0;q.lift=0;q.sh=0;});API.mark(null);endBurst(true);render();}, // 진행 중인 바꿔 보이기도 버린다(늦게 끝난 옅어짐이 다른 탭의 무대를 덮지 않게)
    wash(){const w=el.querySelector('.st-wash');if(w&&!reduce())w.animate([{opacity:.14},{opacity:0}],{duration:1200,easing:'ease-out'});}, // 큐브 판 바탕에 하늘색(--hl-e 14%)이 옅게 번졌다 가라앉음
    spin(ms=700){const g=gen,c0=cy;return tween(ms,k=>{cy=c0+360*io(k);},g).then(ok=>{cy=c0;render();return ok;});}, // 통째로 한 바퀴(따라 하기를 끝낸 순간)
    view(x,y,ms=500){const g=gen,my=++vg,a=cx;let b=home!==null?home:cy;b=y+((((b-y)%360)+540)%360-180); // 흩어지는 중이면 돌아갈 각도(home)를 옮긴다. 흩어짐이 끝날 때 그 각도에 내려앉는다. 자동 회전으로 여러 바퀴 돈 각도는 가까운 쪽으로(반 바퀴 넘게 돌지 않게)
      return tween(ms,k=>{if(my!==vg||dr)return;const e=io(k);cx=a+(x-a)*e;const ny=b+(y-b)*e;if(home!==null)home=ny;else cy=ny;},g).then(ok=>ok&&my===vg);},
    /* 흩어졌다 모이기. 카메라의 한 바퀴(dy)는 흩어지는 앞 절반에 끝내고, 조각이 모이는 뒤 절반에는 카메라가 이미 도착 각도(home, view가 옮김)에 있다.
       그래서 다 모인 순간이 곧 최종 모습이고, 프레임이 한동안 밀려도(느린 기기) 카메라는 절반 시점 뒤 첫 프레임에 이미 도착 각도다 */
    async burst(dy=360,ms=900){const my=++bt;if(home===null)home=cy;cubies.forEach(q=>{q.ax=unit();q.ex=0;q.spin=I3;});const nrm=v=>((v+180)%360+360)%360-180;
      await tween(ms,k=>{if(my!==bt)return;const s=Math.sin(Math.PI*k),kc=Math.min(1,k*2);cubies.forEach(q=>{q.ex=1.1*s*(.8+.4*Math.abs(q.ax[0]));q.spin=k<1?RA(q.ax,TAU*io(k)):I3;});cy=kc<1?home+dy*io(kc):nrm(home+dy);cs=1-.12*s;});
      if(my!==bt)return false;cubies.forEach(q=>{q.ex=0;q.spin=I3;});cs=1;home=null;render();return true;},
    focus(fn,ms=500,dk=.85){const g=++fgen,from=cubies.map(q=>[q.dim,q.lift]);
      return tween(ms,k=>{if(g!==fgen)return;const e=io(k);cubies.forEach((q,i)=>{const v=fn?fn(q.p):false,on=!!v;q.dim=from[i][0]+((fn&&!on?dk:0)-from[i][0])*e;q.lift=from[i][1]+((v===true?.2:0)-from[i][1])*e;});});}, // fn이 true면 또렷하게 들어 올리고, 'v'면 또렷하게만
    solving(on){if(on===sol)return Promise.resolve();sol=on;
      if(on){if(reduce())return Promise.resolve();cubies.forEach(q=>q.ax=unit());let t0=performance.now();const y0=cy;
        const f=now=>{if(!sol)return;if(!vis){const p0=now;parked=()=>{t0+=performance.now()-p0;requestAnimationFrame(f);};return;}const s=(now-t0)/1000,e=io(Math.min(1,s/.7));cubies.forEach(q=>{q.ex=1.2*e*(.7+.6*Math.abs(q.ax[1]));q.ang=s*1.2;q.spin=RA(q.ax,q.ang);});cy=y0+s*40;cs=1-.25*e;render();requestAnimationFrame(f);};
        requestAnimationFrame(f);return Promise.resolve();}
      const from=cubies.map(q=>[q.ex,q.ang%TAU]),c0=cs,ub=bt; // 모이는 도중 탭 전환 흩어짐이 시작되면(bt가 바뀌면) 손을 뗀다. 흩어짐이 끝나며 모두 원래 자리로
      return tween(650,k=>{if(ub!==bt)return;const e=back(k);cubies.forEach((q,i)=>{const [x0,a0]=from[i],to=a0>Math.PI?TAU:0;q.ex=x0*(1-e);q.spin=k<1?RA(q.ax,a0+(to-a0)*Math.min(1,e)):I3;});cs=c0+(1-c0)*e;});},
    idle(on,sp=.012){if(on===idleOn&&(!on||sp===idleSp))return;idleOn=on;idleSp=sp;const my=++idleTok;if(!on||reduce())return;let t=performance.now(); // 손으로 끄는 동안은 돌지 않고, 무대가 화면 밖이면 쉬었다가 돌아오면 이어서 돈다. sp: 1ms에 도는 각도(기본 한 바퀴 30초)
      const f=now=>{if(!idleOn||my!==idleTok)return;if(!vis){parked=()=>{t=performance.now();requestAnimationFrame(f);};return;}if(now-lastScroll<200){t=now;requestAnimationFrame(f);return;}if(!dr){const dd=(now-t)*sp;if(home!==null)home+=dd;else cy+=dd;}t=now;if(!tws)render();requestAnimationFrame(f);};requestAnimationFrame(f);},
    fit(dy,k){sc.style.transition=reduce()?'none':'transform var(--dur-2) var(--ease-out)';sc.style.transform=(dy||k!==1)?`translateY(${dy}px) scale(${k})`:'';}, // 시트가 아래를 덮을 때 큐브를 보이는 영역 안으로 옮기고 줄인다
    drag(on){dragOn=on;el.classList.toggle('drag',on);},
    _cam:()=>[cx,cy],
    _face(p,n){const q=cubies.find(c=>c.p.join()===p.join()),f=q&&q.faces.find(f=>f.n.join()===n.join());return f&&f.i?{i:f.i,d:f.d}:null;}, // 확인용: 자리 p의 n 쪽 스티커
    _writes:()=>nW,
    _scatter(e,c){cubies.forEach(q=>{q.ax=unit();q.ex=e*(.7+.6*Math.abs(q.ax[1]));q.spin=RA(q.ax,2.3);});cs=c;render();}, // 확인용: 흩어진 정도를 직접 정한다
    _rest(){cubies.forEach(q=>{q.ex=0;q.spin=I3;});cs=1;render();},
    _Q(tok){const {axis,th}=moveInfo(tok);return R3(axis,th);}};
  {let lw=innerWidth;addEventListener('resize',()=>{if(innerWidth===lw)return;lw=innerWidth;measure();render();});} // 너비가 바뀔 때(화면 회전)만 다시 맞춘다. 높이만 바뀌는 건 주소창이 접히고 펴지는 것이라 무시한다
  if(window.IntersectionObserver)new IntersectionObserver(es=>{vis=es[es.length-1].isIntersecting;if(vis&&parked){const p=parked;parked=null;p();}}).observe(el); // 화면 밖이면 자동 회전과 맞추는 중 모션을 쉰다
  API.show(solved());return API;}
const Stage=makeStage();

export { Stage, makeStage };
