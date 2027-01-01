// Display original rasters through the guarded same-origin transport.
// Online reading never constructs blobs and never changes upstream URLs.
const cancelled=()=>new DOMException('Carga cancelada','AbortError')
const TRANSIENT=[408,500,502,503,504]
export function imageStatusError(status,host){
 const code=!status?'IMAGE_UNCONFIRMED':undefined
 const message=[401,403].includes(status)?'Acceso restringido por la fuente.':status===429?'La fuente limitó las consultas. Esperá unos minutos.':[404,410].includes(status)?'La imagen ya no está disponible.':status===413?'La imagen supera el límite de tamaño.':status===415?'La fuente no entregó una imagen de lectura válida.':status?'La fuente no pudo entregar la imagen.':'No se pudo mostrar la imagen. Esperá unos segundos antes de reintentar.'
 return Object.assign(Error(message),{status,code,stage:'imagen',requestHost:host})
}
export function createNativeImages({offline=()=>false,limit=4,backgroundLimit=2,timeout=35000,retryDelay=500,now=()=>Date.now(),statusFor=(url,start)=>{
 try{const address=new URL(url,location.href).searchParams.get('url');const native=globalThis.WitchDevice?.imageStatus?.(address,performance.timeOrigin+start);if(native)return native}catch{}
 const entries=performance.getEntriesByName(new URL(url,location.href).href,'resource')
 return entries.filter(e=>e.startTime>=start-1).at(-1)?.responseStatus||0
}}={}){
 let running=0,background=0
 const queue=[],failures=new Map(),cooldown=new Map()
 const host=url=>{try{return new URL(new URL(url,location.href).searchParams.get('url')).hostname}catch{return ''}}
 const failure=url=>{
  const key=host(url),rate=cooldown.get(key),cached=failures.get(url)
  if(rate?.until>now())return rate.error
  if(cached?.until>now())return cached.error
  failures.delete(url);cooldown.delete(key)
 }
 function note(url,e){
  if(e.name==='AbortError')return
  const until=now()+([401,403,429].includes(e.status)?120000:e.code==='IMAGE_UNCONFIRMED'?30000:15000)
  if(failures.size>=128)failures.delete(failures.keys().next().value)
  failures.set(url,{until,error:e})
  if(e.status===429){if(cooldown.size>=64)cooldown.delete(cooldown.keys().next().value);cooldown.set(host(url),{until,error:e})}
 }
 function pump(){
  while(running<limit){
   // Visible pages first; other reading pages before covers. FIFO within each
   // class avoids reversing a long vertical chapter while it scrolls.
   let at=queue.findIndex(x=>!x.background&&x.priority)
   if(at<0)at=queue.findIndex(x=>!x.background)
   if(at<0&&background<backgroundLimit)at=queue.findIndex(x=>x.background&&x.priority)
   if(at<0&&background<backgroundLimit)at=queue.findIndex(x=>x.background)
   if(at<0)break
   const job=queue.splice(at,1)[0]
   job.signal?.removeEventListener('abort',job.cancel)
   if(job.signal?.aborted){job.reject(cancelled());continue}
   running++;if(job.background)background++
   run(job).then(job.resolve,job.reject).finally(()=>{running--;if(job.background)background--;pump()})
  }
 }
 function wait(signal){
  return new Promise((resolve,reject)=>{
   if(signal?.aborted)return reject(cancelled())
   const stop=()=>{clearTimeout(timer);reject(cancelled())}
   const timer=setTimeout(()=>{signal?.removeEventListener('abort',stop);resolve()},retryDelay)
   signal?.addEventListener('abort',stop,{once:true})
  })
 }
 function raster({img,url,signal}){
  const start=performance.now()
  return new Promise((resolve,reject)=>{
   let done=false,timer,reportTimer
   const finish=(fn,value)=>{
    if(done)return;done=true;clearTimeout(timer);clearTimeout(reportTimer)
    img.removeEventListener('load',loaded);img.removeEventListener('error',failed)
    signal?.removeEventListener('abort',abort);fn(value)
   }
   const abort=()=>{finish(reject,cancelled());img.removeAttribute('src')}
   const loaded=()=>img.naturalWidth?finish(resolve,img):failed()
   const report=()=>{
    let status=0
    try{status=statusFor(url,start)}catch{}
    finish(reject,imageStatusError(status>=400?status:0,host(url)))
    img.removeAttribute('src')
   }
   // Give resource timing a chance to become available after image errors.
   const failed=()=>{reportTimer=setTimeout(report,0)}
   img.addEventListener('load',loaded,{once:true});img.addEventListener('error',failed,{once:true})
   signal?.addEventListener('abort',abort,{once:true})
   timer=setTimeout(report,timeout)
   img.src=url
   if(img.complete&&img.naturalWidth)loaded()
  })
 }
 async function run(job){
  const {img,url,signal,guard,force,background}=job
  if(offline()||!guard()||signal?.aborted)throw cancelled()
  const prior=failure(url)
  if(prior&&!(force&&[404,410,...TRANSIENT].includes(prior.status)))throw prior
  for(let attempt=0;;attempt++){
   if(offline()||!guard()||signal?.aborted)throw cancelled()
   if(attempt&&failure(url)?.status===429)throw failure(url)
   try{
    await raster(job)
    if(signal?.aborted||!guard())throw cancelled()
    failures.delete(url);return img
   }catch(e){
    if(signal?.aborted||!guard())throw cancelled()
    // One retry only for confirmed transient HTTP errors on reading pages.
    // A denial, rate limit, malformed image or unknown HTTP response is never
    // automatically retried or sent through a different route.
    if(!attempt&&!background&&TRANSIENT.includes(e.status)){
     await wait(signal);continue
    }
    note(url,e);throw e
   }
  }
 }
 return {
  failure,
  promote(img,{foreground=false}={}){
   const job=queue.find(x=>x.img===img)
   if(job){if(foreground)job.background=false;if(!job.background)job.priority=true;pump()}
  },
  load(img,url,{signal,guard=()=>true,background=false,priority=false,force=false}={}){
   if(signal?.aborted)return Promise.reject(cancelled())
   return new Promise((resolve,reject)=>{
    const job={img,url,signal,guard,background,priority,force,resolve,reject}
    job.cancel=()=>{const index=queue.indexOf(job);if(index>=0){queue.splice(index,1);reject(cancelled())}}
    signal?.addEventListener('abort',job.cancel,{once:true})
    queue.push(job)
    pump()
   })
  }
 }
}
