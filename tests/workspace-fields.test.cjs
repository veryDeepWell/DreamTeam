'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const context = vm.createContext({ structuredClone, URL });
for (const filename of ['model.js','calendar-model.js', 'file-model.js','chat-model.js','document-history.js','board-model.js', 'fields.js']) {
 vm.runInContext(fs.readFileSync(path.join(__dirname,'..',filename),'utf8'), context);
}
const {seed, legacyExample, upgradeWorkspace, validModel, validValue} = context;
const sample = () => legacyExample(new Date('2026-11-24T10:20:00').getTime());

test('Чистый старт и обновление нетронутого примера дают пустое пространство', () => {
 for (const data of [seed(),upgradeWorkspace(sample(),true)]) {
  assert.ok(validModel(data));
  for (const key of ['projects','folders','tasks','notes','events','files','messages']) {
   assert.equal(data[key].length,0,key);
  }
  assert.equal(data.people.length,1);
 }
});

test('Миграция сохраняет пользовательскую правку и все связанные цели', () => {
 const old = sample();
 old.tasks.find(task => task.id === 'task-24').title = 'Проверить реальные ворота';
 const data = upgradeWorkspace(old,true);
 assert.ok(validModel(data));
 for (const [key,id] of [['tasks','task-24'],['notes','gate-note'],['files','map-file'],['messages','decision-msg']]) {
  assert.ok(data[key].some(item => item.id === id), id);
 }
 assert.equal(data.tasks.length,1);
 assert.equal(data.tasks[0].title,'Проверить реальные ворота');
 assert.equal(old.version,1);
});

test('Явный импорт старой копии сохраняет содержимое, включая её примеры', () => {
 const old = sample(), data = upgradeWorkspace(old);
 assert.ok(validModel(data));
 assert.equal(data.tasks.length,old.tasks.length);
 assert.equal(data.files.length,old.files.length);
});

test('Поля изолированы по папке и разделу, сохранены ноль и снятый флажок', () => {
 const data = upgradeWorkspace(sample());
 const folder = data.folders[0], note = data.notes[0];
 folder.fields.note.push({id:'prop_flag',kind:'flag',name:'Утверждено',active:false,visible:false});
 folder.fields.task.push({id:'prop_estimate',kind:'number',name:'Оценка',active:true,visible:false});
 data.tasks[0].prop_estimate = '0';
 note.prop_flag = '0';
 const imported = JSON.parse(JSON.stringify(data));
 assert.ok(validModel(imported));
 assert.equal(imported.notes[0].prop_flag,'0');
 assert.equal(imported.tasks[0].prop_estimate,'0');
 imported.notes[0].prop_estimate = '7';
 assert.equal(validModel(imported),false);
});

test('Типы проверяются также при импорте', () => {
 for (const [kind,value,expected] of [['number','0.25',true],['number','Infinity',false],['date','2026-02-30',false],['date','2028-02-29',true],['url','https://example.org/a',true],['url','local-file',false],['choice','А',true],['choice','В',false],['flag','0',true],['flag','2',false]]) {
  assert.equal(validValue({kind,options:['А','Б']},value),expected);
 }
});

