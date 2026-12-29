const assert=require("node:assert/strict"),T=require("../app/src/main/assets/vendor/three.min.js");
const M=require("../app/src/main/assets/swordplay.js")(T),scene=new T.Scene(),pair=[M.create(scene,0),M.create(scene,1)];
const paint=(mode,t)=>{const f=M.labFrame(pair,mode,t);scene.updateMatrixWorld(true);return f};
const events={parry:[[.27,"bind"],[.62,"thrust"]],shield:[[.43,"shield"]],bash:[[.43,"bash"]],finish:[[.47,"neck"]],slash:[[.48,"body"]],overhead:[[.51,"body"]],thrust:[[.48,"thrust"]]};
let worst=0,samples=0,minRoot=Infinity;
const witness=()=>pair.map(r=>({root:r.g.position.toArray(),body:r.body.position.toArray(),rot:r.body.rotation.toArray(),head:r.head.visible,lost:r.lostHead.visible,weapon:r.sword.visible,
  parts:[r.sword,r.shield,r.lostHead,...r.arms.flatMap(a=>[a.hand,a.joint]),...r.legs.flatMap(l=>[l.knee,l.boot])].map(m=>[m.position.toArray(),m.quaternion.toArray()])}));
for(const mode of M.labModes){
 assert.ok(M.labDuration(mode)>=2800);
 for(const [t,expected] of events[mode]){
  const f=paint(mode,t);assert.equal(f.event,expected);assert.ok(f.point);
  for(const err of f.errors){worst=Math.max(worst,err);assert.ok(err<.13,mode+" contact error "+err)}
 }
 for(let i=0;i<=300;i++){
  const u=i/300;paint(mode,u);samples++;
  const separation=pair[0].g.position.distanceTo(pair[1].g.position);minRoot=Math.min(minRoot,separation);assert.ok(separation>.73);
  for(const r of pair){
   for(const arm of r.arms){assert.ok(Math.abs(arm.upper.scale.y-.285)<1e-6);assert.ok(Math.abs(arm.lower.scale.y-.29)<1e-6)}
   for(const leg of r.legs){assert.ok(Math.abs(leg.upper.scale.y-.337)<1e-6);assert.ok(Math.abs(leg.lower.scale.y-.337)<1e-6)}
   for(const m of [r.body,r.torso,r.sword,...r.legs.map(l=>l.boot)])assert.ok(m.position.toArray().every(Number.isFinite));
  }
  if(i%30===0){const exact=witness();paint(mode,1-u);paint(mode,u);assert.deepEqual(witness(),exact,mode+" deterministic seek at "+u);}
 }
 paint(mode,0);assert.ok(pair.every(r=>r.head.visible&&!r.lostHead.visible&&r.sword.visible));
}
paint("parry",.27);const before=pair[1].torso.position.y;paint("parry",.50);assert.ok(pair[1].torso.position.y<before-.10,"parried enemy slumps after contact");
const dropped=paint("parry",1).drop;assert.ok(dropped&&Math.abs(dropped.pos.y-.045)<1e-8);assert.equal(paint("parry",0).drop,null);paint("parry",1);assert.ok(!pair[1].sword.visible&&Math.abs(pair[1].body.rotation.z)>1.4);
paint("shield",.43);assert.equal(pair[1].shield.visible,true);const braced=pair[1].g.position.z;
paint("shield",.77);assert.ok(Math.abs(pair[1].g.position.z-braced)<.1,"block does not knock defender away");
paint("bash",.43);assert.equal(pair[0].shield.visible,true);const atBash=pair[1].g.position.z;
paint("bash",.76);assert.ok(pair[1].g.position.z-atBash>.5,"bash visibly moves receiver back");
paint("finish",.469999);assert.ok(pair[1].head.visible);const head=pair[1].head.localToWorld(new T.Vector3(0,.02,0));
paint("finish",.47);assert.ok(!pair[1].head.visible&&pair[1].lostHead.visible);assert.ok(pair[1].lostHead.getWorldPosition(new T.Vector3()).distanceTo(head)<.001,"detachment starts at head, not a teleport");
paint("finish",1);assert.ok(pair[1].lostHead.visible&&pair[1].lostHead.position.y<.2);
paint("shield",0);assert.ok(pair[1].head.visible&&!pair[1].lostHead.visible);
console.log("COMBAT_LAB_TRACKS=PASS",samples,"paired samples; 8 contact events; worst contact",worst,"minimum root separation",minRoot,"fixed limb lengths, phase/reaction ordering, reverse seek and reset");
