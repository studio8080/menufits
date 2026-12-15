const {test}=require('node:test'), assert=require('node:assert/strict'), fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const unit=html.slice(html.indexOf('const MENU_WORD_LANGS='),html.indexOf("  const dialog=$('#menuLanguageDialog'")).trimEnd().replace(/\s*\{$/,'');
const context=vm.createContext({});
vm.runInContext(unit,context);
const lookup=(source,lang)=>context.menuWordSuggestion(source,'ja',lang);
test('hand-curated terms match whole words only, with locale chosen independently of the editor',()=>{
  assert.equal(lookup(' コーヒー　','en'),'Coffee');
  assert.equal(lookup('コーヒー','fr'),'Café');
  assert.equal(lookup('味噌汁','it'),'Zuppa di miso');
  assert.equal(lookup('枝豆','es'),'Edamame');
  assert.equal(lookup('デザート','de'),'Desserts');
  assert.equal(context.menuWordSuggestion('  CAFÉ ','fr','en'),'Coffee');
  assert.equal(context.menuWordSuggestion('Vorspeisen','de','it'),'Antipasti');
  assert.equal(context.menuWordSuggestion('Tempura','it','fr'),'Tempura');
  assert.equal(context.menuWordSuggestion('Miso soup','en','ja'),''); // Japanese spellings differ.
  assert.equal(context.menuWordSuggestion('Cafés de spécialité','fr','en'),'');
  assert.equal(context.menuWordSuggestion('Café','fr','fr'),'');
  for(const v of ['本日のコーヒー','コーヒー（牛乳入り）','コーヒー / 紅茶','コーヒー␣','café','コーヒー\n酒','<b>前菜</b>','乳製品不使用','アレルギー対応','__proto__','constructor','toString',{}]) assert.equal(lookup(v,'en'),'');
  for(const lang of ['pt','fr-CA','__proto__','manual','ja','EN']) assert.equal(lookup('前菜',lang),'');
});
test('manual second lines preserve Unicode, quotes, and links as text',()=>{
  assert.equal(context.localSecondLine('  된장국 · 紅茶  '),'된장국 · 紅茶');
  assert.equal(context.localSecondLine('أهلاً\nチーズケーキ'), 'أهلاً チーズケーキ');
  assert.equal(context.localSecondLine('<script>foobar</script>'),'<script>foobar</script>');
});
test('the tool stays local and outside the Pro and payment paths',()=>{
  const bound=html.slice(html.indexOf('const MENU_WORD_LANGS='),html.indexOf("stage.addEventListener('paste'"));
  assert.doesNotMatch(bound,/\b(?:fetch|XMLHttpRequest|trackEvent|sendBeacon|requestProPurchase|isPro|proGate|window\.open)\b/);
  assert.match(bound,/t\.content\.textContent/);
  assert.match(bound,/record\[destinationKey\]=escHTML\(value\)/);
  assert.match(bound,/if\(!persistMenu\(\)\.ok\)/);
  assert.match(html,/@media print\{#menuLanguageDialog,#menuLanguageOpen\{/);
});
