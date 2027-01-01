// Offline body-pose foundation. Nothing in this module runs on Android.
// Contact is defined at the sole support, not at the ankle joint.
module.exports=function(T,S,r){
 const B=r.bones,V=(...x)=>new T.Vector3(...x),Q=()=>new T.Quaternion(),clamp=T.MathUtils.clamp;
 const v=a=>Array.isArray(a)?V(...a):a.clone();
 function curve(keys,t){
  const next=keys.findIndex(k=>k[0]>t),i=next<0?keys.length-2:Math.max(0,next-1);
  const a=keys[i],b=keys[i+1],d=b[0]-a[0],u=clamp((t-a[0])/d,0,1),av=v(a[1]),bv=v(b[1]);
  const slope=k=>{
   if(k===0||k===keys.length-1)return V(0,0,0);
   const [l,c,h]=keys.slice(k-1,k+2),p=v(c[1]).sub(v(l[1])).divideScalar(c[0]-l[0]),q=v(h[1]).sub(v(c[1])).divideScalar(h[0]-c[0]);
   return V(...["x","y","z"].map(axis=>p[axis]*q[axis]>0?2*p[axis]*q[axis]/(p[axis]+q[axis]):0));
  };
  return av.multiplyScalar(2*u**3-3*u*u+1).addScaledVector(bv,-2*u**3+3*u*u).addScaledVector(slope(i),d*(u**3-2*u*u+u)).addScaledVector(slope(i+1),d*(u**3-u*u));
 }
 const scalar=(keys,t)=>curve(keys.map(([u,value])=>[u,[value,0,0]]),t).x;
 // Match the current infantry sole rings precisely. Toe and heel are
 // on the flat bottom ring; applying the roll about the contact point
 // keeps that point on the ground rather than turning about a fixed ankle.
 const toe=V(0,-.075,.184),heel=V(0,-.075,-.080);
 function footGoal(guard,travel,lift,roll,swing=false,yaw=0){
  // Airborne feet rotate around the ankle; planted feet rotate around the
  // actual contact. The lift envelope prevents premature floor contact.
  const pivot=swing?V(0,0,0):roll>=0?toe:heel,orientation=guard.q.clone().multiply(Q().setFromAxisAngle(V(1,0,0),roll));
  if(yaw)orientation.premultiply(Q().setFromAxisAngle(V(0,1,0),yaw));
  const ankle=guard.p.clone().add(V(0,lift,travel)).add(pivot.clone().applyQuaternion(guard.q)).sub(pivot.clone().applyQuaternion(orientation));
  return {ankle,orientation,yaw};
 }
 function poseLeg(side,guard,goal){
  const upper=B["thigh"+side],lower=B["knee"+side],foot=B["foot"+side],origin=upper.getWorldPosition(V()),axis=goal.ankle.clone().sub(origin),d=axis.length();
  const a=S.lengths.thigh,b=S.lengths.shin;
  if(d>=a+b-.001||d<Math.abs(a-b)+.001)throw Error("Leg outside reach "+side+" "+d);
  axis.normalize();
  const guide=guard.kneePole.clone();if(goal.yaw)guide.applyAxisAngle(V(0,1,0),goal.yaw);
  const bend=guide.addScaledVector(axis,-guide.dot(axis)).normalize();
  const along=(a*a-b*b+d*d)/(2*d),knee=origin.clone().addScaledVector(axis,along).addScaledVector(bend,Math.sqrt(a*a-along*along));
  const normal=axis.clone().cross(bend).normalize(),ori=delta=>{const y=delta.normalize().negate();return Q().setFromRotationMatrix(new T.Matrix4().makeBasis(normal,y,normal.clone().cross(y).normalize()))};
  const u=ori(knee.clone().sub(origin)),f=ori(goal.ankle.clone().sub(knee));
  upper.quaternion.copy(B.pelvis.getWorldQuaternion(Q()).invert().multiply(u));lower.quaternion.copy(u.clone().invert().multiply(f));foot.quaternion.copy(f.clone().invert().multiply(goal.orientation));
 }
 return {curve,scalar,footGoal,poseLeg,toe,heel};
};
