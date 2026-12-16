import {publicLink} from './openweb'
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

async function request(url,signal){
 const c=new AbortController(),cancel=()=>c.abort()
 if(signal.aborted)throw Error()
 const timer=setTimeout(cancel,9000)
 signal.addEventListener('abort',cancel)
 try{
  const r=await fetch(via('web:'+url),{signal:c.signal})
  if(!r.ok)throw Error()
  const s=await r.text()
  if(s.length>2500000)throw Error()
  return s
 }finally{clearTimeout(timer);signal.removeEventListener('abort',cancel)}
}
export async function webSearch(term,domains,lang,kind,adult,signal){
 const q=[term,kind||'manhwa manga manhua comic',lang==='es'?'español':lang==='en'?'english':'',domains.length?'('+domains.map(d=>'site:'+d).join(' OR ')+')':''].filter(Boolean).join(' ')
 const hits=new Map()
 function add(title,url){
  url=publicLink(url)
  if(!url||!title)return
  const host=new URL(url).hostname
  if(!matchDomain(host,domains)||/(^|\.)(bing|duckduckgo)\.com$/.test(host))return
  const flagged=/18\+|\+18|hentai|porn|nsfw|adult|erotica|sexcomic/i.test(title+' '+url)
  if(flagged&&!adult)return
  hits.set(url,{title:title.trim().slice(0,180),url,host,adult:flagged})
 }
 try{
  const params=new URLSearchParams({format:'rss',q,adlt:adult?'off':'strict'})
  if(lang!=='both'){params.set('setlang',lang);params.set('mkt',lang==='es'?'es-AR':'en-US')}
  const rss=await request('https://www.bing.com/search?'+params,signal)
  const doc=new DOMParser().parseFromString(rss,'application/xml')
  if(doc.querySelector('parsererror'))throw Error('RSS inválido')
  for(const item of doc.querySelectorAll('item'))add(item.querySelector('title')?.textContent,item.querySelector('link')?.textContent)
 }catch{}
 if(!hits.size&&!signal.aborted){
  const params=new URLSearchParams({q,kp:adult?'-2':'1'})
  const template=document.createElement('template')
  template.innerHTML=await request('https://html.duckduckgo.com/html/?'+params,signal)
  for(const a of template.content.querySelectorAll('a.result__a[href]')){
   const link=publicLink(a.getAttribute('href'),'https://duckduckgo.com')
   if(link)add(a.textContent,new URL(link).searchParams.get('uddg')||link)
  }
 }
 return [...hits.values()]
}
