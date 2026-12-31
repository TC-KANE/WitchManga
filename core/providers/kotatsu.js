// Compatibility for saved book IDs only. No Kotatsu runtime or registry.
// A migration uses the source's actual public chapter links, never guessed IDs.
import {publicLink} from '../../openweb'
import {webAdapter} from './web'
import {manhwaWebAdapter} from './manhwaweb'
const host=url=>new URL(url).hostname.replace(/^www\./,'')
function locator(b,c){
 if(!c||typeof c.id!=='string')return ''
 if(!c.kotatsuUrl&&!/^https:\/\//i.test(c.id))return ''
 const url=publicLink(c.kotatsuUrl||c.id,b.url)
 return url&&host(url)===host(b.url)?url:''
}
function canonical(url){
 const u=new URL(url);u.hostname=host(url);u.pathname=u.pathname.replace(/\/$/,'');return u.href
}
const adapter=b=>manhwaWebAdapter.match(b)?manhwaWebAdapter:webAdapter
function preserve(b,rows){
 const known=new Map()
 for(const old of [b.chapter,...Object.values(b.history||{}).map(v=>v.chapter)]){
  const url=locator(b,old)
  if(url&&old.id)known.set(canonical(url),old)
 }
 return rows.map(c=>{
  const url=locator(b,c),old=url&&known.get(canonical(url))
  return old?{...c,id:old.id,kotatsuUrl:url}:c
 })
}
async function details(b,ctx){
 const copy={...b},rows=await adapter(copy).chapters(copy,ctx)
 const {source,ref,id,url,kind,...metadata}=copy
 Object.assign(b,metadata)
 if(!copy.issue)delete b.issue
 return preserve(b,rows)
}
async function pages(b,c,ctx){
 const url=locator(b,c)
 if(!url)throw Object.assign(Error('Este capítulo guardado no tiene un enlace público válido. Volvé a consultar la lista de capítulos.'),{code:'LEGACY_CHAPTER',stage:'migración'})
 return adapter(b).pages(b,{...c,id:url},ctx)
}
export const legacyAdapter={
 id:'Kotatsu',label:'Biblioteca de versiones anteriores',mode:'legacy',match:b=>b.source==='Kotatsu',
 resolve:async(b,ctx)=>{const copy={...b};return [copy,await details(copy,ctx)]},
 chapters:details,pages
}
