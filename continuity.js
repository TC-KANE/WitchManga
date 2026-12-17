import {priority} from './health'
import {episodes,webBook,searchDex,images,olympusTitle} from './sources'
import {catalogTasks,spanishSeries} from './discovery'
export async function wifi(){
 try{
  if(window.DeviceBooks?.wifi)return DeviceBooks.wifi()===true
  if(window.readerScanKey){
   const res=await fetch('/wifi',{headers:{'X-Reader':window.readerScanKey}})
   return res.ok&&await res.text()==='wifi'
  }
  return navigator.connection?.type==='wifi'
 }catch{return false}
}
export function titleKey(s){
 return (s||'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/ - leer manhwa en espanol.*$/,'').split(/\s+[|–—]\s+/)[0]
 .replace(/^(?:read|leer)\s+/,'').replace(/\s+(?:en espanol|es|en|english|manga online|online|manhwa|manga)(?:\s+(?:manga )?online)?$/,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim()
}
const language=l=>l==='es-la'?'es':l
const number=c=>c.number??c.num??Number(c.label.match(/(?:cap(?:ítulo|itulo)?|ch(?:apter)?|episode|episodio)[. #:-]*(\d+(?:\.\d+)?)/i)?.[1])
export function equivalent(a,b){
 return a.id!==b.id&&!b.external&&language(a.lang)===language(b.lang)&&number(a)===number(b)
  &&(!a.volume&&!b.volume||String(a.volume)===String(b.volume))
}
export async function recover({b,c,rows,candidates,allow,valid,decode}){
 const lang=language(c.lang),name=titleKey(b.title)
 if(!name||!Number.isFinite(number(c))||!['es','en'].includes(lang))return
 const tried=new Set([b.url])
 async function attempt(book,chapters){
  for(const chapter of chapters.filter(x=>equivalent(c,x)).slice(0,2)){
   if(!valid())return
   try{
    const panels=await images(book,chapter,allow)
    if(!panels.length||!valid())continue
    const initial=await decode(panels)
    return {panels,initial,credit:new URL(book.url).hostname+' · '+chapter.credit}
   }catch{}
  }
 }
 const alternate=await attempt(b,rows)
 if(alternate)return alternate
 async function tryBooks(hits){
  for(const hit of [...hits].sort((a,b)=>priority(b)-priority(a))){
   if(!valid()||tried.size>=5)return
   if(!hit.url||tried.has(hit.url)||hit.adult&&!allow||hit.state==='drop'||hit.source==='WEBTOON'||titleKey(hit.title)!==name)continue
   tried.add(hit.url)
   try{
    const [book,chapters]=hit.source?[{...hit}]:new URL(hit.url).hostname==='olympusxyz.com'?[await olympusTitle(hit.url,allow)]:await webBook(hit.url,lang,allow)
    if(titleKey(book.title)!==name||book.adult&&!allow)continue
    const result=await attempt(book,chapters||await episodes(book,lang,allow))
    if(result)return result
   }catch{}
  }
 }
 const known=await tryBooks(candidates)
 if(known||!valid()||tried.size>=5)return known
 const signal=AbortSignal.timeout(10000)
 const pending=[searchDex(name,lang,allow)]
 if(lang==='es')pending.push(...catalogTasks({term:name,lang,adult:allow,domains:allow?['leermanhwas.com','olympusxyz.com']:['olympusxyz.com'],signal}))
 if(lang==='es')pending.push(spanishSeries({term:name,lang,adult:allow,domains:[],signal}))
 return tryBooks((await Promise.allSettled(pending)).flatMap(r=>r.value||[]))
}
