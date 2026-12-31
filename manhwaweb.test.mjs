import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
const data=await build({stdin:{resolveDir:process.cwd(),contents:"export * from './core/providers/manhwaweb';export * from './core/engine.mjs';export * from './core/cache.mjs';export * from './catalog'"},bundle:true,write:false,format:'esm'})
const storage=new Map()
globalThis.localStorage={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)}
const {manhwaWebAdapter,manhwaWebSearch,manhwaWebPoster,SourceEngine,MetadataCache,autoSource}=await import('data:text/javascript;base64,'+Buffer.from(data.outputFiles[0].text).toString('base64'))
const ctx={lang:'es',adult:false,term:'Atlas',saver:true}
test('public API search, detail variants, ordered pages, legacy migration, restriction',async()=>{
 let calls=[]
 const old=globalThis.fetch
 globalThis.fetch=async raw=>{
  const u=new URL(new URL(raw,'https://reader.test').searchParams.get('url'));calls.push(u)
  assert.equal(u.hostname,'api.manhwaweb.com')
  let body
  if(u.pathname==='/manhwa/library'){
   assert.equal(u.searchParams.get('buscar'),'Atlas');assert.equal(u.searchParams.get('erotico'),'no')
   body={data:[{real_id:'atlas',the_real_name:'Atlas',_imagen:'https://cdn.test/cover.png'},{real_id:'other',the_real_name:'Other',adult:true}],next:false}
  }else if(u.pathname==='/manhwa/see/atlas'){
   body={real_id:'atlas',_id:'abc',name_esp:'Atlas',chapters:[{chapter:2,versions:[{link:'/leer/abc/version-2',create:2}]},{chapter:1,versions:[{link:'/leer/abc/version-1',create:1},{link:'/leer/abc/not-released'}]}]}
  }else if(u.pathname==='/chapters/see_new/version-1'){
   body={img:['https://cdn.test/1.png','https://cdn.test/2.png']}
  }else if(u.pathname==='/chapters/see_new/version-2'){return new Response('',{status:403})}
  else throw Error(u.pathname)
  return new Response(JSON.stringify(body),{status:200})
 }
 try{
  assert.equal(autoSource('lectorxd.com'),false);assert.equal(autoSource('olympusxyz.com'),false)
  assert.equal(autoSource('www.manhwaweb.com'),true)
  const [hit,...extra]=await manhwaWebSearch(ctx);assert.equal(extra.length,0)
  assert.equal(hit.source,'ManhwaWeb')
  const [book,chapters]=await manhwaWebAdapter.resolve(hit,ctx)
  assert.equal(chapters.length,2)
  assert.equal(chapters[1].id,'https://www.manhwaweb.com/leer/atlas/version-1')
  assert.equal(chapters[1].manhwaWebChapter,'version-1')
  assert.deepEqual(await manhwaWebAdapter.pages(book,chapters[1],ctx),['web:https://cdn.test/1.png','web:https://cdn.test/2.png'])
  await assert.rejects(manhwaWebAdapter.pages(book,chapters[0],ctx),e=>e.status===403&&e.stage==='API de páginas'&&e.requestHost==='api.manhwaweb.com')
  await assert.rejects(manhwaWebAdapter.pages(book,chapters[0],{...ctx,force:true}),e=>e.status===403&&e.stage==='API de páginas')
  assert.equal(calls.filter(u=>u.pathname.endsWith('version-2')).length,1)
  const core=new SourceEngine({adapters:[manhwaWebAdapter],cache:new MetadataCache({indexedDB:null}),isOffline:()=>false,safeURL:s=>s.startsWith('https://'),contentRestricted:()=>false,title:(_u,t)=>t})
  const migrated={...hit,source:'Web',ref:hit.url}
  assert.equal(core.adapterFor(migrated).id,'ManhwaWeb')
  assert.equal((await core.chapters(migrated,ctx)).length,2)
  assert.deepEqual(await core.pages(migrated,chapters[1],ctx),['web:https://cdn.test/1.png','web:https://cdn.test/2.png'])
 }finally{globalThis.fetch=old}
})

test('ManhwaWeb legacy public chapter fields, nested image response, and no invented raw or locked chapters',async()=>{
 const old=globalThis.fetch,calls=[]
 globalThis.fetch=async raw=>{
  const u=new URL(new URL(raw,'https://reader.test').searchParams.get('url'));calls.push(u.pathname)
  if(u.pathname==='/manhwa/see/atlas-legacy')return new Response(JSON.stringify({
   real_id:'atlas-legacy',_id:'legacy-internal',name_esp:'Atlas Legacy',
   chapters:[
    {chapter:'1,5',create:123,link:'/leer/legacy-internal/legacy-one'},
    {chapter:2,create:124,versions:[{link:'/leer/legacy-internal/legacy-two'}]},
    {chapter:3,create:125,link_raw:'/leer/legacy-internal/raw'},
    {chapter:4,create:126,link:'/leer/legacy-internal/locked',locked:true},
    {chapter:5,link:'/leer/legacy-internal/unpublished'}
   ]
  }))
  if(u.pathname==='/chapters/see_new/legacy-one')return new Response('',{status:404})
  if(u.pathname==='/chapters/see/legacy-one')return new Response(JSON.stringify({chapter:{img:['https://cdn.test/legacy-1.png','https://cdn.test/legacy-2.png']}}))
  throw Error(u.pathname)
 }
 try{
  const hit={url:'https://www.manhwaweb.com/manhwa/atlas-legacy',title:'Atlas Legacy'}
  const [b,rows]=await manhwaWebAdapter.resolve(hit,ctx)
  assert.deepEqual(rows.map(c=>c.number),[2,1.5])
  assert.equal(rows[1].manhwaWebProtocol,'legacy')
  const cache=new MetadataCache({indexedDB:null})
  const core=new SourceEngine({adapters:[manhwaWebAdapter],cache,isOffline:()=>false,safeURL:s=>s.startsWith('https://'),contentRestricted:()=>false,title:(_u,t)=>t})
  const book={...b}
  await core.chapters(book,ctx)
  const saved=await core.chapters(book,ctx)
  assert.equal(saved[1].manhwaWebProtocol,'legacy')
  assert.deepEqual(await core.pages(book,saved[1],ctx),['web:https://cdn.test/legacy-1.png','web:https://cdn.test/legacy-2.png'])
  assert.ok(calls.includes('/chapters/see/legacy-one'))
  assert.ok(!calls.some(x=>x.includes('/see_new/')))
  assert.deepEqual(await manhwaWebAdapter.pages(book,{...saved[1],manhwaWebProtocol:'current'},ctx),['web:https://cdn.test/legacy-1.png','web:https://cdn.test/legacy-2.png'])
  assert.ok(calls.includes('/chapters/see_new/legacy-one'))
 }finally{globalThis.fetch=old}
})

