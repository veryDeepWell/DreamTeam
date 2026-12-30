'use strict';

function qaButton(action,label,id=''){
 return `<button type="button" class="btn" data-checkrun="${action}" data-id="${e(id)}">${e(label)}</button>`;
}

function qaPaths(exclude=''){
 const list=[];
 function walk(parent,path){
  for(const node of project.qaCatalog||[])if(node.parent===parent&&node.id!==exclude){
   const name=path+node.title;
   list.push([node.id,name]);walk(node.id,name+' / ');
  }
 }
 walk('','');return list;
}
function qaTree(rows){
 const nodes=project.qaCatalog||[],groups=new Map();
 for(const r of rows){
  const key=r.spec?.catalog||'';
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(r);
 }
 function branch(parent){
  return nodes.filter(n=>n.parent===parent).map(n=>`<details class="qa-branch" open><summary>${e(n.title)} · ${(groups.get(n.id)||[]).length}</summary>
  <div class="detail-tools">${qaButton('sub','Подкаталог',n.id)}${qaButton('catalog','Изменить',n.id)}</div>${branch(n.id)}</details>`).join('')+(groups.get(parent)||[]).map(r=>assessmentRow(project,r)).join('');
 }
 return branch('')+rows.filter(r=>r.spec?.catalog&&!nodes.some(n=>n.id===r.spec.catalog)).map(r=>assessmentRow(project,r)).join('');
}
function qaCatalogEditor(id,parent){
 const nodes=project.qaCatalog||[],node=nodes.find(x=>x.id===id),pid=project.id;
 const siblings=nodes.filter(n=>n.id!==id);
 const form=qaForm(node?'Изменить каталог':'Новый каталог',input('title','Название',node?.title,'text',true)+
 select('parent','Родительский каталог',[['','Верхний уровень'],...qaPaths(id)],node?.parent||parent)+
 '<div id="qa-order"></div>',async data=>{
  if(!data.title.trim())throw Error('Введите название каталога.');
  if(await alter(d=>{
   makeFolderTargetPlan(d,pid);
   const p=d.projects.find(x=>x.id===pid);
   if(JSON.stringify(p.qaCatalog||[])!==JSON.stringify(nodes))throw Error('Каталоги изменились. Обновите список.');
   const list=structuredClone(siblings);
   const at=list.findIndex(x=>x.id===data.before);
   list.splice(at<0?list.length:at,0,{id:id||uid(),title:data.title.trim(),parent:data.parent});
   p.qaCatalog=list;
   if(!qaValidCatalog(p))throw Error('Недопустимая вложенность каталогов.');
  })){dismiss();render();}
 },'Сохранить каталог');
 const order=()=>{
  const choices=siblings.filter(n=>n.parent===form.elements.parent.value);
  const next=choices.find(n=>nodes.indexOf(n)>nodes.indexOf(node));
  form.querySelector('#qa-order').innerHTML=select('before','Позиция',[['','В конце'],...choices.map(n=>[n.id,'Перед «'+n.title+'»'])],node?next?.id||'':'');
 };
 form.elements.parent.onchange=order;order();
}
function qaFolders(){
 return db.folders.filter(f=>f.project===project.id&&isActive(f));
}
function qaFileFields(files=[]){
 const folders=qaFolders(),local=db.files.filter(f=>isActive(f)&&folders.some(x=>x.id===f.folder));
 const options=[...files];
 for(const f of local){
  const versionId=fileSnapshot(f).id;
  if(!options.some(a=>a.fileId===f.id&&a.versionId===versionId))options.push({fileId:f.id,versionId});
 }
 return `<div class="qa-files">${options.length?`<details ${files.length?'open':''}><summary>Выбрать из файлов проекта</summary>
 ${options.map((a,i)=>{
  const f=local.find(f=>f.id===a.fileId),v=f&&fileVersion(f,a.versionId);
  return `<label class="check"><input type="checkbox" data-ref="${e(a.fileId)}" data-ver="${e(a.versionId)}" ${i<files.length?'checked':''}>${v?e(v.title)+' · '+e(folders.find(x=>x.id===f.folder).title)+(v.id!==fileSnapshot(f).id?' · прежняя версия':''):'Недоступная версия'}</label>`;
 }).join('')}</details>`:''}
 <label>Загрузить файлы · до 1,5 МБ каждый<input type="file" multiple data-upload></label>
 ${select('uploadFolder','Папка для загрузки',folders.map(f=>[f.id,f.title]),folder?.id||folders[0]?.id)}</div>`;
}
async function qaReadFiles(el,added,actor){
 const files=Array.from(el.querySelectorAll('[data-ref]:checked'),x=>({fileId:x.dataset.ref,versionId:x.dataset.ver}));
 const upload=el.querySelector('[data-upload]').files;
 if(files.length+upload.length>10)throw Error('Допустимо до 10 вложений.');
 if(upload.length){
  const target=el.querySelector('[name=uploadFolder]').value;
  if(!target)throw Error('Создайте папку проекта для загрузки.');
  const records=await prepareUploads(upload,target,actor);
  added.push(...records);
  for(const f of records)files.push({fileId:f.id,versionId:f.versionId});
 }
 return files;
}
function qaStoreFiles(d,pid,added){
 if(added.reduce((n,f)=>n+f.size,0)>3500000)throw Error('За одно сохранение можно загрузить до 3,5 МБ.');
 for(const f of added)makeFolderTargetPlan(d,pid,f.folder);
 d.files.push(...added);
}
function qaFileList(x){
 return (x.files||[]).map(a=>{
  const f=db.files.find(t=>t.id===a.fileId&&!t.deletedAt),v=f&&fileVersion(f,a.versionId);
  return v?`<button type="button" class="btn" data-checkrun="file" data-id="${e(f.id)}" data-version="${e(v.id)}">${icon('file',14)} ${e(v.title)}</button>`:'<small>Версия файла недоступна</small>';
 }).join('');
}
function qaAttempt(a,i,j,k,runId){
 return `<p data-attempt="${i}-${j}-${k}">${qaOutcomes[a.status]} · ${e(person(a.actor).name)} · ${questionDate(a)} · ${e(a.comment)} ${e(a.evidence)}</p>${qaFileList(a)}
 ${(a.bugs||[]).map(id=>{
  const t=db.tasks.find(x=>x.id===id);
  return t&&!t.deletedAt?qaButton('task','DT-'+t.no+' · '+t.title+(taskCompleted(db,t)?' · требуется перепроверка':''),id):'<small>Баг недоступен</small>';
 }).join('')}
 ${rpContextFolders().flatMap(f=>(f.reports||[]).filter(r=>r.test===[runId,i,j,k].join(':')&&!r.deletedAt).map(r=>`<a class="btn" href="${e(rpUrl(f,r.id))}">Отчёт №${r.number} · ${e(r.title)}</a>`)).join('')}
 ${a.status==='fail'?qaButton('bug','Оформить или связать баг',[i,j,k].join('-'))+(rpContextFolders().length?rpButton('fromTest','Отчёт по форме',[runId,i,j,k].join(':')):''):''}`;
}
function qaBug(run,indices){
 const pid=project.id,actor=currentUser,[i,j,k]=indices,c=run.cases[i],step=c.steps[j],a=step.attempts[k];
 const folders=qaFolders(),tasks=db.tasks.filter(t=>isActive(t)&&folders.some(f=>f.id===t.folder)&&!a.bugs?.includes(t.id));
 const links=[...(c.files||[]),...c.steps.slice(0,j+1).flatMap(s=>s.files||[]),...(a.files||[])];
 const body=[`Тест «${c.title}», редакция ${c.revision+1}`,`Прогон «${run.title}», попытка ${k+1}`,`Сборка — ${run.build}`,`Окружение — ${run.environment}`,c.condition,c.data,'Шаги воспроизведения',...c.steps.slice(0,j+1).map((s,n)=>`${n+1}. ${s.action}`),`Ожидание — ${step.expected||c.method}`,`Факт — ${a.comment||'Не пройден'}`,a.evidence,step.attachment].filter(Boolean).join('\n');
 const form=qaForm('Баг из шага',select('existing','Связь',[['','Создать задачу'],...tasks.map(t=>[t.id,`DT-${t.no} · ${t.title}`])],'')+
 `<fieldset class="qa-bug">${input('title','Название',('Баг · '+c.title+' · '+step.action).slice(0,200),'text',true)}
 ${select('folder','Папка задачи',folders.map(f=>[f.id,f.title]),folders.find(f=>activeModules(f).includes('kanban'))?.id||folders[0]?.id)}
 ${select('owner','Исполнитель',[['','Не назначен'],...db.people.map(x=>[x.id,x.name])],'')}
 <div class="qa-filters">${input('component','Компонент')}${input('frequency','Частота воспроизведения')}
 ${select('severity','Влияние',['Не оценено','Незначительное','Существенное','Критическое','Блокирующее'].map(x=>[x,x]),'Не оценено')}
 ${select('priority','Приоритет',['Низкий','Обычный','Высокий','Критический'].map(x=>[x,x]),c.priority)}</div>
 <label>Описание<textarea name="body" rows="12" required>${e(body)}</textarea></label>
 ${links.map((ref,n)=>{
  const f=db.files.find(x=>x.id===ref.fileId&&isActive(x)),v=f&&fileVersion(f,ref.versionId);
  return v?`<label class="check"><input name="files" type="checkbox" checked value="${n}">${e(v.title)}</label>`:'';
 }).join('')}</fieldset>`,async(data,f)=>{
  const selected=new FormData(f).getAll('files').map(n=>links[n]);
  if(!data.existing){
   if(!data.body.trim())throw Error('Заполните описание.');
   data.body+=[data.component&&'Компонент — '+data.component,'Влияние — '+data.severity,'Приоритет — '+data.priority,data.frequency&&'Частота — '+data.frequency].filter(Boolean).map(line=>'\n'+line).join('');
  }
  if(selected.length)data.body+='\n\nВложения\n'+selected.map(ref=>fileVersion(db.files.find(x=>x.id===ref.fileId),ref.versionId).title).join('\n');
  if(await alter(d=>qaLinkBug(d,pid,run.id,run.revision,indices,{...data,actor,files:selected,links:selected.map(x=>x.fileId)}))){render();qaRun(run.id);}
 },'Сохранить связь');
 bindDraft(form,['qa-bug',run.id,indices]);
 form.elements.existing.onchange=()=>form.querySelector('fieldset').disabled=!!form.elements.existing.value;
 form.onDraftReset=form.elements.existing.onchange;form.onDraftReset();
}
function qaBugBacklinks(item){
 if(!project)return '';
 const links=[];
 for(const run of project.testRuns||[])run.cases.forEach((c,i)=>c.steps.forEach((s,j)=>s.attempts.forEach((a,k)=>{
  const report=a.reports?.find(x=>x.task===item.id);
  if(report)links.push(qaFileList(report));
  if(a.bugs?.includes(item.id))links.push(qaButton('source',`${c.title} · ред. ${c.revision+1} · ${run.build} · шаг ${j+1} · попытка ${k+1}`,run.id+':'+[i,j,k].join('-')));
 })));
 return links.join('');
}

