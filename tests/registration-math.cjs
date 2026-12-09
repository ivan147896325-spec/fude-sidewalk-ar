'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const registration=require('../field-registration.js');
const group=require('../assets/field-anchors.json').groups[0];
const rad=Math.PI/180;
const ground=group.anchors.reduce((n,a)=>n+a.position[1],0)/2;
const camera=registration.intrinsics(706,1202,1080,1920);
function near(actual,expected,tolerance=1e-8){
 assert.equal(actual.length,expected.length);
 for(let i=0;i<actual.length;i++)assert.ok(Math.abs(actual[i]-expected[i])<tolerance,`${i}: ${actual[i]} != ${expected[i]}`);
}
const dot=(a,b)=>a.reduce((n,x,i)=>n+x*b[i],0);
function basis(heading,pitch,roll=0){
 const h=heading*rad,p=pitch*rad,r=roll*rad;
 const F=[Math.sin(h)*Math.cos(p),-Math.sin(p),-Math.cos(h)*Math.cos(p)];
 const X=[Math.cos(h),0,Math.sin(h)],U=[Math.sin(h)*Math.sin(p),Math.cos(p),-Math.cos(h)*Math.sin(p)];
 return [F,X.map((v,i)=>Math.cos(r)*v+Math.sin(r)*U[i]),U.map((v,i)=>Math.cos(r)*v-Math.sin(r)*X[i])];
}
function pixels(point,eye,b,c=camera){
 const v=point.map((x,i)=>x-eye[i]);const z=dot(v,b[0]);assert.ok(z>.1);
 return [(c.width/2+c.f*dot(v,b[1])/z)/c.width,(c.height/2-c.f*dot(v,b[2])/z)/c.height];
}
function lineFromWorld(point,direction,eye,b,c=camera){
 const p=pixels(point.map((x,i)=>x-direction[i]),eye,b,c),q=pixels(point.map((x,i)=>x+direction[i]),eye,b,c);
 const scale=400/Math.max(c.width,c.height),width=c.width*scale,height=c.height*scale;
 const a=(q[0]-p[0])*width/((q[1]-p[1])*height),bb=p[0]*width-a*p[1]*height;
 return {a,b:bb,width,height,kind:'white',quality:1,coverage:1,span:1};
}
function scene({eye=[-2.8,ground+1.7,207],heading=0,pitch=18,roll=0,yaw=12}={}){
 const real=basis(heading,pitch,roll),raw=basis(heading+yaw,pitch,roll),points=group.anchors.map(a=>pixels(a.position,eye,real));
 const middle=group.anchors[0].position.map((x,i)=>(x+group.anchors[1].position[i])/2);
 const whiteLine=lineFromWorld(middle,group.roadDirection,eye,real);
 const ringCandidates=points.map(p=>({center:p,confidence:.95,observed:true,whiteSide:Math.sign(p[0]*whiteLine.width-whiteLine.a*p[1]*whiteLine.height-whiteLine.b)}));
 return {eye,real,raw,points,yaw:yaw*rad,height:eye[1]-ground,hit:{ringCandidates,whiteLine}};
}
function call(s,extra={}){
 return registration.solve({group,hit:s.hit,basis:s.raw,camera,gps:{x:s.eye[0],z:s.eye[2],acc:3},absolute:true,...extra});
}

for(const [name,parameters] of [
 ['north-facing',{eye:[-2.8,ground+1.65,207],heading:0,pitch:18,yaw:12}],
 ['crossroad-facing',{eye:[-10,ground+1.82,202.5],heading:65,pitch:12,yaw:-18}],
 ['rolled camera',{eye:[-2.8,ground+1.92,207],heading:0,pitch:22,roll:27,yaw:8}],
 ['oblique camera',{eye:[1.5,ground+1.31,207],heading:332,pitch:14,roll:-13,yaw:21}]
])test(`pair recovers yaw, translation and height: ${name}`,()=>{
 const s=scene(parameters),poses=registration.solvePair(group,s.points,s.raw,camera);
 assert.ok(poses.length);
 const p=poses.sort((a,b)=>Math.abs(a.height-s.height)-Math.abs(b.height-s.height))[0];
 near(p.eye,s.eye);assert.ok(Math.abs(p.yaw-s.yaw)<1e-9);assert.ok(Math.abs(p.height-s.height)<1e-9);
 for(let i=0;i<3;i++)near(p.basis[i],s.real[i]);
 assert.ok(registration.pixelError(p,group,camera)<1e-8);
});

test('line yaw agrees with true road projection under roll and nonzero yaw',()=>{
 const s=scene({roll:21,yaw:-17});
 const yaw=registration.lineYaw(s.raw,group.roadDirection,s.hit.whiteLine,camera,0);
 assert.ok(Math.abs(yaw-s.yaw)<1e-9);
});

test('line yaw handles a world direction whose vanishing point is at infinity',()=>{
 const eye=[-2.8,ground+1.7,207],real=basis(0,17,22),raw=basis(14,17,22),direction=[1,0,0];
 assert.ok(Math.abs(dot(direction,real[0]))<1e-12);
 const line=lineFromWorld([-2.8,ground,199],direction,eye,real);
 const yaw=registration.lineYaw(raw,direction,line,camera,0);
 assert.ok(Math.abs(yaw-14*rad)<1e-9);
});

