// Authoring workflow contract: sparse key-pose review is isolated from shipped assets.
const assert=require("node:assert/strict"),fs=require("node:fs"),os=require("node:os"),path=require("node:path"),crypto=require("node:crypto"),{execFileSync}=require("node:child_process");
const root=path.join(__dirname,"../app/src/main/assets/"),tool=path.join(__dirname,"../tools/bake_basic_attacks.cjs");
const T=require(root+"vendor/three.min.js"),S=require(root+"skeletal_lab.js")(T,require(root+"swordplay.js")(T),require(root+"skeletal_clips.js")),V=(...v)=>new T.Vector3(...v);
const names=["overhead","thrust","halfthrust","assistedsweep"],hash=name=>crypto.createHash("sha256").update(fs.readFileSync(root+name+"_clip.js")).digest("hex");
const before=names.map(hash),dir=fs.mkdtempSync(path.join(os.tmpdir(),"ghost-pose-blocks-"));
try{
 execFileSync(process.execPath,[tool,"--blocks="+dir],{stdio:"pipe"});
 assert.deepEqual(fs.readdirSync(dir).sort(),names.map(n=>n+".json").sort());
 for(const name of names){
  const clip=JSON.parse(fs.readFileSync(path.join(dir,name+".json"))),baked=require(root+name+"_clip.js"),n=clip.frames.length;
  assert.equal(n,clip.blockPhases.length);assert.ok(n>=8&&n<=12&&n<baked.frames.length);
  assert.equal(clip.blockPhases[0],0);assert.equal(clip.blockPhases.at(-1),1);
  assert.ok(clip.blockPhases.every((v,i)=>!i||v>clip.blockPhases[i-1]));
  assert.ok(!("contact" in clip)&&!("blocked" in clip)&&!("blade" in clip));
  if(name!=="thrust")assert.deepEqual(clip.blockPhases,clip.beats.map(k=>k[0]));
  const r=S.create(new T.Scene());S.extendGrip(r,clip.compactGrip);S.setHand(r,"R");
  for(let i=0;i<n;i++){
   assert.ok(clip.frames[i].every(Number.isFinite));S.sampleClip(r,clip,i/(n-1));
   const h=r.sword.localToWorld(V(0,0,0)),axis=r.sword.localToWorld(V(0,1,0)).sub(h).normalize();
   for(const side of ["R","L"]){
    const expected=h.clone().addScaledVector(axis,side==="L"?(clip.secondarySocket??-clip.gripSpacing):0);
    assert.ok(r.bones["hand"+side].localToWorld(V(0,0,.055)).distanceTo(expected)<.00001,"blocked pose shares exact weapon sockets");
   }
  }
 }
 assert.deepEqual(names.map(hash),before,"sparse preview never rewrites runtime clips");
 console.log("ATTACK_BLOCKS=PASS",names.length,"sparse preview tracks, ordered poses, shared sockets, runtime isolation");
}finally{fs.rmSync(dir,{recursive:true,force:true});}
