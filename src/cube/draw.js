import { caseState, lookup } from './engine.js';
import { DATA } from '../finder/data.js';
import { stripOf } from '../finder/finder.js';

/* ---------- 그림 ---------- */
const COL={U:'var(--sY)',D:'var(--sW)',F:'var(--sG)',B:'var(--sB)',R:'var(--sO)',L:'var(--sR)'};
function rect(x,y,w,h,fill,rx=2.2){return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}"/>`;}
function topView(s,mode,s0,r){
  const at=lookup(s);const C=v=>mode==='OLL'?(v==='U'?COL.U:'var(--off)'):COL[v];
  const g0=14.5,cell=22,gap=2.5,pos=i=>g0+i*(cell+gap); // 격자 중심을 그림 중심(50,50)에 맞춘다
  let o=`<svg viewBox="0 0 100 100" aria-hidden="true">`;
  o+=rect(g0-2,g0-2,3*cell+2*gap+4,3*cell+2*gap+4,'var(--plastic)',4);
  for(let z=-1;z<=1;z++)for(let x=-1;x<=1;x++)o+=rect(pos(x+1),pos(z+1),cell,cell,C(at([x,1,z],[0,1,0])));
  const t=7.5,o1=3;
  for(let x=-1;x<=1;x++){o+=rect(pos(x+1),o1,cell,t,C(at([x,1,-1],[0,0,-1])),1.6);o+=rect(pos(x+1),100-o1-t,cell,t,C(at([x,1,1],[0,0,1])),1.6);}
  for(let z=-1;z<=1;z++){o+=rect(o1,pos(z+1),t,cell,C(at([-1,1,z],[-1,0,0])),1.6);o+=rect(100-o1-t,pos(z+1),t,cell,C(at([1,1,z],[1,0,0])),1.6);}
  if(mode==='PLL')o+=pllArrows(s0||s,pos,cell,s0?r:0);
  return o+'</svg>';
}
function pllArrows(s0,pos,cell,r){ // 화살표는 돌리기 전 상태에서 계산하고, 그림과 같은 각도로 돌린다
  const byP={};for(const q of s0)if(q.p[1]===1)(byP[q.p.join()]=byP[q.p.join()]||[]).push(q);
  const home=cs=>{let x=0,z=0;for(const c of cs){if(c==='R')x=1;if(c==='L')x=-1;if(c==='F')z=1;if(c==='B')z=-1;}return [x,z];};
  let best=null;
  for(let k=0;k<4;k++){const moves=[];for(const key in byP){const [x,,z]=key.split(',').map(Number);if(x===0&&z===0)continue;
      let [hx,hz]=home(byP[key].map(q=>q.c));for(let i=0;i<k;i++)[hx,hz]=[hz*-1,hx];
      if(hx!==x||hz!==z)moves.push([x,z,hx,hz]);}
    if(!best||moves.length<best.length)best=moves;}
  const turnU=(x,z)=>{for(let i=0;i<(r||0);i++)[x,z]=[-z,x];return [x,z];};
  best=best.map(([x,z,hx,hz])=>[...turnU(x,z),...turnU(hx,hz)]);
  const cxy=(x,z)=>[pos(x+1)+cell/2,pos(z+1)+cell/2];let o='';const seen=new Set();
  const head=(px,py,ux,uy)=>{const hx=px-ux*5.2,hy=py-uy*5.2;return `${px.toFixed(1)},${py.toFixed(1)} ${(hx-uy*3.6).toFixed(1)},${(hy+ux*3.6).toFixed(1)} ${(hx+uy*3.6).toFixed(1)},${(hy-ux*3.6).toFixed(1)}`;};
  for(const [x,z,hx,hz] of best){const k1=`${x},${z},${hx},${hz}`;if(seen.has(k1))continue;
    const back=best.some(m=>m[0]===hx&&m[1]===hz&&m[2]===x&&m[3]===z);if(back)seen.add(`${hx},${hz},${x},${z}`);
    let [a,b]=cxy(x,z),[c,d]=cxy(hx,hz);const dx=c-a,dy=d-b,L=Math.hypot(dx,dy),ux=dx/L,uy=dy/L;
    a+=ux*5;b+=uy*5;c-=ux*4;d-=uy*4;
    const la=back?[a+ux*4.6,b+uy*4.6]:[a,b],lb=[c-ux*4.6,d-uy*4.6];
    const line=`x1="${la[0].toFixed(1)}" y1="${la[1].toFixed(1)}" x2="${lb[0].toFixed(1)}" y2="${lb[1].toFixed(1)}"`;
    const heads=[head(c,d,ux,uy)].concat(back?[head(a,b,-ux,-uy)]:[]);
    o+=`<g class="arw"><line ${line} stroke="#fff" stroke-opacity=".85" stroke-width="4.6" stroke-linecap="round"/>${heads.map(hp=>`<polygon points="${hp}" fill="#fff" fill-opacity=".85" stroke="#fff" stroke-opacity=".85" stroke-width="2.2" stroke-linejoin="round"/>`).join('')}
      <line ${line} stroke="#16191E" stroke-width="2.2" stroke-linecap="round"/>${heads.map(hp=>`<polygon points="${hp}" fill="#16191E"/>`).join('')}
      ${back?'':`<line class="flow" ${line} stroke="#fff" stroke-width="1" stroke-linecap="round" stroke-dasharray="2 6"/>`}</g>`;}
  return o;
}
/* 3D 그림 공통 규칙: 크기(축척 16), 그림 영역(2 0 96 100), 굵은 바깥 테두리(3), 칸 크기(0.44) */
const ISO_OUTLINE=(()=>{const P=(x,y,z)=>[((x-z)*0.866*16+50).toFixed(2),((-y+(x+z)*0.5)*16+50).toFixed(2)];
  const o=[P(-1.5,1.5,-1.5),P(1.5,1.5,-1.5),P(1.5,-1.5,-1.5),P(1.5,-1.5,1.5),P(-1.5,-1.5,1.5),P(-1.5,1.5,1.5)];
  return `<polygon points="${o.map(p=>p.join(',')).join(' ')}" fill="var(--plastic)" stroke="var(--plastic)" stroke-width="3" stroke-linejoin="round"/>`;})();
