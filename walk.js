(()=>{
const url=new URL(location.href),badge=document.querySelector('header b');
function switchView(walk){url.searchParams.delete('office');history.replaceState({walk},'',url);location.reload()}
if(!history.state?.walk&&url.searchParams.get('office')!=='1'){
 badge.style.cssText='touch-action:none;-webkit-touch-callout:none;user-select:none;-webkit-user-select:none;pointer-events:auto';
 let timer,x,y;const cancel=()=>clearTimeout(timer);
 badge.oncontextmenu=e=>e.preventDefault();
 badge.onpointerdown=e=>{cancel();x=e.clientX;y=e.clientY;badge.setPointerCapture(e.pointerId);timer=setTimeout(()=>switchView(true),1200)};
 badge.onpointermove=e=>{if(Math.hypot(e.clientX-x,e.clientY-y)>18)cancel()};
 badge.onpointerup=badge.onpointercancel=badge.onlostpointercapture=cancel;
 const s=document.createElement('script');s.src='corridor.js?v=45';document.body.append(s);return
}
// Keep the original canvas and slider together so their opacity binding survives the view change.
const modelCanvas=document.getElementById('world'),opacityBar=document.getElementById('modelColor');
document.body.innerHTML=`<style>
#room{position:fixed;inset:0;background:#243833;color:white}
#room video,#room canvas{display:block;position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
#room video{z-index:0}#room canvas{z-index:1;pointer-events:none}
#room section{position:absolute;z-index:2;left:0;right:0;padding:16px;display:flex;align-items:center;justify-content:center;gap:8px}
#room section:first-of-type{top:env(safe-area-inset-top);justify-content:space-between;background:linear-gradient(#10251eee,transparent)}
#room section:last-of-type{bottom:0;padding-bottom:max(20px,env(safe-area-inset-bottom));flex-wrap:wrap;background:linear-gradient(transparent,#091912ef 35%);padding-top:42px}
#room button{padding:10px 15px;border-radius:25px;background:#152921ed;color:white;min-height:44px;border:1px solid #ffffff66}
#room button.active{background:#c5ed99;color:#162716}
#room output{width:100%;text-align:center;font-size:14px;text-shadow:0 1px 4px black}
#room #modelColor{width:100%;margin:0 auto;grid-template-columns:max-content minmax(0,1fr) 3.4em}
#room #modelOpacityValue{text-align:right}
#room #modelOpacity{touch-action:none}
</style><div id="room"><video muted playsinline autoplay></video><canvas></canvas>
<section><strong>步行模擬 · 福德街往北</strong><button id="leave">回居民版</button></section>
<section><output></output><button id="go" class="active" disabled>載入中</button><button id="step" hidden>走一步</button><button id="mode">改看標線</button></section></div>`;
const el=s=>document.querySelector('#room '+s),v=el('video'),go=el('#go'),step=el('#step'),mode=el('#mode'),out=el('output');
if(modelCanvas&&opacityBar){
 el('canvas').replaceWith(modelCanvas);
 out.after(opacityBar);
}
let south,start,joinUntil=0,gpu,stations,run=false,started=false,s=133,target=s,pitch=.6,tilt=.6,paint=false,base=0,last=-Infinity,armed=false,motion=false,cam=false,prev=0,dirty=true;
el('#leave').onclick=()=>switchView(false);
mode.onclick=()=>{paint=!paint;mode.textContent=paint?'改看實體':'改看標線';dirty=true};
function point(t,stations){let i=stations.findIndex(a=>a[0]>=t);i=i<0?stations.length-1:Math.max(1,i);let a=stations[i-1],b=stations[i],k=(t-a[0])/(b[0]-a[0]);return a.slice(1,4).map((x,j)=>x+k*(b[j+1]-x))}
function frame(now){
 requestAnimationFrame(frame);let k=1-Math.exp(-Math.min(80,now-prev)/130);prev=now;
 if(!dirty&&Math.abs(s-target)<.001&&Math.abs(tilt-pitch)<.0002)return;
 dirty=false;s+=(target-s)*k;pitch+=(tilt-pitch)*k;
 const w5=s>133;
 const track=w5?south:stations,fwd=w5?1:-1,t=w5?start-s:s;
 const [x,y,z]=point(t,track),a=point(t-fwd*.35,track),b=point(t+fwd*.35,track),[dx,,dz]=norm([a[0]-b[0],0,a[2]-b[2]]);
 let eye=[x-(w5?0:.75)*dz,y+1.56,z+(w5?0:.75)*dx],d=[-dx*Math.cos(pitch),-Math.sin(pitch),-dz*Math.cos(pitch)],r=norm(cross(d,[0,1,0])),u=cross(r,d),row=(v,k)=>[...v.map(n=>n*k),-dot(v,eye)*k],q=row(d,1),f=1.43*Math.max(innerWidth,innerHeight);
 gpu.draw([row(r,f/innerWidth),row(u,f/innerHeight),q.map((n,i)=>i===3?n-.12:n),q],paint?'paint':'built',1,!cam,null,null,true,w5?'5':'4');
 el('strong').textContent=w5?'第 5 工區 · 福德街往北':'第 4 工區 · 福德街往北';out.textContent=!started?'187 號門前出發 · 沿福德街往北':now<joinUntil?'已跳過水漾廣場 · 接回第 4 工區原起點':target<=0?'已到北端':(start-target).toFixed(1)+' m · '+(cam?'相機':'3D')+' · '+(!run?'暫停':motion?'每步估算 70 公分':'可按「走一步」');
}
function advance(){if(!run)return;if(target>133&&target-.7<=133){s=target=133;joinUntil=performance.now()+3000;setTimeout(()=>dirty=true,3050)}else target=Math.max(0,target-.7);dirty=true;if(!target){run=false;go.textContent='重新模擬'}}
step.onclick=advance;
function sense(e){
 let a=e.accelerationIncludingGravity;if(!run||!a||a.z==null)return;
 let m=Math.hypot(a.x,a.y,a.z);if(m<4)return;
 motion=true;tilt+=.12*(Math.max(.18,Math.min(1.54,Math.asin(Math.min(1,Math.abs(a.z)/m))))-tilt);
 let delta=m-(base||m);base=m-.92*delta;
 if(delta<-.48)armed=true;
 if(delta>.85&&armed){armed=false;if(e.timeStamp-last>310){last=e.timeStamp;advance()}}
 dirty=true
}
go.onclick=()=>{
 if(!target){s=target=start;run=false}
 run=!run;armed=false;base=0;dirty=true;go.textContent=run?'暫停':'繼續';step.hidden=!run;
 if(started)return;started=true;
 try{Promise.resolve(window.DeviceMotionEvent?.requestPermission?.()).then(p=>{if(p!=='denied')window.addEventListener('devicemotion',sense)}).catch(()=>{})}catch{}
 navigator.mediaDevices?.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false}).then(stream=>{v.srcObject=stream;return v.play()}).catch(()=>{})
};
v.onplaying=()=>{cam=dirty=true};window.onresize=()=>dirty=true;
document.onvisibilitychange=()=>{if(document.hidden&&run)go.click()};
window.onpagehide=()=>{window.removeEventListener('devicemotion',sense);v.srcObject?.getTracks().forEach(t=>t.stop())};
window.onpageshow=e=>{if(e.persisted)location.reload()};
Promise.all([makeRoadGL(el('canvas'),'assets/walk45.glb?v=19'),fetch('assets/corridor-meta.json').then(r=>r.json()),fetch('assets/walk45.json?v=19').then(r=>r.json())]).then(([g,m,track])=>{gpu=g;stations=m.stations;south=track;start=133+south[south.length-1][0];s=target=start;go.disabled=false;go.textContent='模擬';requestAnimationFrame(frame)}).catch(()=>out.textContent='模型載入失敗，請重新整理')
})();


