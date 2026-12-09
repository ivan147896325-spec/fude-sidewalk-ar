'use strict';
// All image coordinates refer to the visible camera crop. A white stripe gives
// side-of-line evidence, not the identity or world location of a blue mark.
function detectCurb(data, W, H, F, tilt) {
 const blue = new Uint8Array(W * H), strong = new Uint8Array(W * H), rows = [[], []];
 for (let y = 0; y < H; y++) {
  let prev = 0, start = 0;
  for (let x = 0; x <= W; x++) {
   const i = y * W + x, r = data[4 * i], g = data[4 * i + 1], b = data[4 * i + 2];
   if (x < W && b > 65 && b - r > 15 && g - r > 12 && b > g - 18 && b < g * 1.8) {
    blue[i] = 1;
    if (b - r > 30 && g - r > 14) strong[i] = 1;
   }
   // Upper-image signs, vehicles and facades cannot establish a ground stripe.
   const color = x === W || y < H * .28 ? 0 : r > 105 && r - g > 45 && r - b > 14 ? 1 : Math.min(r, g, b) > 163 && Math.max(r, g, b) - Math.min(r, g, b) < 42 ? 2 : 0;
   if (color !== prev) {
    if (prev && x - start >= 2 && x - start < W * .115) rows[prev - 1].push([(start + x) / 2, y, x - start]);
    start = x; prev = color;
   }
  }
 }
 // Close single-pixel gaps left by faded spray over white road lettering.
 // Shape/colour confidence is still measured on the original pixels.
 const dilated = new Uint8Array(W * H), connected = blue.slice();
 for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
  const i = y * W + x;
  dilated[i] = blue[i - W - 1] | blue[i - W] | blue[i - W + 1] | blue[i - 1] | blue[i] | blue[i + 1] | blue[i + W - 1] | blue[i + W] | blue[i + W + 1];
 }
 for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
  const i = y * W + x;
  if (dilated[i - W - 1] && dilated[i - W] && dilated[i - W + 1] && dilated[i - 1] && dilated[i] && dilated[i + 1] && dilated[i + W - 1] && dilated[i + W] && dilated[i + W + 1]) connected[i] = 1;
 }
 const ringCandidates = [];
 for (let i = 0; i < connected.length; i++) if (connected[i] === 1) {
  const q = [i]; let left = W, right = 0, top = H, bottom = 0; connected[i] = 2;
  for (let k = 0; k < q.length; k++) {
   const j = q[k], x = j % W, y = j / W | 0;
   left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
   for (let yy = Math.max(0, y - 1); yy <= Math.min(H - 1, y + 1); yy++) for (let xx = Math.max(0, x - 1); xx <= Math.min(W - 1, x + 1); xx++) {
    const n = yy * W + xx; if (connected[n] === 1) { connected[n] = 2; q.push(n); }
   }
  }
  const w = right - left + 1, h = bottom - top + 1, x = (left + right) / 2, y = (top + bottom) / 2;
  if (w < 7 || h < 4 || w > W * .36 || h > H * .25 || w / h < .65 || w / h > 5 || y < H * .22 || left < 1 || right >= W - 1 || top < 1 || bottom >= H - 1) continue;
  let bins = 0, inner = 0, n = 0, strongCount = 0;
  for (const j of q) if (blue[j]) {
   const a = (j % W - x) / w, c = ((j / W | 0) - y) / h;
   n++; strongCount += strong[j];
   if (Math.hypot(a, c) < .21) inner++;
   else bins |= 1 << ((4 + Math.atan2(c, a) * 4 / Math.PI) & 7);
  }
  const coverage = bins.toString(2).replace(/0/g, '').length, density = n / (w * h);
  if (density < .13 || density > .84 || inner > n * .24 || coverage < 6 || strongCount < Math.max(4, n * .07)) continue;
  const confidence = Math.min(1, .45 + .25 * coverage / 8 + .2 * Math.min(1, strongCount / (n * .4)) + .1 * (1 - inner / (n * .24)));
  ringCandidates.push({center:[x / W, y / H], bounds:[left / W, top / H, (right + 1) / W, (bottom + 1) / H], size:[w / W, h / H], pixels:n, confidence, whiteSide:0, whiteDistancePx:null, observed:true});
 }
 function line(points) {
  if (points.length < Math.max(12, H * .10)) return null;
  // Bounded Hough voting replaces the old quadratic pair search. Keep at most
  // 800 votes and refine only separated peaks against every observed row.
  const stride = Math.max(1, Math.ceil(points.length / 800)), sampled = points.filter((_, i) => i % stride === 0), peaks = [];
  const binSize = 5, low = -3.5 * H, count = Math.ceil((W + 7 * H) / binSize) + 1;
  for (let s = -70; s <= 70; s++) {
   const a = s * .05, votes = new Uint16Array(count);
   for (const p of sampled) { const j = Math.floor((p[0] - a * p[1] - low) / binSize); if (j >= 0 && j < count) votes[j]++; }
   let best = -1, second = -1;
   for (let j = 0; j < count; j++) if (best < 0 || votes[j] > votes[best]) { second = best; best = j; } else if (second < 0 || votes[j] > votes[second]) second = j;
   for (const j of [best, second]) if (j >= 0 && votes[j] >= 6) peaks.push({a, b:low + (j + .5) * binSize, votes:votes[j]});
  }
  peaks.sort((a, b) => b.votes - a.votes);
  const chosen = []; let best = null;
  for (const peak of peaks) {
   if (chosen.some(p => Math.abs(p.a - peak.a) < .12 && Math.abs((p.a - peak.a) * H * .65 + p.b - peak.b) < 5)) continue;
   chosen.push(peak); if (chosen.length > 14) break;
   let {a,b} = peak, fit = null;
   for (let pass = 0; pass < 3; pass++) {
    const tolerance = pass ? 2.8 : 5.2, selected = new Map();
    for (const p of points) {
     const err = Math.abs(p[0] - a * p[1] - b), old = selected.get(p[1]);
     if (err < tolerance && (!old || err < old.err)) selected.set(p[1], {p,err});
    }
    let n = 0, sx = 0, sy = 0, syy = 0, sxy = 0, top = H, end = 0;
    for (const {p} of selected.values()) { const [x,y] = p; n++; sx += x; sy += y; syy += y*y; sxy += x*y; top = Math.min(top,y); end = Math.max(end,y); }
    const determinant = n * syy - sy * sy;
    if (n < Math.max(12, H * .10) || determinant <= 0) { fit = null; break; }
    a = (n * sxy - sx * sy) / determinant; b = (sx - a * sy) / n;
    let error = 0; for (const {p} of selected.values()) error += (p[0] - a * p[1] - b) ** 2;
    fit = {a,b,count:n,top,end,rms:Math.sqrt(error/n),coverage:n/(end-top+1),span:(end-top)/H};
   }
   if (!fit || Math.abs(a) > 3.5 || fit.coverage < .49 || fit.span < .18) continue;
   const score = fit.count * (1 + Math.min(1, fit.end / H) * .35);
   if (!best || score > best.score) best = {...fit,score,width:W,height:H,quality:Math.min(1,fit.coverage * Math.min(1,fit.span/.45)),at:y=>a*y+b};
  }
  return best;
 }
 const red = line(rows[0]), white = line(rows[1]), p = white || red;
 if (white) for (const candidate of ringCandidates) {
  const x = candidate.center[0] * W, y = candidate.center[1] * H, distance = (x - white.a * y - white.b) / Math.hypot(1,white.a);
  candidate.whiteDistancePx = distance;
  const nearSpan = y >= white.top - H * .12 && y <= white.end + H * .12;
  candidate.whiteSide = nearSpan && white.quality >= .4 && Math.abs(distance) > 3 ? Math.sign(distance) : 0;
 }
 ringCandidates.sort((a,b) => b.confidence - a.confidence || b.pixels - a.pixels);
 const rings = ringCandidates.map(c => c.center), ring = ringCandidates[0]?.center || null, result = {width:W,height:H,focalPixels:F,rings,ring,ringCandidates};
 if (!p) return {...result,reason:'未找到可靠道路線'};
 let vy = H/2 - F * Math.tan(tilt ?? .32), paired = false;
 if (red && white && Math.abs(red.a - white.a) > .09) {
  const y = (white.b - red.b) / (red.a - white.a);
  if (y < Math.min(red.top,white.top) + H*.04 && y > -H*1.7 && y < (ring ? ring[1]*H : H) - H*.12 && (tilt == null || Math.abs(Math.atan((H/2-y)/F)-tilt) < .26)) { vy=y; paired=true; }
 }
 const toLine = (l,kind) => l ? {a:l.a,b:l.b,top:l.top,end:l.end,count:l.count,coverage:l.coverage,span:l.span,rms:l.rms,quality:l.quality,width:W,height:H,kind,vx:l.at(vy)/W,vy:vy/H,paired} : null;
 result.whiteLine = toLine(white,'white'); result.redLine = toLine(red,'red'); result.line = toLine(p,white?'white':'red');
 if (!ring) return {...result,reason:'道路線輔助'};
 // Kept for legacy film/manual callers. These are a direction suggestion; the
 // second point is not another observed survey mark. Live calibration uses rings.
 if (vy >= ring[1]*H - H*.09) vy = ring[1]*H-H*.45;
 const vx = p.at(vy), right = paired ? red.at(ring[1]*H)>white.at(ring[1]*H) : red ? red.at(ring[1]*H)>ring[0]*W : white.at(ring[1]*H)<ring[0]*W;
 if (Math.abs(vx-W/2)>W*1.8) return {...result,reason:'請沿街拍攝，讓路側線延伸到遠處'};
 return {...result,pts:[ring,[(ring[0]*W*.48+vx*.52)/W,(ring[1]*H*.48+vy*.52)/H]],right,pitch:Math.atan((H/2-vy)/F),paired};
}

