import {browse,grouped,publication} from './picks'
import {health} from './health'
import {bestTitle,humanTitle,evidenceLabel,chapterEvidence} from './metadata'
import {clearRequest,pauseRequests} from './requests'
import {siteFor,enabled,adultHost,directSites,catalogURL,retiredHost,sourcePriority,preferredHost,autoSource,pausedHost} from './catalog'
import {catalogTasks,preferredSearchTasks} from './discovery'
import {recover,wifi,titleKey} from './continuity'
import {validate} from './restore'
import {journal,grouping,saga} from './journal'
import {languageGate,spanishSeries,webSearch,splitQuery,rankCatalog,ranked,siteSearch,webtoonSearch,domainsOf,matchDomain} from './discovery'
import {pageMotion} from './motion'
import {publicLink,externalSearch} from "./openweb"
import {acceptLanguage,parsedRetry,via,visit,updateLinks,pepper,episodes,images,resolveSource,isOffline,localBooks,coreStats,clearCoreCache,sourceInfo,coverMetadata} from './sources'
import {noteIssue as panelIssue,pageDecoded} from './health'
import {chapterQueue} from './chapterQueue'
import {autoReader,fitPanel} from './panelTools'
import {createImagePool,refreshable} from './pageImages.mjs'
import {createCoverLoader} from './coverLoader.mjs'
import {createNativeImages} from './nativeImage.mjs'
import {createPanelRetention} from './panelRetention.mjs'
import {createChapterWarmup} from './chapterWarmup.mjs'
import {migrateReaderPrefs,nativeChapter,remoteChapter,accessDenied} from './readerMode.mjs'
import {zipSync} from 'fflate'
import {createIcons,House,Bookmark,RefreshCw,UserRound,Plus,CircleCheck,Library,BookOpen,GraduationCap,ArrowLeft,Settings,ChevronRight,ChevronLeft,NotebookPen,X,ShieldCheck,Search,SlidersHorizontal,CircleQuestionMark} from 'lucide'
import * as disk from './storage'
import {pdf,epub,paint,archive} from './formats'
createIcons({icons:{House,Bookmark,RefreshCw,UserRound,Plus,CircleCheck,Library,BookOpen,GraduationCap,ArrowLeft,Settings,ChevronRight,ChevronLeft,NotebookPen,X,ShieldCheck,Search,SlidersHorizontal,CircleQuestionMark}})
const $=id=>document.getElementById(id),view=$('viewport'),modal=$('modal'),details=$('details')
function el(tag,text,cls){const e=document.createElement(tag);e.textContent=text||'';if(cls)e.className=cls;return e}
function action(label,fn,cls){const b=el('button',label,cls);b.onclick=fn;return b}
let timer
function toast(s){clearTimeout(timer);$('toast').textContent=s;$('toast').hidden=false;timer=setTimeout(()=>$('toast').hidden=true,4400)}
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)')
function softEnter(node){if(!reducedMotion.matches&&node?.animate){node.getAnimations?.().filter(a=>a.id==='w4-content').forEach(a=>a.cancel());const a=node.animate([{opacity:.72,transform:'translateY(3px)'},{opacity:1,transform:'translateY(0)'}],{duration:150,easing:'cubic-bezier(.2,.75,.25,1)'});a.id='w4-content'}}
function dialog(...children){const already=modal.open;modal.classList.remove('series','loadingSeries');details.replaceChildren(...children);if(!already)modal.showModal();else softEnter(details);modal.scrollTop=0}
$('close').onclick=()=>modal.close()
$('help').onclick=()=>dialog(el('h2','WitchManga 2.2.10'),el('small','Powered By The Covenant · WitchUI 4'),el('p','Escribí un título en Inicio para buscar en Internet y en tu lista. En Filtros podés indicar uno o varios sitios. Mantené presionada una portada o hacé clic derecho para cambiar su categoría o estado.'),el('p','La rueda de ajustes permite elegir lectura vertical, de izquierda a derecha o al estilo manga. Tocá para ocultar los controles. Guardá capítulos con la flecha de descarga para leer sin conexión.'),action('Probar lector interno · Pepper & Carrot',()=>chapterList(pepper,undefined,true)),action('Exportar anotaciones y progreso',backup),el('small','Fuentes y traducciones acreditadas en cada capítulo. Consultas y retiros · contacto@covenantdevs.com'))
const books=new Map(),covers=new Map()
let active,book,epoch=0,busy=false,available=true
const key=b=>'witchmanga:'+b.id
function save(b){try{localStorage.setItem(key(b),JSON.stringify(b));window.refreshReading?.();return true}catch{toast('No se pudo guardar. Revisá el espacio disponible.');return false}}
const pct=b=>b.finished?100:b.started?Math.min(99,Math.max(1,Math.round(b.page*100/b.count))):0
const progress=b=>b.started?'Pág. '+b.page+' de '+b.count+' · '+pct(b)+'%':'Sin empezar'
if(window.ResizeObserver)new ResizeObserver(([entry])=>{
 const rail=entry.target
 if(rail.offsetHeight)$('home').style.setProperty('--rail-space',rail.offsetHeight+'px')
}).observe($('tabs'))
const browserImages=createNativeImages({offline:isOffline})
let coverAbort=new AbortController()
const coverLoad=createCoverLoader({offline:isOffline,fetcher:(url,options)=>fetch(url,{...options,priority:'low'})})
const coverNodes=new Map()
const localCoverReads=new Map(),posterMetadata=new Map()
const metadataSlots=Array.from({length:3},()=>Promise.resolve());let metadataQueued=0,metadataNext=0
function coverState(wrap,state){
 wrap.dataset.coverState=state
 const label={loading:'Cargando portada…',missing:'Sin portada publicada',unavailable:'Portada no disponible',deferred:'Carga en espera',saver:'Ahorro de datos',offline:'Sin conexión',ready:''}[state]
 wrap.title=label||''
 if(wrap.dataset.feedCover==='true')wrap.querySelector('span').textContent=label||''
}
function savedCover(b){
 if(covers.has(b.id))return Promise.resolve(covers.get(b.id))
 if(!b.id||!books.has(b.id))return Promise.resolve('')
 if(localCoverReads.has(b.id))return localCoverReads.get(b.id)
 const task=Promise.resolve().then(async()=>{
  try{
   const jpg=await disk.read(b.id+'.jpg')
   if(!books.has(b.id)||!jpg.length||jpg.length>4*1024*1024)return ''
   if(!covers.has(b.id))covers.set(b.id,URL.createObjectURL(new Blob([jpg])))
   return covers.get(b.id)
  }catch{return ''}
 }).finally(()=>localCoverReads.delete(b.id))
 localCoverReads.set(b.id,task);return task
}
function discoverPoster(b,wrap){
 const key=JSON.stringify([b.url,prefs.lang,prefs.adult])
 const prior=posterMetadata.get(key)
 if(prior&&prior.until>Date.now())return prior.task
 if(metadataQueued>=24)return Promise.resolve('')
 const lang=prefs.lang,allow=prefs.adult
 metadataQueued++
 const slot=metadataNext++%metadataSlots.length
 const task=metadataSlots[slot].then(()=>{
  if(!wrap.isConnected||isOffline()||prefs.lang!==lang||prefs.adult!==allow||prefs.saver||navigator.connection?.saveData){
   if(posterMetadata.get(key)?.task===task)posterMetadata.delete(key)
   return ''
  }
  return coverMetadata(b,lang,allow)
 }).catch(()=> '').finally(()=>metadataQueued--)
 metadataSlots[slot]=task
 if(posterMetadata.size>=72)posterMetadata.delete(posterMetadata.keys().next().value)
 posterMetadata.set(key,{task,until:Date.now()+120000})
 return task
}
function imageRoute(poster){return via(poster)+'&image=1'}
function posterRequest(poster){const u=imageRoute(poster),error=browserImages.failure(u);return error?Promise.reject(error):coverLoad(u,{noRetry:prefs.saver||navigator.connection?.saveData})}
async function showPoster(wrap,poster){
 const img=new Image();img.alt='';img.decoding='async';img.fetchPriority='low'
 await browserImages.load(img,imageRoute(poster),{background:true,signal:coverAbort.signal,guard:()=>wrap.isConnected})
 if(wrap.isConnected){wrap.append(img);coverState(wrap,'ready')}
}
function appendCover(wrap,src,temporary=false){
 if(!wrap.isConnected&&temporary){URL.revokeObjectURL(src);return}
 const img=new Image();img.alt='';img.decoding='async';img.fetchPriority='low'
 img.onload=()=>{if(temporary)URL.revokeObjectURL(src);coverState(wrap,'ready')}
 img.onerror=()=>{if(temporary)URL.revokeObjectURL(src);img.remove();coverState(wrap,'unavailable')}
 img.src=src;wrap.append(img)
}
async function loadCoverNode(wrap,{b,resolveMissing}){
 if(!wrap.isConnected)return
 coverState(wrap,'loading')
 try{
  const cached=await savedCover(b)
  if(!wrap.isConnected)return
  if(cached){appendCover(wrap,cached);return}
  if(isOffline()||prefs.saver&&resolveMissing){coverState(wrap,isOffline()?'offline':'saver');return}
  let poster=b.poster
  if(!poster&&resolveMissing&&!navigator.connection?.saveData)poster=await discoverPoster(b,wrap)
  if(!wrap.isConnected)return
  if(!poster){coverState(wrap,'missing');return}
  // Refresh stale artwork metadata only when the image was removed (404/410).
  // Never try another URL or alter headers for a denial (401/403/429).
  try{await showPoster(wrap,poster)}catch(e){
   if(![404,410].includes(e.status)||!resolveMissing||prefs.saver||!wrap.isConnected)throw e
   const current=await discoverPoster(b,wrap)
   if(!current||current===poster||!wrap.isConnected)throw e
   await showPoster(wrap,current)
  }
 }catch{if(wrap.isConnected)coverState(wrap,'unavailable')}
}
const coverObserver=window.IntersectionObserver?new IntersectionObserver(entries=>{
 for(const entry of entries){const node=entry.target;if(!node.isConnected||entry.isIntersecting){coverObserver.unobserve(node);const poster=coverNodes.get(node);coverNodes.delete(node);if(poster&&node.isConnected)loadCoverNode(node,poster)}}
},{rootMargin:'240px'}):null
if(coverObserver)new MutationObserver(()=>{
 for(const node of coverNodes.keys())if(!node.isConnected){coverObserver.unobserve(node);coverNodes.delete(node)}
}).observe(document.body,{childList:true,subtree:true})
function cover(b,{resolveMissing=false}={}){
 const wrap=el('div','','cover');wrap.append(el('span',b.title.slice(0,64)))
 if(resolveMissing)wrap.dataset.feedCover='true'
 if(covers.has(b.id))appendCover(wrap,covers.get(b.id))
 else if((books.has(b.id)||!isOffline()&&(b.poster||resolveMissing))&&(!b.url||!retiredHost(new URL(b.url).hostname))){
  coverState(wrap,'deferred')
  const item={b,resolveMissing}
  requestAnimationFrame(()=>{if(!wrap.isConnected)return;if(coverObserver){coverNodes.set(wrap,item);coverObserver.observe(wrap)}else loadCoverNode(wrap,item)})
 }else coverState(wrap,'missing')
 return wrap
}
import {extras} from './extras'
const device=extras({el,dialog,action,toast,backup,books,covers,active:()=>active,openBook,settings})
const log=journal({active:()=>active,el,action,dialog,save,list,books,reading:()=>!!active&&!modal.open,visible:b=>(!b.adult||prefs.adult),manga:true})
import {discoveryFeed} from './discoveryFeed'
let section='home',searchOpen=false
$('findSeries').onclick=()=>{
 searchOpen=!searchOpen
 if(!searchOpen){domains.value=$('filter').value='';clearNet()}
 else {list();query.focus()}
}
const resolveHit=(hit,lang,allow,kind)=>resolveSource(hit,lang,allow,kind)
async function openPick(hit,auto=false){
 const loading=el('p','Consultando capítulos…')
 dialog(el('h2',bestTitle(hit.url,'',hit.title)),loading)
 try{
  const [b,rows]=await resolveHit(hit,prefs.lang,prefs.adult,hit.kind)
  if(!loading.isConnected||!modal.open)return
  await chapterList(b,rows,auto)
 }catch(e){loading.textContent=e.message}
}
for(const tab of document.querySelectorAll('#tabs button'))tab.onclick=()=>{
 log.reset();section=tab.dataset.tab;searchOpen=false;domains.value=''
 for(const item of document.querySelectorAll('#tabs button'))item.removeAttribute('aria-current')
 tab.setAttribute('aria-current','page')
 $('sectionTitle').textContent=section==='all'?'Mi biblioteca':tab.textContent
 $('filter').value=''
 $('searchFilters').hidden=true;$('filters').setAttribute('aria-expanded','false')
 clearNet();softEnter($('grid'));window.scrollTo(0,0)
}
function wireCard(card,b){
 let hold,x,y,blocked=false
 const cancel=()=>clearTimeout(hold)
 const enter=()=>b.source?chapterList(b):openBook(b)
 const inspect=()=>{cancel();blocked=true;if(!modal.open)info(b)}
 card.onpointerdown=e=>{
  if(e.target.closest('.manage'))return
  if(!e.isPrimary||e.button!==0)return cancel()
  blocked=false;x=e.clientX;y=e.clientY;hold=setTimeout(inspect,500)
 }
 card.onpointermove=e=>{if(Math.hypot(e.clientX-x,e.clientY-y)>10){cancel();blocked=true}}
 card.onpointerup=card.onpointercancel=card.onpointerleave=cancel
 card.oncontextmenu=e=>{e.preventDefault();inspect()}
 card.onkeydown=e=>{if(e.key==='Enter'&&e.target===card)enter();if(e.key==='ContextMenu'||(e.shiftKey&&e.key==='F10')){e.preventDefault();inspect()}}
 card.onclick=e=>{if(!modal.open&&(!blocked||e.detail===0))enter()}
}
function list(){
 window.refreshReading?.()
 badge()
 const profile=section==='profile',home=section==='home'
 const searching=searchOpen||!!$('query').value.trim()
 const compactSearch=home&&searching
 const trigger=$('findSeries'),slot=compactSearch?$('discover').querySelector('.search'):$('quick')
 if(trigger.parentElement!==slot)slot.prepend(trigger)
 trigger.setAttribute('aria-label',compactSearch?'Volver al inicio':'Buscar')
 $('discover').classList.toggle('searching',compactSearch)
 $('quick').hidden=!home||compactSearch
 $('surprise').disabled=searching||$('surprise').disabled
 $('reloadFeed').disabled=searching||$('reloadFeed').disabled
 $('findSeries').setAttribute('aria-expanded',String(searching))
 if(profile||home&&!searching){$('searchFilters').hidden=true;$('filters').setAttribute('aria-expanded','false')}
 feed(home&&!searching)
 $('sectionTitle').parentElement.parentElement.hidden=home&&searching
 for(const node of [$('discover'),$('browseBar'),document.querySelector('.libraryActions')])node.hidden=profile||home&&!searching
 $('profile').hidden=!profile
 if(home){
  document.querySelector('.libraryActions').hidden=true
  $('empty').hidden=$('shelf').hidden=true
  $('sectionTitle').textContent='Para descubrir'
  return
 }
 if(profile){
  $('empty').hidden=$('shelf').hidden=$('online').hidden=true
  $('grid').replaceChildren()
  $('profile').replaceChildren(log.stats())
  return
 }
 $('profile').replaceChildren()
 $('sectionTitle').textContent=log.completed()?'Terminadas':log.abandoned()?'Abandonados':section==='all'?'Mi biblioteca':document.querySelector('#tabs [aria-current]').textContent
 const n=log.completed()||log.abandoned()||[...books.values()].some(b=>!b.adult||prefs.adult)||section!=='all'

 $('empty').hidden=!!n||!!$('query').value;$('shelf').hidden=!n
 const grid=$('grid');grid.replaceChildren()
 for(const b of log.sorted()){
  if(b.adult&&!prefs.adult)continue
  if(log.completed()?statusOf(b)!=='done':log.abandoned()?statusOf(b)!=='drop':section==='all'?['drop','done'].includes(statusOf(b)):section!==statusOf(b))continue
  if($('domains').value.trim()&&$('query').value.trim()){
   try{if(!b.url||!matchDomain(new URL(b.url).hostname,domainsOf($('domains').value)))continue}catch{continue}
  }
  if($('filter').value&&$('filter').value!==b.kind||!norm([b.title,b.author,b.original,...(b.genres||[])].join(' ')).includes(norm($('query').value)))continue
  const card=el('div','','card');card.tabIndex=0;card.setAttribute('role','button')
  wireCard(card,b)
  const origin=b.source==='Web'?new URL(b.url).hostname.replace(/^www\./,''):b.source||b.type
  const chapter=b.chapter?.label||(b.finished?'Terminada':'Sin empezar')
  const percent=b.finished||b.chapter&&b.history?.[b.chapter.id]?.done?100:b.started&&b.count>0?pct(b):0
  card.setAttribute('aria-label',[b.title,origin,chapter,percent+'%',b.adult?'+18':'',b.fresh?'Nuevo':''].filter(Boolean).join(' · '))
  const art=cover(b)
  art.querySelector('span')?.replaceChildren('✦')
  card.append(art,el('b',b.title),el('small',origin,'origin'))
  card.append(action('•••',e=>{e.stopPropagation();info(b)},'manage'))
  card.lastChild.setAttribute('aria-label','Ficha de '+b.title)
  const line=el('div','','chapterSummary')
  line.append(el('span',chapter),el('em',percent+'%'))
  card.append(line)
  grid.append(card)
 }
 if(n&&!grid.children.length){
  const message=$('filter').value||$('query').value?'No hay coincidencias.':'Todavía no hay series en esta lista. Cambiá su estado desde la ficha.'
  grid.append(el('p',message,'hint'))
 }
}

