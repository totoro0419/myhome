import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {empty,prepare,DAY,normalize,correct,pickExam,reviewSet,mark,flash} from '../shared/engine.js'
const data=JSON.parse(readFileSync(new URL('../english/adjectives/course.json',import.meta.url)))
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
