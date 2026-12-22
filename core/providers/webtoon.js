import {load} from '../transport'
import {languages as langs} from '../policy.mjs'
import {publicLink} from '../../openweb'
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

async function chapters(b,{lang,adult:allow,force}){
  if(!langs(lang).includes(b.edition))return []
  const doc=xml(await load(b.ref,false,undefined,{force}).catch(()=>'<rss/>'))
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
   root.innerHTML=await load('web:'+b.url,false,undefined,{force})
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
export const webtoonAdapter={id:'WEBTOON',label:'WEBTOON',mode:'viewer',
 match:hit=>['www.webtoons.com','m.webtoons.com'].includes(new URL(hit.url).hostname)&&new URL(hit.url).searchParams.has('title_no'),
 resolve:async(hit)=>[{...hit,...webtoon(hit.url)}],chapters}

