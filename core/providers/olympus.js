import {load} from '../transport'
import {publicLink,parseSite} from '../../openweb'
import {clearRequest} from '../../requests'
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
 return {source:'Olympus',totalChapters:meta.count,ref:path,title:meta.title,description:parseSite(html,olympus+path,'es',allow).description,author:'Olympus Scanlation',kind:'Manhwa',url:olympus+path,adult:meta.adult,edition:'es',start:links,poster:html.match(/property="og:image" content="(https:\/\/olympusxyz.com\/img\/[^"]+)"/)?.[1]}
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
 const fresh=await olympusTitle(b.url,allow)
 const rows=unique([...(b.start||[]).filter(c=>!c.inferred),...fresh.start])
 b.start=unique(rows.reverse())
 return b.start
}
async function olympusPages(b,c,allow,force){
 const html=await load('web:'+olympus+c.id,false,undefined,{force})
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
 b.start=unique([...(b.start||[]),...links])
 return Array.from({length:ordered.size},(_,i)=>ordered.get(i+1))
}

export const olympusAdapter={id:'Olympus',label:'Olympus',mode:'public',
 match:hit=>['olympusxyz.com','olympusbiblioteca.com'].includes(new URL(hit.url).hostname)&&new URL(hit.url).pathname.startsWith('/series/'),
 resolve:async(hit,ctx)=>[await olympusTitle(hit.url,ctx.adult)],
 async chapters(b,ctx){if(ctx.lang==='en')return [];if(ctx.force){cache.delete(b.ref);clearRequest('web:'+b.url)}return olympusEpisodes(b,ctx.adult)},
 pages:(b,c,ctx)=>olympusPages(b,c,ctx.adult,ctx.force)}