function isoView(s){
  const at=lookup(s);
  const byP={};for(const q of s)(byP[q.p.join()]=byP[q.p.join()]||[]).push(q);
  const target=new Set();for(const k in byP){const cs=byP[k].map(q=>q.c).sort().join('');if(cs==='DFR'||cs==='FR')target.add(k);}
  const P=(x,y,z)=>[((x-z)*0.866*16+50).toFixed(2),((-y+(x+z)*0.5)*16+50).toFixed(2)];
  const fill=(p,n)=>{const c=at(p,n);const isCenter=p.filter(v=>v!==0).length===1;
    if(target.has(p.join())||(isCenter&&(c==='F'||c==='R')))return COL[c];return p[1]===1?'var(--f2l-u)':'var(--f2l-lo)';};
  let o=`<svg viewBox="2 0 96 100" aria-hidden="true">`;
  const outline=[P(-1.5,1.5,-1.5),P(1.5,1.5,-1.5),P(1.5,-1.5,-1.5),P(1.5,-1.5,1.5),P(-1.5,-1.5,1.5),P(-1.5,1.5,1.5)];
  o+=`<polygon points="${outline.map(p=>p.join(',')).join(' ')}" fill="var(--plastic)" stroke="var(--plastic)" stroke-width="3" stroke-linejoin="round"/>`;
  const h=0.35; // 둥근 스티커: 가이드 단계 카드 그림(learnFig round)과 같게 작게 그린 뒤 같은 색 둥근 선으로 키운다
  const poly=(pts,f)=>`<polygon points="${pts.map(p=>p.join(',')).join(' ')}" fill="${f}" stroke="${f}" stroke-width="2.4" stroke-linejoin="round"/>`;
  for(let x=-1;x<=1;x++)for(let z=-1;z<=1;z++)o+=poly([P(x-h,1.5,z-h),P(x+h,1.5,z-h),P(x+h,1.5,z+h),P(x-h,1.5,z+h)],fill([x,1,z],[0,1,0]));
  for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)o+=poly([P(x-h,y+h,1.5),P(x+h,y+h,1.5),P(x+h,y-h,1.5),P(x-h,y-h,1.5)],fill([x,y,1],[0,0,1]));
  for(let z=-1;z<=1;z++)for(let y=-1;y<=1;y++)o+=poly([P(1.5,y+h,z-h),P(1.5,y+h,z+h),P(1.5,y-h,z+h),P(1.5,y-h,z-h)],fill([1,y,z],[1,0,0]));
  return o+'</svg>';
}
function animIso(s,th){ // 윗층을 th만큼 돌린 3D 그림
  const at=lookup(s);
  const byP={};for(const q of s)(byP[q.p.join()]=byP[q.p.join()]||[]).push(q);
  const target=new Set();for(const k in byP){const cs=byP[k].map(q=>q.c).sort().join('');if(cs==='DFR'||cs==='FR')target.add(k);}
  const fill=(p,n)=>{const c=at(p,n);if(!c)return null;const isCenter=p.filter(v=>v!==0).length===1;
    if(target.has(p.join())||(isCenter&&(c==='F'||c==='R')))return COL[c];return p[1]===1?'var(--f2l-u)':'var(--f2l-lo)';};
  const c=Math.cos(th),sn=Math.sin(th);
  const rot=(v,top)=>top?[v[0]*c+v[2]*sn,v[1],-v[0]*sn+v[2]*c]:v;
  const P=v=>((v[0]-v[2])*0.866*16+50).toFixed(2)+','+((-v[1]+(v[0]+v[2])*0.5)*16+50).toFixed(2);
  const N=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
  const cubies=[];for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)for(let z=-1;z<=1;z++){const top=y===1;const m=rot([x,y,z],top);cubies.push({p:[x,y,z],top,d:m[0]+m[1]+m[2]});}
  cubies.sort((a,b)=>a.d-b.d);
  let o='<svg class="big" viewBox="2 0 96 100" aria-hidden="true">'+ISO_OUTLINE;
  for(const cb of cubies){for(const n of N){const nr=rot(n,cb.top);if(nr[0]+nr[1]+nr[2]<=0.001)continue;
      const ax=n.map(v=>v!==0);const u=ax[0]?[0,1,0]:[1,0,0];const v=ax[2]?[0,1,0]:(ax[1]?[0,0,1]:[0,0,1]);
      const quad=hh=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>rot([0,1,2].map(i=>cb.p[i]+n[i]*0.5+u[i]*a*hh+v[i]*b*hh),cb.top));
      o+=`<polygon points="${quad(0.5).map(P).join(' ')}" fill="var(--plastic)" stroke="var(--plastic)" stroke-width="1.2" stroke-linejoin="round"/>`;
      const f=fill(cb.p,n);if(f)o+=`<polygon points="${quad(0.44).map(P).join(' ')}" fill="${f}"/>`;}}
  return o+'</svg>';
}
const _drawCache=new Map();
function draw(tab,alg,r){const k=tab+'|'+alg+'|'+(r||0);let v=_drawCache.get(k);if(v===undefined){v=_draw(tab,alg,r);_drawCache.set(k,v);}return v;}

