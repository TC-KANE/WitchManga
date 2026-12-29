import {load,params} from '../transport'
import {category,languages as langs} from '../policy.mjs'
import {registry} from '../config'
import {publicLink} from '../../openweb'
const api='https://api.mangadex.org'
const ratings=allow=>allow?['safe','suggestive','erotica','pornographic']:['safe']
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

async function chapters(b,{lang,adult:allow,offset=0,order="desc",force}){
 const data=await load(api+'/manga/'+b.ref+'/feed?'+params({limit:100,offset,translatedLanguage:langs(lang),includes:['scanlation_group'],contentRating:ratings(allow),'order[chapter]':order,'order[volume]':order}),true,undefined,{force})
 const rows=data.data.filter(c=>langs(lang).includes(c.attributes.translatedLanguage)&&!c.attributes.isUnavailable&&!c.relationships.some(g=>registry.excludedGroups.includes(g.id))).map(c=>{
  const a=c.attributes
  return {id:c.id,label:['Cap. '+(a.chapter||'especial'),a.title].filter(Boolean).join(' · '),
   volume:a.volume,number:a.chapter==null?undefined:Number(a.chapter),lang:a.translatedLanguage,external:a.externalUrl,
   credit:c.relationships.filter(g=>g.type==='scanlation_group').map(g=>g.attributes?.name||g.id).join(', ')||'MangaDex'}
 })
 rows.more=offset+100<Math.min(data.total,10000)
 return rows
}

async function pages(b,c,ctx){
 const r=await load(api+'/at-home/server/'+c.id+'?forcePort443=true',true,undefined,{force:ctx.force})
 const base=publicLink(r.baseUrl)
 if(!base)throw Error('Servidor de imágenes no disponible.')
 const prefix=/(^|\.)mangadex\.network$|^uploads\.mangadex\.org$/.test(new URL(base).hostname)?'':'web:'
 const quality=JSON.parse(localStorage.getItem('wr-options')||'{}')
 const reduced=(quality.reduced||quality.saver||navigator.connection?.saveData)&&r.chapter.dataSaver?.length===r.chapter.data.length
 return (reduced?r.chapter.dataSaver:r.chapter.data).map(name=>prefix+base.replace(/\/$/,'')+(reduced?'/data-saver/':'/data/')+r.chapter.hash+'/'+encodeURIComponent(name))
}

let tagMap
async function genreId(name){
 if(!name||name==='all')return undefined
 if(!tagMap)tagMap=new Map((await load(api+'/manga/tag')).data.map(x=>[x.attributes.name.en,x.id]))
 const id=tagMap.get(name)
 if(!id)throw Error('Género no disponible')
 return [id]
}

const uuid=url=>new URL(url).pathname.match(/^\/title\/([a-f0-9-]{36})(?:\/|$)/i)?.[1]
export const dexAdapter={id:'MangaDex',label:'MangaDex',mode:'api',paginated:true,
 match:hit=>/^(?:www\.)?mangadex\.org$/.test(new URL(hit.url).hostname)&&!!uuid(hit.url),
 async resolve(hit,{lang,adult:allow}){
  if(hit.source==='MangaDex')return [{...hit}]
  const id=uuid(hit.url)
  if(!id)throw Error('Enlace de MangaDex inválido.')
  const data=await load(api+'/manga/'+id+'?'+params({includes:['cover_art','author']}))
  const [book]=dexBooks([data.data],lang,allow)
  if(!book)throw Error('Contenido restringido.')
  return [book]
 },
 search:(q,{lang,adult,offset=0,genre})=>searchDex(q,lang,adult,offset,genre),chapters,pages
}

