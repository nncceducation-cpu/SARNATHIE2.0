// Usage: node tests/scenarios.cjs [path/to/index.html] [seed] [selection count]
// Tests the simulator's published scoring rules, not their clinical validity.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const html = fs.readFileSync(process.argv[2] || path.join(__dirname, '..', 'index.html'), 'utf8');
const start = html.indexOf('const ITEMS='), end = html.indexOf('/* ---------- table icons', start);
assert(start >= 0 && end > start, 'Unable to locate the scoring code');
// Exercise the actual implementation, including selection and override state.
const model = new Function(html.slice(start, end) + `
  let S;
  return {KEYS,OPTS,VAR,PRESET,QUIZ,mk,stage,buildValid,isValid,ALL,softHits,
    pick,goBack,override,clearOverride,fromIdx,toIdx,
    load(s){ S=clone(s);allow=new Set();pending=null;notes=[] },
    get exam(){return S},get question(){return pending},get notes(){return notes}}
`)();
const {KEYS,OPTS,VAR,PRESET,QUIZ,mk,stage,buildValid,isValid,ALL,fromIdx,toIdx}=model;
const seed = Number(process.argv[3] || 4728061) >>> 0;
const clicks = Number(process.argv[4] || 2000);
assert(Number.isSafeInteger(clicks) && clicks >= 1);
let state=seed;
function random(n) {
  state=(Math.imul(1664525,state)+1013904223)>>>0;
  return Math.floor(state*n/4294967296);
}
assert.deepEqual(KEYS,['loc','act','post','tone','suck','moro','hr','resp','pup']);
const values = s => KEYS.map(k => s[k]).join('');
function rubric(s) {
  const reflex=s.suck>s.moro?s.suck:s.moro;
  const autonomic=[s.hr,s.resp,s.pup].sort().pop();
  const c=[s.loc,s.act,s.post,s.tone,reflex,autonomic];
  const counts=[0,0,0,0];
  for (const code of c) counts[code]++;
  const nM=counts[2], nS=counts[3], n=6-counts[1];
  let g=0;
  if(n>=3) {
    if(nS===nM)g=s.loc===3?3:2;
    else g=nS>nM?3:2;
  } else if(n>0 || (s.loc===1 && ['hyper','irrit'].includes(s.v.loc))) g=1;
  return {g,n,nM,nS,c};
}
function check(s) {
  const expected=rubric(s), actual=stage(s);
  if(expected.g!==actual.g || expected.n!==actual.n || expected.nM!==actual.nM ||
     expected.nS!==actual.nS || expected.c.join('')!==actual.c.join('')) {
    assert.deepEqual(actual,expected,JSON.stringify(s));
  }
  return actual.g;
}
const groups=[0,0,0,0];
for(let i=0;i<3**9;i++) {
  const digits=i.toString(3).padStart(9,'0').split('').map(d=>1+Number(d));
  const s=mk(digits);
  assert.equal(values(s),digits.join(''));
  const g=check(s);
  groups[g]++;
  s.seiz=true;
  assert.equal(check(s),g,'Seizure must be flagged separately');
}
console.log('PASS 19683 row combinations, with and without seizure. Stage totals:',groups.join('/'));
assert.deepEqual(PRESET.map(p=>values(p.s)),['111111111','111121111','222222222','333333333']);
assert.deepEqual(QUIZ.map(values),['111111111','222222112','111121111','333333333','221221111','332332232','121211111']);
assert.deepEqual(PRESET.map(p=>check(p.s)),[0,1,2,3]);
assert.deepEqual(QUIZ.map(check),[0,2,1,3,2,3,1]);
for(const s of [...PRESET.map(p=>p.s),...QUIZ]){
  assert(isValid(s),JSON.stringify(s));
  const scored=mk(KEYS.map(k=>s[k]));
  assert.equal(check(scored),stage(s).g,'A perfect nine-row answer must match the case stage');
}
assert.equal(PRESET[1].s.v.loc,'hyper');
assert.equal(QUIZ[2].v.loc,'irrit');
assert.equal(check({...PRESET[1].s,quietAlert:true}),1);
console.log('PASS 4 presets, additional quiet presentation and 7 quiz keys');
for(const key of KEYS){
  const choices=[];
  for(const code of [1,2,3]){
    const variants=VAR[key]?.[code];
    if(variants)for(const [name] of variants)choices.push([code,name]);
    else choices.push([code]);
  }
  assert.deepEqual(OPTS[key],choices,'Mismatch between UI and solver choices for '+key);
}
const strict=buildValid(), permitted=buildValid(ALL);
const indexes=[strict,permitted].map(arr=>new Set(arr.map(ix=>ix.join(''))));
assert.equal(strict.length,indexes[0].size);
assert.equal(permitted.length,indexes[1].size);
const total=KEYS.reduce((n,k)=>n*OPTS[k].length,1);
let strictCount=0, permittedCount=0;
for(let i=0;i<total;i++){
  let j=i;
  const ix=KEYS.map(k=>{const n=OPTS[k].length, digit=j%n;j=Math.floor(j/n);return digit});
  const key=ix.join(''), s=fromIdx(ix);
  check(s);
  assert.equal(toIdx(s).join(''),key);
  const a=isValid(s), b=isValid(s,ALL);
  assert.equal(a,indexes[0].has(key));
  assert.equal(b,indexes[1].has(key));
  assert(!a||b);
  strictCount+=Number(a);permittedCount+=Number(b);
}
console.log('PASS',total,'variant combinations,',strictCount,'strict,',permittedCount,'including overrides');
let repairs=0, promptCount=0, retained=0;
const initial=JSON.stringify([PRESET,QUIZ]);
for(let i=0;i<clicks;i++){
  const s=fromIdx(strict[random(strict.length)]);
  s.seiz=Boolean(random(2));
  model.load(s);
  const k=KEYS[random(KEYS.length)];
  const [c,v]=OPTS[k][random(OPTS[k].length)];
  const explicit=Boolean(v && random(2));
  const context='seed '+seed+', step '+i+': '+values(s)+' -> '+k+' '+c+' '+(explicit?v:'');
  const choose=()=>model.pick(k,c,explicit?v:undefined);
  choose();
  if(model.question){
    promptCount++;
    assert.deepEqual(model.exam,s,context);
    model.goBack();
    assert.equal(model.question,null,context);
    assert.deepEqual(model.exam,s,context);
    choose();
    assert(model.question,context);
    model.override();
    retained++;
  }
  assert(isValid(model.exam),context);
  assert.equal(model.exam[k],c,context);
  if(explicit)assert.equal(model.exam.v[k],v,context);
  assert.equal(model.exam.seiz,s.seiz,context);
  const changes=KEYS.filter((row,j)=>row!==k&&toIdx(s)[j]!==toIdx(model.exam)[j]);
  assert.deepEqual(model.notes.map(o=>o.k),changes,context);
  if(changes.length)repairs++;
  check(model.exam);
  model.clearOverride();
  assert(isValid(model.exam),context);
  check(model.exam);
}
assert.equal(JSON.stringify([PRESET,QUIZ]),initial);
console.log('PASS seed',seed,':',clicks,'selections,',repairs,'repairs,',promptCount,'cancels,',retained,'overrides and resets');
