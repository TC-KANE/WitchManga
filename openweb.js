// Parse inert fragments only. Never attach a provider's markup to the reader.
export function publicLink(raw,base){
 try{
  if(!raw?.trim()||raw.trim().startsWith('#'))return ''
  const u=new URL(raw.trim(),base)
  if(u.protocol!=='https:'||u.port||u.username||u.password||!/^[-a-z0-9.]+\.[a-z]{2,}$/.test(u.hostname)||/\.(local|localhost)$/.test(u.hostname)||u.href.length>8192)return ''
  u.hash='';return u.href
 }catch{return ''}
}
export function externalSearch(term,lang,adult,site=''){
 if(site.includes('{q}'))return publicLink(site.replaceAll('{q}',encodeURIComponent(term)))
 const u=new URL('https://www.google.com/search')
 u.searchParams.set('q',(site?'site:'+new URL(site).hostname+' ':'')+term+(site?'':' (manga OR manhwa OR manhua OR comic)'))
 if(lang!=='both')u.searchParams.set('lr','lang_'+lang)
 if(!adult)u.searchParams.set('safe','active')
 return u.href
}
const chapter=/(?:chapter|cap[ií]tulo|episode|episodio|entrega|ch|cap|ep|issue)[\s._:#/-]*([0-9]+(?:[.,][0-9]+)?)/i
export function parseSite(html,url,lang,allow){
 const template=document.createElement('template')
 template.innerHTML=html
 const root=template.content,host=new URL(url).hostname
 const meta=name=>root.querySelector('meta[property="'+name+'"],meta[name="'+name+'"]')?.content||''
 const title=(meta('og:title')||root.querySelector('h1,title')?.textContent||host).trim().slice(0,180)
 const adult=/adult|mature|restricted|rta-5042|nsfw|18\+|\+18/i.test(meta('rating')+' '+meta('contentRating')+' '+title)
 if(adult&&!allow)throw Error('Contenido restringido.')
 const edition=(meta('og:locale')||html.match(/<html\b[^>]*\blang=["']([a-z]+)/i)?.[1]||'').slice(0,2).toLowerCase()
 const language=['en','es'].includes(edition)?edition:lang==='en'?'en':'es'
 const rows=new Map(),pages=new Set()
 for(const a of root.querySelectorAll('a[href]')){
  const id=publicLink(a.getAttribute('href'),url)
  if(!id||id===url||rows.has(id)||new URL(id).hostname!==host)continue
  const label=(a.textContent.trim()||a.title||'').replace(/\s+/g,' ').slice(0,120)
  const m=label.match(chapter)||new URL(id).pathname.match(chapter)
  if(!m||rows.size>=2000)continue
  rows.set(id,{id,label:label||'Cap. '+m[1],lang:language,credit:host,number:Number(m[1].replace(',','.'))})
 }
 const reader='.reading-content, #readerarea, .chapter-content, .page-break, .reader, #comic, .comic-page, [class*="reader-page"], [id*="chapter-reader"]'
 for(const img of root.querySelectorAll('img')){
  const attr=k=>img.getAttribute(k)
  const src=publicLink(attr('data-src')||attr('data-lazy-src')||attr('data-original')||attr('data-url')||attr('srcset')?.split(/[,\s]/)[0]||attr('src'),url)
  if(!src||/avatar|banner|logo|icon|pixel|\.svg\b|\/ads\//i.test(src)||img.closest('header,footer,nav,aside'))continue
  if(['width','height'].some(k=>parseInt(attr(k))<100))continue
  if(img.closest(reader)||img.matches('.wp-manga-chapter-img,.reader-image')||(!rows.size&&img.closest('article,main'))||/\/(?:pages?|chapters?|manga|comics?)\/|\/\d+\.(jpe?g|webp|png|avif)/i.test(src))pages.add('web:'+src)
  if(pages.size>=500)break
 }
 const chapters=[...rows.values()].sort((a,b)=>b.number-a.number)
 if(pages.size&&(!rows.size||chapter.test(url)||root.querySelector(reader)))chapters.unshift({id:url,label:title,lang:language,credit:host})
 const description=(meta('og:description')||meta('description')||root.querySelector('[itemprop="description"],.summary__content,.synopsis,.description')?.textContent||'').trim().slice(0,4000)
 const img=root.querySelector('[itemprop="image"],.cover img,.summary_image img,.thumb img')
 const poster=publicLink(meta('og:image')||meta('twitter:image')||img?.getAttribute('data-src')||img?.getAttribute('src'),url)
 return {title,adult,language,chapters,pages:[...pages],poster,description}
}
