// Shared, low-priority cover transport. No request rewriting or restriction bypass.
import {createImagePool} from './pageImages.mjs'
export function createCoverLoader({fetcher=globalThis.fetch,offline=()=>false,now=Date.now}={}){
 const pool=createImagePool({fetcher,offline,limit:2,timeout:10000,maxImageBytes:4*1024*1024,cacheBytes:16*1024*1024,cacheEntries:48})
 const pending=new Map(),failures=new Map()
 return function load(url,{noRetry=false}={}){
  if(offline())return Promise.reject(Error('Sin conexión.'))
  const failure=failures.get(url)
  if(failure?.until>now())return Promise.reject(failure.error)
  failures.delete(url)
  if(pending.has(url))return pending.get(url)
  const task=pool.load(url,{noRetry}).catch(error=>{
   if(failures.size>=128)failures.delete(failures.keys().next().value)
   failures.set(url,{error,until:now()+([401,403,404,410,429].includes(error?.status)?120000:15000)})
   throw error
  }).finally(()=>pending.delete(url))
  pending.set(url,task);return task
 }
}
