'use strict';
const assert=require('node:assert/strict');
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
const code=require('node:fs').readFileSync(require('node:path').join(__dirname,'../corridor.js'),'utf8');
const fn=code.slice(code.indexOf('function drawField('),code.indexOf('function track(t)'));
const labels=[],draws=[],seq=[{id:'pair',observedAt:1000},{id:'miss',observedAt:1500},{id:'miss',observedAt:2000},{id:'single',observedAt:2500},{id:'miss',observedAt:3000}];let i=0;
const stub={...R,solve:({hit})=>hit?.id==='pair'?pose:hit?.id==='single'?{...pose,kind:'single',anchors:['white-line-turn']}:null};
const factory=new Function('FieldRegistration','detector','gpu','msg','gps','v','group',`let registration=null,registrationEpoch=null,fieldHeight=null,fieldObserved=false,poseBias=null,visualAt=0,visual=null,mode='built';${fn};return {drawField,setMode:m=>mode=m};`);
const ui=factory(stub,{clear(){},read(){return seq[i++]}},{draw(...args){draws.push(args)},clear(){draws.push('clear')}},s=>labels.push(s),gps,{},g);
for(const t of [1000,1500,2000,2500,3000])ui.drawField(g,sample(raw,t),c,t,216,eye,real,y,true);
assert.ok(draws.length===5&&draws.every(x=>x!=='clear'));
assert.ok(labels[0].includes('雙藍漆')&&labels[1].includes('保留對位')&&labels[2].includes('保留對位')&&labels[3].includes('單點估計')&&labels[4].includes('保留對位'));
ui.drawField(g,sample(raw,3000),c,3200,216,eye,real,y,false);
assert.ok(draws.at(-1)!=='clear'&&labels.at(-1).includes('姿態暫停'));
ui.setMode('existing');ui.drawField(g,sample(raw,3300),c,3300,216,eye,real,y,false);
assert.equal(draws.at(-1),'clear');
const none=factory({...R,solve:()=>null},{clear(){},read(){return null}},{draw(){draws.push('fallback')},clear(){draws.push('clear')}},s=>labels.push(s),gps,{},g);
none.drawField(g,sample(raw,1000),c,1000,216,eye,real,y,true);
assert.ok(draws.at(-1)==='fallback'&&labels.at(-1).includes('GPS＋姿態估計'));
console.log('PASS: original vertices, pose continuity, six marker-loss turns, GPS jitter and walking, single-point gating, video-state replay, sensor interruption, existing mode and initial GPS fallback');
