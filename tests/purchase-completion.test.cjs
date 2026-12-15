const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const {join}=require('node:path');
const {createHash}=require('node:crypto');

const TICKET='synthetic-completion-only';
const LICENSE='QA-only-illustrative-key';
const DEVICE='QA-existing-device';
const issue='/menufitsIssueLicense';
const verify='/menufitsVerifyLicense';
const licenseStore='menufitsWebLicense';
const deviceStore='menufitsDeviceId';

function model(script,{issueSequence=[],verifySequence=[],ticket=TICKET,blockedStorage=false,stored=new Map([[deviceStore,DEVICE]])}={}) {
  const nodes=new Map(['pending','ready','failed','expired'].map(id=>[id,{hidden:id!=='pending',disabled:false,textContent:''}]));
  const requests=[], timers=[], analytics=[], copies=[], mutations=[];
  const ctx={
    URLSearchParams, location:{search:ticket?'?session_id='+encodeURIComponent(ticket):'',href:''},
    document:{getElementById(id) {
      if(!nodes.has(id))nodes.set(id,{hidden:id!=='pending',disabled:false,textContent:''});
      return nodes.get(id);
    }},
    navigator:{clipboard:{writeText(s){copies.push(s);return Promise.resolve();}}},
    localStorage:{
      getItem(key){if(blockedStorage)throw Error('denied');return stored.get(key)||null;},
      setItem(key,value){if(blockedStorage)throw Error('denied');mutations.push(key);stored.set(key,value);}
    },
    setTimeout(fn,delay){timers.push({fn,delay});},
    fetch(raw){
      const u=new URL(raw);
      const queue=u.pathname===issue?issueSequence:u.pathname===verify?verifySequence:null;
      assert.ok(queue,'only mocked entitlement calls are allowed');
      requests.push(u);
      const response=queue.shift();
      if(response instanceof Error)return Promise.reject(response);
      return Promise.resolve({json:()=>Promise.resolve(response||{})});
    },
    trackEvent:(...args)=>analytics.push(args), gtag:(...args)=>analytics.push(args)
  };
  ctx.window=ctx;vm.createContext(ctx);vm.runInContext(script,ctx);
  const flush=async()=>{await new Promise(resolve=>setImmediate(resolve));};
  return {nodes,requests,timers,analytics,copies,stored,mutations,flush,location:ctx.location,
    click:id=>nodes.get(id).onclick(),
    advance:async()=>{
      const timer=timers.shift();assert.equal(timer?.delay,1500);timer.fn();await flush();
    }};
}