const states={wish:'Pendiente',current:'En lectura',done:'Terminadas',drop:'Abandonado'}
const kinds=['Manga','Manhwa','Manhua','Cómic']
const statusOf=b=>b.state==='drop'?'drop':b.finished?'done':b.state||(b.started?'current':'wish')
const guessKind=s=>/manhwa|webtoon|[가-힣]/i.test(s)?'Manhwa':/manhua|[简体龙]/i.test(s)?'Manhua':/manga|[ぁ-ヿ]/i.test(s)?'Manga':'Cómic'
const digest=async text=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))),x=>x.toString(16).padStart(2,'0')).join('')
function select(items,initial,onchange){
 const field=el('select')
 for(const [k,v] of Object.entries(items))field.add(new Option(v,k))
 field.value=initial;field.onchange=()=>onchange(field.value)
 return field
}
function info(b){
 const status=select(states,statusOf(b),v=>{
  b.state=v;b.finished=v==='done';b.time=Date.now();save(b);list()
 })
 const kind=select(Object.fromEntries(kinds.map(k=>[k,k])),b.kind,v=>{b.kind=v;b.manualKind=true;save(b);list()})
 dialog(cover(b),el('h2',b.title),el('p',[b.original!==b.title?b.original:'',b.author].filter(Boolean).join(' · ')),el('small',[b.source||b.type,b.chapter?.label,progress(b)].filter(Boolean).join(' · ')),el('h3','Lista'),status,el('h3','Categoría'),kind,action(b.started?'Continuar':'Leer',()=>openBook(b),'primary'))
 if(b.source)details.append(action('Ver capítulos',()=>chapterList(b)))
 details.append(...log.organize(b),action('Quitar de mi biblioteca',()=>dialog(el('h2','¿Quitar esta obra?'),el('p','También se borrarán las descargas, el avance y las notas.'),action('Cancelar',()=>info(b)),action('Quitar',async()=>{
  downloads.drop(b);localStorage.removeItem(key(b));books.delete(b.id);if(covers.has(b.id))URL.revokeObjectURL(covers.get(b.id));covers.delete(b.id)
  modal.close();list()
  for(const hash of [b.id,b.id+'.jpg',...Object.values(b.offline||{}).map(x=>x.hash)])await disk.remove(hash)
 },'primary'))))
}
function adultDialog(){
 const change=v=>{if(!v)clearCoreCache({adultOnly:true}).catch(()=>{});sessionChapters.clear();domains.value='';prefs.adult=v;localStorage.setItem('wr-options',JSON.stringify(prefs));clearNet();settings()}
 if(prefs.adult)return change(false)
 dialog(el('h2','Solo para mayores de 18 años'),el('p','La búsqueda puede incluir desnudez, contenido sexual explícito y violencia. Al continuar confirmás que tenés 18 años o más. Podés volver a ocultarlo desde Ajustes. El filtro depende de la clasificación de cada fuente y no controla sitios externos.'),action('Cancelar',settings),action('Tengo 18 años o más · Activar',()=>change(true),'primary'))
}

