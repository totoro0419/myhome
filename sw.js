const prefix='myhome-shell-'+self.registration.scope+'-',nameKey=prefix+'dev-build'
const files=['./','index.html','app.js','cards.js','style.css','manifest.webmanifest','land.svg','icon.svg'].map(f=>new URL(f,self.registration.scope).href)
self.oninstall=e=>e.waitUntil((async()=>{
 await (await caches.open(nameKey)).addAll(files.map(url=>new Request(url,{cache:'reload'})))
 await self.skipWaiting()
})())
self.onactivate=e=>e.waitUntil((async()=>{
 for(const k of await caches.keys())if((k.startsWith(prefix)&&k!==nameKey)||k==='myhome-lessons-'+self.registration.scope)await caches.delete(k)
 await self.clients.claim()
})())
self.onfetch=e=>{
 if(e.request.method==='GET'&&files.includes(e.request.url))e.respondWith(caches.open(nameKey).then(async c=>await c.match(e.request)||fetch(e.request)))
}
