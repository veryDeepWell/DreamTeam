'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path'),vm=require('node:vm'),os=require('node:os');
const {chromium}=require(process.env.DREAMTEAM_PLAYWRIGHT_MODULE||'playwright-core');
const root=path.resolve(__dirname,'..'),ctx=vm.createContext({structuredClone,URL});
for(const file of ['model.js','fields.js','workspace.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),ctx);
const fixture=ctx.seed();fixture.teamName='DreamTeam';fixture.people[0].name='Максим';fixture.people[0].initials='М';
fixture.projects.push({id:'project',title:'Проект игры',description:'Документы, механики и связанные задачи'});
fixture.folders.push({id:'design',project:'project',title:'Геймдизайн',sprint:'Разработка',modules:['kanban','files','graph']});
fixture.tasks.push({id:'task',folder:'design',no:1,title:'Витрина магазина',stage:'backlog',owner:'self',tag:'',due:'',body:'Покупки косметики во внутриигровом магазине.',links:[],checks:[],comments:[]});
const markdown='# Патрульная система\n\n## Маршруты\n\nСвязано с [[task|витриной]].\n\n| Тип | Количество |\n| --- | --- |\n| Камера | 3 |\n\n<script>window.pwned=1</script>';
fixture.files.push({id:'markdown',folder:'design',title:'patrol.md',mime:'text/markdown',size:Buffer.byteLength(markdown),base64:Buffer.from(markdown).toString('base64'),links:[]});
assert.ok(ctx.validModel(fixture));
const server=http.createServer((req,res)=>{const pathname=new URL(req.url,'http://localhost').pathname,file=path.resolve(root,'.'+decodeURIComponent(pathname==='/'?'/index.html':pathname));if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}fs.readFile(file,(error,data)=>{if(error){res.writeHead(404).end();return;}res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png'})[path.extname(file)]||'application/octet-stream');res.end(data);});});
(async()=>{
 let browser;
 try{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));browser=await chromium.launch({channel:'msedge',headless:true});const context=await browser.newContext({viewport:{width:1440,height:1000}}),page=await context.newPage(),errors=[];page.on('pageerror',err=>errors.push(err.message));
  const base='http://127.0.0.1:'+server.address().port;
  const state=()=>page.evaluate(()=>upgradeWorkspace(JSON.parse(localStorage.getItem('dreamteam.local.workbench.v1'))));
  await page.goto(base);await page.evaluate(d=>localStorage.setItem('dreamteam.local.workbench.v1',JSON.stringify(d)),fixture);await page.goto(base+'/#/project/design/kanban');await page.reload();
  assert.equal(await page.locator('.tab[data-view="documents"]').count(),0,'module stays hidden until enabled');
  await page.locator('[data-act="modules"]').click();await page.locator('[name="module_documents"]').check();await page.locator('#modules-form [type="submit"]').click();await page.locator('.tab[data-view="documents"]').click();
  await page.locator('[data-doc-act="new"]').click();await page.locator('#document-editor [name="title"]').fill('Монетизация');await page.locator('#document-editor [name="tags"]').fill('экономика, монетизация');
  let first=page.locator('.document-block-editor').first();await first.locator('[data-block-kind]').selectOption('h2');await first.locator('textarea').fill('Точки дохода');
  await page.locator('[data-doc-act="add-block"]').click();await page.locator('.document-block-editor').last().locator('textarea').fill('Покупки и **косметика**. ![[task|Витрина]] [[missing|Неизвестная идея]] <img src=x onerror="window.pwned=1"> [bad](javascript:alert(1))');
  await page.locator('#document-new-kind').selectOption('check');await page.locator('[data-doc-act="add-block"]').click();await page.locator('.document-block-editor').last().locator('textarea').fill('Проверить цену');
  await page.locator('[data-doc-act="mode"][data-mode="preview"]').click();assert.equal(await page.locator('#document-preview .doc-embed').count(),1);assert.equal(await page.locator('#document-preview .doc-broken').count(),1);assert.equal(await page.locator('#document-preview img').count(),0);assert.equal(await page.evaluate(()=>window.pwned),undefined);
  await page.keyboard.press('Escape');await page.locator('[data-doc-act="new"]').click();assert.equal(await page.locator('#document-editor [name="title"]').inputValue(),'Монетизация');assert.equal(await page.locator('.document-draft-notice').count(),1,'closing preserves an unfinished draft');
  await page.locator('#document-editor [type="submit"]').click();await page.waitForSelector('.doc-reader');
  const doc=(await state()).documents[0],anchor=doc.blocks[0].id;assert.equal(doc.blocks.length,3);assert.equal(await page.locator('.doc-reader .doc-embed').count(),1);
  await page.locator('.doc-check input').check();await page.waitForFunction(()=>db.documents[0].blocks[2].checked);
  await page.locator('.detail-tools [data-act="edit"]').click();first=page.locator('.document-block-editor').first();await first.locator('textarea').fill('Точки монетизации');await first.locator('[data-doc-act="block-down"]').click();await page.locator('#document-editor [type="submit"]').click();await page.waitForSelector('.doc-reader');
  assert.equal((await state()).documents[0].blocks[1].id,anchor,'heading rename and reorder retain the anchor');
  const anchored=base+'/#/project/design/documents/'+doc.id+'?anchor='+anchor;
  await page.goto(anchored);await page.reload();await page.waitForSelector('.doc-block.is-target');assert.equal(await page.locator('.doc-block.is-target').getAttribute('data-doc-block'),anchor);
  await page.locator('.doc-embed [data-act="open"]').click();await page.waitForFunction(()=>objectId==='task');assert.equal(await page.locator('.related[data-id="'+doc.id+'"]').count(),1,'task shows the inline reference as a backlink');
  await page.locator('.related[data-id="'+doc.id+'"]').click();await page.waitForFunction(id=>objectId===id,doc.id);
  await page.keyboard.press('Control+k');await page.locator('#query').fill('Покупки');assert.equal(await page.locator('#results .result[data-id="'+doc.id+'"]').count(),1,'global search includes block contents');await page.locator('#results .result[data-id="'+doc.id+'"]').click();
  const mdWaiting=page.waitForEvent('download');await page.locator('[data-doc-act="download"]').click();const md=await mdWaiting,mdText=fs.readFileSync(await md.path(),'utf8');assert.ok(mdText.startsWith('# Монетизация'));assert.ok(mdText.includes('## Точки монетизации'));assert.ok(mdText.includes('- [x] Проверить цену'));
  // Markdown files remain available as originals and can become editable documents.
  await page.goto(base+'/#/project/design/files');await page.locator('[data-act="open"][data-id="markdown"]').click();assert.equal(await page.locator('.markdown-preview table').count(),1);assert.equal(await page.locator('.markdown-preview script').count(),0);await page.locator('[data-doc-act="from-file"]').click();assert.equal(await page.locator('#document-editor [name="title"]').inputValue(),'Патрульная система');await page.locator('#document-editor [type="submit"]').click();await page.waitForFunction(()=>db.documents.length===2);await page.keyboard.press('Escape');
  await page.locator('[data-doc-act="import"]').click();await page.locator('#document-markdown').setInputFiles({name:'guards.md',mimeType:'text/markdown',buffer:Buffer.from('# Обзор охраны\n\n## Камеры\n\nТочки обнаружения.')});await page.locator('#document-editor [type="submit"]').click();await page.waitForFunction(()=>db.documents.length===3);await page.keyboard.press('Escape');
  // Closing a module does not remove its contents or break direct links.
  await page.locator('[data-act="modules"]').click();await page.locator('[name="module_documents"]').uncheck();await page.locator('#modules-form [type="submit"]').click();assert.equal((await state()).documents.length,3);await page.goto(anchored);await page.waitForSelector('.doc-block.is-target');
  // A concurrent edit must be shown as a conflict before explicit overwrite.
  await page.locator('.detail-tools [data-act="edit"]').click();await page.locator('#document-editor [name="title"]').fill('Монетизация · согласовано');
  const remote=await context.newPage();await remote.goto(base+'/#/project/design/kanban');await remote.waitForSelector('.task');await remote.evaluate(id=>{const d=upgradeWorkspace(JSON.parse(localStorage.getItem(STORAGE_KEY))),doc=d.documents.find(x=>x.id===id);doc.title='Изменено в другой вкладке';doc.revision++;doc.updatedAt=Date.now();localStorage.setItem(STORAGE_KEY,JSON.stringify(packWorkspace(d)));},doc.id);await page.waitForFunction(id=>db.documents.find(x=>x.id===id).title==='Изменено в другой вкладке',doc.id);
  await page.locator('#document-editor [type="submit"]').click();await page.waitForSelector('.dialog-notice');assert.equal((await state()).documents[0].title,'Изменено в другой вкладке');assert.equal(await page.locator('#document-editor [type="submit"]').textContent(),'Сохранить мою версию');await page.locator('#document-editor [type="submit"]').click();await page.waitForFunction(()=>dialogKind==='detail');assert.equal((await state()).documents[0].title,'Монетизация · согласовано');await remote.close();
  await page.screenshot({path:path.join(os.tmpdir(),'dreamteam-documents-review.png')});
  await page.keyboard.press('Escape');await page.locator('[data-act="transfer"]').click();await page.locator('[data-act="export"]').click();for(const section of ['kanban','canvas','calendar','chat','files','graph'])await page.locator('#export-form [name="section"][value="'+section+'"]').uncheck();
  const waiting=page.waitForEvent('download');await page.locator('#export-form [type="submit"]').click();const downloaded=await waiting,snapshot=JSON.parse(fs.readFileSync(await downloaded.path(),'utf8'));assert.ok(ctx.validModel(snapshot));const data=snapshot.workspace.projects[0].folders[0].data;assert.equal(data.documents.items.length,3);assert.equal(data.kanban.items.length,1);assert.equal(data.files.items.length,1);assert.equal(data.documents.items[0].blocks[1].id,anchor);
  await page.keyboard.press('Escape');await page.goto(anchored);await page.setViewportSize({width:390,height:844});await page.waitForSelector('.doc-reader');assert.ok(await page.locator('.doc-reader').isVisible());assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+2),false);assert.equal(await page.evaluate(()=>window.pwned),undefined);assert.deepEqual(errors,[]);
  console.log('PASS: optional documents, block editing and stable anchors, wiki links, embeds/backlinks/search, Markdown, drafts, conflict protection, selective JSON and mobile layout.');
 }finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(err=>{console.error(err);process.exitCode=1;});
