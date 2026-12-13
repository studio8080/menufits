const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8').replaceAll('\r\n','\n');
const validator=html.slice(html.indexOf('function validMenuData('),html.indexOf("let state, zoom='fit'"));
const startup=html.slice(html.indexOf("let state, zoom='fit'"),html.indexOf('let saveFailed='));
const persist=html.slice(html.indexOf('function persistMenu('),html.indexOf('function flushMenu('));
const collections=html.slice(html.indexOf('const damagedCollections='),html.indexOf('/* --- item library --- */'));
const good=()=>({shop:{name:'Original'},foot:{text:'Footer'},categories:[{page:1,items:[{name:'Coffee',price:'500'}]}]});
function harness(raw){
 const data=new Map(raw===undefined?[]:[['menu-template-v1',raw]]);let rejectedKey='';
 const c=vm.createContext({KEY:'menu-template-v1',localStorage:{getItem:k=>data.get(k)??null,setItem(k,v){if(k===rejectedKey)throw Error('Quota');data.set(k,v)}},fresh:good,migrate:v=>v,clearTimeout(){},T:v=>v,toast(){},menuStatus(){}});
 vm.runInContext(validator+startup+'let pendingSave=null,latestSave=null,saveFailed=false;'+persist+collections,c);
 return {data,c,run:js=>vm.runInContext(js,c),reject:key=>rejectedKey=key};
}
test('valid legacy menus keep their current contents and malformed nested records are rejected',()=>{
 const h=harness(JSON.stringify(good()));assert.equal(h.run('state.shop.name'),'Original');
 for(const value of [null,[],{categories:[null]},{shop:7,foot:{},categories:[]},{shop:{},foot:{},categories:[{items:[null]}]}]){
  h.c.incoming=value;assert.equal(h.run('validMenuData(incoming)'),false);
 }
});
test('unreadable startup data survives until a recovery copy can be written',()=>{
 const raw='{"categories":[null]}',h=harness(raw);
 assert.equal(h.run('state.shop.name'),'Original');assert.equal(h.data.get('menu-template-v1'),raw);
 h.reject('menu-template-v1-recovery');h.run("state.shop.name='New work';persistMenu()");
 assert.equal(h.data.get('menu-template-v1'),raw);assert.equal(h.run('saveFailed'),true);
 h.reject('');h.run('persistMenu()');assert.equal(h.data.get('menu-template-v1-recovery'),raw);
 assert.equal(JSON.parse(h.data.get('menu-template-v1')).shop.name,'New work');
});
test('corrupt named collections are preserved before replacement and quota failure prevents overwrite',()=>{
 const h=harness();h.data.set('slots','{"broken":null}');
 h.run("readCollection('slots',()=>Object.create(null),v=>savedRecord(v)&&Object.values(v).every(savedRecord))");
 h.reject('slots-recovery');assert.throws(()=>h.run("writeCollection('slots',{newSlot:{name:'Current'}})"));
 assert.equal(h.data.get('slots'),'{"broken":null}');
 h.reject('');h.run("writeCollection('slots',{newSlot:{name:'Current'}})");
 assert.equal(h.data.get('slots-recovery'),'{"broken":null}');assert(JSON.parse(h.data.get('slots')).newSlot);
});
test('named collections support special save names without changing their object prototype',()=>{
 const h=harness();h.run("var slots=readCollection('slots',()=>Object.create(null),savedRecord);slots['__proto__']={state:{shop:'Named save'}};writeCollection('slots',slots)");
 assert.equal(Object.hasOwn(JSON.parse(h.data.get('slots')),'__proto__'),true);
});
