const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const get=f=>readFileSync(join(__dirname,'..',f),'utf8');
const en=get('en/index.html'),ja=get('index.html'),faq=get('faq.html'),guide=get('guide.html');

const text=(tag,id,source)=>{
 const start=source.indexOf('id="'+id+'"');
 assert.notEqual(start,-1,id);
 const range=source.slice(start).split(tag==='h3'?'<h3':'<section')[0];
 return range.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ');
};
test('compatibility describes recommendations, not platform or native-store guarantees',()=>{
 const e=text('h3','environment',en);
 assert.match(e,/recommend a current version of Chrome or Edge on a Windows PC or Mac/);
 assert.match(e,/On iPhone and iPad, try the web editor in Safari; on Android, try it in Chrome/);
 assert.match(e,/saving, print controls and typefaces can vary/);
 assert.match(e,/native app is separate from this website/);
 assert.match(e,/not synced to other browsers or devices/);
 assert.match(text('h3','environment',faq),/Web版の下書きとAndroidアプリの下書きは自動で同期しません/);
 for(const p of [get('en/terms.html'),get('tokushoho.html')])assert.match(p,/href="(?:index|faq)\.html#environment"/);
});

test('A4 is the document format and Letter fits without promising a fixed scale',()=>{
 assert.match(ja,/@page\{size:A4;margin:0\}/);
 assert.match(en,/210 × 297 mm/);
 assert.match(en,/final scale depends on the print settings and printer margins/);
 assert.match(guide,/用紙に合わせる/);
 assert.match(faq,/US Letterでは「用紙に合わせる」/);
 assert.doesNotMatch(en+ja,/\babout 94%/);
});

test('English FAQ schema and rendered FAQ agree on locale and Letter notes',()=>{
 const block=[...en.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m=>JSON.parse(m[1])).find(o=>o['@type']==='FAQPage');
 for(const name of ['Do I need to read Japanese?','Can I print on US Letter paper?']){
  const value=block.mainEntity.find(q=>q.name===name).acceptedAnswer.text;
  const visible=en.split('<h3>'+name+'</h3>')[1].split('</p>')[0].replace(/<[^>]+>/g,'').trim();
  assert.equal(visible,value);
 }
});