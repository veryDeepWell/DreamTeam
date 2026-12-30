'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path'),os=require('node:os');
const {chromium,webkit}=require(process.env.DREAMTEAM_PLAYWRIGHT_MODULE||'playwright-core'),root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const pathname=new URL(req.url,'http://localhost').pathname,file=path.resolve(root,'.'+decodeURIComponent(pathname==='/'?'/index.html':pathname));if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}fs.readFile(file,(error,data)=>{if(error){res.writeHead(404).end();return;}res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png'})[path.extname(file)]||'application/octet-stream');res.end(data);});});
(async()=>{let browser,context,page;try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));browser=process.env.DT_WEBKIT?await webkit.launch({headless:true}):await chromium.launch({channel:'msedge',headless:true,args:['--disable-gpu']});context=await browser.newContext({...(process.env.DT_WEBKIT?{viewport:{width:375,height:667},isMobile:true,hasTouch:true}:{viewport:{width:1440,height:1000}}),acceptDownloads:true});page=await context.newPage();page.setDefaultTimeout(15000);const errors=[];page.on('pageerror',e=>errors.push(e.message));const base='http://127.0.0.1:'+server.address().port,ready=tab=>tab.waitForFunction(()=>typeof workspaceReady!=='undefined'&&workspaceReady);
 await page.goto(base);await ready(page);await page.evaluate(async()=>{const d=seed();for(const id of ['p','q','r'])d.projects.push({id,title:'Проект '+id,description:''});for(const [id,parentId,title] of [['a','','Альфа'],['x','a','Первая подпапка'],['b','','Бета'],['y','a','Вторая подпапка'],['z','','Зета']])d.folders.push({id,project:'p',...(parentId?{parentId}:{}),title,sprint:'',modules:['canvas'],canvasViewport:{x:12,y:34,zoom:1.2}});for(const f of d.folders)d.notes.push({id:'note-'+f.id,folder:f.id,title:f.title,body:'Content',links:['note-a'],color:'mint',x:20,y:20});await workspaceStorage.replace(packWorkspace(d));});
 await page.goto(base+'/#/p/a/canvas');await page.reload();await ready(page);

 let revision=0,parts=[],data={},puts=0;
 const user={id:'11111111-1111-1111-1111-111111111111',email:'local@example.test',aud:'authenticated'};
 await page.route('https://*.supabase.co/**',async route=>{
  const req=route.request(),url=req.url();
  let json={};
  if(url.includes('/token'))json={user,access_token:'test-access',refresh_token:'test-refresh',expires_in:3600,token_type:'bearer'};
  else if(url.includes('/user'))json=user;
  else if(url.includes('/rpc/')){
   const x=req.postDataJSON();
   assert.equal(req.headers().authorization,'Bearer test-access');
   if(x.action==='head')json={revision,parts,updated:new Date()};
   if(x.action==='put'){Object.assign(data,x.chunks);puts++;json=true;}
   if(x.action==='publish'){parts=x.keys;json=++revision;}
   if(x.action==='read')json=Object.fromEntries(x.keys.map(k=>[k,data[k]]));
  }
  await route.fulfill({json,headers:{'Access-Control-Allow-Origin':'*'}});
 });
 page.on('pageerror',err=>console.error(err.message));
 await page.evaluate(()=>document.querySelector('[data-cloud-open]').click());await page.fill('#cloud-login [name=email]',user.email);await page.fill('#cloud-login [name=password]','fake-browser-fixture');
 assert.equal(await page.isChecked('#cloud-login [name=remember]'),false);
 await page.check('#cloud-login [name=remember]');await page.click('#cloud-login button.primary');
 const push=async()=>{await page.check('#cloud-actions input');await page.click('[data-cloud=push]');};
 await push();await page.waitForSelector('[data-cloud=pull]');assert.equal(revision,1);
 assert.ok(await page.evaluate(()=>!!localStorage.getItem(cloudAuthKey+'-saved')));
 const first=puts;await push();await page.getByText('Изменений нет.',{exact:false}).waitFor();assert.equal(puts,first);
 await page.click('[data-cloud=pull]');await page.waitForSelector('#workspace-import-summary');await page.keyboard.press('Escape');
 await page.evaluate(()=>document.querySelector('[data-cloud-open]').click());await page.click('[data-cloud=out]');await page.waitForSelector('#cloud-panel',{state:'hidden'});
 await page.evaluate(()=>document.querySelector('[data-cloud-open]').click());await page.waitForSelector('#cloud-login');
 assert.ok(await page.evaluate(()=>!localStorage.getItem(cloudAuthKey+'-saved')&&!sessionStorage.getItem(cloudAuthKey)));
 assert.deepEqual(await page.evaluate(()=>[0,61000,301000].map(age=>{syncActivity=Date.now()-age;return syncPollDelay();})),[8000,30000,60000]);
 assert.ok(await page.evaluate(async()=>{
  delete ReadableStream.prototype[Symbol.asyncIterator];
  delete window.CompressionStream;delete window.DecompressionStream;delete Blob.prototype.stream;
  const model=structuredClone(db);model.notes[0].body='Ж☀'.repeat(5400000);
  const payload=packWorkspace(model),head={revision:0,parts:[]},values={};
  const rpc=async(action,args)=>{
   if(action==='put')Object.assign(values,args.chunks);
   if(action==='publish')head.parts=args.keys;
   return values;
  };
  await cloudUpload(payload,head,rpc,()=>{});
  const result=await cloudRead(head,rpc,()=>{});
  return result.notes[0].body===model.notes[0].body;
 }));
 const traffic=await page.evaluate(async()=>{
  const model=structuredClone(db),project=model.projects[0],head={revision:0,parts:[]},data=new Map();
  project.questions=Array.from({length:1200},(_,i)=>({id:'q'+i,title:'Вопрос '+i,owner:'self',at:i+1,due:'',audience:'project',to:'',answers:[],history:[],links:[],
   body:Array.from({length:38},(_,k)=>'Механика '+i+' шаг '+k+' → '+(i*997+k*111)).join(' ')}));
  let sent=0,received=0;
  async function rpc(action,args){
   if(action==='put')for(const [k,v] of Object.entries(args.chunks)){sent+=v.length;data.set(k,v);}
   if(action==='publish')head.parts=args.keys;
   if(action==='read')return Object.fromEntries(args.keys.map(k=>{received+=data.get(k).length;return [k,data.get(k)];}));
  }
  const old=packWorkspace(model);
  await cloudUpload(old,head,rpc,()=>{});
  const full=sent;sent=0;
  project.questions[60].answers.push({id:'a1',owner:'self',at:10001,text:'Тестовый ответ'});
  await cloudUpload(packWorkspace(model),head,rpc,()=>{});
  const restored=await cloudRead(head,rpc,()=>{},(await cloudParts(old)).chunks);
  return {full,sent,received,count:restored.projects[0].questions[60].answers.length};
 });
 console.log('Owner transfer (base64)',traffic);
 assert.equal(traffic.count,1);assert.equal(traffic.received,traffic.sent);
 assert.ok(traffic.sent>0&&traffic.sent<traffic.full/10);
 assert.deepEqual(errors,[]);console.log('PASS cloud UI, mocked Auth and RPC, 27 MB Unicode roundtrip');

}finally{await browser?.close();server.close();}})().catch(err=>{console.error(err);process.exitCode=1;});