ondragover=ondrop=e=>e.preventDefault()
async function openBook(b){
 if(b.adult&&!prefs.adult)return
 if(b.source)return b.chapter&&nativeChapter(b,b.chapter)&&acceptLanguage(prefs.lang,b.chapter.lang)?readChapter(b,b.chapter):chapterList(b)
 if(busy)return
 busy=true;modal.close()
 try{
 const bytes=await disk.read(b.id)
 book=b.type==='PDF'?await pdf(bytes):b.type==='CBZ'?archive(bytes,b.title):epub(bytes)
 active=b;b.count=book.count;b.time=Date.now()
 b.state='current';configureBook()
 $('home').hidden=true;$('reader').hidden=false;$('title').textContent=b.title
 await show(b.page,b.offset)
 }catch(e){console.warn(e);toast('No se pudo recuperar la copia local.')}
 finally{busy=false}
}
const motion=pageMotion(view)
const imagePool=createImagePool({offline:isOffline,limit:3})
const mountedPanels=new Set()
function releasePanel(img){
 img.pageController?.abort();img.pageController=null
 if(img.pageBlob){URL.revokeObjectURL(img.pageBlob);img.pageBlob=null}
 mountedPanels.delete(img)
 img.removeAttribute('src')
}
function releaseCarry(){if(carry){releasePanel(carry);carry=null}}
const stripRetention=createPanelRetention({release:(row,img)=>{
 if(row.firstElementChild===img){releasePanel(img);img.remove()}
}})
const cache=new Map()
let rendering=false,warmTimer,queued=0
function discard(key){
 const entry=cache.get(key)
 if(!entry)return
 cache.delete(key)
 for(const img of entry.images||[])releasePanel(img)
 for(const url of entry.urls)URL.revokeObjectURL(url)
}
function clearPages(){
 stripRetention.clear();stripAnchor=null;stripObserver?.disconnect();stripObserver=null;stripUrls.splice(0).forEach(url=>URL.revokeObjectURL(url));clearTimeout(warmTimer);gesture=null;queued=0;motion.cancel()
 for(const key of cache.keys())discard(key)
 for(const img of mountedPanels)releasePanel(img)
}
async function renderPage(source,page,zoom,width,urls,images){
 if(source.panels){
  const img=panelImage(source.panels[page-1],page,urls)
  images?.push(img)
  img.style.width=Math.floor(width*zoom)+'px'
  return img
 }
 if(source.doc)return paint(source.doc,page,Math.floor(Math.min(1050,width)*zoom))
 const content=source.pages[page-1].part.cloneNode(true)
 content.style.fontSize=20*zoom+'px'
 for(const img of content.querySelectorAll('img')){
  const bytes=source.files[img.dataset.path];if(!bytes)continue
  img.src=URL.createObjectURL(new Blob([bytes]));urls.push(img.src)
 }
 for(const a of content.querySelectorAll('a')){
  const target=source.pages.findIndex(p=>p.path===a.dataset.ref)
  if(target>=0)a.onclick=()=>show(target+1)
 }
 await Promise.all([...content.querySelectorAll('img')].map(i=>i.decode().catch(()=>{})))
 return content
}
const desktop=!window.DeviceBooks && !window.ReaderFiles
const paired=()=>mode()!=='strip'&&desktop&&(active?.layout||prefs.layout)!=='single'&&view.clientWidth>=880&&active?.count>1
const firstPage=(page,pair)=>pair?page-(page-1)%2:page
const shownPair=()=>view.firstElementChild?.classList.contains('spread')
function targetPage(dir){
 const pair=shownPair()
 return firstPage(active.page,pair)+dir*(pair?2:1)
}
async function makeSpread(source,start,zoom,width,urls,images){
 const spread=el('div','','spread');spread.classList.toggle('rtl',mode()==='rtl')
 let half=Math.min(740,Math.floor((width-48)/2))
 if(source.doc){
  const style=getComputedStyle(view)
  const usable=view.clientHeight-parseFloat(style.paddingTop)-parseFloat(style.paddingBottom)-56
  for(let n=start;n<=Math.min(start+1,source.count);n++){
   const page=await source.doc.getPage(n)
   const box=page.getViewport({scale:1})
   half=Math.min(half,Math.max(320,Math.floor(usable*box.width/box.height)))
  }
 }
 const leafWidth=source.doc||source.panels?Math.floor(half*zoom):half
 spread.style.width=leafWidth*2+'px'
 for(const page of [start,start+1]){
  const side=el('section')
  spread.append(side)
  if(page>source.count){side.setAttribute('aria-hidden','true');continue}
  side.dataset.page=page;side.setAttribute('aria-label','Página '+page)
  side.append(await renderPage(source,page,zoom,half,urls,images))
 }
 return spread
}
function prepare(page){
 const width=view.clientWidth,zoom=active.zoom,pair=paired()
 page=firstPage(page,pair)
 const key=[page,width,zoom,pair,pair&&book.doc?view.clientHeight:0].join('/')
 let entry=cache.get(key)
 if(!entry){
  entry={page,width,zoom,urls:[],images:[]}
  cache.set(key,entry)
  entry.ready=(pair?makeSpread:renderPage)(book,page,zoom,width,entry.urls,entry.images).catch(e=>{
   if(cache.get(key)===entry)discard(key)
   throw e
  })
 }
 return entry.ready
}
function warmPages(b,direction){
 clearTimeout(warmTimer)
 const width=view.clientWidth,zoom=b.zoom
 // Bound the number of decoded canvases on high-DPI devices.
 const large=book.doc&&width*zoom*Math.min(devicePixelRatio,2)>1650
 for(const [key,entry] of cache){
  if(entry.width!==width||entry.zoom!==zoom||Math.abs(entry.page-firstPage(b.page,paired()))>(large?0:paired()?2:1))discard(key)
 }
 const next=targetPage(direction||1)
 if(b.preload!==false&&!prefs.saver&&!navigator.connection?.saveData&&!large&&next>0&&next<=b.count)warmTimer=setTimeout(()=>{
  if(active===b&&!rendering&&!document.hidden)prepare(next).catch(()=>{})
 },125)
}
async function show(page,offset=0,direction=0,speed=0){
 const b=active;if(!b)return
 if(mode()==='strip'){rendering=false;return showStrip(page,offset)}
 page=Math.max(1,Math.min(b.count,Math.round(page)||1))
 if(!direction){motion.cancel();gesture=null;queued=0}
 const token=++epoch
 rendering=true;$('cite').hidden=true
 try{
 const content=await prepare(page)
 if(epoch!==token)return
 if(direction)await motion.finish(direction*flow(),content,speed)
 if(epoch!==token)return
 if(CSS.highlights)CSS.highlights.delete('found')
 if(!b.source&&direction===1&&page>b.page&&page+Number(content.classList.contains("spread"))>=b.count)b.finished=true
 view.replaceChildren(content);b.page=page;b.started=true;b.offset=offset
 view.scrollTo(0,offset*(view.scrollHeight-view.clientHeight))
 view.classList.toggle('pan',view.scrollWidth>view.clientWidth+2)
 if(!modal.open)view.focus({preventScroll:true})
 syncPosition();highlight();warmPages(b,direction)
 }catch(e){if(epoch===token){motion.cancel();console.warn(e);toast('Error al mostrar la página.')}}
 finally{
  if(epoch===token){
   rendering=false
   const next=queued;queued=0
   if(next)turn(next)
  }
 }
}
let writeTimer,writeBook
function flushProgress(b=writeBook){
 if(writeTimer)clearTimeout(writeTimer)
 writeTimer=null;writeBook=null
 if(b&&books.has(b.id))save(b)
}
function queueProgress(b){
 if(writeBook&&writeBook!==b)flushProgress()
 writeBook=b
 if(!writeTimer)writeTimer=setTimeout(()=>flushProgress(),220)
}
addEventListener('pagehide',()=>{if(active)flushProgress(active)})
document.addEventListener('visibilitychange',()=>{if(document.hidden){if(active)flushProgress(active);warmup.clear()}else if(active)prepareFollowing()})
function syncPosition(){
 if(!active)return
 const b=active,pair=shownPair(),start=firstPage(b.page,pair)
 const end=Math.min(b.count,start+Number(pair))
 for(const side of view.querySelectorAll('.spread>[data-page]'))side.classList.toggle('current',Number(side.dataset.page)===b.page)
 $('unit').textContent=end>start?'Págs. '+start+'–'+end+' · Ir a':'Pág.'
 $('pos').value=b.page;$('pos').max=b.count;$('total').textContent='de '+b.count
 $('total').title=book?.uncertain?'Páginas detectadas; total del capítulo sin confirmar.':''
 $('pct').textContent=pct(b)+'%';$('progress').value=pct(b)
 const atStart=start===1,atEnd=end===b.count
 $('prev').disabled=atStart&&!hasAdjacent(-1);$('next').disabled=atEnd&&!hasAdjacent(1)
 for(const [button,label] of [[$('prev'),atStart&&b.source?'Capítulo anterior':'Página anterior'],[$('next'),atEnd&&b.source?'Capítulo siguiente':'Página siguiente']]){
  button.title=label;button.setAttribute('aria-label',label)
 }
 queueProgress(b);updateBookmark();requestAnimationFrame(markRead)
 if(book?.panels)prepareFollowing()
}
view.addEventListener('pointerdown',e=>{
 const page=Number(e.target.closest('[data-page]')?.dataset.page)
 if(!rendering&&active&&shownPair()&&page&&page!==active.page){
  active.page=page;syncPosition()
 }
})
view.onscroll=()=>{if(active&&!rendering){if(mode()==='strip'){trackStrip();return}active.offset=view.scrollTop/Math.max(1,view.scrollHeight-view.clientHeight);queueProgress(active)}}
function turn(dir,speed=0){
 if(!active||modal.open||busy)return
 if(rendering){queued=dir;return}
 if(targetPage(dir)<1||targetPage(dir)>active.count){
  if(active.source)adjacent(dir)
  return
 }
 show(targetPage(dir),0,dir,speed)
}
$('prev').onclick=()=>turn(-1);$('next').onclick=()=>turn(1)
$('pos').onchange=e=>{if(!busy)show(+e.target.value);else e.target.value=active?.page||1}
$('pos').onkeydown=e=>{if(e.key==='Enter')e.target.blur()}
$('theme').onclick=$('appearance').onclick=settings
function back(){
 log.tick()
 if(modal.open){modal.close();return true}
 if(!active)return false
 if(chapterTransition){chapterTransition.cancel();return true}
 if($('reader').classList.contains('focus')){toggleFocus();return true}
 glide.stop();flushProgress(active);warmup.clear();releaseCarry();edgeTouch=null;cancelAnimationFrame(stripTick);++epoch;rendering=false;clearPages();book?.doc?.destroy();active=book=null;view.replaceChildren()
 $('reader').hidden=$('cite').hidden=true;$('home').hidden=false;list();return true
}
window.readerBack=back;$('back').onclick=back
onkeydown=e=>{if(!active||modal.open||e.target.tagName==='INPUT')return
 if(e.key==='Escape')back()
 if(e.key.toLowerCase()==='f'&&(e.ctrlKey||e.metaKey)){e.preventDefault();findText()}
 if(e.key===' '&&e.target.tagName!=='BUTTON'){e.preventDefault();advance()}
 if(e.key==='ArrowRight')turn(flow())
 if(e.key==='ArrowLeft')turn(-flow())
}
let resize
onresize=()=>{clearTimeout(resize);const original=active;resize=setTimeout(()=>{if(active&&active===original&&(book.doc||desktop)&&!rendering)show(active.page,active.offset)},220)}
let selection
document.addEventListener('selectionchange',()=>{
 const s=getSelection()
 if(!active||modal.open||!s.rangeCount||!s.toString().trim()||!view.contains(s.anchorNode)||!view.contains(s.focusNode)){$('cite').hidden=true;return}
 const r=s.getRangeAt(0),prefix=document.createRange()
 const root=r.startContainer.parentElement.closest('[data-page]')||view
 if(!root.contains(r.endContainer)){$('cite').hidden=true;return}
 prefix.selectNodeContents(root);prefix.setEnd(r.startContainer,r.startOffset)
 selection={page:Number(root.dataset.page)||active.page,offset:active.offset,start:prefix.toString().length,text:r.toString(),quote:true}
 $('cite').hidden=false
})
function highlight(){
 if(!CSS.highlights)return
 const groups=new Map()
 for(const name of [...CSS.highlights.keys()])if(name.startsWith('quote-'))CSS.highlights.delete(name)
 for(const root of shownPair()?view.querySelectorAll('.spread>[data-page]'):[view]){
 const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT),nodes=[]
 let n,i=0
 while(n=walker.nextNode()){nodes.push({n,i});i+=n.length}
 for(const note of active.notes.filter(n=>n.quote&&n.page===(Number(root.dataset.page)||active.page))){
 const end=note.start+note.text.length
 const a=nodes.find(x=>x.i+x.n.length>note.start),b=nodes.find(x=>x.i+x.n.length>=end)
 if(!a||!b)continue
 const range=new Range();range.setStart(a.n,note.start-a.i);range.setEnd(b.n,end-b.i)
 const color=quoteColor(note)
 if(!groups.has(color))groups.set(color,new Highlight())
 groups.get(color).add(range)
 }
 }
 let rules=''
 for(const [color,marks] of groups){
  const name='quote-'+color.slice(1)
  CSS.highlights.set(name,marks)
  rules+='::highlight('+name+'){background-color:'+color+($('reader').classList.contains('original')&&book.doc||prefs.mode!=='night'?'9c':'66')+';text-decoration:underline '+color+';}'
 }
 quoteStyle.textContent=rules
}
$('cite').onpointerdown=e=>e.preventDefault()
const quoteStyle=el('style');document.head.append(quoteStyle)
const colors=[['Baja','#a6e7bb'],['Media','#ffe392'],['Alta','#ffa6ac']]
function quoteColor(n){return typeof n.color==='string'&&/^#[a-f0-9]{6}$/i.test(n.color)?n.color:colors[1][1]}
function colorDialog(note,edit=false){
 const palette=el('div','','palette')
 let chosen=quoteColor(note)
 const custom=el('input');custom.type='color';custom.value=colors.some(c=>c[1]===chosen)?'#bda9ff':chosen
 custom.setAttribute('aria-label','Color personalizado')
 function choose(value){
  chosen=value
  for(const item of palette.children)item.setAttribute('aria-pressed',String(item.dataset.color===value))
 }
 for(const [label,color] of colors){
  const button=action(label,()=>choose(color)),dot=el('span')
  button.dataset.color=color;dot.style.backgroundColor=color;button.prepend(dot);palette.append(button)
 }
 const other=action('Otro',()=>{choose(custom.value);custom.click()})
 other.dataset.color=custom.value
 const swatch=el('span');swatch.style.backgroundColor=custom.value;other.prepend(swatch)
 custom.oninput=()=>{swatch.style.backgroundColor=other.dataset.color=custom.value;choose(custom.value)}
 palette.append(other);choose(chosen);custom.className='pick'
 const snippet=el('p',note.text,'snippet')
 dialog(el('h2','Importancia de la cita'),snippet,palette,custom,action(edit?'Cambiar color':'Guardar cita',()=>{
  const before=active.notes
  active.notes=edit?before.map(n=>n===note?{...n,color:chosen}:n):[{...note,color:chosen},...before]
  if(!save(active)){active.notes=before;modal.close();return}
  getSelection().removeAllRanges();highlight();$('cite').hidden=true
  if(edit)notebook()
  else{modal.close();toast('Cita guardada en tu cuaderno.')}
 },'primary'))
}
$('cite').onclick=()=>{
 if(!selection)return
 const prior=active.notes.find(n=>n.quote&&n.page===selection.page&&n.start===selection.start&&n.text===selection.text)
 colorDialog(prior||selection,!!prior)
}
function notebook(edit){
 const area=el('textarea');area.maxLength=10000;area.placeholder='Escribí una nota…';area.value=edit?.text||''
 dialog(el('h2','Cuaderno'),el('small','Página '+(edit?.page||active.page)),area,action('Guardar nota',()=>{
 const text=area.value.trim();if(!text){area.focus();return}
 const old=edit?.text
 if(edit)edit.text=text;else active.notes.unshift({chapter:active.chapter,page:active.page,offset:active.offset,text})
 if(save(active))notebook();else if(edit)edit.text=old;else active.notes.shift()
 },'primary'))
 if(edit){details.append(action('Cancelar',()=>notebook()));area.focus();return}
 const filter=el('input');filter.placeholder='Buscar en el cuaderno';filter.type='search'
 filter.oninput=()=>details.querySelectorAll('aside').forEach(item=>item.hidden=!norm(item.textContent).includes(norm(filter.value)))
 if(active.notes.length)details.append(filter)
 if(!active.notes.length)details.append(el('p','Para guardar una cita, seleccioná texto en el libro.'))
 for(const note of active.notes){
 const item=el('aside'),buttons=el('div')
 buttons.append(action('Ir a pág. '+note.page,()=>{modal.close();if(note.chapter&&!sameChapter(note))readChapter(active,note.chapter,note);else show(note.page,note.offset)}))
 if(note.quote){
  item.style.borderLeft='4px solid '+quoteColor(note);item.style.paddingLeft='12px'
  buttons.append(action('Color',()=>colorDialog(note,true)))
 }
 if(!note.quote&&!note.mark)buttons.append(action('Editar',()=>notebook(note)))
 buttons.append(action('Borrar',()=>dialog(el('h2','¿Borrar anotación?'),el('p',note.text),action('Cancelar',()=>notebook()),action('Borrar',()=>{
 const old=active.notes;active.notes=old.filter(n=>n!==note);if(!save(active))active.notes=old;highlight();notebook()
 },'primary'))))
 item.append(el('label',note.quote?'CITA · '+(colors.find(c=>c[1]===quoteColor(note))?.[0]||'Personalizada'):note.mark?'MARCADOR':'NOTA'),el('p',[note.chapter?.label,note.text].filter(Boolean).join(' · ')),buttons);details.append(item)
 }
}
$('notes').onclick=()=>notebook()
async function init(){
 available=await disk.init()!==false
 if(!available){dialog(el('h2','Almacenamiento local'),el('p','Para guardar tu biblioteca abrí WitchManga desde localhost en Chrome o usá la APK. Consultá el README.'));return}
 for(const k of Object.keys(localStorage).filter(k=>k.startsWith('witchmanga:'))){
 try{
 const b=JSON.parse(localStorage.getItem(k))
 if(b.url&&adultHost(new URL(b.url).hostname))b.adult=true
 if(b.finished==null)b.finished=b.state==='done'||!b.source&&!!b.started&&b.count>1&&b.page===b.count

 books.set(b.id,b)
 }catch{}
 }
 list()
 // The home screen does not wait for a sequential read of every saved cover.
 // Warm just the most recent local edition for the widget and current-reading UI.
 const recent=[...books.values()].sort((a,b)=>(b.time||0)-(a.time||0))[0]
 if(recent)await savedCover(recent)
}

function backup(){
 if(!books.size){modal.close();return toast('Todavía no hay libros.')}
 const json=JSON.stringify({days:log.days,witchmanga:1,books:[...books.values()].map(({offline,...b})=>b)})
 if(new Blob([json]).size>12000000)return toast('La copia excede el límite de 12 MB.')
 if(window.ReaderFiles){
  for(let i=0;i<json.length;i+=30000)ReaderFiles.backup(json.slice(i,i+30000),i===0,i+30000>=json.length)
 }else{
  const a=el('a');a.download='WitchManga.json';a.href=URL.createObjectURL(new Blob([json],{type:'application/json'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
 }
 modal.close()
}
// Preferences are shared by the library and the reading view of this profile.
const prefs={offline:false,wifi:false,ahead:1,prune:false,saver:false,alerts:false,fallback:true,lang:'es',adult:false,updates:true,layout:'auto',mode:'night',font:'serif',leading:1.8,original:false,...JSON.parse(localStorage.getItem('wr-options')||'{}')}
if(migrateReaderPrefs(prefs)){try{localStorage.setItem('wr-options',JSON.stringify(prefs))}catch{}}
const downloads=chapterQueue({books,transfer,prefs,el,action,dialog,toast,save,remove:disk.remove})
const glide=autoReader({view,active:()=>active,canMove:()=>mode()==='strip'&&!modal.open&&!busy,atEnd:edgeReady,follow,toast})
function applyPrefs(){
 document.documentElement.dataset.mode=prefs.mode
 $('stage').style.setProperty('--face',prefs.font==='serif'?'Lora,Georgia,serif':'system-ui,sans-serif')
 $('stage').style.setProperty('--leading',prefs.leading)
 $('reader').classList.toggle('original',prefs.original)
}
applyPrefs()
function settings(){
 glide.stop()
 dialog(el('h2',active?'Ajustes de lectura':'Configuración'))
 let destination=details
 const groups=[]
 function group(title){
  const section=el('details','','prefSection')
  section.open=!groups.length
  section.append(el('summary',title))
  destination=el('div','','prefBody')
  section.append(destination);details.append(section);groups.push(section)
 }
 if(!active){
  const search=el('input'),none=el('p','No hay ajustes que coincidan.')
  search.type='search';search.placeholder='Buscar en configuración';search.setAttribute('aria-label',search.placeholder)
  none.hidden=true
  details.append(search,none)
  const normalize=t=>t.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
  let before
  search.oninput=()=>{
   const q=normalize(search.value.trim())
   if(q&&!before)before=groups.map(g=>g.open)
   groups.forEach((g,i)=>{
    g.hidden=!!q&&!normalize(g.textContent).includes(q)
    g.open=q?!g.hidden:before?.[i]??g.open
   })
   none.hidden=groups.some(g=>!g.hidden)
   if(!q)before=null
  }
  group('Inicio y fuentes')
  destination.append(...feed.options().slice(1))
 }
 if(active){
  const scale=el('div','','choice'),value=el('b')
  const adjust=delta=>{
   if(!active||rendering&&delta)return
   active.zoom=Math.min(3,Math.max(.7,+(active.zoom+delta).toFixed(2)))
   value.textContent=Math.round(active.zoom*100)+'%'
   minus.disabled=active.zoom<=.7;plus.disabled=active.zoom>=3
   if(delta)show(active.page,active.offset)
  }
  const minus=action('−',()=>adjust(-.15)),plus=action('+',()=>adjust(.15))
  minus.id='minus';plus.id='plus';minus.setAttribute('aria-label','Reducir');plus.setAttribute('aria-label','Ampliar')
  scale.append(minus,value,plus);adjust(0)
  details.append(el('h3',book.doc||book.panels?'Zoom':'Tamaño de letra'),scale)
 }
 function choices(label,field,options){
  const row=el('div','','choice')
  for(const [value,name] of options){
   const button=action(name,()=>{
    const position=active?.offset||0
    prefs[field]=value
    if(field==='alerts'&&value){
     if(window.DeviceBooks?.alerts)DeviceBooks.alerts()
     else window.Notification?.requestPermission().catch(()=>{})
    }
    applyPrefs();if(field==='lang')clearNet()
    if(field==='layout'&&active){clearPages();show(active.page,position)}
    if(active)highlight()
    if(active&&mode()!=='strip')view.scrollTop=position*(view.scrollHeight-view.clientHeight)
    try{localStorage.setItem('wr-options',JSON.stringify(prefs))}catch{toast('No se pudo guardar el ajuste.')}
    if(field==='offline'){if(value)pauseRequests();sessionChapters.clear();clearNet()}
    row.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b===button)))
   })
   button.setAttribute('aria-pressed',String(prefs[field]===value));row.append(button)
  }
  destination.append(el('h3',label),row)
 }
 if(!active){
  group('Idioma y novedades')
  choices('Idioma de los capítulos','lang',[['es','Español'],['en','Inglés'],['both','Ambos']])
  choices('Revisar novedades con la app abierta','updates',[[true,'Cada 30 min'],[false,'Manual']])
  const toggles=[[true,'Sí'],[false,'No']]
  choices('Avisos del sistema al detectar capítulos','alerts',toggles)
  choices('Cambiar de fuente si falla el capítulo','fallback',toggles)
  group('Descargas y datos')
  destination.append(action('Descargas y almacenamiento',()=>downloads.manager(settings)))
  choices('Modo sin conexión','offline',[[false,'Automático'],[true,'Solo dispositivo']])
  choices('Descargar el próximo capítulo por Wi-Fi','wifi',toggles)
  choices('Capítulos por adelantado en Wi-Fi','ahead',[[1,'Uno'],[3,'Tres'],[5,'Cinco']])
  choices('Liberar descargas automáticas al terminar y cambiar de capítulo','prune',toggles)
  choices('Ahorrar datos','saver',toggles)
  destination.append(el('small','El ahorro de datos pausa las descargas automáticas y la precarga. Las novedades se revisan con la app abierta.'))
  group('Motor de fuentes')
  destination.append(el('small','WitchEngine · Motor propio de búsqueda y lectura. Las obras guardadas en versiones anteriores mantienen su biblioteca y progreso.'))
  destination.append(action('Caché de metadatos',async()=>{
   const stats=await coreStats()
   dialog(el('h2','Caché de metadatos'),el('p',stats.entries+' consultas guardadas · '+(stats.bytes/1048576).toFixed(2)+' MB'),el('small',(stats.persistent?'Almacenamiento persistente':'Memoria temporal')+' · Se conserva por hasta siete días. No incluye páginas descargadas, notas o progreso.'),action('Limpiar caché',async()=>{await clearCoreCache();sessionChapters.clear();toast('Caché eliminada. Biblioteca y descargas intactas.');settings()}),action('Volver',settings))
  }),action('Adaptadores instalados',()=>dialog(el('h2','Adaptadores instalados'),...sourceInfo().map(a=>el('p',a.label+' · '+({api:'API',public:'Catálogo público',viewer:'Sin lectura interna', 'open-license':'Licencia abierta',legacy:'Biblioteca local'})[a.mode])),action('Volver',settings))))
  group('Perfil y copias')
  destination.append(action('Perfiles, copias y WitchLink',device.menu),el('h3','Copia local'),el('small','Incluye series, notas, colecciones, estadísticas y progreso. Las imágenes descargadas quedan en este dispositivo.'),action('Guardar copia JSON',backup),action('Restaurar copia JSON',restore))
  group('Contenido y privacidad')
  destination.append(action(prefs.adult?'Ocultar contenido +18':'Contenido +18 · Desactivado',adultDialog))
 }
 if(active&&book.panels){
  const options=el('div','','choice')
  for(const [id,name] of [['rtl','Manga ←'],['ltr','Cómic →'],['strip','Vertical']]){
   const button=action(name,()=>{active.mode=id;clearPages();configureBook();show(active.page,0);modal.close()})
   button.setAttribute('aria-pressed',String(mode()===id));options.append(button)
  }
  details.append(el('h3','Dirección de lectura'),options)
  const extra=el('div','','perSeries')
  const toggle=(label,field,redraw)=>{
   const button=action('',()=>{
    active[field]=!active[field];if(field==='preload'&&!active[field])warmup.clear();save(active);render()
    if(redraw){clearPages();show(active.page,active.offset)}
   })
   function render(){button.textContent=label+(active[field]?' · Sí':' · No');button.setAttribute('aria-pressed',String(!!active[field]))}
   render();extra.append(button)
  }
  toggle('Precargar','preload',true)
  if(mode()==='strip')toggle('Recortar márgenes','trim',true)
  extra.append(action('Ajustar al ancho',()=>{active.zoom=1;adjust(0);show(active.page,active.offset)}))
  details.append(el('h3','Solo para esta obra'),extra,el('small','El ahorro de datos tiene prioridad sobre la precarga.'))
  if(mode()==='strip'){
   const speed=el('input','','speedField'),label=el('h3')
   speed.type='range';speed.min=12;speed.max=180;speed.step=2;speed.value=active.speed||46
   speed.setAttribute('aria-label','Velocidad de desplazamiento')
   const refresh=()=>label.textContent='Desplazamiento · '+speed.value+' px/s'
   speed.oninput=()=>{active.speed=Number(speed.value);refresh()}
   speed.onchange=()=>save(active);refresh()
   details.append(label,speed,action('Iniciar desplazamiento',()=>{
    save(active);modal.close();glide.start();toast('Tocá la página para detenerlo.')
   }))
  }
  const failed=[...(book.failedPages||[])].sort((a,b)=>a-b)
  if(failed.length){
   details.append(el('h3','Páginas con error · '+failed.length))
   const summary=el('small',failed.slice(0,20).join(', ')+(failed.length>20?'…':''))
   details.append(summary,action('Ir a página '+failed[0],()=>{modal.close();show(failed[0],0)}))
   const retry=[...view.querySelectorAll('img.failed:not(.denied)')]
   if(retry.length)details.append(action('Reintentar páginas visibles · '+retry.length,()=>{modal.close();retry.forEach(img=>img.click())}))
   const diagnostic=['WitchManga 2.2.10',active.source,active.url?new URL(active.url).hostname:'local',active.chapter?.label,
    ...failed.map(page=>{const e=book.failedInfo?.get(page);return 'Página '+page+' · '+[e?.requestHost,e?.status||e?.code||'ERROR',e?.message||'Imagen no disponible'].filter(Boolean).join(' · ')})].filter(Boolean).join('\n')
   details.append(action('Copiar diagnóstico de páginas',async()=>{
    try{await navigator.clipboard.writeText(diagnostic);toast('Diagnóstico copiado.')}
    catch{const field=el('textarea');field.value=diagnostic;field.readOnly=true;details.append(field);field.select();toast('Copiá el diagnóstico seleccionado.')}
   }))
  }
  details.append(action('Descargas y almacenamiento',()=>downloads.manager(settings)))
 }
 if(!active)group('Apariencia')
 if(desktop&&active&&book.panels&&mode()!=='strip'){
  const layout=select({'':'Según los ajustes generales',auto:'Libro abierto',single:'Una página'},active.layout||'',value=>{
   active.layout=value;clearPages();show(active.page,active.offset)
  })
  layout.setAttribute('aria-label','Páginas para esta obra')
  details.append(el('h3','Páginas para esta obra'),layout)
 }else if(desktop&&!book?.panels)choices('Páginas en pantalla','layout',[['auto','Libro abierto'],['single','Una página']])
 choices('Tema','mode',[['day','Claro'],['warm','Sepia'],['night','Nocturno']])
 if(active&&book.doc)choices('Colores del PDF','original',[[false,'Según el tema'],[true,'Originales']])
 if(active&&!book.doc&&!book.panels){
  choices('Tipografía del EPUB','font',[['serif','Lora'],['sans','Sistema']])
  choices('Interlineado del EPUB','leading',[[1.45,'Compacto'],[1.8,'Normal'],[2.15,'Amplio']])
 }
 details.append(action('Listo',()=>modal.close(),'primary'))
}
function updateBookmark(){
 const marked=active.notes.some(n=>n.mark&&n.page===active.page&&sameChapter(n))
 $('bookmark').setAttribute('aria-pressed',String(marked))
 $('bookmark').title=marked?'Quitar marcador':'Marcar página';$('bookmark').setAttribute('aria-label',$('bookmark').title)
}
$('bookmark').onclick=()=>{
 if(rendering)return
 const b=active,old=b.notes
 const marked=old.some(n=>n.mark&&n.page===b.page&&sameChapter(n))
 b.notes=marked?old.filter(n=>!n.mark||n.page!==b.page||!sameChapter(n)):[{chapter:b.chapter,mark:true,text:'Página '+b.page,page:b.page,offset:b.offset},...old]
 if(save(b))toast(marked?'Marcador quitado':'Página marcada en el cuaderno')
 else b.notes=old
 updateBookmark()
}
function toggleFocus(){
 const hide=$('reader').classList.toggle('focus')
 for(const bar of $('reader').querySelectorAll('header,nav'))bar.inert=hide
 view.focus({preventScroll:true})
}

function advance(){
 stripAnchor=null
 if(view.scrollHeight-view.clientHeight-view.scrollTop>3)view.scrollBy(0,view.clientHeight*.88)
 else turn(1)
}
let gesture,ignoreClick=0
function stopDrag(){
 if(gesture?.dir)motion.rollback()
 gesture=null
}
view.addEventListener('touchstart',e=>{
 stopDrag()
 ignoreClick=0
 if(mode()==='strip')return
 const t=e.touches[0]
 if(e.touches.length!==1||!getSelection().isCollapsed||modal.open||rendering||!active)return
 gesture={x:t.clientX,y:t.clientY,at:performance.now(),left:view.scrollLeft,max:view.scrollWidth-view.clientWidth,width:view.clientWidth}
},{passive:true})
view.addEventListener('touchcancel',stopDrag)
view.addEventListener('touchmove',e=>{
 const g=gesture
 if(!g)return
 if(e.touches.length!==1||!getSelection().isCollapsed||rendering||modal.open)return stopDrag()
 const t=e.touches[0],dx=t.clientX-g.x,dy=t.clientY-g.y
 if(!g.dir){
  if(Math.max(Math.abs(dx),Math.abs(dy))<9)return
  if(Math.abs(dx)<Math.abs(dy)*1.4||(dx<0?g.left<g.max-2:g.left>2))return stopDrag()
  const dir=dx<0?1:-1
  if(targetPage(dir*flow())<1||targetPage(dir*flow())>active.count){if(!active.source)return stopDrag();return}
  g.dir=dir
  prepare(targetPage(dir*flow())).then(content=>{
   if(gesture===g){g.content=content;motion.drag(dir,content,g.fraction)}
  }).catch(()=>{if(gesture===g)stopDrag()})
 }
 if(e.cancelable)e.preventDefault()
 g.fraction=Math.max(0,-dx*g.dir/g.width)
 if(g.content)motion.drag(g.dir,g.content,g.fraction)
},{passive:false})
view.addEventListener('touchend',e=>{
 const g=gesture
 if(!g||!getSelection().isCollapsed||e.touches.length||modal.open||rendering)return stopDrag()
 const t=e.changedTouches[0],dx=t.clientX-g.x,dy=t.clientY-g.y
 const dir=g.dir||(dx<0?1:-1),distance=-dx*dir
 if(!g.dir&&(Math.abs(dx)<Math.abs(dy)*1.5||(dir===1?g.left<g.max-2:g.left>2)))return stopDrag()
 if(!g.dir&&Math.abs(dx)<12)return stopDrag()
 if(e.cancelable)e.preventDefault()
 ignoreClick=performance.now()+350
 const speed=distance/Math.max(1,performance.now()-g.at)
 if(distance>=Math.min(94,g.width*.22)||(distance>32&&speed>.4)){
  gesture=null;turn(dir*flow(),speed)
 }else stopDrag()
},{passive:false})
view.addEventListener('click',e=>{
 if(performance.now()<ignoreClick||!active||!getSelection().isCollapsed||e.target.closest('a')||!$('cite').hidden)return
 toggleFocus()
})
const norm=text=>text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
function locate(query){
 const walker=document.createTreeWalker(view.querySelector('[data-page="'+active.page+'"]')||view,NodeFilter.SHOW_TEXT)
 let text='',nodes=[],node
 while(node=walker.nextNode()){nodes.push([node,text.length]);text+=node.data}
 const i=norm(text).indexOf(query)
 if(i<0)return
 const start=nodes.find(([n,k])=>k+n.length>i),end=nodes.find(([n,k])=>k+n.length>=i+query.length)
 if(!start||!end)return
 const range=new Range();range.setStart(start[0],i-start[1]);range.setEnd(end[0],i+query.length-end[1])
 if(CSS.highlights)CSS.highlights.set('found',new Highlight(range))
 const rect=range.getBoundingClientRect()
 view.scrollBy(rect.left-view.clientWidth/2,rect.top-view.getBoundingClientRect().top-view.clientHeight/3)
}
function findText(){
 if(book.panels)return notebook()
 const input=el('input'),status=el('small'),results=el('div')
 input.type='search';input.placeholder='Palabra o frase';input.maxLength=150
 const form=el('form'),submit=action('Buscar',null,'primary')
 form.append(input,submit)
 dialog(el('h2','Buscar en el libro'),form,status,results)
 input.focus()
 let run=0
 form.onsubmit=async event=>{
  event.preventDefault()
  const q=norm(input.value.trim()),token=++run
  results.replaceChildren();status.textContent=''
  if(!q)return
  let hits=0
  try{
   for(let p=1;p<=active.count;p++){
    if(token!==run||!input.isConnected||!modal.open)return
    if(p%12===1){status.textContent='Buscando · '+p+' de '+active.count;await new Promise(done=>setTimeout(done,1))}
    if(token!==run||!input.isConnected||!modal.open)return
    let text
    if(book.doc){
     const data=await (await book.doc.getPage(p)).getTextContent()
     text=data.items.map(i=>i.str).join(' ')
    }else text=book.pages[p-1].part.textContent
    const index=norm(text).indexOf(q)
    if(index<0)continue
    const result=action(text.slice(Math.max(0,index-42),index+q.length+75),async()=>{
     run++;modal.close();await show(p);if(active)locate(q)
    },'result')
    result.prepend(el('b','Página '+p));results.append(result)
    hits++
   }
   if(token===run)status.textContent=hits?hits+' pág. con coincidencias':'Sin resultados en el texto disponible'
  }catch{if(token===run)status.textContent='Búsqueda interrumpida.'}
 }
}
$('find').onclick=findText
for(const button of document.querySelectorAll('button[title]'))button.setAttribute('aria-label',button.title)

const feed=discoveryFeed({el,action,select,cover,prefs,books,open:openPick,dialog})
init().then(()=>{device.ready();if(prefs.updates)refresh(false)})

const editions={es:'Español',en:'Inglés',both:'Ambos'}
const ln=l=>l==='und'?'Idioma sin confirmar':l==='en'?'EN':l==='es-la'?'ES-LA':'ES'
const sessionChapters=new Map()
let refreshing=false,stripObserver,stripUrls=[],stripTick,stripAnchor=null
function languageField(fn){
 const field=select(editions,prefs.lang,l=>{
  domains.value='';prefs.lang=l;clearNet();localStorage.setItem('wr-options',JSON.stringify(prefs));fn()
 })
 field.setAttribute('aria-label','Idioma de los capítulos')
 return field
}
const sites=JSON.parse(localStorage.getItem('wm-sites')||'[]').filter(s=>{try{return !retiredHost(new URL(s.url).hostname)}catch{return false}})
let netTimer,netController,netID=0
const query=$('query'),domains=$('domains'),net=$('netResults'),statusNet=$('netStatus')
$('scope').textContent='Toda la web · '+editions[prefs.lang]
function clearNet(){query.value='';scheduleSearch()}
let discovered=new Set(),lastKey='',known=[]
$('chooseSite').onclick=()=>{
 if($('searchFilters').hidden)$('filters').click()
 $('moreSources').open=true
}
browse({el,action,select,dialog,modal,prefs,books,chapterList,suggestions:()=>feed.recommendations(),kind:()=>$('filter').value,updateLinks})
let otherEditions=new Map()
function siteButtons(){
 const preferred=$('preferredSites'),other=$('otherSites'),more=$('moreSources')
 const focused=document.activeElement?.dataset?.siteHost
 preferred.replaceChildren();other.replaceChildren()
 let selected=[]
 try{selected=domainsOf(domains.value)}catch{}
 const hosts=new Set([...selected,...discovered,...sites.map(s=>new URL(s.url).hostname.replace(/^www\./,'')),...[...books.values()].filter(b=>b.url&&(!b.adult||prefs.adult)&&b.state!=='drop').map(b=>new URL(b.url).hostname.replace(/^www\./,''))])
 if(selected.length){
  const all=action('Toda la web',()=>{domains.value='';scheduleSearch();siteButtons()},'resetScope')
  preferred.append(all)
 }
 const label=el('small','Fuentes preferidas','sourceLabel');preferred.append(label)
 for(const s of directSites)hosts.add(s.domain)
 for(const host of [...hosts].sort((a,b)=>sourcePriority(b)-sourcePriority(a)||health(b).score-health(a).score)){
  if(!autoSource(host))continue
  const site=siteFor(host)
  if(!enabled(site,prefs)||adultHost(host)&&!prefs.adult)continue
  const name=site?.domain===host?site.name+(site.adult?' +18':''):host
  const box=preferredHost(host)?preferred:other
  const btn=action(name,()=>{
   domains.value=selected.length===1&&selected[0]===host?'':host
   scheduleSearch();siteButtons()
  })
  btn.dataset.siteHost=host
  btn.setAttribute('aria-pressed',selected.includes(host));btn.title=host+' · '+health(host).label
  if(site?.domain!==host){box.append(btn);continue}
  const pair=el('div','','sitePair')
  const open=action('↗',()=>visit(catalogURL(site,prefs.lang,query.value.trim())).catch(e=>toast(e.message)))
  open.title='Abrir '+name+' en el navegador'
  open.setAttribute('aria-label',open.title)
  pair.append(btn,open);box.append(pair)
 }
 label.hidden=!preferred.querySelector('.sitePair')
 more.hidden=!other.children.length
 more.querySelector('summary').textContent='Otras fuentes ('+other.children.length+')'
 if(selected.some(h=>!preferredHost(h)))more.open=true
 if(focused){
  const next=[...$('siteOptions').querySelectorAll('[data-site-host]')].find(b=>b.dataset.siteHost===focused)
  if(next&&next.offsetParent)next.focus({preventScroll:true})
 }
}
$('filters').onclick=()=>{
 const panel=$('searchFilters');panel.hidden=!panel.hidden
 $('filters').setAttribute('aria-expanded',String(!panel.hidden))
 if(!panel.hidden){$('moreSources').open=false;$('filterTools').open=false}
 $('homeLang').value=prefs.lang;siteButtons()
}
$('resetSites').onclick=()=>{domains.value=$('filter').value='';scheduleSearch();siteButtons()}
$('homeLang').value=prefs.lang
$('homeLang').onchange=()=>{domains.value='';prefs.lang=$('homeLang').value;localStorage.setItem('wr-options',JSON.stringify(prefs));scheduleSearch()}
$('closeNet').onclick=clearNet
query.oninput=domains.oninput=$('filter').onchange=()=>scheduleSearch()
query.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();scheduleSearch(true);query.blur()}}
function scheduleSearch(now=false){
 otherEditions.clear()
 const id=++netID,raw=query.value.trim(),lang=prefs.lang
 const {term,kind}=splitQuery(raw,$('filter').value)
 const scopeKey=JSON.stringify([raw,lang,kind,prefs.adult,isOffline()])
 if(scopeKey!==lastKey){
  discovered=new Set();known=[];lastKey=scopeKey
 }
 clearTimeout(netTimer);netController?.abort()
 list();net.replaceChildren();$('netActions').replaceChildren()
 $('online').hidden=!term
 $('homeLang').value=lang
 $('scope').textContent=[domains.value.trim()||'Toda la web',kind,editions[lang]].filter(Boolean).join(' · ')
 let hosts
 try{hosts=domainsOf(domains.value)}catch(e){statusNet.textContent=e.message;return}
 if(!$('searchFilters').hidden)siteButtons()
 $('chooseSite').textContent=hosts.length?'Cambiar sitio':'Buscar en un sitio'
 if(hosts.some(pausedHost)){statusNet.textContent='Esta fuente está suspendida por fallos de lectura. Elegí otra fuente.';return}
 if(hosts.some(retiredHost)){statusNet.textContent='Esta fuente fue retirada. Elegí Toda la web o una fuente activa.';return}
 if(hosts.some(h=>!enabled(siteFor(h),prefs)||adultHost(h)&&!prefs.adult)){statusNet.textContent='El sitio no está disponible con estos filtros.';return}
 if(!term)return
 if(term.length<2&&!now){statusNet.textContent='Escribí otra letra o presioná Enter.';return}
 const direct=/^https?:/i.test(term)
 statusNet.textContent=direct?'Enlace de la obra':isOffline()?'Buscando en el dispositivo…':'Buscando en Internet…'
 const controller=netController=new AbortController()
 const rendered=new Map(),groupNodes=new Map()
 let inspecting=false
 // Keep already rendered controls attached while other sources respond. Moving a
 // pressed button out of the tree between pointerdown and pointerup loses the click.
 function reconcile(parent,children){
  const wanted=new Set(children)
  for(const node of [...parent.children])if(!wanted.has(node))node.remove()
  children.forEach((node,index)=>{if(parent.children[index]!==node)parent.insertBefore(node,parent.children[index]||null)})
 }
 function render(hit){
  if(id!==netID)return
  if(rendered.has(hit)){const existing=rendered.get(hit);existing.querySelector('.availability').textContent=[hit.edition==='und'?'Idioma por confirmar':'',(evidenceLabel(hit.evidence)||'Lectura sin comprobar')].filter(Boolean).join(' · ');return existing}
  const url=hit.url,host=new URL(url).hostname,button=action('',async()=>{
   button.disabled=true;inspecting=true
   const loading=el('p','Consultando la obra…')
   dialog(el('h2',bestTitle(url,'',hit.title)),el('small',host),loading)
   modal.classList.add('series','loadingSeries')
   try{
    const [b,rows]=await resolveHit(hit,lang,prefs.adult,kind)
    if(kind)b.kind=kind
    if(!kind&&b.source==='Web'&&b.kind==='Manga'&&!direct&&/manhwa|manhua|manga|comic|cómic|webtoon/i.test(hit.title))b.kind=guessKind(hit.title)
    if(!direct)b.searchTerm=term
    if(id===netID&&loading.isConnected&&modal.open&&!active)await chapterList(b,rows)
    if(id===netID)statusNet.textContent=net.children.length+(net.children.length===1?' resultado':' resultados')
   }catch(e){if(id===netID)loading.textContent=e.message}
   finally{button.disabled=false}
  },'netHit')
  const icon=el('span',host.replace(/^www\./,'')[0].toUpperCase(),'monogram'),caption=el('div')
  const measured=health(host)
  caption.append(el('b',bestTitle(url,'',hit.title)),el('small',[host,hit.adult?'+18':'',publication(hit),siteFor(host)?.external?'Sin lectura interna':measured.at?measured.label:''].filter(Boolean).join(' · ')),el('small',[hit.edition==='und'?'Idioma por confirmar':'',(evidenceLabel(hit.evidence)||'Lectura sin comprobar')].filter(Boolean).join(' · '),'availability'))
  button.dataset.host=host;button.append(hit.poster?cover(hit):icon,caption,el('span','›'));rendered.set(hit,button);return button
 }
 if(direct){
  const url=publicLink(term)
  if(url&&retiredHost(new URL(url).hostname)){statusNet.textContent='Fuente retirada. Buscá la obra por título.';return}
  if(url&&!enabled(siteFor(new URL(url).hostname),prefs)){statusNet.textContent='El sitio no está disponible con estos filtros.';return}
  if(url){const saved=isOffline()&&[...books.values()].find(b=>b.url===url&&(!b.adult||prefs.adult));net.append(render(saved||{url,title:humanTitle(url)||'Abrir enlace',titleProvisional:true}))}
  else statusNet.textContent='Pegá un enlace HTTPS público.'
  return
 }
 const savedMatches=rankCatalog([...books.values()].filter(b=>b.url&&b.source&&!retiredHost(new URL(b.url).hostname)&&(!b.adult||prefs.adult)&&enabled(siteFor(new URL(b.url).hostname),prefs)&&(!b.edition||acceptLanguage(lang,b.edition))),term,kind)
 const found=[...known,...savedMatches].filter(row=>matchDomain(new URL(row.url).hostname,hosts))
 function display(){
  const rows=ranked(found)
  known=ranked([...rows,...known])
  for(const row of rows)discovered.add(new URL(row.url).hostname.replace(/^www\./,''))
  const groups=grouped(rows).sort((a,b)=>Number(!!b[0].evidence?.readable)-Number(!!a[0].evidence?.readable))
  const expanded=new Set([...net.querySelectorAll('.toggleSources[aria-expanded=true]')].map(btn=>btn.dataset.work))
  otherEditions.clear()
  const visibleGroups=new Set()
  reconcile(net,groups.map(group=>{
   const [main,...rest]=group
   const key=(main.adult?'adult:':'safe:')+(titleKey(main.title)||main.url)
   visibleGroups.add(key)
   let block=groupNodes.get(key)
   if(!block){block=el('div','','resultGroup');groupNodes.set(key,block)}
   const children=[render(main)]
   if(rest.length){
    const options=block.querySelector('.editions')||el('div','','editions')
    options.hidden=hosts.length<2&&!expanded.has(main.title)
    reconcile(options,rest.map(render))
    const toggle=block.querySelector('.toggleSources')||action('',()=>{},'toggleSources')
    toggle.onclick=()=>{options.hidden=!options.hidden;label()}
    function label(){
     toggle.textContent=options.hidden?'Ver '+rest.length+(rest.length===1?' alternativa':' alternativas'):'Ocultar alternativas'
     toggle.setAttribute('aria-expanded',String(!options.hidden))
    }
    label();toggle.dataset.work=main.title
    children.push(toggle,options)
    for(const row of group)otherEditions.set(row.url,group.filter(x=>x!==row).map(x=>({url:x.url,open:()=>render(x)?.click()})))
   }
   reconcile(block,children)
   return block
  }))
  for(const key of groupNodes.keys())if(!visibleGroups.has(key))groupNodes.delete(key)
  if(!$('searchFilters').hidden)siteButtons()
  if(groups.length)statusNet.textContent=groups.length+(isOffline()?' · en el dispositivo':' · buscando más…')
 }
 let queuedDisplay=false
 function queueDisplay(){
  if(queuedDisplay)return
  queuedDisplay=true
  queueMicrotask(()=>{queuedDisplay=false;if(id===netID)display()})
 }
 if(isOffline()){
  ;(async()=>{
   const local=await localBooks(lang,prefs.adult)
   if(id!==netID)return
   const saved=[...books.values()].filter(b=>b.url&&b.source&&(!b.adult||prefs.adult)&&!retiredHost(new URL(b.url).hostname)&&enabled(siteFor(new URL(b.url).hostname),prefs)).map(b=>({...b,cachedOnly:true,evidence:{stale:true}}))
   const matches=rankCatalog([...local,...saved],term,kind).filter(b=>matchDomain(new URL(b.url).hostname,hosts))
   found.splice(0,found.length,...matches);display()
   statusNet.textContent=net.children.length?net.children.length+' coincidencias · datos del dispositivo':'No hay coincidencias guardadas en el dispositivo.'
  })().catch(()=>{if(id===netID)statusNet.textContent='No se pudo consultar la caché local.'})
  return
 }
 if(found.length)display()
 netTimer=setTimeout(async()=>{
  const saver=prefs.saver||navigator.connection?.saveData
  const ctx={term,domains:hosts,lang,kind,adult:prefs.adult,signal:controller.signal,saver}
  const tasks=[...catalogTasks(ctx,{preferredOnly:true}),...preferredSearchTasks(ctx),webSearch(ctx,'bing'),...catalogTasks(ctx,{excludePreferred:true})]
  if(!saver)tasks.push(webSearch(ctx,'duck'))
  if(lang!=='en'&&matchDomain('www.moarmanga.com',hosts))tasks.push(spanishSeries(ctx))
  if(matchDomain('www.webtoons.com',hosts)&&(!kind||kind==='Manhwa'||kind==='Cómic')){
   for(const language of lang==='both'?['es','en']:[lang])tasks.push(webtoonSearch(ctx,language))
  }
  for(const site of sites){
   if(autoSource(new URL(site.url).hostname)&&enabled(siteFor(new URL(site.url).hostname),prefs)&&hosts.length&&site.url.includes('{q}')&&matchDomain(new URL(site.url).hostname,hosts))tasks.push(siteSearch(ctx,site.url))
  }
  if(matchDomain('www.peppercarrot.com',hosts))tasks.push(Promise.resolve(rankCatalog([pepper],term,kind)))
  const verified=languageGate(ctx)
  const completed=await Promise.allSettled(tasks.map(async task=>{
   const rows=await task
   if(id!==netID||!rows.length)return
   await Promise.all(ranked(rows).map(async hit=>{
    if(await verified(hit)&&id===netID){found.push(hit);queueDisplay()}
   }))
  }))
  if(id!==netID)return
  // A bounded metadata-only comparison helps rank editions. No image-list
  // requests, no hiding results, no waiting for the comparison before tapping.
  const compareRows=grouped(ranked(found)).filter(g=>g.length>1).flatMap(g=>g.slice(0,3)).filter(hit=>!siteFor(new URL(hit.url).hostname)?.external).slice(0,saver?4:8)
  let cursor=0
  async function compare(){
   while(cursor<compareRows.length&&id===netID&&!inspecting){
    const hit=compareRows[cursor++]
    try{
     const [b,provided]=await resolveSource(hit,lang,prefs.adult,kind,{priority:'background',signal:controller.signal})
     if(inspecting||id!==netID)return
     const rows=provided??await episodes(b,lang,prefs.adult,0,'desc',{priority:'background',signal:controller.signal})
     hit.evidence=chapterEvidence(rows,lang)
    }catch(e){if(!controller.signal.aborted)hit.evidence={blocked:[401,403,429].includes(e.status),unavailable:true}}
    finally{if(id===netID&&!inspecting)queueDisplay()}
   }
  }
  const comparison=Promise.allSettled(Array.from({length:Math.min(2,compareRows.length)},compare))
  if(id!==netID)return
  display()
  const n=net.children.length
  statusNet.textContent=n?n+(n===1?' resultado':' resultados')+(completed.some(x=>x.status==='rejected')?' · algunas consultas no respondieron':''):completed.some(x=>x.status==='rejected')?'Sin coincidencias verificables. Algunas fuentes no respondieron.':'No se verificó ninguna edición disponible. Probá el título original o más fuentes.'
  $('netActions').append(action('Buscar en el navegador',()=>visit(externalSearch([term,kind,hosts.length?'('+hosts.map(d=>'site:'+d).join(' OR ')+')':''].join(' '),lang,prefs.adult))))
  if(!$('searchFilters').hidden)siteButtons()
  await comparison
  if(id===netID&&!inspecting){display();statusNet.textContent=net.children.length+' resultados'}
 },now?0:550)
}

