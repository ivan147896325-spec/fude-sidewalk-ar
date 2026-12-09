'use strict';
// Register named paint marks to original curb/AC vertices. All image coordinates
// use the same visible camera crop as the renderer; no nearest-edge snapping.
const FieldRegistration = (() => {
  const dot = (a,b) => a.reduce((s,x,i) => s+x*b[i],0);
  const sub = (a,b) => a.map((x,i) => x-b[i]);
  const norm = a => { const d=Math.hypot(...a); return d>1e-9?a.map(x=>x/d):null; };
  const wrap = a => Math.atan2(Math.sin(a),Math.cos(a));
  const rotate = (v,a) => [Math.cos(a)*v[0]+Math.sin(a)*v[2],v[1],-Math.sin(a)*v[0]+Math.cos(a)*v[2]];
  const rotateBasis = (b,a) => b.map(v=>rotate(v,a));
  const referenceY = group => group.anchors.reduce((s,a)=>s+a.position[1],0)/group.anchors.length;

  function intrinsics(width,height,videoWidth=width,videoHeight=height) {
    const cover=Math.max(width/videoWidth,height/videoHeight);
    return {width,height,f:.76*Math.max(videoWidth,videoHeight)*cover,cx:width/2,cy:height/2};
  }
  function cameraBasis(sample) {
    if(sample?.kind!=='orientation'||sample.r?.length!==9||!Array.from(sample.r).every(Number.isFinite))return null;
    const r=sample.r,convert=i=>[r[i],r[6+i],-r[3+i]];
    const basis=[norm(convert(2)),norm(convert(0)),norm(convert(1).map(x=>-x))];
    return basis.every(Boolean)?basis:null;
  }
  function ray(point,b,c) {
    const x=(point[0]*c.width-c.cx)/c.f,y=(c.cy-point[1]*c.height)/c.f;
    return b[0].map((v,i)=>v+x*b[1][i]+y*b[2][i]);
  }
  function project(point,eye,b,c) {
    const d=sub(point,eye),z=dot(d,b[0]);
    if(z<=.1)return null;
    return [(c.cx+c.f*dot(d,b[1])/z)/c.width,(c.cy-c.f*dot(d,b[2])/z)/c.height];
  }
  function projection(eye,b,c) {
    const row=(v,s)=>[...v.map(x=>x*s),-s*dot(v,eye)],q=row(b[0],1);
    return [row(b[1],2*c.f/c.width),row(b[2],2*c.f/c.height),q.map((x,i)=>i===3?x-.12:x),q];
  }
  function displayLine(line,c) {
    if(!line||!Number.isFinite(line.a)||!Number.isFinite(line.b))return null;
    const sx=c.width/(line.width||c.width),sy=c.height/(line.height||c.height);
    return {a:line.a*sx/sy,b:line.b*sx};
  }
  function lineYaw(b,direction,line,c,prior=0) {
    const l=displayLine(line,c);if(!l)return null;
    // A world direction projects onto the detected line iff it lies in its
    // camera back-projection plane. This works even for a vanishing point at infinity.
    const k=c.cx-l.a*c.cy-l.b,n=b[1].map((x,i)=>c.f*x+l.a*c.f*b[2][i]+k*b[0][i]);
    const A=direction[0]*n[0]+direction[2]*n[2],B=direction[0]*n[2]-direction[2]*n[0],C=direction[1]*n[1];
    const length=Math.hypot(A,B);if(length<1e-8||Math.abs(C)>length)return null;
    const phase=Math.atan2(B,A),angle=Math.acos(Math.max(-1,Math.min(1,-C/length)));
    return [wrap(phase+angle),wrap(phase-angle)].sort((a,b)=>Math.abs(wrap(a-prior))-Math.abs(wrap(b-prior)))[0];
  }
  function solvePair(group,points,b,c) {
    const P=group.anchors.map(a=>a.position),base=referenceY(group),d=P.map(p=>p[1]-base);
    const rays=points.map(p=>ray(p,b,c));if(rays.some(r=>r[1]>=-.035))return [];
    const w=rays.map(r=>[r[0]/-r[1],0,r[2]/-r[1]]),D=sub(w[1],w[0]),K=w[1].map((x,i)=>d[1]*x-d[0]*w[0][i]);
    const delta=sub(P[1],P[0]);delta[1]=0;
    const aa=dot(D,D),dk=dot(D,K),disc=dk*dk-aa*(dot(K,K)-dot(delta,delta));
    if(aa<1e-8||disc<0)return [];
    const poses=[];
    for(const height of [(dk+Math.sqrt(disc))/aa,(dk-Math.sqrt(disc))/aa]) {
      if(height<.8||height>2.5)continue;
      const horizontal=D.map((x,i)=>height*x-K[i]),yaw=wrap(Math.atan2(delta[0],delta[2])-Math.atan2(horizontal[0],horizontal[2]));
      const offset=rotate(w[0],yaw),eye=[P[0][0]-(height-d[0])*offset[0],base+height,P[0][2]-(height-d[0])*offset[2]];
      poses.push({eye,yaw,height,basis:rotateBasis(b,yaw),anchors:group.anchors.map(a=>a.id),points,kind:'pair'});
    }
    return poses;
  }
  function pixelError(pose,group,c) {
    let error=0;
    for(let i=0;i<pose.anchors.length;i++) {
      const a=group.anchors.find(a=>a.id===pose.anchors[i]),p=project(a.position,pose.eye,pose.basis,c);
      if(!p)return Infinity;
      error=Math.max(error,Math.hypot((p[0]-pose.points[i][0])*c.width,(p[1]-pose.points[i][1])*c.height));
    }
    return error;
  }
  function sideForOutward(point,pose,group,line,c) {
    const outward=sub(group.anchors[0].position,group.anchors[1].position);outward[1]=0;
    const unit=norm(outward),p=project(point,pose.eye,pose.basis,c),q=project(point.map((v,i)=>v+unit[i]*.25),pose.eye,pose.basis,c),l=displayLine(line,c);
    if(!p||!q||!l)return 0;
    const shift=(q[0]-p[0])*c.width-l.a*(q[1]-p[1])*c.height;
    return Math.abs(shift)>1?Math.sign(shift):0;
  }
  function solve({group,hit,basis,camera,gps,prior=null,calibratedHeight=null,absolute=true}) {
    if(!group||!basis||!hit||hit.following||!hit.ringCandidates?.length)return null;
    const c=camera,points=hit.ringCandidates.filter(p=>p.observed!==false&&p.confidence>=.35),white=hit.whiteLine?.kind==='white'?hit.whiteLine:hit.line?.kind==='white'?hit.line:null;
    const reliableLine=white&&white.quality>=.45&&white.coverage>=.45&&white.span>=.25?white:null;
    const targetYaw=prior?.yaw||0,yawLimit=absolute?Math.PI/3:prior?.yaw!=null?.55:Math.PI;
    const cameraHeight=[prior?.height,calibratedHeight].find(h=>Number.isFinite(h)&&h>=.8&&h<=2.5)??1.70;
    const poses=[];
    let constrainedPair=false;
    function accept(p,selected) {
      if(Math.abs(wrap(p.yaw-(absolute?0:targetYaw)))>yawLimit)return;
      const distance=gps?Math.hypot(p.eye[0]-gps.x,p.eye[2]-gps.z):0;
      if(gps&&distance>Math.max(7,Math.min(18,(gps.acc||5)*1.75+2)))return;
      if(prior&&Math.hypot(p.eye[0]-prior.eye[0],p.eye[2]-prior.eye[2])>2)return;
      if(reliableLine) {
        for(let i=0;i<selected.length;i++) {
          const anchor=group.anchors.find(a=>a.id===p.anchors[i]),side=sideForOutward(anchor.position,p,group,reliableLine,c);
          const expected=anchor.imageRole==='lane-side'?side:-side;
          if(!side||selected[i].whiteSide!==expected)return;
        }
        const y=lineYaw(basis,group.roadDirection,reliableLine,c,p.yaw);
        if(y===null||Math.abs(wrap(y-p.yaw))>.17)return;
      }else if(!prior)return;
      p.errorPx=pixelError(p,group,c);if(p.errorPx>3)return;
      p.score=distance*.015+Math.abs(wrap(p.yaw-targetYaw))*.2+Math.abs(p.height-cameraHeight)*.05-selected.reduce((s,q)=>s+q.confidence,0)*.1;
      poses.push(p);
    }
    for(let i=0;i<points.length;i++)for(let j=0;j<points.length;j++)if(i!==j) {
      const selected=[points[i],points[j]];
      if(reliableLine&&(!selected[0].whiteSide||!selected[1].whiteSide||selected[0].whiteSide===selected[1].whiteSide))continue;
      if(reliableLine&&selected.every(p=>p.confidence>=.55))constrainedPair=true;
      for(const p of solvePair(group,selected.map(q=>q.center),basis,c))accept(p,selected);
    }
    if(poses.length){poses.sort((a,b)=>a.score-b.score);return {...poses[0],groupId:group.id};}
    // Two confident marks on opposite sides of the line constrain one pose.
    // If that pose is impossible, silently discarding a mark would hide the
    // contradiction and repeat the false single-edge lock from earlier builds.
    if(constrainedPair)return null;
    // A single named mark fixes translation only after heading is constrained
    // by the road line, or a recent dual-anchor registration. Height remains an estimate.
    if(!absolute&&!prior)return null;
    const yaw=prior?.yaw??(reliableLine?lineYaw(basis,group.roadDirection,reliableLine,c,targetYaw):null);
    if(yaw==null)return null;
    const b=rotateBasis(basis,yaw),height=cameraHeight,base=referenceY(group);
    for(const point of points)for(const anchor of group.anchors) {
      if(reliableLine&&!point.whiteSide)continue;
      if(!reliableLine) {
        if(!prior?.anchors.includes(anchor.id))continue;
        const predicted=project(anchor.position,prior.eye,b,c);
        if(!predicted||Math.hypot((point.center[0]-predicted[0])*c.width,(point.center[1]-predicted[1])*c.height)>Math.max(c.width,c.height)*.04)continue;
      }
      const r=ray(point.center,b,c);if(r[1]>=-.06)continue;
      const t=(base+height-anchor.position[1])/-r[1];if(t<=.25||t>30)continue;
      const eye=anchor.position.map((x,i)=>x-t*r[i]);
      accept({eye,basis:b,yaw,height,anchors:[anchor.id],points:[point.center],kind:'single'},[point]);
    }
    poses.sort((a,b)=>a.score-b.score);
    if(poses.length>1&&poses[0].anchors[0]!==poses[1].anchors[0]&&Math.abs(poses[1].score-poses[0].score)<.025)return null;
    return poses.length?{...poses[0],groupId:group.id}:null;
  }
  function current(registration,sample,now,maxAge=450) {
    if(!registration||!sample||sample.kind!=='orientation'||sample.epoch!==registration.epoch||sample.screen!==registration.screen||now-registration.at<0||now-registration.at>maxAge)return null;
    const basis=cameraBasis(sample);if(!basis)return null;
    return {...registration,basis:rotateBasis(basis,registration.yaw)};
  }
  // A valid image registration is a world-space anchor, not a screen-space overlay.
  function gpsPoint(gps) {
    return gps&&Number.isFinite(gps.x)&&Number.isFinite(gps.z)?{x:gps.smoothX??gps.x,z:gps.smoothZ??gps.z,acc:gps.acc??5}:null;
  }
  function anchor(found,sample,now,gps,groundY) {
    return {...found,at:now,screen:sample.screen,epoch:sample.epoch,gpsRef:gpsPoint(gps),groundYRef:groundY};
  }
  function predict(registration,sample,now,gps,groundY) {
    if(!registration||!sample||sample.epoch!==registration.epoch||sample.screen!==registration.screen||now<registration.at)return null;
    const b=cameraBasis(sample);if(!b)return null;
    const eye=registration.eye.slice(),a=registration.gpsRef,g=gpsPoint(gps);
    // Use GPS displacement only beyond a continuous uncertainty deadband.
    if(a&&g){
      const dx=g.x-a.x,dz=g.z-a.z,d=Math.hypot(dx,dz),noise=Math.max(1,Math.min(5,.65*Math.max(a.acc,g.acc)));
      const gain=d>noise?(d-noise)/d:0;
      eye[0]+=dx*gain;eye[2]+=dz*gain;
      if(gain&&Number.isFinite(groundY)&&Number.isFinite(registration.groundYRef))eye[1]+=(groundY-registration.groundYRef)*gain;
    }
    return {...registration,eye,basis:rotateBasis(b,registration.yaw),observedAge:now-registration.at};
  }
  function acceptUpdate(found,prior) {
    if(!found)return false;
    if(!prior||found.kind==='pair')return true;
    return Math.abs(wrap(found.yaw-prior.yaw))<.02&&Math.abs(found.height-prior.height)<.02&&Math.hypot(found.eye[0]-prior.eye[0],found.eye[2]-prior.eye[2])<=1.25;
  }
  return {intrinsics,cameraBasis,rotateBasis,ray,project,projection,solvePair,lineYaw,pixelError,solve,current,anchor,predict,acceptUpdate};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=FieldRegistration;
