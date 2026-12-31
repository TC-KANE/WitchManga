// The same bounded image transport serves reading and offline downloads.
// It never changes the upstream URL or tries to bypass provider restrictions.
const MAX=32*1024*1024
const failure=(message,status=0)=>Object.assign(new Error(message),{status,stage:'imagen'})
const abort=()=>new DOMException('Carga cancelada','AbortError')
const signature=b=>{
 const text=(a,n)=>String.fromCharCode(...b.slice(a,a+n))
 if(b[0]===255&&b[1]===216&&b[2]===255)return 'image/jpeg'
 if(b[0]===137&&text(1,7)==='PNG\r\n\x1a\n')return 'image/png'
 if(text(0,6)==='GIF87a'||text(0,6)==='GIF89a')return 'image/gif'
 if(text(0,4)==='RIFF'&&text(8,4)==='WEBP')return 'image/webp'
 if(text(4,4)==='ftyp'&&/^(avif|avis)$/.test(text(8,4)))return 'image/avif'
 if(text(0,2)==='BM')return 'image/bmp'
 return ''
}
export async function verifiedImage(response,max=MAX){
 if(!response.ok)throw failure(
  [401,403].includes(response.status)?'Acceso restringido por la fuente.':
  response.status===429?'La fuente limitó las consultas. Esperá unos minutos.':
  response.status===404||response.status===410?'La página ya no está disponible.':'La fuente no pudo entregar la imagen.',response.status)
 if(Number(response.headers.get('content-length'))>max)throw failure('La imagen supera el límite de tamaño.')
 const chunks=[];let size=0
 const reader=response.body?.getReader()
 if(reader){
  try{
   while(true){
    const {value,done}=await reader.read()
    if(done)break
    size+=value.length
    if(size>max){await reader.cancel();throw failure('La imagen supera el límite de tamaño.')}
    chunks.push(value)
   }
  }finally{reader.releaseLock()}
 }else{
  const bytes=new Uint8Array(await response.arrayBuffer())
  size=bytes.length;chunks.push(bytes)
 }
 if(!size||size>max)throw failure('Imagen vacía o demasiado grande.')
 const body=new Blob(chunks),type=signature(new Uint8Array(await body.slice(0,16).arrayBuffer()))
 if(!type)throw failure('La fuente no envió una imagen válida.')
 return body.slice(0,size,type)
}
const delay=(ms,signal)=>new Promise((resolve,reject)=>{
 if(signal?.aborted)return reject(abort())
 const cancel=()=>{clearTimeout(timer);reject(abort())}
 const timer=setTimeout(()=>{signal?.removeEventListener('abort',cancel);resolve()},ms)
 signal?.addEventListener('abort',cancel,{once:true})
})
export const refreshable=e=>[404,410].includes(e?.status)
export function createImagePool({fetcher=globalThis.fetch,limit=3,timeout=18000,offline=()=>false,maxImageBytes=MAX,cacheBytes=32*1024*1024,cacheEntries=24}={}){
 let running=0
 const waiting=[],cooldown=new Map(),denied=new Map(),cache=new Map()
 let bytes=0
 const MAX_CACHE=cacheBytes
 function forget(url){const prior=cache.get(url);if(prior){cache.delete(url);bytes-=prior.blob.size}}
 function remember(url,blob){
  if(blob.size>MAX_CACHE/2)return
  forget(url);while(cache.size&& (cache.size>=cacheEntries||bytes+blob.size>MAX_CACHE))forget(cache.keys().next().value)
  cache.set(url,{blob,until:Date.now()+120000});bytes+=blob.size
 }
 const host=url=>{try{const local=new URL(url,'https://reader.invalid');return new URL(local.searchParams.get('url')||local.href).hostname}catch{return ''}}
 function pump(){
  while(running<limit&&waiting.length){
   const job=waiting.shift()
   job.signal?.removeEventListener('abort',job.cancel)
   if(job.signal?.aborted){job.reject(abort());continue}
   running++
   run(job).then(job.resolve,job.reject).finally(()=>{running--;pump()})
  }
 }
 async function run(job){
  for(let attempt=0;;attempt++){
   if(job.signal?.aborted)throw abort()
   if(offline())throw failure('Modo sin conexión.')
   const domain=host(job.url)
   if(cooldown.get(domain)>Date.now())throw failure('La fuente limitó las consultas. Esperá unos minutos.',429)
   const refusal=denied.get(job.url)
   if(refusal?.until>Date.now())throw refusal.error
   if(refusal)denied.delete(job.url)
   const prior=cache.get(job.url)
   if(!job.force&&prior?.until>Date.now()){
    cache.delete(job.url);cache.set(job.url,prior);return prior.blob
   }
   forget(job.url)
   const ctrl=new AbortController()
   const cancel=()=>ctrl.abort()
   job.signal?.addEventListener('abort',cancel,{once:true})
   const timer=setTimeout(cancel,timeout)
   try{
    const blob=await verifiedImage(await fetcher(job.url,{signal:ctrl.signal,cache:attempt||job.force?'reload':'default'}),maxImageBytes)
    if(job.signal?.aborted)throw abort()
    remember(job.url,blob)
    return blob
   }catch(e){
    if(job.signal?.aborted)throw abort()
    if(e&&typeof e==='object'){e.stage||='imagen';e.requestHost=domain}
    if([401,403].includes(e?.status)){
     if(denied.size>=96)denied.delete(denied.keys().next().value)
     denied.set(job.url,{error:e,until:Date.now()+120000})
    }
    if(e?.status===429&&domain){if(cooldown.size>=64)cooldown.delete(cooldown.keys().next().value);cooldown.set(domain,Date.now()+60000)}
    // Never retry authentication, restrictions, rate limits, or invalid bytes.
    const retryable=e?.name==='AbortError'||e instanceof TypeError||[408,500,502,503,504].includes(e?.status)
    if(attempt||!retryable||job.noRetry)throw e
   }finally{
    clearTimeout(timer);job.signal?.removeEventListener('abort',cancel)
   }
   await delay(350,job.signal)
  }
 }
 return {
  load(url,{signal,priority=false,force=false,noRetry=false}={}){
   return new Promise((resolve,reject)=>{
    if(signal?.aborted)return reject(abort())
    const job={url,signal,force,noRetry,resolve,reject}
    job.cancel=()=>{const at=waiting.indexOf(job);if(at>=0){waiting.splice(at,1);reject(abort())}}
    signal?.addEventListener('abort',job.cancel,{once:true})
    if(priority)waiting.unshift(job);else waiting.push(job)
    pump()
   })
  }
 }
}
