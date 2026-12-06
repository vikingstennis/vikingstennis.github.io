const SHELL='nw-shell-matchday-parent-pwa-1';
// Preserve the last known schedule while replacing cached CSS and JavaScript.
const DATA='nw-schedule-season-features-1';
const ROOT=new URL('./',self.registration.scope);
const LAST_GOOD=new URL('offline-schedule.json',ROOT);
const HOME=new URL('index.html',ROOT);
const PARENTS=new URL('parents/index.html',ROOT);
const FILES=[
 '', 'index.html','style.css','app.mjs','model.mjs','schedule.mjs','calendar.mjs','match-markup.mjs',
 'match-result.mjs','season-features.mjs','scroll-effects.mjs','details-motion.mjs','ticker-motion.mjs',
 'sheet-data.mjs','sheet-refresh.mjs','sheet-config.mjs','approval-runtime.mjs','players.mjs',
 'matchday-weather.mjs','app-install.mjs','app-install.css','manifest.webmanifest',
 'parents/index.html','parents/parents.css','parents/parents-ui.mjs',
 'assets/pwa-icon-192.png','assets/pwa-icon-512.png','assets/pwa-maskable-512.png','assets/pwa-apple-touch-icon.png',
 'assets/northwest-viking-original-192.webp','assets/northwest-viking-original-96.webp',
 'assets/fonts/dm-sans-variable.woff2','assets/fonts/barlow-condensed-500.woff2','assets/fonts/barlow-condensed-600.woff2',
 'assets/fonts/barlow-condensed-700.woff2','assets/fonts/barlow-condensed-800.woff2','assets/fonts/barlow-condensed-900.woff2'
];
self.addEventListener('install',event=>event.waitUntil(caches.open(SHELL).then(cache=>cache.addAll(FILES.map(file=>new URL(file,ROOT)))).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith('nw-shell-')||key.startsWith('nw-schedule-'))if(key!==SHELL&&key!==DATA)await caches.delete(key);
 await self.clients.claim();
})()));
self.addEventListener('message',event=>{
 if(event.data?.type!=='LAST_GOOD_SCHEDULE'||!Array.isArray(event.data.matches)||event.data.matches.length>100)return;
 const matches=event.data.matches;
 if(!matches.every(match=>match&&['boys','girls'].includes(match.team)&&/^2027-\d{2}-\d{2}$/.test(match.date)&&typeof match.opponent==='string'))return;
 event.waitUntil(caches.open(DATA).then(cache=>cache.put(LAST_GOOD,new Response(JSON.stringify(matches),{headers:{'Content-Type':'application/json'}}))));
});
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url);
 // In particular, never intercept any Open-Meteo fetch or cache its response.
 if(request.method!=='GET'||url.origin!==ROOT.origin||!url.pathname.startsWith(ROOT.pathname))return;
 if(url.href===LAST_GOOD.href){event.respondWith(caches.match(LAST_GOOD).then(response=>response??new Response('[]',{headers:{'Content-Type':'application/json'}})));return;}
 if(request.mode==='navigate'){
  const isParent=['parents','parents/','parents/index.html'].some(route=>url.pathname===new URL(route,ROOT).pathname);
  const fallback=isParent?PARENTS:HOME;
  event.respondWith(fetch(request).catch(async()=>await caches.match(fallback)??Response.error()));
  return;
 }
 event.respondWith(caches.match(request,{ignoreSearch:true}).then(response=>response??fetch(request)));
});
