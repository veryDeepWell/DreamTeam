'use strict';

const cloudUrl='https://gogejfxslylqtwqrzzqs.supabase.co';
const cloudPublicKey='sb_publishable_R8sPOCA1s8i7PSJkgYV_Nw_qBQM5J7u';
let cloudAuth,cloudBusy=false,cloudPersistent=false;
const cloudAuthKey='dreamteam-auth-gogejfxslylqtwqrzzqs';
const rememberControl='<label class="show-password check"><input type="checkbox" name="remember">Запомнить меня на этом устройстве</label>';
function rememberedLogin(){
 try{return !sessionStorage.getItem(cloudAuthKey)&&!!localStorage.getItem(cloudAuthKey+'-saved');}
 catch{return false;}
}
window.addEventListener('storage',ev=>{
 if(!cloudPersistent||!syncLink||ev.key!==cloudAuthKey+'-saved')return;
 let user;
 try{user=JSON.parse(ev.newValue)?.user?.id;}catch{}
 if(user!==syncLink.user)syncSwitch(null);
});
// Keep the isolated development fixtures available to the local browser suite.
const cloudOnly=location.protocol!=='file:'&&(location.hostname!=='127.0.0.1'||location.search.includes('online'));
let cloudEmail='',cloudDisplay='';
function inviteRpc(user,action,options={}){
 return cloudRpc(user,action,options,'invites');
}
async function copyAccountValue(value,button){
 try{
  await navigator.clipboard.writeText(value);
  const label=button.textContent;
  button.textContent='Скопировано';
  setTimeout(()=>button.textContent=label,1800);
 }catch{notify('Не удалось скопировать. Выделите текст и нажмите Ctrl+C.');}
}

