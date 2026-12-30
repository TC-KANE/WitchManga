import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
const data=await build({stdin:{resolveDir:process.cwd(),contents:"export * from './core/providers/manhwaweb';export * from './core/engine.mjs';export * from './core/cache.mjs';export * from './catalog'"},bundle:true,write:false,format:'esm'})
const storage=new Map()
globalThis.localStorage={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)}
const {manhwaWebAdapter,manhwaWebSearch,SourceEngine,MetadataCache,autoSource}=await import('data:text/javascript;base64,'+Buffer.from(data.outputFiles[0].text).toString('base64'))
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
  await assert.rejects(manhwaWebAdapter.pages(book,chapters[0],ctx),/restringió/)
  assert.equal(calls.filter(u=>u.pathname.endsWith('version-2')).length,1)
  const core=new SourceEngine({adapters:[manhwaWebAdapter],cache:new MetadataCache({indexedDB:null}),isOffline:()=>false,safeURL:s=>s.startsWith('https://'),contentRestricted:()=>false,title:(_u,t)=>t})
  const migrated={...hit,source:'Web',ref:hit.url}
  assert.equal(core.adapterFor(migrated).id,'ManhwaWeb')
  assert.equal((await core.chapters(migrated,ctx)).length,2)
  assert.deepEqual(await core.pages(migrated,chapters[1],ctx),['web:https://cdn.test/1.png','web:https://cdn.test/2.png'])
 }finally{globalThis.fetch=old}
})
