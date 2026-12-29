const assert=require("node:assert/strict"),crypto=require("node:crypto"),path=require("node:path"),root=path.join(__dirname,"../app/src/main/assets/");
const T=require(root+"vendor/three.min.js"),S=require(root+"skeletal_lab.js")(T,require(root+"swordplay.js")(T),require(root+"skeletal_clips.js")),I=require(root+"infantry_model.js")(T),clip=require(root+"diagonal_clip.js"),D=require(root+"diagonal_lab.js")(T,S,clip);
assert.equal(crypto.createHash("sha256").update(JSON.stringify(clip.frames.map(a=>[...a.slice(0,15),...a.slice(39)]))).digest("hex"),"8700fac124efb2b5233ddfd0d46d0b27c49393985426c62da7ead176af50f382","approved diagonal body and footwork unchanged");
const digest=a=>crypto.createHash("sha256").update(JSON.stringify(a)).digest("hex");
assert.equal(digest(clip.frames.map(a=>[...a.slice(0,15),...a.slice(27)])),"31e5edc36e38d3265f0555d43619bdc4a8f801f1976e954c63823c11275c4372","all non-weapon arm channels exactly preserved");
assert.equal(digest(clip.frames[0]),"06f079c08b208b028ff95097ecad8b62a3fef380cbb74bcc45f6db1c02a2dab1","exact accepted diagonal guard");
assert.deepEqual(clip.frames[0],clip.frames.at(-1));
assert.deepEqual(clip.target,{y:.70,z:1.16,radius:.14,height:.42});
assert.equal(clip.duration,1.75);assert.equal(clip.blocked.withdrawal.duration,.86);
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
assert.ok(maxWrist<24,"bounded sword wrist deviation");
const tip=u=>clip.blade[Math.round(u*(clip.blade.length-1))].slice(3);
assert.ok(tip(.33)[0]<-.7&&tip(.33)[1]>2);assert.ok(tip(.65)[0]>.8&&tip(.65)[1]<.65&&tip(.33)[1]-tip(.65)[1]>1.4);
let minDriveElbow=180,minTip=Infinity,maxRoll=0,maxInterpolatedWrist=0,maxInward=-Infinity,minBodyClearance=Infinity;
const q=()=>new T.Quaternion(),dir=(n,x,y,z)=>new T.Vector3(x,y,z).applyQuaternion(r.bones[n].getWorldQuaternion(q()));
const gripP=r.sword.position.clone(),gripQ=r.sword.quaternion.clone();
function inspectGrip(drive){
 const fore=p("handL").sub(p("elbowL"));
 const roll=dir("armL",1,0,0).angleTo(dir("elbowL",1,0,0))*180/Math.PI;
 const wrist=dir("handL",0,0,1).angleTo(fore)*180/Math.PI;
 maxRoll=Math.max(maxRoll,roll);maxInterpolatedWrist=Math.max(maxInterpolatedWrist,wrist);
 assert.ok(roll<85&&wrist<24,"bounded anatomical grip "+roll+" "+wrist);
 assert.ok(r.sword.position.distanceTo(gripP)<1e-7&&r.sword.quaternion.angleTo(gripQ)<1e-7,"fixed sword attachment");
 if(drive){
  const n=dir("handL",-1,0,0).applyQuaternion(r.bones.spine.getWorldQuaternion(q()).invert());
  maxInward=Math.max(maxInward,n.x);
  assert.ok(n.x<-.5,"mirrored glove knuckles face outward throughout drive");
 }
 const start=r.sword.localToWorld(new T.Vector3(0,.085,0)),tip=r.sword.localToWorld(new T.Vector3(0,.93,0)),seg=tip.clone().sub(start);
 // Coarse center clearance witness, not full mesh collision simulation.
 for(const [bone,min] of [["head",.24],["spine",.26],["pelvis",.26],["handR",.15],["elbowR",.15],["kneeL",.135],["kneeR",.135]]){
  const point=p(bone),nearest=start.clone().addScaledVector(seg,T.MathUtils.clamp(point.clone().sub(start).dot(seg)/seg.lengthSq(),0,1));
  const distance=point.distanceTo(nearest);minBodyClearance=Math.min(minBodyClearance,distance);
  assert.ok(distance>min,"blade clearance "+bone+" "+distance);
 }
}
for(let i=0;i<=840;i++){
 const u=i/840;S.sampleClip(r,clip,u);inspectGrip(u>=.40&&u<=.65);
 const angle=p("armL").sub(p("elbowL")).angleTo(p("handL").sub(p("elbowL")))*180/Math.PI;
 if(u>=.46&&u<=.62)minDriveElbow=Math.min(minDriveElbow,angle);
 minTip=Math.min(minTip,r.sword.localToWorld(new T.Vector3(0,.93,0)).y);
}
assert.ok(minDriveElbow>115,"avoid folding the weapon elbow through drive");
assert.ok(minTip>.095,"tip stays above ground");
S.sampleClip(r,clip,.42);const open=local("elbowL");S.sampleClip(r,clip,.65);const tucked=local("elbowL");
assert.ok(tucked.x-open.x>.18&&tucked.y<open.y-.10,"elbow drops and comes closer to body");
const hit=clip.contact[0]*clip.duration*1000,stop=clip.blocked.stop*clip.duration*1000,phase=(ms,mode)=>ms/D.duration(mode);
const snap=()=>S.names.flatMap(n=>[...r.bones[n].position.toArray(),...r.bones[n].quaternion.toArray()]);
assert.ok(stop<hit&&hit-stop<35,"stop just before blade center intersects pad");
assert.ok(Math.abs(stop-887.4497766892115)<50&&Math.abs(hit-900)<50,"contact retiming within 50 ms of accepted Build 28");
assert.ok(Math.abs(D.duration("solid")-stop-860-65)<1e-8,"same solid hold and withdrawal durations");
let frozen;
for(const dt of [1,17,33,64]){
 const f=D.sample(r,phase(stop+dt,"solid"),"solid");assert.ok(f.holding);assert.ok(Math.abs(f.u-clip.blocked.stop)<1e-12);assert.equal(f.withdraw,null);D.effects(fx,f);
 assert.ok(fx.dummy.visible&&!fx.soft.visible&&!fx.trail.visible);assert.ok(fx.dummy.rotation.z<0,"visible immediate recoil");
 frozen??=snap();assert.deepEqual(snap(),frozen,"solid hold stable");
}
const parts=[{y:clip.target.y,radius:.145,height:clip.target.height},{y:(clip.target.y+clip.target.height/2+.11)/2,radius:Math.hypot(.055,.055),height:clip.target.y+clip.target.height/2-.11},{y:.055,radius:Math.hypot(.24,.245),height:.11}];
const segments=[[[0,.085,0],[0,.93,0],.044],[[-.115,.068,0],[.115,.068,0],.029],[[0,-.13,0],[0,.068,0],.037],[[0,-.15,0],[0,-.15,0],.047]];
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
let maxWithdrawPlant=0;
for(let i=0;i<=1200;i++){
 const f=D.sample(r,i/1200,"solid");inspectGrip(f.withdraw===null&&f.u>=.40&&f.u<=.65);D.effects(fx,f);fx.dummy.updateMatrixWorld(true);
 assert.ok(!collision(fixed),"solid fixed envelope "+i);
 assert.ok(!collision(fx.dummy.matrixWorld.clone().invert()),"solid moving envelope "+i);
 const foot=[...p("footL").toArray(),...p("footR").toArray()];maxWithdrawPlant=Math.max(maxWithdrawPlant,...foot.map((v,j)=>Math.abs(v-first[j])));
 assert.ok(r.sword.localToWorld(new T.Vector3(0,.93,0)).y>.075,"withdraw above floor");
 if(i%100===0){const a=snap();D.sample(r,1-i/1200,"solid");D.sample(r,i/1200,"solid");assert.deepEqual(snap(),a);}
}
assert.ok(maxWithdrawPlant<.00025,maxWithdrawPlant);
D.sample(r,0,"solid");const opening=snap();D.sample(r,1,"solid");assert.ok(snap().every((v,i)=>Math.abs(v-opening[i])<1e-6),"solid returns to guard");
for(const dt of [1,17,33,49]){
 const f=D.sample(r,phase(hit+dt,"cut"),"cut");assert.ok(f.holding);assert.ok(Math.abs(f.u-clip.contact[0])<1e-12);D.effects(fx,f);assert.ok(fx.soft.visible&&!fx.dummy.visible);
}
const exit=clip.contact[1]*clip.duration*1000+50;
D.effects(fx,D.sample(r,phase(exit-.1,"cut"),"cut"));assert.ok(fx.intact.visible&&fx.halves.every(h=>!h.visible));
D.effects(fx,D.sample(r,phase(exit+300,"cut"),"cut"));
assert.ok(!fx.intact.visible&&fx.halves.every(h=>h.visible));
assert.ok(fx.halves[0].position.clone().sub(fx.halves[1].position).sub(fx.fragments[0].pivot.clone().sub(fx.fragments[1].pivot)).dot(fx.cutPlane.normal)>.1,"breakaway separation follows contact plane");
D.effects(fx,D.sample(r,1,"cut"));assert.equal(fx.trail.visible,false);
const off=D.sample(r,phase(hit+25,"off"),"off");D.effects(fx,off);assert.ok(!off.holding&&!off.contact&&!fx.dummy.visible&&!fx.soft.visible&&!fx.trail.visible);
D.hide(fx);assert.equal(fx.dummy.visible,false);
I.setHand(m,"R");S.setHand(r,"R");assert.equal(m.mesh.geometry,m.original);assert.equal(r.sword.parent,r.bones.handR);
I.setHand(m,"L");assert.equal(m.mesh.geometry,mirrored);
// Offline finite differences of the 120 Hz local angular velocity vectors
// and world-space blade-tip trajectory. Pinned Build 29 baseline measurements
// (degrees/sec² for joints, stage units/sec² for tip) from exact 05f62e4.
function smoothness(lo,hi){
 const dt=clip.duration/(clip.frames.length-1),sums=[0,0,0,0],peaks=[0,0,0,0];
 let prev=null,count=0,tipSpeed=0;
 for(let i=1;i<clip.frames.length;i++){
  const rates=[15,19,23].map(o=>{
   const d=q().fromArray(clip.frames[i-1],o).normalize().invert().multiply(q().fromArray(clip.frames[i],o).normalize());
   if(d.w<0)d.set(-d.x,-d.y,-d.z,-d.w);
   const angle=2*Math.atan2(Math.hypot(d.x,d.y,d.z),d.w);
   return new T.Vector3(d.x,d.y,d.z).normalize().multiplyScalar(angle*180/Math.PI/dt);
  });
  rates.push(new T.Vector3(...clip.blade[i].slice(3)).sub(new T.Vector3(...clip.blade[i-1].slice(3))).divideScalar(dt));
  const u=i/(clip.frames.length-1);
  if(prev&&u>=lo&&u<=hi){count++;tipSpeed=Math.max(tipSpeed,rates[3].length());rates.forEach((v,j)=>{const a=v.distanceTo(prev[j])/dt;sums[j]+=a*a;peaks[j]=Math.max(peaks[j],a);});}
  prev=rates;
 }
 return {rms:sums.map(x=>Math.sqrt(x/count)),peaks,tipSpeed};
}
const load=smoothness(0,.33),drive=smoothness(.33,.5),whole=smoothness(0,1);
for(const [measured,baseline] of [[load,[19267,19741,6770,306]],[drive,[17228,17062,0,467]],[whole,[30427,32370,23004,514]]]){
 measured.peaks.forEach((v,j)=>assert.ok(v<=baseline[j]*.62+1,"acceleration peak "+j+" "+v));
}
whole.rms.forEach((v,j)=>assert.ok(v<[10649,9315,4838,193][j]*.60,"acceleration RMS "+j+" "+v));
// Preserve fast strike, not just a uniformly slowed trajectory. Build 29 was ~18 stage units/s.
assert.ok(drive.tipSpeed>=17&&drive.tipSpeed<=19,"preserve diagonal strike speed");
assert.ok(Math.abs(stop-848.9503908256693)<5&&Math.abs(hit-858.3333333333333)<1e-6,"preserve accepted Build 29 contact timing");
console.log("DIAGONAL_SMOOTHNESS=PASS",{load,drive,whole});
console.log("DIAGONAL_LAB=PASS",{frames:clip.frames.length,maxFootError,maxBladeError,maxLoopError,maxWrist,maxInterpolatedWrist,maxRoll,maxInward,minBodyClearance,maxOffElbow,hitMs:hit,solidStopMs:stop,minDriveElbow,minTip,maxWithdrawPlant,cutHoldMs:D.duration("cut")-D.duration("off")});
