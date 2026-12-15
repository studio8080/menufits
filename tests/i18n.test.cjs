const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
const html = read('index.html');
const head = html.match(/<script>([\s\S]*?)<\/script>/)[1];

// <head> 先頭のスクリプト（表示言語＋解析ローダー）を、指定の条件で動かす
function run({ search = '', stored = {}, storageThrows = false, dnt = '0' } = {}) {
  const store = new Map(Object.entries(stored)), calls = [];
  const c = {
    location: { search },
    navigator: { doNotTrack: dnt },
    localStorage: {
      getItem(k) { if (storageThrows) throw Error('denied'); return store.has(k) ? store.get(k) : null; },
      setItem(k, v) { if (storageThrows) throw Error('denied'); store.set(k, v); },
    },
    document: { documentElement: {}, createElement: () => ({}), head: { appendChild() {} } },
  };
  c.window = c; vm.createContext(c);
  vm.runInContext(head, c);
  (c.dataLayer || []).forEach(a => calls.push([...a]));
  return { c, store, calls };
}

test('defaults to Japanese and leaves the page untouched', () => {
  const { c, store } = run();
  assert.equal(c.MENUFITS_LANG, 'ja');
  assert.equal(c.T('日本語', 'English'), '日本語');
  assert.equal(c.document.documentElement.lang, undefined);
  assert.equal(store.has('menufitsLang'), false);
});

test('?lang=en switches to English and remembers it', () => {
  const { c, store } = run({ search: '?lang=en' });
  assert.equal(c.MENUFITS_LANG, 'en');
  assert.equal(c.T('日本語', 'English'), 'English');
  assert.equal(c.document.documentElement.lang, 'en');
  assert.equal(store.get('menufitsLang'), 'en');
});

test('the remembered language applies without a parameter, and ?lang=ja overrides it', () => {
  assert.equal(run({ stored: { menufitsLang: 'en' } }).c.MENUFITS_LANG, 'en');
  const back = run({ search: '?x=1&lang=ja', stored: { menufitsLang: 'en' } });
  assert.equal(back.c.MENUFITS_LANG, 'ja');
  assert.equal(back.store.get('menufitsLang'), 'ja');
});

test('unknown values and blocked storage fall back to Japanese', () => {
  assert.equal(run({ search: '?lang=xx' }).c.MENUFITS_LANG, 'ja');
  assert.equal(run({ search: '?lang=english' }).c.MENUFITS_LANG, 'ja');
  assert.equal(run({ storageThrows: true }).c.MENUFITS_LANG, 'ja');
  // 保存できなくても、パラメータがあればそのページは英語で出す
  assert.equal(run({ search: '?lang=en', storageThrows: true }).c.MENUFITS_LANG, 'en');
});

for (const [name, src] of [['index.html inline loader', null], ['analytics.js', read('analytics.js')]]) {
  test(name + ': consent is denied by default for EEA/UK/CH before config, with ui_lang', () => {
    let calls;
    if (src) {
      const c = { navigator: { doNotTrack: '0' }, localStorage: { getItem: () => null },
        document: { documentElement: { lang: 'en' }, createElement: () => ({}), head: { appendChild() {} } } };
      c.window = c; vm.createContext(c); vm.runInContext(src, c);
      calls = c.dataLayer.map(a => [...a]);
    } else {
      calls = run({ search: '?lang=en' }).calls;
    }
    const iConsent = calls.findIndex(a => a[0] === 'consent' && a[1] === 'default');
    const iConfig = calls.findIndex(a => a[0] === 'config');
    assert.ok(iConsent >= 0 && iConsent < iConfig, 'consent default must come before config');
    const region = calls[iConsent][2].region;
    for (const cc of ['DE', 'FR', 'IE', 'GB', 'CH', 'NO']) assert.ok(region.includes(cc), cc);
    assert.ok(!region.includes('JP') && !region.includes('US'));
    assert.equal(calls[iConsent][2].analytics_storage, 'denied');
    const up = calls.find(a => a[0] === 'set' && a[1] === 'user_properties');
    assert.equal(up[2].ui_lang, 'en');
  });
}

test('English UI never falls back to the yen payment link', () => {
  assert.match(html, /const proPurchaseUrl=\(\)=>EN\?\(internationalCheckoutHeld\(\)\?'':PRO_PURCHASE_URL_EN\):PRO_PURCHASE_URL;/);
  assert.doesNotMatch(html, /location\.href=PRO_PURCHASE_URL;/);
});

