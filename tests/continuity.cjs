'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const R=require('../field-registration.js');
const g=require('../assets/field-anchors.json').groups[0];
const c=R.intrinsics(393,668,706,1201);
const y=g.anchors.reduce((n,a)=>n+a.position[1],0)/2;
const rad=Math.PI/180;
const near=(a,b,t=1e-7)=>a.length===b.length&&a.every((v,i)=>Math.abs(v-b[i])<t);
function basis(h,p,r=0){h*=rad;p*=rad;r*=rad;const F=[Math.sin(h)*Math.cos(p),-Math.sin(p),-Math.cos(h)*Math.cos(p)],X=[Math.cos(h),0,Math.sin(h)],U=[Math.sin(h)*Math.sin(p),Math.cos(p),-Math.cos(h)*Math.sin(p)];return [F,X.map((v,i)=>v*Math.cos(r)+U[i]*Math.sin(r)),U.map((v,i)=>v*Math.cos(r)-X[i]*Math.sin(r))]}
function sample(b,t){const [f,x,u]=b;return {kind:'orientation',r:[x[0],-u[0],f[0],-x[2],u[2],-f[2],x[1],-u[1],f[1]],epoch:'north',screen:0,t,absolute:true}}
const eye=[-2.8,y+1.7,207],real=basis(0,18),raw=basis(12,18),s=sample(raw,1000),gps={x:eye[0],z:eye[2],acc:4};
const marks=g.anchors.map(a=>R.project(a.position,eye,real,c));
const p=R.solvePair(g,marks,raw,c).find(p=>near(p.eye,eye));
assert.ok(p);const pose={...p,groupId:g.id},a=R.anchor(pose,s,1000,gps,y);
assert.ok(R.pixelError(pose,g,c)<1e-6);
for(const [t,h,p,r] of [[1500,0,18,0],[1900,20,20,2],[2400,55,22,7],[2900,75,28,10],[3500,95,22,5],[4200,180,25,-12]]){
 const q=R.predict(a,sample(basis(h+12,p,r),t),t,{...gps,x:gps.x+.7,z:gps.z-.8},y);assert.ok(q);assert.ok(near(q.eye,eye));assert.ok(q.basis.every((v,i)=>near(v,basis(h,p,r)[i])));
}
assert.equal(R.acceptUpdate({...pose,kind:'single',yaw:pose.yaw+.2},pose),false);
assert.equal(R.acceptUpdate({...pose,kind:'single',eye:[eye[0]+3,eye[1],eye[2]]},pose),false);
assert.ok(R.acceptUpdate({...pose,kind:'single',eye:[eye[0]+.25,eye[1],eye[2]]},pose));
assert.ok(R.predict(a,sample(raw,6000),6000,{...gps,z:gps.z-10},y).eye[2]<eye[2]-7);
// Exercise the active RoutePose integration, including the original sloping
// road mesh. The earlier drawField integration was removed from corridor.js.
const geometry=require('../assets/route-geometry.json'),anchors=require('../assets/field-anchors.json');
const P=new Function('FieldRegistration',fs.readFileSync(path.join(__dirname,'../route-pose.js'),'utf8')+';return RoutePose;')(R);
function observations(eye,b){
 const middle=g.anchors[0].position.map((v,i)=>(v+g.anchors[1].position[i])/2);
 const p=R.project(middle,eye,b,c),q=R.project(middle.map((v,i)=>v+g.roadDirection[i]),eye,b,c);
 const a=(q[0]-p[0])*c.width/((q[1]-p[1])*c.height),whiteLine={a,b:p[0]*c.width-a*p[1]*c.height,width:c.width,height:c.height,kind:'white',quality:1,coverage:1,span:1};
 const ringCandidates=g.anchors.map(a=>{const center=R.project(a.position,eye,b,c);return {center,confidence:.98,observed:true,whiteSide:Math.sign(center[0]*c.width-whiteLine.a*center[1]*c.height-whiteLine.b)}});
 return {whiteLine,ringCandidates};
}
let worstPixelShift=0;
for(const z of [202,207,215]){
 const ground=P.groundAt(geometry.zones[5],-2.8,z,y),cameraEye=[-2.8,ground+1.7,z],tracker=P.create(geometry,anchors);
 const args={zone:'5',station:216,gps:{x:cameraEye[0],z,acc:4},raw,sample:s,camera:c,groundY:ground,roadDirection:g.roadDirection};
 const hit=observations(cameraEye,real),first=tracker.update({...args,hit,now:1000});
 assert.equal(first.label,'雙藍漆外角對位');assert.ok(near(first.eye,cameraEye));assert.ok(Math.abs(first.height-1.7)<1e-8);
 const next=tracker.update({...args,hit:null,now:1016});
 assert.ok(near(next.eye,cameraEye),'the first marker-free frame must preserve the paired camera elevation');
 for(const anchor of g.anchors){
  const before=R.project(anchor.position,first.eye,first.basis,c),after=R.project(anchor.position,next.eye,next.basis,c);
  const shift=Math.hypot((after[0]-before[0])*c.width,(after[1]-before[1])*c.height);worstPixelShift=Math.max(worstPixelShift,shift);
  assert.ok(shift<1e-6,`exact original mesh anchor moved ${shift} px immediately after pairing`);
 }
 for(const [t,h,p,r] of [[1500,0,18,0],[1900,20,20,2],[2400,55,22,7],[2900,75,28,10],[3500,95,22,5],[4200,180,25,-12]]){
  const q=tracker.update({...args,raw:basis(h+12,p,r),sample:sample(basis(h+12,p,r),t),now:t,hit:null});
  assert.ok(near(q.eye,cameraEye));assert.ok(q.basis.every((v,i)=>near(v,basis(h,p,r)[i])));
  assert.match(q.label,/沿線連續追蹤/);
 }
 const paused=tracker.update({...args,now:4500,hit:null,fresh:false});assert.ok(near(paused.eye,cameraEye));assert.match(paused.label,/姿態暫停/);
 const reacquired=tracker.update({...args,now:5000,hit});assert.equal(reacquired.label,'雙藍漆外角對位');assert.ok(near(reacquired.eye,cameraEye));
 const resetEpoch=tracker.update({...args,now:5100,hit:null,sample:{...s,epoch:'new-reference'}});
 assert.ok(near(resetEpoch.eye,cameraEye),'recalibrating heading retains camera height above the local road');
 const fallback=P.create(geometry,anchors).update({...args,now:1000,hit:null});assert.match(fallback.label,/GPS＋姿態估計/);assert.ok(fallback.eye.every(Number.isFinite));
}
console.log(`PASS: original vertices, helper and active RoutePose continuity, six marker-loss turns, GPS jitter and walking, single-point gating, sensor interruption, initial GPS fallback; worst paired-to-next-frame mesh anchor shift ${worstPixelShift.toExponential(2)} px`);
