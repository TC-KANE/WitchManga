import {siteFor} from '../../catalog'
import {bestTitle} from '../../metadata'

export const publisherAdapter={id:'Publisher',label:'Catálogos sin lectura interna',mode:'viewer',
 match:hit=>!!siteFor(new URL(hit.url).hostname)?.external,
 async resolve(hit,ctx){
  const u=new URL(hit.url),site=siteFor(u.hostname)
  return [{source:'Web',ref:u.href,url:u.href,title:bestTitle(u.href,'',hit.title),kind:ctx.kind||hit.kind||'Manga',poster:hit.poster||'',adult:!!hit.adult||!!site?.adult,edition:hit.edition||'und',externalOnly:true,issue:'Esta fuente no ofrece capítulos compatibles con el lector interno.'},[]]
 },
 chapters:async()=>[]
}

