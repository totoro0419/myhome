const $=q=>document.querySelector(q), main=$('main'), dlg=$('dialog'), key='luma-adj-v1'
let s={log:{},stars:{},range:0,reverse:false,hint:true,shuffle:true},screen='learn',openCard=false,undo,filter='all'
function warn(){$('#warn').textContent='このブラウザでは学習記録を保存できません。'}
try{Object.assign(s,JSON.parse(localStorage.getItem(key)||'{}'))}catch{warn()}
function save(){try{localStorage.setItem(key,JSON.stringify(s))}catch{warn()}}
const sections=['全範囲','位置と語法','人・物と不定詞','that 節','紛らわしい形容詞','the ＋ 形容詞','数量表現']
const groups=[[0,19],[3,5],[9,11],[12,13],[14,14],[16,16],[19,19]]
const labels={all:'すべて',due:'今日の復習',weak:'苦手',star:'お気に入り',fresh:'未学習'}
function ids(mode='all',r=s.range){
 const [lo,hi]=groups[r]
 return cards.map((_,i)=>i).filter(i=>{
 const rec=s.log[i]
 return cards[i][0]>=lo&&cards[i][0]<=hi&&({all:true,due:rec?.due<=Date.now(),weak:rec?.weak,star:s.stars[i],fresh:!rec})[mode]
 })
}
function start(mode='all',items=ids(mode)){
 if(!items.length)return
 if(s.shuffle)for(let j=items.length-1;j>0;j--){let k=Math.floor(Math.random()*(j+1));[items[j],items[k]]=[items[k],items[j]]}
 s.run={mode,q:items.slice(0,20),done:0,miss:[]}
 undo=null;screen='learn';openCard=false;save();render();scrollTo(0,0)
}
function grade(ok){
 const r=s.run,i=r.q[r.done]
 if(!openCard||i==null)return
 undo=JSON.stringify([s.log,r])
 let old=s.log[i]||{},level=ok?Math.min(6,(old.level||0)+1):0
 let next=new Date()
 if(ok){next.setDate(next.getDate()+[0,1,3,7,14,30,60][level]);next.setHours(0,0,0,0)}
 else r.miss.push(i)
 s.log[i]={level,due:+next,weak:!ok||(old.weak&&level<2),miss:(old.miss||0)+Number(!ok)}
 r.done++;openCard=false;save();render()
}
function btn(a,t,c='',disabled=false){return '<button data-a="'+a+'" class="'+c+'" '+(disabled?'disabled':'')+'>'+t+'</button>'}
function star(i){return '<button aria-label="お気に入り" aria-pressed="'+!!s.stars[i]+'" class="star '+(s.stars[i]?'gold':'')+'" data-a="star:'+i+'">'+(s.stars[i]?'★':'☆')+'</button>'}
function modes(keys){return keys.map(m=>btn('go:'+m,labels[m]+'<b>'+ids(m).length+' 枚</b>','line '+(s.run.mode===m?'on':''),!ids(m).length)).join('')}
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
 const r=s.run,total=ids().length,n=total-ids('fresh').length,pct=Math.round(n/total*100),i=r.q[r.done]
 main.innerHTML='<div class="row"><div><div class="eyebrow">ENGLISH　 /　 ADJECTIVES</div><h1>'+({learn:'形容詞の語法',review:'復習',list:'カード一覧'})[screen]+'</h1></div>'+btn('range',sections[s.range]+'　⌄','white')+'</div>'
 if(screen==='list'){
 main.innerHTML+='<div class="panel shelf"><input placeholder="英語・日本語・項目で検索" aria-label="検索"><div class="wrap">'+Object.keys(labels).map(m=>btn('filter:'+m,labels[m],filter===m?'on':'')).join('')+'</div><div id="rows"></div></div>'
 $('input').oninput=drawList;drawList();return
 }
 if(screen==='review'){
 let future=ids().map(i=>s.log[i]?.due).filter(x=>x>Date.now())
 main.innerHTML+='<div class="panel shelf"><h2>今日の復習　'+ids('due').length+' 枚</h2><p class="muted">'+(ids('due').length?'復習日を迎えたカードを最大20枚ずつ出題します。':future.length?'次の復習は '+new Date(Math.min(...future)).toLocaleDateString('ja-JP')+' です。':'学習すると、ここに復習予定が入ります。')+'</p><br>'+modes(['due','weak','star'])+'</div><div class="panel"><b>復習のタイミング</b><p class="muted sub">正解すると次は1日後。連続正解で3、7、14、30、60日後に延びます。間違えたカードはすぐに復習でき、2回連続で正解すると「苦手」から外れます。</p></div>';return
 }
 let body=''
 if(i==null){
 body='<div class="panel center"><div class="eyebrow">SESSION COMPLETE</div><h2>正解 '+(r.done-r.miss.length)+' / '+r.done+'</h2><p>間違えたカード　'+r.miss.length+' 枚</p><div class="actions">'+(r.miss.length?btn('retry','ミスだけ解き直す','primary'):'')+btn(ids('fresh').length?'go:fresh':'go:all',ids('fresh').length?'未学習へ':'もう一周',r.miss.length?'white':'primary')+'</div>'+btn('undo','ひとつ戻す','',!undo)+'</div>'
 }else{
 const [p,t,en,ja]=cards[i],front=s.reverse?en:ja,back=s.reverse?ja:en
 const hint=en.replace(/[a-zA-Z]+/g,w=>['a','be','the','do','to'].includes(w)?w:w[0]+'·'.repeat(w.length-1))
 body='<div class="row"><b>'+labels[r.mode]+'　'+(r.done+1)+' <small>/ '+r.q.length+'</small></b>'+btn('dir',s.reverse?'英語 ⇄ 日本語':'日本語 ⇄ 英語','white')+'</div><div class="track"><div style="width:'+100*r.done/r.q.length+'%"></div></div>'+
 '<div class="card" data-a="flip"><div class="row top"><span class="chip">p.'+p+'　'+t+'</span>'+star(i)+'</div><div class="term fade">'+front+'</div>'+
 (openCard?'<div class="answer fade">'+back+'</div>':!s.reverse&&s.hint?'<div class="hint">'+hint+'</div>':'')+'</div>'+
 '<div class="actions">'+(openCard?btn('bad','もう一度','again')+btn('ok','覚えた　✓','primary'):btn('flip','答えを見る','primary'))+'</div><div class="row foot">'+btn('undo','↶ 戻す','',!undo)+btn('hint','頭文字 '+(s.hint?'ON':'OFF'),s.hint?'on':'',s.reverse)+btn('mix','シャッフル '+(s.shuffle?'ON':'OFF'),s.shuffle?'on':'')+'</div>'
 }
 main.innerHTML+='<div class="grid"><section>'+body+'</section><aside><div class="panel"><b>学習の進み具合</b><div class="stats"><div class="ring" style="background:conic-gradient(#7662eb '+pct+'%,#efedff 0)"><b>'+pct+'%</b></div><div><small>学習済み</small><div class="stat">'+n+' <small>/ '+total+' 枚</small></div></div></div>'+btn('review','今日の復習 <b>'+ids('due').length+' 枚　›</b>','line on')+'</div><div class="panel"><b>出題モード</b><div class="sub">'+modes(['all','fresh','weak','star'])+'</div><small>1セット最大20枚・端末に自動保存</small></div></aside></div>'
}
function act(a){
 const [op,v]=a.split(':'),r=s.run
 if(op==='range'){
 $('#ranges').innerHTML=sections.map((t,j)=>btn('pick:'+j,t+'<small>'+ids('all',j).length+' 枚</small>','line '+(s.range===j?'on':''))).join('')
 dlg.showModal();return
 }
 if(op==='close')return dlg.close()
 if(op==='pick'){dlg.close();if(s.range===+v)return;s.range=+v;filter='all';return start()}
 if(op==='go')return start(v)
 if(op==='search')return start('all',$('#rows').items)
 if(op==='retry')return start('weak',r.miss.slice())
 if(op==='star'){s.stars[v]=!s.stars[v];save();if(screen==='list')return drawList()}
 if(op==='flip')openCard=!openCard
 if(op==='dir'){s.reverse=!s.reverse;openCard=false}
 if(op==='hint')s.hint=!s.hint
 if(op==='mix'){s.shuffle=!s.shuffle;let tail=r.q.splice(r.done);if(s.shuffle){for(let j=tail.length-1;j>0;j--){let k=Math.floor(Math.random()*(j+1));[tail[j],tail[k]]=[tail[k],tail[j]]}}else tail.sort((a,b)=>a-b);r.q.push(...tail);openCard=false}
 if(op==='ok'||op==='bad')return grade(op==='ok')
 if(op==='undo'&&undo){[s.log,s.run]=JSON.parse(undo);undo=null;openCard=true}
 if(['learn','review','list'].includes(op)){screen=op;scrollTo(0,0)}
 if(op==='filter')filter=v
 save();render()
}
document.onclick=e=>{let a=e.target.closest('[data-a]');if(a)act(a.dataset.a)}
document.onkeydown=e=>{
 if(screen!=='learn'||dlg.open||e.repeat||s.run.done===s.run.q.length)return
 if(e.key===' '){e.preventDefault();act('flip')}
 if(e.key==='ArrowRight'||e.key==='ArrowLeft')grade(e.key==='ArrowRight')
}
if(s.run)render();else start()
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{})

