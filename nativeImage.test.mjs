import test from 'node:test'
import assert from 'node:assert/strict'
import {createNativeImages} from './nativeImage.mjs'

globalThis.location={href:'https://reader.invalid/'}
class Picture extends EventTarget{
 naturalWidth=0
 requests=0
 constructor(result){super();this.result=result}
 set src(v){this.url=v;this.requests++;setTimeout(()=>{
  this.naturalWidth=this.result==='load'?500:0
  this.dispatchEvent(new Event(this.result))
 },1)}
 get src(){return this.url}
 removeAttribute(){this.url=''}
}
const route='/web?url=https%3A%2F%2Fimages.example%2Fpage.png&image=1'
test('embedded browser receives the original guarded image URL, no blob construction',async()=>{
 const pool=createNativeImages(),img=new Picture('load')
 assert.equal(await pool.load(img,route),img)
 assert.equal(img.src,route);assert.equal(img.naturalWidth,500);assert.equal(img.requests,1)
})
test('known 403 is preserved; a new image cannot repeat the denial',async()=>{
 const pool=createNativeImages({statusFor:()=>403}),img=new Picture('error'),next=new Picture('load')
 await assert.rejects(pool.load(img,route),e=>e.status===403&&e.requestHost==='images.example')
 await assert.rejects(pool.load(next,route,{force:true}),e=>e.status===403)
 assert.equal(next.requests,0)
})
test('unknown browser failure does not trigger a new request or fabricate HTTP status',async()=>{
 const pool=createNativeImages({statusFor:()=>0}),img=new Picture('error'),next=new Picture('load')
 await assert.rejects(pool.load(img,route),e=>e.status===0&&e.code==='IMAGE_UNCONFIRMED')
 await assert.rejects(pool.load(next,route,{force:true}),e=>e.code==='IMAGE_UNCONFIRMED')
 assert.equal(next.requests,0)
})
test('queued background covers cannot outlive an invalidated card or block foreground',async()=>{
 const pool=createNativeImages({limit:1,backgroundLimit:1})
 const first=new Picture('load'),stale=new Picture('load'),reader=new Picture('load')
 const a=pool.load(first,route,{background:true})
 const b=pool.load(stale,route,{background:true,guard:()=>false})
 const c=pool.load(reader,route)
 await a; await c;await assert.rejects(b,{name:'AbortError'})
 assert.equal(stale.requests,0)
})

test('manual retry of a known missing image is allowed after ordinary recovery',async()=>{
 const pool=createNativeImages({statusFor:()=>404}),img=new Picture('error'),next=new Picture('load')
 await assert.rejects(pool.load(img,route),e=>e.status===404)
 await assert.rejects(pool.load(next,route),e=>e.status===404)
 assert.equal(next.requests,0)
 await pool.load(next,route,{force:true})
 assert.equal(next.requests,1);assert.equal(next.naturalWidth,500);assert.equal(pool.failure(route),undefined)
})

test('confirmed temporary HTTP failure retries once, same URL, and recovers',async()=>{
 const pool=createNativeImages({statusFor:()=>503,retryDelay:1}),img=new Picture('error')
 img.addEventListener('error',()=>{img.result='load'},{once:true})
 await pool.load(img,route)
 assert.equal(img.requests,2);assert.equal(img.src,route);assert.equal(img.naturalWidth,500)
})
test('unknown failure has no automatic retry; explicit same URL can recover after cooldown',async()=>{
 let clock=0
 const pool=createNativeImages({statusFor:()=>0,now:()=>clock}),img=new Picture('error'),next=new Picture('load')
 await assert.rejects(pool.load(img,route),e=>e.code==='IMAGE_UNCONFIRMED')
 assert.equal(img.requests,1)
 await assert.rejects(pool.load(next,route,{force:true}),e=>e.code==='IMAGE_UNCONFIRMED')
 clock=31000
 await pool.load(next,route,{force:true})
 assert.equal(next.requests,1)
})
test('active page outranks preloads and covers; preloads retain FIFO order',async()=>{
 const pool=createNativeImages({limit:1}),seen=[]
 class Tracked extends Picture{
  constructor(label){super('load');this.label=label}
  set src(v){seen.push(this.label);super.src=v}
  get src(){return super.src}
 }
 const jobs=['running','preload1','cover','preload2','visible','preload3'].map(label=>new Tracked(label))
 const [a,b,c,d,e,f]=jobs
 const tasks=[pool.load(a,route),pool.load(b,route),pool.load(c,route,{background:true}),pool.load(d,route),pool.load(e,route),pool.load(f,route)]
 pool.promote(e)
 await Promise.all(tasks)
 assert.deepEqual(seen,['running','visible','preload1','preload2','preload3','cover'])
})
test('timeout reads a known denial without retry and keeps denial sticky',async()=>{
 class Silent extends Picture{set src(v){this.url=v;this.requests++}get src(){return this.url}}
 const pool=createNativeImages({timeout:4,statusFor:()=>403}),img=new Silent('error')
 await assert.rejects(pool.load(img,route),e=>e.status===403)
 await assert.rejects(pool.load(img,route,{force:true}),e=>e.status===403)
 assert.equal(img.requests,1)
})
test('cancel while waiting for transient retry prevents a second request',async()=>{
 const pool=createNativeImages({statusFor:()=>502,retryDelay:100}),img=new Picture('error'),ctrl=new AbortController()
 const promise=pool.load(img,route,{signal:ctrl.signal})
 setTimeout(()=>ctrl.abort(),10)
 await assert.rejects(promise,{name:'AbortError'})
 assert.equal(img.requests,1)
})

test('next chapter warmup yields to visible panels and outranks queued covers',async()=>{
 const pool=createNativeImages({limit:1,backgroundLimit:1}),seen=[]
 class Trace extends Picture{
  constructor(label){super('load');this.label=label}
  set src(value){seen.push(this.label);super.src=value}
  get src(){return super.src}
 }
 const a=new Trace('active'),cover=new Trace('cover'),next=new Trace('next'),visible=new Trace('visible')
 const jobs=[pool.load(a,route),pool.load(cover,route,{background:true}),pool.load(next,route,{background:true,priority:true}),pool.load(visible,route,{priority:true})]
 await Promise.all(jobs)
 assert.deepEqual(seen,['active','visible','next','cover'])
})
