import {acceptLanguage,offlineError} from './policy.mjs'
import {bookMetadata} from './cache.mjs'
const restricted=()=>Object.assign(Error('Contenido restringido por los ajustes.'),{code:'RESTRICTED'})
const validChapter=c=>c&&typeof c.id==='string'&&c.id.length>0&&typeof c.label==='string'&&c.label.length>0
export class SourceEngine{
 constructor({adapters,cache,isOffline,safeURL,contentRestricted,title}){
  Object.assign(this,{adapters,cache,isOffline,safeURL,contentRestricted,title});this.byId=new Map();this.pending=new Map();this.pageLists=new Map();this.generation=0
  for(const adapter of adapters){
   if(!adapter.id||this.byId.has(adapter.id)||!adapter.match||!adapter.resolve||!adapter.chapters)throw Error('Adaptador inválido o duplicado.')
   this.byId.set(adapter.id,adapter)
  }
 }
 guard(b,ctx){
  if(!b||!this.safeURL(b.url))throw Error('Usá una dirección HTTPS pública.')
  if(this.contentRestricted(b,ctx))throw restricted()
 }
 adapterFor(b){
  const publisher=this.adapters.find(a=>a.id==='Publisher'&&a.match(b))
  if(publisher)return publisher
  // Migrate legacy generic ManhwaWeb entries without replacing their local library IDs.
  const dedicated=this.byId.get('ManhwaWeb')
  if(dedicated?.match(b)&&(!b.source||['Web','ManhwaWeb'].includes(b.source)))return dedicated
  if(b.source){const a=this.byId.get(b.source);if(!a)throw Error('Fuente no compatible.');return a}
  const a=this.adapters.find(a=>a.match(b));if(!a)throw Error('Fuente no compatible.');return a
 }
 key(b,a,c){return JSON.stringify([a.id,a.id==='ManhwaWeb'?decodeURIComponent(new URL(b.url).pathname.split('/').filter(Boolean).at(-1)||''):b.ref||b.url,c.lang,c.adult,c.offset||0,a.paginated?c.order||'desc':'desc'])}
 normalize(rows,ctx){
  if(!Array.isArray(rows))throw Error('La fuente no entregó una lista de capítulos.')
  const normalized=rows.map(c=>c&&!c.lang?{...c,lang:'und'}:c)
  const result=[...new Map(normalized.filter(c=>validChapter(c)&&acceptLanguage(ctx.lang,c.lang)).map(c=>[c.id,{...c}])).values()]
  result.more=!!rows.more;return result
 }
 hydrate(b,row,stale){
  for(const [key,val] of Object.entries(row.book))if(!['url','ref','source','kind'].includes(key)&&val!==undefined)b[key]=val
  this.safeMetadata(b)
  if(!row.book.issue)delete b.issue
  const rows=row.chapters.map(c=>({...c}))
  if(b.source==='Olympus')b.start=rows
  return Object.assign(rows,{more:row.more,stale,cachedAt:row.storedAt})
 }
 safeMetadata(b){if(b.poster&&!this.safeURL(b.poster.replace(/^web:/,'')))delete b.poster}
 async resolve(hit,ctx){
  this.guard(hit,ctx)
  const a=this.adapterFor(hit)
  if(this.isOffline()||hit.cachedOnly){
   const saved=(await this.cache.list()).find(r=>r.lang===ctx.lang&&r.adult===ctx.adult&&!r.offset&&r.order==='desc'&&(r.book.url===hit.url||r.book.source===hit.source&&r.book.ref===hit.ref))
   if(saved){const b={...saved.book};this.guard(b,ctx);this.hydrate(b,saved,true);return [b]}
   if(hit.source)return [{...hit}]
   throw offlineError()
  }
  const old=(await this.cache.list()).find(r=>r.lang===ctx.lang&&r.adult===ctx.adult&&!r.offset&&r.order==='desc'&&r.book.url===hit.url&&(!hit.source||r.book.source===hit.source)&&this.cache.now()-r.storedAt<=this.cache.fresh)
  if(old){const b={...old.book};this.guard(b,ctx);return [b]}
  if(hit.source&&a.id===hit.source&&!hit.cachedOnly)return [{...hit}]
  const generation=this.generation
  let [b,rows]=await a.resolve(hit,ctx)
  if(!b)throw Error('La fuente no devolvió una obra.')
  b={...b,title:this.title(b.url,b.title,hit.title),poster:b.poster||hit.poster,adult:!!b.adult||!!hit.adult,genres:b.genres||hit.genres,searchTerm:hit.searchTerm||this.title(b.url,b.title,hit.title)}
  this.guard(b,ctx);this.safeMetadata(b)
  if(rows){
   rows=this.normalize(rows,ctx)
   if(rows.length&&!b.issue&&generation===this.generation)await this.cache.put(this.key(b,a,ctx),b,rows,ctx)
  }
  return [b,rows]
 }
 async chapters(b,ctx){
  this.guard(b,ctx)
  const a=this.adapterFor(b)
  if(b.externalOnly||a.id==='Publisher')return []
  if(!a.paginated)ctx={...ctx,offset:0,order:'desc'}
  const key=this.key(b,a,ctx)
  const legacyKey=a.id==='ManhwaWeb'?JSON.stringify([a.id,b.ref||b.url,ctx.lang,ctx.adult,ctx.offset||0,'desc']):key
  const saved=await this.cache.get(key)||(legacyKey!==key?await this.cache.get(legacyKey):null)
  if(saved)this.guard(saved.book,ctx)
  if(this.isOffline()){
   if(saved)return this.hydrate(b,saved,true)
   throw offlineError()
  }
  if(saved?.fresh&&!ctx.force)return this.hydrate(b,saved,false)
  const pendingKey=key+(ctx.priority==='background'?':background':':foreground')
  let task=this.pending.get(pendingKey)
  if(!task){
   const generation=this.generation,copy={...b}
   task=(async()=>{
    const rows=this.normalize(await a.chapters(copy,ctx),ctx)
    this.guard(copy,ctx);this.safeMetadata(copy)
    if(rows.length&&generation===this.generation)await this.cache.put(key,copy,rows,ctx)
    return {book:bookMetadata(copy),chapters:rows,more:rows.more,storedAt:Date.now()}
   })()
   this.pending.set(pendingKey,task)
   task.finally(()=>{if(this.pending.get(pendingKey)===task)this.pending.delete(pendingKey)}).catch(()=>{})
  }
  try{const row=await task;this.guard(row.book,ctx);return this.hydrate(b,row,false)}
  catch(e){
   // Policy changes are not network errors and must never expose restricted cached metadata.
   if(saved&&e.code!=='RESTRICTED'&&!/contenido restringido|clasificación/i.test(e.message))return this.hydrate(b,saved,true)
   throw e
  }
 }
 async search(id,q,ctx){
  if(this.isOffline())throw offlineError()
  const a=this.byId.get(id);if(!a?.search)throw Error('Búsqueda no compatible.')
  return (await a.search(q,ctx)).filter(b=>this.safeURL(b.url)&&!this.contentRestricted(b,ctx))
 }
 async pages(b,c,ctx){
  this.guard(b,ctx)
  if(this.isOffline())throw offlineError()
  const a=this.adapterFor(b)
  if(!a.pages||c.external||c.locked||c.inferred||b.externalOnly)throw Error('Este capítulo se lee en el visor oficial o no está disponible.')
  if(!validChapter(c)||!acceptLanguage(ctx.lang,c.lang))throw Error('Capítulo inválido o en otro idioma.')
  const pageKey=JSON.stringify([a.id,b.ref||b.url,c.id,ctx.lang,ctx.adult])
  const cached=this.pageLists.get(pageKey)
  if(!ctx.force&&cached&&cached.until>Date.now())return Object.assign([...cached.rows],cached.uncertain?{uncertain:true}:{})
  const rows=await a.pages(b,c,ctx)
  if(!Array.isArray(rows)||!rows.length||rows.some(u=>typeof u!=='string'||!this.safeURL(u.replace(/^web:/,''))))throw Error('La fuente no entregó todas las páginas.')
  if(this.pageLists.size>=32)this.pageLists.delete(this.pageLists.keys().next().value)
  this.pageLists.set(pageKey,{rows:[...rows],uncertain:!!rows.uncertain,until:Date.now()+90000})
  return rows
 }
 async localBooks(ctx){
  const rows=await this.cache.list(),unique=new Map()
  for(const row of rows){
   if(row.lang!==ctx.lang||row.adult!==ctx.adult||this.contentRestricted(row.book,ctx))continue
   const key=row.book.source+':'+row.book.ref
   if(!unique.has(key))unique.set(key,{...row.book,cachedOnly:true,evidence:{stale:true}})
  }
  return [...unique.values()]
 }
 async clear(options){this.generation++;this.pending.clear();this.pageLists.clear();await this.cache.clear(options)}
 sources(){return this.adapters.map(({id,label,mode})=>({id,label,mode}))}
}