const latestKey=(b,lang)=>b.ref+'|'+lang
function noteLatest(b,rows,lang,seen=false){
 if(!rows.length||rows.stale)return
 b.latest||={}
 if(b.latest[lang]&&b.latest[lang]!==rows[0].id&&!seen){
  const old=b.latestNum?.[lang],current=rows[0].number??rows[0].num
  if(old==null||current==null||current>old){
   b.fresh=true;notifyChapter(b,rows[0])
   b.bulletins=[{time:Date.now(),label:rows[0].label,lang:rows[0].lang},...(Array.isArray(b.bulletins)?b.bulletins:[])].slice(0,24)
  }
 }
 b.latestNum||={};b.latestNum[lang]=rows[0].number??rows[0].num
 if(seen)b.fresh=false
 b.latest[lang]=rows[0].id
}
function alternative(b){
 return action('Buscar otra fuente',()=>{
  modal.close()
  if(active){$('reader').classList.remove('focus');back()}
  domains.value='';$('filter').value=''
  query.value=b.searchTerm||b.title.split(/\s+[|–—-]\s+/)[0].replace(/^(?:read|leer)\s+/i,'').replace(/\s+(?:ES |EN )?(?:manga )?online.*$/i,'')
  scheduleSearch(true);window.scrollTo(0,0)
 })
}
async function chapterList(entry,provided,auto=false){
 if(entry.adult&&!prefs.adult)return
 const id=entry.id||await digest(entry.source+':'+entry.ref)
 const b=books.get(id)||{...entry,id,notes:[],type:'Serie',zoom:1,page:1,count:1,offset:0,time:Date.now(),state:'wish'}
 if(entry.searchTerm)b.searchTerm=entry.searchTerm
 if(entry.description)b.description=entry.description
 if(entry.poster)b.poster=entry.poster
 if(entry.title&&!entry.titleProvisional)b.title=bestTitle(entry.url,entry.title,b.title)
 else b.title=bestTitle(b.url,b.title,entry.title)
 if(entry.edition&&entry.edition!=='und')b.edition=entry.edition
 if(entry.issue)b.issue=entry.issue
 if(entry.externalOnly)b.externalOnly=true
 const status=el('small'),items=el('div','','episodeList'),search=el('input'),head=el('div','','seriesHead')
 items.tabIndex=0;items.setAttribute('aria-label','Lista de capítulos')
 search.placeholder='Filtrar capítulos';search.type='search'
 search.oninput=()=>{for(const row of items.querySelectorAll('.episode'))row.hidden=!norm(row.textContent).includes(norm(search.value))}
 const caption=el('div'),synopsis=el('p','','synopsis'),language=el('small'),title=el('h2')
 const lang=prefs.lang
 function metadata(rows=[]){
  title.textContent=bestTitle(b.url,b.title,entry.title)
  synopsis.textContent=b.description||'';synopsis.hidden=!b.description
  const labels=[...new Set(rows.map(c=>c.lang==='es-la'?'Español latino':editions[c.lang]).filter(Boolean))]
  language.textContent=labels.join(' · ')||editions[b.edition]||(siteFor(new URL(b.url).hostname)?.lang==='es'?'Fuente en español · edición por confirmar':siteFor(new URL(b.url).hostname)?.lang==='en'?'Fuente en inglés · edición por confirmar':'Edición sin confirmar')
  if(!head.firstChild||head.dataset.poster!==(b.poster||'')){
   head.replaceChildren(cover(b),caption)
   head.dataset.poster=b.poster||''
  }
 }
 caption.append(el('label',b.kind.toUpperCase()),title,el('span',new URL(b.url).hostname,'sourceHost'),language)
 metadata()
 const row=el('div','','choice')
 const saveTitle=()=>{
  if(save(b)){
   const fresh=!books.has(id)
   books.set(id,b);list()
   if(fresh&&b.poster&&!browserImages.failure(imageRoute(b.poster)))cacheCover(b)
   return true
  }
 }
 const addButton=action(books.has(id)?states[statusOf(b)]:'＋ Pendiente',()=>{
  if(books.has(id)){if(active){modal.close();return}return info(b)}
  if(saveTitle())addButton.textContent='Pendiente'
 },'primary')
 row.append(addButton)
 const startReading=action('Leer',()=>{},'primary')
 startReading.hidden=true
 if(b.chapter&&!active)row.prepend(action('Continuar',()=>openBook(b)))
 else if(!active)row.prepend(startReading)
 const profile=el('div','','profile')
 const more=action('Leer más',()=>{synopsis.classList.toggle('expanded');more.textContent=synopsis.classList.contains('expanded')?'Ver menos':'Leer más'},'moreText')
 more.hidden=(b.description||'').length<=140
 const sourceActions=el('div','','seriesActions')
 sourceActions.append(alternative(b))
 profile.append(head,synopsis,more,row,sourceActions)
 if(publication(b))caption.append(el('small',publication(b)))
 const alternatives=otherEditions.get(entry.url)
 if(!active&&alternatives?.length){
  const choices=el('details','','otherSources');choices.open=!!b.issue
  choices.append(el('summary','Otras ediciones · '+alternatives.length))
  for(const choice of alternatives){
   const host=new URL(choice.url).hostname
   choices.append(action(host+' · '+health(host).label,choice.open))
  }
  head.after(choices)
 }
 if(!b.adult)sourceActions.append(action('Anime o novela ↗',()=>visit(externalSearch(b.title+' anime novela',prefs.lang,false,'https://anilist.co/'))))
 const chapterPane=el('div','','chapterPane'),controls=el('div','','chapterControls')
 const order=select({desc:'Desde el último',asc:'Desde el primero'},localStorage.wmOrder||'desc',value=>{
  localStorage.wmOrder=value
  if(lastRows)draw(lastRows)
 })
 order.setAttribute('aria-label','Orden de capítulos')
 controls.append(languageField(()=>chapterList(b)),order)
 const batch=action('Descargar varios',()=>{
  const rows=sessionChapters.get(latestKey(b,lang))||[]
  downloads.batch(b,[...rows].filter(c=>!deniedRecently(b,c)).reverse(),saveTitle,()=>chapterList(b,rows))
 })
 batch.hidden=true
 const retry=action('Volver a consultar',()=>{
  provided=null;delete b.issue;populate(0,true)
 },'retrySource')
 retry.hidden=true
 chapterPane.append(el('h3','Capítulos'),controls,search,batch,status,retry,items)
 const moar=b.url.match(/^https:\/\/www\.moarmanga\.com\/es\/manga\/([a-z0-9-]+)\.html$/)
 if(moar&&lang!=='en'){
  const jump=action('Abrir por número',()=>{
   const n=search.value.trim().replace(',','.')
   if(!/^\d{1,5}(?:\.\d{1,3})?$/.test(n)){status.textContent='Escribí el número de capítulo en el filtro.';search.focus();return}
   const number=Number(n)
   if(!moar)return readChapter(b,{id:b.ref+'/capitulo/'+number,number,label:'Cap. '+number,lang:'es',credit:'Olympus'})
   const slug=moar[1]
   const id='https://www.moarmanga.com/es/'+slug+'/'+slug+'-capitulo-'+String(number).replace('.','-')+'.html'
   readChapter(b,{id,number,label:'Cap. '+number,lang:'es',credit:'www.moarmanga.com'})
  })
  search.placeholder='Filtrar o escribir un número, por ejemplo 1'
  search.onkeydown=e=>{if(e.key==='Enter')jump.click()}
  status.before(jump)
 }
 dialog(profile,chapterPane);modal.classList.add('series')
 modal.scrollTop=0
 let lastRows,sequence=0
 const cached=Object.values(b.offline||{}).filter(d=>acceptLanguage(lang,d.chapter.lang)).map(d=>d.chapter)
 const sourcePaused=pausedHost(new URL(b.url).hostname)
 function draw(rows,offset=0){
  if(!items.isConnected||!modal.open)return
  const code=latestKey(b,lang)
  lastRows=rows
  const ascending=order.value==='asc'
  const page=[...rows]
  const old=offset?sessionChapters.get(code)||[]:[]
  const merged=[...old,...page]
  const ids=new Set(merged.map(c=>c.id))
  const shown=[...merged.map(c=>b.offline?.[c.id]?.chapter||c),...cached.filter(c=>!ids.has(c.id))]
  const num=c=>c.number??c.num??Number(c.label.match(/\d+(?:\.\d+)?/)?.[0])
  if(shown.every(c=>Number.isFinite(num(c))))shown.sort((a,b)=>num(b)-num(a))
  if(!merged.length)shown.sort((a,b)=>num(b)-num(a))
  sessionChapters.set(code,[...shown])
  batch.hidden=isOffline()||!shown.some(c=>remoteChapter(b,c)&&!deniedRecently(b,c))
  if(ascending)shown.reverse()
  const first=[...shown].filter(c=>nativeChapter(b,c)&&(!isOffline()||b.offline?.[c.id])&&(!retiredHost(new URL(b.url).hostname)||b.offline?.[c.id])).sort((a,b)=>num(a)-num(b))[0]
  startReading.hidden=!first||!!b.chapter||!!active
  if(first){startReading.textContent='Leer · '+first.label;startReading.onclick=()=>readChapter(b,first)}
  metadata(shown);more.hidden=(b.description||'').length<=140
  items.replaceChildren()
  if(!offset)items.scrollTop=0
  for(const c of shown){
   const line=el('div','','episode')
   const denial=!b.offline?.[c.id]&&deniedRecently(b,c)
   const supported=nativeChapter(b,c)
   const open=action('',async()=>{
    if(isOffline()&&!b.offline?.[c.id]){status.textContent='Este capítulo no está descargado. Activá la conexión para leerlo.';return}
    if(!supported){status.textContent='Capítulo no disponible para lectura interna.';return}
    await readChapter(b,c)
   })
   open.append(el('b',(b.chapter?.id===c.id?'▶ ':b.history?.[c.id]?.done?'✓ ':'')+c.label),el('span',[ln(c.lang),c.credit,c.inferred?'Por confirmar':'',!supported?'Sin lectura interna':denial?'Último acceso rechazado':''].filter(Boolean).join(' · ')))
   line.append(open)
   if(!denial&&supported&&(!isOffline()||b.offline?.[c.id])){
    const dl=action(b.offline?.[c.id]?'✓':'↓',async()=>{
     if(b.offline?.[c.id])return open.click()
     dl.disabled=true
     try{
      if(!saveTitle())return
      addButton.textContent=states[statusOf(b)]
      await transfer(b,c,dl)
      dl.textContent='✓';dl.title='Leer sin conexión';status.textContent='Guardado en este dispositivo.'
     }catch(e){status.textContent=e.message;dl.textContent='↓'}
     finally{dl.disabled=false}
    },'download')
    dl.title=b.offline?.[c.id]?'Leer sin conexión':'Descargar capítulo';dl.setAttribute('aria-label',dl.title);line.append(dl)
   }
   items.append(line)
  }
  if(rows.more&&!isOffline())items.append(action('Cargar más capítulos',()=>populate(offset+100)))
  search.oninput()
 }
 async function populate(offset=0,force=false){
  if(sourcePaused&&!isOffline()){draw(cached);status.textContent='Fuente suspendida por fallos de lectura. Elegí otra edición; tus descargas se conservan.';retry.hidden=true;return}
  const current=++sequence
  status.textContent='Consultando capítulos…';retry.hidden=true
  try{
   const rows=provided??await episodes(b,lang,prefs.adult,offset,auto?'asc':order.value,{force})
   provided=null
   if(current!==sequence||!items.isConnected||!modal.open)return
   if(!offset){
    noteLatest(b,rows,lang,true)
    if(books.has(id))saveTitle()
   }
   if(auto){
    auto=false
    const playable=rows.filter(c=>nativeChapter(b,c)).sort((a,b)=>(a.number??a.num??Infinity)-(b.number??b.num??Infinity))
    if(playable.length&&!rows.stale&&!isOffline()){
     sessionChapters.set(latestKey(b,lang),[...playable].reverse())
     await readChapter(b,playable[0])
     if(!modal.open||!items.isConnected)return
    }
   }
   draw(rows,offset)
   retry.hidden=(!rows.stale&&!!rows.length)||b.externalOnly||isOffline();items.classList.toggle('empty',!items.children.length);search.hidden=!rows.length&&!cached.length&&!moar&&b.source!=='Olympus';
   status.textContent=rows.stale?'Datos guardados · '+(isOffline()?'sin conexión':'fuente no disponible')+' · '+items.querySelectorAll('.episode').length+' capítulos':rows.length?items.querySelectorAll('.episode').length+(moar?' capítulos recientes · ':' capítulos · ')+(rows.every(c=>!nativeChapter(b,c))?'Sin lectura interna':b.source+' · '+health(new URL(b.url).hostname).label):b.issue|| (b.externalOnly?'Esta fuente no ofrece capítulos compatibles con el lector interno.':b.source==='Web'?'Sin capítulos compatibles en este idioma. Podés guardar la ficha o elegir otra fuente.':'Sin capítulos en este idioma. Probá con Ambos.')
  }catch(e){
   if(current!==sequence)return
   if(!offset)draw(cached)
   status.textContent=cached.length?'Sin conexión · capítulos descargados':e.message;retry.hidden=isOffline()||retiredHost(new URL(b.url).hostname);items.classList.toggle('empty',!items.children.length);search.hidden=!cached.length
  }
 }
 if(cached.length)draw(cached)
 await populate()
}
async function downloadChapter(b,c,btn,job){
 const manual=!!btn||job?.manual
 const permitted=async()=>!isOffline()&&books.get(b.id)===b&&(!b.adult||prefs.adult)&&
  (job?job.valid():btn?btn.isConnected&&modal.open:active===b&&!document.hidden&&prefs.wifi&&!prefs.saver&&!navigator.connection?.saveData&&await wifi())
 if(!await permitted())throw Error('Descarga cancelada.')
 const urls=await images(b,c,prefs.adult),data={}
 if(!urls.length)throw Error('No hay páginas disponibles.')
 if(urls.uncertain)throw Error('Podés leer las páginas detectadas, pero todavía no se confirmó el capítulo completo para descargarlo.')
 let total=0,next=0,done=0
 const controller=new AbortController()
 async function worker(){
  while(next<urls.length&&!controller.signal.aborted){
   const i=next++
   if(!await permitted())throw Error('Descarga cancelada.')
   const url=imageRoute(urls[i]),failure=browserImages.failure(url)
   if(failure)throw failure
   const blob=await imagePool.load(url,{signal:controller.signal,noRetry:!manual})
   const bytes=new Uint8Array(await blob.arrayBuffer())
   if((total+=bytes.length)>128*1024*1024)throw Error('Este capítulo supera 128 MB.')
   if(!bytes.length||bytes.length>32*1024*1024)throw Error('La página está vacía o supera 32 MB.')
   if(typeof createImageBitmap==='function'){
    try{
     const sample=await createImageBitmap(blob,{resizeWidth:1,resizeHeight:1})
     sample.close()
    }catch{throw Error('La fuente envió una imagen dañada. Volvé a intentar la descarga.')}
   }
   data[i+'.jpg']=bytes
   const percent=Math.round(++done/urls.length*100)
   if(btn)btn.textContent=percent+'%'
   job?.progress(percent)
  }
 }
 try{await Promise.all(Array.from({length:Math.min(manual?3:1,urls.length)},worker))}
 finally{controller.abort()}
 const hash=await digest(b.id+'|'+c.id)
 if(!await permitted())throw Error('Descarga cancelada.')
 const zipped=zipSync(data,{level:0})
 try{await disk.write(hash,zipped)}catch{await disk.remove(hash);throw Error('No se pudo guardar el capítulo. Revisá el espacio libre.')}
 if(books.get(b.id)!==b){await disk.remove(hash);throw Error('Descarga cancelada.')}
 b.offline||={};b.offline[c.id]={hash,chapter:c,size:zipped.length,automatic:!manual}
 if(!save(b)){delete b.offline[c.id];await disk.remove(hash);throw Error('Sin espacio para guardar.')}
}
async function refresh(manual){
 if(isOffline()){if(manual)toast('Modo sin conexión · la biblioteca está disponible.');return}
 if(refreshing||!manual&&(!prefs.updates||document.hidden||active))return
 refreshing=true;$('refresh').classList.add('rotating')
 let fails=0,news=0
 try{
  for(const b of books.values()){
   if(!manual&&(active||document.hidden))break
   if(!b.source||!b.url||!autoSource(new URL(b.url).hostname)||statusOf(b)==='drop'||b.adult&&!prefs.adult)continue
   const lang=prefs.lang
   try{
    const rows=await episodes(b,lang,prefs.adult,0,'desc',{force:manual})
    if(!books.has(b.id)||!rows.length||rows.stale)continue
    noteLatest(b,rows,lang)
    if(b.fresh)news++
    save(b)
   }catch{fails++}
   await new Promise(r=>setTimeout(r,400))
  }
 }finally{
  refreshing=false;$('refresh').classList.remove('rotating');list()
  if(manual||news)toast(news+' series con novedades'+(fails?' · '+fails+' consultas pendientes':''))
 }
}
$('refresh').onclick=()=>refresh(true)
setInterval(()=>refresh(false),1800000)
async function cacheCover(b){
 if(isOffline()||covers.has(b.id)||!b.poster||b.url&&retiredHost(new URL(b.url).hostname))return
 try{
  if(await savedCover(b))return
  const blob=await posterRequest(b.poster)
  if(blob.size>4*1024*1024||!books.has(b.id))return
  await disk.write(b.id+'.jpg',new Uint8Array(await blob.arrayBuffer()))
  covers.set(b.id,URL.createObjectURL(blob))
 }catch{}
}
function sameChapter(note){return note.chapter?.id===active?.chapter?.id}
const mode=()=>!book?.panels?'ltr':active.mode||({Manga:'rtl',Manhwa:'strip',Manhua:'strip'}[active.kind]||'ltr')
const flow=()=>mode()==='rtl'?-1:1
function configureBook(){
 active.preload??=true
 $('reader').classList.toggle('reverse',flow()<0)
 $('reader').classList.toggle('stripMode',mode()==='strip')
 $('chapters').hidden=!active.source
 $('find').hidden=!!book.panels
 $('reader').classList.toggle('original',prefs.original||!!book.panels)
}
$('chapters').onclick=()=>chapterList(active)
function neighboring(dir){
 if(!active?.chapter)return
 const rows=active.source==='Olympus'?active.start:sessionChapters.get(latestKey(active,prefs.lang))||[]
 const linked=dir>0?active.chapter.next:active.chapter.prev
 if(linked?.lang===active.chapter.lang&&nativeChapter(active,linked))return linked
 const at=rows.findIndex(c=>c.id===active.chapter.id)
 if(at<0)return
 for(let i=at-dir;i>=0&&i<rows.length;i-=dir){
  const c=rows[i]
  if(c.lang!==active.chapter.lang||c.label===active.chapter.label)continue
  if(active.source==='Olympus'&&Math.abs(Number(c.id.split('/').pop())-Number(active.chapter.id.split('/').pop()))>1)return
  return c
 }
}
function hasAdjacent(dir){return !!neighboring(dir)&&nativeChapter(active,neighboring(dir))}
function adjacent(dir){
 const c=neighboring(dir)
 if(c&&nativeChapter(active,c))readChapter(active,c,undefined,true)
 else chapterList(active)
}
// One upcoming chapter, using the exact same guarded image element as reading.
const warmup=createChapterWarmup({loadPages:images,makeImage:src=>{
 const img=new Image();img.decoding='async';img.fetchPriority='low';img.panelSource=src;return img
},loadImage:(img,src,signal)=>browserImages.load(img,imageRoute(src),{signal,background:true,priority:true}),
 promote:img=>{img.fetchPriority='high';browserImages.promote(img,{foreground:true})},release:releasePanel})