test('absolute heading prior rejects the swapped 180-degree pair assignment',()=>{
 const s=scene(),swapped=registration.solvePair(group,s.points.slice().reverse(),s.raw,camera);
 assert.ok(swapped.length);assert.ok(swapped.every(p=>Math.abs(p.yaw)>Math.PI/3));
 // Detection order cannot change the named correspondence selected by solve.
 s.hit.ringCandidates.reverse();const p=call(s);assert.ok(p);assert.equal(p.kind,'pair');
 near(p.eye,s.eye);near(p.points[0],s.points[0]);near(p.points[1],s.points[1]);
});

test('one observed outside-white mark fits its fixed vertex and keeps calibrated camera height',()=>{
 const s=scene({eye:[-2.8,ground+1.92,207],yaw:14});
 s.hit.ringCandidates=[s.hit.ringCandidates[1]];
 const p=call(s,{calibratedHeight:1.92});assert.ok(p);assert.equal(p.kind,'single');
 assert.deepEqual(p.anchors,['white-line-turn']);near(p.eye,s.eye);assert.equal(p.height,1.92);
});

test('one observed lane-side mark fits the roadward corner, not the nearest arbitrary edge',()=>{
 const s=scene({yaw:-9});s.hit.ringCandidates=[s.hit.ringCandidates[0]];
 const p=call(s);assert.ok(p);assert.deepEqual(p.anchors,['roadward-corner']);near(p.eye,s.eye);
});

test('invalid stored heights fall back to the bounded nominal estimate',()=>{
 for(const calibratedHeight of [-1,0,.79,2.51,Infinity,NaN,'1.9']){
  const s=scene();s.hit.ringCandidates=[s.hit.ringCandidates[1]];
  const p=call(s,{calibratedHeight});assert.ok(p);assert.equal(p.height,1.70);near(p.eye,s.eye);
 }
});

test('impossible high camera pair is rejected instead of dropping one of the two observed anchors',()=>{
 const s=scene({eye:[-2.8,ground+3.1,207],pitch:24});
 assert.equal(registration.solvePair(group,s.points,s.raw,camera).length,0);
 assert.equal(call(s),null);
});

test('following-only or unobserved marker data cannot acquire a registration',()=>{
 const s=scene();assert.equal(call(s,{hit:{...s.hit,following:true}}),null);
 assert.equal(call(s,{hit:{...s.hit,ringCandidates:s.hit.ringCandidates.map(p=>({...p,observed:false}))}}),null);
});

test('current pose expires and cannot cross a sensor reference or screen change',()=>{
 const s=scene(),p=call(s);assert.ok(p);
 const [f,x,u]=s.raw,r=[x[0],-u[0],f[0],-x[2],u[2],-f[2],x[1],-u[1],f[1]];
 const sample={kind:'orientation',r,epoch:'north',screen:0,t:1000};
 const reg={...p,at:1000,epoch:'north',screen:0};
 const current=registration.current(reg,sample,1100);assert.ok(current);
 for(let i=0;i<3;i++)near(current.basis[i],s.real[i]);
 assert.equal(registration.current(reg,sample,1451),null);
 assert.equal(registration.current(reg,sample,999),null);
 assert.equal(registration.current(reg,{...sample,epoch:'relative'},1100),null);
 assert.equal(registration.current(reg,{...sample,screen:90},1100),null);
 assert.equal(registration.current(reg,{...sample,r:[]},1100),null);
 assert.equal(registration.current(reg,{...sample,r:Array(9).fill(0)},1100),null);
});

test('cover-cropped intrinsics are identical at rendering and detector scale',()=>{
 for(const [w,h,vw,vh] of [[706,1202,1080,1920],[706,1202,1920,1080],[1202,706,1920,1080]]){
  const c=registration.intrinsics(w,h,vw,vh),scale=400/Math.max(w,h),small=registration.intrinsics(w*scale,h*scale,vw,vh);
  assert.ok(Math.abs(small.f-c.f*scale)<1e-10);
  const b=basis(0,18,7),eye=[-2.8,ground+1.7,207],point=group.anchors[0].position;
  near(registration.project(point,eye,b,c),registration.project(point,eye,b,small));
  const p=pixels(point,eye,b,c);near(registration.project(point,eye,b,c),p);
  const rows=registration.projection(eye,b,c),hom=[...point,1],clip=rows.map(row=>dot(row,hom));
  near([(clip[0]/clip[3]+1)/2,(1-clip[1]/clip[3])/2],p);
 }
});

test('latest pitch and roll update the registered projection without waiting for another visual fit',()=>{
 const s=scene(),p=call(s),newReal=basis(8,31,-14),newRaw=basis(20,31,-14),[f,x,u]=newRaw;
 const sample={kind:'orientation',r:[x[0],-u[0],f[0],-x[2],u[2],-f[2],x[1],-u[1],f[1]],epoch:'north',screen:0,t:1100};
 const current=registration.current({...p,at:1000,epoch:'north',screen:0},sample,1100);
 assert.ok(current);near(current.eye,s.eye);
 for(let i=0;i<3;i++)near(current.basis[i],newReal[i]);
});
