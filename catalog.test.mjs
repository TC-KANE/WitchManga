// Run with node --test catalog.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
const bundle=await build({stdin:{resolveDir:process.cwd(),contents:"export * from './catalog';export * from './picks';export * from './health';export * from './discovery';export * from './continuity'"},bundle:true,write:false,format:'esm'})
const storage=new Map()
globalThis.localStorage={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)}
const {configureCatalog,siteFor,enabled,grouped,health,clearHealth,noteResponse,noteIssue,ranked,equivalent}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'))
test('catalog updates cannot change host, adult classification or language',()=>{
 assert.throws(()=>configureCatalog({'olympusxyz.com':'//another.com'}))
 assert.throws(()=>configureCatalog({'bad.test':'/new'}))
 assert.throws(()=>configureCatalog({'olympusxyz.com':'/../admin'}))
 configureCatalog({'leermanhwas.com':'/buscar?q={q}'})
 const s=siteFor('leermanhwas.com')
 assert.equal(s.path,'/buscar?q={q}')
 assert.equal(enabled(s,{lang:'es',adult:false}),false)
 assert.equal(enabled(s,{lang:'en',adult:true}),false)
 configureCatalog()
 assert.equal(s.path,'/search/?s={q}')
})
test('same titles share a card, sequels and mature entries stay separate',()=>{
 const rows=grouped([{title:'Órion'},{title:'Orion en español'},{title:'Orion 2'},{title:'Orion',adult:true}])
 assert.deepEqual(rows.map(r=>r.length),[2,1,1])
})
test('health ranking records only domain-level aggregate data',()=>{
 const a={url:'https://a.test/book/private',score:110},b={url:'https://b.test/book/private',score:110}
 noteResponse(a.url,403,250);noteResponse(b.url,200,500)
 assert.equal(ranked([a,b])[0],b)
 assert.match(health('a.test').label,/visor/)
 noteIssue(b.url,'Página privada dañada')
 assert.doesNotMatch([...storage.values()].join(''),/private|privada/)
 clearHealth()
 assert.equal(health('b.test').score,0)
})
test('chapter recovery respects language, chapter, and volume',()=>{
 const c={id:'a',number:10,volume:2,lang:'es'}
 assert.ok(equivalent(c,{...c,id:'b',lang:'es-la'}))
 for(const change of [{number:11},{volume:3},{lang:'en'},{external:'https://a.test'}])assert.ok(!equivalent(c,{...c,id:'b',...change}))
})

test('direct sources follow edition and recognize work URLs',()=>{
 for(const [host,lang,path] of [['lectorxd.com','es','/manhwa/estrella'],['ragnarokscanlation.org','en','/series/star/'],['manwhaweb.com','es','/manhwa/luz'],['vermanwha.com','es','/manga/luz']]){
  const s=siteFor(host)
  assert.ok(enabled(s,{lang}))
  assert.ok(!enabled(s,{lang:lang==='es'?'en':'es'}))
  assert.ok(s.pattern.test(path))
  assert.ok(!s.pattern.test(path+'/leer/1'))
 }
})
