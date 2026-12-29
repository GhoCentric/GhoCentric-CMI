/* Deterministic, convex practice-pad cut. Once per lab clip, not per frame.
   A contact plane is derived from the sampled blade segment and sweep vector. */
(function(root,factory){
 if(typeof module==="object"&&module.exports)module.exports=factory;
 else root.CutTarget=factory(root.THREE);
})(globalThis,function(T){
"use strict";
const V=(...x)=>new T.Vector3(...x),clamp=T.MathUtils.clamp;
function plane(clip){
 const n=clip.blade.length-1,i=Math.round((clip.contact[0]+clip.contact[1])*.5*n),target=V(0,clip.target.y,clip.target.z);
 const row=clip.blade[i],a=V(...row.slice(0,3)),d=V(...row.slice(3)).sub(a);
 const f=clamp(target.clone().sub(a).dot(d)/d.lengthSq(),0,1),p=a.clone().addScaledVector(d,f);
 const at=k=>{const x=clip.blade[clamp(k,0,n)];return V(...x.slice(0,3)).lerp(V(...x.slice(3)),f)};
 const sweep=at(i+2).sub(at(i-2)),normal=d.clone().cross(sweep);
 if(normal.lengthSq()<1e-10)throw Error("Missing blade sweep plane");
 normal.normalize();
 // Canonical sign, so positive fragment has positive lateral/upward normal.
 if(normal.y<0||Math.abs(normal.y)<1e-8&&normal.x<0)normal.negate();
 const offset=normal.dot(p.sub(target));
 return {normal,offset,sweep:sweep.normalize()};
}
function cylinderFaces(radius,height,sides=24){
 const a=[],b=[];for(let i=0;i<sides;i++){const angle=i*2*Math.PI/sides;a.push(V(radius*Math.cos(angle),-height/2,radius*Math.sin(angle)));b.push(V(radius*Math.cos(angle),height/2,radius*Math.sin(angle)))}
 const faces=[a.slice(),b.slice().reverse()];for(let i=0;i<sides;i++){const j=(i+1)%sides;faces.push([a[i],b[i],b[j],a[j]])}return faces;
}
function split(radius,height,p){
 const {normal,offset}=p,faces=cylinderFaces(radius,height);
 const signed=v=>normal.dot(v)-offset;
 function half(sign){
  const polygons=[],cap=[];
  for(const face of faces){
   const out=[];
   for(let i=0;i<face.length;i++){
    const a=face[i],b=face[(i+1)%face.length],da=signed(a),db=signed(b),inside=sign*da>=-1e-9,next=sign*db>=-1e-9;
    if(inside)out.push(a.clone());
    if(Math.abs(da)<1e-9&&!cap.some(v=>v.distanceToSquared(a)<1e-14))cap.push(a.clone());
    if(inside!==next){const x=a.clone().lerp(b,da/(da-db));out.push(x);if(!cap.some(v=>v.distanceToSquared(x)<1e-14))cap.push(x.clone())}
   }
   if(out.length>=3)polygons.push({points:out,cap:false});
  }
  if(cap.length<3)throw Error("Cut plane misses pad");
  const center=cap.reduce((sum,v)=>sum.add(v),V()).divideScalar(cap.length);
  const nx=cap[0].clone().sub(center).normalize(),ny=normal.clone().cross(nx);
  cap.sort((a,b)=>Math.atan2(a.clone().sub(center).dot(ny),a.clone().sub(center).dot(nx))-Math.atan2(b.clone().sub(center).dot(ny),b.clone().sub(center).dot(nx)));
  // Outward-facing cut cap, opposite the kept side.
  polygons.push({points:sign>0?cap.slice().reverse():cap.slice(),cap:true});
  const vertices=polygons.flatMap(x=>x.points),pivot=vertices.reduce((sum,v)=>sum.add(v),V()).divideScalar(vertices.length);
  const positions=[],g=new T.BufferGeometry();
  for(const entry of polygons){
   const face=entry.points,start=positions.length/3;
   for(let k=1;k<face.length-1;k++)for(const v of [face[0],face[k],face[k+1]])positions.push(...v.clone().sub(pivot).toArray());
   g.addGroup(start,positions.length/3-start,entry.cap?1:0);
  }
  g.setAttribute("position",new T.Float32BufferAttribute(positions,3));g.computeVertexNormals();g.computeBoundingSphere();
  return {geometry:g,pivot,cap,sign};
 }
 return [half(1),half(-1)];
}
return {plane,split};
});
