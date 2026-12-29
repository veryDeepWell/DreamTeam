'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path'),os=require('node:os');
const {chromium}=require(process.env.DREAMTEAM_PLAYWRIGHT_MODULE||'playwright-core'),root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const pathname=new URL(req.url,'http://localhost').pathname,file=path.resolve(root,'.'+decodeURIComponent(pathname==='/'?'/index.html':pathname));if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}fs.readFile(file,(error,data)=>{if(error){res.writeHead(404).end();return;}res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png'})[path.extname(file)]||'application/octet-stream');res.end(data);});});
(async()=>{let browser,context,page;try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));browser=await chromium.launch({channel:'msedge',headless:true,args:['--disable-gpu']});context=await browser.newContext({viewport:{width:1440,height:1000},acceptDownloads:true});page=await context.newPage();page.setDefaultTimeout(15000);const errors=[];page.on('pageerror',e=>errors.push(e.message));const base='http://127.0.0.1:'+server.address().port,ready=tab=>tab.waitForFunction(()=>typeof workspaceReady!=='undefined'&&workspaceReady);
 await page.goto(base);await ready(page);await page.evaluate(async()=>{const d=seed();for(const id of ['p','q','r'])d.projects.push({id,title:'Проект '+id,description:''});for(const [id,parentId,title] of [['a','','Альфа'],['x','a','Первая подпапка'],['b','','Бета'],['y','a','Вторая подпапка'],['z','','Зета']])d.folders.push({id,project:'p',...(parentId?{parentId}:{}),title,sprint:'',modules:['canvas'],canvasViewport:{x:12,y:34,zoom:1.2}});for(const f of d.folders)d.notes.push({id:'note-'+f.id,folder:f.id,title:f.title,body:'Content',links:['note-a'],color:'mint',x:20,y:20});await workspaceStorage.replace(packWorkspace(d));});
 await page.goto(base+'/#/p/a/canvas');await page.reload();await ready(page);
 await page.evaluate(async()=>{await alter(d=>d.people.push({id:'alex',name:'Alex',initials:'A',tone:'lime'}));openObject('note-a');});
 await page.click('[data-qa=new]');await page.fill('[name=title]','Where?');await page.selectOption('[name=target]','@alex');
 await page.click('[data-question-form=create] button.primary');await page.waitForSelector('.qa-card');
 const url=page.url();assert.match(url,/question=/);
 await page.evaluate(()=>sessionStorage.setItem('dt-profile','alex'));await page.goto(base+'/#/p/a/canvas');await page.reload();await ready(page);
 await page.click('.module-settings');await page.click('#modules-form [data-tool=questions]');await page.waitForSelector('[data-unread=questions]:visible');await page.evaluate(()=>{
  const sample=project.questions[0];
  project.questions=Array.from({length:1049},(_,i)=>({...sample,id:'test-'+i,title:'Question '+i}));
  questionList();
 });
 const first=()=>page.locator('#qa-results [data-q]').first().getAttribute('data-q');
 assert.equal(await first(),'test-1048');
 await page.selectOption('[name=order]','direct');
 assert.equal(await first(),'test-0');
 await page.fill('.qa-filters input','Question 10');
 assert.equal(await first(),'test-10');
 await page.reload();await ready(page);
 await page.waitForSelector('[name=order]');
 assert.equal(await page.inputValue('[name=order]'),'direct');
 const filters={query:'Where',target:'mine',author:'self',object:'note-a',status:'Открыт',order:'direct'};
 for(const [name,value] of Object.entries(filters)){
  const field=page.locator('.qa-filters [name='+name+']');
  if(name==='query')await field.fill(value);else await field.selectOption(value);
 }
 const verifyFilters=async()=>{for(const [name,value] of Object.entries(filters))assert.equal(await page.inputValue('#tool-page [name='+name+']'),value);};
 await page.click('[data-qa=show]');await page.waitForSelector('.qa-card');await verifyFilters();
 await page.click('[data-qa=list]');await page.waitForSelector('.qa-card',{state:'hidden'});await verifyFilters();
 await page.click('[data-qa=show]');
 for(const text of ['South','North']){
  await page.fill('.qa-card textarea',text);await page.click('.qa-card button.primary');await page.waitForSelector('article.focused:has-text("'+text+'")');
 }
 await verifyFilters();
 assert.equal(await page.locator('#qa-results [data-q]').count(),0);
 const answer=page.url();assert.equal(await page.locator('[data-choose]').count(),0);
 await page.click('[data-qa=list]');await page.click('[data-clear-questions]');
 assert.equal(await page.inputValue('[name=order]'),'direct');
 await page.waitForSelector('#qa-results [data-q]');
 await page.goto(answer);
 await page.evaluate(()=>sessionStorage.setItem('dt-profile','self'));await page.reload();await ready(page);
 await page.click('article.focused [data-choose]');await page.waitForSelector('article.chosen:has-text("North")');

 await page.click('article:not(.chosen) [data-choose]');await page.waitForSelector('article.chosen:has-text("South")');
 await page.setViewportSize({width:390,height:844});await page.goto(answer);await page.reload();await ready(page);
 await page.waitForSelector('article.focused:has-text("North")');await page.waitForSelector('article.chosen:has-text("South")');
 assert.ok(await page.evaluate(()=>dlg.scrollWidth<=dlg.clientWidth+1));
 page.once('dialog',d=>d.accept());
 await page.click('[data-question-archive=archive]');
 await page.waitForSelector('[data-question-archive=restore]');
 assert.equal(await page.locator('.qa-card textarea,[data-choose]').count(),0);
 await page.click('[data-qa=list]');
 assert.equal(await page.locator('#qa-results [data-q]').count(),0);
 await page.selectOption('.qa-filters [name=status]','Архив');
 await page.click('#qa-results [data-q]');
 await page.reload();await ready(page);
 await page.waitForSelector('article.chosen:has-text("South")');
 await page.click('[data-question-archive=restore]');
 await page.waitForSelector('.qa-card textarea');
 await page.goto(answer);
 await page.waitForSelector('article.focused:has-text("North")');
 await page.waitForSelector('article.chosen:has-text("South")');
 await page.click('.qa-card .related');await page.waitForSelector('[data-qa=show]');assert.deepEqual(errors,[]);
 console.log('PASS questions');
}finally{await browser?.close();server.close();}})().catch(err=>{console.error(err);process.exitCode=1;});
