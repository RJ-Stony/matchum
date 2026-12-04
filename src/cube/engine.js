import '../finder/data.js';

/* ---------- 큐브 엔진 ---------- */
const FACES={U:[0,1,0],D:[0,-1,0],R:[1,0,0],L:[-1,0,0],F:[0,0,1],B:[0,0,-1]};
function solved(){const s=[];for(const f in FACES){const n=FACES[f];for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){let p;if(n[0])p=[n[0],a,b];else if(n[1])p=[a,n[1],b];else p=[a,b,n[2]];s.push({p,n:n.slice(),c:f});}}return s;}
function rot(v,axis,q){let [x,y,z]=v;q=((q%4)+4)%4;for(let i=0;i<q;i++){if(axis===0){[y,z]=[-z,y];}else if(axis===1){[z,x]=[-x,z];}else{[x,y]=[-y,x];}}return [x,y,z];}
const MOVES={R:[0,p=>p[0]===1,-1],L:[0,p=>p[0]===-1,1],U:[1,p=>p[1]===1,-1],D:[1,p=>p[1]===-1,1],F:[2,p=>p[2]===1,-1],B:[2,p=>p[2]===-1,1],M:[0,p=>p[0]===0,1],E:[1,p=>p[1]===0,1],S:[2,p=>p[2]===0,-1],r:[0,p=>p[0]>=0,-1],l:[0,p=>p[0]<=0,1],u:[1,p=>p[1]>=0,-1],d:[1,p=>p[1]<=0,1],f:[2,p=>p[2]>=0,-1],b:[2,p=>p[2]<=0,1],x:[0,()=>true,-1],y:[1,()=>true,-1],z:[2,()=>true,-1]};
function parse(alg){const out=[];for(const t of alg.trim().split(/\s+/).filter(Boolean)){const m=t.match(/^([RLUDFBMESrludfbxyz])(2)?('?)$/);let n=m[2]?2:1;if(m[3])n=-n;n=((n%4)+4)%4;if(n)out.push([m[1],n]);}return out;}
function fmt(mv){return mv.map(([b,n])=>b+(n===2?'2':n===3?"'":'')).join(' ');}
function apply(s,alg){for(const [b,n] of parse(alg)){const [ax,test,dir]=MOVES[b];for(const st of s)if(test(st.p)){st.p=rot(st.p,ax,dir*n);st.n=rot(st.n,ax,dir*n);}}return s;}
function invert(alg){return fmt(parse(alg).reverse().map(([b,n])=>[b,(4-n)%4]));}
function simplify(alg){const out=[];for(const [b,n] of parse(alg)){const l=out[out.length-1];if(l&&l[0]===b){l[1]=(l[1]+n)%4;if(!l[1])out.pop();}else out.push([b,n]);}return fmt(out);}
function center(s,f){const n=FACES[f].join();const t=s.find(q=>q.p.join()===n&&q.n.join()===n);return t.c;}
const ORI=[];for(const a of ['','x','x2',"x'",'z',"z'"])for(const b of ['','y','y2',"y'"])ORI.push((a+' '+b).trim());
function clone(s){return s.map(q=>({p:q.p.slice(),n:q.n.slice(),c:q.c}));}
function normalize(s){for(const o of ORI){const t=apply(clone(s),o);if(center(t,'U')==='U'&&center(t,'F')==='F')return t;}return s;}
const _csCache=new Map();
function caseState(alg,r){const k=alg+'|'+(r||0);let c=_csCache.get(k);if(!c){c=_caseState(alg,r);_csCache.set(k,c);}return clone(c);}
function _caseState(alg,r){const s=normalize(apply(solved(),invert(alg)));if(r)apply(s,'U '.repeat(r));return s;}
function lookup(s){const m=new Map();for(const q of s)m.set(q.p.join()+'|'+q.n.join(),q.c);return (p,n)=>m.get(p.join()+'|'+n.join());}

export { FACES, MOVES, ORI, apply, caseState, center, clone, fmt, invert, lookup, normalize, parse, rot, simplify, solved };
