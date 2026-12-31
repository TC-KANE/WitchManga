// SPDX-License-Identifier: GPL-3.0-only
// Original WitchManga bridge for the pinned GPLv3 Kotatsu parser engine.
import {isOffline,offlineError} from '../policy.mjs'
import {publicLink} from '../../openweb'
import {retiredHost,preferredHost,autoSource} from '../../catalog'
import {rankCatalog} from '../../discovery'
import {sourceCircuit} from '../source-health.mjs'
import {webAdapter} from './web'

const native=()=>!!(globalThis.window?.DeviceBooks||globalThis.window?.readerScanKey)
const circuit=sourceCircuit()
const priority = r => (preferredHost(r.domain)?1000:0)+(r.lang==='es'?100:0)+circuit.rank(r.id)
const registryCache=new Map()
export async function kotatsuCall(payload,signal){
 if(!native())throw Error('Motor disponible en aplicaciones instaladas.')
 if(isOffline())throw offlineError()
 const timeout=new AbortController()
 const cancel=()=>timeout.abort()
 const clock=setTimeout(cancel,42000)
 if(signal?.aborted)cancel()
 signal?.addEventListener('abort',cancel,{once:true})
 try{
 const opts={signal:timeout.signal,headers:window.readerScanKey?{'X-Reader':window.readerScanKey}:{}}
 const res=await fetch('/kotatsu?payload='+encodeURIComponent(JSON.stringify(payload)),opts)
 if(!res.ok)throw Object.assign(Error('Motor Kotatsu no disponible.'),{code:'MOTOR_UNAVAILABLE'})
 const result=await res.json()
 if(!result.ok)throw Object.assign(Error(result.error||'La fuente no respondió.'),{code:result.code||'SOURCE_ERROR'})
 return result.data
 }finally{clearTimeout(clock);signal?.removeEventListener('abort',cancel)}
}
export async function kotatsuRegistry(ctx){
 if(!native())return []
 const key=ctx.lang+':'+ctx.adult
 if(!registryCache.has(key))registryCache.set(key,kotatsuCall({op:'registry',lang:ctx.lang,adult:ctx.adult}).catch(e=>{registryCache.delete(key);throw e}))
 const rows=await registryCache.get(key)
 return rows.filter(r=>r.domain&&autoSource(r.domain)&&circuit.allowed(r.id)&&(!r.adult||ctx.adult)&&(!ctx.domains.length||ctx.domains.some(d=>r.domain===d||r.domain.endsWith('.'+d)||d==='www.'+r.domain)))
 .sort((a,b)=>priority(b)-priority(a)||a.title.localeCompare(b.title))
}
export function nativeHits(rows,ctx){
 const eligible=rows.filter(b=>b.source==='Kotatsu'&&publicLink(b.url)&&autoSource(new URL(b.url).hostname)&&(!b.adult||ctx.adult))
 const ranked=rankCatalog(eligible,ctx.term,'')
 // Kotatsu already queried the source's own search. Preserve a small number
 // of alternate-language/romanized titles returned by that search.
 const matches=new Set(ranked.map(b=>b.url))
 return [...ranked,...eligible.filter(b=>!matches.has(b.url)).slice(0,4).map(b=>({...b,score:25}))]
 .map(b=>({...b,host:new URL(b.url).hostname,score:b.score+30+(preferredHost(new URL(b.url).hostname)?15:0),kind:ctx.kind||b.kind}))
}
export async function searchKotatsuBatch(registry,ctx,onResults){
 let cursor=0,success=0
 const slots=Math.min(ctx.saver?2:4,registry.length)
 await Promise.all(Array.from({length:slots},async()=>{
  while(cursor<registry.length&&!ctx.signal?.aborted){
   const source=registry[cursor++]
   try{
    const rows=await kotatsuCall({op:'search',source:source.id,q:ctx.term,adult:ctx.adult},ctx.signal)
    success++;circuit.success(source.id)
    if(!ctx.signal?.aborted)await onResults(nativeHits(rows,ctx))
   }catch(e){if(!ctx.signal?.aborted)circuit.failure(source.id,e.code)}
  }
 }))
 return success
}
const ref=b=>JSON.parse(b.ref)
const restricted=e=>['RESTRICTED','HTTP_RATE_LIMIT'].includes(e.code)||/restringido|restricción|limitar|limitó|acceso|autenticación/i.test(e.message||'')
async function details(b,ctx){
 try{
  const r=await kotatsuCall({op:'details',source:ref(b).source,ref:b.ref,url:b.url,title:b.title,adult:ctx.adult},ctx.signal)
  const {ref:unusedRef,source:unusedSource,url:unusedUrl,kind:unusedKind,...meta}=r.book
  Object.assign(b,meta)
  delete b.issue
  if(r.chapters.length){circuit.success(ref(b).source);return r.chapters}
 }catch(e){circuit.failure(ref(b).source,e.code);if(restricted(e)||e.code==='MOTOR_BUSY')throw e}
 // Preserve previous public HTML coverage when a parser is outdated. Never retry denied access.
 const [fallback,rows]=await webAdapter.resolve({...b,source:undefined},ctx)
 if(fallback.issue)throw Error(fallback.issue)
 b.description=fallback.description||b.description;b.poster=fallback.poster||b.poster;b.adult=b.adult||fallback.adult
 return rows
}
async function pages(b,c,ctx){
 if(!c.kotatsuUrl)return webAdapter.pages(b,c,ctx)
 try{const rows=await kotatsuCall({op:'pages',source:ref(b).source,id:c.id,chapter:c.kotatsuUrl,number:c.number,volume:c.volume,label:c.label,scanlator:c.scanlator,uploadDate:c.uploadDate,branch:c.branch,adult:ctx.adult},ctx.signal);circuit.success(ref(b).source);return rows}
 catch(e){
  circuit.failure(ref(b).source,e.code)
  if(restricted(e)||e.code==='MOTOR_BUSY')throw e
  const url=publicLink(c.kotatsuUrl,b.url)
  if(!url||new URL(url).hostname!==new URL(b.url).hostname)throw e
  return webAdapter.pages(b,{...c,id:url},ctx)
 }
}
export const kotatsuAdapter={
 id:'Kotatsu',label:'Kotatsu parsers · GPLv3',mode:'native',
 match:b=>b.source==='Kotatsu',
 resolve:async(b,ctx)=>{const copy={...b};return [copy,await details(copy,ctx)]},
 chapters:details,
 pages
}
