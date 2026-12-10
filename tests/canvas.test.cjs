'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const c=vm.createContext({structuredClone,URL});for(const f of ['model.js','calendar-model.js','file-model.js','chat-model.js','document-history.js','board-model.js','fields.js','workspace.js','import-model.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'..',f),'utf8'),c);
function fixture(){const d=c.seed();d.projects.push({id:'p',title:'Project',description:''});d.folders.push({id:'a',project:'p',title:'Canvas',sprint:'',modules:['canvas']},{id:'b',project:'p',title:'Files',sprint:'',modules:['files']});d.files.push({id:'image',folder:'b',title:'image.png',mime:'image/png',size:3,base64:'AQID',links:[]});for(const [i,kind] of ['rect','ellipse','diamond','arrow','image'].entries())d.notes.push({id:'n'+i,folder:'a',title:kind,body:'Description',color:'mint',links:[],x:-100+i*300,y:-50,width:240,height:160,canvasKind:kind,stroke:'#364330',arrowBack:false,arrowDown:true,...(kind==='image'?{imageFile:'image',imageVersion:'original-image'}:{})});assert.ok(c.validModel(d));return d;}
test('all shapes and image geometry round-trip and retain backward compatible notes',()=>{const d=fixture();d.notes.push({id:'legacy',folder:'a',title:'Note',body:'',color:'peach',links:[],x:-2,y:4});const round=c.upgradeWorkspace(c.packWorkspace(d));assert.ok(c.validModel(round));assert.equal(round.notes[4].imageVersion,'original-image');assert.equal(round.notes[3].canvasKind,'arrow');assert.equal(round.notes[5].canvasKind,undefined);});
test('unsafe geometry, shape types and SVG attribute injections are rejected',()=>{for(const modify of [n=>n.width=0,n=>n.height=4001,n=>n.x=Infinity,n=>n.canvasKind='script',n=>n.stroke='red" onload="evil',n=>n.arrowBack='true',n=>n.arrowAxis='bad',n=>n.imageVersion=5]){const d=fixture();modify(d.notes[4]);assert.equal(c.validModel(d),false);}});
test('image dependency follows cross-folder selective export, omitted bytes leave a readable reference, copies remap pinned versions',()=>{const d=fixture(),selected=c.selectWorkspace(d,{folderIds:['a'],sections:['canvas']}).model;assert.equal(selected.files.length,1);const without=c.selectWorkspace(d,{folderIds:['a'],sections:['canvas'],includeLinked:false}).model;assert.equal(without.files.length,0);assert.equal(without.notes[4].imageFile,'image');assert.ok(c.validModel(without));const copied=c.buildWorkspaceImport(c.seed(),c.makeWorkspaceImportPlan(c.seed(),selected,'copy')).model,img=copied.notes.find(n=>n.canvasKind==='image'),file=copied.files[0];assert.notEqual(img.imageFile,'image');assert.equal(img.imageFile,file.id);assert.ok(c.fileVersion(file,img.imageVersion));});
test('image pins survive file version changes and object lifecycle',()=>{const d=fixture(),n=d.notes[4],f=d.files[0];c.commitFileVersion(d,'image',{title:'new.png',mime:'image/png',size:3,base64:'BAUG'},c.fileEditToken(f),'self');assert.equal(c.fileVersion(f,n.imageVersion).base64,'AQID');c.changeObjectState(d,n.id,'trash',0);c.changeObjectState(d,n.id,'restore',1);c.moveWorkspaceObject(d,n.id,'b','',2);assert.equal(n.imageFile,'image');assert.ok(c.validModel(d));});
test('atomic canvas edits reject stale content, resize and lifecycle changes',()=>{for(const modify of [n=>n.width=500,n=>n.body='Other',n=>n.archivedAt=Date.now()]){const d=fixture(),expected=c.boardStamp(d.notes[0]),record={...d.notes[0],x:20};modify(d.notes[0]);const before=JSON.stringify(d);assert.throws(()=>c.commitCanvasElement(d,record,expected));assert.equal(JSON.stringify(d),before);}const d=fixture(),old=d.notes[0];c.commitCanvasElement(d,{...old,width:320,x:-150},c.boardStamp(old));assert.equal(d.notes[0].width,320);});
test('bound arrow endpoints follow target movement and resize, with an explicit missing-target fallback',()=>{const d=fixture(),arrow=d.notes[3];arrow.arrowFrom={id:'n0',side:'right'};arrow.arrowTo={id:'n1',side:'left'};let g=c.canvasArrowGeometry(d,arrow);assert.equal(g.a.x+g.x,d.notes[0].x+240);assert.equal(g.b.x+g.x,d.notes[1].x);d.notes[0].x+=100;d.notes[0].width=400;g=c.canvasArrowGeometry(d,arrow);assert.equal(g.a.x+g.x,d.notes[0].x+400);c.changeObjectState(d,'n0','archive',0);assert.equal(c.canvasArrowGeometry(d,arrow).missing,true);assert.ok(c.validModel(d));});
test('groups expand movement and every member is checked before mutation',()=>{const d=fixture();d.notes[0].canvasGroup=d.notes[1].canvasGroup='group';const plan=c.canvasMovePlan(d,'a',['n0']);assert.equal(plan.length,2);c.moveCanvasBatch(d,plan,-20,50);assert.equal(d.notes[0].x,-120);assert.equal(d.notes[1].x,180);const stale=c.canvasMovePlan(d,'a',['n0']);d.notes[1].body='Changed';const before=JSON.stringify(d);assert.throws(()=>c.moveCanvasBatch(d,stale,20,20));assert.equal(JSON.stringify(d),before);});
test('new group members invalidate a reviewed move and historical undo',()=>{const d=fixture();d.notes[0].canvasGroup=d.notes[1].canvasGroup='group';const plan=c.canvasMovePlan(d,'a',['n0']),old=structuredClone(d.notes);c.moveCanvasBatch(d,plan,20,20);const change=c.canvasChange(old,d.notes,'a'),fresh=c.canvasMovePlan(d,'a',['n0']);d.notes[2].canvasGroup='group';const before=JSON.stringify(d);assert.throws(()=>c.moveCanvasBatch(d,fresh,20,20));assert.throws(()=>c.applyCanvasChange(d,change,true));assert.equal(JSON.stringify(d),before);});
test('undo and redo preserve unrelated edits and reject changed targets or layer order atomically',()=>{const d=fixture(),before=structuredClone(d.notes);d.notes[0].x=500;const change=c.canvasChange(before,d.notes,'a');d.notes[1].body='Remote';d.notes.unshift({...d.notes[2],id:'remote'});c.applyCanvasChange(d,change,true);assert.equal(d.notes[0].id,'remote');assert.equal(d.notes.find(n=>n.id==='n0').x,-100);assert.equal(d.notes.find(n=>n.id==='n1').body,'Remote');c.applyCanvasChange(d,change,false);assert.equal(d.notes.find(n=>n.id==='n0').x,500);d.notes.find(n=>n.id==='n0').body='Newer';const now=JSON.stringify(d);assert.throws(()=>c.applyCanvasChange(d,change,true));assert.equal(JSON.stringify(d),now);});
test('creation and layer changes undo in one operation without removing uploaded files',()=>{const d=fixture(),before=structuredClone(d.notes);d.notes.push({...d.notes[0],id:'created'});const change=c.canvasChange(before,d.notes,'a');c.applyCanvasChange(d,change,true);assert.equal(d.notes.length,5);assert.equal(d.files.length,1);c.applyCanvasChange(d,change,false);assert.equal(d.notes.at(-1).id,'created');d.notes.reverse();const now=JSON.stringify(d);assert.throws(()=>c.applyCanvasChange(d,change,true));assert.equal(JSON.stringify(d),now);});
test('anchors and group identities round-trip, dependencies export, and imported copies are independent',()=>{const d=fixture();d.notes[3].arrowFrom={id:'n0',side:'right'};d.notes[0].canvasGroup=d.notes[1].canvasGroup='group';const copied=c.buildWorkspaceImport(c.seed(),c.makeWorkspaceImportPlan(c.seed(),d,'copy')).model,arrow=copied.notes.find(n=>n.canvasKind==='arrow'),target=copied.notes.find(n=>n.id===arrow.arrowFrom.id);assert.ok(target);assert.notEqual(target.id,'n0');assert.notEqual(target.canvasGroup,'group');assert.equal(copied.notes.filter(n=>n.canvasGroup===target.canvasGroup).length,2);assert.ok(c.validModel(c.upgradeWorkspace(c.packWorkspace(copied))));for(const bad of [{id:'n3',side:'left'},{id:'n0',side:'evil'}]){d.notes[3].arrowFrom=bad;assert.equal(c.validModel(d),false);}});

