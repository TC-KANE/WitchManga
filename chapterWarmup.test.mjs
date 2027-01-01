import test from 'node:test'
import assert from 'node:assert/strict'
import {createChapterWarmup} from './chapterWarmup.mjs'
const tick=()=>new Promise(r=>setImmediate(r))
const pages=['web:https://cdn.example/1.png','web:https://cdn.example/2.png']
function fixture(options={}){
 const calls=[],released=[]
 const warm=createChapterWarmup({loadPages:async(b,c,allow,ctx)=>{calls.push(['pages',c.id,ctx.priority]);return pages},makeImage:src=>({src,naturalWidth:600,naturalHeight:900}),loadImage:async(img,src)=>{calls.push(['image',src]);return img},promote:img=>calls.push(['promote',img.src]),release:img=>released.push(img),ttl:2000,...options})
 return {warm,calls,released}
}
test('warm next chapter once and transfer exactly the original decoded image',async()=>{
 const {warm,calls,released}=fixture()
 warm.start('a',{}, {id:'2'},false);warm.start('a',{}, {id:'2'},false)
 await tick()
 const claim=warm.claim('a');assert.deepEqual(claim.panels,pages)
 const img=await claim.take(pages[0]);assert.equal(img.src,pages[0])
 claim.dispose()
 assert.deepEqual(calls,[['pages','2','background'],['image',pages[0]],['promote',pages[0]]])
 assert.equal(released.length,0)
})
test('early navigation does not wait on a background metadata query or launch a duplicate raster',async()=>{
 let finish
 const {warm,calls}=fixture({loadPages:()=>new Promise(r=>finish=r)})
 warm.start('a',{}, {id:'2'},false);await tick()
 const claim=warm.claim('a');assert.equal(claim.panels,undefined)
 finish(pages);await tick()
 assert.equal(await claim.take(pages[0]),null);assert.equal(calls.length,0)
 claim.dispose()
})
test('cancel and switches release the one obsolete raster; no cross-chapter reuse',async()=>{
 const {warm,released}=fixture()
 warm.start('a',{}, {id:'2'},false);await tick()
 assert.equal(warm.claim('different'),null);assert.equal(released.length,1)
 warm.start('b',{}, {id:'4'},false);await tick();warm.clear();assert.equal(released.length,2)
})
test('uncertain lists and large decoded rasters are not kept in memory',async()=>{
 const uncertain=Object.assign([...pages],{uncertain:true})
 let f=fixture({loadPages:async()=>uncertain});f.warm.start('a',{}, {id:'2'},false);await tick()
 const c=f.warm.claim('a');assert.equal(await c.take(pages[0]),null);c.dispose()
 f=fixture({maxBytes:1});f.warm.start('a',{}, {id:'2'},false);await tick()
 assert.equal(f.released.length,1)
 const d=f.warm.claim('a');assert.equal(await d.take(pages[0]),null);d.dispose()
})
test('a blocked image passes through its real error; cancellation releases its node',async()=>{
 const denied=Object.assign(Error('denied'),{status:403})
 const {warm,released}=fixture({loadImage:async()=>{throw denied}})
 warm.start('a',{}, {id:'2'},false);await tick()
 const c=warm.claim('a');await assert.rejects(c.take(pages[0]),e=>e===denied)
 c.dispose();assert.equal(released.length,1)
})
