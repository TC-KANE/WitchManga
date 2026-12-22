import {configureCatalog} from '../catalog'
import defaults from '../sources.json'
import {load} from './transport'
export let registry={...defaults,...JSON.parse(localStorage.getItem('wm-links')||'{}')}
try{configureCatalog(registry.routes)}catch{}
export async function updateLinks(){
 const links=await load('https://raw.githubusercontent.com/TC-KANE/WitchManga/main/sources.json')
 for(const k of ['WEBTOON','Olympus','ManhwaWeb']){
  const u=new URL(links[k])
  if(u.protocol!=='https:'||u.username||u.password||u.port)throw Error()
 }
 if(!Array.isArray(links.excludedGroups)||links.excludedGroups.length>5000||links.excludedGroups.some(x=>typeof x!=='string'))throw Error()
 configureCatalog(links.routes)
 registry=links;localStorage.setItem('wm-links',JSON.stringify(links))
}
export const sourceLink=(k,lang,q)=>registry[k].replace('/es/search',lang==='en'?'/en/search':'/es/search').replace('{q}',encodeURIComponent(q))