function accountScreen(title,body){
 const root=$('#app');
 root.className='start-screen';
 root.innerHTML=`<section class="first-project account-screen"><div class="brand"><img src="./assets/mark.svg" alt=""><b>DreamTeam</b></div>
 <h1>${e(title)}</h1>${body}<p role="status"></p></section>`;
 document.title=title+' — DreamTeam';
 return root.querySelector('[role=status]');
}
function accountForm(register=false,email='',message=''){
 const status=accountScreen(register?'Регистрация':'Вход',`<p class="auth-hint">${register?'Если вас пригласили, используйте почту из приглашения.':'Войдите, чтобы открыть проекты и приглашения.'}</p><form id="cloud-login">
 ${register?'<label>Ваше имя<input name="display" autocomplete="name" maxlength="100" required></label>':''}
 <label>Электронная почта<input type="email" autocapitalize="none" spellcheck="false" name="email" value="${e(email)}" required autocomplete="email"></label>
 <label>Пароль<input type="password" name="password" required autocomplete="${register?'new-password':'current-password'}" ${register?'minlength="6" placeholder="Минимум 6 символов"':''}></label>
 <label class="show-password"><input type="checkbox" data-show-password>Показать пароль</label>
 ${rememberControl}
 <button class="btn primary">${register?'Создать аккаунт':'Войти'}</button></form>
 <button type="button" class="btn" data-toggle-auth>${register?'Уже есть аккаунт? Войти':'Зарегистрироваться'}</button>`);
 status.textContent=message;
 const form=$('#cloud-login'),toggle=$('[data-toggle-auth]');
 form.querySelector('[data-show-password]').onchange=ev=>form.elements.password.type=ev.target.checked?'text':'password';
 toggle.onclick=()=>accountForm(!register,form.elements.email.value);
 form.onsubmit=async ev=>{
  ev.preventDefault();ev.stopPropagation();
  const credentials={email:form.elements.email.value.trim(),password:form.elements.password.value};
  if(register){
   const name=form.elements.display.value.trim();
   if(!name||name==='Я'){status.textContent='Укажите имя, которое увидят коллеги.';return;}
   credentials.options={data:{display_name:name},emailRedirectTo:location.origin+location.pathname};
  }
  toggle.disabled=form.querySelector('button').disabled=true;
  status.textContent=register?'Создаём аккаунт…':'Входим…';
  try{
   const auth=cloudClient(form.elements.remember.checked);
   const {data,error}=await (register?auth.signUp(credentials):auth.signInWithPassword(credentials));
   if(error)throw error;
   if(!data.session){
    accountScreen('Проверьте почту',`<p class="auth-hint">Откройте письмо для <b>${e(credentials.email)}</b> и подтвердите адрес по ссылке. Затем войдите с этой почтой, чтобы увидеть приглашения.</p>
     <button class="btn primary" data-confirmed>Перейти ко входу</button>
     <button class="btn" data-change-email>Исправить адрес</button>`);
    $('[data-confirmed]').onclick=()=>accountForm(false,credentials.email);
    $('[data-change-email]').onclick=()=>accountForm(true,credentials.email);
    return;
   }
   await accountStart();
  }catch(err){status.textContent=cloudMessage(err);}
  finally{toggle.disabled=form.querySelector('button').disabled=false;}
 };
}
async function accountStart(choose=false){
 const status=accountScreen('Открываем проекты…','');
 try{
  const {data,error}=await cloudClient().getSession();
  if(error)throw error;
  if(!data.session)return accountForm();
  if(location.hash.startsWith('#shared/'))return accessSharedPage(data.session.user.id);
  const {id:user,email,user_metadata}=data.session.user;
  const rpc=(action,args)=>cloudRpc(user,action,args);
  const [head,teams]=await Promise.all([rpc('head'),cloudRpc(user,'list',{},true)]);
  let invites=[],inviteError='';
  try{invites=await inviteRpc(user,'inbox');}catch(err){inviteError=cloudMessage(err);}
  const spaces=teams.map(t=>({title:t.title,link:{user,owner:t.owner,profile:t.profile}}));
  const own={user,owner:user,profile:'self'};
  if(head.revision)spaces.unshift({title:'Мои проекты',link:own});
  const note=accountScreen(spaces.length?'Проекты и приглашения':'Мои проекты',`<p class="muted">${e(email)}</p>
   ${!spaces.length&&!invites.length?'<p class="auth-hint">Пока проектов нет. Создайте свой или дождитесь приглашения в команду.</p>':''}
   ${invites.map((v,i)=>`<section class="invite-card"><small>Приглашение в команду</small><h2>${e(v.title)}</h2><p>От ${e(v.from)}</p><p>После принятия команда увидит ваше имя.</p>
   <button class="btn primary" data-accept="${i}">Принять</button> <button class="btn" data-decline="${i}">Отклонить</button></section>`).join('')}
   ${spaces.map((s,i)=>`<button class="btn primary" data-space="${i}">${e(s.title)}</button>`).join('')}
   ${head.revision?'':'<button class="btn primary" data-create-space>Создать первый проект</button>'}
   <button class="btn" data-refresh-spaces>Проверить приглашения</button>
   <p class="muted">${e(inviteError||'Приглашения на вашу подтверждённую почту появятся здесь.')}</p>
   <button class="btn" data-account-out>Выйти</button>`);
  $('[data-refresh-spaces]').onclick=()=>accountStart(true);
  $('[data-account-out]').onclick=()=>accountExit(note);
  const connect=async(link,button,create=false)=>{
   const buttons=$('#app').querySelectorAll('button');
   buttons.forEach(b=>b.disabled=true);
   try{
    if(create){
     const model=seed(),p=model.people[0];
     p.name=(String(user_metadata?.display_name||'').trim()||'Я').slice(0,100);
     p.initials=initials(p.name);
     await cloudUpload(packWorkspace(model),head,rpc,text=>note.textContent=text);
    }
    await syncConnect(link,button);
   }catch(err){note.textContent=cloudMessage(err);}
   finally{buttons.forEach(b=>b.disabled=false);}
  };
  for(const b of document.querySelectorAll('[data-space]'))b.onclick=()=>connect(spaces[b.dataset.space].link,b);
  const create=$('[data-create-space]');
  if(create)create.onclick=()=>connect(own,create,true);
  for(const b of document.querySelectorAll('[data-accept],[data-decline]'))b.onclick=async()=>{
   const accept=b.hasAttribute('data-accept'),ticket=invites[b.dataset.accept??b.dataset.decline].id;
   b.disabled=true;
   try{
    const result=await inviteRpc(user,accept?'accept':'decline',{ticket});
    if(accept)await connect({user,owner:result.owner,profile:result.profile},b);
    else await accountStart(true);
   }catch(err){note.textContent=cloudMessage(err);b.disabled=false;}
  };
  if(!choose&&!invites.length&&spaces.length===1)await connect(spaces[0].link,$('[data-space]'));
 }catch(err){
  const note=accountScreen('Не удалось открыть проекты','<button class="btn primary" data-retry>Повторить</button><button class="btn" data-account-out>Выйти</button>');
  note.textContent=cloudMessage(err);
  $('[data-retry]').onclick=()=>accountStart(choose);
  $('[data-account-out]').onclick=()=>accountExit(note);
 }
}
async function accountExit(note){
 try{
  const {error}=await cloudClient().signOut({scope:'local'});
  if(error)throw error;
  syncSwitch(null);
 }catch(err){note.textContent=cloudMessage(err);}
}
function cloudClient(remember=cloudAuth?cloudPersistent:rememberedLogin()){
 if(!cloudAuth||remember!==cloudPersistent){
  if(remember){
   try{localStorage.setItem('dt-login-test','1');localStorage.removeItem('dt-login-test');}
   catch{throw Error('Браузер не разрешает сохранить вход. Освободите место или снимите галочку «Запомнить меня».');}
  }
  cloudAuth?.stopAutoRefresh();
  cloudPersistent=remember;
  cloudAuth=new DreamTeamAuth.AuthClient({
   url:cloudUrl+'/auth/v1',headers:{apikey:cloudPublicKey},storageKey:cloudAuthKey+(remember?'-saved':''),
   storage:remember?localStorage:sessionStorage,detectSessionInUrl:false,flowType:'pkce',autoRefreshToken:true
  });
 }
 return cloudAuth;
}
async function cloudRpc(owner,action,args={},team=false){
 const {data:{session},error}=await cloudClient().getSession();
 if(error||!session||session.user.id!==owner)throw Error('Сеанс изменился. Войдите заново.');
 const keyRequest=action==='mcp-key';
 const res=await fetch(cloudUrl+'/rest/v1/rpc/'+(team==='drafts'?'dt_drafts':action==='roster'?'dt_team_roster':keyRequest?'dt_mcp_key':team==='invites'?'dt_invites':team?'dt_team':'dt_workspace'),{
  method:'POST',headers:{apikey:cloudPublicKey,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},
  body:JSON.stringify(keyRequest||action==='roster'?args:{action,...args}),signal:AbortSignal.timeout(60000)
 });
 if(!res.ok){
  const detail=await res.json().catch(()=>({}));
  if(team==='drafts'){
   if(detail.code==='PGRST202'||res.status===404)throw Error('Для синхронизации черновиков выполните supabase/drafts.sql.');
   if(detail.message==='DT_DRAFT_SIZE')throw Error('Черновик больше 2 МиБ. Сократите его для синхронизации.');
  }
  if(team==='invites'){
   if(detail.code==='PGRST202'||res.status===404)throw Error('Для приглашений выполните supabase/invites.sql.');
   if(detail.code==='23505')throw Error('Этот адрес или профиль уже связан с командой или приглашением.');
   if(detail.message==='DT_INVALID')throw Error('Проверьте почту и профиль. Нельзя приглашать себя или действующего участника.');
   if(detail.message==='DT_DENIED')throw Error('Приглашение недоступно. Обновите список.');
  }
  if(keyRequest&&(detail.code==='PGRST202'||res.status===404))throw Error('Для подключения Codex выполните supabase/mcp.sql в SQL Editor.');
  if(team&&detail.message==='DT_OWNER')throw Error('Сначала передайте проекты этого владельца другому участнику.');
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
 const data=pako.gzip(bytes);
 let binary='';
 for(let i=0;i<data.length;i+=8192)binary+=String.fromCharCode(...data.subarray(i,i+8192));
 return btoa(binary);
}
// Keep collection boundaries stable when a single collection changes.
function* cloudFixedParts(bytes){
 for(let i=0;i<bytes.length;i+=393216)yield bytes.subarray(i,i+393216);
}
async function cloudParts(payload,fixed=false){
 const model=unpackWorkspace(payload),parts=[],chunks=new Map(),encoder=new TextEncoder();
 let size=0;
 for(const [key,value] of Object.entries(model)){
  const bytes=encoder.encode((parts.length?',':'{')+JSON.stringify(key)+':'+JSON.stringify(value));
  size+=bytes.length;
  if(size>256*1024*1024)throw Error('Размер пространства превышает 256 МиБ.');
  for(const piece of fixed?cloudFixedParts(bytes):syncParts.storage(bytes,key)){
   const encoded=await cloudEncode(piece),hash=await cloudHash(encoded);
   parts.push(hash);chunks.set(hash,encoded);
  }
 }
 const end=await cloudEncode(encoder.encode('}')),hash=await cloudHash(end);
 parts.push(hash);chunks.set(hash,end);
 if(parts.length>4096&&!fixed)return cloudParts(payload,true);
 return {parts,chunks,size};
}
async function cloudUpload(payload,head,rpc,progress){
 const {parts,chunks}=await cloudParts(payload);
 for(const key of head.parts)chunks.delete(key);
 if(JSON.stringify(parts)===JSON.stringify(head.parts))return false;
 let batch=[],size=0,sent=0;
 async function flush(){
  progress(`Отправка · ${sent+1} из ${chunks.size}`);
  await rpc('put',{expected:head.revision,chunks:Object.fromEntries(batch)});
  sent+=batch.length;batch=[];size=0;
 }
 for(const entry of chunks){
  if(batch.length&&(size+entry[1].length>1200000||batch.length>=32))await flush();
  batch.push(entry);size+=entry[1].length;
 }
 if(batch.length)await flush();
 await rpc('publish',{expected:head.revision,keys:parts});return true;
}
// A remote writer can use a different gzip implementation. Retain the
// exact verified bytes for subsequent polls of this workspace only.
const cloudReceived=new Map();
let cloudReceivedSize=0;
function rememberReceived(key,value){
 if(cloudReceived.has(key))return;
 cloudReceived.set(key,value);cloudReceivedSize+=value.length;
 while(cloudReceivedSize>8*1024*1024){
  const first=cloudReceived.keys().next().value;
  cloudReceivedSize-=cloudReceived.get(first).length;cloudReceived.delete(first);
 }
}
async function cloudRead(head,rpc,progress,cache){
 const decoder=new TextDecoder('utf-8',{fatal:true});
 let raw='',size=0;
 const incremental=!!cache;
 cache??=new Map();
 if(incremental)for(const key of head.parts){
  if(!cache.has(key)&&cloudReceived.has(key))cache.set(key,cloudReceived.get(key));
 }
 const missing=[...new Set(head.parts.filter(k=>!cache.has(k)))];
 for(let i=0;i<missing.length;i+=6){
  progress(`Получение · ${i+1} из ${missing.length}`);
  const keys=missing.slice(i,i+6),received=await rpc('read',{keys});
  for(const key of keys)cache.set(key,received[key]);
 }
 for(const key of head.parts){
   const chunk=cache.get(key);
   if(!chunk||await cloudHash(chunk)!==key)throw Error('Облачная копия изменилась или повреждена. Повторите загрузку.');
   if(incremental)rememberReceived(key,chunk);
   const bytes=Uint8Array.from(atob(chunk),c=>c.charCodeAt(0));
   const gzip=new pako.Inflate({windowBits:31,chunkSize:65536});
   let length=0;
   gzip.onData=data=>{
    length+=data.length;size+=data.length;
    if(length>393216||size>256*1024*1024)throw Error('Облачная копия превышает лимит загрузки.');
    raw+=decoder.decode(data,{stream:true});
   };
   if(!gzip.push(bytes,true)||gzip.err||!gzip.ended)throw Error('Не удалось распаковать часть проекта. Повторите загрузку.');
 }
 const model=JSON.parse(raw+decoder.decode());
 if(!validModel(model))throw Error('Некорректная копия. Локальные данные сохранены.');
 return model;
}
function cloudMessage(err){
 const known={user_already_exists:'Этот адрес уже зарегистрирован. Войдите в аккаунт.',email_address_invalid:'Проверьте адрес почты.',over_request_rate_limit:'Слишком много попыток. Попробуйте позже.',invalid_credentials:'Проверьте почту и пароль.',email_not_confirmed:'Сначала подтвердите адрес почты.',over_email_send_rate_limit:'Лимит писем. Повторите позже.',weak_password:'Используйте более сложный пароль.'};
 return known[err.code]||(err.name==='TypeError'&&/fetch|load failed/i.test(err.message)?'Нет связи с сервером. Проверьте подключение и повторите попытку.':err.message)||'Нет подключения к облаку.';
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
  ${rememberControl}
  <div class="detail-tools"><button class="btn primary">Войти</button><button class="btn" value="signup">Зарегистрироваться</button></div><p role="status">${e(message)}</p></form>`);
  const form=$('#cloud-login');
  form.onsubmit=async ev=>{
   ev.preventDefault();ev.stopPropagation();if(cloudBusy)return;
   const signup=ev.submitter?.value==='signup',credentials={email:form.elements.email.value.trim(),password:form.elements.password.value};
   cloudBusy=true;
   try{
    const auth=cloudClient(form.elements.remember.checked);
    const {data,error}=await (signup?auth.signUp(credentials):auth.signInWithPassword(credentials));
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

