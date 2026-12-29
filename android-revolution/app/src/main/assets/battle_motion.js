/* Deterministic, seekable presentation of the committed battle trace.
 * Interpolate only between recorded positions; never change damage or outcomes. */
(function(root,factory){if(typeof module==="object"&&module.exports)module.exports=factory();else root.BattleMotion=factory()})(globalThis,function(){
"use strict";
const clamp=x=>Math.max(0,Math.min(1,x)),ease=x=>{x=clamp(x);return x*x*(3-2*x)};
const mix=(a,b,t)=>a+(b-a)*t;
const slope=(a,b)=>a*b>0?2*a*b/(a+b):0;
const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));
const turn=(a,b,t)=>a+wrap(b-a)*ease(t);
const TOWER_Y=5.635;
function height(z){
 if(z<=-10.70)return TOWER_Y;
 if(z<=-10.69)return mix(TOWER_Y,TOWER_Y*.5,clamp((z+10.70)/.01));
 if(z<=-10.68)return mix(TOWER_Y*.5,0,clamp((z+10.69)/.01));
 return 0;
}
function hermite(a,b,c,d,t){
 const delta=c-b,m=slope(b-a,delta),n=slope(delta,d-c);
 const t2=t*t,t3=t2*t;
 return {value:(2*t3-3*t2+1)*b+(t3-2*t2+t)*m+(-2*t3+3*t2)*c+(t3-t2)*n,
 velocity:(6*t2-6*t)*b+(3*t2-4*t+1)*m+(-6*t2+6*t)*c+(3*t2-2*t)*n};
}
function make(report,impact){
 const frames=report.frames,modern=["siege_v3","siege_v4","siege_v5","siege_v6","siege_v7"].includes(report.rules);
 const towers=report.units.map((u,i)=>modern&&i>=report.deployed&&[3,8].includes(i-report.deployed));
 const tracks=report.units.map((u,i)=>{
  const points=frames.map(f=>f[0][i]),angles=[],shots=[],knockbacks=[];
  let direction=u[0]?0:Math.PI;
  for(let k=0;k<points.length-1;k++){
   const p=points[k],q=points[k+1],hits=frames[k+1][1],attack=hits.find(h=>h[0]===i),incoming=hits.find(h=>h[1]===i);
   const other=attack?attack[1]:incoming?incoming[0]:null;
   const retreat=["siege_v6","siege_v7"].includes(report.rules)&&report.withdraw_at!==null&&k>=report.withdraw_at&&i<report.deployed;
   const target=other===null||retreat?null:frames[k][0][other];
   const dx=target?target[0]-p[0]:q[0]-p[0],dz=target?target[1]-p[1]:q[1]-p[1];
   if(p[2]>0&&Math.hypot(dx,dz)>.02)direction=Math.atan2(dx,dz);
   angles.push(direction);shots.push(u[1]==="archer"&&!!attack);
   knockbacks.push(!retreat&&hits.some(h=>h[1]===i&&h[2]>0&&report.units[h[0]][1]==="shield"&&(k+h[0])%3===0));
  }
  return {points,angles,shots,knockbacks,tower:towers[i]};
 });
 function sample(i,k,t){
  const {points,angles,shots,knockbacks,tower}=tracks[i],p=points[k],q=points[k+1],a=points[Math.max(0,k-1)],d=points[Math.min(points.length-1,k+2)];
  // A committed knockback begins at impact rather than sliding before a hit.
  const delayed=knockbacks[k]&&Math.hypot(q[0]-p[0],q[1]-p[1])>0;
  const v=delayed?clamp((t-impact)/(1-impact)):clamp(t);
  const x=hermite(delayed||knockbacks[k-1]?p[0]:a[0],p[0],q[0],delayed||knockbacks[k+1]?q[0]:d[0],v);
  const z=hermite(delayed||knockbacks[k-1]?p[1]:a[1],p[1],q[1],delayed||knockbacks[k+1]?q[1]:d[1],v);
  const h=tower?mix(height(p[1]),height(q[1]),ease(t)):0;
  const speed=Math.hypot(x.velocity,z.velocity)*(delayed?(t<impact?0:1/(1-impact)):1);
  const heading=turn(angles[Math.max(0,k-1)],angles[k],t/.37);
  // The round before an arrow is released is its draw preparation.
  const draw=shots[k]?1-ease((t-.22)/.55):shots[k+1]?ease(t):0;
  return {x:x.value,z:z.value,y:h,heading,speed,draw,knockback:delayed};
 }
 return {sample};
}
return {make,hermite,turn,height,TOWER_Y};
});
