'use strict';
let canvasPaletteUi=null,canvasPaletteOpening=false,canvasPaletteEnterHeld=false;
function canvasPaletteButton(){return canvasIconButton('data-canvas-palette="open"','command','Команды доски · Ctrl/Cmd+Shift+P');}
function canvasCommandNormalize(value){return String(value||'').toLocaleLowerCase('ru').replace(/ё/g,'е').replace(/\s+/g,' ').trim();}
function canvasCommandMatches(commands,query){
 const words=canvasCommandNormalize(query).split(' ').filter(Boolean),phrase=words.join(' ');
 return commands.map((command,index)=>{const title=canvasCommandNormalize(command.title),search=canvasCommandNormalize([command.title,command.category,command.keywords].join(' '));if(!words.every(w=>search.includes(w)))return null;const rank=!phrase?0:title===phrase?0:title.startsWith(phrase)?1:title.includes(phrase)?2:3;return {command,index,rank};}).filter(Boolean).sort((a,b)=>a.rank-b.rank||a.index-b.index).map(row=>row.command);
}
function canvasPaletteBusy(){return canvasHistoryBusy||canvasLayoutSaving||stick||canvasPan||canvasMarquee||canvasSelectGesture||canvasStrokeGesture||canvasStrokeSaving||canvasStrokePending||canvasSpacingGesture||canvasTreeGesture||canvasRotateGesture||canvasNudge;}
function canvasPaletteContext(){return boardStamp({folder:folder?.id,scope:canvasScope(),ids:[...canvasSelection().ids].sort()});}
function canvasCommandCatalog(){
 const commands=[],s=canvasSelection(),ids=[...s.ids],fid=folder.id;let plan,planError,alignment,alignmentError;
 try{plan=makeCanvasTransformPlan(db,fid,ids,canvasFrameSizes(),canvasScope());}catch(error){planError=error;}
 try{if(!plan)throw planError;alignment=canvasMakeAlignmentPlan(plan);}catch(error){alignmentError=error;}
 const needSelection=()=>{if(!plan)throw planError||Error('Выберите объекты на доске.');return plan;};
 const movable=()=>{const p=needSelection();canvasAssertUnlocked(db,p.members.map(n=>n.id));canvasAssertFreeTransform(db,p.members);return p;};
 const createAllowed=()=>{const m=canvasNewMembership(),groups=canvasGroupMap(db,fid);if(m.canvasGroup){const path=canvasGroupPathFrom(groups,m.canvasGroup);if(path.some(id=>groups.get(id)?.locked))throw Error('Родительская группа заблокирована.');if(path.some(id=>groups.get(id)?.hidden))throw Error('Родительская группа скрыта.');}if(m.canvasFrame){canvasAssertUnlocked(db,[m.canvasFrame]);if(canvasEffectiveFlag(db,db.notes.find(n=>n.id===m.canvasFrame),'hidden'))throw Error('Родительский фрейм скрыт.');}};
 const add=(id,title,category,keywords,iconName,run,check,shortcut='')=>{let reason='';try{check?.();}catch(error){reason=error?.message||'Команда недоступна.';}commands.push({id,title,category,keywords,icon:iconName,shortcut,reason,run});};
 add('select','Инструмент «Выбор»','Инструменты','select selection курсор','select',()=>canvasSetInteractionTool('selection'));
 add('pan','Инструмент «Рука»','Инструменты','pan hand камера перемещение','hand',()=>canvasSetInteractionTool('pan'));
 for(const [kind,title,aliases,ico] of [['note','Создать заметку','note sticky текст','note'],['rect','Создать прямоугольник','rectangle rect shape фигура','shapes'],['ellipse','Создать эллипс','ellipse circle круг','shapes'],['diamond','Создать ромб','diamond','shapes'],['arrow','Создать стрелку','arrow связь','shapes'],['image','Добавить изображение','image picture файл версия','image'],['frame','Создать фрейм','frame контейнер','frame']])add('new-'+kind,title,'Создание',aliases,ico,()=>kind==='note'?editor('note'):canvasElementEditor(kind),createAllowed);
 add('line',canvasDrawingTool()==='line'?'Завершить рисование линии':'Инструмент «Линия»','Рисование','line stroke отрезок','line',()=>canvasSetDrawingTool('line'),canvasDrawingTool()==='line'?null:createAllowed);
 add('draw',canvasDrawingTool()==='draw'?'Завершить рисование карандашом':'Инструмент «Карандаш»','Рисование','draw pencil freehand рисунок','pencil',()=>canvasSetDrawingTool('draw'),canvasDrawingTool()==='draw'?null:createAllowed);
 add('select-all','Выбрать всё на текущем уровне','Выделение','select all все объекты','select',()=>{canvasDrawingMode.kind='';canvasInteraction.tool='select';s.ids=new Set(canvasVisibleNotes(db,fid).filter(canvasNoteInScope).map(n=>n.id));canvasRefreshSelection();},()=>{if(!canvasVisibleNotes(db,fid).some(canvasNoteInScope))throw Error('На этом уровне нет видимых объектов.');});
 add('clear','Снять выделение','Выделение','clear deselect убрать выбор','select',()=>{s.ids.clear();canvasRefreshSelection();},()=>{if(!ids.length)throw Error('Нет выбранных объектов.');});
 for(const [action,title] of Object.entries(canvasQuickNames))add(action,title,'Выравнивание',({left:'align left',center:'align center horizontal',right:'align right',top:'align top',middle:'align middle vertical',bottom:'align bottom','distribute-x':'distribute horizontal x','distribute-y':'distribute vertical y'})[action]+' выровнять выравнивание',canvasQuickIcons[action],()=>canvasRunQuick(action),()=>{if(!alignment)throw alignmentError;canvasArrangementPatches(db,alignment,action);});
 for(const [axis,title] of [['x','Уплотнить в ряд'],['y','Уплотнить в колонку']])add('pack-'+axis,title,'Компоновка','pack gap зазор '+(axis==='x'?'row горизонтально':'column вертикально'),canvasQuickIcons['pack-'+axis],()=>canvasRunQuick('pack-'+axis),()=>{const p=movable();validateCanvasLayoutUnits(db,p);canvasPackPatches(p,axis,canvasLayoutSettings.gap);});
 add('auto','Компоновка и размеры','Компоновка','auto layout padding margin hug fill сетка перенос отступы','settings',()=>canvasRunQuick('auto'),()=>{needSelection();if(!canvasAutoSelected())canvasAssertUnlocked(db,plan.members.map(n=>n.id));});
 add('fit-frame','Подогнать фрейм по содержимому','Компоновка','fit frame shrink сужение padding отступ','fit',()=>canvasRunQuick('fit'),()=>{const frame=canvasLayoutFrame();if(!frame)throw Error('Выберите один фрейм.');if(frame.canvasLayout)throw Error('У компоновки используйте размер Hug.');canvasAssertUnlocked(db,[frame.id]);canvasFrameFitPatch(makeCanvasFrameFitPlan(db,frame.id,canvasFrameSizes()),canvasLayoutSettings.padding);});
 add('group','Объединить в группу','Группы','group сгруппировать','group',()=>canvasGroupSelected(true),()=>{const p=needSelection();if(p.members.length<2)throw Error('Выберите хотя бы два элемента.');canvasAssertUnlocked(db,p.members.map(n=>n.id));},'Ctrl/Cmd+G');
 add('ungroup','Разгруппировать','Группы','ungroup разбить группу','ungroup',()=>canvasGroupSelected(false),()=>{needSelection();if(!plan.members.some(p=>canvasGroupUnit(db,db.notes.find(n=>n.id===p.id),canvasScope())))throw Error('Выберите участника группы.');canvasAssertUnlocked(db,plan.members.map(n=>n.id));},'Ctrl/Cmd+Shift+G');
 add('group-enter','Войти в выбранную группу','Группы','enter group внутрь','frameEnter',()=>canvasSetGroupScope(canvasSelectedGroup()),()=>{if(!canvasSelectedGroup())throw Error('Выберите одну группу.');});
 add('group-leave','Выйти из группы','Группы','leave group выйти вверх','frameEnter',()=>canvasLeaveGroup(),()=>{if(!canvasScope())throw Error('Уже открыт верхний уровень доски.');});
 add('group-settings','Настройки выбранной группы','Группы','group settings имя margin отступы','settings',()=>canvasGroupEditor(canvasSelectedGroup()),()=>{if(!canvasSelectedGroup())throw Error('Выберите одну группу.');});
 add('frame-from-selection','Создать фрейм из выделения','Фреймы','frame selection обернуть рамка','frameAdd',()=>{const p=canvasFrameSelectionPlan(),bounds=canvasFrameBounds(db,p.map(n=>n.id),canvasFrameSizes());canvasElementEditor('frame','',{plan:p,bounds});},()=>{needSelection();canvasAssertUnlocked(db,plan.members.map(n=>n.id));canvasFrameBounds(db,canvasFrameSelectionPlan().map(n=>n.id),canvasFrameSizes());});
 add('frame-members','Поместить во фрейм или вывести из него','Фреймы','frame membership назначить состав','frameEnter',()=>canvasFrameMembersEditor(),()=>{needSelection();canvasAssertUnlocked(db,plan.members.map(n=>n.id));});
 add('edit','Изменить выбранный объект','Выделение','edit редактировать текст свойства','edit',()=>canvasRunQuick('edit'),needSelection);
 add('rotate','Повернуть выделение…','Выделение','rotate rotation угол поворот','rotate',()=>canvasTransformEditor('rotate'),()=>{const p=needSelection();canvasAssertUnlocked(db,p.members.map(n=>n.id));canvasRotationPatches(p,90);});
 const h=canvasHistory();add('undo','Отменить действие','История','undo отмена','undo',()=>canvasHistoryStep(true),()=>{if(!h.undo.length)throw Error('История отмены этой доски пуста.');},'Ctrl/Cmd+Z');
 add('redo','Повторить отменённое действие','История','redo повтор история','redo',()=>canvasHistoryStep(false),()=>{if(!h.redo.length)throw Error('Нет отменённых действий для повтора.');},'Ctrl/Cmd+Shift+Z');
 add('repeat','Повторить последнюю быструю команду','История','repeat again последнее действие','redo',()=>canvasRunQuick('repeat'),()=>{const last=canvasLastQuick;if(!last)throw Error('Сначала выполните быструю команду.');if(canvasQuickNames[last.action])canvasArrangementPatches(db,canvasMakeAlignmentPlan(needSelection(),last.reference),last.action);else if(last.action.startsWith('pack-')){const p=movable();validateCanvasLayoutUnits(db,p);canvasPackPatches(p,last.action.slice(-1),last.gap);}else if(last.action==='fit'){const frame=canvasLayoutFrame();if(!frame)throw Error('Выберите один фрейм.');canvasAssertUnlocked(db,[frame.id]);canvasFrameFitPatch(makeCanvasFrameFitPlan(db,frame.id,canvasFrameSizes()),last.padding);}});
 add('snap',canvasSnapEnabled?'Отключить привязки к направляющим':'Включить привязки к направляющим','Вид','snap magnet магнит привязка направляющие','magnet',()=>canvasToggleSnap());
 add('camera-fit','Показать всю доску','Камера','fit all zoom масштаб вся доска','fit',()=>canvasFit());
 add('camera-home','Вернуть камеру к началу','Камера','home reset camera начало','canvas',()=>{Object.assign(canvasState(),{x:0,y:0,zoom:1});paintCanvas();saveCanvasViewport();});
 add('zoom-in','Приблизить доску','Камера','zoom in масштаб увеличить','plus',()=>canvasZoom(1.2));
 add('zoom-out','Отдалить доску','Камера','zoom out масштаб уменьшить','search',()=>canvasZoom(1/1.2));
 add('exchange','Обмен и снимок доски…','Обмен','export import excalidraw png svg экспорт импорт изображение снимок','download',()=>openCanvasExchange());
 return commands;
}
function canvasPaletteRows(){
 const ui=canvasPaletteUi;if(!ui||!dlg.open||dialogKind!=='canvas-palette')return;const input=$('#canvas-command-query'),list=$('#canvas-command-list');if(!input||!list)return;
 ui.rows=canvasCommandMatches(ui.commands,input.value);const enabled=ui.rows.filter(c=>!c.reason);if(!enabled.some(c=>c.id===ui.active))ui.active=enabled[0]?.id||'';
 list.innerHTML=ui.rows.map(c=>`<div id="canvas-command-${c.id}" role="option" data-canvas-command="${c.id}" aria-selected="${c.id===ui.active}" aria-disabled="${Boolean(c.reason)}" class="canvas-command-row"><span class="canvas-command-icon">${icon(c.icon,18)}</span><span class="canvas-command-copy"><b>${e(c.title)}</b><small>${e(c.reason||c.category)}</small></span>${c.shortcut?'<kbd>'+e(c.shortcut)+'</kbd>':''}</div>`).join('')||'<p class="canvas-command-empty">Команды не найдены. Попробуйте другое название.</p>';
 if(ui.active)input.setAttribute('aria-activedescendant','canvas-command-'+ui.active);else input.removeAttribute('aria-activedescendant');$('#canvas-command-count').textContent=`Найдено: ${ui.rows.length}. Доступно: ${enabled.length}.`;
}
function canvasPaletteRefresh(){const ui=canvasPaletteUi;if(!ui||dialogKind!=='canvas-palette')return;if(view!=='canvas'||!folder||canvasPaletteContext()!==ui.context){for(const c of ui.commands)c.reason='Выделение или доска изменились. Откройте палитру заново.';}else ui.commands=canvasCommandCatalog();canvasPaletteRows();}
async function openCanvasPalette(){
 if(canvasPaletteOpening||dlg.open||view!=='canvas')return;canvasPaletteOpening=true;const fid=folder.id;
 try{if(canvasLayoutSaving&&canvasLayoutSavePromise&&await canvasLayoutSavePromise===false)return;if(canvasPaletteBusy()){notify('Завершите действие на доске или сохраните незавершённый штрих.');return;}if(await canvasFinishLayoutDraft()===false)return;if(view!=='canvas'||folder.id!==fid||dlg.open||canvasPaletteBusy())return;cancelCanvasLayout();canvasPaletteUi={fid,context:canvasPaletteContext(),commands:canvasCommandCatalog(),rows:[],active:'',running:false};
  modal('canvas-palette','Команды доски',`<label class="canvas-command-label" for="canvas-command-query">Найти команду</label><input id="canvas-command-query" type="search" role="combobox" aria-autocomplete="list" aria-expanded="true" aria-controls="canvas-command-list" autocomplete="off" spellcheck="false" placeholder="Название команды, например «выровнять» или «frame»"><p class="canvas-command-help">↑ ↓ — выбор · Enter — выполнить · Esc — закрыть</p><p id="canvas-command-count" class="sr-only" role="status" aria-live="polite"></p><div id="canvas-command-list" role="listbox" aria-label="Команды доски"></div>`);
  dlg.classList.add('canvas-command-dialog');canvasPaletteRows();$('#canvas-command-query').focus({preventScroll:true});
 }finally{canvasPaletteOpening=false;}
}
async function runCanvasPaletteCommand(id){
 const ui=canvasPaletteUi;if(!ui||ui.running||dialogKind!=='canvas-palette')return;if(canvasPaletteBusy()){notify('Дождитесь завершения действия.');return;}if(view==='canvas'&&folder?.id===ui.fid)render();canvasPaletteRefresh();const command=ui.commands.find(c=>c.id===id);if(!command)return;if(command.reason){notify(command.reason);return;}ui.running=true;
 closeDialog();canvasPaletteUi=null;$('.canvas-scroll')?.focus({preventScroll:true});
 try{await command.run();}catch(error){cancelCanvasLayout();notify(error.message);}
}
function initCanvasCommands(){
 document.addEventListener('click',ev=>{if(ev.target.closest('[data-canvas-palette="open"]'))openCanvasPalette();const row=ev.target.closest('[data-canvas-command]');if(row)runCanvasPaletteCommand(row.dataset.canvasCommand);});
 document.addEventListener('pointerdown',ev=>{if(dialogKind==='canvas-palette'&&ev.target.closest('[data-canvas-command]'))ev.preventDefault();});
 document.addEventListener('pointermove',ev=>{const row=ev.target.closest('[data-canvas-command]'),ui=canvasPaletteUi;if(!ui||!row||row.getAttribute('aria-disabled')==='true'||ui.active===row.dataset.canvasCommand)return;ui.active=row.dataset.canvasCommand;for(const el of dlg.querySelectorAll('[data-canvas-command]'))el.setAttribute('aria-selected',String(el===row));$('#canvas-command-query')?.setAttribute('aria-activedescendant',row.id);});
 document.addEventListener('input',ev=>{if(ev.target.id==='canvas-command-query'&&canvasPaletteUi){canvasPaletteUi.active='';canvasPaletteRows();}});
 document.addEventListener('keydown',ev=>{
  if(ev.key==='Enter'&&canvasPaletteEnterHeld){ev.preventDefault();ev.stopImmediatePropagation();return;}
  if(view==='canvas'&&!dlg.open&&(ev.ctrlKey||ev.metaKey)&&ev.shiftKey&&(ev.code==='KeyP'||ev.key.toLowerCase()==='p')&&!ev.altKey&&!ev.isComposing&&!ev.target.isContentEditable&&!ev.target.closest('input,textarea,select,[contenteditable=true]')){ev.preventDefault();ev.stopImmediatePropagation();if(!ev.repeat)openCanvasPalette();return;}
  const ui=canvasPaletteUi;if(!ui||dialogKind!=='canvas-palette'||ev.isComposing)return;
  if(ev.key==='Escape'){ev.preventDefault();ev.stopImmediatePropagation();dismiss();return;}
  if(ev.key==='ArrowDown'||ev.key==='ArrowUp'){ev.preventDefault();ev.stopImmediatePropagation();const available=ui.rows.filter(c=>!c.reason);if(!available.length)return;const index=available.findIndex(c=>c.id===ui.active),next=(index+(ev.key==='ArrowDown'?1:-1)+available.length)%available.length;ui.active=available[next].id;canvasPaletteRows();$('#canvas-command-'+ui.active)?.scrollIntoView({block:'nearest'});}
  if(ev.key==='Enter'&&ev.target.id==='canvas-command-query'){ev.preventDefault();ev.stopImmediatePropagation();if(ev.repeat)return;canvasPaletteEnterHeld=true;if(ui.active)runCanvasPaletteCommand(ui.active);}
 },true);
 document.addEventListener('keyup',ev=>{if(ev.key==='Enter')canvasPaletteEnterHeld=false;},true);window.addEventListener('blur',()=>canvasPaletteEnterHeld=false);
 window.addEventListener('dreamteam-workspace-change',()=>{if(canvasPaletteUi)canvasPaletteRefresh();});
 dlg.addEventListener('close',()=>{if(dlg.open)return;const ui=canvasPaletteUi;canvasPaletteUi=null;if(ui&&view==='canvas'&&folder.id===ui.fid&&(!lastFocus?.isConnected||lastFocus===document.body))$('.canvas-scroll')?.focus({preventScroll:true});});
}
