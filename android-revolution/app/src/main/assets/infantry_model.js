/* Original Build 23 infantry sculpt. Geometry is authored in the neutral bind
   skeleton, not regenerated during playback. Soft surfaces blend weights
   across joints; each rigid plate, boot and glove has one owning bone. */
(function(root,factory){
 if(typeof module==="object"&&module.exports)module.exports=factory;
 else root.InfantryModel=factory(root.THREE);
})(typeof globalThis!=="undefined"?globalThis:this,function(T){
"use strict";
const C={green:0x29443a,greenDark:0x192f29,greenLight:0x3d584a,thread:0x697466,
 pants:0x363938,pantsLight:0x444844,steel:0x657276,darkSteel:0x3c494d,edge:0x9aa5a5,
 leather:0x45362c,darkLeather:0x2b2521,strap:0x614735,brass:0x8c774c,
 skin:0xa77556,skinLight:0xbd8968,skinDark:0x754f3e,hair:0x382d28};
const colors=new Map(), color=n=>{if(!colors.has(n))colors.set(n,new T.Color(n));return colors.get(n)};
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z), clamp=T.MathUtils.clamp;
const ease=t=>{t=clamp(t,0,1);return t*t*(3-2*t)};
const blend=(a,b,u)=>[[a,1-u],[b,u]];
const defs=[
 ["cloth",{roughness:.94,metalness:0}],
 ["steel",{roughness:.49,metalness:.51}],
 ["leather",{roughness:.85,metalness:0}],
 ["skin",{roughness:.92,metalness:0}],
 ["brass",{roughness:.50,metalness:.43}]
];
function create(rig){
 // Build only at neutral bind pose. Do not call on an already animated rig.
 if(rig.ordered.some(b=>b.quaternion.angleTo(new T.Quaternion())>1e-7)||rig.bones.pelvis.position.lengthSq()>1e-12)throw Error("Infantry requires neutral bind pose");
 const B=rig.bones,root=rig.root,keys=rig.ordered.map(b=>b.name);
 const swordParts=new Set();rig.sword.traverse(x=>swordParts.add(x));
 const markers=new Set(rig.joints),legacy=[];
 root.traverse(x=>{if(x.isMesh&&!swordParts.has(x)&&!markers.has(x))legacy.push({mesh:x,visible:x.visible});});
 root.updateMatrixWorld(true);
 rig.skeleton.calculateInverses();
 const invRoot=root.matrixWorld.clone().invert(),bind={};
 for(const n of keys)bind[n]=new T.Matrix4().multiplyMatrices(invRoot,B[n].matrixWorld);
 const bins=Object.fromEntries(defs.map(([k])=>[k,{p:[],c:[],si:[],sw:[],idx:[]}]));
 const patches=[];
 function vertex(bin,xyz,hex,weights){
  const index=bin.p.length/3;bin.p.push(...xyz.toArray());bin.c.push(...color(hex).toArray());
  const w=weights.filter(x=>x[1]>1e-8),sum=w.reduce((n,x)=>n+x[1],0);if(sum<=0||w.length>4)throw Error("Invalid skin weight");
  for(let k=0;k<4;k++){const item=w[k];bin.si.push(item?keys.indexOf(item[0]):0);bin.sw.push(item?item[1]/sum:0);}
  return index;
 }
 function emit(kind,bone,points,indices,hex,weightFn=null,label=""){
  const bin=bins[kind],base=bin.p.length/3;
  points.forEach((p,i)=>{const w=weightFn?weightFn(p,i):[[bone,1]];
   const point=p.clone();if(bone==="handR"&&kind==="leather")point.z+=.055;
   vertex(bin,point.applyMatrix4(bind[bone]),typeof hex==="function"?hex(p,i):hex,w);});
  bin.idx.push(...indices.map(i=>i+base));
  if(label)patches.push({name:label,kind,start:base,count:points.length});
 }
 // Loft anatomically shaped cross sections. Rings are [axis, radiusX,
 // radiusOther, centerX, centerOther, optional color]. Closed caps are welded.
 // Helms and plate shells can use a partial arc with sealed ends.
 function loft(kind,bone,rings,hex,weightFn=null,opts={}){
  const n=opts.segments??16,axis=opts.axis??"y",arc=opts.arc??[0,Math.PI*2],closed=opts.arc===undefined,count=closed?n:n+1;
  const points=[],idx=[],colors=[];
  for(const r of rings){
   for(let i=0;i<count;i++){
    const a=arc[0]+(arc[1]-arc[0])*i/n,cs=Math.cos(a),sn=Math.sin(a);
    const x=(r[3]??0)+r[1]*cs,v=(r[4]??0)+r[2]*sn;
    const p=axis==="y"?V(x,r[0],v):V(x,v,r[0]);if(opts.sculpt)opts.sculpt(p,a);points.push(p);colors.push(opts.tint?opts.tint(p,r[5]??hex):r[5]??hex);
   }
  }
  function tri(a,b,c){if(axis==="y")idx.push(a,b,c);else idx.push(a,c,b)}
  for(let j=0;j<rings.length-1;j++)for(let i=0;i<n;i++){
   const k=closed?(i+1)%count:i+1,a=j*count+i,b=(j+1)*count+i,c=j*count+k,d=(j+1)*count+k;
   tri(a,b,c);tri(c,b,d);
  }
  if(closed){
   for(const j of [0,rings.length-1]){
    const r=rings[j],center=axis==="y"?V(r[3]??0,r[0],r[4]??0):V(r[3]??0,r[4]??0,r[0]);
    const ci=points.length;points.push(center);colors.push(r[5]??hex);
    for(let i=0;i<n;i++){const a=j*count+i,b=j*count+(i+1)%count;j===0?tri(ci,a,b):tri(ci,b,a);}
   }
  }
  emit(kind,bone,points,idx,(_p,i)=>colors[i],weightFn,opts.label);
 }
 function ellip(kind,bone,center,size,hex,seg=12,lat=8,label=""){
  const geo=new T.SphereGeometry(1,seg,lat),p=geo.attributes.position,points=[];
  for(let i=0;i<p.count;i++)points.push(V(p.getX(i)*size[0]+center[0],p.getY(i)*size[1]+center[1],p.getZ(i)*size[2]+center[2]));
  // SphereGeometry contains duplicated pole vertices but no pole triangles of zero area.
  emit(kind,bone,points,Array.from(geo.index.array),hex,null,label);geo.dispose();
 }
 function tube(kind,bone,points,r,hex,segments=8,sides=6,label=""){
  const curve=new T.CatmullRomCurve3(points.map(p=>V(...p))),geo=new T.TubeGeometry(curve,segments,r,sides,false),p=geo.attributes.position;
  emit(kind,bone,Array.from({length:p.count},(_,i)=>V().fromBufferAttribute(p,i)),Array.from(geo.index.array),hex,null,label);geo.dispose();
 }
 function facet(kind,bone,points,indices,hex,label=""){emit(kind,bone,points.map(p=>V(...p)),indices,hex,null,label)}
 // Tailored padded tunic. Its waist and shoulder transitions follow the
 // pelvis and spine continuously. Neck and arm openings are overlapped by trim.
 const torsoWeight=p=>blend("pelvis","spine",ease((p.y-.025)/.115));
 loft("cloth","pelvis",[
 [-.105,.148,.091,0,-.007,C.greenDark],[-.074,.176,.109,0,-.008,C.green],
 [-.005,.181,.113,0,-.009],[.065,.143,.098,0,0],[.128,.135,.093,0,.007],
 [.207,.160,.108,0,.006],[.290,.184,.120,0,0],[.365,.187,.110,0,-.005],
 [.414,.150,.089,0,-.005],[.465,.075,.064,0,-.005],[.505,.060,.053,0,0]
 ],C.green,torsoWeight,{segments:24,label:"weighted tailored arming coat"});
 // Split side panels, not a floating box skirt. Individual panels are
 // weighted toward their matching upper thigh near the lower hem.
 for(const [s,side] of [[-1,"L"],[1,"R"]]){
  const panelWeight=p=>blend("pelvis","thigh"+side,.64*ease((-p.y-.035)/.18));
  loft("cloth","pelvis",[[-.192,.091,.104,s*.099,-.007,C.greenDark],[-.156,.101,.111,s*.095,-.006],
   [-.061,.106,.120,s*.087,0],[.012,.096,.106,s*.079,0]],C.green,panelWeight,{segments:16,label:"weighted split tunic "+side});
 }
 // Sculpted steel cuirass with a broad upper chest, narrow waist, and
 // subtle swept breastplate. Every vertex is rigid to the spine.
 loft("steel","spine",[
 [-.168,.148,.112,0,.009,C.darkSteel],[-.133,.163,.120,0,.009,C.steel],
 [-.068,.185,.138,0,.006],[.012,.207,.145,0,.002],[.085,.213,.130,0,-.006],
 [.151,.176,.107,0,-.008],[.190,.103,.087,0,-.004],[.204,.078,.075,0,.000,C.darkSteel]
 ],C.steel,null,{segments:28,label:"shaped steel cuirass"});
 // Thin raised bands, neckline, central keel, and rivets.
 loft("steel","spine",[[-.163,.151,.115,0,.010],[-.151,.158,.121,0,.010]],C.edge,null,{segments:28});
 loft("steel","spine",[[.187,.108,.092,0,-.003],[.205,.081,.078,0,-.001]],C.edge,null,{segments:24});
 tube("steel","spine",[[0,-.143,.129],[0,-.052,.149],[0,.038,.149],[0,.113,.126],[0,.165,.100]],.009,C.edge,12,6,"central breastplate keel");
 for(const s of [-1,1]){
  // Visually separate armor from cloth with curved armhole trim and three studs.
  tube("steel","spine",[[s*.090,.177,.084],[s*.144,.146,.093],[s*.183,.094,.082],[s*.190,.024,.081],[s*.161,-.063,.092]],.008,C.darkSteel,12,6);
  for(const [y,x,z] of [[.133,.133,.105],[.023,.165,.107],[-.096,.127,.111]])ellip("brass","spine",[s*x,y,z],[.010,.010,.007],C.brass,8,5);
 }
 // Two subtle formed rib details on the oblique chest, keeping the front
 // plate readable as metal rather than a polished round toy shell.
 for(const s of [-1,1]){
  tube("steel","spine",[[s*.072,-.119,.121],[s*.117,-.051,.126],[s*.137,.026,.126],[s*.119,.089,.114]],
   .0045,C.darkSteel,11,5);
 }
 // Small overlapping waist lames attached to the pelvis rather than the spine.
 loft("steel","pelvis",[[.050,.160,.114,0,.008,C.darkSteel],[.067,.166,.118,0,.009,C.steel],[.093,.161,.120,0,.011]],C.steel,null,{segments:24});
 loft("steel","pelvis",[[.090,.162,.119,0,.010,C.darkSteel],[.108,.166,.121,0,.010],[.132,.161,.124,0,.011]],C.steel,null,{segments:24});
 loft("leather","pelvis",[[.001,.184,.122,0,.001,C.darkLeather],[.012,.188,.125,0,.001,C.leather],[.053,.183,.125,0,.003],[.063,.174,.119,0,.004,C.darkLeather]],C.leather,null,{segments:24,label:"shaped waist belt"});
 // Buckle and tongue: metal frame with a leather interior (no big rectangular block).
 const buckle=[[-.035,.010,.134],[-.045,.025,.138],[-.035,.051,.134],[.029,.051,.134],[.042,.025,.138],[.029,.010,.134],[-.035,.010,.134]];
 tube("brass","pelvis",buckle,.006,C.brass,16,5);
 tube("brass","pelvis",[[-.026,.027,.142],[.010,.027,.143]],.004,C.brass,3,5);
 for(const s of [-1,1])for(const x of [.083,.132])ellip("brass","pelvis",[s*x,.032,.125*Math.sqrt(1-(x/.19)**2)+.008],[.008,.008,.008],C.brass,8,5);
 // Neck gorget and sculpted face. Brow, cheekbones, eye sockets,
 // jaw and bridge of the nose are part of the actual surface. Eyes are
 // inset into the eye sockets; no oversized marker-like lines or smile.
 loft("cloth","spine",[[.243,.069,.066,0,0],[.300,.072,.068,0,0],[.352,.062,.059,0,.001]],C.greenDark,null,{segments:18});
 loft("steel","spine",[[.232,.091,.082,0,0,C.darkSteel],[.251,.104,.089,0,0,C.steel],[.278,.080,.074,0,0,C.edge]],C.steel,null,{segments:20,label:"neck gorget"});
 const faceRings=[
 [-.110,.049,.052,0,.012,C.skinDark],[-.094,.066,.063,0,.010,C.skin],
 [-.071,.071,.070,0,.005],[-.052,.074,.074,0,.004],[-.034,.079,.077,0,.002],
 [-.020,.082,.079,0,0],[-.005,.082,.080,0,-.001],[.012,.081,.081,0,-.003],
 [.026,.081,.078,0,-.003],[.042,.082,.080,0,-.004],[.055,.083,.081,0,-.006],
 [.082,.076,.077,0,-.006],[.112,.057,.057,0,-.009],[.128,.030,.038,0,-.009]
 ];
 function sculptFace(p){
  if(p.z<.02)return;
  const ax=Math.abs(p.x),bump=(v,c,w)=>Math.exp(-(((v-c)/w)**2));
  // Recess orbital surface, angular cheek and raised orbital brow.
  p.z-=.013*bump(ax,.036,.021)*bump(p.y,.025,.014);
  p.z+=.009*bump(ax,.048,.027)*bump(p.y,-.013,.020);
  p.z+=.012*bump(ax,.035,.025)*bump(p.y,.046,.013);
  // Rounded wedge nose blends into central facial topology.
  p.z+=.033*bump(ax,0,.017)*bump(p.y,-.003,.031);
  p.z+=.007*bump(ax,.015,.011)*bump(p.y,-.016,.012);
  // Subtle chin and upper/lower lip volumes; neutral tight mouth.
  p.z+=.007*bump(ax,0,.031)*bump(p.y,-.042,.009);
  p.z+=.006*bump(ax,0,.029)*bump(p.y,-.061,.010);
  p.z-=.004*bump(ax,0,.030)*bump(p.y,-.052,.0035);
 }
 function tintFace(p,base){
  if(p.z>.037&&p.y<-.066)return p.y<-.090?0x6b5041:0x89654e;
  if(p.z>.035&&p.y>.012&&p.y<.038&&Math.abs(p.x)>.016&&Math.abs(p.x)<.057)return 0x95674e;
  return base;
 }
 loft("skin","head",faceRings,C.skin,null,{segments:40,sculpt:sculptFace,tint:tintFace,label:"shaped head"});
 for(const s of [-1,1]){
  ellip("skin","head",[s*.082,-.018,-.004],[.015,.028,.018],C.skin,10,7);
  // Small, recessed eye surfaces: upper orbit is shaded by the helmet.
  ellip("skin","head",[s*.035,.024,.064],[.018,.0065,.010],0x705344,12,6,"eye socket");
  ellip("skin","head",[s*.035,.024,.071],[.012,.0042,.0055],0xb2aa96,12,6);
  ellip("skin","head",[s*.034,.024,.0755],[.0045,.0045,.0028],0x493a2d,10,6);
  // Faceted brow ridge tapers toward bridge instead of a painted eyebrow.
  facet("skin","head",[[s*.014,.036,.090],[s*.027,.045,.091],[s*.057,.049,.073],[s*.065,.037,.070],
   [s*.048,.036,.084],[s*.020,.032,.086]],[0,1,2,0,2,5,2,3,4,2,4,5],0x896047,"sculpted stern brow");
 }
 // Integrated nose tip and compact nostrils, tight desaturated lip.
 ellip("skin","head",[0,-.008,.103],[.015,.013,.013],C.skin,12,8,"nose tip");
 for(const s of [-1,1])ellip("skin","head",[s*.010,-.019,.100],[.004,.0025,.003],0x76513f,8,5);
 loft("skin","head",[[-.058,.020,.0015,0,.079,0x9b7057],[-.055,.026,.002,0,.081,0x986b55],
 [-.052,.027,.0015,0,.082,0x79523f],[-.049,.023,.002,0,.082,0xa2765e],[-.047,.012,.0015,0,.082,C.skin]],C.skin,null,{arc:[.1,Math.PI-.1],segments:16,label:"closed mouth"});
 // Open-face helmet: tapered dome, overhanging rim and rear cheek/neck plates.
 loft("steel","head",[[.044,.111,.110,0,-.004,C.darkSteel],[.050,.117,.113,0,-.005,C.edge],
 [.075,.110,.103,0,-.007,C.steel],[.116,.088,.086,0,-.010],[.151,.057,.064,0,-.010],
 [.182,.021,.025,0,-.009],[.194,.004,.008,0,-.009]],C.steel,null,{segments:28,label:"original tapered helmet dome"});
 loft("steel","head",[[-.089,.087,.095,0,-.018,C.darkSteel],[-.052,.102,.103,0,-.015],
 [.008,.113,.111,0,-.009],[.055,.114,.111,0,-.005]],C.steel,null,{arc:[.82*Math.PI,2.18*Math.PI],segments:20,label:"open helmet rear and cheek guard"});
 tube("steel","head",[[0,.194,-.011],[0,.166,.049],[0,.126,.080],[0,.065,.105]],.0055,C.edge,10,6);
 loft("steel","head",[[.037,.116,.110,0,-.005],[.049,.118,.115,0,-.005]],C.darkSteel,null,{segments:28});
 for(const s of [-1,1]){
  facet("steel","head",[[s*.110,.042,.040],[s*.100,.039,.078],[s*.090,.018,.084],[s*.083,-.032,.079],
   [s*.069,-.071,.063],[s*.088,-.091,.032],[s*.102,-.062,.044]], [0,1,2,0,2,6,2,3,6,3,4,6,4,5,6],C.darkSteel,"angular cheek plate");
  tube("steel","head",[[s*.098,.037,.081],[s*.091,.018,.087],[s*.084,-.032,.082],[s*.070,-.071,.066]],.0045,C.edge,9,5);
 }
 // Small pointed brow extension instead of a full nasal bar: the
 // sculpted face remains visible in close cinematic views.
 facet("steel","head",[[-.014,.049,.114],[.014,.049,.114],[.008,.034,.112],[0,.028,.110],[-.008,.034,.112]],
 [0,1,2,0,2,4,4,2,3],C.darkSteel,"helmet brow point");
 for(const s of [-1,1])ellip("brass","head",[s*.106,.027,-.016],[.009,.010,.009],C.brass,8,5);
 for(const [s,side] of [[-1,"L"],[1,"R"]]){
  const arm="arm"+side, elbow="elbow"+side,hand="hand"+side,thigh="thigh"+side,knee="knee"+side,foot="foot"+side;
  // Continuous sleeve: extra edge loops around elbow and wrist, no visible
  // circular hinge or gaps. Upper cap blends into torso under the pauldron.
  function sleeveWeights(p){
   if(p.y>-.065)return blend(arm,"spine",.46*ease((p.y+.065)/.115));
   if(p.y<-.535)return blend(elbow,hand,.42*ease((-p.y-.535)/.060));
   return blend(arm,elbow,ease((-p.y-.220)/.130));
  }
  loft("cloth",arm,[
  [-.589,.042,.041,0,0,C.greenDark],[-.550,.045,.044,0,0],[-.492,.055,.052,0,0],
  [-.412,.062,.060,0,.003],[-.359,.056,.055,0,.003],[-.326,.052,.050,0,.002],
  [-.300,.053,.052,0,0,C.greenDark],[-.285,.054,.052,0,0],[-.264,.057,.055,0,0],
  [-.235,.062,.058,0,0],[-.173,.071,.069,0,0],[-.095,.079,.075,0,0],
  [-.033,.083,.078,0,0],[.025,.075,.072,0,0],[.060,.053,.051,0,0]
  ],C.green,sleeveWeights,{segments:16,label:"continuous weighted sleeve "+side});
  // Formed layered pauldron, not a sphere. Two overlapping tapered lames
  // articulate with the upper arm; shoulder cap silhouette stays rounded.
  loft("steel",arm,[[-.130,.079,.075,0,0,C.darkSteel],[-.116,.088,.084,0,0,C.steel],
  [-.077,.088,.086,0,0],[-.040,.080,.082,0,0]],C.steel,null,{segments:20,label:"lower shoulder lame "+side});
  loft("steel",arm,[[-.082,.088,.082,0,0,C.darkSteel],[-.062,.098,.094,0,0,C.edge],
  [-.025,.105,.097,0,0,C.steel],[.015,.093,.089,0,0],[.064,.055,.062,0,0],
  [.079,.019,.027,0,0]],C.steel,null,{segments:20,label:"shaped shoulder plate "+side});
  // Narrow engraved lip / padded edge.
  loft("steel",arm,[[-.118,.090,.087,0,0],[-.110,.091,.088,0,0]],C.edge,null,{segments:20});
  // Bracer is a long molded plate, tapered to the wrist.
  loft("steel",elbow,[[-.261,.046,.046,0,0,C.darkSteel],[-.240,.051,.050,0,0],
  [-.173,.064,.057,0,0,C.steel],[-.112,.069,.062,0,0],[-.066,.061,.056,0,0],
  [-.053,.054,.052,0,0,C.darkSteel]],C.steel,null,{segments:16,label:"sculpted vambrace "+side});
  for(const y of [-.239,-.071])loft("leather",elbow,[[y-.012,.057,.054,0,0,C.darkLeather],[y,.065,.061,0,0,C.strap]],C.leather,null,{segments:16});
  // Gloved fist. Four curled fingers with knuckle shapes, thumb wrapped
  // around the sword's +Y handle. Right glove shares the weapon transform.
  if(side==="R"){
   ellip("leather",hand,[.005,-.020,-.050],[.036,.042,.026],C.darkLeather,12,8,"wrist-to-palm");
   ellip("leather",hand,[.012,-.038,-.035],[.046,.066,.033],C.darkLeather,16,10,"sword grip palm");
   for(let i=0;i<4;i++){
    const y=.006-i*.026;
    tube("leather",hand,[[.034,y,-.040],[.045,y,-.010],[.032,y,.024],[.005,y,.035],[-.024,y,.020]],.013,C.leather,8,7);
    ellip("leather",hand,[.039,y,-.005],[.015,.012,.012],C.strap,10,6);
   }
   tube("leather",hand,[[-.020,.014,-.040],[-.046,.012,-.010],[-.035,-.007,.017],[-.010,-.027,.025]],.019,C.leather,9,8,"wrapped thumb");
  }else{
   ellip("leather",hand,[0,-.033,.004],[.044,.055,.042],C.darkLeather,16,10,"offhand palm");
   for(let i=0;i<4;i++)ellip("leather",hand,[-.030+i*.020,-.061,.018],[.013,.023,.028],C.leather,10,6);
   ellip("leather",hand,[s*.035,-.018,.027],[.019,.029,.023],C.strap,12,8);
  }
  // One smooth leg surface from hip to ankle; blend around knee and hip.
  function legWeights(p){
   if(p.y>-.095)return blend(thigh,"pelvis",.58*ease((p.y+.095)/.145));
   return blend(thigh,knee,ease((-p.y-.255)/.167));
  }
  loft("cloth",thigh,[
   [-.679,.035,.038,0,0,C.pants],[-.640,.038,.040,0,0],[-.587,.041,.045,0,0],
   [-.519,.052,.055,0,-.006],[-.450,.051,.052,0,-.007],[-.399,.052,.052,0,-.003],
   [-.365,.056,.058,0,0],[-.337,.059,.059,0,0,C.pants],
   [-.307,.064,.062,0,0],[-.268,.072,.071,0,0],[-.195,.081,.086,0,0,C.pantsLight],
   [-.110,.094,.095,0,0],[.004,.088,.096,0,0],[.045,.071,.079,0,0]
  ],C.pants,legWeights,{segments:18,label:"continuous weighted trouser "+side});
  // Low-profile leather knee wraps and tapered shin armor. Knee hinge is
  // concealed by the continuous trousers. No armor spans the bending crease.
  loft("leather",knee,[[-.090,.064,.064,0,0,C.darkLeather],[-.068,.073,.073,0,0],
  [-.039,.072,.072,0,0],[-.021,.064,.064,0,0]],C.leather,null,{segments:18});
  loft("steel",knee,[[-.296,.047,.048,0,0,C.darkSteel],[-.266,.053,.055,0,0],
  [-.205,.065,.067,0,-.004,C.steel],[-.140,.075,.077,0,-.005],[-.101,.070,.070,0,-.003],
  [-.082,.061,.061,0,0,C.darkSteel]],C.steel,null,{segments:18,label:"shaped greave "+side});
  for(const y of [-.274,-.106])loft("leather",knee,[[y-.009,.064,.066,0,0,C.darkLeather],[y+.009,.068,.069,0,0]],C.leather,null,{segments:16});
  // Boot upper has tapered heel, broad forefoot, rounded toe and collar.
  // The sole is flat at local -0.075 (identical floor reference to Build 21).
  loft("leather",foot,[[-.077,.023,.018,0,-.043,C.darkLeather],[-.063,.050,.035,0,-.033],
  [-.028,.060,.052,0,-.011,C.leather],[.025,.062,.053,0,-.009],
  [.075,.066,.039,0,-.030],[.118,.064,.033,0,-.035],
  [.158,.051,.026,0,-.041],[.180,.026,.014,0,-.043],[.187,.010,.008,0,-.045]],C.leather,null,{axis:"z",segments:20,label:"rounded boot upper "+side});
  loft("leather",foot,[[-.075,.061,.132,0,.052,C.darkLeather],[-.066,.068,.137,0,.052],
  [-.056,.068,.136,0,.052,C.strap]],C.darkLeather,null,{segments:24,label:"flat boot sole "+side});
  loft("leather",foot,[[.007,.053,.052,0,-.005,C.darkLeather],[.038,.052,.051,0,-.005,C.leather],
  [.067,.047,.048,0,-.005],[.076,.045,.046,0,-.005,C.strap]],C.leather,null,{segments:16,label:"boot ankle collar "+side});
  tube("leather",foot,[[-.055,.004,.037],[-.035,.023,.045],[0,.035,.047],[.035,.023,.045],[.055,.004,.037]],.006,C.strap,10,6);
 }
 // Merge every surface into one skinned mesh. Material groups share a
 // single vertex buffer and skeleton; only five material draw groups.
 const pos=[],col=[],si=[],sw=[],indices=[],groups=[],patchMap=[];
 for(const [kind] of defs){
  const bin=bins[kind],base=pos.length/3,start=indices.length;
  pos.push(...bin.p);col.push(...bin.c);si.push(...bin.si);sw.push(...bin.sw);indices.push(...bin.idx.map(i=>i+base));groups.push({start,count:indices.length-start});
  for(const p of patches.filter(x=>x.kind===kind))patchMap.push({...p,start:p.start+base});
 }
 const geom=new T.BufferGeometry();
 geom.setAttribute("position",new T.Float32BufferAttribute(pos,3));geom.setAttribute("color",new T.Float32BufferAttribute(col,3));
 geom.setAttribute("skinIndex",new T.Uint16BufferAttribute(si,4));geom.setAttribute("skinWeight",new T.Float32BufferAttribute(sw,4));
 geom.setIndex(indices);geom.computeVertexNormals();geom.computeBoundingSphere();
 const materials=defs.map(([,props])=>new T.MeshStandardMaterial({...props,vertexColors:true,side:T.DoubleSide,flatShading:false}));
 groups.forEach((g,i)=>geom.addGroup(g.start,g.count,i));
 const model=new T.SkinnedMesh(geom,materials);
 model.name="Rebel infantry • weighted mesh";model.frustumCulled=false;model.castShadow=true;model.receiveShadow=true;
 root.add(model);root.updateMatrixWorld(true);model.bind(rig.skeleton,root.matrixWorld.clone());model.normalizeSkinWeights();
 const result={mesh:model,legacy,patches:patchMap,vertices:pos.length/3,triangles:indices.length/3,variant:null};
 select(result,"infantry");return result;
}
function select(model,variant){
 if(variant!=="infantry"&&variant!=="legacy")throw Error("Unknown infantry model");
 model.variant=variant;model.mesh.visible=variant==="infantry";
 for(const x of model.legacy)x.mesh.visible=variant==="legacy"&&x.visible;
}
return {create,select};
});
