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
const Army=require('../app/src/main/assets/army_view.js')(T,Motion);
const reserves=Army.formation(Array(32).fill("shield"),Array(12).fill("knight"),null);
assert.equal(reserves.length,45);assert.equal(reserves.filter(x=>x.role==="king").length,1);
assert.equal(new Set(reserves.map(x=>[x.x,x.z].join(","))).size,45);
const parent=new T.Group(),av=Army.create(parent);av.draw(reserves,0);av.sync();
assert.equal(av.witness().rigs.length,45);
assert.ok(av.witness().batches>0&&av.witness().parts>1000);
const before=av.witness().parts;av.draw(reserves,900);av.sync();assert.equal(av.witness().parts,before);
av.draw(reserves,90000,0,90000);av.sync();assert.equal(av.witness().parts,0);
for(let rank=0;rank<77;rank++){
 const start=Army.entry(9,15,rank,0),end=Army.entry(9,15,rank,90000);
 assert.equal(start.x,9);assert.equal(start.z,15);assert.equal(end.visible,false);
 for(let t=0;t<60000;t+=100){const q=Army.entry(9,15,rank,t);if(q.z<=-11.5&&q.z>=-12.8)assert.ok(Math.abs(q.x)<1.67);}
}
const committed={rules:"siege_v5",outcome:"defeat",survivors:1,ram:[[19,0],[20,0],[20,1],[20,2],[20,3]],frames:[],enemy_count:5};
let plan=S.timeline(committed,850,.62);
assert.equal(S.sample(plan,0).route,.95);assert.equal(S.sample(plan,plan.duration).opening,1);
model.update(S.sample(plan,plan.duration),plan.duration);assert(model.doors.every(x=>!x.visible));
plan=S.timeline({...committed,ram:[[20,3],[20,3]],outcome:"victory"},850,.62,77);
assert.equal(S.sample(plan,0).opening,1);assert.equal(S.sample(plan,plan.duration).rush,1);
console.log("COMMITTED_RAM_AND_ARMY_VIEW=PASS carryover, broken gate, 77 queued entrances, shared rig batches");
const mixed=Army.formation(Array.from({length:32},(_,i)=>["infantry","shield","archer","cavalry"][i%4]),Array.from({length:12},(_,i)=>["knight","warlord","executioner","royal_guard"][i%4]),null);
const stage=new T.Group(),view=Army.create(stage);
view.draw(mixed,1234);view.sync();
const batches=stage.children.filter(m=>m.isInstancedMesh&&m.visible),rigs=stage.children.filter(m=>m.isGroup&&m.visible);
let exact=0;const mat=new T.Matrix4();
for(const r of rigs)r.traverseVisible(m=>{
 if(!m.isMesh||m.material.transparent)return;
 assert.equal(m.layers.isEnabled(0),false,"opaque originals must not render twice");
 const b=batches.find(b=>b.geometry===m.geometry&&b.material===m.material);assert.ok(b,"original geometry and material preserved");
 let found=false;for(let i=0;i<b.count;i++){b.getMatrixAt(i,mat);if(mat.elements.every((x,j)=>Math.abs(x-m.matrixWorld.elements[j])<1e-5)){found=true;break;}}
 assert.ok(found,"exact mesh pose retained");exact++;
});
assert.equal(exact,view.witness().parts);assert.ok(batches.length*8<exact);
console.log("SHARED_RIG_GEOMETRY=PASS",exact,"original opaque parts",batches.length,"instanced draw batches");

