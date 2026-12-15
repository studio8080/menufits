const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const src=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const isolated=src.slice(src.indexOf('const ASSET_PALETTES='),src.indexOf('function blocksOf(pg)'));
test('every menu template has a palette and three local printable asset recipes',()=>{
 const design=src.slice(src.indexOf('const DESIGNS = ['),src.indexOf('const COLORS = '));
 const actual=[...design.matchAll(/\{id:'([^']+)'/g)].map(m=>m[1]).sort();
 const dimensions=[];
 const g=new Proxy({}, {get:()=>()=>{}});
 const document={createElement:()=>({getContext:()=>g,toDataURL(){dimensions.push([this.width,this.height]);return 'data:image/png;base64,test';}})};
 const ctx={document,Path2D:class{},T:v=>v};
 vm.createContext(ctx);
 vm.runInContext(isolated,ctx);
 assert.deepEqual(Array.from(vm.runInContext('Object.keys(ASSET_PALETTES).sort()',ctx)),actual);
 for(const id of actual) assert.equal(vm.runInContext(`ASSET_KINDS.map(x=>paintDesignAsset('${id}',x[0])).filter(s=>s.startsWith('data:image/png')).length`,ctx),3);
 assert.deepEqual(dimensions.slice(0,3),[[900,280],[900,450],[360,360]]);
});
test('free entry uses existing Pro gate before it creates assets or changes state',()=>{
 const calls=[];
 const ctx={proGate:f=>{calls.push(f);return true;}};
 vm.createContext(ctx);vm.runInContext(isolated,ctx);
 vm.runInContext("showDesignAssets('1')",ctx);
 assert.deepEqual(calls,['block']);
});

