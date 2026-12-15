const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8').replaceAll('\r\n','\n');
const helper=html.slice(html.indexOf('// Font readiness is limited to the sheet;'),html.indexOf("$('#printBtn').onclick="));
const face=(family,status,unicodeRange='U+0-10FFFF')=>({family,status,unicodeRange});
const node=(text,family,original='')=>{
 const v=new Map(original?[['font-family',[original,'']]]:[]);
 return {textContent:text,family,getClientRects:()=>[{}],style:{
   getPropertyValue:k=>v.get(k)?.[0]||'',getPropertyPriority:k=>v.get(k)?.[1]||'',
   setProperty:(k,x,p)=>v.set(k,[x,p]),removeProperty:k=>v.delete(k)
 }};
};
function harness({runs=[],faces=[],noFonts=false,ready=Promise.resolve(),printer='ok'}={}){
 const events=new Map(),timers=new Map(),track=[],notice=[];
 const base={};
 let next=0,prints=0,over=0;
 const win={
   addEventListener(name,cb){events.set(name,cb);},removeEventListener(name){events.delete(name);},
 };
 if(printer!=='unavailable')win.print=()=>{
   prints++;
   if(printer==='throw')throw Error('print denied');
   if(printer!=='ignored')events.get('beforeprint')?.();
 };
 const c=vm.createContext({
   window:win, URL, stage:{querySelectorAll:()=>runs},
   document:{documentElement:base,fonts:noFonts?undefined:Object.assign(faces,{ready}),
    querySelectorAll:()=>[{href:'https://fonts.googleapis.com/css2?family=Shippori+Mincho&family=Cormorant+Garamond:ital,wght@0,400;1,500'}]},
   getComputedStyle:n=>n===base?{getPropertyValue:key=>key.endsWith('-serif')?'"MF World Serif","MF Arabic Naskh",Georgia,serif':'"MF World Sans","MF Arabic Sans","MF Thai",Arial,sans-serif'}:{fontFamily:n.family},
   setTimeout(fn){const handle=++next;timers.set(handle,fn);return handle;},clearTimeout(handle){timers.delete(handle);},
   checkOverflow(){over++;},toast:value=>notice.push(value),T:(_,en)=>en,trackEvent:x=>track.push(x),
   mask:{classList:{remove(){}}}
 });
 vm.runInContext(helper,c);
 return {runs,run:x=>vm.runInContext(x,c),events,timers,track,notice,counts:()=>[prints,over],
   fire:()=>{for(const [id,fn] of [...timers])if(timers.delete(id))fn();}};
}
test('system-only paper does not wait for an unrelated optional UI face',async()=>{
 const h=harness({runs:[node('Café 500','Georgia, serif')],faces:[face('Shippori Mincho','loading')],ready:new Promise(()=>{})});
 assert.equal(await h.run('waitForPrintSheetFonts()'),true);
 assert.equal(h.timers.size,0);
});
test('a missing Google stylesheet or current failing family offers fallback rather than claiming a normal print',async()=>{
 for(const faces of [[],[face('Shippori Mincho','error','U+3040-30FF')]]){
   const h=harness({runs:[node('あお','"Shippori Mincho", serif')],faces});
   assert.equal(await h.run('waitForPrintSheetFonts()'),false);
   assert.equal(h.counts()[0],0);
 }
});
test('timeout remains bounded, failed past family and foreign unicode range are not a permanent blocker',async()=>{
 const busy=harness({runs:[node('Café','"Cormorant Garamond", serif')],faces:[face('Cormorant Garamond','loading')],ready:new Promise(()=>{})});
 const pending=busy.run('waitForPrintSheetFonts()');assert.equal(busy.timers.size,1);busy.fire();
 assert.equal(await pending,false);assert.equal(busy.timers.size,0);
 const clear=harness({runs:[node('Café','"Cormorant Garamond", serif')],faces:[face('Shippori Mincho','error'),face('Cormorant Garamond','loaded','U+0-100'),face('Cormorant Garamond','error','U+0400-04FF')]});
 assert.equal(await clear.run('waitForPrintSheetFonts()'),true);
 clear.run('requestMenuBrowserPrint(false)');
 assert.deepEqual(clear.counts(),[1,1]);assert.deepEqual(clear.track,['menu_print_request']);assert.deepEqual(clear.notice,[]);
});
test('a face resolved before the timeout is retried in regular typography',async()=>{
 let finish;
 const font=face('MF Arabic Sans','loading');
 const h=harness({runs:[node('شاي','"MF Arabic Sans", sans-serif')],faces:[font],ready:new Promise(r=>{finish=r;})});
 const promise=h.run('waitForPrintSheetFonts()');font.status='loaded';finish();
 assert.equal(await promise,true);assert.equal(h.timers.size,0);
});
test('fallback keeps cached multilingual faces and system families, strips pending links, and restores inline typography',()=>{
 const n=node('차 Café شاي ชา','"Shippori Mincho","MF Arabic Sans","MF Thai","Yu Gothic",sans-serif','"Original Browser Face"');
 const h=harness({runs:[n],faces:[face('Shippori Mincho','loading'),face('MF Arabic Sans','loaded'),face('MF Thai','error'),face('MF World Sans','loaded')]});
 h.run('requestMenuBrowserPrint(true)');
 const stack=n.style.getPropertyValue('font-family');
 assert.match(stack,/MF Arabic Sans/);assert.match(stack,/MF World Sans/);assert.match(stack,/Yu Gothic/);assert.match(stack,/sans-serif$/);
 assert.doesNotMatch(stack,/Shippori|MF Thai/);
 assert.equal(n.textContent,'차 Café شاي ชา');
 assert.equal(n.style.getPropertyPriority('font-family'),'important');
 h.events.get('afterprint')();
 assert.equal(n.style.getPropertyValue('font-family'),'"Original Browser Face"');
 assert.equal(h.timers.size,0);assert.deepEqual(h.notice,[]);
});
test('when no font library exists, available typography still includes a native generic',()=>{
 const n=node('保存したメニュー','"Shippori Mincho", "Yu Mincho", serif');
 const h=harness({runs:[n],noFonts:true});h.run('requestMenuBrowserPrint(true)');
 assert.equal(n.style.getPropertyValue('font-family'),'"Yu Mincho", serif');
 h.events.get('afterprint')();assert.equal(n.style.getPropertyValue('font-family'),'');
});
test('throwing, absent or silent print never reports PDF success or strands the fallback',()=>{
 for(const printer of ['throw','unavailable','ignored']){
   const n=node('שלום 590','"Shippori Mincho", serif','Georgia');
   const h=harness({runs:[n],printer});
   h.run('requestMenuBrowserPrint(true)');h.fire();
   assert.equal(n.style.getPropertyValue('font-family'),'Georgia');
   assert.equal(h.notice.length,1);assert.match(h.notice[0],/If the print dialog doesn’t open/);
   assert.doesNotMatch(h.notice[0],/PDF saved|created|printed/i);
   assert.deepEqual(h.track,printer==='unavailable'?[]:['menu_print_request']);
 }
});
test('orphaned print readiness cannot retain a handler on another open dialog',()=>{
 assert.match(html,/sequence===request && mask\.classList\.contains\('on'\) && \$\('#doPrint'\)===normal/);
 assert.match(html,/if\(!isCurrent\(sequence\)\)return/);
 assert.match(html,/\['beforeprint'|\(.'beforeprint'|EventListener\('beforeprint'/);
 assert.match(html,/@page\{size:A4;margin:0\}/);
 assert.match(html,/.modal \.foot:has\(#printAvailableFonts\)\{flex-wrap:wrap\}/);
 assert.match(html,/.modal \.foot:has\(#printAvailableFonts\) \.btn\{[^}]*\bmin-height:44px;[^}]*\bwhite-space:normal;/);
 assert.match(html,/@media\(max-width:460px\)\{\.modal \.foot:has\(#printAvailableFonts\) \.btn\{flex-basis:100%\}\}/);
 assert.match(html,/print-color-adjust:exact/);
});

test('serif fallback can retain a cached Arabic sans face when its serif counterpart is unavailable',()=>{
 const n=node('شاي Café','"Shippori Mincho", Georgia, serif');
 const h=harness({runs:[n],faces:[face('Shippori Mincho','loading'),face('MF Arabic Naskh','error'),face('MF Arabic Sans','loaded')]});
 h.run('requestMenuBrowserPrint(true)');
 const stack=n.style.getPropertyValue('font-family');
 assert.match(stack,/Georgia, "MF Arabic Sans", serif$/);
 assert.doesNotMatch(stack,/Shippori|Arabic Naskh/);
 h.events.get('afterprint')();
 assert.equal(n.style.getPropertyValue('font-family'),'');
});
