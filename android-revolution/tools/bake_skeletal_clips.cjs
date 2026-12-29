// Original animation authoring source. Bake offline; runtime consumes only local rotations.
// Continuous cubic paths, planted-foot constraints and rigid limb construction are evaluated HERE.
const fs=require("node:fs"),path=require("node:path");
const assets=path.join(__dirname,"../app/src/main/assets");
const T=require(path.join(assets,"vendor/three.min.js")),Motion=require(path.join(assets,"swordplay.js"))(T);
const Rig=require(path.join(assets,"skeletal_lab.js"))(T,Motion,null);
const scene=new T.Scene(),rig=Rig.create(scene),B=rig.bones,V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const Q=(x,y,z)=>new T.Quaternion().setFromEuler(new T.Euler(x,y,z,"YXZ"));
// Smooth cubic Hermite across authored knots; endpoint tangents zero, internal
// tangents based on adjacent secants (monotonicity-limited to avoid overshoot).
function track(keys,t){
 let i=0;while(i<keys.length-2&&t>keys[i+1][0])i++;
 const a=keys[i],b=keys[i+1],h=b[0]-a[0],u=T.MathUtils.clamp((t-a[0])/h,0,1);
 function tangent(k,c){
  if(k===0||k===keys.length-1)return 0;
  const l=keys[k-1],m=keys[k],r=keys[k+1],d1=(m[c]-l[c])/(m[0]-l[0]),d2=(r[c]-m[c])/(r[0]-m[0]);
  return d1*d2<=0?0:2*d1*d2/(d1+d2);
 }
 return a.slice(1).map((v,k)=>{const c=k+1,m0=tangent(i,c)*h,m1=tangent(i+1,c)*h;return (2*u**3-3*u*u+1)*v+(u**3-2*u*u+u)*m0+(-2*u**3+3*u*u)*b[c]+(u**3-u*u)*m1});
}
const ease=t=>{t=T.MathUtils.clamp(t,0,1);return t*t*t*(10+t*(-15+6*t))};
const foot=(x,y,z)=>V(x,y,z);
// Build 24 pelvis, spine, head and feet: retain the accepted guard and step.
const left=foot(-.135,.075,.120),right=foot(.135,.075,-.145);
const guard=[0,.709,-.005, .025,.12,0, .025,-.08,0, -.015,-.04,0];
function chain(upper,lower,end,goal,pole,l1,l2,endOrientation){
 // Authoring-time fixed-length solution; then convert all rotations into local quaternions.
 rig.root.updateMatrixWorld(true);
 const origin=upper.getWorldPosition(V()),axis=goal.clone().sub(origin),d=axis.length();
 if(d>l1+l2-.0005||d<Math.abs(l1-l2)+.001)throw Error("unreachable authored goal "+upper.name+" "+d);
 axis.normalize();const a=(l1*l1-l2*l2+d*d)/(2*d);
 const bend=pole.clone().addScaledVector(axis,-pole.dot(axis)).normalize(),joint=origin.clone().addScaledVector(axis,a).addScaledVector(bend,Math.sqrt(l1*l1-a*a));
 // Align local -Y down limb; local quaternion relative to the actual bone parent.
 const normal=axis.clone().cross(bend).normalize();
 function orientation(direction){
  const y=direction.clone().normalize().negate(),z=normal.clone().cross(y).normalize();
  return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(normal,y,z));
 }
 const worldUpper=orientation(joint.clone().sub(origin)),worldLower=orientation(goal.clone().sub(joint));
 upper.quaternion.copy(upper.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(worldUpper));
 lower.quaternion.copy(worldUpper.clone().invert().multiply(worldLower));
 if(endOrientation)end.quaternion.copy(worldLower.clone().invert().multiply(endOrientation));
 else end.quaternion.copy(Q(.06,0,0));
}
function bodyPose(body,l,r,footYawL=.035,footYawR=.40){
 const [x,y,z,px,py,pz,sx,sy,sz,hx,hy,hz]=body;
 B.pelvis.position.set(x,y,z);B.pelvis.quaternion.copy(Q(px,py,pz));B.spine.quaternion.copy(Q(sx,sy,sz));B.head.quaternion.copy(Q(hx,hy,hz));
 rig.root.updateMatrixWorld(true);
 chain(B.thighL,B.kneeL,B.footL,l,V(-.06,0,1).applyQuaternion(Q(0,footYawL,0)),Rig.lengths.thigh,Rig.lengths.shin,Q(0,footYawL,0));
 chain(B.thighR,B.kneeR,B.footR,r,V(.06,0,1).applyQuaternion(Q(0,footYawR,0)),Rig.lengths.thigh,Rig.lengths.shin,Q(0,footYawR,0));
 rig.root.updateMatrixWorld(true);
}
const armNames=["armL","elbowL","handL","armR","elbowR","handR"];
const blade=(yaw,elev)=>V(Math.sin(yaw)*Math.cos(elev),Math.sin(elev),Math.cos(yaw)*Math.cos(elev));
function readArm(){return armNames.flatMap(n=>B[n].quaternion.toArray())}
function applyArm(rotations){for(let i=0;i<armNames.length;i++)B[armNames[i]].quaternion.fromArray(rotations,4*i).normalize()}
function capture(){return [...B.pelvis.position.toArray(),...Rig.names.flatMap(n=>B[n].quaternion.toArray())].map(n=>Math.round(n*1e6)/1e6)}
// Pose-tool only: choose elbow plane at an authored pose, preferring the
// indicated bend. Place the wrist and set forearm roll as a single grip frame.
// Blade angle may depart from the neutral perpendicular only by 12 degrees.
// Neither hand world position nor blade direction is interpolated during playback.
function keyArms(offGoal,wristGoal,axis,pole,chosen=null,offPole=V(-.38,-1,-.32)){
 const sp=B.spine.getWorldQuaternion(new T.Quaternion());
 chain(B.armL,B.elbowL,B.handL,B.spine.localToWorld(V(...offGoal)),offPole.clone().applyQuaternion(sp),Rig.lengths.upperArm,Rig.lengths.forearm,null);
 const origin=B.armR.getWorldPosition(V()),dir=wristGoal.clone().sub(origin).normalize();
 const ref=pole.clone().addScaledVector(dir,-pole.dot(dir)).normalize();
 const exit=wristGoal.clone().sub(origin),d=exit.length(),l1=Rig.lengths.upperArm,l2=Rig.lengths.forearm;
 if(d>l1+l2-.001||d<Math.abs(l1-l2)+.001)throw Error("unreachable authored wrist "+d);
 const a=(l1*l1-l2*l2+d*d)/(2*d),height=Math.sqrt(l1*l1-a*a);
 // Prefer the intended elbow silhouette; select a nearby plane to reduce
 // wrist bend instead of forcing a separately aimed sword at every frame.
 let best=Infinity,bestPole=ref;
 if(chosen===null)for(let i=-24;i<=24;i++){
   const angle=i*Math.PI/72, bend=ref.clone().applyAxisAngle(dir,angle);
   const joint=origin.clone().addScaledVector(dir,a).addScaledVector(bend,height);
   const fore=wristGoal.clone().sub(joint).normalize(),mis=Math.abs(Math.asin(T.MathUtils.clamp(fore.dot(axis),-1,1)));
   const score=(Math.max(0,mis-.16))**2*5+angle*angle*.12;
   if(score<best){best=score;bestPole=bend}
 }
 if(chosen!==null)bestPole=ref.clone().applyAxisAngle(dir,chosen);
 chain(B.armR,B.elbowR,B.handR,wristGoal,bestPole,l1,l2,null);
 rig.root.updateMatrixWorld(true);
 const fore=B.handR.getWorldPosition(V()).sub(B.elbowR.getWorldPosition(V())).normalize();
 const side=axis.clone().addScaledVector(fore,-axis.dot(fore));
 if(side.lengthSq()<1e-8)throw Error("degenerate authored grip");
 side.normalize();
 // A neutral grip is +Z palm along forearm and +Y blade across the palm.
 const wristTilt=T.MathUtils.clamp(Math.asin(T.MathUtils.clamp(axis.dot(fore),-1,1)),-Math.PI/15,Math.PI/15);
 const newAxis=side.clone().multiplyScalar(Math.cos(wristTilt)).addScaledVector(fore,Math.sin(wristTilt));
 const palm=fore.clone().addScaledVector(newAxis,-fore.dot(newAxis)).normalize();
 const lowerY=fore.clone().negate(),lowerZ=side,lowerX=lowerY.clone().cross(lowerZ).normalize();
 const lowerWorld=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(lowerX,lowerY,lowerZ));
 B.elbowR.quaternion.copy(B.armR.getWorldQuaternion(new T.Quaternion()).invert().multiply(lowerWorld));
 const grip=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(newAxis.clone().cross(palm).normalize(),newAxis,palm));
 B.handR.quaternion.copy(lowerWorld.clone().invert().multiply(grip));
 return readArm();
}
// A fixed-local guard grip; arms flow from shoulder through elbow, and
// the less flexed offhand hangs naturally alongside the body.
bodyPose(guard,left,right);
const guardArm=keyArms([-.335,-.355,.105],B.spine.localToWorld(V(.32,-.235,.295)),blade(.24,.76),V(.62,-1,-.18));
// Build 27: keep the older cut exactly reproducible; new guard and walking
// share a lowered grip with relaxed shoulders and elbows outside the torso.
const relaxedGuardArm=keyArms([-.308,-.390,.055],B.spine.localToWorld(V(.326,-.355,.220)),blade(.13,.47),V(.14,-1,-.68),null,V(-.10,-1,-.65));
function armKey(t,body,off,goal,yaw,elev,pole){
 bodyPose(body,left,right);
 const axis=blade(yaw,elev),candidates=[];
 for(let i=-24;i<=24;i++){
  const angle=i*Math.PI/36,rot=keyArms(off,V(...goal),axis,V(...pole),angle);
  rig.root.updateMatrixWorld(true);
  const actual=V(0,1,0).applyQuaternion(B.handR.getWorldQuaternion(new T.Quaternion()));
  const error=actual.angleTo(axis);
  candidates.push({row:[t,...rot],cost:8*error*error+.10*angle*angle});
 }
 return candidates;
}
function chooseSequence(keys){
 const start={row:row(0,guardArm),cost:0},finish={row:row(1,guardArm),cost:0};
 const levels=[[start],...keys,[finish]];
 start.total=0;
 for(let i=1;i<levels.length;i++)for(const b of levels[i]){
  b.total=Infinity;
  for(const a of levels[i-1]){
   let cost=a.total+b.cost;
   for(const [k,w] of [[13,1.4],[17,1.1],[21,.15]]){
    const q1=new T.Quaternion().fromArray(a.row,k),q2=new T.Quaternion().fromArray(b.row,k);
    cost+=w*q1.angleTo(q2)**2;
   }
   if(cost<b.total){b.total=cost;b.prev=a}
  }
 }
 const rows=[];for(let p=finish;p;p=p.prev)rows.unshift(p.row);
 return rows;
}
function continuousQuaternionKeys(keys){
 // Same quaternion hemisphere, then interpolate component curves and normalize
 // each local rotation. No independent wrist/weapon aim curve during the sweep.
 for(let i=1;i<keys.length;i++)for(let k=1;k<keys[i].length;k+=4){
  const a=keys[i-1].slice(k,k+4),b=keys[i].slice(k,k+4);
  if(a.reduce((v,x,j)=>v+x*b[j],0)<0)for(let j=0;j<4;j++)keys[i][k+j]*=-1;
 }
 return keys;
}
function row(t,v){return [t,...v]}
function changed(a,changes){const b=[...a];for(const [i,v] of Object.entries(changes))b[i]=v;return b}
function stepFoot(base,begin,end,t,dist,lift){
 const u=T.MathUtils.clamp((t-begin)/(end-begin),0,1),v=ease(u);
 return base.clone().add(V(0,lift*Math.sin(Math.PI*u)**2,dist*v));
}
// The first weight shift precedes the shoulder turn; the blade trails,
// accelerates through the target, continues past it, then returns high.
// Deliberately one coherent action, with no second cross-target pass.
const slashBody=[
 row(0,guard),
 row(.10,changed(guard,{0:.018,1:.701,2:-.021,4:.23,7:.04,10:-.23})),
 row(.23,changed(guard,{0:.030,1:.692,2:-.035,3:.035,4:.32,6:.035,7:.20,10:-.48})),
 row(.32,changed(guard,{0:.025,1:.695,2:-.018,3:.055,4:.22,6:.065,7:.22,10:-.39})),
 row(.42,changed(guard,{0:-.015,1:.695,2:.030,3:.075,4:-.16,6:.10,7:.02,10:.16})),
 row(.51,changed(guard,{0:-.032,1:.688,2:.055,3:.095,4:-.33,6:.10,7:-.27,10:.56})),
 row(.62,changed(guard,{0:-.039,1:.687,2:.045,3:.085,4:-.34,6:.07,7:-.31,10:.65})),
 row(.76,changed(guard,{0:-.018,1:.700,2:.025,3:.055,4:-.15,6:.04,7:-.22,10:.34})),
 row(1,guard)
];
// Original key poses for a lower, broad cross-body slice. The visible
// shoulder/elbow/free arm poses are authored together; the blade follows
// the hand bone at its fixed grip offset. Key poses only (not world paths).
const slashArmKeys=continuousQuaternionKeys(chooseSequence([
 armKey(.12,track(slashBody,.12),[-.34,-.32,.09],[.405,.865,.12],1.20,.60,[.55,-1,-.30]),
 armKey(.25,track(slashBody,.25),[-.35,-.29,.04],[.47,1.03,-.135],2.12,.38,[.75,-.85,-.35]),
 armKey(.34,track(slashBody,.34),[-.35,-.29,.06],[.54,1.04,.035],1.78,.22,[.72,-.9,-.15]),
 armKey(.43,track(slashBody,.43),[-.34,-.33,.06],[.39,1.02,.37],.75,.06,[.60,-1,-.15]),
 armKey(.49,track(slashBody,.49),[-.36,-.35,.015],[.14,.985,.62],-.22,.02,[.40,-1,-.10]),
 armKey(.58,track(slashBody,.58),[-.37,-.34,-.04],[-.13,.92,.46],-1.20,-.17,[.15,-1,-.12]),
 armKey(.68,track(slashBody,.68),[-.35,-.36,-.055],[-.25,.83,.28],-1.58,-.25,[.10,-1,-.18]),
 armKey(.77,track(slashBody,.77),[-.33,-.36,.01],[-.16,.77,.28],-1.28,.35,[.25,-1,-.18]),
 armKey(.88,track(slashBody,.88),[-.33,-.36,.07],[.14,.775,.29],-.25,.78,[.5,-1,-.15]),
 ]));
