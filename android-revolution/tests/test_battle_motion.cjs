// Pure replay movement checks; no renderer, clock or RNG required.
const assert=require("node:assert/strict");
const M=require("../app/src/main/assets/battle_motion.js");
const near=(a,b,e=1e-8)=>assert.ok(Math.abs(a-b)<e,`${a} != ${b}`);
let checked=0;
for(const path of [[0,1,2,3],[0,1,1,2],[0,2,1,-1],[2,1,0,-3],[1,1,1,1]]){
 const [a,b,c,d]=path;
 for(let i=0;i<=100;i++){
  const t=i/100,s=M.hermite(a,b,c,d,t);
  assert.ok(s.value>=Math.min(b,c)-1e-9&&s.value<=Math.max(b,c)+1e-9);
  checked++;
 }
 near(M.hermite(a,b,c,d,0).value,b);
 near(M.hermite(a,b,c,d,1).value,c);
 near(M.hermite(a,b,c,d,1).velocity,M.hermite(b,c,d,d,0).velocity);
}
near(Math.abs(M.turn(Math.PI-.01,-Math.PI+.01,.5)),Math.PI);
const report={rules:"siege_v3",deployed:1,units:[[0,"shield",21],[1,"infantry",15],[1,"infantry",15],[1,"infantry",15],[1,"archer",10]],frames:[
 [[[0,4,21],[1,0,15],[2,0,15],[3,0,15],[-4.8,-12,10]],[]],
 [[[0,3,21],[1,0,15],[2,0,15],[3,0,15],[-4.8,-12,10]],[[4,0,1]]],
 [[[0,2,20],[1,0,15],[2,0,15],[3,0,15],[-4.8,-10.70,10]],[]],
 [[[0,1,20],[1,0,15],[2,0,15],[3,0,15],[-4.8,-10.69,10]],[]],
 [[[0,0,20],[1.65,0,12],[2,0,15],[3,0,15],[-4.8,-10.68,10]],[[0,1,3]]],
 [[[0,0,20],[1.65,0,12],[2,0,15],[3,0,15],[-4.8,-9.7,10]],[]]
]};
const track=M.make(report,.62);
for(let i=0;i<report.units.length;i++)for(let k=0;k<report.frames.length-1;k++){
 const start=track.sample(i,k,0),end=track.sample(i,k,1);
 near(start.x,report.frames[k][0][i][0]);near(start.z,report.frames[k][0][i][1]);
 near(end.x,report.frames[k+1][0][i][0]);near(end.z,report.frames[k+1][0][i][1]);
 if(k+2<report.frames.length){const next=track.sample(i,k+1,0);near(end.x,next.x);near(end.z,next.z);near(end.y,next.y);near(Math.sin(end.heading),Math.sin(next.heading));near(Math.cos(end.heading),Math.cos(next.heading));}
 if(i===0&&k<3){assert.ok(track.sample(i,k,.5).speed>0);}
}
near(track.sample(4,0,.5).y,M.TOWER_Y);
near(track.sample(4,1,1).y,M.TOWER_Y);
near(track.sample(4,2,1).y,M.TOWER_Y*.5);
near(track.sample(4,3,1).y,0);
near(track.sample(1,3,.59).x,1);near(track.sample(1,3,1).x,1.65);
near(track.sample(4,0,0).draw,1);near(track.sample(4,0,1).draw,0);
console.log("BATTLE_MOTION=PASS",checked,"bounded interpolation samples; continuity, shortest-angle turns, tower descent and impact-timed knockback");
