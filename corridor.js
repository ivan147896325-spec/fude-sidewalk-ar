(()=>{'use strict';
const $=x=>document.getElementById(x),v=$('video'),cv=$('world'),stage=$('stage'),dlg=$('panel'),params=new URLSearchParams(location.search),hash=new URLSearchParams(location.hash.slice(1));
const office=params.get('office')==='1';document.body.classList.toggle('office',office);$('toolTitle').textContent=office?'會勘工具':'觀看選項';
let southStations=null,audit=null,fieldAnchors=null;let mode=['built','paint','existing'].includes(hash.get('m'))?hash.get('m'):'built',source='boot',gpu=null,meta=null,matcher=null,promise=null,tickID=0,generation=0,stream=null,url='',requestID=0,gps=null,last=null,timeLast=0,angle=-.65,pitch=.53,zoom=6.8,station=params.has('s')&&Number.isFinite(+params.get('s'))?Math.max(-10,Math.min(276.4,+params.get('s'))):58,geoAuto=false,demo=null,isDemo=false,raf=0;
const off=document.createElement('canvas');off.width=368;off.height=207;const gx=off.getContext('2d',{willReadFrequently:true});
function msg(s){if($('status').textContent!==s)$('status').textContent=s}
const front=$('front'),fx=front.getContext('2d');
function matte(polys){const cw=cv.clientWidth,ch=cv.clientHeight;if(front.width!==cw||front.height!==ch){front.width=cw;front.height=ch}fx.clearRect(0,0,cw,ch);if(!polys||mode==='existing'||!v.videoWidth)return;const k=Math.max(cw/v.videoWidth,ch/v.videoHeight),w=v.videoWidth*k,h=v.videoHeight*k,x=(cw-w)/2,y=(ch-h)/2;fx.save();fx.beginPath();for(const poly of polys){poly.forEach(([u,v],i)=>i?fx.lineTo(x+u*w,y+v*h):fx.moveTo(x+u*w,y+v*h));fx.closePath()}fx.clip();fx.drawImage(v,x,y,w,h);fx.restore()}
function center(s){const a=s>=136?southStations:meta.stations;let j=a.findIndex(x=>x[0]>=s);if(j<0)j=a.length-1;const b=a[j],p=a[Math.max(j-1,0)],f=(s-p[0])/(b[0]-p[0]||1);return [1,2,3].map(i=>p[i]+f*(b[i]-p[i]))}
function frameStop(s){const scale=Math.max(1,Math.min(1.6,cv.clientHeight/cv.clientWidth*.78));if(s>=136){angle=-.75;pitch=.70;zoom=10*scale}else if(s>=130){angle=-1.14;pitch=.77;zoom=21*scale}else if(s<=-7.1||(s>=11.8&&s<=14.9)||(s>=76.3&&s<=89.1)){angle=s>70?-1.15:-.81;pitch=.85;zoom=s>70?24*Math.max(1,cv.clientHeight/cv.clientWidth):19*scale}else{angle=-.65;pitch=.53;zoom=6.8}}
function locality(s){if(s>=270)return '中興路口';if(s>=236)return '福德街南段轉角';if(s>=226&&s<234)return '福德街 187 號前';if(s>=184)return '第 5 工區民宅側';if(s>=136)return '水漾廣場周邊';if(s<=-7.1)return '北端既有行穿線';if(s>=11.8&&s<=14.9)return '北段行穿線';return s>=130?'廣場銜接':s>106.2?'南段住家':s>=101.9?'140 巷口':s>89.1?'136 巷至 140 巷':s>=76.3?'136 巷口':s>=10?'北段住家':'北端巷口'}
function crossingFocus(s){
 const o=center(s),a=center(Math.max(-10,s-1)),b=center(Math.min(138.97,s+1)),dx=b[0]-a[0],dz=b[2]-a[2];
 const d=Math.min(Math.max(0,s+7),Math.abs(s-13.3),Math.max(0,Math.abs(s-82.7)-6.4));
 const k=Math.max(0,Math.min(1,(7-d)/5))*Math.max(0,Math.min(1,(zoom-8)/10))*4.4/(Math.hypot(dx,dz)||1);
 return [o[0]-dz*k,o[1],o[2]+dx*k]
}
let manual=null,nearest=null,automatic=null;const detector=roadDetector({track:false});
const align=document.createElement('button');align.textContent='點藍漆';align.hidden=true;align.style.cssText='position:absolute;left:max(15px,env(safe-area-inset-left));top:23%;font-size:14px;color:#d7ffab';stage.append(align);
const bar=document.createElement('div');bar.hidden=true;bar.style.cssText='position:absolute;left:10px;right:10px;top:6px;text-align:center;font-size:13px;background:#13261eef;border-radius:15px;padding:4px';
bar.innerHTML='<label>里程 <input type="range" min="0" max="276" step="1" style="width:22vw;vertical-align:middle"></label> <output></output> <button>住家在右</button> <button>重點</button> <button>返回</button><br><label>調整比例 <input type="range" min="70" max="160" value="100" style="vertical-align:middle"></label>';stage.append(bar);
const [mile,size]=bar.querySelectorAll('input'),[flip,reset,back]=bar.querySelectorAll('button');
function endManual(){if(!manual)return;manual=null;bar.hidden=true;for(const e of stage.querySelectorAll('header,aside'))e.style.visibility='';$('geo').hidden=false;align.hidden=true;gpu.clear()}
function drawPin(){
 const {pts,right}=manual,k=+mile.value,W=cv.clientWidth,H=cv.clientHeight;bar.querySelector('output').textContent='B0+'+k;flip.textContent=right?'住家在右':'住家在左';
 gpu.clear();if(pts.length<2){msg(pts.length?'再點遠處沿人行道與車道交界的一點':'點近處藍圈中心 · 畫面已定格');return}
 placeRoad(manual,k,W,H);msg('手動示意 · 已定格，可調比例或重點藍漆')
}
function placeRoad(pose,k,W,H){
 const {right,pts}=pose;
 const five=k>=136,C=center(k),A=center(Math.max(five?136:-10,k-.6)),B=center(Math.min(five?276.4:135.99,k+.6)),L=Math.hypot(B[0]-A[0],B[2]-A[2])||1,tx=(B[0]-A[0])/L,tz=(B[2]-A[2])/L;
 const widths=[2.8,2.3,2.4,2.3,2.3,2.3,2.3],j=Math.max(0,Math.min(5,Math.floor(k/20))),w=five?.85:widths[j]+(widths[j+1]-widths[j])*Math.max(0,Math.min(1,k/20-j));
 const origin=[C[0]-tz*w,C[1]-(five?.11:0),C[2]+tx*w],f=pose.focal||.76*Math.max(W,H),h=pose.focal?1.45:1.45*100/size.value,pitch=pose.pitch??Math.max(.52,Math.atan((.5-pts[1][1])*H/f)+.09),c=Math.cos(pitch),s=Math.sin(pitch);
 function ground([x,y]){let a=(x-.5)*W/f,b=(.5-y)*H/f,d=h/Math.max(.035,s-b*c);return [a*d,(c+b*s)*d]}
 const [u,z]=ground(pts[0]),[U,Z]=ground(pts[1]),a=Math.atan2(U-u,Z-z),sn=Math.sin(a),cs=Math.cos(a),sign=right?-1:1;
 const X=[sign*(sn*tx-cs*tz),0,sign*(sn*tz+cs*tx)],F=[sign*(cs*tx+sn*tz),0,sign*(cs*tz-sn*tx)],eye=origin.map((v,i)=>v-u*X[i]-z*F[i]+(i===1?h:0));
 const row=(v,k)=>[...v.map(x=>x*k),-k*v.reduce((b,x,i)=>b+x*eye[i],0)],q=row([c*F[0],-s,c*F[2]],1);
 gpu.draw([row(X,2*f/W),row([s*F[0],c,s*F[2]],2*f/H),q.map((x,i)=>i===3?x-.08:x),q],mode,.88,false,null,[origin[0],origin[2],tx*.32,tz*.32],false,five?'5':'4');

}
align.onclick=()=>{if(source!=='live'||!v.videoWidth)return;v.pause();stopLock();manual={pts:[],right:true};mile.value=nearest??gps?.s??station;size.value=100;gpsStop();align.hidden=true;bar.hidden=false;$('geo').hidden=true;for(const e of stage.querySelectorAll('header,aside'))e.style.visibility='hidden';if(mode==='existing')mode='built';markModes();drawPin()};
stage.addEventListener('pointerdown',e=>{if(!manual||bar.contains(e.target)||e.target.closest('button,input'))return;let b=cv.getBoundingClientRect();if(manual.pts.length===2)manual.pts=[];manual.pts.push([(e.clientX-b.left)/b.width,(e.clientY-b.top)/b.height]);drawPin()},true);
mile.oninput=size.oninput=drawPin;flip.onclick=()=>{manual.right=!manual.right;drawPin()};reset.onclick=()=>{manual.pts=[];drawPin()};back.onclick=()=>{endManual();play('live')};
function repaint(){if(manual)return drawPin();if(!gpu)return;if(source==='live'&&!manual){if(mode==='existing')gpu.clear();return;}if(source==='model'){const o=station>=136?center(station):detail?detailFocus(station):crossingFocus(station);gpu.draw(orbitProjection(o,angle,detail?zoom*Math.max(1,cv.clientHeight/cv.clientWidth*.78):zoom,pitch,cv.clientWidth/cv.clientHeight),detail==='cut'?'cutaway':(mode==='existing'?'built':mode),1,true,null,null,false,station>=136?'5':'4');$('sta').textContent=locality(station)+' · '+(station<0?'北端銜接':('B0+'+String(Math.round(station)).padStart(3,'0')));return}if(last&&mode!=='existing'&&performance.now()-timeLast<(source==='live'?390:850)){let m=last.m;if(last.orientation&&source==='live'){const t=performance.now(),T=FieldPin.rotation(last.orientation,motion.sample(t),m.T,t);if(T)m={...m,T}}gpu.draw(cameraProjection(m,last.s,cv.clientWidth,cv.clientHeight),mode,.92,false,v,last.gate,false,'4')}else gpu.clear()}
async function loadMap(){if(promise)return promise;promise=(async()=>{const get=async p=>{const r=await fetch('assets/'+p);if(!r.ok)throw Error('辨識資料未載入');return r},idx=await (await get('route-index.json')).json(),parts=await Promise.all(idx.groups.map(async f=>new Uint8Array(await (await get(f)).arrayBuffer()))),all=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));let at=0;for(const part of parts){all.set(part,at);at+=part.length}matcher=createRouteMatch(idx,all.buffer);pin.index(idx,audit)})().catch(e=>{promise=null;throw e});return promise}
const pin=FieldPin.tracker();let geoNote='',motionNote='',motionFrame=0,mediaTime=-1;
function showSensors(){const el=$('geo');el.textContent=source==='live'?[geoNote,motionNote].filter(Boolean).join(' · '):''}
const motion=FieldPin.sensor(s=>{motionNote=s;showSensors()});
function stopLock(){cancelAnimationFrame(liveFrame);liveFrame=0;poseBias=null;registration=null;registrationEpoch=null;lastOrientation=null;fieldObserved=false;visual=null;visualAt=0;relativeYaw=null;automatic=null;detector.clear();pin.clear();mediaTime=-1;last=null;timeLast=0;cancelAnimationFrame(motionFrame);motionFrame=0}
let gpsWatch=null,relativeYaw=null,visual=null,visualAt=0,liveFrame=0,poseBias=null;
let registration=null,registrationEpoch=null,fieldHeight=null,lastOrientation=null,fieldObserved=false;
function gpsStop(){requestID++;if(gpsWatch!==null)navigator.geolocation.clearWatch(gpsWatch);gpsWatch=null;gps=null;geoNote='';$('gps').setAttribute('aria-pressed','false');showSensors()}
function gpsStart(){nearest=null;gpsStop();const id=requestID;if(!navigator.geolocation){geoNote='無法取得定位';showSensors();return}geoNote='正在取得位置';showSensors();
 gpsWatch=navigator.geolocation.watchPosition(pos=>{if(id!==requestID||source!=='live')return;
 const a=meta.stations[0],x=(pos.coords.longitude-a[4])*101000+a[1],z=(a[5]-pos.coords.latitude)*110790+a[3];let best=Infinity,k=null;
 for(const track of [meta.stations.filter(p=>p[0]<136),southStations])for(let i=1;i<track.length;i++){const p=track[i-1],q=track[i],dx=q[1]-p[1],dz=q[3]-p[3],f=Math.max(0,Math.min(1,((x-p[1])*dx+(z-p[3])*dz)/(dx*dx+dz*dz||1))),d=Math.hypot(x-p[1]-f*dx,z-p[3]-f*dz);if(d<best){best=d;k=p[0]+f*(q[0]-p[0])}}
 const acc=pos.coords.accuracy,smoothX=gps?gps.smoothX*.65+x*.35:x,smoothZ=gps?gps.smoothZ*.65+z*.35:z;gps={s:k,d:best,acc,x,z,smoothX,smoothZ,offSite:best>Math.max(40,acc+25)};if(!gps.offSite&&k!==null){nearest=nearest==null||Math.abs(k-nearest)>25?k:nearest*.65+k*.35;station=nearest}
 geoNote=gps.offSite?'目前位置在工區外':'GPS ±'+Math.round(acc)+' m · 里程定位';$('gps').setAttribute('aria-pressed',String(!gps.offSite));showSensors();
 },e=>{if(id!==requestID||source!=='live')return;geoNote=e.code===1?'未允許 GPS':'暫時無法取得位置';showSensors()},{enableHighAccuracy:true,maximumAge:1000,timeout:12000})}
