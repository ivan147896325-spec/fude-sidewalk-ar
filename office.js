/* Test sources are fed into the same ground matcher as the rear camera. */
function createOfficeReplay($,notify){
 const cv=$('labCanvas'),ctx=cv.getContext('2d'),v=$('labVideo');
 let active=false,kind='move',current=null,im=null,imgToken=0,mediaToken=0,objectURL='',routeFilm=false,warning='',began=0,expected='';
 const media=()=>kind==='clip'||kind==='file';
 const meta={
  move:['辦公室測試 · 街景模擬','以街景照片模擬小幅移動。'],
  block:['辦公室測試 · 遮擋','已模擬遮住鏡頭。點左側「測試」可恢復畫面。'],
  clip:['辦公室測試 · 案場實拍','視點 09 實拍短片循環播放，上方已做隱私處理。'],
  file:['辦公室測試 · 本機影片','影片只在此裝置播放。']
 };
 const clock=n=>Number.isFinite(n)?Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0'):'—';
 function sync(){const play=media()&&active;$('labDock').hidden=!active;cv.hidden=!active||media();v.hidden=!play;
  $('labTransport').hidden=!play;$('labPlay').hidden=!play;$('labPlay').textContent=v.paused?'播放':'暫停';$('labPlay').setAttribute('aria-label',v.paused?'播放影片':'暫停影片');
  if(play){const dur=v.duration;$('labSeek').disabled=!Number.isFinite(dur);$('labSeek').max=Number.isFinite(dur)?dur:1;$('labSeek').value=v.currentTime||0;$('labClock').textContent=clock(v.currentTime)+' / '+clock(dur)}
  if(active)notify(meta[kind][0],warning||meta[kind][1]);
 }
 function resetMedia(){++mediaToken;v.onloadedmetadata=v.onloadeddata=v.onerror=v.ontimeupdate=v.onplay=v.onpause=v.onended=null;v.pause();if(v.hasAttribute('src')){v.removeAttribute('src');v.load()}if(objectURL){URL.revokeObjectURL(objectURL);objectURL=''}routeFilm=false;expected=''}
 function setImg(){const id=++imgToken;im=null;if(!active||media()||kind==='block'||!current)return;const pic=new Image();pic.onload=()=>{if(id===imgToken)im=pic};pic.onerror=()=>{if(id===imgToken){warning='此視點的街景讀取失敗，請切換視點再試。';sync()}};pic.src=current.image;began=performance.now()}
 function pick(k,file){if(!active)return;resetMedia();kind=k;warning='';setImg();if(media()){
  const token=mediaToken;expected=k==='clip'?'assets/office-v09.mp4':(objectURL=URL.createObjectURL(file));
  routeFilm=k==='file'&&/^IMG_0722(?:[._ -]|$)/i.test(file.name);
  const same=()=>active&&token===mediaToken;
  v.muted=true;v.playsInline=true;v.loop=k==='clip';v.preload='auto';v.src=expected;
  v.onloadedmetadata=()=>{if(!same())return;const at=k==='clip'?1.75:(routeFilm&&current&&current.time<v.duration?current.time:0);if(at>0)v.currentTime=at;sync()};
  const fallback=()=>{if(!same())return;pick('move');warning=k==='file'?'無法播放這個影片格式，已切至街景模擬。可選擇 H.264 MP4 試播版。':'實拍片段未能載入，已切至街景模擬。';sync()};
  v.onerror=fallback;v.onloadeddata=()=>{if(!same())return;sync();if(k==='clip')v.play().catch(()=>{if(same())sync()})};
  v.ontimeupdate=v.onplay=v.onpause=v.onended=()=>{if(same())sync()};v.load()
 }sync()}
 function select(s){if(s===current)return;current=s;if(!active)return;
  if(kind==='clip'&&s.id!=='v09'){pick('move');return}
  if(kind==='file'&&routeFilm&&Number.isFinite(v.duration)&&s.time<v.duration){v.pause();v.currentTime=s.time}
  if(!media())setImg();sync()
 }
 function enter(s){active=true;current=s;pick(s.id==='v09'?'clip':'move')}
 function leave(){if(!active)return;active=false;resetMedia();im=null;++imgToken;warning='';sync()}
 function frame(){if(!active)return null;if(media())return !v.seeking&&v.readyState>=2&&v.videoWidth?{im:v,w:v.videoWidth,h:v.videoHeight}:null;
  const w=cv.width,h=cv.height;ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle=kind==='block'?'#404740':'#1e2b25';ctx.fillRect(0,0,w,h);
  if(kind==='move'){if(!im)return null;const t=(performance.now()-began)/1000;ctx.translate(w/2+8*Math.sin(t*1.2),h/2+4*Math.sin(t*.91));ctx.rotate(.006*Math.sin(t*1.1));ctx.scale(1.019,1.019);ctx.drawImage(im,-w/2,-h/2,w,h);ctx.setTransform(1,0,0,1,0,0)}
  return {im:cv,w,h}
 }
 function toggle(){if(!active||!media())return;if(v.paused)v.play().catch(()=>{warning='未能播放，請檢查本機影片是否可解碼。';sync()});else v.pause()}
 $('labPlay').onclick=toggle;$('labSeek').oninput=()=>{if(media()&&Number.isFinite(v.duration)){v.pause();v.currentTime=+$('labSeek').value}};
 return {enter,leave,select,pick,frame,sync,pause:()=>{if(active&&media())v.pause()},details:()=>({label:meta[kind][0],hint:warning||meta[kind][1]})}
}