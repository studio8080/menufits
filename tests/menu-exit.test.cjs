const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path'), vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8').replaceAll('\r\n','\n');
function extract(from,to){
  const start=html.indexOf(from),end=html.indexOf(to,start);
  assert(start>=0 && end>start);
  return html.slice(start,end);
}
const persistence=extract('function validMenuData(','/* ---------------- undo / redo');
const exitUI=extract('const menuExit=',"$('.skip-link').addEventListener");
const KEY='menu-template-v1', SLOT='menu-template-slots-v1';
const menu=name=>({shop:{name},foot:{},categories:[]});
const original=JSON.stringify(menu('Original'),null,2);
function setup(raw=original,{english=false,denyRead=false}={}){
  const data=new Map([[SLOT,'named slot data']]); if(raw!==null)data.set(KEY,raw);
  const exits=[],timers=new Set(),nodes=new Map(),handlers={};
  let fail='',focused='';
  const $=id=>{
    if(id==='.mask.on'||id==='dialog[open]')return null;
    if(!nodes.has(id))nodes.set(id,{id,hidden:false,open:false,dataset:{},textContent:'',classList:{remove(){}},
      focus(){focused=id;},showModal(){this.open=true;},close(){this.open=false;handlers[id+':close']?.();},
      addEventListener(k,v){handlers[id+':'+k]=v;},setAttribute(){},click(){this.onclick({currentTarget:this});}});
    return nodes.get(id);
  };
  const runtime=vm.createContext({KEY,EN:english,$,T:(a,b)=>english?b:a,toast(){},fresh:()=>menu('Sample'),migrate:v=>v,
    setTimeout(f){timers.add(f);return f;},clearTimeout(f){timers.delete(f);},histTimer:null,
    applyingHistory:false,scheduleCommit(){},localStorage:{
      getItem(k){if(denyRead)throw Error('read denied');return data.get(k)??null;},
      setItem(k,v){if(fail==='set')throw Error('quota'); if(fail!=='silent')data.set(k,v);},
      removeItem(k){if(fail==='remove')throw Error('blocked'); data.delete(k);}
    },
    window:{addEventListener(k,v){handlers[k]=v;},scrollTo(){}},
    document:{addEventListener(){},body:{classList:{contains:()=>true}}},
    location:{reload(){exits.push('reload');},replace(url){exits.push(url);}},
    history:{replaceState(_s,_t,url){exits.push(url);}}});
  const run=src=>vm.runInContext(src,runtime);
  run(persistence+exitUI);
  return {run,$,data,exits,timers,handlers,focus:()=>focused,fail:key=>fail=key,
    edit(){run("state.shop.name='Edited';save(true)");},open(){$('#homeMenu').click();}};
}
test('cancel puts focus back without reverting the editor or the automatic draft',()=>{
  const h=setup();h.edit();h.run('flushMenu()');h.open();assert.equal(h.focus(),'#exitCancel');
  h.$('#exitCancel').click();assert.equal(h.focus(),'#homeMenu');
  assert.equal(h.run('state.shop.name'),'Edited');assert.equal(JSON.parse(h.data.get(KEY)).shop.name,'Edited');
  assert.equal(h.data.get(SLOT),'named slot data');assert.deepEqual(h.exits,[]);
});
test('save verifies the latest text, clears pending timers, and returns to the correct home page',()=>{
  for(const english of [false,true]){
    const h=setup(null,{english});h.edit();h.open();h.$('#exitSave').click();
    assert.equal(JSON.parse(h.data.get(KEY)).shop.name,'Edited');assert.equal(h.timers.size,0);
    assert.deepEqual(h.exits,english?['en/']:['#home','reload']);
  }
});
test('discard restores the exact startup data or removes the new draft, not slots; pagehide cannot revive edits',()=>{
  for(const raw of [original,null,'{"corrupt":true}']){
    const h=setup(raw);h.edit();h.run('flushMenu()');h.edit();h.open();h.$('#exitDiscard').click();
    h.handlers.pagehide();h.run("state.shop.name='late callback';save()");
    assert.equal(h.data.get(KEY)??null,raw);assert.equal(h.timers.size,0);
    assert.equal(h.data.get(SLOT),'named slot data');assert.deepEqual(h.exits,['#home','reload']);
  }
});
test('stale tabs cannot autosave, discard or save over newer content',()=>{
  const h=setup();const newer=JSON.stringify(menu('Newer'));
  h.data.set(KEY,newer);h.edit();h.run('flushMenu()');h.open();
  for(const id of ['#exitSave','#exitDiscard']){
    h.$(id).click();assert.equal(h.data.get(KEY),newer);assert.deepEqual(h.exits,[]);
    assert(h.$('#menuExit').open);assert.match(h.$('#exitError').textContent,/別のタブ/);
  }
});
test('blocked writes, removals and unverified saves keep the editor open with a backup path',()=>{
  for(const [raw,fail,id] of [[original,'set','#exitSave'],[original,'silent','#exitSave'],[null,'remove','#exitDiscard'],[original,'set','#exitDiscard']]){
    const h=setup(raw);h.edit();h.fail(fail);h.open();h.$(id).click();
    assert.equal(h.data.get(KEY)??null,raw);assert.deepEqual(h.exits,[]);assert(h.$('#menuExit').open);
    assert.equal(h.run('state.shop.name'),'Edited');assert.equal(h.$('#exitBackup').hidden,false);
    h.fail('');h.$(id).click();assert.deepEqual(h.exits,['#home','reload']);
  }
});
test('read denial is never mistaken for an empty startup checkpoint',()=>{
  const h=setup(original,{denyRead:true});h.edit();h.open();h.$('#exitDiscard').click();h.$('#exitSave').click();
  assert.deepEqual(h.exits,[]);assert.equal(h.data.get(KEY),original);assert(h.$('#menuExit').open);
});
