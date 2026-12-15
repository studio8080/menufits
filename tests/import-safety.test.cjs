const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8').replaceAll('\r\n','\n');
const part=(start,end)=>{const a=html.indexOf(start),b=html.indexOf(end,a);assert.ok(a>=0&&b>a);return html.slice(a,b);};
const draft=title=>({shop:{name:title},foot:{text:'Fictional footer'},categories:[{page:1,items:[{name:'Fictional tea',price:'500'}]}]});
function setup(){
 const key='menu-template-v1';
 const data=new Map([[key,JSON.stringify(draft('Fictional A before'))]]);
 const dom=new Map();
 const element=s=>{if(!dom.has(s))dom.set(s,{dataset:{},value:'',hidden:true});return dom.get(s);};
 const readers=[],pending=new Map(),messages=[];
 let timer=0,yes=true,denied=false,readDenied=false,renderReject='',notices=0;
 class FileReader{
  constructor(){readers.push(this);}
  readAsText(file){this.file=file;}
  loaded(){this.result=this.file.text;this.onload();}
  failed(){this.onerror();}
 }
 const isolate=vm.createContext({
  KEY:key,$:element,fresh:()=>draft('Default'),migrate:x=>x,FileReader,
  document:{addEventListener(){}},window:{addEventListener(){}},
  setTimeout(fn){pending.set(++timer,fn);return timer;},clearTimeout(t){pending.delete(t);},
  localStorage:{getItem(k){if(readDenied&&k===key)throw Error('Denied');return data.get(k)??null;},setItem(k,v){if(denied&&k===key)throw Error('Quota exceeded');data.set(k,v);},removeItem(k){data.delete(k);}},
  T:(ja,en)=>en,toast:msg=>messages.push(msg),alert:msg=>messages.push(msg),
  confirm:msg=>{messages.push(msg);return yes;},
  syncUI(){},render(){if(isolate.readState().shop.name===renderReject)throw Error('Unrenderable fixture');},
  noticeProData(){notices++;}
 });
 vm.runInContext(
  part('function validMenuData(', 'const get = p=>')+'\n'+
  part(html.includes("let menuImportRequest=")?"let menuImportRequest=":"$('#impBtn').onclick=", '// Japanese paired with a human-readable second line')+
  '\n globalThis.readState=()=>state;',isolate
 );
 const run=snippet=>vm.runInContext(snippet,isolate);
 let target=element('#impInput');
 const choose=value=>{target.files=[{text:typeof value==='string'?value:JSON.stringify(value)}];target.onchange({target});return readers.at(-1);};
 run("state.shop.name='Fictional A latest'; save();flushCommit();");
 function snapshot(){
  return {
   current:run('state.shop.name'),disk:JSON.parse(data.get(key)).shop.name,undo:run('undoStack.length'),
   redo:run('redoStack.length'),history:run('JSON.stringify([undoStack,redoStack,histBase])'),previewRestored:run('state.shop.name'),
   undoDisabled:element('#undoBtn').disabled,status:element('#menuSave').dataset.mode
  };
 }
 return {
  run,choose,snapshot,data,key,messages,lastNotice:()=>notices, probeTimers:()=>pending.size,
  accept:v=>{yes=v;},deny:v=>{denied=v;},denyRead:v=>{readDenied=v;},rejectRender:v=>{renderReject=v;},
  firePending:()=>{for(const [n,cb] of [...pending])if(pending.delete(n))cb();}
 };
}
test('JSON import fails closed on quota without replacing fictional A or clearing undo',()=>{
 const h=setup(),a=h.snapshot();
 assert.equal(a.undo,1);
 h.deny(true);h.choose(draft('Fictional B imported')).loaded();
 const after=h.snapshot();
 assert.equal(after.current,a.current);
 assert.equal(after.disk,a.disk);
 assert.equal(after.history,a.history);
 assert.equal(after.undoDisabled,false);
 assert.equal(h.lastNotice(),0);
 assert.match(h.messages.join('\n'),/current menu|unchanged|not opened/i);
});
test('JSON import cancellation keeps A and history',()=>{
 const h=setup(),a=h.snapshot();
 h.accept(false);h.choose(draft('Fictional B imported')).loaded();
 assert.deepEqual(h.snapshot(),a);
 assert.equal(h.lastNotice(),0);
});


