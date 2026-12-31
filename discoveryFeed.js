import {manhwaWebSearch} from './core/providers/manhwaweb'
import {autoSource} from './catalog'
import {directSites,enabled,siteFor,catalogURL,sourcePriority,retiredHost} from './catalog'
import {publicLink,artworkURL,imageArtwork} from './openweb'
import {request} from './discovery'
import {clearRequest} from './requests'
import {pepper,isOffline,localBooks} from './sources'
import {titleKey} from './continuity'
import {grouped} from './picks'
import {localStorage as db} from './space'

const genres={all:'Todos los géneros',Action:'Acción',Adventure:'Aventura',Comedy:'Comedia',Drama:'Drama',Fantasy:'Fantasía',Horror:'Terror',Mystery:'Misterio',Romance:'Romance','Sci-Fi':'Ciencia ficción','Slice of Life':'Vida cotidiana',Sports:'Deportes',Thriller:'Suspenso',Supernatural:'Sobrenatural',Isekai:'Isekai'}
const fold=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
function hasGenre(row,g){
 return g==='all'||(row.genres||[]).some(tag=>[g,genres[g]].some(x=>fold(tag)===fold(x)))
}
function shuffle(a){
 for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}
 return a
}
function source(row){return new URL(row.url).hostname.replace(/^www\./,'')}
export function mix(rows,genre,hidden){
 const byHost=new Map()
 for(const group of grouped(rows.filter(r=>hasGenre(r,genre)&&!hidden.has(titleKey(r.title))))){
  const main=group[0],host=source(main)
  if(!byHost.has(host))byHost.set(host,[])
  byHost.get(host).push(group)
 }
 const pools=[...byHost.entries()].map(([host,items])=>({host,items:shuffle(items).sort((a,b)=>Number(!!a[0].poster)-Number(!!b[0].poster))})).sort((a,b)=>sourcePriority(b.host)-sourcePriority(a.host)).map(x=>x.items),result=[]
 while(pools.some(a=>a.length)&&result.length<24)for(const a of pools)if(a.length&&result.length<24)result.push(a.pop())
 return result
}
const categories={Action:'action',Adventure:'adventure',Comedy:'comedy',Drama:'drama',Fantasy:'fantasy',Horror:'horror',Romance:'romance',Sports:'sports',Thriller:'thriller',Supernatural:'supernatural','Sci-Fi':'sf','Slice of Life':'slice-of-life'}
export function entries(html,site,lang,url,allow){
 const root=document.createElement('template'),out=new Map()
 root.innerHTML=html
 const artwork=new Map(),linkedArt=new Map(),restricted=new Set()
 for(const a of root.content.querySelectorAll('a[href]')){
  const link=publicLink(a.getAttribute('href'),url),src=imageArtwork(a.querySelector('img'),url)||artworkURL(a.dataset.cover||a.dataset.poster,url)
  if(link&&src&&!linkedArt.has(link))linkedArt.set(link,src)
 }
 if(site.domain==='lectorxd.com')for(const node of root.content.querySelectorAll('img[alt]')){
  const key=titleKey(node.alt.replace(/^(portada de |cover of )/i,''))
  const src=imageArtwork(node,url)
  if(key&&src&&/\.cdnlxd\.xyz$/.test(new URL(src).hostname))artwork.set(key,src)
 }
 for(const a of root.content.querySelectorAll('a[href]')){
  let link=publicLink(a.getAttribute('href'),url)
  if(link&&site.domain==='lectorxd.com')link=link.replace(/\/leer\/\d+(?:\.\d+)?\/?$/,'')
  if(!link||restricted.has(link))continue
  const u=new URL(link),p=u.pathname
  if(siteFor(u.hostname)?.domain!==site.domain)continue
  if(site.domain==='webtoons.com'){
   if(!p.startsWith('/'+lang+'/')||!/^\/(es|en)\/[\w-]+\/[\w-]+\/list\/?$/.test(p)||!/^\d+$/.test(u.searchParams.get('title_no')))continue
  }else if(site.domain==='mangatoon.mobi'){
   if(!p.startsWith('/'+lang+'/')||!u.searchParams.has('content_id'))continue
  }else if(!(site.pattern||/^\/(?:series|manga|manhwa|obra|biblioteca\/manga)\/[\w-]+\/?$/).test(p))continue
  const box=a.closest('li,article,.item,.card,.manga-card,.series-card,.page-item-detail,.manga-item,.post-title')||a
  const textNode='.subj,.title,.titulo,.manga-title,.series-title,h3,h2'
  const directImg=a.querySelector('img')
  // Many catalogs separate artwork and title into two links to the same work.
  // Only associate a sibling image when the containing card is unambiguous.
  const links=[...box.querySelectorAll('a[href]')].map(n=>publicLink(n.getAttribute('href'),url)).filter(Boolean)
  const exact=links.length&&links.every(h=>h===link)
  const boxImg=exact&&box.querySelectorAll('img').length===1?box.querySelector('img'):null
  const img=directImg||boxImg
  const title=(a.querySelector(textNode)?.textContent||(exact?box.querySelector(textNode)?.textContent:'')||a.title||a.textContent.trim()||img?.alt||a.getAttribute('aria-label')||'').trim().replace(/^portada de |^cover of /i,'').replace(/\s+/g,' ')
  if(!title||!titleKey(title)||title.length>145||/^(?:chapter|capítulo|episode|episodio)\s*\d/i.test(title))continue
  const adult=site.adult||/18\+|\+18|mature|nsfw|adulto|erotic|hentai/i.test(box.textContent+' '+p+' '+title)
  if(adult&&!allow){restricted.add(link);out.delete(link);continue}
  const poster=artwork.get(titleKey(title))||imageArtwork(img,url)||linkedArt.get(link)||artworkURL(a.dataset.cover||a.dataset.poster||a.querySelector('[data-cover]')?.dataset.cover||(exact?box.dataset.cover||box.dataset.poster:''),url)
  const tags=[site.domain==='webtoons.com'?p.split('/')[2]:'',...Array.from(box.querySelectorAll('[data-genre],.genre,.tags a,[href*="/genre/"],.badge'),n=>n.dataset.genre||n.textContent)].filter(Boolean)
  const kind=site.domain==='lectorxd.com'?({manga:'Manga',manhwa:'Manhwa',manhua:'Manhua',comic:'Cómic'})[p.split('/')[1]]:site.domain==='globalcomix.com'?'Cómic':/manhwa|olympus|webtoons/.test(site.domain)?'Manhwa':site.domain==='mangatoon.mobi'?'Manhua':''
  const prior=out.get(link),row={title,url:link,adult,edition:lang,poster:poster?'web:'+poster:'',genres:tags.flatMap(t=>t.split(/[,/·]/)),kind}
  if(prior){row.poster||=prior.poster;row.adult||=prior.adult;row.genres=[...new Set([...prior.genres,...row.genres])]}
  if(row.adult&&!allow){out.delete(link);continue}
  out.set(link,row)
 }
 return [...out.values()]
}
export function discoveryFeed({el,action,select,cover,prefs,books,open,dialog}){
 const by=id=>document.getElementById(id),panel=by('suggestions')
 let genre=db.getItem('wm-genre')||'all',hidden=new Set(JSON.parse(db.getItem('wm-hidden')||'[]'))
 if(!Object.hasOwn(genres,genre))genre='all'
 let key='',ctrl,rows=[],order=[],busy=false,results=[],last=0
 const cards=new Map()
 const filter=select(genres,genre,v=>{genre=v;db.setItem('wm-genre',v);refresh()})
 filter.setAttribute('aria-label','Género de Inicio')
 const status=el('small'),grid=el('div','','suggestGrid')
 status.setAttribute('role','status')
 const dice=by('surprise'),again=by('reloadFeed')
 dice.onclick=()=>{if(order.length)open(order[Math.floor(Math.random()*order.length)][0],true)}
 again.onclick=()=>{if(!busy)refresh(true)}
 const sources=action('Disponibilidad y obras ocultas',()=>{
  const reset=action('Volver a mostrar ocultos ('+hidden.size+')',()=>{hidden.clear();db.removeItem('wm-hidden');draw();reset.disabled=true;reset.textContent='Ocultos restaurados'})
  dialog(el('h2','Fuentes de Inicio'),el('p','Resultados de la última consulta. La disponibilidad de capítulos se comprueba al abrir una obra.'),...results.map(s=>el('p',s.name+' · '+s.state)),action('Volver a consultar',()=>{by('close').click();refresh(true)}),reset)
 })
 function options(){
  const view=select({grid:'Portadas',list:'Lista con detalles'},db.getItem('feedMode')||'grid',v=>{db.setItem('feedMode',v);layout()})
  view.setAttribute('aria-label','Vista del inicio')
  return [el('h3','Inicio'),view,filter,sources]
 }
 function layout(){grid.classList.toggle('feedList',db.getItem('feedMode')==='list')}
 layout();panel.append(status,grid)
 function show(group){
  if(group.length===1)return open(group[0])
  dialog(el('h2',group[0].title),...group.map(r=>action(source(r)+' · '+(r.edition||prefs.lang).toUpperCase(),()=>open(r))))
 }
 function draw(keep=false){
  const blocked=new Set([...hidden,...[...books.values()].map(b=>titleKey(b.title))])
  const urls=new Set([...books.values()].map(b=>b.url).filter(Boolean))
  const next=mix(rows.filter(r=>!urls.has(r.url)),genre,blocked)
  const current=new Set(rows.map(r=>r.url))
  const front=keep?order.filter(g=>!blocked.has(titleKey(g[0].title))&&!g.some(r=>urls.has(r.url))).map(g=>next.find(n=>n[0].title===g[0].title)||g.filter(r=>current.has(r.url))).filter(g=>g.length):[]
  const pinned=new Set(front.map(g=>titleKey(g[0].title)))
  order=[...front,...next.filter(g=>!pinned.has(titleKey(g[0].title)))].slice(0,busy?Math.max(front.length,4,results.filter(x=>x.ok).length*4):24)
  dice.disabled=!order.length
  again.setAttribute('aria-busy',String(busy))
  again.disabled=busy
  const count=results.filter(r=>r.ok).length
  const retained=results.filter(r=>r.previous).length
  status.textContent=order.length?order.length+(order.length===1?' sugerencia · ':' sugerencias · ')+(busy?'Actualizando catálogos…':count+(count===1?' fuente con resultados':' fuentes con resultados')+(retained?' · '+retained+' con fichas anteriores':'')):busy?'Consultando catálogos…':'Sin coincidencias. Probá otro género o revisá Configuración.'
  const cardKeys=new Set()
  order.forEach((group,index)=>{
   const r=group[0],id=(r.adult?'adult:':'safe:')+(titleKey(r.title)||r.url)
   cardKeys.add(id)
   let state=cards.get(id)
   if(!state){
    const card=el('article'),btn=action('',()=>show(state.group)),hide=action('×',()=>{hidden.add(titleKey(state.group[0].title));db.setItem('wm-hidden',JSON.stringify([...hidden]));draw()},'hidePick')
    const title=el('b'),origin=el('small','','origin');btn.append(title,origin);card.append(btn,hide)
    state={card,btn,hide,title,origin,group};cards.set(id,state)
   }
   state.group=group
   const posterKey=JSON.stringify([r.url,prefs.saver?'':r.poster||''])
   if(state.posterKey!==posterKey){
    const art=cover(r,{resolveMissing:true})
    if(state.art)state.art.replaceWith(art);else state.btn.prepend(art)
    state.art=art;state.posterKey=posterKey
   }
   state.title.textContent=r.title;state.origin.textContent=source(r)
   state.hide.setAttribute('aria-label','Ocultar '+r.title);state.btn.setAttribute('aria-label',[r.title,source(r),r.adult?'+18':''].filter(Boolean).join(' · '))
   if(grid.children[index]!==state.card)grid.insertBefore(state.card,grid.children[index]||null)
  })
  for(const [id,state] of cards)if(!cardKeys.has(id)){state.card.remove();cards.delete(id)}
 }
 async function refresh(force=false){
  ctrl?.abort()
  const local=ctrl=new AbortController(),{lang,adult}=prefs
  const nextKey=JSON.stringify([lang,adult,genre,isOffline()])
  const keep=key===nextKey&&!isOffline()
  key=nextKey;last=Date.now()
  if(!keep)rows=[]
  results=[];busy=true;draw(keep)
  if(isOffline()){
   rows=await localBooks(lang,adult)
   if(local.signal.aborted)return
   busy=false;results=[{name:'Caché local',state:'Sin conexión',ok:!!rows.length}];draw();status.textContent=order.length?order.length+' sugerencias guardadas · sin conexión':'Sin sugerencias guardadas. Tu biblioteca sigue disponible.';return
  }
  const jobs=[],pending=[]
  for(const site of directSites.filter(s=>autoSource(s.host)&&enabled(s,prefs))){
    const state={domain:site.domain,name:site.name,state:'En espera',previous:rows.some(r=>source(r)===site.domain)};results.push(state)
   pending.push(state);jobs.push(async()=>{
    if(site.domain==='manhwaweb.com')return manhwaWebSearch({term:'',lang,adult,signal:local.signal,saver:prefs.saver,force})
    if(site.domain==='peppercarrot.com')return [{...pepper,genres:['Fantasy','Comedy','Adventure']}]
    const editions=site.lang==='both'?(lang==='both'?['es','en']:[lang]):[site.lang]
    const data=[]
    for(const l of editions){
     if(local.signal.aborted)break
     let url=catalogURL(site,l,'')
     if(site.domain==='webtoons.com')url='https://www.webtoons.com/'+l+'/'+(categories[genre]?'genres/'+categories[genre]:'originals')
     if(site.domain==='lectorxd.com'&&!prefs.saver){
      const front='https://lectorxd.com/'
      if(force)clearRequest('web:'+front)
      const featured=await request(front,local.signal).catch(()=>'')
      data.push(...entries(featured,site,l,front,adult))
      if(data.filter(r=>r.poster&&hasGenre(r,genre)).length>=10)continue
     }
     if(force)clearRequest('web:'+url)
     const html=await request(url,local.signal).catch(e=>{if(data.length)return '';throw e})
     data.push(...entries(html,site,l,url,adult))
    }
    const works=new Map()
    for(const item of data){
     const id=item.edition+'|'+item.url
     const old=works.get(id)
     if(!old)works.set(id,item)
     else{
      old.poster||=item.poster
      old.genres=[...new Set([...old.genres,...item.genres])]
      old.adult||=item.adult
     }
    }
    return [...works.values()]
   })
  }
  let i=0,painted=false
  async function worker(){
   while(i<jobs.length&&!local.signal.aborted){
    const j=i++,state=pending[j]
    try{
     const data=await jobs[j]()
     if(local.signal.aborted)return
     const count=data.filter(r=>hasGenre(r,genre)).length
     state.ok=!!count
     state.state=state.domain==='peppercarrot.com'?'Ficha incluida · conexión al abrir':count?count+' coincidencias':data.length?'Sin etiquetas coincidentes':'Sin fichas reconocibles'
     if(data.length){rows=rows.filter(r=>source(r)!==state.domain);rows.push(...data);state.previous=false}
     else if(state.previous)state.state+=' · se conservan fichas anteriores'
     if(!painted&&data.some(r=>hasGenre(r,genre))){draw();painted=!!order.length}
     else if(painted&&order.length<24&&count)draw(true)
    }catch(e){state.state=e.message||'Sin respuesta'}
   }
  }
  await Promise.all(Array.from({length:prefs.saver?2:4},worker))
  if(local.signal.aborted)return
  busy=false;draw(true)
 }
 function visibleFeed(visible){
  panel.hidden=!visible
  if(!visible){if(busy){ctrl.abort();last=0;busy=false}return}
  if(key!==JSON.stringify([prefs.lang,prefs.adult,genre,isOffline()])||Date.now()-last>300000)refresh()
  else if(!busy)draw(true)
 }
 visibleFeed.options=options
 visibleFeed.recommendations=()=>rows.filter(r=>!retiredHost(new URL(r.url).hostname))
 return visibleFeed
}
