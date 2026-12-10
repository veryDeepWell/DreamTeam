'use strict';
const FILE_MAX_BYTES=1500000,FILE_MAX_VERSIONS=100;
function validFilePayload(f){return !!f&&typeof f.title==='string'&&!!f.title.trim()&&f.title.length<=1000&&typeof f.mime==='string'&&(Object.hasOwn(assetPaths,f.asset)||(Number.isSafeInteger(f.size)&&f.size>=0&&typeof f.base64==='string'&&f.base64.length===4*Math.ceil(f.size/3)&&/^[A-Za-z0-9+/]*={0,2}$/.test(f.base64)&&f.base64.length/4*3-(f.base64.endsWith('==')?2:f.base64.endsWith('=')?1:0)===f.size));}
function validFileRecord(f,people){
 if(!validFilePayload(f))return false;if(f.fileRevision===undefined)return f.versions===undefined&&f.versionId===undefined;
 const meta=v=>typeof v.id==='string'&&/^[-a-zA-Z0-9_]{1,140}$/.test(v.id)&&Number.isFinite(v.at)&&v.at>=0&&typeof v.owner==='string'&&(v.owner===''||people.some(p=>p.id===v.owner));
 if(!Number.isSafeInteger(f.fileRevision)||f.fileRevision<1||!meta({id:f.versionId,at:f.versionAt,owner:f.versionOwner})||!Array.isArray(f.versions)||f.versions.length>FILE_MAX_VERSIONS)return false;
 const ids=new Set([f.versionId]);for(const v of f.versions){if(!v||!validFilePayload(v)||!meta(v)||ids.has(v.id)||typeof v.reason!=='string'||v.reason.length>500)return false;ids.add(v.id);}return true;
}
function fileSnapshot(f){const out={id:f.versionId||'original-'+f.id,at:f.versionAt||0,owner:f.versionOwner||'',reason:f.versionReason||'Исходная версия',title:f.title,mime:f.mime};if(Object.hasOwn(assetPaths,f.asset))out.asset=f.asset;else Object.assign(out,{size:f.size,base64:f.base64});return out;}
function fileVersions(f){return [fileSnapshot(f),...(f.versions||[]).slice().reverse()];}
function fileVersion(f,id){return fileVersions(f).find(v=>v.id===id);}
function fileEditToken(f){return {folder:f.folder,revision:f.fileRevision||0,versionId:f.versionId||'',base64:f.base64,asset:f.asset,title:f.title,life:f.lifecycleRev||0};}
function assertFileToken(f,expected){
 requireActive(f);if(!expected||f.folder!==expected.folder)throw Error('Файл перемещён. Откройте редактор заново.');
 const now=fileEditToken(f);if(Object.keys(now).some(k=>now[k]!==expected[k]))throw Error('Файл изменился в другой вкладке. Сохраните свои правки и откройте актуальную версию.');
}
function commitFileVersion(model,id,payload,expected,owner,reason='Новая версия',at=Date.now()){
 const f=model.files.find(f=>f.id===id);if(!f)throw Error('Файл удалён.');assertFileToken(f,expected);
 if(!validFilePayload(payload))throw Error('Некорректное содержимое файла.');if((payload.size||0)>FILE_MAX_BYTES)throw Error('Лимит локального файла — 1,5 МБ.');
 if(!model.people.some(p=>p.id===owner))throw Error('Участник отсутствует.');if((f.versions||[]).length>=FILE_MAX_VERSIONS)throw Error('Достигнут предел 100 предыдущих версий. Сохраните копию пространства.');
 if(payload.title===f.title&&payload.mime===f.mime&&payload.base64===f.base64&&payload.asset===f.asset)return f;
 const previous=fileSnapshot(f);f.versions=[...(f.versions||[]),previous];delete f.asset;delete f.base64;delete f.size;
 Object.assign(f,{title:payload.title,mime:payload.mime,...(Object.hasOwn(assetPaths,payload.asset)?{asset:payload.asset}:{size:payload.size,base64:payload.base64}),fileRevision:(f.fileRevision||0)+1,versionId:uid(),versionAt:at,versionOwner:owner,versionReason:reason});return f;
}
function restoreFileVersion(model,id,versionId,expected,owner){const f=model.files.find(f=>f.id===id);if(!f)throw Error('Файл удалён.');assertFileToken(f,expected);const target=fileVersion(f,versionId);if(!target)throw Error('Версия отсутствует.');return commitFileVersion(model,id,target,expected,owner,'Восстановлено из '+versionId);}
function bytesBase64(bytes){let bin='';for(let i=0;i<bytes.length;i+=8192)bin+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(bin);}
function filePayloadBytes(f){return Uint8Array.from(atob(f.base64||''),c=>c.charCodeAt(0));}
function fileExtension(name){return /\.([^.]+)$/.exec(name.toLowerCase())?.[1]||'';}
function filePreviewKind(f,bytes){
 const ext=fileExtension(f.title),starts=signature=>signature.every((v,i)=>bytes[i]===v);
 if(['docx','xlsx','xls','ods','psd','zip'].includes(ext))return ext;
 if(['csv','tsv'].includes(ext))return 'csv';
 if(starts([0x25,0x50,0x44,0x46]))return 'pdf';
 if(starts([137,80,78,71,13,10,26,10])||starts([255,216,255])||starts([71,73,70,56])||starts([66,77])||starts([0,0,1,0])||String.fromCharCode(...bytes.slice(0,4))==='RIFF'&&String.fromCharCode(...bytes.slice(8,12))==='WEBP')return 'image';
 if(/^image\/(avif)$/i.test(f.mime))return 'image';if(/^(audio|video)\/[a-z0-9.+-]+$/i.test(f.mime))return f.mime.split('/')[0];
 if(['doc','docm','rtf','odt','ppt','pptx','odp','heic','heif','tiff','tif','tga','dds'].includes(ext))return 'converter';
 if(/^text\//i.test(f.mime)||['md','json','yaml','yml','xml','html','htm','js','ts','css','cs','py','txt','log','svg','shader','sql'].includes(ext))return ext==='md'?'markdown':'text';return 'binary';
}
