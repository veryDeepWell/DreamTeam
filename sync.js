'use strict';

const syncSessionKey='dreamteam.active-cloud.v1';
const syncLink=(()=>{
 try{
  const v=JSON.parse(sessionStorage.getItem(syncSessionKey));
  if(v&&[v.user,v.owner].every(id=>/^[a-f0-9-]{36}$/i.test(id))&&typeof v.profile==='string')return v;
 }catch{}
 return null;
})();
function syncStoreOptions(link){
 if(!link)return {};
 const name='dreamteam.cloud.'+link.user+'.'+link.owner+(link.access?'.acl.'+link.access:'');
 return {databaseName:name,legacyKey:name+'.legacy'};
}
function syncRPC(link){
 return (action,args={})=>link.owner===link.user
  ?cloudRpc(link.user,action,args)
  :cloudRpc(link.user,action,{...args,space:link.owner},true);
}
// Compare ordinary objects by key, independent of property insertion order.
function syncEqual(a,b){
 if(a===b)return true;
 if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
 const keys=Object.keys(a);
 return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&syncEqual(a[k],b[k]));
}
function syncMerge(base,local,remote,choices={}){
 const conflicts=[];
 function decide(path,b,l,r){
  const key=JSON.stringify(path);
  if(!Object.hasOwn(choices,key))conflicts.push({key,path,local:l,remote:r});
  return choices[key]==='remote'?r:l;
 }
 function merge(b,l,r,path){
  if(syncEqual(l,r)||syncEqual(b,r))return l;
  if(syncEqual(b,l))return r;
  const lists=[b,l,r];
  if(lists.every(a=>Array.isArray(a)&&a.every(x=>typeof x?.id==='string')&&new Set(a.map(x=>x.id)).size===a.length)){
   const [before,left,right]=lists.map(a=>new Map(a.map(x=>[x.id,x])));
   const common=id=>before.has(id)&&left.has(id)&&right.has(id);
   const [a,x,y]=[before,left,right].map(m=>Array.from(m.keys()).filter(common));
   const changedLeft=!syncEqual(a,x),changedRight=!syncEqual(a,y);
   const useLeft=changedLeft&&(!changedRight||syncEqual(x,y)||decide([...path,'Порядок'],a,x,y)===x);
   const first=useLeft?left:right,other=useLeft?right:left;
   const order=[...first.keys()];
   let after=null;
   for(const id of other.keys()){
    if(!first.has(id)&&!before.has(id))order.splice(after===null?0:order.indexOf(after)+1,0,id);
    if(first.has(id)||!before.has(id))after=id;
   }
   for(const id of before.keys())if(!first.has(id)&&other.has(id))order.push(id);
   return order.map(id=>merge(before.get(id),left.get(id),right.get(id),[...path,id])).filter(v=>v!==undefined);
  }
  // Versions and history on one record must stay together. Only split containers.
  if((path.length===0||path.length===2&&['folders','projects'].includes(path[0]))&&lists.every(x=>x&&typeof x==='object'&&!Array.isArray(x))){
   const out={};
   for(const k of new Set(lists.flatMap(Object.keys))){
    const value=merge(b[k],l[k],r[k],[...path,k]);
    if(value!==undefined)Object.defineProperty(out,k,{value,enumerable:true,writable:true,configurable:true});
   }
   return out;
  }
  return decide(path,b,l,r);
 }
 const model=structuredClone(merge(base,local,remote,[]));
 // Two new cards can receive the same number offline. Preserve IDs and the server's number.
 const known=new Set(remote.tasks.map(x=>x.id)),used=new Set(remote.tasks.map(x=>x.no));
 let next=Math.max(0,...model.tasks.map(x=>x.no));
 for(const t of model.tasks)if(!known.has(t.id)){
  if(used.has(t.no))t.no=++next;
  used.add(t.no);
 }
 return {model,conflicts};
}
let syncLabel='Подключение…',syncTimer,syncRunning=false,syncPending=false,syncConflict=null,syncClean=0,syncRemote=0,syncStopped=false;
function syncStatus(text){
 syncLabel=text;
 for(const el of document.querySelectorAll('[data-sync-status]'))el.textContent=text;
 const error=document.querySelector('[data-sync-error]');if(error)error.textContent=syncRun.error||'';
 const btn=document.querySelector('[data-sync-resolve]');if(btn)btn.hidden=!syncConflict;
}
function syncSwitch(link){
 if(link)sessionStorage.setItem(syncSessionKey,JSON.stringify(link));else sessionStorage.removeItem(syncSessionKey);
 syncStopped=true;clearTimeout(syncTimer);
 history.replaceState(null,'',location.pathname+location.search);
 location.reload();
}
let teamProfiles=new Set();
function activeProfile(id){
 return !syncLink||id===currentUser||id==='self'||teamProfiles.has(id);
}
async function refreshTeamProfiles(){
 const {user,owner}=syncLink;
 try{
  const result=await cloudRpc(user,'roster',{space:owner});
  teamProfiles=new Set(result.profiles);
  return result;
 }catch{
  // Older deployments can still show the owner's confirmed members.
  if(user===owner)try{teamProfiles=new Set((await cloudRpc(user,'members',{},true)).map(m=>m.profile));}catch{}
  return null;
 }
}
async function syncStartup(){
 const {data:{session}}=await cloudClient().getSession();
 if(!session||session.user.id!==syncLink.user){syncSwitch(null);throw Error('Повторите вход.');}
 cloudEmail=session.user.email;cloudDisplay=String(session.user.user_metadata?.display_name||'').slice(0,100);
 if(syncLink.owner!==syncLink.user||syncLink.access||navigator.onLine){
  const head=await syncRPC(syncLink)('head');
  if(head.access!==syncLink.access||(head.profile||'self')!==syncLink.profile){syncSwitch(null);throw Error('Права изменились.');}
  await refreshTeamProfiles();
  if(head.access){
   const mine=await accessCall(syncLink,'mine',{transfer:1});
   accessIncremental=mine.transfer===1&&!!globalThis.crypto?.subtle;
   accessMine=mine.policy||mine;
  }
 }
 const base=await workspaceStorage.syncBase(),record=await workspaceStorage.read();
 if(!base)throw Error('Не найдена точка синхронизации.');
 syncRemote=base.revision;syncClean=base.clean;
 return record;
}
async function syncConnect(link,button){
 if(cloudBusy)return;
 cloudBusy=true;button.disabled=true;
 let store;
 try{
  const rpc=syncRPC(link),head=await rpc('head');
  if(head.access)link.access=head.access;
  else delete link.access;
  store=createWorkspaceStore({...syncStoreOptions(link),validate:x=>validModel(x)});
  if(!head.revision)throw Error('Сначала сохраните первую облачную копию.');
  if(head.profile&&head.profile!==link.profile)throw Error('Профиль изменился. Обновите список.');
  if(!await store.syncBase()){
   const model=head.access?await accessRead(link,head):await cloudRead(head,rpc,text=>button.textContent=text);
   if(!model.people.some(p=>p.id===link.profile))throw Error('Участник отсутствует в проекте. Обратитесь к владельцу.');
   const payload=packWorkspace(model);
   await store.transact((old,info)=>{
    if(old)throw Error('Кеш уже существует. Откройте облако ещё раз.');
    info.syncBase={payload,revision:head.revision,clean:1};
    return payload;
   },{allowDamaged:true});
  }
  if(button.isConnected&&(dlg.open||cloudOnly))syncSwitch(link);
 }catch(err){button.textContent='Повторить подключение';const status=$('#app [role=status]');if(cloudOnly&&status)status.textContent=cloudMessage(err);else notify(cloudMessage(err));}
 finally{store?.close();button.disabled=false;cloudBusy=false;}
}
function syncDirty(){
 if(syncStopped)return;
 syncStatus('Есть изменения');
 syncPending=true;
 if(!syncRunning)syncSchedule(1200);
}
let syncActivity=Date.now(),lastInboxFocus=0;
function syncPollDelay(){
 if(document.hidden)return 120000;
 const idle=Date.now()-syncActivity;
 return idle>=300000?60000:idle>=60000?30000:8000;
}
function syncSchedule(ms){
 clearTimeout(syncTimer);if(!syncStopped)syncTimer=setTimeout(syncRun,ms);
}
function syncStart(){
 document.addEventListener('click',ev=>{if(ev.target.closest('[data-inbox]'))showInbox();});
 refreshInboxCount();lastInboxFocus=Date.now();
 function active(force=false){
  const idle=Date.now()-syncActivity;
  syncActivity=Date.now();
  if((force||idle>=60000)&&!syncRunning&&!syncConflict)syncSchedule(100);
 }
 for(const name of ['pointerdown','keydown','wheel'])window.addEventListener(name,()=>active(),{passive:true});
 window.addEventListener('online',()=>active(true));
 window.addEventListener('focus',()=>{
  active(true);
  if(Date.now()-lastInboxFocus>=60000){lastInboxFocus=Date.now();refreshInboxCount();}
 });
 document.addEventListener('visibilitychange',()=>{
  if(!document.hidden)active(true);
  else if(!syncRunning&&!syncConflict)syncSchedule(syncPending||workspaceRevision!==syncClean?0:syncPollDelay());
 });
 workspaceStorage.subscribe(()=>syncSchedule(400));
 syncSchedule(0);
}
function syncBusyEditor(){
 return containerOrderDrag||dragged||stick||canvasPan||graphGesture||canvasStrokeGesture||canvasStrokeSaving||canvasRotateGesture||canvasSelectGesture||canvasMarquee||canvasNudge||canvasLayoutDraft||canvasAutoDraft||canvasLayoutSaving||canvasSpacingGesture||canvasTreeGesture;
}
async function syncRun(choices=null){
 if(syncStopped||syncRunning)return;
 if(syncConflict&&!choices){syncStatus('Конфликт · выбрать версию');return;}
 syncRunning=true;syncPending=false;
 let delay=syncPollDelay();
 try{
  const run=()=>syncStep(choices);
  if(navigator.locks)await navigator.locks.request(syncStoreOptions(syncLink).databaseName,run);else await run();
 }catch(err){
  if(err.message==='DT_LOCAL_CHANGED'){delay=250;syncStatus('Повторяем синхронизацию…');}
  else{
   const msg=cloudMessage(err);
   delay=msg.includes('изменилось на другом')?500:15000;
   syncRun.error=msg;
   syncStatus(msg.includes('отозван')?'Доступ отозван':navigator.onLine?'Ошибка синхронизации':'Без сети · сохранено локально');
   if(msg.includes('отозван')){syncStopped=true;notify(msg);syncSwitch(null);}
  }
 }finally{
  syncRunning=false;
  if(!syncConflict)syncSchedule(syncPending?350:delay);
 }
}
async function syncStep(choices){
 if(!navigator.onLine)throw Error('Нет сети.');
 const rpc=syncRPC(syncLink);
 const head=await rpc('head',{expected:workspaceRevision===syncClean&&!syncPending?syncRemote:0});
 if(head.access!==syncLink.access){syncSwitch(null);return;}
 if(head.profile&&head.profile!==syncLink.profile)throw Error('Доступ отозван или изменён.');
 if(!head.revision)throw Error('Копия отсутствует.');
 if(syncStopped)return;
 syncRun.error='';
 if(head.revision===syncRemote&&syncClean===workspaceRevision&&!syncPending){
  syncStatus('Синхронизировано');return;
 }
 if(syncBusyEditor()||dlg.open&&dialogKind!=='sync'&&dlg.querySelector('form')&&head.revision!==syncRemote){
  syncStatus('Обновление после редактирования');return;
 }
 syncStatus('Синхронизация…');
 const base=await workspaceStorage.syncBase(),record=await workspaceStorage.read();
 if(!head.parts&&!head.access||head.revision<base.revision){syncClean=base.clean;syncRemote=base.revision;syncPending=true;return;}
 if(base.clean===record.revision&&base.revision===head.revision){
  syncClean=base.clean;syncRemote=base.revision;syncStatus('Синхронизировано');return;
 }
 const local=unpackWorkspace(record.payload),prior=unpackWorkspace(base.payload);
 const remote=head.revision===base.revision?prior:head.access?await accessRead(syncLink,head,prior):await cloudRead(head,rpc,()=>{},(await cloudParts(base.payload)).chunks);
 const canResolve=choices&&syncConflict?.local===record.revision&&syncConflict?.remote===head.revision;
 const result=syncMerge(prior,local,remote,canResolve?choices:{});
 if(result.conflicts.length){
  syncConflict={local:record.revision,remote:head.revision,items:result.conflicts};
  syncStatus('Конфликт · выбрать версию');return;
 }
 syncConflict=null;
 if(!validModel(result.model)||!result.model.people.some(p=>p.id===syncLink.profile))throw Error('Не удалось совместить связанные объекты. Сохраните локальный JSON для сверки.');
 const payload=packWorkspace(result.model);
 if(syncStopped||syncBusyEditor()||workspaceRevision!==record.revision)throw Error('DT_LOCAL_CHANGED');
 const uploaded=!syncEqual(result.model,remote)&&(head.access?
  await accessWrite(syncLink,head.revision,remote,result.model):await cloudUpload(payload,head,rpc,()=>{}));
 const revision=head.revision+(uploaded?1:0);
 if(syncEqual(local,result.model)){
  await workspaceStorage.confirmSync({revision,payload,clean:record.revision});
  syncClean=record.revision;syncRemote=revision;
  if(workspaceRevision!==syncClean)syncPending=true;
  syncStatus(syncPending?'Есть изменения':'Синхронизировано');
  return;
 }
 await workspaceStorage.transact((current,info)=>{
  if(info.revision!==record.revision)throw Error('DT_LOCAL_CHANGED');
  info.syncBase={revision,payload,clean:info.revision+1};
  reviewCommit(info,reviewSnapshot(local),result.model,'');
  return payload;
 });
 syncRemote=revision;syncClean=record.revision+1;
 await reloadWorkspaceFromDatabase();
 syncStatus('Синхронизировано');
}