test('selective export follows arrow anchors recursively and preserves excluded-target fallbacks without changing the source',()=>{
 const d=fixture();
 d.notes[3].arrowFrom={id:'n0',side:'right'};
 d.notes[3].arrowTo={id:'n1',side:'left'};
 d.notes.push({id:'bridge',folder:'b',title:'Scheme link',body:'',color:'mint',links:['n3'],x:0,y:0});
 const selection={folderIds:['b'],sections:['canvas']},before=JSON.stringify(d);
 const selected=c.selectWorkspace(d,selection);
 assert.deepEqual(Array.from(selected.model.notes,n=>n.id).sort(),['bridge','n0','n1','n3']);
 assert.equal(selected.linkedCount,3);
 assert.equal(selected.model.files.length,0);
 const round=c.upgradeWorkspace(c.packWorkspace(selected.model)),arrow=round.notes.find(n=>n.id==='n3');
 assert.ok(c.validModel(round));
 assert.equal(c.canvasArrowGeometry(round,arrow).missing,false);
 const without=c.selectWorkspace(d,{...selection,includeLinked:false}).model;
 assert.deepEqual(Array.from(without.notes,n=>n.id),['bridge']);
 assert.equal(JSON.stringify(d),before);

 for(const state of ['archive','trash']){
  const source=structuredClone(d);
  c.changeObjectState(source,'n0',state,0);
  const snapshot=JSON.stringify(source),exported=c.selectWorkspace(source,{...selection,includeArchived:false,includeDeleted:false}).model;
  assert.deepEqual(Array.from(exported.notes,n=>n.id).sort(),['bridge','n1','n3']);
  const restored=c.upgradeWorkspace(c.packWorkspace(exported)),bound=restored.notes.find(n=>n.id==='n3'),geometry=c.canvasArrowGeometry(restored,bound);
  assert.ok(c.validModel(restored));
  assert.equal(bound.arrowFrom.id,'n0');
  assert.equal(bound.arrowFrom.side,'right');
  assert.equal(geometry.missing,true);
  assert.equal(geometry.x+geometry.a.x,bound.x+12);
  assert.equal(geometry.y+geometry.a.y,bound.y+12);
  assert.equal(geometry.x+geometry.b.x,restored.notes.find(n=>n.id==='n1').x);
  assert.equal(JSON.stringify(source),snapshot);
 }
});

