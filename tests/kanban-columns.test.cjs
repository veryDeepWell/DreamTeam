'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const context = vm.createContext({structuredClone, URL});
for (const filename of ['model.js','calendar-model.js', 'file-model.js','chat-model.js','document-history.js','board-model.js', 'fields.js']) {
 vm.runInContext(fs.readFileSync(path.join(__dirname,'..',filename),'utf8'), context);
}
const {legacyExample, upgradeWorkspace, validModel, boardStages, addStage, moveTask} = context;
const workspace = () => upgradeWorkspace(legacyExample(Date.now()));

test('Столбцы принадлежат канбану и сохраняются вместе с задачами в JSON', () => {
 const data = workspace(), folder = data.folders[0], other = data.folders[1];
 const column = addStage(data, folder.id, '  Ожидает ответа  ');
 const second = addStage(data, folder.id, 'Тестирование');
 assert.equal(column.name, 'Ожидает ответа');
 assert.notEqual(column.id, second.id);
 assert.equal(boardStages(folder).length, 6);
 assert.equal(boardStages(other).length, 4);
 const task = data.tasks[0];
 moveTask(data, task.id, column.id);
 assert.equal(task.stage, column.id);
 assert.ok(validModel(data));
 const imported = JSON.parse(JSON.stringify(data));
 assert.ok(validModel(imported));
 assert.equal(boardStages(imported.folders[0])[4].id, column.id);
 assert.equal(imported.tasks.find(t=>t.id===task.id).stage, column.id);
});

test('Перенос в свой столбец сохраняет порядок, чужие столбцы недоступны', () => {
 const data = workspace(), folder = data.folders[0];
 const column = addStage(data, folder.id, 'Тестирование');
 const foreign = addStage(data, data.folders[1].id, 'Чужой столбец');
 const [first, second] = data.tasks;
 moveTask(data, first.id, column.id);
 moveTask(data, second.id, column.id, first.id);
 assert.deepEqual(Array.from(data.tasks.filter(t=>t.stage===column.id), t=>t.id), [second.id,first.id]);
 moveTask(data, first.id, foreign.id);
 assert.equal(first.stage, column.id);
 first.stage = foreign.id;
 assert.equal(validModel(data), false);
});

test('Некорректные столбцы отклоняются при импорте', () => {
 for (const change of [
  f=>{f.stages=[];},
  f=>{f.stages.push({...f.stages[0]});},
  f=>{f.stages[0].name='  ';},
  f=>{f.stages[0].name='а'.repeat(201);},
  f=>{f.stages[0].id='bad"id';},
  f=>{f.stages[0].tone='bad"class';},
  f=>{f.stages[0].icon='unknown';},
  f=>{f.stages.push(null);}
 ]) {
  const data = workspace(), folder = data.folders[0];
  addStage(data, folder.id, 'Новый');
  change(folder);
  assert.equal(validModel(data), false);
 }
 const data=workspace(), folder=data.folders[0];
 assert.throws(()=>addStage(data,folder.id,'   '));
 assert.throws(()=>addStage(data,folder.id,'а'.repeat(201)));
 assert.throws(()=>addStage(data,'missing','Новый'));
 assert.equal(boardStages(folder).length, 4);
});
