import {KEY, clock, elapsedMs, readLedger, today} from './study-clock.js'

// Only idle presets are rounded. Older running sessions keep their exact deadline.
const quarter=15*60
const preset=seconds=>seconds===0?0:
  Math.max(quarter,Math.min(16*3600,Math.round((seconds||1800)/quarter)*quarter))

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
async function updateTimer(expectedTimer,change){
 // Use the same lock as the full timer. An unrelated update to the ledger
 // must survive, while a stale click must never pause or restart a new session.
 const expected=JSON.stringify(expectedTimer??null)
 function save(){
   let ledger
   try{
     ledger=readLedger()
     if(!ledger&&localStorage.getItem(KEY)!==null)throw Error()
   }catch{
     throw new TimerError('学習記録を読み込めませんでした。')
   }
   ledger??={days:{},books:[]}
   const t=ledger.timer
   if(JSON.stringify(t??null)!==expected)throw new TimerError('別の画面でタイマーが変更されました。')
   const next=change(t)
   ledger.timer=next
   if(next.day)ledger.selected??=next.day
   try{localStorage.setItem(KEY,JSON.stringify(ledger))}
   catch{throw new TimerError('タイマーを保存できませんでした。端末の空き容量を確認してください。')}
   return next
 }
 try{
   return navigator.locks?await navigator.locks.request(KEY,save):save()
 }catch(error){
   if(error instanceof TimerError)throw error
   throw new TimerError('タイマーを更新できませんでした。もう一度お試しください。')
 }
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
