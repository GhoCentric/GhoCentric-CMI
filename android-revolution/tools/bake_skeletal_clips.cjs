// Original animation authoring source. Bake offline; runtime consumes only local rotations.
// Continuous cubic paths, planted-foot constraints and rigid limb construction are evaluated HERE.
const fs=require("node:fs"),path=require("node:path");
const assets=path.join(__dirname,"../app/src/main/assets");
const T=require(path.join(assets,"vendor/three.min.js")),Motion=require(path.join(assets,"swordplay.js"))(T);
const Rig=require(path.join(assets,"skeletal_lab.js"))(T,Motion,null);
const scene=new T.Scene(),rig=Rig.create(scene),B=rig.bones,V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const UP=V(0,1,0);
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
const left=foot(-.15,.075,.17),right=foot(.15,.075,-.18);
const guard=[0,.635,0, 0,.14,0, -.065,.08,0, 0,-.12,0];
const guardHands=[-.29,.02,.32, .28,.015,.31, .10,.71,.70];
const windHands=[-.32,.01,.25, .46,.12,-.10, .94,.25,-.24];
const finishHands=[-.28,.02,.30, -.14,-.04,.30, -.92,.12,.34];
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
 end.quaternion.copy(worldLower.clone().invert().multiply(endOrientation));
}
function pose(body,hands,l,r,footYawL=.04,footYawR=.29){
 const [x,y,z,px,py,pz,sx,sy,sz,hx,hy,hz]=body;
 B.pelvis.position.set(x,y,z);B.pelvis.quaternion.copy(Q(px,py,pz));B.spine.quaternion.copy(Q(sx,sy,sz));B.head.quaternion.copy(Q(hx,hy,hz));
 rig.root.updateMatrixWorld(true);
 chain(B.thighL,B.kneeL,B.footL,l,V(-.10,0,1),Rig.lengths.thigh,Rig.lengths.shin,Q(0,footYawL,0));
 chain(B.thighR,B.kneeR,B.footR,r,V(.10,0,1),Rig.lengths.thigh,Rig.lengths.shin,Q(0,footYawR,0));
 rig.root.updateMatrixWorld(true);
 const [lx,ly,lz,rx,ry,rz,ax,ay,az]=hands,sp=B.spine.getWorldQuaternion(new T.Quaternion());
 const swordDirection=V(ax,ay,az).normalize().applyQuaternion(sp),swordQ=new T.Quaternion().setFromUnitVectors(UP,swordDirection);
 chain(B.armL,B.elbowL,B.handL,B.spine.localToWorld(V(lx,ly,lz)),V(-.75,-1,0).applyQuaternion(sp),Rig.lengths.upperArm,Rig.lengths.forearm,Q(-.3,0,0));
 chain(B.armR,B.elbowR,B.handR,B.spine.localToWorld(V(rx,ry,rz)),V(.72,-1,0).applyQuaternion(sp),Rig.lengths.upperArm,Rig.lengths.forearm,swordQ);
 const scalars=[...B.pelvis.position.toArray(),...Rig.names.flatMap(n=>B[n].quaternion.toArray())];
 return scalars.map(n=>Math.round(n*1e6)/1e6);
}
function row(t,v){return [t,...v]}
function changed(a,changes){const b=[...a];for(const [i,v] of Object.entries(changes))b[i]=v;return b}
function stepFoot(base,begin,end,t,dist,lift){
 const u=T.MathUtils.clamp((t-begin)/(end-begin),0,1),v=ease(u);
 return base.clone().add(V(0,lift*Math.sin(Math.PI*v)**2,dist*v));
}
const slashBody=[
 row(0,guard),row(.19,changed(guard,{0:.034,1:.625,2:-.025,4:.23,7:.29,10:-.38})),
 row(.29,changed(guard,{0:.045,1:.615,2:-.055,4:.27,7:.37,10:-.51})),
 row(.47,changed(guard,{0:-.012,1:.617,2:.075,3:-.055,4:-.17,7:-.22,10:.38})),
 row(.59,changed(guard,{0:-.045,1:.609,2:.095,3:-.09,4:-.32,7:-.32,10:.62})),
 row(.72,changed(guard,{0:-.032,1:.623,2:.060,4:-.18,7:-.16,10:.3})),row(1,guard)
];
const slashHands=[
 row(0,guardHands),row(.20,windHands),row(.29,changed(windHands,{3:.48,4:.105,5:-.135,6:.90,7:.15,8:-.36})),
 row(.43,changed(guardHands,{3:.39,4:.105,5:.25,6:.70,7:.09,8:.71})),
 row(.49,changed(guardHands,{3:.26,4:.09,5:.40,6:.14,7:.025,8:.99})),
 row(.59,finishHands),row(.71,changed(finishHands,{3:-.04,4:-.055,6:-.78,7:.30,8:.55})),row(1,guardHands)
];
const defs={
 idle:{duration:2.4,beats:[[0,"Guard"]],contact:[],evaluate(t){
  const wave=Math.sin(2*Math.PI*t)**3,breath=(1-Math.cos(2*Math.PI*t))/2;
  return pose(changed(guard,{0:.011*wave,1:guard[1]+.010*breath,4:guard[4]+.023*wave,6:guard[6]-.022*breath}),
  changed(guardHands,{1:guardHands[1]+.009*breath,4:guardHands[4]+.012*breath}),left,right);
 }},
 step:{duration:1.8,beats:[[0,"Guard"],[.12,"Lead step"],[.45,"Weight transfer"],[.61,"Rear foot follows"],[.92,"Guard"]],contact:[],evaluate(t){
  const z=.30*ease((t-.10)/.78),dip=.038*Math.sin(Math.PI*t)**2;
  const body=changed(guard,{1:guard[1]-dip,2:z,0:.022*Math.sin(2*Math.PI*t)**3});
  return pose(body,guardHands,stepFoot(left,.10,.47,t,.30,.115),stepFoot(right,.51,.88,t,.30,.10));
 }},
 slash:{duration:2.1,beats:[[0,"Guard"],[.08,"Wind-up"],[.29,"Swing"],[.46,"Through target"],[.60,"Follow-through"],[.74,"Recover"]],contact:[.47,.49],evaluate(t){
  return pose(track(slashBody,t),track(slashHands,t),left,right,.04,.29);
 }}
};
const clips={};
for(const [name,d] of Object.entries(defs)){
 const count=Math.round(d.duration*60);
 const frames=Array.from({length:count+1},(_,i)=>d.evaluate(i/count));
 clips[name]={duration:d.duration,beats:d.beats,contact:d.contact,frames};
}
const out="/* Generated by tools/bake_skeletal_clips.cjs; original motion, no external data. */\n(function(root,data){if(typeof module===\"object\"&&module.exports)module.exports=data;else root.SkeletalClips=data;})(typeof globalThis!==\"undefined\"?globalThis:this,"+JSON.stringify({version:1,names:Rig.names,clips})+");\n";
const dest=path.join(assets,"skeletal_clips.js");
if(process.argv.includes("--check")){if(fs.readFileSync(dest,"utf8")!==out)throw Error("Baked clip mismatch");console.log("SKELETAL_BAKE=PASS exact generated asset");}
else{fs.writeFileSync(dest,out);console.log("SKELETAL_BAKE",Object.entries(clips).map(([k,v])=>k+":"+v.frames.length).join(" "),out.length,"bytes");}
