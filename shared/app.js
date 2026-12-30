import {showHub,leaveHub,courseHeader,initHub,remember,saveSummary} from './hub.js'
import catalog from '../catalog.js'
import {icon as I} from './icons.js'
import {names,empty,correct,shuffle,prepare,mark,pickExam,flash,reviewSet,normalize} from './engine.js'

const $=s=>document.querySelector(s),main=$('main'),dialog=$('dialog')
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const fmt=s=>esc(s).replaceAll('\n','<br>').replace(/_{2,}/g,'<span class="blank">　　　</span>')
const pad=n=>String(n).padStart(2,'0')
const pc=(x,y)=>y?Math.round(x*100/y):0
const time=s=>pad(Math.floor(s/60))+':'+pad(s%60)
const date=t=>new Date(t).toLocaleString('ja-JP',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})
let course,data,qs,cards,lookup,bank,db,key,route,arg,setting,toastTimer,clock,filter='',readFilter='',search='',loaded=0
const idb=k=>db.skills[k.id]?.rank||0
const mastered=list=>list.filter(k=>idb(k)>=3).length
const topic=n=>course.topics[n-1]
const chapter=n=>data.filter(k=>k.topic===+n)
const index=k=>data.findIndex(x=>x.id===k)+1
const pending=()=>reviewSet(qs,cards,db)
const url=path=>'#'+course.id+'/'+path
const go=path=>location.hash===url(path)?render():location.hash=url(path)
const link=(path,body,c='')=>`<a class="${c}" href="${url(path)}">${body}</a>`
const btn=(act,label,c='soft',extra='')=>`<button data-do="${act}" class="${c}" ${extra}>${label}</button>`
const ib=(act,icon,title,on=false)=>btn(act,I(icon,21,on),'icon'+(on?' active':''),`aria-label="${title}" title="${title}"`)
const pin=k=>ib('star:'+k,'save',db.stars.includes(k)?'しおりを外す':'しおりを付ける',db.stars.includes(k))
const bar=(n,total)=>`<span class="bar"><b style="width:${pc(n,total)}%"></b></span>`
const state=k=>`<span class="status s${idb(k)}">${names[idb(k)]}</span>`
const total=(x,y)=>`<strong>${x}</strong><small> / ${y}</small>`
function notify(msg){$('#toast').textContent=msg;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').textContent='',2400)}
function warn(msg){$('#warning').textContent=msg}
function save(){
  try{localStorage.setItem(key,JSON.stringify(db));saveSummary(course,db);warn('')}
  catch{warn('端末に保存できません。画面を閉じる前に学習記録を書き出してください。')}
}
function popup(title,body){
  dialog.innerHTML=`<div class="row"><h2 id="dialogTitle">${title}</h2>${ib('close','x','閉じる')}</div>${body}`
  if(!dialog.open)dialog.showModal()
}
function top(title,back='home',label='教材トップ'){
  return `<div class="top">${link(back,I('left',17)+label,'back')}<h1>${esc(title)}</h1></div>`
}
function head(){
 $('header').innerHTML=courseHeader(course,route)
}
const modes=[['book','解説','原理と例文'],['cards','暗記カード','英日・日英'],['edit','問題演習','原題と類題'],['review','復習','弱点を克服'],['exam','模擬試験','100点満点']]
function home(){
 const count=mastered(data),review=pending().length
 return `<section class="hero"><img class="plane" src="shared/plane.svg" alt="">
 <div class="over">${I(course.icon||'book',20)} ${esc(course.subject)}<i></i>${esc(course.category)}</div>
 <h1>${course.title}</h1>
 <p>${course.topics.length} 分野<span>·</span>${data.length} 項目<span>·</span>${qs.length} 問</p>
 ${db.draft?link('run','続きから再開'+I('arrow'),'primary'):btn('quick',(db.log.length?'次の10問に挑戦':'学習を始める')+I('arrow',19) ,'primary start')}
 </section>
 <h2 class="section">学習メニュー</h2><section class="modes">${modes.map(([r,label,sub],i)=>link(r,`<span class="tile c${i}">${I(r,24)}</span><span><b>${label}</b><small>${i===3&&review?review+'問が対象':sub}</small></span>${I('right',16)}`)).join('')}</section>
 <div class="columns"><section><div class="row section"><h2>分野別の進捗</h2>${link('book','すべて見る'+I('right',16),'text')}</div>
 <div class="box list">${course.topics.map((title,i)=>{
 const list=chapter(i+1),done=mastered(list)
 return link('topic/'+(i+1),`<span class="num">${pad(i+1)}</span><b>${title}</b>${bar(done,list.length)}<span>${total(done,list.length)}</span>${I('right',17)}`,'topic')
 }).join('')}</div></section>
 <section><div class="row section"><h2>習得状況</h2>${ib('ranks','info','習得基準')}</div>
 <div class="box"><div class="donut" style="--p:${pc(count,data.length)}%"><div><b>${pc(count,data.length)}<small>%</small></b>習得率</div></div>
 <p class="center">${total(count,data.length)} 項目を習得</p>
 ${names.map((n,i)=>`<div class="stat s${i}"><span>${n}</span><b>${data.filter(k=>idb(k)===i).length}</b></div>`).reverse().join('')}</div>
 ${db.last?link('read/'+db.last,I('book')+'<span><small>前回の解説</small>'+esc(lookup[db.last]?.title)+'</span>'+I('right'),'box last'):''}</section></div>`
}
function entry(k){
 return `<div class="entry">${link('read/'+k.id,`<span><small>${esc(k.page)}　${topic(k.topic)}</small><b>${esc(k.title)}</b></span>${state(k)}`)}${pin(k.id)}</div>`
}
function segments(act,opts,sel){
 return `<div class="options">${opts.map(o=>btn(act+':'+esc(o),esc(o),'chip',`aria-pressed="${sel===o}"`)).join('')}</div>`
}
function results(list){
 return list.length?`<div class="box list">${list.map(entry).join('')}</div>`:'<p class="box">該当する項目はありません。</p>'
}
function searchResults(){
 const term=normalize(search)
 return results(data.filter(k=>normalize([topic(k.topic),k.title,k.note,k.example,k.ja,...k.cards.flat(),...k.questions.flatMap(q=>[q.prompt,q.answer,q.ref])].join(' ')).includes(term)))
}
function book(){
 if(route==='search')return top('教材を検索')+`<label class="search">${I('search')}<input id="query" type="search" placeholder="日本語・英語・問題番号で検索" aria-label="教材を検索" value="${esc(search)}"></label><div id="results">${searchResults()}</div>`
 if(route==='stars')return top('しおり')+(db.stars.length?results(db.stars.map(x=>lookup[x]).filter(Boolean)):'<p class="box">解説や問題のしおりを押すと、ここから読み返せます。</p>')
 const n=+arg,all=n?chapter(n):data
 return top(n?topic(n):'解説一覧')+`<div class="row wrapline"><div class="actions">${link('cards/'+(n||''),I('cards',18)+'暗記カード','soft')}${link('edit/'+(n||''),I('edit',18)+'問題演習','soft')}</div><small>${all.length} 項目</small></div>`+
 segments('readFilter',['すべて',...names],readFilter||'すべて')+results(all.filter(k=>!readFilter||readFilter==='すべて'||names[idb(k)]===readFilter))
}
function read(k){
 if(!k)return home()
 db.last=k.id;save()
 const idx=index(k.id)
 return `<div class="narrow">${top(k.title,'topic/'+k.topic,topic(k.topic))}
 <article class="box"><div class="row"><span class="muted">${esc(k.page)}　${state(k)}</span>${pin(k.id)}</div>
 <p class="note">${fmt(k.note)}</p><div class="example"><div lang="en">${fmt(k.example)}</div><p>${fmt(k.ja)}</p></div>
 <h3>覚える表現</h3>${k.cards.map(([en,ja])=>`<div class="pair"><b lang="en">${esc(en)}</b><span>${esc(ja)}</span></div>`).join('')}
 <div class="actions end">${btn('deck:'+k.id,'この項目を暗記')}${btn('drill:'+k.id,'演習 '+k.questions.length+'問 '+I('arrow',17),'primary')}</div></article>
 <div class="row pager">${idx>1?link('read/'+data[idx-2].id,I('left',17)+'前へ','soft'):'<span></span>'}<small>${idx} / ${data.length}</small>${idx<data.length?link('read/'+data[idx].id,'次へ'+I('right',17),'soft'):link('book','一覧へ','soft')}</div></div>`
}
function historyView(){
 const log=db.log,tests=log.filter(l=>l.mode==='模擬試験')
 return top('学習記録')+`<section class="box"><div class="summary">${[['解答数',log.reduce((a,x)=>a+x.n,0)+'問'],['習得済み',mastered(data)+'項目'],['模試最高点',tests.length?Math.max(...tests.map(x=>pc(x.ok,x.n)))+'点':'—']].map(([t,v])=>`<div><small>${t}</small><b>${v}</b></div>`).join('')}</div>
 <p class="muted">記録はこのブラウザに保存されます。機種変更時はファイルで移行できます。</p>
 <div class="actions">${btn('export',I('download',17)+'書き出す')}${btn('import',I('up',17)+'読み込む')}<input hidden type="file" id="file" accept=".json"></div></section>
 <h2 class="section">学習履歴</h2><div class="box list">${log.length?log.map((l,i)=>link('result/'+i,`<span><small>${date(l.at)}</small>${esc(l.mode)}</span><b>${l.ok} / ${l.n} 問　${pc(l.ok,l.n)}${l.mode==='模擬試験'?'点':'%'}</b>${I('right',17)}`,'log')).join(''):'<p>セットを終えると、ここに結果が残ります。</p>'}</div>`
}
function configure(){
 if(route==='review'){
  const list=pending(),keys=[...new Set(list.map(q=>q.k))]
  return `<div class="narrow">${top('復習')}<div class="box"><h2>${list.length?'復習する項目　'+keys.length+'件':'今すぐ復習する項目はありません'}</h2><p class="note">間違えた問題と同じ知識の類題、まだ習得していない項目、復習日が来た項目を出題します。</p>${list.length?btn('review','復習を始める　'+Math.min(20,list.length)+'問 '+I('arrow',18),'primary'):link('edit','問題演習へ','primary')}</div>${keys.length?results(keys.map(id=>lookup[id])):''}</div>`
 }
 const mode=modes.find(m=>m[0]===route)[1],isCard=route==='cards',exam=route==='exam'
 return `<div class="narrow">${top(mode)}<div class="box setup">
 ${exam?'<p class="note">全分野から未出の類題を優先して出題します。各問の配点は同じです。終了後にまとめて採点します。説明と英作文は解答を入力し、提出後に自己採点します。未入力は0点です。</p>':`<h3>出題範囲</h3>${segments('scope',['全分野',...course.topics],setting.scope)}`}
 ${isCard?`<p class="muted">全 ${cards.length} 枚中 ${cards.filter(c=>db.seen[c.id]).length} 枚を学習済み</p><h3>カードの向き</h3>${segments('dir',['英 → 日','日 → 英','穴埋め','ミックス'],setting.dir)}`:exam?`<h3>制限時間</h3>${segments('minutes',['10分','20分','30分','45分'],setting.minutes)}`:`<h3>問題の出典</h3>${segments('source',['すべて','プリント原題','オリジナル類題'],setting.source)}
 <h3>出題形式</h3>${segments('type',['すべて',...new Set(qs.map(q=>q.type))],setting.type)}`}
 <h3>問題数</h3>${segments('size',exam?['20問','25問','50問']:['10問','20問','すべて'],setting.size)}
 ${exam?'':`<h3>出題順</h3>${segments('order',['未出優先','掲載順','シャッフル'],setting.order)}`}
 <div class="row end"><span class="muted">対象 ${pool().length} 問</span>${btn('start',Math.min(parseInt(setting.size)||Infinity,pool().length)+'問を始める '+I('arrow',18),'primary',pool().length?'':'disabled')}</div></div></div>`
}
function pool(){
 const t=course.topics.indexOf(setting.scope)+1
 return (route==='cards'?cards:qs).filter(q=>(!t||t===q.t)&&(setting.source==='すべて'||!!q.ref===(setting.source==='プリント原題'))&&(setting.type==='すべて'||setting.type===q.type))
}
function plan(){
 let list=pool(),n=parseInt(setting.size)||list.length
 if(route==='exam')return start('模擬試験',pickExam(list,db,n),parseInt(setting.minutes))
 if(setting.order==='掲載順')list.sort((a,b)=>(a.ref||'z').localeCompare(b.ref||'z','en',{numeric:true}))
 else list=shuffle(list)
 if(setting.order==='未出優先')list.sort((a,b)=>(db.seen[a.id]||0)-(db.seen[b.id]||0))
 list=list.slice(0,n)
 if(route==='cards')list=list.map((c,i)=>flash(c,setting.dir==='ミックス'?i%2?'日 → 英':'英 → 日':setting.dir))
 start(modes.find(m=>m[0]===route)[1],list)
}
let deferred
function start(mode,list,minutes=0){
 if(!list.length)return notify('出題できる問題がありません')
 if(db.draft){
  deferred=()=>{db.draft=null;start(mode,list,minutes)}
  return popup('中断中のセットがあります',`<p>${esc(db.draft.mode)}　${db.draft.i+1} / ${db.draft.items.length} 問。新しく始めると、中断中の解答は破棄されます。</p><div class="actions">${btn('resume','再開する','primary')}${btn('replace','破棄して開始')}</div>`)
 }
 db.draft={mode,deadline:minutes?Date.now()+minutes*60000:0,i:0,items:list.map(q=>{
   let parts=q.parts&&shuffle(q.parts)
   if(parts&&correct(q,parts.join(' ')))parts.reverse()
   return {id:q.id,dir:q.dir,choices:q.choices&&shuffle(q.choices),parts,picks:[],input:''}
 })}
 save();go('run')
}
const question=item=>item.dir?flash(bank[item.id],item.dir):bank[item.id]
const self=q=>['英作文','説明','暗記'].includes(q.type)
const done=item=>typeof item.ok==='boolean'
function answerArea(q,item){
 if(q.choices)return `<div class="choices">${item.choices.map((s,i)=>btn('pick:'+i,`<span>${'ABCDEFGH'[i]}</span>${esc(s)}`,'option',`aria-pressed="${item.input===s}"`)).join('')}</div>`
 if(q.parts)return `<div class="tokens picked">${item.picks.map((i,j)=>btn('remove:'+j,esc(item.parts[i]),'token')).join('')||'<small>語句を選んで並べてください</small>'}</div><div class="tokens">${item.parts.map((s,i)=>btn('word:'+i,esc(s),'token',item.picks.includes(i)?'disabled':'')).join('')}</div>`
 return `<textarea id="answer" rows="${self(q)?4:2}" aria-label="解答" lang="en" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${self(q)?db.draft.deadline?'解答を入力（未入力は0点）':'解答を入力（頭の中で考えてもOK）':'解答を入力'}">${esc(item.input)}</textarea>`
}
function feedback(q,item,allow=false){
 return `<div class="feedback ${done(item)?item.ok?'good':'bad':''}">
 ${done(item)?`<b>${item.ok?'正解':'不正解'}${item.manual?'（自己採点）':''}</b>`:''}
 ${q.type!=='暗記'?`<p><small>あなたの解答</small>　${fmt(item.input||'未入力')}</p>`:''}
 <small>${self(q)?'解答例':'正答'}</small><div class="solution">${fmt(q.answer)}</div>
 <p>${fmt(q.explain||lookup[q.k].note)}</p>
 ${allow?btn('explain:'+q.k,I('book',17)+' 解説を読む','text'):''}</div>`
}
function run(){
 const d=db.draft
 if(!d)return home()
 const {mode,i,items,deadline}=d,item=items[i],q=question(item),exam=!!deadline,card=q.type==='暗記'
 const reveal=item.reveal||done(item)
 const end=i===items.length-1
 return `<div class="narrow session"><div class="row">${link('home',I('x',19)+'中断','back')}<b>${mode}</b>${exam?`<b id="time">${time(Math.max(0,Math.ceil((deadline-Date.now())/1000)))}</b>`:`<b>${i+1} / ${items.length}</b>`}</div>
 ${bar(i+(done(item)?1:0),items.length)}
 <section class="box"><div class="row"><span class="meta">Q${pad(i+1)}　${card?q.dir:q.type}　${exam?'全 '+items.length+' 問':q.ref?'原題 '+q.ref:card?topic(q.t):'類題'}</span>${pin(q.k)}</div>
 ${card?`<div class="cardface">${fmt(q.prompt)}${reveal?`<hr><strong>${fmt(q.answer)}</strong><small>${fmt(lookup[q.k].example)}</small><small>${fmt(lookup[q.k].ja)}</small>`:''}</div>`:`<div class="prompt">${fmt(q.prompt)}</div>`}
 ${reveal?card?'':feedback(q,item,true):card?'':answerArea(q,item)}
 <div class="row end">
 ${exam?`${i?btn('prev','前の問題'):'<span></span>'}${btn('examNext',end?'解答を確認':'次の問題'+I('arrow',17),'primary')}`:
 done(item)?`${!item.ok&&!q.choices?btn('override','別解として正解にする','text'):'<span></span>'}${btn('next',end?'結果を見る':'次へ'+I('arrow',17),'primary')}`:
 reveal?btn('grade:0',card?'もう一度':'不正解')+btn('grade:1',card?'覚えた':'正解','primary'):
 `${card||self(q)?'<span></span>':btn('skip','わからない','text')}${btn('submit',card?'答えを見る':self(q)?'解答例を見る':'解答する','primary',!self(q)&&!item.input.trim()?'disabled':'')}`}
 </div></section>
 ${exam?`<div class="pager row"><small>中断中も時間は進みます</small>${btn('overview','解答一覧・提出','text')}</div>`:''}</div>`
}
function overview(){
 const {items}=db.draft
 popup('解答一覧',`<p>未解答 ${items.filter(a=>!a.input.trim()).length} 問。番号を押すと見直せます。</p><div class="tokens">${items.map((a,i)=>btn('jump:'+i,pad(i+1),a.input.trim()?'primary':'soft')).join('')}</div>${btn('finish','提出して採点する','primary')}`)
}
function finish(expired=false){
 dialog.close()
 const d=db.draft
 if(!d)return
 if(d.deadline&&!d.grading){
  d.grading=true;d.expired=expired
  for(const a of d.items)if(!a.input.trim()||!self(question(a)))a.ok=correct(question(a),a.input)
 }
 const need=d.items.findIndex(a=>!done(a))
 if(need!==-1){d.i=need;save();return render()}
 const results=d.items.map(({id,dir,input,ok,manual})=>({id,dir,input,ok,manual}))
 for(const a of results)mark(db,question(a),a.ok)
 db.log.unshift({at:Date.now(),mode:d.mode,ok:results.filter(a=>a.ok).length,n:results.length,results,expired:d.expired})
 db.draft=null;save();go('result/0')
}
function grading(){
 const d=db.draft,a=d.items[d.i],q=question(a)
 return `<div class="narrow">${top('自己採点')}<div class="box"><small>${d.expired?'時間終了　':''}あと${d.items.filter(a=>!done(a)).length}問</small><div class="prompt">${fmt(q.prompt)}</div>${feedback(q,a)}<p>模範解答と採点基準を確認してください。未解答の場合は不正解です。</p><div class="row">${btn('grade:0','不正解')}${btn('grade:1','正解','primary')}</div></div></div>`
}
function result(l){
 if(!l)return historyView()
 const missed=l.results.filter(a=>!a.ok),exam=l.mode==='模擬試験'
 const areas=[...new Set(missed.map(a=>question(a).t))]
 return `<div class="narrow">${top(l.mode+'の結果')}<div class="box center">${l.expired?'<small>制限時間終了</small>':''}<div class="score">${pc(l.ok,l.n)}<small>${exam?'点':'%'}</small></div><b>${l.n} 問中 ${l.ok} 問正解</b>
 <p>${missed.length?'復習する分野　'+areas.map(topic).join('、'):'全問正解です！'}</p>
 <div class="actions">${link('home','教材トップ','soft')}${missed.length?btn('retry','間違えた問題を解き直す','primary'):link('edit','別の問題を解く','primary')}</div></div>
 <h2 class="section">解答と解説</h2>${l.results.map((a,i)=>{const q=question(a);return `<details class="box" ${a.ok?'':'open'}><summary><span class="${a.ok?'pass':'fail'}">${a.ok?'○':'×'}</span> Q${pad(i+1)}　${esc(lookup[q.k].title)}　<small>${q.ref?'原題 '+q.ref:q.type}</small></summary><p>${fmt(q.prompt)}</p>${feedback(q,a,true)}</details>`}).join('')}</div>`
}
function render(){
 clearInterval(clock)
 dialog.close()
 head()
 const views={home,history:historyView,
 search:book,stars:book,book,topic:book,read:()=>read(lookup[arg]),cards:configure,edit:configure,exam:configure,review:configure,
 run:()=>db.draft?.grading?grading():run(),result:()=>result(db.log[+arg])}
 main.innerHTML=(views[route]||home)()
 document.title=(main.querySelector('h1')?.textContent||course.title)+' · MyHome'
 if(route==='search')$('#query').focus()
 if(route==='run'&&db.draft?.deadline&&!db.draft.grading){
  const tick=()=>{
    const left=Math.ceil((db.draft.deadline-Date.now())/1000)
    if(left<=0){clearInterval(clock);finish(true)}
    else if($('#time'))$('#time').textContent=time(left)
  }
  clock=setInterval(tick,500);tick()
 }
}
function redraw(scroll=true){
 render()
 if(scroll){scrollTo(0,0);main.focus({preventScroll:true})}
}
function record(item,ok,manual=false){
 item.ok=ok;item.manual=manual
 if(db.draft.grading)return finish()
 if(item.dir)return advance()
 save();redraw(false)
 main.querySelector('.feedback')?.scrollIntoView({block:'nearest'})
 main.querySelector('[data-do="next"]')?.scrollIntoView({block:'nearest'})
}
function advance(){
 const d=db.draft
 if(d.i===d.items.length-1)return finish()
 d.i++;save();redraw()
}
function share(){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([JSON.stringify({version:1,course:course.id,...db})],{type:'application/json'}))
 a.download='MyHome-'+course.id+'-'+Date.now()+'.json';a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
function checkBackup(v){
 if(v.version!==1||v.course!==course.id||!Array.isArray(v.log)||!v.stars.every(s=>typeof s==='string'&&Object.hasOwn(lookup,s)))throw Error()
 if(!Object.keys(v.skills).every(s=>Object.hasOwn(lookup,s)&&Number.isInteger(v.skills[s].rank)&&names[v.skills[s].rank]&&Array.isArray(v.skills[s].passed)&&Number.isFinite(v.skills[s].review)))throw Error()
 if(!Object.keys(v.miss).every(s=>Object.hasOwn(bank,s))||!Object.keys(v.seen).every(s=>Object.hasOwn(bank,s)&&Number.isInteger(v.seen[s])))throw Error()
 if(v.last&&!Object.hasOwn(lookup,v.last))throw Error()
 for(const l of v.log){
   if(!Number.isInteger(l.ok)||l.n!==l.results.length||!Number.isFinite(l.at)||!l.results.every(a=>Object.hasOwn(bank,a.id)&&done(a)))throw Error()
 }
 // Only reconstruct resumable sessions using choices from this edition.
 if(v.draft){
  const d=v.draft
  if(!Number.isInteger(d.i)||!d.items[d.i]||!Number.isFinite(d.deadline)||typeof d.mode!=='string'||!Array.isArray(d.items))throw Error()
  d.mode=esc(d.mode)
  for(const a of d.items){
    if(!Object.hasOwn(bank,a.id)||typeof a.input!=='string'||(a.dir&&!['日 → 英','英 → 日','穴埋め'].includes(a.dir)))throw Error()
    const q=question(a)
    for(const prop of ['choices','parts'])if(JSON.stringify(a[prop]?.slice().sort())!==JSON.stringify(q[prop]?.slice().sort()))throw Error()
    if(!a.picks.every(i=>Number.isInteger(i)&&q.parts?.[i]))throw Error()
  }
 }
 return v
}
document.addEventListener('change',async e=>{
 if(e.target.id!=='file'||!e.target.files.length)return
 try{
  const v=checkBackup(JSON.parse(await e.target.files[0].text()))
  deferred=()=>{db=v;save();redraw();notify('記録を読み込みました')}
  popup('記録を置き換えますか？',`<p>この教材の記録をファイル内の ${v.log.length} セットに置き換えます。現在の記録は書き出して残せます。</p><div class="actions">${btn('export','現在の記録を書き出す')}${btn('replace','置き換える','primary')}</div>`)
 }catch{notify('この教材の有効な記録ファイルではありません')}
 e.target.value=''
})
document.addEventListener('input',e=>{
 if(e.target.id==='query'){search=e.target.value;$('#results').innerHTML=searchResults()}
 if(e.target.id==='answer'){
  const d=db.draft
  d.items[d.i].input=e.target.value;save()
  const b=$('[data-do="submit"]')
  if(b&&!self(question(d.items[d.i])))b.disabled=!e.target.value.trim()
 }
})
document.addEventListener('keydown',e=>{
 if(e.isComposing||dialog.open||route!=='run')return
 if(e.key==='Enter'&&e.target.id==='answer'&&!e.shiftKey){
  e.preventDefault();($('[data-do="submit"]')||$('[data-do="examNext"]'))?.click()
 }else if(e.target===main||e.target===document.body||e.target.dataset.do==='submit'||e.target.dataset.do==='examNext'){
  if(/^[1-9]$/.test(e.key))$('[data-do="pick:'+(+e.key-1)+'"]')?.click()
  if(e.key==='Enter'&&e.target.tagName!=='BUTTON')($('[data-do="next"]')||$('[data-do="submit"]')||$('[data-do="examNext"]'))?.click()
 }
})
document.addEventListener('click',e=>{
 const b=e.target.closest('button[data-do]')
 if(!b)return
 const [cmd,...rest]=b.dataset.do.split(':'),val=rest.join(':'),d=db?.draft,item=d?.items[d.i]
 if(cmd==='close')return dialog.close()
 if(cmd==='reload')return navigate()
 if(cmd==='replace'){dialog.close();return deferred()}
 if(cmd==='resume'){dialog.close();return go('run')}
 if(cmd==='ranks')return popup('習得の基準','<p class="note">未学習　まだ解答していません。<br>苦手　未解消の誤答があります。<br>不安定　暗記カードを覚えた、または正解した問題が1種類です。<br>習得　誤答を解消し、異なる2問に正解しました。<br>定着　習得から24時間以上空けて演習で再び正解しました。以降は7日ごとに復習できます。</p><p>セット終了時に反映します。誤答すると、その項目を再び練習できます。</p>')
 if(cmd==='star'){
  db.stars=db.stars.includes(val)?db.stars.filter(id=>id!==val):[val,...db.stars];save()
  if(route==='stars')redraw(false)
  else{const parent=b.parentNode;b.outerHTML=pin(val);parent.querySelector('[data-do^="star"]')?.focus({preventScroll:true})}
  return notify(db.stars.includes(val)?'しおりを付けました':'しおりを外しました')
 }
 if(cmd==='export')return share()
 if(cmd==='import')return $('#file').click()
 if(cmd==='explain'){
  const k=lookup[val]
  return popup(esc(k.title),`<p class="note">${fmt(k.note)}</p><div class="example">${fmt(k.example)}<p>${fmt(k.ja)}</p></div>`)
 }
 if(cmd==='readFilter'){readFilter=val;return redraw(false)}
 if(Object.hasOwn(setting,cmd)){
   setting[cmd]=val
   main.querySelector('.setup').parentNode.outerHTML=configure()
   Array.from(main.querySelectorAll('button')).find(x=>x.dataset.do===b.dataset.do)?.focus({preventScroll:true})
   return
 }
 if(cmd==='quick'){
  const next=shuffle(qs).sort((a,b)=>((db.seen[a.id]||0)-(db.seen[b.id]||0))||(+!!b.ref- +!!a.ref))
  const unique=[...new Set(next.map(q=>q.k))]
  return start('クイック演習',unique.slice(0,10).map(k=>next.find(q=>q.k===k)))
 }
 if(cmd==='start')return plan()
 if(cmd==='drill')return start('項目別演習',qs.filter(q=>q.k===val))
 if(cmd==='deck')return start('暗記カード',cards.filter(q=>q.k===val).map(q=>flash(q,'英 → 日')))
 if(cmd==='review')return start('復習',pending().slice(0,20))
 if(cmd==='retry')return start('解き直し',db.log[+arg].results.filter(a=>!a.ok).map(question))
 if(!item)return
 if(d.deadline&&!d.grading&&Date.now()>=d.deadline)return finish(true)
 const q=question(item)
 switch(cmd){
  case 'pick':item.input=item.choices[+val];break
  case 'word':item.picks.push(+val);break
  case 'remove':item.picks.splice(+val,1);break
  case 'submit':
    if(self(q)){item.reveal=true;break}
    return record(item,correct(q,item.input))
  case 'skip':return record(item,false)
  case 'override':return record(item,true,true)
  case 'grade':return record(item,val==='1',true)
  case 'next':return advance()
  case 'examNext':if(d.i===d.items.length-1)return overview();return advance()
  case 'prev':d.i--;save();return redraw()
  case 'overview':return overview()
  case 'jump':d.i=+val;save();return redraw()
  case 'finish':return finish()
 }
 if(q.parts)item.input=item.picks.map(i=>item.parts[i]).join(' ')
 save();redraw(false)
 if(cmd==='pick')main.querySelector('[data-do="submit"], [data-do="examNext"]')?.focus({preventScroll:true})
})
async function navigate(){
 const token=++loaded
 const [id,page,param]=location.hash.slice(1).split('/')
 clearInterval(clock)
 dialog.close()
 const selected=catalog.find(c=>c.id===id&&c.type==='course')
 if(!selected||page==='library'){
  route='hub'
  course=null;key=null;db=null;setting={};data=qs=cards=lookup=bank=null
  return showHub(page==='library'?'apps':location.hash.replace(/^#\/?/,''))
 }
 leaveHub()
 if(selected!==course){
  route='loading';course=null;key=null;db=null;setting={};search=''
  $('header').innerHTML=courseHeader(selected,'')
  main.innerHTML='<p class="box">教材を読み込んでいます…</p>'
  try{
   const resp=await fetch(selected.dir+'/course.json')
   if(!resp.ok)throw Error()
   const loadedData=await resp.json()
   if(token!==loaded)return
   if('serviceWorker' in navigator&&!navigator.serviceWorker.controller)navigator.serviceWorker.ready.then(reg=>reg.active?.postMessage({course:selected.dir+'/course.json'})).catch(()=>{})
   data=loadedData;course=selected
   ;({qs,cards}=prepare(data))
   lookup=Object.fromEntries(data.map(k=>[k.id,k]))
   bank=Object.fromEntries([...qs,...cards].map(q=>[q.id,q]))
   key='myhome.v1.'+course.id
   db=empty()
   try{db=JSON.parse(localStorage.getItem(key))||db}catch{warn('保存済みの学習記録を読み込めません。')}
  }catch{if(token!==loaded)return;course=null;main.innerHTML='<p class="box">教材を読み込めません。<a class="text" href="#/">ホームへ戻る</a>　<button class="text" data-do="reload">再試行</button></p>';return}
 }
 remember(selected.id)
 route=Object.hasOwn(Object.prototype,page)?'home':page||'home';arg=param||''
 if(route==='run'&&!db.draft)route='home'
 if(route==='topic'&&!chapter(arg).length)route='book'
 if(route==='read'&&!Object.hasOwn(lookup,arg))route='book'
 readFilter=''
 setting={scope:topic(+arg)||'全分野',dir:'英 → 日',type:'すべて',source:'すべて',size:route==='exam'?'20問':'10問',minutes:'20分',order:'未出優先'}
 redraw()
}
window.addEventListener('hashchange',navigate)
window.addEventListener('storage',e=>{if(course&&e.key===key&&e.newValue){db=JSON.parse(e.newValue);redraw(false);notify('別のタブの学習記録を反映しました')}})
initHub(popup,notify,warn)
navigate()
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>warn('オフライン用の保存ができません。オンラインでご利用ください。'))
