import {noteResponse,priority} from './health'
import {editionLanguage,publicLink} from './openweb'
import {via} from './sources'

export function domainsOf(text){
 const domains=new Set()
 for(const raw of text.split(/[\s,;]+/).filter(Boolean)){
  const url=publicLink(/^https?:/i.test(raw)?raw:'https://'+raw)
  if(!url)throw Error('Revisá el dominio. Usá un sitio público como ejemplo.com.')
  domains.add(new URL(url).hostname.replace(/^www\./,''))
 }
 return [...domains]
}
export const matchDomain=(host,domains)=>!domains.length||domains.some(d=>host===d||host.endsWith('.'+d))

export async function request(url,signal){
 const c=new AbortController(),cancel=()=>c.abort()
 if(signal.aborted)throw Error()
 const start=performance.now(),timer=setTimeout(cancel,9000)
 let status=0
 signal.addEventListener('abort',cancel)
 try{
  const r=await fetch(via('web:'+url),{signal:c.signal})
  status=r.status
  if(!r.ok)throw Error([401,403].includes(status)?'Acceso restringido':status===429?'Demasiadas consultas':'HTTP '+status)
  const s=await r.text()
  if(s.length>2500000)throw Error()
  return s
 }finally{
  if(!signal.aborted)noteResponse(url,c.signal.aborted?408:status,performance.now()-start)
  clearTimeout(timer);signal.removeEventListener('abort',cancel)
 }
}
// Match whole words, including punctuation variants and accented Latin scripts.
const clean=s=>String(s||'').normalize('NFKD').toLowerCase().replace(/\p{M}+/gu,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim()
const formats=/^(?:mangas?|manhwas?|manwhas?|manhuas?|comics?|webtoons?)$/
export function splitQuery(raw,kind){
 const parts=raw.trim().split(/\s+/)
 let format
 if(parts.length>1){
  if(formats.test(clean(parts[0])))format=parts.shift()
  else if(formats.test(clean(parts.at(-1))))format=parts.pop()
 }
 const hinted=clean(format).replace(/s$/,'')
 return {term:parts.join(' '),kind:kind||({manga:'Manga',comic:'Cómic',manhwa:'Manhwa',manwha:'Manhwa',manhua:'Manhua',webtoon:'Manhwa'}[hinted]||'')}
}
function titleScore(term,title){
 const t=clean(title),q=clean(term)
 if(!q||!t)return 0
 if(t===q)return 110
 if((' '+t+' ').includes(' '+q+' '))return t.startsWith(q+' ')?95:85
 if(q.length>=4&&q.includes(' ')&&t.split(' ').includes(q.replaceAll(' ','')))return 80
 const words=q.split(' ').filter(w=>!['a','of','the','de','del','la','los','las','and','y'].includes(w))
 const names=new Set(t.split(' '))
 return words.length>1&&words.every(w=>names.has(w))?65:0
}
export function rankCatalog(rows,term,kind){
 return rows.filter(b=>!kind||kind===b.kind).map(b=>{
  const aliases=b.aliases||[]
  const matched=aliases.find(a=>clean(a)===clean(term))||aliases.find(a=>titleScore(term,a)>titleScore(term,b.title))
  const score=Math.max(...[b.title,b.original,...aliases].map(name=>titleScore(term,name)))
  const {aliases:unused,...entry}=b
  return {...entry,title:matched||b.title,score:score?score+(score===110?35:13):0}
 }).filter(x=>x.score).sort((a,b)=>b.score-a.score)
}
const irrelevant=/(^|\.)(wikipedia|fandom|reddit|facebook|instagram|imdb|youtube|youtu|tiktok|pinterest|ebay|amazon|x|twitter|goodreads|myanimelist|anilist|crunchyroll|netflix|rottentomatoes|mercadolibre|twitch|wikia|ign)\./i
const publisher=/(^|\.)(webtoons\.com|tappytoon\.com|tapas\.io|viz\.com|mangaplus\.shueisha\.co\.jp|mangadex\.org|lezhinus\.com|globalcomix\.com|mangatoon\.mobi|dcuniverseinfinite\.com|marvel\.com|webcomicsapp\.com)$/
const readerPath=/\/(manga|manhwa|manhua|comics?|webtoons?|read|leer|lectura|online|series?|obra|titulo|title|book|chapter|capitulo|viewer|lector|webcomic|comicbook|issue|graphic-novels?)(?:[\/._?-]|$)|\/list\?title_no=|[?&]title_no=/
const notSeries=/\/(?:news|blog|noticias|articulos?|articles?|reviews?|wiki|wikis|tag|tags|category|genero|genres?|videos?|shop|tienda|product|products|merch|search|buscar|foro|forum|anime|movies|characters?|listas|rankings?|calendar|author|20\d\d\/\d\d)(?:\/|$)|\.(pdf|zip|jpg|png|webp)$/
const editorial=/\b(?:donde (?:ver|leer)|como leer|how to read|where to read|cuando sale|release date|for sale|comprar|mejores|top \d+|explicado|trailer|pelicula|merchandising|how to watch|para empezar|orden de lectura|anime online|videojuegos|live action|calendario|figurines|critica|noticias|review|resumen|spoilers?|opening|watch online)\b/
const seriesHost=/manga|manhwa|manwha|manhua|comic|webtoon|scans?|lector|leer|readcomic/
export function candidate(title,link,context,explicit=false){
 const {term,domains,kind,adult,lang}=context
 const url=publicLink(link)
 if(!title||!url)return
 const u=new URL(url),host=u.hostname,path=u.pathname.toLowerCase()
 if(!enabled(siteFor(host),context)||!matchDomain(host,domains)||irrelevant.test(host)||!path.slice(1)||notSeries.test(path)||/^(?:www\.)?webnovel.com$/.test(host)&&!path.includes('/comic/'))return
 if(lang==='es'&&/^\/en(?:\/|$)/.test(path)||lang==='en'&&/^\/es(?:\/|$)/.test(path))return
 const declared=editionLanguage('',url)
 if(declared&&declared!=='es'&&declared!=='en'||declared&&lang!=='both'&&declared!==lang)return
 const name=clean(title)
 if(lang==='es'&&/\b(?:english|en ingles)\b/.test(name)||lang==='en'&&/\b(?:spanish|en espanol|espanol latino)\b/.test(name))return
 if(editorial.test(name))return
 let slug
 try{slug=decodeURIComponent(path)}catch{return}
 const match=titleScore(term,title)||Math.min(70,titleScore(term,slug))
 if(!match)return
 const strong=readerPath.test(path+u.search),official=publisher.test(host)
 const reading=/\b(lee|leer|read|capitulos?|chapters?|episodios?|episodes?|lectura|online|issue|tomo|vol)\b/.test(name)
 const niche=seriesHost.test(host)
 if(!strong&&!official&&!explicit&&!(niche&&(reading||match>=85))&&!(domains.length&&reading))return

 const flagged=adultHost(host)||/18\+|\+18|hentai|porn|nsfw|adult|erotica|sexcomic/i.test(title+' '+url)
 if(flagged&&!adult)return
 const type=name.match(/\b(manhwa|manwha|manhua|comic|manga)\b/)?.[1]?.replace('manwha','manhwa')
 const requested=clean(kind)
 if(kind&&type&&type!==requested&&!['manga','comic'].includes(type))return
 if(kind&&/\/(manhua|manhwa)\//.test(path)&&!path.includes('/'+requested+'/'))return
 const chapter=/(?:chapter|capitulo|episode|issue)[- /#.:]*\d+/.test(name+' '+path)
 const spinoff=clean(title.split(/[:|–—]/)[0])===clean(term)&&title.includes(':')&&!chapter
 const score=match-(spinoff?18:0)+(strong?14:0)+(official?16:0)+(niche?6:0)+(reading?4:0)+(kind&&requested===type?14:0)-(chapter?38:0)
 return {title:title.trim().slice(0,180),url,host,adult:flagged,score}
}
function extract(rows,context){
 return rows.map(([title,url])=>candidate(title,url,context)).filter(Boolean)
}
export async function webSearch(context,engine){
 const {term,domains,lang,kind,adult,signal}=context
 const sites=domains.length?domains.map(d=>'site:'+d).join(' OR '):''
 const keyword=clean(kind)||'manga'
 const quoted='"'+term.replaceAll('"','')+'"'
 const intent=lang==='es'?'leer capítulos':lang==='en'?'read chapters':'online'
 if(engine==='bing'){
  const q=[term,keyword,lang==='es'?'en español':lang==='en'?'in english':'',sites].filter(Boolean).join(' ')
  const params=new URLSearchParams({format:'rss',q})
  if(lang!=='both'){params.set('setlang',lang);params.set('mkt',lang==='es'?'es-AR':'en-US')}
  params.set('adlt',adult?'off':'strict')
  const rss=await request('https://www.bing.com/search?'+params.toString().replaceAll('+','%20'),signal)
  const doc=new DOMParser().parseFromString(rss,'application/xml')
  if(doc.querySelector('parsererror'))throw Error('RSS inválido')
  return extract([...doc.querySelectorAll('item')].map(item=>[item.querySelector('title')?.textContent,item.querySelector('link')?.textContent]),context)
 }
 const q=[quoted,keyword,intent,lang==='es'?'español':lang==='en'?'english':'',sites].filter(Boolean).join(' ')
 const params=new URLSearchParams({q,kp:adult?'-2':'1'})
 const template=document.createElement('template')
 template.innerHTML=await request('https://html.duckduckgo.com/html/?'+params,signal)
 const rows=[]
 for(const a of template.content.querySelectorAll('a.result__a[href]')){
  const link=publicLink(a.getAttribute('href'),'https://duckduckgo.com')
  if(link)rows.push([a.textContent,new URL(link).searchParams.get('uddg')||link])
 }
 if(!rows.length&&!template.content.querySelector('.no-results'))throw Error('Buscador no disponible')
 return extract(rows,context)
}
export async function webtoonSearch(context,language){
 const {term,signal,adult}=context
 const template=document.createElement('template')
 template.innerHTML=await request('https://www.webtoons.com/'+language+'/search?keyword='+encodeURIComponent(term),signal)
 const rows=[]
 for(const a of template.content.querySelectorAll('a[href*="title_no="]')){
  const title=a.querySelector('.title')?.textContent
  const hit=candidate(title,publicLink(a.getAttribute('href'),'https://www.webtoons.com'),context)
  if(!hit||hit.host!=='www.webtoons.com'||!hit.url.includes('/'+language+'/'))continue
  if(a.querySelector('[data-title-unsuitable-for-children="true"]'))hit.adult=true
  if(hit.adult&&!adult)continue
  const img=publicLink(a.querySelector('img')?.getAttribute('src'))
  if(img)hit.poster='web:'+img
  rows.push({...hit,score:hit.score+10})
 }
 return rows
}
export function ranked(hits){
 const kept=[],seen=new Set(),bySite=new Map()
 for(const hit of [...hits].sort((a,b)=>priority(b)-priority(a))){
  const u=new URL(hit.url),host=u.hostname.replace(/^www\./,'')
  const id=host+(host==='mangadex.org'?u.pathname.split('/').slice(0,3).join('/'):u.pathname.replace(/\/$/,'')+u.search)
  if(seen.has(id)||(bySite.get(host)||0)>=5)continue
  seen.add(id);bySite.set(host,(bySite.get(host)||0)+1)
  kept.push(hit)
 }
 return kept
}
// A saved search template provides a direct route even for unindexed sites.
export async function siteSearch(context,template){
 const url=publicLink(template.replaceAll('{q}',encodeURIComponent(context.term)))
 if(!url)return []
 const root=document.createElement('template')
 root.innerHTML=await request(url,context.signal)
 const host=new URL(url).hostname,rows=[]
 for(const a of root.content.querySelectorAll('a[href]')){
  const link=publicLink(a.getAttribute('href'),url)
  if(!link||link===url||new URL(link).hostname!==host)continue
  const title=(a.getAttribute('title')||a.querySelector('img')?.alt||a.textContent).trim()
  const hit=candidate(title,link,context,true)
  if(hit)rows.push(hit)
 }
 return rows
}

// Prefer links returned by the site's own series search over individual episodes.
export async function spanishSeries(context){
 const root=document.createElement('template')
 const url='https://www.moarmanga.com/es/?'+new URLSearchParams({s:context.term})
 root.innerHTML=await request(url,context.signal)
 const results=[]
 for(const a of root.content.querySelectorAll('a.series-card-link[href]')){
  const title=a.querySelector('.series-card-title')?.textContent?.trim()
  const hit=candidate(title,publicLink(a.getAttribute('href'),url),context)
  if(hit?.host==='www.moarmanga.com'&&hit.url.startsWith('https://www.moarmanga.com/es/manga/'))results.push({...hit,score:hit.score+20})
 }
 return results
}

// Verify ambiguous results with bounded concurrency. Keep only language codes.
const languages=new Map()
export function languageGate({lang,signal}){
 const pending=new Map(),queue=[]
 let running=0
 function pump(){
  while(queue.length&&running<3){
   const {url,resolve}=queue.shift()
   if(signal.aborted){resolve(false);continue}
   running++
   request(url,signal).then(html=>{
    const code=editionLanguage(html,url)
    if(languages.size>=128)languages.delete(languages.keys().next().value)
    if(code)languages.set(url,{code,until:Date.now()+300000})
    resolve(code===lang)
   }).catch(()=>resolve(false)).finally(()=>{running--;pump()})
  }
 }
 return hit=>{
  if(lang==='both'||hit.source)return true
  if(hit.edition)return hit.edition===lang
  const {url}=hit,code=editionLanguage('',url)
  if(code)return code===lang
  const cached=languages.get(url)
  if(cached?.until>Date.now())return cached.code===lang
  if(!pending.has(url))pending.set(url,new Promise(resolve=>{queue.push({url,resolve});pump()}))
  return pending.get(url)
 }
}

import {adultHost,siteFor,enabled,directSites,catalogURL} from './catalog'
const indexes=new Map()
async function indexSite(site,lang,ctx){
 const url=catalogURL(site,lang,ctx.term)
 const cached=indexes.get(url)
 if(cached?.until>Date.now())return cached.links
 const root=document.createElement('template')
 root.innerHTML=await request(url,ctx.signal)
 const links=new Map()
 for(const a of root.content.querySelectorAll('a[href]')){
  const link=publicLink(a.getAttribute('href'),url)
  if(!link||links.has(link))continue
  const u=new URL(link)
  if(siteFor(u.hostname)?.domain!==site.domain||!site.pattern.test(u.pathname))continue
  let title=a.title||a.getAttribute('aria-label')||a.querySelector('img')?.alt||a.textContent
  if(site.domain==='mangatoon.mobi'){
   if(!u.searchParams.has('content_id'))continue
   title=u.pathname.split('/').pop().replaceAll('-',' ')
  }
  title=title.replace(/#\/?_h_i_g_h_L_i_g_h_t_#|^Read /gi,'').replace(/\s+/g,' ').trim()
  if(title&&title.length<=180)links.set(link,title)
 }
 if(indexes.size>=12)indexes.delete(indexes.keys().next().value)
 indexes.set(url,{links,until:Date.now()+180000})
 return links
}
export function catalogTasks(ctx){
 const tasks=[]
 const sources=[...directSites]
 if(ctx.domains.includes('olympusxyz.com'))sources.push({...siteFor('olympusxyz.com'),path:'/series'})
 for(const s of sources){
  if(!s.pattern||!enabled(s,ctx)||!matchDomain(s.host,ctx.domains))continue
  if(!ctx.domains.length&&!s.path.includes('{q}')&&s.name!=='Olympus'&&!['Asura Scans','Lector XD','Ragnarok Scanlation'].includes(s.name))continue
  for(const lang of s.lang!=='both'?[s.lang]:ctx.lang==='both'?['es','en']:[ctx.lang]){
   tasks.push(indexSite(s,lang,ctx).then(links=>{
    const hits=[]
    for(const [url,title] of links){
     const hit=candidate(title,url,ctx,true)
     if(hit)hits.push({...hit,score:hit.score+22,edition:lang})
    }
    return hits
   }))
  }
 }
 return tasks
}

