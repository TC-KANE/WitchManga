// Shared, bounded transport for metadata and catalogues. No content is persisted.
// Cancelling the final consumer aborts the underlying request. Images are separate.
import {noteResponse} from './health'
import {isOffline,offlineError} from './core/policy.mjs'
export const via=url=>url.startsWith('web:')?'/web?url='+encodeURIComponent(url.slice(4)):'/remote?url='+encodeURIComponent(url)
const pending=new Map(),cache=new Map(),queue=[],cooldown=new Map()
const LIMIT=4,MAX_CACHE=5*1024*1024,MAX_ENTRIES=48
let running=0,background=0,weight=0
const cancelled=()=>new DOMException('Consulta cancelada','AbortError')
function remove(key){const item=cache.get(key);if(item){weight-=item.size;cache.delete(key)}}
function remember(key,value,ttl){
 const size=value.text.length*2
 if(size>MAX_CACHE/2||!ttl)return
 remove(key)
 const now=Date.now()
 for(const [key,item] of cache)if(item.until<=now)remove(key)
 while(cache.size>=MAX_ENTRIES||weight+size>MAX_CACHE)remove(cache.keys().next().value)
 cache.set(key,{value,size,until:now+ttl});weight+=size
}
export function clearRequest(url){remove(url);const prior=cooldown.get(url);if(prior?.e?.status!==429&&![401,403].includes(prior?.e?.status))cooldown.delete(url)}
function pump(){
 while(running<LIMIT&&queue.length){
  const next=queue.findIndex(job=>job.priority==='foreground'||background<LIMIT-1)
  if(next<0)return
  const job=queue.splice(next,1)[0]
  if(isOffline()){job.reject(offlineError());continue}
  if(job.controller.signal.aborted){job.reject(cancelled());continue}
  running++;const bg=job.priority!=='foreground';if(bg)background++
  execute(job).then(job.resolve,job.reject).finally(()=>{running--;if(bg)background--;pump()})
 }
}
function error(status){
 const e=new Error(([401,403].includes(status)?'El sitio restringió el acceso. Abrí su visor o elegí otra fuente.':status===404||status===410?'El enlace ya no está disponible.':status===429?'La fuente limitó las consultas. Esperá unos minutos.':'Fuente no disponible. Verificá la conexión o volvé a intentar.'))
 e.status=status;return e
}
async function execute({url,controller,ttl}){
 const start=performance.now()
 let status=0,expired=false
 const timer=setTimeout(()=>{expired=true;controller.abort()},11000)
 try{
  const res=await fetch(via(url),{signal:controller.signal})
  status=res.status
  if(!res.ok){
   const e=error(status)
   try{e.requestHost=new URL(url.replace(/^web:/,'')).hostname}catch{}
   if([401,403,404,410,429].includes(status)){
    if(cooldown.size>=96)cooldown.delete(cooldown.keys().next().value)
    cooldown.set(url,{e,until:Date.now()+(status===429?60000:30000)})
   }
   throw e
  }
  const text=await res.text()
  if(text.length>8000000)throw Error('Respuesta demasiado grande.')
  const value={text,final:res.headers.get('X-Reader-URL')}
  remember(url,value,ttl)
  return value
 }catch(e){if(expired)throw Error('El sitio tardó demasiado en responder.');throw e}
 finally{clearTimeout(timer);if(!controller.signal.aborted||expired)noteResponse(url,expired?408:status,performance.now()-start)}
}
export function requestSource(url,{signal,ttl=90000,max=8000000,priority='foreground'}={}){
 if(isOffline())return Promise.reject(offlineError())
 if(signal?.aborted)return Promise.reject(cancelled())
 const previous=cache.get(url)
 if(previous?.until>Date.now()){
  cache.delete(url);cache.set(url,previous)
  return previous.value.text.length<=max?Promise.resolve(previous.value):Promise.reject(Error('Respuesta demasiado grande.'))
 }
 remove(url)
 const wait=cooldown.get(url)
 if(wait?.until>Date.now())return Promise.reject(wait.e)
 cooldown.delete(url)
 let job=pending.get(url)
 if(!job||job.controller.signal.aborted){
  const controller=new AbortController()
  job={url,controller,ttl,priority,users:0}
  const current=job
  job.promise=new Promise((resolve,reject)=>Object.assign(job,{resolve,reject})).finally(()=>{if(pending.get(url)===current)pending.delete(url)})
  pending.set(url,job)
  if(priority==='foreground')queue.unshift(job);else queue.push(job);pump()
 }else if(priority==='foreground'&&job.priority!==priority&&queue.includes(job)){job.priority=priority;queue.splice(queue.indexOf(job),1);queue.unshift(job);pump()}
 job.users++
 return new Promise((resolve,reject)=>{
  let done=false
  const finish=(fn,value)=>{
   if(done)return;done=true;signal?.removeEventListener('abort',abort);job.users--
   fn(value)
   if(!job.users&&!job.settled)job.controller.abort()
  }
  const abort=()=>finish(reject,cancelled())
  signal?.addEventListener('abort',abort,{once:true})
  job.promise.then(value=>{job.settled=true;value.text.length<=max?finish(resolve,value):finish(reject,Error('Respuesta demasiado grande.'))},e=>{job.settled=true;finish(reject,e)})
 })
}

export function pauseRequests(){for(const job of pending.values())job.controller.abort()}
