'use strict';
let accessMine=[];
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
async function accessRead(link,head){
 const {model}=await accessCall(link,'view',{revision:head.revision});
 if(!validModel(model))throw Error('Не удалось открыть доступные проекты. Проверьте связи между проектами.');
 return model;
}
function accessScopes(p){
 const out=[['project','Весь проект']];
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
 if(kind==='item')for(const [key,type] of Object.entries(DTAccess.types)){
  const item=db[key].find(x=>x.id===id);
  if(item)return DTAccess.scope(db,item.folder,type,id);
 }
 return kind==='project'?[]:DTAccess.scope(db,id,type);
}
function accessReason(p,id,key,path){
 const member=p.people.find(m=>m.id===id);
 if(DTAccess.admin(p,id))return 'Администратор проекта обходит исключения';
 const roles=p.roles.filter(r=>r.id==='everyone'||member?.roles.includes(r.id));
 const explain=(s,name)=>{
  for(const scope of [...path].reverse().concat('project')){
   const state=s?.rules?.find(r=>r.scope===scope)?.values[key];
   if(state)return name+' · '+({project:'проект',folder:'папка',item:'объект',tool:'инструмент'})[scope.split(':')[0]]+' · '+(state===1?'разрешить':'запретить');
  }
 };
 const base=roles.filter(r=>r.allow.includes(key)).map(r=>r.name);
 return ['База: '+(base.join(', ')||'не выдано'),...roles.map(r=>explain(r,r.name)),explain(member,'Личное правило')].filter(Boolean).join(' → ');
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
  lines.push([project.title,affected.length?'Роли: '+affected.join(', '):'',removed.length?'Удаление: '+removed.join(', '):'',people.length?'Назначения и исключения: '+people.join(', '):'',...changed].filter(Boolean).join('\n'));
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
  context=user===owner||accessMine.some(p=>DTAccess.admin(p,user))?await accessCall(syncLink,'settings'):{version:syncLink.access,policy:[]};
 }catch(err){slot.textContent=err.message;return;}
 if(!slot.isConnected)return;
 if(user!==owner&&!context.version){slot.textContent='Владелец ещё не включил роли. У вас доступ редактора всего пространства.';return;}
 const policy=context.policy||[];
 let original=structuredClone(policy);
 let dirty=false;
 function draw(){
  let p=policy.find(p=>p.id===pid);
  const mine=user!==owner&&!p,delegated=user!==owner&&!mine;
  if(mine)p=accessMine.find(p=>p.id===pid);
  if(!p){p=DTAccess.defaults(pid);policy.push(p);}
  const ceiling=delegated?DTAccess.rank(p,user):p.roles.length;
  const accounts=Object.entries(context.accounts||{}).filter(([a])=>DTAccess.rank(p,a)<ceiling);
  const role=subject.startsWith('r:'),id=subject.slice(2);
  let target=role?p.roles.find(r=>r.id===id):p.people.find(m=>m.id===id);
  if(!target&&!role){target={id,roles:[]};}
  const base=role&&id==='everyone',index=p.roles.indexOf(target);
  const scopes=accessScopes(p),path=accessPath(scope);
  const actions=Object.entries(DTAccess.rights).filter(([key])=>{
   if(scope==='project')return true;
   if(key.startsWith('project.')||DTAccess.projectTools.includes(key.split('.')[0]))return false;
   if(scope.startsWith('folder:'))return true;
   const prefix=scope.startsWith('item:')?path.at(-2).split(':')[2]:scope.split(':')[2];
   return key.startsWith(prefix+'.')||key.startsWith('item.');
  });
  const granted=key=>DTAccess.can(p,mine?user:id,key,path);
  const admin=!role&&p.roles.some(r=>r.admin&&target.roles.includes(r.id));
  const effect=key=>{
   const read=key.split('.')[0]+'.read';
   if(!granted('project.read')||!granted(key))return false;
   if(path.some((s,i)=>s.startsWith('folder:')&&!DTAccess.can(p,mine?user:id,'folder.read',path.slice(0,i+1))))return false;
   return !DTAccess.rights[read]||granted(read);
  };
  const values=target.rules?.find(r=>r.scope===scope)?.values||{};
  const row=([key,label])=>`<div class="rights-row"><span>${e(label)}${role&&!mine?'':`<details><summary class="${effect(key)?'allowed':''}">${effect(key)?'Разрешено':'Запрещено'}</summary><small>${e(accessReason(p,mine?user:id,key,path))}${!effect(key)&&granted(key)?' · Нет доступа к проекту, родительской папке или чтению цели.':''}</small></details>`}</span>
   ${role&&!mine&&scope==='project'?`<label class="check"><input aria-label="Базовое разрешение · ${e(label)}" data-base="${key}" type="checkbox" ${target.allow.includes(key)?'checked':''}>База</label>`:''}
   ${mine?'':`<select aria-label="${e(label)}" data-rule="${key}" data-state="${values[key]||0}">${options([['0','Наследовать'],['1','Разрешить'],['-1','Запретить']],String(values[key]||0))}</select>`}</div>`;
  slot.innerHTML=`<div class="rights-head"><h3>${mine?'Мои права':'Права проекта'}</h3>
   ${mine?'':`<button class="btn primary" data-save-policy>${context.version?'Сохранить':'Включить роли'}</button>`}</div>
   <p role="status"></p>
   <label>Проект<select data-policy-project>${options(db.projects.map(p=>[p.id,p.title]),pid)}</select></label>
   ${mine?'':`<p class="muted">Владелец · ${e(person('self').name)} · полный доступ. ${delegated?'Доступны только младшие роли и участники.':'Администратор управляет только младшими ролями.'}</p>
   ${context.version?'':'<p class="rights-warning">Включение действует на всё пространство. По умолчанию проекты закрыты. Сначала назначьте роли по каждому проекту. Участники потеряют доступ к полной копии через MCP.</p>'}
   <div class="account-line"><select aria-label="Роль или участник" data-subject>
    <optgroup label="Роли · от старшей к младшей">${options(p.roles.slice(0,ceiling).reverse().map(r=>['r:'+r.id,r.name]),subject)}</optgroup>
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
   <label>Область<select data-scope>${options(scopes,scope)}</select></label>
   <input type="search" data-find-rule aria-label="Поиск разрешения" placeholder="Найти действие" value="">
   ${role&&!mine&&scope==='project'?'<p class="muted">База объединяется со всеми ролями. Исключения применяются после базы, персональные — последними.</p>':''}
   <div class="rights-rows">${actions.map(row).join('')}</div>`;
  const get=s=>slot.querySelector(s),status=get('[role=status]');
  get('[data-find-rule]').oninput=ev=>{
   const q=ev.target.value.trim().toLowerCase();
   for(const row of slot.querySelectorAll('.rights-row'))row.hidden=!row.firstElementChild.firstChild.textContent.toLowerCase().includes(q);
  };
  if(dirty)status.textContent='Есть несохранённые изменения';
  get('[data-policy-project]').onchange=ev=>{pid=ev.target.value;scope='project';subject='r:everyone';draw();};
  get('[data-scope]').onchange=ev=>{scope=ev.target.value;draw();};
  if(mine)return;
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
