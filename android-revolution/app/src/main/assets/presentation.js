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
   if(center-1650<minStart||center+1650>(report.frames.length-1)*roundMs)continue;
   for(const [a,b,damage] of hits){
     if(!foot(a)||!foot(b)||p[a][2]<=0||p[b][2]<=0||p[a][1]<=-10.7||p[b][1]<=-10.7)continue;
     const distance=Math.hypot(p[a][0]-p[b][0],p[a][1]-p[b][1]);
     if(distance>2.05||distance<.65)continue;
     const reciprocal=hits.some(h=>h[0]===b&&h[1]===a);
     const bash=report.units[a][1]==="shield"&&damage>0&&(k+a)%3===0;
     const kill=q[b][2]===0&&damage>=p[b][2];
     const parry=damage===0&&reciprocal;
     const kind=bash?"bash":kill?"finish":parry?"parry":null;
     if(!kind)continue;
     const execution=kind==="finish"&&casualties[b]?.killer===a;
     // Score the entire pair, not simply the most spectacular hit. Reject
     // third-party contact in this exchange; prefer adjacent rounds with the same pair.
     const external=hits.some(h=>(h[0]===a||h[0]===b||h[1]===a||h[1]===b)&&!([a,b].includes(h[0])&&[a,b].includes(h[1])));
     if(external)continue;
     const mx=(p[a][0]+p[b][0])/2,mz=(p[a][1]+p[b][1])/2;
     const nearby=p.filter((u,i)=>i!==a&&i!==b&&u[2]>0&&Math.hypot(u[0]-mx,u[1]-mz)<1.45).length;
     if(nearby>0)continue;
     const crowded=q.some((u,i)=>i!==a&&i!==b&&u[2]>0&&Math.hypot(u[0]-(q[a][0]+q[b][0])/2,u[1]-(q[a][1]+q[b][1])/2)<1.25);
     if(crowded)continue;
     const pairHit=h=>(h[0]===a&&h[1]===b||h[0]===b&&h[1]===a);
     const touches=h=>[a,b].includes(h[0])||[a,b].includes(h[1]);
     const rounds=[k-1,k,k+1].filter(r=>{const hs=report.frames[r+1]?.[1]??[];return hs.some(pairHit)&&!hs.some(h=>touches(h)&&!pairHit(h));});
     const continuation=rounds.length-1;
     list.push({a,b,k,rounds,kind,execution,center,start:center-1650,end:center+1650,score:(execution?5:kind==="parry"?4:kind==="bash"?3:2)+(reciprocal?.7:0)+continuation*1.5-nearby*1.3-Number(external)*2-distance*.15});
   }
 }
 const chosen=[];
 while(chosen.length<limit){
   const eligible=list.filter(e=>chosen.every(c=>e.start>=c.end+(8000)||c.start>=e.end+(8000)));
   if(!eligible.length)break;
   eligible.sort((a,b)=>(b.score+(chosen.some(c=>c.kind===b.kind)?-2:0))-(a.score+(chosen.some(c=>c.kind===a.kind)?-2:0))||a.center-b.center||a.a-b.a||a.b-b.b);
   chosen.push(eligible[0]);
 }
 return chosen.sort((a,b)=>a.start-b.start);
}
function bindSlide(t){return .18*ease((t-.27)/.18)*(1-ease((t-.45)/.17));}
function cameraWeight(e,t){return Math.min(ease((t-e.start)/700),ease((e.end-t)/650));}
// Slow the visual motion around the contact without shifting the committed
// impact, bind or round endpoints. Monotonic, reversible under replay seeking.
function contactPhase(t){
 const knots=[[0,0],[.27,.27],[.46,.53],[.62,.62],[.75,.69],[1,1]];
 let i=1;while(i<knots.length-1&&t>knots[i][0])i++;
 const [a,x]=knots[i-1],[b,y]=knots[i];return x+(y-x)*clamp((t-a)/(b-a));
}
// Trace-indexed weapon staining: exact for seeking and independent of frame rate.
function bladeHistory(report,initial=[]){
 let counts=report.units.map((_,i)=>initial[i]??0);const rows=[counts.slice()];
 for(const frame of report.frames.slice(1)){
   counts=counts.slice();
   for(const [a,b,d] of frame[1])if(d>0&&["infantry","shield","cavalry"].includes(report.units[a][1])&&!(report.units[a][1]==="shield"&&(rows.length-1+a)%3===0))counts[a]=Math.min(4,counts[a]+1);
   rows.push(counts);
 }
 return rows;
}
function stain(key,age,kind){
 const mature=clamp(age/2400),severe=["execution","arm","crawl"].includes(kind);
 return {shape:key%6,color:mature>.65?0x782c27:0xa43b31,spread:Math.min(severe?.68:.48,.10+age*.00015)*(0.78+key%5*.09),aspect:.68+key%4*.12,angle:key%17*.37};
}
function cameraAlpha(ms){return 1-Math.exp(-Math.max(0,Math.min(ms,120))/340);}
return {profiles,frameGate,highlights,bindSlide,cameraWeight,contactPhase,bladeHistory,stain,cameraAlpha};
});
