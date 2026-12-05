const SHELL='nw-shell-schedule-cards-1';
// Preserve the last known schedule while replacing cached CSS and JavaScript.
const DATA='nw-schedule-season-features-1';
const ROOT=new URL('./',self.registration.scope);
const LAST_GOOD=new URL('offline-schedule.json',ROOT);
const FILES=['','index.html','style.css','app.mjs','model.mjs','schedule.mjs','calendar.mjs','match-markup.mjs','match-result.mjs','season-features.mjs','scroll-effects.mjs','details-motion.mjs','ticker-motion.mjs','sheet-data.mjs','sheet-refresh.mjs','sheet-config.mjs','approval-runtime.mjs','players.mjs'];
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
 if(request.method!=='GET'||url.origin!==ROOT.origin)return;
 if(url.href===LAST_GOOD.href){event.respondWith(caches.match(LAST_GOOD).then(response=>response??new Response('[]',{headers:{'Content-Type':'application/json'}})));return;}
 if(request.mode==='navigate'){
  event.respondWith(fetch(request).catch(async()=>await caches.match(new URL('index.html',ROOT))??Response.error()));
  return;
 }
 event.respondWith(caches.match(request,{ignoreSearch:true}).then(response=>response??fetch(request)));
});
