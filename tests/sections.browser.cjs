'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path'),os=require('node:os');
const {chromium}=require(process.env.DREAMTEAM_PLAYWRIGHT_MODULE||'playwright-core'),root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const pathname=new URL(req.url,'http://localhost').pathname,file=path.resolve(root,'.'+decodeURIComponent(pathname==='/'?'/index.html':pathname));if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}fs.readFile(file,(error,data)=>{if(error){res.writeHead(404).end();return;}res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png'})[path.extname(file)]||'application/octet-stream');res.end(data);});});
(async()=>{let browser,context,page;try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));browser=await chromium.launch({channel:'msedge',headless:true,args:['--disable-gpu']});context=await browser.newContext({viewport:{width:1440,height:1000},acceptDownloads:true});page=await context.newPage();page.setDefaultTimeout(15000);const errors=[];page.on('pageerror',e=>errors.push(e.message));const base='http://127.0.0.1:'+server.address().port,ready=tab=>tab.waitForFunction(()=>typeof workspaceReady!=='undefined'&&workspaceReady);
 await page.goto(base);await ready(page);await page.evaluate(async()=>{const d=seed();for(const id of ['p','q','r'])d.projects.push({id,title:'Проект '+id,description:''});for(const [id,parentId,title] of [['a','','Альфа'],['x','a','Первая подпапка'],['b','','Бета'],['y','a','Вторая подпапка'],['z','','Зета']])d.folders.push({id,project:'p',...(parentId?{parentId}:{}),title,sprint:'',modules:[...moduleKeys],canvasViewport:{x:12,y:34,zoom:1.2}});for(const f of d.folders)d.notes.push({id:'note-'+f.id,folder:f.id,title:f.title,body:'Content',links:['note-a'],color:'mint',x:20,y:20});await workspaceStorage.replace(packWorkspace(d));});
 await page.goto(base+'/#/p/a/canvas');await page.reload();await ready(page);
 const tools=['review','questions','decisions','glossary','assessments','proposals'];
 const checkHeight=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollHeight===innerHeight&&Math.abs(document.querySelector('main').getBoundingClientRect().bottom-innerHeight)<1));
 await checkHeight();
 for(const key of tools){
  await page.click('.module-settings');await page.click('#modules-form [data-tool='+key+']');
  await page.waitForFunction(k=>view===k&&!dlg.open,key);await page.goBack();await page.waitForSelector('.module-settings');
 }
 await page.click('.module-settings');
 for(const key of tools)await page.check('[name=tool_'+key+']');
 await page.click('#modules-form .primary');await page.waitForSelector('.tabs [data-tool=review]');
 await page.reload();await ready(page);
 assert.equal(await page.locator('.folder-module-list [data-tool]').count(),tools.length);
 assert.equal(await page.locator('.tabs [data-tool]').count(),tools.length);
 assert.ok(await page.evaluate(()=>!db.folders.find(f=>f.id==='b').projectTools));
 for(const [width,height] of [[1920,933],[1366,768],[390,844]]){
  await page.setViewportSize({width,height});
  for(const key of ['kanban','canvas','calendar','chat','files','graph','documents']){
   await page.click('.tabs [data-view='+key+']');await page.waitForFunction(k=>view===k,key);await checkHeight();
  }
  for(const key of tools){
   await page.click('.tabs [data-tool='+key+']');await page.waitForFunction(k=>view===k&&!dlg.open,key);
   await page.waitForSelector('#tool-page h1');await checkHeight();
  }
  const rect=await page.locator('.module-settings').boundingBox();assert.ok(rect.x>=0&&rect.x+rect.width<=width);
 }
 await page.click('.module-settings');await page.uncheck('[name=tool_questions]');await page.click('#modules-form .primary');
 await page.waitForSelector('.tabs [data-tool=questions]',{state:'detached'});
 assert.equal(await page.locator('.sidebar [data-qa=list],footer,.workspace').count(),0);
 assert.deepEqual(errors,[]);console.log('PASS sections: six tools, settings, per-folder tabs, reload and no page overflow across seven views on desktop/mobile.');
}finally{await browser?.close();server.close();}})().catch(err=>{console.error(err);process.exitCode=1;});
