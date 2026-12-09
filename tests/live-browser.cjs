'use strict';
// Usage: node tests/live-browser.cjs /absolute/path/to/on-site-screenshot.jpeg
// The screenshot is a private test fixture and is never copied into the repository.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const {chromium} = require('playwright');
const root = path.resolve(__dirname, '..');
const photo = process.argv[2] || process.env.FIELD_SCREENSHOT;
if (!photo || !fs.existsSync(photo)) throw new Error('Pass the latest 706×1536 on-site screenshot as FIELD_SCREENSHOT or the first argument.');
const meta = JSON.parse(fs.readFileSync(path.join(root, 'assets/corridor-meta.json')));
const a = meta.stations[0];
const position = {latitude:a[5] - (201.5-a[3])/110790, longitude:a[4]+(-1-a[1])/101000, accuracy:3};
const contentTypes = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.glb':'model/gltf-binary','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.svg':'image/svg+xml','.mp4':'video/mp4','.bin':'application/octet-stream'};
const served = new Set();
const server = http.createServer((req,res)=>{
  const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  const filename = pathname === '/__test/latest.jpeg' ? path.resolve(photo) : path.resolve(root, '.' + pathname);
  if (pathname !== '/__test/latest.jpeg' && !filename.startsWith(root + path.sep)) {res.writeHead(403).end();return;}
  fs.readFile(filename, (err, bytes)=>{
    if(err){res.writeHead(404).end();return;}
    served.add(pathname);res.writeHead(200, {'Content-Type':contentTypes[path.extname(filename)] || 'application/octet-stream', 'Cache-Control':'no-store'});res.end(bytes);
  });
});
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const url = `http://127.0.0.1:${server.address().port}/route.html?s=216`;
  let browser;
  try {
    browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || chromium.executablePath(),headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required']});
    const context = await browser.newContext({viewport:{width:393,height:668},deviceScaleFactor:1,isMobile:true,hasTouch:true});
    await context.addInitScript(({position})=>{
      window.__fieldTest = {draws:0,clears:0,cameraStarts:0,sensorEnabled:true,streams:[],frames:0,visibility:true};
      const state = window.__fieldTest;
      const nativeDraw = WebGLRenderingContext.prototype.drawArrays;
      const nativeClear = WebGLRenderingContext.prototype.clear;
      const nativeMatrix = WebGLRenderingContext.prototype.uniformMatrix4fv;
      WebGLRenderingContext.prototype.uniformMatrix4fv = function(location,transpose,matrix){if(this.canvas.id==='world')state.matrix=Array.from(matrix);return nativeMatrix.call(this,location,transpose,matrix);};
      WebGLRenderingContext.prototype.drawArrays = function(...args){if(this.canvas.id==='world')state.draws++;return nativeDraw.apply(this,args);};
      WebGLRenderingContext.prototype.clear = function(...args){if(this.canvas.id==='world')state.clears++;return nativeClear.apply(this,args);};
      const geoTimers = new Map();let watchId=0;
      Object.defineProperty(navigator, 'geolocation', {configurable:true,value:{
        watchPosition(ok){const id=++watchId;const emit=()=>ok({coords:{...position,altitude:null,altitudeAccuracy:null,heading:null,speed:null},timestamp:Date.now()});emit();geoTimers.set(id,setInterval(emit,250));return id;},
        clearWatch(id){clearInterval(geoTimers.get(id));geoTimers.delete(id);},
        getCurrentPosition(ok){ok({coords:position,timestamp:Date.now()});}
      }});
      for(const key of ['DeviceOrientationEvent','DeviceMotionEvent']){
        if(!window[key]) window[key] = Event;
        Object.defineProperty(window[key],'requestPermission',{configurable:true,value:async()=> 'granted'});
      }
      function orientation(){
        if(!state.sensorEnabled)return;
        const e=new Event('deviceorientation');
        for(const [key,value] of Object.entries({alpha:3.217,beta:73.384,gamma:0,absolute:true,webkitCompassHeading:356.783,webkitCompassAccuracy:5}))Object.defineProperty(e,key,{value});
        dispatchEvent(e);
      }
      state.sensorTimer=setInterval(orientation,16);
      const fakeGetUserMedia=async()=>{
        state.cameraStarts++;
        const image=new Image();image.src='/__test/latest.jpeg';await image.decode();
        const canvas=document.createElement('canvas');canvas.width=706;canvas.height=1201;
        const ctx=canvas.getContext('2d');
        const draw=()=>{ctx.drawImage(image,0,197,706,1201,0,0,706,1201);state.frames++;};
        draw();const stream=canvas.captureStream(30);const timer=setInterval(draw,33);
        const track=stream.getVideoTracks()[0];const stop=track.stop.bind(track);track.stop=()=>{clearInterval(timer);stop();};
        track.getSettings=()=>({width:706,height:1201,frameRate:30,facingMode:'environment'});
        state.streams.push(stream);return stream;
      };
      if(!navigator.mediaDevices)Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{}});
      Object.defineProperty(navigator.mediaDevices,'getUserMedia',{configurable:true,value:fakeGetUserMedia});
    },{position});
    const page=await context.newPage();page.setDefaultTimeout(10000);page.setDefaultNavigationTimeout(20000);const errors=[];const failed=[];
    page.on('console',m=>{if(m.type()==='error')console.error('Browser console:',m.text());});
    page.on('pageerror',e=>errors.push(e.message));
    page.on('requestfailed',r=>{if(!r.url().includes('favicon'))failed.push(`${r.method()} ${r.url()}: ${r.failure()?.errorText}`);});
    await page.goto(url,{waitUntil:'networkidle'});
    await page.waitForFunction(()=>document.getElementById('video').readyState>=2 && document.getElementById('geo').textContent.includes('GPS')).catch(async err=>{console.error('Readiness state:',await page.evaluate(()=>({status:document.getElementById('status')?.textContent,geo:document.getElementById('geo')?.textContent,ready:document.getElementById('video')?.readyState,test:({...window.__fieldTest,streams:undefined})})),errors);throw err;});
    assert.ok(served.has('/walk.js') && served.has('/corridor.js'),'route.html must use the real walk.js → corridor.js entry');
    assert.ok(served.has('/assets/walk45.glb'),'combined original zone 4 and 5 GLB must load');
    await page.waitForTimeout(850);
    let status=await page.locator('#status').textContent();
    assert.ok(!/模型載入失敗|暫時無法|相機開啟失敗/.test(status),status);
    const liveBefore=await page.evaluate(()=>({...window.__fieldTest,streams:undefined,sensorTimer:undefined}));
    assert.ok(liveBefore.frames>2,'fixture video must actually produce frames');
    assert.equal(await page.locator('#video').isVisible(),true);

    await page.locator('[data-mode="existing"]').click();
    await page.waitForTimeout(120);
    const existingDraws=await page.evaluate(()=>window.__fieldTest.draws);
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(()=>window.__fieldTest.draws),existingDraws,'existing mode must not draw model triangles');
    assert.equal(await page.locator('[data-mode="existing"]').getAttribute('aria-pressed'),'true');
    await page.locator('[data-mode="built"]').click();

    await page.locator('#model').click();
    await page.waitForFunction(()=>!document.getElementById('travel').hidden);
    assert.equal(await page.locator('#video').isVisible(),false);
    const stationLabel=await page.locator('#sta').textContent();
    assert.match(stationLabel,/第 5 工區/);
    const modelStart=await page.evaluate(()=>window.__fieldTest.draws);
    await page.locator('#zoomIn').click();
    assert.ok(await page.evaluate(()=>window.__fieldTest.draws)>modelStart,'zone 5 3D model must render after zoom');
    const chain=page.locator('#chain');
    await chain.evaluate(el=>{el.value='58';el.dispatchEvent(new Event('input',{bubbles:true}));});
    await page.waitForFunction(()=>document.getElementById('sta').textContent.includes('B0+058'));
    await chain.evaluate(el=>{el.value='216';el.dispatchEvent(new Event('input',{bubbles:true}));});
    await page.waitForFunction(()=>document.getElementById('sta').textContent.includes('第 5 工區'));

    await page.locator('#cam').click();
    await page.waitForFunction(()=>document.getElementById('video').readyState>=2 && document.getElementById('geo').textContent.includes('GPS')).catch(async err=>{console.error('Readiness state:',await page.evaluate(()=>({status:document.getElementById('status')?.textContent,geo:document.getElementById('geo')?.textContent,ready:document.getElementById('video')?.readyState,test:({...window.__fieldTest,streams:undefined})})),errors);throw err;});
    await page.waitForTimeout(650);
    assert.ok(await page.evaluate(()=>window.__fieldTest.cameraStarts)>=2,'camera must restart after 3D preview');
    status=await page.locator('#status').textContent();
    assert.ok(!/模型載入失敗|暫時無法|相機開啟失敗/.test(status),status);
    const liveDraws=await page.evaluate(()=>window.__fieldTest.draws);
    await page.waitForTimeout(300);
    const continuedDraws=await page.evaluate(()=>window.__fieldTest.draws);
    assert.ok(continuedDraws>liveDraws,`actual photograph and live sensors must render an overlay before stale-state check: ${status}`);
    // This screenshot has no recorded IMU/GPS stream, so it verifies the live
    // integration and controls, not an independent field alignment accuracy.
    const matrixBefore = await page.evaluate(()=>window.__fieldTest.matrix);
    assert.ok(matrixBefore.length===16 && matrixBefore.every(Number.isFinite),'live route pose produces a finite WebGL projection');
    const saturation=page.locator('#modelSaturation');
    await saturation.focus();await saturation.press('Home');
    assert.equal(await page.locator('#modelSaturationValue').textContent(),'0%');
    assert.equal(await page.locator('#world').evaluate(el=>el.style.filter),'saturate(0)');
    await saturation.press('End');
    assert.equal(await page.locator('#modelSaturationValue').textContent(),'200%');
    assert.equal(await page.locator('#world').evaluate(el=>el.style.filter),'saturate(2)');
    for(const id of ['video','front'])assert.equal(await page.locator('#'+id).evaluate(el=>el.style.filter),'');
    assert.equal(await page.locator('#video').isVisible(),true,'saturation control preserves live camera');

    // V44+ explicitly keeps the model during brief sensor interruption and
    // labels the held pose as an estimate, as requested for continuous viewing.
    await page.evaluate(()=>window.__fieldTest.sensorEnabled=false);
    await page.waitForTimeout(650);
    const staleDraws=await page.evaluate(()=>window.__fieldTest.draws);
    const staleMatrix=await page.evaluate(()=>window.__fieldTest.matrix);
    await page.waitForTimeout(300);
    assert.ok(await page.evaluate(()=>window.__fieldTest.draws)>staleDraws,'brief sensor loss retains the model estimate');
    assert.deepEqual(await page.evaluate(()=>window.__fieldTest.matrix),staleMatrix,'without new pose or GPS the projection stays fixed');
    const staleStatus=await page.locator('#status').textContent();
    assert.match(staleStatus,/姿態暫停.*估計/,'held orientation must have a truthful visible state');
    await page.evaluate(()=>window.__fieldTest.sensorEnabled=true);
    await page.waitForTimeout(650);
    const recoveredStatus=await page.locator('#status').textContent();
    assert.ok(!/模型載入失敗|暫時無法|相機開啟失敗/.test(recoveredStatus),recoveredStatus);
    assert.deepEqual(errors,[],'no uncaught application errors');
    assert.deepEqual(failed,[],'no failed application requests');
    console.log(JSON.stringify({result:'passed',initialStatus:status,staleStatus,recoveredStatus,liveOverlayDrawsIn300ms:continuedDraws-liveDraws,fixtureFrames:liveBefore.frames,checked:['real route entry and script injection','original combined GLB loaded','existing mode clears','zone 5 model renders','zone 4/5 preview switch','camera resumes','finite current route projection','live model-only saturation control','sensor interruption preserves estimated pose','sensor recovery','no JS errors or failed requests']},null,2));
  } finally {if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(err=>{console.error(err);process.exitCode=1;});
