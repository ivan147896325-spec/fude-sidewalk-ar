/* Optional visual registration for a return visit to the SAME keyframe. */
(()=>{if(!window.walkView)return;
 const btn=document.createElement('button');btn.className='underlink';btn.id='camOpen';btn.innerHTML='<svg><use href="#i-camera"/></svg>現場相機對位';document.querySelector('#contextOpen').after(btn);
 const d=document.createElement('dialog');d.id='camDialog';d.innerHTML='<div class="dialog-head"><p class="eyebrow plain">現場相機</p><button id="camClose" aria-label="關閉"><svg><use href="#i-close"/></svg></button></div><h2>對準同一處門前</h2><p id="camHint"></p><div class="cstage"><video playsinline autoplay muted></video><canvas></canvas></div><div class="cam-controls"><button id="startCam" class="primary">開啟後置相機</button><button id="camRef">看參考照片</button></div><p class="cam-note">站在人行空間，橫向持機，用 1× 對準相同地面與地標。辨識不足時會收起模型。人車可能遮住畫面，請停在安全位置比較。</p>';document.body.append(d);
 const q=x=>d.querySelector(x),vid=q('video'),can=q('canvas'),g=can.getContext('2d'),small=document.createElement('canvas');small.width=GroundTrack.W;small.height=GroundTrack.H;const sg=small.getContext('2d',{willReadFrequently:true});
 let stream=null,ref=null,fpts=[],timer=0,epoch=0,hold=false,scene=null,mode=null;
 function hint(s){q('#camHint').textContent=s}
 function end(){epoch++;clearTimeout(timer);if(stream)stream.getTracks().forEach(t=>t.stop());stream=null;vid.srcObject=null;g.clearRect(0,0,can.width,can.height);q('#startCam').hidden=false}
 d.onclose=end;q('#camClose').onclick=()=>d.close();
 function sample(im,w,h){let ar=w/h,rt=small.width/small.height,cw=w,ch=h;if(ar>rt)cw=h*rt;else ch=w/rt;sg.drawImage(im,(w-cw)/2,(h-ch)/2,cw,ch,0,0,small.width,small.height);return sg.getImageData(0,0,small.width,small.height).data}
 function showRef(){can.width=960;can.height=540;if(ref?.complete&&ref.naturalWidth)g.drawImage(ref,0,0,960,540)}
 btn.onclick=()=>{scene=walkView.scene;mode=walkView.mode==='paint'?'paint':'built';hold=false;ref=new Image();ref.onload=showRef;ref.src=scene.image;q('#camRef').textContent='看參考照片';d.showModal();hint(scene.title+' ／ '+(mode==='paint'?'1.5 m 標線型':'實體人行道')+'。請先比對下方參考照片。');if(!navigator.mediaDevices?.getUserMedia){q('#startCam').disabled=true;hint('此環境無法使用相機。請以手機瀏覽器開啟 HTTPS 網址，或使用網頁內的實景視點。')}};
 q('#camRef').onclick=()=>{if(!stream){showRef();return}hold=!hold;q('#camRef').textContent=hold?'返回相機':'看參考照片';if(hold){showRef();hint('參考照片。返回相機後將重新比對。')}};
 function proj(point){let [x,y,z]=point,op=scene.optics,f=op.f,src=scene.quad,ground=p=>{let ray=[(p[0]-640)/f,(p[1]-360)/f,1],scale=op.height/ray.reduce((sum,v,i)=>sum+v*op.normal[i],0);return ray.map(v=>v*scale)},p=ground(src[0]),a=ground(src[1]),b=ground(src[3]),vec=(u,v)=>{let d=u.map((n,i)=>n-v[i]),l=Math.hypot(...d);return d.map(n=>n/l)};a=vec(a,p);b=vec(b,p);p=p.map((v,i)=>v+a[i]*x+b[i]*y-op.normal[i]*z);return [(640+f*p[0]/p[2])/1280,(360+f*p[1]/p[2])/720]}
 function frame(t){
  if(!stream||epoch!==t)return;
  if(!hold&&vid.readyState>=2){
   g.clearRect(0,0,can.width,can.height);let pts=GroundTrack.extract(sample(vid,vid.videoWidth,vid.videoHeight)),m=GroundTrack.match(fpts,pts);
   if(m){for(const face of sectionMesh(scene,mode)){if(face.m==='side'||face.m==='asphalt')continue;g.beginPath();for(const [i,v] of face.v.entries()){const a=GroundTrack.trans(m.T,...proj(v));if(i)g.lineTo(a[0]*can.width,a[1]*can.height);else g.moveTo(a[0]*can.width,a[1]*can.height)}g.closePath();g.globalAlpha=.83;g.fillStyle=MAT[face.m];g.fill()}g.globalAlpha=1;hint('已辨識地面，顯示'+(mode==='paint'?'1.5 m 標線方案。':'實體方案。'))}
   else hint('尋找相同地面特徵。請靠近參考視點並調整方向。');
  }
  timer=setTimeout(()=>frame(t),100)
 }
 q('#startCam').onclick=async()=>{end();let t=epoch;q('#startCam').hidden=true;hint('正在開啟後置相機…');try{
  if(!ref.complete||!ref.naturalWidth)await ref.decode();
  const scale=p=>[p[0]/1280*GroundTrack.W,p[1]/720*GroundTrack.H],poly=scene.quad.map(scale),oc=scene.occluders.map(p=>p.map(scale));
  fpts=GroundTrack.extract(sample(ref,ref.naturalWidth,ref.naturalHeight),(x,y)=>GroundTrack.inside(x,y,poly)&&!oc.some(p=>GroundTrack.inside(x,y,p)));
  const st=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720},aspectRatio:{ideal:16/9}},audio:false});
  if(t!==epoch||!d.open){st.getTracks().forEach(k=>k.stop());return}stream=st;vid.srcObject=st;await vid.play();can.width=960;can.height=540;frame(t)
 }catch(e){if(t!==epoch||!d.open)return;end();showRef();hint(e.name==='NotAllowedError'?'相機權限未開啟，仍可用參考街景比較。':'相機無法使用，請確認瀏覽器權限及鏡頭狀態。')}};
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&d.open){end();showRef();hint('相機已暫停。返回現場時可重新開啟。')}});
})();