function smooth(t){cancelAnimationFrame(motionFrame);if(t!==generation||source!=='live')return;
 if(source==='live')return;if(last&&mode!=='existing'){if(performance.now()-timeLast>390){gpu.clear()}else if(last.orientation)repaint()}motionFrame=requestAnimationFrame(()=>smooth(t))}
let detail='';
function detailFocus(s){const c=center(s),a=center(Math.max(-10,s-.4)),b=center(Math.min(139,s+.4)),dx=b[0]-a[0],dz=b[2]-a[2],d=Math.hypot(dx,dz)||1;return [c[0]-dz/d*1.28,c[1]+(detail==='cut' ? -.18 : .05),c[2]+dx/d*1.28]}
function startDrain(which='surface'){if(!office||!gpu||!meta)return;station=62.5;mode='built';$('chain').value=station;angle=-.42;zoom=5;pitch=.76;orbit();setDetail(which)}
function setDetail(which){if(!office)return;detail=which;$('under').hidden=!which;$('under').innerHTML=which==='cut'?'<small>回地表</small>':'<small>地下構造</small>';$('under').setAttribute('aria-pressed',String(which==='cut'));if(which)msg(which==='cut'?'地下排水示意 · 格柵下方為集水井，扁管通往住家側既有水溝':'地表排水 · 路緣格柵收水，住家側為同鋪面化妝蓋板');repaint()}
let stationFrame=0;
if($('southView'))$('southView').onclick=()=>{if(!southStations)return;station=230.4;$('chain').value=station;frameStop(station);orbit('全段 3D 預覽 · 拖曳可旋轉')};
function updateStation(){station=$('chain').valueAsNumber;if(!stationFrame)stationFrame=requestAnimationFrame(()=>{stationFrame=0;if(source==='model')repaint()})}
function release(){endManual();align.hidden=true;stopLock();motion.off();motionNote='';gpsStop();geoAuto=false;detail='';$('under').hidden=true;cancelAnimationFrame(stationFrame);stationFrame=0;generation++;isDemo=false;cancelAnimationFrame(raf);matte(null);$('pause').hidden=true;clearTimeout(tickID);v.onloadedmetadata=v.onerror=v.onended=null;v.pause();if(stream)stream.getTracks().forEach(t=>t.stop());stream=null;v.srcObject=null;if(v.hasAttribute('src')){v.removeAttribute('src');v.load()}if(url){URL.revokeObjectURL(url);url=''}last=null;gpu?.clear()}
function orbit(reason){release();source='model';v.hidden=true;if(mode==='existing')mode='built';$('travel').hidden=false;$('scrubBox').hidden=true;markModes();msg(reason||'全段 3D 預覽 · 拖曳旋轉，＋ 可看鋪面細節');repaint()}
function markModes(){document.querySelectorAll('[data-mode]').forEach(b=>{b.disabled=b.dataset.mode==='existing'&&source==='model';b.title=b.disabled?'現況請使用案場實拍或相機':'';b.setAttribute('aria-pressed',String((source==='model'&&mode==='existing'?'built':mode)===b.dataset.mode))})}
function demoFrame(t){if(t!==generation)return;if(demo&&v.readyState>=2&&!v.seeking){const i=Math.min(demo.rows.length-1,Math.floor(v.currentTime*demo.fps)),[T,polys]=demo.rows[i],w=v.videoWidth,h=v.videoHeight,unit=Math.max(w,h)/368;const d=audit?.photos.v09;if(!d||d.state!=='local'){gpu.clear();matte(null);msg('此示範沒有可核對的放樣點');return}last={m:{f:registeredFrame(demo.f,d,d.clipP),T},gate:d.gate,s:{w,h,unit,dx:(368-w/unit)/2,dy:(207-h/unit)/2}};timeLast=performance.now();repaint();matte(polys);msg('車庫實拍 · 藍漆旁局部示意 · '+({built:'深灰刷毛混凝土',paint:'1.5 m 綠底白邊',existing:'施工前現況'})[mode]);$('scrub').max=v.duration;$('scrub').value=v.currentTime}else{gpu.clear();matte(null)}raf=requestAnimationFrame(()=>demoFrame(t))}
// The two field paint marks have fixed identities. A single visible mark may
// continue only its own corner; a lost observation never keeps a success label.
function drawField(group,sample,camera,now,k,fallbackEye,fallbackBasis,groundY,fresh=true) {
  if(registrationEpoch!==sample.epoch||registration&&registration.groupId!==group.id){
    registration=null;registrationEpoch=sample.epoch;fieldObserved=false;poseBias=null;visualAt=0;detector.clear()
  }
  const prior=FieldRegistration.predict(registration,sample,now,gps,groundY);
  if(fresh&&now-visualAt>=100){
    visualAt=now;
    let hit=null;
    try{hit=detector.read(v,camera.width,camera.height,sample,now)}catch{}
    visual=hit;
    if(!hit?.sameFrame){
      const found=FieldRegistration.solve({group,hit,basis:FieldRegistration.cameraBasis(sample),camera,gps,prior,absolute:sample.absolute,
        calibratedHeight:fieldHeight?.groupId===group.id?fieldHeight.height:null});
      fieldObserved=FieldRegistration.acceptUpdate(found,prior);
      if(fieldObserved){
        registration=FieldRegistration.anchor(found,sample,hit.observedAt??now,gps,groundY);
        if(found.kind==='pair')fieldHeight={groupId:group.id,height:found.height};
      }
    }
  }
  const pose=FieldRegistration.predict(registration,sample,now,gps,groundY);
  const eye=pose?.eye||fallbackEye,basis=pose?.basis||fallbackBasis;
  if(mode==='existing')gpu.clear();
  else gpu.draw(FieldRegistration.projection(eye,basis,camera),mode,.88,false,null,null,false,group.zone);
  const observed=fresh&&pose&&fieldObserved&&pose.observedAge<=450;
  const label=!fresh?'姿態暫停 · 位置估計':observed?(pose.kind==='pair'?'雙藍漆外角對位':pose.anchors[0]==='white-line-turn'?'白線外藍漆對位（單點估計）':'慢字藍漆對位（單點估計）'):pose?'保留對位 · 姿態追蹤（估計）':'GPS＋姿態估計 · 搜尋藍漆';
  msg('里程定位 · B0+'+Math.round(k)+' · '+label);
}
function track(t){if(manual)return;if(t!==generation)return;if(source==='live'){last=null;automatic=null;try{if(gps&&!gps.offSite&&nearest!=null&&v.readyState>=2){const W=cv.clientWidth,H=cv.clientHeight,camera=FieldRegistration.intrinsics(W,H,v.videoWidth,v.videoHeight),f=camera.f,sampleNow=motion.sample(performance.now()),sample=sampleNow?.kind==='orientation'?sampleNow:lastOrientation,k=nearest,five=k>=136,C=center(k),A=center(Math.max(five?136:-10,k-.6)),B=center(Math.min(five?276.4:135.99,k+.6)),L=Math.hypot(B[0]-A[0],B[2]-A[2])||1,tx=(B[0]-A[0])/L,tz=(B[2]-A[2])/L,roadF=[-tx,0,-tz],roadX=[tz,0,-tx],offset=five?1.5:3.4,rawOffset=(gps.x-C[0])*roadX[0]+(gps.z-C[2])*roadX[2],lateral=five?Math.max(-3.5,Math.min(0,rawOffset)):Math.max(-offset-2.5,Math.min(-offset+2.5,rawOffset)),eye=[gps.x,C[1]+1.70,gps.z];let F=roadF,X=roadX,U=[0,1,0];const dot=(a,b)=>a.reduce((s,n,i)=>s+n*b[i],0),norm=v=>{const d=Math.hypot(...v)||1;return v.map(n=>n/d)},cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
if(sampleNow?.kind==='orientation')lastOrientation=sampleNow;if(sample?.kind!=='orientation'){gpu.clear();msg('等待初始俯仰與朝向感測');liveFrame=requestAnimationFrame(()=>track(t));return;}
if(sample?.kind==='orientation'){const r=sample.r,convert=i=>[r[i],r[6+i],-r[3+i]];F=norm(convert(2));X=norm(convert(0));U=norm(convert(1).map(n=>-n));if(!sample.absolute){const yaw=Math.atan2(F[0],-F[2]);if(relativeYaw===null)relativeYaw=Math.atan2(roadF[0],-roadF[2])-yaw;const rot=v=>[v[0]*Math.cos(relativeYaw)-v[2]*Math.sin(relativeYaw),v[1],v[0]*Math.sin(relativeYaw)+v[2]*Math.cos(relativeYaw)];F=rot(F);X=rot(X);U=rot(U)}}
const now=performance.now(),fieldGroup=fieldAnchors?.groups.find(g=>String(five?'5':'4')===g.zone&&k>=g.stationRange[0]&&k<=g.stationRange[1]);
if(fieldGroup){drawField(fieldGroup,sample,camera,now,k,eye,[F,X,U],C[1],sampleNow?.kind==='orientation');liveFrame=requestAnimationFrame(()=>track(t));return;}
registration=null;fieldObserved=false;if(poseBias&&(now-poseBias.at>450||poseBias.epoch!==sample.epoch))poseBias=null;let assist='GPS＋姿態估計';const forward=dot(F,roadF),dir=roadF.map(n=>n*(forward>=0?1:-1)),baseEye=eye.slice(),baseF=F.slice(),baseX=X.slice(),baseU=U.slice();
function basis(yaw,pitch){const co=Math.cos(yaw),si=Math.sin(yaw),rot=v=>[co*v[0]+si*v[2],v[1],-si*v[0]+co*v[2]],a=rot(baseF),b=rot(baseX),u=rot(baseU);return [norm(a.map((n,i)=>n*Math.cos(pitch)+u[i]*Math.sin(pitch))),b,norm(u.map((n,i)=>n*Math.cos(pitch)-a[i]*Math.sin(pitch)))]}
if(sampleNow?.kind==='orientation'&&now-visualAt>100){visualAt=now;let hit=null;try{hit=detector.read(v,W,H,sample,now)}catch{}if(hit?.sameFrame)hit=null;visual=hit;
 const blue=hit?.pts?.[0]||hit?.ring,l=hit?.line,scale=400/Math.max(W,H),marks=Object.values(audit?.photos||{}).filter(p=>p.state==='local'&&p.center&&Math.abs(p.station-k)<Math.max(9,Math.min(20,gps.acc+6)));
 const project=(P,e,B)=>{const d=P.map((n,i)=>n-e[i]),z=dot(d,B[0]);return z>.25?[.5+f/W*dot(d,B[1])/z,.5-f/H*dot(d,B[2])/z]:null};
 const cornerZone=five&&k>=208&&k<=220,sa=cornerZone?center(219):null,sb=cornerZone?center(225):null,refDir=cornerZone?norm([sb[0]-sa[0],0,sb[2]-sa[2]]):dir,lineDir=dot(refDir,baseF)<0?refDir.map(n=>-n):refDir;const lineOK=l&&Math.abs(dot(lineDir,baseF))>.55&&Math.abs(l.a)<2.8;const widths=[2.8,2.3,2.4,2.3,2.3,2.3,2.3],j=Math.max(0,Math.min(5,Math.floor(k/20))),w=five?.85:widths[j]+(widths[j+1]-widths[j])*Math.max(0,Math.min(1,k/20-j));
 let best=null;const prior=poseBias&&Math.abs(k-poseBias.station)<(five?4:12)?poseBias:{yaw:0,pitch:0,dx:0,dz:0};
 function cost(yaw,pitch,dx,dz){const B=basis(yaw,pitch),e=[baseEye[0]+dx,baseEye[1],baseEye[2]+dz];let loss=.08*yaw*yaw+.5*pitch*pitch+.0006*(dx*dx+dz*dz),used=0,mark=null;
 if(lineOK){const z=dot(lineDir,B[0]);if(z>.15){const u=.5+f/W*dot(lineDir,B[1])/z,vv=.5-f/H*dot(lineDir,B[2])/z,ex=u-(l.a*vv*H*scale+l.b)/(W*scale);loss+=Math.min(.25,ex*ex)*.7;used++}}
 if(blue){const ray=B[0].map((n,i)=>n+(blue[0]-.5)*W/f*B[1][i]+(.5-blue[1])*H/f*B[2][i]);if(ray[1]<-.06){const d=(C[1]-e[1])/ray[1],g=e.map((n,i)=>n+d*ray[i]);let err=Infinity;const track=five?southStations:meta.stations;for(let i=1;i<track.length;i++){const p=track[i-1],q=track[i];if(Math.abs((p[0]+q[0])/2-k)>Math.max(15,gps.acc+8))continue;const t=norm([q[1]-p[1],0,q[3]-p[3]]),A=[p[1]-t[2]*w,p[2],p[3]+t[0]*w],D=[q[1]-p[1],q[2]-p[2],q[3]-p[3]],v=g.map((n,j)=>n-A[j]),u=Math.max(0,Math.min(1,dot(v,D)/(dot(D,D)||1)));err=Math.min(err,Math.hypot(v[0]-u*D[0],v[2]-u*D[2]));}if(Number.isFinite(err)){loss+=Math.min(16,err*err)*.08;used++}}}if(blue&&marks.length){let err=Infinity;for(const m of marks){const p=project(m.center,e,B);if(!p)continue;const q=(p[0]-blue[0])**2+(p[1]-blue[1])**2;if(q<err){err=q;mark=m}}if(Number.isFinite(err)){loss+=Math.min(.5,err)*2;used++}else loss+=1}
 return {yaw,pitch,dx,dz,loss,used,mark}}
 if(lineOK||blue){best=cost(prior.yaw,prior.pitch,prior.dx,prior.dz);for(const step of [1,.5,.25])for(let pass=0;pass<3;pass++){for(const [key,d] of [['yaw',.12],['dx',1.2],['dz',1.2]]){if(!blue&&['dx','dz'].includes(key))continue;for(const sign of [-1,1]){const p={...best,[key]:best[key]+sign*d*step};if(Math.abs(p.yaw)>.55||Math.abs(p.pitch)>.12||Math.hypot(p.dx,p.dz)>(five?2.5:Math.max(4,Math.min(12,gps.acc+3))))continue;const q=cost(p.yaw,p.pitch,p.dx,p.dz);if(q.loss<best.loss)best=q}}}if(best.used&&best.loss<.025){poseBias={yaw:prior.yaw*.35+best.yaw*.65,pitch:0,dx:prior.dx*.35+best.dx*.65,dz:prior.dz*.35+best.dz*.65,label:best.mark?'放樣點位置估計':blue?'藍漆邊界估計':'道路方向估計',at:now,station:k,epoch:sample.epoch}}}
}
if(poseBias&&Math.abs(k-poseBias.station)>(five?4:12))poseBias=null;if(poseBias){const B=basis(poseBias.yaw,0);[F,X,U]=B;eye[0]+=poseBias.dx;eye[2]+=poseBias.dz;assist=poseBias.label+'（估計）'}else if(visual?.ring||visual?.pts)assist+='＋藍漆已辨識';
const row=(v,k)=>[...v.map(n=>n*k),-k*v.reduce((sum,n,i)=>sum+n*eye[i],0)],q=row(F,1);if(mode==='existing')gpu.clear();else gpu.draw([row(X,2*f/W),row(U,2*f/H),q.map((n,i)=>i===3?n-.12:n),q],mode,.88,false,null,null,false,five?'5':'4');if(mode==='existing')gpu.clear();msg('里程定位 · B0+'+Math.round(nearest)+' · '+(sampleNow?.kind!=='orientation'?'姿態暫停':sample?.absolute?'羅盤朝向':'相對朝向')+' · '+assist+'（估計示意）')}else{gpu.clear();msg(gps?.offSite?'目前在工區外':'等待 GPS 里程定位')}}catch(e){gpu.clear();msg('里程模型暫時無法顯示')}liveFrame=requestAnimationFrame(()=>track(t));return;}try{if(v.readyState>=2&&v.videoWidth&&!v.seeking){const w=v.videoWidth,h=v.videoHeight,unit=Math.max(w,h)/368,dx=(368-w/unit)/2,dy=(207-h/unit)/2;gx.fillStyle='#303030';gx.fillRect(0,0,368,207);gx.drawImage(v,dx,dy,w/unit,h/unit);const g=source==='live'?gps:null;
 if(Math.abs(v.currentTime-mediaTime)>.85&&mediaTime>=0){pin.clear();last=null}mediaTime=v.currentTime;
 const rgba=gx.getImageData(0,0,368,207).data,now=performance.now(),features=matcher&&!g?.outside?GroundTrack.extract(rgba):null;
 const held=features&&pin.active?pin.follow(features,now):null;let m=null,checked=null;
 if(!held&&features){m=matcher(rgba,g,features);checked=m&&(!pin.active||checkedRow(m.f,audit)?.id===pin.id)?paintProjection(m,audit,rgba):null}
 const lock=held||(checked?pin.lock(m,checked,audit,meta):null);
 last=lock?{...lock,s:{w,h,unit,dx,dy},orientation:source==='live'?motion.sample(now):null}:null;timeLast=now;
 automatic=null;let hint='';
 if(!lock&&source==='live'){
  const hit=detector.read(v,cv.clientWidth,cv.clientHeight,motion.sample(now),now);
  if(!hit.pts)hint=hit.reason;
  else if(!g||nearest==null)hint='已找到藍圈，請允許定位以選擇路段';
  else if(g.offSite)hint='定位距路段較遠，請按定位重取';
  else {automatic={...hit,k:nearest};hint=(hit.following?'地面追蹤':'藍圈自動對位')+' · 約 B0+'+Math.round(nearest)+' · 位置及寬度為估計'}
 }
 if(hint)msg(hint);
 else if(lock){msg((held?'地面追蹤中':'藍漆位置吻合')+' · '+locality(lock.coord.station)+' · '+(mode==='existing'?'現況':'放樣點附近示意'))}
 else if(g?.offSite){msg('目前在工區外，可切換 3D 預覽')}
 else if(pin.active){msg('地面特徵不足，請將鏡頭轉回放樣點')}
 else if(m){msg('已辨識街景，請對準地面藍漆')}
 else msg(!matcher?'載入沿線地面特徵…':'街景尚未吻合，可按「點藍漆」手動對位');repaint();if(source==='trial')$('geo').textContent=trialText();if(source==='film'&&Number.isFinite(v.duration)){$('scrub').max=v.duration;$('scrub').value=v.currentTime}}else{last=null;gpu.clear()}}catch{automatic=null;last=null;gpu.clear();msg('暫時無法辨識畫面')}tickID=setTimeout(()=>track(t),125)}
