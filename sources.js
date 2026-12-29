// Compatibility façade: UI, library and reader use the same on-device source engine.
import {noteIssue,pageListOK} from './health'
import {adultHost,siteFor} from './catalog'
import {bestTitle} from './metadata'
import {publicLink} from './openweb'
import {MetadataCache} from './core/cache.mjs'
import {SourceEngine} from './core/engine.mjs'
import {useContext,isOffline} from './core/policy.mjs'
import {dexAdapter} from './core/providers/mangadex'
import {webAdapter} from './core/providers/web'
import {webtoonAdapter} from './core/providers/webtoon'
import {pepperAdapter} from './core/providers/pepper'
import {olympusAdapter} from './core/providers/olympus'
import {publisherAdapter} from './core/providers/publisher'
export {via} from './requests'
export {updateLinks,sourceLink} from './core/config'
export {category,languages as langs,acceptLanguage,isOffline} from './core/policy.mjs'
export {pepper} from './core/providers/pepper'
export {webtoon} from './core/providers/webtoon'
export {olympusTitle} from './core/providers/olympus'
export {parsedRetry} from './core/providers/web'
const cache=new MetadataCache()
const core=new SourceEngine({
 adapters:[publisherAdapter,dexAdapter,webtoonAdapter,pepperAdapter,olympusAdapter,webAdapter],
 cache,isOffline,safeURL:publicLink,title:bestTitle,
 contentRestricted:(b,ctx)=>!ctx.adult&&(b.adult||siteFor(new URL(b.url).hostname)?.adult||adultHost(new URL(b.url).hostname))
})
export const resolveSource=(hit,lang,allow,kind)=>core.resolve(hit,useContext(lang,allow,{kind}))
export const webBook=(raw,lang,allow,kind,hit={})=>resolveSource({...hit,url:raw},lang,allow,kind)
export const episodes=(b,lang,allow,offset=0,order='desc',options={})=>core.chapters(b,useContext(lang,allow,{offset,order,force:!!options.force}))
export const searchDex=(q,lang,allow,offset=0,genre)=>core.search('MangaDex',q,useContext(lang,allow,{offset,genre}))
export const localBooks=(lang,allow)=>core.localBooks(useContext(lang,allow))
export const coreStats=()=>cache.stats()
export const clearCoreCache=options=>core.clear(options)
export const sourceInfo=()=>core.sources()
export async function images(b,c,allow,options={}){
 try{const rows=await core.pages(b,c,useContext(c.lang==='es-la'?'es':c.lang==='und'?'both':c.lang,allow,options));pageListOK(b.url);return rows}
 catch(e){if(e.code!=='OFFLINE')noteIssue(b.url,e.message);throw e}
}
export async function visit(value){
 const u=new URL(value)
 if(u.protocol!=='https:'||u.username||u.password)throw Error('Enlace no válido')
 if(window.DeviceBooks)return DeviceBooks.visit(u.href)
 if(window.readerScanKey){
  const r=await fetch('/visit?url='+encodeURIComponent(u.href),{method:'POST',headers:{'X-Reader':window.readerScanKey}})
  if(!r.ok)throw Error('No se pudo abrir el navegador.')
 }else window.open(u.href,'_blank','noopener,noreferrer')
}
