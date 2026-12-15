const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const {readFileSync,readdirSync}=require('node:fs');
const {join}=require('node:path');
const root=join(__dirname,'..');
const read=f=>readFileSync(join(root,f),'utf8').replaceAll('\r\n','\n');
const js=read('analytics.js'), index=read('index.html');
const embedded=index.match(/<script data-product="menufits-analytics">\n([\s\S]*?)<\/script>/)[1];
const home='https://menufits.kokokikaku.com';
const key='menufitsAnalyticsConsentV1', legacy='menufitsAnalyticsOptOut';
const langTags=['ja','en','fr','it','es','de','pt-BR','ko','zh-Hans','zh-Hant'];
const checkout=['pro-unlock.html','en/pro-unlock.html'];

function qa({url=home+'/privacy.html',tag='ja',store=new Map(),denied=false,unwritable=false,navigator={},source=js,browser={},panel=true}={}) {
 const scripts=[], listeners=new Map(), queries=new Map();let reloaded=0;
 const elements=['heading','intro','state','allow','deny'];
 const controls=Object.fromEntries(elements.map(k=>[k,{textContent:'',disabled:false,hidden:true}]));
 const section={querySelector(s){return controls[s.replace(/^\[data-consent-([a-z]+)\]$/,'$1')];}};
 const c={
   URL,navigator,location:{href:url,reload(){reloaded++;}},
   document:{readyState:'complete',documentElement:{lang:tag},querySelectorAll(selector){queries.set(selector,true);return [];},
     getElementById:id=>panel&&id==='analytics-settings'?section:null,
     createElement:tag=>({tag,removed:false,remove(){this.removed=true;}}),
     head:{appendChild(s){scripts.push(s);}}},
   localStorage:{
     getItem(k){if(denied)throw Error('denied');return store.get(k)||null;},
     setItem(k,v){if(denied||unwritable)throw Error('quota');store.set(k,v);},
     removeItem(k){if(denied||unwritable)throw Error('quota');store.delete(k);}
   },
   addEventListener(type,fn){listeners.set(type,fn);},
   ...browser
 };
 c.window=c;
 vm.runInNewContext(source,c);
 return {c,scripts,listeners,queries,controls,section,store,
   click:(button,trusted=true)=>controls[button].onclick({isTrusted:trusted}),
   invoke:(type,detail)=>listeners.get(type)(detail),
   calls:()=>Array.from(c.dataLayer||[],item=>Array.from(item)),
   reloads:()=>reloaded
 };
}

