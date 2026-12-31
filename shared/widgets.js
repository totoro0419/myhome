import {icon as I} from './icons.js'
import {today,iso,bounded,fmt,KEY} from './study-clock.js'
import {timerView,toggleTimer,adjustTimer,resetTimer,logStudy,undoStudy,creditTimer,creditMinutes} from './home-timer.js'

const key='myhome.widgets.v1'
const specs={
 clock:['時計','time','日付と現在時刻',2,0],
 study:['今日の学習時間','chart','ホームから15分・30分を記録',1,3],
 timer:['勉強タイマー','stopwatch','ホームから開始・一時停止',1,4],
 course:['学習の続き','book','前回の教材や中断した演習へ',2,0],
 week:['週間グラフ','bars','直近7日間の合計と日別の記録',2,5],
 countdown:['カウントダウン','flag','試験や予定までの残り日数',1,1],
 memo:['メモ','edit','今日の目標や覚えておきたいこと',1,1],
 calendar:['カレンダー','calendar','今月の日付と今日の位置',1,2],
 review:['復習リスト','review','今復習できる項目数',1,1],
 stars:['しおり','save','保存したしおりの数',1,2]
}
const defaults=['clock','study','timer']
const repeatable=kind=>['memo','countdown'].includes(kind)
const newItem=kind=>({kind,id:crypto.randomUUID(),size:specs[kind][3]})
const $=s=>document.querySelector(s)
const timeFormat=new Intl.DateTimeFormat('ja-JP',{hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
const dayFormat=new Intl.DateTimeFormat('ja-JP',{month:'long',day:'numeric',weekday:'long'})
const reduceMotion=matchMedia('(prefers-reduced-motion:reduce)')
const shift=(k,n)=>{
 const d=new Date(k+'T12:00:00')
 d.setDate(d.getDate()+n)
 return iso(d)
}
const glyph=(name,n=17)=>I(name,n)
const duration=n=>`<strong>${Math.floor(n/60)}<small>時間</small>${String(Math.floor(n%60)).padStart(2,'0')}<small>分</small></strong>`
function load(){
 try{
  const items=JSON.parse(localStorage.getItem(key))
  if(Array.isArray(items))return items.filter(x=>x&&Object.hasOwn(specs,x.kind)&&/^[a-z0-9-]+$/.test(x.id)&&[1,2].includes(x.size))
 }catch{}
 return defaults.map(newItem)
}

export function createWidgets({e,popup,warn,notify,courses,summary,tracker,refreshTime,onEdit}){
 let widgets=[],editing=false,selected=null,shownTimer=null,busy=false,displayDate,displayDay,undoTimer,removed,drag,press
 const title=(w)=>specs[w.kind][0]
 const label=(icon,name)=>`<span class="w-label">${glyph(icon)}${e(name)}</span>`
 const courseWidget=()=>{
  const c=courses()[0]
  if(!c)return '<a class="w-inner" href="#/apps?type=course">教材一覧へ</a>'
  const s=summary(c),percent=c.count?Math.min(100,Math.floor(s.count/c.count*100)):0
  const dest=s.active?'run':s.last?'read/'+encodeURIComponent(s.last):'home'
  const description=s.active?`${e(s.active.mode)}　${s.active.index} / ${s.active.total} 問`:`習得 ${s.count}${c.count?' / '+c.count:''} 項目`
  return `<a data-open="${c.id}" href="#${c.id}/${dest}" class="w-inner">
   <span class="w-course-icon">${I(c.icon||'book',26)}</span>
   <span class="w-course-main"><span class="w-kicker">${e(c.subject)} · ${s.active?'学習を再開':s.last?'前回の解説':e(c.category||'教材')}</span>
   <b>${e(c.title)}</b><span class="w-detail">${description}</span>
   <span class="w-rule"><i style="width:${percent}%"></i></span></span>
   <span class="w-next">${s.active?'再開':s.last?'続き':'開く'}${I('right',15)}</span></a>`
 }
 function chart(week){
  let data
  try{data=JSON.parse(localStorage.getItem(KEY))?.days}catch{}
  const day=today()
  const dates=Array.from({length:7},(_,i)=>shift(day,i-6))
  const values=dates.map(k=>bounded(data?.[k]))
  const max=Math.max(60,...values)
  const bars=values.map((n,i)=>{
   const d=new Date(dates[i]+'T12:00:00')
   const text=(d.getMonth()+1)+'月'+d.getDate()+'日 '+fmt(n)
   return `<span title="${text}" aria-label="${text}"><i style="height:${Math.max(7,n/max*100)}%"></i><small>${'日月火水木金土'[d.getDay()]}</small></span>`
  }).join('')
  const total=week?values.reduce((a,b)=>a+b,0):values[6]
  const heading=`<span>${label(week?'bars':'chart',week?'直近7日間':'今日の学習時間')}${duration(Math.round(total*60)/60)}</span>`
  const route=`${tracker.href}#record`
  if(week)return `<a class="w-inner" href="${route}" data-open="${tracker.id}">${heading}<span class="w-bars">${bars}</span></a>`
  return `<div class="w-inner">
   <a class="log-link" href="${route}" data-open="${tracker.id}">${heading}${I('right',15)}</a>
   <div class="log-buttons">${[-15,15,30].map(v=>`<button data-log="${v}" aria-label="${Math.abs(v)}分${v<0?'減らす':'記録'}" ${v<0?!total?'disabled':'':total>=960?'disabled':''}>${v<0?'−':'＋'}${Math.abs(v)}</button>`).join('')}</div>
  </div>`
 }
 function timerMarkup(){
  return `<div class="w-inner"><a class="w-timer-link" data-open="${tracker.id}" href="${tracker.href}#timer"><span class="w-label">${I('stopwatch',17)}<span></span>${I('right',15)}</span><strong></strong></a>
   <div class="w-timer-controls"><button data-quick="less" aria-label="15分減らす">−15</button>
    <button data-quick="toggle"></button><button data-quick="more" aria-label="15分増やす">＋15</button>
    <button data-quick="credit" hidden></button>
    <button data-quick="reset" aria-label="リセット" title="リセット" hidden>${I('reset',19)}</button>
    <button data-quick="discard" hidden>リセット</button><button data-quick="cancel" hidden>戻る</button>
   </div></div>`
 }
 function openSession(){
  popup('勉強タイマー',`<div class="quick-session">
   <section class="w-timer">${timerMarkup()}</section>
   <section class="w-study">${chart(false)}</section>
   <p class="session-message" role="status"></p>
   <div class="row"><a class="text" href="${tracker.href}#timer" data-open="${tracker.id}">詳細を開く ${I('right',16)}</a><button class="soft" data-do="close">教材に戻る</button></div></div>`)
  const dialog=$('dialog')
  const openedDay=today()
  const dayCheck=setInterval(()=>{
   if(openedDay!==today()){
    refreshTotals()
    clearInterval(dayCheck)
   }
  },1000)
  dialog.addEventListener('close',()=>{
   clearInterval(dayCheck)
   if(!dialog.open&&dialog.querySelector('.quick-session'))dialog.replaceChildren()
  },{once:true})
  refreshTime()
 }
 function calendar(){
  const now=new Date(),m=now.getMonth(),y=now.getFullYear(),first=new Date(y,m,1).getDay()
  const days=Array.from({length:new Date(y,m+1,0).getDate()},(_,i)=>`<span ${!i?'style="grid-column:'+(first+1)+'"':''} ${i+1===now.getDate()?'aria-current="date"':''}>${i+1}</span>`).join('')
  return `<div class="w-inner"><b>${y}年${m+1}月</b><div class="month-days">${[...'日月火水木金土'].map(d=>'<b>'+d+'</b>').join('')}${days}</div></div>`
 }
 function content(w){
  const kind=w.kind
  switch(kind){
   case 'clock':return `<div class="w-inner"><img src="shared/plane.svg" alt=""><time id="hub-time">${timeFormat.format(new Date())}</time><span id="hub-day">${dayFormat.format(new Date())}</span></div>`
   case 'study':case 'week':return chart(kind==='week')
   case 'timer':return timerMarkup()
   case 'course':return courseWidget()
   case 'calendar':return calendar()
   case 'memo':return `<button class="w-inner" data-config>${label('edit','メモ')}<span class="memo-body">${e(w.text||'タップして入力')}</span></button>`
   case 'countdown':{
    const n=Math.round((Date.parse(w.date)-Date.parse(iso(new Date())))/86400000)
    return `<button class="w-inner" data-config>${label('flag',w.name||'予定')}<strong>${n===0?'今日':(n>0?'<small>あと</small>':'')+Math.abs(n)+'<small>日'+(n<0?'経過':'')+'</small>'}</strong><span class="w-detail">${e(w.date).replaceAll('-',' / ')}</span></button>`
   }
   case 'review':case 'stars':{
    const count=courses().reduce((n,c)=>n+(kind==='review'?summary(c).due.filter(v=>v<=Date.now()).length:summary(c).stars),0)
    return `<a class="w-inner" data-open="${kind}" href="#/${kind}">${label(specs[kind][1],title(w))}<strong>${count}<small>${kind==='review'?'項目':'件'}</small></strong><span class="w-detail">一覧を開く ${I('right',14)}</span></a>`
   }
  }
 }
 function controls(w){
  return `<div class="w-tools">
   <button data-select-widget aria-label="${title(w)}を選択" aria-pressed="false"></button>
   <button data-remove aria-label="${title(w)}をホームから外す" title="ホームから外す">${I('minus',16)}</button>
   <span data-handle title="ドラッグで移動">${I('grip',16)}</span>
  </div>`
 }
 function selectWidget(id){
  const index=widgets.findIndex(w=>w.id===id),w=widgets[index]
  selected=w?.id??null
  for(const node of $('#widgets').children){
   const active=node.dataset.id===selected
   node.classList.toggle('selected',active)
   node.querySelector('[data-select-widget]')?.setAttribute('aria-pressed',String(active))
  }
  const tools=$('.widget-actions')
  if(!tools)return
  $('.app-chosen')?.classList.remove('app-chosen')
  delete tools.dataset.app
  tools.setAttribute('aria-label','選択したウィジェットを編集')
  const actions=$('.edit-actions')
  actions.hidden=!!w
  actions.querySelector('span').innerHTML=widgets.length?I('tiles',16)+' ドラッグで移動':
   '<button data-hub="widgets">'+I('plus',16)+' 追加</button>'
  tools.hidden=!w
  if(!w){tools.replaceChildren();return}
  const button=(name,attr,icon,disabled=false,label='')=>`<button aria-label="${name}" title="${name}" ${attr} ${disabled?'disabled':''}>${I(icon,18)}${label}</button>`
  const focus=tools.contains(document.activeElement)?document.activeElement.getAttribute('aria-label'):null
  tools.innerHTML=`<b>${title(w)}</b>
   ${button('前に移動','data-move="-1"','left',!index)}
   ${button(w.size===1?'横長にする':'小さくする','data-resize',w.size===1?'expand':'shrink',false,w.size===1?'横長':'小さく')}
   ${button('後ろに移動','data-move="1"','right',index===widgets.length-1)}
   ${button('選択を解除','data-deselect','x')}`
  if(focus)(tools.querySelector(`[aria-label="${focus}"]:enabled`)||tools.querySelector('[data-resize]')).focus({preventScroll:true})
 }
 function markup(){
  return widgets.map(w=>`<section class="home-widget w-${w.kind} size-${w.size}" data-id="${w.id}" data-kind="${w.kind}" aria-label="${title(w)}">
   <div class="w-body" ${editing?'inert':''}>${content(w)}</div>${editing?controls(w):''}</section>`).join('')
 }
 function render(focus,scroll=false){
  const board=$('#widgets')
  if(!board)return
  if(drag)stopDrag()
  const before=new Map([...board.children].map(el=>[el.dataset.id,el.getBoundingClientRect()]))
  board.innerHTML=markup()
  syncTimer(shownTimer)
  if(editing)selectWidget(focus??selected)
  if(!reduceMotion.matches)for(const node of board.children){
   const old=before.get(node.dataset.id),next=node.getBoundingClientRect()
   if(!old)node.animate([{opacity:0,transform:'scale(.94)'},{opacity:1,transform:'none'}],{duration:210})
   else if(old.x!==next.x||old.y!==next.y)node.animate([{transform:`translate(${old.x-next.x}px,${old.y-next.y}px)`},{transform:'none'}],{duration:230,easing:'ease-out'})
  }
  if(focus){
   const el=board.querySelector('[data-id="'+focus+'"]')
   if(scroll)el?.scrollIntoView({block:'nearest',behavior:reduceMotion.matches?'instant':'smooth'})
   if(editing&&!$('.widget-actions')?.contains(document.activeElement))el?.querySelector('[data-select-widget]')?.focus({preventScroll:true})
  }
 }
 function save(id,scroll=false){
  try{localStorage.setItem(key,JSON.stringify(widgets))}
  catch{warn('ホームの配置を保存できませんでした。変更はこの画面だけに反映されます。')}
  render(id,scroll)
 }
 function toggleEdit(active=!editing,id=null){
  stopDrag()
  editing=active
  selected=null
  document.body.classList.toggle('arranging',editing)
  const toggle=$('[data-hub="layout"]')
  toggle.innerHTML=editing?I('check',16)+'完了':I('edit',16)+'編集'
  toggle.setAttribute('aria-label',editing?'編集を完了':'ホームを編集')
  toggle.title=toggle.getAttribute('aria-label')
  toggle.setAttribute('aria-pressed',String(editing))
  // Keep live content, bounds and scroll anchors intact. Edit controls are overlays.
  for(const [i,node] of Array.from($('#widgets').children).entries()){
   node.querySelector('.w-body').inert=editing
   node.classList.remove('selected')
   if(editing)node.insertAdjacentHTML('beforeend',controls(widgets[i]))
   else node.querySelector('.w-tools')?.remove()
  }
  onEdit(editing)
  if(editing)selectWidget(id)
 }
 function gallery(){
  const has=kind=>!repeatable(kind)&&widgets.some(w=>w.kind===kind)
  const rows=Object.entries(specs).filter(([kind])=>!has(kind)).map(([kind,[name,icon,help,,color]])=>
   `<button data-hub="widget-add:${kind}" class="widget-option" aria-label="${name}を追加" title="${help}">
    <span class="badge color${color}">${I(icon,21)}</span><b>${name}</b>${I('plus',15)}</button>`).join('')
  popup('ホームに追加',`<div class="widget-options">${rows}
   <button class="widget-option add-shortcut" data-hub="add" title="好きなサイトをアプリに追加">
    <span class="badge color0">${I('link',21)}</span><b>Webリンク</b>${I('plus',15)}</button></div>`)
  $('dialog').scrollTop=0
 }
 function place(w){
  $('dialog').close()
  widgets.push(w)
  save(w.id,true)
  notify(title(w)+'を追加しました')
 }
 function configure(w,initial=false){
  const memo=w.kind==='memo'
  const later=shift(iso(new Date()),7)
  const fields=memo?`<label>内容<textarea rows="4" maxlength="500" name="memo" placeholder="今日の目標など">${e(w.text||'')}</textarea></label>`:
    `<label>予定名<input name="event" maxlength="35" placeholder="例　期末試験" value="${e(w.name||'')}" required></label>
    <fieldset><legend>日付</legend>${(w.date||later).split('-').map((v,i)=>`<label><input name="date" aria-label="${'年月日'[i]}" inputmode="numeric" maxlength="${i?2:4}" value="${v}" required>${'年月日'[i]}</label>`).join('')}</fieldset>`
  popup(title(w),`<form class="w-config">${fields}<p class="fail" role="alert"></p>
   <button class="primary" type="submit">${initial?'ホームに追加':'保存'}</button></form>`)
  const form=$('.w-config')
  form.querySelector('textarea,input').focus()
  form.onsubmit=event=>{
   event.preventDefault()
   const f=new FormData(form)
   if(memo)w.text=f.get('memo').trim()
   else{
    const date=f.getAll('date').map(v=>v.trim().normalize('NFKC').padStart(2,'0')).join('-')
    const name=f.get('event').trim()
    if(!name||!/^\d{4}-\d\d-\d\d$/.test(date)||iso(new Date(date+'T12:00:00'))!==date){
     form.querySelector('.fail').textContent='予定名と実際にある日付を入力してください。'
     return
    }
    Object.assign(w,{name,date})
   }
   if(initial)return place(w)
   $('dialog').close()
   save(w.id)
  }
 }
 function syncTimer(timer){
  shownTimer=timer
  const el=$('dialog[open] .w-timer')||$('#widgets .w-timer')
  if(!el)return
  const view=timerView(timer)
  const strong=el.querySelector('strong')
  strong.textContent=view.value
  strong.classList.toggle('w-long',view.value.length>6)
  const confirm=el.dataset.discard===JSON.stringify(timer??null)
  if(!confirm)delete el.dataset.discard
  const past=timer?.day&&timer.day!==today()
  const heading=past&&view.action==='open'?timer.day.slice(5).replace('-','/')+'の分':view.label
  el.querySelector('.w-label span').textContent=confirm?'記録せず終了？':heading
  el.style.setProperty('--progress',view.progress)
  const toggle=el.querySelector('[data-quick="toggle"]')
  const credit=el.querySelector('[data-quick="credit"]')
  const done=view.action==='open'
  if(toggle.dataset.state!==view.action||toggle.dataset.active!==String(!!timer?.day)){
   toggle.dataset.state=view.action
   toggle.dataset.active=String(!!timer?.day)
   const running=view.action==='pause'
   toggle.innerHTML=I(running?'pause':'play',16,true)+(timer?.day?(running?'一時停止':'再開'):'')
   toggle.setAttribute('aria-label',running?'一時停止':timer?.day?'再開':'計測開始')
  }
  toggle.hidden=done||confirm
  credit.hidden=!done||confirm
  el.querySelector('[data-quick="reset"]').hidden=confirm||!timer?.day||(!done&&timer.startedAt!==null)
  el.querySelector('[data-quick="cancel"]').hidden=!confirm
  el.querySelector('[data-quick="discard"]').hidden=!confirm
  if(done){
   const minutes=creditMinutes(timer)
   credit.textContent=minutes?minutes+'分を記録':'加算せず終了'
  }
  for(const button of el.querySelectorAll('[data-quick="less"],[data-quick="more"]')){
   button.hidden=!!timer?.day
   button.disabled=button.dataset.quick==='less'?timer?.duration===0:timer?.duration>=57600
  }
 }
 function report(message,undoLog){
  const status=$('dialog[open] .session-message')
  if(status)status.textContent=message
  else notify(message)
  if(undoLog){
   const button=document.createElement('button')
   button.dataset.logUndo=''
   button.textContent='元に戻す'
   button.onclick=async()=>{
    if(busy)return
    busy=true
    try{
     const {total}=await undoStudy(undoLog)
     refreshTotals()
     report('元に戻しました　合計 '+fmt(total))
    }catch(error){report(error.message)}
    finally{busy=false;refreshTime()}
   }
   const box=status||$('#toast')
   box.append(button)
  }
 }
 function refreshTotals(){
  for(const el of document.querySelectorAll('#widgets .w-study .w-body,dialog[open] .w-study')){
   const focus=el.querySelector('[data-log]:focus')?.dataset.log
   el.innerHTML=chart(false)
   if(focus)el.querySelector('[data-log="'+focus+'"]')?.focus({preventScroll:true})
  }
  const chartBody=$('#widgets .w-week .w-body')
  if(chartBody)chartBody.innerHTML=chart(true)
 }
 async function quick(control){
  if(busy)return
  const {quick:action,log}=control.dataset
  const timer=control.closest('.w-timer')
  if(action==='reset'||action==='cancel'){
   if(action==='reset')timer.dataset.discard=JSON.stringify(shownTimer)
   else delete timer.dataset.discard
   syncTimer(shownTimer)
   timer.querySelector(action==='reset'?'[data-quick="cancel"]':'[data-quick="reset"]').focus({preventScroll:true})
   return
  }
  busy=true
  try{
   if(action==='credit'||log){
    const {day,minutes,total}=log?await logStudy(+log):await creditTimer(shownTimer)
    const date=day===today()?'今日':day.slice(5).replace('-','/')
    refreshTotals()
    report(date+' '+(minutes<0?'−':'+')+fmt(Math.abs(minutes))+'　合計 '+fmt(total),log&&minutes?{day,minutes,total}:null)
    if(action==='credit'){
     // Keep a rapid second tap from starting a new timer or changing its preset.
     const controls=timer.querySelector('.w-timer-controls')
     controls.inert=true
     setTimeout(()=>controls.inert=false,450)
    }
   }else if(action==='discard'){
    if(timer.dataset.discard!==JSON.stringify(shownTimer))return
    await resetTimer(shownTimer)
    report('タイマーをリセットしました')
   }else if(action==='toggle')await toggleTimer(shownTimer)
   else await adjustTimer(shownTimer,action==='more'?15:-15)
  }catch(error){report(error.message)}
  finally{busy=false;refreshTime()}
 }
 function undo(){
  if(!removed)return
  const {w,index}=removed
  clearTimeout(undoTimer)
  $('#w-undo')?.remove()
  removed=null
  if(repeatable(w.kind)||!widgets.some(x=>x.kind===w.kind)){
   widgets.splice(index,0,w)
   save(w.id,true)
  }
 }
 function remove(index){
  const [w]=widgets.splice(index,1)
  removed={w,index}
  save()
  clearTimeout(undoTimer)
  $('#w-undo')?.remove()
  $('#widgets').insertAdjacentHTML('afterend',`<div id="w-undo" role="status">ホームから外しました<button data-undo>元に戻す</button></div>`)
  undoTimer=setTimeout(()=>{$('#w-undo')?.remove();removed=null},7000)
 }
 function move(from,to){
  if(from===to||from<0||to<0||to>=widgets.length)return
  const [w]=widgets.splice(from,1)
  widgets.splice(to,0,w)
  save(w.id,true)
 }
 function action(cmd,val){
  if(cmd==='layout')toggleEdit()
  else if(cmd==='widgets')gallery()
  else if(cmd==='widget-add'&&Object.hasOwn(specs,val)){
   if(!repeatable(val)&&widgets.some(x=>x.kind===val))return
   const w=newItem(val)
   if(repeatable(val))configure(w,true)
   else place(w)
  }else return false
  return true
 }
 document.addEventListener('click',ev=>{
  const control=ev.target.closest('button[data-quick],button[data-log]')
  if(control&&!editing)return quick(control)
  if(!$('#widgets'))return
  if(ev.target.closest('[data-undo]'))return undo()
  const node=ev.target.closest('.home-widget')
  const b=ev.target.closest('button')
  if(editing&&ev.target.matches('main,#widgets')){
   if(selected||$('.app-chosen'))selectWidget(null)
   else toggleEdit(false)
   return
  }
  if(!b||(!node&&!b.closest('.widget-actions')))return
  if(b.hasAttribute('data-deselect'))return selectWidget(null)
  const id=node?.dataset.id||selected
  const index=widgets.findIndex(w=>w.id===id),w=widgets[index]
  if(!w)return
  if(!editing){
   if(b.hasAttribute('data-config'))configure(w)
   return
  }
  if(b.hasAttribute('data-select-widget'))return selectWidget(id===selected?null:id)
  if(b.dataset.move)return move(index,index+Number(b.dataset.move))
  if(b.hasAttribute('data-resize')){w.size=3-w.size;save(w.id,true)}
  if(b.hasAttribute('data-remove'))remove(index)
 })
 document.addEventListener('keydown',ev=>{
  if(!$('#widgets')||!editing||$('dialog').open)return
  if(ev.key==='Escape'){
   if(selected||$('.app-chosen'))selectWidget(null)
   else toggleEdit(false)
  }
 })
 function stopDrag(commit=false){
  clearTimeout(press)
  if(!drag)return
  const {node,target,frame}=drag
  cancelAnimationFrame(frame)
  node.removeEventListener('touchmove',keepDrag)
  drag=null
  node.style.transform=''
  node.classList.remove('dragging')
  target?.classList.remove('drop-spot')
  if(target&&commit)move(widgets.findIndex(w=>w.id===node.dataset.id),widgets.findIndex(w=>w.id===target.dataset.id))
 }
 let suppressRelease=false
 document.addEventListener('click',ev=>{
  if(suppressRelease&&ev.detail){
   suppressRelease=false
   ev.preventDefault()
   ev.stopImmediatePropagation()
  }
 },true)
 function keepDrag(ev){
  // Normal swipes scroll. Only a completed long press owns the gesture.
  if(drag?.main&&ev.cancelable)ev.preventDefault()
 }
 function beginDrag(start){
  const {node,pointer}=start
  node.setPointerCapture(pointer)
  drag={...start,main:$('main'),offset:$('main').scrollTop}
 }
 document.addEventListener('pointerdown',ev=>{
  if(!ev.isPrimary||ev.button!==0)return
  suppressRelease=false
  const node=ev.target.closest('.home-widget')||(!editing&&ev.target.matches('.launch-home main,#widgets')&&ev.target)
  if(!node||ev.target.closest('[data-quick],[data-log],[data-remove]'))return
  const start={node,x:ev.clientX,y:ev.clientY,pointer:ev.pointerId}
  if(editing&&ev.target.closest('[data-handle]')){
   ev.preventDefault()
   selectWidget(node.dataset.id)
   return beginDrag(start)
  }
  if(editing&&!ev.target.closest('[data-select-widget]'))return
  drag=start
  if(ev.pointerType==='touch')node.addEventListener('touchmove',keepDrag,{passive:false})
  press=setTimeout(()=>{
   if(!node.isConnected||$('dialog').open)return stopDrag()
   drag=null
   suppressRelease=true
   if(!editing)toggleEdit(true,node.dataset.id)
   else selectWidget(node.dataset.id)
   if(node.dataset.id)beginDrag(start)
   else node.removeEventListener('touchmove',keepDrag)
  },480)
 })
 // Keep the grabbed widget under the pointer while scrolling a long home.
 function paintDrag(){
  const {node,main,clientX,clientY,x,y,offset}=drag
  const bounds=main.getBoundingClientRect()
  const step=clientY>bounds.bottom-34?8:clientY<bounds.top+34?-8:0
  if(step)main.scrollTop+=step
  node.style.transform=`translate(${clientX-x}px,${clientY-y+main.scrollTop-offset}px) scale(.97)`
  drag.target?.classList.remove('drop-spot')
  const at=Math.max(bounds.top+4,Math.min(bounds.bottom-4,clientY))
  drag.target=document.elementFromPoint(clientX,at)?.closest('.home-widget:not(.dragging)')
  drag.target?.classList.add('drop-spot')
  if(step)drag.frame=requestAnimationFrame(paintDrag)
 }
 document.addEventListener('pointermove',ev=>{
  if(!drag||drag.pointer!==ev.pointerId)return
  const dx=ev.clientX-drag.x,dy=ev.clientY-drag.y
  if(!drag.main){if(Math.abs(dx)+Math.abs(dy)>9)stopDrag();return}
  if(!drag.moving){
   if(Math.abs(dx)+Math.abs(dy)<6)return
   drag.moving=true
   drag.node.classList.add('dragging')
  }
  cancelAnimationFrame(drag.frame)
  drag.clientX=ev.clientX;drag.clientY=ev.clientY
  paintDrag()
 })
 document.addEventListener('pointerup',ev=>{if(drag?.pointer===ev.pointerId)stopDrag(true)})
 document.addEventListener('pointercancel',ev=>{if(drag?.pointer===ev.pointerId)stopDrag()})
 window.addEventListener('blur',()=>stopDrag())
 document.addEventListener('contextmenu',ev=>{if(ev.target.closest('.home-widget'))ev.preventDefault()})
 window.addEventListener('storage',ev=>{
  if(ev.key===KEY&&$('dialog[open] .quick-session'))refreshTotals()
  if(!$('#widgets'))return
  if(ev.key===key){widgets=load();removed=null;$('#w-undo')?.remove()}
  if(ev.key===key||ev.key===KEY)render()
 })
 function tick(){
  if(document.hidden)return
  const now=new Date()
  if(displayDate!==iso(now)||displayDay!==today()){
   displayDay=today();displayDate=iso(now)
   render()
  }
  const time=$('#hub-time')
  if(time&&time.textContent!==timeFormat.format(now))time.textContent=timeFormat.format(now)
 }
 return {
  mount(){
   editing=false;selected=null
   widgets=load()
   displayDate=iso(new Date());displayDay=today()
   return `<div class="widget-grid" id="widgets">${markup()}</div>`
  },
  leave(){stopDrag();clearTimeout(undoTimer);removed=null;editing=false;selected=null;document.body.classList.remove('arranging')},
  unselect:()=>selectWidget(null),action,syncTimer,tick,render,openSession
 }
}
