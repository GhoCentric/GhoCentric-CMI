const assert=require("node:assert/strict"),T=require("../app/src/main/assets/vendor/three.min.js"),M=require("../app/src/main/assets/swordplay.js")(T);
const V=(x,y,z)=>new T.Vector3(x,y,z);
const scene=new T.Group(),r=M.create(scene,0);
let samples=0;
for(const role of ["infantry","shield","cavalry","archer"]){
 M.setRole(r,role);
 for(const style of M.styles)for(let n=0;n<=100;n++){
  const pose=M.pose(r,{t:n/100,contact:V(0,.99,1.15),style,guard:1,step:.4});
  assert.ok(pose.hilt.toArray().every(Number.isFinite));
  assert.ok(Math.abs(pose.axis.length()-1)<1e-9);
  for(const arm of r.arms){assert.ok(Math.abs(arm.upper.scale.y-.285)<1e-8);assert.ok(Math.abs(arm.lower.scale.y-.29)<1e-8)}
  for(const leg of r.legs){assert.ok(Math.abs(leg.upper.scale.y-.337)<1e-8);assert.ok(Math.abs(leg.lower.scale.y-.337)<1e-8)}
  assert.equal(r.sword.visible,role!=="archer");
  assert.equal(r.horse.visible,role==="cavalry");
  if(n===62&&role!=="archer"){assert.ok(pose.contactError<.015);scene.updateMatrixWorld(true);const hilt=r.sword.getWorldPosition(V(0,0,0)),tip=r.sword.localToWorld(V(0,M.BLADE,0));assert.ok(Math.abs(hilt.distanceTo(tip)-M.BLADE)<1e-8)}
  samples++;
 }
}
M.setRole(r,"infantry");
const winds=M.styles.map(style=>M.pose(r,{t:.30,contact:V(0,.99,1.15),style}).hilt.toArray().map(v=>v.toFixed(3)).join(","));
assert.equal(new Set(winds).size,3);
M.pose(r,{fall:1});assert.ok(Math.abs(r.body.rotation.z)>1.4);
console.log("SWORDPLAY_ASSET=PASS",samples,"poses; fixed bone lengths, distinct clips, rigid blade and impact geometry");

M.pose(r,{fall:1,disarmed:true});assert.equal(r.sword.visible,false);M.pose(r,{});assert.equal(r.sword.visible,true);

M.setRole(r,"shield");M.pose(r,{t:.62,bash:true,contact:V(0,1.0,1.1)});assert(r.shield.position.z>.35);
