'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path'),os=require('node:os');
const {chromium}=require(process.env.DREAMTEAM_PLAYWRIGHT_MODULE||'playwright-core'),root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const pathname=new URL(req.url,'http://localhost').pathname,file=path.resolve(root,'.'+decodeURIComponent(pathname==='/'?'/index.html':pathname));if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}fs.readFile(file,(error,data)=>{if(error){res.writeHead(404).end();return;}res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png'})[path.extname(file)]||'application/octet-stream');res.end(data);});});
(async()=>{let browser,context,page;try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));browser=await chromium.launch({channel:'msedge',headless:true,args:['--disable-gpu']});context=await browser.newContext({viewport:{width:1440,height:1000},acceptDownloads:true});page=await context.newPage();page.setDefaultTimeout(15000);const errors=[];page.on('pageerror',e=>errors.push(e.message));const base='http://127.0.0.1:'+server.address().port,ready=tab=>tab.waitForFunction(()=>typeof workspaceReady!=='undefined'&&workspaceReady);
 await page.goto(base);await ready(page);await page.evaluate(async()=>{const d=seed();for(const id of ['p','q','r'])d.projects.push({id,title:'Проект '+id,description:''});for(const [id,parentId,title] of [['a','','Альфа'],['x','a','Первая подпапка'],['b','','Бета'],['y','a','Вторая подпапка'],['z','','Зета']])d.folders.push({id,project:'p',...(parentId?{parentId}:{}),title,sprint:'',modules:[...moduleKeys],canvasViewport:{x:12,y:34,zoom:1.2}});for(const f of d.folders)d.notes.push({id:'note-'+f.id,folder:f.id,title:f.title,body:'Content',links:['note-a'],color:'mint',x:20,y:20});await workspaceStorage.replace(packWorkspace(d));});
 await page.goto(base+'/#/p/a/canvas');await page.reload();await ready(page);
 await page.evaluate(async()=>{
  if(!await alter(d=>{
   d.people.push({id:'alex',name:'Alex',initials:'A',tone:'blue'});
   d.tasks.push({id:'task',folder:'a',title:'Review game',no:1,stage:'active',owner:'alex',body:'',tag:'',due:'',cover:'',links:[],checks:[],comments:[]});
  }))throw Error('seed failed');
 });
 await page.click('.project-row[data-id=p]');await page.waitForSelector('.home-stats');
 assert.equal(await page.locator('.home-change').count(),1);
 assert.equal(await page.locator('.home-member[data-id=alex]').count(),1);
 assert.equal(await page.locator('footer,.workspace,.navigation-shortcuts').count(),0);
 await page.click('.project-fold[data-id=p]');assert.equal(await page.locator('.folder-row').count(),0);
 await page.click('.project-fold[data-id=p]');assert.equal(await page.locator('.folder-row').count(),5);
 await page.click('.project-fold[data-id=q]');assert.equal(await page.locator('.folder-row').count(),5);
 await page.click('.page-title [data-act=project-settings]');await page.fill('[name=description]','Game project');await page.check('[name=member][value=self]');
 await page.click('#project-settings .primary');await page.waitForSelector('.home-description:has-text("Game project")');
 await page.reload();await ready(page);await page.waitForSelector('.home-member[data-id=self]');
 await page.screenshot({path:path.join(os.tmpdir(),'dt-home.png')});
 await page.click('.home-member[data-id=alex]');await page.waitForSelector('.person-projects');
 assert.equal(await page.locator('.home-project').count(),1);assert.equal(await page.evaluate(()=>currentUser),'self');
 await page.click('.home-project');await page.waitForSelector('.home-stats');
 await page.click('[data-home-week]');await page.waitForSelector('.review-group');assert.equal(await page.inputValue('[name=mode]'),'all');
 await page.goBack();await page.waitForSelector('.home-tools');
 await page.setViewportSize({width:390,height:844});
 for(const key of ['questions','glossary','review','decisions','assessments']){
  await page.click('.home-tile[data-tool='+key+']');await page.waitForSelector('#tool-page');await page.reload();await ready(page);
  await page.waitForSelector('#tool-page');assert.ok(await page.evaluate(k=>view===k&&!dlg.open&&document.querySelector('#content').scrollWidth<=document.querySelector('#content').clientWidth+1,key),key);
  await page.click('.topbar [data-act=project]');await page.waitForSelector('.home-tools');
 }
 await page.click('.topbar [data-act=sidebar]');await page.click('.profile');await page.waitForSelector('.person-projects');
 await page.reload();await ready(page);assert.equal(await page.locator('.home-project').count(),1);
 assert.deepEqual(errors,[]);console.log('PASS home');
}finally{await browser?.close();server.close();}})().catch(err=>{console.error(err);process.exitCode=1;});
