'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const c=vm.createContext({});vm.runInContext(fs.readFileSync(path.join(__dirname,'..','canvas-commands.js'),'utf8'),c);
test('command search normalizes Russian case, ё and whitespace, requiring all terms across title/category/aliases',()=>{
 const items=[{id:'a',title:'Ещё настройки',category:'Компоновка',keywords:'auto layout'},{id:'b',title:'Создать фрейм',category:'Создание',keywords:'frame container'}];
 assert.deepEqual(Array.from(c.canvasCommandMatches(items,'  ЕЩЁ  '),x=>x.id),['a']);assert.deepEqual(Array.from(c.canvasCommandMatches(items,'LAYOUT компоновка'),x=>x.id),['a']);assert.equal(c.canvasCommandMatches(items,'frame layout').length,0);assert.deepEqual(Array.from(c.canvasCommandMatches(items,'   '),x=>x.id),['a','b']);
});
test('command ranking prefers exact titles then prefixes, preserves stable order, and retains unavailable reasons',()=>{
 const items=[{id:'alias',title:'Рамка',keywords:'фрейм'},{id:'middle',title:'Создать фрейм'},{id:'prefix',title:'Фрейм из выделения',reason:'Выберите элементы.'},{id:'exact',title:'Фрейм'}],before=JSON.stringify(items);
 assert.deepEqual(Array.from(c.canvasCommandMatches(items,'фрейм'),x=>x.id),['exact','prefix','middle','alias']);assert.equal(c.canvasCommandMatches(items,'фрейм')[1].reason,'Выберите элементы.');assert.equal(JSON.stringify(items),before);assert.equal(c.canvasCommandMatches(items,'<script>.*').length,0);
});
