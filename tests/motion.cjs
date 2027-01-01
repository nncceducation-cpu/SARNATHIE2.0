// Usage: node tests/motion.cjs [path/to/index.html]
// Run the movement model without the canvas. Screen coordinates are in the
// infant's frame; all thresholds describe this drawing, not clinical norms.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const html=fs.readFileSync(process.argv[2]||path.join(__dirname,'..','index.html'),'utf8');
const model=v=>{let block=(a,b)=>v.slice(v.indexOf(a),v.indexOf(b,v.indexOf(a)));let src=[
v.split("\n").filter(x=>x.startsWith('const D=')||x.startsWith('const dir=')).join("\n"),
block("const P0=", "const faceAtlas="),block("function limb(","const show="),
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
   const {El,palm,e3,w3}=out[k];
   const a=side*(El[0]-200-out.rib)-44,dx=side*(palm[0]-El[0]),dy=palm[1]-El[1];
   const at=' at frame '+i+' ('+loc+' '+k+')';
   assert(Number.isFinite(a+dx+dy+cry),'Invalid pose'+at);
   assert(!(a< -14&&dy>10),'Elbow over sternum with dropped hand'+at);
   assert(!(a< -4&&dx>15&&dy> -12),'Outward turn at the elbow'+at);
   assert(!(dx>17&&dy> -9),'Flared forearm'+at);
   const upper=Math.hypot(a,e3[1]-182-side*26*out.tilt,e3[2]-16+side*22*out.tilt);
   const lower=Math.hypot(...e3.map((v,j)=>w3[j]-v));
   assert(Math.abs(upper-45)<1e-6&&Math.abs(lower-38)<1e-6,'Bone length drift'+at);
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
