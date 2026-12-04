/* Fixed version 6-L byte-mode QR for short site URLs. All encoding stays on the device. */
function qrMatrix(url) {
  const bytes = new TextEncoder().encode(url);
  if(bytes.length>134) throw Error('連結過長，請使用網站的短網址。');
  const bits=[];
  function put(n,l){for(let i=l-1;i>=0;i--) bits.push(n>>i&1)}
  put(4,4);put(bytes.length,8);for(const b of bytes)put(b,8);
  put(0,Math.min(4,1088-bits.length));while(bits.length%8)bits.push(0);
  let pad=0;while(bits.length<1088)put(pad++%2?17:236,8);
  const data=[];for(let i=0;i<bits.length;i+=8)data.push(bits.slice(i,i+8).reduce((n,x)=>2*n+x,0));
  const exp=[1], log=[];for(let i=1;i<255;i++){let v=exp[i-1]*2;exp.push(v>=256?v^285:v)}for(let i=0;i<255;i++)log[exp[i]]=i;
  const mul=(a,b)=>a&&b?exp[(log[a]+log[b])%255]:0;
  let g=[1];for(let i=0;i<18;i++){let n=Array(g.length+1).fill(0);g.forEach((v,j)=>{n[j]^=v;n[j+1]^=mul(v,exp[i])});g=n}
  const blocks=[data.slice(0,68),data.slice(68)].map(d=>{let e=d.concat(Array(18).fill(0));for(let i=0;i<68;i++){const f=e[i];for(let j=0;j<g.length;j++)e[i+j]^=mul(f,g[j])}return d.concat(e.slice(-18))});
  const words=[];for(let i=0;i<86;i++)for(const b of blocks)words.push(b[i]);
  const N=41,m=Array.from({length:N},()=>Array(N).fill(null));
  function set(x,y,v){if(x>=0&&y>=0&&x<N&&y<N)m[y][x]=!!v}
  function finder(x,y){for(let dy=-4;dy<=4;dy++)for(let dx=-4;dx<=4;dx++){let t=Math.max(Math.abs(dy),Math.abs(dx));set(x+dx,y+dy,t!=2&&t!=4)}}
  finder(3,3);finder(N-4,3);finder(3,N-4);
  for(let i=8;i<N-8;i++){set(i,6,!(i%2));set(6,i,!(i%2))}
  for(let y=-2;y<=2;y++)for(let x=-2;x<=2;x++)set(34+x,34+y,Math.max(Math.abs(x),Math.abs(y))!=1);
  const fmt=0x77c4;const f=i=>fmt>>i&1;
  for(let i=0;i<=5;i++) set(8,i,f(i));set(8,7,f(6));set(8,8,f(7));set(7,8,f(8));
  for(let i=9;i<15;i++)set(14-i,8,f(i));
  for(let i=0;i<8;i++)set(N-1-i,8,f(i));for(let i=8;i<15;i++)set(8,N-15+i,f(i));set(8,N-8,1);
  let idx=0,up=true;for(let r=N-1;r>0;r-=2){if(r===6)r--;for(let p=0;p<N;p++){let y=up?N-1-p:p;for(let j=0;j<2;j++){let x=r-j;if(m[y][x]!==null)continue;let v=(words[idx>>3]||0)>>(7-idx%8)&1;set(x,y,!!v!==((x+y)%2===0));idx++}}up=!up}
  return m;
}
function drawQR(svg,url){const m=qrMatrix(url),ns="http://www.w3.org/2000/svg";svg.replaceChildren();svg.setAttribute('viewBox','0 0 49 49');svg.setAttribute('shape-rendering','crispEdges');const bg=document.createElementNS(ns,'rect');bg.setAttribute('width',49);bg.setAttribute('height',49);bg.setAttribute('fill','white');svg.append(bg);let d='';m.forEach((row,y)=>row.forEach((b,x)=>{if(b)d+='M'+(x+4)+' '+(y+4)+'h1v1h-1z'}));const path=document.createElementNS(ns,'path');path.setAttribute('d',d);path.setAttribute('fill','#101c22');svg.append(path)}
if(typeof module!=='undefined')module.exports={qrMatrix};