for(const [file,next] of [['pro-unlock.html','./'],['en/pro-unlock.html','../?lang=en']]) {
  const html=readFileSync(join(__dirname,'..',file),'utf8').replaceAll('\r\n','\n');
  const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  const script=scripts[0][1];
  const api=new URL(script.match(/var FUNCTIONS_BASE = '([^']+)';/)[1]).origin;

  test(file+' loads only entitlement code and prevents referrer forwarding',()=>{
    const csp=html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];
    const dirs=Object.fromEntries(csp.split(';').map(s=>{const [d,...vals]=s.trim().split(/\s+/);return [d,vals];}));
    assert.equal((html.match(/<script\b/g)||[]).length,1);
    assert.equal(scripts.length,1);
    assert.deepEqual(dirs['script-src'],["'sha256-"+createHash('sha256').update(script).digest('base64')+"'"]);
    assert.deepEqual(dirs['connect-src'],[api+issue,api+verify]);
    assert.deepEqual(dirs['style-src'],["'self'","'unsafe-inline'"]);
    assert.deepEqual(dirs['font-src'],["'self'",'data:']);
    assert.deepEqual(dirs['img-src'],["'self'",'data:']);
    assert.deepEqual(dirs['form-action'],["'none'"]);
    assert.match(html,/<meta name="robots" content="noindex,nofollow">/);
    assert.match(html,/<meta name="referrer" content="no-referrer">/);
    assert.ok(html.indexOf('name="referrer"')<html.indexOf('<link'));
    assert.ok(!/<link\b[^>]*href="https?:/i.test(html));
    assert.doesNotMatch(html,/analytics\.js|google-analytics\.com|googletagmanager|trackEvent|menufitsPurchaseTracked|transaction_id|history\.replaceState/);
    const outward=[...html.matchAll(/<a\b[^>]*target="_blank"[^>]*>/g)];
    assert.ok(outward.length);
    for(const a of outward)assert.match(a[0],/rel="noopener noreferrer"/);
  });

  test(file+' displays, copies, and unlocks a synthetic license without analytics',async()=>{
    const p=model(script,{issueSequence:[{found:true,key:LICENSE}],verifySequence:[{valid:true}]});
    await p.flush();
    assert.equal(p.nodes.get('pending').hidden,true);
    assert.equal(p.nodes.get('ready').hidden,false);
    assert.equal(p.nodes.get('keyval').textContent,LICENSE);
    p.click('copyBtn');
    assert.deepEqual(p.copies,[LICENSE]);
    assert.equal(p.stored.has(licenseStore),false);
    p.click('unlockBtn');await p.flush();
    assert.equal(p.location.href,next);
    assert.equal(p.stored.get(licenseStore),LICENSE);
    assert.deepEqual(p.mutations,[licenseStore]);
    assert.deepEqual(p.requests.map(x=>x.pathname),[issue,verify]);
    assert.equal(p.requests[0].searchParams.get('session_id'),TICKET);
    assert.equal(p.requests[1].searchParams.get('key'),LICENSE);
    assert.equal(p.requests[1].searchParams.get('device'),DEVICE);
    assert.deepEqual(p.analytics,[]);
  });

  test(file+' can continue while issuance is pending and recover after reload',async()=>{
    const p=model(script,{issueSequence:[{}, {found:true,key:LICENSE}]});
    await p.flush();
    assert.equal(p.nodes.get('pending').hidden,false);
    assert.equal(p.nodes.get('ready').hidden,true);
    assert.equal(p.location.search,'?session_id='+TICKET);
    const reload=model(script,{stored:p.stored,issueSequence:[{found:true,key:LICENSE}]});
    await reload.flush();
    assert.equal(reload.nodes.get('keyval').textContent,LICENSE);
    assert.equal(reload.requests[0].searchParams.get('session_id'),TICKET);
    await p.advance();
    assert.equal(p.nodes.get('keyval').textContent,LICENSE);
    assert.equal(p.timers.length,0);
    assert.deepEqual(p.mutations,[]);
    assert.deepEqual(reload.analytics,[]);
    assert.deepEqual(p.analytics,[]);
  });

  test(file+' caps unavailable issuance, offers retry, and recovers when requested',async()=>{
    const p=model(script,{issueSequence:[new Error('synthetic network'),...Array.from({length:8},()=>({})),{found:true,key:LICENSE}]});
    await p.flush();
    for(let i=0;i<8;i++)await p.advance();
    assert.equal(p.requests.length,9);
    assert.equal(p.timers.length,0);
    assert.equal(p.nodes.get('failed').hidden,false);
    assert.equal(p.nodes.get('ready').hidden,true);
    p.click('retryBtn');await p.flush();
    assert.equal(p.nodes.get('failed').hidden,true);
    assert.equal(p.nodes.get('keyval').textContent,LICENSE);
    assert.deepEqual(p.analytics,[]);
  });

  test(file+' missing and expired completion tickets retain safe recovery screens',async()=>{
    const missing=model(script,{ticket:''});
    await missing.flush();
    assert.equal(missing.nodes.get('failed').hidden,false);
    assert.equal(missing.requests.length,0);
    const expired=model(script,{issueSequence:[{reason:'expired'}]});
    await expired.flush();
    assert.equal(expired.nodes.get('expired').hidden,false);
    assert.equal(expired.nodes.get('failed').hidden,true);
    assert.equal(expired.timers.length,0);
    assert.equal(expired.stored.has(licenseStore),false);
    assert.deepEqual(expired.analytics,[]);
  });

  test(file+' verification failures never save a license, and the same user can retry',async()=>{
    const p=model(script,{issueSequence:[{found:true,key:LICENSE}],verifySequence:[
      {valid:false,reason:'device_limit'},{valid:false,reason:'revoked'},new Error('offline'),{valid:true}
    ]});
    await p.flush();
    const messages=[];
    for(let i=0;i<3;i++){
      p.click('unlockBtn');await p.flush();
      assert.equal(p.nodes.get('unlockBtn').disabled,false);
      assert.equal(p.nodes.get('ready').hidden,false);
      assert.equal(p.stored.has(licenseStore),false);
      assert.equal(p.location.href,'');
      messages.push(p.nodes.get('unlockMsg').textContent);
    }
    assert.equal(new Set(messages).size,3);
    p.click('unlockBtn');await p.flush();
    assert.equal(p.location.href,next);
    assert.deepEqual(p.analytics,[]);
  });

  test(file+' shows the key even when the browser has blocked local storage',async()=>{
    const p=model(script,{blockedStorage:true,issueSequence:[{found:true,key:LICENSE}]});
    await p.flush();
    assert.equal(p.nodes.get('keyval').textContent,LICENSE);
    assert.equal(p.nodes.get('ready').hidden,false);
    assert.deepEqual(p.analytics,[]);
    assert.deepEqual(p.mutations,[]);
  });
}
