const assert=require("node:assert/strict"),crypto=require("node:crypto"),path=require("node:path"),root=path.join(__dirname,"../app/src/main/assets/");
const T=require(root+"vendor/three.min.js"),S=require(root+"skeletal_lab.js")(T,require(root+"swordplay.js")(T),require(root+"skeletal_clips.js")),I=require(root+"infantry_model.js")(T),clip=require(root+"diagonal_clip.js"),D=require(root+"diagonal_lab.js")(T,S,clip);
assert.equal(crypto.createHash("sha256").update(JSON.stringify(clip.frames.map(a=>[...a.slice(0,15),...a.slice(39)]))).digest("hex"),"8700fac124efb2b5233ddfd0d46d0b27c49393985426c62da7ead176af50f382","approved diagonal body and footwork unchanged");
const stage=new T.Scene(),r=S.create(stage),m=I.create(r),fx=D.create(stage),V=()=>new T.Vector3();
S.setHand(r,"L");I.setHand(m,"L");assert.equal(r.sword.parent,r.bones.handL);
assert.notEqual(m.mesh.geometry,m.original);const mirrored=m.mesh.geometry;
assert.equal(mirrored.attributes.position.count,m.original.attributes.position.count);
let maxFootError=0,maxBladeError=0,maxLoopError=0,first=null,last=null,maxWrist=0,maxOffElbow=0;
const p=n=>r.bones[n].getWorldPosition(V());
const local=n=>r.bones.spine.worldToLocal(p(n));
for(let i=0;i<clip.frames.length;i++){
 S.sampleClip(r,clip,i/(clip.frames.length-1));
 const swordPalm=new T.Vector3(0,0,1).applyQuaternion(r.bones.handL.getWorldQuaternion(new T.Quaternion()));
 maxWrist=Math.max(maxWrist,swordPalm.angleTo(p("handL").sub(p("elbowL")))*180/Math.PI);
 const elbow=local("elbowR"),freeHand=local("handR");
 maxOffElbow=Math.max(maxOffElbow,elbow.x);
 assert.ok(elbow.x>.24&&elbow.x<.34&&elbow.y<-.095,"offhand elbow hangs below shoulder, not akimbo");
 assert.ok(freeHand.y<-.29&&freeHand.x>.27&&freeHand.x<.35,"free hand remains away from hip and torso");
 if(i===0||i===clip.frames.length-1){const e=local("elbowL"),w=local("handL");assert.ok(e.x<-.25&&e.x>-.34&&e.y<-.10&&w.y<-.28,"relaxed sword guard");}
 const actual=[...r.sword.localToWorld(new T.Vector3(0,.085,0)).toArray(),...r.sword.localToWorld(new T.Vector3(0,.93,0)).toArray()];
 maxBladeError=Math.max(maxBladeError,...actual.map((v,j)=>Math.abs(v-clip.blade[i][j])));
 const foot=[...r.bones.footL.getWorldPosition(V()).toArray(),...r.bones.footR.getWorldPosition(V()).toArray()];
 if(!first)first=foot;maxFootError=Math.max(maxFootError,...foot.map((v,j)=>Math.abs(v-first[j])));
 if(i===clip.frames.length-1)last=clip.frames[i];
}
maxLoopError=Math.max(...last.slice(0,3).map((v,i)=>Math.abs(v-clip.frames[0][i])));for(let k=3;k<last.length;k+=4)maxLoopError=Math.max(maxLoopError,new T.Quaternion(...last.slice(k,k+4)).normalize().angleTo(new T.Quaternion(...clip.frames[0].slice(k,k+4)).normalize()));
assert.ok(maxBladeError<.00001,maxBladeError);assert.ok(maxFootError<.00001,maxFootError);assert.ok(maxLoopError<.00001,maxLoopError);
assert.ok(maxWrist<26,"bounded sword wrist deviation");
const tip=u=>clip.blade[Math.round(u*(clip.blade.length-1))].slice(3);
assert.ok(tip(.33)[0]<-.7&&tip(.33)[1]>2);assert.ok(tip(.65)[0]>.8&&tip(.65)[1]<.5);
const hit=clip.contact[0]*clip.duration*1000,phase=(ms,on)=>ms/D.duration(on);
for(const dt of [0,1,17,33,49]){const f=D.sample(r,phase(hit+dt,true),true);assert.ok(f.holding);assert.equal(f.u,clip.contact[0]);D.effects(fx,f);assert.ok(fx.dummy.rotation.z===0)}
const recoil=D.sample(r,phase(hit+100,true),true);D.effects(fx,recoil);assert.ok(fx.dummy.rotation.z<0);assert.ok(fx.trail.visible);
const off=D.sample(r,phase(hit+25,false),false);D.effects(fx,off);assert.ok(!off.holding);assert.ok(fx.dummy.rotation.z===0);assert.equal(fx.trail.visible,false);
D.effects(fx,D.sample(r,1,true));assert.equal(fx.trail.visible,false);D.hide(fx);assert.equal(fx.dummy.visible,false);
I.setHand(m,"R");S.setHand(r,"R");assert.equal(m.mesh.geometry,m.original);assert.equal(r.sword.parent,r.bones.handR);
I.setHand(m,"L");assert.equal(m.mesh.geometry,mirrored);
console.log("DIAGONAL_LAB=PASS",{frames:clip.frames.length,maxFootError,maxBladeError,maxLoopError,maxWrist,maxOffElbow,hitMs:hit,holdMs:D.duration(true)-D.duration(false)});
