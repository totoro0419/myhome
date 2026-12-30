// Use the existing Study Ledger storage namespace on totoro0419.github.io.
export const KEY='study-ledger-v1';
export const iso=d=>[d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-');
export function today(){
 const d=new Date();
 if(d.getHours()<4)d.setDate(d.getDate()-1);
 return iso(d)
}
const pad=n=>String(n).padStart(2,'0');
export const secondsOf=n=>Math.round(n*60);
export const bounded=n=>Math.max(0,Math.min(960,secondsOf(Number(n)||0)/60));
export function clock(s){
 const hours=Math.floor(s/3600);
 return (hours?hours+':':'')+pad(Math.floor(s/60)%60)+':'+pad(s%60)
}
export function fmt(n){
 const s=secondsOf(n),h=Math.floor(s/3600),m=Math.floor(s/60)%60;
 return (h?h+'時間':'')+(m?m+'分':'')+(s%60?s%60+'秒':'')||'0分'
}
export function readLedger(){
 const saved=JSON.parse(localStorage.getItem(KEY));
 return saved?.days&&typeof saved.days==='object'&&Array.isArray(saved.books)?saved:null
}
export function elapsedMs(timer,now=Date.now()){
 const run=timer.startedAt===null?0:Math.max(0,now-timer.startedAt);
 return timer.elapsed+run
}
export function vibrate(pattern){
 try{navigator.vibrate?.(pattern)}catch{}
}
export const alertKey=KEY+'-alert';
export function signalEnd(id){
 try{
   if([id,'stopped:'+id].includes(localStorage.getItem(alertKey)))return;
   localStorage.setItem(alertKey,id)
 }catch{}
 vibrate([650,150,650,150,650,150,600])
}
