// Pizza Setup offline cache. Bump VERSION whenever the files change.
const VERSION='pizza-setup-20261219-2144';
const FILES=['./','index.html','Pizza%20Setup.html','Checklists.html','Temperatures.html','Allergens.html','Records.html','Compliance.html','manifest.webmanifest','icon.svg','outbox.js'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(VERSION).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==VERSION).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
// Serve from the cache straight away, then refresh the cache from the network when there is signal.
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;
 e.respondWith(caches.open(VERSION).then(async cache=>{
  const hit=await cache.match(e.request,{ignoreSearch:true});
  const net=fetch(e.request).then(r=>{if(r.ok)cache.put(e.request,r.clone());return r}).catch(()=>hit);
  return hit||net
 }))
});
