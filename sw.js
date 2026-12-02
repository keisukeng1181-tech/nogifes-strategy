const cacheName='nogifes-strategy-shell-v7';
const shell=['./','./index.html','./app.js','./engine.js','./borders.js','./estimate.js','./history.js','./shop.js','./songs.js','./song-planner.js','./investment.js','./manifest.webmanifest','./icon-192.png','./icon-512.png'];
self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(cacheName);
    await cache.addAll(shell.map(path=>new Request(new URL(path,self.registration.scope),{cache:"reload"})));
    // Versions 1–6 have no update control. Activate only once the new shell is cached.
    if(cacheName.endsWith("-v7")&&(await caches.keys()).some(key=>/^nogifes-strategy-shell-v[1-6]$/.test(key))) await self.skipWaiting();
  })());
});
self.addEventListener('message',event=>{
  if(event.data==='activate-update') event.waitUntil(self.skipWaiting());
});
self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('nogifes-strategy-shell-')&&k!==cacheName).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(event.request.method!=='GET'||url.origin!==self.location.origin) return;
  if(event.request.mode==='navigate'){
    const path=url.pathname;
    if(path!==new URL('./',self.registration.scope).pathname&&path!==new URL('./index.html',self.registration.scope).pathname) return;
    event.respondWith(caches.open(cacheName).then(cache=>cache.match('./index.html')).then(hit=>hit||fetch(event.request)));
    return;
  }
  const asset=shell.find(path=>new URL(path,self.registration.scope).href===url.href);
  if(asset) event.respondWith(caches.open(cacheName).then(cache=>cache.match(asset)).then(hit=>hit||fetch(event.request)));
});

