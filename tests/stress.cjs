// node tests/stress.cjs [path/to/index.html] [unsigned seed] [extra random cases]
// This checks the simulator's own 3D transforms and animation gates.
// The bounds below refer to the illustration, not clinical reference ranges.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const html = fs.readFileSync(process.argv[2] || path.join(__dirname, '..', 'index.html'), 'utf8');
const seed = Number(process.argv[3] ?? 726517);
const extra = Number(process.argv[4] ?? 40);
assert(Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff);
assert(Number.isInteger(extra) && extra >= 0 && extra <= 1000);
let rng = seed;
function random() {
  rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0;
  return rng / 4294967296;
}
function section(start, end) {
  const a = html.indexOf(start), b = html.indexOf(end, a + 1);
  assert(a >= 0 && b > a, 'Missing motion section ' + start);
  return html.slice(a, b);
}
const model = new Function([
  section('const ITEMS=', 'function repair('),
  html.split('\n').filter(x => x.startsWith('const D=') || x.startsWith('const dir=')).join('\n'),
  section('const PER=', '/* ---------- physiology'),
  section('const P0=', 'const faceAtlas='),
  section('const legDot=', 'const show='),
  "const frac=x=>x-Math.floor(x),E={surface:{id:'surface'}},rhythm={};",
  'let settledAt=-1e6,touchState=null,auto=false;',
  section('let ampNow=', ' const B=breathAt(s,t,E.cb)'),
  'return {out,cry:E.cb,target:cg,root,grip,tremor,m1,m2}}',
  'return {animateExam,TONE,PER,PRESET,QUIZ,isValid,fromIdx,valid:buildValid(),',
  "touch(kind,side,at){touchState=kind?{kind,side,at}:null;settledAt=kind==='chest'?at:-1e6}}"
].join('\n'))();
const cases = [...model.PRESET.map(p => p.s), ...model.QUIZ,
  {...model.PRESET[1].s,quietAlert:true}, ...model.PRESET.map(p => ({...p.s,seiz:true}))];
for(let n=0; n<extra; n++) {
  const state = model.fromIdx(model.valid[Math.floor(random()*model.valid.length)]);
  state.seiz = random()<.1;
  cases.push(state);
}
const distance = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
function handedness(origin,a,b,c){
  const [x,y,z]=a.map((v,i)=>v-origin[i]);
  const [u,v,w]=b.map((v,i)=>v-origin[i]);
  const [p,q,r]=c.map((v,i)=>v-origin[i]);
  return x*(v*r-w*q)-y*(u*r-w*p)+z*(u*q-v*p);
}
const close = (a,b) => Math.abs(a-b)<1e-5;
const unit = x => x>=0 && x<=1+1e-9;
const poseTypes = new Set(), failures = new Map();
let frames=0, transitions=0, t=1000*random(), state, step, tau, side, kind;
function check(ok,message) {
  if(ok) return;
  if(!failures.has(message)) failures.set(message, {state,t,step,tau,kind,side,frames,count:0});
  failures.get(message).count++;
}
function sample() {
  const tone = model.TONE(state);
  const {out,cry,target,root,grip,tremor,m1,m2} = model.animateExam(state,step,t,tau,tone,state.loc===3);
  frames++;
  check([cry,target,root,grip,m1,m2].every(unit) && Number.isFinite(tremor),'Invalid response weight');
  if(state.seiz || state.loc===3 || state.resp===3 || step==='suck') check(!target,'Cry active when suppressed');
  if(state.seiz || state.loc===3) check(!grip && !root,'Unexpected grasp or rooting');
  if(state.suck===3 || state.resp===3) check(!root,'Unexpected rooting');
  if(state.moro===3) check(!m1 && !m2,'Unexpected Moro');
  if(state.moro===2) check(!m2,'Complete Moro in partial case');
  if(state.seiz || state.loc!==1 || state.act===3 || state.resp===3 || step!=='observe') check(!tremor,'Unexpected tremor');
  if(step==='observe' && state.post===1) check(distance(out.L.palm,out.R.palm)>18,'Hands intersect');
  for(const limb of [out.L,out.R]){
    const {s3,e3,w3,h3,k3,a3,palm,heel,sole,at,F}=limb;
    const toe=sole(0,28,0), wrist=at(0,0,0);
    check([s3,e3,w3,h3,k3,a3,palm,heel,toe,F].every(v=>v.length===3 && v.every(Number.isFinite)),'Invalid 3D coordinate');
    check(unit(limb.open) && unit(limb.grip) && unit(limb.spread),'Invalid hand pose');
    check(close(distance(heel,toe),29) && distance(heel,a3)<7,'Detached foot');
    check(distance(wrist,w3)<1e-5 && close(distance(palm,w3),Math.sqrt(104)),'Detached palm');
    if(state.post===1 && !(step==='tone' && tau<5)){
      check(close(distance(s3,e3),37) && close(distance(e3,w3),31.5),'Arm length drift');
    }
    // Orthogonal mirrored local axes keep the big toe on the medial side.
    for(const point of [sole,at]){
      const a=point(1,0,0),b=point(0,1,0),c=point(0,0,1);
      check(close(distance(a,b),Math.SQRT2) && close(distance(b,c),Math.SQRT2) && close(distance(a,c),Math.SQRT2),'Skewed extremity');
      check(close(handedness(point(0,0,0),a,b,c),limb===out.L?-1:1),'Reversed extremity');
    }
    if(limb===out.L && step==='tone' && tau>=5){
      const angle=limb.kneeAngle;
      check(angle>=0 && angle<=180.00001,'Knee angle outside range');
      if(limb.held===1) check(close(distance(a3,k3),46) && close(distance(k3,h3),52),'Leg stretch during lift');
      if(tau>=7.72 && tau<=8.10) check(tone===3?heel[1]>243:close(angle,[95,140,178][tone]),'Popliteal endpoint mismatch');
      if(tau>=12.72 && tau<=13.01) check(tone===3 ? heel[1]>243 : heel[1]<243 && close(angle,180),'Heel endpoint mismatch');
    }
  }
}
for(state of cases){
  assert(model.isValid(state),'Unexpected invalid fixture '+JSON.stringify(state));
  poseTypes.add(state.post===1?'normal':state.v.post);
  const before=JSON.stringify(state);
  for(const action of ['observe','foot','palm','chest','cheek','tone','suck','moro','pupils','observe']){
    kind=action in model.PER ? null : action;
    step=kind ? 'observe' : action;
    side=Number(random()<.5);
    transitions++;
    const start=t+.01+random()*.06;
    model.touch(kind,side,start);
    const length=model.PER[step], count=step==='tone'?96:24;
    const times=Array.from({length:count},(_,n)=>n===0 ? 0 : length*(n+random()*.9)/count);
    if(step==='tone')times.push(7.9,12.8);
    for(tau of times.sort((a,b)=>a-b)){
      t=start+tau;
      sample();
    }
  }
  assert.equal(JSON.stringify(state),before,'Animation changed its input');
}
console.log(JSON.stringify({seed,cases:cases.length,postures:poseTypes.size,transitions,frames,failures:failures.size}));
for(const [name,detail] of failures) console.error(name,JSON.stringify(detail));
if(failures.size) process.exitCode=1;