/* ---------- Cross 그림: 흰색이 아래에 있으니 아래에서 올려다본 모습으로 그린다 ----------
   맞춰야 할 엣지(흰색-초록)와 센터만 색을 칠하고, 엣지가 들어갈 네 곳은 보라색으로 표시한다(지금 엣지가 들어갈 곳은 진하게, 나머지는 옅게).
   엣지가 뒤 왼쪽에 있으면 오른쪽에서는 보이지 않으므로 왼쪽 아래에서 본 모습으로 그린다. */
/* 시점: R 앞 오른쪽 아래(기본), L 앞 왼쪽 아래, RU 앞 오른쪽 위, LU 앞 왼쪽 위. 모두 초록 앞면이 나를 본다.
   맞춰야 할 엣지의 흰색 면이 보이는 시점을 고른다(다른 색 면까지 보이면 더 좋다). 흰색 면이 뒤쪽이면 어느 시점에서도 안 보이므로 기본 시점에 비쳐 보이게 그린다 */
const VIEW_LABEL={L:'왼쪽에서 본 모습',RU:'위에서 본 모습',LU:'왼쪽 위에서 본 모습'};
function crossSide(st){const col=crossCol(st);if(!col.target)return 'R';const p=col.target.split(',').map(Number);const at=lookup(st);
  const own=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]].filter(n=>p.every((v,i)=>n[i]===0||v===n[i]));const wn=own.find(n=>at(p,n)==='D'),on=own.find(n=>n!==wn);if(!wn)return 'R';
  if(crossProj('R').vis(wn))return 'R'; // 기본 시점에서 흰색 면이 보이면 그대로 둔다
  const order=['L','RU','LU'];return order.find(v=>crossProj(v).vis(wn)&&crossProj(v).vis(on))||order.find(v=>crossProj(v).vis(wn))||'R';}
