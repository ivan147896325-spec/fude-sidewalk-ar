'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const code = fs.readFileSync(path.join(__dirname, '..', 'auto-curb.js'), 'utf8');
const {detectCurb, transformCurbHit} = new Function(`${code};return {detectCurb,transformCurbHit};`)();
const W=235,H=400;
function image(){const data=new Uint8ClampedArray(W*H*4);for(let i=0;i<W*H;i++){data.set([90,90,90,255],i*4);}return data;}
function paint(data,x,y,color){if(x>=0&&x<W&&y>=0&&y<H)data.set([...color,255],(y*W+x)*4);}
function ring(data,x,y,rx=12,ry=6,weak=false){
 for(let py=Math.floor(y-ry);py<=y+ry;py++)for(let px=Math.floor(x-rx);px<=x+rx;px++){
  const distance=Math.hypot((px-x)/rx,(py-y)/ry);
  if(distance>.55&&distance<1)paint(data,px,py,weak&&px<x?[176,205,216]:[70,145,170]);
 }
}
function stripe(data){for(let y=130;y<370;y++){let cx=160-.25*y;for(let x=Math.round(cx)-3;x<=Math.round(cx)+3;x++)paint(data,x,y,[223,223,219]);}}
let count=0;
function check(name,fn){fn();count++;console.log(`PASS ${name}`);}
const data=image();stripe(data);ring(data,42,220,12,6,true);ring(data,153,270);
const base=detectCurb(data,W,H,304,.32);
check('faded cyan ring plus strong ring are both detected',()=>{
 assert.equal(base.rings.length,2);
 const sides=base.ringCandidates.slice().sort((a,b)=>a.center[0]-b.center[0]).map(c=>c.whiteSide);
 assert.deepEqual(sides,[-1,1]);
 assert.ok(base.ringCandidates.every(c=>c.confidence>.7&&c.observed));
 assert.equal(base.line.kind,'white');assert.ok(base.line.count>150&&base.line.quality>.6);
});
check('solid cyan objects and clipped rings cannot become survey rings',()=>{
 const d=image();stripe(d);
 for(let y=200;y<218;y++)for(let x=20;x<48;x++)paint(d,x,y,[70,145,170]);
 ring(d,234,265,12,6);ring(d,140,290,13,7);
 const h=detectCurb(d,W,H,304,.32);assert.equal(h.rings.length,1);assert.ok(Math.abs(h.rings[0][0]-140/W)<.01);
});
check('image coordinates carry dimensions and quantitative white-line evidence',()=>{
 assert.equal(base.width,W);assert.equal(base.height,H);assert.equal(base.whiteLine.width,W);
 for(const c of base.ringCandidates){assert.ok(Number.isFinite(c.whiteDistancePx));assert.equal(c.whiteSide,Math.sign(c.whiteDistancePx));}
 // No road/house identity is inferred from left/right alone.
 assert.ok(base.ringCandidates.every(c=>!Object.hasOwn(c,'role')));
});
check('homography tracks all rings, candidates, bounds and line consistently',()=>{
 const T=[1,0,.04,0,1,-.02,0,0,1],h=transformCurbHit(base,T);
 for(let i=0;i<base.rings.length;i++){
  assert.ok(Math.abs(h.rings[i][0]-base.rings[i][0]-.04)<1e-12);
  assert.ok(Math.abs(h.rings[i][1]-base.rings[i][1]+.02)<1e-12);
  assert.deepEqual(h.ringCandidates[i].center,h.rings[i]);
  assert.equal(h.ringCandidates[i].observed,false);
  assert.ok(Math.abs(h.ringCandidates[i].bounds[0]-base.ringCandidates[i].bounds[0]-.04)<1e-12);
 }
 assert.ok(Math.abs(h.line.a-base.line.a)<1e-12);
 assert.ok(Math.abs(h.line.b-(base.line.b+.04*W+.02*H*base.line.a))<1e-9);
 assert.ok(Math.abs(h.pts[0][0]-base.pts[0][0]-.04)<1e-12);
});
function mockedDetector(options){
 let current=data,frame=0;
 const document={createElement(){const which=frame++;return {width:0,height:0,getContext(){return {drawImage(){},getImageData(){return {data:which===0?current:image()};}};}};}};
 const GroundTrack={extract(){return {};},match(){return {count:12,T:[1,0,.02,0,1,-.01,0,0,1],inliers:base.rings.flatMap(p=>Array.from({length:6},()=>p.slice()))};}};
 const factory=new Function('document','GroundTrack',`${code};return roadDetector;`)(document,GroundTrack);
 return {detector:factory(options),setData(d){current=d;}};
}
check('a repeated video frame keeps its original observation time',()=>{
 const {detector}=mockedDetector({track:false}),video={videoWidth:W,videoHeight:H,currentTime:1};
 let h=detector.read(video,W,H,null,100);assert.equal(h.observedAt,100);
 h=detector.read(video,W,H,null,300);assert.equal(h.observedAt,100);assert.equal(h.sameFrame,true);
 video.currentTime=1.2;h=detector.read(video,W,H,null,350);assert.equal(h.observedAt,350);
 detector.clear();h=detector.read(video,W,H,null,400);assert.equal(h.observedAt,400);
});
check('legacy tracking expires and never carries untransformed paired marks',()=>{
 const mock=mockedDetector({}),video={videoWidth:W,videoHeight:H,currentTime:1};
 const first=mock.detector.read(video,W,H,null,100);mock.setData(image());video.currentTime=1.2;
 const held=mock.detector.read(video,W,H,null,300);assert.equal(held.following,true);assert.equal(held.observedAt,100);assert.equal(held.trackedAt,300);
 for(let i=0;i<first.rings.length;i++)assert.ok(Math.abs(held.rings[i][0]-first.rings[i][0]-.02)<1e-12);
 video.currentTime=2;const expired=mock.detector.read(video,W,H,null,1000);assert.equal(expired.following,false);assert.equal(expired.rings.length,0);
});
// Optional private field-photo replay. Files stay outside the public repository.
// Pass a directory containing pair.rgba and single.rgba, each RGBA 235 x 400,
// cropped to the actual web viewport before resampling.
const option=process.argv.indexOf('--fixtures');
if(option>=0){
 const directory=process.argv[option+1];
 for(const [name,expected] of [['pair',[[.134,.395,-1],[.8702,.595,1]]],['single',[[.4213,.52625,1]]]]){
  check(`field photo ${name}: correct marker count, centers and stripe sides`,()=>{
   const pixels=fs.readFileSync(path.join(directory,`${name}.rgba`));assert.equal(pixels.length,W*H*4);
   const h=detectCurb(pixels,W,H,304,.32);assert.equal(h.rings.length,expected.length);
   for(const [u,v,side] of expected){const c=h.ringCandidates.find(c=>Math.hypot(c.center[0]-u,c.center[1]-v)<.02);assert.ok(c,`${name}: expected marker ${u},${v}`);assert.equal(c.whiteSide,side);}
   assert.ok(h.whiteLine.quality>.5);
  });
 }
}
console.log(`${count} detector regression checks passed.`);
