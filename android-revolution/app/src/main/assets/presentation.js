/* Presentation policy only: frame budget, deterministic highlights and camera envelopes. */
(function(root,factory){if(typeof module==="object"&&module.exports)module.exports=factory();else root.Presentation=factory()})(globalThis,function(){
"use strict";
const clamp=x=>Math.max(0,Math.min(1,x)),ease=x=>{x=clamp(x);return x*x*(3-2*x)};
const profiles=[
 {name:"Battery saver",fps:30,idle:15,ratio:.8,shadows:false,idlePose:180},
 {name:"Balanced",fps:30,idle:20,ratio:1,shadows:true,idlePose:125},
 {name:"High quality",fps:60,idle:30,ratio:1.5,shadows:true,idlePose:83}
];
function frameGate(){
 let next=null,previous=null,rate=null;
 return {reset(){next=null;previous=null;rate=null;},
  accept(t,fps){
   const period=1000/fps;
   if(next===null||t<previous||fps!==rate){next=t+period;previous=t;rate=fps;return true;}
   previous=t;
   if(t+0.5<next)return false;
   next+=period*Math.max(1,Math.floor((t+0.5-next)/period)+1);
   return true;
  }};
}
// The trace determines the selected event, including the side and the actual
// outcome. No invented hits, kills, or repeated clips are injected.
function highlights(report,casualties,roundMs,limit=3,minStart=1650){
 const list=[],foot=i=>["infantry","shield"].includes(report.units[i]?.[1]);
 for(let k=0;k<report.frames.length-1;k++){
   const p=report.frames[k][0],q=report.frames[k+1][0],hits=report.frames[k+1][1],center=(k+.62)*roundMs;
   if(center-1350<minStart||center+1400>(report.frames.length-1)*roundMs)continue;
   for(const [a,b,damage] of hits){
     if(!foot(a)||!foot(b)||p[a][2]<=0||p[b][2]<=0||p[a][1]<=-10.7||p[b][1]<=-10.7)continue;
     const distance=Math.hypot(p[a][0]-p[b][0],p[a][1]-p[b][1]);
     if(distance>2.65||distance<.35)continue;
     const reciprocal=hits.some(h=>h[0]===b&&h[1]===a);
     const bash=report.units[a][1]==="shield"&&damage>0&&(k+a)%3===0;
     const kill=q[b][2]===0&&damage>=p[b][2];
     const parry=damage===0&&reciprocal;
     const kind=bash?"bash":kill?"finish":parry?"parry":null;
     if(!kind)continue;
     const execution=kind==="finish"&&casualties[b]?.killer===a;
     list.push({a,b,k,kind,execution,center,start:center-1350,end:center+1300,score:(execution?5:kind==="parry"?4:kind==="bash"?3:2)+(reciprocal?.3:0)-distance*.15});
   }
 }
 const chosen=[];
 while(chosen.length<limit){
   const eligible=list.filter(e=>chosen.every(c=>e.start>=c.end+8000||c.start>=e.end+8000));
   if(!eligible.length)break;
   eligible.sort((a,b)=>(b.score+(chosen.some(c=>c.kind===b.kind)?-2:0))-(a.score+(chosen.some(c=>c.kind===a.kind)?-2:0))||a.center-b.center||a.a-b.a||a.b-b.b);
   chosen.push(eligible[0]);
 }
 return chosen.sort((a,b)=>a.start-b.start);
}
function cameraWeight(e,t){return Math.min(ease((t-e.start)/700),ease((e.end-t)/650));}
return {profiles,frameGate,highlights,cameraWeight};
});
