/* Sparse corner + BRIEF matching on the visible ground around the reference strip.
All feature work stays on device. No GPS or cloud services. */
const GroundTrack=(()=>{
const W=368,H=207,pairs=[],ring=[0,1,2,3,3,3,2,1,0,-1,-2,-3,-3,-3,-2,-1].map((x,i)=>x+[-3,-3,-2,-1,0,1,2,3,3,3,2,1,0,-1,-2,-3][i]*W);
let seed=6112;const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223|0)>>>0)/4294967296;
for(let i=0;i<192;i++){const pt=()=>Math.round((rnd()+rnd()-1)*12)+Math.round((rnd()+rnd()-1)*12)*W;pairs.push([pt(),pt()])}
const pop=x=>{x=x-((x>>>1)&0x55555555);x=(x&0x33333333)+((x>>>2)&0x33333333);return (((x+(x>>>4))&0x0f0f0f0f)*0x01010101)>>>24};
function extract(rgba,contains){
 let src=new Uint8Array(W*H),sm=new Uint8Array(W*H),score=new Uint16Array(W*H);
 for(let i=0,j=0;i<src.length;i++,j+=4)src[i]=(rgba[j]*77+rgba[j+1]*150+rgba[j+2]*29)>>8;
 for(let i=W+1;i<src.length-W-1;i++)sm[i]=(src[i]*4+src[i-1]+src[i+1]+src[i-W]+src[i+W])>>3;
 for(let y=14;y<H-14;y++){for(let x=14;x<W-14;x++){if(contains&&!contains(x,y))continue;let p=y*W+x,v=sm[p],b=0,d=0,long=0;
 for(let j=0;j<24;j++){let n=sm[p+ring[j&15]]-v;b=n>12?b+1:0;d=n< -12?d+1:0;long=Math.max(long,b,d);if(long>=9)break}
 if(long>=9){let sc=0;for(const a of ring)sc+=Math.abs(sm[p+a]-v);score[p]=sc}
 }}
 let coords=[];for(let y=14;y<H-14;y++){for(let x=14;x<W-14;x++){let p=y*W+x,z=score[p];if(!z)continue;let good=true;for(let oy=-2;oy<=2&&good;oy++)for(let ox=-2;ox<=2;ox++)if(score[p+oy*W+ox]>z){good=false;break}if(good)coords.push([p,z])}}
 coords.sort((a,b)=>b[1]-a[1]);let pts=[],cells={};for(const [p] of coords){const x=p%W,y=p/W|0,k=(x>>4)+':'+(y>>4);if((cells[k]||0)>=4)continue;cells[k]=(cells[k]||0)+1;let desc=new Int32Array(6);
 for(let j=0;j<192;j++)if(sm[p+pairs[j][0]]<sm[p+pairs[j][1]])desc[j>>5]|=1<<(j&31);pts.push({x,y,desc});if(pts.length>=550)break}return pts
}
function gauss(a){for(let j=0;j<8;j++){let k=j;for(let i=j+1;i<8;i++)if(Math.abs(a[i][j])>Math.abs(a[k][j]))k=i;if(Math.abs(a[k][j])<1e-7)return null;[a[j],a[k]]=[a[k],a[j]];const z=a[j][j];for(let v=j;v<9;v++)a[j][v]/=z;for(let i=0;i<8;i++){if(i===j)continue;const n=a[i][j];for(let v=j;v<9;v++)a[i][v]-=n*a[j][v]}}
 return a.map(r=>r[8]).concat(1)}
function fit(ps){const aa=Array.from({length:8},()=>Array(9).fill(0));for(const [a,b] of ps){const x=a.x/W,y=a.y/H,u=b.x/W,v=b.y/H;const r=[x,y,1,0,0,0,-u*x,-u*y,u],s=[0,0,0,x,y,1,-v*x,-v*y,v];for(let i=0;i<8;i++)for(let j=0;j<9;j++)aa[i][j]+=r[i]*r[j]+s[i]*s[j]}return gauss(aa)}
function trans(T,x,y){let z=T[6]*x+T[7]*y+1;return [(T[0]*x+T[1]*y+T[2])/z,(T[3]*x+T[4]*y+T[5])/z]}
function match(a,b){
 if(a.length<12||b.length<12)return null;let candidates=[];for(const p of a){let top=193,next=193,ix=-1;for(let i=0;i<b.length;i++){let d=0;for(let j=0;j<6;j++)d+=pop(p.desc[j]^b[i].desc[j]);if(d<top){next=top;top=d;ix=i}else if(d<next)next=d}if(top<50&&top<next*.78)candidates.push([p,b[ix],top,ix])}
 candidates.sort((x,y)=>x[2]-y[2]);const used=new Set(),ps=candidates.filter(c=>{if(used.has(c[3]))return false;used.add(c[3]);return true}).slice(0,130);
 if(ps.length<12)return null;function classify(T){return ps.filter(([p,q])=>{let [u,v]=trans(T,p.x/W,p.y/H);return ((u*W-q.x)**2+(v*H-q.y)**2)<5.8})}
 let best=[];for(let n=0;n<180;n++){let ixs=new Set();while(ixs.size<4)ixs.add(Math.floor(rnd()*ps.length));let t=fit([...ixs].map(i=>ps[i]));if(!t)continue;let ins=classify(t);if(ins.length>best.length)best=ins;if(ins.length>.92*ps.length)break}
 if(best.length<12||best.length<.35*ps.length)return null;let T=fit(best);if(!T)return null;best=classify(T);
 const xs=best.map(v=>v[0].x),ys=best.map(v=>v[0].y);if(Math.max(...xs)-Math.min(...xs)<W*.13||Math.max(...ys)-Math.min(...ys)<H*.13)return null;
 const corners=[[.15,.15],[.85,.15],[.85,.85],[.15,.85]].map(p=>trans(T,...p));
 if(corners.some(([x,y])=>!Number.isFinite(x+y)||x<-.55||y<-.55||x>1.55||y>1.55))return null;
 let area=0;for(let i=0;i<4;i++){let a=corners[i],b=corners[(i+1)%4];area+=a[0]*b[1]-a[1]*b[0]}if(area<.45||area>2.2)return null;
 return {T,count:best.length,inliers:best.map(([p,q])=>[p.x/W,p.y/H,q.x/W,q.y/H])}
}
function inside(x,y,poly){let on=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){let a=poly[i],b=poly[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])on=!on}return on}
return {extract,match,trans,inside,W,H}
})();