const stepBody=[
 row(0,guard),row(.12,changed(guard,{0:.035,1:.702,2:-.030,4:.16})),
 row(.30,changed(guard,{0:.008,1:.694,2:.070,3:.055,4:.09,6:.035})),
 row(.45,changed(guard,{0:-.032,1:.679,2:.116,3:.065,4:.06,6:.04})),
 row(.60,changed(guard,{0:-.037,1:.679,2:.162,3:.035,4:.07,6:.035})),
 row(.78,changed(guard,{0:-.020,1:.702,2:.214,4:.09})),
 row(1,changed(guard,{2:.215}))
];
function relaxedArm(t,step=false){
 applyArm(relaxedGuardArm);
 // Subtle local shoulder and elbow movement, preserving exact endpoint guard.
 if(step){
  // Left foot leads, right follows. Counter-swing around the chest's
  // lateral axis, with a smaller range for the loaded sword arm.
  const w=track([[0,0],[.16,0],[.36,1],[.50,.38],[.72,-1],[.90,-.32],[1,0]],t)[0];
  const chestPitch=(bone,angle)=>bone.quaternion.premultiply(Q(angle,0,0));
  chestPitch(B.armL,.28*w);
  chestPitch(B.armR,-.095*w);
  B.elbowL.quaternion.multiply(Q(-.065*w,0,0));
  // Counter-rotate the sword hand against the small shoulder rock in
  // chest space by a fraction, preserving its comfortable ready angle.
  rig.root.updateMatrixWorld(true);
  const hand=B.handR,world=hand.getWorldQuaternion(new T.Quaternion()),chest=B.spine.getWorldQuaternion(new T.Quaternion());
  const correction=chest.clone().multiply(Q(.045*w,0,0)).multiply(chest.clone().invert());
  hand.quaternion.copy(hand.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(correction.multiply(world)));
  return;
 }
 const u=(1-Math.cos(2*Math.PI*t))/2;
 B.armL.quaternion.multiply(Q(.020*u,0,-.018*u));
 B.elbowL.quaternion.multiply(Q(-.035*u,0,0));
 B.armR.quaternion.multiply(Q(-.012*u,0,.015*u));
 B.elbowR.quaternion.multiply(Q(.018*u,0,0));
}
const defs={
 idle:{duration:2.8,beats:[[0,"Guard"]],contact:[],evaluate(t){
  const wave=Math.sin(2*Math.PI*t)**3,breath=(1-Math.cos(2*Math.PI*t))/2;
  bodyPose(changed(guard,{0:.005*wave,1:guard[1]+.003*breath,4:guard[4]+.012*wave,6:guard[6]+.010*breath}),left,right);
  relaxedArm(t);return capture();
 }},
 step:{duration:1.25,beats:[[0,"Guard"],[.08,"Shift support"],[.17,"Lead step"],[.44,"Weight transfer"],[.58,"Rear foot follows"],[.93,"Guard"]],contact:[],evaluate(t){
  bodyPose(track(stepBody,t),stepFoot(left,.16,.44,t,.22,.062),stepFoot(right,.53,.88,t,.22,.048));
  relaxedArm(t,true);return capture();
 }},
 slash:{duration:1.75,beats:[[0,"Guard"],[.08,"Load"],[.34,"Drive"],[.49,"Through target"],[.54,"Follow-through"],[.73,"Recover"]],contact:[.485,.518],evaluate(t){
  bodyPose(track(slashBody,t),left,right);
  applyArm(track(slashArmKeys,t));return capture();
 }}
};
const clips={};
for(const [name,d] of Object.entries(defs)){
 const count=Math.round(d.duration*60);
 const frames=Array.from({length:count+1},(_,i)=>{try{return d.evaluate(i/count)}catch(e){throw Error(name+" at "+i+"/"+count+": "+e.message)}});
 clips[name]={duration:d.duration,beats:d.beats,contact:d.contact,frames};
}
const out="/* Generated by tools/bake_skeletal_clips.cjs; original motion, no external data. */\n(function(root,data){if(typeof module===\"object\"&&module.exports)module.exports=data;else root.SkeletalClips=data;})(typeof globalThis!==\"undefined\"?globalThis:this,"+JSON.stringify({version:2,names:Rig.names,clips})+");\n";
const dest=path.join(assets,"skeletal_clips.js");
if(process.argv.includes("--check")){if(fs.readFileSync(dest,"utf8")!==out)throw Error("Baked clip mismatch");console.log("SKELETAL_BAKE=PASS exact generated asset");}
else{fs.writeFileSync(dest,out);console.log("SKELETAL_BAKE",Object.entries(clips).map(([k,v])=>k+":"+v.frames.length).join(" "),out.length,"bytes");}
