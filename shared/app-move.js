// The same insertion rule drives the preview, drop and keyboard buttons.
export function relocate(layout,id,area,index){
 const item=layout.home.find(c=>c.id===id)||layout.dock.find(c=>c.id===id)
 const other=c=>c.id!==id
 const next={home:layout.home.filter(other),dock:layout.dock.filter(other)}
 next[area].splice(index,0,item)
 return next
}

const $=s=>document.querySelector(s)
const clamp=(n,max)=>Math.max(0,Math.min(max,n))
const inside=(box,x,y)=>x>=box.left&&x<=box.right&&y>=box.top&&y<=box.bottom

export function appGestures({layout,draw,commit,find,pageIndex,select,onDrop}){
 let drag,blockClick=false
 const reduced=matchMedia('(prefers-reduced-motion:reduce)')
 const stopScroll=ev=>{if(drag?.ghost&&ev.cancelable)ev.preventDefault()}

 function lift(){
  const d=drag
  if(!d?.app.isConnected||$('dialog').open)return cancel()
  document.body.setPointerCapture(d.pointer)
  const dock=$('#quick-apps')
  dock.style.minHeight=dock.offsetHeight+'px'
  const ghost=d.app.querySelector('.badge').cloneNode(true)
  ghost.setAttribute('aria-hidden','true')
  ghost.classList.add('floating-app')
  d.ghost=ghost
  document.body.append(ghost)
  document.body.classList.add('moving-app')
  d.app.classList.add('app-slot')
  blockClick=true
  follow(d.x,d.y)
 }
 function follow(x,y){
  drag.ghost.style.transform=`translate3d(${x}px,${y}px,0) translate(-50%,-67%) scale(1.08)`
 }
 function edge(direction,repeat){
  if(direction===drag.edge)return
  clearTimeout(drag.turn)
  drag.edge=direction
  if(!direction)return
  drag.turn=setTimeout(()=>{
   drag.page+=direction
   drag.edge=0
   aim(drag.x,drag.y,true)
  },repeat?750:430)
 }
 function preview(area,index){
  const d=drag
  if(d.area===area&&d.index===index&&d.previewPage===d.page)return
  const next=relocate(d.layout,d.id,area,index)
  const old=new Map()
  if(!reduced.matches&&d.page===d.previewPage){
   for(const el of document.querySelectorAll('.launcher-icon')){
    if(el.dataset.app!==d.id)old.set(el.dataset.app,el.getBoundingClientRect())
   }
  }
  const enteringHome=area==='home'&&d.area!=='home'
  d.area=area;d.index=index;d.previewPage=d.page
  draw(next,d.page)
  const slot=find(d.id)
  slot.classList.add('app-slot')
  if(enteringHome)slot.scrollIntoView({block:'nearest',behavior:'instant'})
  if(old.size)for(const el of document.querySelectorAll('.launcher-icon')){
   const from=old.get(el.dataset.app)
   if(!from)continue
   const to=el.getBoundingClientRect(),dx=from.left-to.left,dy=from.top-to.top
   if((dx||dy)&&Math.abs(dx)<to.width*1.8&&Math.abs(dy)<to.height*1.8)
    el.animate([{transform:`translate(${dx}px,${dy}px)`},{transform:'none'}],{duration:145,easing:'ease-out'})
  }
 }
 function aim(x,y,turned=false){
  const d=drag
  cancelAnimationFrame(d.frame)
  const main=$('main').getBoundingClientRect(),dock=$('#launcher-dock').getBoundingClientRect()
  d.valid=inside(main,x,y)||inside(dock,x,y)
  d.ghost.classList.toggle('outside',!d.valid)
  if(!d.valid){edge(0);return}
  if(inside(dock,x,y)){
   const r=$('#quick-apps').getBoundingClientRect()
   const last=d.layout.dock.length-Number(d.origin==='dock')
   // A partial page stays centred. Include the incoming icon when hit testing.
   const count=Math.min(5,last+1-d.page*5)
   const slot=clamp(Math.floor((x-r.left-5)/(r.width-10)*5-(5-count)/2),count-1)
   const dir=x<r.left+20?-1:x>r.right-20?1:0
   edge((dir<0&&d.page>0)||(dir>0&&d.page*5+5<=last)?dir:0,turned)
   preview('dock',clamp(d.page*5+slot,last))
  }else{
   edge(0)
   const board=$('#home-apps'),r=board.getBoundingClientRect()
   const rowHeight=(board.firstElementChild?.offsetHeight||74)+14
   const col=r.width?clamp(Math.floor((x-r.left)/r.width*4),3):0
   const row=Math.max(0,Math.floor((y-r.top)/rowHeight))
   const end=d.layout.home.length-Number(d.origin==='home')
   preview('home',clamp(row*4+col,end))
   const step=y>main.bottom-32?7:y<main.top+32?-7:0
   if(step)d.frame=requestAnimationFrame(()=>{
    const scroller=$('main'),before=scroller.scrollTop
    if(step<0&&board.getBoundingClientRect().top>=main.top)return
    scroller.scrollTop+=step
    if(before!==scroller.scrollTop)aim(x,y)
   })
  }
 }
 function finish(drop=false){
  const d=drag
  if(!d)return
  drag=null
  clearTimeout(d.hold);clearTimeout(d.turn)
  cancelAnimationFrame(d.frame)
  d.start.removeEventListener('touchmove',stopScroll)
  if(!d.ghost)return
  if(document.body.hasPointerCapture(d.pointer))document.body.releasePointerCapture(d.pointer)
  d.ghost.remove()
  document.body.classList.remove('moving-app')
  $('#quick-apps')?.style.removeProperty('min-height')
  if(drop&&d.moved&&d.valid&&(d.origin!==d.area||d.from!==d.index)){
   if(commit(d.id,d.area,d.index)){
    onDrop(d.id)
    const icon=find(d.id)?.querySelector('.badge')
    if(icon&&!reduced.matches){
     const r=icon.getBoundingClientRect()
     const dx=d.x-r.left-r.width/2,dy=d.y-r.top-r.height/2-8
     icon.animate([{transform:`translate(${dx}px,${dy}px) scale(1.1)`},{transform:'none'}],
      {duration:180,easing:'cubic-bezier(.18,.75,.3,1)'})
    }
   }
   return
  }
  draw(d.layout,d.firstPage)
  $('main').scrollTop=d.scroll
  if(drop&&!d.moved)select(d.id)
  else find($('.widget-actions')?.dataset.app)?.classList.add('app-chosen')
 }
 function cancel(){finish(false)}
 document.addEventListener('pointerdown',ev=>{
  if(!ev.isPrimary){cancel();return}
  blockClick=false
  const app=ev.target.closest('.launcher-icon[data-app]')
  if(!app||ev.button!==0||ev.ctrlKey||ev.metaKey||ev.shiftKey)return
  const id=app.dataset.app,origin=app.closest('#home-apps')?'home':'dock'
  const initial=layout(),index=initial[origin].findIndex(c=>c.id===id),page=pageIndex()
  if(index<0)return
  drag={id,app,origin,layout:initial,area:origin,index,from:index,firstPage:page,page,previewPage:page,
   start:ev.target,pointer:ev.pointerId,x:ev.clientX,y:ev.clientY,scroll:$('main').scrollTop,
   immediate:ev.pointerType==='mouse'||document.body.classList.contains('arranging')}
  if(ev.pointerType==='touch')ev.target.addEventListener('touchmove',stopScroll,{passive:false})
  drag.hold=setTimeout(lift,385)
 })
 document.addEventListener('pointermove',ev=>{
  const d=drag
  if(!d||ev.pointerId!==d.pointer)return
  if(!d.moved){
   if(Math.hypot(ev.clientX-d.x,ev.clientY-d.y)<(d.immediate?5:9))return
   if(!d.ghost&&!d.immediate)return cancel()
   if(!d.ghost){clearTimeout(d.hold);lift()}
   if(!drag)return
   d.moved=true
  }
  d.x=ev.clientX;d.y=ev.clientY
  follow(d.x,d.y)
  aim(d.x,d.y)
 })
 document.addEventListener('pointerup',ev=>{if(ev.pointerId===drag?.pointer)finish(true)})
 document.addEventListener('pointercancel',ev=>{if(ev.pointerId===drag?.pointer)cancel()})
 document.addEventListener('contextmenu',ev=>{
  if(ev.target.closest('.launcher-icon')&&(ev.pointerType==='touch'||drag?.ghost))ev.preventDefault()
 })
 document.addEventListener('click',ev=>{
  if(!blockClick||!ev.detail)return
  blockClick=false
  ev.preventDefault();ev.stopImmediatePropagation()
 },true)
 document.addEventListener('keydown',ev=>{
  if(drag&&ev.key==='Escape'){ev.stopImmediatePropagation();cancel()}
 },true)
 window.addEventListener('blur',cancel)
 window.addEventListener('resize',cancel)
 document.addEventListener('visibilitychange',cancel)
 return cancel
}
