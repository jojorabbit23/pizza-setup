// Pizza Setup offline cache. work/kit.py bumps VERSION whenever the files change.
const VERSION='pizza-setup-20261220-000209';
const FILES=['./','index.html','Pizza%20Setup.html','Checklists.html','Temperatures.html','Allergens.html','Records.html','Compliance.html','manifest.webmanifest','icon.svg','outbox.js','kit.js','kit.css'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(VERSION).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('pizza-setup-')&&k!==VERSION).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
// Same-site GET requests: answer from the cache at once, then refresh the cache from the network when there is signal.
// Requests to other sites (the Google Sheet) are never cached.
self.addEventListener('fetch',e=>{
 const url=new URL(e.request.url);
 if(e.request.method!=='GET'||url.origin!==location.origin)return;
 e.respondWith(caches.open(VERSION).then(async cache=>{
  const hit=await cache.match(e.request,{ignoreSearch:true});
  const net=fetch(e.request).then(r=>{if(r.ok&&r.type==='basic')cache.put(e.request,r.clone());return r}).catch(async()=>{
   if(hit)return hit;
   if(e.request.mode==='navigate')return (await cache.match('Pizza%20Setup.html'))||Response.error();
   return Response.error();
  });
  if(hit){e.waitUntil(net.catch(()=>{}));return hit}
  return net;
 }))
});
