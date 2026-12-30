'use strict';

// Keys include the workspace, login and local profile. Only the remaining
// [project, editor, ...identity] is sent to the account-scoped RPC.
const draftRows=new Map();
let draftTimer,draftRunning,draftError='',draftLastPull=0;
function draftParts(key){
 try{
  const [owner,user,profile,...parts]=JSON.parse(key.slice('dt-draft:1:'.length));
  if(owner===(syncLink?.owner||db.settings?.navigationScopeId||'local')&&user===(syncLink?.user??null)&&profile===currentUser&&parts[1]!=='question-filters')return parts;
 }catch{}
}
function draftMetaKey(key){return 'dt-sync:'+key;}
function keepDraftRow(key,row){
 if(row)draftRows.set(key,row);else draftRows.delete(key);
 try{
  if(row)sessionStorage.setItem(draftMetaKey(key),JSON.stringify(row));
  else sessionStorage.removeItem(draftMetaKey(key));
 }catch{}
}
function draftChanged(key,value){
 const parts=draftParts(key);
 if(!parts)return;
 const old=draftRows.get(key);
 if(!old&&!value)return;
 const row={...old,error:'',base:old?.base||null,dirty:!!syncLink,deleted:!value,change:uid(),
  info:{at:Date.now(),folder:folder?.id,view}};
 if(parts[1]==='editor'&&parts[2]==='task')row.info.stage=$('#editor')?.elements.stage?.value;
 if(parts[1]==='calendar-event-form')row.info.day=$('#calendar-event-form')?.elements.day?.value;
 keepDraftRow(key,!syncLink&&!value?null:row);
 updateDraftIndicators();
 if(syncLink)scheduleDraftUpload();
}
function scheduleDraftUpload(delay=650){
 clearTimeout(draftTimer);
 draftTimer=setTimeout(()=>syncDrafts(false),delay);
}
function draftRpc(action,opts){
 return cloudRpc(syncLink.user,action,{space:syncLink.owner,person:syncLink.profile,opts},'drafts');
}
function draftInUse(key){
 return Array.from(document.querySelectorAll('dialog[open] form[data-draft-key],#impact-form,form[data-chat-compose],[data-type=project]')).some(form=>
  form.dataset.draftKey===key&&(!form.matches('[data-chat-compose]')||form.contains(document.activeElement)||['saving','uploading'].includes(chatDrafts.get(key)?.state)));
}
function acceptDraft(key,remote){
 const data=remote?.content;
 cacheDraft(key,data?.value??null);
 chatDrafts.delete(key);
 keepDraftRow(key,data?{base:remote.revision,info:data.info,dirty:false}:null);
}
async function uploadDraft(key,row){
 if(row.conflict||!row.dirty||row.error)return;
 const value=readDraft(key);
 if(!row.deleted&&!value)return;
 const remote=await draftRpc('save',{slot:JSON.stringify(draftParts(key)),base:row.base,
  content:row.deleted?null:{value,info:row.info}});
 const latest=draftRows.get(key);
 if(!latest)return;
 if(remote.conflict){
  keepDraftRow(key,{...latest,conflict:remote});
 }else if(latest.change!==row.change){
  // A second keystroke or submit arrived while the request was in flight.
  keepDraftRow(key,{...latest,base:remote.revision});
  scheduleDraftUpload();
 }else keepDraftRow(key,latest.deleted?null:{...latest,base:remote.revision,dirty:false});
}
async function pullDrafts(){
 const known={};
 for(const [key,row] of draftRows)if(row.base)known[JSON.stringify(draftParts(key))]=row.base;
 const result=await draftRpc('list',{known});
 const prefix=JSON.parse(draftKey().slice('dt-draft:1:'.length)).slice(0,3);
 let redrawChat=false;
 for(const slot of new Set([...Object.keys(known),...Object.keys(result)])){
  let parts;try{parts=JSON.parse(slot);}catch{continue;}
  if(!Array.isArray(parts)||!Object.hasOwn(draftLabels,parts[1]))continue;
  const key='dt-draft:1:'+JSON.stringify([...prefix,...parts]);
  const row=draftRows.get(key),remote=result[slot];
  if(row?.dirty||row?.base===remote?.revision||draftInUse(key))continue;
  acceptDraft(key,remote);
  if(parts[1]==='chat')redrawChat=true;
 }
 if(redrawChat&&view==='chat'&&!dlg.open&&!document.activeElement?.closest('[data-chat-compose]'))render();
 draftLastPull=Date.now();
}
async function syncDrafts(pull=true){
 if(!syncLink)return;
 if(draftRunning){
  await draftRunning;
  const pending=[...draftRows.values()].some(r=>r.dirty&&!r.conflict&&!r.error);
  if((pull&&Date.now()-draftLastPull>1000)||pending)return syncDrafts(pull);
  return;
 }
 draftRunning=(async()=>{
  draftError='';
  try{
   for(const [key] of [...draftRows]){
    const row=draftRows.get(key);
    if(row?.dirty&&!row.conflict){
     try{await uploadDraft(key,row);}catch(err){
      if(!err.message.includes('2 МиБ'))throw err;
      if(row===draftRows.get(key))keepDraftRow(key,{...row,error:err.message});
     }
    }
   }
   if(pull)await pullDrafts();
  }catch(err){
   draftError=err.message.includes('drafts.sql')||err.message.includes('2 МиБ')?err.message:'Нет связи с черновиками. Повторим синхронизацию автоматически.';
  }
 })();
 try{await draftRunning;}finally{
  draftRunning=null;updateDraftIndicators();
  if(dlg.open&&dialogKind==='draft-center')paintDraftCenter();
 }
}
async function initDraftSync(){
 const keys=draftKeys();
 try{for(const k of Object.keys(sessionStorage))if(k.startsWith('dt-sync:dt-draft:1:'))keys.add(k.slice(8));}catch{}
 for(const key of keys){
  const parts=draftParts(key);if(!parts||!Object.hasOwn(draftLabels,parts[1]))continue;
  let row;try{row=JSON.parse(sessionStorage.getItem(draftMetaKey(key)));}catch{}
  if(row&&(row.deleted||readDraft(key)))draftRows.set(key,row);
  else if(readDraft(key))draftChanged(key,readDraft(key));
 }
 if(!syncLink)return;
 dlg.addEventListener('close',()=>{
  if([...draftRows.values()].some(row=>row.dirty&&!row.conflict&&!row.error))scheduleDraftUpload(0);
 });
 const resume=()=>{if(!document.hidden)syncDrafts();};
 window.addEventListener('online',resume);
 window.addEventListener('focus',resume);
 document.addEventListener('visibilitychange',()=>document.hidden?syncDrafts(false):resume());
 window.addEventListener('beforeunload',ev=>{
  if([...draftRows.values()].some(r=>r.dirty)){
   ev.preventDefault();ev.returnValue='';
  }
 });
 setInterval(resume,30000);
 // A missing migration or slow connection must not block opening the workspace.
 await Promise.race([syncDrafts(),new Promise(resolve=>setTimeout(resolve,2000))]);
}
