const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const origin = 'https://menufits.kokokikaku.com';
const locales = { ja: origin + '/', en: origin + '/en/', 'x-default': origin + '/' };
const sitemap = [...read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
const markup = html => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
  .flatMap(m => { const obj=JSON.parse(m[1]); return obj['@graph'] || [obj]; });
const guides = {
  'restaurant-menu-prices.html': ['yakitori','patisserie','noodle'],
  'service-price-list.html': ['salon','repair','photo-studio','classroom']
};
test('the public sitemap contains dated canonical pages, never editor queries or unlock links', () => {
  assert.equal(sitemap.length,new Set(sitemap).size);
  assert.ok(sitemap.includes(locales.ja) && sitemap.includes(locales.en));
  for(const url of sitemap) {
    assert.equal(new URL(url).origin,origin);
    assert.doesNotMatch(url,/[?#]|(?:^|\/)(?:pro-unlock|404)\.html/);
    const file=new URL(url).pathname.slice(1)+(url.endsWith('/')?'index.html':'');
    if (file.endsWith('.pdf')) { assert.ok(fs.existsSync(path.join(__dirname,'..',file)));continue; }
    const html=read(file);
    assert.deepEqual([...html.matchAll(/<link rel="canonical" href="([^"]+)"/g)].map(m=>m[1]),[url]);
    assert.doesNotMatch(html,/<meta name="robots" content="[^"]*noindex/i);
    assert.match(html,/<title>[^<]+<\/title>/);
    assert.match(html,/<meta name="description" content="[^"]+"/);
    markup(html); // Any malformed JSON-LD should fail the suite.
  }
  for (const file of ['pro-unlock.html','en/pro-unlock.html']) {
    assert.match(read(file),/<meta name="robots" content="[^"]*noindex/i);
  }
  assert.ok(read('robots.txt').includes('Sitemap: '+origin+'/sitemap.xml'));
});
test('published homepages have reciprocal self-canonical language links and identify the same app', () => {
  for (const [lang,f] of [['ja','index.html'],['en','en/index.html']]) {
    const page=read(f);
    const alt=Object.fromEntries([...page.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g)].map(m=>[m[1],m[2]]));
    for(const [language,canonical] of Object.entries(locales)) assert.equal(alt[language],canonical);
    const app=markup(page).find(obj=>obj['@type']==='WebApplication');
    assert.equal(app.url,locales[lang]);assert.equal(app['@id'],origin+'/#app');
    assert.equal(app.publisher['@id'],'https://kokokikaku.com/#organization');
    assert.ok(app.description.includes(lang==='ja'?'サービス料金表':'service price lists'));
  }
});
for (const [file,samples] of Object.entries(guides)) {
  test(file+': English guide is discoverable as text; examples lead to real, editable samples', () => {
    const uri=locales.en+file, html=read('en/'+file);
    assert.ok(sitemap.includes(uri));
    assert.ok(read('llms.txt').includes('('+uri+')'));
    assert.ok(read('en/index.html').includes('href="'+file+'"'));
    assert.ok(html.includes('href="'+Object.keys(guides).find(other=>other!==file)+'"'));
    assert.match(html,/<html lang="en">/);
    assert.match(html,/script-src 'none'/);
    assert.doesNotMatch(html,/<script(?! type="application\/ld\+json")|<form|<iframe|buy\.stripe\.com/i);
    const graph=markup(html);
    const article=graph.find(node=>node['@type']==='Article');
    assert.equal(article.headline,html.match(/<h1>(.+?)<\/h1>/)[1]);
    assert.equal(article.description,html.match(/<meta name="description" content="([^"]+)"/)[1]);
    assert.equal(article.mainEntityOfPage['@id'],uri);
    assert.equal(article.inLanguage,'en');assert.equal(article.isAccessibleForFree,true);
    assert.equal(graph.find(node=>node['@type']==='BreadcrumbList').itemListElement.at(-1).item,uri);
    assert.ok(html.includes('datetime="'+article.datePublished+'"'));
    const links=new Set([...html.matchAll(/href="\.\.\/\?lang=en#([\w-]+)"/g)].map(m=>m[1]));
    assert.deepEqual(links,new Set(samples));
    const editor=read('index.html').split('const SAMPLES_EN = {')[1];
    for (const key of links) assert.ok(editor.includes('"'+key+'":{design:'));
    for (const match of html.matchAll(/href="#([^"]+)"/g)) assert.ok(html.includes('id="'+match[1]+'"'));
    for (const match of html.matchAll(/href="\.\/#([^"]+)"/g)) assert.ok(read('en/index.html').includes('id="'+match[1]+'"'));
  });
}

test('MenuFits privacy pages identify each language version and link to each other', () => {
  const pages = { ja: '/privacy.html', en: '/en/privacy.html' };
  for (const [lang, route] of Object.entries(pages)) {
    const html = read(route.slice(1));
    const head = html.slice(0, html.indexOf('</head>'));
    assert.ok(sitemap.includes(origin + route));
    assert.match(head, new RegExp('<html lang="' + lang + '">'));
    assert.deepEqual([...head.matchAll(/<link rel="canonical" href="([^"]+)"/g)].map(m => m[1]), [origin + route]);
    const tags = [...head.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g)];
    assert.equal(tags.length, 2);
    assert.deepEqual(Object.fromEntries(tags.map(m => [m[1], m[2]])), { ja: origin + pages.ja, en: origin + pages.en });
    const other = lang === 'ja' ? 'en' : 'ja';
    const alternateUserLinks = [...html.matchAll(/<a href="([^"]+)"[^>]*\bhreflang="([^"]+)"[^>]*>/g)]
      .filter(m => m[2] === other).map(m => new URL(m[1], origin + route).href);
    assert.ok(alternateUserLinks.includes(origin + pages[other]));
  }
});
