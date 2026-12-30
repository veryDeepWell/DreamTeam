'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path'),os=require('node:os');
const {chromium}=require(process.env.DREAMTEAM_PLAYWRIGHT_MODULE||'playwright-core'),root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const pathname=new URL(req.url,'http://localhost').pathname,file=path.resolve(root,'.'+decodeURIComponent(pathname==='/'?'/index.html':pathname));if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}fs.readFile(file,(error,data)=>{if(error){res.writeHead(404).end();return;}res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png'})[path.extname(file)]||'application/octet-stream');res.end(data);});});
(async()=>{let browser,context,page;try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));browser=await chromium.launch({channel:'msedge',headless:true,args:['--disable-gpu']});context=await browser.newContext({viewport:{width:1440,height:1000},acceptDownloads:true});page=await context.newPage();page.setDefaultTimeout(15000);const errors=[];page.on('pageerror',e=>errors.push(e.message));const base='http://127.0.0.1:'+server.address().port,ready=tab=>tab.waitForFunction(()=>typeof workspaceReady!=='undefined'&&workspaceReady);
 await page.goto(base);await ready(page);await page.evaluate(async()=>{const d=seed();for(const id of ['p','q','r'])d.projects.push({id,title:'Проект '+id,description:''});for(const [id,parentId,title] of [['a','','Альфа'],['x','a','Первая подпапка'],['b','','Бета'],['y','a','Вторая подпапка'],['z','','Зета']])d.folders.push({id,project:'p',...(parentId?{parentId}:{}),title,sprint:'',modules:['canvas'],canvasViewport:{x:12,y:34,zoom:1.2}});for(const f of d.folders)d.notes.push({id:'note-'+f.id,folder:f.id,title:f.title,body:'Content',links:['note-a'],color:'mint',x:20,y:20});await workspaceStorage.replace(packWorkspace(d));});
 await page.goto(base+'/#/p/a/canvas');await page.reload();await ready(page);
 await page.click('.module-settings');await page.click('#modules-form [data-tool=glossary]');await page.click('[data-term-action=new]');
 await page.fill('#term-form [name=title]','North');await page.fill('[name=definition]','Start corridor');
 await page.fill('[name=aliases]','NH, Gate');await page.check('.qa-links [value=note-a]');await page.click('#term-form button.primary');
 await page.waitForSelector('.term-info');const url=page.url();
 const key=await page.evaluate(async()=>{
  const id=project.glossary[0].id;
  await alter(d=>{d.notes.find(n=>n.id==='note-a').body='{{term:'+id+'}}';});
  return id;
 });
 assert.equal(await page.evaluate(id=>{
  const token='{{term:'+id+'}}',used=new Set();
  const html=documentInline('**'+token+'** '+String.fromCharCode(96)+token+String.fromCharCode(96)+' https://host/'+token,{folder:'a'},0,used);
  return used.has(id)&&html.split('term-ref').length===2;
 },key),true);
 await page.click('[data-term-action=edit]');await page.fill('[name=title]','North Hall');await page.fill('[name=definition]','New corridor');await page.click('#term-form button.primary');
 await page.waitForSelector('.term-info del',{state:'attached'});assert.equal(page.url(),url);
 await page.reload();await ready(page);await page.waitForSelector('.term-info');assert.equal(await page.locator('.term-info > .related').count(),2);
 await page.locator('.term-info .related').first().click();await page.waitForSelector('.term-ref');assert.equal(await page.textContent('.term-ref'),'North Hall');
 await page.click('.term-ref');await page.waitForSelector('.term-info');
 await page.setViewportSize({width:390,height:844});await page.click('dialog [data-term-action=list]');await page.fill('#term-search','gate');
 assert.equal(await page.locator('#term-results .term-grid').count(),1);
 assert.ok(!(await page.textContent('#term-results')).includes('New corridor'));
 assert.ok(await page.evaluate(()=>$('#tool-page').scrollWidth<=$('#tool-page').clientWidth+1));
 await page.click('#term-results button');
 await page.waitForSelector('.term-info');assert.ok(await page.evaluate(()=>dlg.scrollWidth<=dlg.clientWidth+1));
 assert.deepEqual(errors,[]);console.log('PASS glossary');
}finally{await browser?.close();server.close();}})().catch(err=>{console.error(err);process.exitCode=1;});
