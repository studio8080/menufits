const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');

const read = file => readFileSync(join(__dirname, '..', file), 'utf8');
const ja = read('index.html');
const en = read('en/index.html');
const history = read('releases.html');
const first = history.match(/<h2 class="date" id="([^"]+)"><time datetime="([^"]+)">/);
const notice = ja.match(/<section class="latest-update"[^>]*>[\s\S]*?<\/section>/)[0];
const english = en.match(/<details class="latest-update"[\s\S]*?<\/details>/)[0];

test('both homes point to the newest release, including multiple releases in a day', () => {
  const [, id, date] = first;
  assert.ok(notice.includes('data-release-id="' + id + '"'));
  for (const summary of [notice, english]) {
    assert.ok(summary.includes('releases.html#' + id + '"'));
    assert.ok(summary.includes('<time datetime="' + date + '"'));
  }
  const englishTitle = english.match(/<strong>([^<]+)<\/strong>/)[1];
  assert.ok(ja.includes("summary.querySelector('strong').textContent = '" + englishTitle + "'"));
});

test('narrow layouts retain separate links to updates, not optional navigation items', () => {
  assert.match(ja, /<nav class="lphnav"[^>]*>\s*<a class="updates-nav" href="releases.html">更新情報<\/a>/);
  assert.match(en, /<nav class="phnav"[^>]*>\s*<a class="updates-nav" href="#latest-update">What's new<\/a>/);
  assert.match(english, /<summary id="latest-update">/);
  assert.match(ja, /<\/section>\s*<a class="release-brief" href="releases.html">/);
});

const historyScript=read('release-history.js');
const languages=['ja','en','fr','it','es','de','pt-BR','ko','zh-Hans','zh-Hant'];

test('the current six recent releases carry complete and genuine text in every language',()=>{
  const rows=JSON.parse(historyScript.match(/const copy=(\{[\s\S]*?\n\});/)[1]);
  assert.deepEqual(Object.keys(rows),languages.slice(1));
  const banners=JSON.parse(en.match(/const copy=\((\{[^\n]+\})\)\[locale\]/)[1]);
  const editor=JSON.parse(ja.match(/const editorStrings=(\{[\s\S]*?\n *\});/)[1]);
  const englishTitle=english.match(/<strong>([^<]+)<\/strong>/)[1];
  assert.equal(rows.en[29],englishTitle);
  for(const [i,key] of Object.keys(banners).entries()){
    assert.equal(rows[key][29],banners[key][8],key);
    assert.equal(rows[key][29],editor[englishTitle][i],key);
  }
  const recent=[...history.matchAll(/<h2 class="date" id="([^"]+)"><time datetime="([^"]+)">/g)].slice(0,6);
  for(const [_,id] of recent)assert.ok(historyScript.includes("['"+id+"',"),id);
  for(const [key,words] of Object.entries(rows)){
    assert.equal(words.length,32,key);
    assert.match(words[23],/10/);
    assert.ok(words.every(w=>typeof w==='string'&&w.trim()),key);
    assert.match(words[13],/56/);
    assert.ok(words[13].includes('Café')&&words[13].includes('Coffee'));
    assert.equal(words[19].split('|').length,3,key);
    assert.equal(words[21].split('|').length,5,key);
  }
  assert.ok(history.includes('<script src="release-history.js"></script>'));
  assert.equal((history.match(/<option lang=/g)||[]).length,languages.length);
  for(const tag of languages)assert.ok(history.includes('lang="'+tag+'" value="'+tag+'"'));
});
test('history routes preserve the existing anchor scheme, canonical, and explicit language fallback',()=>{
  assert.ok(history.includes('rel="canonical" href="https://menufits.kokokikaku.com/releases.html"'));
  assert.doesNotMatch(read('sitemap.xml'),/releases\.html\?lang=/);
  assert.match(historyScript,/url\.searchParams\.set\('lang',tag\)/);
  assert.match(historyScript,/robots\.content=tag==='ja'\?'index,follow':'noindex,follow'/);
  assert.match(historyScript,/older\.forEach\(section=>section.lang='ja'\)/);
  const pairs=historyScript.match(/const englishArticleLinks=new Map\(\[([\s\S]*?)\]\);/)[1];
  assert.deepEqual([...pairs.matchAll(/\['([^']+)','([^']+)'\]/g)].map(([,ja,en])=>[ja,en]),[
    ['menu-food-price-guide.html','en/restaurant-menu-prices.html'],
    ['menu-service-price-guide.html','en/service-price-list.html'],
  ]);
  assert.match(historyScript,/const englishHref=tag==='en'&&englishArticleLinks\.get\(anchor\.getAttribute\('href'\)\)/);
  assert.match(historyScript,/if\(englishHref\)anchor\.setAttribute\('href',englishHref\)/);
  assert.match(historyScript,/anchor\.hreflang=englishHref\?'en':'ja'/);
  assert.doesNotMatch(historyScript,/\.innerHTML|document\.write|insertAdjacentHTML/);
  assert.match(ja,/const releasePath = historyPath \+ '#' \+ releaseId/);
  assert.match(en,/link\.searchParams\.set\('lang',historyLocale\)/);
});


test('all new headlines and body lines agree across both home routes and history',()=>{
  const rows=JSON.parse(historyScript.match(/const copy=(\{[\s\S]*?\n\});/)[1]);
  const editor=JSON.parse(ja.match(/const editorStrings=(\{[\s\S]*?\n *\});/)[1]);
  const banners=JSON.parse(en.match(/const copy=\((\{[^\n]+\})\)\[locale\]/)[1]);
  const bodies=JSON.parse(en.match(/const releaseCopy=(\{[^\n]+\});/)[1]);
  const firstCard=history.match(/<section class="card" aria-labelledby="2026-12-16-print-available-fonts">[\s\S]*?<\/section>/)[0];
  const jaBody=[...notice.matchAll(/<div>([^<]+)<\/div>/g)].map(x=>x[1]);
  const enBody=[...english.matchAll(/<div>([^<]+)<\/div>/g)].map(x=>x[1]);
  assert.equal(jaBody.length,2);
  assert.deepEqual([...firstCard.matchAll(/<li><span class="tag imp">IMPROVED<\/span><span>([^<]+)<\/span><\/li>/g)].map(x=>x[1]),jaBody);
  assert.deepEqual(rows.en.slice(30),enBody);
  assert.match(firstCard,/使える書体で印刷できるように/);
  assert.match(firstCard,/Web版/);
  for(const [i,locale] of Object.keys(banners).entries()){
    for(const [j,part] of ['.latest-update .update-info div','.latest-update .update-info div+div'].entries()){
      assert.equal(bodies[part][i],rows[locale][30+j],locale);
      assert.equal(editor[enBody[j]][i],rows[locale][30+j],locale);
    }
    assert.equal(bodies['.release-home-card .update-dismiss'][i],editor.Dismiss[i],locale);
  }
  assert.ok(history.includes('id="2026-12-15-json-menu-import"'));
  assert.equal(rows.en[26], 'Improved JSON menu import');
  assert.ok(history.includes('id="2026-12-15-world-fonts"'));
  assert.ok(history.includes('id="2026-12-15"'));
});

test('English/preview landing shows a dismiss control once per release, without hiding the permanent heading',()=>{
  const vm=require('node:vm');
  const runtime=en.match(/\(function initFirstHomeNotice\(\)\{[\s\S]*?\}\)\(\);/)[0];
  const release='2026-12-16-print-available-fonts';
  const key='menufits.releaseNotice.'+release;
  const local=new Map([['menufits.releaseNotice.2026-12-15-json-menu-import','seen']]);
  const session=new Map();
  const harness=(localAvailable,sessionAvailable)=>{
    let focus=0;
    const card={contains:()=>true,addEventListener(type,action){this[type]=action;}};
    const close={parentElement:card,hidden:true,addEventListener(type,action){this[type]=action;}};
    const nav={addEventListener(type,action){this[type]=action;}};
    const details={dataset:{releaseId:release},open:false,querySelector:()=>({focus:()=>focus++})};
    const document={querySelector(selector){
      return {'.latest-update':details,'.release-home-card .update-dismiss':close,'.updates-nav':nav}[selector];
    }};
    const storage=(m,available)=>({
      getItem(k){if(!available)throw Error('unavailable');return m.get(k);},
      setItem(k,v){if(!available)throw Error('unavailable');m.set(k,v);}
    });
    vm.runInNewContext(runtime,{document,window:{localStorage:storage(local,localAvailable),sessionStorage:storage(session,sessionAvailable)}});
    return {details,close,nav,card,focus:()=>focus};
  };
  const first=harness(true,true);
  assert.equal(first.close.hidden,false);assert.equal(local.get(key),'seen');
  first.nav.click();assert.equal(first.details.open,true);
  first.close.click();assert.equal(first.close.hidden,true);assert.equal(first.details.open,false);
  assert.equal(first.focus(),1);assert.equal(first.details.hidden,undefined);
  const again=harness(true,true);
  assert.equal(again.close.hidden,true);
  again.nav.click();assert.equal(again.details.open,true);
  local.delete(key);
  const fallback=harness(false,true);
  assert.equal(fallback.close.hidden,false);assert.equal(session.get(key),'seen');
  fallback.card.keydown({key:'Escape',stopPropagation(){}});
  assert.equal(fallback.close.hidden,true);
  session.delete(key);
  const unavailable=harness(false,false);
  assert.equal(unavailable.close.hidden,true);
  unavailable.nav.click();assert.equal(unavailable.details.open,true);
  assert.equal(unavailable.details.hidden,undefined);
});
