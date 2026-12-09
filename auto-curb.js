'use strict';
// Work in the visible camera crop. Only a blue ring sets the origin.
// Long red and white markings estimate the vanishing point, never the curb offset.
function detectCurb(data,W,H,F,tilt){
 const blue=new Uint8Array(W*H),rows=[[],[]];
 for(let y=0;y<H;y++){
  let prev=0,start=0;
  for(let x=0;x<=W;x++){
   const i=y*W+x,r=data[4*i],g=data[4*i+1],b=data[4*i+2];
   if(x<W&&b>65&&b-r>30&&g-r>14&&b>g-14&&b<g*1.8)blue[i]=1;
   const color=x===W?0:r>105&&r-g>45&&r-b>14?1:Math.min(r,g,b)>163&&Math.max(r,g,b)-Math.min(r,g,b)<42?2:0;
   if(color!==prev){if(prev&&x-start>=2&&x-start<W*.115)rows[prev-1].push([(start+x)/2,y,x-start]);start=x;prev=color}
  }
 }
 let ring=null,rings=[];
 for(let i=0;i<blue.length;i++)if(blue[i]===1){
  let q=[i],l=W,r=0,t=H,b=0;blue[i]=2;
  for(let k=0;k<q.length;k++){let j=q[k],x=j%W,y=j/W|0;l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);
   for(let yy=Math.max(0,y-1);yy<=Math.min(H-1,y+1);yy++)for(let xx=Math.max(0,x-1);xx<=Math.min(W-1,x+1);xx++){let n=yy*W+xx;if(blue[n]===1){blue[n]=2;q.push(n)}}}
  const w=r-l+1,h=b-t+1,x=(l+r)/2,y=(t+b)/2,d=q.length/(w*h);
  if(w<7||h<4||w>W*.36||h>H*.36||w/h<.65||w/h>5||y<H*.22||d<.13||d>.84)continue;
  let bins=0,inner=0;for(let j of q){let a=(j%W-x)/w,c=((j/W|0)-y)/h;if(Math.hypot(a,c)<.21)inner++;else bins|=1<<(4+Math.atan2(c,a)*4/Math.PI&7)}
  if(inner>q.length*.24||bins.toString(2).replace(/0/g,'').length<6)continue;
  rings.push([x/W,y/H]);if(!ring||q.length>ring.n)ring={x,y,n:q.length}
 }
 
 function line(points){
  let best=null,step=Math.max(1,Math.ceil(points.length/72));
  for(let i=0;i<points.length;i+=step)for(let j=i+step;j<points.length;j+=step){
   let [x,y]=points[i],[u,v]=points[j];if(v-y<H*.13)continue;
   let a=(u-x)/(v-y),b=x-a*y;if(Math.abs(a)>3.5)continue;
   let n=0,sy=0,sx=0,syy=0,sxy=0,top=H,end=0,prior=-1;
   for(let [px,py] of points)if(py!==prior&&Math.abs(px-a*py-b)<2.4){prior=py;n++;sx+=px;sy+=py;syy+=py*py;sxy+=px*py;top=Math.min(top,py);end=py}
   if(n<Math.max(12,H*.10)||n/(end-top+1)<.49)continue;
   let score=n*(1+Math.min(1,end/H)*.35);if(best&&score<=best.score)continue;
   a=(n*sxy-sx*sy)/(n*syy-sy*sy);b=(sx-a*sy)/n;best={a,b,score,top,at:y=>a*y+b}
  }return best
 }
 const red=line(rows[0]),white=line(rows[1]),p=white||red;
 if(!p)return {reason:'未找到可靠道路線',rings,ring:ring?[ring.x/W,ring.y/H]:null};
 let vy=H/2-F*Math.tan(tilt??.32),paired=false;
 if(red&&white&&Math.abs(red.a-white.a)>.09){let y=(white.b-red.b)/(red.a-white.a);
  if(y<Math.min(red.top,white.top)+H*.04&&y> -H*1.7&&y<(ring?.y??H)-H*.12&&(!tilt||Math.abs(Math.atan((H/2-y)/F)-tilt)<.26)){vy=y;paired=true}}
 if(!ring)return {rings,line:{a:p.a,b:p.b,top:p.top,kind:white?'white':'red',vx:p.at(vy)/W,vy:vy/H,paired},reason:'道路線輔助'};if(vy>=ring.y-H*.09)vy=ring.y-H*.45;
 const vx=p.at(vy),right=paired?red.at(ring.y)>white.at(ring.y):red?red.at(ring.y)>ring.x:white.at(ring.y)<ring.x;
 if(Math.abs(vx-W/2)>W*1.8)return {rings,ring:[ring.x/W,ring.y/H],reason:'請沿街拍攝，讓路側線延伸到遠處'};
 return {rings,pts:[[ring.x/W,ring.y/H],[(ring.x*.48+vx*.52)/W,(ring.y*.48+vy*.52)/H]],right,pitch:Math.atan((H/2-vy)/F),paired,line:{a:p.a,b:p.b,top:p.top,kind:white?'white':'red',vx:vx/W,vy:vy/H,paired}}
}
function roadDetector(){
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});let previous=null,tracked=null;
 return {clear(){previous=tracked=null},read(video,width,height,sensor,now){
 const scale=400/Math.max(width,height),W=Math.round(width*scale),H=Math.round(height*scale),k=Math.max(W/video.videoWidth,H/video.videoHeight);
 if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H;previous=tracked=null}
 ctx.drawImage(video,(W-video.videoWidth*k)/2,(H-video.videoHeight*k)/2,video.videoWidth*k,video.videoHeight*k);
 const F=.76*Math.max(video.videoWidth,video.videoHeight)*k,tilt=sensor?.kind==='orientation'?Math.asin(Math.max(-1,Math.min(1,-sensor.r[8]))):null;
 let hit=detectCurb(ctx.getImageData(0,0,W,H).data,W,H,F,tilt>.05&&tilt<1.35?tilt:null);
 hit.focal=F/scale;
 // Track the ground independently of the original survey video. Never hold a stale overlay on moving video.
 const a=368/W,b=207/H;let features;
 if(hit.pts||tracked){
  const tmp=document.createElement('canvas');tmp.width=368;tmp.height=207;const g=tmp.getContext('2d');g.drawImage(canvas,0,0,368,207);features=GroundTrack.extract(g.getImageData(0,0,368,207).data)
 }
 if(hit.pts){
  if(previous&&now-previous.time<360&&previous.right===hit.right&&Math.hypot(...hit.pts[0].map((x,i)=>x-previous.pts[0][i]))<.06){
   hit.pts=hit.pts.map((p,j)=>p.map((x,i)=>x*.65+previous.pts[j][i]*.35));hit.pitch=.6*hit.pitch+.4*previous.pitch
  }
  previous={...hit,time:now};tracked={hit,features,time:now};return hit
 }
 if(tracked&&now-tracked.time<1600){
  const m=GroundTrack.match(tracked.features,features);
  if(m&&m.count>=12){const pts=tracked.hit.pts.map(p=>GroundTrack.trans(m.T,...p));if(pts.flat().every(Number.isFinite)&&pts[0].every(x=>x>-.08&&x<1.08)&&m.inliers.filter(p=>Math.hypot(p[0]-tracked.hit.pts[0][0],p[1]-tracked.hit.pts[0][1])<.32).length>=5)return {...tracked.hit,pts,following:true}}
 }else tracked=null;
 return hit
 }}
}
