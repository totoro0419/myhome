import {icon as I} from '../../shared/icons.js';
import {KEY,today,iso,secondsOf,bounded,fmt,clock,readLedger,elapsedMs,alertKey,signalEnd,vibrate} from '../../shared/study-clock.js';
const pad=n=>String(n).padStart(2,'0');
const safe=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;'}[c]));
function compact(n){
 const s=secondsOf(n);
 if(s%1800===0)return s/3600+'h';
 if(s<60)return s+'秒';
 return Math.floor(s/3600)+':'+pad(Math.floor(s/60)%60)
}
let data;
try{data=readLedger()}catch{}
data??={days:{},books:[]};
data.selected=today();
let page='home',month=today().slice(0,7),lastStudyDay=today();
function persist(next=data){
 try{
   localStorage.setItem(KEY,JSON.stringify(next));
   $('warning').textContent='';
   return true
 }catch{
   $('warning').textContent='保存できませんでした。画面を閉じる前に統計からバックアップを作成してください。';
   return false
 }
}
const val=k=>bounded(data.days[k]);
function winterTotal(){
 const w=data.winter||{};
 if(!/^\d{4}-\d\d-\d\d$/.test(w.start||'')||!/^\d{4}-\d\d-\d\d$/.test(w.end||'')||w.end<w.start)return null;
 const keys=Object.keys(data.days).filter(k=>k>=w.start&&k<=w.end&&val(k)>0);
 return{minutes:keys.reduce((n,k)=>n+val(k),0),days:keys.length}
}
function studyDate(k){
 const d=new Date(k+'T12:00:00');
 return{title:(d.getMonth()+1)+'月'+d.getDate()+'日',weekday:['日','月','火','水','木','金','土'][d.getDay()]+'曜日'}
}
const view=document.querySelector('main'), $=id=>document.getElementById(id);
$('apps').innerHTML=I('tiles');
const navs=[['home','計測・記録','time'],['calendar','カレンダー','calendar'],['stats','統計','chart']];
document.querySelector('nav').innerHTML=navs.map(([k,n,i])=>
 `<button data-page="${k}">${I(i,18)}${n}</button>`).join('');
