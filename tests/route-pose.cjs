'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const R=require('../field-registration.js'),geo=require('../assets/route-geometry.json'),anchors=require('../assets/field-anchors.json');
const P=new Function('FieldRegistration',fs.readFileSync(path.join(__dirname,'../route-pose.js'),'utf8')+';return RoutePose;')(R);
const camera=R.intrinsics(393,668,706,1201),r=Math.PI/180;
function B(h,p){h*=r;p*=r;return [[Math.sin(h)*Math.cos(p),-Math.sin(p),-Math.cos(h)*Math.cos(p)],[Math.cos(h),0,Math.sin(h)],[Math.sin(h)*Math.sin(p),Math.cos(p),-Math.cos(h)*Math.sin(p)]]}
const t=P.create(geo,anchors);let now=1000;
for(const [z,k] of [['5',216],['5',214],['5',208],['5',207],['5',201],['5',189],['5',137],['4',134],['4',131],['4',124],['4',115]]){const rows=z==='5'?require('../assets/w5-stations.json'):require('../assets/corridor-meta.json').stations,p=rows.reduce((a,b)=>Math.abs(b[0]-k)<Math.abs(a[0]-k)?b:a),q=t.update({zone:z,station:k,gps:{x:p[1]-1,z:p[3],acc:3,speed:1},raw:B(0,20),sample:{epoch:'north',absolute:true},camera,now:now+=1000,groundY:p[2],roadDirection:[0,0,-1]});assert.ok(q&&q.eye.every(Number.isFinite));}
for(const z of ['4','5']){const g=geo.zones[z],s=g.edges.filter(([a,b])=>Math.abs(a[2]-b[2])>.25).sort((e,f)=>Math.abs((e[0][2]+e[1][2])/2-(z==='4'?117:211))-Math.abs((f[0][2]+f[1][2])/2-(z==='4'?117:211)))[0],p=s[0].map((x,i)=>(x+s[1][i])/2),eye=[p[0]-1.1,p[1]+1.7,p[2]+3.5],b=B(0,22),uv=R.project(p,eye,b,camera),fit=P.blueFit(g,{ringCandidates:[{center:uv,confidence:.98,observed:true}]},[eye[0]-1,eye[1],eye[2]],b,camera,3,[0,0,-1]);assert.ok(fit&&fit.d<2);}
console.log('PASS: both zone geometry, marker-free continuity at recording mileages, actual curb constraints');
