'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const R=require('../field-registration.js');
const P=new Function('FieldRegistration',fs.readFileSync(path.join(__dirname,'../route-pose.js'),'utf8')+';return RoutePose;')(R);
const plane={ground:[[-20,0,-100],[20,0,-100],[-20,0,100],[20,0,-100],[20,0,100],[-20,0,100]],edges:[[[0,0,-100],[0,0,100]]]};
const geo={zones:{4:plane,5:plane}},camera=R.intrinsics(393,668,706,1201),pitch=20*Math.PI/180;
const raw=[[0,-Math.sin(pitch),-Math.cos(pitch)],[1,0,0],[0,Math.cos(pitch),-Math.sin(pitch)]];
function whiteLine(eye){
 const a=R.project([0,0,eye[2]-4],eye,raw,camera),b=R.project([0,0,eye[2]-15],eye,raw,camera);
 const m=(b[0]-a[0])*camera.width/((b[1]-a[1])*camera.height);
 return {kind:'white',a:m,b:a[0]*camera.width-m*a[1]*camera.height,width:camera.width,height:camera.height,quality:1,coverage:1,span:.6};
}
function hitAt(eye,kind='line'){
 return {...(kind.includes('line')?{whiteLine:whiteLine(eye)}:{}),...(kind.includes('blue')?{ringCandidates:[{center:R.project([0,0,eye[2]-6],eye,raw,camera),confidence:.98,observed:true}]}:{})};
}
function update(tracker,eye,options={}){
 const {gps={x:eye[0],z:eye[2],acc:3,speed:null},hit=hitAt(eye),zone='4',now=1000}=options;
 return tracker.update({zone,station:50,gps,hit,raw,sample:{epoch:'north',absolute:true},camera,now,groundY:0,roadDirection:[0,0,-1]});
}
function close(actual,expected,tolerance=1e-8){assert.ok(Math.abs(actual-expected)<tolerance,`${actual} != ${expected}`)}

for(const kind of ['line','blue','line+blue'])test(`slow walking with null GPS speed accumulates through continuous ${kind} observations`,()=>{
 const t=P.create(geo,null);let q;
 for(let i=0;i<=20;i++){const eye=[2,1.7,20-i*.4];q=update(t,eye,{hit:hitAt(eye,kind),now:1000+i*1000});}
 // A 3 m accuracy reading allows a 1.65 m uncertainty deadband, but must not
 // discard all twenty small steps and leave the rendered camera 8 m behind.
 assert.ok(q.eye[2]>=12-1e-8&&q.eye[2]<=12+1.65,`8 m walk ended at z=${q.eye[2]} instead of within the deadband of z=12`);
 close(q.eye[0],2);close(q.eye[1],1.7);
});

test('stationary GPS jitter does not accumulate through repeated line observations',()=>{
 const t=P.create(geo,null),eye=[2,1.7,20];update(t,eye);
 for(let i=1;i<=80;i++){
  const q=update(t,eye,{gps:{x:2+Math.cos(i)*.6,z:20+Math.sin(i)*.6,acc:3,speed:null},now:1000+i*1000});
  close(q.eye[0],2);close(q.eye[2],20);
 }
});

test('repeated frames and line loss never consume the same GPS displacement twice',()=>{
 const t=P.create(geo,null);update(t,[2,1.7,20]);
 const eye=[2,1.7,18],predicted=update(t,eye,{hit:null,now:2000});
 assert.ok(predicted.eye[2]<20&&predicted.eye[2]>18);
 for(let i=0;i<12;i++){
  const q=update(t,eye,{hit:i%2?{...hitAt(eye),sameFrame:true}:null,now:2010+i*16});close(q.eye[2],predicted.eye[2]);
 }
 const reacquired=update(t,eye,{now:2300});close(reacquired.eye[2],predicted.eye[2]);
 for(let i=0;i<12;i++)close(update(t,eye,{now:2400+i*120}).eye[2],predicted.eye[2]);
 const moved=update(t,[2,1.7,12],{hit:null,now:5000});close(moved.eye[2],12);
 close(update(t,[2,1.7,12],{now:5120}).eye[2],12);
});

test('a full paired registration consumes the current GPS reference and retains its translation correction',()=>{
 const group={id:'test-pair',zone:'4',stationRange:[0,100],roadDirection:[0,0,-1],anchors:[
  {id:'roadward-corner',position:[-1,0,0],imageRole:'lane-side'},
  {id:'white-line-turn',position:[1,0,0],imageRole:'outside-white'}
 ]};
 const t=P.create(geo,{groups:[group]});
 for(let i=0;i<=6;i++)update(t,[0,1.7,7-i*.2],{gps:{x:3,z:7-i*.2,acc:3,speed:null},now:1000+i*1000});
 const eye=[0,1.9,5.8],white=whiteLine(eye),ringCandidates=group.anchors.map(a=>{
  const center=R.project(a.position,eye,raw,camera);
  return {center,confidence:.98,observed:true,whiteSide:Math.sign(center[0]*white.width-white.a*center[1]*white.height-white.b)};
 });
 const paired=update(t,eye,{gps:{x:3,z:5.8,acc:3,speed:null},hit:{whiteLine:white,ringCandidates},now:8000});
 assert.equal(paired.label,'雙藍漆外角對位');paired.eye.forEach((v,i)=>close(v,eye[i]));
 // The pre-pair 1.2 m residual must be discarded: the pair measured full pose.
 const next=update(t,eye,{gps:{x:3,z:5,acc:3,speed:null},hit:null,now:9000});
 next.eye.forEach((v,i)=>close(v,eye[i]));
});

test('crossing work zones preserves the same continuous camera displacement',()=>{
 const reference=P.create(geo,null),crossing=P.create(geo,null);let a,b;
 for(let i=0;i<=20;i++){
  const eye=[2,1.7,20-i*.4];a=update(reference,eye,{now:1000+i*1000});b=update(crossing,eye,{zone:i<10?'4':'5',now:1000+i*1000});
  a.eye.forEach((v,j)=>close(v,b.eye[j]));
 }
 assert.ok(b.eye[2]<=13.65);
});

test('a valid walking speed consumes each GPS movement immediately',()=>{
 const t=P.create(geo,null);
 for(let i=0;i<=20;i++){
  const eye=[2,1.7,20-i*.4],q=update(t,eye,{gps:{x:2,z:eye[2],acc:3,speed:1},now:1000+i*1000});close(q.eye[2],eye[2]);
 }
});
