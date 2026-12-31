// Run with node --test catalog.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
const bundle=await build({stdin:{resolveDir:process.cwd(),contents:"export * from './catalog';export * from './picks';export * from './health';export * from './discovery';export * from './continuity';export * from './metadata';export * from './requests'"},bundle:true,write:false,format:'esm'})
const storage=new Map()
globalThis.localStorage={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)}
const {configureCatalog,siteFor,enabled,grouped,health,clearHealth,noteResponse,noteIssue,ranked,equivalent,bestTitle,humanTitle,chapterEvidence,sourceOrder,requestSource,clearRequest,candidate,retiredHost,catalogURL,preferredHost,languageGate,rankCatalog}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'))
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
 assert.match(health('a.test').label,/restringido/)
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
 for(const [host,lang,path] of [['lectorxd.com','es','/manhwa/estrella'],['ragnarokscanlation.org','en','/series/star/'],['www.manhwaweb.com','es','/manhwa/luz'],['vermanhwa.com','es','/manga/luz']]){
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
 assert.deepEqual(sourceOrder([small,blocked,unknown,large,external]),[large,small,unknown,external,blocked])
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

test('preferred domains active; misspellings and MangaDex withdrawn',()=>{
 for(const host of ['www.manhwaweb.com','vermanhwa.com','manwhas.net','www.manwhas.net'])assert.ok(preferredHost(host)&&siteFor(host))
 assert.equal(catalogURL(siteFor('manwhas.net'),'es','Atlas'),'https://manwhas.net/')
 for(const host of ['mangadex.org','api.mangadex.org','manwhaweb.com','vermanwha.com'])assert.ok(retiredHost(host)&&!siteFor(host))
 assert.match(catalogURL(siteFor('manhwaweb.com'),'es','Mi título'),/library\?buscar=Mi\+t%C3%ADtulo/)
 configureCatalog({'manhwaweb.com':'/'})
 assert.match(catalogURL(siteFor('manhwaweb.com'),'es','Luz'),/library\?buscar=Luz/)
 configureCatalog()
 const ctx={term:'Atlas',lang:'es',adult:false,domains:[]}
 assert.equal(candidate('Atlas','https://mangadex.org/title/atlas',ctx),undefined)
 assert.equal(candidate('Atlas','https://manwhaweb.com/manhwa/atlas',ctx),undefined)
 assert.ok(candidate('Atlas','https://vermanhwa.com/manhwa/atlas',ctx))
})
test('search keeps more than five titles per host, dedupes mirrors and prioritizes preferred sources',()=>{
 const many=Array.from({length:17},(_,i)=>({url:'https://www.manhwaweb.com/manhwa/atlas-'+i,title:'Atlas '+i,score:100}))
 const dup={...many[0],url:'https://manhwaweb.com/manhwa/atlas-0?utm_source=test'}
 const other={url:'https://other.test/manga/atlas',title:'Atlas',score:100}
 const results=ranked([other,...many,dup])
 assert.equal(results.length,18)
 assert.ok(preferredHost(new URL(results[0].url).hostname))
 const blocked={...many[0],evidence:{blocked:true}}
 assert.equal(sourceOrder([blocked,{...other,evidence:{internal:3}}])[0].url,other.url)
 assert.equal(sourceOrder([{...many[0],evidence:{internal:4}},{...other,evidence:{internal:30}}])[0].url,many[0].url)
})
test('confirmed wrong language excluded, missing or unavailable metadata remains provisional',async()=>{
 const original=globalThis.fetch
 globalThis.fetch=async u=>new Response(u.includes('timeout')?'':u.includes('english')?'<html lang="en">':'<html>',{status:u.includes('timeout')?503:200})
 try{
  const gate=languageGate({lang:'es',signal:new AbortController().signal})
  const rows=['unknown','timeout','english'].map(x=>({url:'https://'+x+'.test/manga/atlas'}))
  assert.deepEqual(await Promise.all(rows.map(gate)),[true,true,false])
  assert.equal(rows[0].edition,'und')
  assert.equal(rows[1].edition,'und')
  assert.ok(await gate({url:'https://www.manhwaweb.com/manhwa/atlas'}))
 }finally{globalThis.fetch=original}
})
test('incomplete query matches title prefixes without tiny substring noise',()=>{
 const ctx={term:'atlas del rein',lang:'es',adult:false,domains:[]}
 assert.ok(candidate('Atlas del Reino','https://example.test/manga/atlas-del-reino',ctx))
 assert.equal(candidate('Atlas de las estrellas','https://example.test/manga/atlas-estrellas',ctx),undefined)
})

test('interactive chapter requests have reserved transport capacity during search',async()=>{
 const original=globalThis.fetch
 const requested=[],release=[]
 globalThis.fetch=async url=>{
  requested.push(url)
  if(url.includes('background'))await new Promise(r=>release.push(r))
  return new Response('ok')
 }
 try{
  const background=Array.from({length:6},(_,i)=>requestSource('web:https://queue.test/background-'+i,{priority:'background'}))
  await new Promise(r=>setTimeout(r,15))
  assert.equal(requested.length,3)
  await requestSource('web:https://queue.test/chapter-1')
  assert.equal(requested.length,4);assert.match(requested[3],/chapter-1/)
  while(release.length){release.splice(0).forEach(fn=>fn());await new Promise(r=>setTimeout(r,10))}
  await Promise.all(background)
 }finally{globalThis.fetch=original}
})

test('empty extraction and image denial do not produce the same health state',()=>{
 const a='https://fiction.example/test'
 noteIssue(a,Object.assign(Error('No se encontraron imágenes de lectura'),{code:'EMPTY_PAGES',stage:'extracción HTML'}))
 assert.equal(health('fiction.example').label,'Error en páginas')
 noteIssue(a,Object.assign(Error('Acceso restringido'),{status:403,stage:'imagen'}))
 assert.equal(health('fiction.example').label,'Acceso restringido al lector')
 clearHealth()
})