function crossLabel(alg,r){return VIEW_LABEL[crossSide(caseState(alg,r||0))]||'';}
function hullPoly(pts){const hp=pts.map(p=>p.slice()).sort((p,q)=>p[0]-q[0]||p[1]-q[1]);const cr=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]);const lo=[],up=[];
  for(const p of hp){while(lo.length>=2&&cr(lo[lo.length-2],lo[lo.length-1],p)<=0)lo.pop();lo.push(p);}for(const p of hp.slice().reverse()){while(up.length>=2&&cr(up[up.length-2],up[up.length-1],p)<=0)up.pop();up.push(p);}
  return `<polygon points="${lo.slice(0,-1).concat(up.slice(0,-1)).map(p=>p.map(t=>(+t).toFixed(2)).join(',')).join(' ')}" fill="var(--plastic)" stroke="var(--plastic)" stroke-width="3" stroke-linejoin="round"/>`;}
function crossProj(side){ // 앞쪽에서 비스듬히 본 시점(끝에 U가 붙으면 위에서, 아니면 아래에서). 큐브 크기는 F2L 그림과 같다
  if(crossProj[side])return crossProj[side];const up=side.endsWith('U'),dn=side.endsWith('D'),base=up||dn?side.slice(0,-1):side;const a=(base==='L'?30:-30)*Math.PI/180,b=(up?25:dn?-48:-25)*Math.PI/180; /* 끝이 D면 더 아래에서(가이드 단계 카드의 흰 면) */const ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b);
  const V=v=>{const x1=v[0]*ca+v[2]*sa,z1=-v[0]*sa+v[2]*ca;return [x1,v[1]*cb-z1*sb,v[1]*sb+z1*cb];};
  const cs=[];for(const x of [-1.5,1.5])for(const y of [-1.5,1.5])for(const z of [-1.5,1.5]){const w=V([x,y,z]);cs.push([w[0],-w[1]]);}
  const xs=cs.map(p=>p[0]),ys=cs.map(p=>p[1]);const sc=96/(Math.max(...ys)-Math.min(...ys)); // F2L 그림과 같은 바깥 높이(96)
const ox=50-(Math.max(...xs)+Math.min(...xs))/2*sc,oy=50-(Math.max(...ys)+Math.min(...ys))/2*sc;
  const P=v=>{const w=V(v);return [w[0]*sc+ox,-w[1]*sc+oy];};
  return crossProj[side]={P,vis:n=>V(n)[2]>0.001,d:v=>V(v)[2],outline:hullPoly(cs.map(p=>[p[0]*sc+ox,p[1]*sc+oy]))};}
