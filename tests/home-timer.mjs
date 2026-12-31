// Run with Node.js 24. Use Web Locks and a private, synthetic Study Ledger.
import assert from 'node:assert/strict'
import {mock} from 'node:test'
import {KEY,readLedger} from '../shared/study-clock.js'
import {logStudy,undoStudy,creditTimer,toggleTimer,adjustTimer,resetTimer} from '../shared/home-timer.js'

process.env.TZ='Asia/Tokyo'
mock.timers.enable({apis:['Date'],now:Date.parse('2026-12-31T03:59:59+09:00')})
const before='2026-12-30',after='2026-12-31'
let raw=null,blocked=false,writes=0
Object.defineProperty(globalThis,'localStorage',{value:{
 getItem:key=>key===KEY?raw:null,
 setItem(key,value){
  assert.equal(key,KEY)
  if(blocked)throw Error('Quota exceeded')
  writes++
  raw=value
 }
}})
const seed=(timer,minutes=0)=>{raw=JSON.stringify({days:{[before]:minutes},books:[{name:'Math'}],timer})}

assert.deepEqual(await logStudy(15),{day:before,minutes:15,total:15})
const started=await toggleTimer(await adjustTimer(null,-15))
mock.timers.tick(1000)
assert.deepEqual(await logStudy(60),{day:after,minutes:60,total:60})
assert.deepEqual(readLedger().timer,started)
await assert.rejects(creditTimer(started),/終了してから/)
mock.timers.tick(920000)
writes=0
const results=await Promise.allSettled([creditTimer(started),creditTimer(started)])
assert.equal(writes,1)
assert.equal(results.filter(r=>r.status==='rejected').length,1)
assert.deepEqual(results.find(r=>r.status==='fulfilled').value,{day:before,minutes:15,total:30})
assert.deepEqual(readLedger().days,{[before]:30,[after]:60})
assert.deepEqual(readLedger().timer,{duration:900})

const legacy={day:before,duration:25*60,startedAt:Date.now()-3600000,elapsed:0}
seed(legacy,25.5)
assert.deepEqual(await creditTimer(legacy),{day:before,minutes:30,total:55.5})
assert.deepEqual(readLedger().books,[{name:'Math'}])
assert.deepEqual(readLedger().timer,{duration:1800})

for(const [timer,minutes,error] of [
 [legacy,931,/上限/],[{...legacy,duration:0},0,/カウントダウン/],
 [{...legacy,day:'2026-02-30'},0,/設定/],[legacy,'broken',/学習時間/]
]){
 seed(timer,minutes)
 const snapshot=raw
 await assert.rejects(creditTimer(timer),error)
 assert.equal(raw,snapshot)
}
seed(legacy)
blocked=true
await assert.rejects(creditTimer(legacy),/保存できません/)
assert.deepEqual(readLedger().timer,legacy)
blocked=false

raw=JSON.stringify({days:{[after]:951.5},books:[]})
const capped=await logStudy(30)
assert.deepEqual(capped,{day:after,minutes:8.5,total:960})
assert.equal((await undoStudy(capped)).total,951.5)
await assert.rejects(undoStudy(capped),/元に戻せません/)
await logStudy(30)
assert.equal((await logStudy(15)).minutes,0)
await Promise.all([logStudy(-15),logStudy(-15)])
assert.equal(readLedger().days[after],930)
await assert.rejects(logStudy(17),/記録する時間/)
for(const invalid of ['{','{"days":[],"books":[]}','{}']){
 raw=invalid
 await assert.rejects(logStudy(15),/読み込めません/)
 assert.equal(raw,invalid)
}
raw=JSON.stringify({days:{[after]:10},books:[],timer:{duration:0}})
const watch=await toggleTimer({duration:0})
await assert.rejects(resetTimer(watch),/止めて/)
const stopped=await toggleTimer(watch)
await assert.rejects(resetTimer(watch),/別の画面/)
assert.deepEqual(await resetTimer(stopped),{duration:0})
assert.deepEqual(readLedger().days,{[after]:10})
mock.timers.reset()
console.log('Verified quick records, date boundary, timer credit, duplicate guard and storage failures.')
