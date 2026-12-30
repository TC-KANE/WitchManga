// SPDX-License-Identifier: GPL-3.0-only
// Original implementation of ManhwaWeb's public JSON protocol.
// Endpoint/field reference: keiyoushi/extensions-source (Apache-2.0),
// src/es/manhwaweb, DTO blob 7a3c2a1, adapter blob d774ea8.
import {load} from '../transport'
import {publicLink} from '../../openweb'
const SITE='https://www.manhwaweb.com',API='https://api.manhwaweb.com'
const token=s=>typeof s==='string'&&/^[\p{L}\p{N}_.-]{1,180}$/u.test(s)&&s!=='.'&&s!=='..'?s:''
const decode=s=>{try{return decodeURIComponent(s)}catch{return ''}}
const string=s=>typeof s==='string'?s.trim():''
const hostOK=u=>['manhwaweb.com','www.manhwaweb.com'].includes(u.hostname)
const array=v=>Array.isArray(v)?v:[]
const image=v=>{const u=publicLink(typeof v==='string'?v:'');return u?'web:'+u:''}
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
 return load('web:'+API+path,true,undefined,{signal:ctx.signal,force:ctx.force})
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
  try{result=await get('/manhwa/library?'+query,ctx)}
  catch(e){if(results.size&&![401,403,429].includes(e.status))break;throw e}
  if(!Array.isArray(result?.data))throw Error('ManhwaWeb cambió su respuesta de búsqueda.')
  for(const row of result.data.slice(0,120)){
   const slug=token(row?.real_id),title=string(row?.the_real_name||row?.name_esp||row?.name)
   if(!slug||!title||(!ctx.adult&&mature(row)))continue
   const url=bookURL(slug)
   results.set(url,{source:'ManhwaWeb',ref:slug,url,title,kind:kind(row),edition:'es',adult:mature(row),poster:image(row._imagen||row.imagen)})
  }
  if(!result.next||!result.data.length)break
 }
 return [...results.values()]
}
function chapterRows(data,slug){
 const rows=new Map(),id=string(data._id)
 for(const ch of array(data.chapters).slice(0,10000)){
  const number=Number(ch?.chapter)
  if(!Number.isFinite(number)||number<0)continue
  for(const v of array(ch.versions).slice(0,30)){
   // A release date marks an actually released version, not a scheduled placeholder.
   if(!v?.create||v.locked||v.paid||v.isLocked)continue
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
   rows.set(href,{id:href,manhwaWebChapter:leaf,number,label:'Capítulo '+number,lang:'es',credit:array(v.joint).map(x=>string(x?.name)).filter(Boolean).join(' · ')||'ManhwaWeb',uploadDate:Number(v.create)||0})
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
 Object.assign(b,{source:'ManhwaWeb',ref:slug,title:string(data.name_esp)||b.title,original:string(data._name),description:string(data._sinopsis),poster:image(data._imagen)||b.poster,edition:'es',adult,author:array(data.autor).map(x=>string(x?.name)).filter(Boolean).join(', '),genres:array(data._categoris).flatMap(x=>typeof x==='string'?[x]:Object.values(x||{})).filter(x=>typeof x==='string')})
 delete b.issue
 return chapterRows(data,slug)
}
async function pages(b,c,ctx){
 let leaf=token(c.manhwaWebChapter)
 if(!leaf){
  const u=new URL(c.id)
  if(!hostOK(u))throw Error('Capítulo de ManhwaWeb inválido.')
  leaf=token(decode(u.pathname.split('/').filter(Boolean).at(-1)||''))
 }
 if(!leaf)throw Error('Capítulo de ManhwaWeb inválido.')
 const result=await get('/chapters/see_new/'+encodeURIComponent(leaf),ctx)
 if(!Array.isArray(result?.img)||!result.img.length||result.img.length>2000)throw Error('ManhwaWeb no entregó páginas públicas.')
 const urls=result.img.map(image)
 if(urls.some(x=>!x))throw Error('ManhwaWeb entregó una lista de páginas incompleta.')
 return urls
}
export const manhwaWebAdapter={id:'ManhwaWeb',label:'ManhwaWeb · API',mode:'public',
 match:b=>{try{slugOf(b.url);return true}catch{return false}},
 resolve:async(hit,ctx)=>{const b={...hit,source:'ManhwaWeb',ref:slugOf(hit.url),kind:hit.kind||'Manhwa',edition:'es'};return [b,await details(b,ctx)]},
 chapters:details,pages,search:(term,ctx)=>manhwaWebSearch({...ctx,term})}