function crossCol(st){const at=lookup(st);const byP={};for(const q of st)(byP[q.p.join()]=byP[q.p.join()]||[]).push(q);
  const HOME={F:'0,-1,1',R:'1,-1,0',B:'0,-1,-1',L:'-1,-1,0'};const show=new Set();
  for(const k in byP){const qs=byP[k];if(qs.length!==2)continue;const w=qs.find(q=>q.c==='D');if(!w)continue;const o=qs.find(q=>q.c!=='D').c;
    if(o==='F'){show.add(k);show.target=k;}}
  // 들어갈 곳: 엣지가 들어갈 네 곳을 모두 보라색으로. 지금 맞춰야 할 엣지가 들어갈 곳(앞쪽)은 진하게, 나머지 세 곳은 같은 보라 45%로 옅게.
  // 맞춰야 할 엣지가 놓인 곳은 그 엣지 색 그대로(다른 흰색 엣지는 그림이 알 수 없어 칠하지 않고 들어갈 곳으로만 보인다)
  const SLOT45='color-mix(in srgb,var(--slot) 45%,var(--f2l-u))';
  const f=(p,n,c)=>{const k=p.join(),isC=p.filter(v=>v!==0).length===1;if(isC||show.has(k))return COL[c];if(k==='0,-1,1')return 'var(--slot)';if(Object.values(HOME).includes(k))return SLOT45;return p[1]===-1?'var(--f2l-u)':'var(--f2l-lo)';};
  f.target=show.target;
  f.mark=(p,c)=>c==='D'&&p.join()===show.target?' stroke="var(--hl-e)" stroke-width="2.4" stroke-linejoin="round"':'';return f;}

/* 맞출 엣지가 뒤쪽이나 왼쪽에 있어 보이지 않으면, 그 조각을 큐브 너머로 비쳐 보이게 그린다.
   조각을 점선 상자로 그려 깊이를 보여 주고, 숨은 스티커 색은 앞면 격자 아래에 깐다. 앞 스티커 위에 붙은 것처럼 보이지 않게 하려는 것. */
function crossXray(st,P,vis,col,neutral){if(!col.target)return '';const p=col.target.split(',').map(Number);const at=lookup(st);let fill='';
  const N=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
  const own=N.filter(n=>p.every((v,i)=>n[i]===0||v===n[i]));const wn=own.find(n=>at(p,n)==='D');
  if(neutral?own.some(n=>vis(n)):(!wn||vis(wn)))return ''; // neutral이면 한 면이라도 보이면 그대로 둔다. 아니면 흰색 면이 보이면 그대로 둔다. 흰색 면이 안 보이는 쪽을 향하면, 숨은 색 면을 모두 비쳐 보인다
  const pt=v=>P(v).map(t=>(+t).toFixed(2));
  const quad=(q,n,hh)=>{const ax=n.map(v=>v!==0);const u=ax[0]?[0,1,0]:[1,0,0];const w=ax[2]?[0,1,0]:[0,0,1];
    return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>pt([0,1,2].map(i=>q[i]+n[i]*0.5+u[i]*a*hh+w[i]*b*hh)).join(','));};
  for(const n of own){if(vis(n))continue;if(neutral){fill+=`<polygon points="${quad(p,n,0.44).join(' ')}" fill="var(--hl-e)" fill-opacity=".45"/>`;continue;}const c=at(p,n);if(c)fill+=`<polygon points="${quad(p,n,0.44).join(' ')}" fill="${COL[c]}" stroke="var(--plastic)" stroke-width="1.4" stroke-linejoin="round"/>`;} // 테두리가 있어야 밝은 회색 칸 위의 흰 스티커도 보인다
  if(!fill&&!neutral)return '';let grid='',box='';
  for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)for(let z=-1;z<=1;z++)for(const n of N){const q=[x,y,z];if(!vis(n)||!q.every((v,i)=>n[i]===0||v===n[i]))continue;grid+='M'+quad(q,n,0.5).join('L')+'ZM'+quad(q,n,0.44).join('L')+'Z';}
  const c8=[];for(const dx of [-.5,.5])for(const dy of [-.5,.5])for(const dz of [-.5,.5])c8.push([p[0]+dx,p[1]+dy,p[2]+dz]);
  for(let i=0;i<8;i++)for(let j=i+1;j<8;j++){if([0,1,2].filter(k=>c8[i][k]!==c8[j][k]).length!==1)continue;const a=pt(c8[i]),b=pt(c8[j]);
    box+=`<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="var(--hl-e)" stroke-width="1.4" stroke-dasharray="2.5 1.8" stroke-linecap="round"/>`;}
  return `<path d="${grid}" fill="var(--plastic)" fill-rule="evenodd"/>`+fill+box;} // 숨은 색 면은 격자 위에 그려야 흰색도 끊기지 않고 보인다
