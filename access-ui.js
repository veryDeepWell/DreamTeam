'use strict';
let accessMine=[],accessIncremental=false;
async function accessCall(link,action,args={}){
 const {data:{session}}=await cloudClient().getSession();
 if(!session||session.user.id!==link.user)throw Error('Повторите вход.');
 const response=await fetch(cloudUrl+'/functions/v1/dreamteam-access',{
  method:'POST',headers:{apikey:cloudPublicKey,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},
  body:JSON.stringify({space:link.owner,version:link.access||0,action,...args}),redirect:'error',signal:AbortSignal.timeout(90000)
 });
 if(!response.ok){
  const detail=await response.json().catch(()=>({}));
  if(response.status===404)throw Error('Опубликуйте функцию dreamteam-access и выполните access.sql.');
  if(response.status===409)throw Error('Состояние изменилось на другом устройстве. Откройте настройки заново.');
  if(detail.code==='DT_SIZE')throw Error('Превышен лимит 40 МиБ для пространства с ролями.');
  throw Error('Операция недоступна. Проверьте права и установку access.sql.');
 }
 return response.json();
}
async function accessWrite(link,revision,remote,model){
 if(!accessIncremental)return accessCall(link,'write',{revision,model});
 const current=await syncParts.index(model,cloudHash);
 const base=await syncParts.index(remote,cloudHash);
 const patch=syncParts.diff(current,[...base.chunks.keys()]);
 const send=()=>accessCall(link,'write',{revision,transfer:1,patch});
 let result=await send();
 if(result?.missing){
  const missing=new Set(result.missing);
  patch.parts=[...current.chunks].filter(([key])=>missing.has(key)||!base.chunks.has(key));
  result=await send();
 }
 if(result!==revision+1)throw Error('Не удалось подтвердить новую редакцию. Повторите синхронизацию.');
 return result;
}
async function accessRead(link,head,prior){
 const base=prior&&accessIncremental?await syncParts.index(prior,cloudHash):null;
 const known=base&&[...base.chunks.keys()];
 const result=await accessCall(link,'view',{revision:head.revision,...(base?{transfer:1,known}:{})});
 let model=result.model;
 if(base&&result.transfer===1){
  try{model=await syncParts.apply(base,syncParts.expand(result.patch,known),cloudHash);}
  catch(err){
   if(!['DT_BASE_MISS','DT_INVALID'].includes(err.message))throw err;
   // Refetch the same authorized revision, never replace local edits on failure.
   ({model}=await accessCall(link,'view',{revision:head.revision}));
  }
 }
 if(!validModel(model))throw Error('Не удалось открыть доступные проекты. Проверьте связи между проектами.');
 return model;
}
function accessScopes(p){
 const out=[['project','Весь проект'],...(p.tags||[]).map(t=>['tag:'+t.id,'Защищённый тег · '+t.name])];
 for(const f of db.folders.filter(f=>f.project===p.id)){
  out.push(['folder:'+f.id,'Папка · '+f.title]);
  for(const [type,label] of Object.entries({task:'Канбан',document:'Документы',canvas:'Доска',event:'Календарь',message:'Чат',file:'Файлы'}))
   out.push(['tool:'+f.id+':'+type,f.title+' / '+label]);
 }
 const folders=new Set(db.folders.filter(f=>f.project===p.id).map(f=>f.id));
 for(const [key,label] of Object.entries({documents:'Документ',tasks:'Задача',files:'Файл',events:'Событие'})){
  for(const d of db[key])if(folders.has(d.folder))out.push(['item:'+d.id,label+' · '+d.title]);
 }
 return out;
}
function accessPath(scope){
 const [kind,id,type]=scope.split(':');
 if(kind==='tag')return [scope];
 if(kind==='block')return [...accessPath('item:'+id),scope];
 if(kind==='item')for(const [key,type] of Object.entries(DTAccess.types)){
  const item=db[key].find(x=>x.id===id);
  if(item)return DTAccess.scope(db,item.folder,type,id);
 }
 return kind==='project'?[]:DTAccess.scope(db,id,type);
}
function accessReason(p,id,key,path){
 const member=p.people.find(m=>m.id===id);
 if(p.ownerId===id)return 'Владелец проекта';
 if(DTAccess.admin(p,id))return 'Администратор проекта обходит исключения';
 const roles=p.roles.filter(r=>r.id==='everyone'||member?.roles.includes(r.id));
 const denied=p.tags?.filter(t=>path.some(s=>s.startsWith('item:')&&t.items.includes(s.slice(5)))&&!DTAccess.can(p,id,'tag.access',['tag:'+t.id]));
 if(denied?.length)return 'Нет допуска к тегам: '+denied.map(t=>t.name).join(', ');
 const boundary=path.findLastIndex(s=>p.closed?.includes(s));
 const explain=(s,name)=>{
  for(const scope of boundary<0?[...path].reverse().concat('project'):path.slice(boundary).reverse()){
   const state=s?.rules?.find(r=>r.scope===scope)?.values[key];
   if(state)return name+' · '+({project:'проект',folder:'папка',item:'объект',tool:'инструмент'})[scope.split(':')[0]]+' · '+(state===1?'разрешить':'запретить');
  }
 };
 const base=roles.filter(r=>r.allow.includes(key)).map(r=>r.name);
 return [boundary>=0?'Наследование отключено':'База: '+(base.join(', ')||'не выдано'),...roles.map(r=>explain(r,r.name)),explain(member,'Личное правило')].filter(Boolean).join(' → ');
}
function accessPreview(before,after,accounts,activating){
 const lines=[];
 for(const project of db.projects){
  const prev=before.find(p=>p.id===project.id),next=after.find(p=>p.id===project.id);
  if(!activating&&DTAccess.equal(prev,next))continue;
  const changed=[];
  for(const [id,pid] of Object.entries(accounts)){
   const a=activating||DTAccess.can(prev,id,'project.read'),b=DTAccess.can(next,id,'project.read');
   const admin=DTAccess.admin(next,id),was=DTAccess.admin(prev,id);
   if(a!==b||admin!==was)changed.push(person(pid).name+' — '+(!b?'потеряет доступ':admin?'администратор':was?'снят администратор':'получит доступ'));
  }
  const affected=(next?.roles||[]).filter(r=>!DTAccess.equal(r,prev?.roles.find(old=>old.id===r.id))).map(r=>r.name);
  const removed=(prev?.roles||[]).filter(r=>!next?.roles.some(n=>n.id===r.id)).map(r=>r.name);
  const people=(next?.people||[]).filter(m=>!DTAccess.equal(m,prev?.people.find(old=>old.id===m.id))).map(m=>person(accounts[m.id]).name);
  const safeguards=!DTAccess.equal(prev?.tags,next?.tags)||!DTAccess.equal(prev?.closed,next?.closed);
  lines.push([project.title,safeguards?'Изменены защищённые теги или наследование':'',affected.length?'Роли: '+affected.join(', '):'',removed.length?'Удаление: '+removed.join(', '):'',people.length?'Назначения и исключения: '+people.join(', '):'',...changed].filter(Boolean).join('\n'));
 }
 return lines.join('\n\n');
}
async function accessEditor(slot){
 const {owner,user}=syncLink;
 slot.textContent='Загружаем права…';
 if(!db.projects.length){slot.textContent='Нет доступных проектов. Обратитесь к владельцу пространства.';return;}
 const options=(list,current)=>list.map(([id,text])=>option(id,text,current)).join('');
 let pid=project?.id||db.projects[0].id,subject='r:everyone',scope='project',context;
 try{
  context=user===owner||accessMine.some(p=>DTAccess.can(p,user,'project.manage_roles'))?await accessCall(syncLink,'settings'):{version:syncLink.access,policy:[]};
  if(syncLink.access&&!context.offers)context.offers=await accessCall(syncLink,'offers');
 }catch(err){slot.textContent=err.message;return;}
 if(!slot.isConnected)return;
 if(user!==owner&&!context.version){slot.textContent='Владелец ещё не включил роли. У вас доступ редактора всего пространства.';return;}
 const policy=context.policy||[];
 let original=structuredClone(policy);
 let dirty=false,simulation=[];
 function draw(){
  let p=policy.find(p=>p.id===pid);
  const mine=!p&&(user!==owner||context.guarded),delegated=!mine&&user!==(p?.ownerId||owner);
  if(mine)p=accessMine.find(p=>p.id===pid);
  if(!p){p=DTAccess.defaults(pid);p.ownerId=owner;p.createdBy=owner;policy.push(p);}
  const ceiling=delegated?DTAccess.rank(p,user):p.roles.length;
  const accounts=Object.entries(context.accounts||{}).filter(([a])=>a!==(p.ownerId||owner)&&DTAccess.rank(p,a)<ceiling);
  const preview=subject==='preview';
  const role=subject.startsWith('r:'),id=preview?'preview':subject.slice(2);
  let target=role?p.roles.find(r=>r.id===id):p.people.find(m=>m.id===id);
  if(!target&&!role){target={id,roles:[]};}
  const base=role&&id==='everyone',index=p.roles.indexOf(target);
  const scopes=accessScopes(p),path=accessPath(scope);
  const doc=['item','block'].includes(scope.split(':')[0])&&db.documents.find(d=>d.id===scope.split(':')[1]);
  if(doc)doc.blocks.forEach((b,i)=>scopes.push(['block:'+doc.id+':'+b.id,'Блок '+(i+1)+' · '+b.text.slice(0,55)]));
  const actions=Object.entries(DTAccess.rights).filter(([key])=>{
   if(scope.startsWith('block:'))return ['document.read','document.edit'].includes(key);
   if(scope.startsWith('tag:'))return key==='tag.access';
   if(key==='tag.access')return false;
   if(scope==='project')return true;
   if(key.startsWith('project.')||DTAccess.projectTools.includes(key.split('.')[0]))return false;
   if(scope.startsWith('folder:'))return true;
   const prefix=scope.startsWith('item:')?path.at(-2).split(':')[2]:scope.split(':')[2];
   return key.startsWith(prefix+'.')||key.startsWith('item.');
  });
  if(preview)target={id,roles:simulation};
  const evaluated=preview?{...p,people:[target]}:p;
  const granted=key=>DTAccess.can(evaluated,mine?user:id,key,path);
  const admin=!role&&p.roles.some(r=>r.admin&&target.roles.includes(r.id));
  const effect=key=>{
   const read=key.split('.')[0]+'.read';
   if(!granted('project.read')||!granted(key))return false;
   if(path.some((s,i)=>s.startsWith('folder:')&&!DTAccess.can(evaluated,mine?user:id,'folder.read',path.slice(0,i+1))))return false;
   return !DTAccess.rights[read]||granted(read);
  };
  const values=target.rules?.find(r=>r.scope===scope)?.values||{};
  const row=([key,label])=>`<div class="rights-row"><span>${e(label)}${role&&!mine?'':`<details><summary class="${effect(key)?'allowed':''}">${effect(key)?'Разрешено':'Запрещено'}</summary><small>${e(accessReason(evaluated,mine?user:id,key,path))}${!effect(key)&&granted(key)?' · Нет доступа к проекту, родительской папке или чтению цели.':''}</small></details>`}</span>
   ${role&&!mine&&scope==='project'?`<label class="check"><input aria-label="Базовое разрешение · ${e(label)}" data-base="${key}" type="checkbox" ${target.allow.includes(key)?'checked':''}>База</label>`:''}
   ${mine?'':`<select aria-label="${e(label)}" data-rule="${key}" data-state="${values[key]||0}">${options([['0','Наследовать'],['1','Разрешить'],['-1','Запретить']],String(values[key]||0))}</select>`}</div>`;
  slot.innerHTML=`${scope==='project'?'<p class="muted">«Только через предложения» отправляет разрешённые правки на проверку. Выдайте также права на нужные действия. Ответственному нужны права на рассмотрение и саму правку. Владелец и администраторы вносят изменения напрямую.</p>':''}<div class="rights-head"><h3>${mine?'Мои права':'Права проекта'}</h3>
   ${mine?'':`<button class="btn primary" data-save-policy>${context.version?'Сохранить':'Включить роли'}</button>`}</div>
   <p role="status"></p>
   <label>Проект<select data-policy-project>${options(db.projects.map(p=>[p.id,p.title]),pid)}</select></label>
   ${mine?'':`<p class="muted">Владелец · ${e(person(context.accounts[p.ownerId||owner]||'self').name)} · полный доступ. ${delegated?'Доступны только младшие роли и участники.':'Администратор управляет только младшими ролями.'}</p>
   ${context.version?'':'<p class="rights-warning">Включение действует на всё пространство. По умолчанию проекты закрыты. Сначала назначьте роли по каждому проекту. Для подключения Codex участникам нужно отдельное разрешение.</p>'}
   <div class="account-line"><select aria-label="Роль или участник" data-subject>
    <optgroup label="Роли · от старшей к младшей">${options(p.roles.slice(0,ceiling).reverse().map(r=>['r:'+r.id,r.name]),subject)}</optgroup>
    ${option('preview','Просмотр от лица нескольких ролей',subject)}
    <optgroup label="Участники">${options(accounts.map(([a,pid])=>['u:'+a,person(pid).name]),subject)}</optgroup></select>
    <button class="btn" data-add-role>+ Роль</button></div>
   ${role&&!base?`<div class="account-line"><input aria-label="Название роли" maxlength="80" data-role-name value="${e(target.name)}">
    <button class="btn" data-rank="1" title="Повысить" ${index===ceiling-1?'disabled':''}>↑</button>
    <button class="btn" data-rank="-1" title="Понизить" ${index<=1?'disabled':''}>↓</button>
    <button class="btn" data-drop-role>Удалить</button></div>
    <input aria-label="Описание роли" placeholder="Описание роли" maxlength="300" data-role-description value="${e(target.description)}">
    <label class="check"><input data-admin type="checkbox" ${target.admin?'checked':''}>Администратор проекта · обходит исключения</label>`:''}
   ${!role?`<div class="rights-tags">${p.roles.slice(1,ceiling).map(r=>`<label class="check"><input type="checkbox" data-assign="${e(r.id)}" ${target.roles.includes(r.id)?'checked':''}>${e(r.name)}</label>`).join('')}</div>
    ${admin?'<p>Администратор обходит персональные запреты.</p>':''}`:''}`}
   <div data-handoff></div><div data-protection></div><div data-access-audit></div>
   <label>Область<select data-scope>${options(scopes,scope)}</select></label>
   ${scope.startsWith('item:')&&db.documents.some(d=>d.id===scope.slice(5))?'<button type="button" class="btn" data-shared-link>Копировать ссылку для участника</button><small>Ссылка требует входа. Для отдельного просмотра разрешите чтение этого документа.</small>':''}
   <input type="search" data-find-rule aria-label="Поиск разрешения" placeholder="Найти действие" value="">
   ${role&&!mine&&scope==='project'?'<p class="muted">База объединяется со всеми ролями. Исключения применяются после базы, персональные — последними.</p>':''}
   <div class="rights-rows">${actions.map(row).join('')}</div>`;
  const get=s=>slot.querySelector(s),status=get('[role=status]');
  if(get('[data-shared-link]'))get('[data-shared-link]').onclick=ev=>{
   const url=new URL(location.href);url.search='';url.hash='shared/'+owner+'/'+scope.slice(5);
   copyAccountValue(url.href,ev.currentTarget);
  };
  get('[data-find-rule]').oninput=ev=>{
   const q=ev.target.value.trim().toLowerCase();
   for(const row of slot.querySelectorAll('.rights-row'))row.hidden=!row.firstElementChild.firstChild.textContent.toLowerCase().includes(q);
  };
  if(dirty)status.textContent='Есть несохранённые изменения';
  get('[data-policy-project]').onchange=ev=>{pid=ev.target.value;scope='project';subject='r:everyone';draw();};
  get('[data-scope]').onchange=ev=>{scope=ev.target.value;draw();};
  if(!preview)accessHandoff(get('[data-handoff]'),p,context,()=>dirty);
  if(mine)return;
  if(preview){
   get('[data-subject]').onchange=ev=>{subject=ev.target.value;draw();};
   for(const b of slot.querySelectorAll('[data-assign]'))b.onchange=()=>{
    simulation=Array.from(slot.querySelectorAll('[data-assign]:checked'),x=>x.dataset.assign);draw();
   };
   for(const b of slot.querySelectorAll('[data-save-policy],[data-add-role],[data-rule]'))b.disabled=true;
   status.textContent='Предпросмотр. Никакие роли не назначаются.';
   return;
  }
  if(!delegated&&context.version){
   const log=get('[data-access-audit]');
   log.innerHTML='<details><summary>Журнал прав проекта</summary><div>Загрузка…</div></details>';
   log.firstElementChild.ontoggle=async ev=>{
    if(!ev.currentTarget.open)return;
    const body=log.querySelector('div');
    try{
     const entries=await accessCall(syncLink,'audit',{version:context.version,project:pid});
     body.innerHTML=entries.map(r=>`<details><summary>№ ${r.version} · ${e(new Date(r.at).toLocaleString('ru-RU'))} · ${e(context.accounts[r.actor]?person(context.accounts[r.actor]).name:'Бывший участник')}</summary><pre>${e(JSON.stringify({до:r.before,после:r.after},null,2))}</pre></details>`).join('')||'Записей пока нет.';
    }catch(err){body.textContent=err.message;}
   };
  }
  if(!delegated)accessProtection(get('[data-protection]'),p,scope,update);
  if(delegated&&!DTAccess.admin(p,user))for(const el of slot.querySelectorAll('[data-admin],[data-rule]'))el.disabled=true;
  if(delegated&&base)for(const el of slot.querySelectorAll('[data-rule],[data-base]'))el.disabled=true;
  get('[data-subject]').onchange=ev=>{subject=ev.target.value;draw();};
  function update(){
   if(!role&&!p.people.includes(target))p.people.push(target);
   dirty=true;
   const scroll=dlg.scrollTop,offset=get('.rights-rows').scrollTop,q=get('[data-find-rule]').value;
   draw();dlg.scrollTop=scroll;
   get('[data-find-rule]').value=q;get('[data-find-rule]').dispatchEvent(new Event('input'));
   get('.rights-rows').scrollTop=offset;
  }
  get('[data-add-role]').onclick=()=>{
   const r={id:uid(),name:'Новая роль',description:'',admin:false,allow:[]};
   p.roles.splice(ceiling,0,r);subject='r:'+r.id;scope='project';update();get('[data-role-name]').select();
  };
  if(role&&!base){
   for(const field of ['name','description'])get('[data-role-'+field+']').oninput=ev=>{
    target[field]=ev.target.value;dirty=true;status.textContent='Есть несохранённые изменения';
    if(field==='name')get('[data-subject]').selectedOptions[0].textContent=target.name;
   };
   get('[data-admin]').onchange=ev=>{target.admin=ev.target.checked;update();};
   for(const b of slot.querySelectorAll('[data-rank]'))b.onclick=()=>{
    p.roles.splice(index,1);p.roles.splice(index+Number(b.dataset.rank),0,target);update();
   };
   get('[data-drop-role]').onclick=()=>{
    if(!confirm('Снять роль со всех участников и удалить её?'))return;
    p.roles.splice(index,1);for(const m of p.people)m.roles=m.roles.filter(x=>x!==id);
    subject='r:everyone';update();
   };
  }
  for(const b of slot.querySelectorAll('[data-assign],[data-base]'))b.onchange=()=>{
   const list=role?target.allow:target.roles,k=b.dataset.assign||b.dataset.base;
   if(b.checked)list.push(k);else list.splice(list.indexOf(k),1);
   update();
  };
  for(const b of slot.querySelectorAll('[data-rule]'))b.onchange=()=>{
   if(b.value==='0')delete values[b.dataset.rule];else values[b.dataset.rule]=Number(b.value);
   target.rules=(target.rules||[]).filter(r=>r.scope!==scope);
   if(Object.keys(values).length)target.rules.push({scope,values});
   update();
  };
  get('[data-save-policy]').onclick=async ev=>{
   const button=ev.currentTarget;
   try{
    if(user===owner&&!context.guarded)for(const project of db.projects)if(!policy.some(p=>p.id===project.id))policy.push({...DTAccess.defaults(project.id),ownerId:owner,createdBy:owner});
    DTAccess.validate(policy);
    const preview=accessPreview(original,policy,context.accounts,!context.version);
    if(!confirm(preview+'\n\nПрименить права? Несинхронизированные правки участников останутся в прежнем кеше.'))return;
    button.disabled=true;
    const version=await accessCall(syncLink,'save',{version:context.version,policy});
    context.version=version;dirty=false;original=structuredClone(policy);
    notify('Права сохранены · версия '+version);draw();
   }catch(err){status.textContent=err.message;button.disabled=false;}
  };
 }
 draw();
}
function accessHandoff(slot,p,context,dirty){
 const {user,owner}=syncLink;
 const offer=context.offers?.find(x=>x.project===p.id);
 const own=(p.ownerId||owner)===user;
 if(!offer&&!own)return;
 const candidates=Object.entries(context.accounts||{}).filter(([id])=>id!==user&&DTAccess.can(p,id,'project.read'));
 const label=offer?(own?'Отменить передачу':'Принять владение'):'Предложить передачу';
 slot.innerHTML=`<details class="acl-handoff"><summary>Владение проектом${offer?' · ожидает ответа':''}</summary>
 <p>Передача меняет владельца только после принятия. После передачи действуют обычные роли прежнего владельца. Предложение действует сутки, до следующего изменения прав.</p>
 ${!offer&&!candidates.length?'<p>Сначала сохраните роли и дайте будущему владельцу доступ к проекту.</p>':
 `<form data-transfer-owner>${offer?`<p>${own?'Ожидает принятия':'Вам предложено владение проектом'}</p>`:`<label>Новый владелец<select name="recipient">${candidates.map(([id,profile])=>option(id,person(profile).name,'')).join('')}</select></label>`}
 ${own&&offer?'':'<label>Подтвердите пароль аккаунта<input type="password" name="password" required autocomplete="current-password"></label>'}
 <button class="btn">${label}</button>${offer&&!own?'<button type="button" class="btn" data-reject>Отклонить</button>':''}<span role="status"></span></form>`}
 </details>`;
 const form=slot.querySelector('form');if(!form)return;
 const execute=async action=>{
  const status=form.querySelector('[role=status]');
  if(dirty()||!context.version){status.textContent='Сначала сохраните настройки прав.';return;}
  if(!confirm(action==='cancel'?'Отменить предложение?':label+'?'))return;
  const buttons=form.querySelectorAll('button');buttons.forEach(b=>b.disabled=true);
  try{
   if(action!=='cancel'){
    const {error,data}=await cloudClient().signInWithPassword({email:cloudEmail,password:form.elements.password.value});
    form.elements.password.value='';
    if(error)throw error;
    if(data.user.id!==user)throw Error('Аккаунт изменился.');
   }
   await accessCall(syncLink,action,{version:context.version,project:p.id,ticket:offer?.ticket,recipient:form.elements.recipient?.value});
   if(action==='accept')syncSwitch(null);
   else {notify(action==='cancel'?'Предложение отменено':'Предложение создано');syncPanel('access');}
  }catch(err){status.textContent=cloudMessage(err);}
  finally{buttons.forEach(b=>b.disabled=false);}
 };
 form.onsubmit=ev=>{ev.preventDefault();ev.stopPropagation();execute(!offer?'offer':own?'cancel':'accept');};
 const reject=form.querySelector('[data-reject]');if(reject)reject.onclick=()=>execute('cancel');
}
function accessProtection(slot,p,scope,update){
 const item=scope.startsWith('item:')?scope.slice(5):null;
 const closed=p.closed?.includes(scope);
 slot.innerHTML=`<details><summary>Защищённые теги и наследование</summary>
 <p class="muted">Теги прав хранятся отдельно от обычных меток. Требуется допуск по каждому тегу. Назначайте теги в области конкретного объекта.</p>
 ${(p.tags||[]).map(t=>`<div class="account-line"><label class="check">${item?`<input type="checkbox" data-tag-item="${e(t.id)}" ${t.items.includes(item)?'checked':''}>`:''}${e(t.name)} · ${t.items.length}</label>
 <button class="btn" data-delete-tag="${e(t.id)}">Удалить тег</button></div>`).join('')}
 <div class="account-line"><input maxlength="100" placeholder="Название защищённого тега"><button class="btn" data-tag-new>Создать тег</button></div>
 ${item||scope.startsWith('folder:')?`<button class="btn" data-close-scope>${closed?'Вернуть наследование':'Закрыть область'}</button>`:''}</details>`;
 const redraw=()=>{update();const panel=document.querySelector('[data-protection] details');if(panel)panel.open=true;};
 slot.querySelector('[data-tag-new]').onclick=()=>{
  const name=slot.querySelector('input[maxlength]').value.trim();
  if(!name||p.tags?.some(t=>t.name===name))return notify('Укажите уникальное название.');
  (p.tags??=[]).push({id:uid(),name,items:[]});redraw();
 };
 for(const b of slot.querySelectorAll('[data-tag-item]'))b.onchange=()=>{
  const t=p.tags.find(t=>t.id===b.dataset.tagItem);
  t.items=b.checked?[...t.items,item]:t.items.filter(id=>id!==item);redraw();
 };
 for(const b of slot.querySelectorAll('[data-delete-tag]'))b.onclick=()=>{
  if(!confirm('Снять этот тег со всех целей и удалить его защиту?'))return;
  p.tags=p.tags.filter(t=>t.id!==b.dataset.deleteTag);redraw();
 };
 const toggle=slot.querySelector('[data-close-scope]');
 if(toggle)toggle.onclick=()=>{
  if(!confirm(closed?'Вернуть родительские разрешения?':'Отключить наследование и сбросить исключения этой области? Владелец и администраторы сохранят доступ.'))return;
  if(closed)p.closed=p.closed.filter(x=>x!==scope);
  else{
   (p.closed??=[]).push(scope);
   for(const s of [...p.roles,...p.people])if(s.rules)s.rules=s.rules.filter(r=>r.scope!==scope);
  }
  redraw();
 };
}
async function accessGuest(){
 modal('guest','Общие документы','<p role="status">Загрузка…</p>');
 const body=dlg.querySelector('.dialog-body');
 try{
  const documents=await accessCall(syncLink,'guest',{revision:syncRemote});
  body.innerHTML=documents.map(d=>`<details><summary>${e(d.title)}</summary>${d.blocks.map(b=>`<p style="white-space:pre-wrap">${e(b.text)}</p>`).join('')}</details>`).join('')||'<p>Нет отдельных документов вне доступных папок.</p>';
 }catch(error){body.textContent=error.message;}
}
async function accessSharedPage(user){
 const [,owner,id]=location.hash.split('/');
 const root=$('#app');root.className='start-screen';
 root.innerHTML='<section class="first-project" data-shared-page><button class="btn" data-leave-shared>К пространствам</button><div role="status">Проверяем доступ…</div></section>';
 root.querySelector('[data-leave-shared]').onclick=()=>{location.hash='';};
 const body=root.querySelector('[role=status]');
 try{
  const doc=await accessCall({owner,user},'shared',{id});
  document.title=doc.title+' — DreamTeam';
  body.innerHTML=`<h1>${e(doc.title)}</h1>${doc.blocks.map(b=>`<p>${b.kind==='check'?(b.checked?'☑ ':'☐ '):''}${e(b.text)}</p>`).join('')}`;
 }catch{body.textContent='Документ недоступен. Проверьте аккаунт и обратитесь к владельцу.';}
}
function accessExport(pid){
 if(typeof syncLink==='undefined'||!syncLink?.access)return true;
 const allowed=p=>DTAccess.can(p,syncLink.user,'project.export');
 const ok=pid?allowed(accessMine.find(p=>p.id===pid)):accessMine.length>0&&accessMine.every(allowed);
 if(!ok)notify('Владелец не разрешил экспорт.');
 return ok;
}