function frameFixture(){const d=fixture(),plan=c.canvasMovePlan(d,'a',['n0','n1']),frame={...d.notes[0],id:'frame',title:'Entry plan',canvasKind:'frame',...c.canvasFrameBounds(d,plan.map(p=>p.id))};c.createCanvasFrame(d,frame,plan);return d;}
function nestedGroups(){const d=fixture();c.groupCanvasSelection(d,c.canvasMovePlan(d,'a',['n0','n1']),'inner');c.configureCanvasGroup(d,c.makeCanvasGroupPlan(d,'a','inner'),{name:'Вход'});c.groupCanvasSelection(d,c.canvasMovePlan(d,'a',['n0','n2']),'outer');c.configureCanvasGroup(d,c.makeCanvasGroupPlan(d,'a','outer'),{name:'Уровень'});return d;}
test('named nested groups expand only the unit below the current scope and preserve inner groups when ungrouped',()=>{
 const d=nestedGroups();assert.deepEqual(Array.from(c.canvasGroupPath(d,d.notes[0])),['outer','inner']);assert.deepEqual(Array.from(c.canvasMovePlan(d,'a',['n0']),p=>p.id),['n0','n1','n2']);assert.deepEqual(Array.from(c.canvasMovePlan(d,'a',['n0'],'outer'),p=>p.id),['n0','n1']);assert.deepEqual(Array.from(c.canvasMovePlan(d,'a',['n0'],'inner'),p=>p.id),['n0']);
 assert.equal(c.makeCanvasTransformPlan(d,'a',['n0','n2'],undefined,'outer').units.length,2);c.ungroupCanvasSelection(d,c.canvasMovePlan(d,'a',['n0']));assert.equal(d.notes[0].canvasGroup,'inner');assert.equal(d.notes[1].canvasGroup,'inner');assert.equal(d.notes[2].canvasGroup,undefined);assert.equal(c.canvasGroupDefinitions(d,'a')[0].name,'Вход');assert.ok(c.validModel(d));
});
test('group metadata, nesting and composition undo atomically, retaining unrelated definitions',()=>{
 const d=nestedGroups(),before=structuredClone(d.notes),defs=structuredClone(c.canvasGroupDefinitions(d,'a'));c.ungroupCanvasSelection(d,c.canvasMovePlan(d,'a',['n0']));const change=c.canvasChange(before,d.notes,'a',defs,c.canvasGroupDefinitions(d,'a'));c.applyCanvasChange(d,change,true);assert.equal(c.boardStamp(d.notes),c.boardStamp(before));assert.equal(c.canvasGroupMap(d,'a').get('inner').parentId,'outer');c.applyCanvasChange(d,change,false);assert.equal(d.notes[0].canvasGroup,'inner');
 const old=structuredClone(c.canvasGroupDefinitions(d,'a'));c.configureCanvasGroup(d,c.makeCanvasGroupPlan(d,'a','inner'),{name:'Новое имя'});const rename=c.canvasChange(d.notes,d.notes,'a',old,c.canvasGroupDefinitions(d,'a'));assert.ok(rename);d.folders[0].canvasGroups.push({id:'independent',name:'Другая группа'});c.applyCanvasChange(d,rename,true);assert.equal(c.canvasGroupMap(d,'a').get('inner').name,'Вход');assert.equal(c.canvasGroupMap(d,'a').get('independent').name,'Другая группа');
});
test('hierarchy, names and new descendants invalidate prepared gestures and metadata edits without partial mutation',()=>{
 for(const change of [d=>d.folders[0].canvasGroups.find(g=>g.id==='inner').name='Remote',d=>d.notes[2].canvasGroup='inner',d=>{d.folders[0].canvasGroups.push({id:'new-child',name:'Дочерняя',parentId:'outer'});}]){const d=nestedGroups(),plan=c.canvasMovePlan(d,'a',['n0']),settings=c.makeCanvasGroupPlan(d,'a','outer');change(d);const stamp=JSON.stringify(d);assert.throws(()=>c.moveCanvasBatch(d,plan,10,10));assert.throws(()=>c.configureCanvasGroup(d,settings,{name:'Overwrite'}));assert.equal(JSON.stringify(d),stamp);}
});
test('inherited lock protects movement, resizing and layout but allows reading and changing visibility without losing content',()=>{
 const d=nestedGroups();c.configureCanvasGroup(d,c.makeCanvasGroupPlan(d,'a','inner'),{locked:true});assert.equal(c.canvasEffectiveFlag(d,d.notes[0],'locked'),true);let stamp=JSON.stringify(d);assert.throws(()=>c.moveCanvasBatch(d,c.canvasMovePlan(d,'a',['n0']),10,10),/блок/);assert.throws(()=>c.commitCanvasElement(d,{...d.notes[0],width:900},c.boardStamp(d.notes[0])),/блок/);assert.equal(JSON.stringify(d),stamp);
 c.configureCanvasGroup(d,c.makeCanvasGroupPlan(d,'a','outer'),{hidden:true});assert.equal(c.canvasVisibleNotes(d,'a').length,2);assert.equal(d.notes[0].title,'rect');assert.equal(d.notes[0].archivedAt,undefined);c.configureCanvasGroup(d,c.makeCanvasGroupPlan(d,'a','outer'),{hidden:false});assert.equal(c.canvasVisibleNotes(d,'a').length,5);
 const auto=autoFixture('y');c.setCanvasObjectFlag(auto,'n1','locked',true,c.boardStamp(auto.notes[1]));stamp=JSON.stringify(auto);const f=auto.notes.find(n=>n.id==='frame');assert.throws(()=>c.configureCanvasAuto(auto,c.makeCanvasAutoPlan(auto,'frame'),{...f.canvasLayout,gap:80},f.canvasSizing),/блок/);assert.equal(JSON.stringify(auto),stamp);
});
test('cycles, missing parents, excessive depth, duplicate IDs and malformed visibility flags are rejected',()=>{
 for(const mutate of [d=>d.folders[0].canvasGroups[0].parentId='inner',d=>d.folders[0].canvasGroups[1].parentId='inner',d=>d.folders[0].canvasGroups[0].parentId='absent',d=>d.folders[0].canvasGroups.push({...d.folders[0].canvasGroups[0]}),d=>d.folders[0].canvasGroups[0].name=' ',d=>d.folders[0].canvasGroups[0].hidden=1,d=>d.notes[0].canvasLocked='yes']){const d=nestedGroups();mutate(d);assert.equal(c.validModel(d),false);}
 const d=nestedGroups(),stamp=JSON.stringify(d);assert.throws(()=>c.configureCanvasGroup(d,c.makeCanvasGroupPlan(d,'a','outer'),{parentId:'inner'}));assert.equal(JSON.stringify(d),stamp);
 d.folders[0].canvasGroups=Array.from({length:33},(_,i)=>({id:'g'+i,name:'Group',...(i?{parentId:'g'+(i-1)}:{})}));assert.equal(c.validModel(d),false);
});
test('locked arrows and strokes cannot change derived geometry through anchors or normalized points',()=>{
 const d=fixture(),arrow=d.notes[3];arrow.canvasLocked=true;let stamp=JSON.stringify(d);assert.throws(()=>c.commitCanvasElement(d,{...arrow,arrowFrom:{id:'n0',side:'right'}},c.boardStamp(arrow)),/блок/);assert.equal(JSON.stringify(d),stamp);
 const stroke=c.canvasStrokeRecord({id:'stroke',folder:'a',kind:'line'},[{x:0,y:0},{x:100,y:100}]);stroke.canvasLocked=true;d.notes.push(stroke);stamp=JSON.stringify(d);assert.throws(()=>c.commitCanvasElement(d,{...stroke,canvasPoints:structuredClone(stroke.canvasPoints).reverse()},c.boardStamp(stroke)),/блок/);assert.equal(JSON.stringify(d),stamp);
});
test('group hierarchy and flags survive selective JSON and independent copies; conflicting update metadata is separated',()=>{
 const d=nestedGroups();c.configureCanvasGroup(d,c.makeCanvasGroupPlan(d,'a','inner'),{hidden:true,locked:true});const source=c.selectWorkspace(d,{folderIds:['a'],sections:['canvas']}).model,round=c.upgradeWorkspace(c.packWorkspace(source));assert.ok(c.validModel(round));assert.equal(c.canvasEffectiveFlag(round,round.notes[0],'hidden'),true);
 const copy=c.buildWorkspaceImport(d,c.makeWorkspaceImportPlan(d,source,'copy')).model,other=copy.notes.find(n=>n.title==='rect'&&n.id!=='n0'),path=c.canvasGroupPath(copy,other);assert.equal(path.length,2);assert.ok(path.every(id=>!['inner','outer'].includes(id)));assert.equal(c.canvasGroupMap(copy,other.folder).get(path[1]).name,'Вход');assert.equal(c.canvasEffectiveFlag(copy,other,'locked'),true);assert.ok(c.validModel(copy));
 const local=nestedGroups(),incoming=nestedGroups();c.configureCanvasGroup(incoming,c.makeCanvasGroupPlan(incoming,'a','inner'),{name:'Другой вход'});incoming.notes[0].title='Incoming';const plan=c.makeWorkspaceImportPlan(local,incoming,'update');plan.decisions.set('note:n0','replace');const built=c.buildWorkspaceImport(local,plan);assert.notEqual(built.model.notes[0].canvasGroup,'inner');assert.equal(c.canvasGroupMap(built.model,'a').get('inner').name,'Вход');assert.ok(built.warnings.some(w=>w.includes('групп')));assert.ok(c.validModel(built.model));
 const repeat=c.makeWorkspaceImportPlan(built.model,incoming,'update');repeat.decisions.set('note:n0','replace');const again=c.buildWorkspaceImport(built.model,repeat);assert.equal(c.canvasGroupDefinitions(again.model,'a').length,c.canvasGroupDefinitions(built.model,'a').length);
});
test('moving an unlocked child preserves named ancestry in its new folder and never merges conflicting groups',()=>{
 const d=nestedGroups();d.folders[1].canvasGroups=[{id:'inner',name:'Другая группа'}];c.moveWorkspaceObject(d,'n0','b','',0);const n=d.notes.find(n=>n.id==='n0'),path=c.canvasGroupPath(d,n),map=c.canvasGroupMap(d,'b');assert.equal(path.length,2);assert.notEqual(n.canvasGroup,'inner');assert.equal(map.get(path[0]).name,'Уровень');assert.equal(map.get(path[1]).name,'Вход');assert.equal(d.notes[1].canvasGroup,'inner');assert.ok(c.validModel(d));
});
test('converting a top-level group to a layout retains child IDs and nested groups and undoes as one change',()=>{
 const d=nestedGroups(),notes=structuredClone(d.notes),defs=structuredClone(c.canvasGroupDefinitions(d,'a')),plan=c.makeCanvasGroupPlan(d,'a','outer'),record={...d.notes[0],id:'container',title:'Уровень',canvasKind:'frame',...c.canvasFrameBounds(d,['n0','n1','n2'])};delete record.canvasGroup;c.convertCanvasGroupToFrame(d,plan,record);assert.ok(d.notes.find(n=>n.id==='container').canvasLayout);assert.equal(d.notes[0].canvasGroup,'inner');assert.equal(c.canvasGroupMap(d,'a').get('inner').parentId,undefined);assert.equal(d.notes[2].canvasFrame,'container');const change=c.canvasChange(notes,d.notes,'a',defs,c.canvasGroupDefinitions(d,'a'));c.applyCanvasChange(d,change,true);assert.equal(c.boardStamp(d.notes),c.boardStamp(notes));assert.equal(c.canvasGroupMap(d,'a').get('inner').parentId,'outer');assert.ok(c.validModel(d));
});
function autoFixture(axis='x',sizing={width:'hug',height:'hug'}){const d=frameFixture();c.configureCanvasAuto(d,c.makeCanvasAutoPlan(d,'frame'),{axis,gap:24,padding:c.canvasAutoPadding(16),align:'start',order:['n0','n1']},sizing);return d;}
test('persistent row and column retain padding, exact gaps and frame title space after content and membership changes',()=>{
 for(const axis of ['x','y']){const d=autoFixture(axis),frame=d.notes.find(n=>n.id==='frame'),a=d.notes[0],b=d.notes[1];assert.equal(a.x,frame.x+16);assert.equal(a.y,frame.y+48);assert.equal(b[axis]-a[axis],(axis==='x'?a.width:a.height)+24);assert.equal(frame.width,axis==='x'?536:272);assert.equal(frame.height,axis==='x'?224:408);
  d.notes.push({...a,id:'new',canvasFrame:'frame'});c.reflowCanvasLayouts(d);const f=d.notes.find(n=>n.id==='frame');assert.equal(f.canvasLayout.order.at(-1),'new');const full=f[axis==='x'?'width':'height'];c.changeObjectState(d,'n1','archive',0);c.reflowCanvasLayouts(d);assert.equal(d.notes.find(n=>n.id==='frame')[axis==='x'?'width':'height'],full-(axis==='x'?240:160)-24);c.changeObjectState(d,'n1','unarchive',1);c.reflowCanvasLayouts(d);assert.equal(d.notes.find(n=>n.id==='frame')[axis==='x'?'width':'height'],full);assert.ok(c.validModel(d));
 }
});
test('Hug wraps edited text at the resolved width and repacks siblings in the same undoable change',()=>{
 const d=autoFixture('y',{width:'fixed',height:'hug'});d.notes[0].canvasSizing={width:'fill',height:'hug'};c.reflowCanvasLayouts(d);const before=structuredClone(d.notes),height=d.notes[0].height,other=d.notes[1].y;
 c.commitCanvasElement(d,{...d.notes[0],title:'A long label with enough words to wrap across several lines in this card. '.repeat(5)},c.boardStamp(d.notes[0]));assert.ok(d.notes[0].height>height);assert.ok(d.notes[1].y>other);assert.equal(d.notes[1].y-d.notes[0].y-d.notes[0].height,24);
 const change=c.canvasChange(before,d.notes,'a'),after=c.boardStamp(d.notes);c.applyCanvasChange(d,change,true);assert.equal(c.boardStamp(d.notes),c.boardStamp(before));c.applyCanvasChange(d,change,false);assert.equal(c.boardStamp(d.notes),after);assert.ok(c.validModel(d));
});
test('Fill shares remaining space with limits, redistributes after a minimum, and Hug measures text padding',()=>{
 const d=autoFixture('x',{width:'fixed',height:'fixed'}),frame=d.notes.find(n=>n.id==='frame');frame.width=400;frame.height=300;frame.canvasLayout.gap=0;frame.canvasLayout.padding=c.canvasAutoPadding(0);
 d.notes[0].canvasSizing={width:'fill',height:'fill',minWidth:200};d.notes[1].canvasSizing={width:'fill',height:'fill',maxWidth:100};d.notes.push({...d.notes[1],id:'extra',canvasSizing:{width:'fill',height:'fill',maxWidth:100}});c.reflowCanvasLayouts(d);assert.deepEqual(Array.from(d.notes.filter(n=>['n0','n1','extra'].includes(n.id)),n=>n.width),[200,100,100]);assert.equal(d.notes[0].height,268);
 const entries=[{canvasSizing:{minWidth:200,maxWidth:4000}},{canvasSizing:{maxWidth:80}},{canvasSizing:{maxWidth:100}}];c.canvasAutoDistribute(entries,300,'width');assert.deepEqual(entries.map(n=>n.width),[200,50,50]);
 const n=d.notes[2];n.canvasSizing={width:'hug',height:'hug'};n.canvasPadding={top:9,right:25,bottom:13,left:30};c.reflowCanvasLayouts(d);assert.equal(d.notes[2].width,c.canvasAutoText(n).width);assert.equal(d.notes[2].height,42);assert.ok(c.validModel(d));
});
test('layout order is independent of layers, supports group units and retains bound arrow identity',()=>{
 const d=frameFixture();d.notes[0].canvasGroup=d.notes[1].canvasGroup='pair';d.notes[3].canvasFrame='frame';d.notes[3].arrowFrom={id:'n0',side:'right'};d.notes[3].arrowTo={id:'n1',side:'left'};c.configureCanvasAuto(d,c.makeCanvasAutoPlan(d,'frame'),{axis:'x',gap:24,padding:c.canvasAutoPadding(16),align:'start',order:['n0','n1','n3']},{width:'hug',height:'hug'});
 const layers=d.notes.map(n=>n.id),offset=d.notes[1].x-d.notes[0].x;assert.equal(offset,300);assert.equal(c.canvasAutoUnits(d,d.notes.find(n=>n.id==='frame')).length,1);const g=c.canvasArrowGeometry(d,d.notes[3]);assert.equal(g.x+g.a.x,d.notes[0].x+d.notes[0].width);assert.equal(d.notes[3].arrowFrom.id,'n0');
 d.notes[2].canvasFrame='frame';c.reflowCanvasLayouts(d);const plan=c.makeCanvasAutoPlan(d,'frame');c.reorderCanvasAuto(d,plan,'n2',-1);assert.deepEqual(d.notes.map(n=>n.id),layers);assert.equal(d.notes[1].x-d.notes[0].x,offset);assert.equal(d.notes.find(n=>n.id==='frame').canvasLayout.order[0],'n2');assert.ok(c.validModel(d));
});
test('layout drafts reject changed children, policies and composition without partial writes',()=>{
 for(const modify of [d=>d.notes[0].title='remote',d=>d.notes.find(n=>n.id==='frame').canvasLayout.gap=48,d=>d.notes[2].canvasFrame='frame']){const d=autoFixture(),plan=c.makeCanvasAutoPlan(d,'frame');modify(d);const stamp=JSON.stringify(d);assert.throws(()=>c.reorderCanvasAuto(d,plan,'n0',1),/измен/);assert.throws(()=>c.configureCanvasAuto(d,plan,{axis:'y',gap:0,padding:c.canvasAutoPadding(0),align:'center',order:[]},{width:'hug',height:'hug'}));assert.equal(JSON.stringify(d),stamp);}
 const d=autoFixture(),stamp=JSON.stringify(d);d.notes[0].canvasSizing={width:'fill',height:'fixed'};const before=JSON.stringify(d);assert.throws(()=>c.reflowCanvasLayouts(d),/цикл/);assert.equal(JSON.stringify(d),before);assert.notEqual(before,stamp);
});
test('Hug/Fill limits and malformed metadata reject unsafe imports; frame Fill and cyclic settings are unavailable',()=>{
 for(const change of [n=>n.canvasLayout.gap=-1,n=>n.canvasLayout.padding.left=Infinity,n=>n.canvasLayout.align='script',n=>n.canvasLayout.order=['same','same'],n=>n.canvasSizing.width='bad',n=>n.canvasSizing.minWidth=4001,n=>{n.canvasSizing.minHeight=100;n.canvasSizing.maxHeight=40;},n=>n.canvasSizing.width='fill']){const d=autoFixture();change(d.notes.find(n=>n.id==='frame'));assert.equal(c.validModel(d),false);}
 const d=autoFixture();assert.throws(()=>c.moveCanvasBatch(d,c.canvasMovePlan(d,'a',['n0']),10,10),/автокомпоновка/);const n=d.notes[0];n.rotation=15;n.canvasSizing={width:'hug',height:'fixed'};assert.throws(()=>c.reflowCanvasLayouts(d),/поворот/);
});
test('persistent layout, text sizing, padding and reordered IDs round-trip through selective JSON and independent copies',()=>{
 const d=autoFixture();d.notes[0].canvasSizing={width:'hug',height:'hug',maxWidth:320};d.notes[0].canvasPadding=c.canvasAutoPadding(24);c.reflowCanvasLayouts(d);c.reorderCanvasAuto(d,c.makeCanvasAutoPlan(d,'frame'),'n1',-1);const original=c.boardStamp(d),selected=c.selectWorkspace(d,{folderIds:['a'],sections:['canvas']}).model,round=c.upgradeWorkspace(c.packWorkspace(selected));assert.ok(c.validModel(round));assert.equal(c.boardStamp(round.notes.find(n=>n.id==='frame').canvasLayout),c.boardStamp(d.notes.find(n=>n.id==='frame').canvasLayout));
 const copy=c.buildWorkspaceImport(d,c.makeWorkspaceImportPlan(d,selected,'copy')).model,frame=copy.notes.find(n=>n.canvasKind==='frame'&&n.id!=='frame');assert.ok(frame.canvasLayout.order.every(id=>id!=='n0'&&id!=='n1'));assert.equal(copy.notes.filter(n=>n.canvasFrame===frame.id).length,2);assert.equal(copy.notes.find(n=>n.id===frame.canvasLayout.order[1]).canvasPadding.left,24);assert.ok(c.validModel(copy));assert.equal(c.boardStamp(d),original);
});
test('a frame wraps selected elements, and creation with membership undoes and redoes atomically',()=>{
 const d=fixture(),before=structuredClone(d.notes),plan=c.canvasMovePlan(d,'a',['n0','n1']),bounds=c.canvasFrameBounds(d,plan.map(p=>p.id));
 assert.ok(bounds.x<d.notes[0].x&&bounds.y<d.notes[0].y);
 const frame={...d.notes[0],id:'frame',canvasKind:'frame',...bounds};c.createCanvasFrame(d,frame,plan);
 assert.equal(d.notes[0].canvasFrame,'frame');assert.equal(d.notes[1].canvasFrame,'frame');
 const change=c.canvasChange(before,d.notes,'a');c.applyCanvasChange(d,change,true);assert.equal(c.boardStamp(d.notes),c.boardStamp(before));
 c.applyCanvasChange(d,change,false);assert.equal(d.notes.find(n=>n.id==='frame').width,bounds.width);assert.equal(d.notes[0].canvasFrame,'frame');assert.ok(c.validModel(d));
});
test('frame movement expands contained groups transitively and moves every member exactly once',()=>{
 const d=frameFixture();d.notes[1].canvasGroup=d.notes[2].canvasGroup='shared';
 const plan=c.canvasMovePlan(d,'a',['frame']);assert.deepEqual(Array.from(plan,p=>p.id).sort(),['frame','n0','n1','n2']);
 const old=structuredClone(d.notes);c.moveCanvasBatch(d,plan,70,-35);
 for(const p of plan){const n=d.notes.find(n=>n.id===p.id);assert.equal(n.x,p.x+70);assert.equal(n.y,p.y-35);}
 assert.equal(d.notes[3].x,old[3].x);
 const change=c.canvasChange(old,d.notes,'a');c.applyCanvasChange(d,change,true);assert.equal(c.boardStamp(d.notes),c.boardStamp(old));c.applyCanvasChange(d,change,false);assert.ok(c.validModel(d));
});
test('changed frame contents invalidate movement, assignment and historical undo without partial writes',()=>{
 for(const modify of [d=>d.notes[0].body='Remote',d=>d.notes[2].canvasFrame='frame',d=>c.changeObjectState(d,'n0','archive',0)]){
  const d=frameFixture(),plan=c.canvasMovePlan(d,'a',['frame']),old=structuredClone(d.notes);c.moveCanvasBatch(d,plan,20,20);const change=c.canvasChange(old,d.notes,'a'),fresh=c.canvasMovePlan(d,'a',['frame']);modify(d);const snapshot=JSON.stringify(d);
  assert.throws(()=>c.moveCanvasBatch(d,fresh,10,10));assert.throws(()=>c.applyCanvasChange(d,change,true));assert.equal(JSON.stringify(d),snapshot);
 }
 const d=frameFixture(),plan=c.canvasMovePlan(d,'a',['n2']),expected=c.boardStamp(d.notes.find(n=>n.id==='frame'));d.notes.find(n=>n.id==='frame').body='Newer';const snapshot=JSON.stringify(d);
 assert.throws(()=>c.setCanvasFrameMembers(d,plan,'frame',expected));assert.equal(JSON.stringify(d),snapshot);
});
test('editing frame coordinates moves contents, resizing leaves them unchanged, and stale contents block a form move',()=>{
 const d=frameFixture(),old=d.notes.find(n=>n.id==='frame'),plan=c.canvasMovePlan(d,'a',['frame']);
 c.commitCanvasElement(d,{...old,x:old.x+80,y:old.y+40},c.boardStamp(old),plan);assert.equal(d.notes[0].x,-20);assert.equal(d.notes[0].y,-10);
 const resized=d.notes.find(n=>n.id==='frame');c.commitCanvasElement(d,{...resized,width:900},c.boardStamp(resized));assert.equal(d.notes[0].x,-20);
 const frame=d.notes.find(n=>n.id==='frame'),fresh=c.canvasMovePlan(d,'a',['frame']);d.notes[0].body='Concurrent';const snapshot=JSON.stringify(d);
 assert.throws(()=>c.commitCanvasElement(d,{...frame,x:frame.x+10},c.boardStamp(frame),fresh));assert.equal(JSON.stringify(d),snapshot);
});
test('frame dependencies, unavailable membership and independent copies survive the common JSON',()=>{
 const d=frameFixture();d.notes.push({id:'bridge',folder:'b',title:'Frame link',body:'',color:'mint',links:['frame'],x:0,y:0});
 const selected=c.selectWorkspace(d,{folderIds:['b'],sections:['canvas']}).model;assert.deepEqual(Array.from(selected.notes,n=>n.id).sort(),['bridge','frame','n0','n1']);
 const round=c.upgradeWorkspace(c.packWorkspace(selected));assert.ok(c.validModel(round));
 const copy=c.buildWorkspaceImport(d,c.makeWorkspaceImportPlan(d,selected,'copy')).model,frame=copy.notes.find(n=>n.canvasKind==='frame'&&n.id!=='frame');
 assert.ok(frame);assert.equal(copy.notes.filter(n=>n.canvasFrame===frame.id).length,2);assert.equal(copy.notes.filter(n=>n.canvasFrame==='frame').length,2);
 c.changeObjectState(d,'frame','archive',0);const without=c.selectWorkspace(d,{folderIds:['a'],sections:['canvas'],includeArchived:false}).model;
 assert.equal(without.notes.some(n=>n.id==='frame'),false);assert.equal(without.notes[0].canvasFrame,'frame');assert.ok(c.validModel(c.packWorkspace(without)));
 c.moveWorkspaceObject(d,'n0','b','',0);assert.equal(d.notes[0].canvasFrame,'frame');assert.ok(c.validModel(d));
});
test('frame membership rejects nesting, invalid IDs and non-frame targets, and oversized creation is atomic',()=>{
 for(const modify of [d=>d.notes[0].canvasFrame='',d=>d.notes[0].canvasFrame='n1',d=>d.notes[0].canvasFrame='image',d=>d.notes.find(n=>n.id==='frame').canvasFrame='frame']){const d=frameFixture();modify(d);assert.equal(c.validModel(d),false);}
 const d=frameFixture(),snapshot=JSON.stringify(d);assert.throws(()=>c.setCanvasFrameMembers(d,c.canvasMovePlan(d,'a',['frame']),'frame',c.boardStamp(d.notes.find(n=>n.id==='frame'))));assert.equal(JSON.stringify(d),snapshot);
 const plan=c.canvasMovePlan(d,'a',['n0']);c.setCanvasFrameMembers(d,plan,'');assert.equal(d.notes[0].canvasFrame,undefined);assert.equal(d.notes[1].canvasFrame,'frame');
 d.notes[2].x=5000;assert.throws(()=>c.canvasFrameBounds(d,['n0','n2']),/4000/);assert.ok(c.validModel(d));
});

