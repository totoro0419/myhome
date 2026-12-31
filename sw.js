// CI replaces this tag with the commit SHA. Open sessions stay intact while a
// new worker installs and subsequent visits use the new shell.
const release='dev-build'
const prefix='myhome-shell-'+self.registration.scope+'-'
const shell=prefix+release
const lessons='myhome-lessons-'+self.registration.scope
const files=['./','./index.html','./catalog.js','./manifest.webmanifest','./shared/style.css','./shared/app.js','./shared/engine.js','./shared/icons.js','./shared/home.svg','./shared/sky.svg','./shared/plane.svg','./shared/hub.js','./shared/app-move.js','./shared/hub.css','./shared/horizon.svg',
 './shared/study-clock.js','./shared/widgets.js','./shared/home-timer.js','./shared/phone.css','./tools/study-time/index.html','./tools/study-time/study.js','./tools/study-time/study.css']
const urls=new Set(files.map(file=>new URL(file,self.registration.scope).href))
const isLesson=url=>url.startsWith(self.registration.scope)&&url.endsWith('/course.json')
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const cache=await caches.open(shell)
 await cache.addAll([...urls].map(url=>new Request(url,{cache:'reload'})))
 await self.skipWaiting()
})()))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const name of await caches.keys()){
  if(name.startsWith(prefix)&&name!==shell)await caches.delete(name)
  if(name==='myhome-course-01'){
   // Keep the original course available offline during migration.
   const old=await caches.open(name),target=await caches.open(lessons)
   for(const req of await old.keys())if(isLesson(req.url))await target.put(req,await old.match(req))
   await caches.delete(name)
  }
 }
 await self.clients.claim()
})()))
async function loadLesson(request){
 const cache=await caches.open(lessons)
 try{
  const response=await fetch(request,{cache:'no-cache'})
  if(response.ok&&!response.redirected){
   try{await cache.put(request,response.clone())}catch{/* Storage pressure must not block online learning. */}
  }
  return response
 }catch(error){
  const saved=await cache.match(request)
  if(saved)return saved
  throw error
 }
}
self.addEventListener('message',e=>{
 // The first direct visit can start the lesson request before installation.
 if(typeof e.data?.course!=='string')return
 const url=new URL(e.data.course,self.registration.scope).href
 if(isLesson(url))e.waitUntil(loadLesson(new Request(url)).catch(()=>{}))
})
self.addEventListener('fetch',e=>{
 const request=e.request
 if(request.method!=='GET')return
 if(isLesson(request.url))e.respondWith(loadLesson(request))
 else if(urls.has(request.url.split("#")[0]))e.respondWith(caches.open(shell).then(async cache=>
  await cache.match(request)||fetch(request)
 ))
})