function crossView(st,side,neutral){side=side||crossSide(st); // neutral: 흰색 면 방향을 아직 모를 때, 맞춰야 할 엣지를 회색 + 하늘색 테두리로만 보인다
  const {P,vis,d,outline}=crossProj(side);const col=crossCol(st);const at=lookup(st);
  const N=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];const cubies=[];for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)for(let z=-1;z<=1;z++)cubies.push([x,y,z]);
  cubies.sort((a,b)=>d(a)-d(b));let o='<svg viewBox="2 0 96 100" aria-hidden="true">'+outline;
  for(const p of cubies)for(const n of N){if(!vis(n))continue;const ax=n.map(v=>v!==0);const u=ax[0]?[0,1,0]:[1,0,0];const w=ax[2]?[0,1,0]:[0,0,1];
    const quad=hh=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>P([0,1,2].map(i=>p[i]+n[i]*0.5+u[i]*a*hh+w[i]*b*hh)).map(t=>t.toFixed(2)).join(','));
    o+=`<polygon points="${quad(0.5).join(' ')}" fill="var(--plastic)" stroke="var(--plastic)" stroke-width="1" stroke-linejoin="round"/>`;
    const c=at(p,n);if(!c)continue;const tg=neutral&&p.join()===col.target;
    o+=tg?`<polygon points="${quad(0.44).join(' ')}" fill="var(--hl-e)" fill-opacity=".45" stroke="var(--hl-e)" stroke-width="2.6" stroke-linejoin="round"/>`:col.mark(p,c)?`<polygon points="${quad(0.44).join(' ')}" fill="${col(p,n,c)}"${col.mark(p,c)}/>`:`<polygon points="${quad(0.35).join(' ')}" fill="${col(p,n,c)}" stroke="${col(p,n,c)}" stroke-width="2.4" stroke-linejoin="round"/>`;}
  return o+crossXray(st,P,vis,col,neutral)+'</svg>';}
function _draw(tab,alg,r){const s=caseState(alg,r);if(tab==='Cross')return crossView(s);return tab==='F2L'?isoView(s):topView(s,tab,tab==='PLL'?caseState(alg,0):null,r);}
/* ---------- 아이콘 ---------- */
const svgOpen=(vb)=>`<svg viewBox="${vb}" aria-hidden="true">`;
function gridIcon(cells,corners){ // 윗면 3x3. cells: 노란 칸 번호
  let o=svgOpen('0 0 30 30')+'<rect x=".2" y=".2" width="29.6" height="29.6" rx="3.2" fill="var(--plastic)"/>';for(let i=0;i<9;i++){ /* 검정 플라스틱 위 둥근 스티커(다른 그림과 같게) */o+=`<rect x="${(i%3)*10+1}" y="${Math.floor(i/3)*10+1}" width="8" height="8" rx="1.5" fill="${cells.includes(i)?'var(--sY)':'var(--off)'}"/>`;}return o+'</svg>';}