function qaMenu(){
 const runs=project.testRuns||[];
 return qaButton('catalog','Новый каталог')+qaButton('new','Пакетный прогон')+`<details class="qa-runs"><summary>Пакетные прогоны · ${runs.length}</summary>${[...runs].reverse().map(x=>qaButton('run',`${x.title} · ${x.build} · ${qaStates[x.state]}`,x.id)).join('')}</details>`;
}
function qaStep(s={}){
 return `<fieldset data-step="${e(s.id||uid())}">${input('action','Действие',s.action,'text',true)}${input('expected','Ожидаемый результат',s.expected)}
 <details ${s.note||s.attachment||s.files?.length?'open':''}><summary>Пояснение и вложение</summary>${input('note','Пояснение',s.note)}${input('attachment','Ссылка на вложение',s.attachment)}${qaFileFields(s.files)}</details>
 <div class="detail-tools">${qaButton('up','↑ Выше')}${qaButton('down','↓ Ниже')}${qaButton('remove','Удалить шаг')}</div></fieldset>`;
}
function qaEditor(r){
 const x=r?.spec;
 return `${select('catalog','Каталог',[['','Без каталога'],...qaPaths()],x?.catalog||'')}<details ${x?.steps.length?'open':''}><summary>Тест-кейс · данные и шаги</summary>
 ${input('data','Тестовые данные',x?.data)}${input('environment','Окружение',x?.environment)}
 ${select('priority','Приоритет',['Низкий','Обычный','Высокий','Критический'].map(k=>[k,k]),x?.priority||'Обычный')}
 <details id="qa-case-files" ${x?.files?.length?'open':''}><summary>Вложения кейса</summary>${qaFileFields(x?.files)}</details>
 <div id="qa-steps">${(x?.steps||[]).map(qaStep).join('')}</div>${qaButton('add','Добавить шаг')}</details>`;
}
function qaBindSteps(form){
 const steps=form.querySelector('#qa-steps');
 form.addEventListener('click',ev=>{
  const b=ev.target.closest('[data-checkrun]');if(!b)return;
  const row=b.closest('fieldset');
  switch(b.dataset.checkrun){
   case 'add':steps.insertAdjacentHTML('beforeend',qaStep());steps.lastElementChild.querySelector('input').focus();break;
   case 'remove':row.remove();break;
   case 'up':if(row.previousElementSibling)row.previousElementSibling.before(row);break;
   case 'down':if(row.nextElementSibling)row.nextElementSibling.after(row);break;
   default:return;
  }
  form.dispatchEvent(new Event('input'));
 });
}
function qaRead(form){
 const read=(el,keys)=>Object.fromEntries(keys.map(k=>[k,el.querySelector(`[name="${k}"]`).value.trim()]));
 return {...read(form,['catalog','data','environment','priority']),steps:Array.from(form.querySelectorAll('[data-step]'),el=>({id:el.dataset.step,...read(el,['action','expected','note','attachment'])}))};
}
function qaConditions(c){
 return `<p>${[c.priority,c.environment,c.data].filter(Boolean).map(e).join(' · ')}</p>${qaFileList(c)}`;
}
function qaSummary(r){
 return (r.spec?qaConditions(r.spec)+`<ol>${r.spec.steps.map(s=>`<li>${qaInstruction(s)}</li>`).join('')}</ol>`:'')+qaButton('single','Запустить кейс',r.id);
}
function qaInstruction(s){
 return `<b>${e(s.action)}</b>${qaFileList(s)}${s.expected?' → '+e(s.expected):''}${s.note||s.attachment?`<details><summary>Подробнее</summary>${e(s.note)} ${e(s.attachment)}</details>`:''}`;
}
function qaForm(title,html,submit,label){
 modal('qa',title,`<form id="qa-form">${html}<p role="alert"></p><button class="btn primary">${label}</button></form>`,true);
 const f=$('#qa-form');
 f.onsubmit=async ev=>{
  ev.preventDefault();ev.stopPropagation();
  const b=f.querySelector('.primary');if(b.disabled)return;b.disabled=true;
  try{await submit(Object.fromEntries(new FormData(f)),f);}
  catch(err){f.querySelector('[role=alert]').textContent=err.message;}
  finally{b.disabled=false;}
 };
 return f;
}
function qaPrepare(old,id){
 const pid=project.id,actor=currentUser,list=(project.assessments||[]).filter(r=>r.kind==='assumption');
 if(!list.length)return notify('Сначала создайте тест.');
 const batch=qaForm('Пакетный прогон',`${input('title','Название',old?.title||list.find(r=>r.id===id)?.title,'text',true)}
 <div class="qa-filters">${input('build','Сборка',old?.build,'text',true)}${input('environment','Окружение',old?.environment,'text',true)}
 ${select('owner','Исполнитель',db.people.map(x=>[x.id,x.name]),old?.owner||actor)}${input('due','Срок',old?.due,'date')}</div>
 ${list.map(r=>{
  const prev=old?.cases.find(c=>c.id===r.id);
  return `<label class="check"><input type="checkbox" name="cases" value="${e(r.id)}" ${prev||r.id===id?'checked':''}>${e(r.title)} · ред. ${r.history.length+1} · шагов ${qaSteps(r).length}</label>${prev&&prev.revision!==r.history.length?`<details><summary>Изменения с редакции ${prev.revision+1}</summary>${[prev,qaSnapshot(r)].map(c=>`<p>${e(c.title)} · ${e(c.method)} · ${e(c.condition)}</p>${qaConditions(c)}<ol>${c.steps.map(s=>`<li>${qaInstruction(s)}</li>`).join('')}</ol>`).join('')}</details>`:''}`;
 }).join('')}`,async({title,build,environment,owner,due},f)=>{
  const selected=new FormData(f).getAll('cases');
  if(!selected.length||![title,build,environment].every(s=>s.trim()))throw Error('Заполните поля и выберите хотя бы один тест.');
  const run={id:uid(),title,build,environment,owner,due,actor,at:Date.now(),state:'draft',revision:0,reason:'',cases:list.filter(r=>selected.includes(r.id)).map(qaSnapshot)};
  if(await alter(d=>{
   const p=d.projects.find(x=>x.id===pid);
   if(run.cases.some(c=>p.assessments.find(r=>r.id===c.id)?.history.length!==c.revision))throw Error('Кейсы изменились. Обновите список.');
   (p.testRuns??=[]).push(run);
  })){render();qaRun(run.id);}
 },'Подготовить');
 bindDraft(batch,['qa-batch',old?.id,id]);
}
function qaRun(id){
 const run=project.testRuns.find(x=>x.id===id),running=run.state==='running';
 const cases=run.cases,counts=cases.map(qaOutcome),steps=cases.flatMap(c=>c.steps);
 const done=steps.filter(s=>s.attempts.length).length;
 modal('qa',run.title,`<div class="qa-card"><b>${qaStates[run.state]} · ${e(run.build)} · ${e(run.environment)}</b>
 <p>${e(person(run.owner).name)} · ${e(run.due)} ${e(run.reason)}</p>
 <progress max="${steps.length}" value="${done}"></progress> Шагов с результатом ${done}/${steps.length}
 <p>Кейсов ${cases.length} · ${Object.entries(qaOutcomes).map(([v,label])=>label+' '+counts.filter(k=>k===v).length).join(' · ')}</p>
 <div class="detail-tools">${run.state==='draft'?qaButton('start','Начать'):running?qaButton('finish','Завершить'):''}
 ${qaButton('repeat','Повторить на новой сборке')}${running||run.state==='draft'?qaButton('cancel','Отменить прогон'):''}</div>
 ${cases.map((c,i)=>`<details open><summary>${e(c.title)} · ред. ${c.revision+1} · ${qaOutcomes[counts[i]]}</summary>
 ${qaButton('original','Исходный тест',c.id)}<p>${e(c.body)} · ${e(c.condition)} · ${e(c.method)}</p>${qaConditions(c)}
 <p>Итог по шагам · ${qaOutcomes[qaComputed(c)]}</p>
 ${(c.overrides||[]).map(o=>`<p>Ручной итог · ${qaOutcomes[o.status]} · ${e(person(o.actor).name)} · ${questionDate(o)} · ${e(o.comment)}</p>`).join('')}
 ${running?qaButton('override','Уточнить итог',String(i)):''}
 <ol>${c.steps.map((s,j)=>`<li>${qaInstruction(s)}
 ${s.attempts.map((a,k)=>qaAttempt(a,i,j,k,run.id)).join('')}
 ${running?qaButton('record',s.attempts.length?'Новая попытка':'Результат',i+'-'+j):''}</li>`).join('')}</ol></details>`).join('')}</div>`,true);
 const actor=currentUser,pid=project.id;
 async function save(action,data,added=[],ticket=submittingDraft()){
  if(await alter(d=>{qaStoreFiles(d,pid,added);qaChange(d.projects.find(p=>p.id===pid),id,run.revision,actor,action,data);},false,false,ticket)){render();qaRun(id);}
 }
 dlg.querySelector('.qa-card').onclick=ev=>{
  const b=ev.target.closest('[data-checkrun]');if(!b)return;
  const action=b.dataset.checkrun;
  if(action==='bug')return qaBug(run,b.dataset.id.split('-').map(Number));
  if(action==='repeat')return qaPrepare(run);
  if(action==='override'){
   const index=Number(b.dataset.id);
   const outcomeForm=qaForm('Ручной итог',select('status','Результат',Object.entries(qaOutcomes).slice(1),qaOutcome(cases[index]))+input('comment','Обоснование','','text',true),data=>save(action,{...data,index}),'Сохранить итог');
   bindDraft(outcomeForm,['qa-outcome',id,index]);
  }else if(action==='record'){
   const [index,step]=b.dataset.id.split('-').map(Number);
   const f=qaForm('Результат шага',qaInstruction(cases[index].steps[step])+select('status','Результат',Object.entries(qaOutcomes).slice(1),'pass')+
   input('comment','Факт или причина')+input('evidence','Доказательство или ссылка на баг')+qaFileFields(),async(data,form)=>{
    const ticket=form.draftTicket(),added=[],files=await qaReadFiles(form,added,actor);
    await save(action,{index,step,status:data.status,comment:data.comment,evidence:data.evidence,files},added,ticket);
   },'Записать');
   bindDraft(f,['qa-step',id,index,step]);
   f.elements.status.onchange=()=>f.elements.comment.required=['blocked','skip','na'].includes(f.elements.status.value);
  }else if(action==='cancel'||action==='finish'){
   qaForm(action==='cancel'?'Отменить прогон?':'Завершить прогон?',`<p>Шагов без результата · ${steps.length-done}</p>`+(action==='finish'&&done<steps.length?input('reason','Причина досрочного завершения','','text',true):''),data=>save(action,data),'Подтвердить');
  }else if(action==='start')save(action);
 };
}
document.addEventListener('click',ev=>{
 const b=ev.target.closest('[data-checkrun]');if(!b)return;
 const {checkrun:qa,id}=b.dataset;
 if(qa==='catalog'||qa==='sub')qaCatalogEditor(qa==='sub'?'':id,qa==='sub'?id:'');
 if(qa==='file'){
  const f=db.files.find(x=>x.id===id&&!x.deletedAt);
  if(f)route('files',f.folder,id,false,'','',b.dataset.version);
 }
 if(qa==='task')openObject(id);
 if(qa==='run')qaRun(id);
 if(qa==='source'){
  const [run,attempt]=id.split(':');
  qaRun(run);
  const el=dlg.querySelector(`[data-attempt="${attempt}"]`);
  if(el){el.classList.add('qa-target');el.scrollIntoView({block:'center'});}
 }
 if(qa==='original')assessmentGo(project.id,id);
 if(qa==='new'||qa==='single')qaPrepare(null,id);
});

