import {appGestures,relocate} from './app-move.js'
import {createWidgets} from './widgets.js'
import {KEY,today,fmt,clock,bounded,elapsedMs,signalEnd} from './study-clock.js'
import catalog from '../catalog.js'
import {icon as I} from './icons.js'
const $=s=>document.querySelector(s)
const e=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;")
const storage='myhome.launcher.v1'
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))||fallback}catch{return fallback}}
const prefs=()=>read(storage,{pins:[],links:[],recent:{}})
const validURL=value=>{try{const u=new URL(value);return !u.username&&!u.password&&['https:','http:'].includes(u.protocol)}catch{return false}}
const typing=s=>String(s).normalize('NFKC').toLowerCase().trim()
const palette=['ブルー','オレンジ','ピンク','グリーン','パープル','スカイ']
const amount=(n,unit)=>n.toLocaleString('ja-JP')+unit
const href=c=>c.type==='course'?'#'+c.id+'/home':c.type==='utility'?'#/'+c.id:c.href
const launch=(c,body,cls='')=>`<a class="${cls}" href="${e(href(c))}" data-open="${c.id}" ${external(c)?'rel="noopener noreferrer"':''}>${body}</a>`
const button=(action,body,cls='icon',label='',attr='')=>`<button type="button" data-hub="${e(action)}" class="${cls}" ${label?'aria-label="'+e(label)+'" title="'+e(label)+'"':''} ${attr}>${body}</button>`
const tile=c=>`<span class="badge color${Number(c.color)||0}">${I(c.icon||'tiles',30)}</span>`
const breadcrumb=(s,icon)=>`<div class="hub-title"><h1>${I(icon,26)}${s}</h1></div>`
const area=c=>[c.subject,c.category].filter(Boolean).join(' · ')
const category=c=>c.type==='course'?'教材':c.type==='utility'?'学習ツール':'アプリ'
const sum=(xs,fn)=>xs.reduce((acc,x)=>acc+fn(x),0)
const keyFor=c=>'myhome.v1.'+c.id
const summaries=new Map()
let state,all,libraryItems,screen,query='',group='',edit=false,updateTimer,feedback,showPopup,showWarning
const homeLink='<a href="#/" aria-label="MyHome ホーム" class="brand"><img src="shared/home.svg" width="34" height="34" alt="">MyHome</a>'

const tracker=catalog.find(c=>c.id==='study-time')
const external=c=>c.type==='app'&&/^https?:/i.test(c.href)
let clockTick
function timeLink(lesson=false){
 if(!tracker)return ''
 if(lesson)return `<button class="study-live" data-hub="session" aria-label="勉強タイマーを開く">${I('stopwatch',20)}<span></span></button>`
 return `<a class="study-live" data-open="study-time" href="${tracker.href}#timer" hidden>${I('stopwatch',17)}<span></span></a>`
}
function updateTime(){
 clearTimeout(clockTick)
 if(document.hidden||!tracker)return
 const ledger=read(KEY,null)
 const recorded=$('#study-today')
 if(recorded)recorded.textContent=fmt(bounded(ledger?.days?.[today()]))
 tickStatus(ledger?.timer)
}
function tickStatus(timer){
 widgets.syncTimer(timer)
 const badge=$('.study-live')
 if(!badge)return
 const lesson=badge.matches('button')
 badge.hidden=!timer?.day&&!lesson
 if(!timer?.day){
  badge.classList.remove('done')
  badge.querySelector('span').textContent=''
  badge.setAttribute('aria-label','勉強タイマーを開く')
  return
 }
 const ms=elapsedMs(timer),seconds=Math.floor(ms/1000)
 const done=timer.duration>0&&ms>=timer.duration*1000
 const paused=timer.startedAt===null
 const label=done?'終了':paused?'一時停止':timer.duration?'残り':'経過'
 const value=done?'タイマー終了':clock(Math.abs(timer.duration-seconds))
 badge.classList.toggle('done',done)
 badge.querySelector('span').textContent=(paused?'Ⅱ ':'')+value
 badge.setAttribute('aria-label',done?'タイマー終了、記録へ':label+' '+value+'、タイマーへ')
 if(done)signalEnd(String(timer.startedAt+timer.duration*1000-timer.elapsed))
 else if(!paused)clockTick=setTimeout(()=>tickStatus(timer),1000-ms%1000)
}
// Keep the active session in memory. Only read storage again on a navigation,
// a change in a different tab, or when a suspended document becomes visible.
window.addEventListener('storage',e=>{if(e.key===KEY||!e.key)updateTime()})
window.addEventListener('pageshow',event=>{
 if(event.persisted&&screen==='home'){refresh();repaint();widgets.render()}
 updateTime()
})
document.addEventListener('visibilitychange',updateTime)
function timeRecord(){
 if(!tracker)return ''
 return `<div class="box list"><a class="log" data-open="study-time" href="${tracker.href}#record">${tile(tracker)}<span><small>勉強タイマー</small>今日の学習時間</span><b id="study-today"></b>${I('right',17)}</a></div>`
}