let carry,edgeTouch,edgeLock=0,chapterTransition
const warmKey=(b,c)=>JSON.stringify([b.id,b.chapter?.id,c.id,prefs.lang,prefs.adult])
function nearEnd(){
 return view.scrollHeight-view.clientHeight-view.scrollTop<3*view.clientHeight
}
function prepareFollowing(){
 if(busy||modal.open||isOffline()||!active?.source||!book?.panels||document.hidden||prefs.saver||active.preload===false||prefs.wifi||navigator.connection?.saveData||book.uncertain||book.failedPages?.size)return
 if(mode()==='strip'&&!nearEnd()&&active.page<active.count-2||mode()!=='strip'&&active.page<active.count-2)return
 const c=neighboring(1)
 if(!c||!remoteChapter(active,c)||active.offline?.[c.id])return
 if(deniedRecently(active,c))return
 warmup.start(warmKey(active,c),active,c,prefs.adult)
}
function displayTransition(c,cancel){
 const panel=$('chapterTransition'),label=$('chapterTransitionLabel'),button=$('cancelChapterTransition')
 const transition={cancel}
 chapterTransition=transition
 label.textContent='Cargando '+c.label+'…';panel.hidden=true
 view.setAttribute('aria-busy','true')
 button.onclick=cancel
 const timer=setTimeout(()=>{if(chapterTransition===transition)panel.hidden=false},160)
 return ()=>{
  clearTimeout(timer)
  if(chapterTransition!==transition)return
  chapterTransition=null;panel.hidden=true;button.onclick=null;view.removeAttribute('aria-busy')
 }
}
function edgeReady(){
 if(!active?.chapter||busy||modal.open||book?.uncertain||book?.failedPages?.size||view.querySelector('.failed')||rendering||performance.now()<edgeLock||!book?.panels)return false
 if(mode()!=='strip'&&targetPage(1)<=active.count)return false
 if(view.scrollHeight-view.clientHeight-view.scrollTop>4)return false
 const last=view.querySelector('img[data-page="'+active.count+'"]')
 return !!last?.naturalWidth&&!!neighboring(1)&&nativeChapter(active,neighboring(1))
}
function follow(){
 if(!edgeReady())return
 edgeLock=performance.now()+650
 ignoreClick=performance.now()+450
 readChapter(active,neighboring(1),{page:1,offset:0},true)
}
view.addEventListener('wheel',e=>{
 if(!e.ctrlKey&&e.deltaY>0&&e.deltaY>Math.abs(e.deltaX))follow()
},{passive:true})
view.addEventListener('touchstart',e=>{
 edgeTouch=e.touches.length===1&&edgeReady()?e.touches[0]:null
},{passive:true})
view.addEventListener('touchmove',e=>{
 if(e.touches.length!==1)edgeTouch=null
},{passive:true})
view.addEventListener('touchcancel',()=>{edgeTouch=null})
view.addEventListener('touchend',e=>{
 const start=edgeTouch;edgeTouch=null
 if(!start||e.touches.length)return
 const end=e.changedTouches[0],dy=start.clientY-end.clientY
 if(dy>32&&dy>Math.abs(start.clientX-end.clientX)*1.4)follow()
},{passive:true})
view.addEventListener('keydown',e=>{
 if(!e.repeat&&['PageDown','ArrowDown',' '].includes(e.key)&&edgeReady()){
  e.preventDefault();e.stopPropagation();follow()
 }
})

