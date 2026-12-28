'use strict';

const cloudUrl='https://gogejfxslylqtwqrzzqs.supabase.co';
const cloudPublicKey='sb_publishable_R8sPOCA1s8i7PSJkgYV_Nw_qBQM5J7u';
let cloudAuth,cloudBusy=false;
function cloudClient(){
 if(!cloudAuth)cloudAuth=new DreamTeamAuth.AuthClient({
  url:cloudUrl+'/auth/v1',headers:{apikey:cloudPublicKey},storageKey:'dreamteam-auth-gogejfxslylqtwqrzzqs',
  storage:sessionStorage,detectSessionInUrl:false,flowType:'pkce',autoRefreshToken:true
 });
 return cloudAuth;
}
async function cloudRpc(owner,action,args={},team=false){
 const {data:{session},error}=await cloudClient().getSession();
 if(error||!session||session.user.id!==owner)throw Error('Сеанс изменился. Войдите заново.');
 const res=await fetch(cloudUrl+'/rest/v1/rpc/'+(team?'dt_team':'dt_workspace'),{
  method:'POST',headers:{apikey:cloudPublicKey,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},
  body:JSON.stringify({action,...args}),signal:AbortSignal.timeout(60000)
 });
 if(!res.ok){
  const detail=await res.json().catch(()=>({}));
  if(team&&detail.message==='DT_DENIED')throw Error('Доступ к пространству отозван.');
  if(team&&detail.code==='23505')throw Error('ID аккаунта или профиль уже подключён.');
  if(team&&detail.code==='23503')throw Error('Пользователь не найден. Проверьте ID аккаунта.');
  if(team&&(detail.code==='PGRST202'||res.status===404))throw Error('Для команды выполните supabase/team.sql в SQL Editor.');
  if(detail.code==='PGRST202'||res.status===404)throw Error('База не настроена. Выполните supabase/setup.sql в SQL Editor.');
  if(detail.message==='DT_CONFLICT')throw Error('Облако изменилось на другом устройстве. Загрузите актуальную версию перед отправкой.');
  throw Error('Ошибка облачной базы ('+res.status+'). Проверьте подключение и права.');
 }
 return res.json();
}
async function cloudHash(value){
 const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value));
 return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
}
async function cloudEncode(bytes){
 const stream=new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'));
 const data=new Uint8Array(await new Response(stream).arrayBuffer());
 let binary='';
 for(let i=0;i<data.length;i+=8192)binary+=String.fromCharCode(...data.subarray(i,i+8192));
 return btoa(binary);
}
// Keep collection boundaries stable when a single collection changes.
async function cloudParts(payload){
 const model=unpackWorkspace(payload),parts=[],chunks=new Map(),encoder=new TextEncoder();
 let size=0;
 for(const [key,value] of Object.entries(model)){
  const bytes=encoder.encode((parts.length?',':'{')+JSON.stringify(key)+':'+JSON.stringify(value));
  size+=bytes.length;
  if(size>256*1024*1024)throw Error('Размер пространства превышает 256 МиБ.');
  for(let i=0;i<bytes.length;i+=393216){
   const encoded=await cloudEncode(bytes.subarray(i,i+393216)),hash=await cloudHash(encoded);
   parts.push(hash);chunks.set(hash,encoded);
  }
 }
 const end=await cloudEncode(encoder.encode('}')),hash=await cloudHash(end);
 parts.push(hash);chunks.set(hash,end);
 return {parts,chunks,size};
}
async function cloudUpload(payload,head,rpc,progress){
 const {parts,chunks}=await cloudParts(payload);
 for(const key of head.parts)chunks.delete(key);
 if(JSON.stringify(parts)===JSON.stringify(head.parts))return false;
 const pending=[...chunks];
 for(let i=0;i<pending.length;i+=3){
  progress(`Отправка · ${i+1} из ${pending.length}`);
  await rpc('put',{expected:head.revision,chunks:Object.fromEntries(pending.slice(i,i+3))});
 }
 await rpc('publish',{expected:head.revision,keys:parts});return true;
}
async function cloudRead(head,rpc,progress,cache=new Map()){
 const decoder=new TextDecoder('utf-8',{fatal:true});
 let raw='',size=0;
 for(let i=0;i<head.parts.length;i+=3){
  const keys=head.parts.slice(i,i+3);
  progress(`Получение · ${i+1} из ${head.parts.length}`);
  const missing=keys.filter(k=>!cache.has(k));
  const chunks=missing.length?await rpc('read',{keys:missing}):{};
  for(const key of keys){
   const chunk=cache.get(key)||chunks[key];
   if(!chunk||await cloudHash(chunk)!==key)throw Error('Облачная копия изменилась или повреждена. Повторите загрузку.');
   const bytes=Uint8Array.from(atob(chunk),c=>c.charCodeAt(0));
   const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
   let length=0;
   for await(const data of stream){
    length+=data.length;size+=data.length;
    if(length>393216||size>256*1024*1024)throw Error('Облачная копия превышает лимит загрузки.');
    raw+=decoder.decode(data,{stream:true});
   }
  }
 }
 const model=JSON.parse(raw+decoder.decode());
 if(!validModel(model))throw Error('Некорректная копия. Локальные данные сохранены.');
 return model;
}
function cloudMessage(err){
 const known={invalid_credentials:'Проверьте почту и пароль.',email_not_confirmed:'Сначала подтвердите адрес почты.',over_email_send_rate_limit:'Лимит писем. Повторите позже.',weak_password:'Используйте более сложный пароль.'};
 return known[err.code]||err.message||'Нет подключения к облаку.';
}
async function cloudPanel(message='',openOwn=false){
 if(syncLink)return syncPanel();
 if(cloudBusy)return notify('Операция с облаком ещё выполняется.');
 modal('cloud','Облако DreamTeam','<p role="status">Проверяем сеанс…</p>');
 const node=dlg.querySelector('[role=status]');
 let session;
 try{const result=await cloudClient().getSession();if(result.error)throw result.error;session=result.data.session;}
 catch(error){node.textContent=cloudMessage(error);return;}
 if(!node.isConnected||!dlg.open)return;
 if(!session){
  modal('cloud','Вход в DreamTeam',`<form id="cloud-login"><p>Войдите с почтой, которую использовали при переносе проектов. Локальные данные останутся в браузере.</p>
  <label>Электронная почта<input type="email" name="email" required autocomplete="email"></label>
  <label>Пароль аккаунта<input type="password" name="password" required autocomplete="current-password"></label>
  <div class="detail-tools"><button class="btn primary">Войти</button><button class="btn" value="signup">Зарегистрироваться</button></div><p role="status">${e(message)}</p></form>`);
  const form=$('#cloud-login');
  form.onsubmit=async ev=>{
   ev.preventDefault();ev.stopPropagation();if(cloudBusy)return;
   const signup=ev.submitter?.value==='signup',credentials={email:form.elements.email.value.trim(),password:form.elements.password.value};
   cloudBusy=true;
   try{
    const {data,error}=await (signup?cloudClient().signUp(credentials):cloudClient().signInWithPassword(credentials));
    if(error)throw error;
    if(!data.session){form.reset();form.querySelector('[role=status]').textContent='Проверьте почту и подтвердите регистрацию. Затем войдите здесь.';}
    else if(form.isConnected&&dlg.open){cloudBusy=false;await cloudPanel('',openOwn);}
   }catch(error){form.querySelector('[role=status]').textContent=cloudMessage(error);}
   finally{cloudBusy=false;}
  };
  return;
 }
 const rpc=(action,args)=>cloudRpc(session.user.id,action,args);
 modal('cloud','Облачные пространства',`<div id="cloud-panel"><div class="detail-tools"><strong>${e(session.user.email)}</strong><button class="btn" data-cloud="out">Выйти</button></div>
 <p>Локальные данные остаются в этом браузере после выхода. Отправка заменяет вашу облачную копию всего пространства, включая файлы, архив и корзину. Сейчас открыт локальный режим. При подключении синхронизации он сохранится отдельно.</p>
 <p role="status">Проверяем базу…</p><div id="cloud-actions"></div></div>`);
 const panel=$('#cloud-panel'),status=panel.querySelector('[role=status]'),actions=$('#cloud-actions');
 const progress=text=>status.textContent=text;
 const account=session.user.id;
 panel.insertAdjacentHTML('afterbegin',syncChooser(account));
 syncChoices(panel,account);
 let head,local;
 panel.onclick=async ev=>{
  const action=ev.target.closest('[data-cloud]')?.dataset.cloud;if(!action||cloudBusy)return;
  cloudBusy=true;
  try{
   if(action==='out'){
    const {error}=await cloudClient().signOut({scope:'local'});if(error)throw error;
    closeDialog();return;
   }
   if(action==='pull'){
    const model=await cloudRead(head,rpc,progress);
    if(panel.isConnected&&dlg.open)showWorkspaceImport(model,'Supabase · версия '+head.revision);
    return;
   }
   if(action==='push'){
    if(!actions.querySelector('input[type=checkbox]').checked)return progress('Подтвердите отправку пространства.');
    progress('Подготовка копии…');
    const record=await workspaceStorage.read();
    if(record.revision!==local.revision)throw Error('Локальные данные изменились. Откройте облако заново.');
    const saved=await cloudUpload(record.payload,head,rpc,progress);
    if(panel.isConnected&&dlg.open){cloudBusy=false;await cloudPanel(saved?'Копия сохранена.':'Изменений нет.');}
   }
  }catch(error){progress(cloudMessage(error));}
  finally{cloudBusy=false;}
 };
 try{
  head=await rpc('head');
  if(!panel.isConnected||!dlg.open)return;
  progress(message+' '+(head.revision?`Версия ${head.revision} · ${new Date(head.updated).toLocaleString('ru-RU')}`:'В облаке пока нет копии.'));
  if(head.revision){
   const button=panel.querySelector('[data-sync-own]');
   button.hidden=false;
   if(openOwn){
    progress('Открываем проекты…');
    await syncConnect({user:account,owner:account,profile:'self'},button);
    if(button.isConnected)progress(button.textContent);
    return;
   }
  }
  if(head.revision)actions.innerHTML='<button data-cloud="pull" class="btn">Открыть предпросмотр импорта</button>';
  if(damaged)return;
  local=await workspaceStorage.read();
  actions.insertAdjacentHTML('beforeend',`<p>Локально · ${e(local.payload.workspace.teamName)} · проектов ${local.payload.workspace.projects.length}</p>
   <label class="check"><input type="checkbox">${head.revision?'Заменить облачную версию '+head.revision:'Отправить все локальные проекты'}</label>
   <button class="btn primary" data-cloud="push">Сохранить в облаке</button>`);
 }catch(error){progress(cloudMessage(error));}
}
document.addEventListener('click',ev=>{if(ev.target.closest('[data-login-open]'))cloudPanel('',true);else if(ev.target.closest('[data-cloud-open]'))cloudPanel();});

