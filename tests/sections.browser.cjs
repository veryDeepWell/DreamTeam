'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path'),os=require('node:os');
const {chromium}=require(process.env.DREAMTEAM_PLAYWRIGHT_MODULE||'playwright-core'),root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const pathname=new URL(req.url,'http://localhost').pathname,file=path.resolve(root,'.'+decodeURIComponent(pathname==='/'?'/index.html':pathname));if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}fs.readFile(file,(error,data)=>{if(error){res.writeHead(404).end();return;}res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png'})[path.extname(file)]||'application/octet-stream');res.end(data);});});
(async()=>{let browser,context,page;try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));browser=await chromium.launch({channel:'msedge',headless:true,args:['--disable-gpu']});context=await browser.newContext({viewport:{width:1440,height:1000},acceptDownloads:true});page=await context.newPage();page.setDefaultTimeout(15000);const errors=[];page.on('pageerror',e=>errors.push(e.message));const base='http://127.0.0.1:'+server.address().port,ready=tab=>tab.waitForFunction(()=>typeof workspaceReady!=='undefined'&&workspaceReady);
 await page.goto(base);await ready(page);await page.evaluate(async()=>{const d=seed();for(const id of ['p','q','r'])d.projects.push({id,title:'Проект '+id,description:''});for(const [id,parentId,title] of [['a','','Альфа'],['x','a','Первая подпапка'],['b','','Бета'],['y','a','Вторая подпапка'],['z','','Зета']])d.folders.push({id,project:'p',...(parentId?{parentId}:{}),title,sprint:'',modules:[...moduleKeys],canvasViewport:{x:12,y:34,zoom:1.2}});for(const f of d.folders)d.notes.push({id:'note-'+f.id,folder:f.id,title:f.title,body:'Content',links:['note-a'],color:'mint',x:20,y:20});await workspaceStorage.replace(packWorkspace(d));});
 await page.goto(base+'/#/p/a/canvas');await page.reload();await ready(page);
 const tools=['review','questions','decisions','glossary','assessments','proposals','variables'];
 const checkHeight=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollHeight===innerHeight&&Math.abs(document.querySelector('main').getBoundingClientRect().bottom-innerHeight)<1));
 await checkHeight();
 for(const key of tools){
  await page.click('.module-settings');await page.click('#modules-form [data-tool='+key+']');
  await page.waitForFunction(k=>view===k&&!dlg.open,key);await page.goBack();await page.waitForSelector('.module-settings');
 }
 await page.click('.module-settings');
 for(const key of tools)await page.check('[name=tool_'+key+']');
 await page.click('#modules-form .primary');await page.waitForSelector('.folder-module-list [data-tool=review]',{state:'attached'});
 await page.reload();await ready(page);
 assert.equal(await page.locator('.folder-module-list [data-tool]').count(),tools.length);
 assert.equal(await page.locator('.tabs [data-tool]').count(),tools.length);
 assert.ok(await page.evaluate(()=>!db.folders.find(f=>f.id==='b').projectTools));
 for(const [width,height] of [[1920,933],[1366,768]]){
  await page.setViewportSize({width,height});
  for(const key of ['kanban','canvas','calendar','chat','files','graph','documents']){
   await page.click('.section-menu:nth-child(2)>summary');await page.click('.tabs [data-home-folder=a][data-view='+key+']');await page.waitForFunction(k=>view===k,key);await checkHeight();
   assert.ok(await page.evaluate(()=>$('.section-nav').scrollWidth<=$('.section-nav').clientWidth&&$('.section-current').innerText.trim()===moduleNames[view]));
  }
  for(const key of tools){
   await page.click('.section-menu:first-child>summary');await page.click('.tabs [data-tool='+key+']');await page.waitForFunction(k=>view===k&&!dlg.open,key);
   await page.waitForSelector('#tool-page h1');await checkHeight();
  }
  const rect=await page.locator('.module-settings').boundingBox();assert.ok(rect.x>=0&&rect.x+rect.width<=width);
 }
 await page.click('.module-settings');await page.uncheck('[name=tool_questions]');await page.click('#modules-form .primary');
 await page.waitForSelector('.folder-module-list [data-tool=questions]',{state:'detached'});
 await page.click('.section-menu:first-child>summary');
 assert.ok(await page.isVisible('.tabs [data-tool=questions]'));
 await page.keyboard.press('Escape');
 assert.equal(await page.locator('.section-menu[open]').count(),0);
 await page.click('.section-menu:first-child>summary');await page.click('.section-menu:nth-child(2)>summary');
 assert.equal(await page.locator('.section-menu[open]').count(),1);
 await page.click('.section-current');
 assert.equal(await page.locator('.section-menu[open]').count(),0);
 await page.click('.directory-open');
 await page.fill('dialog .directory-filter input','вопр');
 assert.equal(await page.locator('dialog .home-path:visible').count(),0);
 assert.equal(await page.locator('dialog .home-tile:visible').count(),1);
 await page.click('dialog .home-tile[data-tool=questions]');
 await page.waitForFunction(()=>view==='questions'&&!dlg.open);
 await page.click('.directory-open');
 await page.fill('dialog .directory-filter input','доска');
 assert.equal(await page.locator('dialog .home-tile:visible').count(),0);
 await page.click('dialog [data-home-folder=a][data-view=canvas]');
 await page.waitForFunction(()=>view==='canvas'&&folder.id==='a'&&!dlg.open);
 await page.setViewportSize({width:375,height:667});
 await page.click('.topbar .search-trigger');await page.fill('#query','Добавить заметку');
 assert.ok(await page.evaluate(()=>dlg.scrollWidth<=dlg.clientWidth+1));
 await page.click('#results .result');await page.waitForSelector('#editor[data-type=note]');
 await page.keyboard.press('Escape');
 const back=async()=>{
  assert.equal(await page.locator('main>.tabs:visible').count(),0);
  await page.click('.mobile-sections');await page.waitForSelector('.home-directory');
  assert.ok(await page.evaluate(()=>view==='project'&&document.querySelector('#content').scrollWidth<=document.querySelector('#content').clientWidth+1));
 };
 await back();
 await page.screenshot({path:path.join(os.tmpdir(),'dt-mobile-sections.png')});
 for(const key of tools){
  await page.click('.home-tile[data-tool='+key+']');
  await page.waitForFunction(k=>view===k&&!dlg.open,key);await checkHeight();await back();
 }
 for(const key of ['kanban','canvas','calendar','chat','files','graph','documents','reports']){
  await page.click('[data-home-folder=x][data-view='+key+']');
  await page.waitForFunction(k=>view===k&&folder.id==='x',key);await checkHeight();await back();
 }
 await page.click('.home-modules[data-id=x]');
 await page.uncheck('[name=module_calendar]');await page.click('#modules-form .primary');
 await page.waitForSelector('[data-home-folder=x][data-view=calendar]',{state:'detached'});
 assert.ok(await page.isVisible('[data-home-folder=a][data-view=calendar]'));
 await page.click('.home-modules[data-id=x]');
 await page.check('[name=module_calendar]');await page.click('#modules-form .primary');
 await page.waitForSelector('[data-home-folder=x][data-view=calendar]');
 await page.setViewportSize({width:320,height:568});
 await page.click('.home-tile[data-tool=questions]');
 await page.reload();await ready(page);await back();
 await page.setViewportSize({width:1366,height:768});
 await page.click('[data-home-folder=x][data-view=kanban]');
 await page.waitForSelector('.tabs .module-settings');
 assert.equal(await page.locator('.mobile-sections:visible').count(),0);
 assert.equal(await page.locator('.sidebar [data-qa=list],footer,.workspace').count(),0);
 assert.deepEqual(errors,[]);console.log('PASS sections: seven tools, settings, folder and project menus, reload and no page overflow across seven views on desktop/mobile.');
}finally{await browser?.close();server.close();}})().catch(err=>{console.error(err);process.exitCode=1;});
