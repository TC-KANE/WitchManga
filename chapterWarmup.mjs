// One upcoming chapter only, with a short-lived in-memory raster. No disk
// persistence and no second request when the warmed element is handed over.
const abortError=()=>new DOMException('Carga cancelada','AbortError')
export function createChapterWarmup({loadPages,makeImage,loadImage,promote,release,now=()=>Date.now(),ttl=90000,maxBytes=24*1024*1024}){
 let next
 const same=(e,key)=>e?.key===key
 function dispose(e){
  if(!e||e.disposed)return
  e.disposed=true;clearTimeout(e.timer);e.controller.abort()
  if(e.img){release(e.img);e.img=null}
 }
 function clear(){const e=next;next=null;dispose(e)}
 function start(key,b,c,allow){
  if(same(next,key)&&next.until>now())return
  clear()
  const e=next={key,controller:new AbortController(),until:now()+ttl}
  e.timer=setTimeout(()=>{if(next===e)clear()},ttl)
  // Fetch public metadata at background priority; wait for it to be ready
  // before requesting the first image. User navigation never waits in a
  // background metadata queue: it can make a foreground consumer instead.
  e.task=Promise.resolve().then(()=>e.disposed?null:loadPages(b,c,allow,{signal:e.controller.signal,priority:'background'})).then(panels=>{
   if(e.disposed||!panels?.length||e.until<=now())return
   e.panels=panels
   if(e.claimed||panels.uncertain||typeof panels[0]!=='string')return
   const img=e.img=makeImage(panels[0]);e.src=panels[0]
   e.imageTask=Promise.resolve().then(()=>loadImage(img,e.src,e.controller.signal)).then(result=>{
    if(e.disposed)throw abortError()
    if(!e.claimed&&result.naturalWidth*result.naturalHeight*4>maxBytes){release(result);e.img=null;return null}
    return result
   })
   // The later foreground consumer may inspect and handle the original error.
   e.imageTask.catch(()=>{})
  }).catch(error=>{e.error=error})
 }
 function claim(key){
  if(!same(next,key)||next.until<=now()){clear();return null}
  const e=next;next=null;e.claimed=true;clearTimeout(e.timer)
  return {
   panels:e.panels,
   async take(src,signal){
    if(e.disposed||signal?.aborted)throw abortError()
    if(!e.img||e.src!==src||!e.imageTask)return null
    promote(e.img)
    const stop=()=>dispose(e)
    signal?.addEventListener('abort',stop,{once:true})
    try{
     const img=await e.imageTask
     if(e.disposed||signal?.aborted)throw abortError()
     if(img)e.img=null
     return img
    }finally{signal?.removeEventListener('abort',stop)}
   },
   dispose:()=>dispose(e)
  }
 }
 return {start,claim,clear}
}
