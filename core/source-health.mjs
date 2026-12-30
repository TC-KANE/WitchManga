// Source circuit breaker. No search terms, manga titles, or reading URLs are stored.
const KEY='wm-source-circuit-v2'
const MIN=60000, DAY=86400000
export function sourceCircuit({storage=globalThis.localStorage,now=Date.now}={}){
 let states={}
 try{states=JSON.parse(storage?.getItem(KEY)||'{}')||{}}catch{}
 const load=key=>states[key]&&now()-states[key].at<7*DAY?states[key]:null
 const put=(key,value)=>{
  if(!/^[A-Z0-9_]{1,100}$/.test(key))return
  states[key]={...value,at:now()}
  states=Object.fromEntries(Object.entries(states).filter(([,s])=>s&&now()-s.at<7*DAY).sort((a,b)=>b[1].at-a[1].at).slice(0,1256))
  try{storage?.setItem(KEY,JSON.stringify(states))}catch{}
 }
 return {
  allowed(key){return (load(key)?.until||0)<=now()},
  rank(key){const row=load(key);return row?.verified?150:row?.success?50:row?.fails?-30:0},
  success(key,verified=false){put(key,{success:true,verified:verified||!!load(key)?.verified,fails:0,until:0})},
  failure(key,code){
   if(!['SOURCE_ERROR','NO_PAGES','NETWORK_TIMEOUT','RESTRICTED','HTTP_GONE','HTTP_NOT_FOUND','HTTP_RATE_LIMIT'].includes(code))return
   const prior=load(key)||{}
   if((prior.until||0)>now())return
   // Multiple simultaneous queries are one incident, not independent failures.
   const fails=prior.lastFailure&&now()-prior.lastFailure<5*MIN?prior.fails||1:(prior.fails||0)+1
   const restriction=code==='RESTRICTED'||code==='HTTP_RATE_LIMIT'
   const until=now()+(restriction?30*MIN:fails>=3?DAY:0)
   put(key,{fails,lastFailure:now(),until,success:false,verified:false})
  },
  reset(){states={};try{storage?.removeItem(KEY)}catch{}}
 }
}
