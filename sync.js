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
 const name='dreamteam.cloud.'+link.user+'.'+link.owner;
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
async function syncStartup(){
 const {data:{session}}=await cloudClient().getSession();
 if(!session||session.user.id!==syncLink.user){syncSwitch(null);throw Error('Повторите вход.');}
 cloudEmail=session.user.email;
 const base=await workspaceStorage.syncBase(),record=await workspaceStorage.read();
 if(!base)throw Error('Не найдена точка синхронизации.');
 syncRemote=base.revision;syncClean=base.clean;
 return record;
}
async function syncConnect(link,button){
 if(cloudBusy)return;
 cloudBusy=true;button.disabled=true;
 const store=createWorkspaceStore({...syncStoreOptions(link),validate:x=>validModel(x)});
 try{
  const rpc=syncRPC(link),head=await rpc('head');
  if(!head.revision)throw Error('Сначала сохраните первую облачную копию.');
  if(head.profile&&head.profile!==link.profile)throw Error('Профиль изменился. Обновите список.');
  if(!await store.syncBase()){
   const model=await cloudRead(head,rpc,text=>button.textContent=text);
   if(!model.people.some(p=>p.id===link.profile))throw Error('Участник отсутствует в проекте. Обратитесь к владельцу.');
   const payload=packWorkspace(model);
   await store.transact((old,info)=>{
    if(old)throw Error('Кеш уже существует. Откройте облако ещё раз.');
    info.syncBase={payload,revision:head.revision,clean:1};
    return payload;
   },{allowDamaged:true});
  }
  if(button.isConnected&&(dlg.open||cloudOnly))syncSwitch(link);
 }catch(err){button.textContent='Повторить подключение';if(cloudOnly)$('#app [role=status]').textContent=cloudMessage(err);else notify(cloudMessage(err));}
 finally{store.close();button.disabled=false;cloudBusy=false;}
}
function syncDirty(){
 if(syncStopped)return;
 syncStatus('Есть изменения');
 syncPending=true;
 if(!syncRunning)syncSchedule(1200);
}
function syncSchedule(ms){
 clearTimeout(syncTimer);if(!syncStopped)syncTimer=setTimeout(syncRun,ms);
}
function syncStart(){
 window.addEventListener('online',()=>syncSchedule(0));
 window.addEventListener('focus',()=>syncSchedule(100));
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
 let delay=document.hidden?45000:8000;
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
 const head=await rpc('head',{expected:workspaceRevision===syncClean?syncRemote:0});
 if(head.profile&&head.profile!==syncLink.profile)throw Error('Доступ отозван или изменён.');
 if(!head.revision)throw Error('Копия отсутствует.');
 if(syncStopped)return;
 syncRun.error='';
 if(head.revision===syncRemote&&syncClean===workspaceRevision&&!syncPending){
  syncStatus('Синхронизировано · '+syncRemote);return;
 }
 if(syncBusyEditor()||dlg.open&&dialogKind!=='sync'&&dlg.querySelector('form')&&head.revision!==syncRemote){
  syncStatus('Обновление после редактирования');return;
 }
 syncStatus('Синхронизация…');
 const base=await workspaceStorage.syncBase(),record=await workspaceStorage.read();
 if(!head.parts||head.revision<base.revision){syncClean=base.clean;syncRemote=base.revision;syncPending=true;return;}
 if(base.clean===record.revision&&base.revision===head.revision){
  syncClean=base.clean;syncRemote=base.revision;syncStatus('Синхронизировано · '+syncRemote);return;
 }
 const local=unpackWorkspace(record.payload),prior=unpackWorkspace(base.payload);
 const remote=head.revision===base.revision?prior:await cloudRead(head,rpc,()=>{},(await cloudParts(base.payload)).chunks);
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
 const uploaded=!syncEqual(result.model,remote)&&await cloudUpload(payload,head,rpc,()=>{});
 const revision=head.revision+(uploaded?1:0);
 if(syncEqual(local,result.model)){
  await workspaceStorage.confirmSync({revision,payload,clean:record.revision});
  syncClean=record.revision;syncRemote=revision;
  if(workspaceRevision!==syncClean)syncPending=true;
  syncStatus(syncPending?'Есть изменения':'Синхронизировано · '+revision);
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
 syncStatus('Синхронизировано · '+revision);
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
async function syncPanel(){
 const {owner,user}=syncLink,own=owner===user;
 modal('sync','Облачное пространство',`<div id="sync-panel" class="qa-card">
 <strong>${e(db.teamName)} · ${own?'Владелец':'Редактор'}</strong>
 <p data-sync-status>${e(syncLabel)}</p><p data-sync-error>${e(syncRun.error||'')}</p>
 <div class="detail-tools"><button class="btn" data-sync-now>Проверить сейчас</button><button class="btn primary" data-sync-resolve ${syncConflict?'':'hidden'}>Выбрать версии</button></div>
 <p>${e(cloudEmail)}</p><details><summary>Присоединиться к команде</summary><label>Код участника<input readonly value="${e(user)}"></label></details>
 <p>Изменения отправляются автоматически. При потере связи правки остаются в кеше этого браузера. Выход не удаляет кеш.</p>
 <div class="detail-tools"><button class="btn" data-sync-choose>Сменить пространство</button><button class="btn" data-sync-out>Выйти из аккаунта</button></div>
 <details><summary>Подключить Codex · MCP</summary>
 <p>В Codex откройте настройки MCP, добавьте сервер Streamable HTTP с именем dreamteam и укажите адрес.</p>
 <label>URL сервера<input data-mcp-url readonly value="${e(cloudUrl)}/functions/v1/dreamteam-mcp"></label>
 <p>Сохраните ключ в личной переменной окружения <code>DREAMTEAM_MCP_TOKEN</code>. В поле переменной Bearer Token укажите её имя и перезапустите Codex. Не добавляйте ключ в URL.</p>
 <details><summary>Настройка через config.toml</summary><pre>[mcp_servers.dreamteam]
url = "${e(cloudUrl)}/functions/v1/dreamteam-mcp"
bearer_token_env_var = "DREAMTEAM_MCP_TOKEN"</pre></details>
 <details><summary>Альтернатива · локальный сервер Windows</summary>
 <p>Для Windows нужны Node.js 22+ и Codex CLI. Папка проекта не нужна.</p>
 <button class="btn" data-download-codex>Скачать установщик для Windows</button>
 <p>Откройте PowerShell в папке загрузки и выполните <code>.\\DreamTeam-Codex.ps1</code>. Создайте ключ и вставьте его в скрытый запрос установщика. Затем перезапустите Codex.</p>
 </details>
 <p>Ключ даёт чтение всего пространства на 30 дней, включая файлы и архив. Новый ключ заменяет предыдущий для вашего аккаунта в этом пространстве. Не отправляйте ключ в чат.</p>
 <div class="detail-tools"><button class="btn" data-mcp="issue">Создать ключ</button><button class="btn" data-mcp="revoke">Отозвать ключ</button></div>
 <p data-key-status role="status"></p><input hidden readonly aria-label="Ключ MCP" data-key-value></details>
 <div data-sync-members></div></div>`,true);
 const panel=$('#sync-panel');
 panel.querySelector('[data-download-codex]').onclick=async ev=>{
  const button=ev.currentTarget;
  button.disabled=true;
  try{await downloadCodexInstaller();}
  catch{notify('Не удалось скачать установщик. Обновите страницу и повторите попытку.');}
  finally{button.disabled=false;}
 };
 const keyButtons=panel.querySelectorAll('[data-mcp]');
 for(const b of keyButtons)b.onclick=async()=>{
  const operation=b.dataset.mcp,field=panel.querySelector('[data-key-value]'),status=panel.querySelector('[data-key-status]');
  if(!confirm(operation==='issue'?'Создать ключ чтения всего пространства и отключить предыдущий?':'Отключить ключ Codex?'))return;
  keyButtons.forEach(x=>x.disabled=true);
  field.hidden=true;field.value='';status.textContent='Подождите…';
  try{
   const result=await cloudRpc(user,'mcp-key',{space:owner,operation});
   if(operation==='issue'){
    field.value=result.token;field.hidden=false;field.select();
    status.textContent='Скопируйте ключ сейчас. Он действует до '+new Date(result.expires).toLocaleString('ru-RU');
   }else status.textContent='Ключ отозван.';
  }catch(err){status.textContent=cloudMessage(err);}
  finally{keyButtons.forEach(x=>x.disabled=false);}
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
 if(!own||damaged)return;
 const slot=panel.querySelector('[data-sync-members]');
 const rpc=(action,args={})=>cloudRpc(user,action,args,true);
 try{
  const members=await rpc('members');
  if(!Array.isArray(members))return;
  const profiles=db.people.filter(x=>x.id!=='self'&&!members.some(m=>m.profile===x.id));
  slot.innerHTML=`<hr><details><summary data-manage-team>Управление доступом · ${members.length}</summary>
  <p>Редактор получит доступ ко всем проектам, включая файлы, архив и корзину. Отзыв остановит дальнейший обмен, но сохранённые на других устройствах данные останутся там.</p>
  ${members.map(m=>`<p>${e(db.people.find(p=>p.id===m.profile)?.name||m.profile)} <button class="btn" data-revoke="${e(m.account)}">Отозвать доступ</button></p>`).join('')}
  ${profiles.length?`<form id="sync-grant">${input('account','Код участника','','text',true)}
  ${select('profile','Связать с участником',profiles.map(x=>[x.id,x.name]),profiles[0].id)}
  <label class="check"><input type="checkbox" required>Разрешить редактирование всего пространства</label>
  <button class="btn primary">Дать доступ</button></form>`:'<p>Добавьте участника через «Команда и настройки», затем вернитесь сюда.</p>'}</details>`;
  slot.querySelector('details').open=syncPanel.manage===true;
  slot.querySelector('details').ontoggle=ev=>{syncPanel.manage=ev.target.open;};
  for(const b of slot.querySelectorAll('[data-revoke]'))b.onclick=async()=>{
   try{await rpc('revoke',{member:b.dataset.revoke});if(panel.isConnected)syncPanel();}catch(err){notify(cloudMessage(err));}
  };
  const form=slot.querySelector('form');if(!form)return;
  form.onsubmit=async ev=>{
   ev.stopPropagation();ev.preventDefault();
   const data=new FormData(form),member=data.get('account').trim();
   if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(member)||member===user)return notify('Введите код другого участника из раздела «Присоединиться к команде».');
   if(workspaceRevision!==syncClean||syncRunning)return notify('Сначала дождитесь синхронизации участников.');
   try{await rpc('grant',{member,person:data.get('profile'),title:db.teamName.slice(0,150)});if(panel.isConnected)syncPanel();}catch(err){notify(cloudMessage(err));}
  };
 }catch(err){slot.textContent=cloudMessage(err);}
}

