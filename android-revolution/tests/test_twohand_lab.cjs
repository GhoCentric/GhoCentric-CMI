const assert=require("node:assert/strict"),crypto=require("node:crypto"),fs=require("node:fs"),path=require("node:path"),root=path.join(__dirname,"../app/src/main/assets/");
const T=require(root+"vendor/three.min.js"),S=require(root+"skeletal_lab.js")(T,require(root+"swordplay.js")(T),require(root+"skeletal_clips.js")),I=require(root+"infantry_model.js")(T),clip=require(root+"twohand_clip.js"),D=require(root+"diagonal_lab.js")(T,S,clip),C=require(root+"cut_target.js")(T);
for(const [name,hash] of [["diagonal_clip.js","30d283921ea58556168134d05f180b808ff0056274ff7057521a0a3883a80bb6"],["skeletal_clips.js","a5fddf727fbfb11bb1fc420a3051e72cfb42e7139b28905217f10b57f95a25b0"]])assert.equal(crypto.createHash("sha256").update(fs.readFileSync(root+name)).digest("hex"),hash,"preserved "+name);
const stage=new T.Scene(),r=S.create(stage),m=I.create(r,true),fx=D.create(stage),V=(...a)=>new T.Vector3(...a),Q=()=>new T.Quaternion();
S.extendGrip(r);S.setHand(r,"R");assert.equal(r.sword.parent,r.bones.handR);
assert.equal(clip.frames.length,241);assert.equal(clip.duration,2);assert.deepEqual(clip.frames[0],clip.frames.at(-1));
const p=name=>r.bones[name].getWorldPosition(V()),dir=(name,...v)=>V(...v).applyQuaternion(r.bones[name].getWorldQuaternion(Q()));
const deg=x=>x*180/Math.PI,stats={grip:0,axis:0,wrist:0,roll:0,elbow:180,foot:0,tip:Infinity,clearance:Infinity,blade:0};
const foot=()=>[...p("footL").toArray(),...p("footR").toArray()];
S.sampleClip(r,clip,0);const first=foot(),attachment=r.sword.position.clone();
function inspect(){
 const h=r.sword.localToWorld(V(0,0,0)),blade=dir("handR",0,1,0);
 for(const side of ["L","R"]){
  const center=h.clone().addScaledVector(blade,side==="L"?-clip.gripSpacing:0),hand=r.bones["hand"+side];
  stats.grip=Math.max(stats.grip,hand.localToWorld(V(0,0,.055)).distanceTo(center));
  stats.axis=Math.max(stats.axis,deg(dir("hand"+side,0,1,0).angleTo(blade)));
  stats.wrist=Math.max(stats.wrist,deg(dir("hand"+side,0,0,1).angleTo(p("hand"+side).sub(p("elbow"+side)))));
  stats.roll=Math.max(stats.roll,deg(dir("arm"+side,1,0,0).angleTo(dir("elbow"+side,1,0,0))));
  stats.elbow=Math.min(stats.elbow,deg(p("arm"+side).sub(p("elbow"+side)).angleTo(p("hand"+side).sub(p("elbow"+side)))));
 }
 stats.foot=Math.max(stats.foot,...foot().map((x,i)=>Math.abs(x-first[i])));
 const a=r.sword.localToWorld(V(0,.085,0)),b=r.sword.localToWorld(V(0,.93,0)),d=b.clone().sub(a);
 stats.tip=Math.min(stats.tip,b.y);
 for(const [name,min] of [["head",.24],["spine",.20],["pelvis",.24],["kneeL",.135],["kneeR",.135]]){
  const v=p(name),distance=v.distanceTo(a.clone().addScaledVector(d,T.MathUtils.clamp(v.clone().sub(a).dot(d)/d.lengthSq(),0,1)));
  stats.clearance=Math.min(stats.clearance,distance);assert.ok(distance>min,"body clearance "+name+" "+distance);
 }
 assert.ok(r.sword.position.distanceTo(attachment)<1e-9);
}
for(let i=0;i<=960;i++){
 S.sampleClip(r,clip,i/960);inspect();
 if(i%4===0){const actual=[...r.sword.localToWorld(V(0,.085,0)).toArray(),...r.sword.localToWorld(V(0,.93,0)).toArray()];stats.blade=Math.max(stats.blade,...actual.map((v,j)=>Math.abs(v-clip.blade[i/4][j])));}
}
const tip=u=>clip.blade[Math.round(u*240)].slice(3);
assert.ok(tip(.32)[0]>.6&&tip(.32)[1]>2&&tip(.65)[0]<-.8&&tip(.65)[1]<.65,"high to low opposite-side trajectory");
const parts=[{y:clip.target.y,radius:.145,height:clip.target.height},{y:(clip.target.y+clip.target.height/2+.11)/2,radius:Math.hypot(.055,.055),height:clip.target.y+clip.target.height/2-.11},{y:.055,radius:Math.hypot(.24,.245),height:.11}];
const segments=[[[0,.085,0],[0,.93,0],.044],[[-.115,.068,0],[.115,.068,0],.029],[[0,-.255,0],[0,.068,0],.037],[[0,-.28,0],[0,-.28,0],.047]];
function collision(inv){
 for(const [a,b,pad] of segments){
  const A=r.sword.localToWorld(new T.Vector3(...a)).applyMatrix4(inv),B=r.sword.localToWorld(new T.Vector3(...b)).applyMatrix4(inv),d=B.clone().sub(A);
  for(const part of parts){
   let lo=0,hi=1,hh=part.height/2+pad;
   if(Math.abs(d.y)<1e-9){if(Math.abs(A.y-part.y)>hh)continue}
   else{const k=(part.y-hh-A.y)/d.y,l=(part.y+hh-A.y)/d.y;lo=Math.max(lo,Math.min(k,l));hi=Math.min(hi,Math.max(k,l));if(lo>hi)continue;}
   const t=T.MathUtils.clamp(-(A.x*d.x+A.z*d.z)/(d.x*d.x+d.z*d.z||1),lo,hi);
   if(Math.hypot(A.x+t*d.x,A.z+t*d.z)<=part.radius+pad)return true;
  }
 }
 return false;
}
const fixed=new T.Matrix4().makeTranslation(0,0,-clip.target.z);

