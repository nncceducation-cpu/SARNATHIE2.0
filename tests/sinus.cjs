// Usage: node tests/sinus.cjs [path/to/index.html]
// Run only the monitor section from the supplied source or assembled document.
const assert = require('node:assert/strict');
const file = process.argv[2] || require('node:path').join(__dirname,'..','index.html');
const source = require('node:fs').readFileSync(file, 'utf8');
const start = source.indexOf("const cv=$('mon')");
const end = source.indexOf("addEventListener('resize',size)", start);
assert(start >= 0 && end > start, 'Monitor block not found');
const near = (a,b,msg) => assert(Math.abs(a-b) < 1e-7, msg+' '+a+' vs '+b);
let lines, peakX, totalFrames = 0, totalPeaks = 0;
const ctx = {
  clearRect(){lines=0}, beginPath(){}, moveTo(){}, stroke(){lines++},
  lineTo(x,y){
    assert(Number.isFinite(x+y) && y >= 0 && y <= cv.height, 'Bad trace coordinate');
    if(lines === 1 && Math.abs(y/cv.height-.073) < 1e-7 &&
       (!peakX.length || x-peakX.at(-1) > .01)) peakX.push(x);
  }
};
const cv = {clientWidth:740, clientHeight:156, getContext:()=>ctx};
const vit={key:0};
const {sinusBeat, sinusValue, monitor, rhythm, size}=new Function('$','devicePixelRatio','quiz','pi','vit',
  source.slice(start,end)+';return {sinusBeat,sinusValue,monitor,rhythm,size}')(()=>cv,1,null,0,vit);
for(let hr=64;hr<=205;hr++){
  const b=sinusBeat(0,hr), at=t=>sinusValue(b,t);
  near(b.rr,60/hr,'RR');
  assert(b.pr>=.07 && b.pr<=.14 && b.qt>.13 && b.pr+b.qt<b.rr, 'Timing at '+hr);
  const tPeak=b.pr+b.qt-Math.min(.065,(b.qt-.063)*.42);
  for(const [t,v] of [[-.001,0],[0,0],[.028,.145],[.056,0],[b.pr,0],
    [b.pr+.009,-.095],[b.pr+.023,1],[b.pr+.039,-.2],[b.pr+.054,0],
    [tPeak,.23],[b.pr+b.qt,0],[b.rr,0]]) near(at(t),v,'Waveform at '+hr+' bpm, t='+t);
  let prev=0, crossings=0;
  for(let i=0;i<1000*b.rr;i++){
    const v=at(i*.001);
    assert(v>=-.200001 && v<=1.000001 && Math.abs(v-prev)<.09, 'Extrema or continuity at '+hr);
    if(v>.6 && prev<=.6)crossings++;
    prev=v;
  }
  assert.equal(crossings,1,'R count at '+hr);
}
function draw(t,hr) {
  const last=rhythm.beats.at(-1), priorPatient=rhythm.patient;
  peakX=[];
  const displayed=monitor(t,hr,Math.sin(4*t)), beats=rhythm.beats;
  if(last && priorPatient===rhythm.patient && t>=last.start && t<last.start+last.rr)
    assert.equal(last,beats.at(-1),'Rate change interrupted a beat');
  near(displayed,beats.at(-1).bpm,'Displayed HR');
  assert(beats.at(-1).start<=t && beats.at(-1).start+beats.at(-1).rr>t);
  const span=Math.max(1.32, Math.min(4.6,cv.clientWidth/148));
  const expected=[];
  beats.forEach((b,i)=>{
    if(i)near(b.start,beats[i-1].start+beats[i-1].rr,'Gap between beats');
    const r=b.start+b.pr+.023;
    if(r>=t-span-1e-9 && r<=t+1e-9)expected.push(cv.width*(r-t+span)/span);
  });
  assert.equal(peakX.length,expected.length,'Visible R count at '+t+' seconds');
  expected.forEach((x,i)=>near(peakX[i],x,'R position'));
  totalFrames++;totalPeaks+=peakX.length;
}
for(const width of [165,740]){
  cv.clientWidth=width;
  size();
  for(const hr of [64,100,140,180,200,205]){
    vit.key++;
    for(let i=0;i<=45;i++)draw(i/5,hr);
  }
  vit.key++;
  for(let i=0;i<=110;i++) draw(i*.39,i%3===0?64:i%3===1?205:140+60*Math.sin(i*.57));
  draw(76,190);draw(0,80); // sleep, rewind
}
console.log('PASS',file,'| 142 rates (64-205),',totalFrames,'frames,',totalPeaks,'visible R peaks, 2 widths, 5 and 2.56 fps, rate jumps, suspension and rewind');


// Reproduction of the old 50 ms clock cap. One minute always advances
// 140 cycles even if the renderer only presents 10 frames per second.
for(const fps of [10,15,30]){
  vit.key++;
  draw(0,140);
  let last=rhythm.beats.at(-1),count=0;
  for(let i=1;i<=60*fps;i++){
    draw(i/fps,140);
    const beat=rhythm.beats.at(-1);
    if(last!==beat){count++;last=beat}
  }
  assert.equal(count,140,'Rate drift at '+fps+' fps');
}
console.log('PASS 140 beats in 60 seconds at 10, 15 and 30 fps');