export function remember(id){
 const p=prefs()
 if(id===Object.keys(p.recent).sort((a,b)=>p.recent[b]-p.recent[a])[0]&&Date.now()-p.recent[id]<1000)return
 p.recent[id]=Date.now()
 try{localStorage.setItem(storage,JSON.stringify(p))}catch{}
}
function refresh(){
 state=prefs()
 // Keep the library still when an app is pinned or moved from a search result.
 libraryItems=[...catalog,...state.links.filter(x=>validURL(x.href))]
 const order=new Map((state.order||[]).map((id,i)=>[id,i]))
 const pinned=new Map(state.pins.map((id,i)=>[id,i]))
 const rank=id=>pinned.get(id)??(state.pins.length+(order.get(id)??order.size))
 all=libraryItems.slice().sort((a,b)=>rank(a.id)-rank(b.id))
}
function persist(){
 try{localStorage.setItem(storage,JSON.stringify(state));return true}
 catch{showWarning('この端末にアプリの設定を保存できませんでした。');return false}
}
export function saveSummary(c,db){
 const view={active:db.draft?{mode:db.draft.mode,index:db.draft.i+1,total:db.draft.items.length}:null,
   count:Object.values(db.skills).filter(s=>s.rank>=3).length,
   stars:db.stars.length,miss:Object.keys(db.miss).length,
   due:Object.values(db.skills).map(s=>s.review),at:db.log[0]?.at||0,
   answered:sum(db.log,x=>x.n),ok:sum(db.log,x=>x.ok),last:db.last}
 summaries.set(c.id,view)
 try{localStorage.setItem('myhome.summary.'+c.id,JSON.stringify(view))}catch{}
 return view
}
function summary(c){
 return summaries.get(c.id)||read('myhome.summary.'+c.id,null)||saveSummary(c,read(keyFor(c),{log:[],skills:{},stars:[],miss:{}}))
}
export function leaveHub(){
 cancelAppMove()
 clearInterval(updateTimer)
 widgets.leave()
 $('#launcher-dock').replaceChildren()
 document.body.classList.remove('hub','launch-home')
 screen=null
}
export function courseHeader(c,route){
 queueMicrotask(updateTime)
 return `<div class="wrap course-bar">${homeLink}<span class="divider"></span>
 ${button('switch',`<span>${e(c.title)}</span>${I('down',16)}`,'switcher','アプリを切り替える')}
 <nav aria-label="教材"><a href="#${c.id}/home" class="${route==='home'?'active':''}">${I('book',17)}教材トップ</a><a href="#${c.id}/history" class="${route==='history'?'active':''}">${I('chart',17)}学習記録</a><a href="#/apps">${I('tiles',17)}アプリ一覧</a></nav>
 <div class="tools">${timeLink(true)}<a href="#${c.id}/search" aria-label="教材を検索" class="icon">${I('search')}</a><a href="#${c.id}/stars" aria-label="この教材のしおり" class="icon">${I('save')}</a></div></div>`
}
function header(){
 if(screen==='home')return `<div class="wrap">${homeLink}<div class="tools">${timeLink()}
  ${button('layout',I('edit',16)+'編集','icon circle edit-home','ホームを編集','aria-pressed="false"')}
  ${button('widgets',I('plus',23),'icon circle','ウィジェットを追加')}</div></div>`
 return `<div class="wrap">${homeLink}<div class="tools">${timeLink()}${screen==='home'?'<a href="#/apps" class="nav-apps">'+I('tiles',18)+'アプリ一覧</a>':'<a href="#/" class="nav-apps">'+I('home',18)+'ホーム</a>'}${screen==='apps'?'':button('add',I('plus',21),'icon circle','アプリを追加')}</div></div>`
}
function match(term,items=all){
 const words=typing(term).split(/\s+/)
 return items.filter(c=>words.every(w=>typing([c.title,c.subject,c.category,category(c),...(c.topics||[])].join(' ')).includes(w)))
}
function rowLink(c){
 return launch(c,`${tile(c)}<span><b>${e(c.title)}</b><small>${e(area(c))}</small></span>${I(external(c)?'external':'right',17)}`,'match-row')
}
function matches(term){
 const items=match(term)
 return items.slice(0,8).map(rowLink).join('')+(items.length>8?`<a class="text more-results" href="#/apps/${e(encodeURIComponent(term))}">全${items.length}件を見る ${I('arrow',16)}</a>`:'')||'<p class="muted">該当するアプリがありません</p>'
}
function finder(id,placeholder,value=''){
 return `<label class="finder">${I('search',21)}<input id="${id}" type="search" autocomplete="off" placeholder="${placeholder}" aria-label="${placeholder}" value="${e(value)}"><kbd>/</kbd></label>`
}
function switchApps(){
 refresh()
 showPopup('アプリを切り替える',`${finder('switch-query','アプリを検索')}<div class="suggest" id="switch-list">${matches('')}</div><a href="#/apps" class="text">アプリ一覧へ${I('arrow',18)}</a>`)
 $('#switch-query').focus()
}
function appLayout(){
 const catalogById=new Map(all.map(c=>[c.id,c]))
 const ids=new Set(Array.isArray(state.home)?state.home:[])
 return {home:[...ids].map(id=>catalogById.get(id)).filter(Boolean),dock:all.filter(c=>!ids.has(c.id))}
}
function appIcon(c){
 const pinned=state.pins.includes(c.id)
 const short=({adjectives:'形容詞', 'study-time':'タイマー', review:'復習',history:'学習記録'})[c.id]||c.title
 const inner=tile(c)+`<span class="app-name">${e(short)}</span>`
 const attr=`data-app="${c.id}" draggable="false"`
 if(edit)return button('choose:'+c.id,inner+(pinned?'<span class="pin-flag">'+I('pin',14,true)+'</span>':''),'launcher-icon'+(pinned?' pinned':''),c.title+'を移動',attr)
 return `<a class="launcher-icon" ${attr} href="${e(href(c))}" title="${e(c.title)}" aria-label="${e(c.title)}" data-open="${c.id}" ${external(c)?'rel="noopener noreferrer"':''}>${inner}</a>`
}
function quickApps(items){
 const pages=Math.ceil(items.length/5)
 if(!pages)return '<div class="empty-dock">'+I('tiles',20)+'アプリをここにドラッグ</div>'
 const rows=Array.from({length:pages},(_,i)=>`<div class="launch-grid">${items.slice(5*i,5*i+5).map(appIcon).join('')}</div>`).join('')
 return `<div class="app-rail">${rows}</div>${pages>1?`<div class="page-dots">${Array.from({length:pages},(_,i)=>button('page:'+i,'','page-dot',(i+1)+'ページ目',`aria-current="${!i}"`)).join('')}</div>`:''}`
}
function drawApps(layout=appLayout(),page=pageIndex()){
 if(!$('#home-apps'))return
 $('#home-apps').innerHTML=layout.home.map(appIcon).join('')
 $('#quick-apps').innerHTML=quickApps(layout.dock)
 const rail=$('.app-rail')
 if(rail&&page)rail.scrollLeft=rail.clientWidth*page
}
function placeApp(id,area,index){
 const before=appLayout()
 if(!before.home.concat(before.dock).some(c=>c.id===id))return false
 const next=relocate(before,id,area,index)
 const pins=new Set(state.pins)
 // Other pins stay intact. Crossing the divider changes only the moved app.
 if(area==='home')pins.delete(id)
 else{
  const at=next.dock.findIndex(c=>c.id===id)
  if(pins.has(next.dock[at+1]?.id))pins.add(id)
  else if(at>0&&!pins.has(next.dock[at-1].id))pins.delete(id)
 }
 state.home=next.home.map(c=>c.id)
 state.order=next.dock.map(c=>c.id)
 state.pins=state.order.filter(key=>pins.has(key))
 const ok=persist()
 refresh()
 drawApps(appLayout(),ok&&area==='dock'?Math.floor(index/5):pageIndex())
 if(!ok)return false
 if(area==='home')appNode(id)?.scrollIntoView({block:'nearest',behavior:'instant'})
 return true
}
function appNode(id){
 return Array.from(document.querySelectorAll('.launcher-icon')).find(el=>el.dataset.app===id)
}
function chooseApp(id){
 const app=appNode(id)
 const clear=app?.classList.contains('app-chosen')
 widgets.unselect()
 if(!app||clear)return
 const area=app.closest('#home-apps')?'home':'dock'
 const items=appLayout()[area],i=items.findIndex(item=>item.id===id)
 if(i<0)return
 app.classList.add('app-chosen')
 const tools=$('.widget-actions')
 $('.edit-actions').hidden=true
 tools.hidden=false
 tools.dataset.app=id
 tools.setAttribute('aria-label','アプリを移動')
 const onHome=area==='home',pin=state.pins.includes(id)
 tools.innerHTML=`<b>${e(items[i].title)}</b>
  ${button('shift:-1',I('left',18),'','前に移動',i===0?'disabled':'')}
  ${button('shift:1',I('right',18),'','後ろに移動',i===items.length-1?'disabled':'')}
  ${button('transfer',I(onHome?'down':'home',17)+(onHome?'下へ':'ホーム'),'transfer',onHome?'下の列に戻す':'ホームに移動')}
  ${button('pin:'+id,I('pin',18,pin),'',pin?'固定を解除':'下の列の先頭に固定')}
  ${button('choose:'+id,I('x',18),'','選択を解除')}`
}
function moveChosen(direction){
 const id=$('.widget-actions')?.dataset.app
 if(!id)return
 const layout=appLayout(),area=layout.home.some(c=>c.id===id)?'home':'dock'
 const dest=direction?area:area==='home'?'dock':'home'
 const index=direction?layout[area].findIndex(c=>c.id===id)+direction:layout[dest].length
 if(placeApp(id,dest,index)){
  chooseApp(id)
  const next=$('.widget-actions [data-hub="shift:'+direction+'"]:enabled')||$('.widget-actions .transfer')
  next?.focus({preventScroll:true})
 }
}
function pageIndex(){
 const rail=$('.app-rail')
 return rail?.clientWidth?Math.round(rail.scrollLeft/rail.clientWidth):0
}
function selectPage(page){
 const rail=$('.app-rail')
 rail?.scrollTo({left:rail.clientWidth*page,behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'})
}
document.addEventListener('scroll',ev=>{
 const rail=ev.target
 if(!rail.matches?.('.app-rail'))return
 const page=Math.round(rail.scrollLeft/rail.clientWidth)
 document.querySelectorAll('.page-dot').forEach((el,i)=>el.setAttribute('aria-current',String(i===page)))
},true)
function dock(){
 const bar=edit?
  `<div class="edit-actions"><span></span>${button('order','アプリの並べ替え','soft')}</div>
   <div class="widget-actions" role="group" aria-label="選択したウィジェットを編集" hidden></div>`:
  `<div class="app-find"><div class="lookup">${finder('quick-query','アプリ・教材を検索')}<div id="quick-list" class="suggest" hidden></div></div>
  <a class="drawer-button" aria-label="アプリ一覧" href="#/apps">${I('drawer',17)}一覧</a></div>`
 return bar+`<section id="quick-apps" aria-label="マイアプリ">${quickApps(appLayout().dock)}</section>`
}
function orderApps(focus,direction){
 const items=appLayout().dock
 const list=items.map((c,i)=>`<div class="order-item">${tile(c)}<b>${e(c.title)}${state.pins.includes(c.id)?I('pin',14,true):''}</b>
  ${button('move-up:'+i,I('up',19),'icon',c.title+'を上に移動',i===0?'disabled':'')}
  ${button('move-down:'+i,I('up',19),'icon reverse',c.title+'を下に移動',i===items.length-1?'disabled':'')}</div>`).join('')
 if(!$('dialog[open] #app-order'))showPopup('アプリの並べ替え','<p class="muted">'+(items.length?'下の列は5個ずつ横に並びます。':'下の列は空です。ホームのアイコンを下へドラッグすると戻せます。')+'</p><div id="app-order"></div><button class="soft order-done" data-do="close">完了</button>')
 $('#app-order').innerHTML=list
 const row=$('#app-order').children[focus]
 if(row){
  row.scrollIntoView({block:'nearest'})
  const el=row.querySelector('[data-hub^="'+direction+'"]:enabled')||row.querySelector('button:enabled')
  el?.focus({preventScroll:true})
  row.classList.add('moved')
 }
}
function rankedCourses(){
 const courses=all.filter(c=>c.type==='course').sort((a,b)=>{
  const score=c=>(summary(c).active?1e14:0)+(state.recent[c.id]||summary(c).at)
  return score(b)-score(a)
 })
 return courses
}
const widgets=createWidgets({
 e,tracker,summary,courses:rankedCourses,refreshTime:updateTime,
 warn:msg=>showWarning(msg),notify:msg=>feedback(msg),popup:(...args)=>showPopup(...args),
 onEdit:active=>{
  const page=pageIndex()
  cancelAppMove()
  edit=active;refresh();$('#launcher-dock').innerHTML=dock()
  $('#home-apps').innerHTML=appLayout().home.map(appIcon).join('')
  const rail=$('.app-rail')
  if(rail&&page)rail.scrollLeft=rail.clientWidth*page
 }
})
function home(){
 $('#launcher-dock').innerHTML=dock()
 return `<h1 class="sr">MyHome</h1>${widgets.mount()}<section id="home-apps" aria-label="ホームのアプリ">${appLayout().home.map(appIcon).join('')}</section>`
}
function grid(){
 const list=match(query,libraryItems).filter(c=>!group||c.subject===group||group==='@course'&&c.type==='course')
 if(!list.length)return `<div class="box center"><p>該当するアプリがありません。</p>${button('clear','条件をクリア','soft')}</div>`
 const home=new Set(state.home)
 return `<div class="library-grid">${list.map(c=>{
  const pinned=state.pins.includes(c.id),onHome=home.has(c.id)
  return `<article class="lib-card">${launch(c,`${tile(c)}<span><small>${e(area(c))}</small><b>${e(c.title)}${external(c)?' '+I('external',14):''}</b></span>`,'lib-link')}
  <div class="lib-controls">${state.links.some(x=>x.id===c.id)?button('modify:'+c.id,I('edit',16),'icon',c.title+'を編集'):''}
  ${button('place:'+c.id,I('home',18,onHome),'icon'+(onHome?' active':''),c.title+(onHome?'を下の列に戻す':'をホームに移動'),`aria-pressed="${onHome}"`)}
  ${button('pin:'+c.id,I('pin',18,pinned),'icon'+(pinned?' active':''),c.title+(pinned?'の固定を解除':'を下の列の先頭に固定'),`aria-pressed="${pinned}"`)}</div></article>`
 }).join('')}</div>`
}
function groups(){
 const values=[['','すべて'],['@course','教材'],...[...new Set(all.map(c=>c.subject).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ja')).map(s=>[s,s])]
 return values.map(([key,label])=>button('group:'+key,e(label),'chip','','aria-pressed="'+(key===group)+'"')).join('')
}
function library(){
 return `<div class="row area-head"><h1>アプリ一覧</h1>${button('add',I('plus',18)+'追加','primary')}</div>${finder('app-query','アプリ・教科・単元を検索',query)}
 <div id="groups" class="options">${groups()}</div><section id="app-list">${grid()}</section>`
}
function overview(){
 const info={stars:['しおり','save','しおりを付けた教材がここに並びます。'],history:['学習記録','chart','演習を終えるとここに結果が残ります。'],review:['復習リスト','review','今すぐ復習する項目はありません。']}[screen]
 const courses=all.filter(c=>c.type==='course')
 const rows=courses.map(c=>{
  const s=summary(c),n=s.due.filter(v=>v<=Date.now()).length
  const label=screen==='stars'?s.stars&&s.stars+'件':screen==='review'?n&&n+'項目':s.answered&&amount(s.answered,'問')+' ・ 正答率 '+Math.round(s.ok/s.answered*100)+'%'
  return {c,label,at:s.at}
 }).filter(x=>x.label).sort((a,b)=>b.at-a.at)
 return `<div class="narrow">${breadcrumb(info[0],info[1])}
 ${screen==='history'?timeRecord():''}
 ${screen==='history'?`<div class="box summary">${[['解答',sum(courses,c=>summary(c).answered)+'問'],['習得',sum(courses,c=>summary(c).count)+'項目'],['学習した教材',rows.length+'件']].map(([t,n])=>`<div><small>${t}</small><b>${n}</b></div>`).join('')}</div>`:''}
 <div class="box list">${rows.map(({c,label})=>`<a class="log" href="#${c.id}/${screen}">${tile(c)}<span><small>${e(area(c))}</small>${e(c.title)}</span><b>${label}</b>${I('right',17)}</a>`).join('')||`<p>${info[2]}</p>`}</div>
 ${screen==='history'?'<h2 class="section">教材別の記録・データ移行</h2><div class="box list">'+courses.map(c=>`<a class="log" href="#${c.id}/history">${e(c.title)}${I('right',18)}</a>`).join('')+'</div>':''}
 <a href="#/apps?type=course" class="text">教材一覧へ ${I('right',16)}</a></div>`
}
function editLink(id){
 refresh()
 const item=state.links.find(x=>x.id===id)
 showPopup(item?'ショートカットを編集':'アプリを追加',`<form id="link-editor" data-id="${item?.id||''}">
 <p class="muted">Webアプリのリンクをこのブラウザのホームに登録します。</p>
 <label>アプリ名<input name="title" required maxlength="50" placeholder="アプリ名" value="${e(item?.title)}"></label>
 <label>URL<input name="href" type="url" inputmode="url" required placeholder="https://" value="${e(item?.href)}"></label>
 <label>分類<input name="subject" maxlength="24" placeholder="例：数学、制作、ツール" value="${e(item?.subject)}"></label>
 <div class="colors">${palette.map((name,i)=>`<label class="color${i}"><input type="radio" name="color" value="${i}" aria-label="${name}" ${i===(item?.color??4)?'checked':''}><span>${I('check',17)}</span></label>`).join('')}</div>
 <div class="row">${item?button('remove:'+id,'削除','text fail'):'<span></span>'}<button type="submit" class="primary">${item?'保存':'ホームに追加'}</button></div></form>`)
 $('#link-editor input').focus()
}
function repaint(){
 if(screen==='home')drawApps(appLayout(),0)
 if(screen==='apps'){
  if(group&&group!=='@course'&&!all.some(x=>x.subject===group))group=''
  $('#groups').innerHTML=groups();$('#app-list').innerHTML=grid()
 }
}
function resetSearch(){
 group='';query=''
 if($('#app-query'))$('#app-query').value=''
}
// Drag the sheet's title, leaving its scrollable choices and form fields alone.
function enableHomeSheets(dialog){
 let pull
 const release=ev=>{
  if(!pull||pull.pointer!==ev.pointerId)return
  const dismiss=ev.type==='pointerup'&&pull.offset>Math.min(94,dialog.offsetHeight*.25)
  pull=null
  dialog.classList.remove('pulling')
  dialog.style.removeProperty('--pull')
  if(dismiss)dialog.close()
 }
 dialog.addEventListener('pointerdown',ev=>{
  if(screen!=='home'||!ev.isPrimary||ev.button!==0||ev.target.closest('button')||
     !ev.target.closest('dialog>.row:first-child'))return
  ev.preventDefault()
  dialog.setPointerCapture(ev.pointerId)
  pull={pointer:ev.pointerId,y:ev.clientY,offset:0}
  dialog.classList.add('pulling')
 })
 dialog.addEventListener('pointermove',ev=>{
  if(pull?.pointer!==ev.pointerId)return
  pull.offset=Math.max(0,ev.clientY-pull.y)
  dialog.style.setProperty('--pull',pull.offset+'px')
 })
 for(const name of ['pointerup','pointercancel','lostpointercapture'])dialog.addEventListener(name,release)
 dialog.addEventListener('click',ev=>{
  if(screen!=='home'||ev.target!==dialog||dialog.querySelector('form'))return
  const r=dialog.getBoundingClientRect()
  if(ev.clientY<r.top||ev.clientY>r.bottom||ev.clientX<r.left||ev.clientX>r.right)dialog.close()
 })
}
const cancelAppMove=appGestures({
 layout:appLayout,draw:drawApps,commit:placeApp,find:appNode,pageIndex,
 select:id=>{if(!edit)widgets.action('layout');chooseApp(id)},
 onDrop:id=>{if(edit)chooseApp(id)}
})
document.addEventListener('submit',ev=>{
 if(ev.target.id!=='link-editor')return
 ev.preventDefault()
 const form=ev.target,values=new FormData(form),id=form.dataset.id
 const href=values.get('href').trim(),title=values.get('title').trim()
 for(const [field,ok,msg] of [['title',!!title,'名前を入力してください'],['href',validURL(href),'https:// か http:// のリンクを入力してください']]){
  if(ok)continue
  const input=form.elements[field];input.setCustomValidity(msg);input.reportValidity()
  input.oninput=()=>input.setCustomValidity('');return
 }
 const entry={id:id||'link-'+crypto.randomUUID(),title,href,subject:values.get('subject').trim()||'その他',color:Number(values.get('color')),icon:'link',type:'app'}
 state.links=state.links.filter(c=>c.id!==id).concat(entry)
 if(!id)state.pins.unshift(entry.id)
 if(!persist())return
 $('dialog').close()
 resetSearch();refresh();repaint();feedback(id?'保存しました':'ホームに追加しました')
})
document.addEventListener('click',ev=>{
 if(screen==='home'&&ev.target.closest('.brand'))$('main').scrollTop=0
 if(!ev.target.closest('.lookup')&&$('#quick-list'))$('#quick-list').hidden=true
 const a=ev.target.closest('[data-open]')
 if(a){
  remember(a.dataset.open)
  if($('dialog').open)$('dialog').close()
 }
 const b=ev.target.closest('[data-hub]')
 if(!b)return
 const [action,...tail]=b.dataset.hub.split(':'),val=tail.join(':')
 if(action==='session')return widgets.openSession()
 if(screen==='home'&&widgets.action(action,val))return
 if(action==='page')return selectPage(+val)
 if(action==='order')return orderApps()
 if(action==='choose')return chooseApp(val)
 if(action==='place'){
  const layout=appLayout(),dest=layout.home.some(c=>c.id===val)?'dock':'home'
  if(!placeApp(val,dest,layout[dest].length))return
  feedback(dest==='home'?'ホームに移動しました':'下の列に戻しました')
 }
 if(action==='transfer')return moveChosen(0)
 if(action==='shift')return moveChosen(+val)
 if(action==='move-up'||action==='move-down'){
  const items=appLayout().dock,i=+val,to=i+(action==='move-up'?-1:1)
  if(items[i]&&items[to]&&placeApp(items[i].id,'dock',to))orderApps(to,action)
  return
 }
 if(action==='switch')return switchApps()
 if(action==='add'||action==='modify')return editLink(val)
 if(action==='remove')return showPopup('ショートカットを削除しますか？',`<p>このブラウザのホームと一覧からリンクを外します。リンク先のアプリには影響しません。</p><div class="row">${button('modify:'+val,'戻る','soft')}${button('delete:'+val,'削除する','primary')}</div>`)
 if(action==='delete'){
  state.links=state.links.filter(x=>x.id!==val)
  state.pins=state.pins.filter(id=>id!==val)
  if(state.order)state.order=state.order.filter(id=>id!==val)
  if(state.home)state.home=state.home.filter(id=>id!==val)
  delete state.recent[val]
  if(!persist())return
  $('dialog').close()
 }
 if(action==='group')group=val
 if(action==='clear')resetSearch()
 if(action==='pin'){
  if(edit)widgets.unselect()
  if(state.home)state.home=state.home.filter(id=>id!==val)
  const pinned=state.pins.includes(val)
  state.pins=pinned?state.pins.filter(id=>id!==val):[val,...state.pins]
  if(!persist())return
  feedback(pinned?'固定を解除しました':'先頭に固定しました')
 }
 refresh();repaint()
 if(ev.detail===0)Array.from(document.querySelectorAll('[data-hub]')).find(x=>x.dataset.hub===b.dataset.hub)?.focus()
})
document.addEventListener('input',({target:t})=>{
 if(t.id==='app-query'){query=t.value;$('#app-list').innerHTML=grid()}
 if(t.id==='quick-query'){
  const list=$('#quick-list');list.hidden=!t.value.trim();list.innerHTML=matches(t.value)
 }
 if(t.id==='switch-query')$('#switch-list').innerHTML=matches(t.value)
})
document.addEventListener('keydown',ev=>{
 if(ev.isComposing)return
 if(ev.key==='Escape'&&$('#quick-list'))$('#quick-list').hidden=true
 if(ev.key==='/'&&!$('dialog').open&&screen&&!ev.target.matches('textarea,input')){
  ev.preventDefault();$('#quick-query,#app-query')?.focus()
 }
 if(!ev.target.closest('.finder'))return
 const choice=ev.target.closest('.finder').nextElementSibling?.querySelector('a')||$('#app-list a')
 if(ev.key==='Enter'||ev.key==='ArrowDown'){
  if(!choice||choice.closest('[hidden]'))return
  ev.preventDefault()
  ev.key==='Enter'?choice.click():choice.focus()
 }
})
document.addEventListener('focusin',ev=>{
 if($('#quick-list')&&!ev.target.closest('.lookup'))$('#quick-list').hidden=true
 else if(ev.target.id==='quick-query'&&ev.target.value.trim())$('#quick-list').hidden=false
})
window.addEventListener('storage',ev=>{
 if(ev.key?.startsWith('myhome.summary.'))summaries.delete(ev.key.slice('myhome.summary.'.length))
 if(screen&&ev.key===storage){
  cancelAppMove()
  if(edit)widgets.unselect()
  refresh();repaint()
  if($('dialog[open] #app-order'))orderApps()
 }
 if(screen==='home'&&ev.key?.startsWith('myhome.summary.'))widgets.render()
})
export function initHub(popup,notify,warn){
 showPopup=popup;feedback=notify;showWarning=warn
 enableHomeSheets($('dialog'))
}
export function showHub(path){
 leaveHub()
 const [section,term]=path.split('?')[0].split('/')
 screen=['apps','review','history','stars'].includes(section)?section:'home'
 edit=false
 try{query=term?decodeURIComponent(term):''}catch{query=''}
 group=path.includes('?type=course')?'@course':''
 document.body.classList.add('hub')
 refresh()
 if(screen==='home'){
  document.body.classList.add('launch-home')
  updateTimer=setInterval(widgets.tick,1000)
 }
 $('header').innerHTML=header()
 $('main').innerHTML=screen==='home'?home():screen==='apps'?library():overview()
 updateTime()
 document.title=screen==='home'?'MyHome':$('h1').textContent+' · MyHome'
 scrollTo(0,0);$('main').scrollTop=0;$('main').focus({preventScroll:true})
}
