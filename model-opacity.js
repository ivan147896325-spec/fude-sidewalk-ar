'use strict';
(()=>{
 const slider=document.getElementById('modelOpacity');
 const value=document.getElementById('modelOpacityValue');
 const model=document.getElementById('world');
 if(!slider||!value||!model)return;
 function apply(){
  const n=slider.valueAsNumber;
  const percent=Number.isFinite(n)?Math.max(50,Math.min(100,n)):100;
  model.style.opacity=String(percent/100);
  value.textContent=percent+'%';
  slider.setAttribute('aria-valuetext',percent+'%');
 }
 slider.addEventListener('input',apply);
 apply();
})();
