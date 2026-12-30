'use strict';
// Shared by the browser and the access gateway. Boundary selection is only
// for locality; SHA-256, not the rolling value, identifies each part.
const syncParts=(()=>{
 const gear=new Uint32Array(256);
 let seed=0x9e3779b9;
 for(let i=0;i<gear.length;i++){
  seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;
  gear[i]=seed;
 }
 const limit=40*1024*1024,maximum=6144;
 const encoder=new TextEncoder(),decoder=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
 function* split(bytes,storage=false){
  const records=storage==='records';
  const min=records?24576:storage?65536:8192,max=records?65536:storage?393216:65536,mask=records?16383:storage?131071:16383;
  let start=0,rolling=0;
  for(let i=0;i<bytes.length;i++){
   rolling=(rolling<<1)+gear[bytes[i]]|0;
   const length=i-start+1;
   // A record separator gives adjacent answers a stable boundary even in repetitive text.
   const boundary=records&&bytes[i]===125&&bytes[i+1]===44&&bytes[i+2]===123;
   if(length<min||length<max&&!boundary&&(rolling&mask)!==0)continue;
   // Never split a UTF-8 code point.
   let end=i+1;
   while(end<bytes.length&&(bytes[end]&192)===128)end--;
   yield bytes.subarray(start,end);
   start=end;i=end-1;rolling=0;
  }
  if(start<bytes.length)yield bytes.subarray(start);
 }
 async function index(model,hash){
  const keys=[],chunks=new Map();
  let total=0;
  for(const [k,v] of Object.entries(model)){
   if(v===undefined)continue;
   const bytes=encoder.encode((keys.length?',':'{')+JSON.stringify(k)+':'+JSON.stringify(v));
   total+=bytes.length;
   if(total+1>limit)throw Error('DT_SIZE');
   const parts=[];
   for(const bytesPart of split(bytes)){
    const text=decoder.decode(bytesPart);
    parts.push(Promise.resolve(hash(text)).then(key=>[key,text]));
   }
   for(const [key,text] of await Promise.all(parts)){
    keys.push(key);chunks.set(key,text);
   }
  }
  return {keys,chunks};
 }
 function diff(current,known){
  if(!Array.isArray(known)||known.length>maximum)throw Error('DT_INVALID');
  const have=new Set(known);
  return {keys:current.keys,parts:[...current.chunks].filter(([key])=>!have.has(key))};
 }
 // Only download responses can refer to the exact manifest from this request.
 // Never resolve an upload by position in a potentially different server view.
 function compact(current,known){
  const patch=diff(current,known);
  const position=new Map(known.map((key,i)=>[key,i]));
  patch.keys=patch.keys.map(key=>position.get(key)??key);
  return patch;
 }
 function expand(patch,known){
  if(!Array.isArray(patch?.keys)||patch.keys.length>maximum)throw Error('DT_INVALID');
  return {...patch,keys:patch.keys.map(key=>typeof key==='number'?known[key]:key)};
 }
 async function apply(base,patch,hash){
  if(!Array.isArray(patch?.keys)||patch.keys.length>maximum||!Array.isArray(patch.parts)||patch.parts.length>patch.keys.length)throw Error('DT_INVALID');
  const needed=new Set(patch.keys),extra=new Map();
  let size=1;
  for(const pair of patch.parts){
   if(!Array.isArray(pair)||pair.length!==2)throw Error('DT_INVALID');
   const [key,text]=pair;
   if(typeof text!=='string'||text.length>65536||!needed.has(key)||extra.has(key)||await hash(text)!==key)throw Error('DT_INVALID');
   extra.set(key,text);
  }
  const result=[],lengths=new Map();
  for(const key of patch.keys){
   const text=extra.get(key)??base.chunks.get(key);
   if(text===undefined)throw Error('DT_BASE_MISS');
   if(!lengths.has(key))lengths.set(key,encoder.encode(text).length);
   size+=lengths.get(key);
   if(size>limit)throw Error('DT_SIZE');
   result.push(text);
  }
  try{return JSON.parse(result.join('')+'}');}catch{throw Error('DT_INVALID');}
 }
 // Questions, answers and other project tools are edited often. Give them
 // smaller parts, but keep the bulk storage profile for binary attachments.
 function storage(bytes,key){
  return split(bytes,key==='projects'&&bytes.length<=16*1024*1024?'records':true);
 }
 return {index,diff,apply,split,compact,expand,storage};
})();
