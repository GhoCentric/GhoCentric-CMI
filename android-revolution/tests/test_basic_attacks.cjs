const assert=require("node:assert/strict"),path=require("node:path"),root=path.join(__dirname,"../app/src/main/assets/");
const T=require(root+"vendor/three.min.js"),S=require(root+"skeletal_lab.js")(T,require(root+"swordplay.js")(T),require(root+"skeletal_clips.js")),C=require(root+"cut_target.js")(T),I=require(root+"infantry_model.js")(T);
const V=(...a)=>new T.Vector3(...a),Q=()=>new T.Quaternion(),deg=x=>x*180/Math.PI;
const clamp=T.MathUtils.clamp;
const hash=filename=>require("node:crypto").createHash("sha256").update(require("node:fs").readFileSync(root+filename)).digest("hex");
// Device-approved Build 42 tracks are immutable during this targeted repair.
assert.equal(hash("twohand_clip.js"),"ea9b5660fc329fafe68aa36d203581fd612db03f901432d3dc2a9fb29ea83c85");
assert.equal(hash("diagonal_clip.js"),"30d283921ea58556168134d05f180b808ff0056274ff7057521a0a3883a80bb6");
assert.equal(hash("skeletal_clips.js"),"a5fddf727fbfb11bb1fc420a3051e72cfb42e7139b28905217f10b57f95a25b0");
assert.equal(hash("overhead_clip.js"),"53ad14784501a49951f5cc93eea984e24af3cb0474cff2d174c586f779492af9");
assert.equal(hash("thrust_clip.js"),"ba892ea9301dbaf954878f8579cb4eed4b75d077c9038bf55908bb107d6d760b");
assert.notEqual(hash("halfthrust_clip.js"),"d1ea6272b34909b8c02f7ad13f56e35c136eee3c79963deeb2569235ce6b203e");
for(const name of ["overhead","thrust","halfthrust","assistedsweep"]){
 const clip=require(root+name+"_clip.js"),thrust=clip.kind==="thrust",half=name==="halfthrust",sweep=name==="assistedsweep",bladeSupport=half||sweep,D=require(root+"diagonal_lab.js")(T,S,clip,C),stage=new T.Scene(),r=S.create(stage),fx=D.create(stage),model=I.create(r,true);S.extendGrip(r,clip.compactGrip);S.setHand(r,"R");
 const p=name=>r.bones[name].getWorldPosition(V()),dir=(name,...v)=>V(...v).applyQuaternion(r.bones[name].getWorldQuaternion(Q()));
 // Ring envelope from the rigid cuirass, including its center keel.
 const rings=[[-.168,.148,.112,.009],[-.133,.163,.120,.009],[-.068,.185,.138,.006],[.012,.207,.145,.002],[.085,.213,.130,-.006],[.151,.176,.107,-.008],[.190,.103,.087,-.004],[.204,.078,.075,0]];
 function armorGap(point,pad){
  const y=clamp(point.y,rings[0][0],rings.at(-1)[0]),i=Math.max(1,rings.findIndex(k=>k[0]>=y)),a=rings[i-1],b=rings[i],u=(y-a[0])/(b[0]-a[0]),[x,z,cz]=[1,2,3].map(k=>a[k]+u*(b[k]-a[k]));
  if(Math.abs(point.y-y)>pad||Math.abs(point.x)>x+pad)return Infinity;
  return Math.abs(point.z-cz)-(z+pad)*Math.sqrt(Math.max(0,1-(point.x/(x+pad))**2))-.009;
 }
 assert.equal(clip.duration,name==="overhead"||sweep?1.30:1.10,"authored full-motion duration");
 assert.equal(clip.frames.length,name==="overhead"||sweep?234:198,"preserve bake sample count");
 const n=clip.frames.length-1,stats={grip:0,axis:0,wrist:0,elbow:180,foot:0,tip:Infinity,clearance:Infinity,jump:0,edgeFlat:0,accel:0,gripClearance:Infinity,lead:0,lift:0,plantError:0,leftElbowAccel:0,leftJointAccel:0,armJump:0,armAccel:0,rearRoll:0,rearHeel:0,rearAnkle:0,leadAnkle:0,floor:Infinity,elbowAboveL:-Infinity,elbowAboveR:-Infinity};
 const foot=()=>[...p("footL").toArray(),...p("footR").toArray()];
 const hilt=()=>r.sword.localToWorld(V(0,0,0));
 S.sampleClip(r,clip,0);const guardHilt=hilt(),guardLocal=r.bones.spine.worldToLocal(guardHilt.clone());
 const first=foot(),toe=V(0,-.075,.184),heel=V(0,-.075,-.080),R=r.bones.footR,L=r.bones.footL;
 const toeR=R.localToWorld(toe.clone()),heelR=R.localToWorld(heel.clone()),qR=R.getWorldQuaternion(Q()),qL=L.getWorldQuaternion(Q()),toeL=L.localToWorld(toe.clone());
 const footMesh={};
 for(const side of ["R","L"]){
  const attr=model.original.attributes.position,si=model.original.attributes.skinIndex,sw=model.original.attributes.skinWeight,idx=S.names.indexOf("foot"+side);
  // Extract real rigid boot vertices in foot bind coordinates; all other model surfaces stay unchanged.
  const bindInv=r.skeleton.boneInverses[idx];
  footMesh[side]=Array.from({length:attr.count},(_,i)=>i).filter(i=>si.getX(i)===idx&&sw.getX(i)>.99999).map(i=>V().fromBufferAttribute(attr,i).applyMatrix4(bindInv));
  assert.ok(footMesh[side].length>100);
 }
 const parts=[{y:clip.target.y,radius:Math.max(.145,clip.target.radius),height:clip.target.height},{y:(clip.target.y+clip.target.height/2+.11)/2,radius:Math.hypot(.055,.055),height:clip.target.y+clip.target.height/2-.11},{y:.055,radius:Math.hypot(.24,.245),height:.11}];
 const segments=[[[0,.085,0],[0,.93,0],.044],[[-.115,.068,0],[.115,.068,0],.029],[[0,bladeSupport?-.08:-.19,0],[0,.068,0],.037],[[0,bladeSupport?-.105:-.215,0],[0,bladeSupport?-.105:-.215,0],.047]];
 function collision(inv){
  for(const [a,b,pad] of segments){const A=r.sword.localToWorld(V(...a)).applyMatrix4(inv),B=r.sword.localToWorld(V(...b)).applyMatrix4(inv),d=B.clone().sub(A);
   for(const part of parts){let lo=0,hi=1,hh=part.height/2+pad;
    if(Math.abs(d.y)<1e-9){if(Math.abs(A.y-part.y)>hh)continue;}
    else{const l=(part.y-hh-A.y)/d.y,h=(part.y+hh-A.y)/d.y;lo=Math.max(lo,Math.min(l,h));hi=Math.min(hi,Math.max(l,h));if(lo>hi)continue;}
    const k=clamp(-(A.x*d.x+A.z*d.z)/(d.x*d.x+d.z*d.z||1),lo,hi);
    if(Math.hypot(A.x+d.x*k,A.z+d.z*k)<=part.radius+pad)return true;
   }
  }return false;
 }
 function inspect(u){
  // Rear hilt, pommel, and crossguard, including during solid withdrawal.
  for(const [pa,pb,pad] of segments.slice(1)){
   for(let k=0;k<=20;k++){
    const world=r.sword.localToWorld(V(...pa).lerp(V(...pb),k/20));
    const gap=armorGap(r.bones.spine.worldToLocal(world.clone()),pad);
    stats.gripClearance=Math.min(stats.gripClearance,gap);
    assert.ok(gap>0,name+" rear hilt/crossguard intersects chest at "+u+" gap "+gap+" world "+world.toArray());
    const pelvis=r.bones.pelvis.worldToLocal(world.clone());
    if(pelvis.y>=-.105-pad&&pelvis.y<=.132+pad)assert.ok((pelvis.x/(.19+pad))**2+((pelvis.z-.005)/(.145+pad))**2>1,name+" hilt enters waist envelope at "+u);
   }
  }
  const h=r.sword.localToWorld(V(0,0,0)),blade=dir("handR",0,1,0);
  for(const side of ["R","L"]){
   const center=h.clone().addScaledVector(blade,side==="L"?(clip.secondarySocket??-clip.gripSpacing):0);
   stats.grip=Math.max(stats.grip,r.bones["hand"+side].localToWorld(V(0,0,.055)).distanceTo(center));
   stats.axis=Math.max(stats.axis,deg(dir("hand"+side,0,1,0).angleTo(blade)));
   stats.wrist=Math.max(stats.wrist,deg(dir("hand"+side,0,0,1).angleTo(p("hand"+side).sub(p("elbow"+side)))));
   stats.elbow=Math.min(stats.elbow,deg(p("arm"+side).sub(p("elbow"+side)).angleTo(p("hand"+side).sub(p("elbow"+side)))));
  }
  const current=foot().map((x,i)=>x-first[i]);
  // A roll is allowed; the contacted sole point must stay fixed, not the ankle.
  stats.foot=Math.max(stats.foot,R.localToWorld(toe.clone()).distanceTo(toeR));
  stats.rearHeel=Math.max(stats.rearHeel,R.localToWorld(heel.clone()).y-heelR.y);
  stats.rearRoll=Math.max(stats.rearRoll,deg(R.getWorldQuaternion(Q()).angleTo(qR)));
  for(const side of ["R","L"]){
   const b=r.bones["foot"+side],up=dir("foot"+side,0,1,0),shin=p("knee"+side).sub(p("foot"+side));
   const angle=deg(shin.angleTo(up)),height=r.bones.spine.worldToLocal(p("elbow"+side)).y-r.bones.spine.worldToLocal(p("arm"+side)).y;
   stats[side==="R"?"rearAnkle":"leadAnkle"]=Math.max(stats[side==="R"?"rearAnkle":"leadAnkle"],angle);
   stats["elbowAbove"+side]=Math.max(stats["elbowAbove"+side],height);
   for(const v of footMesh[side])stats.floor=Math.min(stats.floor,b.localToWorld(v.clone()).y);
  }
  if(thrust){
   const [x,y,z]=current;
   assert.ok(Math.abs(x)<.03&&y>=-.003&&y<.12&&z>=-.02&&z<.28,"bounded lead-foot swing with pitch");
   stats.lead=Math.max(stats.lead,z);stats.lift=Math.max(stats.lift,y);
   const plantAt=half?.36:.38,start=half?.16:.21;
   if(u<=start||u>=.90||u>=plantAt&&u<=.65){
    const goal=u>=plantAt&&u<=.65?(half?.18:.24):0;
    stats.plantError=Math.max(stats.plantError,Math.abs(z-goal),Math.abs(y),Math.abs(x),L.getWorldQuaternion(Q()).angleTo(qL));
   }
  }else if(sweep)stats.plantError=Math.max(stats.plantError,L.localToWorld(toe.clone()).distanceTo(toeL));
  else stats.plantError=Math.max(stats.plantError,Math.abs(current[0]),Math.abs(current[1]),Math.abs(current[2]),L.getWorldQuaternion(Q()).angleTo(qL));
  const a=r.sword.localToWorld(V(0,.085,0)),b=r.sword.localToWorld(V(0,.93,0)),d=b.clone().sub(a);stats.tip=Math.min(stats.tip,b.y);
  for(const [joint,min] of [["head",.24],["spine",.20],["pelvis",.24],["kneeL",.135],["kneeR",.135]]){
   const v=p(joint),dist=v.distanceTo(a.clone().addScaledVector(d,clamp(v.clone().sub(a).dot(d)/d.lengthSq(),0,1)));stats.clearance=Math.min(stats.clearance,dist);assert.ok(dist>min,joint+" blade clearance");
  }
 }
 if(bladeSupport){
  const xs=clip.frames.map(f=>f[0]),zs=clip.frames.map(f=>f[2]);
  assert.ok(Math.max(...xs)-Math.min(...xs)>(sweep?.12:.035),"visible asymmetric weight shift");
  const travel=(a,b)=>V(...clip.blade[Math.round(a*n)].slice(3)).distanceTo(V(...clip.blade[Math.round(b*n)].slice(3)))/(b-a);
  assert.ok(travel(.36,.47)>travel(.12,.23)*1.15,"driven stroke faster than preparation");
  assert.ok(Math.max(...zs)-Math.min(...zs)>(sweep?.19:.23),"whole-body spatial contrast");
 }
 const accepted=require(root+"twohand_clip.js").frames[0],other=require(root+(name==="overhead"?"thrust":"overhead")+"_clip.js").frames[0];
 if(bladeSupport){assert.notDeepEqual(clip.frames[0],other);assert.ok(sweep?clip.secondarySocket===.23:clip.secondarySocket===.28,"secondary socket on first section of blade");}
 else assert.deepEqual(clip.frames[0],other);
 assert.deepEqual(clip.frames[0].slice(0,3),accepted.slice(0,3));
 for(let k=3;k<accepted.length;k+=4)if(k<15||k>=39)assert.ok(deg(Q().fromArray(accepted,k).normalize().angleTo(Q().fromArray(clip.frames[0],k).normalize()))<.001,"shared guard pose");
 assert.deepEqual(clip.frames[0],clip.frames.at(-1));assert.deepEqual(clip.blocked.withdrawal.frames.at(-1),clip.frames[0]);
 for(let i=0;i<=4*n;i++){const u=i/(4*n);S.sampleClip(r,clip,u);inspect(u);}
 let previousElbow=null,previousVelocity=null;
 for(let i=1;i<=n;i++){
  const t=i/n;S.sampleClip(r,clip,t);
  const local=side=>r.bones.spine.worldToLocal(p("elbow"+side));
  const R=local("R"),L=local("L");
  if(previousElbow){const velocity=L.clone().sub(previousElbow);if(previousVelocity)stats.leftElbowAccel=Math.max(stats.leftElbowAccel,velocity.distanceTo(previousVelocity));previousVelocity=velocity;}
  previousElbow=L.clone();
  assert.ok(Math.abs(r.bones.pelvis.position.x)<(sweep?.080:half?.035:.001),"centerline weight transfer");
  if(thrust&&!half&&t>=.15&&t<=.80){
   // Side chamber may briefly open the upper arm; require tuck again during drive and recovery.
   const chamber=t<.40;
   assert.ok(R.y<(chamber?.18:.15)&&L.y<(half?.15:.10)&&Math.abs(R.x)<(chamber?.515:.44)&&Math.abs(L.x)<.36,name+" elbows at "+t+" R="+R.toArray()+" L="+L.toArray());
  }
  if(name==="overhead"&&t>=.43&&t<=.70){
   assert.ok(R.y<.24&&L.y<.12,"both elbows descend around overhead contact");
   assert.ok(L.y<.15,"left elbow is below its shoulder during contact and finish");
  }
  for(let k=3;k<clip.frames[i].length;k+=4){
   const q=Q().fromArray(clip.frames[i-1],k).normalize().invert().multiply(Q().fromArray(clip.frames[i],k).normalize());
   const joint=S.names[(k-3)/4],arm=/^(arm|elbow|hand)[LR]$/.test(joint);
   stats.jump=Math.max(stats.jump,deg(q.angleTo(Q())));
   if(arm)stats.armJump=Math.max(stats.armJump,deg(q.angleTo(Q())));
   if(i>1){const a=Q().fromArray(clip.frames[i-2],k).normalize().invert().multiply(Q().fromArray(clip.frames[i-1],k).normalize());const accel=deg(a.angleTo(q));stats.accel=Math.max(stats.accel,accel);
    if(arm)stats.armAccel=Math.max(stats.armAccel,accel);
    if(/^(arm|elbow|hand)L$/.test(joint))stats.leftJointAccel=Math.max(stats.leftJointAccel,accel);}
  }
  if((name==="overhead"||sweep)&&i/n>=clip.contact[0]&&i/n<=clip.contact[1]){
   S.sampleClip(r,clip,i/n);const vel=V(...clip.blade[i+1].slice(3)).sub(V(...clip.blade[i-1].slice(3))).normalize();stats.edgeFlat=Math.max(stats.edgeFlat,Math.abs(vel.dot(V(0,0,1).applyQuaternion(r.sword.getWorldQuaternion(Q())))));
  }
 }
 const fixed=new T.Matrix4().makeTranslation(0,0,-clip.target.z);
 for(let i=0;i<=1600;i++){const frame=D.sample(r,i/1600,"solid");inspect(frame.withdraw===null?frame.u:clip.blocked.stop*(1-frame.withdraw**2*(3-2*frame.withdraw)));D.effects(fx,frame);fx.dummy.updateMatrixWorld(true);assert.ok(!collision(fixed),name+" solid still envelope "+i);assert.ok(!collision(fx.dummy.matrixWorld.clone().invert()),name+" solid moving envelope "+i);}
 const tip=u=>V(...clip.blade[Math.round(u*n)].slice(3));
 if(name==="overhead"){
  S.sampleClip(r,clip,.29);
  const raised=r.bones.spine.worldToLocal(hilt());
  assert.ok(raised.y>.40&&raised.y<.46&&raised.z>.23&&raised.z<.29,"blocked overhead preparation: visibly raised hilt");
  S.sampleClip(r,clip,.32);assert.ok(Math.abs(r.bones.spine.worldToLocal(hilt()).y-raised.y)<.007,"held high anticipation pose");
  assert.ok(clip.contact[0]*clip.duration<.70,"overhead reaches straw before 700ms");
  S.sampleClip(r,clip,.43);
  const lean=V(0,1,0).applyQuaternion(r.bones.spine.getWorldQuaternion(Q()));
  assert.ok(lean.z>Math.sin(12*Math.PI/180),"torso leads overhead drive");
  assert.ok(stats.leftElbowAccel<.00085&&stats.leftJointAccel<.39,"bounded left elbow positional and angular sample changes "+stats.leftElbowAccel+" "+stats.leftJointAccel);
  assert.ok(clip.frames[Math.round(.56*n)][2]-clip.frames[0][2]>.13,"overhead weight transfer");
  assert.ok(tip(.29).y>1.90&&tip(.29).z<0&&tip(.62).y<.68,"overhead high to low arc");assert.ok(tip(.29).x-tip(.56).x>.38&&stats.edgeFlat<.18,"oblique edge-led cut");
  const plane=C.plane(clip);assert.ok(Math.abs(plane.normal.x)>.85&&Math.abs(plane.normal.y)>.20,"oblique cut plane");
  S.sampleClip(r,clip,.31);const liftElbow=r.bones.spine.worldToLocal(p("elbowL"));S.sampleClip(r,clip,.43);const driveElbow=r.bones.spine.worldToLocal(p("elbowL"));assert.ok(liftElbow.y-driveElbow.y>.035,"left elbow descends during drive, before contact");
  const fragments=C.split(clip.target.radius,clip.target.height,plane);assert.ok(fragments.every(f=>f.cap.length>=3));
 }else if(sweep){
  assert.ok(tip(.25).x>.70&&tip(.65).x<-.70,"lateral tip arc across target");
  assert.ok(tip(.67).z<tip(.49).z-.75,"blade clears past target after lateral sweep");
  S.sampleClip(r,clip,.67);assert.ok(tip(.67).z<hilt().z+.04,"blade ends sideways or rearward, hilt faces back toward target");
  assert.ok(Math.abs(tip(.49).y-tip(.40).y)<.18&&Math.abs(tip(.49).y-tip(.58).y)<.20,"near-horizontal sweeping contact");
  // Direction is a performance characteristic, not a rigid timestamp.
  const firstCross=clip.blade.findIndex((row,i)=>i>n*.30&&i<n*.60&&row[3]<=0);
  assert.ok(firstCross>0,"blade crosses opponent center");
  S.sampleClip(r,clip,firstCross/n);
  assert.ok(hilt().x>.015,"blade crosses before hilt follows");
  S.sampleClip(r,clip,.65);assert.ok(hilt().x<-.15,"hilt follows to knight right");
  const plane=C.plane(clip);assert.ok(Math.abs(plane.normal.y)>.75,"directional lateral fracture");
  assert.ok(stats.edgeFlat<.62,"predominantly edge-led lateral cut; allow oblique contact");
  assert.ok(clip.frames[Math.round(.55*n)][2]-clip.frames[0][2]>.15,"committed sweep weight transfer");
  assert.ok(stats.leftElbowAccel<.001&&stats.leftJointAccel<.45,"support elbow continuity "+stats.leftElbowAccel+" "+stats.leftJointAccel);
  assert.ok(C.split(clip.target.radius,clip.target.height,plane).every(f=>f.cap.length>=3));
 }else if(half){
  S.sampleClip(r,clip,.28);const chamber=hilt();
  assert.ok(chamber.z<guardHilt.z-.085&&chamber.x>guardHilt.x+.10,"compact chamber");
  S.sampleClip(r,clip,.51);assert.ok(hilt().z-chamber.z>.22,"short distinct thrust extension");
  assert.ok(clip.contact[0]*clip.duration<.55,"prompt compact contact");
  assert.ok(stats.lead>.179&&stats.lead<.181&&stats.lift>.051&&stats.lift<.053&&stats.plantError<.001,"earlier deliberate planted step");
  assert.ok(clip.frames[Math.round(.53*n)][2]-clip.frames[0][2]>.225,"more committed assisted body transfer");
  const hit=tip(.51);assert.ok(hit.z>clip.target.z-clip.target.radius&&hit.z<clip.target.z+clip.target.radius&&tip(.75).z<hit.z-.10,"compact reach and withdrawal");
  assert.equal(fx.halves.length,0);
 }else{
  S.sampleClip(r,clip,.28);const chamber=hilt(),local=r.bones.spine.worldToLocal(chamber.clone());
  assert.ok(chamber.z<guardHilt.z-(half?.10:.12)&&chamber.x>guardHilt.x+.10,"visible rearward and sideward hilt preparation");
  assert.ok(local.z<guardLocal.z-(half?.025:.075)&&local.x>guardLocal.x+(half?.09:.125),"chamber not solely caused by root movement");
  assert.ok(Math.abs(tip(.40).y-tip(.34).y)<.16,"blade is aligned before forward drive; no falling tip");
  S.sampleClip(r,clip,.49);assert.ok(hilt().z-chamber.z>.50,"clear chamber-to-extension hilt travel");
  assert.ok(dir("spine",0,1,0).z>.34,"standard thrust torso commits farther into extension");
  assert.ok(clip.contact[0]*clip.duration<.55,"thrust reaches straw before 550ms");
  assert.ok(clip.frames[Math.round(.53*n)][2]-clip.frames[0][2]>.25,"thrust commits body weight");
  assert.ok(stats.lead>.239&&stats.lift>.065&&stats.plantError<.001,"lead foot lifts, advances 24cm, plants and returns without drift");
  const a=tip(.40),b=tip(.49),delta=b.clone().sub(a);assert.ok(delta.z>.10&&delta.normalize().z>.80&&b.z>clip.target.z-clip.target.radius,"forward extension into straw");
  assert.ok(tip(.49).z-tip(.30).z>.40,"chamber-to-contact travel");assert.ok(b.z<clip.target.z+clip.target.radius,"no passage through far surface");
  assert.ok(tip(.75).z<b.z-.06,"withdrawal");assert.equal(fx.halves.length,0);
 }
 const hold=(clip.contact[0]*clip.duration*1000+25)/D.duration("cut");
 D.effects(fx,D.sample(r,hold,"cut"));
 assert.ok(fx.intact.visible);assert.equal(fx.soft.visible,true);
 if(thrust){assert.equal(fx.puncture.visible,true);D.effects(fx,D.sample(r,((clip.contact[0]+clip.contact[1])/2*clip.duration*1000+50)/D.duration("cut"),"cut"));assert.ok(fx.intact.visible&&fx.intact.position.z>0&&fx.intact.position.z<=.045);D.effects(fx,D.sample(r,0,"cut"));assert.equal(fx.puncture.visible,false);assert.equal(fx.intact.position.z,0);}
 else {D.effects(fx,D.sample(r,.85,"cut"));assert.ok(!fx.intact.visible&&fx.halves.every(x=>x.visible));}
 D.effects(fx,D.sample(r,.5,"off"));assert.ok(!fx.dummy.visible&&!fx.soft.visible&&!fx.trail.visible);
 console.log(name.toUpperCase()+"_MOTION",stats,clip.contact,clip.blocked.stop);
 assert.ok(stats.rearRoll>(name==="overhead"||sweep?20:24)&&stats.rearRoll<(sweep?48:29)&&stats.rearHeel>.085&&stats.foot<.001&&stats.floor>-.002&&stats.plantError<.001,"ground contact and deliberate heel roll");
 assert.ok(stats.rearAnkle<47&&stats.leadAnkle<38,"shin-to-boot alignment measured on actual rig");
 if(name==="overhead")assert.ok(stats.elbowAboveL<.15&&stats.elbowAboveR<.135,"raised overhead elbow permitted only within prep envelope");
 else if(sweep)assert.ok(stats.elbowAboveL<.035&&stats.elbowAboveR<.10,"sweep elbow height");
 else assert.ok(stats.elbowAboveL<(half?.025:0)&&stats.elbowAboveR<(half?.10:.03),"thrust left elbow below shoulder and right chamber elevation bounded");
 assert.ok(stats.grip<.0015&&stats.axis<.3&&stats.wrist<41&&stats.elbow>45&&stats.foot<.001&&stats.tip>.25&&stats.armJump<(name==="overhead"||sweep?4.3:4.0)&&stats.armAccel<(name==="overhead"||sweep?.85:.70)&&stats.jump<4.3&&stats.accel<.9,"bounded baked animation");
}
// Build 32 recorded right-arm/forearm finite-difference peaks .892803 / .432796 degrees.
// The new joint guide must actually reduce peak shoulder and elbow angular changes.
const two=require(root+"twohand_clip.js");
for(const [joint,limit] of [["armR",.70],["elbowR",.432796]]){const k=3+4*S.names.indexOf(joint),d=two.frames;let peak=0,prev=null;
 for(let i=1;i<d.length;i++){const q=Q().fromArray(d[i-1],k).normalize().invert().multiply(Q().fromArray(d[i],k).normalize());if(prev)peak=Math.max(peak,deg(prev.angleTo(q)));prev=q;}
 assert.ok(peak<limit,joint+" smoothing "+peak);console.log("TWOHAND_SMOOTHING",joint,peak);
}
console.log("BASIC_ATTACKS=PASS");