for(let i=0;i<=1200;i++){
 const f=D.sample(r,i/1200,"solid");inspect();D.effects(fx,f);fx.dummy.updateMatrixWorld(true);
 assert.ok(!collision(fixed),"solid fixed envelope "+i);
 assert.ok(!collision(fx.dummy.matrixWorld.clone().invert()),"solid moving envelope "+i);
}
console.log("TWOHAND_MOTION",stats);
assert.ok(stats.grip<.001&&stats.axis<.2&&stats.wrist<32&&stats.roll<85&&stats.elbow>50&&stats.foot<.0003&&stats.tip>.1&&stats.blade<.00001,"two locked and bounded grips");
const prior=C.plane(require(root+"diagonal_clip.js")),plane=C.plane(clip);
assert.ok(Math.abs(prior.normal.dot(plane.normal))<.87&&prior.normal.x*plane.normal.x<0,"direction-dependent, distinct sloped cut planes");
for(const c of [require(root+"diagonal_clip.js"),clip]){
 const plane=C.plane(c),halves=C.split(c.target.radius,c.target.height,plane);
 let volume=0;
 for(const f of halves){
  const attr=f.geometry.attributes.position;let signed=0;const edges=new Map();
  const key=v=>v.toArray().map(x=>Math.round(x*1e6)).join(",");
  for(let i=0;i<attr.count;i+=3){
   const vs=[0,1,2].map(j=>V().fromBufferAttribute(attr,i+j).add(f.pivot));
   for(const v of vs)assert.ok(f.sign*(plane.normal.dot(v)-plane.offset)>-1e-6);
   signed+=vs[0].dot(vs[1].clone().cross(vs[2]))/6;
   for(let j=0;j<3;j++){const k=[key(vs[j]),key(vs[(j+1)%3])].sort().join("|");edges.set(k,(edges.get(k)||0)+1)}
  }
  assert.ok(signed>0,"closed outward-wound fragment");
  assert.ok([...edges.values()].every(n=>n===2),"watertight fragment edges");
  for(const v of f.cap)assert.ok(Math.abs(plane.normal.dot(v)-plane.offset)<1e-8);
  volume+=signed;
 }
 const expected=24/2*Math.sin(2*Math.PI/24)*c.target.radius**2*c.target.height;
 assert.ok(Math.abs(volume-expected)<1e-7,"volume conserved");
}
const hit=clip.contact[0]*clip.duration*1000,exit=clip.contact[1]*clip.duration*1000+50;
for(const dt of [1,25,49]){
 const f=D.sample(r,(hit+dt)/D.duration("cut"),"cut");assert.ok(f.holding);D.effects(fx,f);assert.ok(fx.intact.visible);
}
D.effects(fx,D.sample(r,(exit+.01)/D.duration("cut"),"cut"));assert.ok(!fx.intact.visible&&fx.halves.every(h=>h.visible));
for(let i=0;i<=60;i++){
 const f=D.sample(r,i/60,"cut");D.effects(fx,f);fx.soft.updateMatrixWorld(true);
 if(f.breakAge)for(let j=0;j<2;j++){const h=fx.halves[j],a=fx.fragments[j].geometry.attributes.position;
  for(let k=0;k<a.count;k++)assert.ok(h.localToWorld(V().fromBufferAttribute(a,k)).y>=.0199,"fragments above floor");
 }
}
let peak=0;for(let i=1;i<clip.frames.length;i++)for(let k=3;k<clip.frames[i].length;k+=4)peak=Math.max(peak,deg(Q().fromArray(clip.frames[i-1],k).normalize().angleTo(Q().fromArray(clip.frames[i],k).normalize())));
assert.ok(peak<7,"no baked frame rotation jump: "+peak);
console.log("TWOHAND_LAB=PASS",{peak,contact:clip.contact,solidStop:clip.blocked.stop,plane:plane.normal.toArray()});
