import {manhwaWebSearch} from './core/providers/manhwaweb'
import {noteResponse,priority} from './health'
import {editionLanguage,publicLink} from './openweb'
import {requestSource} from './requests'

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
 return (await requestSource('web:'+url,{signal,max:2500000,priority:'background'})).text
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
 if(words.length>1&&words.every(w=>names.has(w)))return 65
 // Permit a substantial unfinished final word, without matching tiny substrings.
 const last=words.at(-1)
 if(last?.length>=4&&words.slice(0,-1).every(w=>names.has(w))&&[...names].some(w=>w.startsWith(last)))return 60
 return 0
}
export function rankCatalog(rows,term,kind){
 return rows.filter(b=>!kind||!b.kind||kind===b.kind).map(b=>{
  const aliases=b.aliases||[]
  const matched=aliases.find(a=>clean(a)===clean(term))||aliases.find(a=>titleScore(term,a)>titleScore(term,b.title))
  const score=Math.max(...[b.title,b.original,...aliases].map(name=>titleScore(term,name)))
  const entry=b
  return {...entry,title:matched||b.title,score:score?score+(score===110?35:13):0}
 }).filter(x=>x.score).sort((a,b)=>b.score-a.score)
}
const irrelevant=/(^|\.)(wikipedia|fandom|reddit|facebook|instagram|imdb|youtube|youtu|tiktok|pinterest|ebay|amazon|x|twitter|goodreads|myanimelist|anilist|crunchyroll|netflix|rottentomatoes|mercadolibre|twitch|wikia|ign)\./i
const publisher=/(^|\.)(webtoons\.com|tappytoon\.com|tapas\.io|viz\.com|mangaplus\.shueisha\.co\.jp|lezhinus\.com|globalcomix\.com|mangatoon\.mobi|dcuniverseinfinite\.com|marvel\.com|webcomicsapp\.com)$/
const readerPath=/\/(manga|manhwa|manhua|serie|comics?|webtoons?|read|leer|lectura|online|series?|obra|titulo|title|book|chapter|capitulo|viewer|lector|webcomic|comicbook|issue|graphic-novels?)(?:[\/._?-]|$)|\/list\?title_no=|[?&]title_no=/
const notSeries=/\/(?:news|blog|noticias|articulos?|articles?|reviews?|wiki|wikis|tag|tags|category|genero|genres?|videos?|shop|tienda|product|products|merch|search|buscar|foro|forum|anime|movies|characters?|listas|rankings?|calendar|author|20\d\d\/\d\d)(?:\/|$)|\.(pdf|zip|jpg|png|webp)$/
const editorial=/\b(?:donde (?:ver|leer)|como leer|how to read|where to read|cuando sale|release date|for sale|comprar|mejores|top \d+|explicado|trailer|pelicula|merchandising|how to watch|para empezar|orden de lectura|anime online|videojuegos|live action|calendario|figurines|critica|noticias|review|resumen|spoilers?|opening|watch online)\b/
const seriesHost=/manga|manhwa|manwha|manhua|comic|webtoon|scans?|lector|leer|readcomic/
export function candidate(title,link,context,explicit=false){
 const {term,domains,kind,adult,lang}=context
 const url=publicLink(link)
 if(!title||!url)return
 const u=new URL(url),host=u.hostname,path=u.pathname.toLowerCase()
 if(!autoSource(host)||!enabled(siteFor(host),context)||!matchDomain(host,domains)||irrelevant.test(host)||!path.slice(1)||notSeries.test(path)||/^(?:www\.)?webnovel.com$/.test(host)&&!path.includes('/comic/'))return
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
 const strong=readerPath.test(path+u.search),official=publisher.test(host)||siteFor(host)?.external
 const reading=/\b(lee|leer|read|capitulos?|chapters?|episodios?|episodes?|lectura|online|issue|tomo|vol)\b/.test(name)
 const niche=seriesHost.test(host)
 if(!strong&&!official&&!explicit&&!(niche&&(reading||match>=85))&&!(domains.length&&reading))return

 const flagged=adultHost(host)||siteFor(host)?.adult||/18\+|\+18|hentai|porn|nsfw|adult|erotica|sexcomic|\[uncut\]|\[steamy\]/i.test(title+' '+url)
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
 const q=[term,keyword,intent,lang==='es'?'español':lang==='en'?'english':'',sites].filter(Boolean).join(' ')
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
 const kept=[],seen=new Map()
 for(const hit of [...hits].sort((a,b)=>priority(b)-priority(a))){
  const u=new URL(hit.url),host=u.hostname.replace(/^www\./,'')
  if(!autoSource(u.hostname)&&!hit.cachedOnly)continue
  const params=new URLSearchParams(u.search);for(const k of [...params.keys()])if(/^utm_|^(?:ref|fbclid|gclid)$/.test(k))params.delete(k)
  params.sort()
  const id=host+u.pathname.replace(/\/$/,'')+(params.size?'?'+params:'')
  const prior=seen.get(id)
  if(prior){if((hit.source==='ManhwaWeb'&&prior.source!=='ManhwaWeb')||(hit.source==='Web'&&prior.source==='Kotatsu')){const j=kept.indexOf(prior);const result={...prior,...hit,poster:hit.poster||prior.poster,evidence:hit.evidence};kept[j]=result;seen.set(id,result);continue}if(!prior.poster&&hit.poster)prior.poster=hit.poster;if(!prior.evidence&&hit.evidence)prior.evidence=hit.evidence;if(!prior.edition&&hit.edition)prior.edition=hit.edition;continue}
  seen.set(id,hit);kept.push(hit)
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

// Check unknown editions without discarding a result for a missing declaration or failed request.
const languages=new Map()
export function languageGate({lang,signal}){
 const pending=new Map(),queue=[]
 let running=0
 const allowed=code=>!code||code==='und'||code===lang||lang==='es'&&code==='es-la'
 function pump(){
  while(queue.length&&running<3){
   const {url,resolve}=queue.shift()
   if(signal?.aborted){resolve('cancelled');continue}
   running++
   request(url,signal).then(html=>{
    const code=editionLanguage(html,url)||'und'
    if(languages.size>=128)languages.delete(languages.keys().next().value)
    languages.set(url,{code,until:Date.now()+300000})
    resolve(code)
   }).catch(()=>resolve(signal?.aborted?'cancelled':'und')).finally(()=>{running--;pump()})
  }
 }
 return async hit=>{
  if(retiredHost(new URL(hit.url).hostname))return false
  if(lang==='both')return true
  const {url}=hit,site=siteFor(new URL(url).hostname)
  const explicit=editionLanguage('',url)
  const known=explicit||hit.edition||(site?.lang!=='both'?site?.lang:undefined)
  if(known&&known!=='und'){hit.edition=known;return allowed(known)}
  const cached=languages.get(url)
  if(cached?.until>Date.now()){hit.edition=cached.code;return allowed(cached.code)}
  if(!pending.has(url))pending.set(url,new Promise(resolve=>{queue.push({url,resolve});pump()}))
  const code=await pending.get(url)
  if(code==='cancelled')return false
  hit.edition=code;return allowed(code)
 }
}

import {adultHost,siteFor,enabled,directSites,catalogURL,retiredHost,preferredHost,autoSource} from './catalog'
export function preferredSearchTasks(ctx){
 // Individually scoped searches are essential: combined site: expressions can be ignored.
 const tasks=[]
 for(const s of directSites.filter(s=>preferredHost(s.host)&&enabled(s,ctx)&&matchDomain(s.host,ctx.domains))){
  const scoped={...ctx,domains:[s.domain]}
  tasks.push(webSearch(scoped,'bing'))
  if(!ctx.saver)tasks.push(webSearch(scoped,'duck'))
 }
 return tasks
}
const indexes=new Map()
async function indexSite(site,lang,ctx){
 const url=catalogURL(site,lang,ctx.term),key=url+"|"+ctx.adult+"|"+(preferredHost(site.host)?ctx.term:"")
 const cached=indexes.get(key)
 if(cached?.until>Date.now())return cached.links
 const links=new Map(),visited=new Set(),pending=[url]
 const extractForm=(root,base)=>{
  const form=[...root.content.querySelectorAll('form')].find(f=>(!f.getAttribute('method')||f.getAttribute('method').toLowerCase()==='get')&&f.querySelector('input[type="search"][name],input[name="q"],input[name="buscar"],input[name="s"],input[name="search"]'))
  const input=form?.querySelector('input[type="search"][name],input[name="q"],input[name="buscar"],input[name="s"],input[name="search"]')
  const action=form&&publicLink(form.getAttribute('action')||base,base)
  if(action&&siteFor(new URL(action).hostname)?.domain===site.domain&&input){
   const target=new URL(action);target.searchParams.set(input.name,ctx.term)
   if(target.href!==base)return target.href
  }
 }
 const maxPages=preferredHost(site.host)&&ctx.term?(ctx.saver?2:3):1
 let failure
 while(pending.length&&visited.size<maxPages&&!ctx.signal?.aborted){
  const base=pending.shift()
  if(visited.has(base))continue
  visited.add(base)
  const root=document.createElement('template')
  try{root.innerHTML=await request(base,ctx.signal)}catch(e){failure=e;continue}
  for(const a of root.content.querySelectorAll('a[href]')){
   const link=publicLink(a.getAttribute('href'),base)
   if(!link||links.has(link))continue
   const u=new URL(link)
   if(siteFor(u.hostname)?.domain!==site.domain)continue
   if(preferredHost(site.host)&&ctx.term&&(a.rel==='next'||a.closest('.pagination,.pager,nav[aria-label*="pagin" i]'))&&u.pathname===new URL(base).pathname&&!visited.has(link)){
    const query=['buscar','q','s','search'].find(k=>new URL(base).searchParams.has(k))
    if(query&&u.searchParams.get(query)===ctx.term&&/^\d+$/.test(u.searchParams.get('page')||''))pending.push(link)
   }
   if(!site.pattern.test(u.pathname))continue
   let title=a.querySelector('.title,.titulo,.series-title,.manga-title,h2,h3,h4')?.textContent||a.title||a.getAttribute('aria-label')||a.querySelector('img')?.alt||a.textContent
   if(site.domain==='mangatoon.mobi'){
    if(!u.searchParams.has('content_id'))continue
    title=u.pathname.split('/').pop().replaceAll('-',' ')
   }
   title=title.replace(/#\/?_h_i_g_h_L_i_g_h_t_#|^Read /gi,'').replace(/\s+/g,' ').trim()
   const card=a.closest('article,li,.card,.manga-item,.series-card')||a
   const adult=/18\+|\+18|mature|nsfw|adulto|erotica/i.test(card.textContent+' '+title)
   if(adult&&!ctx.adult)continue
   if(title&&title.length<=180)links.set(link,{title,adult,poster:publicLink(a.querySelector('img')?.getAttribute('data-src')||a.querySelector('img')?.getAttribute('src'),base)})
  }
  // VerManhwa: use only a declared public GET search form if present; do not guess private APIs.
  if(preferredHost(site.host)&&!site.path.includes('{q}')&&ctx.term&&base===url){
   const direct=extractForm(root,base);if(direct)pending.unshift(direct)
  }
 }
 if(!links.size&&failure)throw failure
 if(indexes.size>=12)indexes.delete(indexes.keys().next().value)
 if(links.size)indexes.set(key,{links,until:Date.now()+180000})
 return links
}
export function catalogTasks(ctx,{preferredOnly=false,excludePreferred=false}={}){
 const tasks=[]
 const sources=[...directSites]
 if(ctx.domains.includes('olympusxyz.com'))sources.push({...siteFor('olympusxyz.com'),path:'/series'})
 for(const s of sources){
  if(preferredOnly&&!preferredHost(s.host)||excludePreferred&&preferredHost(s.host))continue
  if(!autoSource(s.host)||s.external||!s.pattern||!enabled(s,ctx)||!matchDomain(s.host,ctx.domains))continue
  if(ctx.saver&&!ctx.domains.length&&!s.path.includes('{q}')&&!preferredHost(s.host))continue
  if(!ctx.domains.length&&!s.path.includes('{q}')&&s.name!=='Olympus'&&!preferredHost(s.host)&&!['Asura Scans','Lector XD','Ragnarok Scanlation'].includes(s.name))continue
  if(s.domain==='manhwaweb.com'){
   tasks.push(manhwaWebSearch(ctx).then(rows=>{
    const ranked=rankCatalog(rows,ctx.term,'')
    const matched=new Set(ranked.map(r=>r.url))
    return [...ranked,...rows.filter(r=>!matched.has(r.url)).slice(0,4).map(r=>({...r,score:30}))].map(r=>({...r,score:r.score+35}))
   }))
   continue
  }
  for(const lang of s.lang!=='both'?[s.lang]:ctx.lang==='both'?['es','en']:[ctx.lang]){
   tasks.push(indexSite(s,lang,ctx).then(links=>{
    const hits=[]
    for(const [url,data] of links){
     const hit=candidate(data.title,url,ctx,true)
     if(hit)hits.push({...hit,adult:hit.adult||data.adult,poster:data.poster?'web:'+data.poster:undefined,score:hit.score+22,edition:lang,...(s.domain==='vermanhwa.com'?{source:'Web',ref:url,kind:ctx.kind||'Manhwa'}:{})})
    }
    return hits
   }))
  }
 }
 return tasks
}

