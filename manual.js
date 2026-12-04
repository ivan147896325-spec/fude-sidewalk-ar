function createManual($,scene,mode,notice){
 const c=$('manualPlane'),g=c.getContext('2d'),bar=$('manualBar'),v=document.createElement('video');v.muted=true;v.playsInline=true;
 let active=false,locked=false,bg=null,stream=null,serial=0,drag=null,p,raf=0,url='',label='';
 const initial=()=>[[.18,.69],[.79,.74],[.63,.32],[.40,.31]];
 function stop(){serial++;if(stream)stream.getTracks().forEach(t=>t.stop());stream=null;v.srcObject=null;cancelAnimationFrame(raf);if(url)URL.revokeObjectURL(url);url=''}
 function status(msg){notice(msg||label+(locked?' · 已固定在畫面，移動鏡頭不會跟隨':' · 拖「角」到頂點，沿兩邊調「寬」「長」，再調「遠」修透視。'))}
 function controls(){bar.hidden=c.hidden=!active;$('manualLock').textContent=locked?'調整':'固定';$('manualSnap').hidden=!stream;$('manualCam').hidden=!!stream;c.style.pointerEvents=locked?'none':'auto';status()}
 function photo(src,local=false){stop();const t=serial,im=new Image();if(local)url=src;im.onload=()=>{if(t!==serial)return;bg=im;label=local?'自選照片':'參考街景';controls();draw()};im.onerror=()=>{if(t===serial)status('無法讀取照片，請選 JPEG 或 PNG。')};im.src=src;controls()}
 function enter(useCurrent){active=true;locked=false;p=initial();const f=useCurrent&&useCurrent();if(f){stop();const a=document.createElement('canvas');a.width=f.w;a.height=f.h;a.getContext('2d').drawImage(f.im,0,0);bg=a;label='試播定格';controls()}else photo(scene().image);draw()}
 function leave(){active=false;stop();bg=null;drag=null;bar.hidden=c.hidden=true}
 async function cam(){stop();const t=serial;status('請允許相機，對準桌角或地面。');try{const s=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'}}});if(t!==serial){s.getTracks().forEach(k=>k.stop());return}stream=s;v.srcObject=s;await v.play();if(t!==serial)return;bg=v;label='辦公室相機 · 可按定格';controls();function loop(){if(!stream)return;draw();raf=requestAnimationFrame(loop)}loop()}catch{if(t===serial){stop();controls();status('無法開啟相機，可選照片或使用街景。')}}}
 function snap(){if(!stream||!v.videoWidth)return;const a=document.createElement('canvas');a.width=v.videoWidth;a.height=v.videoHeight;a.getContext('2d').drawImage(v,0,0);bg=a;stop();label='相機定格';controls();draw()}
 const valid=q=>{const z=q.map((a,i)=>{const b=q[(i+1)%4],d=q[(i+2)%4];return (b[0]-a[0])*(d[1]-b[1])-(b[1]-a[1])*(d[0]-b[0])});return z.every(x=>x>.001)||z.every(x=>x<-.001)};
 function draw(){if(!active)return;const w=c.clientWidth,h=c.clientHeight,r=Math.min(devicePixelRatio||1,2);if(!w||!h)return;if(c.width!==Math.round(w*r)||c.height!==Math.round(h*r)){c.width=Math.round(w*r);c.height=Math.round(h*r)}g.setTransform(r,0,0,r,0,0);g.fillStyle='#14201e';g.fillRect(0,0,w,h);
 if(bg){const a=bg.videoWidth||bg.naturalWidth||bg.width,b=bg.videoHeight||bg.naturalHeight||bg.height;if(a&&b){const k=label==='自選照片'?Math.min(w/a,h/b):Math.max(w/a,h/b);g.drawImage(bg,(w-a*k)/2,(h-b*k)/2,a*k,b*k)}}
 const q=p.map(([x,y])=>[x*w,y*h]),[A,B,C,D]=q;
 const dx=B[0]-C[0],dy=B[1]-C[1],ex=D[0]-C[0],ey=D[1]-C[1],sx=A[0]-B[0]+C[0]-D[0],sy=A[1]-B[1]+C[1]-D[1],det=dx*ey-ex*dy,U=(sx*ey-ex*sy)/det,V=(dx*sy-sx*dy)/det;
 const s=scene(),m=mode(),scale=Math.hypot(B[0]-A[0],B[1]-A[1])/s.designWidth;
 function project([x,y,z]){const u=x/s.designWidth,t=y/s.depth,k=1+U*u+V*t;return [0,1].map(i=>(A[i]+((1+U)*B[i]-A[i])*u+((1+V)*D[i]-A[i])*t-(i?z*scale*.7:0))/k)}
 function path(ps){g.beginPath();ps.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath()}
 if(m!=='existing'){g.globalAlpha=.89;for(const face of sectionMesh(s,m)){if(face.m==='side'&&face.v[0][1]>0)continue;path(face.v.map(project));g.fillStyle=MAT[face.m];g.fill();texturedFace(g,face,project)}g.globalAlpha=1}
 if(!locked){path(q);g.strokeStyle='#ffdd75';g.lineWidth=2;g.setLineDash([6,4]);g.stroke();g.setLineDash([]);q.forEach(([x,y],i)=>{g.beginPath();g.arc(x,y,17,0,7);g.fillStyle=i?'#fff':'#ffda62';g.fill();g.strokeStyle='#14382d';g.stroke();g.fillStyle='#132923';g.font='bold 15px sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(['角','寬','遠','長'][i],x,y)})}}
 function pos(e){const b=c.getBoundingClientRect();return [(e.clientX-b.left)/b.width,(e.clientY-b.top)/b.height]}
 c.onpointerdown=e=>{if(locked||drag)return;const a=pos(e),ds=p.map(b=>Math.hypot((a[0]-b[0])*c.clientWidth,(a[1]-b[1])*c.clientHeight)),d=Math.min(...ds);drag={id:e.pointerId,i:d<34?ds.indexOf(d):-1,a,p:p.map(b=>b.slice())};c.setPointerCapture(e.pointerId)};
 c.onpointermove=e=>{if(!drag||drag.id!==e.pointerId)return;const a=pos(e),{i,p:b}=drag;const q=b.map((v,j)=>v.map((x,k)=>i<0||i===0||i===j?x+a[k]-drag.a[k]:x));if(i===1||i===3){const j=i===1?3:1,ax=b[i][0]-b[0][0],ay=b[i][1]-b[0][1],bx=b[j][0]-b[0][0],by=b[j][1]-b[0][1],f=((b[2][0]-b[0][0])*by-(b[2][1]-b[0][1])*bx)/(ax*by-ay*bx);q[2]=b[2].map((x,k)=>x+f*(q[i][k]-b[i][k]))}if(valid(q)){p=q;draw()}};
 c.onlostpointercapture=()=>drag=null;
 $('manualLock').onclick=()=>{locked=!locked;controls();draw()};$('manualReset').onclick=()=>{locked=false;p=initial();controls();draw()};
 $('manualTurn').onclick=()=>{p=[p[1],p[2],p[3],p[0]];draw()};
 $('manualFlip').onclick=()=>{p=[p[1],p[0],p[3],p[2]];draw()};
 $('manualCam').onclick=cam;$('manualSnap').onclick=snap;$('manualPhoto').onclick=()=>$('manualFile').click();$('manualFile').onchange=e=>{const f=e.target.files[0];if(f)photo(URL.createObjectURL(f),true);e.target.value=''};
 window.addEventListener('resize',draw);document.addEventListener('visibilitychange',()=>{if(document.hidden&&stream)snap()});
 return {enter,leave,draw,active:()=>active,sceneChange:()=>{if(label==='參考街景')photo(scene().image);draw()}}
}