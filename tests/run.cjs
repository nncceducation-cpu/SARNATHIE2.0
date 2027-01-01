// From a checkout of bedside-simulation run node tests/run.cjs [path/to/index.html] [seed] [rounds].
// A seed is printed before any simulation so that failures can be replayed.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {spawnSync} = require('node:child_process');
const file = path.resolve(process.argv[2] || path.join(__dirname, '..', 'index.html'));
const seed = Number(process.argv[3] ?? (Date.now() >>> 0));
const rounds = Number(process.argv[4] ?? 1);
assert(Number.isInteger(seed) && seed >= 0 && seed <= 4294967295);
assert(Number.isInteger(rounds) && rounds > 0 && rounds <= 30);
console.log('Sarnat simulator test seed',seed);
const src = fs.readFileSync(file, 'utf8');
const code = src.split('<script>')[1].split('</script>')[0];
new Function(code); // validate syntax without running the page
const times = JSON.parse(code.match(/const guideTimes=(\{[^\n]+\});/)[1]);
const ids = Object.keys(times);
assert(ids.length>=54 && ids.includes('right9') && ids.includes('qheel') && ids.includes('qarm'));
let edge=0;
for (const [name,[start,duration]] of Object.entries(times)){
 assert(start>edge && duration>0 && duration<=10, 'Time bounds for '+name);
 edge=start+duration;
}
const mp3=code.match(/const guideAudio='([^']+)';/)[1];
if(mp3!=='INSERT_AUDIO'){
 const bytes=Buffer.from(mp3,'base64');
 assert(bytes.subarray(0,3).toString()==='ID3' || bytes[0]===255,'Missing voice track');
 assert(bytes.length>=edge*7900,'Narration shorter than final cue');
}else console.log('Source-only run. Embedded MP3 size not tested.');
const start = code.indexOf('function guideCase('), end=code.indexOf('function queueClips(',start);
assert(start>0 && end>start);
const itemStart=code.indexOf('const ITEMS='),itemEnd=code.indexOf('/* ---------- table icons',itemStart);
const model = new Function(code.slice(itemStart,itemEnd)+'\n'+code.match(/const TONE=s=>[^;]+;/)[0]+
 '\nlet quiz=null,step="observe",touchState=null,auto=false;\n'+code.slice(start,end)+
 '\nreturn {QUIZ,PRESET,set(s,q,t,a){step=s;quiz=q;touchState=t;auto=a},guideCase,guideAction}')();
const cases=[...model.PRESET.map(x=>x.s),...model.QUIZ];
for (const s of cases){
 for(const [step,time,expected] of [['observe',1,'qfoot'],['tone',1,'qarm'],['tone',6,'qleg'],['tone',11,'qheel'],['suck',1,'qsuck'],['moro',1,'qmoro'],['pupils',1,'qeye']]){
  model.set(step,{checked:false},null,true);
  assert.deepEqual(model.guideCase(s),['test'],'Unscored case disclosed');
  assert.deepEqual(model.guideAction(s,time),[expected],'Quiz hint disclosed result for '+step);
  model.set(step,null,null,true);
  for(const id of [...model.guideCase(s),...model.guideAction(s,time)])assert(ids.includes(id),'Missing audio for '+id)
 }
}
console.log('PASS audio timing map and quiz prompt masking');
function run(name,...args){
 const result=spawnSync(process.execPath,[path.join(__dirname,name+'.cjs'),file,...args.map(String)],{stdio:'inherit',timeout:180000});
 if(result.error)throw result.error;
 assert.equal(result.status,0,name+' failed, args '+JSON.stringify(args));
}
run('sinus');
run('motion');
for(let i=0;i<rounds;i++){
 const current=(seed+Math.imul(i,0x9e3779b9))>>>0;
 console.log('Round',i+1,'seed',current);
 run('scenarios',current,750);
 run('stress',current,104)
}
console.log('PASS automated software checks. Clinical interpretation requires separate review.');
