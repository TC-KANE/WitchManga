import {publicLink} from './openweb'
import {grouping} from './journal'
// Only restore the journal. File paths and download IDs stay local.
export async function validate(data,digest,books){
 if(data.witchmanga!==1||!Array.isArray(data.books)||data.books.length>5000)throw Error()
 const out=new Map()
 for(const b of data.books){
  if(!b.source)continue
  if(!['Web','MangaDex','Olympus','WEBTOON','Pepper&Carrot'].includes(b.source)||!publicLink(b.url)||typeof b.ref!=='string'||typeof b.title!=='string'||!b.title||!Array.isArray(b.notes)||!b.notes.every(n=>typeof n.text==='string'&&Number.isInteger(n.page)))throw Error()
  if(b.source==='Web'&&b.url!==b.ref||b.source==='Olympus'&&!/^\/series\/[\w-]+$/.test(b.ref)||b.source==='MangaDex'&&!/^[\w-]+$/.test(b.ref)||b.source==='WEBTOON'&&!publicLink(b.ref))throw Error()
  if(await digest(b.source+':'+b.ref)!==b.id)throw Error()
  const old=books.get(b.id)
  const check=c=>{
   if(!c||typeof c.id!=='string'||typeof c.label!=='string'||!['es','es-la','en','und'].includes(c.lang)||c.external&&!publicLink(c.external))throw Error()
   if(b.source==='Web'&&!publicLink(c.id)||b.source==='Olympus'&&!c.id.startsWith(b.ref+'/capitulo/')||b.source==='MangaDex'&&!/^[\w-]+$/.test(c.id))throw Error()
   const {id,label,lang,credit,external,number,num,volume}=c
   return {id,label,lang,credit:String(credit||''),external,number,num,volume}
  }
  const history=Object.create(null)
  for(const entry of Object.values(b.history||{})){
   const chapter=check(entry.chapter)
   history[chapter.id]={chapter,time:Number(entry.time)||0,done:!!entry.done}
  }
  const record={...b,...grouping(b),adult:!!(old?.adult||b.adult),history,offline:old?.offline||{},chapter:b.chapter?check(b.chapter):undefined,
   notes:b.notes.map(n=>({...n,chapter:n.chapter?check(n.chapter):undefined})),
   start:(b.start||[]).map(check),page:Math.max(1,Math.round(b.page)||1),count:Math.max(1,Math.round(b.count)||1),
   zoom:Math.min(2,Math.max(.7,Number(b.zoom)||1)),time:Number(b.time)||0,offset:Number(b.offset)||0,
   poster:typeof b.poster==='string'&&publicLink(b.poster.replace(/^web:/,''))?b.poster:'',
   genres:Array.isArray(b.genres)?b.genres:[],description:String(b.description||''),kind:String(b.kind||'Manga')}
  if(b.positions&&typeof b.positions!=='object'||b.latest&&typeof b.latest!=='object')throw Error()
  out.set(b.id,record)
 }
 if(!out.size)throw Error()
 return out
}
