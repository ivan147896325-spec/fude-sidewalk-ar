/* All dimensions in metres. x runs from the house side to the carriageway, y along the street, z up. */
const MAT={deck:'#757774',lip:'#aaa9a3',slope:'#aaa8a0',gutter:'#92948e',side:'#777c73',line:'#f4f2df',paint:'#62976c',asphalt:'#777778',joint:'#80847e'};
function sectionMesh(s,mode){
 const d=s.depth,w=mode==='paint'?1.5:s.designWidth,def=(window.SITE||{}).mark||{},fs=[];
 const face=(v,m)=>fs.push({v,m});
 function strip(a,b,za,zb,m){face([[a,0,za],[b,0,zb],[b,d,zb],[a,d,za]],m)}
 if(mode==='paint'){
  strip(0,w,0,0,def.fill==='asphalt'?'asphalt':'paint');strip(w-.10,w,.002,.002,'line');
 }else{
  const top=.09,inner=top+(w-.55)*(s.crossfall??.02);
  strip(0,w-.55,inner,top,'deck');strip(w-.55,w-.50,top,top,'lip');
  strip(w-.50,w-.20,top,-.01,'slope');strip(w-.20,w,-.01,0,'gutter');
  face([[0,0,-.014],[0,0,inner],[w-.55,0,top],[w-.50,0,top],[w-.20,0,-.01],[w,0,0],[w,0,-.014]],'side');
  face([[0,d,-.014],[0,d,inner],[w-.55,d,top],[w-.50,d,top],[w-.20,d,-.01],[w,d,0],[w,d,-.014]],'side');
 }
 return fs
}
let orbitState={theta:.63,tilt:.53,scene:null,mode:'built'};
function drawOrbit(){
 const c=document.querySelector('#orbit');if(!c||!orbitState.scene||!c.clientWidth)return;
 const dpr=Math.min(devicePixelRatio||1,2);c.width=c.clientWidth*dpr;c.height=c.clientHeight*dpr;
 const ctx=c.getContext('2d'),W=c.width,H=c.height,s=orbitState.scene,mode=orbitState.mode;
 const depth=Math.min(s.depth,12),sw=mode==='paint'?1.5:s.designWidth,mid=sw/2,cs=Math.cos(orbitState.theta),sn=Math.sin(orbitState.theta),st=Math.sin(orbitState.tilt),ct=Math.cos(orbitState.tilt);
 const scale=Math.min(W/(depth*Math.abs(sn)+5*Math.abs(cs)+1.5),H/(depth*st*Math.abs(cs)+5*st*Math.abs(sn)+1.4));
 function map(p){let x=p[0]-mid,y=p[1]-depth/2,z=p[2];let dx=x*cs-y*sn,dy=x*sn+y*cs;return [W/2+dx*scale,H*.53+(-dy*st-z*ct)*scale,dy*ct-z*st]}
 const fs=sectionMesh({...s,depth},mode);fs.unshift({m:'asphalt',v:[[-.22,-.4,-.02],[sw+1.05,-.4,-.02],[sw+1.05,depth+.4,-.02],[-.22,depth+.4,-.02]]});
 let floor=fs.shift();const distance=f=>f.v.map(p=>map(p)[2]).reduce((a,b)=>a+b,0)/f.v.length;
 const sides=fs.filter(f=>f.m==='side').sort((a,b)=>distance(b)-distance(a));const surf=fs.filter(f=>f.m!=='side');
 function polygon(f){const pp=f.v.map(map);ctx.beginPath();pp.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fillStyle=MAT[f.m];ctx.fill();texturedFace(ctx,f,map)}
 ctx.clearRect(0,0,W,H);polygon(floor);sides.filter(f=>distance(f)>0).forEach(polygon);surf.forEach(polygon);sides.filter(f=>distance(f)<=0).forEach(polygon);
 if(mode==='built'){for(let y=1;y<depth;y++){const from=[sw-.55,y,.09],to=[sw-.50,y,.09],low=[sw-.2,y,-.01],out=[sw,y,0];ctx.strokeStyle='#7b7e75';ctx.lineWidth=.7*dpr;ctx.beginPath();[from,to,low,out].map(map).forEach(([x,v],i)=>i?ctx.lineTo(x,v):ctx.moveTo(x,v));ctx.stroke()}}
}
function bindOrbit(){
 let c=document.querySelector('#orbit'),last=null;c.onpointerdown=e=>{last=[e.clientX,e.clientY];c.setPointerCapture(e.pointerId)};
 c.onpointermove=e=>{if(!last)return;orbitState.theta+=(e.clientX-last[0])*.014;orbitState.tilt=Math.min(1.32,Math.max(.12,orbitState.tilt-(e.clientY-last[1])*.009));last=[e.clientX,e.clientY];drawOrbit()};c.onpointerup=c.onpointercancel=()=>last=null;
 document.querySelector('#spinL').onclick=()=>{orbitState.theta-=.3;drawOrbit()};document.querySelector('#spinR').onclick=()=>{orbitState.theta+=.3;drawOrbit()};document.querySelector('#resetRot').onclick=()=>{orbitState.theta=.63;orbitState.tilt=.53;drawOrbit()};window.addEventListener('resize',drawOrbit)
}

