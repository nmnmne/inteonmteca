const assert = require('node:assert/strict');
const model = require('../../assets/inteon/retriever-v1.json');
const brain = require('../../brain.js')(model);
const checks = require('./evaluation.json');
let hit=0, wrong=0, quiet=0, skipped=0;
for(const {text,expected} of checks) {
  const {index,similarity,margin,score} = brain.predict(text);
  if(index===expected) {
    if(expected===-1) quiet++; else hit++;
  } else {
    if(index===-1) skipped++; else wrong++;
    if(process.argv.includes('--detail')) console.log(text,expected,index,...[similarity,margin,score].map(t=>t?.toFixed(2)));
  }
}
console.table({hit,wrong,quiet,skipped});
assert.ok(hit>=44,'Regression in technical question coverage');
assert.equal(wrong,0,'Unexpected answer to a calibration question');
assert.equal(quiet,20,'Unexpected reply to an unsupported question');
assert.equal(brain.lessons.filter(d=>d.source).length,require('./lessons.json').length);
assert.deepEqual(brain.lessons,require('./lessons.json').concat(require('./dialogue.json')));
for(const [i,d] of brain.lessons.entries()){
  if(d.source) assert.equal(new URL(d.source).protocol,'https:');
  for(const q of d.questions) assert.equal(brain.predict(q).index,i,q);
}
