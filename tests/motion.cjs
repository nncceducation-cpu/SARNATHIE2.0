// Usage: node tests/motion.cjs [path/to/index.html]
// Run the movement model without the canvas. Screen coordinates are in the
// infant's frame; all thresholds describe this drawing, not clinical norms.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const html=fs.readFileSync(process.argv[2]||path.join(__dirname,'..','index.html'),'utf8');
const model=v=>{let block=(a,b)=>v.slice(v.indexOf(a),v.indexOf(b,v.indexOf(a)));let src=[
v.split("\n").filter(x=>x.startsWith('const D=')||x.startsWith('const dir=')).join("\n"),
block("const SCARF=","/* ---------- physiology"),block("const P0=", "const faceAtlas="),block("const legDot=","const show="),
"const frac=x=>x-Math.floor(x);const E={surface:{id:'surface'}},rhythm={};let settledAt=-1e6,touchState=null,auto=false;",
block("let ampNow=", " const B=breathAt(s,t,E.cb)"),
"return {out,cry:E.cb}};return {run:animateExam,soothe(t){settledAt=t},touch(kind,side,at){touchState=kind?{kind,side,at}:null}}"
].join("\n");return new Function(src)()};
const scenario=loc=>({loc:1,v:{loc},act:1,post:1,resp:1,suck:loc==='alert'?1:2});
const bouts={};
for(const loc of ['alert','hyper','irrit','quiet']){
 const s=loc==='quiet'?{...scenario('hyper'),quietAlert:true}:scenario(loc),rig=model(html);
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
 bouts[loc]={cries,crying};
 if(loc==='alert'||loc==='quiet')assert.equal(cries,0);
 else assert(cries>10&&crying>0&&crying<(loc==='irrit'?14000:9000),'Expected intermittent bouts');
 console.log('PASS',loc,18000,'frames,',cries,'cry pulses');
}
assert(bouts.irrit.cries>bouts.hyper.cries&&bouts.irrit.crying>bouts.hyper.crying,'Irritable case should cry more frequently');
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
for(const variant of [{v:{loc:'irrit'}},{quietAlert:true}]){
 const tremor=compareTremor(null,variant);
 for(const side of ['left','right']){
  assert(peak(tremor,side,.65,1.6)>2,'Mild tremor missing');
  assert.equal(peak(tremor,side,3,4.1),0,'Missing quiet interval')
 }
 const calm=compareTremor('chest',variant);
 assert.equal(peak(calm,'right',.5,1.15),0,'Settling response missing');
 if(!variant.quietAlert)assert(peak(calm,'right',1.85,2.2)>1,'Irritable case should settle briefly')
}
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

// 3-D landmark tests. The navel is at y=243 in this illustration.
// Check the calcaneus, not the toes or the examiner's contact point.
const minus=(a,b)=>a.map((v,i)=>v-b[i]);
const dot=(a,b)=>a.reduce((sum,x,j)=>sum+x*b[j],0);
const len=a=>Math.hypot(...a);
const angle=(a,b)=>180/Math.PI*Math.acos(Math.min(1,Math.max(-1,dot(a,b)/len(a)/len(b))));
const close=(a,b,e=1e-6)=>Math.abs(a-b)<e;
let poses=0;
for(const [tone,state,scarf,limit,range] of [
 [0,scenario('alert'),200,95,[201,217]],
 [0,scenario('hyper'),200,95,[201,217]],
 [1,{loc:2,v:{post:'distal'},act:2,post:2,resp:2,suck:2},215,140,[179,196]],
 [2,{loc:3,v:{post:'frog'},act:3,post:2,resp:3},226,178,[147,163]],
 [3,{loc:3,v:{post:'decer'},act:3,post:3,resp:3},155,null,[365,401]]
]){
 const m=model(html),fps=60;
 let last=null,crossings=0,stableKnee;
 for(let i=0;i<15*fps;i++){
  const t=i/fps,L=m.run(state,'tone',t,t,tone,state.loc===3).out.L;
  if(i===156)assert(Math.abs(L.El[0]-scarf)<2,'Scarf sign '+tone);
  if(t<5){assert(!L.heelLayer);continue}
  const at=' (tone '+tone+', time '+t+')';
  const shin=minus(L.a3,L.k3),thigh=minus(L.h3,L.k3);
  const joint=angle(thigh,shin);
  assert(close(joint,L.kneeAngle,.00001),'Wrong knee angle'+at);
  const base=L.sole(0,0,0),toe=L.sole(0,28,0);
  const lateral=minus(L.sole(1,0,0),base),forward=minus(L.sole(0,1,0),base),top=minus(L.sole(0,0,1),base);
  assert([lateral,forward,top].every(v=>close(len(v),1)),'Foot scaling'+at);
  assert(close(dot(lateral,forward),0)&&close(dot(top,lateral),0)&&close(dot(top,forward),0),'Foot distortion'+at);
  assert(close(len(minus(L.heel,toe)),29),'Foot length'+at);
  assert(len(minus(L.a3,L.heel))<7,'Detached heel'+at);
  if(last){
   assert(angle(last.forward,forward)<9&&angle(last.lateral,lateral)<9,'Foot rotation jump'+at);
   assert(len(minus(last.toe,toe))<9,'Toe jump'+at);
   if(t>=10&&(last.heel[1]<243)!==(L.heel[1]<243))crossings++
  }
  if(t%5>=.65&&t%5<=4.64){
   assert(close(len(thigh),52)&&close(len(shin),46),'Stretch during exam'+at);
   assert(Math.hypot(shin[0],shin[1])>18,'Collapsed shin'+at)
  }
  if(t>=6.70&&t<=8.83){
   stableKnee=stableKnee||L.k3;
   assert(len(minus(stableKnee,L.k3))<1e-5,'Thigh moving during knee extension'+at);
   if(tone===3){assert(L.heel[1]>360&&joint>154,'Rigid leg forced into flexion'+at)}
   else assert(close(angle(shin,forward),82),'Ankle did not follow shin'+at);
   if(tone!==3&&t>=7.71&&t<=8.12)assert(close(joint,limit,.00001),'Popliteal endpoint'+at)
  }
  if(t>=10&&L.heel[1]<243){
   assert(tone!==3&&joint>179.99,'Bent knee past the navel'+at);
   assert(close(angle(shin,forward),71,8),'Foot turned back toward the knee'+at);
  }
  if(t===8||t===13)assert(L.heelLayer,'Missing ankle overlay'+at);
  if(t===13)assert(L.heel[1]>range[0]&&L.heel[1]<range[1],'Heel landmark'+at);
  last={toe,forward,lateral,heel:L.heel};poses++
 }
 assert.equal(crossings,tone===3?0:2,'Cross the navel once in each direction')
}
console.log('PASS',poses,'leg poses, fixed segment lengths, foot alignment, knee angles and heel landmarks');
