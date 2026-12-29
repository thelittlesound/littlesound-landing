// Google Analytics, on public pages only (2026-12-29, matches /privacy).
//
// - Runs only on ANALYTICS_PAGES. Any page not on the list (sign-up, sign-in,
//   passwords, family, provider and admin pages, /unlock, and any page added
//   later) never loads it. Think before adding a page here.
// - Discover's ?for= (a child's code), ?age= and ?q= are taken out of the
//   address before Google's script loads, and handed to the page instead.
// - Moving from a public page to a private one without a full page load turns
//   it off until the next full load, so a private address is never sent, not
//   even as "the page before this one".
// - An unexpected value in the address (a sign-in code, say) turns it off.
// - Google's advertising features are off.
//
// The snippet runs in <head> before anything else, so it is plain old
// JavaScript in a string. tests/analytics.test.ts runs it for real.

export const GA_ID = 'G-BTCSG44WTH';

export const ANALYTICS_PAGES = ['/', '/discover', '/about', '/for-families', '/for-providers', '/privacy', '/terms'];

/** Where Discover keeps the child and age being browsed, for this tab only. */
export const DISCOVER_KEY = 'ls_discover';

/** What Discover was opened with. Read once with takeDiscoverStart(). */
export interface DiscoverStart {
  for?: string;
  age?: string;
  q?: string;
}

export const ANALYTICS_SNIPPET = `(function(){
var w=window,d=document,l=location,ID=${JSON.stringify(GA_ID)},PAGES=${JSON.stringify(ANALYTICS_PAGES)},off=false;
var SAFE=/^(category|theme|utm_[a-z_]+|gclid|gbraid|wbraid|fbclid|msclkid|srsltid|_gl)$/;
function ok(u){
  if(PAGES.indexOf(u.pathname.replace(/\\/+$/,'')||'/')<0||u.hash.indexOf('=')>-1)return false;
  var good=true;
  new URLSearchParams(u.search).forEach(function(v,k){if(!SAFE.test(k))good=false;});
  return good;
}
if(l.pathname.replace(/\\/+$/,'')==='/discover'){
  try{
    var u=new URL(l.href),s={},found=false;
    ['for','age','q'].forEach(function(k){var v=u.searchParams.get(k);if(v!==null){found=true;if(v)s[k]=v;u.searchParams.delete(k);}});
    if(found)history.replaceState(history.state,'',u.toString());
    else{
      var n=performance.getEntriesByType('navigation')[0];
      if(n&&(n.type==='reload'||n.type==='back_forward'))s=JSON.parse(sessionStorage.getItem(${JSON.stringify(DISCOVER_KEY)})||'{}');
    }
    w.__lsDiscover=s;
  }catch(e){}
}
function blocked(){if(!off&&!ok(l))off=true;return off;}
w.__lsAnalyticsCheck=blocked;
Object.defineProperty(w,'ga-disable-'+ID,{get:blocked,set:function(v){if(v)off=true;},configurable:true});
if(blocked())return;
w.dataLayer=w.dataLayer||[];
w.gtag=function(){w.dataLayer.push(arguments);};
w.gtag('js',new Date());
var c={allow_google_signals:false,allow_ad_personalization_signals:false};
try{var r=d.referrer&&new URL(d.referrer);if(r&&r.origin===l.origin&&!ok(r))c.page_referrer=l.origin+'/';}catch(e){c.page_referrer=l.origin+'/';}
w.gtag('config',ID,c);
var t=d.createElement('script');t.async=true;t.src='https://www.googletagmanager.com/gtag/js?id='+ID;d.head.appendChild(t);
})();`;

/** What Discover was opened with, once: going back to Discover later starts fresh. */
export function takeDiscoverStart(): DiscoverStart {
  const w = window as unknown as { __lsDiscover?: DiscoverStart };
  const start = w.__lsDiscover ?? {};
  delete w.__lsDiscover;
  return start;
}
