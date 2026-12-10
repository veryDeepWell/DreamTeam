'use strict';
// Pure bounded parsers shared by the worker and tests. No DOM, network or file access.
function fileDecodeText(bytes,encoding='auto'){
 let used=encoding;if(used==='auto'){try{return {text:new TextDecoder('utf-8',{fatal:true}).decode(bytes).replace(/^\uFEFF/,''),encoding:'utf-8'};}catch{used='windows-1251';}}
 return {text:new TextDecoder(used,{fatal:true}).decode(bytes).replace(/^\uFEFF/,''),encoding:used};
}
function fileCsvRows(text,delimiter,limit=200){
 if(![';',',','\t','|'].includes(delimiter))throw Error('Неизвестный разделитель.');if(!Number.isInteger(limit)||limit<1||limit>20000)throw Error('Лимит таблицы — 20000 строк.');
 const rows=[];let row=[],cell='',quoted=false,closed=false,started=false;
 const push=()=>{row.push(cell);if(row.length>512)throw Error('В таблице больше 512 столбцов.');cell='';closed=false;};
 for(let i=0;i<text.length;i++){
  const char=text[i];started=true;
  if(quoted){if(char==='"'){if(text[i+1]==='"'){cell+='"';i++;}else{quoted=false;closed=true;}}else cell+=char;continue;}
  if(char==='"'&&!cell&&!closed){quoted=true;continue;}
  if(char===delimiter){push();continue;}
  if(char==='\r'||char==='\n'){if(char==='\r'&&text[i+1]==='\n')i++;push();rows.push(row);row=[];started=false;if(rows.length===limit)return {rows,hasMore:i+1<text.length};continue;}
  if(closed)throw Error('Лишний символ после закрывающей кавычки: строка '+(rows.length+1));if(char==='"')throw Error('Кавычка внутри неэкранированного поля: строка '+(rows.length+1));cell+=char;
 }
 if(quoted)throw Error('Незакрытые кавычки: строка '+(rows.length+1));if(started||row.length||cell){push();rows.push(row);}return {rows,hasMore:false};
}
function fileCsvDelimiter(text){let best=';',score=-Infinity;for(const sep of [';',',','\t','|']){try{const rows=fileCsvRows(text,sep,20).rows.filter(r=>r.some(Boolean)),widths=rows.map(r=>r.length),width=widths[0]||1,value=width>1?width*widths.filter(w=>w===width).length/(widths.length||1):0;if(value>score){score=value;best=sep;}}catch{}}return best;}
function fileZipDirectory(bytes){
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),read=(at,size)=>{if(at<0||at+size>bytes.length)throw Error('Повреждён контейнер ZIP.');return size===4?view.getUint32(at,true):view.getUint16(at,true);};
 let end=-1;for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--)if(read(i,4)===0x06054b50&&i+22+read(i+20,2)===bytes.length){end=i;break;}
 if(end<0)throw Error('Файл не является поддержанным ZIP-контейнером.');
 const count=read(end+10,2),size=read(end+12,4),offset=read(end+16,4);if(read(end+4,2)||read(end+6,2)||count!==read(end+8,2)||count===65535||offset===0xffffffff)throw Error('ZIP64 и составные ZIP пока не поддерживаются.');
 if(count>2000||offset+size>end)throw Error('Превышен лимит или повреждён каталог ZIP.');const entries=[];let at=offset,total=0;
 for(let i=0;i<count;i++){
  if(read(at,4)!==0x02014b50)throw Error('Повреждён каталог ZIP.');const flags=read(at+8,2),compressed=read(at+20,4),uncompressed=read(at+24,4),nameLength=read(at+28,2),extra=read(at+30,2),comment=read(at+32,2),local=read(at+42,4);
  if(at+46+nameLength+extra+comment>offset+size||local>=offset||read(local,4)!==0x04034b50)throw Error('Повреждена запись ZIP.');
  const localStart=local+30+read(local+26,2)+read(local+28,2);if(localStart+compressed>offset)throw Error('Повреждены данные ZIP.');
  const name=new TextDecoder(flags&2048?'utf-8':'ibm866').decode(bytes.subarray(at+46,at+46+nameLength));total+=uncompressed;
  entries.push({name,compressed,size:uncompressed,encrypted:Boolean(flags&1),method:read(at+10,2)});at+=46+nameLength+extra+comment;
 }
 if(at!==offset+size)throw Error('Размер каталога ZIP не совпадает.');return {entries,total};
}
function fileCheckOfficeZip(bytes){const zip=fileZipDirectory(bytes);if(zip.entries.some(e=>e.encrypted))throw Error('Контейнер защищён паролем. Локальный просмотр недоступен.');if(zip.total>32*1024*1024||zip.entries.some(e=>e.size>16*1024*1024||e.size>Math.max(1,e.compressed)*500))throw Error('Распакованный документ превышает лимит локального просмотра.');return zip;}
