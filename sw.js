const cacheName='myhome-course-01'
const files=['./','./index.html','./catalog.js','./manifest.webmanifest','./shared/style.css','./shared/app.js','./shared/engine.js','./shared/icons.js','./shared/home.svg','./shared/sky.svg','./shared/plane.svg','./english/adjectives/course.json']
self.addEventListener('install',e=>e.waitUntil(caches.open(cacheName).then(c=>c.addAll(files))))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const name of await caches.keys())if(name.startsWith('myhome-course-')&&name!==cacheName)await caches.delete(name)
 await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
 if(e.request.method==='GET'&&e.request.url.startsWith(self.registration.scope)){
  e.respondWith(caches.open(cacheName).then(async c=>await c.match(e.request)||fetch(e.request)))
 }
})
