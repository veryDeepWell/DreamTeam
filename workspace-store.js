'use strict';
const WORKSPACE_DATABASE='dreamteam.workspace',WORKSPACE_DATABASE_VERSION=2,WORKSPACE_SIGNAL_KEY='dreamteam.workspace.changed.v1';
const WORKSPACE_IMPORT_MAX_BYTES=100*1024*1024;
function createWorkspaceStore({databaseName=WORKSPACE_DATABASE,indexedDB,legacyStorage,legacyKey=STORAGE_KEY,validate,migrate,locks=globalThis.navigator?.locks,channelFactory=name=>globalThis.BroadcastChannel?new BroadcastChannel(name):null}={}){
 let connection=null,opening=null,revision=0,closed=false,legacyConflict=false,legacyUnavailable=false,channel=null;try{indexedDB??=globalThis.indexedDB;}catch{}try{legacyStorage??=globalThis.localStorage;}catch{legacyUnavailable=true;}try{channel=channelFactory(databaseName+'.changes');}catch{}
 const listeners=new Set(),source=globalThis.crypto?.randomUUID?.()||Math.random().toString(36).slice(2);
 const pointer={format:'dreamteam-indexeddb-pointer',version:1,database:databaseName};
 const valid=payload=>{if(!validate?.(payload))throw Error('Сохранённое пространство повреждено или имеет неподдержанный формат.');};
 const isPointer=raw=>{try{const p=JSON.parse(raw);return p?.format===pointer.format&&p.version===1&&p.database===databaseName;}catch{return false;}};
 function open(){
  if(closed)return Promise.reject(Error('Хранилище закрыто.'));if(connection)return Promise.resolve(connection);if(opening)return opening;
  opening=new Promise((resolve,reject)=>{if(!indexedDB){reject(Error('Браузер не предоставляет IndexedDB. Откройте приложение в обычном окне с разрешённым хранилищем.'));return;}let settled=false;const request=indexedDB.open(databaseName,WORKSPACE_DATABASE_VERSION),fail=error=>{if(!settled){settled=true;reject(error);}};
   request.onupgradeneeded=()=>{if(settled){request.transaction.abort();return;}for(const name of ['workspace','backups'])if(!request.result.objectStoreNames.contains(name))request.result.createObjectStore(name);};
   request.onerror=()=>fail(request.error||Error('Не удалось открыть IndexedDB.'));request.onblocked=()=>fail(Error('Обновление базы заблокировано другой вкладкой. Закройте старые вкладки DreamTeam и повторите открытие.'));
   request.onsuccess=()=>{if(settled||closed){request.result.close();return;}settled=true;connection=request.result;connection.onversionchange=()=>{connection.close();connection=null;opening=null;};resolve(connection);};
  }).catch(error=>{opening=null;throw error;});return opening;
 }
 async function get(name,key){const db=await open();return new Promise((resolve,reject)=>{const tx=db.transaction(name,'readonly'),request=tx.objectStore(name).get(key);let value;request.onsuccess=()=>value=request.result;tx.oncomplete=()=>resolve(value);tx.onabort=()=>reject(tx.error||Error('Чтение базы прервано.'));tx.onerror=()=>{};});}
 async function read({unchecked=false}={}){const record=await get('workspace','current');if(!record)throw Error('В IndexedDB не найдено пространство.');revision=Math.max(revision,Number.isSafeInteger(record.revision)?record.revision:0);if(!unchecked){if(!Number.isSafeInteger(record.revision)||record.revision<1)throw Error('Повреждена редакция локальной базы.');valid(record.payload);}return record;}
 function changed(record){revision=Math.max(revision,record.revision);const event={database:databaseName,source,revision:record.revision};try{channel?.postMessage(event);}catch{}try{legacyStorage?.setItem(WORKSPACE_SIGNAL_KEY,JSON.stringify(event));}catch{/* The database commit remains durable if the notification channel is unavailable. */}}
 function receive(event){if(!event||event.database!==databaseName||event.source===source||!Number.isSafeInteger(event.revision)||event.revision<=revision)return;for(const listener of listeners)listener(event);}
 if(channel)channel.onmessage=event=>receive(event.data);
 const storageListener=event=>{if(event.key===WORKSPACE_SIGNAL_KEY){try{receive(JSON.parse(event.newValue));}catch{}}if(event.key===legacyKey&&event.newValue&&!isPointer(event.newValue)){legacyConflict=true;for(const listener of listeners)listener({legacy:true});}};
 globalThis.addEventListener?.('storage',storageListener);
 async function transact(mutator,{allowDamaged=false}={}){
  const db=await open();return new Promise((resolve,reject)=>{const tx=db.transaction('workspace','readwrite',{durability:'strict'}),store=tx.objectStore('workspace'),request=store.get('current');let next,failure;
   request.onsuccess=()=>{try{const old=request.result,previousRevision=Number.isSafeInteger(old?.revision)&&old.revision>=0?old.revision:0;if(!allowDamaged){if(!old)throw Error('Пространство ещё не открыто.');if(previousRevision<1)throw Error('Повреждена редакция локальной базы.');valid(old.payload);}const info={revision:previousRevision,review:allowDamaged?undefined:old?.review};const payload=mutator(old?.payload?structuredClone(old.payload):null,info);if(payload?.then)throw Error('Изменение пространства должно быть синхронным внутри транзакции.');valid(payload);next={revision:previousRevision+1,payload,updatedAt:Date.now()};if(info.review)next.review=info.review;if(info.syncBase)store.put(info.syncBase,'syncBase');store.put(next,'current');}catch(error){failure=error;tx.abort();}};
   tx.oncomplete=()=>{changed(next);resolve(next);};tx.onabort=()=>reject(failure||tx.error||Error('Запись локальной базы прервана.'));tx.onerror=()=>{};
  });
 }
 async function initialize(seedPayload){
  const work=async()=>{
   const db=await open(),existing=await get('workspace','current');if(existing){const record=await read();try{const raw=legacyStorage?.getItem(legacyKey);if(raw&&!isPointer(raw)){const backup=await get('backups','localStorage-v1');legacyConflict=backup?.raw!==raw;if(!legacyConflict)try{legacyStorage.setItem(legacyKey,JSON.stringify(pointer));}catch{}}}catch{}return {...record,migrated:false};}
   let raw;try{if(legacyUnavailable)throw Error('Storage access');raw=legacyStorage?.getItem(legacyKey)||null;}catch{throw Error('Не удалось прочитать прежнее хранилище. Старые данные не заменены.');}
   if(raw&&isPointer(raw))throw Error('Найдена ссылка на IndexedDB, но сама база отсутствует. Импортируйте сохранённую JSON-копию.');
   let payload;try{payload=raw?migrate(JSON.parse(raw)):seedPayload;valid(payload);}catch(error){throw Error('Прежняя копия не перенесена: '+error.message);}
   const record=await new Promise((resolve,reject)=>{const tx=db.transaction(['workspace','backups'],'readwrite',{durability:'strict'}),store=tx.objectStore('workspace'),request=store.get('current');let result,failure;
    request.onsuccess=()=>{try{if(request.result){valid(request.result.payload);result=request.result;return;}result={revision:1,payload,updatedAt:Date.now()};if(raw)tx.objectStore('backups').put({raw,createdAt:Date.now()},'localStorage-v1');store.put(result,'current');}catch(error){failure=error;tx.abort();}};
    tx.oncomplete=()=>resolve(result);tx.onabort=()=>reject(failure||tx.error||Error('Перенос в IndexedDB не завершён.'));tx.onerror=()=>{};
   });
   const verified=await read(),backup=raw?await get('backups','localStorage-v1'):null;if(raw&&backup?.raw!==raw)throw Error('Не удалось проверить резервную копию. Прежний JSON оставлен на месте.');
   try{const current=legacyStorage?.getItem(legacyKey)||null;if(current===raw)legacyStorage?.setItem(legacyKey,JSON.stringify(pointer));else if(!isPointer(current))legacyConflict=true;}catch{/* The verified legacy backup and workspace remain in IndexedDB. */}
   changed(record);return {...verified,migrated:Boolean(raw)};
  };
  return locks?.request?await locks.request(legacyKey,work):work();
 }
 // A successful push only advances the baseline. Avoid rewriting the active workspace
 // or notifying other tabs of an edit that did not happen.
 async function confirmSync(base){
  const db=await open();
  return new Promise((resolve,reject)=>{
   const tx=db.transaction('workspace','readwrite'),store=tx.objectStore('workspace'),get=store.get('syncBase');
   get.onsuccess=()=>{if(!get.result||get.result.revision<=base.revision)store.put(base,'syncBase');};
   tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error||Error('Не удалось сохранить состояние синхронизации.'));
  });
 }
 const api={open,initialize,read,transact,confirmSync,syncBase:()=>get('workspace','syncBase'),replace:payload=>api.transact(()=>payload,{allowDamaged:true}),backup:()=>get('backups','localStorage-v1'),subscribe(listener){listeners.add(listener);return()=>listeners.delete(listener);},get revision(){return revision;},get legacyConflict(){return legacyConflict;},isPointer,close(){closed=true;connection?.close();connection=null;channel?.close();globalThis.removeEventListener?.('storage',storageListener);listeners.clear();}};return api;
}