// Remote reading uses the embedded browser's raster decoder directly. The
// binary transport is reserved for local files / explicit offline downloads.
async function assignPanel(img,src,{signal,force=false,priority=false}={}){
 img.panelSource=src
 await browserImages.load(img,imageRoute(src),{signal,force,priority})
 return img
}
async function firstPanel(src,signal,force=false){
 const img=new Image();img.decoding='async'
 return assignPanel(img,src,{signal,force,priority:true})
}
async function renewPanels(source){
 if(!source?.origin||source.local||isOffline())return false
 if(!source.renewing){
  const {b,c}=source.origin
  const task=images(b,c,prefs.adult,{force:true}).then(rows=>{
   // Never replace a page with another index if the provider changed the chapter.
   if(rows.length!==source.count)return false
   source.panels=rows;source.uncertain=!!rows.uncertain
   return true
  }).catch(()=>false)
  source.renewing=task
  task.finally(()=>{if(source.renewing===task)source.renewing=null})
 }
 return source.renewing
}
const recentDenials=new Map()
const chapterKey=(b,c)=>JSON.stringify([b.url,c.id])
function deniedRecently(b,c){
 const record=recentDenials.get(chapterKey(b,c))
 if(record?.until>Date.now())return record.error
 if(record)recentDenials.delete(chapterKey(b,c))
}
async function readChapter(b,c,location,continuous=false,force=false){
 if(busy||b.adult&&!prefs.adult)return
 if(!nativeChapter(b,c)){toast('Capítulo no disponible para lectura interna.');return}
 const continueGlide=continuous&&glide.running()
 if(continuous)glide.stop()
 const task=busy={},controller=new AbortController()
 if(!active){coverAbort.abort();coverAbort=new AbortController()}
 let warmed,finishTransition,committed=false
 const cancel=()=>{controller.abort();warmed?.dispose();finishTransition?.();if(busy===task)busy=false}
 if(continuous)finishTransition=displayTransition(c,cancel)
 else modal.addEventListener('close',cancel,{once:true})
 const resume=location||(b.chapter?.id===c.id?b:b.positions?.[c.id])||{page:1,offset:0}
 const page=resume.page,offset=resume.offset
 const status=el('p','Abriendo capítulo…')
 const previous=book
 if(!continuous)dialog(el('h2',c.label),status)
 try{
  const local=b.offline?.[c.id]
  if(!local&&!force&&previous&&active===b)warmed=warmup.claim(warmKey(b,c))
  else warmup.clear()
  const valid=()=>!controller.signal.aborted&&busy===task&&(continuous?previous===book&&active===b&&!modal.open:modal.open&&status.isConnected)
  let panels,initial,credit=c.credit,origin={b,c}
  if(!local&&deniedRecently(b,c))throw deniedRecently(b,c)
  const decode=async(items)=>{
   if(!items.length)throw Error('El capítulo no tiene páginas disponibles.')
   const index=Math.min(items.length,Math.max(1,Math.round(page)||1))-1
   if(typeof items[index]!=='string')return null
   try{
    if(warmed&&index===0){
     try{const ready=await warmed.take(items[index],controller.signal);if(ready)return ready}
     catch(e){if(![408,500,502,503,504].includes(e.status)||controller.signal.aborted)throw e;return await firstPanel(items[index],controller.signal,true)}
    }
    return await firstPanel(items[index],controller.signal,force)
   }catch(e){
    if([401,403,429].includes(e.status)||e.code==='IMAGE_UNCONFIRMED'||controller.signal.aborted||items.length===1)throw e
    // An individual missing page must not block an otherwise readable chapter.
    const neighbor=index+1<items.length?index+1:index-1
    try{return await firstPanel(items[neighbor],controller.signal,force)}catch{throw e}
   }
  }
  try{
   panels=local?archive(await disk.read(local.hash),b.title).panels:(!force&&warmed?.panels)||await images(b,c,prefs.adult,{force,signal:controller.signal})
   if(!valid())return
   try{initial=await decode(panels)}catch(e){
    if(local||!refreshable(e)||!valid())throw e
    const fresh=await images(b,c,prefs.adult,{force:true,signal:controller.signal})
    if(fresh.length!==panels.length||fresh.every((url,i)=>url===panels[i]))throw e
    panels=fresh;initial=await decode(panels)
   }
  }catch(error){
   if(!valid())return
   panelIssue(b.url,error)
   if(!prefs.fallback||local||[401,403,429].includes(error.status)||['RESTRICTED','SOURCE_RESTRICTED','PARTIAL_PAGES','IMAGE_UNCONFIRMED'].includes(error.code)||/contenido restringido|restringido por los ajustes|restringió el acceso|limitó las consultas/i.test(error.message)||isOffline())throw error
   status.textContent='Buscando el mismo capítulo en otra fuente…'
   const found=await recover({b,c,rows:sessionChapters.get(latestKey(b,prefs.lang))||[],candidates:[...books.values(),...known],allow:prefs.adult,valid,decode}).catch(()=>null)
   if(!found)throw error
   panels=found.panels;initial=found.initial;credit=found.credit;origin=found.origin||origin
  }
  if(!valid()){if(initial)releasePanel(initial);return}
  if(initial&&!local)pageDecoded(origin.b.url)
  log.tick()
  if(active)flushProgress(active)
  warmed?.dispose();warmed=null
  releaseCarry();carry=initial
  if(!books.has(b.id)){
   books.set(b.id,b)
  }
  if(b.chapter){
   const previousId=b.chapter.id
   if(prefs.prune&&previousId!==c.id&&b.offline?.[previousId]?.automatic&&b.history?.[previousId]?.done)downloads.erase(b,previousId)
   b.positions||={};b.positions[b.chapter.id]={page:b.page,offset:b.offset}
  }
  ++epoch;clearPages();active=b;book={panels,count:panels.length,origin,local:!!local,uncertain:!!panels.uncertain,failedPages:new Set(),failedInfo:new Map()}
  b.chapter=c;b.count=panels.length;b.time=Date.now();if(statusOf(b)!=='done'){b.state='current';b.finished=false}
  b.history||={}
  b.history[c.id]={chapter:{...c,next:undefined,prev:undefined},time:b.time,done:!!b.history[c.id]?.done}
  $('title').textContent=b.title+' · '+c.label+' · '+(credit===c.credit?(b.source==='Kotatsu'?'WitchEngine':b.source)+' · ':'')+credit+(book.uncertain?' · Páginas detectadas':'')
  $('home').hidden=true;$('reader').hidden=false;modal.removeEventListener('close',cancel);if(modal.open)modal.close();configureBook()
  await show(page,offset)
  // Chapter identity and initial position must be committed immediately.
  // Subsequent scroll writes are batched.
  flushProgress(b);committed=true
  finishTransition?.()
  if(book?.uncertain)toast('Páginas detectadas · numeración completa sin confirmar.')
  if(credit!==c.credit)toast('Fuente alternativa · '+credit)
  requestAnimationFrame(markRead)
  wifiNext()
  if(continuous){edgeLock=performance.now()+650;if(continueGlide&&mode()==='strip')glide.start()}
  if((!local||prefs.wifi)&&!sessionChapters.has(latestKey(b,prefs.lang))){
   const k=latestKey(b,prefs.lang)
   episodes(b,prefs.lang,prefs.adult).then(rows=>{sessionChapters.set(k,rows);if(active===b){syncPosition();wifiNext()}}).catch(()=>{})
  }
 }catch(e){
  if(controller.signal.aborted)return
  if([401,403,429].includes(e.status)||e.code==='SOURCE_RESTRICTED'){
   const k=chapterKey(b,c)
   if(!deniedRecently(b,c)){
    if(recentDenials.size>=80)recentDenials.delete(recentDenials.keys().next().value)
    recentDenials.set(k,{error:e,until:Date.now()+120000})
   }
  }
  if(continuous)glide.stop()
  if(continuous&&previous===book)toast('No se pudo cambiar de capítulo. '+(e.message||'Volvé a intentar.'))
  if(status.isConnected){
   const blocked=accessDenied(e)
   const limited=e.status===429
   const noAutomaticRetry=blocked||e.code==='PARTIAL_PAGES'
   status.textContent=blocked?(e.stage==='imagen'?'La fuente publicó el capítulo, pero el servidor de imágenes rechazó el acceso.':'La fuente rechazó el acceso al capítulo.'):(e.message||'No se pudo abrir el capítulo.')
   if(!noAutomaticRetry&&!limited){
    if(e.code!=='IMAGE_UNCONFIRMED')parsedRetry(c,prefs.adult)
    if(e.code==='IMAGE_UNCONFIRMED')details.append(el('small','Esperá al menos 30 segundos. No se repetirán solicitudes automáticamente.'))
    details.append(action('Reintentar',()=>readChapter(b,c,location,false,true)))
   }
   if(blocked)details.append(el('small','El lector interno no tiene permiso para recibir estas páginas. Tu avance guardado se conserva.'))
   details.append(alternative(b))
   details.append(action('Ver capítulos',()=>chapterList(b)))
   const safeCounts=e.details?Object.entries(e.details).filter(([,v])=>Number.isFinite(v)).map(([k,v])=>k+'='+v).join(', '):''
   const diagnostic=['WitchManga 2.2.10',new URL(b.url).hostname,b.source,c.label,e.stage||'lectura',e.requestHost?'servidor '+e.requestHost:null,e.code||e.status||'ERROR',safeCounts,e.message].filter(Boolean).join(' · ')
   details.append(el('small',diagnostic),action('Copiar diagnóstico',async()=>{
    try{await navigator.clipboard.writeText(diagnostic);toast('Diagnóstico copiado.')}
    catch{const field=el('textarea');field.value=diagnostic;field.readOnly=true;details.append(field);field.select();toast('Copiá el diagnóstico seleccionado.')}
   }))
  }
 }finally{modal.removeEventListener('close',cancel);cancel();if(committed&&active&&!modal.open)prepareFollowing()}
}
function panelImage(item,page,urls){
 const source=book,owner=active
 const img=carry&&typeof item==='string'&&carry.panelSource===item?carry:new Image()
 if(img===carry)carry=null
 mountedPanels.add(img)
 img.fetchPriority=page===owner.page?'high':'auto';img.decoding='async'
 img.dataset.page=page;img.className='panelImage';img.alt='Página '+page;img.draggable=false
 let denied=false,lastError=source.failedInfo?.get(page)
 const failed=error=>{
  if(book!==source||!mountedPanels.has(img))return
  lastError=error
  source.failedPages?.add(page);source.failedInfo?.set(page,error)
  denied=accessDenied(error)||error?.status===429
  img.alt='Página '+page+(denied?(accessDenied(error)?' · Acceso restringido':' · Límite de consultas'):' no disponible · Tocá para reintentar')
  img.title=error?.message||img.alt;img.classList.remove('loading');img.classList.add('failed')
  if(denied){img.removeAttribute('tabindex');img.removeAttribute('role');img.removeAttribute('aria-label');img.classList.add('denied')}
  else{img.tabIndex=0;img.setAttribute('role','button');img.setAttribute('aria-label',img.alt)}
  if(owner?.url)panelIssue(owner.url,error||'imagen')
 }
 const loaded=()=>{
  if(source.failedPages?.has(page)&&owner?.url)pageDecoded(owner.url)
  source.failedPages?.delete(page);source.failedInfo?.delete(page);lastError=null
  denied=false;img.classList.remove('loading','failed','denied');img.alt='Página '+page;img.removeAttribute('title')
  img.removeAttribute('tabindex');img.removeAttribute('role');img.removeAttribute('aria-label')
 }
 const load=async(force=false)=>{
  if(!mountedPanels.has(img)||denied)return
  img.pageController?.abort()
  const ctrl=img.pageController=new AbortController()
  img.classList.remove('failed');img.classList.add('loading');img.alt='Cargando página '+page+'…'
  try{
   if(typeof item!=='string'){
    if(img.pageBlob)URL.revokeObjectURL(img.pageBlob)
    img.pageBlob=URL.createObjectURL(new Blob([item]));img.src=img.pageBlob;await img.decode()
   }else{
    let src=source.panels[page-1]
    // Refresh metadata only for a removed URL, not a slow/failed image.
    if(force&&refreshable(lastError)){await renewPanels(source);src=source.panels[page-1]}
    if(ctrl.signal.aborted)return
    try{await assignPanel(img,src,{signal:ctrl.signal,priority:page===owner.page,force})}
    catch(e){
     if(!force&&refreshable(e)&&!ctrl.signal.aborted&&await renewPanels(source)&&source.panels[page-1]!==src){
      await assignPanel(img,source.panels[page-1],{signal:ctrl.signal,priority:true,force:true})
     }else throw e
    }
   }
   if(!ctrl.signal.aborted)loaded()
  }catch(e){if(!ctrl.signal.aborted)failed(e)}
 }
 img.onclick=e=>{if(img.classList.contains('failed')){e.stopPropagation();if(!denied)load(true)}}
 img.onkeydown=e=>{if(!denied&&img.classList.contains('failed')&&['Enter',' '].includes(e.key)){e.preventDefault();e.stopPropagation();load(true)}}
 if(img.naturalWidth)loaded();else load()
 return img
}
// Double-click the point of interest to magnify or restore the strip.
view.addEventListener('dblclick',e=>{
 if(mode()!=='strip'||busy||modal.open||e.target.closest('.failed'))return
 e.preventDefault()
 const ratio=(view.scrollLeft+e.clientX-view.getBoundingClientRect().left)/Math.max(1,view.scrollWidth)
 active.zoom=active.zoom>1?1:1.8
 showStrip(active.page,active.offset)
 view.scrollLeft=ratio*view.scrollWidth-view.clientWidth/2
})
function mountStripRow(src,column,target){
 stripRetention.reenter(target)
 const index=Number(target.dataset.index)
 if(target.firstElementChild){
  if(index+1===active.page)browserImages.promote(target.firstElementChild)
  return
 }
 const img=panelImage(src.panels[index],index+1,stripUrls)
 img.onload=()=>{
  if(book!==src||!target.isConnected||!img.naturalWidth)return
  const dimensions=img.panelSource+'|'+img.naturalWidth+'x'+img.naturalHeight
  if(target.panelLayout?.dimensions===dimensions){
   img.style.width=target.panelLayout.width;img.style.transform=target.panelLayout.transform
   stripRetention.update(target,img);return
  }
  const restore=stripAnchor?.source===src&&!glide.running()?stripAnchor:null
  const anchor=column.children[(restore?.page||active.page)-1],y=anchor.offsetTop
  fitPanel(target,img,active.trim)
  target.panelLayout={dimensions,width:img.style.width,transform:img.style.transform}
  if(restore)view.scrollTop=anchor.offsetTop+restore.offset*anchor.offsetHeight
  else{
   view.scrollTop+=anchor.offsetTop-y
   if(anchor===target&&active.offset)view.scrollTop=anchor.offsetTop+active.offset*anchor.offsetHeight
  }
  stripRetention.update(target,img)
 }
 target.append(img)
 if(img.complete&&img.naturalWidth)img.onload()
}
function showStrip(page,offset){
 const desired=Math.max(1,Math.min(active.count,Math.round(page)||1))
 let column=view.firstElementChild
 if(!stripObserver||column?.className!=='strip'||column.dataset.zoom!==String(active.zoom)||column.source!==book){
  clearPages()
  column=el('div','','strip')
  column.dataset.zoom=active.zoom;column.source=book
  column.style.width='min('+(900*active.zoom)+'px,'+active.zoom*100+'%)'
  const src=book
  stripObserver=new IntersectionObserver(entries=>{
   if(book!==src)return
   for(const {isIntersecting,target} of entries){
    if(!isIntersecting){
     const img=target.firstElementChild
     if(img)stripRetention.retain(target,img)
     continue
    }
    mountStripRow(src,column,target)
   }
  },{root:view,rootMargin:prefs.saver||active.preload===false||navigator.connection?.saveData?'0px':'45% 0px 110% 0px'})
  src.panels.forEach((item,i)=>{
   const node=el('div');node.dataset.index=i;column.append(node);stripObserver.observe(node)
  })
  view.replaceChildren(column)
 }
 view.classList.toggle('pan',view.scrollWidth>view.clientWidth+2)
 active.page=desired;active.started=true;active.offset=offset||0
 const target=column.children[desired-1]
 stripAnchor={source:book,page:desired,offset:active.offset}
 // The selected (already decoded when opening) image appears immediately
 // instead of waiting for IntersectionObserver's next callback.
 mountStripRow(book,column,target)
 view.scrollTop=target.offsetTop+active.offset*target.offsetHeight
 syncPosition()
}
// Direct gestures relinquish the programmatic restore anchor. Automatic
// scrolling also tracks normally; previous-page placeholders never steal it.
for(const event of ['pointerdown','touchstart','wheel','keydown'])view.addEventListener(event,()=>{stripAnchor=null},{passive:true})
function trackStrip(){
 cancelAnimationFrame(stripTick)
 stripTick=requestAnimationFrame(()=>{
  if(mode()!=='strip'||!view.querySelector('.strip'))return
  const column=view.firstChild,top=view.scrollTop+1
  if(stripAnchor?.source===book){if(!glide.running())return;stripAnchor=null}
  let i=0,hi=column.children.length
  while(i+1<hi){
   const mid=(i+hi)>>1
   if(column.children[mid].offsetTop<=top)i=mid
   else hi=mid
  }
  // At the end of a strip, scrolling is clamped before the final panel can
  // reach the top. Preserve its actual reading position instead of regressing
  // to the preceding panel on resume or saving progress.
  const maxScroll=view.scrollHeight-view.clientHeight
  if(maxScroll>2&&view.scrollTop>=maxScroll-3&&column.lastElementChild?.querySelector('img')?.naturalWidth)i=column.children.length-1
  const row=column.children[i]
  if(row.firstElementChild)browserImages.promote(row.firstElementChild)
  active.offset=Math.max(0,Math.min(1,(top-1-row.offsetTop)/Math.max(1,row.offsetHeight)))
  if(active.page!==i+1){active.page=i+1;syncPosition()}else{queueProgress(active);if(nearEnd())prepareFollowing()}
 })
}