const cached= view.witness().uploads;view.sync();assert.equal(view.witness().uploads,0);assert.equal(view.witness().rebuilds,0);assert.equal(view.witness().reused,45);
const entries=Array.from({length:77},(_,i)=>({x:(i%8-3.5)*1.65,z:i<9?-5:15+Math.floor(i/8)*1.95}));
const schedule=Army.entryPlan(entries);
for(let i=0;i<entries.length;i++){
 const route=schedule.routes[i],r=entries[i];
 if(i>=2)assert.ok(route.delay+route.gateTime>=schedule.routes[i-2].delay+schedule.routes[i-2].gateTime+Army.ENTRY_GAP-1e-6);
 let prev=Army.entry(r.x,r.z,i,0,route);
 for(let t=50;t<=schedule.duration+50;t+=50){const q=Army.entry(r.x,r.z,i,t,route);assert.ok(Math.hypot(q.x-prev.x,q.z-prev.z)<=Army.ENTRY_SPEED*.05+1e-6);assert.ok(q.speed<=Army.ENTRY_SPEED+1e-6);prev=q;}
 assert.equal(prev.visible,false);
}
console.log("ENTRY_SPEED_AND_CACHE=PASS 77 distance-capped routes, gate spacing, unchanged matrix uploads 0 of",cached);
const Policy=require('../app/src/main/assets/presentation.js');
for(const refresh of [60,90,120,144]){
 for(const p of Policy.profiles){
   const gate=Policy.frameGate();let frames=0;
   for(let i=0;i<refresh*10;i++)frames+=Number(gate.accept(i*1000/refresh,p.fps));
   assert.ok(Math.abs(frames-p.fps*10)<=2,refresh+" "+p.name+" "+frames);
 }
}
const gate=Policy.frameGate();assert.equal(gate.accept(0,30),true);assert.equal(gate.accept(5,30),false);assert.equal(gate.accept(1000,30),true);assert.equal(gate.accept(1001,30),false);gate.reset();assert.equal(gate.accept(1001,30),true);
console.log("FRAME_BUDGET=PASS 30/60 FPS targets across 60/90/120/144 Hz callbacks, no catch-up burst");
const victim=Motion.create(new T.Group(),0);
Motion.pose(victim,{fall:1,casualty:"arm",crawlTime:800});assert.equal(victim.lostArm.visible,true);assert.equal(victim.arms[0].upper.visible,false);
Motion.pose(victim,{fall:1,casualty:null});assert.equal(victim.lostArm.visible,false);assert.equal(victim.arms[0].upper.visible,true);
const fixture={units:[[0,"infantry",20],[1,"infantry",20],[0,"shield",20],[1,"infantry",20],[0,"infantry",20],[1,"infantry",20]],frames:[]};
for(let i=0;i<60;i++)fixture.frames.push([[[0,0,20],[1.4,0,20],[0,2,20],[1.4,2,20],[0,4,i>=46?0:20],[1.4,4,20]],[]]);
fixture.frames[6][1]=[[0,1,0],[1,0,2]];
// Round index 23 + shield index 2 is not divisible by 3, choose 22.
fixture.frames[23][1]=[[2,3,4]];
fixture.frames[46][1]=[[5,4,20]];
const picked=Policy.highlights(fixture,[null,null,null,null,{killer:5},null],850);
assert.equal(picked.length,3);assert.deepEqual(picked.map(e=>e.kind),["parry","bash","finish"]);assert.equal(picked[2].a,5);
assert.equal(Policy.highlights(fixture,[],850,0).length,0);
for(const e of picked){assert.equal(Policy.cameraWeight(e,e.start),0);assert.equal(Policy.cameraWeight(e,e.center),1);assert.equal(Policy.cameraWeight(e,e.end),0);}
console.log("HIGHLIGHT_POLICY=PASS three real event types, both sides, timing, effect reset");
for(const e of picked){assert.ok(e.rounds.includes(e.k));assert.ok(e.end-e.start>=3000);}
const crowded=structuredClone(fixture);crowded.frames[6][1].push([2,1,1]);
assert.ok(!Policy.highlights(crowded,[],850).some(e=>e.k===5));
const adjacent=structuredClone(fixture);adjacent.frames[7][1]=[[1,0,2]];
assert.ok(Policy.highlights(adjacent,[],850).find(e=>e.k===5).rounds.includes(6));
for(const t of [0,.27,.62,1])assert.equal(Policy.contactPhase(t),t);
for(let i=1;i<=1000;i++)assert.ok(Policy.contactPhase(i/1000)>=Policy.contactPhase((i-1)/1000));
assert.ok(Policy.contactPhase(.62)-Policy.contactPhase(.52)<.10);
const stains=Policy.bladeHistory(fixture,[0,1,0,0,0,0]);
assert.equal(stains[5][1],1);assert.equal(stains[6][1],2);assert.equal(stains[6][0],0);assert.equal(stains[23][2],0);assert.equal(stains[46][5],1);
assert.ok(Policy.stain(1,2000,"arm").spread>Policy.stain(1,2000,null).spread||Policy.stain(1,4000,"arm").spread>Policy.stain(1,4000,null).spread);
assert.equal(new Set(Array.from({length:6},(_,i)=>Policy.stain(i,900,null).shape)).size,6);
assert.ok(Math.abs((1-Policy.cameraAlpha(100))-(1-Policy.cameraAlpha(50))**2)<1e-12);
assert.equal(Policy.cameraAlpha(0),0);
console.log("BUILD16_PRESENTATION=PASS isolated committed highlights, adjacent exchange, monotonic contact timing, blade history, varied stain, delta-time camera");

// Build 18: rally positions are unique and never overlap the reserve ranks.
for(const n of [0,3,16,31,32]){
 const slots=Army.formation(Array(n).fill("infantry"),[],null).filter(r=>r.kind==="reserve").map(r=>[r.x,r.z].join(","));
 for(let j=0;j<32;j++){
  const goal=Army.rallySlot(n,j),str=goal.join(",");assert(!slots.includes(str));slots.push(str);
  const start=[0,10],q=Army.rallyPose(start,goal,0,0),end=Army.rallyPose(start,goal,60000,0);
  assert.deepEqual([q.x,q.z],start);assert.deepEqual([end.x,end.z],goal);assert.equal(end.moving,false);
 }
}
const rushModel=S.create(new T.Group()),startZ=[];
rushModel.update({phase:"rush",route:1,stroke:0,opening:1,rush:0,rushElapsed:0,committed:true},0);
rushModel.crew.forEach(c=>startZ.push(c.g.position.z));
rushModel.update({phase:"rush",route:1,stroke:0,opening:1,rush:.05,rushElapsed:450,committed:true},450);
assert.notEqual(rushModel.crew[0].g.position.z,startZ[0]);assert.equal(rushModel.crew[3].g.position.z,startZ[3]);
rushModel.update({phase:"rush",route:1,stroke:0,opening:1,rush:1,rushElapsed:10000,committed:true},10000);
assert(rushModel.crew.every(c=>!c.g.visible&&c.g.position.z<S.GATE_Z));
const noisy=structuredClone(fixture);noisy.rules="siege_v6";noisy.frames[6][1].push([2,1,1]);assert(!Policy.highlights(noisy,[],850).some(e=>e.k===5));
const ordinary=structuredClone(fixture);ordinary.rules="siege_v6";ordinary.frames[6][1]=[[0,1,1],[1,0,2]];assert(!Policy.highlights(ordinary,[],850).some(e=>e.k===5));
console.log("BUILD18_RALLY_CREW_HIGHLIGHTS=PASS unique rally slots, staggered release, quality filters");
