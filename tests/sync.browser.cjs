'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path'),os=require('node:os');
const {chromium,webkit}=require(process.env.DREAMTEAM_PLAYWRIGHT_MODULE||'playwright-core'),root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const pathname=new URL(req.url,'http://localhost').pathname,file=path.resolve(root,'.'+decodeURIComponent(pathname==='/'?'/index.html':pathname));if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}fs.readFile(file,(error,data)=>{if(error){res.writeHead(404).end();return;}res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png'})[path.extname(file)]||'application/octet-stream');res.end(data);});});
(async()=>{let browser,phoneBrowser,context,page;try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));browser=await chromium.launch({channel:'msedge',headless:true,args:['--disable-gpu']});context=await browser.newContext({viewport:{width:1440,height:1000},acceptDownloads:true});page=await context.newPage();page.setDefaultTimeout(15000);const errors=[];page.on('pageerror',e=>errors.push(e.message));const base='http://127.0.0.1:'+server.address().port,ready=tab=>tab.waitForFunction(()=>typeof workspaceReady!=='undefined'&&workspaceReady);

 const {PGlite}=require('@electric-sql/pglite'),pg=new PGlite(),users=['11111111-1111-1111-1111-111111111111','22222222-2222-2222-2222-222222222222'];
 await pg.exec(`create role service_role;create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
 insert into auth.users values ('${users[0]}','user0@example.test',now()),('${users[1]}','user1@example.test',now());
 create function auth.uid() returns uuid language sql as $$select current_setting('request.jwt.claim.sub')::uuid$$;
 grant usage on schema auth to authenticated;`);
 for(const file of ['setup','team','mcp','invites','access','access-v2','team-roster','codex','proposals'])await pg.exec(fs.readFileSync(path.join(root,'supabase',file+'.sql'),'utf8'));
 const src=require('../scripts/build-access.cjs').replace('Deno.serve(accessRequest);','export {accessAction};');
 const {accessAction}=await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'));
 phoneBrowser=process.env.DT_WEBKIT?await webkit.launch({headless:true}):browser;
 const peer=await (await phoneBrowser.newContext({viewport:{width:375,height:667},hasTouch:true,isMobile:true})).newPage();
 await peer.addInitScript(()=>{delete ReadableStream.prototype[Symbol.asyncIterator];});
 async function phoneCheck(label){
  const widths=await peer.evaluate(()=>[document.documentElement.scrollWidth,innerWidth]);
  if(process.env.DT_SCREEN)await peer.screenshot({path:path.join(os.tmpdir(),'dt-phone-'+label+'.png')});
  assert.ok(widths[0]<=widths[1]+1,label+' '+widths);
 }
 async function prepare(tab,index){
  const user={id:users[index],email:`user${index}@example.test`,aud:'authenticated'};
  if(index)tab.on('pageerror',err=>errors.push(err.message));
  await tab.route('https://*.supabase.co/**',async route=>{
   const req=route.request(),url=req.url();let json={},status=200;
   if(url.includes('/signup'))json={user:{...user,user_metadata:req.postDataJSON().data},access_token:'test-access',refresh_token:'test-refresh',expires_in:3600,token_type:'bearer'};
   else if(url.includes('/token'))json={user,access_token:'test-access',refresh_token:'test-refresh',expires_in:3600,token_type:'bearer'};
   else if(url.includes('/user'))json=req.method()==='PUT'?{...user,user_metadata:req.postDataJSON().data}:user;
   else if(url.endsWith('/functions/v1/dreamteam-access')){
    let input=req.postDataJSON(),credential=null;
    const token=req.headers().authorization?.slice(7);
    if(token?.startsWith('dt_pr_')){
     credential=(await pg.query("select public.dt_codex(null,null,'lookup',$1) v",[JSON.stringify({token})])).rows[0].v;
     credential.token=token;input={action:input.change?'codex-propose':'codex-read',change:input.change,space:credential.space,project:credential.project,role:credential.role};
    }
    try{
     json=await accessAction(user.id,input,(action,a={})=>pg.transaction(async tx=>{
      await tx.exec('set local role service_role');
      if(['codex','proposals'].includes(action))return (await tx.query('select public.dt_'+action+'($1,$2,$3,$4) v',[user.id,input.space,a.op,JSON.stringify(a.opts)])).rows[0].v;
      return (await tx.query('select public.dt_access_gateway($1,$2,$3,$4,$5,$6,$7,$8) v',[user.id,input.space,action,a.epoch||0,a.expected||0,a.keys||[],JSON.stringify(a.chunks||{}),JSON.stringify(a.policy||null)])).rows[0].v;
     }),true,credential);
    }catch(error){status=403;json={code:error.message};console.log('access',error.message);}
   }
   else if(url.includes('/rpc/')){
    const x=req.postDataJSON(),params=[x.action,x.expected??0,x.keys||[],JSON.stringify(x.chunks||{})];
    const team=url.endsWith('dt_team');
    try{
     json=await pg.transaction(async tx=>{
      await tx.exec(`set local role authenticated;set local request.jwt.claim.sub='${user.id}'`);
      if(url.endsWith('dt_team_roster'))return (await tx.query('select public.dt_team_roster($1) v',[x.space])).rows[0].v;
      if(url.endsWith('dt_invites'))return (await tx.query('select public.dt_invites($1,$2,$3,$4,$5) v',[x.action,x.ticket||null,x.address||'',x.person||'',x.title||''])).rows[0].v;
      if(url.endsWith('dt_mcp_read'))return (await tx.query('select public.dt_mcp_read($1) v',[x.token])).rows[0].v;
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
   await alter(d=>{d.people.push({id:'misha',name:'Миша',initials:'М',tone:'blue'});d.projects.push({id:'p',title:'Test',description:'',questions:[{id:'q',owner:'self',at:10,title:'Test question',body:'Body',answers:[],history:[],due:'',audience:'project',to:'',links:[]}]});d.folders.push({id:'a',title:'QA',project:'p',modules:['canvas'],sprint:''});for(const id of ['one','two'])d.notes.push({id,folder:'a',title:id,body:'initial',links:[],color:'mint',x:10,y:20});});render();
  });
  await tab.click(index?'[data-login-open]':'[data-cloud-open]');await tab.fill('#cloud-login [name=email]',user.email);await tab.fill('#cloud-login [name=password]','fake-browser-fixture');await tab.click('#cloud-login button.primary');
 }
 const connect=async(tab,selector)=>{
  await tab.click(selector);await tab.waitForFunction(()=>typeof workspaceReady!=='undefined'&&workspaceReady&&syncLink&&!damaged);
  await tab.waitForFunction(()=>syncLabel.startsWith('Синхронизировано'));
 };
 await prepare(page,0);await page.check('#cloud-actions input');await page.click('[data-cloud=push]');
 await page.waitForSelector('[data-sync-own]');
 await page.click('[data-cloud=out]');
 await page.click('.top-actions [data-login-open]');
 await page.fill('#cloud-login [name=email]','user0@example.test');
 await page.fill('#cloud-login [name=password]','fake-browser-fixture');
 await connect(page,'#cloud-login button.primary');
 assert.equal(await page.evaluate(()=>activeProfile('misha')),false);
 await page.fill('#account-profile [name=display]','Макс');await page.click('#account-profile button');
 await page.waitForFunction(()=>syncRemote===2);
 await page.click('[data-cloud-open]');
 await page.click('[data-account-tab=team]');
 await page.fill('#sync-grant [name=account]','user1@example.test');await page.click('.invite-existing summary');await page.selectOption('#sync-grant select','misha');await page.check('#sync-grant input[type=checkbox]');await page.click('#sync-grant button');await page.waitForSelector('[data-cancel-invite]');
 await page.keyboard.press('Escape');
 const ticket=(await pg.query('select id from dt_private.invites')).rows[0].id;
 await assert.rejects(pg.transaction(async tx=>{
  await tx.exec("set local role authenticated;set local request.jwt.claim.sub='"+users[0]+"'");
  await tx.query("select public.dt_invites('accept',$1)",[ticket]);
 }),/DT_DENIED/);
 await assert.rejects(pg.transaction(async tx=>{
  await tx.exec("set local role authenticated;set local request.jwt.claim.sub='"+users[1]+"'");
  await tx.query("select public.dt_team_roster($1)",[users[0]]);
 }),/DT_DENIED/);
 await prepare(peer,1);await phoneCheck('login');await peer.click('#cloud-login button.primary');await connect(peer,'[data-accept]');
 assert.equal(await peer.evaluate(()=>currentUser),'misha');
 assert.equal(await peer.evaluate(()=>typeof ReadableStream.prototype[Symbol.asyncIterator]),'undefined');
 assert.equal(await peer.evaluate(()=>syncLabel),'Синхронизировано');
 assert.ok(await peer.evaluate(()=>teamProfiles.has('misha')));
 await peer.waitForSelector('.home-project');await phoneCheck('project');
 await peer.tap('.home-project');await peer.waitForSelector('.home-stats');await phoneCheck('home');
 await peer.evaluate(()=>{document.querySelector('.home-tile[data-tool=review] b').textContent='1000';});
 await phoneCheck('directory');
 await peer.tap('.home-tile[data-tool=questions]');
 await peer.waitForSelector('.mobile-sections');await phoneCheck('questions');
 assert.equal(await peer.locator('main>.tabs:visible').count(),0);
 await peer.tap('.mobile-sections');
 await peer.tap('[data-home-folder=a][data-view=canvas]');
 await peer.waitForFunction(()=>view==='canvas');await phoneCheck('canvas');
 await peer.tap('.mobile-sections');await peer.waitForSelector('.home-directory');
 await page.click('[data-cloud-open]');await page.click('[data-account-tab=access]');
 await page.selectOption('[data-subject]','u:'+users[1]);
 await page.check('[data-assign=guest]');await page.check('[data-assign=member]');
 await page.selectOption('[data-rule="canvas.transform"]','-1');
 page.once('dialog',d=>d.accept());await page.click('[data-save-policy]');
 await page.waitForFunction(()=>document.querySelector('[data-save-policy]')?.textContent==='Сохранить');
 await page.keyboard.press('Escape');
 await peer.evaluate(()=>syncSchedule(0));
 await peer.waitForFunction(()=>typeof workspaceReady!=='undefined'&&workspaceReady&&syncLink?.access===1);
 assert.equal(await peer.evaluate(()=>alter(d=>{d.notes[0].x=500;})),false);
 assert.equal(await peer.evaluate(()=>db.notes[0].x),10);
 await page.click('[data-cloud-open]');await page.click('[data-account-tab=access]');
 await page.click('[data-account-tab=codex]');
 await page.selectOption('[name=codexRole]','member');await page.check('[data-suggest]');
 page.once('dialog',d=>d.accept());
 await page.click('[data-mcp=issue]');
 await page.waitForSelector('[data-key-value]:visible');
 assert.match(await page.inputValue('[data-key-value]'),/^dt_pr_[a-f0-9]{64}$/);
 assert.match(await page.inputValue('[data-mcp-url]'),/\/functions\/v1\/dreamteam-mcp$/);
 const command=await page.textContent('[data-command]');
 assert.ok(command.includes('mcp add dreamteam')&&!command.includes(await page.inputValue('[data-key-value]')));
 await page.click('[data-test-key]');
 await page.waitForFunction(()=>document.querySelector('[data-key-status]').textContent.includes('Ключ действует'));
 const suggested=await page.evaluate(async()=>{
  const token=document.querySelector('[data-key-value]').value;
  const r=await fetch(cloudUrl+'/functions/v1/dreamteam-access',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({change:{project:'p',id:'q',kind:'answer',revision:syncRemote,text:'Review me'}})});
  return r.json();
 });
 assert.equal(suggested.status,'pending');

 await page.locator('summary').filter({hasText:'локальный сервер Windows'}).click();
 const [download]=await Promise.all([page.waitForEvent('download'),page.click('[data-download-codex]')]);
 assert.equal(download.suggestedFilename(),'DreamTeam-Codex.ps1');
 const installer=fs.readFileSync(await download.path(),'utf8');
 assert.ok(installer.includes(fs.readFileSync(path.join(root,'scripts/dreamteam-mcp.cjs'),'utf8')));
 assert.ok(!installer.includes(await page.inputValue('[data-key-value]')));
 assert.ok(!installer.includes('test-access'));
 assert.ok((await page.locator('#sync-panel code').allTextContents()).includes('.\\DreamTeam-Codex.ps1'));
 await page.click('[data-open-proposals]');
 await page.click('.proposal-list summary');
 await page.waitForSelector('.codex-diff:has-text("Review me")');
 assert.equal(await page.evaluate(()=>db.projects[0].questions[0].answers.length),0);
 page.once('dialog',d=>d.accept());
 await page.click('[data-proposal-action=reject]');await page.waitForSelector('.codex-diff',{state:'detached'});
 await page.click('[data-cloud-open]');await page.click('[data-account-tab=codex]');
 page.once('dialog',d=>d.accept());
 await page.click('[data-mcp=revoke]');
 await page.waitForFunction(()=>document.querySelector('[data-key-status]').textContent==='Ключ отозван.');
 await page.click('[data-account-tab=access]');await page.selectOption('[data-subject]','preview');
 await page.check('[data-assign=guest]');assert.ok(await page.isDisabled('[data-save-policy]'));
 await page.selectOption('[data-subject]','r:everyone');
 await page.click('.acl-handoff summary');
 await page.fill('[data-transfer-owner] [name=password]','fake-browser-fixture');
 page.once('dialog',d=>d.accept());await page.click('[data-transfer-owner] button');
 await page.waitForSelector('.acl-handoff summary:has-text("ожидает ответа")');
 await page.keyboard.press('Escape');
 await peer.click('[data-cloud-open]:visible');await peer.click('[data-account-tab=access]');
 await peer.waitForSelector('.acl-handoff summary');await phoneCheck('rights');await peer.click('.acl-handoff summary');
 await peer.click('[data-reject]',{trial:true});
 peer.once('dialog',d=>d.accept());await peer.click('[data-reject]');
 await peer.waitForSelector('[data-reject]',{state:'detached'});
 await peer.keyboard.press('Escape');
 const edit=(t,n,value)=>t.evaluate(async([n,value])=>{if(!await alter(d=>{d.notes[n].body=value;}))throw Error('Edit failed');},[n,value]);
 const run=t=>t.evaluate(async()=>{clearTimeout(syncTimer);await syncRun();if(syncRun.error)throw Error(syncRun.error);});
 await edit(page,0,'first');await page.waitForFunction(()=>syncRemote===3);await run(peer);
 assert.equal(await peer.evaluate(()=>db.notes[0].body),'first');
 await peer.context().setOffline(true);
 await edit(peer,1,'offline');await peer.waitForFunction(()=>syncLabel.includes('Без сети'));
 await peer.context().setOffline(false);await peer.waitForFunction(()=>syncRemote===4);
 await run(page);assert.equal(await page.evaluate(()=>db.notes[1].body),'offline');
 await edit(peer,0,'A');await edit(page,1,'B');await run(page);await run(peer);await run(page);
 assert.deepEqual(await page.evaluate(()=>db.notes.map(x=>x.body)),['A','B']);
 await edit(peer,1,'left');await edit(page,1,'right');await run(page);await run(peer);
 await peer.click('[data-cloud-open]:visible');await peer.click('[data-sync-resolve]');await peer.check('#sync-conflicts [value=local]');await peer.click('#sync-conflicts button.primary');
 await peer.waitForFunction(()=>!syncConflict&&!syncRunning);await run(page);
 assert.equal(await page.evaluate(()=>db.notes[1].body),'left');
 await page.click('[data-cloud-open]');await page.click('[data-account-tab=access]');
 await page.selectOption('[data-subject]','u:'+users[1]);
 await page.selectOption('[data-rule="project.propose"]','1');
 page.once('dialog',d=>d.accept());await page.click('[data-save-policy]');
 await page.waitForFunction(()=>document.querySelector('[data-save-policy]')?.textContent==='Сохранить');
 await page.keyboard.press('Escape');
 await peer.evaluate(()=>syncSchedule(0));
 await peer.waitForFunction(()=>typeof workspaceReady!=='undefined'&&workspaceReady&&syncLink?.access===2);
 peer.once('dialog',d=>d.accept());
 assert.equal(await peer.evaluate(()=>alter(d=>{d.notes[1].body='Human proposal';})),false);
 assert.equal(await peer.evaluate(()=>db.notes[1].body),'left');
 await peer.evaluate(()=>openProjectTool('proposals'));
 await peer.click('.proposal-list summary');await peer.waitForSelector('[data-proposal-action=withdraw]');
 await phoneCheck('proposal');
 assert.equal(await peer.locator('.pr-board').count(),2);
 const move=await peer.evaluate(()=>{
  const before=db.notes[0],after={...before,x:before.x+120,y:before.y+50,rotation:30};
  const div=document.createElement('div');
  div.innerHTML=proposalDiff({patch:[{key:'notes',id:before.id,before,after}]});
  const boards=div.querySelectorAll('.pr-board');
  return boards[0].getAttribute('viewBox')===boards[1].getAttribute('viewBox')&&!!boards[1].querySelector('line')&&boards[1].innerHTML.includes('rotate(30')&&div.textContent.includes('ΔX 120');
 });
 assert.ok(move);
 assert.ok((await peer.locator('.pr-pair ins').allTextContents()).join('').includes('Human'));
 peer.once('dialog',d=>d.accept('Second note'));
 assert.equal(await peer.evaluate(()=>alter(d=>{d.notes[0].body='Another edit';})),false);
 await page.evaluate(()=>openProjectTool('proposals'));
 await page.click('[data-refresh-queue]');
 await page.waitForSelector('[data-all-proposals]');
 await page.click('[data-all-proposals]');
 await page.click('[data-compare]');
 await page.waitForSelector('.pr-bulk [data-proposal-action=accept]');
 assert.equal(await page.locator('.pr-bulk .pr-object').count(),2);
 assert.equal(await page.locator('.pr-bulk .pr-board').count(),2);
 await page.click('[data-pr-jump="1"]');
 assert.equal(await page.locator('.pr-bulk .pr-object > details[open]').count(),2);
 await page.waitForSelector('.codex-diff:has-text("Human proposal")');
 page.once('dialog',d=>d.accept());await page.click('[data-proposal-action=accept]');
 await page.waitForFunction(()=>db.notes[1].body==='Human proposal');
 assert.equal(await page.evaluate(()=>db.notes[0].body),'Another edit');
 await run(peer);assert.equal(await peer.evaluate(()=>db.notes[1].body),'Human proposal');
 await page.click('[data-cloud-open]');await page.click('[data-account-tab=team]');page.once('dialog',d=>d.accept());await page.click('[data-revoke]');await page.waitForSelector('[data-revoke]',{state:'detached'});await page.waitForSelector('#sync-grant');
 await peer.evaluate(()=>syncSchedule(0));await peer.waitForSelector('[data-create-space]');
 assert.equal(await peer.evaluate(()=>db.notes.some(n=>n.id==='one')),false);
 // Rejoining the same team with the same profile must not resurrect the old grants.
 await page.fill('#sync-grant [name=account]','user1@example.test');
 await page.click('.invite-existing summary');await page.selectOption('#sync-grant select','misha');
 await page.check('#sync-grant input[type=checkbox]');await page.click('#sync-grant button');
 await page.waitForSelector('[data-copy-site]');
 await peer.click('[data-refresh-spaces]');await connect(peer,'[data-accept]');
 await peer.getByText('Нет доступных проектов',{exact:true}).waitFor();
 assert.deepEqual(await peer.evaluate(()=>[db.projects.length,db.notes.length]),[0,0]);
 await phoneCheck('restricted');
 await page.click('[data-refresh-team]');
 page.once('dialog',d=>d.accept());await page.click('[data-revoke]');
 await page.waitForSelector('[data-revoke]',{state:'detached'});
 await peer.evaluate(()=>syncSchedule(0));await peer.waitForSelector('[data-create-space]');
 await peer.click('[data-account-out]');await peer.click('[data-toggle-auth]');
 await peer.setViewportSize({width:320,height:680});await phoneCheck('registration');
 await peer.route('**/auth/v1/signup*',route=>route.fulfill({status:200,json:{id:users[1],email:'user1@example.test'},headers:{'Access-Control-Allow-Origin':'*'}}),{times:1});
 await peer.fill('[name=display]','Мария');await peer.fill('[name=email]','user1@example.test');
 await peer.fill('[name=password]','fake-browser-fixture');await peer.click('#cloud-login button.primary');
 await peer.waitForSelector('[data-confirmed]');await phoneCheck('confirm');await peer.click('[data-change-email]');
 await peer.setViewportSize({width:375,height:812});await peer.fill('[name=display]','Мария');await peer.fill('[name=email]','user1@example.test');
 await peer.fill('[name=password]','fake-browser-fixture');await peer.click('#cloud-login button.primary');
 await connect(peer,'[data-create-space]');await peer.click('.first-create summary');
 assert.equal(await peer.evaluate(()=>db.people[0].name),'Мария');
 assert.equal(await peer.locator('[data-storage-act]').count(),0);
 await peer.fill('#editor [name=title]','Первый');
 await peer.fill('#editor [name=firstFolder]','Материалы');
 await peer.click('#editor button[type=submit]');
 await peer.waitForFunction(()=>project?.title==='Первый'&&db.folders[0].title==='Материалы');
 await peer.click('[data-cloud-open]:visible');await peer.click('[data-account-tab=projects]');
 await peer.click('#sync-panel [data-act=newproject]');await peer.fill('#editor [name=title]','Второй');
 await peer.click('#editor button[type=submit]');
 await peer.waitForFunction(()=>db.projects.length===2&&syncClean===workspaceRevision&&!syncRunning);
 await peer.click('[data-cloud-open]:visible');await peer.click('[data-account-tab=team]');
 await peer.waitForSelector('#sync-grant');await phoneCheck('invite');await peer.fill('#sync-grant [name=account]','new@example.test');
 await peer.fill('#sync-grant [name=display]','Новый участник');
 await peer.check('#sync-grant input[type=checkbox]');await peer.click('#sync-grant button');
 await peer.waitForSelector('[data-cancel-invite]');
 peer.once('dialog',d=>d.accept());await peer.click('[data-cancel-invite]');
 await peer.waitForSelector('[data-cancel-invite]',{state:'detached'});
 assert.equal((await pg.query('select * from dt_private.invites')).rows.length,0);
 await peer.click('[data-account-tab=profile]');await peer.click('[data-sync-choose]');
 await peer.waitForSelector('[data-space]');
 assert.equal(await peer.locator('[data-storage-act],#editor').count(),0);
 await connect(peer,'[data-space]');
 await page.fill('#sync-grant [name=account]','user1@example.test');
 await page.click('.invite-existing summary');await page.selectOption('#sync-grant select','misha');
 await page.check('#sync-grant input[type=checkbox]');await page.click('#sync-grant button');await page.waitForSelector('[data-copy-site]');
 await peer.click('.top-actions [data-inbox]');await peer.waitForSelector('[data-join]');
 await peer.waitForFunction(()=>!syncRunning&&!syncConflict&&!syncPending);
 await connect(peer,'[data-join]');
 await peer.getByText('Нет доступных проектов',{exact:true}).waitFor();
 await peer.click('[data-cloud-open]:visible');await peer.click('[data-sync-out]');
 await peer.waitForSelector('#cloud-login');
 assert.equal(await peer.locator('#editor').count(),0);
 assert.deepEqual(errors,[]);await pg.close();console.log('PASS team: local PostgreSQL, two browser contexts, membership, auto push, merge, conflict resolution, revocation');

}finally{if(phoneBrowser!==browser)await phoneBrowser?.close();await browser?.close();server.close();}})().catch(err=>{console.error(err);process.exitCode=1;});
