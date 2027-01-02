const $=q=>document.querySelector(q), main=$('main'), dlg=$('dialog'), key='luma-adj-v1'
let s={log:{},stars:{},range:0,reverse:false,hint:true,shuffle:true},screen='menu',openCard=false,undo,filter='all'
function warn(){$('#warn').textContent='このブラウザでは学習記録を保存できません。'}
try{Object.assign(s,JSON.parse(localStorage.getItem(key)||'{}'))}catch{warn()}
function save(){try{localStorage.setItem(key,JSON.stringify(s))}catch{warn()}}
const sections=['全範囲','位置と語法','人・物と不定詞','that 節','紛らわしい形容詞','the ＋ 形容詞','数量表現']
const groups=[[0,19],[3,5],[9,11],[12,13],[14,14],[16,16],[19,19]]
const labels={all:'すべて',missed:'ミス経験あり',weak:'苦手',star:'お気に入り',fresh:'未学習'}
function ids(mode='all',r=s.range){
 const [lo,hi]=groups[r]
 return cards.map((_,i)=>i).filter(i=>{
 const rec=s.log[i]
 return cards[i][0]>=lo&&cards[i][0]<=hi&&({all:true,missed:rec?.miss>0,weak:rec?.weak,star:s.stars[i],fresh:!rec})[mode]
 })
}
function start(mode='all',items=ids(mode),limit=s.full?Infinity:20){
 items=items.slice()
 if(!items.length)return
 if(s.shuffle)for(let j=items.length-1;j>0;j--){let k=Math.floor(Math.random()*(j+1));[items[j],items[k]]=[items[k],items[j]]}
 const q=items.slice(0,limit)
 s.run={mode,range:s.range,q,original:q.slice(),done:0,miss:[],round:1}
 undo=null;screen='learn';openCard=false;save();render();scrollTo(0,0)
}
function grade(ok){
 const r=s.run,i=r?.q[r.done]
 if(!openCard||i==null)return
 undo=JSON.stringify([s.log,r])
 const old=s.log[i]||{}
 if(!ok)r.miss.push(i)
 s.log[i]={weak:!ok,miss:(old.miss||0)+Number(!ok)}
 r.done++
 if(r.done===r.q.length&&r.miss.length){
  r.q=r.miss;r.miss=[];r.done=0;r.round++
 }
 openCard=false;save();render()
}
function btn(a,t,c='',disabled=false){return '<button data-a="'+a+'" class="'+c+'" '+(disabled?'disabled':'')+'>'+t+'</button>'}
function star(i){return '<button aria-label="お気に入り" aria-pressed="'+!!s.stars[i]+'" class="star '+(s.stars[i]?'gold':'')+'" data-a="star:'+i+'">'+(s.stars[i]?'★':'☆')+'</button>'}
function modes(keys){return keys.map(m=>btn('go:'+m,labels[m]+'<b>'+ids(m).length+' 枚</b>','line '+(screen==='learn'&&s.run.mode===m?'on':''),!ids(m).length)).join('')}
function drawList(){
 let query=$('input').value.trim().toLowerCase(),items=ids(filter).filter(i=>cards[i].join(' ').toLowerCase().includes(query))
 $('#rows').innerHTML='<div class="row"><small>'+items.length+' 枚</small>'+btn('search','この範囲で学習','on',!items.length)+'</div>'+items.map(i=>{
 let [p,t,en,ja]=cards[i]
 return '<div class="item row"><div><b>'+en+'</b><br><small>p.'+p+' · '+t+'</small></div><div>'+ja+'<br><small>'+(s.log[i]?'ミス '+s.log[i].miss+' 回':'未学習')+'</small></div>'+star(i)+'</div>'
 }).join('')
 $('#rows').items=items
}
function render(){
 document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('on',b.dataset.a===screen))
 const r=s.run,total=ids().length,n=total-ids('fresh').length,pct=Math.round(n/total*100),i=r?.q[r.done]
 main.innerHTML='<div class="row"><div><div class="eyebrow">ENGLISH　 /　 ADJECTIVES</div><h1>'+({menu:'形容詞の語法',learn:'形容詞の語法',review:'復習',list:'カード一覧'})[screen]+'</h1></div>'+(screen==='learn'?btn('menu','メニューへ','white'):btn('range',sections[s.range]+'　⌄','white'))+'</div>'
 if(screen==='list'){
 main.innerHTML+='<div class="panel shelf"><input placeholder="英語・日本語・項目で検索" aria-label="検索"><div class="wrap">'+Object.keys(labels).map(m=>btn('filter:'+m,labels[m],filter===m?'on':'')).join('')+'</div><div id="rows"></div></div>'
 $('input').oninput=drawList;drawList();return
 }
 if(screen==='menu'){
  const resume=r&&r.done<r.q.length
  main.innerHTML+='<div class="home"><section class="panel"><div class="row"><b>学習済み</b><small>'+n+' / '+total+' 枚</small></div><div class="track"><div style="width:'+100*n/total+'%"></div></div>'+
   (resume?btn('resume','続きから　'+sections[r.range]+'　'+(r.round>1?'ミス再挑戦':labels[r.mode])+' '+(r.done+1)+' / '+r.q.length,'primary wide'):'')+
   '<h2>新しく始める</h2>'+btn('go:all',s.full?'選んだ範囲を一周　'+total+' 枚':'学習スタート　'+Math.min(20,total)+' 枚',resume?'wide on':'primary wide')+
   modes(['fresh','weak','star'])+'</section><section class="panel settings"><b>出題設定</b>'+
   btn('full','枚数 <b>'+(s.full?'範囲すべて':'最大20枚')+' ⇄</b>','line')+
   btn('dir','出題方向 <b>'+(s.reverse?'英語 → 日本語':'日本語 → 英語')+' ⇄</b>','line')+
   btn('hint','頭文字ヒント <b>'+(s.hint&&!s.reverse?'ON':'OFF')+'</b>','line',s.reverse)+
   btn('mix','シャッフル <b>'+(s.shuffle?'ON':'OFF')+'</b>','line')+
   '<p class="muted sub">「もう一度」を選んだカードだけ、セットの最後に繰り返します。すべて「覚えた」になったら終了です。</p></section></div>'
  return
 }
 if(screen==='review'){
  main.innerHTML+='<div class="panel shelf"><h2>集中復習</h2><p class="muted sub">「苦手」は直近で間違えたカードです。「覚えた」で外れても「ミス経験あり」から繰り返し練習できます。</p><br>'+modes(['weak','missed','star','all'])+'</div>';return
 }
 let body=''
 if(i==null){
 body='<div class="panel center"><div class="eyebrow">COMPLETE</div><h2>'+r.original.length+' 枚クリア</h2><p>解き直し '+(r.round-1)+' 周</p><div class="actions">'+btn('repeat','同じカードをもう一周','primary')+btn('menu','メニューへ','white')+'</div>'+(ids('fresh').length?btn('go:fresh','次の未学習へ','on'):'')+btn('undo','ひとつ戻す','',!undo)+'</div>'
 }else{
 const [p,t,en,ja]=cards[i],front=s.reverse?en:ja,back=s.reverse?ja:en
 const hint=en.replace(/[a-zA-Z]+/g,w=>['a','be','the','do','to'].includes(w)?w:w[0]+'·'.repeat(w.length-1))
 body='<div class="row"><b>'+(r.round>1?'再挑戦 '+(r.round-1)+'周目':labels[r.mode])+'　'+(r.done+1)+' <small>/ '+r.q.length+'</small></b>'+btn('dir',s.reverse?'英語 ⇄ 日本語':'日本語 ⇄ 英語','white')+'</div><div class="track"><div style="width:'+100*r.done/r.q.length+'%"></div></div>'+
 '<div class="card" data-a="flip"><div class="row top"><span class="chip">p.'+p+'　'+t+'</span>'+star(i)+'</div><div class="term fade">'+front+'</div>'+
 (openCard?'<div class="answer fade">'+back+'</div>':!s.reverse&&s.hint?'<div class="hint">'+hint+'</div>':'')+'</div>'+
 '<div class="actions">'+(openCard?btn('bad','もう一度','again')+btn('ok','覚えた　✓','primary'):btn('flip','答えを見る','primary'))+'</div><div class="row foot">'+btn('undo','↶ 戻す','',!undo)+btn('hint','頭文字 '+(s.hint?'ON':'OFF'),s.hint?'on':'',s.reverse)+btn('mix','シャッフル '+(s.shuffle?'ON':'OFF'),s.shuffle?'on':'')+'</div>'
 }
 main.innerHTML+='<div class="grid"><section>'+body+'</section><aside><div class="panel"><b>学習の進み具合</b><div class="stats"><div class="ring" style="background:conic-gradient(#7662eb '+pct+'%,#efedff 0)"><b>'+pct+'%</b></div><div><small>学習済み</small><div class="stat">'+n+' <small>/ '+total+' 枚</small></div></div></div>'+btn('review','苦手 <b>'+ids('weak').length+' 枚　›</b>','line on')+'</div><div class="panel"><b>出題モード</b><div class="sub">'+modes(['all','fresh','weak','star'])+'</div><small>端末に自動保存</small></div></aside></div>'
}
function act(a){
 const [op,v]=a.split(':'),r=s.run
 if(op==='range'){
 $('#ranges').innerHTML=sections.map((t,j)=>btn('pick:'+j,t+'<small>'+ids('all',j).length+' 枚</small>','line '+(s.range===j?'on':''))).join('')
 dlg.showModal();return
 }
 if(op==='close')return dlg.close()
 if(op==='pick'){dlg.close();s.range=+v;filter='all'}
 if(op==='full')s.full=!s.full
 if(op==='resume'){s.range=r.range;screen='learn';openCard=false;scrollTo(0,0)}
 if(op==='repeat')return start(r.mode,r.original,Infinity)
 if(op==='go')return start(v)
 if(op==='search')return start('all',$('#rows').items)
 
 if(op==='star'){s.stars[v]=!s.stars[v];save();if(screen==='list')return drawList()}
 if(op==='flip')openCard=!openCard
 if(op==='dir'){s.reverse=!s.reverse;openCard=false}
 if(op==='hint')s.hint=!s.hint
 if(op==='mix'){s.shuffle=!s.shuffle;if(screen!=='learn'){save();render();return}let tail=r.q.splice(r.done);if(s.shuffle){for(let j=tail.length-1;j>0;j--){let k=Math.floor(Math.random()*(j+1));[tail[j],tail[k]]=[tail[k],tail[j]]}}else tail.sort((a,b)=>a-b);r.q.push(...tail);openCard=false}
 if(op==='ok'||op==='bad')return grade(op==='ok')
 if(op==='undo'&&undo){[s.log,s.run]=JSON.parse(undo);undo=null;openCard=true}
 if(['menu','review','list'].includes(op)){screen=op;scrollTo(0,0)}
 if(op==='filter')filter=v
 save();render()
}
document.onclick=e=>{let a=e.target.closest('[data-a]');if(a)act(a.dataset.a)}
document.onkeydown=e=>{
 if(screen!=='learn'||dlg.open||e.repeat||s.run.done===s.run.q.length)return
 if(e.key===' '){e.preventDefault();act('flip')}
 if(e.key==='ArrowRight'||e.key==='ArrowLeft')grade(e.key==='ArrowRight')
}
// Preserve existing progress and unfinished sets when upgrading from scheduled review.
for(const rec of Object.values(s.log)){delete rec.due;delete rec.level}
if(s.run&&!s.run.original){
 const r=s.run
 r.range=s.range;r.original=r.q.slice();r.round=1
 if(r.mode==='due')r.mode='weak'
 if(r.done===r.q.length&&r.miss.length){r.q=r.miss;r.miss=[];r.done=0;r.round++}
}
save();render()
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{})

