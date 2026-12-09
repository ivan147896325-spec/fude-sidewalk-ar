'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

function setup(){
 let clock=1000;
 const handlers=new Map(),window={screen:{orientation:{angle:0}},DeviceOrientationEvent:{},DeviceMotionEvent:{},
  addEventListener(type,fn){handlers.set(type,fn)},removeEventListener(type){handlers.delete(type)}};
 const context=vm.createContext({window,performance:{now:()=>clock},setTimeout:()=>1,clearTimeout:()=>{}});
 const pin=vm.runInContext(fs.readFileSync(path.join(__dirname,'../field-lock.js'),'utf8')+'\nFieldPin;',context);
 return {pin,window,setTime:t=>{clock=t},emit:(type,event)=>handlers.get(type)?.({type,...event})};
}
function near(actual,expected,tolerance=1e-10){
 assert.equal(actual.length,expected.length);
 for(let i=0;i<actual.length;i++)assert.ok(Math.abs(actual[i]-expected[i])<tolerance,`${i}: ${actual[i]} != ${expected[i]}`);
}
// Convert the public sensor ENU columns exactly as the live road renderer does.
function forward(r){return [r[2],r[8],-r[5]]}
function right(r){return [r[0],r[6],-r[3]]}
function up(r){return [-r[1],-r[7],r[4]]}
const dot=(a,b)=>a.reduce((n,x,i)=>n+x*b[i],0);

test('rear camera at 30 degrees down faces the four expected compass directions',()=>{
 const {pin}=setup(),down=Math.PI/6;
 for(const heading of [0,90,180,270]){
  const a=(360-heading)%360,r=pin.attitude(a,60,0,0),h=heading*Math.PI/180;
  near(forward(r),[Math.sin(h)*Math.cos(down),-Math.sin(down),-Math.cos(h)*Math.cos(down)]);
  near(right(r),[Math.cos(h),0,Math.sin(h)]);
  near(up(r),[Math.sin(h)*Math.sin(down),Math.cos(down),-Math.cos(h)*Math.sin(down)]);
 }
});

test('screen rotation changes image axes and preserves rear camera direction',()=>{
 const {pin}=setup(),portrait=pin.attitude(42,67,-19,0);
 for(const angle of [90,180,270,-90]){
  const r=pin.attitude(42,67,-19,angle);
  near(forward(r),forward(portrait));
  const f=forward(r),x=right(r),u=up(r);
  for(const v of [f,x,u])assert.ok(Math.abs(dot(v,v)-1)<1e-10);
  for(const [a,b] of [[f,x],[f,u],[x,u]])assert.ok(Math.abs(dot(a,b))<1e-10);
 }
 near(right(pin.attitude(42,67,-19,180)),right(portrait).map(x=>-x));
 near(up(pin.attitude(42,67,-19,180)),up(portrait).map(x=>-x));
});

test('iOS portrait compass reference is applied before landscape image rotation',async()=>{
 for(const angle of [0,90,180,-90]){
  const h=setup(),sensor=h.pin.sensor();h.window.screen.orientation.angle=angle;await sensor.enable();
  h.emit('deviceorientation',{alpha:123,beta:65,gamma:10,webkitCompassHeading:90,webkitCompassAccuracy:8});
  const sample=sensor.sample(1000);
  assert.equal(sample.absolute,true);assert.equal(sample.headingAccuracy,8);
  // The physical device's top faces east regardless of how the UI is rotated.
  near(sample.r,h.pin.attitude(270,65,10,angle));sensor.off();
 }
});

test('WebKit unavailable heading (0 degrees, accuracy -1) never becomes absolute north',async()=>{
 const h=setup(),sensor=h.pin.sensor();await sensor.enable();
 h.emit('deviceorientation',{alpha:123,beta:60,gamma:2,webkitCompassHeading:0,webkitCompassAccuracy:-1});
 const sample=sensor.sample(1000);assert.equal(sample.absolute,false);
 near(sample.r,h.pin.attitude(123,60,2,0));sensor.off();
});

test('a newly invalid iOS compass clears its prior absolute sample immediately',async()=>{
 const h=setup(),sensor=h.pin.sensor();await sensor.enable();
 h.emit('deviceorientation',{alpha:123,beta:60,gamma:0,webkitCompassHeading:90,webkitCompassAccuracy:8});
 h.setTime(1016);h.emit('deviceorientation',{alpha:124,beta:61,gamma:0,webkitCompassHeading:0,webkitCompassAccuracy:-1});
 const sample=sensor.sample(1016);assert.equal(sample.absolute,false);assert.equal(sample.t,1016);sensor.off();
});

test('interleaved relative events cannot overwrite a fresh absolute camera orientation',async()=>{
 const h=setup(),sensor=h.pin.sensor();await sensor.enable();
 h.emit('deviceorientationabsolute',{alpha:270,beta:60,gamma:0,absolute:true});
 h.setTime(1016);h.emit('deviceorientation',{alpha:12,beta:60,gamma:0,absolute:false});
 const sample=sensor.sample(1016);assert.equal(sample.absolute,true);assert.equal(sample.t,1000);
 near(sample.r,h.pin.attitude(270,60,0,0));
 h.setTime(1240);h.emit('deviceorientation',{alpha:13,beta:60,gamma:0,absolute:false});
 assert.equal(sensor.sample(1240).absolute,false);sensor.off();
});

test('sensor samples are available immediately, expire, and reset after screen rotation or stop',async()=>{
 const h=setup(),sensor=h.pin.sensor();await sensor.enable();
 h.emit('deviceorientation',{alpha:0,beta:60,gamma:0,absolute:true});
 assert.equal(sensor.sample(999),null);assert.equal(sensor.sample(1000).t,1000);
 assert.equal(sensor.sample(1229).t,1000);assert.equal(sensor.sample(1230),null);
 h.window.screen.orientation.angle=90;assert.equal(sensor.sample(1000),null);
 h.window.screen.orientation.angle=0;sensor.off();assert.equal(sensor.sample(1000),null);
});

test('unavailable orientation angles do not turn into a default horizontal pose',async()=>{
 const h=setup(),sensor=h.pin.sensor();await sensor.enable();
 h.emit('deviceorientation',{alpha:null,beta:null,gamma:null,absolute:true});
 assert.equal(sensor.sample(1000),null);sensor.off();
});

test('raw gyro integration is marked relative rate data, not an absolute camera pose',async()=>{
 const h=setup(),sensor=h.pin.sensor();await sensor.enable();
 h.emit('devicemotion',{rotationRate:{alpha:10,beta:2,gamma:4}});
 const sample=sensor.sample(1000);assert.equal(sample.kind,'rate');assert.notEqual(sample.absolute,true);sensor.off();
});

test('legacy image rotation rejects orientation sources with different reference frames',async()=>{
 const h=setup(),sensor=h.pin.sensor();await sensor.enable();
 h.emit('deviceorientation',{alpha:0,beta:60,gamma:0,absolute:false});const ref=sensor.sample(1000);
 h.setTime(1016);h.emit('deviceorientationabsolute',{alpha:0,beta:60,gamma:0,absolute:true});const now=sensor.sample(1016);
 assert.equal(h.pin.rotation(ref,now,[1,0,0,0,1,0,0,0,1],1016),null);sensor.off();
});
