import test from 'node:test'
import assert from 'node:assert/strict'
import {MetadataCache,bookMetadata,profileDB} from './core/cache.mjs'
import {SourceEngine} from './core/engine.mjs'
import {useContext,isOffline} from './core/policy.mjs'
const book={url:'https://example.test/title/atlas',ref:'atlas',source:'Native',title:'Atlas',kind:'Manga',description:'A novel',notes:[{private:'secret'}],positions:{a:{page:4}},offline:{a:{hash:'private'}}}
const chapter={id:'first',label:'Chapter 1',number:1,lang:'en',credit:'Source'}
function fixture(){
 let clock=1000,offline=false,hits=0,fail=null,delay=0,other=0
 const cache=new MetadataCache({indexedDB:null,now:()=>clock,fresh:100,stale:1000})
 const native={id:'Native',match:x=>x.url.includes('example.test'),resolve:async()=>[{...book}],paginated:true,chapters:async(b,ctx)=>{hits++;if(delay)await new Promise(r=>setTimeout(r,delay));if(fail)throw fail;return Object.assign([{...chapter}, {...chapter,id:'wrong-language',lang:'es'},{...chapter}],{more:ctx.offset===0})},pages:async()=>['https://example.test/page.jpg']}
 const web={id:'Web',match:()=>true,resolve:async()=>{other++;return [{...book,source:'Web'}]},chapters:async()=>{other++;return []}}
 const publisher={id:'Publisher',match:x=>x.url.includes('publisher.test'),resolve:async x=>[{...x,source:'Web',externalOnly:true}],chapters:async()=>[]}
 const safeURL=x=>typeof x==='string'&&/^https:\/\/[a-z0-9.-]+\//.test(x)
 const context=useContext('en',false,{offset:0,order:'desc'})
 const core=new SourceEngine({adapters:[publisher,native,web],cache,isOffline:()=>offline,safeURL,contentRestricted:(b,c)=>!c.adult&&b.adult,title:(u,a,b)=>a||b||'Atlas'})
 return {core,cache,context,get hits(){return hits},get other(){return other},offline:v=>offline=v,fail:v=>fail=v,delay:v=>delay=v,tick:n=>clock+=n}
}
test('adapter identity, publisher precedence, and no false fallthrough',async()=>{
 const f=fixture(),{core,context}=f
 assert.equal((await core.resolve({url:book.url},context))[0].source,'Native')
 await assert.rejects(core.chapters({...book,source:'Unknown'},context),/no compatible/)
 assert.deepEqual(await core.chapters({...book,url:'https://publisher.test/title'},context),[])
 await assert.rejects(core.pages({...book,url:'https://publisher.test/title'},chapter,context),/lectura interna/)
 assert.equal(f.other,0)
})
test('coalescing, fresh cache, and forced refresh',async()=>{
 const f=fixture();f.delay(10)
 const [a,b]=await Promise.all([f.core.chapters({...book},f.context),f.core.chapters({...book},f.context)])
 assert.equal(a.length,1);assert.equal(b.length,1);assert.equal(a.more,true);assert.equal(f.hits,1)
 await f.core.chapters({...book},f.context);assert.equal(f.hits,1)
 await f.core.chapters({...book},{...f.context,force:true});assert.equal(f.hits,2)
})
test('offline consults cache, no adapter transport, never reports verified coverage',async()=>{
 const f=fixture();await f.core.chapters({...book},f.context)
 f.offline(true);const [cached]=await f.core.resolve({url:book.url},f.context)
 const rows=await f.core.chapters(cached,f.context)
 assert.equal(rows.stale,true);assert.equal(rows.length,1)
 assert.equal((await f.core.localBooks(f.context)).length,1)
 await assert.rejects(f.core.pages(book,chapter,f.context),/sin conexión/)
 await assert.rejects(f.core.chapters({...book,ref:'missing'},f.context),/sin conexión/)
 assert.equal(f.hits,1)
})
test('stale fallback on 403, no parser fallback or invented chapters',async()=>{
 const f=fixture();await f.core.chapters({...book},f.context);f.tick(200)
 f.fail(Object.assign(Error('El sitio restringió el acceso'),{status:403}))
 assert.equal((await f.core.chapters({...book},f.context)).stale,true)
 assert.equal(f.other,0)
 f.tick(1100);await assert.rejects(f.core.chapters({...book},f.context),/restringió/)
})
test('cache is scoped to language, adult filter, order and pagination',async()=>{
 const f=fixture();await f.core.chapters({...book},f.context)
 await f.core.chapters({...book},{...f.context,offset:100})
 await f.core.chapters({...book},{...f.context,order:'asc'})
 await f.core.chapters({...book},{...f.context,adult:true})
 assert.equal(f.hits,4)
 f.offline(true)
 await assert.rejects(f.core.chapters({...book},{...f.context,lang:'es'}),/sin conexión/)
 await assert.rejects(f.core.chapters({...book,adult:true},f.context),/restringido/)
 await f.core.clear({adultOnly:true})
 await assert.rejects(f.core.chapters({...book},{...f.context,adult:true}),/sin conexión/)
 assert.equal((await f.core.chapters({...book},f.context)).length,1)
})
test('only metadata, never downloaded pages or private progress; clearing metadata does not mutate book',async()=>{
 const f=fixture();await f.core.chapters({...book},f.context)
 const [row]=await f.cache.list()
 assert.doesNotMatch(JSON.stringify(row),/secret|private|positions|offline/)
 assert.equal(bookMetadata(book).title,'Atlas')
 await f.core.clear();assert.equal((await f.cache.stats()).entries,0);assert.equal(book.positions.a.page,4)
})
test('cache bounded by size and retention',async()=>{
 let now=0
 const c=new MetadataCache({indexedDB:null,now:()=>++now,limit:2,bytes:50000,stale:100})
 for(let i=0;i<4;i++)await c.put('key'+i,book,[chapter],useContext('en',false))
 assert.equal((await c.list()).length,2);assert.equal(await c.get('key0'),null)
})
test('pages reject external, unavailable and restricted chapters',async()=>{
 const f=fixture()
 for(const change of [{external:'https://other.test/c'},{inferred:true},{locked:true}])await assert.rejects(f.core.pages(book,{...chapter,...change},f.context),/lectura interna/)
 await assert.rejects(f.core.pages({...book,adult:true},chapter,f.context),/restringido/)
 assert.deepEqual(await f.core.pages(book,chapter,f.context),['https://example.test/page.jpg'])
})
test('profile namespace matches original library profile',()=>{
 globalThis.window={localStorage:{getItem:()=>null}};assert.match(profileDB(),/:main$/)
 window.localStorage.getItem=()=> 'secondary';assert.match(profileDB(),/:secondary$/)
 delete globalThis.window
})
test('unconfirmed page lists retain their status on cache hits',async()=>{
 const {core,context}=fixture()
 let hits=0
 core.byId.get('Native').pages=async()=>{hits++;return Object.assign(['https://example.test/panel.png'],{uncertain:true})}
 const first=await core.pages(book,chapter,context)
 const second=await core.pages(book,chapter,context)
 assert.equal(first.uncertain,true);assert.equal(second.uncertain,true);assert.equal(hits,1)
})
