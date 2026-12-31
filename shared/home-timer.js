import {KEY, clock, elapsedMs, iso, readLedger, secondsOf, today} from './study-clock.js'

// Only idle presets are rounded. Older running sessions keep their exact deadline.
const quarter=15*60
const limit=16*3600
const roundQuarter=seconds=>Math.round(seconds/quarter)*quarter
const preset=seconds=>seconds===0?0:
  Math.max(quarter,Math.min(limit,roundQuarter(seconds||1800)))

export const creditMinutes=timer=>roundQuarter(timer?.duration||0)/60

export function timerView(timer){
 const active=!!timer?.day
 const duration=active?timer.duration:preset(timer?.duration)
 const elapsed=active?Math.floor(elapsedMs(timer)/1000):0
 const stopwatch=duration===0
 const done=!stopwatch&&elapsed>=duration
 const paused=active&&timer.startedAt===null
 const value=clock(stopwatch?elapsed:Math.max(0,duration-elapsed))
 const progress=stopwatch?(elapsed%60)/60:Math.max(0,1-elapsed/duration)
 const label=done?'タイマー終了':paused?'一時停止':!active?
   (stopwatch?'ストップウォッチ':'タイマー'):(stopwatch?'経過':'残り')
 return {value,label,progress,action:done?'open':active&&!paused?'pause':'play'}
}

class TimerError extends Error {}
async function updateLedger(change){
 // Re-read inside the full timer's lock. Reset and credit share one write.
 async function save(){
   let ledger
   try{
     ledger=readLedger()
     if(Array.isArray(ledger?.days)||(!ledger&&localStorage.getItem(KEY)!==null))throw Error()
   }catch{
     throw new TimerError('学習記録を読み込めませんでした。')
   }
   ledger??={days:{},books:[]}
   const result=change(ledger)
   try{localStorage.setItem(KEY,JSON.stringify(ledger))}
   catch{throw new TimerError('学習記録を保存できませんでした。端末の空き容量を確認してください。')}
   return result
 }
 try{
   return navigator.locks?await navigator.locks.request(KEY,save):await save()
 }catch(error){
   if(error instanceof TimerError)throw error
   throw new TimerError('学習記録を更新できませんでした。もう一度お試しください。')
 }
}

function withTimer(expectedTimer,change){
 const expected=JSON.stringify(expectedTimer??null)
 return updateLedger(ledger=>{
   const t=ledger.timer
   if(JSON.stringify(t??null)!==expected)throw new TimerError('別の画面でタイマーが変更されました。')
   return change(t,ledger)
 })
}

function updateTimer(expectedTimer,change){
 return withTimer(expectedTimer,(t,ledger)=>{
   const next=change(t)
   ledger.timer=next
   if(next.day)ledger.selected??=next.day
   return next
 })
}

function record(ledger,day,minutes,strict){
 const value=Object.hasOwn(ledger.days,day)?ledger.days[day]:0
 const n=typeof value==='string'&&value.trim()?Number(value):value
 if(!Number.isFinite(n)||n<0||n>960)throw new TimerError('保存された学習時間を確認してください。')
 const before=secondsOf(n)
 const requested=before+secondsOf(minutes)
 if(strict&&requested>limit)throw new TimerError('加算すると1日の上限（16時間）を超えます。学習時間を確認してください。')
 const after=Math.max(0,Math.min(limit,requested))
 if(after!==before){
   ledger.days[day]=after/60
   ledger.selected=day
 }
 return {day,minutes:(after-before)/60,total:after/60}
}

export async function logStudy(delta){
 if(![-15,15,30,60].includes(delta))throw new TimerError('記録する時間を確認してください。')
 const day=today()
 return updateLedger(ledger=>record(ledger,day,delta,false))
}

// Undo only the last manual change and never overwrite a newer total.
export async function undoStudy({day,minutes,total}){
 return updateLedger(ledger=>{
   if(secondsOf(ledger.days[day])!==secondsOf(total)){
     throw new TimerError('学習時間が変更されたため元に戻せません。')
   }
   return record(ledger,day,-minutes,true)
 })
}

export async function creditTimer(expectedTimer){
 return withTimer(expectedTimer,(t,ledger)=>{
   if(!t?.day||t.duration===0)throw new TimerError('終了したカウントダウンだけを記録できます。')
   const elapsed=elapsedMs(t)
   if(typeof t.day!=='string'||iso(new Date(t.day+'T12:00:00'))!==t.day||
      !Number.isFinite(t.duration)||t.duration<0||!Number.isFinite(t.elapsed)||t.elapsed<0||
      (t.startedAt!==null&&!Number.isFinite(t.startedAt))||!Number.isFinite(elapsed)){
     throw new TimerError('タイマーの設定を確認してください。')
   }
   if(elapsed<t.duration*1000)throw new TimerError('タイマーが終了してから記録してください。')
   const result=record(ledger,t.day,creditMinutes(t),true)
   ledger.timer={duration:preset(t.duration)}
   return result
 })
}

export async function resetTimer(expectedTimer){
 return updateTimer(expectedTimer,t=>{
   if(!t?.day||(t.startedAt!==null&&(!t.duration||elapsedMs(t)<t.duration*1000))){
     throw new TimerError('いったん計測を止めてください。')
   }
   return {duration:preset(t.duration)}
 })
}

export async function toggleTimer(expectedTimer){
 return updateTimer(expectedTimer,t=>{
   const active=!!t?.day
   const now=Date.now()
   const duration=active?t.duration:preset(t?.duration)
   const elapsed=active?elapsedMs(t,now):0
   if(!Number.isFinite(elapsed)||!Number.isFinite(duration)||elapsed<0||duration<0){
     throw new TimerError('タイマーの設定を確認してください。')
   }
   if(duration>0&&elapsed>=duration*1000)throw new TimerError('タイマーが終了しました。勉強タイマーで記録できます。')
   const day=active?t.day:today()
   const firstStartedAt=active?(t.firstStartedAt??(t.elapsed===0?t.startedAt:null)):now
   return {duration,day,elapsed,firstStartedAt,startedAt:active&&t.startedAt!==null?null:now}
 })
}

export async function adjustTimer(expectedTimer,minutesDelta){
 return updateTimer(expectedTimer,t=>{
   if(t?.day)throw new TimerError('計測中は設定時間を変更できません。')
   if(minutesDelta!==15&&minutesDelta!==-15)throw new TimerError('時間は15分ずつ変更できます。')
   const seconds=preset(t?.duration)+minutesDelta*60
   return {duration:preset(Math.max(0,seconds))}
 })
}
