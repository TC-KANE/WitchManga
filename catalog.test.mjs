// Run with node --test catalog.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
const bundle=await build({stdin:{resolveDir:process.cwd(),contents:"export * from './catalog';export * from './picks';export * from './health';export * from './discovery';export * from './continuity';export * from './metadata';export * from './requests'"},bundle:true,write:false,format:'esm'})
const storage=new Map()
globalThis.localStorage={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)}
const {configureCatalog,siteFor,enabled,grouped,health,clearHealth,noteResponse,noteIssue,ranked,equivalent,bestTitle,humanTitle,chapterEvidence,sourceOrder,requestSource,clearRequest}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'))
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

test('a blocked series preserves the real result title and never displays a raw slug',()=>{
 const url='https://lectorxd.com/manga/el-hijo-de-la-familia-noble'
 assert.equal(bestTitle(url,'Access Denied','El hijo de la familia noble'),'El hijo de la familia noble')
 assert.equal(bestTitle(url,'lectorxd.com · el-hijo-de-la-familia-noble',''),'El hijo de la familia noble')
 assert.equal(humanTitle('https://lectorxd.com/manga/el-hijo/leer/22'),'El hijo')
})
test('coverage counts unique chapter numbers, selected language, and real links only',()=>{
 const c=(id,number,lang='es',extra={})=>({id,number,lang,...extra})
 const rows=[c('a',1),c('b',1,'es-la'),c('c',2),c('d',3,'en'),c('e',4,'es',{inferred:true}),c('f',5,'es',{external:'https://site.test/5'}),c('g',6,'es',{locked:true})]
 assert.deepEqual(chapterEvidence(rows,'es'),{internal:2,external:1,partial:false})
 rows.more=true
 assert.deepEqual(chapterEvidence(rows,'en'),{internal:1,external:0,partial:true})
 const small={evidence:{internal:3}},large={evidence:{internal:80}},blocked={evidence:{blocked:true}},unknown={},external={evidence:{external:200}}
 assert.deepEqual(sourceOrder([small,blocked,unknown,large,external]),[large,small,external,unknown,blocked])
})
test('official external catalogue entries are distinguished from integrated readers',()=>{
 assert.equal(siteFor('www.tappytoon.com').external,true)
 assert.equal(siteFor('www.viz.com').external,true)
 assert.equal(siteFor('global.manga-up.com').external,true)
 assert.equal(siteFor('j-novel.club').external,true)
 assert.equal(siteFor('mangaplus.shueisha.co.jp').external,true)
 assert.equal(enabled(siteFor('toomics.com'),{lang:'es',adult:false}),false)
})
test('metadata transport coalesces duplicate requests and reuses successful cache', async()=>{
 const original=globalThis.fetch
 let hits=0
 globalThis.fetch=async()=>{hits++;await new Promise(r=>setTimeout(r,20));return new Response('metadata',{status:200})}
 try {
  const url='web:https://test.example/series/coalesce'
  const [a,b]=await Promise.all([requestSource(url),requestSource(url)])
  assert.equal(a.text,b.text);assert.equal((await requestSource(url)).text,'metadata');assert.equal(hits,1)
  clearRequest(url);await requestSource(url);assert.equal(hits,2)
 }finally{globalThis.fetch=original}
})
test('transport limits concurrency and does not hammer a blocked resource',async()=>{
 const original=globalThis.fetch
 let active=0,peak=0,hits=0
 globalThis.fetch=async(u)=>{hits++;active++;peak=Math.max(peak,active);await new Promise(r=>setTimeout(r,15));active--;return new Response('',{status:u.includes('blocked')?403:200})}
 try{
  await Promise.all(Array.from({length:9},(_,i)=>requestSource('web:https://test.example/'+i)))
  assert.ok(peak<=4)
  const before=hits,url='web:https://test.example/blocked'
  await assert.rejects(requestSource(url),/restringió/)
  await assert.rejects(requestSource(url),/restringió/)
  assert.equal(hits,before+1)
 }finally{globalThis.fetch=original}
})