async function play(kind,f){if(!gpu||!meta)return;release();const t=generation;source=kind;if(kind==='live'){motionNote='點「定位」可啟用俯仰感測';showSensors();motion.enable()}isDemo=kind==='film'&&!f;if(kind!=='live'){gpsStop();$('geo').textContent='';$('pause').hidden=false;$('pause').textContent='暫停'}v.hidden=false;$('travel').hidden=true;$('scrubBox').hidden=kind!=='film';markModes();msg(kind==='live'?'請允許使用後置相機':'載入案場試播');try{if(kind==='live'){if(!navigator.mediaDevices?.getUserMedia)throw Error('此裝置無法啟用後置相機');let st;try{st=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{exact:'environment'},width:{ideal:1280},height:{ideal:720}}})}catch(e){if(!['NotFoundError','OverconstrainedError'].includes(e.name))throw e;st=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'}}})}
 if(t!==generation){st.getTracks().forEach(k=>k.stop());return}const k=st.getVideoTracks()[0];if(k.getSettings().facingMode==='user'||/front|前置|facetime/i.test(k.label)){st.getTracks().forEach(k=>k.stop());throw Error('沒有後置鏡頭')}stream=st;k.onended=()=>{if(t===generation)orbit('相機中斷，已顯示模型')};v.srcObject=st;v.loop=false}else{v.loop=!f;v.src=kind==='trial'?'assets/field-check.mp4':f?(url=URL.createObjectURL(f)):'assets/office-v09.mp4';if(!f&&kind!=='trial')v.onloadedmetadata=()=>{if(t===generation)v.currentTime=1.75}}
 if(kind==='trial'){await loadMap();if(t!==generation)return;v.currentTime=0}await v.play();if(t!==generation)return;align.hidden=true;if(kind==='live'&&!geoAuto){geoAuto=true;gpsStart();smooth(t)}if(isDemo){if(!demo){const r=await fetch('assets/demo-poses.json');if(!r.ok)throw Error('示範檔未載入');demo=await r.json()}if(t!==generation)return;demoFrame(t)}else if(kind==='live'){loadMap().catch(()=>{});track(t)}else{try{await loadMap()}catch{if(t===generation&&!manual)msg("街景未載入，請按「點藍漆」");return}if(t!==generation||manual)return;track(t)}
 }catch(e){if(t!==generation)return;orbit((kind==='live'?'相機未能啟動':'試播未能啟動')+'，已顯示全段 3D 模型')}}
