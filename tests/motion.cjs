// Usage: node tests/motion.cjs [path/to/index.html]
// Run the movement model without the canvas. Screen coordinates are in the
// infant's frame; all thresholds describe this drawing, not clinical norms.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const html=fs.readFileSync(process.argv[2]||path.join(__dirname,'..','index.html'),'utf8');
const model=v=>{let block=(a,b)=>v.slice(v.indexOf(a),v.indexOf(b,v.indexOf(a)));let src=[
v.split("\n").filter(x=>x.startsWith('const D=')||x.startsWith('const dir=')).join("\n"),
block("const SCARF=","/* ---------- physiology"),block("const P0=", "const faceAtlas="),block("function limb(","const show="),
"const frac=x=>x-Math.floor(x);const E={surface:{id:'surface'}},rhythm={};let settledAt=-1e6,touchState=null,auto=false;",
block("let ampNow=", " const B=breathAt(s,t,E.cb)"),
"return {out,cry:E.cb}};return {run:animateExam,soothe(t){settledAt=t},touch(kind,side,at){touchState=kind?{kind,side,at}:null}}"
].join("\n");return new Function(src)()};
const scenario=loc=>({loc:1,v:{loc},act:1,post:1,resp:1,suck:loc==='hyper'?2:1});
for(const loc of ['alert','hyper']){
 const s=scenario(loc),rig=model(html);
 let cries=0,crying=0,wasCrying=false;
 for(let i=0;i<18000;i++){
  const {out,cry}=rig.run(s,'observe',i/30,7,0,false);
  if(cry>.5){crying++;if(!wasCrying)cries++}
  wasCrying=cry>.5;
  const gap=Math.hypot(...out.L.palm.map((x,j)=>x-out.R.palm[j]));
  assert(gap>18,'Overlapping hands at frame '+i);
  for(const [k,side] of [['L',-1],['R',1]]){
   const {El,palm,s3,e3,w3}=out[k];
   const a=side*(El[0]-s3[0]),dx=side*(palm[0]-El[0]),dy=palm[1]-El[1];
   const at=' at frame '+i+' ('+loc+' '+k+')';
   assert(Number.isFinite(a+dx+dy+cry),'Invalid pose'+at);
   assert(!(a< -14&&dy>10),'Elbow over sternum with dropped hand'+at);
   assert(!(a< -4&&dx>15&&dy> -12),'Outward turn at the elbow'+at);
   assert(!(dx>17&&dy> -9),'Flared forearm'+at);
   assert(Math.abs(s3[0]-200-out.rib-side*41)<1e-6,'Shoulder drift'+at);
   const upper=Math.hypot(...s3.map((v,j)=>e3[j]-v));
   const lower=Math.hypot(...e3.map((v,j)=>w3[j]-v));
   assert(Math.abs(upper-37)<1e-6&&Math.abs(lower-31.5)<1e-6,'Bone length drift'+at);
  }
 }
 if(loc==='alert')assert.equal(cries,0);
 else assert(cries>10&&crying>0&&crying<9000,'Expected intermittent bouts');
 console.log('PASS',loc,18000,'frames,',cries,'cry pulses');
}
const rig=model(html),mild=scenario('hyper');
let start;
for(let i=0;i<240;i++){
 const t=i/30,b=rig.run(mild,'observe',t,7,0,false);
 if(b.cry>.5){start=t;break}
}
assert(start>0);
rig.soothe(start);rig.touch('chest',0,start);
for(let i=1;i<=87;i++){
 const b=rig.run(mild,'observe',start+i/30,7,0,false);
 if(i>26)assert(b.cry<.12,'Soothe did not settle the infant');
}
for(const [mode,patch] of [['observe',{loc:3,act:3}],['observe',{seiz:true}],['suck',{}],['observe',{resp:3}]]){
 const q=model(html),caseState={...mild,...patch};
 for(let j=0;j<360;j++)assert.equal(q.run(caseState,mode,j/30,j/30,0,caseState.loc===3).cry,0);
}
console.log('PASS soothing, seizure, suck, ventilated and coma states');