test('straight and freehand strokes retain world points, direction and thin axes in a bounded normalized box',()=>{
 for(const [kind,points] of [['line',[{x:-90,y:100},{x:120,y:100}]],['line',[{x:20,y:80},{x:20,y:-100}]],['draw',[{x:-15,y:-30},{x:100,y:200},{x:40,y:20},{x:120,y:-5}]]]){
  const record=c.canvasStrokeRecord({id:'stroke',folder:'a',kind,stroke:'#ff8800',strokeWidth:8},points);assert.ok(record.width>=40&&record.height>=40);assert.equal(record.canvasPoints.length,points.length);
  record.canvasPoints.forEach((p,i)=>{assert.ok(Math.abs(record.x+p[0]*record.width-points[i].x)<1e-8);assert.ok(Math.abs(record.y+p[1]*record.height-points[i].y)<1e-8);});
  const d=fixture();c.commitCanvasElement(d,record);assert.ok(c.validModel(c.packWorkspace(d)));
 }
 assert.equal(c.canvasStrokeRecord({id:'tiny',folder:'a',kind:'draw'},[{x:0,y:0},{x:.1,y:.1}]),null);
});
test('malformed paths, excess points, unsafe style and oversized gestures are rejected atomically',()=>{
 const original=c.canvasStrokeRecord({id:'stroke',folder:'a',kind:'draw'},[{x:0,y:0},{x:100,y:100},{x:20,y:40}]);
 for(const modify of [n=>n.canvasPoints=null,n=>n.canvasPoints=[[0,0]],n=>n.canvasPoints=[[0,0],[1,1,1]],n=>n.canvasPoints=[[0,0],[1,Infinity]],n=>n.canvasPoints=[[0,0],['1',1]],n=>n.canvasPoints=[[0,0],[-.1,1]],n=>n.canvasPoints=[[0,0],[1.1,1]],n=>n.canvasPoints=[[0,0],[0,0]],n=>n.canvasPoints=Array.from({length:2049},()=>[0,0]),n=>n.strokeWidth=0,n=>n.strokeWidth=21,n=>n.strokeWidth=NaN,n=>n.strokeWidth='3',n=>n.stroke='red" onload="evil',n=>n.canvasKind='rect',n=>n.canvasKind='line']){
  const d=fixture(),record=structuredClone(original);modify(record);const before=JSON.stringify(d);assert.throws(()=>c.commitCanvasElement(d,record));assert.equal(JSON.stringify(d),before);
 }
 for(const points of [[{x:0,y:0},{x:Infinity,y:0}],[{x:0,y:0},{x:5000,y:0}]])assert.throws(()=>c.canvasStrokeRecord({id:'stroke',folder:'a',kind:'line'},points));
});
test('stroke paths resize without rewriting points and move with their frame and group through undo/redo',()=>{
 const d=frameFixture(),record=c.canvasStrokeRecord({id:'stroke',folder:'a',kind:'draw'},[{x:0,y:0},{x:70,y:20},{x:90,y:100}]);record.canvasFrame='frame';record.canvasGroup=d.notes[0].canvasGroup='ink-group';c.commitCanvasElement(d,record);
 const old=structuredClone(d.notes),points=c.boardStamp(record.canvasPoints),plan=c.canvasMovePlan(d,'a',['frame']);c.moveCanvasBatch(d,plan,-50,20);const stroke=d.notes.find(n=>n.id==='stroke');
 c.commitCanvasElement(d,{...stroke,width:stroke.width*2,height:stroke.height*3},c.boardStamp(stroke));assert.equal(c.boardStamp(d.notes.find(n=>n.id==='stroke').canvasPoints),points);
 const change=c.canvasChange(old,d.notes,'a');c.applyCanvasChange(d,change,true);assert.equal(c.boardStamp(d.notes),c.boardStamp(old));c.applyCanvasChange(d,change,false);assert.equal(d.notes.find(n=>n.id==='stroke').x,record.x-50);assert.ok(c.validModel(d));
});
test('stroke geometry and frame identities round-trip through selective JSON and an independent import copy',()=>{
 const d=frameFixture(),record=c.canvasStrokeRecord({id:'stroke',folder:'a',kind:'draw',strokeWidth:12},[{x:-100,y:-100},{x:40,y:30},{x:120,y:-30}]);record.canvasFrame='frame';c.commitCanvasElement(d,record);
 const selected=c.selectWorkspace(d,{folderIds:['a'],sections:['canvas']}).model,round=c.upgradeWorkspace(c.packWorkspace(selected));assert.equal(c.boardStamp(round.notes.find(n=>n.id==='stroke')),c.boardStamp(record));
 const copied=c.buildWorkspaceImport(d,c.makeWorkspaceImportPlan(d,selected,'copy')).model,copy=copied.notes.find(n=>n.canvasKind==='draw'&&n.id!=='stroke');assert.ok(copy);assert.notEqual(copy.canvasFrame,'frame');assert.ok(copied.notes.some(n=>n.id===copy.canvasFrame&&n.canvasKind==='frame'));assert.equal(c.boardStamp(copy.canvasPoints),c.boardStamp(record.canvasPoints));assert.equal(copy.strokeWidth,12);
 const original=c.boardStamp(d);c.changeObjectState(copied,copy.id,'trash',0);assert.equal(c.boardStamp(d),original);
});
test('stale stroke edits and history never overwrite a newer path or lifecycle change',()=>{
 for(const modify of [n=>n.canvasPoints[1]=[.5,.5],n=>n.strokeWidth=10,n=>n.archivedAt=Date.now()]){
  const d=fixture(),record=c.canvasStrokeRecord({id:'stroke',folder:'a',kind:'line'},[{x:0,y:0},{x:100,y:100}]);c.commitCanvasElement(d,record);const old=structuredClone(d.notes);c.moveCanvasBatch(d,c.canvasMovePlan(d,'a',['stroke']),10,20);const change=c.canvasChange(old,d.notes,'a'),n=d.notes.find(n=>n.id==='stroke'),expected=c.boardStamp(n),edit=structuredClone(n);edit.width=200;modify(n);const before=JSON.stringify(d);
  assert.throws(()=>c.commitCanvasElement(d,edit,expected));assert.throws(()=>c.applyCanvasChange(d,change,true));assert.equal(JSON.stringify(d),before);
 }
});

