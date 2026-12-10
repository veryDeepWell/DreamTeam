'use strict';
// Persistence boundary. UI uses this contract; domain commands never access DOM or storage.
// A future remote adapter must provide authentication, authorization, idempotency and cursor queries.
function createChatRepository({getModel,transact}){
 const write=async command=>{let value;try{const ok=await transact(model=>{value=command(model);});return {ok:Boolean(ok),value:ok?value:null};}catch(error){return {ok:false,value:null,error:{message:error.message||'Не удалось сохранить изменение.'}};}};
 return {mode:'local',capabilities:Object.freeze({delivery:false,presence:false,push:false}),
  query:options=>queryChat(getModel(),options),
  create:(command,actor)=>write(model=>createChatMessage(model,command,actor)),
  edit:(id,change,expected,actor)=>write(model=>editChatMessage(model,id,change,expected,actor)),
  reaction:(id,emoji,active,actor)=>write(model=>setChatReaction(model,id,emoji,active,actor)),
  pin:(id,active,actor)=>write(model=>setChatPinned(model,id,active,actor)),
  channel:(folderId,value,expected)=>write(model=>commitChatChannel(model,folderId,value,expected)),
  files:(folderId,files,actor)=>write(model=>{if(!model.folders.some(f=>f.id===folderId)||!model.people.some(p=>p.id===actor)||files.length>10||files.reduce((n,f)=>n+f.size,0)>3500000)throw Error('Проверьте папку и размер загрузки.');for(const f of files)if(f.folder!==folderId||f.versionOwner!==actor||f.size>FILE_MAX_BYTES||!validFileRecord(f,model.people)||lifeLookup(model,f.id))throw Error('Некорректный файл вложения.');model.files.push(...structuredClone(files));return files.map(f=>({fileId:f.id,versionId:f.versionId}));}),
  read:(folderId,channelId,actor,cursor)=>write(model=>markChatRead(model,folderId,channelId,actor,cursor))
 };
}
