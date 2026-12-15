
const {test}=require('node:test'); const assert=require('node:assert/strict'), vm=require('node:vm'),fs=require('node:fs'),p=require('node:path');
const base=p.join(__dirname,'..');
const src=fs.readFileSync(p.join(base,'index.html'),'utf8');
const template=fs.readFileSync(p.join(base,'templates.html'),'utf8');
const eng=fs.readFileSync(p.join(base,'en/index.html'),'utf8');
const ids=['yakitori','patisserie','noodle','salon','repair','photo-studio','classroom'];
const themes=['ember','sorbet','atelier'];
const locale=(EN)=>{let id=0;const c={EN,uid:()=>++id};vm.createContext(c);vm.runInContext(src.slice(src.indexOf('/* ---------------- sample data ---------------- */'),src.indexOf('/* ---------------- state ---------------- */')),c);return vm.runInContext('SAMPLES',c);};
test('seven sample slugs have bilingual editing data, valid currency and compact original samples',()=>{
 const ja=locale(false),en=locale(true);
 for(const id of ids){
  const a=ja[id],b=en[id]; assert.ok(a&&b,id); assert.equal(a.design,b.design);
  assert.equal(a.cur,'pre'); assert.equal(b.cur,'dol');
  assert.notEqual(a.shop.name,b.shop.name);
  assert.equal(a.categories.length,2); assert.equal(b.categories.length,2);
  for(const x of [a,b]){
   assert.ok(x.shop.name&&x.shop.tagline&&x.foot.l1);
   const items=x.categories.flatMap(c=>c.items);
   assert.ok(items.length>=4&&items.length<=6);
   assert.ok(items.every(i=>i.name&&/^[\d,.]+$/.test(i.price)));
  }
  assert.ok(src.includes('value="'+id+'" data-en="'));
  assert.ok(template.includes('href="./#'+id+'"'));
  assert.ok(eng.includes('href="../?lang=en#'+id+'"'));
 }
});
test('new designs and badges match the template catalogue without removing a free design',()=>{
 assert.match(src,/const FREE_DESIGNS=\['edit','kinari','noir','shu','grid'\]/);
 for(const id of themes){assert.ok(src.includes("{id:'"+id+"'"));assert.ok(template.includes('href="./#d-'+id+'"'));}
 const data=JSON.parse(template.split('<script type="application/ld+json">')[1].split('</script>')[0])['@graph'];
 const list=data.find(x=>x['@type']==='ItemList');
 assert.equal(list.numberOfItems,14); assert.equal(list.itemListElement.length,14);
});
test('the new sample’s content is available with a safe free fallback, not an unlocked theme',()=>{
 const beg=src.indexOf('function editableSample('), end=src.indexOf('function fresh(',beg);
 for(const id of ids){
  const orig=locale(false)[id];
  for(const pro of [false,true]){
   const c={INDUSTRY_SAMPLE_IDS:ids,isPro:()=>pro,FREE_DESIGNS:['edit','kinari','noir','shu','grid'],fresh:()=>JSON.parse(JSON.stringify(orig))};
   vm.createContext(c);vm.runInContext(src.slice(beg,end),c);
   const a=vm.runInContext('editableSample('+JSON.stringify(id)+')',c);
   assert.equal(a.design,!pro&&themes.includes(orig.design)?'edit':orig.design);
   assert.equal(a.shop.name,orig.shop.name);
  }
 }
});

