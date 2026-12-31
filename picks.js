import {health,clearHealth} from './health'
import {titleKey} from './continuity'
import {sourceOrder} from './metadata'
import {localBooks,pepper,acceptLanguage} from './sources'
import {directSites,enabled,sourcePriority,retiredHost} from './catalog'

const states={ongoing:'En publicación',completed:'Finalizada',hiatus:'En pausa',cancelled:'Cancelada'}
const genreList={Action:'Acción',Adventure:'Aventura',Comedy:'Comedia',Drama:'Drama',Fantasy:'Fantasía',Horror:'Terror',Mystery:'Misterio',Romance:'Romance','Sci-Fi':'Ciencia ficción','Slice of Life':'Vida cotidiana',Sports:'Deportes',Thriller:'Suspenso',Supernatural:'Sobrenatural',Isekai:'Isekai'}
export function publication(row){
 return [states[row.publication],row.year,row.chapterTotal?'Cap. final '+row.chapterTotal:''].filter(Boolean).join(' · ')
}
function traits(b){
 return [b.kind,...(b.genres||[]),...String(b.author||'').split(', ').filter(a=>a&&!a.includes('.'))].filter(Boolean)
}
export function grouped(rows){
 const groups=new Map()
 for(const row of rows){
  // Keep mature works separate. Different editions remain accessible on demand.
  const key=(row.adult?'adult:':'safe:')+(titleKey(row.title)||row.url)
  if(!groups.has(key))groups.set(key,[])
  groups.get(key).push(row)
 }
 return [...groups.values()].map(sourceOrder)
}
export function browse({el,action,select,dialog,modal,prefs,books,chapterList,suggestions,kind,updateLinks}){
 const css=el('style',`
 .resultGroup{display:grid;gap:4px;align-self:start;min-width:0}
 .resultGroup>.netHit{width:100%}
 .resultGroup .netHit b{display:block;overflow:visible;line-height:1.45}
 .resultGroup .editions{display:grid;gap:5px}
 .resultGroup .toggleSources{min-height:36px;font-size:12px;color:var(--pink)}
 #details .pickFilters{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,145px),1fr));gap:7px}
 #details .pickFilters select{min-width:0;width:100%;margin:0;font-size:12px;padding:0 5px}
 #details .pickRow{width:100%;display:grid;text-align:left;justify-content:stretch;gap:5px;line-height:1.5;padding:10px 12px;overflow-wrap:anywhere}
 #details .pickRow small{margin:0;font-size:11px;line-height:1.5;font-weight:500;color:var(--muted)}
 #details .pickRow b{font-size:13px;color:var(--pink)}
 #details .pickRow p{margin:0}
 #details .sourceData{display:grid;gap:12px;text-align:left;padding:12px 0}
 #details .sourceData small{display:block;line-height:1.5;margin-top:3px;overflow-wrap:anywhere}
 #searchFilters .discoveryActions{display:flex;flex-wrap:wrap;gap:8px;flex-basis:100%}
 #searchFilters .discoveryActions button{flex:1;padding:8px;font-size:12px}
 #details .otherSources{margin:12px 0;text-align:left}
 #details .otherSources summary{cursor:pointer;color:var(--pink);padding:10px 0;font-weight:700}
 `)
 document.head.append(css)
 const options=el('div','','discoveryActions')
 const allowed=b=>!b.adult||prefs.adult
 const records=()=>[...books.values()].filter(allowed)
 function diagnostics(){
  const data=el('div','','sourceData')
  for(const site of directSites.filter(s=>enabled(s,prefs)).sort((a,b)=>sourcePriority(b.domain)-sourcePriority(a.domain)||health(b.domain).score-health(a.domain).score)){
   const row=el('div'),h=health(site.domain)
   row.append(el('b',site.name+(site.adult?' +18':'')),el('small',[site.external?'Sin lectura interna':h.label,h.ms?h.ms+' ms':'',h.at?new Date(h.at).toLocaleString('es-AR'):''].filter(Boolean).join(' · ')))
   data.append(row)
  }
  const status=el('p','Resultados de las consultas de este dispositivo durante los últimos siete días. Una respuesta no garantiza que todas las páginas estén disponibles.')
  const update=action('Actualizar rutas de búsqueda',async()=>{
   update.disabled=true
   try{await updateLinks();status.textContent='Rutas actualizadas desde el repositorio de WitchManga.'}
   catch{status.textContent='No se pudo verificar el catálogo. Conservamos las rutas anteriores.'}
   finally{update.disabled=false}
  })
  dialog(el('h2','Estado de fuentes'),status,update,data,action('Borrar estadísticas de fuentes',()=>{clearHealth();diagnostics()}))
 }
 function recent(){
  const feed=records().filter(b=>b.state!=='drop').flatMap(b=>(Array.isArray(b.bulletins)?b.bulletins:[]).filter(x=>prefs.lang==='both'||x.lang===prefs.lang||x.lang==='es-la'&&prefs.lang==='es').map(x=>({...x,b}))).sort((a,b)=>b.time-a.time)
  const nodes=[el('h2','Calendario de novedades'),el('p','Fecha en la que WitchManga detectó cada capítulo. Se guardan las últimas 24 novedades por obra.')]
  if(!feed.length)nodes.push(el('small','Todavía no se detectaron novedades en tu biblioteca.'))
  let day
  for(const event of feed.slice(0,120)){
   const date=new Date(event.time).toLocaleDateString('es-AR',{weekday:'long',day:'numeric',month:'long',year:'numeric'})
   if(date!==day){day=date;nodes.push(el('h3',date))}
   nodes.push(action(event.b.title+' · '+event.label,()=>chapterList(event.b)))
  }
  dialog(...nodes)
 }
 async function suggest(){
  const source=records(),weights=new Map(),read=new Set(source.map(b=>titleKey(b.title)))
  for(const b of source.filter(b=>b.state!=='drop')){
   const weight=b.favorite?5:b.finished?4:b.started?3:1
   for(const t of traits(b))weights.set(t,(weights.get(t)||0)+weight)
  }
  const rows=[],filters=el('div','','pickFilters'),results=el('div')
  const field=(title,values,initial='')=>{
   const node=select({'':title,...values},initial,draw)
   node.setAttribute('aria-label',title);filters.append(node);return node
  }
  const type=field('Categoría',{Manga:'Manga',Manhwa:'Manhwa',Manhua:'Manhua','Cómic':'Cómic'},kind())
  const status=field('Estado',states),include=field('Género',genreList),exclude=field('Excluir género',genreList)
  const min=field('Cap. final desde',{10:'10 o más',25:'25 o más',50:'50 o más',100:'100 o más'})
  const author=el('input');author.placeholder='Filtrar por autor';author.setAttribute('aria-label','Filtrar por autor');author.oninput=draw
  const pool=field('Procedencia',{saved:'Pendientes',new:'Sin guardar'})
  let eligible=[]
  const random=action('Sorprendeme',()=>{if(eligible.length)chapterList(eligible[Math.floor(Math.random()*eligible.length)].book)},'primary')
  const more=action('Buscar más sugerencias',load)
  const info=el('small')
  function draw(){
   eligible=rows.filter(({book:b,saved})=>
    (!pool.value||pool.value===(saved?'saved':'new'))&&(!type.value||b.kind===type.value)&&(!status.value||b.publication===status.value)&&
    (!min.value||Number(b.chapterTotal)>=+min.value)&&(!include.value||b.genres?.includes(include.value))&&(!exclude.value||!b.genres?.includes(exclude.value))&&
    String(b.author||'').toLowerCase().includes(author.value.trim().toLowerCase())
   ).sort((a,b)=>b.score-a.score)
   random.disabled=!eligible.length
   results.replaceChildren()
   if(!eligible.length)results.append(el('p','No encontramos coincidencias. Probá otros filtros o buscá más sugerencias.'))
   for(const {book:b,saved,reason} of eligible.slice(0,40)){
    const btn=action('',()=>chapterList(b),'pickRow')
    btn.append(el('b',b.title),el('small',[b.kind,saved?'Pendiente':b.source,publication(b)].filter(Boolean).join(' · ')),el('small',[b.author,reason?'Por tus lecturas de '+(genreList[reason]||reason):''].filter(Boolean).join(' · ')))
    results.append(btn)
   }
  }
  function append(b,saved=false){
   const key=titleKey(b.title)
   if(!allowed(b)||b.url&&retiredHost(new URL(b.url).hostname)||!saved&&read.has(key))return
   const matches=traits(b).filter(t=>weights.has(t)).sort((a,b)=>weights.get(b)-weights.get(a))
   rows.push({book:b,saved,reason:matches[0],score:matches.reduce((sum,k)=>sum+weights.get(k),0)})
   read.add(key)
  }
  for(const b of source)if(!b.started&&!b.finished&&b.state!=='drop'&&(!b.edition||acceptLanguage(prefs.lang,b.edition)))append(b,true)
  append(pepper)
  async function load(){
   more.disabled=true;info.textContent='Consultando catálogos disponibles…'
   try{
    const next=[...(suggestions?.()||[]),...await localBooks(prefs.lang,prefs.adult)]
    if(!info.isConnected||!modal.open)return
    for(const b of next)append(b)
    info.textContent='Sugerencias de catálogos y fichas conocidas. Género, estado y capítulos dependen de los datos de cada fuente.'
    draw()
   }catch{info.textContent='Siguen disponibles las sugerencias locales.'}
   finally{more.disabled=false}
  }
  dialog(el('h2','Para vos'),el('p','Sugerencias de tu lista y de títulos populares. Tus preferencias se comparan en este dispositivo.'),filters,author,random,info,results,more)
  draw()
  await load()
 }
 options.append(action('Para vos',suggest),action('Novedades',recent),action('Estado de fuentes',diagnostics))
 document.getElementById('filterTools').append(options)
}
