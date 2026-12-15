const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

const base = join(__dirname, '..');
const editor = readFileSync(join(base, 'index.html'), 'utf8');
const lp = readFileSync(join(base, 'en', 'index.html'), 'utf8');
const terms = readFileSync(join(base, 'en', 'terms.html'), 'utf8');
const guard = (html) => html.match(/function showInternationalCheckout\(\)\{[\s\S]*?\n[ \t]*\}\r?\n/)?.[0].replaceAll(/\s+/g,' ');
const editorFlow = editor.match(/function showInternationalCheckout\(\)\{[\s\S]*?const proPurchaseUrl=[^\n]+/)[0];
const lpFlow = lp.match(/<script>\s*(\(function\(\)\{\s*function showInternationalCheckout[\s\S]*?\}\)\(\);)\s*<\/script>/)[1];
const context = (zone, error) => ({ Intl:{DateTimeFormat:(locale, options)=>{
  if (options) return new Intl.DateTimeFormat(locale,options);
  return {resolvedOptions:()=>{
    if (error) throw new Error('zone unknown'); return {timeZone:zone};
  }};
}}});
const editorPurchase = (en, zone, error) => vm.runInNewContext(editorFlow+'\nproPurchaseUrl()',{
  ...context(zone,error), EN:en,PRO_PURCHASE_URL_EN:'english',PRO_PURCHASE_URL:'japanese',
});
const purchaseUI = (zone,error) => {
 const button={dataset:{checkout:'english'},style:{display:'none'}}, notice={hidden:false};
 vm.runInNewContext(lpFlow,{...context(zone,error),
  document:{getElementById:(id)=>id==='globalProBuy'?button:notice}});
 return {button,notice};
};
test('All English entry points use the same fail-closed presentation hint; existing terms still apply',()=>{
 assert.ok(guard(editor));assert.equal(guard(editor),guard(lp));
 assert.match(terms, /European Union\/EEA, the United Kingdom, Switzerland or the United Arab Emirates/);
 assert.match(lp, /id="globalProBuy" class="btn primary" data-checkout="https:\/\/buy\.stripe\.com\/[A-Za-z0-9_]+" style="display:none"/);
 assert.ok(!/id="globalProBuy"[^>]+\shref=/.test(lp));
 assert.match(lp, /href="terms.html">Check the supported billing countries/);
 assert.doesNotMatch(lp, /id="globalProMarketNote"[^>]*>[^<]*<a /);
 assert.match(editor, /\$\{EN\?`<p class="pro-region-note"\$\{held\?/);
});
for(const zone of [
 'Europe/Paris','Europe/Rome','Europe/Madrid','Europe/Berlin','Europe/London','Europe/Zurich','Asia/Dubai',
 'Europe/Oslo','Europe/Vaduz','Atlantic/Reykjavik','Atlantic/Canary','Africa/Ceuta','Atlantic/Azores','Asia/Nicosia',
 'GB','GB-Eire','Europe/Belfast','Europe/Mariehamn','Eire','Iceland','Portugal','Poland','Europe/Nicosia',
 'UTC','Etc/GMT+2','GMT','no/such_zone',undefined
]){
 test('Checkout is withheld without redirecting to JPY: '+zone,()=>{
  const {button,notice}=purchaseUI(zone);
  assert.equal(button.style.display,'none'); assert.equal(button.href,undefined);assert.equal(notice.hidden,false);
  assert.equal(editorPurchase(true,zone),'');
  assert.equal(editorPurchase(false,zone),'japanese');
 });
}
for(const zone of [
 'Europe/Istanbul','Turkey','Europe/Tirane','Europe/Belgrade','Europe/Chisinau','Europe/Kyiv','Europe/Kiev',
 'Africa/Abidjan','Asia/Muscat','Australia/Sydney','America/New_York','Asia/Singapore','Pacific/Auckland','Asia/Tokyo'
]){
 test('Existing checkout routes are unchanged: '+zone,()=>{
  const {button,notice}=purchaseUI(zone);
  assert.equal(button.style.display,'');assert.equal(button.href,'english');assert.equal(notice.hidden,true);
  assert.equal(editorPurchase(true,zone),'english');
  assert.equal(editorPurchase(false,zone),'japanese');
 });
}
test('Missing timezone support fails closed for the international CTA only',()=>{
  assert.equal(purchaseUI(null,true).button.href,undefined);
  assert.equal(editorPurchase(true,null,true),'');
  assert.equal(editorPurchase(false,null,true),'japanese');
  assert.match(editor,/if\(internationalCheckoutHeld\(\)\) return;\s*trackEvent\('pro_buy_click'/);
 });
test('The browser-specific notice and billing terms use FR/IT/ES/DE and a safe EN fallback',()=>{
 const strings=editor.match(/const CHECKOUT_NOTICE=\{[\s\S]*?const checkoutNotice=[^\n]+/)[0];
 for(const [code,label] of [
  ['fr','Paiement non affiché'],['it','Pagamento non mostrato'],['es','Pago no mostrado'],['de','Zahlung wird in diesem Browser'],
  ['ko','Checkout not shown in this browser'],['zh-CN','Checkout not shown in this browser'],['pt-BR','Checkout not shown in this browser']
 ]){
  const copy = vm.runInNewContext(strings+"\n[checkoutNotice('hidden'),checkoutNotice('countries')]",{window:{MENUFITS_LANG:code}});
  assert.ok(copy[0].startsWith(label), code);
  assert.ok(copy[1].length > 10);
 }
});
