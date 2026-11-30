/* Offline cache for the POS. Bump VERSION when you change index.html. */
const VERSION='pos-v41';
const CORE=['./','index.html','manifest.webmanifest','icon-192.png','icon-512.png','icon-maskable-512.png','ai-config.js','vendor/pos-ai.js','vendor/html5-qrcode.min.js'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(VERSION).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==VERSION).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const req=e.request;if(req.method!=='GET')return;
  const url=new URL(req.url);
  if(url.hostname.endsWith('firebaseio.com')||url.hostname.endsWith('firebasedatabase.app'))return; // never cache sync traffic
  if(url.origin===location.origin){
    // network first (so updates arrive), fall back to cache when offline
    e.respondWith(fetch(req).then(r=>{const cp=r.clone();caches.open(VERSION).then(c=>c.put(req,cp));return r}).catch(()=>caches.match(req).then(m=>m||caches.match('index.html'))));
    return;
  }
  // CDN libraries (scanner, QR, Excel): cache after first use so they work offline later
  e.respondWith(caches.match(req).then(m=>m||fetch(req).then(r=>{if(r.ok||r.type==='opaque'){const cp=r.clone();caches.open(VERSION).then(c=>c.put(req,cp))}return r})));
});