function shift(k,n){
 const d=new Date(k+'T12:00:00');d.setDate(d.getDate()+n);return iso(d)
}
function chart(days=Array.from({length:7},(_,i)=>shift(data.selected,i-6))){
 const max=Math.max(60,...days.map(val));
 return days.map(k=>`<button data-date="${k}" title="${k} ${fmt(val(k))}">${page==='stats'?compact(val(k)):''}<i style="height:${Math.max(2,val(k)/max*48)}px"></i>${+k.slice(-2)}</button>`).join('')
}
function home(){
 return `<div class="dial-panel"><div class="dates"><button data-day="-1" aria-label="前日">${I('left')}</button><strong></strong><button data-day="1" aria-label="翌日">${I('right')}</button></div>
 <button class="dial" type="button">
 <svg class="ticks" viewBox="0 0 300 300" aria-hidden="true">
 <circle cx="150" cy="150" r="137" fill="none" stroke="#e9ecfc" stroke-width="15"/>
 ${Array.from({length:64},(_,i)=>`<path transform="rotate(${i*360/64} 150 150)" d="M150 27v${i%4?4:9}" stroke="${i%4?'#c6cde4':'#737fa1'}" stroke-width="2"/>`).join('')}</svg>
 <canvas id="arc" width="900" height="900" aria-hidden="true"></canvas>
 <svg class="alarmRing" viewBox="0 0 300 300" aria-hidden="true">
  <defs><linearGradient id="alarmColor" x2="0" y2="1"><stop stop-color="var(--ring-blue)"/><stop offset="1" stop-color="var(--ring-cyan)"/></linearGradient></defs>
  <circle cx="150" cy="150" r="137" fill="none" stroke="url(#alarmColor)" stroke-width="15"/>
 </svg>
 <span class="rotor">
  <span class="center" id="studyFace"><small id="studyLabel" aria-hidden="true"></small><span id="time"></span>
   <small class="hint">${I('stopwatch',18)}<span id="timerHint">タイマー</span></small>
  </span>
  <span class="center timerFace" id="timerFace"><small id="timerState">タイマー</small><span id="countdown" role="timer"></span>
   <small class="hint">${I('time',18)}学習時間</small>
  </span>
 </span></button></div>
 <section class="box control-box">
 <div class="faces" role="group" aria-label="表示切り替え">
  <button data-face="record">${I('edit',17)}時間記録</button>
  <button data-face="timer">${I('stopwatch',18)}タイマー</button>
 </div>
 <div class="controls" id="manualControls"><input class="range" aria-label="勉強時間（分）" type="range" id="timeSlider" min="0" max="960" step="15">
 <div class="row scale"><span>0h</span><span>4h</span><span>8h</span><span>12h</span><span>16h</span></div>
 <div class="buttons">${[-30,15,30,60].map(n=>`<button class="${n===30?'primary':'soft'}" data-add="${n}">${n<0?'−':'＋'}${fmt(Math.abs(n))}</button>`).join('')}</div></div>
 <div class="controls timerControls" id="timerControls" hidden>
  <div class="timerRow" id="timerSetup">
   <button class="soft" data-adjust="-15" aria-label="15分減らす">−15分</button>
   <label class="duration"><input id="timerMinutes" type="number" inputmode="numeric" min="0" max="960" step="15" required aria-label="タイマーの設定時間（分）" aria-describedby="timerError">分</label>
   <button class="soft" data-adjust="15" aria-label="15分増やす">＋15分</button>
  </div>
  <div class="timerRow" id="timerSession" hidden>
   <div id="timerProgress"><small>経過</small><span id="elapsed"></span> <span id="timerLimit"></span></div>
   <button id="timerReset">${I('reset',17)}リセット</button>
  </div>
  <div id="timerError" class="timerError" role="alert"></div>
  <div class="buttons" id="timerActions"><button id="timerToggle" class="primary">スタート</button><button id="timerAdd" class="primary" hidden disabled></button></div>
  <div id="discard" hidden><div class="timerRow" id="resetPrompt"></div>
   <div class="buttons"><button class="soft" id="cancelReset">キャンセル</button><button class="soft fail" id="confirmReset">リセット</button></div>
  </div>
 </div>
 </section>
 <section class="box overview">
  <div class="rollup"><div><small id="periodLabel"></small><div class="metric" id="total"></div></div>
   <button data-page="stats" class="text"><span id="count"></span>${I('right',16)}</button>
  </div>
  <small>直近7日間</small><div class="chart" id="chart"></div>
 </section>`
}
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const ease='cubic-bezier(.2,.7,.2,1)';
let frame=0,shown=0;
function ring(target,duration){
 cancelAnimationFrame(frame);
 const arc=$('arc'),ctx=arc.getContext('2d'),start=shown;
 if(!ctx||ctx.isContextLost?.())return;
 const blue='#6049ef',top=-Math.PI/2;
 function paint(n,shine){
   shown=n;
   arc.dataset.minutes=n;
   ctx.setTransform(3,0,0,3,450,450);
   ctx.clearRect(-150,-150,300,300);
   if(n<=0)return;
   const fraction=n/960,angle=top+2*Math.PI*fraction;
   const x=137*Math.cos(angle),y=137*Math.sin(angle);
   // Fit blue to cyan into a short arc. After half a turn keep the
   // palette anchored and return smoothly to blue on the second half.
   const period=Math.min(1,2*fraction);
   const gradient=ctx.createConicGradient(top,0,0);
   function colorAt(phase){
     const mix=(1-Math.cos(2*Math.PI*phase))/2;
     return 'rgb('+Math.round(96-50*mix)+','+Math.round(73+98*mix)+','+Math.round(239+11*mix)+')'
   }
   for(let j=0;j<=32;j++)gradient.addColorStop(period*j/32,colorAt(j/32));
   ctx.strokeStyle=gradient;
   ctx.lineWidth=15;
   ctx.beginPath();ctx.arc(0,0,137,top,angle);
   if(fraction===1)ctx.closePath();
   ctx.stroke();
   function dot(x,y,r,color){
     ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fill()
   }
   // Solid caps avoid wrapping the end color onto the start of a short arc.
   if(fraction<1){
     dot(0,-137,7.5,blue);
     dot(x,y,7.5,colorAt(fraction/period))
   }
   if(shine)dot(x,y,4,'rgba(255,255,255,'+shine+')')
 }
 if(!duration||start===target||reduced.matches)return paint(target,0);
 const at=performance.now();
 function tick(now){
   const t=reduced.matches?1:Math.max(0,Math.min(1,(now-at)/duration));
   paint(start+(target-start)*(1-(1-t)**3),t===1?0:Math.sin(t*Math.PI)*.95);
   if(t<1)frame=requestAnimationFrame(tick)
 }
 frame=requestAnimationFrame(tick)
}
// Each digit keeps its own clipping window. Outgoing glyphs are decorative only.
function figures(el,minutes,dir,delay=0){
 const total=el.id==='total';
 const s=secondsOf(minutes),hours=String(Math.floor(s/3600)),mins=pad(Math.floor(s/60)%60);
 el.toggleAttribute('data-has-seconds',!!(s%60));
 if(el.dataset.value===String(minutes)&&dir)return;
 el.dataset.value=minutes;
 const old=new Map(Array.from(el.querySelectorAll('b'),node=>[node.dataset.place,node]));
 const nodes=[];
 function digits(str,prefix){
   [...str].forEach((digit,i)=>{
     const key=prefix+(str.length-i);
     const cell=old.get(key)||document.createElement('b');
     cell.dataset.place=key;
     let current=cell.querySelector('em');
     if(!current||current.textContent!==digit||!dir){
       if(!dir)cell.replaceChildren();
       else if(current){
         const offset=getComputedStyle(current).transform;
         const ghost=document.createElement('i');
         ghost.dataset.glyph=current.textContent;
         ghost.setAttribute('aria-hidden','true');
         current.replaceWith(ghost);
         const out=ghost.animate([{transform:offset},{transform:'translateY('+(-dir*100)+'%)'}],{duration:total?350:300,delay,easing:ease,fill:'both'});
         out.onfinish=()=>ghost.remove()
       }
       current=document.createElement('em');current.textContent=digit;cell.append(current);
       if(dir)current.animate([{transform:'translateY('+(dir*100)+'%)'},{transform:'translateY(0)'}],{duration:total?350:300,delay,easing:ease,fill:'backwards'})
     }
     nodes.push(cell)
   })
 }
 function unit(s){const u=document.createElement('span');u.textContent=s;nodes.push(u)}
 digits(hours,'h');unit('h');
 if(!total||s%3600){digits(mins,'m');unit('m')}
 if(s%60){digits(pad(s%60),'s');unit('s')}
 el.replaceChildren(...nodes)
}
function slide(node,dir,ms){
 if(!dir||reduced.matches)return;
 node.getAnimations().forEach(a=>a.cancel());
 node.animate([{transform:'translateX('+(dir*(ms===250?28:16))+'px)'},{transform:'translateX(0)'}],{duration:ms,easing:ease})
}
// Deadlines survive a suspended tab. Only an explicit credit changes the ledger.
const quarter=15*60;
const roundQuarter=seconds=>Math.round(seconds/quarter)*quarter;
// Only an explicit zero selects the stopwatch. Positive presets start at 15 minutes.
const preset=seconds=>seconds===0?0:Math.max(quarter,Math.min(960*60,roundQuarter(seconds||30*60)));
const hasExpired=(timer,ms)=>timer.duration>0&&ms>=timer.duration*1000;
// The selected face is independent of the timer's running or paused state.
const faceKey=KEY+'-face';
let timerOpen=false, timerTick=0, noticeHandle=0, savingTimer=false;
try{timerOpen=localStorage.getItem(faceKey)==='timer'}catch{}
function selectFace(open){
 timerOpen=open;
 try{localStorage.setItem(faceKey,open?'timer':'record')}catch{}
}
// Acknowledging an alert never changes the timer or credits a session.

