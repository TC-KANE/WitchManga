// Compatibility façade: UI, library and reader use the same on-device source engine.
import {noteIssue} from './health'
import {adultHost,siteFor,retiredHost} from './catalog'
import {bestTitle} from './metadata'
import {publicLink} from './openweb'
import {MetadataCache} from './core/cache.mjs'
import {SourceEngine} from './core/engine.mjs'
import {useContext,isOffline} from './core/policy.mjs'
import {webAdapter,webPoster} from './core/providers/web'
import {manhwaWebAdapter,manhwaWebPoster} from './core/providers/manhwaweb'
import {legacyAdapter} from './core/providers/kotatsu'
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
 adapters:[publisherAdapter,manhwaWebAdapter,legacyAdapter,webtoonAdapter,pepperAdapter,olympusAdapter,webAdapter],
 cache,isOffline,safeURL:publicLink,title:bestTitle,
 contentRestricted:(b,ctx)=>!ctx.adult&&(b.adult||siteFor(new URL(b.url).hostname)?.adult||adultHost(new URL(b.url).hostname))
})
export const resolveSource=(hit,lang,allow,kind,options={})=>{
 if(retiredHost(new URL(hit.url).hostname))return Promise.reject(Error('Fuente retirada. Buscá otra edición de la obra.'))
 return core.resolve(hit,useContext(lang,allow,{kind,...options}))
}
export const webBook=(raw,lang,allow,kind,hit={})=>resolveSource({...hit,url:raw},lang,allow,kind)
export const episodes=(b,lang,allow,offset=0,order='desc',options={})=>retiredHost(new URL(b.url).hostname)?Promise.reject(Error('Fuente retirada. Conservamos los capítulos descargados y tu progreso. Buscá otra fuente.')):core.chapters(b,useContext(lang,allow,{offset,order,...options,force:!!options.force}))
export const localBooks=async(lang,allow)=>(await core.localBooks(useContext(lang,allow))).filter(b=>!retiredHost(new URL(b.url).hostname))
export const coreStats=()=>cache.stats()
export const clearCoreCache=options=>core.clear(options)
export const sourceInfo=()=>core.sources()
export async function coverMetadata(hit,lang,allow){
 if(isOffline()||!publicLink(hit.url)||retiredHost(new URL(hit.url).hostname)||!allow&&(hit.adult||adultHost(new URL(hit.url).hostname)))return ''
 const ctx=useContext(lang,allow,{priority:'background'})
 return manhwaWebAdapter.match(hit)?manhwaWebPoster(hit,ctx):webPoster(hit,ctx)
}
export async function images(b,c,allow,options={}){
 try{if(retiredHost(new URL(b.url).hostname))throw Error('Fuente retirada. Buscá otra edición.');const rows=await core.pages(b,c,useContext(c.lang==='es-la'?'es':c.lang==='und'?'both':c.lang,allow,options));return rows}
 catch(e){if(e.code!=='OFFLINE')noteIssue(b.url,e);throw e}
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
// The site viewer uses the ordinary browser session; no extraction, request
// header rewriting, or interaction with its document from the library.
export async function visitReader(value){
 const url=publicLink(value)
 if(!url)throw Error('Enlace de lectura no válido.')
 if(window.DeviceBooks?.siteViewer)return DeviceBooks.siteViewer(url)
 return visit(url)
}
