'use strict';
// Personal drafts are scoped by workspace, account, profile and project.
function draftStored(key){
 try{
  const saved=localStorage.getItem(key);
  if(saved!==null)return saved;
 }catch{}
 // Adopt a draft from a tab that was open before the local-only update.
 try{
  const old=sessionStorage.getItem(key);
  if(old!==null){
   try{localStorage.setItem(key,old);sessionStorage.removeItem(key);}catch{}
  }
  return old;
 }catch{return null;}
}
const draftFallback=new Map();
function draftKey(...parts){
 return 'dt-draft:1:'+JSON.stringify([syncLink?.owner||db.settings?.navigationScopeId||'local',syncLink?.user,currentUser,project?.id,...parts]);
}
function draftKeys(){
 const keys=new Set();
 for(const storage of ['localStorage','sessionStorage']){
  try{for(const key of Object.keys(window[storage]))if(key.startsWith('dt-draft:'))keys.add(key);}catch{}
 }
 for(const [key,value] of draftFallback)value?keys.add(key):keys.delete(key);
 return keys;
}
function readDraft(key){
 if(draftFallback.has(key))return draftFallback.get(key);
 try{return JSON.parse(draftStored(key));}catch{return null;}
}
function writeDraft(key,value){
 const stored=cacheDraft(key,value);
 draftChanged(key,value);
 return stored;
}
function cacheDraft(key,value){
 try{
  if(value==null)localStorage.removeItem(key);
  else localStorage.setItem(key,JSON.stringify(value));
  try{sessionStorage.removeItem(key);}catch{}
  draftFallback.delete(key);return true;
 }catch{
  if(value!=null&&!draftFallback.has(key))notify('Черновик останется в памяти до перезагрузки. Вкладку лучше не закрывать.');
  // Do not associate a stale body with the newer revision after a reload.
  try{localStorage.removeItem(key);sessionStorage.removeItem(key);}catch{}
  draftFallback.set(key,value);return false;
 }
}

// Snapshot the submitted revision. A late save must not erase subsequent typing.
let draftSubmitEvent;
document.addEventListener('submit',ev=>{
 draftSubmitEvent=ev;
 setTimeout(()=>{if(draftSubmitEvent===ev)draftSubmitEvent=null;},0);
},true);
function submittingDraft(){
 return draftSubmitEvent?.eventPhase?draftSubmitEvent.target.draftTicket?.():undefined;
}