const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-7,`${actual} != ${expected}`);
test('rotated bounds and side anchors follow the visual rectangle while unsafe angles are rejected',()=>{
 const d=fixture(),n=d.notes[0];n.rotation=90;const b=c.canvasElementBounds(d,n);near(b.width,160);near(b.height,240);near(b.x,n.x+40);near(b.y,n.y-40);
 const arrow=d.notes[3];arrow.arrowFrom={id:n.id,side:'right'};let geometry=c.canvasArrowGeometry(d,arrow);near(geometry.x+geometry.a.x,n.x+120);near(geometry.y+geometry.a.y,n.y+200);
 for(const rotation of [NaN,Infinity,'45',-181,181]){const bad=structuredClone(d);bad.notes[0].rotation=rotation;assert.equal(c.validModel(bad),false);}
 arrow.rotation=45;assert.equal(c.validModel(d),false);delete arrow.rotation;
 const framed=frameFixture();framed.notes.find(n=>n.id==='frame').rotation=1;assert.equal(c.validModel(framed),false);
 d.notes.push({id:'legacy',folder:'a',title:'Legacy',body:'',color:'mint',links:[],x:0,y:0,rotation:-45});assert.ok(c.validModel(d));
});
test('group rotation preserves relative geometry and exact contents through undo/redo; full turns are no-ops',()=>{
 const d=fixture();d.notes[0].canvasGroup=d.notes[1].canvasGroup='group';const old=structuredClone(d.notes),plan=c.makeCanvasTransformPlan(d,'a',['n0']);assert.equal(plan.units.length,1);c.rotateCanvasBatch(d,plan,90);
 near(d.notes[0].x,50);near(d.notes[0].y,-200);near(d.notes[1].x,50);near(d.notes[1].y,100);assert.equal(d.notes[0].rotation,90);assert.equal(d.notes[0].width,240);assert.equal(d.notes[1].body,old[1].body);assert.equal(d.notes[4].imageVersion,old[4].imageVersion);
 const change=c.canvasChange(old,d.notes,'a');c.applyCanvasChange(d,change,true);assert.equal(c.boardStamp(d.notes),c.boardStamp(old));c.applyCanvasChange(d,change,false);near(d.notes[1].rotation,90);
 const before=c.boardStamp(d);c.rotateCanvasBatch(d,c.makeCanvasTransformPlan(d,'a',['n0']),360);assert.equal(c.boardStamp(d),before);
});
test('all six alignments use rotated outer bounds and preserve individual angles',()=>{
 for(const [operation,axis,size,factor] of [['left','x','width',0],['center','x','width',.5],['right','x','width',1],['top','y','height',0],['middle','y','height',.5],['bottom','y','height',1]]){
  const d=fixture();d.notes[0].rotation=45;d.notes[1].rotation=-30;const plan=c.makeCanvasTransformPlan(d,'a',['n0','n1','n2']),target=plan.bounds[axis]+plan.bounds[size]*factor;c.arrangeCanvasBatch(d,plan,operation);
  for(const n of d.notes.slice(0,3)){const b=c.canvasElementBounds(d,n);near(b[axis]+b[size]*factor,target);}assert.equal(d.notes[0].rotation,45);assert.equal(d.notes[1].rotation,-30);assert.ok(c.validModel(d));
 }
});
test('distribution treats frames and connected groups as rigid units with equal gaps',()=>{
 for(const operation of ['distribute-x','distribute-y']){
  const d=frameFixture();d.notes[1].canvasGroup=d.notes[2].canvasGroup='shared';d.notes[3].y=400;d.notes[4].y=900;
  const plan=c.makeCanvasTransformPlan(d,'a',['frame','n3','n4']);assert.equal(plan.units.length,3);const old=structuredClone(d.notes);c.arrangeCanvasBatch(d,plan,operation);
  const axis=operation==='distribute-x'?'x':'y',size=axis==='x'?'width':'height',units=plan.units.map(u=>c.canvasUnionBounds(u.ids.map(id=>c.canvasElementBounds(d,d.notes.find(n=>n.id===id))))).sort((a,b)=>a[axis]-b[axis]);near(units[1][axis]-units[0][axis]-units[0][size],units[2][axis]-units[1][axis]-units[1][size]);near(d.notes[1].x-d.notes[0].x,old[1].x-old[0].x);near(d.notes[2].y-d.notes[1].y,old[2].y-old[1].y);
 }
 const d=frameFixture(),second={...d.notes[2],id:'frame2',canvasKind:'frame'};c.createCanvasFrame(d,second,c.canvasMovePlan(d,'a',['n4']));d.notes[1].canvasGroup=d.notes[4].canvasGroup='bridge';const plan=c.makeCanvasTransformPlan(d,'a',['frame','frame2']);assert.equal(plan.units.length,1);assert.equal(new Set(plan.units[0].ids).size,plan.members.length);
});
test('reviewed transforms reject stale members, group/frame composition and field context atomically',()=>{
 for(const modify of [d=>d.notes[0].body='Changed',d=>d.notes[0].rotation=60,d=>d.notes[0].archivedAt=Date.now(),d=>d.notes[2].canvasGroup='group',d=>d.people[0].name='Changed']){
  const d=fixture();d.notes[0].canvasGroup=d.notes[1].canvasGroup='group';const plan=c.makeCanvasTransformPlan(d,'a',['n0','n4']);modify(d);const snapshot=JSON.stringify(d);assert.throws(()=>c.arrangeCanvasBatch(d,plan,'top'));assert.throws(()=>c.rotateCanvasBatch(d,plan,45));assert.equal(JSON.stringify(d),snapshot);
 }
 const d=frameFixture(),plan=c.makeCanvasTransformPlan(d,'a',['frame','n4']);d.notes[2].canvasFrame='frame';const before=JSON.stringify(d);assert.throws(()=>c.arrangeCanvasBatch(d,plan,'left'));assert.equal(JSON.stringify(d),before);
 const rotated=fixture(),old=structuredClone(rotated.notes);c.rotateCanvasBatch(rotated,c.makeCanvasTransformPlan(rotated,'a',['n0']),30);const change=c.canvasChange(old,rotated.notes,'a');rotated.notes[0].body='Newer';const snapshot=JSON.stringify(rotated);assert.throws(()=>c.applyCanvasChange(rotated,change,true));assert.equal(JSON.stringify(rotated),snapshot);
});
test('rotated resizing keeps the opposite visual corner fixed and respects geometry limits',()=>{
 const original={x:-100,y:40,width:240,height:160,rotation:45},center={x:20,y:120},fixed=c.canvasRotatePoint(original,center,45),edge=c.canvasRotatePoint({x:fixed.x+340,y:fixed.y+210},fixed,45),next=c.canvasResizeGeometry(original,{x:edge.x+5,y:edge.y+10},{x:5,y:10});near(next.width,340);near(next.height,210);
 const nextFixed=c.canvasRotatePoint(next,{x:next.x+next.width/2,y:next.y+next.height/2},45);near(nextFixed.x,fixed.x);near(nextFixed.y,fixed.y);
 const minimum=c.canvasResizeGeometry(original,fixed);near(minimum.width,40);near(minimum.height,40);const huge=c.canvasResizeGeometry({...original,rotation:0},{x:10000,y:10000});assert.equal(huge.width,4000);assert.equal(huge.height,4000);
});
test('external arrow anchors block alignment, while a group with its targets translates rigidly',()=>{
 const d=fixture(),arrow=d.notes[3];arrow.arrowFrom={id:'n0',side:'right'};arrow.arrowTo={id:'n1',side:'left'};let plan=c.makeCanvasTransformPlan(d,'a',['n3','n2']),before=JSON.stringify(d);assert.throws(()=>c.arrangeCanvasBatch(d,plan,'left'));assert.throws(()=>c.rotateCanvasBatch(d,plan,30));assert.equal(JSON.stringify(d),before);
 d.notes[0].canvasGroup=d.notes[1].canvasGroup=arrow.canvasGroup='connected';plan=c.makeCanvasTransformPlan(d,'a',['n3','n2']);const old=c.canvasArrowGeometry(d,arrow);c.arrangeCanvasBatch(d,plan,'right');const updated=c.canvasArrowGeometry(d,d.notes[3]);near(updated.x-old.x,300);near(d.notes[0].x,200);assert.ok(c.validModel(d));
});
test('rotation survives JSON, independent copies, pinned images and legacy note dimensions',()=>{
 const d=fixture();d.notes[4].rotation=-75;d.notes.push({id:'legacy',folder:'a',title:'Legacy',body:'Long text',color:'mint',links:[],x:10,y:20});const sizes=new Map([['legacy',{width:225,height:300}]]),plan=c.makeCanvasTransformPlan(d,'a',['legacy'],sizes);c.rotateCanvasBatch(d,plan,90);near(d.notes.at(-1).x,10);near(d.notes.at(-1).y,20);
 const round=c.upgradeWorkspace(c.packWorkspace(d));assert.equal(round.notes[4].rotation,-75);assert.equal(round.notes[4].imageVersion,'original-image');const copy=c.buildWorkspaceImport(c.seed(),c.makeWorkspaceImportPlan(c.seed(),round,'copy')).model;assert.equal(copy.notes.find(n=>n.canvasKind==='image').rotation,-75);assert.equal(copy.notes.find(n=>n.title==='Legacy').rotation,90);assert.ok(c.validModel(copy));
});
test('a 2000-element selection stays one coherent group during transform planning',()=>{
 const d=fixture(),base=d.notes[0];d.notes=Array.from({length:2000},(_,i)=>({...base,id:'shape-'+i,x:i*2,y:i%50,canvasGroup:'large'}));const plan=c.makeCanvasTransformPlan(d,'a',d.notes.map(n=>n.id));assert.equal(plan.members.length,2000);assert.equal(plan.units.length,1);c.rotateCanvasBatch(d,plan,180);assert.equal(d.notes.length,2000);assert.ok(d.notes.every(n=>n.rotation===-180));assert.ok(c.validModel(d));
});
test('fractional shape dimensions stay exact when a DOM size map contains rounded measurements',()=>{
 const d=fixture();Object.assign(d.notes[0],{width:240.75,height:160.25,rotation:45});Object.assign(d.notes[1],{width:200.4,height:180.6});
 const distance=()=>Math.hypot(d.notes[1].x+d.notes[1].width/2-d.notes[0].x-d.notes[0].width/2,d.notes[1].y+d.notes[1].height/2-d.notes[0].y-d.notes[0].height/2),before=distance(),sizes=new Map([['n0',{width:241,height:160}],['n1',{width:200,height:181}]]);
 c.rotateCanvasBatch(d,c.makeCanvasTransformPlan(d,'a',['n0','n1'],sizes),90);near(distance(),before);assert.equal(d.notes[0].width,240.75);assert.equal(d.notes[1].height,180.6);
});
test('distributing overlapping unequal bounds separates units without reversing their order',()=>{
 const d=fixture();Object.assign(d.notes[0],{x:0,width:500});Object.assign(d.notes[1],{x:0,width:1000});Object.assign(d.notes[2],{x:10,width:100});
 c.arrangeCanvasBatch(d,c.makeCanvasTransformPlan(d,'a',['n0','n1','n2']),'distribute-x');near(d.notes[0].x,0);near(d.notes[1].x,500);near(d.notes[2].x,1500);assert.ok(c.validModel(d));
});
test('packing sets an exact gap and common cross-axis edge while preserving rotated rigid groups',()=>{
 for(const axis of ['x','y']){const d=fixture();d.notes[0].rotation=30;d.notes[0].canvasGroup=d.notes[1].canvasGroup='group';d.notes[2].y=400;const before=structuredClone(d.notes),plan=c.makeCanvasTransformPlan(d,'a',['n0','n2','n4']);c.packCanvasBatch(d,plan,axis,24.5);const size=axis==='x'?'width':'height',cross=axis==='x'?'y':'x',units=plan.units.map(u=>c.canvasUnionBounds(u.ids.map(id=>c.canvasElementBounds(d,d.notes.find(n=>n.id===id))))).sort((a,b)=>a[axis]-b[axis]);for(let i=1;i<units.length;i++){near(units[i][axis]-units[i-1][axis]-units[i-1][size],24.5);near(units[i][cross],units[0][cross]);}near(d.notes[1].x-d.notes[0].x,before[1].x-before[0].x);near(d.notes[1].y-d.notes[0].y,before[1].y-before[0].y);const change=c.canvasChange(before,d.notes,'a');c.applyCanvasChange(d,change,true);assert.equal(c.boardStamp(d.notes),c.boardStamp(before));c.applyCanvasChange(d,change,false);assert.ok(c.validModel(d));}
});
test('invalid gap values and stale packing plans leave every record unchanged',()=>{
 const d=fixture(),plan=c.makeCanvasTransformPlan(d,'a',['n0','n1']);for(const gap of [-1,4001,NaN,Infinity,'24']){const before=JSON.stringify(d);assert.throws(()=>c.packCanvasBatch(d,plan,'x',gap));assert.equal(JSON.stringify(d),before);}d.notes[1].body='Remote';const before=JSON.stringify(d);assert.throws(()=>c.packCanvasBatch(d,plan,'y',24));assert.equal(JSON.stringify(d),before);
});
test('fitting a frame changes only its border and respects rotated content, padding and title space',()=>{
 const d=frameFixture();d.notes[0].rotation=45;const before=structuredClone(d.notes),children=c.canvasUnionBounds(d.notes.filter(n=>n.canvasFrame==='frame').map(n=>c.canvasElementBounds(d,n))),plan=c.makeCanvasFrameFitPlan(d,'frame');c.fitCanvasFrame(d,plan,16);const frame=d.notes.find(n=>n.id==='frame');near(frame.x,children.x-16);near(frame.y,children.y-48);near(frame.width,children.width+32);near(frame.height,children.height+64);assert.equal(c.boardStamp(d.notes.filter(n=>n.id!=='frame')),c.boardStamp(before.filter(n=>n.id!=='frame')));const change=c.canvasChange(before,d.notes,'a');c.applyCanvasChange(d,change,true);assert.equal(c.boardStamp(d.notes),c.boardStamp(before));c.applyCanvasChange(d,change,false);assert.ok(c.validModel(c.packWorkspace(d)));
});
test('frame fit refuses stale composition, edited children and oversized padding atomically',()=>{
 for(const modify of [d=>d.notes[2].canvasFrame='frame',d=>d.notes[0].body='Edited',d=>d.notes[0].archivedAt=Date.now()]){const d=frameFixture(),plan=c.makeCanvasFrameFitPlan(d,'frame');modify(d);const before=JSON.stringify(d);assert.throws(()=>c.fitCanvasFrame(d,plan,16));assert.equal(JSON.stringify(d),before);}const d=frameFixture(),plan=c.makeCanvasFrameFitPlan(d,'frame');for(const padding of [-1,NaN,Infinity,4000]){const before=JSON.stringify(d);assert.throws(()=>c.fitCanvasFrame(d,plan,padding));assert.equal(JSON.stringify(d),before);}
});
test('hit testing ignores empty stroke boxes and frame interiors and follows rotated paths',()=>{
 const d=fixture(),line=c.canvasStrokeRecord({id:'line',folder:'a',kind:'line'},[{x:0,y:0},{x:200,y:200}]);c.commitCanvasElement(d,line);assert.equal(c.canvasHitTest(d,line,{x:100,y:100}),true);assert.equal(c.canvasHitTest(d,line,{x:20,y:170}),false);line.rotation=90;assert.equal(c.canvasHitTest(d,line,{x:20,y:180}),true);assert.equal(c.canvasHitTest(d,line,{x:20,y:20}),false);const frame={...d.notes[0],id:'frame',canvasKind:'frame',x:0,y:0,width:500,height:300};assert.equal(c.canvasHitTest(d,frame,{x:250,y:150}),false);assert.equal(c.canvasHitTest(d,frame,{x:250,y:10}),true);assert.equal(c.canvasHitTest(d,frame,{x:499,y:200}),true);const ellipse=d.notes[1];assert.equal(c.canvasHitTest(d,ellipse,{x:ellipse.x,y:ellipse.y},undefined,0),false);
});
