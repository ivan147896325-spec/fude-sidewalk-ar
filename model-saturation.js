'use strict';
// Presentation-only: filter the model's transparent canvas, never the camera,
// foreground mask, model geometry, or tracking pipeline.
(()=>{
 const slider=document.getElementById('modelSaturation');
 const value=document.getElementById('modelSaturationValue');
 const model=document.getElementById('world');
 if(!slider||!value||!model)return;
 function apply(){
  const n=Number(slider.value),s=Number.isFinite(n)?Math.max(0,Math.min(200,n)):100;
  model.style.filter=s===100?'none':'saturate('+(s/100)+')';
  value.textContent=s+'%';
  slider.setAttribute('aria-valuetext',s+'%');
 }
 slider.addEventListener('input',apply);
 apply();
})();
