(() => {
'use strict';
const $=s=>document.querySelector(s),$$=s=>Array.from(document.querySelectorAll(s)),S=window.SITE;
if(!S||!S.scenes.length){$('#imageError').hidden=false;$('#imageError').textContent='未能讀取視點資料，請重新開啟完整網站。';return}
const scenes=S.scenes, labels={existing:'施工前現況',built:'實體人行道',paint:'1.5 m 標線型'}, params=()=>new URLSearchParams(location.hash.slice(1));
let idx=0,mode='built',generation=0,ready=false;
const dialog=(el)=>{if(!el.open)el.showModal()}, close=(el)=>el.close();
const urlHash=()=>new URLSearchParams({s:scenes[idx].id,m:mode}).toString();
const paintText=S.mark.fill==='asphalt'?'保留瀝青原色，車道側加白色邊線':'綠色鋪底，車道側加白色邊線';
$('#paintbasis').textContent='標線型方案以同一條陸側基準線向車道量出 1.5 m，'+paintText+'。邊線暫以 10 cm 示意，包含在 1.5 m 內。';
function selected(){const p=params(),i=scenes.findIndex(v=>v.id===p.get('s'));idx=i<0?0:i;mode=Object.hasOwn(labels,p.get('m'))?p.get('m'):'built'}
function hrefForShare(){
 const u=new URL(location.href);if(!/^https?:$/.test(u.protocol)||/^(localhost|\[::1\]|127\.|0\.0\.0\.0|192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(u.hostname))return null;
 u.search='';u.hash=urlHash();return u.href;
}
function wipe(){
 const check=$('#split').checked&&mode!=='existing',pct=check?+$('#wipe').value:0;
 $('#after').style.clipPath=check?'inset(0 0 0 '+pct+'%)':'none';
 $('#divider').hidden=!check;$('#divider').style.left=pct+'%';$('#sliderBox').hidden=!check;
 $('#stateLabel').textContent=check?'左 現況　｜　右 '+labels[mode]:(mode==='built'?'實體人行道　約 '+scenes[idx].designWidth.toFixed(2)+' m':labels[mode]);
}
function go(i,m,push=true){
 idx=Math.min(scenes.length-1,Math.max(0,i));mode=m;const s=scenes[idx],num=String(idx+1).padStart(2,'0'),t=++generation;
 if(push){try{history.replaceState(null,'','#'+urlHash())}catch{}}
 $('#viewNo').textContent=s.region+'　·　'+num+' / '+String(scenes.length).padStart(2,'0');
 $('#viewTitle').textContent=s.title;$('#viewNote').textContent=s.note+(s.cornerApproach?' 巷口保留現況。':'');
 $('#photo').alt=s.title+'的施工前實景';$('#photo').src=s.image;
 $('#after').hidden=true;ready=false;$('#imageError').hidden=true;
 if(mode!=='existing'){const img=new Image();img.onload=()=>{if(t!==generation)return;$('#after').src=img.src;$('#after').hidden=false;ready=true;wipe()};img.onerror=()=>{if(t!==generation)return;$('#imageError').hidden=false;$('#imageError').textContent='模擬影像未載入，請切回現況或重新整理。'};img.src=s[mode]}else ready=true;
 $('#prev').disabled=idx===0;$('#next').disabled=idx===scenes.length-1;$('#jump').value=String(idx);
 $$('.modes button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===mode));$$('#rail button').forEach((b,i)=>b.setAttribute('aria-current',String(i===idx)));
 $('#split').disabled=mode==='existing';$('#modelOpen').disabled=mode==='existing';
 if(mode==='paint'){const note=$('#viewNote');note.textContent=(S.mark.pending?'配色待確認，目前以':'本方案採')+paintText+'。'+note.textContent}
 $('#contextOpen').hidden=!s.contextImage;$('#contextOpen').textContent='查看地標照片';wipe();
}
const ctxTab=document.createElement('button');ctxTab.id='contextOpen';ctxTab.className='underlink';$('#modelOpen').after(ctxTab);
const ctxDlg=document.createElement('dialog');ctxDlg.id='contextDialog';ctxDlg.innerHTML='<div class="dialog-head"><p class="eyebrow plain">位置辨識</p><button data-close aria-label="關閉"><svg><use href="#i-close"/></svg></button></div><h2></h2><img alt="視點附近地標"><p>這張照片供辨認位置。模擬請回到門前街景查看。</p>';document.body.append(ctxDlg);
ctxTab.onclick=()=>{const s=scenes[idx];ctxDlg.querySelector('h2').textContent=s.contextLabel;ctxDlg.querySelector('img').src=s.contextImage;dialog(ctxDlg)};
for(const [i,s] of scenes.entries()){
 const opt=document.createElement('option');opt.value=String(i);opt.textContent=String(i+1).padStart(2,'0')+'　'+s.title;$('#jump').append(opt);
 const b=document.createElement('button'),img=new Image(),caption=document.createElement('strong');img.loading='lazy';img.src=s.thumb;img.alt='';caption.textContent=s.title;b.append(img,caption);b.onclick=()=>go(i,mode);$('#rail').append(b);
}
$('#prev').onclick=()=>go(idx-1,mode);$('#next').onclick=()=>go(idx+1,mode);$('#jump').onchange=e=>go(Number(e.target.value),mode);
$$('.modes button').forEach(b=>b.onclick=()=>go(idx,b.dataset.mode));$('#split').onchange=wipe;$('#wipe').oninput=wipe;
$('#photo').onerror=()=>{$('#imageError').hidden=false;$('#imageError').textContent='現況影像未能載入，請重新整理。'};
$('#expand').onclick=()=>{const e=$('#stage'),on=e.classList.toggle('enlarged');$('#expand').setAttribute('aria-label',on?'縮小街景':'放大街景');document.body.style.overflow=on?'hidden':'';if(on)$('#expand').focus()};
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('#stage').classList.contains('enlarged'))$('#expand').click()});
for(const d of $$('dialog')){d.querySelector('[data-close]').onclick=()=>close(d);d.addEventListener('click',e=>{if(e.target!==d)return;const a=d.getBoundingClientRect();if(e.clientX<a.left||e.clientX>a.right||e.clientY<a.top||e.clientY>a.bottom)d.close()})}
$('#share').onclick=()=>{const u=hrefForShare(),copy=$('#copy'),q=$('#qrGraphic');$('#qrContext').textContent=scenes[idx].title+' ／ '+labels[mode];$('#linkOut').value=u||'';$('#linkOut').hidden=!u;copy.hidden=!u;q.toggleAttribute('hidden',!u);copy.textContent='複製目前連結';$('#qrDialog .qrnote').textContent=u?'使用手機相機掃描，可透過行動網路開啟。':'目前開的是本機預覽。請從對外網址開啟本頁，再顯示居民可掃描的 QR Code。';
 if(u)try{drawQR(q,u)}catch(e){q.setAttribute('hidden','');$('#qrDialog .qrnote').textContent=e.message+' 也可以複製連結。'}dialog($('#qrDialog'))};
$('#copy').onclick=async()=>{const input=$('#linkOut');try{await navigator.clipboard.writeText(input.value);$('#copy').textContent='已複製連結'}catch{input.focus();input.select();let ok=false;try{ok=document.execCommand('copy')}catch{}$('#copy').textContent=ok?'已複製連結':'請長按下方連結複製'}};
$('#modelOpen').onclick=()=>{const s=scenes[idx];orbitState.scene=s;orbitState.mode=mode;$('#modelTitle').textContent=labels[mode]+'立體模型';$('#dimensions').textContent=mode==='built'?'此視點示意總寬 '+s.designWidth.toFixed(2)+' m（含 0.55 m 可跨式路緣）。':'標線型總寬 1.50 m，與既有路面齊平。';dialog($('#modelDialog'));requestAnimationFrame(drawOrbit)};
bindOrbit();window.onhashchange=()=>{selected();go(idx,mode,false)};selected();go(idx,mode,false);
window.walkView={get scene(){return scenes[idx]},get mode(){return mode},go,ready:()=>ready};
})();
