/* Full-screen camera. Feature coordinates and the display share the same crop transform. */
function createFieldCamera({video,overlay,onState,onTracking}){
 const G=GroundTrack,W=G.W,H=G.H,scratch=document.createElement('canvas');scratch.width=W;scratch.height=H;
 const sg=scratch.getContext('2d',{willReadFrequently:true}),ctx=overlay.getContext('2d');
 let getTestFrame=null,generation=0,frameTimer=0,stream=null,scene=null,mode='built',refs=[],mesh=[],refTicket=0,refOK=false,running=false;
 function clear(){ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,overlay.width,overlay.height)}
 function stop(){getTestFrame=null;generation++;clearTimeout(frameTimer);running=false;if(stream){stream.getTracks().forEach(t=>{t.onended=null;t.stop()});stream=null}video.pause();video.srcObject=null;clear()}
 function sample(im,w,h){
  const unit=Math.max(w,h)/W,dx=(W-w/unit)/2,dy=(H-h/unit)/2;sg.fillStyle='#303030';sg.fillRect(0,0,W,H);
  sg.drawImage(im,dx,dy,w/unit,h/unit);return {data:sg.getImageData(0,0,W,H).data,unit,dx,dy}
 }
 const vsub=(a,b)=>{const d=a.map((v,i)=>v-b[i]),l=Math.hypot(...d);return d.map(v=>v/l)};
 function geometry(){
  if(!scene||mode==='existing'){mesh=[];return}
  const {normal:n,f,height}=scene.optics;const ground=([x,y])=>{let ray=[(x-640)/f,(y-360)/f,1],k=height/ray.reduce((s,v,i)=>s+v*n[i],0);return ray.map(v=>v*k)};
  const p=ground(scene.quad[0]),ax=vsub(ground(scene.quad[1]),p),ay=vsub(ground(scene.quad[3]),p);
  mesh=sectionMesh(scene,mode).filter(face=>!['side','asphalt'].includes(face.m)).map(face=>({m:face.m,v:face.v.map(([x,y,z])=>{const pos=p.map((v,i)=>v+ax[i]*x+ay[i]*y-n[i]*z);return [(640+f*pos[0]/pos[2])/1280,(360+f*pos[1]/pos[2])/720]})}));
 }
 function select(s,m){const changed=s!==scene;scene=s;mode=m;clear();geometry();
  if(changed){refs=[];refOK=false;const ticket=++refTicket,im=new Image();im.onload=()=>{if(ticket!==refTicket)return;const cv=p=>[p[0]*W/1280,p[1]*H/720],poly=s.quad.map(cv),oc=s.occluders.map(q=>q.map(cv));refs=G.extract(sample(im,im.naturalWidth,im.naturalHeight).data,(x,y)=>G.inside(x,y,poly)&&!oc.some(q=>G.inside(x,y,q)));refOK=true};im.onerror=()=>{if(ticket===refTicket){refOK=false;refs=[];if(running)onTracking('無法載入對位參考')}};im.src=s.image}
  if(running)onTracking(m==='existing'?'僅顯示現況':'尋找地面特徵')
 }
 function tick(t){
  if(t!==generation||!running)return;
  const frame=getTestFrame?getTestFrame():(video.readyState>=2&&video.videoWidth&&video.videoHeight?{im:video,w:video.videoWidth,h:video.videoHeight}:null);
  if(frame){
   const cw=overlay.clientWidth,ch=overlay.clientHeight,dpr=Math.min(devicePixelRatio||1,2);
   if(cw&&ch){if(overlay.width!==Math.round(cw*dpr)||overlay.height!==Math.round(ch*dpr)){overlay.width=Math.round(cw*dpr);overlay.height=Math.round(ch*dpr)}clear();
    if(mode==='existing')onTracking('僅顯示現況');
    else if(refOK&&refs.length>=12){try{
     const {im,w:vw,h:vh}=frame,{data,unit,dx,dy}=sample(im,vw,vh);
     const pts=G.extract(data),matched=G.match(refs,pts);
     if(matched){const k=Math.max(cw/vw,ch/vh),ox=(cw-vw*k)/2,oy=(ch-vh*k)/2;ctx.setTransform(dpr,0,0,dpr,0,0);ctx.globalAlpha=.84;
      for(const face of mesh){const pts=face.v.map(p=>{const [u,v]=G.trans(matched.T,...p);return [ox+(u*W-dx)*unit*k,oy+(v*H-dy)*unit*k]});if(pts.some(p=>!p.every(Number.isFinite)))continue;ctx.beginPath();pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fillStyle=MAT[face.m];ctx.fill()}
      ctx.globalAlpha=1;onTracking('已對位')
     }else onTracking('尋找地面特徵')
    }catch{clear();onTracking('暫時無法對位')}}
    else onTracking('等候對位參考')
   }
  }
  if(!frame){clear();if(getTestFrame)onTracking('等待測試畫面')}
  frameTimer=setTimeout(()=>tick(t),125)
 }
 async function start(){
  stop();const t=generation;onState('starting','請允許取用相機，或點右側「街景」。');
  if(!navigator.mediaDevices?.getUserMedia){onState('failed','此瀏覽器無法開啟相機，可改用 Safari 或 Chrome。');return}
  const dims={width:{ideal:1280},height:{ideal:720}};let st;
  try{
   try{st=await navigator.mediaDevices.getUserMedia({audio:false,video:{...dims,facingMode:{exact:'environment'}}})}
   catch(e){if(t!==generation)return;if(e.name!=='OverconstrainedError'&&e.name!=='NotFoundError')throw e;st=await navigator.mediaDevices.getUserMedia({audio:false,video:{...dims,facingMode:{ideal:'environment'}}})}
   if(t!==generation){st.getTracks().forEach(k=>k.stop());return}
   const track=st.getVideoTracks()[0],settings=track?.getSettings?.()||{};
   if(!track||settings.facingMode==='user'||(!settings.facingMode&&/front|facetime|前置|前方/i.test(track.label||''))){st.getTracks().forEach(k=>k.stop());throw Object.assign(Error('front'),{name:'NoRearCamera'})}
   stream=st;video.srcObject=st;video.muted=true;video.playsInline=true;await video.play();
   if(t!==generation)return;track.onended=()=>{if(t!==generation)return;stop();onState('failed','相機連線中斷，可重新開啟。')};
   running=true;onState('live',settings.facingMode==='environment'?'即時後置相機':'即時相機');tick(t)
  }catch(e){if(t!==generation)return;stop();let msg=({NotAllowedError:'相機未獲授權。可允許相機後重試。',NotFoundError:'此裝置未找到可用相機。',NoRearCamera:'未找到後置相機。',NotReadableError:'相機正被其他程式使用。',AbortError:'相機啟動中斷，可再試一次。'})[e.name]||'相機無法啟動，可重新開啟。';onState('failed',msg)}
 }
 function test(frameProvider){stop();getTestFrame=frameProvider;running=true;onState('test','');tick(generation)}
 return {select,start,stop,test}
}