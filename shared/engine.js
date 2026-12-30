// Knowledge, flashcard and question histories have independent identifiers.
export const DAY=86400000
export const names=['未学習','苦手','不安定','習得','定着']
export const empty=()=>({skills:{},seen:{},miss:{},stars:[],log:[],draft:null,last:null})
export const normalize=s=>String(s??'').normalize('NFKC').trim().toLowerCase().replace(/[’‘]/g,"'").replace(/[.。!?！？]+$/,'').replace(/\s+/g,' ').replace(/\s*([,、;／/])\s*/g,',')
export const correct=(q,s)=>!!normalize(s)&&[q.answer,...(q.aliases||[])].some(a=>normalize(a)===normalize(s))
export function shuffle(array){
  const a=[...array]
  for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}
  return a
}
export function prepare(data){
  const qs=[],cards=[]
  for(const k of data){
    for(const q of k.questions)qs.push({...q,k:k.id,t:k.topic})
    k.cards.forEach(([en,ja],i)=>cards.push({id:k.id+'c'+i,en,ja,k:k.id,t:k.topic}))
  }
  return {qs,cards}
}
export function mark(db,q,ok,now=Date.now()){
  const k=db.skills[q.k]??={rank:0,passed:[],review:0}
  db.seen[q.id]=(db.seen[q.id]||0)+1
  if(!ok){
    db.miss[q.id]=q.k
    k.rank=1;k.passed=[];k.review=now
    return
  }
  delete db.miss[q.id]
  if(q.type!=='暗記'&&!k.passed.includes(q.id))k.passed.push(q.id)
  if(Object.values(db.miss).includes(q.k)){k.rank=1;return}
  if(k.rank>=3&&now>=k.review&&q.type!=='暗記'){
    k.rank=4;k.review=now+7*DAY
  }else if(k.rank<3){
    k.rank=k.passed.length>=2?3:2
    k.review=k.rank===3?now+DAY:now
  }
}
export function pickExam(pool,db,count){
  // Prioritize unseen application questions and sample all available topics.
  const ranked=shuffle(pool).sort((a,b)=>
    (!!db.seen[a.id]-!!db.seen[b.id])||(+!!a.ref- +!!b.ref))
  const take=[],used=new Set()
  for(const prop of ['t','k','id']){
    const has=new Set(take.map(x=>x[prop]))
    for(const q of ranked){
      if(take.length>=count)break
      if(!used.has(q.id)&&!has.has(q[prop])){
        take.push(q);has.add(q[prop]);used.add(q.id)
      }
    }
  }
  return shuffle(take)
}
export function flash(card,dir){
  const rev=dir!=='英 → 日'
  const hint=card.ja.replace(/（([a-zA-Z]{2,})）/g,(m,word)=>card.en.toLowerCase().includes(word.toLowerCase())?'（'+word[0]+'…）':m)
  const blank=card.en.replace(/[a-zA-Z]{2,}/g,w=>w[0]+'＿'.repeat(w.length-1))
  return {...card,type:'暗記',prompt:rev?hint+(dir==='穴埋め'?'\n'+blank:''):card.en,answer:rev?card.en:card.ja,dir}
}
export function reviewSet(qs,cards,db,now=Date.now()){
  const ret=[],all=[...qs,...cards.map(c=>flash(c,'日 → 英'))]
  for(const [key,k] of Object.entries(db.skills)){
    if(k.review>now)continue
    const missed=all.filter(q=>q.k===key&&db.miss[q.id])
    ret.push(...missed)
    const next=shuffle(qs.filter(q=>q.k===key&&!db.miss[q.id])).sort((a,b)=>
      (+k.passed.includes(a.id)- +k.passed.includes(b.id))||((db.seen[a.id]||0)-(db.seen[b.id]||0)))
    if(next.length)ret.push(next[0])
  }
  return ret
}