function syncChooser(account){
 return `<section class="qa-card"><h3>Автоматическая синхронизация</h3>
 <label>Мой ID для подключения к команде<input readonly value="${e(account)}"></label>
 <p>Откройте облачное пространство отдельно от локальной базы этого браузера.</p>
 <button class="btn primary" hidden data-sync-own>Открыть моё облако</button>
 <div data-sync-spaces></div></section><hr>`;
}
async function syncChoices(panel,user){
 panel.querySelector('[data-sync-own]').onclick=ev=>syncConnect({user,owner:user,profile:'self'},ev.currentTarget);
 const slot=panel.querySelector('[data-sync-spaces]');
 try{
  const spaces=await cloudRpc(user,'list',{},true);
  if(!Array.isArray(spaces))return;
  for(const s of spaces){
   const b=document.createElement('button');b.className='btn';b.textContent='Команда · '+s.title+' · '+s.owner.slice(0,8);
   b.onclick=()=>syncConnect({user,owner:s.owner,profile:s.profile},b);slot.append(b);
  }
 }catch(err){slot.textContent=cloudMessage(err);}
}
function syncConflictPanel(){
 const conflict=syncConflict;if(!conflict)return;
 function preview(x){
  if(x===undefined)return 'Удалено';
  return JSON.stringify(x,(key,value)=>key==='base64'?'[файл]':value,2);
 }
 modal('sync-conflicts','Одновременные изменения',`<p>Выберите, какую редакцию оставить для каждого совпадения. Остальные изменения объединятся автоматически.</p>
 <form id="sync-conflicts">${conflict.items.map((item,i)=>`<fieldset class="rp-box">
 <legend>${e(item.local?.title||item.remote?.title||item.path.join(' / '))}</legend>
 <div class="qa-filters">${[['local','На этом устройстве'],['remote','В облаке']].map(([key,title])=>`<label class="check"><input type="radio" name="choice${i}" value="${key}" required>${title}</label>`).join('')}</div>
 ${['local','remote'].map(key=>`<details><summary>${key==='local'?'Локальная версия':'Облачная версия'}</summary><pre>${e(preview(item[key]))}</pre></details>`).join('')}</fieldset>`).join('')}
 <button class="btn primary">Объединить и синхронизировать</button></form>`,true);
 const form=$('#sync-conflicts');
 form.onsubmit=ev=>{
  ev.stopPropagation();ev.preventDefault();
  const data=new FormData(form),choices=Object.fromEntries(conflict.items.map((item,i)=>[item.key,data.get('choice'+i)]));
  closeDialog();syncRun(choices);
 };
}
async function downloadCodexInstaller(){
 // Package only public, same-origin files. Never include a session or MCP key.
 const [installer,server]=await Promise.all(['connect-codex.ps1','dreamteam-mcp.cjs'].map(async file=>{
  const res=await fetch('./scripts/'+file,{credentials:'omit',redirect:'error',cache:'no-cache'});
  if(!res.ok)throw Error('Файл установки недоступен.');
  return res.text();
 }));
 const marker='# BUNDLE_SERVER';
 if(!installer.includes(marker)||!server.startsWith("'use strict';")||/^'@/m.test(server))throw Error('Файлы установки несовместимы.');
 const source=installer.replace(marker,() => "$embeddedServer = @'\r\n"+server+"\r\n'@");
 // Windows PowerShell 5.1 needs a BOM for the Cyrillic text in the server.
 const url=URL.createObjectURL(new Blob(['\uFEFF',source],{type:'application/octet-stream'}));
 const link=document.createElement('a');
 link.href=url;link.download='DreamTeam-Codex.ps1';link.click();
 setTimeout(()=>URL.revokeObjectURL(url),60000);
}
function accountTabs(tab){
 return ['Профиль','Команда','Проекты','Права','Codex'].map((title,i)=>{
  const key=['profile','team','projects','access','codex'][i];
  return `<button class="btn" type="button" data-account-tab="${key}" aria-pressed="${tab===key}">${title}</button>`;
 }).join('');
}
function accountProjects(){
 return `<div class="account-line"><h3>Проекты · ${db.projects.length}</h3>${syncLink.access&&syncLink.user!==syncLink.owner?'':'<button class="btn primary" data-act="newproject">Создать проект</button>'}</div>
 ${db.projects.map(p=>`<button class="account-project" data-act="project" ${did(p.id)}>${icon('box',18)}<b>${e(p.title)}</b>${icon('chevron',15)}</button>`).join('')}
 ${project?'<button class="btn" data-rename-project>Переименовать проект или папку</button>':''}`;
}
async function accountTeam(panel,own,user){
 const slot=panel.querySelector('[data-sync-members]');
 if(!own){
  await refreshTeamProfiles();
  slot.innerHTML='<h3>Команда</h3>'+db.people.filter(p=>activeProfile(p.id)).map(p=>`<div class="account-identity">${avatar(p.id)}<div><b>${e(p.name)}</b><small>${p.id==='self'?'Владелец команды':p.id===currentUser?'Это вы':'Участник'}</small></div></div>`).join('')+'<p class="muted">Приглашать участников может владелец команды.</p>';
  return;
 }
 const rpc=(action,args={})=>cloudRpc(user,action,args,true);
 try{
  const [members,sent,settings]=await Promise.all([rpc('members'),inviteRpc(user,'sent'),refreshTeamProfiles()]);
  teamProfiles=new Set(members.map(m=>m.profile));
  const profiles=db.people.filter(x=>x.id!=='self'&&![...members,...sent].some(m=>m.profile===x.id));
  const row=(name,caption,button)=>`<div class="account-line member-row"><div><b>${e(name)}</b><small>${e(caption)}</small></div>${button}</div>`;
  slot.innerHTML=`<form id="sync-grant">
   <h3>Пригласить в команду</h3>
   <label>Электронная почта<input type="email" name="account" required maxlength="254" placeholder="name@example.com"></label>
   <details class="invite-existing" ${profiles.length?'':'hidden'}><summary>Связать с прежними назначениями</summary>
    <p class="muted">Если человек уже упоминается в старых задачах, выберите его имя. Сохранится история работы.</p>
    ${select('profile','Профиль',[['','Новый участник'],...profiles.map(x=>[x.id,x.name])],'')}
   </details>
   <label data-member-name>Имя в команде<input name="display" maxlength="100" required></label>
   <p class="muted">Приглашение появится в DreamTeam после входа с этой почтой. Срок действия — 7 дней. Письмо не отправляется.</p>
   <label class="check"><input type="checkbox" required>${settings?.managed?'После принятия проверьте роли участника в разделе «Права».':settings?'Роли выключены. Разрешить редактирование всех проектов, включая файлы, архив и корзину.':'Проверьте раздел «Права». Если роли выключены, участник сможет редактировать все проекты.'}</label>
   <button class="btn primary">Создать приглашение</button><span role="status"></span></form>
   ${sent.length?'<button type="button" class="btn" data-copy-site>Скопировать ссылку на сайт</button>':''}
   <div class="account-line"><h3>Участники · ${members.length+1}</h3><button class="btn" type="button" data-refresh-team>Обновить список</button></div>
   ${row(person('self').name,'Владелец','')}
   ${members.map(m=>row(person(m.profile).name,'Участник',`<button class="btn" data-revoke="${e(m.account)}">Отозвать доступ</button>`)).join('')}
   ${sent.map(t=>row(t.email,'Ожидает ответа · '+person(t.profile).name,`<button class="btn" data-cancel-invite="${e(t.id)}">Отменить</button>`)).join('')}`;
  const copy=slot.querySelector('[data-copy-site]');
  if(copy)copy.onclick=()=>copyAccountValue(location.origin+location.pathname,copy);
  slot.querySelector('[data-refresh-team]').onclick=async ev=>{
   const fields=slot.querySelector('form').elements;
   if((fields.account.value||fields.display.value||fields.profile.value)&&!confirm('Обновить список и очистить незавершённое приглашение?'))return;
   ev.currentTarget.disabled=true;
   await accountTeam(panel,own,user);
  };
  for(const b of slot.querySelectorAll('[data-revoke],[data-cancel-invite]'))b.onclick=async()=>{
   if(!confirm(b.dataset.revoke?'Отозвать доступ ко всему пространству? Скачанные данные останутся у участника.':'Отменить приглашение?'))return;
   try{
    if(b.dataset.revoke){await rpc('revoke',{member:b.dataset.revoke});teamProfiles.delete(members.find(m=>m.account===b.dataset.revoke)?.profile);render();}
    else await inviteRpc(user,'cancel',{ticket:b.dataset.cancelInvite});
    if(panel.isConnected)syncPanel('team');
   }catch(err){notify(cloudMessage(err));}
  };
  const form=slot.querySelector('form'),fields=form.elements,status=form.querySelector('[role=status]');
  fields.profile.onchange=()=>{
   fields.display.disabled=!!fields.profile.value;
   form.querySelector('[data-member-name]').hidden=fields.display.disabled;
  };
  form.onsubmit=async ev=>{
   ev.stopPropagation();ev.preventDefault();
   const address=fields.account.value.trim().toLowerCase(),name=fields.display.value.trim();
   if(address===cloudEmail.toLowerCase()){status.textContent='Вы уже владелец пространства.';return;}
   if(!fields.profile.value&&(!name||name==='Я')){status.textContent='Введите имя участника.';return;}
   const submit=form.querySelector('button');
   submit.disabled=true;
   try{
    let profile=fields.profile.value;
    if(!profile){
     profile=uid();
     if(!await alter(d=>d.people.push({id:profile,name,initials:initials(name),tone:'blue'})))return;
     fields.profile.add(new Option(name,profile,true,true));fields.profile.onchange();
     form.querySelector('details').hidden=false;
     render();
    }
    status.textContent='Сохраняем профиль…';
    if(!syncRunning)await syncRun();
    if(workspaceRevision!==syncClean||syncConflict)throw Error('Дождитесь синхронизации и повторите приглашение.');
    if(!db.people.some(p=>p.id===profile))throw Error('Профиль удалён. Откройте настройки заново.');
    await inviteRpc(user,'invite',{address,person:profile,title:('Команда · '+person('self').name).slice(0,150)});
    if(panel.isConnected)syncPanel('team');
   }catch(err){status.textContent=cloudMessage(err);}
   finally{submit.disabled=false;}
  };
 }catch(err){slot.textContent=cloudMessage(err);}
}
async function syncPanel(tab='profile'){
 const {owner,user}=syncLink,own=owner===user;
 const me=person(currentUser),missing=me.name==='Я';
 modal('sync','Настройки',`<div id="sync-panel">
 <nav class="account-tabs">${accountTabs(tab)}</nav>
 <section data-settings="profile">
 ${syncLink.access?'<button class="btn" data-guest-docs>Общие документы</button>':''}
 <div class="account-identity">${avatar(currentUser)}<div><b>${e(cloudEmail)}</b><small>${own?'Владелец команды':'Участник команды'}</small></div></div>
 <form id="account-profile">
 ${missing?'<p>Как вас зовут? Это имя увидят коллеги в задачах, вопросах и комментариях.</p>':''}
 <label>Имя в команде<input name="display" autocomplete="name" required maxlength="100" value="${e(missing?cloudDisplay:me.name)}"></label>
 <div><button class="btn primary">Сохранить</button> <span role="status"></span></div></form>
 <div class="account-line"><span data-sync-status>${e(syncLabel)}</span><button class="btn" data-sync-now>Проверить сейчас</button></div>
 <p data-sync-error>${e(syncRun.error||'')}</p><button class="btn primary" data-sync-resolve ${syncConflict?'':'hidden'}>Выбрать версии</button>
 <div class="account-line"><button class="btn" data-sync-choose>Проекты и приглашения</button><button class="btn" data-sync-out>Выйти из аккаунта</button></div>
 </section>
 <section data-settings="team"><div data-sync-members>Загружаем команду…</div><button class="btn" data-inbox>Мои приглашения</button></section>
 <section data-settings="projects">${accountProjects()}</section>
 <section data-settings="access"></section>
 <section data-settings="codex">
 <h3>Доступ Codex</h3><div data-codex-projects></div>
 <p data-key-status role="status"></p><div class="account-line" data-secret hidden><input readonly type="password" aria-label="Ключ MCP" data-key-value><button class="btn" data-copy-secret>Копировать ключ</button><button class="btn" data-test-key>Проверить ключ</button></div>
 <h3>Подключение</h3>
 <p>1. В Windows с установленным Codex CLI скопируйте команду и выполните её в PowerShell. Она добавит сервер dreamteam в Codex и запросит ключ.</p>
 <button class="btn" data-copy-command>Копировать команду PowerShell</button>
 <details><summary>Посмотреть команду</summary><pre data-command>&amp; {
  $cli = Get-Command codex.exe,codex.cmd -ErrorAction SilentlyContinue | Select-Object -First 1
  if (!$cli) { throw 'Codex CLI not found' }
  $secret = Read-Host 'DreamTeam MCP key' -AsSecureString
  $key = [Net.NetworkCredential]::new('', $secret).Password
  if ($key -cnotmatch '^dt_(ro|pr)_[a-f0-9]{64}$') { throw 'Invalid key. Paste the key, not the URL.' }
  &amp; $cli.Source mcp add dreamteam --url '${e(cloudUrl)}/functions/v1/dreamteam-mcp' --bearer-token-env-var DREAMTEAM_MCP_TOKEN
  if ($LASTEXITCODE -eq 0) {
    [Environment]::SetEnvironmentVariable('DREAMTEAM_MCP_TOKEN',$key,'User')
    Write-Host 'Restart Codex'
  }
}</pre></details>
 <p>2. Создайте ключ, скопируйте его в скрытый запрос PowerShell и нажмите Enter. Полностью перезапустите Codex.</p>
 <details><summary>Вручную · без командной строки</summary>
 <p>Добавьте сервер Streamable HTTP в настройках MCP. Назовите его dreamteam.</p>
 <div class="account-line"><input data-mcp-url aria-label="URL сервера" readonly value="${e(cloudUrl)}/functions/v1/dreamteam-mcp"><button class="btn" data-copy-url>Копировать URL</button></div>
 <p>Сохраните ключ в переменной среды пользователя <code>DREAMTEAM_MCP_TOKEN</code>. В поле Bearer Token Environment Variable укажите имя переменной. Перезапустите Codex.</p></details>
 <details><summary>Настройка через config.toml</summary><pre data-toml>[mcp_servers.dreamteam]
url = "${e(cloudUrl)}/functions/v1/dreamteam-mcp"
bearer_token_env_var = "DREAMTEAM_MCP_TOKEN"</pre><button class="btn" data-copy-config>Копировать настройки</button></details>
 <details><summary>Альтернатива · локальный сервер Windows</summary>
 <p>Для Windows нужны Node.js 22+ и Codex CLI. Папка проекта не нужна.</p>
 <button class="btn" data-download-codex>Скачать установщик для Windows</button>
 <p>Откройте PowerShell в папке загрузки и выполните <code>.\\DreamTeam-Codex.ps1</code>. Создайте ключ и вставьте его в скрытый запрос установщика. Затем перезапустите Codex.</p>
 </details>
 </section></div>`,true);
 const panel=$('#sync-panel');
 const get=s=>panel.querySelector(s);
 function choose(key){
  for(const section of panel.querySelectorAll('[data-settings]'))section.hidden=section.dataset.settings!==key;
  for(const b of panel.querySelectorAll('[data-account-tab]'))b.setAttribute('aria-pressed',String(b.dataset.accountTab===key));
  if(key==='codex'&&!get('[data-codex-projects]').dataset.loaded){get('[data-codex-projects]').dataset.loaded='1';codexPanel(panel);}
  if(key==='access'){
   const slot=get('[data-settings=access]');
   if(!slot.dataset.loaded){slot.dataset.loaded='1';accessEditor(slot);}
  }
  if(key==='team'&&!get('[data-sync-members]').dataset.loaded){
   get('[data-sync-members]').dataset.loaded='1';
   accountTeam(panel,own,user);
  }
 }
 for(const b of panel.querySelectorAll('[data-account-tab]'))b.onclick=()=>choose(b.dataset.accountTab);
 choose(tab);
 if(get('[data-guest-docs]'))get('[data-guest-docs]').onclick=accessGuest;
 if(get('[data-rename-project]'))get('[data-rename-project]').onclick=()=>showTeam(true);
 const profile=get('#account-profile');
 if(missing&&tab==='profile')profile.elements.display.focus();
 profile.onsubmit=async ev=>{
  ev.stopPropagation();ev.preventDefault();
  const status=profile.querySelector('[role=status]'),name=profile.elements.display.value.trim();
  if(!name||name==='Я'){status.textContent='Укажите ваше имя.';return;}
  const save=profile.querySelector('button');
  if(save.disabled)return;
  save.disabled=true;
  try{
   if(own&&name!==cloudDisplay){
    const {error}=await cloudClient().updateUser({data:{display_name:name}});
    if(error)throw error;
    cloudDisplay=name;
   }
   if(await alter(d=>{
   const p=d.people.find(p=>p.id===currentUser);
   p.name=name;p.initials=initials(name);
   })){
    render();if(panel.isConnected)closeDialog();notify('Профиль сохранён');
   }
  }catch(err){status.textContent=cloudMessage(err);}
  finally{save.disabled=false;}
 };
 get('[data-copy-command]').onclick=ev=>copyAccountValue(get('[data-command]').textContent,ev.currentTarget);
 get('[data-copy-config]').onclick=ev=>copyAccountValue(get('[data-toml]').textContent,ev.currentTarget);
 get('[data-copy-url]').onclick=ev=>copyAccountValue(get('[data-mcp-url]').value,ev.currentTarget);
 get('[data-copy-secret]').onclick=ev=>copyAccountValue(get('[data-key-value]').value,ev.currentTarget);
 get('[data-test-key]').onclick=async ev=>{
  const button=ev.currentTarget,status=get('[data-key-status]'),token=get('[data-key-value]').value;
  button.disabled=true;
  try{
   const r=await fetch(cloudUrl+'/functions/v1/dreamteam-access',{method:'POST',redirect:'error',headers:{apikey:cloudPublicKey,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:'{}'});
   const head=await r.json();
   if(token===get('[data-key-value]').value)status.textContent=r.ok&&head.revision?'Ключ действует':'Ключ не прошёл проверку.';
  }catch{status.textContent='Не удалось проверить ключ. Проверьте соединение.';}
  finally{button.disabled=false;}
 };
 panel.querySelector('[data-download-codex]').onclick=async ev=>{
  const button=ev.currentTarget;
  button.disabled=true;
  try{await downloadCodexInstaller();}
  catch{notify('Не удалось скачать установщик. Обновите страницу и повторите попытку.');}
  finally{button.disabled=false;}
 };
 panel.querySelector('[data-sync-resolve]').onclick=syncConflictPanel;
 panel.querySelector('[data-sync-now]').onclick=()=>syncConflict?syncConflictPanel():syncRun();
 for(const button of panel.querySelectorAll('[data-sync-choose],[data-sync-out]'))button.onclick=async()=>{
  if(syncRunning)return notify('Дождитесь окончания синхронизации.');
  if(button.hasAttribute('data-sync-out')){
   syncStopped=true;const {error}=await cloudClient().signOut({scope:'local'});
   if(error){syncStopped=false;syncSchedule(0);notify(cloudMessage(error));return;}
  }else sessionStorage.setItem('dt-choose-space','1');
  syncSwitch(null);
 };
}

let inboxCount=0,inboxLoad=0;
async function refreshInboxCount(){
 if(!syncLink)return;
 const generation=++inboxLoad;
 try{
  const list=await inviteRpc(syncLink.user,'inbox');
  if(generation!==inboxLoad)return;
  inboxCount=list.length;
  for(const node of document.querySelectorAll('[data-inbox-count]'))node.textContent=inboxCount||'';
 }catch{} // Explicit refresh in the inbox displays connection errors.
}
async function showInbox(){
 const {user}=syncLink;
 modal('inbox','Приглашения','<div id="invite-inbox" aria-live="polite">Загрузка…</div>');
 const box=$('#invite-inbox');
 try{
  const invites=await inviteRpc(user,'inbox');
  if(!box.isConnected)return;
  box.innerHTML=invites.map((v,i)=>`<section class="invite-card"><h3>${e(v.title)}</h3><p>От ${e(v.from)}</p>
   <button class="btn primary" data-join="${i}">Принять и открыть</button> <button class="btn" data-skip="${i}">Отклонить</button></section>`).join('')||
   '<p class="auth-hint">Новых приглашений нет. Попросите владельца команды пригласить вас по адресу '+e(cloudEmail)+'.</p>';
  box.insertAdjacentHTML('beforeend','<button class="btn" data-inbox>Обновить</button>');
  for(const button of box.querySelectorAll('[data-join],[data-skip]'))button.onclick=async()=>{
   const accept=button.hasAttribute('data-join'),ticket=invites[button.dataset.join??button.dataset.skip].id;
   if(accept&&(syncConflict||syncPending||syncRunning||workspaceRevision!==syncClean))return notify('Сначала завершите синхронизацию текущего проекта.');
   const buttons=box.querySelectorAll('button');buttons.forEach(b=>b.disabled=true);
   try{
    const reply=await inviteRpc(user,accept?'accept':'decline',{ticket});
    refreshInboxCount();
    if(!accept)return showInbox();
    const link={user,owner:reply.owner,profile:reply.profile};
    button.onclick=()=>syncConnect(link,button);
    button.textContent='Открыть команду';
    await syncConnect(link,button);
   }catch(error){notify(cloudMessage(error));}
   finally{buttons.forEach(b=>b.disabled=false);}
  };
 }catch(error){box.textContent=cloudMessage(error);}
}


async function codexPanel(panel){
 const find=s=>panel.querySelector(s),box=find('[data-codex-projects]'),status=find('[data-key-status]');
 const field=find('[data-key-value]'),secret=find('[data-secret]');
 const api=(op,args={})=>accessCall(syncLink,'codex-'+op,args);
 box.textContent='Загружаем подключения…';
 try{
  const {projects,connections,legacy}=await api('list');
  if(!box.isConnected)return;
  const choices=db.projects.filter(p=>isActive(p)&&projects.some(x=>x.id===p.id));
  const unavailable=connections.filter(g=>!choices.some(p=>p.id===g.project));
  box.innerHTML=(legacy?'<p class="muted">Старый ключ продолжает читать все доступные ему проекты. Отзовите его отдельно после перехода.</p><button class="btn" data-legacy-revoke>Отозвать старый ключ</button>':'')+
   (choices.length?select('codexProject','Проект',choices.map(x=>[x.id,x.title]),project?.id||choices[0].id):'<p>Сначала включите роли в разделе «Права» и разрешите чтение проекта через Codex.</p>')+
   unavailable.map((g,i)=>`<button class="btn" data-remove-connection="${i}">Отозвать ключ · ${e(db.projects.find(p=>p.id===g.project)?.title||'Недоступный проект '+(i+1))}</button>`).join('')+
   '<div data-codex-options></div><div data-codex-queue></div>';
  for(const button of box.querySelectorAll('[data-remove-connection]'))button.onclick=async()=>{
   if(!confirm('Отозвать ключ и удалить его предложения?'))return;
   try{await api('revoke',{project:unavailable[button.dataset.removeConnection].project});button.remove();}
   catch(err){status.textContent=cloudMessage(err);}
  };
  if(legacy)find('[data-legacy-revoke]').onclick=async()=>{
   if(!confirm('Старый ключ перестанет работать во всех клиентах. Продолжить?'))return;
   try{await cloudRpc(syncLink.user,'mcp-key',{space:syncLink.owner,operation:'revoke'});await codexPanel(panel);}
   catch(err){status.textContent=cloudMessage(err);}
  };
  if(!choices.length)return;
  const picker=find('[name=codexProject]'),options=find('[data-codex-options]'),queue=find('[data-codex-queue]');
  let generation=0;
  async function draw(){
   const current=++generation,pid=picker.value;
   const grant=connections.find(x=>x.project===pid),roles=projects.find(x=>x.id===pid).roles;
   const label=roles.find(r=>r.id===grant?.role)?.name;
   const active=grant&&new Date(grant.expires)>new Date();
   queue.innerHTML='';
   options.innerHTML=`${grant?`<p>${active?'Ключ действует':'Срок ключа истёк'} · ${e(label||'Роль недоступна')} · ${grant.suggest?'С предложениями':'Чтение'} · до ${new Date(grant.expires).toLocaleDateString('ru-RU')}</p>`:''}
    ${active?`<details><summary>Как проверить подключение Codex</summary>
     <p>Для этого ключа ожидается ${grant.suggest?'9 команд, включая propose_edits':'6 команд для чтения'}. Сайт не видит список команд открытого чата.</p>
     <p>Отправьте в нужный чат этот запрос</p>
     <blockquote>Вызови dreamteam.list_projects заново. Сравни connection.tools с командами dreamteam, доступными в этом чате. Покажи проект, версию сервера, suggest, requestId и недостающие команды. Ничего не меняй.</blockquote>
     <p>Если проект совпадает, а команд в чате меньше, полностью закройте Codex, запустите снова и повторите проверку в новом чате. Замена ключа удалит его ожидающие предложения.</p>
    </details>`:''}
    ${roles.length?select('codexRole','Роль Codex',roles.map(r=>[r.id,r.name]),label?grant.role:roles[0].id):'<p>Нужна роль с чтением проекта без прав администратора.</p>'}
    <p class="muted">Codex сможет читать все доступные вам и выбранной роли разделы, включая чат, доску и отчёты. Содержимое файлов не передаётся. Создание, редактирование и архивирование требуют подтверждения в «Предложениях».</p>
    <label class="check"><input type="checkbox" data-suggest ${grant?.suggest?'checked':''}>Предлагать правки в пределах роли</label>
    <div class="detail-tools">${roles.length?`<button class="btn primary" data-mcp="issue">${grant?'Заменить ключ':'Создать ключ'}</button>`:''}
    ${grant?'<button class="btn" data-mcp="revoke">Отозвать ключ</button>':''}</div>`;
   for(const b of options.querySelectorAll('[data-mcp]'))b.onclick=async()=>{
    const issue=b.dataset.mcp==='issue',role=find('[name=codexRole]')?.value,suggest=find('[data-suggest]').checked;
    if(!confirm((issue?'Создать ключ на 30 дней для проекта «':'Отключить Codex для проекта «')+picker.selectedOptions[0].textContent+'»?'+(grant?' Старый ключ проекта и его предложения будут удалены.':'')))return;
    b.disabled=true;picker.disabled=true;secret.hidden=true;field.value='';
    try{
     const result=await api(b.dataset.mcp,{project:pid,role,suggest});
     if(grant)connections.splice(connections.indexOf(grant),1);
     if(issue){
      connections.push({project:pid,role,suggest,expires:result.expires});
      field.value=result.token;secret.hidden=false;
      status.textContent='Скопируйте ключ сейчас. Повторно показать его нельзя.';
     }else status.textContent='Ключ отозван.';
     await draw();
    }catch(err){status.textContent=(issue?'Не удалось выпустить ключ. ':'Не удалось отозвать ключ. ')+cloudMessage(err);}
    finally{b.disabled=false;picker.disabled=false;}
   };
   queue.innerHTML='<button class="btn" type="button" data-open-proposals>Перейти к предложениям проекта</button>';
   find('[data-open-proposals]').onclick=()=>{dismiss();goPage('#/'+pid+'/@/proposals');};
  }
  picker.onchange=()=>{secret.hidden=true;field.value='';status.textContent='';draw();};
  await draw();
 }catch(err){box.textContent='Не удалось загрузить доступ Codex. Проверьте установку codex.sql и обеих Edge Functions.';}
}
