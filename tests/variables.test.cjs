'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const ctx=vm.createContext({structuredClone,URL});
vm.runInContext(fs.readFileSync('model.js','utf8'),ctx);
function example(){
 const d={projects:[{id:'p'}],people:[{id:'u'}]},p=d.projects[0];
 const change=(patch,id='',rev=0)=>ctx.changeVariable(d,'p','u',id,rev,patch);
 const read=text=>ctx.variableText(text,ctx.variableLookup(p));
 return {change,read,p};
}
test('aliases, pinned versions, deletion and stale edits',()=>{
 const {change,read}=example();
 const {id}=change({key:'name',kind:'text',value:'one',description:''});
 change({key:'title',value:'two'},id);
 assert.equal(read('$name ${title} {{var:'+id+':1}}'),'two two one');
 assert.throws(()=>change({key:'name',kind:'text',value:'bad',description:''}));
 assert.throws(()=>change({value:'bad'},id));
 change({removed:true},id,1);
 assert.equal(read('$name {{var:'+id+':2}}'),'⟦$name⟧ two');
 change({removed:false},id,2);
 assert.equal(read('$name'),'two');
});
test('literal code, escaped tokens, case, empty values and single pass',()=>{
 const {change,read}=example();
 change({key:'abc',kind:'text',value:'$abc',description:''});
 change({key:'empty',kind:'text',value:'',description:''});
 assert.equal(read('$abc $ABC $empty `$abc` \\$abc $42'),'$abc ⟦$ABC⟧  `$abc` $abc $42');
});
test('typed values reject malformed or unsafe input',()=>{
 for(const [kind,value] of [['color','#12'],['number','Infinity'],['date','2025-02-29'],['url','javascript:alert(1)'],['boolean','no'],['font','url(x)']])assert.equal(ctx.variableValueOK(kind,value),false);
 assert.ok(ctx.variableValueOK('url','https://example.com/'));
});
