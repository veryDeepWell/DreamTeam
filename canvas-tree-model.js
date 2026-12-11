'use strict';
function canvasTreeKey(kind,id){return kind+':'+id;}
function canvasTreeNodeIds(model,folderId,node){
 const notes=model.notes.filter(n=>n.folder===folderId),members=node.kind==='group'?canvasGroupMembers(model,folderId,node.id):notes.filter(n=>n.id===node.id),ids=new Set(members.map(n=>n.id));
 for(const n of members)if(n.canvasKind==='frame')for(const child of canvasFrameDescendants(model,n))ids.add(child.id);
 return notes.filter(n=>ids.has(n.id)).map(n=>n.id);
}
function canvasTreeNodes(model,folderId){
 const notes=model.notes.filter(n=>n.folder===folderId&&isActive(n)),groups=canvasGroupMap(model,folderId),parents=canvasContainmentParents(model,folderId),nodes=new Map(),rank=new Map(model.notes.map((n,i)=>[n.id,i]));
 for(const g of groups.values()){
  const members=canvasGroupMembers(model,folderId,g.id).filter(isActive);if(!members.length)continue;
  const frameId=canvasGroupFrame(model,folderId,g.id),frame=notes.find(n=>n.id===frameId&&n.canvasKind==='frame'),parent=parents.get(canvasTreeKey('group',g.id))||'';
  nodes.set(canvasTreeKey('group',g.id),{kind:'group',id:g.id,key:canvasTreeKey('group',g.id),parent,name:g.name,frameId:frame?.id||'',groupId:g.parentId||'',ids:canvasTreeNodeIds(model,folderId,{kind:'group',id:g.id})});
 }
 for(const n of notes){const frame=notes.find(f=>f.id===n.canvasFrame&&f.canvasKind==='frame'),parent=parents.get(canvasTreeKey('note',n.id))||'';nodes.set(canvasTreeKey('note',n.id),{kind:'note',id:n.id,key:canvasTreeKey('note',n.id),parent,name:n.title,frameId:frame?.id||'',groupId:n.canvasGroup||'',isFrame:n.canvasKind==='frame',ids:canvasTreeNodeIds(model,folderId,{kind:'note',id:n.id})});}
 for(const node of nodes.values()){
  if(node.parent&&!nodes.has(node.parent))node.parent='';
  const parent=nodes.get(node.parent),frame=parent?.isFrame&&notes.find(n=>n.id===parent.id),order=frame?.canvasLayout?.order,positions=order?new Map(order.map((id,i)=>[id,i])):rank;
  node.rank=Math.min(...node.ids.map(id=>positions.get(id)??Infinity));
 }
 return nodes;
}
function canvasTreeStructure(model,folderId){return boardStamp({notes:model.notes.filter(n=>n.folder===folderId).map(n=>({id:n.id,group:n.canvasGroup,frame:n.canvasFrame,archived:n.archivedAt,deleted:n.deletedAt,locked:n.canvasLocked,hidden:n.canvasHidden})),groups:[...canvasGroupMap(model,folderId).values()],context:canvasTransformContext(model,folderId)});}
function makeCanvasTreePlan(model,folderId,kind,id){
 if(!['note','group'].includes(kind))throw Error('Неизвестный объект дерева.');const node=canvasTreeNodes(model,folderId).get(canvasTreeKey(kind,id));if(!node)throw Error('Объект дерева недоступен.');
 canvasAssertUnlocked(model,node.ids);
 return {folderId,kind,id,structure:canvasTreeStructure(model,folderId),records:Object.fromEntries(model.notes.filter(n=>n.folder===folderId).map(n=>[n.id,boardStamp(n)]))};
}
function canvasTreeInsert(list,moving,anchor,position){
 const picked=new Set(moving),targets=new Set(anchor),block=list.filter(id=>picked.has(id)),rest=list.filter(id=>!picked.has(id));let at=rest.length;
 const indices=rest.map((id,i)=>targets.has(id)?i:-1).filter(i=>i>=0);if(indices.length)at=position==='before'?Math.min(...indices):Math.max(...indices)+1;
 rest.splice(at,0,...block);return rest;
}
function applyCanvasTreeMove(model,plan,target,measure){
 if(canvasTreeStructure(model,plan.folderId)!==plan.structure)throw Error('Состав или порядок дерева изменились. Повторите перенос.');
 if(!target||!['inside','before','after'].includes(target.position)||!['root','note','group'].includes(target.kind))throw Error('Выберите место переноса.');
 const nodes=canvasTreeNodes(model,plan.folderId),source=nodes.get(canvasTreeKey(plan.kind,plan.id)),destination=target.kind==='root'?null:nodes.get(canvasTreeKey(target.kind,target.id));if(!source||target.kind!=='root'&&!destination)throw Error('Объект или место переноса недоступны.');
 if(source.key===destination?.key){if(target.position==='inside')throw Error('Нельзя вложить объект в себя.');return;}
 if(target.kind==='root'&&target.position!=='inside')throw Error('На доску можно перенести только внутрь.');
 const parent=target.position==='inside'?destination:nodes.get(destination?.parent),isRoot=!parent;
 if(parent&&parent.kind!=='group'&&!parent.isFrame)throw Error('Элемент не является контейнером.');
 const groupId=parent?.kind==='group'?parent.id:parent?.isFrame?parent.groupId:'',frameId=parent?.isFrame?parent.id:parent?.frameId||'';
 if(source.kind==='group'&&groupId&&canvasGroupPathFrom(canvasGroupMap(model,plan.folderId),groupId).includes(source.id)||source.ids.includes(frameId))throw Error('Перенос создаёт цикл. Выберите другой контейнер.');
 const affected=new Set([...source.ids,...(destination?.ids||[]),...(parent?.ids||[])]),frames=new Set([frameId,...source.ids.map(id=>model.notes.find(n=>n.id===id)?.canvasFrame)].filter(Boolean));
 for(const id of [...frames]){const frame=model.notes.find(n=>n.id===id&&n.folder===plan.folderId);if(frame){for(const parent of canvasFramePath(model,frame))frames.add(parent);}}for(const id of frames){affected.add(id);const frame=model.notes.find(n=>n.id===id);if(frame)for(const n of canvasFrameDescendants(model,frame))affected.add(n.id);}
 for(const id of affected){const n=model.notes.find(n=>n.id===id);if(!n||boardStamp(n)!==plan.records[id])throw Error('Элемент или контейнер изменились. Повторите перенос.');}
 canvasAssertUnlocked(model,[...source.ids,...frames]);
 const map=canvasGroupMap(model,plan.folderId);if(groupId&&canvasGroupPathFrom(map,groupId).some(id=>map.get(id)?.locked))throw Error('Целевая группа заблокирована.');
 const next=structuredClone(model),nextMap=canvasGroupMap(next,plan.folderId),moved=new Set(source.ids),targetFrame=next.notes.find(n=>n.id===frameId);
 if(source.kind==='group'){
  const g={...nextMap.get(source.id)};if(groupId)g.parentId=groupId;else delete g.parentId;nextMap.set(g.id,g);next.folders.find(f=>f.id===plan.folderId).canvasGroups=[...nextMap.values()];
 }
 if(source.isFrame)canvasSetFrameGroup(next,source.id,groupId);
 for(const n of next.notes.filter(n=>moved.has(n.id))){
  if(source.kind==='note'&&!source.isFrame){if(groupId)n.canvasGroup=groupId;else delete n.canvasGroup;}
  if(!(n.canvasFrame&&moved.has(n.canvasFrame))){if(frameId)n.canvasFrame=frameId;else delete n.canvasFrame;if(targetFrame?.canvasLayout&&canvasFrameGroup(next,n,targetFrame)&&n.canvasSizing)n.canvasSizing={...n.canvasSizing,width:'fixed',height:'fixed'};if(n.canvasKind==='frame'&&!canvasAutoParent(next,n)&&n.canvasSizing)for(const axis of ['width','height'])if(n.canvasSizing[axis]==='fill')n.canvasSizing[axis]='fixed';}
 }
 const anchor=target.position==='inside'?(isRoot?[]:parent.ids):destination.ids,folderNotes=next.notes.filter(n=>n.folder===plan.folderId),order=canvasTreeInsert(folderNotes.map(n=>n.id),source.ids,anchor,target.position),byId=new Map(folderNotes.map(n=>[n.id,n]));let index=0;
 next.notes=next.notes.map(n=>n.folder===plan.folderId?byId.get(order[index++]):n);
 if(targetFrame?.canvasLayout){const layout=targetFrame.canvasLayout,known=next.notes.filter(n=>n.folder===plan.folderId&&n.canvasFrame===frameId).map(n=>n.id),full=[...layout.order,...known.filter(id=>!layout.order.includes(id))];layout.order=canvasTreeInsert(full,source.ids,anchor,target.position);}
 reflowCanvasLayouts(next,measure);canvasAssertLockedGeometry(model,next);if(!validModel(next))throw Error('Проверьте состав и вложенность. Глубина групп — не больше 32.');Object.assign(model,next);
}
