'use strict';

// Keys include the workspace, login and local profile. Only the remaining
// [project, editor, ...identity] is sent to the account-scoped RPC.
const draftRows=new Map();
let draftRunning,draftError='';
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
  if(row)localStorage.setItem(draftMetaKey(key),JSON.stringify(row));
  else localStorage.removeItem(draftMetaKey(key));
  sessionStorage.removeItem(draftMetaKey(key));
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
 keepDraftRow(key,value?row:null);
 updateDraftIndicators();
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
 if(row.conflict||!row.dirty)return;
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
  // Newer local edits stay local until the next explicit send.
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
  if(row?.base===remote?.revision||draftInUse(key))continue;
  if(row?.dirty){
   if(remote||row.base)keepDraftRow(key,{...row,conflict:remote||{revision:null,content:null}});
   continue;
  }
  acceptDraft(key,remote);
  if(parts[1]==='chat')redrawChat=true;
 }
 if(redrawChat&&view==='chat'&&!dlg.open&&!document.activeElement?.closest('[data-chat-compose]'))render();
}
async function transferDraft(key=null,remove=false){
 if(!syncLink||draftRunning)return;
 draftError='';
 draftRunning=(async()=>{
  try{
   if(key===null)return await pullDrafts();
   const row=draftRows.get(key);
   if(!row||!draftParts(key))return;
   if(remove){
    const remote=await draftRpc('save',{slot:JSON.stringify(draftParts(key)),base:row.base,content:null});
    const latest=draftRows.get(key);
    if(!latest)return;
    if(remote.conflict)keepDraftRow(key,{...latest,conflict:remote});
    else if(latest.change!==row.change)keepDraftRow(key,{...latest,base:null,dirty:true});
    else acceptDraft(key,null);
   }else await uploadDraft(key,row);
  }catch(err){
   draftError=err.message.includes('drafts.sql')||err.message.includes('2 МиБ')?err.message:'Не удалось связаться с облаком. Локальная версия сохранена, повторите вручную.';
  }
 })();
 paintDraftCenter();
 try{await draftRunning;}finally{
  draftRunning=null;updateDraftIndicators();
  if(dlg.open&&dialogKind==='draft-center')paintDraftCenter();
 }
}
async function initDraftSync(){
 for(const key of draftKeys()){
  const parts=draftParts(key);if(!parts||!Object.hasOwn(draftLabels,parts[1]))continue;
  let row;try{row=JSON.parse(draftStored(draftMetaKey(key)));}catch{}
  if(!readDraft(key))continue;
  if(row&&!row.deleted)draftRows.set(key,row);
  else draftChanged(key,readDraft(key));
 }
 window.addEventListener('storage',ev=>{
  if(!ev.key?.startsWith('dt-sync:dt-draft:1:'))return;
  const key=ev.key.slice(8);if(!draftParts(key))return;
  if(ev.newValue)draftRows.set(key,JSON.parse(ev.newValue));else draftRows.delete(key);
  if(!draftInUse(key))chatDrafts.delete(key);
  updateDraftIndicators();
  if(dlg.open&&dialogKind==='draft-center')paintDraftCenter();
 });
}
