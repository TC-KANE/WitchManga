// Durable, bounded metadata only. Reading progress and downloads retain their original storage.
const DAY=86400000
const request=r=>new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})
const done=tx=>new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=tx.onerror=()=>reject(tx.error)})
const safeScalar=(v)=>typeof v==='string'?v.slice(0,8192):typeof v==='boolean'||typeof v==='number'&&Number.isFinite(v)?v:undefined
function select(value,keys){
 const out={}
 for(const key of keys){const v=safeScalar(value?.[key]);if(v!==undefined)out[key]=v}
 return out
}
export function bookMetadata(b){
 const out=select(b,['url','ref','source','title','kind','edition','adult','poster','description','original','author','publication','chapterTotal','year','language','externalOnly','titleProvisional','totalChapters','searchTerm','issue'])
 for(const k of ['aliases','genres'])if(Array.isArray(b[k]))out[k]=b[k].filter(x=>typeof x==='string').slice(0,100).map(x=>x.slice(0,500))
 return out
}
export function chapterMetadata(c){return select(c,['id','label','number','num','lang','volume','credit','external','locked','inferred','nav','kotatsuUrl','manhwaWebChapter','manhwaWebProtocol','manhwaWebResolvedURL','scanlator','uploadDate','branch'])}
export function profileDB(){
 let profile='main'
 try{profile=globalThis.window?.localStorage?.getItem('@profile')||'main'}catch{}
 return 'witchmanga-metadata-v2:'+encodeURIComponent(profile).slice(0,192)
}
export class MetadataCache{
 constructor({dbName=profileDB(),indexedDB=globalThis.indexedDB,now=Date.now,limit=128,bytes=8*1024*1024,fresh=180000,stale=7*DAY}={}){
  Object.assign(this,{dbName,indexedDB,now,limit,bytes,fresh,stale});this.memory=new Map()
 }
 async database(){
  if(!this.indexedDB)return null
  if(!this.opening)this.opening=new Promise(resolve=>{
   let r,timer=setTimeout(()=>resolve(null),1000),settled=false
   const finish=db=>{if(settled){db?.close();return}settled=true;clearTimeout(timer);resolve(db)}
   clearTimeout(timer);timer=setTimeout(()=>finish(null),1000)
   try{
    r=this.indexedDB.open(this.dbName,1)
    r.onupgradeneeded=()=>r.result.createObjectStore('metadata',{keyPath:'key'})
    r.onsuccess=()=>{const db=r.result;db.onversionchange=()=>{db.close();this.opening=null};finish(db)}
    r.onerror=()=>finish(null);r.onblocked=()=>finish(null)
   }catch{finish(null)}
  })
  return this.opening
 }
 valid(row){return row&&this.now()-row.storedAt<=this.stale}
 prune(rows){
  let bytes=0
  return rows.filter(r=>this.valid(r)).sort((a,b)=>b.storedAt-a.storedAt).filter((r,i)=>{bytes+=r.bytes;return i<this.limit&&bytes<=this.bytes})
 }
 remember(row){
  this.memory.set(row.key,row)
  this.memory=new Map(this.prune([...this.memory.values()]).map(r=>[r.key,r]))
 }
 async get(key){
  const mem=this.memory.get(key)
  if(this.valid(mem))return {...mem,fresh:this.now()-mem.storedAt<=this.fresh}
  try{
   const db=await this.database()
   if(db){const row=await request(db.transaction('metadata','readonly').objectStore('metadata').get(key))
    if(this.valid(row)){this.remember(row);return {...row,fresh:this.now()-row.storedAt<=this.fresh}}}
  }catch{}
  return null
 }
 async list(){
  let rows=[...this.memory.values()]
  try{const db=await this.database();if(db)rows.push(...await request(db.transaction('metadata','readonly').objectStore('metadata').getAll()))}catch{}
  const unique=new Map()
  for(const row of rows)if(!unique.has(row.key)||unique.get(row.key).storedAt<row.storedAt)unique.set(row.key,row)
  return this.prune([...unique.values()])
 }
 async put(key,book,chapters,ctx){
  const row={key,storedAt:this.now(),lang:ctx.lang,adult:ctx.adult===true,offset:ctx.offset||0,order:ctx.order||'desc',book:bookMetadata(book),chapters:chapters.slice(0,3500).map(chapterMetadata),more:!!chapters.more}
  row.bytes=JSON.stringify(row).length*2
  if(row.bytes>this.bytes/2)return
  this.remember(row)
  try{
   const db=await this.database();if(!db)return
   const tx=db.transaction('metadata','readwrite'),finished=done(tx),store=tx.objectStore('metadata')
   // All pruning and writes are serialized by IndexedDB's transaction.
   const rows=await request(store.getAll())
   const retained=new Set(this.prune([row,...rows.filter(r=>r.key!==key)]).map(r=>r.key))
   for(const old of rows)if(!retained.has(old.key))store.delete(old.key)
   if(retained.has(key))store.put(row)
   await finished
  }catch{}
 }
 async clear({adultOnly=false}={}){
  const match=r=>!adultOnly||r.adult
  for(const [key,row] of this.memory)if(match(row))this.memory.delete(key)
  try{
   const db=await this.database();if(!db)return
   const tx=db.transaction('metadata','readwrite'),finished=done(tx),store=tx.objectStore('metadata')
   if(!adultOnly)store.clear()
   else for(const row of await request(store.getAll()))if(match(row))store.delete(row.key)
   await finished
  }catch{}
 }
 async stats(){const rows=await this.list();return {entries:rows.length,bytes:rows.reduce((sum,r)=>sum+r.bytes,0),persistent:!!await this.database()}}
}
