'use strict';
function createRouteMatch(index,buf){
 const F=index.frames,by=Array.from({length:12},()=>new Map()),dv=new DataView(buf),G=GroundTrack;
 for(let i=0;i<F.length;i++){const f=F[i];f.refs=[];for(let j=0;j<f.n;j++){const k=(f.offset+j)*28,p={x:dv.getUint16(k,true),y:dv.getUint16(k+2,true),desc:new Int32Array(6)};for(let w=0;w<6;w++)p.desc[w]=dv.getInt32(k+4+w*4,true);f.refs.push(p);for(let t=0;t<12;t++){const h=p.desc[t%6]>>>(t<6?1:17)&4095,b=by[t].get(h)||[];b.push([i,p]);by[t].set(h,b)}}}
 const pop=x=>{x-=x>>>1&0x55555555;x=(x&0x33333333)+(x>>>2&0x33333333);return ((x+(x>>>4)&0x0f0f0f0f)*0x01010101)>>>24};
 let prev=-1;return function locate(rgba,gps,features){if(gps?.outside){prev=-1;return null}const pts=features||G.extract(rgba),votes=new Float32Array(F.length);for(const p of pts){const seen=new Map;for(let t=0;t<12;t++){const b=by[t].get(p.desc[t%6]>>>(t<6?1:17)&4095);if(!b)continue;for(const [i,v] of b){let d=0;for(let w=0;w<6&&d<=54;w++)d+=pop(v.desc[w]^p.desc[w]);if(d<54)seen.set(i,Math.max(seen.get(i)||0,1+(54-d)/30))}}for(const [i,a] of seen)votes[i]+=a}
 const ids=F.map((_,i)=>i).filter(i=>votes[i]>5&&(!gps||gps.acc>55||Math.abs(F[i].s-gps.s)<Math.max(35,gps.acc+22))).sort((a,b)=>votes[b]-votes[a]);let best=null;
 for(const i of ids.slice(0,4)){const m=G.match(F[i].refs,pts);if(m&&(!best||m.count>best.count)){best={f:F[i],T:m.T,count:m.count,i};if(m.count>38)break}}
 if(best&&prev>=0&&Math.abs(best.f.s-F[prev].s)>28&&best.count<25){prev=-1;return null}prev=best?.i??-1;return best}
}
function routeGPS(pos,meta){const {longitude:x,latitude:y,accuracy:acc}=pos.coords;if(![x,y,acc].every(Number.isFinite)||acc<0)return null;let d=Infinity,s=0;for(const [k,,, ,lon,lat] of meta.stations){const v=Math.hypot((lon-x)*111320*Math.cos(y*Math.PI/180),(lat-y)*110790);if(v<d){d=v;s=k}}return {s,acc,d,outside:acc<60&&d>Math.max(40,acc+25),stamp:pos.timestamp||Date.now()}}
