import {KEY,today,fmt,clock,bounded,elapsedMs,signalEnd} from './study-clock.js'
import catalog from '../catalog.js'
import {icon as I} from './icons.js'
const $=s=>document.querySelector(s)
const e=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;")
const storage='myhome.launcher.v1'
const dayFormat=new Intl.DateTimeFormat('ja-JP',{month:'long',day:'numeric',weekday:'long'})
const clockFormat=new Intl.DateTimeFormat('ja-JP',{hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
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
let state,all,screen,query='',group='',edit=false,updateTimer,feedback,showPopup,showWarning
const homeLink='<a href="#/" class="brand"><img src="shared/home.svg" width="34" height="34" alt="">MyHome</a>'

const tracker=catalog.find(c=>c.id==='study-time')
const external=c=>c.type==='app'&&/^https?:/i.test(c.href)
let clockTick
function timeLink(){
 if(!tracker)return ''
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
 const badge=$('.study-live')
 if(!badge)return
 badge.hidden=!timer?.day
 if(badge.hidden)return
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
window.addEventListener('pageshow',updateTime)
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
 all=[...catalog,...state.links.filter(x=>validURL(x.href))]
 const sortScore=c=>state.pins.includes(c.id)?1e14-state.pins.indexOf(c.id):state.recent[c.id]||0
 all.sort((a,b)=>sortScore(b)-sortScore(a))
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
 clearInterval(updateTimer)
 document.body.classList.remove('hub','launch-home')
 screen=null
}
export function courseHeader(c,route){
 queueMicrotask(updateTime)
 return `<div class="wrap course-bar">${homeLink}<span class="divider"></span>
 ${button('switch',`<span>${e(c.title)}</span>${I('down',16)}`,'switcher','アプリを切り替える')}
 <nav aria-label="教材"><a href="#${c.id}/home" class="${route==='home'?'active':''}">${I('book',17)}教材トップ</a><a href="#${c.id}/history" class="${route==='history'?'active':''}">${I('chart',17)}学習記録</a><a href="#/apps">${I('tiles',17)}アプリ一覧</a></nav>
 <div class="tools">${timeLink()}<a href="#${c.id}/search" aria-label="教材を検索" class="icon">${I('search')}</a><a href="#${c.id}/stars" aria-label="この教材のしおり" class="icon">${I('save')}</a></div></div>`
}
function header(){
 return `<div class="wrap">${homeLink}<div class="tools">${timeLink()}${screen==='home'?'<a href="#/apps" class="nav-apps">'+I('tiles',18)+'アプリ一覧</a>':'<a href="#/" class="nav-apps">'+I('home',18)+'ホーム</a>'}${screen==='apps'?'':button('add',I('plus',21),'icon circle','アプリを追加')}</div></div>`
}
function match(term){
 const words=typing(term).split(/\s+/)
 return all.filter(c=>words.every(w=>typing([c.title,c.subject,c.category,category(c),...(c.topics||[])].join(' ')).includes(w)))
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
function appIcon(c){
 const pinned=state.pins.includes(c.id)
 const inner=`${tile(c)}<span class="app-name">${e(c.title)}</span>`
 return edit?button('pin:'+c.id,inner+'<span class="pin-flag">'+I('pin',16,pinned)+'</span>','launcher-icon'+(pinned?' pinned':''),c.title+'の固定を切り替え',`aria-pressed="${pinned}"`):launch(c,inner+(pinned?'<span class="pin-flag">'+I('pin',12,true)+'</span>':''),'launcher-icon')
}
function quickApps(){
 const limit=Math.max(8,state.pins.length)
 return `<div class="row area-head"><h2>マイアプリ</h2><div class="actions">
 ${button('edit',edit?I('check',17)+'完了':I('pin',16)+'固定','text','','aria-pressed="'+edit+'"')}
 ${all.length>limit?'<a href="#/apps" class="text">すべて見る'+I('right',15)+'</a>':''}</div></div>
 ${edit?'<p class="muted">先頭に固定するアプリを選択してください。固定していないものは最近開いた順です。</p>':''}
 <div class="launch-grid">${all.slice(0,limit).map(appIcon).join('')}${edit?'<a class="launcher-icon" href="#/apps"><span class="new-icon">'+I('tiles',25)+'</span>一覧で選ぶ</a>':button('add','<span class="new-icon">'+I('plus',26)+'</span>追加','launcher-icon','アプリを追加')}</div>`
}
function entryCard(c){
 const s=summary(c),progress=c.count?Math.min(100,Math.floor(100*s.count/c.count)):0
 return `<article class="resume-card">
 <div class="resume-heading"><span>${e(area(c))}</span>${s.active?'<small>中断中</small>':''}</div>
 ${launch(c,e(c.title),'resume-link')}
 <div class="resume-status">${s.active?e(s.active.mode)+'　'+s.active.index+' / '+s.active.total+' 問':c.topics.length+'分野'+(c.questions?'　'+c.questions+'問':'')}</div>
 <div class="resume-foot"><div><small>習得 ${s.count}${c.count?' / '+c.count:''} 項目</small>${c.count?`<span class="bar"><b style="width:${progress}%"></b></span>`:''}</div>
 <a href="#${c.id}/${s.active?'run':s.last?'read/'+encodeURIComponent(s.last):'home'}" class="primary">${s.active?'再開する':s.last?'前回の解説':'教材を開く'} ${I('arrow',17)}</a></div></article>`
}
function home(){
 const courses=all.filter(c=>c.type==='course').sort((a,b)=>{
  const score=c=>(summary(c).active?1e14:0)+(state.recent[c.id]||summary(c).at)
  return score(b)-score(a)
 })
 const now=new Date()
 return `<section class="panorama"><img src="shared/plane.svg" alt=""><div class="timebox"><h1 id="hub-time">${clockFormat.format(now)}</h1><p id="hub-day">${dayFormat.format(now)}</p></div>
 <div class="lookup">${finder('quick-query','アプリ・教科・単元を検索')}<div id="quick-list" class="suggest" hidden></div></div></section>
 <section id="quick-apps">${quickApps()}</section>
 ${courses.length?`<section><div class="row area-head"><h2>${courses.some(c=>summary(c).active||summary(c).at||summary(c).last)?'学習を続ける':'学習教材'}</h2><a class="text" href="#/apps?type=course">教材一覧${I('right',15)}</a></div>
 <div class="resume-grid">${courses.slice(0,3).map(entryCard).join('')}</div></section>`:''}`
}
function grid(){
 const list=match(query).filter(c=>!group||c.subject===group||group==='@course'&&c.type==='course')
 if(!list.length)return `<div class="box center"><p>該当するアプリがありません。</p>${button('clear','条件をクリア','soft')}</div>`
 return `<div class="library-grid">${list.map(c=>{
  const pinned=state.pins.includes(c.id)
  return `<article class="lib-card">${launch(c,`${tile(c)}<span><small>${e(area(c))}</small><b>${e(c.title)}${external(c)?' '+I('external',14):''}</b></span>`,'lib-link')}
  <div class="lib-controls">${state.links.some(x=>x.id===c.id)?button('modify:'+c.id,I('edit',16),'icon',c.title+'を編集'):''}${button('pin:'+c.id,I('pin',18,pinned),'icon'+(pinned?' active':''),c.title+(pinned?'の固定を解除':'を固定'),`aria-pressed="${pinned}"`)}</div></article>`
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
 if(screen==='home')$('#quick-apps').innerHTML=quickApps()
 if(screen==='apps'){
  if(group&&group!=='@course'&&!all.some(x=>x.subject===group))group=''
  $('#groups').innerHTML=groups();$('#app-list').innerHTML=grid()
 }
}
function resetSearch(){
 group='';query=''
 if($('#app-query'))$('#app-query').value=''
}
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
 if(!ev.target.closest('.lookup')&&$('#quick-list'))$('#quick-list').hidden=true
 const a=ev.target.closest('[data-open]')
 if(a){
  remember(a.dataset.open)
  if($('dialog').open)$('dialog').close()
 }
 const b=ev.target.closest('[data-hub]')
 if(!b)return
 const [action,...tail]=b.dataset.hub.split(':'),val=tail.join(':')
 if(action==='switch')return switchApps()
 if(action==='add'||action==='modify')return editLink(val)
 if(action==='remove')return showPopup('ショートカットを削除しますか？',`<p>このブラウザのホームと一覧からリンクを外します。リンク先のアプリには影響しません。</p><div class="row">${button('modify:'+val,'戻る','soft')}${button('delete:'+val,'削除する','primary')}</div>`)
 if(action==='delete'){
  state.links=state.links.filter(x=>x.id!==val)
  state.pins=state.pins.filter(id=>id!==val)
  delete state.recent[val]
  if(!persist())return
  $('dialog').close()
 }
 if(action==='group')group=val
 if(action==='clear')resetSearch()
 if(action==='edit')edit=!edit
 if(action==='pin'){
  const pinned=state.pins.includes(val)
  state.pins=pinned?state.pins.filter(id=>id!==val):[...state.pins,val]
  if(!persist())return
  feedback(pinned?'固定を解除しました':'ホームに固定しました')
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
 if(screen&&ev.key===storage){refresh();repaint()}
})
export function initHub(popup,notify,warn){showPopup=popup;feedback=notify;showWarning=warn}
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
  updateTimer=setInterval(()=>{
    const now=new Date()
    $('#hub-time').textContent=clockFormat.format(now)
    $('#hub-day').textContent=dayFormat.format(now)
  },1000)
 }
 $('header').innerHTML=header()
 $('main').innerHTML=screen==='home'?home():screen==='apps'?library():overview()
 updateTime()
 document.title=screen==='home'?'MyHome':$('h1').textContent+' · MyHome'
 scrollTo(0,0);$('main').focus({preventScroll:true})
}
