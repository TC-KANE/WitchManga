// Device-local rolling metrics. Never retain titles, search strings or URLs.
const key='wm-source-health-v1'
import {sourcePriority} from './catalog'
const alias=host=>host.replace(/^www\./,'')
function hostname(value){
 try{return alias(new URL(value.replace(/^web:/,'')).hostname)}catch{return ''}
}
let data=new Map()
try{data=new Map(JSON.parse(localStorage.getItem(key)||'[]'))}catch{}
const fresh=entry=>entry&&Date.now()-entry.at<7*86400000
function record(url,status,ms,chapter){
 const host=hostname(url)
 if(!host||/^(html\.duckduckgo\.com|bing\.com|raw\.githubusercontent\.com)$/.test(host))return
 let item=data.get(host)
 if(!fresh(item))item={}
 const ok=status==='ok'
 const prior=item.ratio??.5
 const now=Date.now()
 item={...item,at:now,ratio:prior*.65+(ok?.35:0),status}
 if(ms>0)item.ms=Math.round(item.ms?item.ms*.65+ms*.35:ms)
 if(chapter){item.chapter=status;item.checked=now}
 data.delete(host)
 data.set(host,item)
 if(data.size>70)data.delete(data.keys().next().value)
 try{localStorage.setItem(key,JSON.stringify([...data]))}catch{}
}
export function noteIssue(url,error=''){
 const message=typeof error==='string'?error:error?.message||''
 const status=error?.status,code=error?.code
 const type=code==='RESTRICTED'||/restringido por los ajustes|contenido restringido|idioma/i.test(message)?null:
  [401,403].includes(status)||code==='SOURCE_RESTRICTED'||/restringió el acceso|acceso restringido/i.test(message)?'visor':
  status===429?'limit':code==='EMPTY_PAGES'||code==='PARTIAL_PAGES'||error?.stage==='imagen'?'pages':
  /tiempo|tardó/i.test(message)?'timeout':/imagen|página/i.test(message)?'pages':'unavailable'
 if(type)record(url,type,0,true)
}
export const pageDecoded=url=>record(url,'ok',0,true)
export const noteResponse=(url,status,ms)=>record(url,status>=200&&status<300?'ok':[401,403].includes(status)?'visor':status===429?'limit':status===408?'timeout':'unavailable',ms,false)
export function health(host){
 const item=data.get(alias(host))
 if(!fresh(item))return {label:'Sin datos recientes',score:0}
 const {ms,status,ratio,at}=item
 const chapter=Date.now()-item.checked<86400000?item.chapter:null
 const state=status==='ok'?chapter||status:status
 const label=({visor:'Acceso restringido al lector',unavailable:'Última consulta fallida',timeout:'Tiempo agotado',limit:'Límite de consultas',pages:'Error en páginas'})[state]||
   (ms>4500?'Respuesta lenta':chapter==='ok'?'Imagen de lectura comprobada':'Respondió')
 const score=Math.round((ratio-.5)*22)+(chapter==='ok'?6:chapter?-10:0)-(ms>4500?5:0)
 return {label,score,at,ms}
}
export function clearHealth(){data.clear();localStorage.removeItem(key)}
export function priority(hit){return (hit.score||0)+health(hostname(hit.url)).score+sourcePriority(hostname(hit.url))*30}
