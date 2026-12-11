'use strict';
// The exchange scene is a detached, visible snapshot, never the live workspace.
const canvasExchangeColors={mint:'#b6ceaa',violet:'#bfb2ce',peach:'#d9b497'};
const canvasExchangeRaster=/^data:(image\/(?:png|jpeg|webp|gif|avif|bmp));base64,([A-Za-z0-9+/]*={0,2})$/;
function canvasExchangeScene(model,fid,ids,sizes=new Map()){
 const wanted=ids?new Set(canvasMovePlan(model,fid,ids).map(p=>p.id)):null;
 const notes=canvasSceneNotes(model,fid).filter(n=>!wanted||wanted.has(n.id)).map(n=>({...structuredClone(n),...(!n.canvasKind?(sizes.get(n.id)||canvasElementSize(n)):{})}));
 if(!notes.length)throw Error('В выбранной области нет видимых объектов.');
 const records=new Map(notes.map(n=>[n.id,n])),snapshot=structuredClone(model);snapshot.notes=snapshot.notes.map(n=>records.get(n.id)||n);
 return {model:snapshot,fid,notes,sizes:new Map(notes.map(n=>[n.id,{width:n.width,height:n.height}])),warnings:[]};
}
function canvasExchangeImage(scene,n){
 if(canvasDrtmReferenceMissing(n,'imageFile'))return '';const f=scene.model.files.find(f=>f.id===n.imageFile&&isActive(f)),v=f&&fileVersion(f,n.imageVersion);
 return v&&canvasExchangeRaster.test('data:'+v.mime+';base64,'+v.base64)?'data:'+v.mime+';base64,'+v.base64:'';
}
function canvasExchangeBounds(scene,padding=24){
 const bounds=scene.notes.map(n=>canvasElementBounds(scene.model,n,scene.sizes));
 const x=Math.min(...bounds.map(b=>b.x))-padding,y=Math.min(...bounds.map(b=>b.y))-padding;
 const width=Math.max(...bounds.map(b=>b.x+b.width))+padding-x,height=Math.max(...bounds.map(b=>b.y+b.height))+padding-y;
 if(![x,y,width,height].every(Number.isFinite)||width<=0||height<=0)throw Error('Некорректные границы снимка.');
 return {x,y,width,height};
}
function canvasExchangeWarning(warnings,n,message){warnings.push((n.title||n.id||'Элемент').slice(0,100)+': '+message);}
function canvasExcalExport(scene){
 const elements=[],files={},imageIds=new Map(),warnings=[...scene.warnings],ids=new Set(scene.notes.map(n=>n.id)),groups=canvasGroupMap(scene.model,scene.fid);
 let serial=0;const usedIds=new Set(ids),extraId=()=>{let id;do{id='dt-label-'+(++serial);}while(usedIds.has(id));usedIds.add(id);return id;};
 const base=(n,type)=>({id:n.id,type,x:n.x,y:n.y,width:n.width,height:n.height,angle:(n.rotation||0)*Math.PI/180,strokeColor:n.stroke||'#364330',backgroundColor:canvasExchangeColors[n.color],fillStyle:'solid',strokeWidth:n.strokeWidth||2,strokeStyle:'solid',roughness:0,opacity:100,roundness:null,seed:1,version:1,versionNonce:0,index:null,isDeleted:false,groupIds:canvasGroupPathFrom(groups,n.canvasGroup).reverse(),frameId:ids.has(n.canvasFrame)?n.canvasFrame:null,boundElements:null,updated:0,created:null,link:null,locked:canvasEffectiveFlag(scene.model,n,'locked')});
 for(const n of scene.notes){
  let type=({rect:'rectangle',ellipse:'ellipse',diamond:'diamond',frame:'frame',line:'line',draw:'freedraw',arrow:'arrow',image:'image'})[n.canvasKind]||'rectangle',out=base(n,type);
  if(n.canvasKind==='image'){
   const dataURL=canvasExchangeImage(scene,n);if(!dataURL){canvasExchangeWarning(warnings,n,'изображение недоступно; экспортирована подписанная рамка.');out.type='rectangle';}
   else{const key=boardStamp([n.imageFile,n.imageVersion]);if(!imageIds.has(key))imageIds.set(key,'image-'+n.id);const fileId=imageIds.get(key);files[fileId]={id:fileId,mimeType:dataURL.match(canvasExchangeRaster)[1],dataURL,created:0};Object.assign(out,{fileId,status:'saved',scale:[1,1],crop:null});}
  }
  if(type==='ellipse')out.arc=null;
  if(type==='frame'){out.name=n.title;if(n.canvasFrame){out.frameId=null;canvasExchangeWarning(warnings,n,'вложенный фрейм экспортирован как самостоятельный фрейм.');}}
  if(type==='arrow'){
   const g=canvasArrowGeometry(scene.model,n,scene.sizes),center={x:n.x+n.width/2,y:n.y+n.height/2},a=canvasRotatePoint({x:g.x+g.a.x,y:g.y+g.a.y},center,n.rotation||0),b=canvasRotatePoint({x:g.x+g.b.x,y:g.y+g.b.y},center,n.rotation||0);Object.assign(out,{x:a.x,y:a.y,angle:0,width:Math.abs(b.x-a.x),height:Math.abs(b.y-a.y),points:[[0,0],[b.x-a.x,b.y-a.y]],startBinding:null,endBinding:null,startArrowhead:null,endArrowhead:'arrow',elbowed:false});
   if(n.arrowFrom||n.arrowTo)canvasExchangeWarning(warnings,n,'привязки стрелки заменены видимыми координатами концов.');
  }
  if(type==='line'||type==='freedraw'){
   const points=n.canvasPoints.map(p=>canvasRotatePoint({x:n.x+p[0]*n.width,y:n.y+p[1]*n.height},{x:n.x+n.width/2,y:n.y+n.height/2},n.rotation||0)),x=points[0].x,y=points[0].y;
   Object.assign(out,{x,y,angle:0,width:Math.max(...points.map(p=>p.x))-Math.min(...points.map(p=>p.x)),height:Math.max(...points.map(p=>p.y))-Math.min(...points.map(p=>p.y)),backgroundColor:'transparent',points:points.map(p=>[p.x-x,p.y-y]),...(type==='line'?{startBinding:null,endBinding:null,startArrowhead:null,endArrowhead:null}:{pressures:[],simulatePressure:true,lastCommittedPoint:null})});
  }
  if(n.canvasLayout||n.canvasSizing||n.canvasMargin||n.canvasPadding)canvasExchangeWarning(warnings,n,'компоновка и отступы заменены текущей геометрией.');
  if(n.links.length||n.body&&n.canvasKind)canvasExchangeWarning(warnings,n,'связи и описание DreamTeam не входят в обменную сцену.');
  elements.push(out);
  const text=!n.canvasKind?[n.title,n.body].filter(Boolean).join('\n'):n.title;
  if(text&&type!=='frame'&&type!=='line'&&type!=='freedraw'&&out.type!=='image'){
   const box=type==='arrow'&&(n.arrowFrom||n.arrowTo)?canvasArrowGeometry(scene.model,n,scene.sizes):n;
   const label={...base(n,'text'),id:extraId(),x:box.x+12,y:box.y+12,width:Math.max(1,box.width-24),height:Math.max(1,box.height-24),backgroundColor:'transparent',fontSize:16,fontFamily:2,baseFontSize:null,text,originalText:text,textAlign:'center',verticalAlign:'middle',containerId:out.id,autoResize:false,lineHeight:1.25};
   out.boundElements=[{id:label.id,type:'text'}];elements.push(label);
  }
 }
 if(scene.notes.some(n=>!n.canvasKind||!['image','line','draw','frame'].includes(n.canvasKind)))warnings.unshift('Шрифт и переносы подписей могут отличаться в Excalidraw.');
 return {scene:{type:'excalidraw',version:2,source:'https://excalidraw.com',elements,appState:{viewBackgroundColor:'#ffffff',gridSize:null},files},warnings};
}
function canvasExcalImport(source,fid,newId){
 if(!source||source.type!=='excalidraw'||source.version!==2||!Array.isArray(source.elements)||source.elements.length>5000)throw Error('Ожидается сцена Excalidraw v2, не более 5000 элементов.');
 const warnings=[],notes=[],files=[],groups=[],map=new Map(),created=new Set(),active=source.elements.filter(el=>el&&!el.isDeleted),byId=new Map(),groupPaths=new Map(),fileMap=new Map();
 const fresh=()=>{const id=newId();if(typeof id!=='string'||!/^[-a-zA-Z0-9_]{1,100}$/.test(id)||created.has(id))throw Error('Не удалось создать уникальные ID импорта.');created.add(id);return id;};
 for(const el of active){if(typeof el.id!=='string'||!el.id||byId.has(el.id))throw Error('Отсутствующий или повторяющийся ID элемента Excalidraw.');byId.set(el.id,el);}
 const labelMap=new Map();for(const el of active)if(el.type==='text'&&typeof el.text==='string'&&byId.has(el.containerId)&&['rectangle','ellipse','diamond','arrow'].includes(byId.get(el.containerId).type)){if(!labelMap.has(el.containerId))labelMap.set(el.containerId,[]);labelMap.get(el.containerId).push(el);}
 const isLabel=new Set([...labelMap.values()].flat().map(el=>el.id));
 const color=value=>{const hex=/^#[0-9a-f]{6}$/i.test(value||'')?value.toLowerCase():'#b6ceaa',rgb=s=>[1,3,5].map(i=>parseInt(s.slice(i,i+2),16)),v=rgb(hex);return Object.keys(canvasExchangeColors).sort((a,b)=>rgb(canvasExchangeColors[a]).reduce((s,c,i)=>s+(c-v[i])**2,0)-rgb(canvasExchangeColors[b]).reduce((s,c,i)=>s+(c-v[i])**2,0))[0];};
 for(const el of active){
  if(isLabel.has(el.id))continue;
  const kind=({rectangle:'rect',ellipse:'ellipse',diamond:'diamond',text:'',frame:'frame',line:'line',freedraw:'draw',arrow:'arrow',image:'image'})[el.type];
  if(kind===undefined||el.type==='ellipse'&&el.arc||el.type==='arrow'&&el.elbowed){canvasExchangeWarning(warnings,el,'неподдержанный тип или геометрия; пропущен.');continue;}
  if(![el.x,el.y,el.width,el.height,el.angle??0].every(Number.isFinite)||Math.max(Math.abs(el.x),Math.abs(el.y))>10000000||el.width<0||el.height<0||el.width>4000||el.height>4000){canvasExchangeWarning(warnings,el,'геометрия вне допустимого диапазона; пропущен.');continue;}
  const labels=labelMap.get(el.id)||[],text=el.type==='text'?el.text:labels.map(t=>t.text).join('\n'),title=el.type==='frame'?el.name:text;
  const n={id:fresh(),folder:fid,title:typeof title==='string'&&title.trim()?title.slice(0,10000):({line:'Линия',draw:'Рисунок',image:'Изображение',frame:'Фрейм',arrow:'Стрелка'})[kind]||'Фигура',body:'',links:[],color:color(el.backgroundColor),x:el.x,y:el.y,width:Math.max(40,el.width),height:Math.max(40,el.height),stroke:/^#[0-9a-f]{6}$/i.test(el.strokeColor||'')?el.strokeColor:'#364330',arrowBack:false,arrowDown:true};
  if(kind)n.canvasKind=kind;else{n.canvasSizing={width:'fixed',height:'fixed'};n.title=typeof text==='string'&&text.trim()?text.split('\n')[0].slice(0,1000):'Текст';n.body=typeof text==='string'?text.split('\n').slice(1).join('\n').slice(0,100000):'';}
  let angle=((el.angle||0)%(2*Math.PI))*180/Math.PI;if(angle>180)angle-=360;if(angle< -180)angle+=360;if(angle&&kind!=='frame')n.rotation=angle;
  if(kind==='frame'&&angle){canvasExchangeWarning(warnings,el,'повёрнутый фрейм не поддерживается; пропущен.');continue;}
  if(['line','draw','arrow'].includes(kind)){
   if(!Array.isArray(el.points)||el.points.length<2||el.points.length>2048||!el.points.every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite))||kind==='arrow'&&el.points.length!==2){canvasExchangeWarning(warnings,el,'неподдержанная траектория; пропущен.');continue;}
   const center={x:el.x+(Math.min(...el.points.map(p=>p[0]))+Math.max(...el.points.map(p=>p[0])))/2,y:el.y+(Math.min(...el.points.map(p=>p[1]))+Math.max(...el.points.map(p=>p[1])))/2};
   let points=el.points.map(([x,y])=>canvasRotatePoint({x:el.x+x,y:el.y+y},center,angle));delete n.rotation;
   const minX=Math.min(...points.map(p=>p.x)),minY=Math.min(...points.map(p=>p.y)),maxX=Math.max(...points.map(p=>p.x)),maxY=Math.max(...points.map(p=>p.y));
   if(!points.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y))||!points.some(p=>p.x!==points[0].x||p.y!==points[0].y)||maxX-minX>3976||maxY-minY>3976){canvasExchangeWarning(warnings,el,'траектория пуста или слишком велика; пропущен.');continue;}
   if(kind==='arrow'){
    const [a,b]=points,dx=b.x-a.x,dy=b.y-a.y;n.x=minX-12;n.y=minY-12;n.width=Math.max(40,maxX-minX+24);n.height=Math.max(40,maxY-minY+24);n.arrowBack=dx<0;n.arrowDown=dy>=0;n.arrowAxis=Math.abs(dy)<.001?'horizontal':Math.abs(dx)<.001?'vertical':'diagonal';
    if(n.arrowAxis==='horizontal')n.y=a.y-n.height/2;if(n.arrowAxis==='vertical')n.x=a.x-n.width/2;
    if(el.startBinding||el.endBinding)canvasExchangeWarning(warnings,el,'привязки стрелки заменены координатами.');
    if(el.startArrowhead||el.endArrowhead!=='arrow'||Math.abs(dx)>0&&Math.abs(dx)<16||Math.abs(dy)>0&&Math.abs(dy)<16)canvasExchangeWarning(warnings,el,'наконечник или короткая диагональ приведены к обычной стрелке.');
   }else{Object.assign(n,{x:minX,y:minY,width:Math.max(40,maxX-minX),height:Math.max(40,maxY-minY),strokeWidth:Math.min(20,Math.max(1,Number.isFinite(el.strokeWidth)?el.strokeWidth:2))});if(kind==='line'&&points.length!==2)n.canvasKind='draw';n.canvasPoints=points.map(p=>[(p.x-minX)/n.width,(p.y-minY)/n.height]);}
  }
  if(kind==='image'){
   const data=source.files&&Object.hasOwn(source.files,el.fileId)?source.files[el.fileId]:null,match=typeof data?.dataURL==='string'&&data.dataURL.match(canvasExchangeRaster),bytes=match?match[2].length/4*3-(match[2].endsWith('==')?2:match[2].endsWith('=')?1:0):0;
   if(!match||!Number.isInteger(bytes)||bytes>1500000||!bytes||el.crop||el.scale&&(!Array.isArray(el.scale)||el.scale[0]!==1||el.scale[1]!==1)){canvasExchangeWarning(warnings,el,'нужен встроенный растр до 1,5 МБ без обрезки/отражения; пропущен.');continue;}
   let f=fileMap.get(el.fileId);if(!f){f={id:fresh(),folder:fid,title:'Изображение '+(files.length+1),mime:match[1],size:bytes,base64:match[2],links:[]};fileMap.set(el.fileId,f);files.push(f);}n.imageFile=f.id;n.imageVersion='original-'+f.id;
  }
  if(el.locked)n.canvasLocked=true;
  if(el.width<40||el.height<40)canvasExchangeWarning(warnings,el,'рамка увеличена до минимальных 40 единиц.');
  if(el.link)canvasExchangeWarning(warnings,el,'внешняя ссылка не импортируется.');
  notes.push(n);map.set(el.id,n);
 }
 // Excalidraw groupIds are deepest first. Reject conflicting paths instead of
 // constructing a hierarchy which can silently regroup unrelated elements.
 const groupMap=new Map();
 for(const el of active){const n=map.get(el.id);if(!n||!Array.isArray(el.groupIds)||!el.groupIds.length)continue;
  const path=el.groupIds.slice().reverse();if(path.length>32||new Set(path).size!==path.length||path.some(id=>typeof id!=='string'||!id))throw Error('Некорректная иерархия групп Excalidraw.');
  let parent='';for(const old of path){if(groupPaths.has(old)&&groupPaths.get(old)!==parent)throw Error('Противоречивые родители группы Excalidraw.');groupPaths.set(old,parent);if(!groupMap.has(old)){const g={id:fresh(),name:'Группа '+(groups.length+1)};if(parent)g.parentId=groupMap.get(parent).id;groupMap.set(old,g);groups.push(g);}parent=old;}n.canvasGroup=groupMap.get(parent).id;
 }
 for(const el of active){const n=map.get(el.id);if(!n||!el.frameId)continue;const frame=map.get(el.frameId);if(frame?.canvasKind==='frame'&&frame.id!==n.id)n.canvasFrame=frame.id;else canvasExchangeWarning(warnings,el,'отсутствующий фрейм не назначен.');}
 // Group units cannot cross frame boundaries in DreamTeam. Keep them editable
 // as groups, detach their frame membership explicitly when necessary.
 for(const g of groups.filter(g=>!g.parentId)){const members=notes.filter(n=>{let id=n.canvasGroup;while(id){if(id===g.id)return true;id=groups.find(t=>t.id===id)?.parentId;}return false;});if(new Set(members.map(n=>n.canvasFrame||'')).size>1){for(const n of members)delete n.canvasFrame;warnings.push(g.name+': группа пересекает фреймы; принадлежность фреймам снята.');}}
 if(!notes.length)throw Error('В файле нет поддержанных элементов.');
 warnings.unshift('Шрифты, переносы и оформление приведены к возможностям DreamTeam; заливка — к трём цветам палитры.');
 return {fid,notes,files,groups,warnings};
}
function applyCanvasExcalImport(model,plan){
 const target=model.folders.find(f=>f.id===plan.fid);requireActive(target);if(!activeModules(target).includes('canvas'))throw Error('Доска недоступна.');
 const candidate=structuredClone(model),f=candidate.folders.find(f=>f.id===plan.fid),ids=new Set([...candidate.projects,...candidate.folders,...Object.values(collections).flatMap(k=>candidate[k]),...candidate.people].map(n=>n.id));
 for(const n of [...plan.notes,...plan.files]){if(ids.has(n.id))throw Error('ID импорта уже занят. Обновите отчёт.');ids.add(n.id);}
 const groupIds=new Set((f.canvasGroups||[]).map(g=>g.id));for(const g of plan.groups){if(groupIds.has(g.id))throw Error('ID группы уже занят. Обновите отчёт.');groupIds.add(g.id);}
 candidate.notes.push(...structuredClone(plan.notes));candidate.files.push(...structuredClone(plan.files));if(plan.groups.length)f.canvasGroups=[...(f.canvasGroups||[]),...structuredClone(plan.groups)];
 if(!validModel(candidate))throw Error('Сцена несовместима с моделью доски: проверьте фреймы, группы и размеры.');
 model.notes=candidate.notes;model.files=candidate.files;if(plan.groups.length)target.canvasGroups=f.canvasGroups;
}
function canvasSnapshotSvg(scene,background=true){
 const box=canvasExchangeBounds(scene),warnings=[...scene.warnings],esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c])).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,''),parts=[];
 const text=(n,value)=>{const max=Math.max(1,Math.floor((n.width-24)/8)),lines=[];for(const row of String(value).split('\n')){let rest=row;do{lines.push(rest.slice(0,max));rest=rest.slice(max);}while(rest);}const count=Math.max(1,Math.floor((n.height-24)/20)),shown=lines.slice(0,count);if(lines.length>count)shown[shown.length-1]=shown.at(-1).slice(0,-1)+'…';return `<text x="12" y="27" font-family="Arial, sans-serif" font-size="16" fill="#172015">${shown.map((s,i)=>`<tspan x="12" dy="${i?20:0}">${esc(s)}</tspan>`).join('')}</text>`;};
 for(const n of scene.notes){let content='',w=n.width,h=n.height,stroke=n.stroke||'#364330',fill=canvasExchangeColors[n.color];
  if(n.canvasKind==='image'){const src=canvasExchangeImage(scene,n);if(src)content=`<image href="${src}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid meet"/>`;else{content=`<rect width="${w}" height="${h}" fill="#dedede"/>`+text(n,'Изображение недоступно');canvasExchangeWarning(warnings,n,'изображение недоступно; показана заглушка.');}}
  else if(['line','draw'].includes(n.canvasKind))content=`<polyline points="${n.canvasPoints.map(p=>p[0]*w+','+p[1]*h).join(' ')}" fill="none" stroke="${stroke}" stroke-width="${n.strokeWidth}" stroke-linecap="round" stroke-linejoin="round"/>`;
  else if(n.canvasKind==='arrow'){const g=canvasArrowGeometry(scene.model,n,scene.sizes),a={x:g.x+g.a.x-n.x,y:g.y+g.a.y-n.y},b={x:g.x+g.b.x-n.x,y:g.y+g.b.y-n.y},angle=Math.atan2(b.y-a.y,b.x-a.x),p=t=>[b.x-12*Math.cos(angle+t),b.y-12*Math.sin(angle+t)];content=`<path d="M ${a.x} ${a.y} L ${b.x} ${b.y} M ${p(.45).join(' ')} L ${b.x} ${b.y} L ${p(-.45).join(' ')}" fill="none" stroke="${stroke}" stroke-width="2"/>`;}
  else if(n.canvasKind==='ellipse')content=`<ellipse cx="${w/2}" cy="${h/2}" rx="${w/2-3}" ry="${h/2-3}" fill="${fill}" stroke="${stroke}" stroke-width="2"/>`;
  else if(n.canvasKind==='diamond')content=`<polygon points="${w/2},3 ${w-3},${h/2} ${w/2},${h-3} 3,${h/2}" fill="${fill}" stroke="${stroke}" stroke-width="2"/>`;
  else content=`<rect x="3" y="3" width="${w-6}" height="${h-6}" rx="8" fill="${fill}" ${n.canvasKind==='frame'?'fill-opacity=".12" stroke-dasharray="10 6"':''} stroke="${stroke}" stroke-width="2"/>`;
  if(n.canvasKind==='frame')content+=text({...n,height:48},n.title);else if(n.canvasKind==='arrow'&&(n.arrowFrom||n.arrowTo)){const g=canvasArrowGeometry(scene.model,n,scene.sizes);content+=`<g transform="translate(${g.x-n.x} ${g.y-n.y})">${text({...n,width:g.width,height:g.height},n.title)}</g>`;}else if(!['image','line','draw'].includes(n.canvasKind))content+=text(n,!n.canvasKind?[n.title,n.body].filter(Boolean).join('\n'):n.title);
  parts.push(`<g transform="translate(${n.x} ${n.y}) rotate(${n.rotation||0} ${w/2} ${h/2})">${content}</g>`);
 }
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${Math.ceil(box.width)}" height="${Math.ceil(box.height)}" viewBox="${box.x} ${box.y} ${box.width} ${box.height}"><title>Снимок доски DreamTeam</title>${background?`<rect x="${box.x}" y="${box.y}" width="${box.width}" height="${box.height}" fill="#ffffff"/>`:''}${parts.join('')}</svg>`;
 return {svg,box,warnings};
}
