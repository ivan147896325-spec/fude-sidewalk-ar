(()=>{
'use strict';
const $=id=>document.getElementById(id),all=s=>[...document.querySelectorAll(s)],scenes=window.SITE?.scenes||[],labels={existing:'現況',built:'實體人行道',paint:'1.5 m 標線型人行道'};
if(!scenes.length){$('sourceLabel').textContent='無法載入視點';$('hint').textContent='請重新整理網頁。';return}
let idx=0,mode='built',source='starting',wantLive=true,split=false,fullPhoto=false,resume=false,imTicket=0,loadError='',pendingMsg='',lastPanelBtn=null,tab='list';
const hud=$('viewer'),tray=$('tray'),photo=$('basePhoto'),sim=$('simPhoto'),scene=()=>scenes[idx],pad=i=>String(i+1).padStart(2,'0');
function readHash(){const p=new URLSearchParams(location.hash.slice(1));const found=scenes.findIndex(s=>s.id===p.get('s'));idx=found<0?0:found;mode=Object.hasOwn(labels,p.get('m'))?p.get('m'):'built'}
function syncHash(){const h='#'+new URLSearchParams({s:scene().id,m:mode});if(location.hash!==h){try{history.replaceState(null,'',h)}catch{}}}
function writeText(n,t){if(n.textContent!==t)n.textContent=t}
function tracking(t){if(source==='test'){writeText($('trackingLabel'),t==='已對位'?'影像匹配・原估位測試':t);return}if(source!=='live')return;writeText($('trackingLabel'),t);writeText($('hint'),t==='尋找地面特徵'?'對準所選視點的地面，辨識後顯示方案。':'')}
function repaintSplit(){const yes=source==='photo'&&mode!=='existing'&&split,p=+$('wipe').value;$('wipeControl').hidden=!yes;$('divide').hidden=!yes;sim.style.clipPath=yes?'inset(0 0 0 '+p+'%)':'';$('divide').style.left=p+'%'}
function loadPhotos(){const s=scene(),ticket=++imTicket;loadError='';photo.onerror=()=>{if(ticket===imTicket&&source==='photo'){$('hint').textContent='街景照片載入失敗，請重試或換一個視點。'}};photo.alt=s.title+'的施工前實景';if(photo.getAttribute('src')!==s.image)photo.src=s.image;sim.hidden=true;
 if(mode!=='existing'){const im=new Image();im.onload=()=>{if(ticket!==imTicket||source!=='photo')return;sim.src=im.src;sim.hidden=false;repaintSplit()};im.onerror=()=>{if(ticket===imTicket&&source==='photo'){$('hint').textContent='方案照片未能載入，目前只顯示原始照片。';$('trackingLabel').textContent='現況照片'}};im.src=s[mode]}
}
function changeSource(next,msg=''){
 source=next==='failed'?'photo':next;hud.dataset.source=source;
 $('photos').hidden=source!=='photo';$('feed').hidden=source!=='live'&&source!=='starting';$('overlay').hidden=source!=='live'&&source!=='test';
 const photoMode=source==='photo',switchName=photoMode?'開啟後置相機':'查看參考街景';$('switchSource').setAttribute('aria-label',switchName);$('switchSource').title=switchName;$('sourceIcon').setAttribute('href',photoMode?'#cam':'#photoIcon');$('sourceAction').textContent=photoMode?'相機':'街景';
 $('retry').hidden=source!=='paused';$('sourceLabel').textContent=source==='live'?msg:photoMode?'參考街景照片':source==='paused'?'相機已暫停':'相機啟動中';
 $('trackingLabel').textContent=photoMode?labels[mode]:'';pendingMsg=next==='failed'?msg:'';$('hint').textContent=source==='live'?'':(pendingMsg||msg);
 if(source==='test'){const d=lab.details();$('sourceLabel').textContent=d.label;$('hint').textContent=d.hint} if(photoMode){wantLive=false;loadPhotos()}else{imTicket++;sim.hidden=true}
 repaintSplit()
}
const camera=createFieldCamera({video:$('feed'),overlay:$('overlay'),onState:changeSource,onTracking:tracking});
const lab=createOfficeReplay($,(label,hint)=>{if(source==='test'){writeText($('sourceLabel'),label);writeText($('hint'),hint)}});
function testURL(yes){try{const u=new URL(location.href);if(yes)u.searchParams.set('test','1');else u.searchParams.delete('test');if(u.href!==location.href)history.replaceState(null,'',u.href)}catch{}}
function enterLab(){endManual();if(source==='test')return;wantLive=false;resume=false;testURL(true);lab.enter(scene());camera.test(lab.frame)}
const manual=createManual($,scene,()=>mode,msg=>{if(source==='manual')$('hint').textContent=msg});
function manualURL(on){const u=new URL(location.href);u.searchParams.delete('test');if(on)u.searchParams.set('manual','1');else u.searchParams.delete('manual');history.replaceState(null,'',u.href)}
function endManual(){if(!manual.active())return;manual.leave();manualURL(false)}
function putManual(){
 closeTray();if(manual.active())return;
 const testing=source==='test';wantLive=false;resume=false;camera.stop();changeSource('manual');manualURL(true);
 $('sourceLabel').textContent='手動貼附 · 示意';$('trackingLabel').textContent='不追蹤';
 manual.enter(testing?lab.frame:null);if(testing)lab.leave()
}
$('manualFromLab').onclick=$('manualFromTools').onclick=putManual;
$('manualBack').onclick=()=>{endManual();enterLab()};
function exitLab(){endManual();if(source==='test'){lab.leave();testURL(false)}}
function start(){if(location.protocol!=='file:'){location.assign('route.html#m='+mode);return}exitLab();if(document.hidden){resume=true;changeSource('paused','回到頁面後即可繼續。');return}wantLive=true;resume=false;camera.start()}
function still(){exitLab();wantLive=false;resume=false;camera.stop();changeSource('photo','')}
function update(i,m){idx=Math.max(0,Math.min(scenes.length-1,i));mode=Object.hasOwn(labels,m)?m:'built';syncHash();const s=scene();
 $('placeName').textContent=pad(idx)+'　'+s.title;all('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));all('.loc').forEach((b,i)=>b.setAttribute('aria-current',String(i===idx)));
 lab.select(s);camera.select(s,mode);if(manual.active())manual.sceneChange();$('openContext').hidden=!s.contextImage;$('openModel').disabled=mode==='existing';$('compare').disabled=mode==='existing';
 if(source==='photo'){loadPhotos();$('trackingLabel').textContent=labels[mode];$('hint').textContent=pendingMsg}repaintSplit()
}
function closeTray(){if(tray.open)tray.close()}
const panels={view:'選擇門前視點',share:'會勘 QR Code',tools:'更多工具',test:'辦公室測試',model:'人行道 3D 模型',context:'附近地標照'};
function openPanel(id,trigger){if(!tray.open)lastPanelBtn=trigger||document.activeElement;for(const k in panels)$('p-'+k).hidden=k!==id;$('trayTitle').textContent=panels[id];if(!tray.open)tray.showModal();tray.scrollTop=0;$('dismiss').focus({preventScroll:true});if(id==='view')setTab(tab)}
function setTab(t){tab=t;all('[data-tab]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tab===t)));$('routeMap').toggleAttribute('hidden',t!=='map');$('places').hidden=t!=='list';if(t==='map')buildMap();else{const b=$('places').children[idx];if(b)$('places').scrollTop=Math.max(0,b.offsetTop-$('places').offsetTop-65)}}
$('dismiss').onclick=closeTray;tray.addEventListener('close',()=>{lastPanelBtn?.focus?.({preventScroll:true});lastPanelBtn=null});tray.onclick=e=>{if(e.target===tray){const r=tray.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeTray()}};
for(const [i,s] of scenes.entries()){const b=document.createElement('button'),n=document.createElement('small'),label=document.createElement('span');b.className='loc';n.textContent=pad(i);label.textContent=s.title;b.append(n,label);b.onclick=()=>{update(i,mode);closeTray()};$('places').append(b)}
function buildMap(){const svg=$('routeMap'),ns='http://www.w3.org/2000/svg';svg.replaceChildren();function add(tag,attrs,txt='',parent=svg){const e=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);if(txt)e.textContent=txt;parent.append(e);return e}
 const stations=[[0,0],[11,0],[18,-.2],[22.65,.4],[34.92,2.19],[40.26,3.05],[51,5.31],[64,8.09],[79,12.2],[87.44,14.86],[97.3,18.9],[107.63,22.75],[124.57,28.92],[130,31.1]];
 function xy(s){let i=stations.findIndex(v=>v[0]>=s);if(i<0)i=stations.length-1;const [b,v]=stations[i],[a,u]=stations[Math.max(0,i-1)];return [106+1.65*(b===a?v:u+(v-u)*(s-a)/(b-a)),32+s*3.04]}
 function line(ps,w,c){add('polyline',{points:ps.map(p=>p.join(',')).join(' '),fill:'none',stroke:c,'stroke-width':w,'stroke-linecap':'round','stroke-linejoin':'round'})}
 const curve=stations.map(p=>xy(p[0]));line(curve,20,'#cdd8cd');for(const [s,label] of [[8,'東側巷口'],[84,'136 巷'],[105.5,'140 巷']]){const [x,y]=xy(s);line([[x,y],[x+89,y-4]],7,'#cdd8cd');add('text',{x:x+96,y:y+1,fill:'#345149','font-size':12},label)}
 line(curve.map(([x,y])=>[x+6,y]),3,'#2b7660');add('text',{x:12,y:28,fill:'#345149','font-size':12},'114 巷對側');add('text',{x:200,y:444,fill:'#345149','font-size':13},'水漾廣場方向');add('text',{x:280,y:25,fill:'#345149','font-size':14},'↑ 北');
 scenes.forEach((s,i)=>{const [x,y]=xy(s.stationApprox),g=add('g',{role:'button',tabindex:'0','aria-label':s.title});add('circle',{cx:x+6,cy:y,r:12,fill:i===idx?'#a35429':'#245c49',stroke:'white','stroke-width':1.7},'',g);add('text',{x:x+6,y:y+4,fill:'white','font-size':11.5,'text-anchor':'middle'},pad(i),g);g.onclick=()=>{update(i,mode);closeTray()};g.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();g.onclick()}}})}
all('[data-tab]').forEach(b=>b.onclick=()=>setTab(b.dataset.tab));all('[data-mode]').forEach(b=>b.onclick=()=>update(idx,b.dataset.mode));$('where').onclick=()=>openPanel('view',$('where'));$('more').onclick=()=>openPanel('tools',$('more'));$('switchSource').onclick=()=>source==='photo'||source==='paused'?start():still();$('retry').onclick=start;
$('openLab').onclick=()=>{enterLab();openPanel('test')};
$('labSettings').onclick=()=>openPanel('test',$('labSettings'));
$('labClip').onclick=()=>{update(scenes.findIndex(s=>s.id==='v09'),mode);lab.pick('clip');closeTray()};
$('labMove').onclick=()=>{lab.pick('move');closeTray()};$('labBlock').onclick=()=>{lab.pick('block');closeTray()};
$('labFile').onchange=e=>{const f=e.target.files[0];if(f){lab.pick('file',f);e.target.value='';closeTray()}};
$('labExit').onclick=()=>{closeTray();start()};
$('compare').onclick=()=>{if(source!=='photo')still();split=!split;repaintSplit();closeTray()};$('wipe').oninput=repaintSplit;
$('photos').onclick=()=>{fullPhoto=!fullPhoto;$('photos').classList.toggle('contain',fullPhoto)};
$('openContext').onclick=()=>{if(scene().contextImage){$('landmark').src=scene().contextImage;$('landmark').alt=scene().contextLabel;openPanel('context');$('trayTitle').textContent=scene().contextLabel}};
$('openModel').onclick=()=>{orbitState.scene=scene();orbitState.mode=mode;$('dimensions').textContent=mode==='built'?'示意總寬約 '+scene().designWidth.toFixed(2)+' m，含 0.55 m 可跨式路緣。':'綠底白邊，總寬 1.50 m，與路面齊平。';openPanel('model');requestAnimationFrame(drawOrbit)};bindOrbit();
const production='https://ivan147896325-spec.github.io/fude-sidewalk-ar/';
$('share').onclick=()=>{const url=new URL(production);url.hash=new URLSearchParams({s:scene().id,m:mode}).toString();$('shareText').textContent=scene().title+'　／　'+labels[mode];$('shareUrl').value=url.href;drawQR($('qrGraphic'),url.href);$('copy').textContent='複製連結';openPanel('share',$('share'))};
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText($('shareUrl').value);$('copy').textContent='已複製'}catch{$('shareUrl').focus();$('shareUrl').select();$('copy').textContent='請複製選取的連結'}};
function pause(){if(source==='test')lab.pause();if(wantLive){resume=true;camera.stop();changeSource('paused','');}}
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();else if(resume)start()});window.addEventListener('pagehide',pause);window.addEventListener('pageshow',e=>{if(e.persisted&&resume&&!document.hidden)start()});
window.addEventListener('hashchange',()=>{readHash();update(idx,mode)});readHash();const requestedTest=new URLSearchParams(location.search).get('test')==='1';if(requestedTest&&!new URLSearchParams(location.hash.slice(1)).has('s'))idx=Math.max(0,scenes.findIndex(s=>s.id==='v09'));update(idx,mode);if(new URLSearchParams(location.search).get('manual')==='1')putManual();else if(requestedTest)enterLab();else start();
})();