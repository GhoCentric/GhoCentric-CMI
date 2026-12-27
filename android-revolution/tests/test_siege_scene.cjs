const assert=require('node:assert/strict');
const T=require('../app/src/main/assets/vendor/three.min.js');
const Motion=require('../app/src/main/assets/swordplay.js')(T);
const S=require('../app/src/main/assets/siege_scene.js')(T,Motion);
const make=(counts,outcome='victory',rules='siege_v1')=>({rules,outcome,deployed:2,enemy_count:8,enemies:counts.at(-1),survivors:2,frames:counts.map(n=>[Array.from({length:10},(_,i)=>[0,0,i<2+n?1:0]),[]])});
const tl=S.timeline(make([8,7,6,5,4,3,1,0]),2000,.5);
assert.equal(tl.start,3000);assert.equal(tl.half,7000);assert.equal(tl.hit,7000);assert.equal(tl.below,9000);
assert.equal(S.sample(tl,2999).route,0);assert.equal(S.sample(tl,3000).phase,'approach');
assert(S.sample(tl,5000).route>0);assert.equal(S.sample(tl,7000).stroke,1);
assert.equal(S.sample(tl,8000).stroke,0);assert(S.sample(tl,9500).stroke>0);
assert.equal(S.sample(tl,tl.open-1).opening,0);assert.equal(S.sample(tl,tl.open+1350).opening,1);
assert.equal(S.sample(tl,tl.duration).rush,1);
const fast=S.timeline(make([8,0]),2000,.5);
assert.equal(fast.hit-fast.start,1750);assert(fast.open>=fast.hit+1500);
for(const report of [make([8,6,4,3],'defeat'),make([8,6,4,3],'victory','old')]){
 const plan=S.timeline(report,2000,.5);assert.equal(plan.cleared,false);assert.equal(S.sample(plan,100000).opening,0);
}
const model=S.create(new T.Group());
model.update(S.sample(tl,0),0);assert.equal(model.ram.position.z,S.RAM_START);
model.update(S.sample(tl,tl.hit),tl.hit);assert.equal(model.ram.position.z,S.RAM_END);assert(model.beam.position.z<0);
model.update(S.sample(tl,tl.duration),tl.duration);assert(model.doors[0].rotation.y>1);assert(model.doors[1].rotation.y< -1);
assert(model.crew.every(x=>x.g.position.z<S.GATE_Z));
console.log('SIEGE_TIMELINE=PASS thresholds, fast crossing, loss, legacy, geometry and crew entry');
