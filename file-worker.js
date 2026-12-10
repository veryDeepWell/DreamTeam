'use strict';
importScripts('./file-parsers.js');
self.onmessage=async({data})=>{
 try{
  const {kind,buffer,options={}}=data,bytes=new Uint8Array(buffer);let result;
  if(kind==='csv'){
   const decoded=fileDecodeText(bytes,options.encoding||'auto'),delimiter=options.delimiter||fileCsvDelimiter(decoded.text),parsed=fileCsvRows(decoded.text,delimiter,Math.min(20000,(options.limit||200)+(options.start||1)-1));result={kind,encoding:decoded.encoding,delimiter,...parsed};
  }else if(['xlsx','xls','ods'].includes(kind)){
   if(bytes[0]===80&&bytes[1]===75)fileCheckOfficeZip(bytes);else if(kind!=='xls'||bytes[0]!==208||bytes[1]!==207)throw Error('Сигнатура не соответствует таблице.');
   importScripts('./vendor/xlsx-0.20.3.min.js');
   const limit=options.limit||200,workbook=XLSX.read(bytes,{type:'array',cellFormula:true,cellHTML:false,cellNF:true,cellText:true,cellDates:false,bookVBA:false,bookDeps:false,sheetRows:limit+1}),names=workbook.SheetNames;
   if(!names.length||names.length>256)throw Error('Некорректное число листов.');const name=names.includes(options.sheet)?options.sheet:names[0],sheet=workbook.Sheets[name],range=XLSX.utils.decode_range(sheet['!ref']||'A1'),full=XLSX.utils.decode_range(sheet['!fullref']||sheet['!ref']||'A1'),rows=[];
   for(let r=range.s.r;r<=Math.min(range.e.r,range.s.r+limit-1);r++){const cells=[];for(let col=range.s.c;col<=Math.min(range.e.c,range.s.c+199);col++){const address=XLSX.utils.encode_cell({r,c:col}),cell=sheet[address];cells.push({address,text:cell?.w??(cell?.v===undefined?(cell?.f?'='+cell.f:''):String(cell.v)),type:cell?.t==='n'&&cell.z&&XLSX.SSF.is_date(cell.z)?'date':cell?.t||'',value:cell?.v===undefined?'':String(cell.v),formula:cell?.f||'',noCache:Boolean(cell?.f&&cell.v===undefined)});}rows.push({number:r+1,cells});}
   result={kind:'workbook',names,sheet:name,rows,totalRows:full.e.r+1,hasMore:full.e.r>=range.s.r+limit,truncatedColumns:range.e.c-range.s.c+1>200,date1904:Boolean(workbook.Workbook?.WBProps?.date1904)};
  }else if(kind==='docx'){
   const zip=fileCheckOfficeZip(bytes);if(!zip.entries.some(e=>e.name==='word/document.xml'))throw Error('В контейнере нет документа Word.');
   importScripts('./vendor/mammoth-1.13.1.min.js');let images=0,imageBytes=0;
   const converted=await mammoth.convertToHtml({arrayBuffer:buffer},{includeEmbeddedStyleMap:false,externalFileAccess:false,convertImage:mammoth.images.imgElement(async image=>{if(!/^image\/(png|jpeg|gif|webp)$/.test(image.contentType))return {src:''};if(++images>50)throw Error('В документе больше 50 изображений.');const base64=await image.read('base64');imageBytes+=base64.length;if(imageBytes>8*1024*1024)throw Error('Изображения документа превышают лимит просмотра.');return {src:'data:'+image.contentType+';base64,'+base64};})});
   if(converted.value.length>10*1024*1024)throw Error('Результат просмотра слишком велик.');result={kind,html:converted.value,messages:converted.messages.slice(0,20).map(m=>m.message)};
  }else if(kind==='psd'){
   const v=new DataView(buffer);if(bytes.length<26||String.fromCharCode(...bytes.slice(0,4))!=='8BPS'||v.getUint16(4)!==1)throw Error('Сигнатура не соответствует PSD версии 1.');
   const height=v.getUint32(14),width=v.getUint32(18);if(!width||!height||width*height>16000000)throw Error('Лимит PSD — 16 миллионов пикселей.');if(v.getUint16(22)!==8||v.getUint16(24)!==3)throw Error('Локальный просмотр PSD поддерживает RGB, 8 бит на канал.');
   importScripts('./vendor/ag-psd-34.2.5.min.js');agPsd.initializeCanvas((w,h)=>new OffscreenCanvas(w,h));
   const psd=agPsd.readPsd(bytes,{skipLayerImageData:true,skipThumbnail:true,skipLinkedFilesData:true,imageResourcesWhitelist:[],useImageData:true,totalMemoryLimit:128*1024*1024});
   if(!psd.imageData)throw Error('В PSD нет доступного композитного изображения.');
   const layers=[];const walk=(children,depth=0)=>{if(depth>50)throw Error('Слишком глубокое дерево слоёв.');for(const layer of children||[]){if(layers.length>=2000)throw Error('В PSD больше 2000 слоёв.');layers.push({name:layer.name||'Без имени',depth,hidden:Boolean(layer.hidden),group:Boolean(layer.children),opacity:layer.opacity??1});walk(layer.children,depth+1);}};walk(psd.children);
   result={kind,width,height,layers,pixels:psd.imageData.data};
  }else if(kind==='zip')result={kind,...fileZipDirectory(bytes)};
  else throw Error('Нет локального обработчика формата.');
  self.postMessage({ok:true,result},result.pixels?[result.pixels.buffer]:[]);
 }catch(error){self.postMessage({ok:false,error:error.message||'Не удалось прочитать файл.'});}
};
