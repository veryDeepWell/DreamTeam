'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path'),os=require('node:os');
const {chromium}=require(process.env.DREAMTEAM_PLAYWRIGHT_MODULE||'playwright-core'),root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const pathname=new URL(req.url,'http://localhost').pathname,file=path.resolve(root,'.'+decodeURIComponent(pathname==='/'?'/index.html':pathname));if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}fs.readFile(file,(error,data)=>{if(error){res.writeHead(404).end();return;}res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png'})[path.extname(file)]||'application/octet-stream');res.end(data);});});
(async()=>{let browser,context,page;try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));browser=await chromium.launch({channel:'msedge',headless:true,args:['--disable-gpu']});context=await browser.newContext({viewport:{width:1440,height:1000},acceptDownloads:true});page=await context.newPage();page.setDefaultTimeout(15000);const errors=[];page.on('pageerror',e=>errors.push(e.message));const base='http://127.0.0.1:'+server.address().port,ready=tab=>tab.waitForFunction(()=>typeof workspaceReady!=='undefined'&&workspaceReady);

 const {PGlite}=require('@electric-sql/pglite'),pg=new PGlite(),users=['11111111-1111-1111-1111-111111111111','22222222-2222-2222-2222-222222222222'];
 await pg.exec(`create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);
 insert into auth.users values ('${users[0]}'),('${users[1]}');
 create function auth.uid() returns uuid language sql as $$select current_setting('request.jwt.claim.sub')::uuid$$;
 grant usage on schema auth to authenticated;`);
 for(const file of ['setup','team','mcp'])await pg.exec(fs.readFileSync(path.join(root,'supabase',file+'.sql'),'utf8'));
 const peer=await (await browser.newContext()).newPage();
 async function prepare(tab,index){
  const user={id:users[index],email:`user${index}@example.test`,aud:'authenticated'};
  if(index)tab.on('pageerror',err=>errors.push(err.message));
  await tab.route('https://*.supabase.co/**',async route=>{
   const req=route.request(),url=req.url();let json={},status=200;
   if(url.includes('/signup'))json={user:{...user,user_metadata:req.postDataJSON().data},access_token:'test-access',refresh_token:'test-refresh',expires_in:3600,token_type:'bearer'};
   else if(url.includes('/token'))json={user,access_token:'test-access',refresh_token:'test-refresh',expires_in:3600,token_type:'bearer'};
   else if(url.includes('/user'))json=user;
   else if(url.includes('/rpc/')){
    const x=req.postDataJSON(),params=[x.action,x.expected??0,x.keys||[],JSON.stringify(x.chunks||{})];
    const team=url.endsWith('dt_team');
    try{
     json=await pg.transaction(async tx=>{
      await tx.exec(`set local role authenticated;set local request.jwt.claim.sub='${user.id}'`);
      if(url.endsWith('dt_mcp_key'))return (await tx.query('select public.dt_mcp_key($1,$2) v',[x.space,x.operation])).rows[0].v;
      const result=team?await tx.query('select public.dt_team($1,$2,$3,$4,$5,$6,$7,$8) v',[x.action,x.space||null,...params.slice(1),x.member||null,x.person||null,x.title||null]):await tx.query('select public.dt_workspace($1,$2,$3,$4) v',params);
      return result.rows[0].v;
     });
    }catch(err){json={message:err.message,code:err.code};status=400;console.log(x.action,err.message);}
   }
   await route.fulfill({status,json,headers:{'Access-Control-Allow-Origin':'*'}});
  });
  if(index){
   await tab.goto(base+'/?online');
   await tab.waitForSelector('#cloud-login');
   assert.equal(await tab.locator('[data-cloud-open],#editor,[data-storage-act]').count(),0);
   await tab.fill('#cloud-login [name=email]',user.email);
   await tab.fill('#cloud-login [name=password]','fake-browser-fixture');
   return;
  }
  await tab.goto(base);await ready(tab);
  if(!index)await tab.evaluate(async()=>{
   await alter(d=>{d.people.push({id:'misha',name:'Миша',initials:'М',tone:'blue'});d.projects.push({id:'p',title:'Test',description:''});d.folders.push({id:'a',title:'QA',project:'p',modules:['canvas'],sprint:''});for(const id of ['one','two'])d.notes.push({id,folder:'a',title:id,body:'initial',links:[],color:'mint',x:10,y:20});});render();
  });
  await tab.click(index?'[data-login-open]':'[data-cloud-open]');await tab.fill('#cloud-login [name=email]',user.email);await tab.fill('#cloud-login [name=password]','fake-browser-fixture');await tab.click('#cloud-login button.primary');
 }
 const connect=async(tab,selector)=>{
  await tab.click(selector);await tab.waitForFunction(()=>typeof syncLink!=='undefined'&&syncLink&&workspaceReady&&!damaged);
  await tab.waitForFunction(()=>syncLabel.startsWith('Синхронизировано'));
 };
 await prepare(page,0);await page.check('#cloud-actions input');await page.click('[data-cloud=push]');
 await page.waitForSelector('[data-sync-own]');
 await page.click('[data-cloud=out]');
 await page.click('.top-actions [data-login-open]');
 await page.fill('#cloud-login [name=email]','user0@example.test');
 await page.fill('#cloud-login [name=password]','fake-browser-fixture');
 await connect(page,'#cloud-login button.primary');await page.click('[data-cloud-open]');
 await page.locator('summary').filter({hasText:'Подключить Codex'}).click();
 page.once('dialog',d=>d.accept());
 await page.click('[data-mcp=issue]');
 await page.waitForSelector('[data-key-value]:visible');
 assert.match(await page.inputValue('[data-key-value]'),/^dt_ro_[a-f0-9]{64}$/);
 assert.match(await page.inputValue('[data-mcp-url]'),/\/functions\/v1\/dreamteam-mcp$/);
 await page.locator('summary').filter({hasText:'локальный сервер Windows'}).click();
 const [download]=await Promise.all([page.waitForEvent('download'),page.click('[data-download-codex]')]);
 assert.equal(download.suggestedFilename(),'DreamTeam-Codex.ps1');
 const installer=fs.readFileSync(await download.path(),'utf8');
 assert.ok(installer.includes(fs.readFileSync(path.join(root,'scripts/dreamteam-mcp.cjs'),'utf8')));
 assert.ok(!installer.includes(await page.inputValue('[data-key-value]')));
 assert.ok(!installer.includes('test-access'));
 assert.ok((await page.locator('#sync-panel code').allTextContents()).includes('.\\DreamTeam-Codex.ps1'));
 page.once('dialog',d=>d.accept());
 await page.click('[data-mcp=revoke]');
 await page.waitForFunction(()=>document.querySelector('[data-key-status]').textContent==='Ключ отозван.');
 await page.click('[data-manage-team]');
 await page.fill('#sync-grant [name=account]',users[1]);await page.check('#sync-grant input[type=checkbox]');await page.click('#sync-grant button');await page.waitForSelector('[data-revoke]');
 await page.keyboard.press('Escape');
 await prepare(peer,1);await connect(peer,'#cloud-login button.primary');
 assert.equal(await peer.evaluate(()=>currentUser),'misha');
 const edit=(t,n,value)=>t.evaluate(async([n,value])=>{if(!await alter(d=>{d.notes[n].body=value;}))throw Error('Edit failed');},[n,value]);
 const run=t=>t.evaluate(async()=>{clearTimeout(syncTimer);await syncRun();if(syncRun.error)throw Error(syncRun.error);});
 await edit(page,0,'first');await page.waitForFunction(()=>syncRemote===2);await run(peer);
 assert.equal(await peer.evaluate(()=>db.notes[0].body),'first');
 await peer.context().setOffline(true);
 await edit(peer,1,'offline');await peer.waitForFunction(()=>syncLabel.includes('Без сети'));
 await peer.context().setOffline(false);await peer.waitForFunction(()=>syncRemote===3);
 await run(page);assert.equal(await page.evaluate(()=>db.notes[1].body),'offline');
 await edit(peer,0,'A');await edit(page,1,'B');await run(page);await run(peer);await run(page);
 assert.deepEqual(await page.evaluate(()=>db.notes.map(x=>x.body)),['A','B']);
 await edit(peer,1,'left');await edit(page,1,'right');await run(page);await run(peer);
 await peer.click('[data-cloud-open]');await peer.click('[data-sync-resolve]');await peer.check('#sync-conflicts [value=local]');await peer.click('#sync-conflicts button.primary');
 await peer.waitForFunction(()=>!syncConflict&&!syncRunning);await run(page);
 assert.equal(await page.evaluate(()=>db.notes[1].body),'left');
 await page.click('[data-cloud-open]');await page.click('[data-revoke]');await page.waitForSelector('#sync-grant');
 await peer.evaluate(()=>syncSchedule(0));await peer.waitForSelector('[data-create-space]');
 assert.equal(await peer.evaluate(()=>db.notes.some(n=>n.id==='one')),false);
 await peer.click('[data-account-out]');await peer.click('[data-toggle-auth]');
 await peer.fill('[name=display]','Мария');await peer.fill('[name=email]','user1@example.test');
 await peer.fill('[name=password]','fake-browser-fixture');await peer.click('#cloud-login button.primary');
 await connect(peer,'[data-create-space]');
 assert.equal(await peer.evaluate(()=>db.people[0].name),'Мария');
 assert.equal(await peer.locator('[data-storage-act]').count(),0);
 await peer.click('[data-cloud-open]');await peer.click('[data-sync-choose]');
 await peer.waitForSelector('[data-space]');
 assert.equal(await peer.locator('[data-storage-act],#editor').count(),0);
 await connect(peer,'[data-space]');
 await peer.click('[data-cloud-open]');await peer.click('[data-sync-out]');
 await peer.waitForSelector('#cloud-login');
 assert.equal(await peer.locator('#editor').count(),0);
 assert.deepEqual(errors,[]);await pg.close();console.log('PASS team: local PostgreSQL, two browser contexts, membership, auto push, merge, conflict resolution, revocation');

}finally{await browser?.close();server.close();}})().catch(err=>{console.error(err);process.exitCode=1;});