function bindDraft(form,parts,links,repaint,extra={}){
 if(!form||form.draftTicket)return;
 const key=draftKey(...parts),controls=new Map();
 form.dataset.draftKey=key;
 for(const el of form.elements){
  if(el.closest('[data-step],#rp-fields,#rp-preview')||el.name==='pin'||!el.name||(el.disabled&&form.id!=='calendar-event-form')||!el.matches('textarea,select,input[type=text],input:not([type]),input[type=url],input[type=date],input[type=time],input[type=number],input[type=datetime-local],input[type=checkbox],input[type=radio]'))continue;
  const toggle=['checkbox','radio'].includes(el.type);
  const name=JSON.stringify([el.name,toggle?el.value:null]);
  controls.set(name,{read:()=>toggle?el.checked:el.value,write:value=>{
   if(toggle)el.checked=value;
   else if(el.tagName!=='SELECT'||Array.from(el.options).some(o=>o.value===value))el.value=value;
  }});
 }
 if(links)controls.set('links',{read:()=>[...links],write:ids=>{links.clear();for(const id of ids)links.add(id);repaint();}});
 for(const [name,control] of Object.entries(extra))controls.set(name,control);
 const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const status=document.createElement('div');
 status.className='draft-status';status.hidden=true;
 status.innerHTML='<small></small><button type="button" class="btn">Сбросить черновик</button>';
 const state=document.createElement('span');
 state.dataset.draftState=key;status.firstChild.after(state);
 form.after(status);
 let conflict=false;
 const prior=readDraft(key);
 for(const [name,c] of controls){
  c.base=structuredClone(c.read());
  const saved=prior?.fields?.[name];
  if(!saved||equal(saved.value,c.base))continue;
  if(prior.conflict||!equal(saved.base,c.base))conflict=true;
  c.write(saved.value);
 }
 function save(restored=false){
  const fields={};
  for(const [name,c] of controls){
   const value=c.read();
   if(!equal(value,c.base))fields[name]={base:c.base,value};
  }
  const dirty=Object.keys(fields).length>0;
  const stored=restored||writeDraft(key,dirty?{fields,conflict,version:uid()}:null);
  status.hidden=!dirty;
  if(parts[0]==='question-reply'){
   const marker=document.querySelector('#qa-results [data-q="'+CSS.escape(parts[1])+'"] [data-draft-marker]');
   if(marker)marker.hidden=!dirty;
  }
  if(parts[0]==='question-create'&&!parts[1]){
   const button=document.querySelector('#tool-page [data-qa=new]');
   if(button)button.textContent=dirty?'Продолжить вопрос':'Задать вопрос';
  }
  status.firstChild.textContent=conflict?'Исходные данные изменились. Проверьте черновик перед сохранением.':
   !stored?'Черновик до перезагрузки':restored?'Черновик восстановлен':'Черновик';
  if(restored)updateDraftIndicators();
 }
 if(prior)save(true);
 form.addEventListener('submit',ev=>{
  if(conflict&&!status.hidden&&!confirm('Пока вы работали, данные изменились. Сохранить поверх них черновик?')){
   ev.preventDefault();ev.stopImmediatePropagation();
  }
 },true);
 status.lastChild.onclick=()=>{
  if(!confirm('Сбросить черновик и вернуть исходные значения?'))return;
  for(const c of controls.values())c.write(c.base);
  conflict=false;save();form.onDraftReset?.();
 };
 form.addEventListener('input',()=>save());
 form.addEventListener('change',()=>save());
 form.draftTicket=()=>{
  const snapshot=readDraft(key);
  return ()=>{
   if(snapshot&&snapshot.version===readDraft(key)?.version){writeDraft(key,null);status.hidden=true;}
  };
 };
 const submit=form.querySelector('button[type=submit],button.primary:not([type=button])');
 if(!submit||!form.querySelector('textarea'))return;
 submit.setAttribute('aria-keyshortcuts','Control+Enter Meta+Enter');
 if(!submit.title)submit.title='Ctrl+Enter / ⌘+Enter';
 form.addEventListener('keydown',ev=>{
  if(ev.key!=='Enter'||ev.isComposing||ev.repeat||!(ev.ctrlKey||ev.metaKey)||!ev.target.matches('textarea'))return;
  if(submit.disabled||form.dataset.busy||!form.contains(submit))return;
  ev.preventDefault();form.requestSubmit(submit);
 });
}

function bindDialogDrafts(dialog){
 for(const form of dialog.querySelectorAll('form')){
  const {id,type,extra,existing,key}=form.dataset,fid=folder?.id;
  if(extra)bindDraft(form,[extra,id]);
  switch(form.id){
   case 'editor':bindDraft(form,['editor',type,id||fid,form.folderTargetPlan?.parentId]);break;
   case 'calendar-event-form':
    bindDraft(form,[form.id,fid,existing==='true'?id:'',key]);
    form.onDraftReset=updateCalendarForm;updateCalendarForm();break;
   case 'canvas-element-form':{
    const {record,expected}=canvasElementDraft;
    bindDraft(form,[form.id,fid,expected?record.id:'new:'+record.canvasKind]);break;
   }
   case 'sample-editor':bindDraft(form,[form.id,fid,id||form.originalName]);break;
   case 'chat-channel-form':bindDraft(form,[form.id,fid,form.dataset.create==='true'?'':form.dataset.channel]);break;
   case 'stage-form':case 'chat-edit-form':case 'graph-node-form':case 'project-settings':
   case 'field-form':case 'rename-project':
    bindDraft(form,[form.id,fid,id,form.id==='field-form'?view:'']);break;
  }
 }
}
