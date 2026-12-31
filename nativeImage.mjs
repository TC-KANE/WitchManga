// The embedded browser displays the original raster via the existing guarded
// same-origin transport. This is not a new network route or an access fallback.
// Only offline downloads need a binary copy; online reading does not.
const cancelled=()=>new DOMException('Carga cancelada','AbortError')
export function imageStatusError(status,host){
 const code=!status?'IMAGE_UNCONFIRMED':undefined
 const message=[401,403].includes(status)?'Acceso restringido por la fuente.':status===429?'La fuente limitó las consultas. Esperá unos minutos.':[404,410].includes(status)?'La imagen ya no está disponible.':status===413?'La imagen supera el límite de tamaño.':status===415?'La fuente no entregó una imagen de lectura válida.':status?'La fuente no pudo entregar la imagen.':'El motor web no pudo mostrar la imagen. No se pudo confirmar la respuesta del servidor.'
 return Object.assign(Error(message),{status,code,stage:'imagen',requestHost:host})
}
export function createNativeImages({offline=()=>false,limit=4,backgroundLimit=2,timeout=22000,now=Date.now,statusFor=(url,start)=>{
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
  const until=now()+([401,403,429].includes(e.status)||e.code==='IMAGE_UNCONFIRMED'?120000:15000)
  if(failures.size>=128)failures.delete(failures.keys().next().value)
  failures.set(url,{until,error:e})
  if(e.status===429){if(cooldown.size>=64)cooldown.delete(cooldown.keys().next().value);cooldown.set(host(url),{until,error:e})}
 }
 function pump(){
  while(running<limit){
   const at=queue.findIndex(x=>!x.background||background<backgroundLimit)
   if(at<0)break
   const job=queue.splice(at,1)[0]
   job.signal?.removeEventListener('abort',job.cancel)
   if(job.signal?.aborted){job.reject(cancelled());continue}
   running++;if(job.background)background++
   run(job).then(job.resolve,job.reject).finally(()=>{running--;if(job.background)background--;pump()})
  }
 }
 async function run({img,url,signal,guard,force}){
  if(offline()||!guard())throw cancelled()
  const prior=failure(url)
  if(prior&&!(force&&[404,408,410,500,502,503,504].includes(prior.status)))throw prior
  const start=performance.now()
  try{
   await new Promise((resolve,reject)=>{
    let done=false,timer
    const finish=(fn,value)=>{
     if(done)return;done=true;clearTimeout(timer)
     img.removeEventListener('load',loaded);img.removeEventListener('error',failed)
     signal?.removeEventListener('abort',abort);fn(value)
    }
    const abort=()=>{finish(reject,cancelled());img.removeAttribute('src')}
    const loaded=()=>img.naturalWidth?finish(resolve,img):failed()
    // Timing data can be delivered just after an image's error event.
    const failed=()=>setTimeout(()=>{const status=statusFor(url,start);finish(reject,imageStatusError(status>=400?status:0,host(url)))},0)
    img.addEventListener('load',loaded,{once:true});img.addEventListener('error',failed,{once:true})
    signal?.addEventListener('abort',abort,{once:true})
    timer=setTimeout(()=>{finish(reject,imageStatusError(0,host(url)));img.removeAttribute('src')},timeout)
    img.src=url
    if(img.complete&&img.naturalWidth)loaded()
   })
   if(signal?.aborted||!guard())throw cancelled()
   failures.delete(url);return img
  }catch(e){note(url,e);throw e}
 }
 return {
  failure,
  load(img,url,{signal,guard=()=>true,background=false,force=false}={}){
   if(signal?.aborted)return Promise.reject(cancelled())
   return new Promise((resolve,reject)=>{
    const job={img,url,signal,guard,background,force,resolve,reject}
    job.cancel=()=>{const index=queue.indexOf(job);if(index>=0){queue.splice(index,1);reject(cancelled())}}
    signal?.addEventListener('abort',job.cancel,{once:true})
    if(background)queue.push(job);else queue.unshift(job)
    pump()
   })
  }
 }
}