// Transform every geometric observation together. Never attach old rings or
// an old stripe to newly tracked points from a moving camera.
function transformCurbHit(hit, T) {
 const trans = p => {const z=T[6]*p[0]+T[7]*p[1]+T[8];return [(T[0]*p[0]+T[1]*p[1]+T[2])/z,(T[3]*p[0]+T[4]*p[1]+T[5])/z];};
 const line = l => {
  if (!l) return null;
  const W=l.width||hit.width,H=l.height||hit.height;
  const p=trans([(l.a*l.top+l.b)/W,l.top/H]),q=trans([(l.a*l.end+l.b)/W,l.end/H]);
  if (![...p,...q].every(Number.isFinite)||Math.abs(q[1]-p[1])<.01) return null;
  const a=(q[0]-p[0])*W/((q[1]-p[1])*H),b=p[0]*W-a*p[1]*H;
  const vp=trans([l.vx,l.vy]);return {...l,a,b,top:Math.min(p[1],q[1])*H,end:Math.max(p[1],q[1])*H,vx:vp[0],vy:vp[1],tracked:true};
 };
 const out={...hit,pts:hit.pts?.map(trans),ring:hit.ring?trans(hit.ring):null,rings:hit.rings.map(trans),line:line(hit.line),whiteLine:line(hit.whiteLine),redLine:line(hit.redLine),following:true};
 if(out.pts&&hit.focalPixels){const vy=(out.pts[1][1]-.48*out.pts[0][1])/.52;out.pitch=Math.atan((.5-vy)*hit.height/hit.focalPixels);}
 out.ringCandidates=hit.ringCandidates.map(c=>{
  const center=trans(c.center),b=c.bounds,corners=[[b[0],b[1]],[b[2],b[1]],[b[2],b[3]],[b[0],b[3]]].map(trans),xs=corners.map(p=>p[0]),ys=corners.map(p=>p[1]),bounds=[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)];
  const l=out.whiteLine,dist=l?(center[0]*out.width-l.a*center[1]*out.height-l.b)/Math.hypot(1,l.a):null;
  return {...c,center,bounds,size:[bounds[2]-bounds[0],bounds[3]-bounds[1]],observed:false,whiteSide:dist!=null&&l.quality>=.4&&center[1]*out.height>=l.top-out.height*.12&&center[1]*out.height<=l.end+out.height*.12&&Math.abs(dist)>3?Math.sign(dist):0,whiteDistancePx:dist};
 });
 return out;
}
function roadDetector(options={}) {
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});
 const tmp=options.track===false?null:document.createElement('canvas'),g=tmp?.getContext('2d',{willReadFrequently:true});
 if(tmp){tmp.width=368;tmp.height=207;}
 let tracked=null,mediaTime=null,cached=null;
 return {clear(){tracked=null;mediaTime=null;cached=null;},read(video,width,height,sensor,now){
  const scale=400/Math.max(width,height),W=Math.round(width*scale),H=Math.round(height*scale),k=Math.max(W/video.videoWidth,H/video.videoHeight);
  if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H;tracked=null;cached=null;mediaTime=null;}
  if(Number.isFinite(video.currentTime)&&video.currentTime===mediaTime&&cached)return {...cached,sameFrame:true};
  mediaTime=video.currentTime;
  ctx.drawImage(video,(W-video.videoWidth*k)/2,(H-video.videoHeight*k)/2,video.videoWidth*k,video.videoHeight*k);
  const F=.76*Math.max(video.videoWidth,video.videoHeight)*k,tilt=sensor?.kind==='orientation'?Math.asin(Math.max(-1,Math.min(1,-sensor.r[8]))):null;
  let hit=detectCurb(ctx.getImageData(0,0,W,H).data,W,H,F,tilt>.05&&tilt<1.35?tilt:null);
  hit.focal=F/scale;hit.observedAt=now;hit.frameTime=mediaTime;hit.following=false;
  if(options.track===false){cached=hit;return hit;}
  let features;
  if(hit.rings.length||tracked){g.drawImage(canvas,0,0,368,207);features=GroundTrack.extract(g.getImageData(0,0,368,207).data);}
  if(hit.rings.length){tracked={hit,features,time:now};cached=hit;return hit;}
  if(tracked&&now-tracked.time<800&&features){
   const m=GroundTrack.match(tracked.features,features);
   if(m&&m.count>=12){
    const moved=transformCurbHit(tracked.hit,m.T),valid=moved.rings.every(p=>p.every(x=>Number.isFinite(x)&&x>-.08&&x<1.08));
    const supported=tracked.hit.rings.every(c=>m.inliers.filter(p=>Math.hypot(p[0]-c[0],p[1]-c[1])<.32).length>=5);
    if(valid&&supported){hit={...moved,trackedAt:now,frameTime:mediaTime};cached=hit;return hit;}
   }
  }else tracked=null;
  cached=hit;return hit;
 }};
}
