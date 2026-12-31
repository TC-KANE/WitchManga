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