// Isolate the tremor from spontaneous arm movement and cry by replaying
// the identical timed sequence with only the tremor amplitude muted.
function compareTremor(touch,patch={},mode='observe'){
 const a=model(html),b=model(html.replace('if(tremor){','if(false){'));
 const s={...scenario('hyper'),...patch},frames=[];
 for(let i=0;i<246;i++){
  const t=i/30;
  if(i===0&&touch)for(const sim of [a,b]){
   sim.touch(touch,0,0);
   if(touch==='chest')sim.soothe(0)
  }
  const args=[s,mode,t,touch==='foot'||mode!=='observe'?t:7,0,s.loc===3];
  const A=a.run(...args),B=b.run(...args);
  assert.equal(A.cry,B.cry,'Tremor changed cry');
  const dist=(side,point)=>Math.hypot(...A.out[side][point].slice(0,2).map((v,j)=>v-B.out[side][point][j]));
  frames.push({left:dist('L','palm'),right:dist('R','palm'),foot:dist('R','F'),
   x:A.out.L.palm[0]-B.out.L.palm[0],y:A.out.L.palm[1]-B.out.L.palm[1]})
 }
 return (k='left',start=0,end=9)=>frames.slice(Math.ceil(30*start),Math.ceil(30*end)).map(v=>v[k])
}
const peak=(fn,...args)=>Math.max(...fn(...args));
const burst=compareTremor();
for(const side of ['left','right']){
 assert(peak(burst,side,.65,1.6)>2,'Tremor missing before first cry');
 assert(peak(burst,side,4.8,6.1)>2,'Second tremor missing');
 assert.equal(peak(burst,side,3,4.1),0,'Expected quiet interval');
 assert(peak(burst,side)<5,'Excessive excursion')
}
const x=burst('x',.65,1.65),y=burst('y',.65,1.65);
const reversals=x.filter((v,j)=>j&&x[j-1]*v+y[j-1]*y[j]<0).length;
assert(reversals>=8&&reversals<=11,'Missing rapid oscillation');
assert(peak(burst,'foot')>.7&&peak(burst,'foot')<peak(burst),'Foot movement');
const held=compareTremor('palm');
assert.equal(peak(held,'left',.7,2.2),0);
assert(peak(held,'right',.7,2.2)>2);
assert.equal(peak(compareTremor('chest'),'right',.5,2.7),0);
assert(peak(compareTremor('foot'),'right',3,3.38)>1);
for(const p of [{seiz:true},{resp:3},{loc:3},{act:3},{v:{loc:'alert'}}])
 assert.equal(peak(compareTremor(null,p)),0);
for(const mode of ['tone','moro','suck','pupils'])
 assert.equal(peak(compareTremor(null,{},mode)),0);
console.log('PASS tremor visibility, quiet periods, sole stimulus, palm hold and soothing');

// Maintain the original heel landmarks and graded scarf excursion as
// the arm length changes. Values are coordinates in this illustration.
for(const [tone,state,x,y,scarf] of [
 [0,scenario('alert'),123,241,200],
 [1,{loc:2,v:{post:'distal'},act:2,post:2,resp:2,suck:2},135,188,215],
 [2,{loc:3,v:{post:'frog'},act:3,post:2,resp:3},149,141,226],
 [3,{loc:3,v:{post:'decer'},act:3,post:3,resp:3},137,365,155]
]){
 const m=model(html);
 for(let i=0;i<450;i++){
  const t=i/30,L=m.run(state,'tone',t,t,tone,state.loc===3).out.L;
  assert(L.A.every(Number.isFinite));
  if(i===78)assert(Math.abs(L.El[0]-scarf)<2,'Scarf sign '+tone);
  if(i<309||i>=445)assert(!L.heelLayer,'Unexpected heel layer');
  if(i===378){
   assert(L.heelLayer,'Missing heel layer');
   assert(Math.hypot(L.A[0]-x,L.A[1]-y)<2,'Heel landmark '+tone)
  }
 }
}
console.log('PASS scarf positions and heel-to-ear landmarks in four tone patterns');
