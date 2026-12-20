import {noteResponse,noteIssue,pageListOK} from './health'
import {configureCatalog,adultHost} from './catalog'
import defaults from './sources.json'
const api='https://api.mangadex.org'
const pc='https://www.peppercarrot.com'
import {publicLink,parseSite} from './openweb'
export const via=url=>url.startsWith('web:')?'/web?url='+encodeURIComponent(url.slice(4)):'/remote?url='+encodeURIComponent(url)
const parsed=new Map()
async function webData(url,lang,allow){
 if(!allow&&adultHost(new URL(url).hostname))throw Error("Contenido restringido.")
 const key=[lang,allow,url].join('|'),old=parsed.get(key)
 if(old&&old.until>Date.now())return old.value
 if(parsed.size>=8)parsed.delete(parsed.keys().next().value)
 let base=url
 const value=load('web:'+url,false,final=>base=publicLink(final)||url).then(html=>{
  const d=parseSite(html,base,lang,allow)
  if(!d.pages.length&&!d.chapters.length)parsed.delete(key)
  return d
 })
 parsed.set(key,{value,until:Date.now()+30000})
 try{return await value}catch(e){parsed.delete(key);throw e}
}
export async function webBook(raw,lang,allow,kind){
 const url=publicLink(raw)
 if(!url)throw Error('Usá una dirección HTTPS pública.')
 const host=new URL(url).hostname
 const dex=/^(?:www\.)?mangadex\.org$/.test(host)&&new URL(url).pathname.match(/^\/title\/([a-f0-9-]{36})(?:\/|$)/i)
 if(dex){
  const data=await load(api+'/manga/'+dex[1]+'?'+params({includes:['cover_art','author']}))
  const [book]=dexBooks([data.data],lang,allow)
  if(!book)throw Error('Contenido restringido.')
  return [book]
 }
 const b={url,ref:url,source:'Web',title:host+' · '+new URL(url).pathname.slice(-60),kind:kind||'Manga',author:host}
 try{
  const d=await webData(url,lang,allow)
  Object.assign(b,{title:d.title,description:d.description,adult:d.adult,edition:d.language,poster:d.poster?'web:'+d.poster:''})
  if(!kind)b.kind=({manhwa:'Manhwa',manhua:'Manhua',comic:'Cómic'})[(d.description.slice(0,220)+' '+d.title+' '+url).toLowerCase().match(/manhwa|manhua|comic/)?.[0]]||'Manga'
  return [b,d.chapters.filter(c=>acceptLanguage(lang,c.lang))]
 }catch(e){
  if(e.message==='Contenido restringido.')throw e
  b.issue=e.message;return [b,[]]
 }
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
async function load(url,json=true,onURL){
 const start=performance.now(),c=new AbortController(),timer=setTimeout(()=>c.abort(),16000)
 let status=0
 try{
  const res=await fetch(via(url),{signal:c.signal})
  status=res.status
  onURL?.(res.headers.get('X-Reader-URL'))
  if([401,403].includes(res.status))throw Error('El sitio restringió el acceso. Probá en su visor o elegí otra fuente.')
  if(res.status===404||res.status===410)throw Error('El enlace ya no está disponible.')
  if(res.status===429)throw Error('El sitio recibió demasiadas solicitudes. Esperá unos minutos.')
  if(!res.ok)throw Error('Fuente no disponible. Verificá la conexión o volvé a intentar.')
  const data=await res.text()
  if(data.length>8000000)throw Error('Respuesta demasiado grande.')
  return json?JSON.parse(data):data
 }catch(e){
  if(c.signal.aborted)throw Error('El sitio tardó demasiado en responder.')
  throw e
 }finally{clearTimeout(timer);noteResponse(url,c.signal.aborted?408:status,performance.now()-start)}
}
let registry={...defaults,...JSON.parse(localStorage.getItem('wm-links')||'{}')}
try{configureCatalog(registry.routes)}catch{}
export async function updateLinks(){
 const links=await load('https://raw.githubusercontent.com/TC-KANE/WitchManga/main/sources.json')
 for(const k of ['WEBTOON','Olympus','ManhwaWeb']){
  const u=new URL(links[k])
  if(u.protocol!=='https:'||u.username||u.password||u.port)throw Error()
 }
 if(!Array.isArray(links.excludedGroups)||links.excludedGroups.length>5000||links.excludedGroups.some(x=>typeof x!=='string'))throw Error()
 configureCatalog(links.routes)
 registry=links;localStorage.setItem('wm-links',JSON.stringify(links))
}
export const sourceLink=(k,lang,q)=>registry[k].replace('/es/search',lang==='en'?'/en/search':'/es/search').replace('{q}',encodeURIComponent(q))
export function category(lang){
 return /^ja/.test(lang)?'Manga':/^ko/.test(lang)?'Manhwa':/^zh/.test(lang)?'Manhua':'Cómic'
}
export const langs=l=>l==='es'?['es','es-la']:l==='en'?['en']:['es','es-la','en']
export const acceptLanguage=(lang,code)=>langs(lang).includes(code)||lang==='both'&&code==='und'
const ratings=allow=>allow?['safe','suggestive','erotica','pornographic']:['safe']
function params(ob){
 const p=new URLSearchParams()
 for(const [k,v] of Object.entries(ob))if(Array.isArray(v))v.forEach(x=>p.append(k+'[]',x));else if(v!==undefined)p.set(k,v)
 return p
}
export async function searchDex(q,lang,allow,offset=0,genre){
 const includedTags=await genreId(genre)
 const data=await load(api+'/manga?'+params({includedTags,title:q||undefined,limit:20,offset,includes:['cover_art','author'],contentRating:ratings(allow),availableTranslatedLanguage:langs(lang),'order[followedCount]':q?undefined:'desc'}))
 return dexBooks(data.data.filter(x=>!Array.isArray(x.attributes.availableTranslatedLanguages)||x.attributes.availableTranslatedLanguages.some(l=>langs(lang).includes(l))),lang,allow)
}
function dexBooks(rows,lang,allow){
 return rows.filter(x=>ratings(allow).includes(x.attributes.contentRating)).map(x=>{
  const a=x.attributes,language=a.originalLanguage||'',alt=a.altTitles||[]
  const title=a.title[lang]||a.title.en||Object.values(a.title)[0]
  const native=language.split('-')[0]
  const original=alt.find(t=>t[native])?.[native]||a.title[language]||alt.find(t=>t[language])?.[language]||title
  const cover=x.relationships.find(i=>i.type==='cover_art')?.attributes?.fileName
  return {aliases:[...Object.values(a.title),...alt.flatMap(t=>Object.values(t))],source:'MangaDex',ref:x.id,kind:category(language),title,original,language,description:(a.description?.[lang]||a.description?.es||a.description?.en||'').slice(0,4000),
   publication:a.status,chapterTotal:Number(a.lastChapter)||null,year:a.year,
   author:x.relationships.filter(i=>i.type==='author').map(i=>i.attributes?.name).join(', '),
   adult:a.contentRating!=='safe',genres:a.tags.map(t=>t.attributes.name.en),
   poster:cover?'https://uploads.mangadex.org/covers/'+x.id+'/'+cover+'.256.jpg':'',
   url:'https://mangadex.org/title/'+x.id}
 })
}
export const pepper={source:'Pepper&Carrot',title:'Pepper & Carrot',description:'Pepper es una joven bruja que aprende a hacer magia junto a su gato Carrot en el mundo de Hereva.',original:'Pepper & Carrot',author:'David Revoy · CC BY 4.0',kind:'Cómic',ref:'pepper',url:pc,poster:pc+'/cache/gfx_Pepper-and-Carrot_by-David-Revoy_E39_480x399px_89q_330229.jpg'}
const xml=s=>new DOMParser().parseFromString(s,'application/xml')
const value=(n,s)=>n.querySelector(s)?.textContent.trim()
export function webtoon(href){
 const u=new URL(href)
 const m=u.pathname.match(/^\/(es|en)\/[\w-]+\/[\w-]+\/(?:list|rss|[^/]+\/viewer)\/?$/)
 const no=u.searchParams.get('title_no')
 if(!['www.webtoons.com','m.webtoons.com'].includes(u.hostname)||!m||!/^\d+$/.test(no))throw Error('Pegá el enlace de una serie de WEBTOON en español o inglés.')
 const base='https://www.webtoons.com/'+u.pathname.split('/').slice(1,4).join('/')
 return {source:'WEBTOON',kind:'Manhwa',ref:base+'/rss?title_no='+no,url:base+'/list?title_no='+no,edition:m[1]}
}
export async function episodes(b,lang,allow,offset=0,order="desc"){
 if(b.adult&&!allow)throw Error('Contenido restringido.')
 if(b.source==='Web'){
  const d=await webData(b.url,lang,allow)
  b.description=d.description||b.description;b.edition=d.language
  if(d.poster&&!b.poster)b.poster='web:'+d.poster
  return d.chapters.filter(c=>acceptLanguage(lang,c.lang))
 }
 if(b.source==='Olympus')return lang==='en'?[]:olympusEpisodes(b,allow)
 if(b.source==='WEBTOON'){
  if(!langs(lang).includes(b.edition))return []
  const doc=xml(await load(b.ref,false).catch(()=>'<rss/>'))
  b.title=value(doc,'channel > title')||b.title
  b.description=value(doc,'channel > description')?.slice(0,4000)||b.description
  const poster=publicLink(value(doc,'channel > image > url'),b.url)
  if(poster)b.poster='web:'+poster
  const rows=[...doc.querySelectorAll('item')].map(item=>{
   const link=value(item,'link')
   return {id:link,external:link,label:value(item,'title'),lang:b.edition,credit:'WEBTOON'}
  }).filter(c=>c.external?.startsWith('https://www.webtoons.com/'))
  if(!rows.length){
   const root=document.createElement('template')
   root.innerHTML=await load('web:'+b.url,false)
   const id=new URL(b.url).searchParams.get('title_no'),seen=new Set()
   for(const a of root.content.querySelectorAll('a[href]')){
    const link=publicLink(a.getAttribute('href'),b.url)
    if(!link)continue
    const u=new URL(link),num=u.searchParams.get('episode_no')
    if(u.hostname!=='www.webtoons.com'||!u.pathname.startsWith('/'+b.edition+'/')||!u.pathname.endsWith('/viewer')||u.searchParams.get('title_no')!==id||!/^\d+$/.test(num)||seen.has(num))continue
    seen.add(num)
    rows.push({id:link,external:link,label:a.querySelector('.subj')?.textContent.trim()||'Episodio '+num,lang:b.edition,credit:'WEBTOON'})
   }
   if(!rows.length)throw Error('No encontramos capítulos públicos en esta ficha.')
  }
  return rows
 }
 if(b.source==='Pepper&Carrot'){
  const lists=await Promise.allSettled((lang==='both'?['es','en']:[lang]).map(async l=>{
   const url=pc+'/'+l+'/webcomics/peppercarrot.html'
   const root=document.createElement('template'),found=new Map()
   root.innerHTML=await load(url,false)
   for(const a of root.content.querySelectorAll('a[href]')){
    const id=publicLink(a.getAttribute('href'),url)
    if(!id||!id.startsWith(pc+'/'+l+'/webcomic/'))continue
    const m=new URL(id).pathname.match(/\/ep(\d+)_[^/]+\.html$/)
    if(m)found.set(id,{id,num:Number(m[1]),label:a.textContent.trim()||a.title||'Ep. '+m[1],lang:l,credit:b.author})
   }
   return [...found.values()]
  }))
  const rows=lists.flatMap(x=>x.value||[]).sort((a,b)=>b.num-a.num)
  if(!rows.length)throw Error('No se pudo consultar Pepper & Carrot.')
  return rows
 }
 const data=await load(api+'/manga/'+b.ref+'/feed?'+params({limit:100,offset,translatedLanguage:langs(lang),includes:['scanlation_group'],contentRating:ratings(allow),'order[chapter]':order,'order[volume]':order}))
 const rows=data.data.filter(c=>langs(lang).includes(c.attributes.translatedLanguage)&&!c.attributes.isUnavailable&&!c.relationships.some(g=>registry.excludedGroups.includes(g.id))).map(c=>{
  const a=c.attributes
  return {id:c.id,label:['Cap. '+(a.chapter||'especial'),a.title].filter(Boolean).join(' · '),
   volume:a.volume,lang:a.translatedLanguage,external:a.externalUrl,
   credit:c.relationships.filter(g=>g.type==='scanlation_group').map(g=>g.attributes?.name||g.id).join(', ')||'MangaDex'}
 })
 rows.more=offset+100<Math.min(data.total,10000)
 return rows
}
export async function images(b,c,allow){
 try{
  const panels=await getPanels(b,c,allow)
  if(!panels.length)throw Error('No hay páginas disponibles.')
  pageListOK(b.url)
  return panels
 }catch(e){noteIssue(b.url,e.message);throw e}
}
async function getPanels(b,c,allow){
 if(b.adult&&!allow)throw Error('Contenido restringido.')
 if(b.source==='Web'){
  const d=await webData(c.id,c.lang,allow)
  if(d.language!=='und'&&c.lang!=='und'&&d.language!==c.lang)throw Error('El capítulo está en otro idioma.')
  if(!d.pages.length){
   parsed.delete([c.lang,allow,c.id].join('|'))
   throw Error(d.partial?'El sitio solo entrega una vista previa. Abrí el capítulo completo en su visor.':'El sitio no entregó páginas de lectura. Probá su visor u otra fuente.')
  }
  if(new URL(c.id).hostname==='www.moarmanga.com'){
   for(const dir of ['next','prev']){
    const adjacent=d.chapters.find(x=>x.nav===dir)
    c[dir]=adjacent?{...adjacent,next:undefined,prev:undefined}:undefined
   }
  }
  return d.pages
 }
 if(b.source==='Olympus')return olympusPages(b,c,allow)
 if(b.source==='Pepper&Carrot'){
  const html=await load(c.id,false)
  return [...new Set([...html.matchAll(/src="(https:\/\/www\.peppercarrot\.com\/0_sources\/[^"]+\/low-res\/[^"]+\.(?:jpg|png|webp))"/g)].map(x=>x[1]))]
 }
 const r=await load(api+'/at-home/server/'+c.id+'?forcePort443=true')
 const base=publicLink(r.baseUrl)
 if(!base)throw Error('Servidor de imágenes no disponible.')
 const prefix=/(^|\.)mangadex\.network$|^uploads\.mangadex\.org$/.test(new URL(base).hostname)?'':'web:'
 const quality=JSON.parse(localStorage.getItem('wr-options')||'{}')
 const reduced=(quality.reduced||quality.saver||navigator.connection?.saveData)&&r.chapter.dataSaver?.length===r.chapter.data.length
 return (reduced?r.chapter.dataSaver:r.chapter.data).map(name=>prefix+base.replace(/\/$/,'')+(reduced?'/data-saver/':'/data/')+r.chapter.hash+'/'+encodeURIComponent(name))
}

// Only metadata, public chapter links and image URLs. Never execute the site's scripts.
function olympusData(html){
 const s=html.match(/<script[^>]+id="__NUXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)
 if(!s)throw Error('El formato de Olympus cambió.')
 const rows=JSON.parse(s[1]),info=rows.find(r=>r&&typeof r==='object'&&'is_mature' in r)
 if(!info||typeof rows[info.is_mature]!=='boolean')throw Error('No se pudo verificar la clasificación.')
 return {adult:rows[info.is_mature],title:rows[info.name],count:rows[info.chapter_count]}
}
const olympus='https://olympusxyz.com'
const chapterRef=id=>({id,number:Number(id.split('/').pop()),label:'Cap. '+id.split('/').pop(),credit:'Olympus Scanlation',lang:'es'})
function olyLinks(html,path){
 const prefix=path+'/capitulo/'
 return [...new Set([...html.matchAll(/href="(\/series\/[\w-]+\/capitulo\/[\d.-]+)"/g)].map(m=>m[1]).filter(p=>p.startsWith(prefix)))].map(chapterRef)
}
export async function olympusTitle(url,allow){
 const u=new URL(url),path=u.pathname.match(/^\/series\/[\w-]+/)?.[0]
 if(!path||!['olympusxyz.com','olympusbiblioteca.com'].includes(u.hostname))throw Error('Revisá el enlace de Olympus.')
 const html=await olympusHTML(path)
 const meta=olympusData(html)
 if(meta.adult&&!allow)throw Error('Título restringido por los ajustes de contenido.')
 const links=olyLinks(html,path)
 const selected=olyLinks('href="'+u.pathname+'"',path)
 return {source:'Olympus',totalChapters:meta.count,ref:path,title:meta.title,description:parseSite(html,olympus+path,'es',allow).description,author:'Olympus Scanlation',kind:'Manhwa',url:olympus+path,adult:meta.adult,edition:'es',start:[...selected,...links],poster:html.match(/property="og:image" content="(https:\/\/olympusxyz.com\/img\/[^"]+)"/)?.[1]}
}
const cache=new Map()
function olympusHTML(path){
 const old=cache.get(path)
 if(old?.until>Date.now())return old.value
 if(cache.size>=5)cache.delete(cache.keys().next().value)
 const value=load('web:'+olympus+path,false).catch(e=>{cache.delete(path);throw e})
 cache.set(path,{value,until:Date.now()+45000})
 return value
}
const unique=rows=>[...new Map(rows.map(c=>[c.id,c])).values()].sort((a,b)=>parseFloat(b.id.split('/').pop())-parseFloat(a.id.split('/').pop()))
async function olympusEpisodes(b,allow){
 const [html,fresh]=await Promise.all([olympusHTML('/').catch(()=>''),olympusTitle(b.url,allow)])
 const rows=unique([...b.start.filter(c=>!c.inferred),...olyLinks(html,b.ref),...fresh.start])
 const n=fresh.totalChapters
 // Infer intermediate numbers only if the published endpoints agree with the count.
 if(Number.isInteger(n)&&n<=2000&&n>rows.length&&rows[0]?.number===n&&rows.at(-1).number===1&&rows.every(c=>Number.isInteger(c.number))){
  for(let i=2;i<n;i++)rows.push({...chapterRef(b.ref+'/capitulo/'+i),inferred:true})
 }
 b.start=unique(rows.reverse())
 return b.start
}
async function olympusPages(b,c,allow){
 const html=await load('web:'+olympus+c.id,false)
 const meta=olympusData(html)
 if(meta.adult&&!allow)throw Error('Contenido restringido.')
 const number=Number(c.id.split('/').pop())
 const heading=html.match(/<title>\s*Capítulo\s+([\d.,]+)/i)?.[1]
 if(!heading||Number(heading.replace(',','.'))!==number||meta.title!==b.title)throw Error('Olympus devolvió otra obra o capítulo.')
 const root=document.createElement('template')
 root.innerHTML=html
 const ordered=new Map()
 for(const img of root.content.querySelectorAll('img[alt]')){
  const page=Number(img.alt.match(/p[aá]gina\s+(\d+)$/i)?.[1])
  const src=publicLink(img.getAttribute('data-src')||img.getAttribute('src'),olympus+c.id)
  if(page&&src&&new URL(src).pathname.startsWith('/comics/'))ordered.set(page,'web:'+src)
 }
 if(!ordered.size||Math.max(...ordered.keys())!==ordered.size)throw Error('Olympus no entregó todas las páginas.')
 const links=olyLinks(html,b.ref)
 c.next=links.filter(x=>x.number>number).sort((a,b)=>a.number-b.number)[0]
 c.prev=links.filter(x=>x.number<number).sort((a,b)=>b.number-a.number)[0]
 b.start=unique([...b.start,...links])
 return Array.from({length:ordered.size},(_,i)=>ordered.get(i+1))
}
export function parsedRetry(c,allow){parsed.delete([c.lang,allow,c.id].join("|"))}

let tagMap
async function genreId(name){
 if(!name||name==='all')return undefined
 if(!tagMap)tagMap=new Map((await load(api+'/manga/tag')).data.map(x=>[x.attributes.name.en,x.id]))
 const id=tagMap.get(name)
 if(!id)throw Error('Género no disponible')
 return [id]
}