let activeAlert=null,alertMarker=null;
function rememberAlert(marker){
 alertMarker=marker;
 try{localStorage.setItem(alertKey,marker)}catch{}
}
function clearAlert(){
 if(!activeAlert)return;
 activeAlert=null;
 vibrate(0);
 document.body.classList.remove('alerting');
 $('timerAlert').textContent='';
}
function dismissAlert(){
 if(!activeAlert)return;
 rememberAlert('stopped:'+activeAlert);
 clearAlert()
}
function updateAlert(timer){
 if(!timer)return clearAlert();
 if(document.hidden)return;
 // The deadline is stable after a reload, including for a previously paused timer.
 const id=String(timer.startedAt+timer.duration*1000-timer.elapsed);
 if(activeAlert===id||alertMarker==='stopped:'+id)return;
 try{alertMarker=localStorage.getItem(alertKey)??alertMarker}catch{}
 if(alertMarker==='stopped:'+id)return clearAlert();
 activeAlert=id;
 document.body.classList.add('alerting');
 $('timerAlert').textContent='タイマー終了';
 if(alertMarker!==id){
   signalEnd(id);alertMarker=id
 }
}
// Explicit links from MyHome can open a face once, without pinning it on reload.
function openLink(){
 if(!['#timer','#record'].includes(location.hash))return;
 selectFace(location.hash==='#timer');
 history.replaceState(null,'',location.pathname+location.search);
 page='home'
}
openLink();
window.addEventListener('hashchange',()=>{openLink();render()});
const selectedDate=()=>timerOpen&&data.timer?.day||data.selected;
function drawDate(){
 const date=studyDate(selectedDate());
 view.querySelector('.dates strong').innerHTML=date.title+' <small>'+date.weekday+'</small>';
 view.querySelector('.dates').classList.toggle('locked',!!data.timer?.day);
 $('studyLabel').textContent=data.selected===today()?'今日の学習時間':'学習時間'
}
// Older timers only have the current segment. Do not guess a pre-pause start.
const originalStart=t=>t.firstStartedAt??(t.elapsed===0?t.startedAt:null);
function startTime(t){
 const start=originalStart(t);
 if(start==null)return '';
 const d=new Date(start);
 return pad(d.getHours())+':'+pad(d.getMinutes())
}
function showTime(s,label){
 const el=$('countdown');
 el.classList.toggle('long',s>=3600);
 el.classList.toggle('extended',s>=360000);
 el.textContent=Number.isFinite(s)?clock(s):'--:--';
 el.setAttribute('aria-label',Number.isFinite(s)?label+' '+fmt(s/60):'時間を設定してください')
}
let draftSeconds=preset(data.timer?.duration);
function updateSetup(commit=false){
 const input=$('timerMinutes'),n=input.valueAsNumber;
 const valid=n>=0&&n<=960;
 const wasStopwatch=draftSeconds===0;
 if(valid){
   draftSeconds=preset(n*60);
   if(commit)input.value=draftSeconds/60
 }
 $('timerError').textContent=valid?'':'0〜960分の範囲で15分刻みに設定してください。';
 input.setAttribute('aria-invalid',String(!valid));
 const stopwatch=draftSeconds===0;
 $('timerState').textContent=valid&&stopwatch?'ストップウォッチ':'タイマー';
 showTime(valid?draftSeconds:NaN,stopwatch?'経過':'残り');
 if(timerOpen&&wasStopwatch!==stopwatch)ring(stopwatch?0:960,0);
 $('timerToggle').disabled=!valid;
 $('timerSetup').querySelector('[data-adjust="-15"]').disabled=valid&&stopwatch;
 $('timerSetup').querySelector('[data-adjust="15"]').disabled=valid&&draftSeconds===960*60;
 return valid
}
function setDuration(seconds){
 $('timerMinutes').value=preset(seconds)/60;
 updateSetup()
}
function tickTimer(transition=0){
 clearTimeout(timerTick);
 const t=data.timer;
 const active=!!t?.day;
 const ms=active?elapsedMs(t):0,elapsed=Math.floor(ms/1000);
 const duration=active?t.duration:draftSeconds,stopwatch=duration===0;
 const remaining=duration-elapsed;
 const finished=active&&hasExpired(t,ms),running=active&&t.startedAt!==null;
 updateAlert(finished?t:null);
 if(running&&!document.hidden&&(page==='home'||(!stopwatch&&!finished))){
   // Away from the dial only a countdown has a deadline to wake up for.
   const delay=page==='home'?1000-ms%1000:t.duration*1000-ms;
   timerTick=setTimeout(()=>tickTimer(),delay)
 }
 if(page!=='home')return;
 const seconds=stopwatch?elapsed:Math.abs(remaining);
 const label=stopwatch?'経過':finished?'超過':'残り';
 $('timerHint').textContent=active?(running||finished?label:'停止中')+' '+clock(seconds):'タイマー';

 if(timerOpen){
   if(active){
     $('timerState').textContent=finished?'超過':!running?'一時停止':stopwatch?'ストップウォッチ':'計測中';
     showTime(seconds,label);
     if(!stopwatch){
       $('elapsed').textContent=clock(elapsed);
       $('timerLimit').textContent=finished?'':'/ '+clock(duration);
     }
     const toggle=$('timerToggle'),add=$('timerAdd');
     const moveFocus=finished&&document.activeElement===toggle;
     toggle.textContent=running?'ストップ':'再開';
     toggle.hidden=toggle.disabled=finished;
     add.hidden=add.disabled=!finished;
     if(finished){
       const minutes=roundQuarter(t.duration)/60;
       const credit=minutes?minutes+'分加算':'加算せず終了';
       if(add.textContent!==credit)add.textContent=credit;
       if(moveFocus)add.focus({preventScroll:true})
     }
   }
   if(stopwatch){
     // One revolution per minute, with no limit on the displayed elapsed time.
     ring(960*(elapsed%60)/60,transition)
   }else if(!finished||transition||$('arc').dataset.minutes!=='0'){
     ring(960*Math.max(0,remaining)/duration,transition)
   }
 }
}
function showTimer(animate=false){
 const active=!!data.timer?.day;
 view.classList.toggle('timerMode',timerOpen);
 for(const b of view.querySelectorAll('[data-face]'))b.setAttribute('aria-pressed',String((b.dataset.face==='timer')===timerOpen));
 view.querySelector('.dial').setAttribute('aria-description',timerOpen?'タップで時間記録へ':'タップでタイマーへ');
 $('studyFace').setAttribute('aria-hidden',String(timerOpen));
 $('timerFace').setAttribute('aria-hidden',String(!timerOpen));
 $('manualControls').hidden=timerOpen;
 $('timerControls').hidden=!timerOpen;
 $('timerSetup').hidden=active;
 $('timerSession').hidden=!active;
 $('timerActions').hidden=false;
 $('discard').hidden=true;
 $('timerError').textContent='';
 drawDate();
 if(active){
   const stopwatch=data.timer.duration===0;
   $('timerProgress').querySelector('small').textContent=stopwatch?'開始':'経過';
   if(stopwatch){
     $('elapsed').textContent=startTime(data.timer)||'—';
     $('timerLimit').textContent='';
   }
 }else{
   $('timerToggle').textContent='スタート';
   $('timerToggle').hidden=false;
   $('timerAdd').hidden=$('timerAdd').disabled=true;
   $('timerAdd').textContent='';
   setDuration(draftSeconds)
 }
 tickTimer(animate?420:0);
 if(!timerOpen&&animate)ring(val(data.selected),420)
}
function flipDial(){
 flushSave();
 selectFace(!timerOpen);
 if(data.timer?.day&&data.timer.day!==data.selected)refresh();
 showTimer(true);
 view.querySelector('.dial').focus({preventScroll:true})
}
function confirmDiscard(open){
 if(open)$('resetPrompt').textContent=data.timer.duration===0?'計測時間をリセットしますか？':'加算せずにリセットしますか？';
 $('discard').hidden=!open;
 $('timerActions').hidden=open;
 $('timerSession').hidden=open;
 $(open?'cancelReset':'timerReset').focus({preventScroll:true})
}
function announce(message){
 clearTimeout(noticeHandle);
 $('notice').textContent=message;
 noticeHandle=setTimeout(()=>$('notice').textContent='',3000)
}
async function timerAction(action){
 if(savingTimer||!timerOpen)return;
 const t=data.timer,active=!!t?.day;
 if(!active&&(action!=='toggle'||!updateSetup(true)))return;
 const now=Date.now();
 const elapsed=active?elapsedMs(t,now):0;
 const duration=active?t.duration:draftSeconds;
 const finished=active&&hasExpired(t,elapsed);
 if((action==='add'&&!finished)||(action==='toggle'&&finished))return;
 const seconds=action==='add'?roundQuarter(duration):0;
 const day=active?t.day:data.selected;
 const running=active&&t.startedAt!==null;
 // Keep the original start through pauses. startedAt anchors only the running segment.
 const firstStartedAt=active?originalStart(t):now;
 const next=action==='toggle'
   ?{duration,day,elapsed,firstStartedAt,startedAt:running?null:now}
   :{duration:preset(duration)};
 savingTimer=true;
 function save(){
   const latest=readLedger()||{days:{},books:[]};
   if(JSON.stringify(latest.timer)!==JSON.stringify(t)){
     syncLedger(latest);
     announce('別の画面で変更されたタイマーを表示しました');
     return
   }
   if(seconds){
     const total=secondsOf(bounded(latest.days[day]))+seconds;
     if(total>960*60){
       $('timerError').textContent='加算すると1日の上限（16時間）を超えます。学習時間を確認してください。';
       return
     }
     latest.days[day]=total/60
   }
   latest.selected=seconds?day:data.selected;
   latest.timer=next;
   // A single write commits both the credit and the reset, or neither on failure.
   localStorage.setItem(KEY,JSON.stringify(latest));
   data=latest;
   draftSeconds=preset(duration);
   if(page!=='home')return tickTimer();
   if(action==='add'){
     selectFace(false);
     refresh(1,420);
     // Keep a second tap from landing on a manual increment just beneath the button.
     const controls=$('manualControls');
     controls.inert=true;
     setTimeout(()=>controls.inert=false,450);
     if(seconds)announce(studyDate(day).title+'に'+seconds/60+'分加算しました')
   }
   if(action==='reset'&&day!==data.selected)refresh();
   showTimer();
   if(action==='add')view.querySelector('.dial').focus({preventScroll:true});
   else $('timerToggle').focus({preventScroll:true})
 }
 try{
   if(navigator.locks)await navigator.locks.request(KEY,save);
   else save()
 }catch{
   if($('timerError'))$('timerError').textContent='保存できませんでした。端末の空き容量を確認して再試行してください。'
 }finally{savingTimer=false}
}
function syncLedger(latest){
 if(!latest)return;
 const changed=JSON.stringify(data.timer)!==JSON.stringify(latest.timer);
 data={...latest,selected:data.selected};
 if(changed)draftSeconds=preset(data.timer?.duration);
 if(page==='home'){
   refresh();
   if(changed)showTimer()
 }else render()
}
window.addEventListener('storage',event=>{
 if(event.key===KEY&&event.newValue)syncLedger(readLedger());
 if(event.key===alertKey&&activeAlert&&event.newValue==='stopped:'+activeAlert)clearAlert()
});
function refresh(dir=0,duration=0){
 const n=val(data.selected),w=winterTotal();
 if(reduced.matches)dir=0;
 figures($('time'),n,dir);
 $('time').setAttribute('aria-label','学習時間 '+fmt(n));
 if(!timerOpen)ring(n,duration);
 const input=$('timeSlider');input.value=n;input.style.setProperty('--v',input.valueAsNumber/9.6+'%');input.setAttribute('aria-valuetext',fmt(n));
 $('periodLabel').textContent=w?'冬休み累計':'累計学習時間';
 const dates=w?null:Object.keys(data.days).filter(k=>val(k)>0);
 figures($('total'),w?w.minutes:dates.reduce((sum,k)=>sum+val(k),0),dir,60);
 $('count').textContent='学習日数 '+(w?w.days:dates.length)+'日';
 const graph=$('chart');
 const now=today(),selected=selectedDate();
 const end=selected>=now?selected:selected>=shift(now,-3)?now:shift(selected,3);
 const days=Array.from({length:7},(_,i)=>shift(end,i-6));
 if(!graph.children.length)graph.innerHTML=chart(days);
 graph.previousElementSibling.textContent=end===now?'直近7日間':'選択日前後の7日間';
 if(selected>now)graph.previousElementSibling.textContent='選択日までの7日間';
 graph.classList.toggle('moving',!!dir);
 const max=Math.max(60,...days.map(val));
 days.forEach((k,i)=>{
   const col=graph.children[i],bar=col.firstElementChild;
   col.title=k+' '+fmt(val(k));
   col.dataset.date=k;
   col.setAttribute('aria-label',studyDate(k).title+' '+fmt(val(k)));
   col.dataset.amount=val(k)?compact(val(k)):'—';
   col.classList.toggle('today',k===now);
   col.classList.toggle('selected',k===selected);
   col.lastChild.nodeValue=k===now&&k!==selected?'今日':+k.slice(-2);
   bar.style.transform='scaleY('+Math.max(2/48,val(k)/max)+')'
 })
}
let saveHandle=0;
function flushSave(){if(saveHandle){clearTimeout(saveHandle);saveHandle=0;persist()}}
function queueSave(){clearTimeout(saveHandle);saveHandle=setTimeout(flushSave,120)}
window.addEventListener('pagehide',flushSave);
document.addEventListener('visibilitychange',()=>{if(document.hidden){flushSave();clearTimeout(timerTick)}});
function setVal(n,direct=false){
 const before=val(data.selected),next=bounded(n);
 if(before===next&&!direct)return;
 data.days[data.selected]=next;
 refresh(direct?0:Math.sign(next-before),direct?0:450);
 if(!direct)persist();
 else queueSave()
}
function render(direction=0){
 cancelAnimationFrame(frame);
 const sameHome=view.classList.contains('home')&&page==='home'&&direction;
 if(!sameHome)clearTimeout(timerTick);
 if(sameHome)drawDate();
 else{
   view.className=page;view.innerHTML=({home,calendar,stats}[page])()
 }
 document.title=(page==='home'?'':navs.find(([k])=>k===page)[1]+' · ')+'勉強タイマー · MyHome';
 for(const b of document.querySelectorAll('nav button')){b.classList.toggle('active',b.dataset.page===page);b.setAttribute('aria-current',b.dataset.page===page?'page':'false')}
 if(page==='home'){
   refresh(0,sameHome?450:0);
   if(!sameHome)showTimer();
   slide(view.querySelector('.dates strong'),direction,220)
 }else tickTimer()
 if(page==='calendar'&&direction){
   slide(view.querySelector('.cal'),direction,250);
   slide(view.querySelector('.row strong'),direction,250)
 }
}
// The range steps in quarters; opening a day never rounds its saved value.
document.addEventListener('input',e=>{
 const el=e.target;
 if(el.id==='timeSlider')setVal(el.valueAsNumber,true);
 if(el.id==='timerMinutes')updateSetup()
});
document.addEventListener('focusin',e=>{
 if(e.target.id==='timerMinutes')e.target.select()
});
document.addEventListener('focusout',e=>{
 if(e.target.id==='timerMinutes'&&!data.timer?.day)updateSetup(true)
});
document.addEventListener('keydown',e=>{
 if(document.querySelector('dialog[open]'))return;
 if(e.key==='Escape'&&activeAlert)return dismissAlert();
 if(!timerOpen||page!=='home')return;
 if(e.key==='Escape'){
   if(!$('discard').hidden)confirmDiscard(false);
   else flipDial()
 }
 if(e.key==='Enter'&&e.target.id==='timerMinutes')timerAction('toggle')
});

