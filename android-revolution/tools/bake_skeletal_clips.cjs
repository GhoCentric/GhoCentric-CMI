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
// Build 23 guard and compact step retained exactly; Build 24 reauthors
// only the sword cut. Distances are in rig units.
const left=foot(-.135,.075,.120),right=foot(.135,.075,-.145);
const guard=[0,.709,-.005, .025,.12,0, .025,-.08,0, -.015,-.04,0];
// Guard/step hand positions are relative to the spine. Sword yaw and elevation are
// authored in the stage coordinate system, with rising/falling blade arc.
// A positive yaw points toward the sword-side shoulder (+X).
const guardHands=[-.205,-.045,.12, .305,-.070,.235, .22,.70];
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
function pose(body,hands,l,r,footYawL=.035,footYawR=.40,worldWrist=null){
 const [x,y,z,px,py,pz,sx,sy,sz,hx,hy,hz]=body;
 B.pelvis.position.set(x,y,z);B.pelvis.quaternion.copy(Q(px,py,pz));B.spine.quaternion.copy(Q(sx,sy,sz));B.head.quaternion.copy(Q(hx,hy,hz));
 rig.root.updateMatrixWorld(true);
 // Both knees remain directed along their respective planted foot headings.
 chain(B.thighL,B.kneeL,B.footL,l,V(-.06,0,1).applyQuaternion(Q(0,footYawL,0)),Rig.lengths.thigh,Rig.lengths.shin,Q(0,footYawL,0));
 chain(B.thighR,B.kneeR,B.footR,r,V(.06,0,1).applyQuaternion(Q(0,footYawR,0)),Rig.lengths.thigh,Rig.lengths.shin,Q(0,footYawR,0));
 rig.root.updateMatrixWorld(true);
 const [lx,ly,lz,rx,ry,rz,yaw,elev]=hands,sp=B.spine.getWorldQuaternion(new T.Quaternion());
 const direction=V(Math.sin(yaw)*Math.cos(elev),Math.sin(elev),Math.cos(yaw)*Math.cos(elev));
 chain(B.armL,B.elbowL,B.handL,B.spine.localToWorld(V(lx,ly,lz)),V(-.55,-1,-.16).applyQuaternion(sp),Rig.lengths.upperArm,Rig.lengths.forearm,null);
 // Solve wrist location, then orient the grip about the authored blade
 // direction using the actual forearm plane. This avoids the minimal-rotation
 // up-to-direction solution that spun the fist around the blade.
 chain(B.armR,B.elbowR,B.handR,(worldWrist?V(...worldWrist):B.spine.localToWorld(V(rx,ry,rz))),V(.72,-1,-.06).applyQuaternion(sp),Rig.lengths.upperArm,Rig.lengths.forearm,new T.Quaternion());
 rig.root.updateMatrixWorld(true);
 const wrist=B.handR.getWorldPosition(V()),elbow=B.elbowR.getWorldPosition(V()),forearm=wrist.clone().sub(elbow).normalize();
 // Reconstruct the hand basis: palm travels along local +Z, blade along +Y.
 // A fixed small palm offset connects the forearm to the fist and hilt.
 const zAxis=forearm.clone().addScaledVector(direction,-forearm.dot(direction));
 if(zAxis.lengthSq()<.0008)throw Error("degenerate grip plane");
 zAxis.normalize();const xAxis=direction.clone().cross(zAxis).normalize();
 const grip=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(xAxis,direction,zAxis));
 B.handR.quaternion.copy(B.elbowR.getWorldQuaternion(new T.Quaternion()).invert().multiply(grip));
 const scalars=[...B.pelvis.position.toArray(),...Rig.names.flatMap(n=>B[n].quaternion.toArray())];
 return scalars.map(n=>Math.round(n*1e6)/1e6);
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
// Original cut staging: world-space wrist arc across the shoulder line, with
// the blade rising behind the crown, then sweeping past the target. Keeping
// the wrist path in stage space avoids a forward lunge caused by compounding
// torso rotation and a local forward hand goal. Angles are unwrapped.
const slashHands=[
 row(0,guardHands),
 row(.10,[-.205,-.050,.105,0,0,0,.70,.92]),
 row(.23,[-.210,-.060,.090,0,0,0,2.40,.78]),
 row(.32,[-.205,-.045,.085,0,0,0,2.27,.58]),
 row(.39,[-.210,-.055,.075,0,0,0,1.32,.36]),
 row(.46,[-.220,-.065,.070,0,0,0,.15,.09]),
 row(.50,[-.232,-.078,.075,0,0,0,-.40,-.13]),
 row(.58,[-.242,-.075,.085,0,0,0,-1.28,-.55]),
 row(.66,[-.224,-.055,.120,0,0,0,-1.68,-.65]),
 row(.71,[-.217,-.050,.120,0,0,0,-2.10,-.04]),
 row(.77,[-.212,-.045,.125,0,0,0,-1.95,.80]),
 row(.88,[-.205,-.045,.120,0,0,0,-.18,1.12]),
 row(1,guardHands)
];
// Start/end are resolved from the exact original guard, not rounded by hand.
pose(guard,guardHands,left,right);rig.root.updateMatrixWorld(true);
const guardWrist=B.handR.getWorldPosition(V()).toArray();
const wristArc=[
 row(0,guardWrist),row(.10,[.40,1.09,.12]),row(.23,[.40,1.28,-.15]),
 row(.32,[.46,1.29,-.05]),row(.39,[.54,1.23,.18]),
 row(.46,[.22,1.10,.447]),row(.50,[.02,1.04,.426]),
 row(.58,[-.28,.91,.32]),row(.66,[-.324,.868,.169]),
 row(.71,[-.254,.907,.276]),row(.77,[-.108,.984,.311]),
 row(.88,[.176,1.002,.234]),row(1,guardWrist)
];
const stepBody=[
 row(0,guard),row(.12,changed(guard,{0:.035,1:.702,2:-.030,4:.16})),
 row(.30,changed(guard,{0:.008,1:.694,2:.070,3:.055,4:.09,6:.035})),
 row(.45,changed(guard,{0:-.032,1:.679,2:.116,3:.065,4:.06,6:.04})),
 row(.60,changed(guard,{0:-.037,1:.679,2:.162,3:.035,4:.07,6:.035})),
 row(.78,changed(guard,{0:-.020,1:.702,2:.214,4:.09})),
 row(1,changed(guard,{2:.215}))
];
const defs={
 idle:{duration:2.8,beats:[[0,"Guard"]],contact:[],evaluate(t){
  const wave=Math.sin(2*Math.PI*t)**3,breath=(1-Math.cos(2*Math.PI*t))/2;
  return pose(changed(guard,{0:.005*wave,1:guard[1]+.003*breath,4:guard[4]+.012*wave,6:guard[6]+.010*breath}),
  changed(guardHands,{1:guardHands[1]+.004*breath,4:guardHands[4]+.006*breath,7:guardHands[7]+.014*breath}),left,right);
 }},
 step:{duration:1.25,beats:[[0,"Guard"],[.08,"Shift support"],[.17,"Lead step"],[.44,"Weight transfer"],[.58,"Rear foot follows"],[.93,"Guard"]],contact:[],evaluate(t){
  return pose(track(stepBody,t),changed(guardHands,{1:guardHands[1]-.012*Math.sin(Math.PI*t)**2,4:guardHands[4]+.018*Math.sin(Math.PI*t)**2,7:guardHands[7]-.035*Math.sin(Math.PI*t)**2}),stepFoot(left,.16,.44,t,.22,.062),stepFoot(right,.53,.88,t,.22,.048));
 }},
 slash:{duration:1.75,beats:[[0,"Guard"],[.08,"Load"],[.32,"Drive"],[.47,"Through target"],[.52,"Follow-through"],[.72,"Recover"]],contact:[.47,.49],evaluate(t){
  if(t===0||t===1)return pose(guard,guardHands,left,right);
  return pose(track(slashBody,t),track(slashHands,t),left,right,.035,.40,track(wristArc,t));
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
