import {adultHost,siteFor,preferredHost} from './catalog'
import {usefulTitle} from './metadata'
// Parse inert fragments only. Never attach a provider's markup to the reader.
export function publicLink(raw,base){
 try{
  if(!raw?.trim()||raw.trim().startsWith('#'))return ''
  const u=new URL(raw.trim(),base)
  if(u.protocol!=='https:'||u.port||u.username||u.password||!/^[-a-z0-9.]+\.[a-z]{2,}$/.test(u.hostname)||/\.(local|localhost)$/.test(u.hostname)||u.href.length>8192)return ''
  u.hash='';return u.href
 }catch{return ''}
}
// Public artwork metadata only. Ignore placeholders instead of considering
// them valid covers. The chapter-image extractor keeps its own stricter rules.
export function artworkURL(raw,base){
 const u=publicLink(typeof raw==='string'?raw:'',base)
 if(!u)return ''
 const path=new URL(u).pathname
 return /(?:^|[\/_.-])(?:placeholder|no[-_]?image|no[-_]?cover|default[-_]?cover|loading|spinner|pixel|transparent|blank)(?:[\/_.-]|$)|\.svg$/i.test(path)?'':u
}
export function imageArtwork(img,base){
 if(!img)return ''
 const picture=img.closest('picture')
 const nodes=[img,...(picture?.querySelectorAll('source')||[])]
 const attrs=['data-src','data-lazy-src','data-original','data-lazy','data-image','data-cover','data-url','data-original-src']
 for(const attr of attrs)for(const node of nodes){
  const u=artworkURL(node.getAttribute(attr),base);if(u)return u
 }
 for(const attr of ['data-srcset','data-lazy-srcset','srcset'])for(const node of nodes){
  const options=(node.getAttribute(attr)||'').split(',').map(s=>s.trim().split(/\s+/)).map(([url,size])=>({url:artworkURL(url,base),size:parseFloat(size)||1})).filter(x=>x.url)
  if(options.length)return (options.filter(x=>x.size<=1000).sort((a,b)=>b.size-a.size)[0]||options.sort((a,b)=>a.size-b.size)[0]).url
 }
 return artworkURL(img.getAttribute('src'),base)
}
export function externalSearch(term,lang,adult,site=''){
 if(site.includes('{q}'))return publicLink(site.replaceAll('{q}',encodeURIComponent(term)))
 const u=new URL('https://www.google.com/search')
 u.searchParams.set('q',(site?'site:'+new URL(site).hostname+' ':'')+term+(site?'':' (manga OR manhwa OR manhua OR comic)'))
 if(lang!=='both')u.searchParams.set('lr','lang_'+lang)
 if(!adult)u.searchParams.set('safe','active')
 return u.href
}
// An edition in the URL takes priority over the site's interface language.
export function editionLanguage(html,url){
 const u=new URL(url)
 const locale=u.searchParams.get('lang')||u.searchParams.get('language')||
  u.pathname.match(/^\/(es|en|fr|pt|de|ja|ko|ru|zh|it|id|tr)(?:[-_][a-z]{2,4})?(?:\/|$)/i)?.[1]||
  u.hostname.match(/^(en|es)\./i)?.[1]
 const code=locale||html.match(/<html\b[^>]*\slang\s*=\s*["']?([a-z]{2,3})\b/i)?.[1]||
  html.match(/<meta\b[^>]*(?:property|name)=["'](?:og:locale|language)["'][^>]*content=["']([a-z]{2})/i)?.[1]
 return code?.toLowerCase().split(/[-_]/)[0]
}
const chapter=/(?:chapter|cap[ií]tulo|episode|episodio|entrega|ch|cap|ep|issue)[\s._:#/-]*([0-9]+(?:[.,][0-9]+)?)(?![a-z0-9])/i
export function parseSite(html,url,lang,allow,{chapterRequest=false}={}){
 const template=document.createElement('template')
 template.innerHTML=html
 const root=template.content,host=new URL(url).hostname
 const meta=name=>root.querySelector('meta[property="'+name+'"],meta[name="'+name+'"]')?.content||''
 const lm=/^(www\.)?leermanhwas\.com$/.test(host)
 const series=new URL(url).pathname.match(/^\/manhwa\/[\w-]+(?=\/|$)/)?.[0]
 const title=[meta('og:title'),root.querySelector('h1')?.textContent,root.querySelector('title')?.textContent].map(t=>usefulTitle(t,url)).find(Boolean)?.replace(/\s+- Leer Manhwa en Español Online.*$/i,'')||''
 if(/^(?:access denied|just a moment|attention required|checking your browser|captcha|forbidden)(?:\b|$)/i.test((root.querySelector('title,h1')?.textContent||'').trim()))throw Object.assign(Error('El sitio restringió el acceso. Abrí su visor o elegí otra fuente.'),{code:'SOURCE_RESTRICTED',stage:'extracción HTML'})
 const adult=adultHost(host)||/adult|mature|restricted|rta-5042|nsfw|18\+|\+18/i.test(meta('rating')+' '+meta('contentRating')+' '+title)
 if(adult&&!allow)throw Error('Contenido restringido.')
 const language=editionLanguage('',url)||(preferredHost(host)?'es':editionLanguage(html,url))||(['es','en'].includes(siteFor(host)?.lang)?siteFor(host).lang:'und')
 const externalViewer=/^(?:www\.)?(?:tumanga\.org|komiwa\.net)$/.test(host)
 const rows=new Map(),pages=new Set()
 const sameSite=id=>new URL(id).hostname.replace(/^www\./,'')===host.replace(/^www\./,'')
 // A catalogue may contain related titles and recommended chapter links.
 // When both URLs identify a work structurally, require the same work.
 const workPath=path=>path.match(/^\/(?:manga|manhwa|manhua|manwha|series|serie|obra|title|comic|comics)\/[^/]+(?=\/|$)/i)?.[0]
 const work=workPath(new URL(url).pathname)
 const sameWork=id=>{
  const other=workPath(new URL(id).pathname)
  return !work||!other||work===other
 }
 const numberedPath=/\/(?:leer|read|chapter|capitulo|episode|episodio)\/(\d+(?:[.,]\d+)?)\/?$/i
 // Some public catalogues deliver inert data rather than rendered links.
 // Restrict decoding to explicit chapter/page containers; never execute scripts.
 const payloads=[]
 const restrictedNode=node=>!!(node?.locked||node?.paid||node?.isLocked||node?.isPaid||node?.premiumOnly||node?.requiresPurchase)
 for(const script of root.querySelectorAll('script[type="application/json"],script#__NEXT_DATA__')){
  try{
   if(script.textContent.length>3000000)continue
   const data=JSON.parse(script.textContent)
   const queue=[{data,depth:0}],seen=new Set()
   while(queue.length&&seen.size<120){
    const {data:node,depth}=queue.shift()
    if(!node||typeof node!=='object'||Array.isArray(node)||seen.has(node)||restrictedNode(node))continue
    seen.add(node);payloads.push(node)
    if(depth<4)for(const key of ['props','pageProps','data','result','manga','manhwa','series','comic','chapter','episode','reader','reading','work'])if(node[key]&&typeof node[key]==='object')queue.push({data:node[key],depth:depth+1})
   }
  }catch{}
 }
 for(const a of root.querySelectorAll('a[href]')){
  const id=publicLink(a.getAttribute('href'),url)
  if(!id||id===url||rows.has(id)||!sameSite(id)||!sameWork(id))continue
  if(lm&&(!series||!new URL(id).pathname.startsWith(series+'/capitulo-')))continue
  if(a.closest('[data-locked=true],[data-paid=true],.locked,.paywall,.premium-only,.related,.recommendations,.recommended,.related-series'))continue
  const label=(a.querySelector('.chapter-name')?.textContent||a.textContent.trim()||a.title||'').replace(/\s+/g,' ').slice(0,120)
  const xd=host==='lectorxd.com'&&new URL(id).pathname.match(/^\/(?:manga|manhwa|manhua|comic)\/[\w-]+\/leer\/(\d+(?:\.\d+)?)\/?$/)
  if(host==='lectorxd.com'&&(!xd||new URL(id).pathname.split('/leer/')[0]!==new URL(url).pathname.split('/leer/')[0].replace(/\/$/,'')))continue
  const m=xd||label.match(chapter)||new URL(id).pathname.match(chapter)||new URL(id).pathname.match(numberedPath)||
   (a.closest('.chapters,.chapter-list,.wp-manga-chapter,.chapter-link')&&label.match(/^#?(\d+(?:[.,]\d+)?)$/))
  if(!m||rows.size>=2000)continue
  const nav=a.getAttribute('rel')
  const decimal=host==='www.moarmanga.com'&&id.match(/-capitulo-(\d+)-(\d+)\.html$/)
  const n=decimal?Number(decimal[1]+'.'+decimal[2]):Number(m[1].replace(',','.'))
  rows.set(id,{id,nav,external:externalViewer?id:undefined,label:nav==='next'||nav==='prev'?'Cap. '+n:label||'Cap. '+m[1],lang:editionLanguage('',id)||language,credit:host,number:n})
 }
 // Explicit chapter metadata can carry actual public links even on a hydrated series.
 for(const node of payloads){
  const list=node.chapters||node.episodes||node.chapterList
  if(!Array.isArray(list))continue
  for(const entry of list.slice(0,2000)){
   if(!entry||typeof entry!=='object'||entry.locked||entry.paid||entry.isLocked)continue
   const id=publicLink(entry.url||entry.href||entry.link||entry.path,url)
   if(!id||id===url||rows.has(id)||!sameSite(id)||!sameWork(id))continue
   const val=String(entry.number??entry.chapterNumber??entry.episodeNumber??entry.chapter??'').replace(',','.')
   const label=String(entry.title||entry.name||entry.label||'').trim().slice(0,120)
   const match=label.match(chapter)||new URL(id).pathname.match(chapter)||new URL(id).pathname.match(numberedPath)
   const n=val!==''?Number(val):Number(match?.[1]?.replace(',','.'))
   if(!Number.isFinite(n)||n<0)continue
   rows.set(id,{id,label:label||'Cap. '+n,number:n,lang:editionLanguage('',id)||language,credit:host})
  }
 }
 const reader='.reading-content,#readerarea,.chapter-content,.page-break,.reader,#comic,.comic-page,[class*="reader-page"],[id*="chapter-reader"],#chapter-images,.manga-reader,.chapter-images,#image-container,.webtoon-viewer,#_imageList,.entry-content .wp-block-image,.chapter-reader,.reader-content,[data-reader-pages]'
 const clean=raw=>{
  const src=publicLink(raw,url)
  return src&&!/(?:^|[./_-])(?:avatar|banner|logo|icon|pixel|placeholder|spinner|loader|loading|covers?|thumb(?:nail)?s?|ads|portada)(?:[./_?-]|$)|\.svg\b/i.test(new URL(src).pathname)?src:''
 }
 const fallback=new Set(),ordinals=new Map(),articlePages=new Map(),explicitPages=new Set()
 // Restore the pre-2.0 article fallback only on a recognizable chapter.
 // Opaque CDN filenames are common; don't classify cover art or related posts as panels.
 const chapterPage=chapterRequest||chapter.test(new URL(url).pathname)||numberedPath.test(new URL(url).pathname)
 const unavailable=root.querySelector('.paywall,.premium-only,[data-locked="true"],[data-paid="true"]')
 const excluded='header,footer,nav,aside,.related,.comments,.recommendations,.cover,.thumbnail,.advertisement,.ads,.ad-container,.navigation,.chapter-nav,.social-share,.locked,.paywall,.premium-only,[data-locked=true],[data-paid=true],[aria-hidden="true"]'
 let imagesSeen=0,filteredImages=0,readerImages=0
 const isReaderImage=img=>!!(img.closest(reader)||img.matches('.wp-manga-chapter-img,.reader-image,.page-image,._images'))
 const coverLabel=img=>/^(?:portada de |cover of )|cover image/i.test(img.getAttribute('alt')||'')
 const pageNumber=img=>{
  const label=img.getAttribute('alt')?.match(/\b(?:page|página|pagina)\s*#?\s*(\d+)\b/i)?.[1]
  const index=img.getAttribute('data-page-index'),raw=label??img.getAttribute('data-page')
  const n=raw!=null&&raw.trim()!==''?Number(raw):index!=null&&index.trim()!==''?Number(index)+1:NaN
  return Number.isInteger(n)&&n>0&&n<=500?n:undefined
 }
 // Use one image resolver for both normal and fallback markup. This keeps
 // lazy attributes, picture sources, size checks and filtering consistent.
 const imageData=img=>{
  const attr=k=>img.getAttribute(k)
  const lazy=['data-src','data-lazy-src','data-original','data-url','data-original-src','data-lazy','data-cfsrc','data-image','data-echo','data-full','data-original-url','data-image-url'].map(attr).map(clean).find(Boolean)
  const sources=[...img.closest('picture')?.querySelectorAll('source')||[]]
  // srcset order is not a resolution guarantee. Prefer the largest valid candidate.
  const sets=[attr('data-srcset'),attr('data-lazy-srcset'),...sources.flatMap(x=>[x.getAttribute('data-srcset'),x.getAttribute('srcset')]),attr('srcset')].filter(Boolean)
  const candidates=sets.flatMap(set=>set.split(/,\s*(?=[^,]+(?:\s+\d+(?:\.\d+)?[wx])?(?:,|$))/).map(x=>{
   const [raw,descriptor]=x.trim().split(/\s+/)
   return {src:clean(raw),size:parseFloat(descriptor)||1}
  })).filter(x=>x.src).sort((a,b)=>b.size-a.size)
  const src=lazy||candidates[0]?.src||clean(attr('src'))
  if(!src||coverLabel(img)||!lazy&&!candidates.length&&['width','height'].some(k=>parseInt(attr(k))<100))return null
  return {src,lazy,candidates}
 }
 // The inert template may expose the children of noscript as real nodes.
 // Never count those as primary images: they are alternate representations.
 // Promote a fallback only if there are no usable primary reader images, or
 // if a numbered primary placeholder actually identifies a missing page.
 if(chapterPage&&!unavailable){
  const primary=[...root.querySelectorAll('img')].filter(img=>!img.closest('noscript')&&!img.closest(excluded)&&isReaderImage(img)&&!coverLabel(img))
  const usable=primary.filter(img=>imageData(img)),present=new Set(usable.map(pageNumber).filter(Boolean))
  const missing=new Set(usable.every(img=>pageNumber(img))?primary.filter(img=>!imageData(img)).map(pageNumber).filter(n=>n&&!present.has(n)):[])
  if(!usable.length||missing.size){
   for(const ns of root.querySelectorAll('noscript')){
    if(!ns.closest(reader)||ns.closest(excluded)||ns.parentElement?.closest('noscript'))continue
    const t=document.createElement('template')
    t.innerHTML=ns.innerHTML
    for(const img of t.content.querySelectorAll('img')){
     if(img.closest(excluded)||img.closest('noscript'))continue
     const data=imageData(img),number=pageNumber(img)
     if(!data||usable.length&&!missing.has(number)||number&&present.has(number))continue
     const copy=document.createElement('img')
     copy.setAttribute('data-src',data.src)
     for(const attr of ['alt','data-page','data-page-index'])if(img.hasAttribute(attr))copy.setAttribute(attr,img.getAttribute(attr))
     ns.before(copy)
     if(number){present.add(number);missing.delete(number)}
    }
   }
  }
 }
 let declaredPages=0
 for(const img of root.querySelectorAll('img')){
  if(img.closest(excluded)||img.closest('noscript'))continue
  imagesSeen++
  const inReader=isReaderImage(img)
  if(inReader)readerImages++
  const attr=k=>img.getAttribute(k),data=imageData(img)
  if(!data){filteredImages++;continue}
  const {src,lazy,candidates}=data
  // Keep the historical layout as a conservative fallback outside an explicit
  // reader, but do not require a particular CDN or English label inside it.
  const legacyLM=lm&&!!src&&new URL(src).pathname.startsWith('/online/')&&/\bPage \d+/i.test(attr('alt')||'')
  if(lm&&!inReader&&!legacyLM){filteredImages++;continue}
  const number=pageNumber(img)
  if(number)ordinals.set('web:'+src,number)
  if(inReader)explicitPages.add('web:'+src)
  if(inReader||legacyLM||!lm&&/\b(?:page|página|pagina)\s*#?\d+/i.test(attr('alt')||''))pages.add('web:'+src)
  else if(/\/(?:pages?|chapters?|comics?)\/|\/\d+(?:[-_]\w+)?\.(jpe?g|webp|png|avif)/i.test(src))fallback.add('web:'+src)
  const group=img.closest('article,main')
  if(chapterPage&&!unavailable&&!lm&&group&&(/\.(?:jpe?g|webp|png|avif)(?:$|\?)/i.test(src)||lazy||candidates.length)){
   const members=articlePages.get(group)||new Set()
   members.add('web:'+src);articlePages.set(group,members)
  }
  if(pages.size>=500)break
 }
 // Some readers render only the first panels in HTML, but publish the full
 // chapter list as inert JSON. Expand only a unique list with exact URL overlap
 // and matching page order; never combine unrelated or restricted chapters.
 const structured=[]
 if(chapterPage&&!unavailable)for(const node of payloads){
  const list=node.pages||node.pageUrls||node.chapterImages||node.page_urls||(node.chapterId||node.chapterNumber||node.episodeNumber?node.images:undefined)
  if(!Array.isArray(list)||!list.length||list.length>500)continue
  const entries=[]
  for(const page of list){
   if(restrictedNode(page))continue
   const src=clean(typeof page==='string'?page:page?.url||page?.src||page?.image?.url||page?.image||page?.imageUrl||page?.image_url)
   if(!src)continue
   const number=Number(page?.pageNumber??page?.page??page?.order)
   entries.push({src:'web:'+src,number:Number.isInteger(number)&&number>0&&number<=500?number:undefined})
  }
  if(!entries.length)continue
  // Explicit ordinals are stronger evidence than array order when complete.
  if(entries.every(e=>e.number)&&new Set(entries.map(e=>e.number)).size===entries.length)entries.sort((a,b)=>a.number-b.number)
  structured.push({entries,total:list.length})
 }
 if(!pages.size&&structured.length){
  const {entries,total}=structured[0]
  declaredPages=total
  for(const {src,number} of entries){pages.add(src);if(number)ordinals.set(src,number)}
 }else if(pages.size&&structured.length){
  const observed=[...pages]
  const candidates=structured.filter(({entries,total})=>{
   if(entries.length!==total||total<=observed.length)return false
   const keys=entries.map(e=>e.src)
   if(new Set(keys).size!==keys.length)return false
   let previous=-1
   const numbered=observed.every(src=>ordinals.has(src))&&new Set(observed.map(src=>ordinals.get(src))).size===observed.length
   if(!numbered&&observed.length>1&&observed.some(src=>ordinals.has(src)))return false
   for(const src of observed){
    const index=keys.indexOf(src)
    if(index<0||numbered&&ordinals.get(src)!==index+1||!numbered&&index<=previous)return false
    previous=index
   }
   return entries.every((entry,i)=>!entry.number||entry.number===i+1)
  })
  const unique=new Map(candidates.map(x=>[JSON.stringify(x.entries.map(e=>e.src)),x]))
  if(unique.size===1){
   const {entries,total}=unique.values().next().value
   declaredPages=total;pages.clear();ordinals.clear()
   for(const [i,{src}] of entries.entries()){pages.add(src);ordinals.set(src,i+1)}
  }
 }
 if(!pages.size&&chapterPage&&!unavailable){
  const groups=[...articlePages.values()].filter(g=>g.size>=2&&g.size<=500)
  if(groups.length===1)for(const src of groups[0])pages.add(src)
 }
 if(!pages.size&&chapterPage&&!unavailable)for(const src of fallback){pages.add(src);if(pages.size>=500)break}
 const expected=Number((meta('og:description')||meta('description')).match(/\b(\d+)\s+(?:páginas|pages)\b/i)?.[1])
 // If the publisher supplies one ordinal for every page, reject gaps instead
 // of shifting the user's progress across a missing page.
 const numbered=[...pages].every(src=>ordinals.has(src))&&pages.size>=2
 const indices=numbered?[...pages].map(src=>ordinals.get(src)):[]
 const uniqueOrdinals=new Set(indices).size
 const ordered=numbered&&uniqueOrdinals===pages.size
 const numberingConflict=numbered&&(!ordered||Math.min(...indices)!==1||Math.max(...indices)!==pages.size)
 const declaredTotal=Math.max(expected||0,declaredPages)
 // Numbering labels can repeat or refer to a different sequence. Without a
 // declared total, explicit readable images are evidence of available pages,
 // not evidence of either a complete chapter or a publisher-imposed preview.
 const uncertain=!!(numberingConflict&&!declaredTotal&&chapterPage&&[...pages].every(src=>explicitPages.has(src))&&!unavailable)
 const partial=(declaredTotal>pages.size||numberingConflict&&!uncertain)&&pages.size>0
 if(ordered&&!partial){
  const sorted=[...pages].sort((a,b)=>ordinals.get(a)-ordinals.get(b))
  pages.clear()
  for(const src of sorted)pages.add(src)
 }
 if(partial||unavailable&&chapterPage)pages.clear()
 const directXD=host==='lectorxd.com'&&/^\/(manga|manhwa|manhua|comic)\/[\w-]+\/leer\/\d+(?:\.\d+)?\/?$/.test(new URL(url).pathname)
 const chapters=[...rows.values()].sort((a,b)=>b.number-a.number)
 if((pages.size||partial||externalViewer&&chapter.test(url))&&(directXD||!rows.size||partial||chapter.test(url)||root.querySelector(reader)))chapters.unshift({id:url,external:partial||externalViewer?url:undefined,label:title||'Capítulo '+(new URL(url).pathname.match(chapter)?.[1]||new URL(url).pathname.match(numberedPath)?.[1]||'actual'),lang:language,credit:host})
 const description=(meta('og:description')||meta('description')||root.querySelector('[itemprop="description"],.summary__content,.synopsis,.description')?.textContent||'').trim().slice(0,4000)
 const img=root.querySelector('[itemprop="image"],.cover img,.summary_image img,.thumb img')
 const poster=[meta('og:image'),meta('og:image:secure_url'),meta('twitter:image')].map(value=>artworkURL(value,url)).find(Boolean)||imageArtwork(img,url)
 return {title,adult,language,chapters,partial,uncertain,restricted:!!(unavailable&&chapterPage),pages:[...pages],poster,description,diagnostics:{imagesSeen,readerImages,filteredImages,structuredLists:payloads.length,declaredPages,expectedPages:expected||0,explicitPages:explicitPages.size,numberedPages:indices.length,uniqueOrdinals,minOrdinal:indices.length?Math.min(...indices):0,maxOrdinal:indices.length?Math.max(...indices):0}}
}