function qaParse(raw,ab){
 raw=raw.trim();
 if(!raw||raw.length>5000000)throw Error('Нужны данные до 5 МБ.');
 let rows;
 if(raw.startsWith('['))rows=JSON.parse(raw);
 else{
  const [header,...lines]=raw.split(/\r?\n/),sep=header.includes('\t')?'\t':header.includes(';')?';':',';
  const cells=line=>{
   const out=[];let value='',quoted=false;
   for(let i=0;i<line.length;i++){
    const ch=line[i];
    if(ch==='"'){
     if(quoted&&line[i+1]==='"'){value+='"';i++;}else quoted=!quoted;
    }else if(ch===sep&&!quoted){out.push(value.trim());value='';}
    else value+=ch;
   }
   if(quoted)throw Error('Незакрытые кавычки в CSV.');
   return [...out,value.trim()];
  };
  const names=cells(header);
  if(new Set(names).size!==names.length)throw Error('Повторяются заголовки.');
  rows=lines.map((l,i)=>{
   const values=cells(l);
   if(names.length!==values.length)throw Error('Строка '+(i+2)+' не соответствует заголовку.');
   return Object.fromEntries(names.map((k,j)=>[k,values[j]]));
  });
 }
 if(!rows.length||rows.length>500)throw Error('Допустимо от 1 до 500 строк.');
 return rows.map((row,i)=>{
  try{
   const str=k=>typeof row[k]==='string'?row[k].trim():'';
   const nums=v=>Array.isArray(v)?v:parseTrialValues(String(v));
   const data={build:str('build'),variant:str('variant'),environment:str('environment'),metric:str('metric'),unit:str('unit'),comment:str('comment'),direction:str('direction')||'min',limit:row.limit==null||row.limit===''?null:Number(String(row.limit).replace(',','.')),a:nums(row.a),b:row.b==null||row.b===''?[]:nums(row.b)};
   if(!validTrial({...data,id:'import',at:1,mode:ab?'ab':'functional',method:'-',title:'-'},()=>true))throw Error();
   return data;
  }catch{throw Error(`Запись ${i+1} содержит ошибку. Проверьте поля и замеры${ab?' обоих вариантов':''}.`);}
 });
}
function qaImport(r){
 const ab=r.mode==='ab',target=makeFolderTargetPlan(db,project.id),actor=currentUser;
 const sample='build;environment;metric;unit;a'+(ab?';variant;b':'')+'\nv1;Lobby;FPS;fps;40 50'+(ab?';v2;50 60':'');
 let rows;
 const f=qaForm('Импорт метрик',`<p>CSV, TSV или JSON-массив. Одна строка — одна метрика за прогон. Для JSON замеры можно передать массивами чисел.</p><pre>${sample}</pre>
 <small>Дополнительные столбцы — limit, direction (min/max), comment. До 500 строк, 10 000 значений в выборке.</small>
 <input type="file" accept=".csv,.tsv,.json"><label>Данные<textarea rows="6" name="raw" required></textarea></label>
 ${qaButton('preview','Проверить данные')}<div id="qa-preview"></div>`,async()=>{
  if(!rows)throw Error('Сначала проверьте данные.');
  if(await alter(d=>{for(const t of rows)appendTrial(d,target,actor,r.id,r.history.length,t);})){render();openAssessmentRoute();}
 },'Импортировать');
 const raw=f.elements.raw,preview=f.querySelector('#qa-preview'),submit=f.querySelector('.primary');
 const clear=()=>{rows=null;submit.disabled=true;preview.textContent='';};
 raw.oninput=clear;clear();
 f.querySelector('[type=file]').onchange=async ev=>{
  clear();raw.value='';
  const file=ev.target.files[0];if(!file)return;
  if(file.size>5000000){preview.textContent='Максимум 5 МБ.';return;}
  try{raw.value=await file.text();clear();}catch{preview.textContent='Не удалось прочитать файл.';}
 };
 f.querySelector('[data-checkrun=preview]').onclick=()=>{
  clear();
  try{
   rows=qaParse(raw.value,ab);
   preview.innerHTML=`<b>Будет добавлено · ${rows.length}</b>`+rows.map(t=>`<p>${e(t.build)} ${e(t.variant)} · ${e(t.environment)} · ${e(t.metric)} (${e(t.unit)}) · N ${t.a.length}${ab?' / '+t.b.length:''}</p>`).join('');
   submit.disabled=false;
  }catch(err){preview.textContent=err.message;}
 };
}
function qaChart(r){
 const groups=new Map();
 for(const t of r.trials||[]){
  const key=JSON.stringify([t.metric,t.unit,t.environment,t.mode,t.method]);
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(t);
 }
 return [...groups.values()].filter(g=>g.length>1).map(g=>{
  const first=g[0],ab=first.mode==='ab',stats=g.map(testAnalysis);
  const fmt=v=>v.toLocaleString('ru-RU',{maximumSignificantDigits:5});
  const label=`${first.metric} (${first.unit}) · ${first.environment} · ${testModes[first.mode]}`;
  return `<details class="qa-plot" open><summary>Динамика · ${e(label)}</summary><small>${e(first.method)} · по порядку записи${ab?' · A зелёный, B голубой':''}</small>
  ${[['mean','Среднее'],['median','Медиана'],['p95','P95']].map(([key,title],n)=>{
   const series=(ab?['a','b']:['a']).map(k=>stats.map(v=>v[k][key]));
   let lo=Infinity,hi=-Infinity;
   for(const line of series)for(const v of line){lo=Math.min(lo,v);hi=Math.max(hi,v);}
   const x=i=>12+476*i/(g.length-1),y=v=>hi===lo?70:126-110*(v-lo)/(hi-lo);
   return `<details ${n?'':'open'}><summary>${title} · ${fmt(lo)} … ${fmt(hi)}</summary>
   <svg viewBox="0 0 500 144" role="img" aria-label="${title} по сборкам">
   <path d="M12 16H488M12 71H488M12 126H488" stroke="currentColor" opacity=".18"/>
   ${series.map((line,j)=>`<g color="${j?'#55b6ef':'#8fc854'}"><polyline points="${line.map((v,i)=>`${x(i)},${y(v)}`).join(' ')}" fill="none" stroke="currentColor" stroke-width="2"/>
   ${line.map((v,i)=>`<circle cx="${x(i)}" cy="${y(v)}" r="4" fill="currentColor"><title>${e(j?g[i].variant:g[i].build)} · ${fmt(v)}</title></circle>`).join('')}</g>`).join('')}</svg>
   <div class="trial-table"><table><tbody>${g.map((t,i)=>`<tr><th>${i+1} · ${e(t.build)}</th><td>${fmt(series[0][i])}</td>${ab?`<th>${e(t.variant)}</th><td>${fmt(series[1][i])}</td>`:''}<td>${questionDate(t)}</td></tr>`).join('')}</tbody></table></div></details>`;
  }).join('')}</details>`;
 }).join('');
}