function activity(){
 const series=[...books.values()].filter(b=>b.state!=='drop'&&(!b.adult||prefs.adult))
 const history=series.flatMap(b=>Object.values(b.history||{}).map(h=>({b,...h}))).sort((a,b)=>b.time-a.time)
 const news=series.filter(b=>b.fresh)
 dialog(el('h2','Mi actividad'))
 if(news.length){
  details.append(el('h3','Capítulos nuevos'))
  for(const b of news)details.append(action(b.title+' · '+(b.notice||'Nuevo'),()=>chapterList(b)))
 }
 details.append(el('h3','Historial de capítulos'))
 const filter=el('input'),results=el('div')
 filter.placeholder='Buscar en el historial'
 function draw(limit=35){
  const rows=history.filter(h=>norm(h.b.title+' '+h.chapter.label).includes(norm(filter.value)))
  results.replaceChildren()
  for(const h of rows.slice(0,limit)){
   const link=action((h.done?'✓ Leído':'En curso')+' · '+h.b.title+' · '+h.chapter.label,()=>readChapter(h.b,h.chapter))
   results.append(el('small',new Date(h.time).toLocaleString('es-AR')),link)
  }
  if(!rows.length)results.append(el('p','Sin capítulos para mostrar.'))
  if(rows.length>limit)results.append(action('Mostrar más',()=>draw(limit+35)))
 }
 filter.oninput=()=>draw();draw()
 details.append(filter,results)
}
$('activity').onclick=activity
function badge(){
 const count=[...books.values()].filter(b=>b.fresh&&b.state!=='drop'&&(!b.adult||prefs.adult)).length
 $('activity').textContent=count?'Actividad · '+count:'Mi actividad'
}
function notifyChapter(b,c){
 b.notice=c.label
 if(!prefs.alerts)return
 try{
  const title=b.adult?'WitchManga':b.title,label=b.adult?'Nuevo capítulo disponible':c.label
  if(window.DeviceBooks?.chapter)DeviceBooks.chapter(title,label)
  else if(window.Notification?.permission==='granted')new Notification(title,{body:label,tag:b.id})
 }catch{}
}
function restore(){
 const picker=el('input');picker.type='file';picker.accept='application/json,.json'
 picker.onchange=async()=>{
  try{
   const f=picker.files[0];if(!f)return
   if(f.size>12000000)throw Error()
   const data=JSON.parse(await f.text()),records=await validate(data,digest,books)
   dialog(el('h2','Restaurar biblioteca'),el('p','Se recuperarán '+records.size+' series. Se reemplazarán las notas, colecciones y el progreso de las coincidentes. Se conservan las demás series y las descargas locales.'),action('Cancelar',()=>modal.close()),action('Restaurar',()=>{
    const before=new Map()
    try{
     for(const b of records.values()){
      before.set(key(b),localStorage.getItem(key(b)))
      localStorage.setItem(key(b),JSON.stringify(b))
     }
     log.merge(data.days)
    }catch{
     for(const [k,v] of before)if(v===null)localStorage.removeItem(k);else localStorage.setItem(k,v)
     return toast('No hay espacio suficiente.')
    }
    for(const b of records.values()){if(b.url&&adultHost(new URL(b.url).hostname))b.adult=true;books.set(b.id,b)}
    sessionChapters.clear();modal.close();list();toast('Copia restaurada.')
   },'primary'))
  }catch{toast('Elegí una copia JSON válida de WitchManga.')}
 }
 picker.click()
}
function markRead(){
 if(!active?.chapter||!active.history||!book?.panels||book.uncertain||document.hidden||modal.open)return
 const entry=active.history[active.chapter.id]
 if(!entry||entry.done||view.scrollTop+view.clientHeight<view.scrollHeight-5)return
 const last=mode()==='strip'?view.querySelector('.strip>div:last-child img'):view.querySelector('[data-page="'+active.count+'"] img,img[data-page="'+active.count+'"]')
 if(last?.naturalWidth&&!view.querySelector('.failed')&&!book.failedPages?.size){entry.done=true;save(active)}
}
view.addEventListener('load',()=>requestAnimationFrame(markRead),true)
view.addEventListener('scroll',markRead,{passive:true})
const transfers=new Map()
function transfer(b,c,btn,job){
 const id=b.id+'|'+c.id
 if(!transfers.has(id))transfers.set(id,downloadChapter(b,c,btn,job).finally(()=>{transfers.delete(id);downloads.notify()}))
 return transfers.get(id)
}
async function wifiNext(){
 const b=active,start=b?.chapter
 if(isOffline()||!prefs.wifi||prefs.saver||navigator.connection?.saveData||!b||!start||document.hidden||!await wifi()||b!==active)return
 const rows=b.source==='Olympus'?b.start:sessionChapters.get(latestKey(b,prefs.lang))||[]
 let c=neighboring(1)
 for(let n=0;n<(Number(prefs.ahead)||1)&&c&&remoteChapter(b,c);n++){
  if(isOffline()||b!==active||b.chapter!==start||!prefs.wifi||document.hidden||prefs.saver||!await wifi())return
  if(!b.offline?.[c.id]&&!b.history?.[c.id]?.done)try{
   await transfer(b,c)
   if(active===b&&n===0)toast('Guardado por Wi-Fi · '+c.label)
  }catch{
   if(active===b&&prefs.wifi&&!document.hidden)toast('Descarga automática pausada.')
   break
  }
  const index=rows.findIndex(row=>row.id===c.id)
  const next=c.next||rows.slice(0,Math.max(0,index)).reverse().find(row=>row.lang===c.lang&&row.label!==c.label)
  if(!next||next.lang!==c.lang||next.id===c.id||b.source==='Olympus'&&Math.abs(Number(next.id.split('/').pop())-Number(c.id.split('/').pop()))>1)break
  c=next
 }
}

