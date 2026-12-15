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

test('the current four recent releases carry complete and genuine text in every language',()=>{
  const rows=JSON.parse(historyScript.match(/const copy=(\{[\s\S]*?\n\});/)[1]);
  assert.deepEqual(Object.keys(rows),languages.slice(1));
  const banners=JSON.parse(en.match(/const copy=\((\{[^\n]+\})\)\[locale\]/)[1]);
  const editor=JSON.parse(ja.match(/const editorStrings=(\{[\s\S]*?\n *\});/)[1]);
  const englishTitle=english.match(/<strong>([^<]+)<\/strong>/)[1];
  assert.equal(rows.en[22],englishTitle);
  for(const [i,key] of Object.keys(banners).entries()){
    assert.equal(rows[key][22],banners[key][8],key);
    assert.equal(rows[key][22],editor[englishTitle][i],key);
  }
  const recent=[...history.matchAll(/<h2 class="date" id="([^"]+)"><time datetime="([^"]+)">/g)].slice(0,4);
  for(const [_,id] of recent)assert.ok(historyScript.includes("['"+id+"',"),id);
  for(const [key,words] of Object.entries(rows)){
    assert.equal(words.length,26,key);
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
  assert.match(historyScript,/anchor\.hreflang='ja'/);
  assert.doesNotMatch(historyScript,/\.innerHTML|document\.write|insertAdjacentHTML/);
  assert.match(ja,/const releasePath = historyPath \+ '#' \+ releaseId/);
  assert.match(en,/link\.searchParams\.set\('lang',historyLocale\)/);
});
