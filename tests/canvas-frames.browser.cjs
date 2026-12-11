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
  await new Promise(r=>server.listen(0,'127.0.0.1',r));browser=await chromium.launch({channel:'msedge',headless:true});
  context=await browser.newContext({viewport:{width:1440,height:1000}});page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));const base='http://127.0.0.1:'+server.address().port;
  await page.goto(base);await page.waitForFunction(()=>typeof workspaceReady!=='undefined'&&workspaceReady);await page.evaluate(async d=>{await workspaceStorage.replace(packWorkspace(upgradeWorkspace(d,true)));},fixture);await page.goto(base+'/#/p/f/canvas');await page.reload();await page.waitForSelector('.canvas');
  const tool=a=>page.locator('[data-canvas-tool="'+a+'"]'),frameAction=a=>page.locator('[data-canvas-frame-act="'+a+'"]'),submit=()=>page.locator('#canvas-element-form [type="submit"]').click();
  async function create(title,x){await page.locator('[data-canvas-new="rect"]').click();await page.locator('[name="title"]').fill(title);await page.locator('[name="x"]').fill(String(x));await page.locator('[name="y"]').fill('200');await submit();await page.waitForFunction(()=>dialogKind==='');return page.evaluate(title=>db.notes.find(n=>n.title===title).id,title);}
  const a=await create('Вход',300),b=await create('Ворота',650);
  await tool('selection').click();await page.keyboard.press('Escape');await page.locator('[data-canvas-pick="'+a+'"]').click();await page.locator('[data-canvas-pick="'+b+'"]').click();await frameAction('from-selection').click();await page.locator('[name="title"]').fill('Северный вход');await submit();await page.waitForFunction(()=>dialogKind==='');
  const frame=await page.evaluate(()=>db.notes.find(n=>n.canvasKind==='frame').id);
  assert.equal(await page.evaluate(id=>db.notes.filter(n=>n.canvasFrame===id).length,frame),2);
  await tool('undo').click();await page.waitForFunction(()=>!db.notes.some(n=>n.canvasKind==='frame'));assert.equal(await page.evaluate(()=>db.notes.some(n=>n.canvasFrame)),false);
  await tool('redo').click();await page.waitForFunction(id=>db.notes.some(n=>n.id===id),frame);await tool('selection').click();await page.keyboard.press('Escape');

  const before=await page.evaluate(id=>({frame:structuredClone(db.notes.find(n=>n.id===id)),members:db.notes.filter(n=>n.canvasFrame===id)}),frame);
  const handle=page.locator('[data-sticky="'+frame+'"] .sticky-handle'),r=await handle.boundingBox();await page.mouse.move(r.x+10,r.y+10);await page.mouse.down();await page.mouse.move(r.x+70,r.y+50,{steps:10});await page.mouse.up();
  await page.waitForFunction(({frame,x})=>db.notes.find(n=>n.id===frame).x>x,{frame,x:before.frame.x});
  const moved=await page.evaluate(id=>db.notes.find(n=>n.id===id),frame),dx=moved.x-before.frame.x,dy=moved.y-before.frame.y;
  for(const n of before.members){const after=await page.evaluate(id=>db.notes.find(n=>n.id===id),n.id);assert.equal(after.x,n.x+dx);assert.equal(after.y,n.y+dy);}
  await tool('undo').click();await page.waitForFunction(({frame,x})=>db.notes.find(n=>n.id===frame).x===x,{frame,x:before.frame.x});await tool('redo').click();await page.waitForFunction(({frame,x})=>db.notes.find(n=>n.id===frame).x===x,{frame,x:moved.x});

  // An open frame form must not move a newer child edit from another tab.
  await page.locator('[data-sticky="'+frame+'"] .canvas-frame-open').evaluate(el=>openObject(el.dataset.id));await page.locator('.detail-tools [data-act="edit"]').click();await page.locator('[name="x"]').fill(String(moved.x+100));
  const remote=await context.newPage();await remote.goto(base+'/#/p/f/canvas');await remote.waitForFunction(()=>typeof workspaceReady!=='undefined'&&workspaceReady);await remote.evaluate(async id=>{await alter(d=>d.notes.find(n=>n.id===id).body='Новая правка');},a);await page.waitForFunction(id=>db.notes.find(n=>n.id===id).body==='Новая правка',a);
  const snapshot=await page.evaluate(()=>JSON.stringify(db.notes));await submit();await page.waitForSelector('.dialog-notice');assert.match(await page.locator('.dialog-notice').textContent(),/измен/);assert.equal(await page.evaluate(()=>JSON.stringify(db.notes)),snapshot);await remote.close();await page.keyboard.press('Escape');

  // Membership uses the same history; removing a member keeps the element.
  await tool('selection').click();await page.keyboard.press('Escape');await page.locator('[data-canvas-pick="'+a+'"]').click();await frameAction('members').click();await page.locator('[name="frameId"]').selectOption('');await page.locator('#canvas-frame-members-form [type="submit"]').click();await page.waitForFunction(id=>!db.notes.find(n=>n.id===id).canvasFrame,a);
  await tool('undo').click();await page.waitForFunction(({a,frame})=>db.notes.find(n=>n.id===a).canvasFrame===frame,{a,frame});await tool('selection').click();await page.keyboard.press('Escape');

  // The card-to-frame route and a direct URL both fit the camera to the frame.
  await page.evaluate(async id=>{await alter(d=>d.tasks.find(t=>t.id==='task').links.push(id));openObject('task');},frame);await page.waitForFunction(()=>objectId==='task'&&dialogKind==='detail');
  await page.locator('.related[data-id="'+frame+'"]').click();await page.waitForFunction(id=>objectId===id&&view==='canvas',frame);
  assert.equal(page.url(),base+'/#/p/f/canvas/'+frame);await page.reload();await page.waitForFunction(()=>dialogKind==='detail');
  const framed=await page.evaluate(id=>{const n=db.notes.find(n=>n.id===id),el=document.querySelector('.canvas-scroll'),camera=canvasState();return {x:n.x,y:n.y,width:n.width,height:n.height,camera,viewport:{width:el.clientWidth,height:el.clientHeight}};},frame);
  assert.ok(Math.abs((framed.x+framed.width/2-framed.camera.x)*framed.camera.zoom-framed.viewport.width/2)<1);
  assert.ok(Math.abs((framed.y+framed.height/2-framed.camera.y)*framed.camera.zoom-framed.viewport.height/2)<1);
  assert.equal(await page.locator('.detail-section').filter({hasText:'Содержимое фрейма'}).count(),1);await frameAction('show').click();await page.waitForFunction(()=>dialogKind==='');
  await page.locator('[data-canvas-act="home"]').click();await page.locator('[data-canvas-frame-jump]').selectOption(frame);assert.ok(await page.evaluate(()=>canvasState().x!==0));
  await page.screenshot({path:path.join(os.tmpdir(),'dreamteam-canvas-frames.png')});
  await page.reload();await page.waitForSelector('.canvas-frame');assert.equal(await tool('undo').isDisabled(),true);assert.equal(await page.evaluate(id=>db.notes.filter(n=>n.canvasFrame===id).length,frame),2);
  await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false);await page.locator('[data-canvas-frame-jump]').selectOption(frame);await page.screenshot({path:path.join(os.tmpdir(),'dreamteam-canvas-frames-mobile.png')});
  await page.evaluate(async id=>{await alter(d=>changeObjectState(d,id,'archive',0));render();},frame);assert.equal(await page.locator('.canvas-frame').count(),0);assert.equal(await page.locator('[data-sticky="'+a+'"]').count(),1);

  assert.ok(c.validModel(await page.evaluate(()=>packWorkspace(db))));assert.deepEqual(errors,[]);console.log('Canvas frames browser checks passed');
 }catch(error){console.error(error);throw error;}finally{if(page)await page.screenshot({path:path.join(os.tmpdir(),'dreamteam-canvas-frames-debug.png')}).catch(()=>{});server.closeAllConnections();await new Promise(r=>server.close(r));if(context)await context.close();if(browser)await browser.close();}
})().catch(()=>{process.exitCode=1;});
