'use strict';
// Unnamed blue rings constrain a road-aligned curb's cross-track position.
// They do not identify a step corner or the along-road endpoint of a segment.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const R=require('../field-registration.js'),actual=require('../assets/route-geometry.json');
const source=process.env.ROUTE_POSE_SOURCE||path.join(__dirname,'../route-pose.js');
const P=new Function('FieldRegistration',fs.readFileSync(source,'utf8')+';return RoutePose;')(R);
const camera=R.intrinsics(393,668,706,1201),pitch=20*Math.PI/180;
const raw=[[0,-Math.sin(pitch),-Math.cos(pitch)],[1,0,0],[0,Math.cos(pitch),-Math.sin(pitch)]],road=[0,0,-1];
const curb=[[0,0,0],[0,0,10]],ground=[[-20,0,-10],[20,0,-10],[20,0,20],[-20,0,-10],[20,0,20],[-20,0,20]],g={edges:[curb],ground};
function hit(point,eye){return {ringCandidates:[{center:R.project(point,eye,raw,camera),confidence:.98,observed:true}]};}
const trueEye=[-1,1.7,6],observation=hit([0,0,2],trueEye);
let checks=0;
function test(name,fn){fn();checks++;console.log('PASS:',name);}
function close(a,b,e=1e-8){assert.ok(Math.abs(a-b)<=e,`${a} differs from ${b}`);}
test('exact curb observation requires no correction',()=>{
 const fit=P.blueFit(g,observation,trueEye,raw,camera,12,road);assert.ok(fit);close(fit.dx,0);close(fit.dz,0);
});
test('lateral GPS error changes only cross-track position, in either route direction',()=>{
 for(const dir of [road,[0,0,1]]){const fit=P.blueFit(g,observation,[-2,1.7,6],raw,camera,12,dir);assert.ok(fit);close(fit.dx,1);close(fit.dz,0);}
});
test('a generic ring cannot identify a perpendicular curb step',()=>{
 const step={...g,edges:[[[-3,0,2],[3,0,2]]]};
 assert.equal(P.blueFit(step,observation,[-2,1.7,7],raw,camera,12,road),null);
});
test('a ring beyond a longitudinal segment cannot pull the camera to its endpoint',()=>{
 const beyond=hit([0,0,-1],trueEye);
 assert.equal(P.blueFit(g,beyond,[-2,1.7,6],raw,camera,12,road),null);
});
const actualZone=actual.zones['5'],fieldEye=[-3.5,3.83,179],mark=actualZone.edges[38][0].map((x,i)=>(x+actualZone.edges[38][1][i])/2),fieldHit=hit(mark,fieldEye);
test('actual B196 geometry: modest GPS error cannot pull a longitudinal mark onto the step endpoint',()=>{
 // V46 chose [-4.32041,2.14982,169.07991] and requested a -2.267 m
 // along-road correction from only -2.75 m lateral / -0.25 m range error.
 const fit=P.blueFit(actualZone,fieldHit,[-6.25,3.83,178.75],raw,camera,12,road);
 assert.ok(fit);assert.ok(fit.point[0]>-2&&fit.point[2]>170&&fit.point[2]<174,JSON.stringify(fit));
 assert.ok(fit.dx>2.7&&Math.abs(fit.dz)<.15,JSON.stringify(fit));
 const [a,b]=actualZone.edges[38];close(fit.dx*(b[0]-a[0])+fit.dz*(b[2]-a[2]),0,1e-9);
});
test('actual B196 longitudinal and step edges: uncertain range cannot become step identity',()=>{
 const local={...actualZone,edges:[actualZone.edges[38],actualZone.edges[39]]};
 // Both segments are real original-mesh edges. A four-metre GPS range
 // error previously chose the transverse step and requested +1.555 m.
 assert.equal(P.blueFit(local,fieldHit,[-3.5,3.83,175],raw,camera,12,road),null);
});
test('fresh generic observation refines once; same-frame and followed observations do not repeat it',()=>{
 const tracker=P.create({zones:{5:g}},{groups:[]}),base={zone:'5',station:196,gps:{x:-2,z:6,acc:12,speed:0},raw,sample:{epoch:'test',absolute:true},camera,groundY:0,roadDirection:road,fresh:true};
 const first=tracker.update({...base,now:1000,hit:observation});assert.equal(first.registered,true);close(first.eye[0],-1.15);close(first.eye[2],6);
 for(const marker of [{sameFrame:true},{following:true}]){
  const next=tracker.update({...base,now:1200,hit:{...observation,...marker}});assert.deepEqual(next.eye,first.eye);
 }
});
test('route update passes road direction to the generic mark constraint',()=>{
 const step={...g,edges:[[[-3,0,2],[3,0,2]]]},tracker=P.create({zones:{5:step}},{groups:[]});
 const result=tracker.update({zone:'5',station:196,gps:{x:-2,z:7,acc:12,speed:0},raw,sample:{epoch:'test',absolute:true},camera,now:1000,hit:observation,groundY:0,roadDirection:road});
 assert.equal(result.registered,false);assert.deepEqual(result.eye,[-2,1.7,7]);
});
console.log(`PASS: ${checks} generic blue-ring direction, endpoint and frame-continuity checks`);
