const {test}=require('node:test'), a=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const repo=path.join(__dirname,'..'), html=fs.readFileSync(path.join(repo,'index.html'),'utf8');
const root=path.join(repo,'assets','fonts');
const {fonts}=JSON.parse(fs.readFileSync(path.join(root,'manifest.json'),'utf8'));
const res=(p)=>fs.readFileSync(path.join(root,p));
test('optional world typefaces are same-origin assets, present in both selectors and covered by OFL',()=>{
  const selection = id => html.slice(html.indexOf('<select id="'+id+'"'),html.indexOf('</select>',html.indexOf('<select id="'+id+'"')));
  a.equal(fonts.length,10);
  for(const font of fonts){
    const bin=res(font.file);
    a.equal(bin.length,font.sizeBytes);
    a.equal(bin.subarray(0,4).toString(),'wOF2');
    a.equal(crypto.createHash('sha256').update(bin).digest('hex'),font.sha256);
    a.ok(font.codepoints>200,font.family);
    a.match(res(font.license).toString(),/SIL OPEN FONT LICENSE/i);
    a.ok(font.source.startsWith('https://raw.githubusercontent.com/google/fonts/'));
    a.ok(html.includes('src:url("assets/fonts/'+font.file+'") format("woff2")'));
    for(const control of ['fontJp','fontEn'])a.ok(selection(control).includes('value="mf-'+font.file.replace('.woff2','')+'"'));
  }
  a.match(html,/const FREE_JP=.*Object\.keys\(MF_INTL_FONTS\)/);
  a.match(html,/const FREE_EN=.*Object\.keys\(MF_INTL_FONTS\)/);
  a.ok(!/<link[^>]+preload[^>]+assets\/fonts/.test(html));
});
test('script detection is local and print waits on font readiness',()=>{
  const js=html.slice(html.indexOf('const MF_SCRIPT_TESTS'),html.indexOf('const JPF'));
  a.match(js,/markMenuScript/);
  a.doesNotMatch(js,/\b(?:fetch|XMLHttpRequest|sendBeacon|trackEvent|localStorage)\b/);
  a.match(html,/const ready=document\.fonts\?\.ready/);
  a.match(html,/n\.dir='auto'/);
  a.match(html,/classList\.contains\('it-price'\)/);
});
