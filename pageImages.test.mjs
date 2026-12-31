import test from 'node:test'
import assert from 'node:assert/strict'
import {verifiedImage,createImagePool,refreshable} from './pageImages.mjs'
import {createCoverLoader} from './coverLoader.mjs'
const png=Uint8Array.from([137,80,78,71,13,10,26,10,0,0,0,0])
const good=()=>new Response(png,{headers:{'content-type':'application/octet-stream'}})
test('identifies legitimate images even with incorrectly declared MIME; rejects HTML and oversized data',async()=>{
 assert.equal((await verifiedImage(good())).type,'image/png')
 await assert.rejects(verifiedImage(new Response('<html>maintenance</html>',{headers:{'content-type':'image/jpeg'}})),/imagen válida/)
 await assert.rejects(verifiedImage(good(),8),/límite/)
 await assert.rejects(verifiedImage(new Response(null)),/vacía/)
})
test('bounded concurrency and independent successes',async()=>{
 let active=0,peak=0
 const pool=createImagePool({limit:2,fetcher:async()=>{
  peak=Math.max(peak,++active);await new Promise(r=>setTimeout(r,12));active--;return good()
 }})
 const blobs=await Promise.all(Array.from({length:8},(_,i)=>pool.load('https://example.test/'+i)))
 assert.equal(blobs.length,8);assert.equal(peak,2)
})
test('transient failures retry once; revoked and rate-limited pages do not retry',async()=>{
 let attempts=0
 const pool=createImagePool({fetcher:async()=>++attempts===1?new Response('',{status:503}):good()})
 assert.equal((await pool.load('https://example.test/x')).type,'image/png')
 assert.equal(attempts,2)
 for(const status of [401,403,404,410,429]){
  let n=0
  const pool=createImagePool({fetcher:async()=>{n++;return new Response('',{status})}})
  await assert.rejects(pool.load('https://example.test/x'),e=>e.status===status&&refreshable(e)===[404,410].includes(status))
  assert.equal(n,1)
 }
})
test('cancellation and offline do not fetch obsolete work',async()=>{
 let hits=0
 const pool=createImagePool({limit:1,fetcher:async()=>{hits++;await new Promise(r=>setTimeout(r,25));return good()}})
 const first=pool.load('https://example.test/1')
 const ctrl=new AbortController()
 const second=pool.load('https://example.test/2',{signal:ctrl.signal})
 ctrl.abort()
 await assert.rejects(second,{name:'AbortError'});await first
 assert.equal(hits,1)
 const offline=createImagePool({offline:()=>true,fetcher:()=>{throw Error('unexpected fetch')}})
 await assert.rejects(offline.load('https://example.test/1'),/sin conexión/)
})

test('denied images identify image stage and actual image host, without retrying',async()=>{
 let hits=0
 const pool=createImagePool({fetcher:async()=>{hits++;return new Response('',{status:403})}})
 await assert.rejects(pool.load('/web?url='+encodeURIComponent('https://img.example.test/opaque.png')+'&image=1'),e=>e.stage==='imagen'&&e.requestHost==='img.example.test'&&e.status===403)
 assert.equal(hits,1)
})

test('cover requests are deduplicated, bounded to two at once and denied images cool down',async()=>{
 let active=0,peak=0,hits=0,denials=0
 const load=createCoverLoader({fetcher:async url=>{
  active++;hits++;peak=Math.max(peak,active);await new Promise(r=>setTimeout(r,8));active--
  if(url.endsWith('/blocked')){denials++;return new Response('',{status:403})}
  return good()
 }})
 await Promise.all([load('https://example.test/cover'),load('https://example.test/cover'),...Array.from({length:8},(_,i)=>load('https://example.test/'+i))])
 assert.equal(hits,9);assert.equal(peak,2)
 await load('https://example.test/cover');assert.equal(hits,9)
 await assert.rejects(load('https://example.test/blocked'),e=>e.status===403)
 await assert.rejects(load('https://example.test/blocked'),e=>e.status===403)
 assert.equal(denials,1)
})

test('a denied image remains denied during the same session, even on manual refresh',async()=>{
 let hits=0
 const pool=createImagePool({fetcher:async u=>{hits++;return u.endsWith('blocked')?new Response('',{status:403}):good()}})
 await assert.rejects(pool.load('https://img.example.test/blocked'),e=>e.status===403)
 await assert.rejects(pool.load('https://img.example.test/blocked',{force:true}),e=>e.status===403)
 assert.equal(hits,1)
 // Do not mark otherwise accessible images on this host as denied.
 assert.equal((await pool.load('https://img.example.test/public')).type,'image/png')
 assert.equal(hits,2)
})
