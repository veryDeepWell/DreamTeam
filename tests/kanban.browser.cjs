'use strict';

// Set DREAMTEAM_PLAYWRIGHT_MODULE to an installed playwright-core module if it
// is outside this project. Run with: node tests/kanban.browser.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const vm = require('node:vm');
const {chromium} = require(process.env.DREAMTEAM_PLAYWRIGHT_MODULE || 'playwright-core');
const root = path.resolve(__dirname,'..');
const context = vm.createContext({structuredClone, URL});
for (const file of ['model.js','calendar-model.js','file-model.js','chat-model.js','document-history.js','board-model.js','fields.js']) vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),context);
const fixture = context.seed();
fixture.projects.push({id:'project',title:'Проверка канбана',description:'',tone:'lime'});
fixture.folders.push({id:'board',project:'project',title:'Основной',sprint:'Канбан'}, {id:'other',project:'project',title:'Другой',sprint:'Другой канбан'});
context.addStage(fixture,'board','Ожидает');
const rightStage = context.addStage(fixture,'board','Тестирование');
for (let i=0; i<90; i++) fixture.tasks.push({id:'card-'+i,folder:'board',no:i+1,title:'Задача '+i,stage:i<45?'backlog':rightStage.id,owner:'self',tag:'',due:'',body:'',checks:[],comments:[],links:[]});
assert.ok(context.validModel(fixture));

const server = http.createServer((req,res)=>{
 const url = new URL(req.url,'http://localhost');
 const file = path.resolve(root,'.'+decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname));
 if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
 fs.readFile(file,(error,data)=>{
  if(error){res.writeHead(404).end();return;}
  res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png'})[path.extname(file)]||'application/octet-stream');
  res.end(data);
 });
});

(async()=>{
 let browser;
 try {
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({channel:'msedge',headless:true});
  const page=await browser.newPage({viewport:{width:1100,height:760}});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(base);
  await page.waitForFunction(()=>typeof workspaceReady!=='undefined'&&workspaceReady);await page.evaluate(async data=>{await workspaceStorage.replace(packWorkspace(upgradeWorkspace(data,true)));},fixture);
  await page.reload();
  await page.goto(base+'/#/project/board/kanban');
  await page.locator('[data-act="newstage"]').click();
  await page.getByLabel('Название столбца').fill('Ожидает ответа <QA>');
  await page.locator('#stage-form button[type="submit"]').click();
  await page.waitForFunction(()=>document.querySelectorAll('.lane').length===7);
  await page.reload();
  await page.waitForFunction(()=>document.querySelectorAll('.lane').length===7);
  assert.equal(await page.locator('.lane-head h3').last().textContent(),'Ожидает ответа <QA>');
  const customId=await page.locator('.lane').last().getAttribute('data-lane');
  const rows=await page.locator('.lane').evaluateAll(lanes=>lanes.map(lane=>lane.getBoundingClientRect().top));
  assert.ok(rows.every(y=>y===rows[0]),'Все столбцы располагаются в одну строку');
  await page.locator('.lane').last().locator('.lane-add').click();
  assert.equal(await page.locator('#editor [name="stage"]').inputValue(),customId);
  await page.locator('#editor [name="title"]').fill('Задача в новом столбце');
  await page.keyboard.press('Escape');
  await page.locator('.lane').last().locator('.lane-add').click();
  assert.equal(await page.inputValue('#editor [name="title"]'),'Задача в новом столбце');
  await page.locator('#editor button[type="submit"]').click();
  await page.waitForFunction(()=>document.querySelectorAll('.task').length===91);
  assert.equal(await page.locator(`[data-lane="${customId}"] .task`).count(),1);

  const scroll=()=>page.locator('#content').evaluate(el=>({top:el.scrollTop,left:el.scrollLeft}));
  const visibleCard=()=>page.locator('#content').evaluate(el=>{
   const rect=el.getBoundingClientRect();
   el.scrollTop=700;el.scrollLeft=600;
   const card=[...el.querySelectorAll('.card-open')].find(button=>{
    const box=button.getBoundingClientRect();
    return box.top>rect.top+40&&box.bottom<rect.bottom-40&&box.left>rect.left&&box.right<rect.right;
   });
   return card?.dataset.id;
  });
  const id=await visibleCard();
  assert.ok(id,'В прокрученной области есть карточка');
  const before=await scroll();
  assert.ok(before.top>0&&before.left>0,'Проверяются обе оси прокрутки');
  await page.locator(`.card-open[data-id="${id}"]`).click();
  await page.waitForFunction(()=>document.querySelector('#dialog').open);
  assert.deepEqual(await scroll(),before,'Открытие карточки сохраняет прокрутку');
  await page.getByRole('button',{name:'Изменить',exact:true}).click();
  await page.locator('#editor [name="title"]').fill('Изменённая задача');
  await page.locator('#editor [name="stage"]').selectOption(customId);
  await page.locator('#editor button[type="submit"]').click();
  await page.waitForFunction(()=>document.querySelector('#dialog h2')?.textContent==='Изменённая задача');
  assert.deepEqual(await scroll(),before,'Редактирование сохраняет прокрутку');
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>!document.querySelector('#dialog').open);
  assert.deepEqual(await scroll(),before,'Закрытие карточки сохраняет прокрутку');

  const secondId=await visibleCard();
  await page.locator(`.card-open[data-id="${secondId}"]`).click();
  await page.waitForFunction(()=>document.querySelector('#dialog').open);
  const historyPosition=await scroll();
  await page.goBack();
  await page.waitForFunction(()=>!document.querySelector('#dialog').open);
  assert.deepEqual(await scroll(),historyPosition,'Назад сохраняет прокрутку');
  await page.goForward();
  await page.waitForFunction(()=>document.querySelector('#dialog').open);
  assert.deepEqual(await scroll(),historyPosition,'Вперёд сохраняет прокрутку');
  await page.keyboard.press('Escape');

  await page.locator('.brand[data-act="person-home"]').click();
  await page.locator('[data-home-folder="board"][data-view="mine"]').click();
  await page.waitForURL('**/mine');
  const mineId=await visibleCard(), minePosition=await scroll();
  assert.ok(mineId);
  await page.locator(`.card-open[data-id="${mineId}"]`).click();
  await page.waitForFunction(()=>document.querySelector('#dialog').open);
  assert.ok(page.url().includes('/mine/'),'Открытие из «Мои задачи» сохраняет представление');
  assert.deepEqual(await scroll(),minePosition);
  await page.keyboard.press('Escape');
  assert.deepEqual(await scroll(),minePosition);
  await page.locator('[data-act="folder"][data-id="other"]').click();
  await page.waitForFunction(()=>document.querySelectorAll('.lane').length===4);
  assert.deepEqual(errors,[],'Нет ошибок JavaScript');
  console.log('PASS: создание и сохранение столбцов, задачи, редактирование, прокрутка по обеим осям, история и «Мои задачи».');
 } finally {
  if(browser)await browser.close();
  await new Promise(resolve=>server.close(resolve));
 }
})().catch(error=>{console.error(error);process.exitCode=1;});