test('English samples use the same keys as the Japanese ones', () => {
  const keys = src => [...src.matchAll(/^  (\w+):\{$/gm)].map(m => m[1]);
  const ja = html.slice(html.indexOf('const SAMPLES = {'), html.indexOf('SAMPLES.blank = {'));
  const en = html.slice(html.indexOf('const SAMPLES_EN = {'), html.indexOf('if(EN){ SAMPLES.washokuJa'));
  assert.deepEqual(keys(en).sort(), keys(ja).sort());
});

test('en/pro-unlock.html records a US$19 purchase once and returns to the English editor', () => {
  const page = read('en/pro-unlock.html');
  const script = page.match(/<script>\s*\/\*[-\s]+Stripe[\s\S]*?<\/script>/)[0].replace(/^<script>|<\/script>$/g, '');
  // 日本語版と処理がずれていないこと（文言・金額・戻り先以外は同じ）
  const ja = read('pro-unlock.html').match(/<script>\s*\/\*[-\s]+Stripe[\s\S]*?<\/script>/)[0];
  const norm = src => src.replace(/\r/g, '').replace(/'[^'\n]*'/g, "''").replace(/\/\*[\s\S]*?\*\//, '').replace(/\d+/g, '0');
  assert.equal(norm(script), norm(ja.replace(/^<script>|<\/script>$/g, '')));
  const calls = [], nodes = new Map();
  const c = {
    URLSearchParams, location: { search: '?session_id=cs_test_en', href: '' },
    document: { getElementById(id) { if (!nodes.has(id)) nodes.set(id, {}); return nodes.get(id); } },
    localStorage: { getItem: () => null, setItem() {} },
    fetch() { return new Promise(() => {}); }, setTimeout() {},
    trackEvent: (...a) => calls.push(a),
  };
  c.window = c; vm.createContext(c); vm.runInContext(script, c);
  c.showReady('MNPRO-TEST'); c.showReady('MNPRO-TEST');
  assert.equal(calls.length, 1);
  assert.equal(calls[0][1].currency, 'USD');
  assert.equal(calls[0][1].value, 19);
  assert.match(script, /location\.href = '\.\.\/\?lang=en';/);
});

test('preview languages do not translate user text or choose the yen checkout',()=>{
  for(const [code,preview,cancel] of [['fr','Aperçu','Annuler'],['it','Anteprima','Annulla'],['es','Vista previa','Cancelar'],['de','Druckvorschau','Abbrechen'],["pt-BR","Prévia","Cancelar"],["ko","미리 보기","취소"],["zh-Hans","预览","取消"],["zh-Hant","預覽","取消"]]){
    const {c,store}=run({search:'?lang='+code});
    assert.equal(c.document.documentElement.lang,code);
    assert.equal(store.get('menufitsLang'),code);
    assert.equal(c.T('仕上がり確認','Preview'),preview);
    assert.equal(c.T('キャンセル','Cancel'),cancel);
    assert.equal(c.T('¥1,480','US$19'),'US$19');
    assert.equal(c.T('pro.html','en/#pricing'),'en/#pricing');
    assert.equal(c.T('そのまま','<Demo & Co.>'),'<Demo & Co.>');
    assert.equal(run({stored:{menufitsLang:code}}).c.MENUFITS_LANG,code);
    assert.equal(run({search:'?lang='+code,storageThrows:true}).c.MENUFITS_LANG,code);
  }
});
test('UI language controls are separate from bilingual menu samples',()=>{
  const en=read('en/index.html');
  for(const source of [html,en]){
    assert.ok(source.includes('for="homeLanguage"'));
    for(const locale of ['ja','en','fr','it','es','de','pt-BR','ko','zh-Hans','zh-Hant'])assert.ok(source.includes('value="'+locale+'" lang="'+locale+'"'));
  }
  assert.ok(html.includes('for="editorLanguage"'));
  assert.ok(html.includes('id="starterLang"'));
  const handler=html.slice(html.indexOf('languageInput.onchange='),html.indexOf("$('#homeLanguage').onchange="));
  assert.doesNotMatch(handler,/location[.](?:replace|assign|href)|resetHistory|writeMenuRaw|localStorage[.]clear|[.]reload[(]/);
  assert.ok(handler.includes("history.replaceState(null,'','?lang='+value+'#app')"));
});

test('only preview query URLs are marked noindex; neither preview has a stand-in public locale page',()=>{
  for(const source of [html,read('en/index.html')]){
    const script=source.match(/<script data-language-preview>([\s\S]+?)<\/script>/)[1];
    for(const query of ['','?lang=ja','?lang=en','?lang=fr','?lang=it','?lang=es','?lang=de','?lang=pt-BR','?lang=ko','?lang=zh-Hans','?lang=zh-Hant','?lang=xx']){
      const robots={dataset:{},content:'index,follow'};
      const document={querySelector:()=>robots,head:{append(){}}};
      vm.runInNewContext(script,{document,location:{search:query},URLSearchParams});
      assert.equal(robots.content,['?lang=fr','?lang=it','?lang=es','?lang=de','?lang=pt-BR','?lang=ko','?lang=zh-Hans','?lang=zh-Hant'].includes(query)?'noindex,follow':'index,follow');
    }
    assert.doesNotMatch(source, /hreflang="(?:fr|it|es|de|pt-BR|ko|zh-Hans|zh-Hant)"|href="\/(?:fr|it|es|de|pt-BR|ko|zh-Hans|zh-Hant)\//);
  }
  assert.doesNotMatch(read('sitemap.xml'), /kokokikaku\.com\/(?:fr|it|es|de|pt-BR|ko|zh-Hans|zh-Hant)\//);
});

test('ES/DE contain real translated UI strings, without changing non-UI values or expanding billing',()=>{
  const dictionary=JSON.parse(html.match(/const editorStrings=(\{[\s\S]*?\n *\});/)[1]);
  for(const [i,locale] of [[2,'es'],[3,'de']]){
    // 282 existing copy keys + seven international font labels and three release strings.
    assert.equal(Object.keys(dictionary).length,297);
    assert.ok(Object.values(dictionary).every(words=>words.length===8 && words[i].trim()));
    const {c}=run({search:'?lang='+locale});
    assert.equal(c.T('PDF / 印刷','PDF / Print'),locale==='es'?'PDF / Imprimir':'PDF / Drucken');
    assert.equal(c.T('価格','Price'),locale==='es'?'Precio':'Preis');
    assert.equal(c.T('自作テキスト','Own café & 7 €'),'Own café & 7 €');
    assert.match(c.T('保存前に確認','Save before going home?'),locale==='es'?/Guardar/:/speichern/);
    assert.equal(c.T('¥1,480','US$19'),'US$19');
    assert.equal(c.T('pro.html','en/#pricing'),'en/#pricing');
    assert.equal(c.T('メニュー作成日','Unsupported UI sample'),'Unsupported UI sample');
  }
});

test('PT-BR, Korean and both Chinese variants translate print controls, not edited menu text',()=>{
  const dictionary=JSON.parse(html.match(/const editorStrings=(\{[\s\S]*?\n *\});/)[1]);
  for(const [i,t] of ["pt-BR","ko","zh-Hans","zh-Hant"].entries()){
    const {c}=run({search:'?lang='+t});
    assert.equal(c.MENUFITS_LANG,t);
    assert.equal(c.T('印刷','PDF / Print'),dictionary['PDF / Print'][4+i]);
    assert.equal(c.T('仕上がり確認','Preview'),dictionary.Preview[4+i]);
    assert.equal(c.T('価格','Price'),dictionary.Price[4+i]);
    assert.equal(c.T('作品原稿','お店 · 空白页 · $14.90'),'お店 · 空白页 · $14.90');
    assert.equal(c.T('¥1,480','US$19'),'US$19');
    assert.equal(c.T('pro.html','en/#pricing'),'en/#pricing');
    assert.ok(Object.values(dictionary).every(a=>a.length===8&&a[4+i].trim()));
  }
});

test('all eight print fallback preview locales translate the six live interface strings in order', () => {
  const buttons = {
    fr: ['Imprimer avec les polices disponibles', 'Vérifier à nouveau les polices'],
    it: ['Stampa con i caratteri disponibili', 'Verifica di nuovo i caratteri'],
    es: ['Imprimir con las fuentes disponibles', 'Volver a comprobar las fuentes'],
    de: ['Mit verfügbaren Schriften drucken', 'Schriften erneut prüfen'],
    'pt-BR': ['Imprimir com as fontes disponíveis', 'Verificar as fontes novamente'],
    ko: ['사용 가능한 글꼴로 인쇄', '글꼴 다시 확인'],
    'zh-Hans': ['使用可用字体打印', '重新检查字体'],
    'zh-Hant': ['使用可用字型列印', '重新檢查字型'],
  };
  const statuses = [
    'Print and PDF',
    'Checking the fonts. You can continue with available fonts without waiting.',
    'Some fonts aren’t ready. Continue with loaded built-in fonts and fonts on your device. In print preview, check the characters and line breaks.',
    'If the print dialog doesn’t open, try Print from your browser menu.',
  ];
  for (const [locale, [choose, retry]] of Object.entries(buttons)) {
    const {c} = run({search: '?lang=' + locale});
    assert.equal(c.MENUFITS_LANG, locale);
    assert.equal(c.T('', 'Print with available fonts'), choose, locale);
    assert.equal(c.T('', 'Check fonts again'), retry, locale);
    for (const s of statuses) {
      assert.notEqual(c.T(s, s), s, locale + ': ' + s);
      assert.doesNotMatch(c.T('', s), /[<>]|\uFFFD/, locale);
    }
  }
  assert.equal(run().c.T('使える書体で印刷', 'Print with available fonts'), '使える書体で印刷');
  assert.equal(run({search: '?lang=en'}).c.T('使える書体で印刷', 'Print with available fonts'), 'Print with available fonts');
});
