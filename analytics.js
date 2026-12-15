/* MenuFits: explicit, browser-local analytics consent. Keep the marked index.html copy identical. */
(function () {
  'use strict';
  if (window.MenuFitsAnalytics) return;
  var GA_ID = 'G-4L5JYWWVGJ';
  var KEY = 'menufitsAnalyticsConsentV1';
  var LEGACY = 'menufitsAnalyticsOptOut';
  var PROBE = 'menufitsAnalyticsConsentCheck';
  var OFF = 'no', ON = 'yes', RECONFIRMED = 'yes:legacy';
  var DISABLE = 'ga-disable-' + GA_ID;
  var HOME = 'https://menufits.kokokikaku.com';
  var source, retired = false, forcedOff = false, configured = false, persistenceError = false;
  var locales = ['ja','en','fr','it','es','de','pt-BR','ko','zh-Hans','zh-Hant'];
  // Settings text only. The surrounding privacy policy remains available in Japanese or English.
  var copy = {
    ja: ['アクセス解析の設定','許可するまで Google Analytics は読み込まれません。設定はこのブラウザだけに保存され、いつでも変更できます。','解析を許可する','解析をオフにする','解析はオフです。','解析を許可しています。','ブラウザのプライバシー設定により、解析はオフです。','設定を保存できません。このページでは解析をオフにしています。'],
    en: ['Analytics settings','Google Analytics stays off until you allow it. You can change this setting at any time in this browser.','Allow analytics','Turn analytics off','Analytics is off.','Analytics is allowed.','Your browser’s privacy settings keep analytics off.','Could not save the setting. Analytics is off on this page.'],
    fr: ['Paramètres de mesure d’audience','Google Analytics reste désactivé sans votre autorisation. Vous pouvez modifier ce réglage à tout moment dans ce navigateur.','Autoriser la mesure','Désactiver la mesure','La mesure est désactivée.','La mesure est autorisée.','Les réglages de confidentialité du navigateur désactivent la mesure.','Impossible d’enregistrer le réglage. La mesure est désactivée sur cette page.'],
    it: ['Impostazioni di analisi','Google Analytics resta disattivato finché non lo autorizzi. Puoi cambiare questa impostazione in qualsiasi momento in questo browser.','Consenti l’analisi','Disattiva l’analisi','L’analisi è disattivata.','L’analisi è consentita.','Le impostazioni di privacy del browser disattivano l’analisi.','Impossibile salvare l’impostazione. L’analisi è disattivata su questa pagina.'],
    es: ['Ajustes de analítica','Google Analytics permanece desactivado hasta que lo permitas. Puedes cambiar este ajuste en cualquier momento en este navegador.','Permitir la analítica','Desactivar la analítica','La analítica está desactivada.','La analítica está permitida.','La configuración de privacidad del navegador mantiene desactivada la analítica.','No se pudo guardar el ajuste. La analítica está desactivada en esta página.'],
    de: ['Analyse-Einstellungen','Google Analytics bleibt aus, bis du es erlaubst. Du kannst diese Einstellung in diesem Browser jederzeit ändern.','Analyse erlauben','Analyse ausschalten','Die Analyse ist ausgeschaltet.','Die Analyse ist erlaubt.','Die Datenschutzeinstellungen deines Browsers halten die Analyse ausgeschaltet.','Die Einstellung konnte nicht gespeichert werden. Auf dieser Seite bleibt die Analyse aus.'],
    'pt-BR': ['Configurações de análise','O Google Analytics fica desativado até você permitir. Você pode mudar essa configuração a qualquer momento neste navegador.','Permitir análise','Desativar análise','A análise está desativada.','A análise está permitida.','As configurações de privacidade do navegador mantêm a análise desativada.','Não foi possível salvar a configuração. A análise está desativada nesta página.'],
    ko: ['분석 설정','허용하기 전에는 Google 애널리틱스가 실행되지 않습니다. 이 브라우저에서 언제든 설정을 변경할 수 있습니다.','분석 허용','분석 끄기','분석이 꺼져 있습니다.','분석이 허용되어 있습니다.','브라우저의 개인정보 보호 설정으로 분석이 꺼져 있습니다.','설정을 저장하지 못했습니다. 이 페이지에서는 분석이 꺼져 있습니다.'],
    'zh-Hans': ['分析设置','获得您的许可前不会加载 Google Analytics。您可以随时在此浏览器中更改设置。','允许分析','关闭分析','分析已关闭。','已允许分析。','浏览器的隐私设置已关闭分析。','无法保存设置。此页面的分析已关闭。'],
    'zh-Hant': ['分析設定','在您允許之前不會載入 Google Analytics。您可隨時在此瀏覽器中變更設定。','允許分析','關閉分析','分析已關閉。','已允許分析。','瀏覽器的隱私設定已關閉分析。','無法儲存設定。此頁面的分析已關閉。']
  };
  function url(){
    try { return new URL(location.href); } catch (e) { return null; }
  }
  function locale(){
    var u = url(), pending = u && u.searchParams.get('lang');
    var app = window.MENUFITS_LANG, documentLang = document.documentElement.lang;
    return [app,pending,documentLang].find(function(v){return locales.indexOf(v)>=0;}) || 'ja';
  }
  function blockedByBrowser(){
    return navigator.globalPrivacyControl === true ||
      ['1','yes'].indexOf(navigator.doNotTrack) >= 0 ||
      ['1','yes'].indexOf(window.doNotTrack) >= 0;
  }
  function webPage(){
    var u = url();
    return u && u.origin === HOME && !window.ReactNativeWebView &&
      ['/', '/index.html','/en/','/en/index.html','/privacy.html','/en/privacy.html','/en/terms.html',
       '/articles.html','/faq.html','/guide.html','/menu-cafe.html','/menu-chuka.html','/menu-izakaya.html',
       '/menu-washoku.html','/pro.html','/releases.html','/templates.html','/tokushoho.html'].indexOf(u.pathname)>=0 &&
      !['session_id','license','license_key','device','device_id','key','token'].some(function(key){return u.searchParams.has(key);});
  }
  function storage(){
    try {
      var choice=localStorage.getItem(KEY), legacy=localStorage.getItem(LEGACY)==='1';
      return {choice:choice,legacy:legacy,readable:true};
    } catch(e) { return {choice:null,legacy:true,readable:false}; }
  }
  function usableStorage(){
    try {
      localStorage.setItem(PROBE, '1');
      var value=localStorage.getItem(PROBE)==='1';
      localStorage.removeItem(PROBE);
      return value;
    } catch(e) { return false; }
  }
  function optedIn(){
    var p=storage();
    return p.readable && (p.choice===RECONFIRMED || (p.choice===ON && !p.legacy));
  }
  function allowed(){
    return !!(GA_ID && webPage() && !blockedByBrowser() && !forcedOff && optedIn());
  }
  function queue(){window.dataLayer.push(arguments);}
  function cleanLocation(){
    var u=url();
    return u ? u.origin + u.pathname : HOME + '/';
  }
  function stop(){
    window[DISABLE]=true;
    if(!configured)return;
    retired=true;
    configured=false;
    if(source)source.remove();
    source=null;
    if(Array.isArray(window.dataLayer))window.dataLayer.length=0;
    window.gtag=function(){};
  }
  function start(){
    if (configured || retired || !allowed() || !usableStorage() || !document.head)return;
    configured=true;
    window[DISABLE]=false;
    window.dataLayer = [];
    window.gtag=queue;
    var denied={analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'};
    queue('consent','default',denied);
    queue('consent','update',Object.assign({},denied,{analytics_storage:'granted'}));
    queue('set','ads_data_redaction',true);
    queue('js',new Date());
    queue('set','user_properties',{ui_lang:locale()});
    queue('config',GA_ID,{anonymize_ip:true,send_page_view:false,allow_google_signals:false,
      allow_ad_personalization_signals:false,page_location:cleanLocation(),page_referrer:''});
    queue('event','page_view',{page_location:cleanLocation(),page_referrer:'',ui_lang:locale()});
    source=document.createElement('script');
    source.async=true;source.referrerPolicy='no-referrer';
    source.src='https://www.googletagmanager.com/gtag/js?id='+encodeURIComponent(GA_ID);
    source.onerror=stop;
    document.head.appendChild(source);
  }
  var events=['menu_edit_start','menu_editor_open','menu_print_request','pro_lock_hit','pro_free_start',
    'pro_buy_click','pro_detail_click','pro_demo_view','pro_demo_try','pro_demo_details',
    'affiliate_click','affiliate_view','revenue_action','revenue_action_view'];
  var fixed={
    entry:['landing','design','sample_link','design_link','app_link','english_entry','saved_menu','direct'],
    feature:['block','page3','itemlib','cover','color','shopprofile','bgimg','slot','bilingual','price_revision','sidebar','pro_page','design','pattern','deco'],
    location:['app_modal','sidebar','hero','buybox','footer','bottom','article','editor'],
    placement:['article','article-print','article-menu-book','guide-line-operation'],
    advertiser_id:['print-earth','rakuten-menu-books','lai'],
    provider:['moshimo','a8'],
    action:['editor','pro']
  };
  window.MENUFITS_GA_ID=GA_ID;
  window.MenuFitsAnalytics=Object.freeze({active:function(){return configured && allowed();}});
  window.trackEvent=function(name,params){
    if(!allowed()){stop();return;}
    if(!configured || events.indexOf(name)<0)return;
    var p={page_location:cleanLocation(),page_referrer:'',ui_lang:locale()};
    Object.keys(fixed).forEach(function(key){
      var v=params && params[key];
      if (key==='feature' && typeof v==='string' && /^(design|pattern|deco):/.test(v))v=v.split(':',1)[0];
      if(fixed[key].indexOf(v)>=0)p[key]=v;
    });
    queue('event',name,p);
  };
  function choose(yes,event){
    if(!event.isTrusted || !webPage())return;
    persistenceError=false;
    if(yes && blockedByBrowser()){stop();draw();return;}
    if(!yes){forcedOff=true;stop();}
    try {
      var old=storage();
      var value=yes?(old.legacy?RECONFIRMED:ON):OFF;
      localStorage.setItem(KEY,value);
      if(localStorage.getItem(KEY)!==value)throw Error('storage');
      // An explicit decline also honors the old affiliate suppression. Allowing analytics cannot remove it.
      if (!yes) localStorage.setItem(LEGACY,'1');
      forcedOff=!yes;
      if(yes && retired){location.reload();return;}
    } catch(e) {
      persistenceError=true;forcedOff=true;stop();
      try { localStorage.removeItem(KEY); } catch(e) {}
    }
    sync();
  }
  function draw(){
    var u=url(), lang=locale(), words=copy[lang];
    if(!document.querySelectorAll || !u || u.origin!==HOME || window.ReactNativeWebView)return;
    // Add a non-blocking settings link beside existing privacy links; no vendor traffic.
    var settings=(lang==='ja'?'/privacy.html':'/en/privacy.html'+(lang==='en'?'':'?lang='+encodeURIComponent(lang)))+'#analytics-settings';
    document.querySelectorAll('footer a[href*="privacy.html"], .lpfoot a[href*="privacy.html"], .sidefoot a[href*="privacy.html"], [data-analytics-settings-link]').forEach(function(a){
      if(a.hasAttribute('data-analytics-settings-link')) {a.href=settings; a.textContent=words[0];a.lang=lang;return;}
      try {
        var h=new URL(a.href,u.href);
        if(h.origin!==HOME || !/^(?:\/en)?\/privacy\.html$/.test(h.pathname))return;
      } catch(e) {return;}
      if(a.nextElementSibling && a.nextElementSibling.hasAttribute('data-analytics-settings-link'))return;
      var link=document.createElement('a');
      link.setAttribute('data-analytics-settings-link','');
      link.href=settings;link.textContent=words[0];link.lang=lang;
      link.style.marginInlineStart='0.7em';a.after(link);
    });
    var panel=document.getElementById('analytics-settings');
    if(!panel)return;
    panel.lang=lang;
    var heading=panel.querySelector('[data-consent-heading]'), intro=panel.querySelector('[data-consent-intro]');
    var state=panel.querySelector('[data-consent-state]'), allow=panel.querySelector('[data-consent-allow]'), deny=panel.querySelector('[data-consent-deny]');
    heading.textContent=words[0];intro.textContent=words[1];allow.textContent=words[2];deny.textContent=words[3];
    state.textContent=persistenceError?words[7]:blockedByBrowser()?words[6]:allowed()&&configured?words[5]:words[4];
    allow.hidden=false;deny.hidden=false;allow.disabled=blockedByBrowser()||!storage().readable||!webPage();
    allow.onclick=function(e){choose(true,e);};
    deny.onclick=function(e){choose(false,e);};
  }
  function sync(){ if(allowed())start();else stop();draw(); }
  stop();
  if(allowed())start();
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',sync,{once:true});
  else sync();
  window.addEventListener('menufitslanguage',draw);
  window.addEventListener('storage',function(e){
    if(e.key===LEGACY && e.newValue==='1' && optedIn()){forcedOff=true;stop();}
    if(e.key===KEY || e.key===LEGACY || e.key===null)sync();
  });
  window.addEventListener('focus',sync);
  window.addEventListener('pageshow',sync);
})();
