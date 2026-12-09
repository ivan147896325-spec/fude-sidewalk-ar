'use strict';
// A fixed design-space origin and directly matched ground features. No dead reckoning from GPS.
const FieldPin=(()=>{
 const I=[1,0,0,0,1,0,0,0,1],mul=(a,b)=>Array.from({length:9},(_,i)=>{let k=(i/3|0)*3,c=i%3;return a[k]*b[c]+a[k+1]*b[c+3]+a[k+2]*b[c+6]}),tr=a=>[a[0],a[3],a[6],a[1],a[4],a[7],a[2],a[5],a[8]],rad=Math.PI/180;
 const RX=a=>[1,0,0,0,Math.cos(a),-Math.sin(a),0,Math.sin(a),Math.cos(a)],RY=a=>[Math.cos(a),0,Math.sin(a),0,1,0,-Math.sin(a),0,Math.cos(a)],RZ=a=>[Math.cos(a),-Math.sin(a),0,Math.sin(a),Math.cos(a),0,0,0,1];
 // Device axes stay in the natural (portrait) frame. Columns of this matrix
 // are screen-camera right/down/forward expressed in east/north/up.
 // W3C deviceorientation uses intrinsic Z-X'-Y'' rotations, not yaw/pitch/roll.
 function attitude(a,b,g,screen){if(![a,b,g,screen].every(Number.isFinite))return null;return [RZ(a*rad),RX(b*rad),RY(g*rad),RZ(-screen*rad),[1,0,0,0,-1,0,0,0,-1]].reduce(mul)}
 function rotation(ref,now,T,at){
  if(!ref||!now||ref.screen!==now.screen||ref.kind!==now.kind||ref.epoch!==now.epoch||now.t<ref.t||at-now.t>230||at-ref.t>380)return null;
  const R=mul(tr(now.r),ref.r),cos=(R[0]+R[4]+R[8]-1)/2;if(!Number.isFinite(cos)||cos<Math.cos(9*rad))return null;
  const u=.73,v=.73*368/207,K=[u,0,.5,0,v,.5,0,0,1],Ki=[1/u,0,-.5/u,0,1/v,-.5/v,0,0,1],B=mul(mul(mul(K,R),Ki),T);if(Math.abs(B[8])<.01)return null;return B.map(x=>x/B[8]);
 }
 function increment(x,y,z,seconds){const n=Math.hypot(x,y,z),t=n*rad*seconds;if(!n)return I.slice();x/=n;y/=n;z/=n;const c=Math.cos(t),s=Math.sin(t),h=1-c;return [c+x*x*h,x*y*h-z*s,x*z*h+y*s,y*x*h+z*s,c+y*y*h,y*z*h-x*s,z*x*h-y*s,z*y*h+x*s,c+z*z*h]}
 function sensor(onChange){
  let active=false,sub=false,latest=null,absoluteLatest=null,rate=null,serial=0,timer=0,acc=I.slice(),prev=null,epoch=0;
  const angle=()=>window.screen?.orientation?.angle??window.orientation??0;
  function got(){if(!sub){sub=true;clearTimeout(timer);onChange?.('轉向輔助已啟用')}}
  const recv=e=>{
   if(!active)return;
   const screen=angle(),accuracy=Number.isFinite(e.webkitCompassAccuracy)?e.webkitCompassAccuracy:null;
   // WebKit reports heading 0 with accuracy -1 when no compass is available.
   // That is not a north reference and must not override a relative attitude.
   const compass=Number.isFinite(e.webkitCompassHeading)&&e.webkitCompassHeading>=0&&e.webkitCompassHeading<360&&(accuracy===null||accuracy>=0)?e.webkitCompassHeading:null;
   const absolute=e.absolute===true||e.type==='deviceorientationabsolute';
   let r=attitude(e.alpha,e.beta,e.gamma,screen);if(!r)return;
   if(compass!==null){
    // CLLocationManager's heading is relative to the physical top of the
    // device, not the top after a CSS/screen rotation. Use the natural frame
    // to measure its heading, then rotate the entire camera basis together.
    const natural=attitude(e.alpha,e.beta,e.gamma,0),top=[-natural[1],-natural[4]],heading=Math.atan2(top[0],top[1]),target=compass*rad;
    if(Math.hypot(...top)>.15)r=mul(RZ(heading-target),r);
    else r=attitude(360-compass,e.beta,e.gamma,screen);
   }
   const north=compass!==null||absolute;
   latest={r,kind:'orientation',absolute:north,screen,t:performance.now(),source:e.type,epoch:serial+':'+e.type+':'+(north?'north':'relative'),headingAccuracy:compass!==null?accuracy:null};
   // Some browsers emit relative and absolute events interleaved. A later
   // relative event must not replace a still-fresh north-referenced sample.
   if(north)absoluteLatest=latest;
   else if(absoluteLatest?.source===e.type)absoluteLatest=null;
   got();
  };
  const raw=e=>{if(!active||!e.rotationRate)return;const {alpha:z,beta:x,gamma:y}=e.rotationRate,t=performance.now();if(![x,y,z].every(Number.isFinite)||Math.hypot(x,y,z)>450){prev=null;rate=null;epoch++;return}const dt=prev?(t-prev.t)/1000:0;
   if(!prev||dt<=0||dt>.15||prev.screen!==angle()){acc=I.slice();epoch++}
   else acc=mul(acc,increment((prev.x+x)/2,(prev.y+y)/2,(prev.z+z)/2,dt));
   prev={x,y,z,t,screen:angle()};rate={r:mul(acc,attitude(0,0,0,angle())),screen:angle(),kind:'rate',epoch,t};got()};
  function off(){serial++;clearTimeout(timer);window.removeEventListener('deviceorientation',recv);window.removeEventListener('deviceorientationabsolute',recv);window.removeEventListener('devicemotion',raw);active=sub=false;latest=absoluteLatest=rate=prev=null;acc=I.slice();epoch++}
  function permitted(C){if(!C)return Promise.resolve(false);try{return typeof C.requestPermission==='function'?Promise.resolve(C.requestPermission()).then(v=>v==='granted',()=>false):Promise.resolve(true)}catch{return Promise.resolve(false)}}
  async function enable(){if(active)return;const D=window.DeviceOrientationEvent,M=window.DeviceMotionEvent,key=++serial;if(!D&&!M){onChange?.('此裝置沒有方向感測，可切換 3D 預覽');return}
   const [orient,rates]=await Promise.all([permitted(D),permitted(M)]);if(key!==serial)return;if(!orient&&!rates){onChange?.('點「定位」啟用方向感測');return}
   active=true;if(orient){window.addEventListener('deviceorientation',recv);window.addEventListener('deviceorientationabsolute',recv);}if(rates)window.addEventListener('devicemotion',raw);
   timer=setTimeout(()=>{if(active&&!sub)onChange?.('尚未收到俯仰與朝向資料')},1800)}
  return {enable,off,sample(t){return [absoluteLatest,latest,rate].find(s=>s&&s.screen===angle()&&t>=s.t&&t-s.t<230)||null}}
 }
 function supported(match,p){
  if(!match||match.count<15||!p)return false;
  const point=GroundTrack.trans(match.T,...p);if(!point.every(Number.isFinite)||point.some(v=>v<-.12||v>1.12))return false;
  const ins=match.inliers||[];const close=ins.filter(([x,y])=>Math.hypot((x-p[0])*368,(y-p[1])*207)<100);
  // Disallow single-edge matches and extrapolation far outside the supported pavement.
  if(close.length<5)return false;
  return [0,1].every((k)=>{let a=close.map(z=>z[k]);return p[k]>=Math.min(...a)-.085&&p[k]<=Math.max(...a)+.085})
 }
 const survey=(d,meta)=>({east:meta.originEN[0]+d.center[0],north:meta.originEN[1]-d.center[2],z:meta.datum+d.center[1],station:d.station});
 function tracker(){
  let pin=null,miss=0,bank=new Map();
  return {index(index,audit){bank.clear();for(const f of index.frames){const row=checkedRow(f,audit);if(!row)continue;const d=audit.photos[row.id];if(d?.state!=='local')continue;const refs=bank.get(row.id)||[];refs.push({f:pinFrame(f,d,row),p:row.p});bank.set(row.id,refs)}},clear(){pin=null;miss=0},get active(){return !!pin},get id(){return pin?.id},
   lock(m,checked,a,meta){const row=checkedRow(m.f,a),d=a.photos[row.id];pin={id:row.id,coord:survey(row.center?row:d,meta),f:checked.m.f,gate:row.gate||d.gate,p:row.p};miss=0;return {m:checked.m,gate:pin.gate,coord:pin.coord}},
   follow(pts,clock){if(!pin)return null;const other=(bank.get(pin.id)||[]).filter(a=>a.f.j!==pin.f.j).sort((a,b)=>Math.abs(a.f.j-pin.f.j)-Math.abs(b.f.j-pin.f.j));let ok=null,r=null;for(const a of [{f:pin.f,p:pin.p},...other.slice(0,4)]){r=GroundTrack.match(a.f.refs,pts);if(supported(r,a.p)){ok=a;break}}if(!ok){if(!miss)miss=clock;if(clock-miss>1800)this.clear();return null}pin.f=ok.f;pin.p=ok.p;miss=0;return {m:{f:pin.f,T:r.T},gate:pin.gate,coord:pin.coord}}
  }
 }
 return {tracker,sensor,rotation,attitude,increment,supported,survey};
})();
