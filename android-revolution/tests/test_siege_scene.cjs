const assert=require('node:assert/strict');
const T=require('../app/src/main/assets/vendor/three.min.js');
const Motion=require('../app/src/main/assets/swordplay.js')(T);
const S=require('../app/src/main/assets/siege_scene.js')(T,Motion);
const make=(counts,outcome='victory',rules='siege_v1',blocked=false)=>({rules,outcome,deployed:2,enemy_count:8,enemies:counts.at(-1),survivors:2,frames:counts.map(n=>[Array.from({length:10},(_,i)=>[blocked?0:4,blocked?9:0,i<2+n?1:0]),[]])});
const tl=S.timeline(make([8,7,6,5,4,3,1,0]),2000,.5);
assert.equal(tl.start,3000);assert.equal(tl.half,7000);assert.equal(tl.below,9000);
assert(S.sample(tl,1000).route>0);assert(S.sample(tl,2999).route>0);
assert(tl.hit>=tl.half);assert.equal(S.sample(tl,tl.hit).stroke,1);
const fast=S.timeline(make([8,0]),2000,.5);
assert(fast.hit>10000);assert(fast.open>=fast.hit+2500);
for(const plan of [tl,fast]){
 let last=0;
 for(let t=0;t<=plan.duration;t+=50){const route=S.sample(plan,t).route;assert(route>=last-1e-10);assert((route-last)*(S.RAM_START-S.RAM_END)<=1.85001*.05);last=route}
 assert.equal(S.sample(plan,plan.open-1).opening,0);assert.equal(S.sample(plan,plan.open+1350).opening,1);assert.equal(S.sample(plan,plan.duration).rush,1);
}
const blocked=S.timeline(make([8,7,6,5,4,3,1,0],'victory','siege_v1',true),2000,.5);
assert(S.sample(blocked,3000).route<S.sample(tl,3000).route);
for(const report of [make([8,6,4,3],'defeat'),make([8,6,4,3],'victory','old')]){
 const plan=S.timeline(report,2000,.5);assert.equal(plan.cleared,false);assert.equal(S.sample(plan,100000).opening,0);
}
const model=S.create(new T.Group());
for(let t=0;t<tl.duration;t+=500){model.update(S.sample(tl,t),t);assert.equal(model.ram.position.x,0)}
model.update(S.sample(tl,0),0);assert.equal(model.ram.position.z,S.RAM_START);
model.update(S.sample(tl,tl.hit),tl.hit);assert.equal(model.ram.position.z,S.RAM_END);assert(model.beam.position.z<0);
model.update(S.sample(tl,tl.duration),tl.duration);assert(model.doors[0].rotation.y>1);assert(model.doors[1].rotation.y< -1);
assert(model.crew.every(x=>x.g.position.z<S.GATE_Z));
console.log('SIEGE_TIMELINE=PASS continuous crawl, pressure, speed cap, fast crossing, loss, legacy, straight path and crew entry');

const long=S.timeline(make([8,7,6,5,4,3,3,3,3,2,2,1,1,1,0]),2000,.5);
assert(long.hit<long.fieldEnd);assert(long.open+1350<long.fieldEnd);
assert.equal(S.sample(long,long.open+1350).phase,"breached");
assert.equal(S.sample(long,long.open+1350).rush,0);
assert.equal(S.sample(long,long.rushStart+500).phase,"rush");
console.log("BREACH_CONCURRENT_WITH_COMBAT=PASS");
const Army=require('../app/src/main/assets/army_view.js')(T);
const reserves=Army.formation(Array(32).fill("shield"),Array(12).fill("knight"),null);
assert.equal(reserves.length,45);assert.equal(reserves.filter(x=>x.role==="king").length,1);
assert.equal(new Set(reserves.map(x=>[x.x,x.z].join(","))).size,45);
const parent=new T.Group(),av=Army.create(parent);av.draw(reserves,0);
assert.equal(parent.children.length,7);
const before=parent.children.map(x=>x.count);av.draw(reserves,900);assert.deepEqual(parent.children.map(x=>x.count),before);
av.draw(reserves,30000,0,30000);assert.equal(parent.children.reduce((n,x)=>n+x.count,0),0);
for(let rank=0;rank<77;rank++){
 const start=Army.entry(9,15,rank,0),end=Army.entry(9,15,rank,40000);
 assert.equal(start.x,9);assert.equal(start.z,15);assert.equal(end.visible,false);
 for(let t=0;t<40000;t+=100){const q=Army.entry(9,15,rank,t);if(q.z<=-11.5&&q.z>=-12.8)assert.ok(Math.abs(q.x)<1.67);}
}
const committed={rules:"siege_v5",outcome:"defeat",survivors:1,ram:[[19,0],[20,0],[20,1],[20,2],[20,3]],frames:[],enemy_count:5};
let plan=S.timeline(committed,850,.62);
assert.equal(S.sample(plan,0).route,.95);assert.equal(S.sample(plan,plan.duration).opening,1);
model.update(S.sample(plan,plan.duration),plan.duration);assert(model.doors.every(x=>!x.visible));
plan=S.timeline({...committed,ram:[[20,3],[20,3]],outcome:"victory"},850,.62,77);
assert.equal(S.sample(plan,0).opening,1);assert.equal(S.sample(plan,plan.duration).rush,1);
console.log("COMMITTED_RAM_AND_ARMY_VIEW=PASS carryover, broken gate, 77 queued entrances, 7 instanced batches");