function hlIcon(v){ // PLL 첫 질문 보기. 실제 PLL 상황을 위에서 본 그림(topView)에, 양쪽 끝 칸 색이 같은 곳만 분홍 테두리로 표시한다
  const c=DATA.PLL.find(c=>c.hl===v);let st=null;
  for(let k=0;k<4&&!st;k++){const t=caseState(c.a,k);const f=stripOf(t,0);if(v!==1||f[0]===f[2])st=t;} // 1군데는 앞면 쪽에 오게 돌린다
  let o=topView(st,'PLLC').replace('</svg>','');const g0=14.5,cell=22,gap=2.5,pos=i=>g0+i*(cell+gap),t=7.5,o1=3;
  const box=(x,y,w,h)=>`<rect x="${x-1.2}" y="${y-1.2}" width="${w+2.4}" height="${h+2.4}" rx="2.6" fill="none" stroke="var(--hl-c)" stroke-width="2.4"/>`;
  const sides=[[0,(i)=>[pos(i),100-o1-t,cell,t]],[1,(i)=>[100-o1-t,pos(2-i),t,cell]],[2,(i)=>[pos(2-i),o1,cell,t]],[3,(i)=>[o1,pos(i),t,cell]]];
  for(const [sd,rc] of sides){const f=stripOf(st,sd);if(f[0]===f[2])o+=box(...rc(0))+box(...rc(2));}
  return o+'</svg>';}
function stripIcon(cs){return svgOpen('0 0 40 40')+cs.map((c,i)=>`<rect x="${3+i*12}" y="14" width="10" height="12" rx="2" fill="${COL[c]}" stroke="var(--plastic)" stroke-width="1"/>`).join('')+'</svg>';}
function diamond(pos){const k=5,cx=15,cy=15,h=k*0.9;let o=svgOpen('0 0 30 30');
  for(let x=-1;x<=1;x++)for(let z=-1;z<=1;z++){const X=cx+(x-z)*k,Y=cy+(x+z)*k;const isC=x===1&&z===1,isE=(x+','+z)===pos;
    o+=`<polygon points="${X},${Y-h} ${X+h},${Y} ${X},${Y+h} ${X-h},${Y}" fill="${isC?'var(--sW)':isE?'var(--sG)':'var(--off)'}" stroke="var(--plastic)" stroke-width=".7"/>`;}return o+'</svg>';}
function cube3(m,hl){ // hl: 강조할 칸 {'U:1,1':'c'} — c는 코너(분홍), e는 엣지(하늘)
  const P=(x,y,z)=>[((x-z)*0.866*16+50).toFixed(2),((-y+(x+z)*0.5)*16+50).toFixed(2)];const h=0.35; // 둥근 스티커(가이드 단계 카드 그림과 같은 모습)
  const poly=(pts,f)=>`<polygon points="${pts.map(p=>p.join(',')).join(' ')}" fill="${f}" stroke="${f}" stroke-width="2.4" stroke-linejoin="round"/>`;
  const base={'F:0,0':COL.F,'R:0,0':COL.R,'F:1,0':'var(--slot)','F:1,-1':'var(--slot)','R:1,0':'var(--slot)','R:1,-1':'var(--slot)'};
  const g=(k,y)=>m[k]||base[k]||(y===1?'var(--f2l-u)':'var(--f2l-lo)');
  const outline=[P(-1.5,1.5,-1.5),P(1.5,1.5,-1.5),P(1.5,-1.5,-1.5),P(1.5,-1.5,1.5),P(-1.5,-1.5,1.5),P(-1.5,1.5,1.5)];
  let o=`<svg viewBox="2 0 96 100" aria-hidden="true"><polygon points="${outline.map(p=>p.join(',')).join(' ')}" fill="var(--plastic)" stroke="var(--plastic)" stroke-width="3" stroke-linejoin="round"/>`;
  for(let x=-1;x<=1;x++)for(let z=-1;z<=1;z++)o+=poly([P(x-h,1.5,z-h),P(x+h,1.5,z-h),P(x+h,1.5,z+h),P(x-h,1.5,z+h)],g(`U:${x},${z}`,1));
  for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)o+=poly([P(x-h,y+h,1.5),P(x+h,y+h,1.5),P(x+h,y-h,1.5),P(x-h,y-h,1.5)],g(`F:${x},${y}`,y));
  for(let z=-1;z<=1;z++)for(let y=-1;y<=1;y++)o+=poly([P(1.5,y+h,z-h),P(1.5,y+h,z+h),P(1.5,y-h,z+h),P(1.5,y-h,z-h)],g(`R:${z},${y}`,y));
  if(hl)for(const k in hl){const [f,ab]=k.split(':');const [a,b]=ab.split(',').map(Number);const H=0.5;
    const q=f==='U'?[P(a-H,1.5,b-H),P(a+H,1.5,b-H),P(a+H,1.5,b+H),P(a-H,1.5,b+H)]:f==='F'?[P(a-H,b+H,1.5),P(a+H,b+H,1.5),P(a+H,b-H,1.5),P(a-H,b-H,1.5)]:[P(1.5,b+H,a-H),P(1.5,b+H,a+H),P(1.5,b-H,a+H),P(1.5,b-H,a-H)];
    o+=`<polygon points="${q.map(p=>p.join(',')).join(' ')}" fill="none" stroke="var(--hl-${hl[k]})" stroke-width="3" stroke-linejoin="round"/>`;}
  return o+'</svg>';}
