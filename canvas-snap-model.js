'use strict';
function canvasSnapMembers(model,folderId,kind,id){
 const records=kind==='group'?canvasGroupMembers(model,folderId,id):model.notes.filter(n=>n.folder===folderId&&n.id===id),ids=new Set(records.map(n=>n.id));
 if(kind!=='container')for(const n of records)if(n.canvasKind==='frame')for(const child of canvasFrameDescendants(model,n))ids.add(child.id);
 return model.notes.filter(n=>n.folder===folderId&&ids.has(n.id)&&isActive(n)&&!canvasEffectiveFlag(model,n,'hidden'));
}
function canvasSnapReferenceStamp(model,folderId,ref){
 const members=canvasSnapMembers(model,folderId,ref.kind,ref.id),ids=new Set(members.map(n=>n.id)),groups=new Set(ref.kind==='group'?[ref.id]:[]);
 for(const n of members){for(const id of canvasFramePath(model,n))ids.add(id);if(n.canvasGroup)groups.add(n.canvasGroup);}
 return boardStamp({notes:model.notes.filter(n=>n.folder===folderId&&ids.has(n.id)),groups:[...groups].sort().map(id=>canvasGroupStamp(model,folderId,id))});
}
function makeCanvasSnapPlan(model,folderId,members,sizes,scope='',area){
 const moving=new Set(members.map(n=>typeof n==='string'?n:n.id)),visible=canvasVisibleNotes(model,folderId),contexts=new Set(),map=canvasGroupMap(model,folderId),refs=new Map();
 for(const n of model.notes)if(moving.has(n.id))for(const id of canvasFramePath(model,n))if(!moving.has(id))contexts.add(id);
 for(const n of visible){if(moving.has(n.id)||n.canvasKind==='arrow'&&(n.arrowFrom||n.arrowTo))continue;let record=n,kind=contexts.has(n.id)?'container':'note';
  if(kind!=='container'){const ancestor=canvasFramePath(model,n).find(id=>!contexts.has(id)&&!moving.has(id));if(ancestor)record=model.notes.find(n=>n.id===ancestor);const group=canvasGroupUnitFrom(map,record,scope);if(group){kind='group';record=map.get(group);}}
  const key=kind+':'+record.id;if(refs.has(key))continue;const records=canvasSnapMembers(model,folderId,kind,record.id);if(!records.length||records.some(n=>moving.has(n.id)))continue;
  const geometry=records.filter(n=>!(n.canvasKind==='arrow'&&(n.arrowFrom||n.arrowTo)));if(!geometry.length)continue;let bounds=canvasUnionBounds(geometry.map(n=>canvasElementBounds(model,n,sizes)));if(kind==='container'&&record.canvasLayout){const p=record.canvasLayout.padding;bounds={x:record.x+p.left,y:record.y+32+p.top,width:Math.max(0,record.width-p.left-p.right),height:Math.max(0,record.height-32-p.top-p.bottom)};}
  if(area&&(bounds.x+bounds.width<area.x||bounds.y+bounds.height<area.y||bounds.x>area.x+area.width||bounds.y>area.y+area.height))continue;
  const ref={key,kind,id:record.id,bounds};ref.expected=canvasSnapReferenceStamp(model,folderId,ref);refs.set(key,ref);
 }
 return {folderId,refs:[...refs.values()].sort((a,b)=>a.key.localeCompare(b.key))};
}
function validateCanvasSnapPlan(model,plan,keys){for(const key of new Set(keys)){const ref=plan.refs.find(r=>r.key===key);if(!ref||canvasSnapReferenceStamp(model,plan.folderId,ref)!==ref.expected)throw Error('Опорный объект направляющей изменился. Повторите жест.');}}
function canvasSnapTranslation(bounds,refs,dx,dy,tolerance,pointOnly=false){
 if(![bounds.x,bounds.y,bounds.width,bounds.height,dx,dy,tolerance].every(Number.isFinite)||bounds.width<0||bounds.height<0||tolerance<0)throw Error('Некорректная геометрия привязки.');
 const moved={...bounds,x:bounds.x+dx,y:bounds.y+dy},choices={};
 for(const axis of ['x','y']){
  const size=axis==='x'?'width':'height',cross=axis==='x'?'y':'x',crossSize=axis==='x'?'height':'width',candidates=[],add=c=>{if(Math.abs(c.delta)<=tolerance+1e-8)candidates.push(c);},features=pointOnly?[0]:[0,.5,1];
  for(const ref of refs)for(const from of features)for(const to of [0,.5,1]){const value=ref.bounds[axis]+ref.bounds[size]*to,delta=value-moved[axis]-moved[size]*from,same=from===.5&&to===.5,edge=from!==.5&&to!==.5;add({kind:'align',axis,value,delta,refs:[ref],priority:edge?0:same?1:2,label:pointOnly?'Угол':same?'Центры':edge?'Края':'Край / центр'});}
  if(!pointOnly){const near=refs.filter(r=>r.kind!=='container'&&Math.min(moved[cross]+moved[crossSize],r.bounds[cross]+r.bounds[crossSize])>Math.max(moved[cross],r.bounds[cross])).sort((a,b)=>Math.abs(a.bounds[axis]+a.bounds[size]/2-moved[axis]-moved[size]/2)-Math.abs(b.bounds[axis]+b.bounds[size]/2-moved[axis]-moved[size]/2)).slice(0,64);
   for(let i=0;i<near.length;i++)for(let j=i+1;j<near.length;j++){let a=near[i],b=near[j];if(a.bounds[axis]>b.bounds[axis])[a,b]=[b,a];const left=a.bounds[axis]+a.bounds[size],right=b.bounds[axis],gap=right-left;if(gap<0)continue;const push=(position,mode,value)=>add({kind:'spacing',axis,delta:position-moved[axis],refs:[a,b],mode,gap:value,priority:3,label:'Равные промежутки'});
    if(right-left>=moved[size]&&moved[axis]+moved[size]/2>=left&&moved[axis]+moved[size]/2<=right)push((left+right-moved[size])/2,'between',(right-left-moved[size])/2);
    if(moved[axis]>=b.bounds[axis]+b.bounds[size]-tolerance)push(b.bounds[axis]+b.bounds[size]+gap,'after',gap);
    if(moved[axis]+moved[size]<=a.bounds[axis]+tolerance)push(a.bounds[axis]-gap-moved[size],'before',gap);
   }
  }
  candidates.sort((a,b)=>Math.abs(a.delta)-Math.abs(b.delta)||a.priority-b.priority||a.refs.map(r=>r.key).join('|').localeCompare(b.refs.map(r=>r.key).join('|')));choices[axis]=candidates[0];
 }
 const result={dx:dx+(choices.x?.delta||0),dy:dy+(choices.y?.delta||0),guides:[],keys:[]},final={...bounds,x:bounds.x+result.dx,y:bounds.y+result.dy};
 for(const axis of ['x','y']){const c=choices[axis];if(!c)continue;const cross=axis==='x'?'y':'x',size=axis==='x'?'width':'height',crossSize=axis==='x'?'height':'width',keys=c.refs.map(r=>r.key);result.keys.push(...keys);
  if(c.kind==='align'){const r=c.refs[0].bounds;result.guides.push({kind:'align',axis,value:c.value,start:Math.min(final[cross],r[cross])-12,end:Math.max(final[cross]+final[crossSize],r[cross]+r[crossSize])+12,label:c.label+' '+axis.toUpperCase(),keys});}
  else{const [a,b]=c.refs.map(r=>r.bounds),segments=c.mode==='between'?[[a[axis]+a[size],final[axis]],[final[axis]+final[size],b[axis]]]:c.mode==='after'?[[a[axis]+a[size],b[axis]],[b[axis]+b[size],final[axis]]]:[[final[axis]+final[size],a[axis]],[a[axis]+a[size],b[axis]]];result.guides.push({kind:'spacing',axis,cross:final[cross]+final[crossSize]/2,segments,gap:c.gap,label:'Равные промежутки '+Number(c.gap.toFixed(1)),keys});}
 }
 result.keys=[...new Set(result.keys)];return result;
}
