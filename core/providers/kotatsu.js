// SPDX-License-Identifier: GPL-3.0-only
// Original WitchManga bridge for the pinned GPLv3 Kotatsu parser engine.
import {isOffline,offlineError} from '../policy.mjs'
import {publicLink} from '../../openweb'
import {retiredHost,preferredHost} from '../../catalog'
import {rankCatalog} from '../../discovery'
import {webAdapter} from './web'

const native=()=>!!(globalThis.window?.DeviceBooks||globalThis.window?.readerScanKey)
const priority = r => (preferredHost(r.domain)?1000:0)+(r.lang==='es'?100:0)
const registryCache=new Map()
export async function kotatsuCall(payload,signal){
 if(!native())throw Error('Motor disponible en aplicaciones instaladas.')
 if(isOffline())throw offlineError()
 const timer=AbortSignal.timeout(42000)
 const opts={signal:signal&&AbortSignal.any?AbortSignal.any([signal,timer]):(signal||timer),headers:window.readerScanKey?{'X-Reader':window.readerScanKey}:{}}
 const res=await fetch('/kotatsu?payload='+encodeURIComponent(JSON.stringify(payload)),opts)
 if(!res.ok)throw Error('Motor Kotatsu no disponible.')
 const result=await res.json()
 if(!result.ok)throw Error(result.error||'La fuente no respondió.')
 return result.data
}
export async function kotatsuRegistry(ctx){
 if(!native())return []
 const key=ctx.lang+':'+ctx.adult
 if(!registryCache.has(key))registryCache.set(key,kotatsuCall({op:'registry',lang:ctx.lang,adult:ctx.adult}).catch(e=>{registryCache.delete(key);throw e}))
 const rows=await registryCache.get(key)
 return rows.filter(r=>r.domain&&!retiredHost(r.domain)&&(!r.adult||ctx.adult)&&(!ctx.domains.length||ctx.domains.some(d=>r.domain===d||r.domain.endsWith('.'+d)||d==='www.'+r.domain)))
 .sort((a,b)=>priority(b)-priority(a)||a.title.localeCompare(b.title))
}
export function nativeHits(rows,ctx){
 return rankCatalog(rows.filter(b=>b.source==='Kotatsu'&&publicLink(b.url)&&!retiredHost(new URL(b.url).hostname)&&(!b.adult||ctx.adult)),ctx.term,'')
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
    success++
    if(!ctx.signal?.aborted)await onResults(nativeHits(rows,ctx))
   }catch{}
  }
 }))
 return success
}
const ref=b=>JSON.parse(b.ref)
const restricted=e=>/restringido|restricción|limitar|acceso|autenticación/i.test(e.message||'')
async function details(b,ctx){
 try{
  const r=await kotatsuCall({op:'details',source:ref(b).source,ref:b.ref,url:b.url,title:b.title,adult:ctx.adult})
  const {ref:unusedRef,source:unusedSource,url:unusedUrl,kind:unusedKind,...meta}=r.book
  Object.assign(b,meta)
  delete b.issue
  if(r.chapters.length)return r.chapters
 }catch(e){if(restricted(e))throw e}
 // Preserve previous public HTML coverage when a parser is outdated. Never retry denied access.
 const [fallback,rows]=await webAdapter.resolve({...b,source:undefined},ctx)
 if(fallback.issue)throw Error(fallback.issue)
 b.description=fallback.description||b.description;b.poster=fallback.poster||b.poster;b.adult=b.adult||fallback.adult
 return rows
}
async function pages(b,c,ctx){
 if(!c.kotatsuUrl)return webAdapter.pages(b,c,ctx)
 try{return await kotatsuCall({op:'pages',source:ref(b).source,id:c.id,chapter:c.kotatsuUrl,adult:ctx.adult})}
 catch(e){
  if(restricted(e))throw e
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
