'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path'),os=require('node:os');
const {chromium}=require(process.env.DREAMTEAM_PLAYWRIGHT_MODULE||'playwright-core'),root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const pathname=new URL(req.url,'http://localhost').pathname,file=path.resolve(root,'.'+decodeURIComponent(pathname==='/'?'/index.html':pathname));if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}fs.readFile(file,(error,data)=>{if(error){res.writeHead(404).end();return;}res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png'})[path.extname(file)]||'application/octet-stream');res.end(data);});});
(async()=>{let browser,context,page;try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));browser=await chromium.launch({channel:'msedge',headless:true,args:['--disable-gpu']});context=await browser.newContext({viewport:{width:1440,height:1000},acceptDownloads:true});page=await context.newPage();page.setDefaultTimeout(15000);const errors=[];page.on('pageerror',e=>errors.push(e.message));const base='http://127.0.0.1:'+server.address().port,ready=tab=>tab.waitForFunction(()=>typeof workspaceReady!=='undefined'&&workspaceReady);
 await page.goto(base);await ready(page);await page.evaluate(async()=>{const d=seed();for(const id of ['p','q','r'])d.projects.push({id,title:'Проект '+id,description:''});for(const [id,parentId,title] of [['a','','Альфа'],['x','a','Первая подпапка'],['b','','Бета'],['y','a','Вторая подпапка'],['z','','Зета']])d.folders.push({id,project:'p',...(parentId?{parentId}:{}),title,sprint:'',modules:['canvas'],canvasViewport:{x:12,y:34,zoom:1.2}});for(const f of d.folders)d.notes.push({id:'note-'+f.id,folder:f.id,title:f.title,body:'$pName',links:['note-a'],color:'mint',x:20,y:20});await workspaceStorage.replace(packWorkspace(d));});
 await page.goto(base+'/#/p/@/variables');await page.reload();await ready(page);

 await page.setViewportSize({width:375,height:667});
 await page.click('[data-variable-new=pName]');
 assert.equal(await page.inputValue('#variable-form [name=value]'),'Проект p');
 await page.click('#variable-form button.primary');await page.waitForSelector('[data-variable]');
 await page.reload();await ready(page);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 await page.click('[data-variable]');
 assert.equal(await page.locator('.variable-info .related').count(),5);
 await page.click('#variable-edit');await page.fill('#variable-form [name=key]','game');
 await page.fill('#variable-form [name=value]','<img src=x> $game');
 await page.click('#variable-form button.primary');await page.waitForSelector('#variable-form',{state:'hidden'});
 await page.click('[data-variable]');
 assert.equal(await page.locator('.variable-info article').count(),2);
 page.once('dialog',d=>d.accept());await page.click('#variable-toggle');
 await page.waitForSelector('[data-variable]',{state:'hidden'});
 await page.check('#variable-removed');await page.click('[data-variable]');await page.click('#variable-toggle');
 await page.waitForSelector('#variable-toggle',{state:'hidden'});
 await page.goto(base+'/#/p/a/canvas');await page.waitForSelector('.sticky p');
 assert.equal(await page.textContent('.sticky p'),'<img src=x> $game');
 assert.equal(await page.locator('.sticky p img').count(),0);
 assert.equal(await page.evaluate(()=>db.notes[0].body),'$pName');
 assert.ok(await page.evaluate(()=>{
  const incoming=selectWorkspace(db,{}).model;
  const subset=selectWorkspace(db,{sections:['canvas']}).model;
  const copy=buildWorkspaceImport(db,makeWorkspaceImportPlan(db,incoming)).model;
  const clone=copy.projects.find(p=>p.id!=='p'&&p.variables);
  if(!clone||subset.projects.some(p=>p.variables)||variableDisplay('$pName',clone)!=='<img src=x> $game')return false;
  incoming.projects.find(p=>p.id==='p').variables[0].value='another';
  try{buildWorkspaceImport(db,makeWorkspaceImportPlan(db,incoming,'update'));return false;}
  catch(err){return err.message.includes('Конфликт переменной');}
 }));
 await page.evaluate(()=>editor('note','note-a'));
 const body=page.locator('#editor [name=body]');
 await body.fill('$ga');await page.click('.variable-suggest button');
 assert.match(await body.inputValue(),/^\{\{var:[-\w]+\}\}$/);
 await body.fill('$ga');await body.press('Tab');
 assert.match(await body.inputValue(),/^\{\{var:[-\w]+\}\}$/);
 assert.deepEqual(errors,[]);console.log('PASS variables');
}finally{await browser?.close();server.close();}})().catch(err=>{console.error(err);process.exitCode=1;});