document.addEventListener('change',e=>{
 const el=e.target;
 if(el.id==="timeSlider")return flushSave();
});
function changeDay(step){
 data.selected=shift(data.selected,step);
 flushSave();render(step)
}
let swipe=null,cancelTap=false;
document.addEventListener('pointerdown',e=>{
 if(!e.isPrimary){swipe=null;cancelTap=true;return}
 const dial=e.target.closest('.dial');
 if(!dial||e.button!==0)return;
 cancelTap=false;
 swipe={id:e.pointerId,x:e.clientX,y:e.clientY,dial};
 dial.setPointerCapture(e.pointerId)
});
document.addEventListener('pointermove',e=>{
 if(swipe?.id!==e.pointerId)return;
 const dx=Math.abs(e.clientX-swipe.x),dy=Math.abs(e.clientY-swipe.y);
 if(dx>10||dy>10)cancelTap=true;
 if(dy>16&&dy>dx)swipe=null
});
for(const type of ['pointercancel','lostpointercapture'])document.addEventListener(type,e=>{
 if(swipe?.id===e.pointerId){swipe=null;cancelTap=true}
});
document.addEventListener('pointerup',e=>{
 if(swipe?.id!==e.pointerId)return;
 const {x,y,dial}=swipe;swipe=null;
 const dx=e.clientX-x,dy=e.clientY-y;
 if(Math.abs(dx)>10||Math.abs(dy)>10)cancelTap=true;
 if(dial.isConnected&&page==='home'&&!timerOpen&&Math.abs(dx)>=40&&Math.abs(dx)>1.5*Math.abs(dy))changeDay(dx<0?1:-1)
});
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;
 const x=b.dataset;
 if(b.matches('.dial')){
   if(!cancelTap||!e.detail)flipDial();
   return
 }
 if(x.bound)return pickBound(x.bound);
 if('clear' in x){data.winter={};persist();render();return}
 if(x.face){if((x.face==='timer')!==timerOpen)flipDial();b.focus({preventScroll:true});return}
 if(x.adjust)return setDuration(draftSeconds+Number(x.adjust)*60);
 if(b.id==='timerToggle')return timerAction('toggle');
 if(b.id==='timerAdd')return timerAction('add');
 if(b.id==='timerReset'||b.id==='cancelReset')return confirmDiscard(b.id==='timerReset');
 if(b.id==='confirmReset')return timerAction('reset');
 if(x.add)return setVal(val(data.selected)+Number(x.add));
 if(x.page){if(page===x.page)return;page=x.page;month=data.selected.slice(0,7)}
 else if(x.date||'today' in x){selectFace(false);data.selected=x.date||today();page='home'}
 else if(x.day)return changeDay(+x.day);
 else if(x.month){const d=new Date(month+'-01T12:00:00');d.setMonth(d.getMonth()+Number(x.month));month=iso(d).slice(0,7)}
 else if('import' in x)return $('importfile').click();
 else if('export' in x){let url=URL.createObjectURL(new Blob([JSON.stringify({...data,timer:undefined},null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='study-ledger.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);return}
 else return;
 flushSave();render(Number(x.month||x.day||0));if(!x.month&&!x.day)scrollTo(0,0)
});
function monthView(monthKey,selected,picker=false){
 const period=!picker&&winterTotal()?data.winter:null;
 const [y,m]=monthKey.split('-').map(Number);
 const start=new Date(y,m-1,1).getDay(),count=new Date(y,m,0).getDate();
 const weekday=['日','月','火','水','木','金','土'].map(x=>'<span>'+x+'</span>').join('');
 let cells='';
 for(let i=1;i<=count;i++){
   const d=monthKey+'-'+pad(i);
   const winter=period&&d>=period.start&&d<=period.end;
   const recorded=Object.hasOwn(data.days,d);
   cells+=`<button class="day ${winter?'winter ':''}${d===selected?'chosen':''}" ${d===today()?'aria-current="date"':''}
      data-${picker?'pick':'date'}="${d}" aria-label="${d}${picker?'':' '+fmt(val(d))}">${i}
      ${picker?'':'<small>'+(recorded?compact(val(d)):'—')+'</small>'}</button>`
 }
 const move=picker?'data-move':'data-month';
 return `<div class="row"><button class="icon" ${move}="-1" aria-label="前の月">${I('left')}</button><strong>${y}年${m}月</strong>
 <button class="icon" ${move}="1" aria-label="次の月">${I('right')}</button></div>
 <div class="cal">${weekday}${'<div></div>'.repeat(start)}${cells}</div>`
}
function calendar(){
 return `<section class="box">${monthView(month,data.selected)}</section>`
}
function stats(){
 const entries=Object.keys(data.days).filter(k=>/^\d{4}-\d\d-\d\d$/.test(k)&&val(k)>0);
 const sum=keys=>keys.reduce((n,k)=>n+val(k),0);
 const first=shift(data.selected,-((new Date(data.selected+'T12:00:00').getDay()+6)%7));
 const week=sum(entries.filter(k=>k>=first&&k<=data.selected));
 const monthly=sum(entries.filter(k=>k.slice(0,7)===data.selected.slice(0,7)));
 const totals=[['累計学習時間',fmt(sum(entries))],['学習日数',entries.length+'日'],['月曜から選択日まで',fmt(week)],[Number(data.selected.slice(5,7))+'月の学習時間',fmt(monthly)]];
 const w=winterTotal();
 return `<div class="row stats-head"><h2>学習統計</h2><button class="text" data-page="calendar">${I('calendar',17)}${data.selected.replaceAll('-','/')}</button></div>
 <div class="grid">${totals.map(([label,value])=>`<section class="box"><small>${label}</small><div class="big">${value}</div></section>`).join('')}</div>
 <section class="box"><h2>選択日までの7日間</h2><div class="chart">${chart()}</div></section>
 <section class="box"><div class="row"><h2>冬休み期間</h2><span class="muted">${w?fmt(w.minutes)+' ・ '+w.days+'日':'期間内の記録を集計'}</span></div>
 <div class="grid">${[['start','開始日'],['end','終了日']].map(([k,label])=>`<div><small>${label}</small><button class="date-field" data-bound="${k}">${I('calendar',17)}${safe(data.winter?.[k]||'日付を選択')}</button></div>`).join('')}</div>
 ${data.winter?.start||data.winter?.end?'<button class="text" data-clear>期間を解除</button>':''}</section>
 <section class="box"><h2>データ管理</h2><p class="muted">時間記録はこのブラウザに保存されます。別の端末へはJSONファイルで移せます。計測中のタイマーは含まれません。</p>
 <div class="buttons"><button class="soft" data-export>${I('download',17)}書き出し</button><button class="soft" data-import>${I('up',17)}復元</button></div></section>`
}
function pickBound(key){
 const dialog=document.createElement('dialog');
 const initial=data.winter?.[key];
 let current=/^\d{4}-\d\d-\d\d$/.test(initial)?initial.slice(0,7):data.selected.slice(0,7);
 function paint(){
   const title=key==='start'?'開始日':'終了日';
   dialog.setAttribute('aria-label',title);
   dialog.innerHTML=`<div class="row"><h2>${title}</h2><button class="icon" data-close aria-label="閉じる">${I('x')}</button></div>
    ${monthView(current,initial,true)}<p class="fail" role="alert"></p>`
 }
 dialog.onclick=e=>{
   const b=e.target.closest('button');
   if(!b)return;
   if(b.hasAttribute('data-close'))return dialog.close();
   if(b.dataset.move){
     const d=new Date(current+'-01T12:00:00');
     d.setMonth(d.getMonth()+Number(b.dataset.move));
     current=iso(d).slice(0,7);paint();return
   }
   if(b.dataset.pick){
     const winter={...data.winter,[key]:b.dataset.pick};
     if(winter.start&&winter.end&&winter.start>winter.end){
       dialog.querySelector('.fail').textContent='終了日は開始日以降を選んでください。';
       return
     }
     data.winter=winter;persist();dialog.close();render()
   }
 };
 dialog.onclose=()=>dialog.remove();
 document.body.append(dialog);paint();dialog.showModal()
}
// Range tracks are intentionally inert: only the visible thumb can start a drag.
document.addEventListener('pointerdown',e=>{
 const el=e.target.closest('input[type="range"]');
 if(!el||e.button!==0&&e.pointerType==='mouse')return;
 const rect=el.getBoundingClientRect();
 const min=Number(el.min)||0,max=Number(el.max)||100,value=Number(el.value);
 const fraction=max>min?(value-min)/(max-min):0;
 // Native range thumbs are approximately 16–20 CSS pixels wide.
 const thumb=20,center=rect.left+thumb/2+fraction*Math.max(0,rect.width-thumb);
 if(Math.abs(e.clientX-center)>thumb/2+4){
   e.preventDefault();e.stopPropagation();
 }
},true);
$('importfile').addEventListener('change',async e=>{
 const file=e.target.files[0];e.target.value='';
 if(!file)return;
 try{
   const v=JSON.parse(await file.text());
   if(!v?.days||typeof v.days!=='object'||Array.isArray(v.days)||!Array.isArray(v.books))throw Error();
   const days={};
   for(const [k,n] of Object.entries(v.days)){
     if(!/^\d{4}-\d\d-\d\d$/.test(k)||!Number.isFinite(Number(n)))throw Error();
     days[k]=bounded(n)
   }
   const books=v.books.filter(b=>b&&typeof b.name==='string'&&Number(b.total)>0&&Number.isFinite(Number(b.total))).map(b=>{
     const total=Math.min(1000000,Math.max(1,Math.round(Number(b.total))));
     return {id:crypto.randomUUID(),name:b.name.slice(0,90),subject:String(b.subject||'').slice(0,40),
       unit:String(b.unit||'ページ').slice(0,20),total,current:Math.max(0,Math.min(total,Math.round(Number(b.current)||0)))}
   });
   const dialog=document.querySelector('dialog');
   dialog.returnValue='cancel';
   dialog.showModal();
   await new Promise(done=>dialog.addEventListener('close',done,{once:true}));
   if(dialog.returnValue!=='restore')return;
   const next={days,books,timer:readLedger()?.timer,selected:today(),showMaterials:v.showMaterials!==false,
     winter:v.winter&&typeof v.winter==='object'?v.winter:{}};
   if(persist(next)){data=next;render();announce('時間記録を復元しました')}
 }catch{announce('バックアップを読み込めませんでした')}
});
render();
if(timerOpen&&data.timer?.day&&!hasExpired(data.timer,elapsedMs(data.timer))){
 const start=startTime(data.timer);
 const name=data.timer.duration===0?'ストップウォッチ':'タイマー';
 if(start)announce(start+' 開始の'+name+'を復元しました')
}
function syncDay(){let t=today();if(t!==lastStudyDay){let wasToday=data.selected===lastStudyDay;lastStudyDay=t;if(wasToday){flushSave();data.selected=t;render()}else if(page==="home")refresh()}}
setInterval(syncDay,15000);
// The canvas bitmap can disappear while the DOM and the selected date survive.
let resumeFrame=0;
function restoreOnReturn(){
 if(document.hidden)return;
 // A suspended window may not have received a timer update from another window.
 if(!saveHandle&&!savingTimer){
   let latest;
   try{latest=readLedger()}catch{}
   if(latest&&JSON.stringify({...latest,selected:data.selected})!==JSON.stringify(data))syncLedger(latest)
 }
 syncDay();
 if(resumeFrame)return;
 resumeFrame=requestAnimationFrame(()=>{
   resumeFrame=0;
   if(!document.hidden){
     if(page==='home'&&!timerOpen&&$('arc'))ring(val(data.selected),0);
     tickTimer()
   }
 })
}
window.addEventListener('pageshow',restoreOnReturn);
window.addEventListener('focus',restoreOnReturn);
document.addEventListener('visibilitychange',restoreOnReturn);
document.addEventListener('resume',restoreOnReturn);
view.addEventListener('contextrestored',e=>{
 if(e.target.id==='arc')restoreOnReturn()
},true);
// Reusing an installed window must not change the visible page or dial.
window.launchQueue?.setConsumer(restoreOnReturn);
if('serviceWorker' in navigator){window.addEventListener('load',()=>{navigator.serviceWorker.register('../../sw.js').catch(err=>console.warn('Service worker unavailable',err))})}
