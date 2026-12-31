import {requestSource,clearRequest} from '../requests'
export async function load(url,json=true,onURL,options={}){
 if(options.force)clearRequest(url)
 const data=await requestSource(url,{ttl:url.includes('/at-home/server/')?20000:90000,signal:options.signal,priority:options.priority})
 onURL?.(data.final)
 return json?JSON.parse(data.text):data.text
}
export function params(ob){
 const p=new URLSearchParams()
 for(const [k,v] of Object.entries(ob))if(Array.isArray(v))v.forEach(x=>p.append(k+'[]',x));else if(v!==undefined)p.set(k,v)
 return p
}
