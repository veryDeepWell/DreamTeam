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
for(let i=0;i<12;i++)fixture.notes.push({id:'c'+i,folder:'f',title:'Карточка '+i,body:'',color:'mint',links:[],canvasKind:'rect',x:300+i*150,y:180,width:120,height:100,stroke:'#364330',arrowBack:false,arrowDown:true});
(async()=>{
 let browser,context,page;
 try{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));browser=await chromium.launch({channel:'msedge',headless:true});context=await browser.newContext({viewport:{width:1920,height:1080},hasTouch:true});page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));const base='http://127.0.0.1:'+server.address().port;
  await page.goto(base);await page.waitForFunction(()=>typeof workspaceReady!=='undefined'&&workspaceReady);await page.evaluate(async d=>{await workspaceStorage.replace(packWorkspace(upgradeWorkspace(d,true)));},fixture);await page.goto(base+'/#/p/f/canvas');await page.reload();await page.waitForSelector('.canvas');
  async function metrics(){return page.evaluate(()=>{const box=s=>{const r=document.querySelector(s).getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height};};return {canvas:box('.canvas-scroll'),dock:box('.canvas-dock'),topbar:box('.topbar'),tabs:box('.tabs'),scale:getComputedStyle(document.documentElement).getPropertyValue('--ui-scale').trim(),overflow:document.documentElement.scrollWidth>innerWidth+2};});}
  for(const size of [{width:1920,height:1080},{width:1440,height:900},{width:1280,height:720}]){
   await page.setViewportSize(size);const m=await metrics();assert.equal(await page.locator('.project-head').count(),0);assert.ok(m.tabs.y>=m.topbar.bottom-1&&m.tabs.y<=m.topbar.bottom+1);assert.ok(m.canvas.y<115);assert.ok(m.canvas.height>size.height*.75);assert.ok(m.dock.x>=m.canvas.right+4);assert.ok(m.dock.width<245);assert.equal(m.overflow,false);assert.equal(m.scale,'.85');
  }
  await page.setViewportSize({width:1920,height:1080});const before=await metrics();await page.evaluate(()=>{canvasSelection().ids=new Set(Array.from({length:12},(_,i)=>'c'+i));canvasRefreshSelection();});assert.deepEqual((await metrics()).canvas,before.canvas);await page.locator('[data-canvas-quick="auto"]').click();await page.waitForSelector('#canvas-auto-form');const frame=await page.evaluate(()=>db.notes.find(n=>n.canvasLayout).id);assert.deepEqual((await metrics()).canvas,before.canvas);
  assert.equal(await page.evaluate(()=>Boolean(document.querySelector('.canvas-scroll .canvas-transform-tools'))),false);
  assert.equal(await page.evaluate(()=>[...document.querySelectorAll('.canvas-icon-button')].every(b=>b.getAttribute('aria-label')&&b.title&&b.querySelector('svg')?.children.length&&!b.textContent.trim())),true);
  await page.setViewportSize({width:1440,height:900});const dockScroll=page.locator('.canvas-dock-body'),padding=page.locator('#canvas-auto-form [name="padding_bottom"]');await padding.scrollIntoViewIfNeeded();const scrollBefore=await dockScroll.evaluate(el=>el.scrollTop);assert.ok(scrollBefore>0);await padding.fill('22');await padding.press('Enter');await page.waitForFunction(()=>!canvasLayoutSaving);assert.ok(Math.abs((await dockScroll.evaluate(el=>el.scrollTop))-scrollBefore)<2);
  const safe=await page.evaluate(()=>{const el=document.querySelector('.canvas-scroll'),r=el.getBoundingClientRect();return Boolean(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('.canvas-scroll'));});assert.equal(safe,true);
  await page.setViewportSize({width:1920,height:1080});await dockScroll.evaluate(el=>el.scrollTop=0);await page.locator('[data-canvas-act="fit"]').click();await page.screenshot({path:path.join(os.tmpdir(),'dreamteam-canvas-ui-desktop.png')});
  // The keyboard exposes the icon's accessible name and executes its original action.
  await page.locator('[data-canvas-quick="edit"]').focus();await page.keyboard.press('Enter');await page.waitForFunction(()=>dialogKind==='canvas-element');assert.equal(await page.locator('#canvas-element-form [name="title"]').inputValue(),'Автокомпоновка');await page.keyboard.press('Escape');
  await page.setViewportSize({width:390,height:844});const mobile=await metrics();assert.ok(mobile.dock.y>=mobile.canvas.bottom+4);assert.ok(mobile.canvas.height>844*.48);assert.ok(mobile.dock.height<844*.4);assert.equal(mobile.overflow,false);assert.equal(mobile.scale,'.85');
  const mobileGap=page.locator('#canvas-auto-form [name="autoGap"]');await mobileGap.fill('28');await mobileGap.press('Enter');await page.waitForFunction(()=>!canvasLayoutSaving);assert.equal(await page.evaluate(id=>db.notes.find(n=>n.id===id).canvasLayout.gap,frame),28);const selected=await metrics();assert.ok(selected.dock.y>=selected.canvas.bottom+4);assert.equal(selected.overflow,false);
  await dockScroll.evaluate(el=>el.scrollTop=0);await page.locator('[data-canvas-act="fit"]').click();await page.screenshot({path:path.join(os.tmpdir(),'dreamteam-canvas-ui-mobile.png')});assert.deepEqual(errors,[]);console.log('PASS: compact header, separate right dock, stable canvas, accessible icon actions, inspector scroll, 85% scale and bounded mobile panel.');
 }finally{if(page)await page.screenshot({path:path.join(os.tmpdir(),'dreamteam-canvas-ui-debug.png')}).catch(()=>{});server.closeAllConnections();await new Promise(r=>server.close(r));if(context)await context.close();if(browser)await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
