/* Original reusable swordplay asset. Presentation only; no changes to combat outcomes.
   Two-bone IK, three hand-authored attack clips and contact-constrained blade orientation. */
(function(root,factory){
 if(typeof module==="object"&&module.exports)module.exports=factory;
 else root.Swordplay=factory(root.THREE);
})(typeof globalThis!=="undefined"?globalThis:this,function(T){
"use strict";
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const UP=V(0,1,0), clamp=T.MathUtils.clamp, smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t)};
const BLADE=.93, ARM1=.285, ARM2=.29, IMPACT=.62, BIND=.27;
const styles=["diagonal","horizontal","thrust","reverse","overhead"];
const geo={box:new T.BoxGeometry(1,1,1),sphere:new T.IcosahedronGeometry(1,1),cyl:new T.CylinderGeometry(1,1,1,8)};
const materials=new Map();
function material(color,metal=0){const key=color+":"+metal;if(!materials.has(key))materials.set(key,new T.MeshStandardMaterial({color,metalness:metal,roughness:metal?.4:.87,flatShading:true}));return materials.get(key)}
function part(parent,geometry,color,x,y,z,w,h,d,metal=0){const m=new T.Mesh(geo[geometry],material(color,metal));m.position.set(x,y,z);m.scale.set(w,h,d);parent.add(m);return m}
function group(parent){const g=new T.Group();parent.add(g);return g}
function segment(parent,color,r,metal=0){return part(parent,"cyl",color,0,0,0,r,1,r,metal)}
function link(mesh,a,b){const delta=b.clone().sub(a);mesh.position.copy(a).lerp(b,.5);mesh.scale.y=delta.length();mesh.quaternion.setFromUnitVectors(UP,delta.normalize())}
// Solve a fixed-length upper and lower limb with an explicit bend pole.
function solve(origin,goal,pole,l1,l2){
 const axis=goal.clone().sub(origin), distance=clamp(axis.length(),.025,l1+l2-.001);
 if(axis.lengthSq()<1e-8)axis.set(0,-1,0);else axis.normalize();
 const end=origin.clone().addScaledVector(axis,distance);
 const along=(l1*l1-l2*l2+distance*distance)/(2*distance);
 let bend=pole.clone().addScaledVector(axis,-pole.dot(axis));
 if(bend.lengthSq()<1e-6)bend=V(1,0,0).addScaledVector(axis,-axis.x);
 if(bend.lengthSq()<1e-6)bend=V(0,0,1);
 bend.normalize();
 const joint=origin.clone().addScaledVector(axis,along).addScaledVector(bend,Math.sqrt(Math.max(0,l1*l1-along*along)));
 return {origin:origin.clone(),joint,end};
}
function bladeDistance(point,hilt,axis){
 const along=clamp(point.clone().sub(hilt).dot(axis),.09,BLADE);
 return point.distanceTo(hilt.clone().addScaledVector(axis,along));
}
function curve(keys,t){let j=1;while(j<keys.length-1&&t>keys[j][0])j++;const a=keys[j-1],b=keys[j];return a[1].clone().lerp(b[1],smooth((t-a[0])/(b[0]-a[0])))}
function choreoTime(t,variant){
 const knots=[0,BIND,IMPACT,1],k=t<BIND?0:t<IMPACT?1:2;
 const a=knots[k],b=knots[k+1],u=clamp((t-a)/(b-a),0,1);
 return a+(b-a)*(u+variant*.52*u*(1-u));
}
function melee(style,t,shoulder,contact,bind=null,sustain=false){
 // A contact pose moves the hilt toward the target while retaining rigid blade length.
 const to=contact.clone().sub(shoulder),d=to.length(),forward=to.clone().normalize();
 if(d<.001)forward.set(0,0,1);
 // For close passes choose an oblique blade angle, rather than retracting the sword into the body.
 const reach=clamp(d-.80,.12,ARM1+ARM2-.018);
 let hand=shoulder.clone().addScaledVector(forward,reach);
 if(d<.62){hand.add(V(.24,-.08,-.10));}
 hand=solve(shoulder,hand,V(.8,-.6,0),ARM1,ARM2).end;
 const axis=contact.clone().sub(hand).normalize();
 const rest=shoulder.clone().add(V(.07,-.25,.24));
 let wind,windAxis,follow,followAxis;
 if(style==="diagonal"){wind=shoulder.clone().add(V(.12,.28,-.14));windAxis=V(.38,.92,-.18);follow=shoulder.clone().add(V(-.24,-.30,.24));followAxis=V(-.86,-.46,.30)}
 else if(style==="reverse"){wind=shoulder.clone().add(V(-.20,-.03,.18));windAxis=V(-.82,.38,-.20);follow=shoulder.clone().add(V(.34,-.20,.10));followAxis=V(.88,-.23,.36)}
 else if(style==="overhead"){wind=shoulder.clone().add(V(.04,.43,-.09));windAxis=V(.09,.88,-.44);follow=shoulder.clone().add(V(.06,-.38,.29));followAxis=V(.08,-.82,.54)}
 else if(style==="parry"){wind=shoulder.clone().add(V(.22,.05,-.08));windAxis=V(.64,.74,.06);follow=shoulder.clone().add(V(-.04,-.10,.26));followAxis=V(-.35,.85,.37)}
 else if(style==="horizontal"){wind=shoulder.clone().add(V(.30,-.10,-.20));windAxis=V(.98,.05,-.18);follow=shoulder.clone().add(V(-.29,-.17,.24));followAxis=V(-.98,.07,.16)}
 else {wind=shoulder.clone().add(V(.10,-.28,-.23));windAxis=V(0,.10,1);follow=shoulder.clone().add(V(.04,-.10,.36));followAxis=V(.02,.03,1)}
 let handKeys=[[0,rest],[.19,wind],[IMPACT,hand],[.77,follow],[1,rest]],axisKeys=[[0,V(-.13,.66,.75)],[.19,windAxis],[IMPACT,axis],[.77,followAxis],[1,V(-.13,.66,.75)]];
 if(bind){const dir=bind.clone().sub(shoulder).normalize(),bh=solve(shoulder,shoulder.clone().addScaledVector(dir,.22).add(V(.09,-.03,0)),V(.8,-.6,0),ARM1,ARM2).end,ba=bind.clone().sub(bh).normalize();
   handKeys=[[0,rest],[.10,wind],[BIND,bh],[.41,wind.clone().lerp(rest,.35)],[IMPACT,hand],[.78,follow],[1,rest]];
   axisKeys=[[0,V(-.13,.66,.75)],[.10,windAxis],[BIND,ba],[.41,windAxis.clone().lerp(V(-.5,.7,.5),.4)],[IMPACT,axis],[.78,followAxis],[1,V(-.13,.66,.75)]];
 }
 const handGoal=curve(handKeys,t),swordAxis=curve(axisKeys,t).normalize();
 if(bind&&sustain&&t>=BIND&&t<.55){
   const dir=bind.clone().sub(shoulder).normalize(),slide=smooth((t-BIND)/(.43-BIND)),weight=1-smooth((t-.43)/.12);
   const hand=solve(shoulder,shoulder.clone().addScaledVector(dir,.22+.12*slide).add(V(.09-.12*slide,-.03+.08*slide,0)),V(.8,-.6,0),ARM1,ARM2).end;
   handGoal.lerp(hand,weight);swordAxis.lerp(bind.clone().sub(hand).normalize(),weight).normalize();
 }
 return {hand:handGoal,axis:swordAxis};
}
let swordGeometry,shieldGeometry;
const bladeVariants=[];
const shadowGeometry=new T.CircleGeometry(.38,16),shadowMaterial=new T.MeshBasicMaterial({color:0x302b22,transparent:true,opacity:.25,depthWrite:false});
function makeSword(parent){
 const grip=group(parent);
 part(grip,"cyl",0x4b3121,0,-.045,0,.035,.17,.035);
 part(grip,"sphere",0xb7a069,0,-.15,0,.047,.045,.047,.55);
 part(grip,"box",0xb7a069,0,.068,0,.23,.027,.055,.55);
 // Diamond-cross-section forged blade, tapered point; local +Y is blade axis.
 const verts=[-.044,.085,0,0,.085,.018,.044,.085,0,0,.085,-.018,-.029,.78,0,0,.78,.012,.029,.78,0,0,.78,-.012,0,BLADE,0];
 const indices=[0,4,5,0,5,1,1,5,6,1,6,2,2,6,7,2,7,3,3,7,4,3,4,0,4,8,5,5,8,6,6,8,7,7,8,4,0,1,2,0,2,3];
 const geometry=swordGeometry??new T.BufferGeometry();if(!swordGeometry){geometry.setAttribute("position",new T.Float32BufferAttribute(verts,3));geometry.setIndex(indices);geometry.computeVertexNormals();swordGeometry=geometry;}
 const m=new T.Mesh(geometry,material(0xd7e0e2,.7));grip.add(m);
 return grip;
}
function create(parent,side,royal=false){
 const g=group(parent),body=group(g),torso=group(body),head=group(torso);
 const cloth=side?0x9b4139:royal?0x394b68:0x23766c,steel=0x87969a,dark=0x343b39,leather=0x5b4637,skin=0xc69770;
 part(torso,"sphere",cloth,0,.02,0,.245,.28,.15);
 part(torso,"sphere",steel,0,.12,.055,.209,.22,.12,.38);
 part(torso,"box",leather,0,-.16,0,.37,.075,.23);
 part(torso,"box",0xb7a069,0,-.16,.125,.075,.055,.023,.55);
 part(torso,"box",cloth,0,-.25,-.015,.29,.19,.22);
 head.position.y=.34;
 part(head,"sphere",skin,0,.015,.025,.118,.135,.115);
 part(head,"sphere",steel,0,.075,-.01,.135,.13,.13,.42);
 part(head,"box",dark,0,.065,.112,.18,.035,.035);
 part(head,"box",steel,0,.025,.137,.035,.115,.035,.42);
 part(head,"box",steel,0,-.045,-.035,.175,.115,.14,.32);
 const arms=[-1,1].map(sign=>({
  upper:segment(body,cloth,.069),lower:segment(body,steel,.058,.28),joint:part(body,"sphere",dark,0,0,0,.071,.071,.071),
  hand:part(body,"sphere",leather,0,0,0,.054,.067,.055),
  shoulder:part(torso,"sphere",steel,sign*.245,.15,0,.110,.105,.13,.35)
 }));
 const legs=[-1,1].map(()=>({upper:segment(body,dark,.080),lower:segment(body,steel,.061,.25),knee:part(body,"sphere",dark,0,0,0,.074,.077,.070),boot:part(body,"box",leather,0,0,0,.13,.105,.245)}));
 const sword=makeSword(body);
 const shield=group(body);
 // Curved heater shield silhouette.
 const shape=new T.Shape();shape.moveTo(-.22,.26);shape.lineTo(.22,.26);shape.lineTo(.19,-.07);shape.quadraticCurveTo(.10,-.22,0,-.31);shape.quadraticCurveTo(-.10,-.22,-.19,-.07);shape.closePath();
 const shieldMesh=new T.Mesh((shieldGeometry??=new T.ExtrudeGeometry(shape,{depth:.045,bevelEnabled:true,bevelThickness:.018,bevelSize:.015,bevelSegments:1})),material(cloth));shield.add(shieldMesh);
 part(shield,"box",0xb7a069,0,.035,.065,.055,.34,.022,.4);
 part(shield,"sphere",steel,0,.035,.085,.080,.080,.039,.5);
 const bow=group(body);for(let sign of [-1,1]){const limb=part(bow,"box",0x9a7047,0,sign*.17,.025,.04,.34,.052);limb.rotation.x=sign*-.35;const tip=part(bow,"box",0x9a7047,0,sign*.36,-.045,.035,.13,.045);tip.rotation.x=sign*-.6}part(bow,"box",0xd3c5a5,0,0,-.079,.012,.79,.012);
 const horse=group(g);
 part(horse,"sphere",0x75523c,0,.68,-.16,.31,.31,.55);
 part(horse,"sphere",0x805b40,0,.66,.24,.29,.30,.35);
 const neck=part(horse,"sphere",0x936a48,0,.92,.40,.17,.34,.23);neck.rotation.x=.55;
 const mane=part(horse,"sphere",0x49362a,0,1.04,.25,.092,.27,.14);mane.rotation.x=.48;
 part(horse,"sphere",0x936a48,0,1.18,.56,.135,.17,.24);
 part(horse,"sphere",0x664734,0,1.09,.73,.105,.115,.15);
 for(const x of [-.116,.116])part(horse,"sphere",0x302a24,x,1.22,.64,.021,.026,.022);
 part(horse,"box",cloth,0,.85,-.12,.40,.11,.46);
 const horseLegs=[],horseKnees=[];
 for(let x of [-.19,.19])for(let z of [-.43,.27]){
  const l=group(horse);l.position.set(x,.53,z);
  part(l,"sphere",0x75523c,0,-.13,0,.073,.19,.082);
  const k=group(l);k.position.y=-.27;
  part(k,"cyl",0x805b40,0,-.105,0,.047,.21,.047);
  part(k,"box",0x382b21,0,-.225,.022,.105,.09,.13);
  horseLegs.push(l);horseKnees.push(k);
 }
 const tail=part(horse,"box",0x3c2e24,0,.49,-.72,.08,.42,.10);tail.rotation.x=.45;
 for(let x of [-.08,.08])part(horse,"box",0x75523c,x,1.28,.41,.06,.18,.06);
 const shadow=new T.Mesh(shadowGeometry,shadowMaterial);shadow.rotation.x=-Math.PI/2;shadow.position.y=.022;g.add(shadow);
 if(royal){part(torso,"box",0xc9a24e,0,.11,.18,.15,.06,.035,.45);}
 const crown=royal?group(head):null;if(crown){part(crown,"cyl",0xc9a24e,0,.17,0,.13,.065,.13,.45);for(const x of [-.09,0,.09])part(crown,"box",0xc9a24e,x,.22,.055,.045,.07,.045,.45);crown.visible=false;}
 const rankBadge=royal?part(torso,"box",0xc9a24e,0,.22,.17,.27,.055,.035,.45):null;
 const axe=royal?group(sword):null;if(axe){part(axe,"cyl",0x6b4930,0,.37,0,.043,.90,.043);part(axe,"box",0x87969a,.13,.75,0,.28,.29,.06,.55);axe.visible=false;}
 const lostArm=group(g);
 const armUpper=segment(lostArm,cloth,.069),armLower=segment(lostArm,steel,.058,.28);
 link(armUpper,V(0,0,0),V(.26,0,0));link(armLower,V(.26,0,0),V(.44,0,.14));
 part(lostArm,"sphere",leather,.44,0,.14,.054,.067,.055);lostArm.visible=false;
 const lostHead=head.clone(true);g.add(lostHead);lostHead.visible=false;
 const rig={g,body,torso,head,lostHead,lostArm,crown,rankBadge,axe,arms,legs,sword,shield,bow,horse,horseLegs,horseKnees,side,role:"infantry",lastContact:null};
 setRole(rig,"infantry");pose(rig,{});return rig;
}
// Three shared blade materials, no additional mesh or per-soldier allocation.
function tintSword(r,level){
 level=Math.max(0,Math.min(2,level|0));if(r.bladeLevel===level)return;
 r.bladeLevel=level;const blade=r.sword.children[3];
 if(level===0){blade.geometry=swordGeometry;blade.material=material(0xd7e0e2,.7);}
 else {
   if(!bladeVariants[level]){
     const geometry=swordGeometry.clone(),vertices=geometry.attributes.position,colors=[];
     const steel=new T.Color(0xd7e0e2),stain=new T.Color(level===1?0x923e38:0x752d29);
     for(let i=0;i<vertices.count;i++){const y=vertices.getY(i),x=vertices.getX(i),z=vertices.getZ(i);
       const amount=y>.7?(level===1?.55:.9):level===2?(x<0||z<0?.72:.24):0;
       colors.push(...steel.clone().lerp(stain,amount).toArray());
     }
     geometry.setAttribute("color",new T.Float32BufferAttribute(colors,3));
     const paint=new T.MeshStandardMaterial({color:0xffffff,metalness:.48,roughness:.55,vertexColors:true,flatShading:true});
     bladeVariants[level]={geometry,material:paint};
   }
   Object.assign(blade,bladeVariants[level]);
 }
 r.poseRevision=(r.poseRevision??0)+1;
}
function setRole(r,role){r.role=role;r.sword.visible=role!=="archer";r.shield.visible=role==="shield";r.bow.visible=role==="archer";r.horse.visible=role==="cavalry"}
function royalRole(r,role){
 if(!r.crown)return;
 r.crown.visible=role==="king";r.rankBadge.visible=role==="king"||role==="warlord";
 r.axe.visible=role==="executioner";r.sword.children[3].visible=role!=="executioner";
}
const featuredClips={
 parry:[[0,0,0,0,0],[.15,.025,-.04,-.18,.02],[.32,.085,.04,.20,.12],[.43,.075,.02,.35,.13],[.62,.045,.10,-.20,.16],[.82,.015,-.03,-.10,.05],[1,0,0,0,0]],
 bash:[[0,0,0,0,0],[.20,.06,-.08,.25,.06],[.43,.10,.09,.12,.18],[.62,.07,.20,-.25,.24],[.82,.025,.05,-.10,.12],[1,0,0,0,0]],
 finish:[[0,0,0,0,0],[.18,.04,-.09,.28,.04],[.40,.08,.02,.18,.14],[.62,.095,.17,-.31,.23],[.80,.06,.09,-.38,.18],[1,0,0,0,0]],
 receive:[[0,0,0,0,0],[.27,.035,.02,-.12,.04],[.50,.065,-.02,.12,.12],[.62,.04,-.16,.22,.15],[.83,.035,-.07,.09,.08],[1,0,0,0,0]]
};
function featuredBody(kind,t){
 const keys=featuredClips[kind];if(!keys)return [0,0,0,0];
 let j=1;while(j<keys.length-1&&t>keys[j][0])j++;
 const a=keys[j-1],b=keys[j],w=smooth((t-a[0])/(b[0]-a[0]));
 return a.slice(1).map((x,i)=>x+(b[i+1]-x)*w);
}
function pose(r,o){
 r.poseRevision=(r.poseRevision??0)+1;
 const {role}=r,mounted=role==="cavalry",t=o.t??0,step=o.step??0,fall=o.fall??0,hit=o.hit??0,attacking=!!o.contact,style=o.style??"diagonal";
 const phase=choreoTime(t,o.variant??0);
 // Featured two-beat footwork: the lead foot settles before contact, stays
 // planted across impact, then returns to guard. No root-scale exaggeration.
 const footPlant=smooth((t-.06)/.24)*(1-smooth((t-.78)/.22));
 const paired=o.featured?1:0,flow=o.flow?1:0;
 const [crouch,lean,twist,plant]=featuredBody(o.featureKind,phase);
 const swing=attacking?smooth((phase-.14)/.48)*(1-smooth((phase-.69)/.31)):0;
 const wind=attacking?smooth(phase/.20)*(1-smooth((phase-.24)/.38)):0;
 const strike=swing;
 const seated=fall>0&&!mounted&&(o.casualty==="sit"||o.casualty==="kneel");
 const posture=seated?o.casualty:null,settle=posture?smooth(fall):0;
 const idle=o.idle??0,breath=Math.sin(idle*.0021+(o.identity??0)*2.17),shift=Math.sin(idle*.00093+(o.identity??0)*1.37);
 const relaxed=o.idle===undefined?0:(1-Math.min(1,Math.abs(step)))*(attacking?0:1)*(fall>0&&!posture?0:1);
 const upright=.745-crouch-(paired&&!mounted?.075*footPlant:0)+(mounted?.055:0)-strike*(.10+.045*paired+.045*flow)-wind*(.035+.025*paired+.025*flow)+.012*breath*relaxed;
 const reaction=o.reaction??0,recoil=hit*.14+reaction*.055, pelvis=upright+(posture==="sit"?.24-upright:posture==="kneel"?.39-upright:0)*settle;
 const bend=(attacking?strike*(.17+.065*paired+.09*flow)-wind*(.06+.045*flow):0)+lean;
 const chest=V(.018*shift*relaxed,pelvis+.27-recoil*.14+.018*breath*relaxed,bend-recoil*.24);
 r.body.position.set(0,(mounted?.64:0)*(1-fall)+fall*.10,0);
 r.body.rotation.set(posture==="sit"?-.29*settle:posture==="kneel"?.23*settle:-(paired?.075:.19)*hit,0,posture?0:(o.fallSide??1)*1.51*fall);
 if(posture)r.body.position.y=0;
 r.head.visible=!(o.casualty==="execution"&&fall>.05);
 r.lostHead.visible=!r.head.visible;
 if(r.lostHead.visible){
   const a=clamp((o.crawlTime??0)/680,0,1),side=o.fallSide??1;
   r.lostHead.position.set(side*(.13+.65*a),.13+1.14*(1-a)+Math.sin(a*Math.PI)*.26,.18+a*.32);
   r.lostHead.rotation.set(a*2.3,side*a*1.6,side*a*.9);
 }
 r.horse.rotation.z=mounted?fall*1.43:0;r.horse.position.y=mounted?fall*.12:0;
 r.horseLegs.forEach((l,i)=>{
  const wave=o.gallop?Math.sin(o.gallop.phase+[0,1.9,.7,2.6][i]):step*(i===0||i===3?1:-1);
  const weight=o.gallop?o.gallop.weight:1;
  l.rotation.x=wave*.75*weight;
  r.horseKnees[i].rotation.x=Math.max(0,-wave)*.85*weight;
 });
 if(mounted&&o.gallop&&fall===0){
  const lift=(.5+.5*Math.sin(o.gallop.phase*2-.4))*.065*o.gallop.weight;
  r.horse.position.y=lift;r.body.position.y+=lift;
 }
 r.torso.position.copy(chest);const yaw=o.bash?-.54:style==="horizontal"? .66:style==="diagonal"?.54:style==="reverse"?-.65:style==="overhead"?.15:style==="parry"?-.35:.17;
 r.torso.rotation.set(.32*strike-.20*wind-.24*hit+(posture?.24:0),(attacking?yaw*(wind-strike)*(1+.24*paired):0)+twist,.14*hit-(attacking&&style==="diagonal"?.18*strike:0));
 r.head.rotation.y=.12*shift*relaxed;
 const shoulder=(sign)=>V(sign*.239,.15,0).applyEuler(r.torso.rotation).add(chest);
 const hipY=pelvis-.035,hipYaw=(attacking?yaw*(wind-strike)*.34*flow:0)+twist*.45;
 for(let i=0;i<2;i++){const sign=i?1:-1,hip=V(sign*.11,0,0).applyAxisAngle(UP,hipYaw).add(V(0,hipY,0));
  const lead=style==="horizontal"?1:-1;
  const foot=mounted?V(sign*.27,.30,-.08):
    V(sign*(.15+.06*strike),.085+Math.max(0,sign*step)*.12+(sign===lead&&wind>.05?.04*wind:0),sign*step*.23-sign*.075+(sign===lead?.36+.09*flow:-.10-.04*flow)*strike+(sign===lead?plant:-plant*.3));
  if(paired&&!mounted&&fall===0){
    foot.set(sign*.18,.085, -sign*.10+(sign===lead?.24:-.06)*footPlant);
    // Grounded ankles must remain within the two-bone leg reach.
    const dx=foot.x-hip.x,dz=foot.z-hip.z,limit=Math.sqrt(Math.max(0,.671**2-(hip.y-foot.y)**2)),d=Math.hypot(dx,dz);
    if(d>limit&&d>0){foot.x=hip.x+dx*limit/d;foot.z=hip.z+dz*limit/d;}
  }
  if(posture)foot.lerp(posture==="sit"?V(sign*.17,.085,sign===1?.55:.30):V(sign*.15,.085,sign===1?.42:-.29),settle);
  const leg=solve(hip,foot,V(0,0,1),.337,.337);
  const l=r.legs[i];link(l.upper,leg.origin,leg.joint);link(l.lower,leg.joint,leg.end);l.knee.position.copy(leg.joint);l.boot.position.copy(leg.end).add(V(0,-.035,.055));
 }
 const ls=shoulder(-1),rs=shoulder(1);
 let left=ls.clone().add(V(-.06,-.32,.20+step*.08)),right=rs.clone().add(V(.07,-.25,.24-step*.08)),axis=V(-.13,.66,.75).normalize();
 if(role==="archer"&&(attacking||o.archerDraw>0)){
   const draw=o.archerDraw??Math.sin(Math.PI*t),ready=attacking?1:draw;
   left=ls.clone().add(V(.02,-.32+.24*ready,.20+.32*ready));
   right=rs.clone().add(V(.07-.26*ready,-.25+.16*ready,.24-.28*draw));
   axis=V(0,0,1);
 }
 else if(attacking){const m=melee(style,phase,rs,o.contact,o.bind,o.sustainBind);right=m.hand;axis=m.axis;left=ls.clone().add(V(-.10,-.19,.27+strike*.08))}
 if(o.carry){r.sword.visible=false;const carry=o.carry===true?1:clamp(o.carry,0,1);left.lerp(ls.clone().add(V(.03,-.13,.30+(o.work??0)*.13)),carry);right.lerp(rs.clone().add(V(-.03,-.13,.30+(o.work??0)*.13)),carry);}
 if(role==="shield")left=ls.clone().add(V(-.025,-.13+.20*(o.guard??0),.35+(o.guard??0)*.10));
 if(o.bash&&role==="shield"){
   const punch=smooth((phase-.12)/.50)*(1-smooth((phase-.65)/.35));left=ls.clone().add(V(-.035,-.09,.10+.47*punch));right=rs.clone().add(V(.16,-.24,-.17));axis=V(.24,.75,-.33).normalize();
 }
 else if(o.guard&&!attacking&&role!=="archer"&&!o.routed){const weight=clamp(o.guard,0,1);right.lerp(rs.clone().add(V(-.09,-.13,.36)),weight);axis.lerp(V(-.80,.53,.16).normalize(),weight).normalize()}
 if(o.routed&&!mounted&&!attacking&&fall===0){right=rs.clone().add(V(.10,-.29,-.08-step*.10));left=ls.clone().add(V(-.04,-.22,.13+step*.14));axis=V(.2,.52,-.8).normalize()}
 if(reaction>0&&!attacking&&!posture&&fall<.1){
   left.add(V(-.035*reaction,.065*reaction,-.11*reaction));
   right.add(V(.10*reaction,.035*reaction,-.10*reaction));
 }
 if(posture){const pulse=Math.sin((o.crawlTime??0)*(.004+(o.identity??0)%3*.0007))* .032;
   left.lerp(V(-.08,pelvis+.05+pulse,.30),settle);right.lerp(V(.14,pelvis+.01,.40),settle);
 }
 const goals=[left,right];
 let actualRight;
 for(let i=0;i<2;i++){const arm=solve(i?rs:ls,goals[i],V(i?.8:-.8,-.65,.02),ARM1,ARM2);const a=r.arms[i];link(a.upper,arm.origin,arm.joint);link(a.lower,arm.joint,arm.end);a.joint.position.copy(arm.joint);a.hand.position.copy(arm.end);if(i)actualRight=arm.end}
 // At the contact keyframe aim the rigid blade along the actual target vector, not an arbitrary rotation.
 if(attacking&&role!=="archer"&&Math.abs(t-IMPACT)<.00001)axis=o.contact.clone().sub(actualRight).normalize();
 if(o.bind&&(Math.abs(t-BIND)<.00001||o.sustainBind&&t>=BIND&&t<=.43))axis=o.bind.clone().sub(actualRight).normalize();
 r.sword.position.copy(actualRight);r.sword.quaternion.setFromUnitVectors(UP,axis);
 r.shield.position.copy(r.arms[0].hand.position).add(V(0,0,.04));r.shield.rotation.set(-.12+.22*(o.guard??0),0,0);
 r.bow.position.copy(r.arms[0].hand.position);
 // Wounded units are cosmetic casualties; no additional body can enter the combat simulation.
 const armLost=o.casualty==="arm"&&fall>.48&&!mounted;
 r.lostArm.visible=armLost;
 for(const [i,a] of r.arms.entries())for(const m of [a.upper,a.lower,a.joint,a.hand])m.visible=!(armLost&&i===0);
 if(armLost){const u=clamp((o.crawlTime??0)/620,0,1);r.lostArm.position.set(-.25-.65*u,.08+.52*(1-u)+.2*Math.sin(Math.PI*u),.12+.32*u);r.lostArm.rotation.set(u*2.3,u*.8,u*.35);}
 const severed=o.casualty==="crawl"&&fall>.78&&!mounted;
 for(const [i,l] of r.legs.entries())for(const part of [l.upper,l.lower,l.knee,l.boot])part.visible=!(severed&&i===1);
 if(severed){r.body.rotation.set(Math.PI/2,0,0);r.body.position.set(0,.17,0);
   const cycle=Math.sin((o.crawlTime??0)*(.006+(o.variant??0)*.0015));
   for(let i=0;i<2;i++){const shoulderPos=i?rs:ls,a=r.arms[i],arm=solve(shoulderPos,shoulderPos.clone().add(V(i?.08:-.08,.23+(i?cycle:-cycle)*.12,.16)),V(i?1:-1,-.5,0),ARM1,ARM2);link(a.upper,arm.origin,arm.joint);link(a.lower,arm.joint,arm.end);a.joint.position.copy(arm.joint);a.hand.position.copy(arm.end);}
   r.sword.visible=false;r.shield.visible=false;r.bow.visible=false;
 }else if(!o.carry){r.sword.visible=role!=="archer";r.shield.visible=role==="shield";r.bow.visible=role==="archer"}
 if(o.casualty==="pain"&&fall>.98&&!mounted){
   const pulse=Math.sin((o.crawlTime??0)*.008)*Math.exp(-Math.max(0,(o.crawlTime??0)-400)/18000);
   r.body.rotation.z=(o.fallSide??1)*(1.49+.06*pulse);
   r.head.rotation.y=.18*pulse;
 }
 if(posture||o.casualty==="execution"&&fall>.05){r.sword.visible=false;r.shield.visible=false;r.bow.visible=false;}
 if(armLost)r.shield.visible=false;
 if(o.disarmed)r.sword.visible=false;
 r.lastContact=attacking&&role!=="archer"?bladeDistance(o.contact,actualRight,axis):null;
 return {hilt:actualRight,axis,contactError:r.lastContact,bindError:o.bind?bladeDistance(o.bind,actualRight,axis):null,shoulder:rs};
}
// Shared deterministic Combat Lab timeline. Deliberately not used by campaign replays.
// Each row: time, advance, pelvis drop, torso lean, yaw, lead/trail foot advance,
// sword-hand (x,y,z), blade-axis (x,y,z), shield raise, slump, fall.
const labPoses={
 guard:[0,0,0,0, .06,-.10, .29,1.00,.27, -.12,.64,.76, .25,0,0],
 wind:[-.05,.04,-.10,-.48, .06,-.10, .41,1.23,-.12, .65,.72,-.20, .25,0,0],
 attack:[.31,.08,.12,.30, .35,-.10, .27,1.05,.47, -.30,.15,.94, .25,0,0],
 follow:[.31,.09,.13,.52, .35,.18, -.03,.90,.38, -.86,-.25,.31, .25,0,0],
 reset:[0,0,0,0,.06,-.10,.29,1,.27,-.12,.64,.76,.25,0,0],
 catch:[.11,.05,.015,-.12,.22,-.10,.27,1.14,.32,-.4,.72,.45,.25,0,0],
 deflect:[.12,.06,.04,.30,.22,-.10,.40,1.10,.30,.75,.5,.3,.25,0,0],
 stagger:[-.15,.20,.22,-.30,.06,-.33,.40,.72,.05,.62,-.55,-.2,.12,.65,0],
 droop:[-.15,.24,.25,-.20,-.16,-.33,.32,.64,.13,.25,-.75,.36,.12,1,0],
 brace:[0,.12,.07,-.17,.10,-.17,.31,.96,.20,.2,.65,.72,1,0,0],
 block:[-.025,.15,.07,-.18,.10,-.17,.31,.96,.20,.2,.65,.72,1,0,0],
 shieldWind:[-.06,.07,-.08,.25,.06,-.10,.38,.91,-.12,.2,.68,-.55,.40,0,0],
 shieldDrive:[.76,.13,.17,-.14,.74,.32,.38,.93,-.10,.2,.68,-.55,1,0,0],
 shieldFollow:[.76,.12,.12,-.12,.74,.57,.35,.92,.05,.2,.68,.55,.75,0,0],
 bashReceive:[.22,.055,.02,0,.25,.03,.29,1,.27,-.12,.64,.76,.25,0,0],
 recoil:[-.28,.10,-.15,.25,-.12,-.38,.35,1.03,.02,.45,.5,-.35,.25,.25,0],
 stepBack:[-.49,.12,-.05,.1,-.55,-.67,.32,.95,.18,.15,.65,.55,.25,.15,0],
 thrustWind:[.12,.06,-.04,-.18,.22,-.10,.30,.98,-.15,0,.02,1,.25,0,0],
 thrust:[.50,.12,.12,-.10,.46,.05,.24,1.02,.50,0,0,1,.25,0,0],
 withdraw:[.23,.10,.02,-.10,.46,.05,.27,.94,.06,0,.04,1,.25,0,0],
 highWind:[-.03,.045,-.10,-.12,.06,-.10,.28,1.53,-.01,.08,.70,-.67,.25,0,0],
 overhead:[.33,.10,.15,.07,.34,.01,.24,1.10,.48,.02,-.35,.94,.25,0,0],
 overFollow:[.31,.13,.22,.07,.34,.20,.23,.70,.41,.02,-.89,.45,.25,0,0],
 slashHigh:[.50,.09,.10,.34,.48,.12,.24,1.28,.40,-.35,.03,.93,.25,0,0],
 slashFollow:[.40,.09,.14,.48,.40,.19,-.03,1.12,.38,-.96,.03,.1,.25,0,0],
 buckle:[-.08,.30,.28,.10,-.02,-.25,.32,.57,.08,.12,-.96,.18,.1,1,0],
 knees:[-.13,.38,.30,.05,-.02,-.30,.35,.46,.14,.12,-.96,.18,.1,1,.15],
 down:[-.20,.38,.22,0,-.10,-.35,.29,.42,.13,.12,-.96,.18,.1,1,1]
};
const labClips={
 parry:{ms:4300,roles:["infantry","infantry"],a:[[0,"guard"],[.14,"catch"],[.27,"catch"],[.37,"deflect"],[.50,"thrustWind"],[.62,"thrust"],[.72,"thrust"],[.83,"withdraw"],[1,"guard"]],b:[[0,"guard"],[.13,"wind"],[.27,"attack"],[.37,"stagger"],[.50,"droop"],[.62,"droop"],[.72,"buckle"],[.83,"knees"],[.94,"down"],[1,"down"]],contacts:[[.27,"bind"],[.62,"thrust"]],defeat:.62},
 shield:{ms:3000,roles:["infantry","shield"],a:[[0,"guard"],[.22,"wind"],[.43,"attack"],[.55,"recoil"],[.78,"guard"],[1,"guard"]],b:[[0,"guard"],[.22,"brace"],[.43,"block"],[.55,"block"],[.77,"brace"],[1,"guard"]],contacts:[[.43,"shield"]]},
 bash:{ms:3400,roles:["shield","infantry"],a:[[0,"guard"],[.20,"shieldWind"],[.43,"shieldDrive"],[.54,"shieldFollow"],[.76,"guard"],[1,"guard"]],b:[[0,"guard"],[.20,"bashReceive"],[.43,"bashReceive"],[.57,"recoil"],[.76,"stepBack"],[1,"stepBack"]],contacts:[[.43,"bash"]]},
 finish:{ms:3700,roles:["infantry","infantry"],a:[[0,"guard"],[.24,"wind"],[.47,"slashHigh"],[.65,"slashFollow"],[.86,"guard"],[1,"guard"]],b:[[0,"guard"],[.24,"droop"],[.47,"droop"],[.60,"buckle"],[.75,"knees"],[.91,"down"],[1,"down"]],contacts:[[.47,"neck"]],defeat:.47,head:.47},
 slash:{ms:2800,roles:["infantry","infantry"],a:[[0,"guard"],[.22,"wind"],[.48,"attack"],[.65,"follow"],[.90,"guard"],[1,"guard"]],b:[[0,"guard"],[.48,"guard"],[.62,"recoil"],[.83,"stepBack"],[1,"stepBack"]],contacts:[[.48,"body"]]},
 overhead:{ms:3000,roles:["infantry","infantry"],a:[[0,"guard"],[.28,"highWind"],[.51,"overhead"],[.67,"overFollow"],[.90,"guard"],[1,"guard"]],b:[[0,"guard"],[.51,"guard"],[.65,"recoil"],[.83,"stepBack"],[1,"stepBack"]],contacts:[[.51,"body"]]},
 thrust:{ms:3200,roles:["infantry","infantry"],a:[[0,"guard"],[.25,"thrustWind"],[.48,"thrust"],[.58,"thrust"],[.75,"withdraw"],[1,"guard"]],b:[[0,"guard"],[.48,"guard"],[.62,"buckle"],[.75,"knees"],[.94,"down"],[1,"down"]],contacts:[[.48,"thrust"]],defeat:.48}
};
function labTrack(keys,u){
 let j=1;while(j<keys.length-1&&u>keys[j][0])j++;
 const [start,from]=keys[j-1],[end,to]=keys[j],a=labPoses[from],b=labPoses[to],raw=clamp((u-start)/(end-start),0,1),w=smooth(raw);
 const p=a.map((v,i)=>v+(b[i]-v)*w);
 // Foot travel is independent: unchanged feet stay anchored in world space.
 return {p,lift:[4*raw*(1-raw)*Math.min(.13,Math.abs(b[4]-a[4])*.30),4*raw*(1-raw)*Math.min(.13,Math.abs(b[5]-a[5])*.30)]};
}
function labRig(r,track,side,role){
 const {p,lift}=track,[advance,drop,lean,yaw,lead,trail,hx,hy,hz,ax,ay,az,guard,slump,fall]=p;
 setRole(r,role);
 r.g.position.set(0,0,(side?1:-1)*(.91-advance));r.g.rotation.y=side?Math.PI:0;
 const footReach=[lead,trail].map((z,i)=>.085+lift[i]+.035+Math.sqrt(Math.max(.04,.672**2-(z-advance)**2-.06**2)));
 const pelvis=Math.min(.70-drop,...footReach), chest=V(0,pelvis+.27,lean*.50);
 r.body.rotation.set(0,0,fall*(side?1:-1)*1.56);
 const pivot=V(0,pelvis,0);r.body.position.copy(V(0,pelvis*(1-fall)+.24*fall,0).sub(pivot.clone().applyEuler(r.body.rotation)));
 r.torso.position.copy(chest);r.torso.rotation.set(lean*.72+slump*.19,yaw,slump*.14);r.head.rotation.set(slump*.32,0,0);
 r.head.visible=true;r.lostHead.visible=false;r.lostHead.position.set(0,0,0);r.lostHead.rotation.set(0,0,0);r.lostArm.visible=false;
 for(let i=0;i<2;i++){
   const sign=i?1:-1,hip=V(sign*.11,pelvis-.035,0);
   const foot=V(sign*.17,.085+lift[i],(i?trail:lead)-advance);
   const limb=solve(hip,foot,V(0,0,1),.337,.337),l=r.legs[i];
   link(l.upper,limb.origin,limb.joint);link(l.lower,limb.joint,limb.end);l.knee.position.copy(limb.joint);l.boot.position.copy(limb.end).add(V(0,-.035,.055));
 }
 const shoulder=sign=>V(sign*.239,.15,0).applyEuler(r.torso.rotation).add(chest);
 const right=V(hx,hy,hz),left=role==="shield"?shoulder(-1).add(V(-.035,-.18+.16*guard,.23+.26*guard)):shoulder(-1).add(V(-.10,-.30+slump*-.08,.18));
 for(let i=0;i<2;i++){
   const limb=solve(shoulder(i?1:-1),i?right:left,V(i?.8:-.8,-.65,.02),ARM1,ARM2),a=r.arms[i];
   link(a.upper,limb.origin,limb.joint);link(a.lower,limb.joint,limb.end);a.joint.position.copy(limb.joint);a.hand.position.copy(limb.end);
 }
 r.sword.position.copy(r.arms[1].hand.position);r.sword.quaternion.setFromUnitVectors(UP,V(ax,ay,az).normalize());
 r.shield.position.copy(r.arms[0].hand.position).add(V(0,0,.04));r.shield.rotation.set(-.12+.15*guard,0,0);
 r.g.updateMatrixWorld(true);
}
function labAim(r,world,weight){
 const pt=r.body.worldToLocal(world.clone()),axis=pt.sub(r.sword.position).normalize(),current=UP.clone().applyQuaternion(r.sword.quaternion);
 current.lerp(axis,weight).normalize();r.sword.quaternion.setFromUnitVectors(UP,current);
 return bladeDistance(r.body.worldToLocal(world.clone()),r.sword.position,current);
}
function labDuration(mode){return labClips[mode].ms}
function labFrame(pair,mode,u){
 const c=labClips[mode];u=clamp(u,0,1);
 const [a,b]=pair, at=labTrack(c.a,u),bt=labTrack(c.b,u);
 labRig(a,at,0,c.roles[0]);labRig(b,bt,1,c.roles[1]);
 let errors=[],event=null,point=null;
 for(const [time,kind] of c.contacts){
   const delta=u-time,span=kind==="thrust"?.13:.095,weight=1-smooth(Math.abs(delta)/span);
   if(weight<=0)continue;
   event=kind;
   if(kind==="bind"){
     point=V(.05+.20*smooth(Math.max(0,delta)/span),1.15,0);
     errors=[labAim(a,point,weight),labAim(b,point,weight)];
   }else if(kind==="bash"){
     const shield=a.shield.localToWorld(V(0,.035,.09)),chest=b.torso.localToWorld(V(.18,.10,.14));point=chest;
     errors=[shield.distanceTo(chest)];
   }else{
     point=kind==="shield"?b.shield.localToWorld(V(0,.035,.09)):b.torso.localToWorld(kind==="neck"?V(0,.29,.01):V(0,.07,.13));
     errors=[labAim(a,point,weight)];
   }
 }
 let drop=null;
 if(c.defeat!==undefined&&u>=c.defeat+.07){
   const release=c.defeat+.07;labRig(b,labTrack(c.b,release),1,c.roles[1]);
   const from=b.sword.getWorldPosition(V()),q=b.sword.getWorldQuaternion(new T.Quaternion());
   labRig(b,bt,1,c.roles[1]);b.sword.visible=false;
   const age=clamp((u-release)/.23,0,1),pos=from.clone().lerp(V(from.x+.23,.045,from.z+.21),age);
   pos.y+=.12*Math.sin(Math.PI*age);
   drop={pos,rotation:q.slerp(new T.Quaternion().setFromUnitVectors(UP,V(.85,0,.53).normalize()),smooth(age))};
 }
 if(c.head!==undefined&&u>=c.head){
   // Calculate the release position from the identical authored contact pose,
   // independent of frame rate or playback history. Stylized helmet fall.
   const current=bt;labRig(b,labTrack(c.b,c.head),1,c.roles[1]);
   const startWorld=b.head.localToWorld(V(0,.02,0));
   labRig(b,current,1,c.roles[1]);const start=b.g.worldToLocal(startWorld);b.head.visible=false;b.lostHead.visible=true;
   const age=clamp((u-c.head)/.36,0,1);
   b.lostHead.position.copy(start).lerp(V(.63,.15,.26),age);
   b.lostHead.position.y+=.18*Math.sin(Math.PI*age);
   b.lostHead.rotation.set(age*1.7,age*.6,age*2.0);b.sword.visible=u<c.defeat+.07;
 }
 const first=c.contacts[0][0],last=c.contacts.at(-1)[0];
 const phase=u<first-.06?"Anticipation":u<first+.07?"Contact":u<last-.06?"Disrupted guard / counter":u<last+.08?"Contact":u<.86?"Reaction / follow-through":"Resolution";
 return {phase,event,point,errors,drop};
}
return {create,setRole,royalRole,pose,solve,melee,bladeDistance,styles,IMPACT,BIND,BLADE,makeSword,choreoTime,tintSword,labFrame,labDuration,labModes:Object.keys(labClips)};
});
