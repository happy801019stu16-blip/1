const CACHE='fire-check-v2';
const ROOT=new URL('./',self.location.href);
const FILES=['./','./index.html','./manifest.json','./icon-192.png','./icon-512.png','./cloud-sync.js','./firebase-config.js'];
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  await cache.addAll(FILES.map(path=>new Request(new URL(path,ROOT),{cache:'reload'})));
  await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  const keys=await caches.keys();
  await Promise.all(keys.filter(key=>key.startsWith('fire-check-')&&key!==CACHE).map(key=>caches.delete(key)));
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  const req=event.request,url=new URL(req.url);
  if(req.method!=='GET'||url.origin!==ROOT.origin||!url.pathname.startsWith(ROOT.pathname))return;
  if(req.mode==='navigate'){
    event.respondWith((async()=>{
      try{const response=await fetch(req,{cache:'no-cache'});if(response.ok){const cache=await caches.open(CACHE);await cache.put(new URL('index.html',ROOT),response.clone());}return response;}
      catch(error){return (await caches.match(new URL('index.html',ROOT)))||Response.error();}
    })());
  }else if(FILES.some(path=>new URL(path,ROOT).pathname===url.pathname)){
    event.respondWith((async()=>{
      try{const response=await fetch(req,{cache:'no-cache'});if(response.ok){const cache=await caches.open(CACHE);await cache.put(req,response.clone());}return response;}
      catch(error){return (await caches.match(req,{ignoreSearch:true}))||Response.error();}
    })());
  }
});