function trialText(){if(source!=='trial')return '';return v.currentTime<1.5?'試播・先用藍漆校正':v.currentTime<74/12?'試播・已移除影片色彩':'試播・路面已遮住'}
function panel(share){$('share').hidden=!share;$('tools').hidden=share;if(share){const u=new URL('https://ivan147896325-spec.github.io/fude-sidewalk-ar/route.html');u.hash='m='+mode;drawQR($('code'),u.href);$('url').value=u.href}dlg.showModal()}
$('pause').onclick=async()=>{if(!['film','trial'].includes(source))return;if(v.paused){try{await v.play()}catch{return}}else v.pause();$('pause').textContent=v.paused?'播放':'暫停'};
document.querySelectorAll('[data-at]').forEach(b=>b.onclick=()=>{if(detail){setDetail('');msg('全段 3D 預覽')}station=+b.dataset.at;$('chain').value=station;frameStop(station);repaint()});
$('trial').onclick=()=>{dlg.close();play('trial')};$('drainSpot').onclick=()=>{dlg.close();startDrain()};$('under').onclick=()=>setDetail(detail==='cut'?'surface':'cut');$('close').onclick=()=>dlg.close();$('qr').onclick=()=>panel(true);$('menu').onclick=()=>panel(false);$('gps').onclick=()=>{if(!meta)return;if(source!=='live'){play('live');if(source==='live')motion.enable();return}stopLock();gpu.clear();msg('重新取得 GPS 里程，請朝北、住家在右');motion.enable();gpsStart();track(generation)};$('cam').onclick=()=>play('live');$('model').onclick=()=>orbit();$('sample').onclick=()=>{dlg.close();play('film')};$('file').onchange=e=>{const f=e.target.files[0];if(f){dlg.close();play('film',f)}e.target.value=''};$('scrub').oninput=()=>{if(source==='film'){pin.clear();last=null;mediaTime=-1;gpu.clear();v.currentTime=+$('scrub').value}};$('chain').oninput=updateStation;$('zoomIn').onclick=()=>{zoom=Math.max(3,zoom*.71);repaint()};$('zoomOut').onclick=()=>{zoom=Math.min(150,zoom*1.41);repaint()};document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{mode=b.dataset.mode;if(detail&&mode==='paint'){setDetail('');msg('1.5 m 標線型比較方案')}if(isDemo)matte(null);markModes();repaint()});
 let ptr=null;cv.onpointerdown=e=>{if(source!=='model')return;ptr=[e.clientX,e.clientY];cv.setPointerCapture(e.pointerId)};cv.onpointermove=e=>{if(!ptr)return;angle-=(e.clientX-ptr[0])*.013;pitch=Math.max(.1,Math.min(1.48,pitch+(e.clientY-ptr[1])*.008));ptr=[e.clientX,e.clientY];repaint()};cv.onlostpointercapture=()=>ptr=null;function turned(){if(manual){manual.pts=[];drawPin();return}if(source==='live'){stopLock();gpu?.clear();msg('已轉換螢幕方向，重新顯示里程模型');track(generation)}else repaint()}window.addEventListener('orientationchange',turned);window.addEventListener('resize',repaint);window.addEventListener('pagehide',()=>{release();gpsStop()});document.addEventListener('visibilitychange',()=>{if(document.hidden&&source==='live'){orbit('相機已暫停，點相機恢復');gpsStop();geoAuto=false}});
 (async()=>{try{[gpu,southStations,meta,audit,fieldAnchors]=await Promise.all([makeRoadGL(cv,'assets/walk45.glb?v=19'),fetch('assets/w5-stations.json?v=19').then(r=>r.json()),fetch('assets/corridor-meta.json').then(r=>r.json()),Promise.all([paintAudit(),fetch('assets/frontage-span.json?v=7').then(r=>r.ok?r.json():null).catch(()=>null)]).then(([a,sp])=>({...a,live:sp?.live||{}})),fetch('assets/field-anchors.json?v=43').then(r=>{if(!r.ok)throw Error('放樣控制點未載入');return r.json()})]);frameStop(station);$('chain').value=station;markModes();if(office&&params.get('trial')==='1')play('trial');else if(params.get('detail')==='drain'){if(office)startDrain();else orbit()}else if(params.get('preview')==='1')orbit();else if(params.get('demo')==='1'){if(office)play('film');else orbit()}else play('live')}catch(e){msg('模型載入失敗，請檢查網路並重新整理。');$('cam').disabled=$('gps').disabled=$('model').disabled=true}})()
})();