const W='var(--sW)',GR='var(--f2l-u)',GL='var(--f2l-lo)';
/* 질문 1의 답에 따라 정해지는 기본 배치 */
function locSpec(loc){const m={};const cTop=loc==='A'||loc==='B',eTop=loc==='A'||loc==='C';
  if(cTop)Object.assign(m,{'U:1,1':W,'F:1,1':COL.F,'R:1,1':COL.R});else Object.assign(m,{'F:1,-1':W,'R:1,-1':COL.R});
  if(eTop)m['U:0,-1']=COL.F;else Object.assign(m,{'F:1,0':COL.R,'R:1,0':COL.F});return m;}
function layerIcon(v){ // Cross 그림과 같은 시점에서 해당 층만 진하게 칠한다
  const y0=v==='top'?1:v==='mid'?0:-1;const {P,vis,d,outline}=crossProj('R');const N=[[1,0,0],[0,-1,0],[0,0,1]];const cubies=[];
  for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)for(let z=-1;z<=1;z++)cubies.push([x,y,z]);cubies.sort((a,b)=>d(a)-d(b));
  let o='<svg viewBox="2 0 96 100" aria-hidden="true">'+outline;
  for(const p of cubies)for(const n of N){if(!vis(n))continue;if(!(p[0]===n[0]&&n[0])&&!(p[1]===n[1]&&n[1])&&!(p[2]===n[2]&&n[2]))continue;
    const ax=n.map(t=>t!==0);const u=ax[0]?[0,1,0]:[1,0,0];const w=ax[2]?[0,1,0]:[0,0,1];
    const q=hh=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>P([0,1,2].map(i=>p[i]+n[i]*0.5+u[i]*a*hh+w[i]*b*hh)).map(t=>t.toFixed(2)).join(',')).join(' ');
    const isC=p.filter(t=>t!==0).length===1,k=p.join(),on=p[1]===y0&&n[1]===0; // 센터는 늘 그 색(초록 앞면, 빨강 오른쪽 면, 흰 아랫면), 들어갈 곳은 Cross 그림과 같은 보라, 고른 층은 하늘색을 옅게 섞은 면
    const fill=isC?(n[0]?COL.R:n[2]?COL.F:COL.D):k==='0,-1,1'?'var(--slot)':on?'color-mix(in srgb,var(--hl-e) 42%,var(--f2l-u))':['1,-1,0','0,-1,-1','-1,-1,0'].includes(k)?'color-mix(in srgb,var(--slot) 45%,var(--f2l-u))':p[1]===-1?'var(--f2l-u)':'var(--f2l-lo)';
    o+=`<polygon points="${q(0.5)}" fill="var(--plastic)" stroke="var(--plastic)" stroke-width="1" stroke-linejoin="round"/><polygon points="${q(0.35)}" fill="${fill}" stroke="${fill}" stroke-width="2.4" stroke-linejoin="round"/>`;}
  return o+'</svg>';}
function locIcon(loc){return cube3(locSpec(loc));}

export { COL, GL, GR, W, animIso, crossCol, crossLabel, crossProj, crossView, cube3, draw, gridIcon, hlIcon, isoView, layerIcon, locIcon, stripIcon, svgOpen, topView };
