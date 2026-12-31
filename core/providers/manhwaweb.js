// SPDX-License-Identifier: GPL-3.0-only
// Original implementation of ManhwaWeb's public JSON protocol.
// Endpoint/field reference: keiyoushi/extensions-source (Apache-2.0),
// src/es/manhwaweb, DTO blob 7a3c2a1, adapter blob d774ea8.
// Also supports public legacy link/create and chapter.img contract documented
// in keiyoushi PR #19959 (441af0e14af3145c20688009f211a52b77158d4f).
import {load} from '../transport'
import {publicLink,artworkURL} from '../../openweb'
const SITE='https://www.manhwaweb.com',API='https://api.manhwaweb.com'
const token=s=>typeof s==='string'&&/^[\p{L}\p{N}_.-]{1,180}$/u.test(s)&&s!=='.'&&s!=='..'?s:''
const decode=s=>{try{return decodeURIComponent(s)}catch{return ''}}
const string=s=>typeof s==='string'?s.trim():''
const hostOK=u=>['manhwaweb.com','www.manhwaweb.com'].includes(u.hostname)
const array=v=>Array.isArray(v)?v:[]
const image=v=>{const u=publicLink(typeof v==='string'?v:'');return u?'web:'+u:''}
function posterOf(row){
 for(const value of [row?._imagen,row?.imagen,row?.cover,row?.coverUrl,row?.image]){
  const url=artworkURL(typeof value==='string'?value:value?.url||value?.src,SITE)
  if(url)return 'web:'+url
 }
 return ''
}
export async function manhwaWebPoster(hit,ctx){
 const slug=slugOf(hit.url),data=await get('/manhwa/see/'+encodeURIComponent(slug),{...ctx,priority:'background'})
 if(!data||token(data.real_id)&&data.real_id!==slug||!ctx.adult&&mature(data))return ''
 return posterOf(data)
}
function slugOf(url){
 const u=new URL(url)
 if(!hostOK(u))throw Error('Enlace de ManhwaWeb inválido.')
 const segments=u.pathname.split('/').filter(Boolean)
 if(!['manhwa','manga','manhua','comic','series','serie','obra','title'].includes(segments[0])||segments.length!==2||!token(decode(segments[1])))throw Error('Enlace de obra de ManhwaWeb inválido.')
 return decode(segments[1])
}
const bookURL=slug=>SITE+'/manhwa/'+encodeURIComponent(slug)
const flag=value=>value===true||value===1||/^(?:si|sí|true|18\+|adulto|adult|nsfw)$/i.test(String(value))
function mature(d){
 const tags=array(d._categoris||d.genres).flatMap(x=>typeof x==='string'?[x]:Object.values(x||{}))
 return [d.erotico,d._erotico,d.adult,d.nsfw,d.is_adult,d.is_mature].some(flag)||tags.some(x=>/^(?:adulto|hentai|18\+|nsfw|erótico)$/i.test(String(x)))
}
const kind=d=>({manga:'Manga',manhwa:'Manhwa',manhua:'Manhua',comic:'Cómic'})[String(d.tipo||d._tipo||d.type||'').toLowerCase()]||'Manhwa'
async function get(path,ctx={}){
 return load('web:'+API+path,true,undefined,{signal:ctx.signal,force:ctx.force,priority:ctx.priority})
}
export async function manhwaWebSearch(ctx){
 if(ctx.lang==='en'||ctx.signal?.aborted)return []
 const results=new Map(),pages=ctx.term?(ctx.saver?1:3):1
 for(let n=0;n<pages;n++){
  if(ctx.signal?.aborted)break
  const query=new URLSearchParams({buscar:ctx.term||'',page:String(n)})
  if(!ctx.adult)query.set('erotico','no')
  const type=({Manga:'manga',Manhwa:'manhwa',Manhua:'manhua'})[ctx.kind]
  if(type)query.set('tipo',type)
  let result
  try{result=await get('/manhwa/library?'+query,{...ctx,priority:'background'})}
  catch(e){if(results.size&&![401,403,429].includes(e.status))break;throw e}
  if(!Array.isArray(result?.data))throw Error('ManhwaWeb cambió su respuesta de búsqueda.')
  for(const row of result.data.slice(0,120)){
   const slug=token(row?.real_id),title=string(row?.the_real_name||row?.name_esp||row?.name)
   if(!slug||!title||(!ctx.adult&&mature(row)))continue
   const url=bookURL(slug)
   results.set(url,{source:'ManhwaWeb',ref:slug,url,title,kind:kind(row),edition:'es',adult:mature(row),poster:posterOf(row),aliases:[string(row._name),string(row.name_esp)].filter(Boolean)})
  }
  if(!result.next||!result.data.length)break
 }
 return [...results.values()]
}
function chapterRows(data,slug){
 const rows=new Map(),id=string(data._id)
 for(const ch of array(data.chapters).slice(0,10000)){
  const number=Number(String(ch?.chapter??'').replace(',','.'))
  if(ch?.chapter==null||String(ch.chapter).trim()===''||!Number.isFinite(number)||number<0||ch.locked||ch.paid||ch.isLocked)continue
  const variants=array(ch.versions).slice(0,30).map(v=>({...v,protocol:'current'}))
  // ManhwaWeb has published two shapes: a chapter-level Spanish link/date,
  // and a list of version links/dates. Only list actually published links.
  if(ch.link&&ch.create)variants.push({link:ch.link,create:ch.create,protocol:'legacy'})
  else if(variants[0]?.link&&ch.create&&!variants[0].create)variants[0]={...variants[0],create:ch.create,protocol:'legacy'}
  for(const v of variants){
   // A release date marks an actually released version, not a scheduled placeholder.
   if(!v?.create||v.locked||v.paid||v.isLocked||v.isPaid)continue
   const publicURL=publicLink(string(v.link),SITE)
   if(!publicURL)continue
   const u=new URL(publicURL)
   if(!hostOK(u))continue
   const segments=u.pathname.split('/')
   const leaf=token(decode(segments.filter(Boolean).at(-1)||''))
   if(!leaf)continue
   if(id)u.pathname=segments.map(s=>s===id?encodeURIComponent(slug):s).join('/')
   u.hostname='www.manhwaweb.com'
   const href=u.href
   if(rows.has(href))continue
   rows.set(href,{id:href,manhwaWebChapter:leaf,manhwaWebProtocol:v.protocol,number,label:'Capítulo '+number,lang:'es',credit:array(v.joint).map(x=>string(x?.name)).filter(Boolean).join(' · ')||'ManhwaWeb',uploadDate:Number(v.create)||0})
  }
 }
 return [...rows.values()].sort((a,b)=>b.number-a.number||b.uploadDate-a.uploadDate)
}
async function details(b,ctx){
 if(ctx.lang==='en')return []
 const slug=slugOf(b.url),data=await get('/manhwa/see/'+encodeURIComponent(slug),ctx)
 if(!data||typeof data!=='object'||!Array.isArray(data.chapters))throw Error('ManhwaWeb no entregó capítulos públicos.')
 if(token(data.real_id)&&data.real_id!==slug)throw Error('ManhwaWeb devolvió otra obra.')
 const adult=mature(data)||!!b.adult
 if(adult&&!ctx.adult)throw Object.assign(Error('Contenido restringido por los ajustes.'),{code:'RESTRICTED'})
 Object.assign(b,{source:'ManhwaWeb',ref:slug,title:string(data.name_esp)||b.title,original:string(data._name),description:string(data._sinopsis),poster:posterOf(data)||b.poster,edition:'es',adult,author:array(data.autor).map(x=>string(x?.name)).filter(Boolean).join(', '),genres:array(data._categoris).flatMap(x=>typeof x==='string'?[x]:Object.values(x||{})).filter(x=>typeof x==='string')})
 delete b.issue
 const rows=chapterRows(data,slug)
 if(!rows.length)b.issue='ManhwaWeb no devolvió versiones públicas disponibles para esta obra. Volvé a consultar o elegí otra edición.'
 return rows
}
async function pageList(b,c,ctx){
 let leaf=token(c.manhwaWebChapter)
 if(!leaf){
  const u=new URL(c.kotatsuUrl||c.id,b.url)
  if(!hostOK(u))throw Error('Capítulo de ManhwaWeb inválido.')
  leaf=token(decode(u.pathname.split('/').filter(Boolean).at(-1)||''))
 }
 if(!leaf||/^\d+$/.test(c.id)&&!c.kotatsuUrl&&!c.manhwaWebChapter)throw Error('Capítulo de ManhwaWeb inválido. Volvé a consultar la lista de capítulos.')
 // Select the public endpoint corresponding to the chapter's actual metadata.
 const route=c.manhwaWebProtocol==='legacy'?'/chapters/see/':'/chapters/see_new/'
 let result
 try{result=await get(route+encodeURIComponent(leaf),ctx)}
 catch(e){
  // A 404 on a previously documented API route may mean that the site uses
  // the other public contract. Never retry denied or rate-limited access.
  if(e.status!==404)throw Object.assign(e,{stage:'API de páginas'})
  try{result=await get((route==='/chapters/see/'?'/chapters/see_new/':'/chapters/see/')+encodeURIComponent(leaf),ctx)}catch(err){throw Object.assign(err,{stage:'API de páginas'})}
 }
 const list=Array.isArray(result?.img)&&result.img.length?result.img:result?.chapter?.img
 if(!Array.isArray(list)||!list.length||list.length>2000)throw Object.assign(Error('ManhwaWeb no entregó páginas públicas.'),{code:'EMPTY_PAGES',stage:'API de páginas'})
 const urls=list.map(image)
 if(urls.some(x=>!x))throw Object.assign(Error('ManhwaWeb entregó una lista de páginas incompleta.'),{code:'PARTIAL_PAGES',stage:'API de páginas'})
 return urls
}
const chapterNumber=c=>{
 const raw=c.number??c.num??String(c.label||'').match(/^cap[ií]tulo\s+(\d+(?:[.,]\d+)?)$/i)?.[1]
 return raw==null||String(raw).trim()===''?NaN:Number(String(raw).replace(',','.'))
}
async function pages(b,c,ctx){
 try{return await pageList(b,c,ctx)}catch(error){
  // Only refresh after a missing/outdated identifier. Never switch routes,
  // versions or retry rejected access in response to 401, 403 or 429.
  if(![404,410].includes(error.status)||ctx.signal?.aborted)throw error
  const number=chapterNumber(c)
  if(!Number.isFinite(number))throw error
  let rows
  try{rows=await details({...b},{...ctx,force:true})}catch(e){throw Object.assign(e,{stage:'actualización de capítulos'})}
  const oldToken=token(c.manhwaWebChapter)||token(decode(new URL(c.kotatsuUrl||c.id,b.url).pathname.split('/').filter(Boolean).at(-1)||''))
  let matches=rows.filter(row=>chapterNumber(row)===number&&row.lang===(c.lang==='es-la'?'es':c.lang==='und'?'es':c.lang)&&row.manhwaWebChapter!==oldToken)
  if(c.credit&&c.credit!=='ManhwaWeb')matches=matches.filter(row=>row.credit===c.credit)
  if(matches.length>1&&c.uploadDate){const same=matches.filter(row=>row.uploadDate===c.uploadDate);if(same.length===1)matches=same}
  if(matches.length!==1)throw Object.assign(Error(matches.length?'Hay varias versiones nuevas del capítulo. Actualizá la ficha y elegí una.':'La API no encuentra una versión vigente de este capítulo. Actualizá la ficha para comprobarlo.'),{status:error.status,stage:'actualización de capítulos',requestHost:error.requestHost,code:'CHAPTER_VERSION_MISSING'})
  const current=matches[0],urls=await pageList(b,current,ctx)
  // Keep the stable local chapter ID/history. Persist only the newly reported
  // source identifier and public link after the replacement list succeeds.
  Object.assign(c,{manhwaWebChapter:current.manhwaWebChapter,manhwaWebProtocol:current.manhwaWebProtocol,manhwaWebResolvedURL:current.id})
  return urls
 }
}
export const manhwaWebAdapter={id:'ManhwaWeb',label:'ManhwaWeb · API',mode:'public',
 match:b=>{try{slugOf(b.url);return true}catch{return false}},
 resolve:async(hit,ctx)=>{const b={...hit,source:'ManhwaWeb',ref:slugOf(hit.url),kind:hit.kind||'Manhwa',edition:'es'};return [b,await details(b,ctx)]},
 chapters:details,pages,search:(term,ctx)=>manhwaWebSearch({...ctx,term})}