test('approved JSON switches only after stored readback, and starts a new history',()=>{
 const h=setup();
 h.choose(draft('Fictional B imported')).loaded();
 assert.match(h.messages.join('\n'),/Replace.*undo history/i);
 assert.equal(h.snapshot().current,'Fictional B imported');
 assert.equal(h.snapshot().disk,'Fictional B imported');
 assert.equal(h.snapshot().undo,0);
 assert.equal(h.snapshot().undoDisabled,true);
 assert.equal(h.snapshot().status,'saved');
 assert.equal(h.lastNotice(),1);
 h.firePending();
 assert.equal(h.snapshot().disk,'Fictional B imported');
});
test('after a rejected import, undo and redo still affect only A, never the file',()=>{
 const h=setup();
 h.deny(true);h.choose(draft('Fictional B imported')).loaded();h.deny(false);
 h.run('doUndo()');
 assert.equal(h.snapshot().current,'Fictional A before');
 assert.equal(h.snapshot().disk,'Fictional A before');
 h.run('doRedo()');
 assert.equal(h.snapshot().current,'Fictional A latest');
 assert.equal(h.snapshot().disk,'Fictional A latest');
});
test('invalid JSON and file read errors do not trigger confirmation or writes',()=>{
 const h=setup(),a=h.snapshot();
 h.choose('{').loaded();
 h.choose(draft('Fictional B imported')).failed();
 assert.deepEqual(h.snapshot(),a);
 assert.equal(h.messages.filter(s=>/could not be opened/i.test(s)).length,2);
 assert.ok(h.messages.every(s=>!/Replace.*undo history/i.test(s)));
});
test('render failure restores A, leaves disk and history unchanged, and does not notice Pro data',()=>{
 const h=setup(),a=h.snapshot();
 h.rejectRender('Fictional B imported');
 h.choose(draft('Fictional B imported')).loaded();
 assert.deepEqual(h.snapshot(),a);
 assert.equal(h.lastNotice(),0);
});
test('a draft written by another tab is not overwritten and A remains editable',()=>{
 const h=setup(),a=h.snapshot();
 h.data.set(h.key,JSON.stringify(draft('Fictional C in another tab')));
 h.choose(draft('Fictional B imported')).loaded();
 assert.deepEqual(h.snapshot(),{...a,disk:'Fictional C in another tab'});
 assert.match(h.messages.join('\n'),/another tab/i);
});
test('denied storage reads leave current A and undo intact',()=>{
 const h=setup(),a=h.snapshot();
 h.denyRead(true);
 h.choose(draft('Fictional B imported')).loaded();
 assert.deepEqual(h.snapshot(),a);
});
test('a pending edit to A is not lost when the chosen file cannot fit',()=>{
 const h=setup();
 h.run("state.shop.name='Fictional A pending';save(true);");
 h.deny(true);
 h.choose(draft('Fictional B imported')).loaded();
 assert.equal(h.snapshot().current,'Fictional A pending');
 assert.equal(h.snapshot().disk,'Fictional A latest');
 assert.equal(h.snapshot().undoDisabled,false);
 h.deny(false);h.run('persistMenu()');h.firePending();
 assert.equal(h.snapshot().disk,'Fictional A pending');
 h.run('doUndo()');
 assert.equal(h.snapshot().current,'Fictional A latest');
});
test('older asynchronous file results cannot overwrite the newest choice or its cancel',()=>{
 const h=setup(),a=h.snapshot();
 let first=h.choose(draft('Earlier selection')),last=h.choose(draft('Latest selection'));
 h.accept(false);last.loaded();first.loaded();
 assert.deepEqual(h.snapshot(),a);
 assert.equal(h.messages.length,1);
 first=h.choose(draft('Earlier selection'));last=h.choose(draft('Latest selection'));
 h.accept(true);last.loaded();first.loaded();
 assert.equal(h.snapshot().current,'Latest selection');
 assert.equal(h.snapshot().disk,'Latest selection');
 assert.equal(h.lastNotice(),1);
});
test('stale file callbacks do not write after the editor has left',()=>{
 const h=setup(),a=h.snapshot(),reader=h.choose(draft('Fictional B imported'));
 h.run('leavingEditor=true;');reader.loaded();reader.failed();
 assert.deepEqual(h.snapshot(),a);
 assert.equal(h.messages.length,0);
});
