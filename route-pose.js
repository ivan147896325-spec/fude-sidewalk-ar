'use strict';
// Route-wide camera registration. The two work zones have separate geometry
// and observations, but a single physical camera in the same world coordinates.
const RoutePose=(()=>{
 const R=FieldRegistration,clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),dot=(a,b)=>a.reduce((n,x,i)=>n+x*b[i],0),sub=(a,b)=>a.map((x,i)=>x-b[i]),norm=v=>{const d=Math.hypot(...v);return d>1e-8?v.map(x=>x/d):null},wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
 function closest(p,a,b){const dx=b[0]-a[0],dz=b[2]-a[2],t=clamp(((p[0]-a[0])*dx+(p[2]-a[2])*dz)/(dx*dx+dz*dz||1),0,1),q=a.map((v,i)=>v+t*(b[i]-v));return {q,d:Math.hypot(p[0]-q[0],p[2]-q[2])}}
 function groundAt(g,x,z,fallback){
  if(!g)return fallback;
  const v=g.ground;
  for(let i=0;i<v.length;i+=3){const a=v[i],b=v[i+1],c=v[i+2],ax=b[0]-a[0],az=b[2]-a[2],bx=c[0]-a[0],bz=c[2]-a[2],det=ax*bz-az*bx;if(Math.abs(det)<1e-8)continue;
   const u=((x-a[0])*bz-(z-a[2])*bx)/det,w=(ax*(z-a[2])-az*(x-a[0]))/det;
   if(u>=-1e-5&&w>=-1e-5&&u+w<=1.00001)return a[1]+u*(b[1]-a[1])+w*(c[1]-a[1]);
  }
  let best=null;for(const [a,b] of g.edges){const p=closest([x,0,z],a,b);if(!best||p.d<best.d)best=p}
  return best&&best.d<12?best.q[1]:fallback;
 }
 function direction(g,eye,prior){
  let best=null;const d0=norm([prior[0],0,prior[2]]);if(!d0)return prior;
  for(const [a,b] of g.edges){const v=sub(b,a),len=Math.hypot(v[0],v[2]);if(len<.25)continue;let d=norm(v),agreement=dot(d,d0);if(agreement<0){d=d.map(x=>-x);agreement=-agreement}if(agreement<.75)continue;
   const p=closest(eye,a,b),score=p.d+4*(1-agreement)-Math.min(3,len)*.15;if(p.d<18&&(!best||score<best.score))best={d,score};
  }
  return best?.d||d0;
 }
 function basis(b,yaw,pitch=0){const [F,X,U]=R.rotateBasis(b,yaw),c=Math.cos(pitch),s=Math.sin(pitch);return [F.map((x,i)=>c*x+s*U[i]),X,U.map((x,i)=>c*x-s*F[i])]}
 function lineGood(l){return l&&l.quality>=.5&&l.coverage>=.48&&l.span>=.25&&Number.isFinite(l.a)&&Number.isFinite(l.b)}
 function lineFit(hit,raw,c,dir,priorYaw=0,priorPitch=0){
  const white=lineGood(hit?.whiteLine)?hit.whiteLine:null,red=lineGood(hit?.redLine)?hit.redLine:null,l=white||red;
  if(!l)return null;
  const wanted=R.lineYaw(basis(raw,0,priorPitch),dir,l,c,priorYaw);
  if(wanted==null||Math.abs(wrap(wanted-priorYaw))>.34||Math.abs(wrap(wanted))>.65)return null;
  let yaw=wanted,pitch=priorPitch;
  // Two independent long markings can constrain the vertical vanishing point.
  // A single line never adjusts gravity-derived pitch.
  if(white&&red&&white.paired&&Math.abs(white.a-red.a)>.10){
   const vy=(red.b-white.b)/(white.a-red.a),vx=white.a*vy+white.b;
   if(vy<Math.min(white.top,red.top)+white.height*.03&&vy>-white.height*.8&&Math.abs(vx/white.width-.5)<1){
    const b=basis(raw,yaw,0),ray=R.ray([vx/white.width,vy/white.height],b,c),v=dot(ray,dir)>0?dir:dir.map(x=>-x),z=dot(v,b[0]);
    if(z>.25){const predicted=Math.atan2(dot(v,b[2]),z),observed=Math.atan2((.5-vy/white.height)*c.height,c.f),p=predicted-observed;
     if(Math.abs(p)<.15)pitch=clamp(p,-.12,.12);
    }
   }
  }
  return {yaw,pitch,kind:white?'白線方向':'紅線方向'};
 }
 function blueFit(g,hit,eye,b,c,acc,roadDirection){
  const candidates=(hit?.ringCandidates||[]).filter(p=>p.observed!==false&&p.confidence>=.6),max=clamp(acc+1,2,6);
  const forward=roadDirection&&norm([roadDirection[0],0,roadDirection[2]]);
  if(!candidates.length||!forward)return null;
  const all=[];
  for(const p of candidates){const r=R.ray(p.center,b,c);if(r[1]>=-.08)continue;
   for(const [a,z] of g.edges){
    const sx=z[0]-a[0],sz=z[2]-a[2],length=Math.hypot(sx,sz);
    // An unnamed ring cannot choose a perpendicular curb step as its identity.
    if(length<1e-8||Math.abs((sx*forward[0]+sz*forward[2])/length)<.75)continue;
    const rough=closest(eye,a,z);if(rough.d>28)continue;
    const y=rough.q[1],t=(eye[1]-y)/-r[1];if(t<.3||t>23)continue;
    const point=eye.map((v,i)=>v+r[i]*t),along=((point[0]-a[0])*sx+(point[2]-a[2])*sz)/(length*length);
    // A generic mark fixes its perpendicular distance to an actual curb/AC
    // segment. It is not a named corner and cannot independently solve range.
    // Reject points beyond the segment instead of snapping to its endpoint.
    if(along<0||along>1)continue;
    const q=a.map((v,i)=>v+along*(z[i]-v)),near={q,d:Math.hypot(point[0]-q[0],point[2]-q[2])};
    if(near.d>max)continue;
    const dx=near.q[0]-point[0],dz=near.q[2]-point[2],e=[eye[0]+dx,eye[1],eye[2]+dz],proj=R.project(near.q,e,b,c);
    if(!proj||Math.hypot((proj[0]-p.center[0])*c.width,(proj[1]-p.center[1])*c.height)>Math.max(c.width,c.height)*.04)continue;
    const score=near.d+.02*t-.3*p.confidence;all.push({dx,dz,point:near.q,observed:p.center,score,d:near.d});
   }
  }
  all.sort((a,b)=>a.score-b.score);if(!all.length)return null;const a=all[0],b2=all.find(x=>Math.hypot(x.dx-a.dx,x.dz-a.dz)>1);
  if(b2&&b2.score-a.score<.30)return null;
  return a;
 }
 function create(geo,anchors){
  let state=null,lastZone=null,seen=null,lastCameraHeight=null;
  const zoneState={4:null,5:null};
  function clear(){state=null;lastZone=null;seen=null;lastCameraHeight=null;zoneState[4]=zoneState[5]=null}
  function update({zone,station,gps,raw,sample,camera,now,hit,groundY,roadDirection,fresh=true}){
   const g=geo.zones[zone];if(!g||!raw||!gps)return null;
   const gx=gps.smoothX??gps.x,gz=gps.smoothZ??gps.z,ground=groundAt(g,gx,gz,groundY),epoch=sample.epoch;
   if(state&&state.epoch!==epoch){state=null;seen=null}
   let eye=[gx,ground+(lastCameraHeight??1.70),gz],yaw=0,pitch=0,height=lastCameraHeight??1.70,gpsRef=[gx,gz];
   if(state){
    const dx=gx-state.gps[0],dz=gz-state.gps[1],d=Math.hypot(dx,dz),noise=clamp(.55*Math.max(gps.acc||3,state.acc||3),.6,3),moving=Number.isFinite(gps.speed)&&gps.speed>.65;
    const gain=moving?1:d<=noise?0:d>=2*noise?1:(d-noise)/noise;
    eye=[state.eye[0]+dx*gain,state.eye[1],state.eye[2]+dz*gain];
    // Advance this reference only by displacement actually applied to the eye.
    // A heading-only line observation must not discard sub-deadband walking
    // steps; they must accumulate until movement exceeds GPS uncertainty.
    gpsRef=[state.gps[0]+dx*gain,state.gps[1]+dz*gain];
    height=state.height;yaw=state.yaw;pitch=state.pitch;
    const local=groundAt(g,eye[0],eye[2],ground);
    // Preserve calibrated height above the actual road surface, including grade.
    eye[1]=local+height;
   }
   if(lastZone!==zone){lastZone=zone;seen=null} // No camera reset at work-zone or landmark boundaries.
   const pairGroup=anchors?.groups?.find(a=>a.zone===zone&&station>=a.stationRange[0]&&station<=a.stationRange[1]);
   if(fresh&&hit&&!hit.sameFrame&&!hit.following){
    seen=null;let accepted=false;
    if(pairGroup&&hit.ringCandidates?.length>=2){
     // The pair solver measures height above its anchors' mean elevation;
     // continuous tracking measures height above the road beneath the camera.
     const anchorY=pairGroup.anchors.reduce((sum,a)=>sum+a.position[1],0)/pairGroup.anchors.length,referenceHeight=eye[1]-anchorY;
     const prev=state?.groupId===pairGroup.id?{...state,eye,basis:basis(raw,yaw,pitch),anchors:state.anchors||[],height:referenceHeight}:null;
     const found=R.solve({group:pairGroup,hit,basis:raw,camera,gps,prior:prev,calibratedHeight:lastCameraHeight===null?null:referenceHeight,absolute:sample.absolute});
     if(found?.kind==='pair'){
      eye=found.eye.slice();yaw=found.yaw;pitch=0;height=eye[1]-groundAt(g,eye[0],eye[2],ground);lastCameraHeight=height;state={...found,eye:eye.slice(),yaw,pitch,height,gps:[gx,gz],acc:gps.acc,epoch,at:now,zone,groupId:pairGroup.id};seen={kind:'雙藍漆外角對位',at:now,zone};accepted=true;
     }
    }
    if(!accepted){
     const dir=pairGroup?pairGroup.roadDirection:direction(g,eye,roadDirection),line=lineFit(hit,raw,camera,dir,yaw,pitch);
     if(line){yaw=wrap(yaw+wrap(line.yaw-yaw)*.5);pitch=pitch*.65+line.pitch*.35;}
     const b=basis(raw,yaw,pitch),blue=blueFit(g,hit,eye,b,camera,gps.acc||3,dir);
     if(blue){
      const cap=1.2,mag=Math.hypot(blue.dx,blue.dz),gain=Math.min(.85,cap/(mag||1));
      eye[0]+=blue.dx*gain;eye[2]+=blue.dz*gain;eye[1]=groundAt(g,eye[0],eye[2],ground)+height;
     }
     if(line||blue){
      state={eye:eye.slice(),yaw,pitch,height,gps:gpsRef,acc:gps.acc,epoch,at:now,zone,groupId:null,anchors:[]};
      seen={kind:blue?(line?line.kind+'＋藍漆邊界估計':'藍漆邊界估計'):line.kind+'估計',at:now,zone};accepted=true;
     }
    }
    if(accepted)zoneState[zone]=state;
   }
   const label=!fresh?'姿態暫停 · 位置估計':seen&&seen.zone===zone&&now-seen.at<=450?seen.kind:state?'沿線連續追蹤（估計）':'GPS＋姿態估計';
   return {eye,basis:basis(raw,yaw,pitch),label,zone,registered:!!state,height,yaw,pitch};
  }
  return {update,clear,zoneState};
 }
 return {groundAt,closest,direction,basis,lineFit,blueFit,create};
})();
