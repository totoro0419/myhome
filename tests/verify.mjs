import assert from 'node:assert/strict'
import {copyFileSync,lstatSync,mkdirSync,readFileSync,readdirSync,writeFileSync} from 'node:fs'
import {dirname,extname,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import catalog from '../catalog.js'
import {empty,prepare,DAY,normalize,correct,pickExam,reviewSet,mark,flash} from '../shared/engine.js'

// Build the deployment from the catalog. Only shared assets, registered course
// JSON and registered app directories go to Pages. Reject symlink traversal.
const root=fileURLToPath(new URL('../',import.meta.url))
const publicFiles=new Set(['index.html','catalog.js','manifest.webmanifest','sw.js'])
const staticTypes=new Set('.html .css .js .mjs .json .svg .webmanifest .png .jpg .jpeg .gif .webp .avif .ico .mp3 .wav .ogg .m4a .mp4 .webm .woff .woff2 .ttf .wasm .pdf .vtt'.split(' '))
const internal=/^(?:[._].*|tests?|node_modules|private|secrets?|coverage|src|package(?:-lock)?\.json|tsconfig\.json|vercel\.json)$/i
function safePath(input){
 const path=input.replace(/^\.\//,'').replace(/\/$/,'')
 let current=root
 for(const part of path.split('/')){
  assert(part&&!internal.test(part)&&!/[\\?#%:]/.test(part),'Invalid public path '+input)
  current=join(current,part)
  assert(!lstatSync(current).isSymbolicLink(),'Symbolic link in '+path)
 }
 return path
}
function includeStatic(dir){
 for(const entry of readdirSync(join(root,dir),{withFileTypes:true})){
  if(internal.test(entry.name))continue
  const file=dir+'/'+entry.name
  if(entry.isDirectory())includeStatic(file)
  else if(entry.isFile()&&staticTypes.has(extname(file).toLowerCase()))publicFiles.add(file)
 }
}
includeStatic('shared')
const seen=new Set()
for(const item of catalog){
 assert(item.id&&item.title&&!seen.has(item.id),'Invalid or duplicate app '+item.id)
 seen.add(item.id)
 if(item.type==='utility')continue
 if(item.type==='app'){
  if(/^https:\/\//i.test(item.href)){
   assert.equal(new URL(item.href).protocol,'https:')
   continue
  }
  const url=safePath(item.href.split(/[?#]/)[0])
  const file=lstatSync(join(root,url)).isDirectory()?url+'/index.html':url
  if(dirname(file)==='.')publicFiles.add(file)
  else includeStatic(dirname(file))
  assert(publicFiles.has(file)&&extname(file)==='.html','App entry must be a public HTML file '+file)
 }else{
  assert(!item.type||item.type==='course','Unknown catalog type '+item.type)
  const path=safePath(item.dir.replace(/\/$/,'')+'/course.json')
  publicFiles.add(path)
  const lessons=JSON.parse(readFileSync(join(root,path)))
  assert(lessons.length&&item.topics.length,'Empty course '+item.id)
  assert.equal(new Set(lessons.map(k=>k.id)).size,lessons.length,'Duplicate knowledge IDs in '+item.id)
  assert(lessons.every(k=>k.id&&item.topics[k.topic-1]&&k.cards?.length&&k.questions?.length),'Incomplete course '+item.id)
  const bank=prepare(lessons)
  const ids=[...bank.cards,...bank.qs].map(q=>q.id)
  assert(ids.every(Boolean)&&new Set(ids).size===ids.length,'Invalid card or question IDs in '+item.id)
 }
}
const original=catalog.find(c=>c.id==='adjectives')
const data=JSON.parse(readFileSync(join(root,original.dir,'course.json')))
const {qs,cards}=prepare(data)
const ids=new Set()
for(const x of [...data,...qs,...cards]){
 assert(!ids.has(x.id),x.id);ids.add(x.id)
}
for(const k of data){
 assert(k.page&&k.note&&k.title&&k.example&&k.ja)
 assert(k.questions.length>=2&&k.cards.length>0)
 assert(k.cards.every(pair=>pair.length===2&&pair.every(Boolean)))
}
for(const q of qs){
 assert(q.prompt&&q.explain&&q.answer&&correct(q,q.answer)&&!correct(q,''),q.id)
 if(q.type==='選択'){
  assert(q.choices.includes(q.answer)&&new Set(q.choices.map(normalize)).size===q.choices.length,q.id)
 }
 if(q.type==='整序'){
  for(const a of [q.answer,...q.aliases||[]]){
   const words=normalize(q.parts.join(' ')).split(' ')
   for(const word of normalize(a).split(' ')){
    const i=words.indexOf(word);assert(i!==-1,q.id+' '+a);words.splice(i,1)
   }
   assert(!words.length||q.prompt.includes('不要'),q.id)
  }
 }
}
const refs=qs.filter(q=>q.ref).map(q=>q.ref)
assert.equal(refs.length,77)
for(const [v,n] of [[1,19],[2,43]])for(let i=1;i<=n;i++){
 const m=v===1?(i===5?12:i===7?5:0):0
 if(!m)assert(refs.includes(v+'-'+i))
 for(let j=1;j<=m;j++)assert(refs.includes(v+'-'+i+'('+j+')'))
}
for(const size of [20,25,50]){
 const exam=pickExam(qs,empty(),size)
 assert.equal(new Set(exam.map(q=>q.id)).size,size)
 assert.equal(new Set(exam.map(q=>q.t)).size,12)
}
const db=empty(),[a,b]=qs,k=a.k
assert.equal(k,b.k)
mark(db,a,true,0);mark(db,a,true,0)
assert.equal(db.skills[k].rank,2)
mark(db,b,true,0)
assert.equal(db.skills[k].rank,3)
assert.equal(reviewSet(qs,cards,db,0).length,0)
assert.equal(reviewSet(qs,cards,db,DAY).length,1)
mark(db,a,true,DAY);assert.equal(db.skills[k].rank,4)
mark(db,b,false,DAY);assert.equal(db.skills[k].rank,1)
assert(reviewSet(qs,cards,db,DAY).length>=2)
mark(db,flash(cards[0],'英 → 日'),true,DAY)
assert.equal(db.skills[k].rank,1)
console.log({topics:new Set(data.map(k=>k.topic)).size,skills:data.length,flashcards:cards.length,questions:qs.length,original:refs.length})

if(process.argv.includes('--stage')){
 const destination=join(root,'_site')
 mkdirSync(destination)
 for(const file of publicFiles){
  const src=join(root,safePath(file)),dest=join(destination,file)
  mkdirSync(dirname(dest),{recursive:true})
  if(file==='sw.js'){
   const release=process.env.GITHUB_SHA||String(Date.now())
   writeFileSync(dest,readFileSync(src,'utf8').replace("'dev-build'",JSON.stringify(release)))
  }else copyFileSync(src,dest)
 }
 console.log('Staged',publicFiles.size,'files for',catalog.length,'registered apps')
}
