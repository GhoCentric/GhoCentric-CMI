/* Offline siege presentation: threshold timeline, original masonry, gate and moving ram. */
(function(root,factory){if(typeof module==="object"&&module.exports)module.exports=factory;else root.SiegeScene=factory(root.THREE,root.Swordplay)})(globalThis,function(T,Motion){
"use strict";
const clamp=x=>Math.max(0,Math.min(1,x)),ease=x=>{x=clamp(x);return x*x*(3-2*x)};
const GATE_Z=-11.5,RAM_START=11,RAM_END=-8.75;
// Fixed-step path; casualties change target speed, never interpolate the ram to a deadline.
const STEP_MS=50, MAX_SPEED=1.85, DIST=RAM_START-RAM_END;
function timeline(report,roundMs,impact,entryCount=report.survivors,entryDuration=null){
 if(["siege_v5","siege_v6","siege_v7"].includes(report.rules)){
   const track=report.ram,fieldEnd=(track.length-1)*roundMs;
   const time=predicate=>{const i=track.findIndex(predicate);return i<0?Infinity:i*roundMs};
   const hit=time(p=>p[1]>0),open=time(p=>p[1]===3),cleared=report.outcome==="victory";
   const initiallyOpen=track[0][1]===3,openingEnd=initiallyOpen?0:open+1350;
   const rushStart=cleared?Math.max(fieldEnd,openingEnd):Infinity;
   // Two lanes, independently queued. No battle logic is run for reserve visuals.
   const rushDuration=entryDuration??(7500+Math.ceil(entryCount/2)*420);
   return {track,roundMs,fieldEnd,hit,open,initiallyOpen,rushStart,rushDuration,cleared,
      duration:cleared?rushStart+rushDuration:Math.max(fieldEnd,Number.isFinite(openingEnd)?openingEnd:0)};
 }
 const fieldEnd=(report.frames.length-1)*roundMs,n=report.enemy_count,legacy=!["siege_v1","siege_v2","siege_v3","siege_v4"].includes(report.rules);
 const first=predicate=>{for(let i=1;i<report.frames.length;i++){const n=report.frames[i][0].slice(report.deployed).filter(u=>u[2]>0).length;if(predicate(n))return (i-1+impact)*roundMs;}return Infinity};
 const start=legacy?Infinity:first(a=>4*a<=3*n),half=legacy?Infinity:first(a=>2*a<=n),below=legacy?Infinity:first(a=>2*a<n);
 const cleared=!legacy&&report.outcome==="victory"&&report.enemies===0&&report.survivors>0;
 const path=[0];let dist=0,speed=0,arrival=Infinity;
 if(!legacy){
   const limit=fieldEnd+(cleared?30000:0);
   for(let t=STEP_MS;t<=limit+STEP_MS;t+=STEP_MS){
     const f=report.frames[Math.min(report.frames.length-1, Math.max(0,Math.floor(t/roundMs+1-impact)))][0];
     const z=RAM_START-dist,pressure=f.slice(report.deployed).filter(u=>u[2]>0&&Math.abs(u[0])<1.65&&u[1]<z+.5&&u[1]>z-3.8).length;
     const target=(t>=half?MAX_SPEED:t>=start?1.42:.85)*Math.max(.30,1-pressure*.23);
     speed+=Math.max(-.95*STEP_MS/1000,Math.min(.40*STEP_MS/1000,target-speed));
     // Before half the defenders fall, keep the ram outside striking distance.
     const cap=t>=half?DIST:DIST-1.35;
     dist=Math.min(cap,dist+speed*STEP_MS/1000);path.push(dist);
     if(dist>=DIST){arrival=t;break;}
   }
 }
 const hit=arrival,open=cleared?hit+2500:Infinity,rushStart=cleared?Math.max(fieldEnd,open+1350):Infinity;
 return {start,half,below,hit,open,rushStart,fieldEnd,cleared,path,duration:cleared?rushStart+5150:fieldEnd};
}
function sample(tl,elapsed){
 if(tl.track){
   const t=Math.max(0,elapsed),u=Math.min(t/tl.roundMs,tl.track.length-1),i=Math.floor(u),a=tl.track[i],b=tl.track[Math.min(i+1,tl.track.length-1)];
   const f=u-i,d=b[0]-a[0],m=d&&a[0]>tl.track[Math.max(0,i-1)][0]?d:0,
     n=d&&tl.track[Math.min(i+2,tl.track.length-1)][0]>b[0]?d:0;
   const progress=a[0]+d*(3*f*f-2*f*f*f)+m*(f*f*f-2*f*f+f)+n*(f*f*f-f*f);
   const velocity=d*(6*f-6*f*f)+m*(3*f*f-4*f+1)+n*(3*f*f-2*f);
   const route=progress/20,damage=a[1];
   const opening=tl.initiallyOpen?1:ease((t-tl.open)/1350),rush=tl.cleared?clamp((t-tl.rushStart)/tl.rushDuration):0;
   const stroke=b[1]>a[1]?Math.sin(Math.PI*(u-i)):0;
   let phase=route>0?"approach":"ready";
   if(route===1)phase="strike";
   if(opening>0)phase=opening===1?"breached":"opening";
   if(t>=tl.rushStart)phase="rush";
   if(!tl.cleared&&t>=tl.fieldEnd)phase="held";
   return {route,damage,opening,rush,phase,stroke,speed:velocity*DIST/20*1000/tl.roundMs,committed:true,rushElapsed:Math.max(0,t-tl.rushStart)};
 }
 const t=Math.max(0,elapsed),at=Math.min(t,tl.cleared?t:tl.fieldEnd),i=Math.min(tl.path.length-1,Math.floor(at/STEP_MS));
 const a=tl.path[i],b=tl.path[Math.min(i+1,tl.path.length-1)],dist=a+(b-a)*clamp(at/STEP_MS-i);
 let phase=dist>0?"approach":"ready",route=dist/DIST,stroke=0,opening=0,rush=0;
 const speed=(b-a)*1000/STEP_MS;
 if(t>=tl.hit){phase="strike";route=1;const since=t-tl.hit;stroke=Math.max(0,1-since/430);
  if(t>=tl.below){const cycle=((since%1250)+1250)%1250;stroke=cycle<750?ease(1-cycle/750):ease((cycle-750)/500);}
 }
 if(t>=tl.open){phase="opening";stroke=0;opening=ease((t-tl.open)/1350);
   if(t>=tl.open+1350)phase="breached";
   if(t>=tl.rushStart){phase="rush";rush=clamp((t-tl.rushStart)/5150);}
 }
 if(!tl.cleared&&t>=tl.fieldEnd){phase="held";stroke=0;}
 return {phase,route,stroke,opening,rush,speed,rushElapsed:Math.max(0,t-tl.rushStart)};
}
const matCache=new Map(),boxGeo=new T.BoxGeometry(1,1,1),cylGeo=new T.CylinderGeometry(1,1,1,12),rockGeo=new T.DodecahedronGeometry(1,0),wheelGeo=new T.CylinderGeometry(1,1,1,16);
function mat(color,metal=0){let k=color+":"+metal;if(!matCache.has(k))matCache.set(k,new T.MeshStandardMaterial({color,roughness:metal?.46:.91,metalness:metal,flatShading:true}));return matCache.get(k)}
function group(p,x=0,y=0,z=0){const g=new T.Group();g.position.set(x,y,z);p.add(g);return g}
function mesh(p,geo,c,x,y,z,w,h,d,metal=0){const m=new T.Mesh(geo,mat(c,metal));m.position.set(x,y,z);m.scale.set(w,h,d);m.receiveShadow=true;p.add(m);return m}
const box=(p,c,x,y,z,w,h,d,m=0)=>mesh(p,boxGeo,c,x,y,z,w,h,d,m);
function batched(p,records,geo){const byColor=new Map();for(const r of records){if(!byColor.has(r[0]))byColor.set(r[0],[]);byColor.get(r[0]).push(r)}for(const [c,rows] of byColor){const m=new T.InstancedMesh(geo,mat(c),rows.length),o=new T.Object3D();rows.forEach((r,i)=>{const [,x,y,z,w,h,d,rot=0]=r;o.position.set(x,y,z);o.scale.set(w,h,d);o.rotation.set(0,0,rot);o.updateMatrix();m.setMatrixAt(i,o.matrix)});m.instanceMatrix.needsUpdate=true;m.receiveShadow=true;m.castShadow=true;m.computeBoundingSphere();p.add(m)}}
function create(parent){
 const site=group(parent),fort=group(site,0,0,GATE_Z-1),records=[],ground=[],stone=[0x8d8d7d,0x9d9a86,0xa09d8a,0x777e75,0xb2ad99],wood=0x61432e,iron=0x41494a,gold=0xb5a071;
 let rng=0x3175;const rand=()=>{rng=(Math.imul(rng,1664525)+1013904223)>>>0;return rng/4294967296};
 const rock=(x,y,z,w,h,d)=>records.push([stone[Math.floor(rand()*stone.length)],x,y,z,w,h,d]);
 // Curtain wall, foundations, offset courses, parapets, corner returns.
 for(let sign of [-1,1]){
   box(fort,0x777b70,sign*9.35,1.98,0,14.8,3.96,1.72);
   for(let row=0;row<9;row++)for(let j=0;j<16;j++){const x=sign*(2.07+j*.90+(row%2)*.27);rock(x,.22+row*.44,.89,.86,.41,.16);}
   for(let j=0;j<15;j++){rock(sign*(2.35+j*.98),4.23,.70,.65,.70,.68);rock(sign*(2.35+j*.98),4.60,.70,.78,.13,.78)}
   box(fort,0x8d9180,sign*9.35,.20,.93,14.8,.32,.25);
   box(fort,0xa4a18e,sign*9.35,3.99,.92,14.8,.21,.25);
   box(fort,0x7b8073,sign*16.6,1.8,-4.5,1.55,3.6,9);
   for(let j=0;j<8;j++)rock(sign*16.6,3.94,-j*1.1,.72,.65,.65);
   // Tower with coursed masonry, slit windows, corbels, capstones and banners.
   const x=sign*4.8;box(fort,0x929182,x,2.8,.13,2.9,5.6,3.0);
   box(fort,0x777e73,x,.26,.13,3.19,.52,3.25);
   for(let row=0;row<12;row++)for(let j=0;j<4;j++){rock(x-1.05+j*.70+(row%2)*.12,.25+row*.44,1.68,.66,.41,.13);rock(x+sign*1.49,.25+row*.44,-.92+j*.70,.15,.41,.66)}
   box(fort,0xaaa591,x,5.52,.13,3.25,.23,3.3);
   for(let j=0;j<4;j++){rock(x-1.14+j*.76,5.99,1.55,.50,.7,.57);rock(x-1.14+j*.76,5.99,-1.27,.50,.7,.57);rock(x+sign*1.35,5.99,-1.05+j*.70,.55,.7,.49)}
   box(fort,0x333a38,x,3.87,1.79,.22,.91,.08);box(fort,0xaaa591,x,3.39,1.83,.47,.13,.19);
   box(fort,wood,x+sign*.58,4.68,1.83,.09,1.46,.09);
   box(fort,0x8e3534,x+sign*.58,4.48,1.90,.65,1.0,.04);
   box(fort,gold,x+sign*.58,4.52,1.93,.15,.48,.025);
 }
 // Real opening: vertical piers and individual arch stones surrounding the passage.
 for(let s of [-1,1])for(let j=0;j<5;j++)rock(s*1.95,.23+j*.44,1.01,.55,.43,.50);
 for(let j=0;j<=12;j++){const a=j*Math.PI/12;records.push([stone[j%stone.length],Math.cos(a)*1.88,2.10+Math.sin(a)*1.88,1.03,.50,.53,.56,a-Math.PI/2]);}
 box(fort,0x8e8f7e,0,4.32,0,4.45,.56,1.9);for(let j=0;j<6;j++)rock((j-2.5)*.78,4.81,.70,.50,.55,.62);
 // Dark inner corridor and rear courtyard, not a painted door on a solid wall.
 box(fort,0x9b957f,0,.015,-3.2,3.32,.03,7.6);for(let s of [-1,1])box(fort,0x777c70,s*2.02,1.6,-1.7,.55,3.2,3.7);
 const doors=[],hinges=[],debris=[];
 for(let s of [-1,1]){
   const pivot=group(fort,s*1.67,0,1.0);hinges.push(pivot);doors.push(pivot);
   for(let j=0;j<7;j++){const x=-s*(.12+j*.235),worldX=s*1.67+x,h=2.10+Math.sqrt(Math.max(0,1.64*1.64-worldX*worldX));box(pivot,j%2?0x77543a:wood,x,h/2,0,.23,h,.19);box(pivot,0x9d7652,x-.075,h/2,.108,.025,h*.95,.025)}
   for(let y of [.58,1.44,2.25]){box(pivot,iron,-s*.81,y,.135,1.57,.13,.085,.4);for(let j=0;j<5;j++)mesh(pivot,cylGeo,gold,-s*(.17+j*.32),y,.19,.045,.025,.045,.4).rotation.x=Math.PI/2}
   box(pivot,iron,-s*1.43,1.13,.23,.14,.18,.12,.4);
 }
 for(let i=0;i<12;i++){const sign=i%2?1:-1,m=box(fort,i%3?wood:iron,sign*(1.65+(i%3)*.19),.075,1.0-(i%5)*.35,.18,.14,.65);m.rotation.y=sign*(.35+i*.31);m.visible=false;debris.push(m)}
 batched(fort,records,boxGeo);
 // Tower-top sentries use ladders aligned with the front of each gate tower.
 for(const x of [-4.8,4.8]){
   for(const side of [-1,1])box(site,wood,x+side*.24,2.82,-10.70,.075,5.64,.085);
   for(let j=0;j<18;j++)box(site,wood,x,.15+j*.32,-10.64,.54,.065,.09);
 }
 // Legacy curtain-wall sentry ladders remain for older saved reports.
 for(const x of [-8.3,8.3]){
   for(const side of [-1,1])box(site,wood,x+side*.24,2.0,-11.37,.075,4.0,.085);
   for(let j=0;j<12;j++)box(site,wood,x,.16+j*.32,-11.31,.54,.065,.09);
 }
 // Mixed ground patches, ruts, stones and scrub; avoid the repetitive flat strip.
 const terrain=new T.PlaneGeometry(38,42,64,70);terrain.rotateX(-Math.PI/2);
 const colors=[],pos=terrain.attributes.position;const low=new T.Color(0x667347),high=new T.Color(0x92945b),dry=new T.Color(0xa29567);
 for(let i=0;i<pos.count;i++){const x=pos.getX(i),z=pos.getZ(i),v=clamp(.5+.20*Math.sin(x*.49+z*.24)+.19*Math.sin(z*.78-x*.32)+.13*(rand()-.5));const c=low.clone().lerp(high,v);if(Math.abs(x)<3.0)c.lerp(dry,ease((3-Math.abs(x))/.9));colors.push(c.r,c.g,c.b)}
 terrain.setAttribute("color",new T.Float32BufferAttribute(colors,3));const surface=new T.Mesh(terrain,new T.MeshStandardMaterial({vertexColors:true,roughness:1}));surface.position.y=.024;surface.receiveShadow=true;site.add(surface);
 for(let i=0;i<80;i++){const x=(rand()-.5)*4.8,z=-14+rand()*29;ground.push([[0xa18a67,0xb49b74,0x95836d][i%3],x,.043,z,.17+rand()*.24,.025,.12+rand()*.39,0]);}
 batched(site,ground,boxGeo);
 const rubble=[];for(let i=0;i<28;i++){const s=i%2?1:-1,x=s*(7.4+rand()*8),z=-8+rand()*21;rubble.push([stone[i%stone.length],x,.12,z,.17+rand()*.3,.13+rand()*.27,.16+rand()*.32]);}batched(site,rubble,rockGeo);
 const scrub=[];for(let i=0;i<85;i++){const x=(i%2?1:-1)*(6.8+rand()*10),z=-8+rand()*23;scrub.push([[0x546b3b,0x657842,0x727e48][i%3],x,.13,z,.12+rand()*.21,.14+rand()*.21,.14+rand()*.22]);}batched(site,scrub,rockGeo);
 // Occupied courtyard behind the gate: roofed workshops, houses and a rear keep.
 const courtyard=group(site,0,0,GATE_Z-6.8);
 box(courtyard,0x9d9276,0,.041,-2,12,.04,13);
 const roofGeo=new T.BufferGeometry();
 const roofVertices=[-.5,0,-.5,.5,0,-.5,0,1,-.5,-.5,0,.5,.5,0,.5,0,1,.5];
 roofGeo.setAttribute("position",new T.Float32BufferAttribute(roofVertices,3));roofGeo.setIndex([0,2,1,3,4,5,0,3,5,0,5,2,1,2,5,1,5,4,0,1,4,0,4,3]);roofGeo.computeVertexNormals();
 function house(x,z,w,d,h,color){
   const g=group(courtyard,x,0,z);box(g,0x777a6f,0,.28,0,w+.15,.55,d+.15);
   box(g,0xc2b18d,0,.55+h/2,0,w,h,d);
   for(let side of [-1,1]){box(g,wood,side*(w/2-.10),.55+h/2,d/2+.03,.10,h,.10);
    box(g,wood,side*w*.28,.55+h*.61,d/2+.055,.42,.53,.11);}
   box(g,wood,0,.55+h/2,d/2+.07,.62,1.10,.11);
   mesh(g,roofGeo,color,0,.55+h,0,w+.32,.95,d+.30);
   for(let k=0;k<3;k++)box(g,0x8b8170,-w*.27,.18+k*.13,d/2+.22,.64,.11,.18);
   box(g,0x7f7d70,w*.28,.55+h+.56,-d*.24,.31,.95,.31);
 }
 house(-4.5,1.8,2.7,3.0,1.8,0x515d61);house(4.5,1.1,3.0,3.2,2.0,0x865d43);
 house(-4.3,-3,3.1,3.5,2.1,0x786346);house(4.4,-3.5,3.0,3.2,2.1,0x535f60);
 box(courtyard,0x828477,0,2.3,-7,5.7,4.6,4.2);
 for(let j=0;j<7;j++)box(courtyard,0xa09d87,(j-3)*.82,4.85,-5,.50,.54,.65);
 box(courtyard,wood,0,.92,-4.85,1.15,1.84,.14);
 for(let x of [-1.8,1.8])box(courtyard,0x414946,x,3.35,-4.85,.24,.88,.10);
 for(let z of [-.7,1.1,3.0])for(let x of [-2.6,2.6])box(courtyard,0x71664e,x,.25,z,.55,.50,.55);
 // Wheeled timber siege frame, suspended battering log and iron head.
 const ram=group(site,0,0,RAM_START),carriage=group(ram),beam=group(carriage,0,.80,0),wheels=[];
 for(let x of [-.56,.56]){
   box(carriage,wood,x,.42,0,.17,.19,3.0);box(carriage,wood,x,1.33,0,.17,.16,2.7);
   for(let z of [-1.00,1.00]){box(carriage,wood,x,.95,z,.14,1.05,.14);const wheel=group(carriage,x*1.40,.40,z);wheels.push(wheel);
      const disk=mesh(wheel,wheelGeo,0x785638,0,0,0,.40,.14,.40);disk.rotation.z=Math.PI/2;
      const hub=mesh(wheel,cylGeo,iron,0,0,0,.13,.20,.13,.3);hub.rotation.z=Math.PI/2;
      for(let k=0;k<4;k++){const spoke=box(wheel,iron,0,0,0,.14,.07,.74);spoke.rotation.x=k*Math.PI/4;}
   }
 }
 for(let z of [-1.0,1.0]){box(carriage,wood,0,1.46,z,1.36,.18,.16);for(let s of [-1,1])box(carriage,0x9b8053,s*.20,1.09,z,.055,.58,.055)}
 const log=mesh(beam,cylGeo,0x9c7950,0,0,-.13,.24,3.25,.24);log.rotation.x=Math.PI/2;
 for(let z of [-1.09,.86]){const ring=mesh(beam,cylGeo,iron,0,0,z,.265,.16,.265,.4);ring.rotation.x=Math.PI/2;}
 const head=mesh(beam,cylGeo,iron,0,0,-1.83,.32,.49,.32,.4);head.rotation.x=Math.PI/2;
 box(beam,0x8e9695,0,0,-2.063,.37,.34,.14,.45);
 const crew=[];for(let i=0;i<4;i++){const a=Motion.create(site,0);Motion.setRole(a,"infantry");a.sword.visible=false;crew.push(a)}
 const dust=[];for(let i=0;i<10;i++){let m=mesh(site,rockGeo,0xa8a08a,0,0,0,.12,.12,.12);m.visible=false;dust.push(m)}
 function update(state,elapsed){
   let {phase,route,stroke,opening,rush}=state;
   ram.position.z=T.MathUtils.lerp(RAM_START,RAM_END,route);ram.position.x=0;
   ram.rotation.y=0;beam.position.z=-stroke*.62;
   for(const w of wheels)w.rotation.x=-route*DIST/.40;
   const moving=phase==="approach",working=phase==="strike";
   for(let i=0;i<crew.length;i++){const a=crew[i],s=i%2?1:-1,z=(i<2?-1:1)*.72;let x=ram.position.x+s*.93,zz=ram.position.z+z;
     // Crew releases the ram, then runs along a distance-based path with staggered starts.
      let heading=Math.PI,step=moving?Math.sin(route*DIST*8+i)*Math.min(1,(state.speed??0)/.85):0,carry=phase==="ready"||moving||working||phase==="held"?1:phase==="opening"?1-opening:0;
      if(phase==="rush"){
        const time=Math.max(0,(state.rushElapsed??rush*5150)-350-i*170)/1000,points=[[x,zz],[s*1.72,zz-.52],[s*.63,GATE_Z+.35],[s*.63,GATE_Z-5.2]];
        let distance=time*2.5,walked=0,done=false;
        for(let k=1;k<points.length;k++){const [ax,az]=points[k-1],[bx,bz]=points[k],len=Math.hypot(bx-ax,bz-az);
          if(distance<=len||k===points.length-1){const u=clamp(distance/len);x=T.MathUtils.lerp(ax,bx,u);zz=T.MathUtils.lerp(az,bz,u);heading=Math.atan2(bx-ax,bz-az);
          if(k>1&&u<.30){const [px,pz]=points[k-2],old=Math.atan2(ax-px,az-pz);heading=old+Math.atan2(Math.sin(heading-old),Math.cos(heading-old))*ease(u/.30);}
          walked+=u*len;done=k===points.length-1&&u===1;break;}distance-=len;walked+=len;
        }
        step=time>0&&!done?Math.sin(walked*9.2+i*.8):0;a.g.visible=!done;
      }else a.g.visible=true;
      a.g.position.set(x,0,zz);a.g.rotation.y=heading;
      Motion.pose(a,{step,carry,work:working?stroke:0,idle:elapsed,identity:i});a.sword.visible=false;
   }
   hinges[0].rotation.y=opening*1.43;hinges[1].rotation.y=-opening*1.43;
   for(const door of doors)door.visible=!(state.committed&&opening>=.99);
   for(let i=0;i<debris.length;i++)debris[i].visible=!!state.committed&&(state.damage>=3||i<state.damage*3);

   for(let i=0;i<dust.length;i++){const m=dust[i],active=working&&stroke>.84;m.visible=active;if(active){const d=(1-stroke)*2;m.position.set(Math.sin(i*3.3)*(.18+d),.72+i%3*.19+d,GATE_Z+.17+d);m.scale.setScalar(.085+d*.08)}}
 }
 update({phase:"ready",route:0,stroke:0,opening:0,rush:0},0);
 return {site,ram,beam,doors,crew,update};
}
return {timeline,sample,create,GATE_Z,RAM_START,RAM_END};
});