test('shared and standalone consent code are byte-identical and offline keeps a safe stub',()=>{
 assert.equal(embedded,js);
 assert.match(index.split('<script data-product="menufits-analytics">')[0],/window\.trackEvent = window\.trackEvent \|\| function\(\)\{\}/);
 assert.doesNotMatch(index.replace(/<script data-product="[^"]+">[\s\S]*?<\/script>/g,''),/www\.googletagmanager\.com\/gtag\/js/);
});

test('all tracked static routes use the shared gate; checkout pages remain analytics-free',()=>{
 for(const f of [...readdirSync(root).filter(x=>x.endsWith('.html')),...readdirSync(join(root,'en')).filter(x=>x.endsWith('.html')).map(x=>'en/'+x)]){
   const html=read(f);
   if(checkout.includes(f)){assert.doesNotMatch(html,/analytics\.js|googletagmanager|gtag\(/,f);continue;}
   assert.doesNotMatch(html,/<(?:script|link)[^>]*(?:src|href)="https:\/\/[^"]*(?:googletagmanager|google-analytics|doubleclick)\./i,f);
   if(/<script src="(?:\.\.\/)?analytics\.js"><\/script>/.test(html)){
     const path=f==='en/index.html'?'/en/':'/'+f;
     const p=qa({url:home+path,store:new Map([[key,'yes']]),panel:false});
     assert.equal(p.scripts.length,1,f+' is supported when opted in');
     assert.equal(qa({url:home+path,panel:false}).scripts.length,0,f+' off by default');
   }
 }
});

test('fresh visitors, programmatic actions and legacy refusals never load a vendor',()=>{
 for(const store of [new Map(),new Map([[key,'no']]),new Map([[legacy,'1']]),new Map([[legacy,'1'],[key,'yes']])]) {
   const p=qa({store});
   p.click('allow',false);
   p.c.trackEvent('menu_editor_open',{entry:'landing'});
   assert.equal(p.scripts.length,0);
   assert.equal(p.c.gtag,undefined);
   assert.equal(p.c.dataLayer,undefined);
   assert.equal(p.c.MenuFitsAnalytics.active(),false);
 }
});

test('explicit consent configures one tag, without advertising, raw URLs, or private fields',()=>{
 const p=qa({url:home+'/en/privacy.html?lang=fr&utm_content=mock#analytics-settings',tag:'en'});
 p.click('allow');p.invoke('focus');p.invoke('pageshow');
 assert.equal(p.store.get(key),'yes');
 assert.equal(p.scripts.length,1);
 assert.equal(p.scripts[0].referrerPolicy,'no-referrer');
 const calls=p.calls(), defaults=calls[0], grant=calls[1];
 assert.equal(defaults[0],'consent');assert.equal(defaults[1],'default');assert.equal(defaults[2].analytics_storage,'denied');
 assert.equal(grant[0],'consent');assert.equal(grant[1],'update');assert.equal(grant[2].analytics_storage,'granted');
 for(const k of ['ad_storage','ad_user_data','ad_personalization']){assert.equal(defaults[2][k],'denied');assert.equal(grant[2][k],'denied');}
 const config=calls.find(a=>a[0]==='config')[2];
 assert.equal(config.allow_google_signals,false);assert.equal(config.allow_ad_personalization_signals,false);
 assert.equal(config.page_location,home+'/en/privacy.html');assert.equal(config.page_referrer,'');
 assert.equal(calls.filter(a=>a[0]==='event'&&a[1]==='page_view').length,1);
 p.c.trackEvent('menu_editor_open',{entry:'landing',page_location:'private',value:'private',email:'private',ui_lang:'private'});
 p.c.trackEvent('license_unlock_success',{location:'sidebar'});
 p.c.trackEvent('purchase',{value:100});
 const after=p.calls();
 assert.equal(after.length,calls.length+1);
 assert.equal(after.at(-1)[2].entry,'landing');
 assert.equal(after.at(-1)[2].ui_lang,'fr');
 assert.doesNotMatch(JSON.stringify(after),/mock|analytics-settings|private|license_unlock_success|purchase/);
});

test('explicit reconfirmation after old denial does not change existing affiliate suppression',()=>{
 const p=qa({store:new Map([[legacy,'1']])});
 assert.equal(p.scripts.length,0);
 p.click('allow');
 assert.equal(p.scripts.length,1);
 assert.equal(p.store.get(legacy),'1');
 assert.equal(p.store.get(key),'yes:legacy');
});

test('refusal/revocation stops the pending tag; reloading or tabs do not silently restart it',()=>{
 const p=qa(), other=qa({store:p.store});
 p.click('allow');
 other.invoke('storage',{key,newValue:'yes'});
 assert.equal(other.scripts.length,1);
 p.click('deny');
 other.invoke('storage',{key,newValue:'no'});
 assert.equal(p.store.get(key),'no');
 assert.equal(p.store.get(legacy),'1');
 for(const x of [p,other]){
   x.c.trackEvent('menu_print_request');
   assert.equal(x.c.MenuFitsAnalytics.active(),false);
   assert.equal(x.scripts[0].removed,true);
   assert.equal(x.c['ga-disable-'+x.c.MENUFITS_GA_ID],true);
   assert.equal(x.calls().length,0);
 }
 assert.equal(qa({store:p.store}).scripts.length,0);
 p.click('allow');
 assert.equal(p.reloads(),1);
 assert.equal(qa({store:p.store}).scripts.length,1);
});

test('DNT, GPC, locked storage and native/file builds fail closed even with prior consent',()=>{
 for(const options of [{navigator:{doNotTrack:'1'}},{browser:{doNotTrack:'yes'}},
   {navigator:{globalPrivacyControl:true}},{denied:true},{unwritable:true},
   {browser:{ReactNativeWebView:{}}},{url:'file:///index.html'},
   {url:'https://test.example/index.html'},{url:home+'/unknown.html'}]){
   const p=qa({...options,store:new Map([[key,'yes']])});
   assert.equal(p.scripts.length,0,JSON.stringify(options));
   if(p.controls.allow.onclick)p.click('allow');
   assert.equal(p.scripts.length,0);
   assert.equal(p.c.MenuFitsAnalytics.active(),false);
 }
});

test('the license routes and pages carrying completion, license or device parameters never load analytics',()=>{
 const paths=['/pro-unlock.html','/en/pro-unlock.html','/?session_id=offline-only',
  '/?license_key=placeholder','/?token=placeholder','/guide.html?device_id=placeholder'];
 for(const path of paths){
   const p=qa({url: home+path,store:new Map([[key,'yes']]),panel:false});
   assert.equal(p.scripts.length,0,path);
   p.c.trackEvent('menu_print_request');
   assert.equal(p.c.dataLayer,undefined);
 }
});

test('analytics settings control is available in 10 locales without changing the document language',()=>{
 for(const tag of langTags){
   const p=qa({url:home+'/en/privacy.html?lang='+tag,tag:'en'});
   assert.equal(p.section.lang,tag);
   assert.equal(p.c.document.documentElement.lang,'en');
   assert.equal(p.controls.allow.hidden,false);
   assert.ok(p.controls.heading.textContent.length>3);
   assert.notEqual(p.controls.allow.textContent,p.controls.deny.textContent);
   assert.equal(p.scripts.length,0);
 }
});
