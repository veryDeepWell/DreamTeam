'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path'),vm=require('node:vm'),os=require('node:os');
const {chromium}=require(process.env.DREAMTEAM_PLAYWRIGHT_MODULE||'playwright-core'),root=path.resolve(__dirname,'..'),c=vm.createContext({structuredClone,URL});
for(const file of ['model.js','calendar-model.js','file-model.js','chat-model.js','document-history.js','board-model.js','fields.js','workspace.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),c);
const fixture=c.seed();fixture.projects.push({id:'p',title:'Проект',description:''});fixture.folders.push({id:'f',project:'p',title:'Схемы',sprint:'',modules:['canvas','kanban']});
fixture.notes.push({id:'legacy',folder:'f',title:'Заметка',body:'Прежний формат',color:'mint',links:[],x:20,y:20});
fixture.tasks.push({id:'task',folder:'f',title:'Починить ворота',no:1,body:'',tag:'',owner:'',due:'',stage:'backlog',links:[],checks:[],comments:[]});
const server=http.createServer((req,res)=>{
 const pathname=new URL(req.url,'http://localhost').pathname,file=path.resolve(root,'.'+decodeURIComponent(pathname==='/'?'/index.html':pathname));
 if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
 fs.readFile(file,(error,data)=>{if(error){res.writeHead(404).end();return;}res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png'})[path.extname(file)]||'application/octet-stream');res.end(data);});
});
(async()=>{
 let browser,page,context;
 try{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));browser=await chromium.launch({channel:'msedge',headless:true});context=await browser.newContext({viewport:{width:1440,height:1000},hasTouch:true});page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));const base='http://127.0.0.1:'+server.address().port;
  await page.goto(base);await page.waitForFunction(()=>typeof workspaceReady!=='undefined'&&workspaceReady);await page.evaluate(async d=>{await workspaceStorage.replace(packWorkspace(upgradeWorkspace(d,true)));},fixture);await page.goto(base+'/#/p/f/canvas');await page.reload();await page.waitForSelector('.canvas');assert.equal(await page.locator('.section-title h2').evaluate(el=>{const r=document.createRange();r.selectNodeContents(el);return r.getClientRects().length;}),1);
  const tool=kind=>page.locator('[data-canvas-draw="'+kind+'"]'),history=action=>page.locator('[data-canvas-tool="'+action+'"]');
  async function screen(points){return page.evaluate(points=>{const el=document.querySelector('.canvas-scroll'),r=el.getBoundingClientRect(),scale=r.width/el.offsetWidth,c=canvasState();return points.map(p=>({x:r.left+(p.x-c.x)*c.zoom*scale,y:r.top+(p.y-c.y)*c.zoom*scale}));},points);}
  async function draw(points,mode='finish'){
   const coords=await screen(points);await page.mouse.move(coords[0].x,coords[0].y);await page.mouse.down();for(const p of coords.slice(1))await page.mouse.move(p.x,p.y,{steps:5});
   if(mode==='escape')await page.keyboard.press('Escape');if(mode==='cancel')await page.evaluate(()=>{const g=canvasStrokeGesture;g.viewport.dispatchEvent(new PointerEvent('pointercancel',{bubbles:true,pointerId:g.pointerId,isPrimary:true}));});
   if(mode==='navigate'){await page.evaluate(()=>openObject('legacy'));await page.waitForFunction(()=>objectId==='legacy'&&dialogKind==='detail');}
   await page.mouse.up();await page.waitForFunction(()=>!canvasStrokeSaving);
   if(mode==='navigate'){assert.equal(await page.evaluate(()=>canvasStrokeGesture),null);await page.keyboard.press('Escape');}
  }
  await tool('line').click();await page.locator('[data-canvas-ink="stroke"]').fill('#ff8800');await page.locator('[data-canvas-ink="strokeWidth"]').selectOption('8');
  await draw([{x:110,y:120},{x:500,y:120}]);await page.waitForFunction(()=>db.notes.some(n=>n.canvasKind==='line'));
  const line=await page.evaluate(()=>db.notes.find(n=>n.canvasKind==='line'));assert.equal(line.strokeWidth,8);assert.equal(line.stroke,'#ff8800');assert.ok(Math.abs(line.x+line.canvasPoints[0][0]*line.width-110)<1);assert.equal(line.canvasPoints[0][1],line.canvasPoints[1][1]);assert.equal(await page.evaluate(()=>dialogKind),'');
  await page.keyboard.press('Control+z');await page.waitForFunction(()=>!db.notes.some(n=>n.canvasKind==='line'));await page.keyboard.press('Control+Shift+z');await page.waitForFunction(()=>db.notes.some(n=>n.canvasKind==='line'));

  await tool('draw').click();await page.locator('[data-canvas-ink="stroke"]').fill('#c3ed89');await page.locator('[data-canvas-ink="strokeWidth"]').selectOption('3');
  await draw([{x:200,y:230},{x:240,y:160},{x:300,y:260},{x:380,y:200},{x:450,y:280}]);await page.waitForFunction(()=>db.notes.some(n=>n.canvasKind==='draw'));
  const ink=await page.evaluate(()=>db.notes.find(n=>n.canvasKind==='draw'));assert.ok(ink.canvasPoints.length>4);assert.equal(ink.strokeWidth,3);
  const count=await page.evaluate(()=>db.notes.length);for(const cancellation of ['escape','cancel','navigate']){await draw([{x:250,y:300},{x:350,y:400}],cancellation);assert.equal(await page.evaluate(()=>db.notes.length),count);}assert.equal(await page.locator('.canvas-draw-preview').count(),0);

  // Drawing accounts for a panned, zoomed camera and does not edit objects below it.
  await page.evaluate(()=>{Object.assign(canvasState(),{x:-200,y:-150,zoom:.8});paintCanvas();});await draw([{x:-100,y:-80},{x:-40,y:20},{x:80,y:-20}]);assert.equal(await page.evaluate(()=>db.notes.find(n=>n.id==='legacy').body),'Прежний формат');

  // A full store retains a pending stroke; retry commits one object and one history entry.
  await page.evaluate(()=>{window.originalCanvasStorageSet=workspaceStorage.transact;workspaceStorage.transact=async()=>{throw new DOMException('Full','QuotaExceededError');};});
  const beforeFailed=await page.evaluate(()=>db.notes.length);await draw([{x:0,y:100},{x:80,y:140},{x:160,y:100}]);await page.waitForSelector('[data-canvas-draw-act="retry"]');assert.equal(await page.evaluate(()=>db.notes.length),beforeFailed);assert.equal(await page.locator('.canvas-draw-preview').count(),1);
  const pendingId=await page.evaluate(()=>canvasStrokePending.record.id);await page.evaluate(()=>{workspaceStorage.transact=originalCanvasStorageSet;delete window.originalCanvasStorageSet;});await page.locator('[data-canvas-draw-act="retry"]').click();await page.waitForFunction(()=>!canvasStrokePending&&!canvasStrokeSaving);assert.match(await page.locator('#toast').textContent(),/Штрих сохранён/);assert.equal(await page.evaluate(id=>db.notes.filter(n=>n.id===id).length,pendingId),1);await history('undo').click();await page.waitForFunction(id=>!db.notes.some(n=>n.id===id),pendingId);await history('redo').click();await page.waitForFunction(id=>db.notes.some(n=>n.id===id),pendingId);

  await tool('').click();await page.locator('[data-canvas-act="fit"]').click();await page.locator('[data-sticky="'+ink.id+'"] .canvas-element-open').evaluate(el=>openObject(el.dataset.id));await page.locator('.detail-tools [data-act="edit"]').click();assert.equal(await page.locator('[name="strokeWidth"]').inputValue(),'3');await page.locator('[name="title"]').fill('Контур ворот');await page.locator('[name="strokeWidth"]').fill('6');await page.locator('[name="width"]').fill(String(ink.width*1.5));await page.locator('#canvas-element-form [type="submit"]').click();await page.waitForFunction(()=>dialogKind==='detail');assert.equal(await page.evaluate(id=>db.notes.find(n=>n.id===id).strokeWidth,ink.id),6);await page.keyboard.press('Escape');
  await page.locator('[data-canvas-tool="selection"]').click();await page.keyboard.press('Escape');await page.locator('[data-canvas-pick="'+ink.id+'"]').click();await page.locator('[data-canvas-pick="'+line.id+'"]').click();await page.locator('[data-canvas-frame-act="from-selection"]').click();await page.locator('[name="title"]').fill('План ворот');await page.locator('#canvas-element-form [type="submit"]').click();await page.waitForFunction(()=>dialogKind==='');assert.equal(await page.evaluate(id=>!!db.notes.find(n=>n.id===id).canvasFrame,ink.id),true);await page.locator('[data-canvas-tool="selection"]').click();await page.keyboard.press('Escape');
  await page.locator('[data-canvas-act="fit"]').click();await page.screenshot({path:path.join(os.tmpdir(),'dreamteam-canvas-drawing.png')});
  await page.reload();await page.waitForSelector('[data-canvas-kind="draw"]');assert.equal(await history('undo').isDisabled(),true);assert.equal(await page.evaluate(id=>db.notes.find(n=>n.id===id).title,ink.id),'Контур ворот');

  // A real touch gesture creates a stroke on the mobile viewport.
  await page.setViewportSize({width:390,height:844});await tool('draw').click();await page.locator('[data-canvas-ink="stroke"]').fill('#bfb2ce');const touch=await context.newCDPSession(page),bounds=await page.locator('.canvas-scroll').boundingBox(),touchBefore=await page.evaluate(()=>db.notes.length);
  await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:bounds.x+70,y:bounds.y+70}]});for(const [x,y] of [[100,110],[150,70],[200,130]])await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:bounds.x+x,y:bounds.y+y}]});await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await page.waitForFunction(n=>!canvasStrokeSaving&&db.notes.length===n+1,touchBefore);await touch.detach();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false);await page.screenshot({path:path.join(os.tmpdir(),'dreamteam-canvas-drawing-mobile.png')});assert.ok(c.validModel(await page.evaluate(()=>packWorkspace(db))));assert.deepEqual(errors,[]);console.log('PASS: lines, pencil, zoom/pan, Escape/cancel, quota retry, editing, frames, JSON persistence and mobile touch.');
 }catch(error){console.error(error);throw error;}finally{if(page)await page.screenshot({path:path.join(os.tmpdir(),'dreamteam-canvas-drawing-debug.png')}).catch(()=>{});server.closeAllConnections();await new Promise(r=>server.close(r));if(context)await context.close();if(browser)await browser.close();}
})().catch(()=>{process.exitCode=1;});
