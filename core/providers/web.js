import {load} from '../transport'
import {adultHost,siteFor} from '../../catalog'
import {bestTitle} from '../../metadata'
import {publicLink,parseSite} from '../../openweb'
import {acceptLanguage} from '../policy.mjs'
import {clearRequest} from '../../requests'
const parsed=new Map()
export async function webPoster(hit,ctx){
 const data=await webData(hit.url,ctx.lang,ctx.adult,{...ctx,priority:'background'})
 return data.poster&&(!data.adult||ctx.adult)?'web:'+data.poster:''
}
async function webData(url,lang,allow,options={}){
 if(!allow&&adultHost(new URL(url).hostname))throw Error("Contenido restringido.")
 const key=[lang,allow,url,options.chapterRequest?'chapter':'work'].join('|'),old=parsed.get(key)
 if(old&&old.until>Date.now()&&!options.force&&!(old.priority==='background'&&options.priority!=='background'))return old.value
 if(parsed.size>=36)parsed.delete(parsed.keys().next().value)
 let base=url
 const value=load('web:'+url,false,final=>base=publicLink(final)||url,options).catch(e=>{
  if(e&&typeof e==='object'&&!e.stage&&e.name!=='AbortError')e.stage='consulta HTML'
  throw e
 }).then(html=>{
  const d=parseSite(html,base,lang,allow,{chapterRequest:options.chapterRequest})
  if(!d.pages.length&&!d.chapters.length&&parsed.get(key)===entry)parsed.delete(key)
  return d
 })
 const entry={value,until:Date.now()+90000,priority:options.priority}
 parsed.set(key,entry)
 try{return await value}catch(e){if(parsed.get(key)===entry)parsed.delete(key);throw e}
}
export async function webBook(raw,lang,allow,kind,hit={},ctx={}){
 const url=publicLink(raw)
 if(!url)throw Error('Usá una dirección HTTPS pública.')
 const host=new URL(url).hostname
 if(!allow&&(siteFor(host)?.adult||adultHost(host)))throw Error('Contenido restringido.')
 const b={url,ref:url,source:'Web',title:bestTitle(url,'',hit.title),kind:kind||'Manga',author:host,poster:hit.poster||'',adult:!!hit.adult,edition:hit.edition||'und',titleProvisional:!!hit.titleProvisional||!hit.title||hit.title.includes(' · Abrir enlace')}
 if(siteFor(host)?.external){b.externalOnly=true;b.issue='Esta fuente no ofrece capítulos compatibles con el lector interno.';return [b,[]]}
 try{
  const d=await webData(url,lang,allow,ctx)
  Object.assign(b,{title:bestTitle(url,d.title,hit.title),description:d.description,adult:b.adult||d.adult,edition:d.language==='und'?b.edition:d.language,poster:d.poster?'web:'+d.poster:b.poster,titleProvisional:!d.title&&(!hit.title||!!hit.titleProvisional)})
  if(!kind)b.kind=({manhwa:'Manhwa',manhua:'Manhua',comic:'Cómic'})[(d.description.slice(0,220)+' '+d.title+' '+url).toLowerCase().match(/manhwa|manhua|comic/)?.[0]]||'Manga'
  return [b,d.chapters.filter(c=>acceptLanguage(lang,c.lang))]
 }catch(e){
  if(e.message==='Contenido restringido.')throw e
  b.issue=e.message;return [b,[]]
 }
}

async function chapters(b,{lang,adult:allow,force,...options}){
 if(force){parsed.delete([lang,allow,b.url,"work"].join("|"));clearRequest("web:"+b.url)}
  const d=await webData(b.url,lang,allow,{...options,force})
  b.adult=!!b.adult||!!d.adult;b.description=d.description||b.description;b.edition=d.language; b.title=bestTitle(b.url,d.title,b.title);if(d.title)b.titleProvisional=false;delete b.issue
  if(d.poster&&!b.poster)b.poster='web:'+d.poster
  return d.chapters.filter(c=>acceptLanguage(lang,c.lang))

}
async function pages(b,c,{adult:allow,force,...options}){
  if(force)parsedRetry(c,allow)
  const d=await webData(c.id,c.lang,allow,{...options,force,chapterRequest:true})
  if(d.language!=='und'&&c.lang!=='und'&&d.language!==(c.lang==='es-la'?'es':c.lang))throw Error('El capítulo está en otro idioma.')
  if(!d.pages.length){
   parsed.delete([c.lang,allow,c.id,'chapter'].join('|'))
   const code=d.restricted?'SOURCE_RESTRICTED':d.partial?'PARTIAL_PAGES':'EMPTY_PAGES'
   const message=d.restricted?'La fuente restringió el acceso al capítulo.':d.partial?'La lista de páginas no coincide con la numeración o el total declarado.':d.diagnostics.readerImages?'El lector del sitio no entregó una lista de imágenes reconocible.':'No se encontraron imágenes de lectura en el HTML recibido.'
   throw Object.assign(Error(message),{code,stage:'extracción HTML',details:d.diagnostics})
  }
  if(new URL(c.id).hostname==='www.moarmanga.com'){
   for(const dir of ['next','prev']){
    const adjacent=d.chapters.find(x=>x.nav===dir)
    c[dir]=adjacent?{...adjacent,next:undefined,prev:undefined}:undefined
   }
  }
  return d.uncertain?Object.assign(d.pages,{uncertain:true}):d.pages

}
export function parsedRetry(c,allow){parsed.delete([c.lang,allow,c.id,"chapter"].join("|"));clearRequest('web:'+c.id)}


export const webAdapter={id:'Web',label:'Fuentes web públicas',mode:'public',match:()=>true,resolve:(hit,ctx)=>webBook(hit.url,ctx.lang,ctx.adult,ctx.kind||hit.kind,hit,ctx),chapters,pages}