test('404 refreshes published metadata once and keeps the saved chapter ID',async()=>{
 const old=globalThis.fetch,calls=[]
 globalThis.fetch=async raw=>{
  const u=new URL(new URL(raw,'https://reader.test').searchParams.get('url'));calls.push(u.pathname)
  if(u.pathname.endsWith('/stale-221'))return new Response('',{status:404})
  if(u.pathname==='/manhwa/see/reissued')return new Response(JSON.stringify({real_id:'reissued',chapters:[{chapter:1,versions:[{link:'/leer/reissued/live-222',create:123,joint:[{name:'Equipo A'}]}]},{chapter:2,versions:[{link:'/leer/reissued/unrelated-222',create:124}]}]}))
  if(u.pathname==='/chapters/see_new/live-222')return new Response(JSON.stringify({img:['https://cdn.test/new.png']}))
  throw Error(u.pathname)
 }
 try{
  const b={url:'https://www.manhwaweb.com/manhwa/reissued',title:'Atlas',source:'ManhwaWeb'}
  const c={id:'https://www.manhwaweb.com/leer/reissued/stale-221',label:'Capítulo 1',number:1,lang:'es',credit:'Equipo A',manhwaWebChapter:'stale-221',manhwaWebProtocol:'current'}
  assert.deepEqual(await manhwaWebAdapter.pages(b,c,ctx),['web:https://cdn.test/new.png'])
  assert.equal(c.id,'https://www.manhwaweb.com/leer/reissued/stale-221')
  assert.equal(c.manhwaWebChapter,'live-222');assert.equal(c.manhwaWebResolvedURL,'https://www.manhwaweb.com/leer/reissued/live-222')
  assert.deepEqual(calls,['/chapters/see_new/stale-221','/chapters/see/stale-221','/manhwa/see/reissued','/chapters/see_new/live-222'])
 }finally{globalThis.fetch=old}
})

test('404 does not substitute another scanlator or ambiguous published versions',async()=>{
 const old=globalThis.fetch,calls=[]
 globalThis.fetch=async raw=>{
  const u=new URL(new URL(raw,'https://reader.test').searchParams.get('url'));calls.push(u.pathname)
  if(u.pathname.endsWith('/gone-ambiguous'))return new Response('',{status:404})
  if(u.pathname==='/manhwa/see/ambiguous')return new Response(JSON.stringify({real_id:'ambiguous',chapters:[{chapter:1,versions:[{link:'/leer/ambiguous/variant-a',create:11},{link:'/leer/ambiguous/variant-b',create:12}]}]}))
  throw Error('Unexpected request: '+u.pathname)
 }
 try{
  const b={url:'https://www.manhwaweb.com/manhwa/ambiguous',title:'Atlas'}
  const c={id:'https://www.manhwaweb.com/leer/ambiguous/gone-ambiguous',label:'Capítulo 1',number:1,lang:'es',credit:'ManhwaWeb'}
  await assert.rejects(manhwaWebAdapter.pages(b,c,ctx),e=>e.code==='CHAPTER_VERSION_MISSING')
  assert.equal(calls.length,3);assert.ok(!calls.some(x=>x.includes('variant-')))
 }finally{globalThis.fetch=old}
})


test('cover metadata accepts published relative and protocol-relative art, rejects placeholders',async()=>{
 const old=globalThis.fetch
 globalThis.fetch=async raw=>{
  const u=new URL(new URL(raw,'https://reader.test').searchParams.get('url'))
  if(u.pathname==='/manhwa/library')return new Response(JSON.stringify({data:[
   {real_id:'relative-art',the_real_name:'Relative Art',_imagen:'/cover-a.webp'},
   {real_id:'cdn-art',the_real_name:'CDN Art',_imagen:'//cdn.test/cover-b.webp'},
   {real_id:'missing-art',the_real_name:'Missing Art',_imagen:'/placeholder.png'}
  ]}))
  if(u.pathname==='/manhwa/see/missing-art')return new Response(JSON.stringify({real_id:'missing-art',cover:{url:'//cdn.test/actual.webp'}}))
  throw Error(u.pathname)
 }
 try{
  const rows=await manhwaWebSearch({...ctx,term:'Artwork'})
  assert.deepEqual(rows.map(b=>b.poster),['web:https://www.manhwaweb.com/cover-a.webp','web:https://cdn.test/cover-b.webp',''])
  assert.equal(await manhwaWebPoster(rows[2],ctx),'web:https://cdn.test/actual.webp')
 }finally{globalThis.fetch=old}
})
