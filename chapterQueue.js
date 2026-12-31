import {localStorage} from './space'
import {remoteChapter} from './readerMode.mjs'
// One chapter at a time. Explicit requests survive restarts but never resume
// unattended on a different connection.
export function chapterQueue({books,transfer,prefs,el,action,dialog,toast,save,remove}){
 const key='wm-download-queue'
 let jobs=[],running=null,paused=true,failed=[],update=()=>{}
 try{
  const rows=JSON.parse(localStorage.getItem(key)||'[]')
  if(Array.isArray(rows))jobs=rows.filter(j=>typeof j?.id==='string'&&typeof j.c?.id==='string'&&remoteChapter(null,j.c))
 }catch{}
 const visible=b=>b&&(!b.adult||prefs.adult)
 const usable=j=>visible(books.get(j.id))&&remoteChapter(books.get(j.id),j.c)
 function persist(){
  try{localStorage.setItem(key,JSON.stringify(jobs))}catch{toast('Sin espacio para guardar la cola al cerrar.')}
  update()
 }
 function enqueue(b,rows){
  const ids=new Set(jobs.filter(j=>j.id===b.id).map(j=>j.c.id))
  for(const c of rows){
   if(!remoteChapter(b,c)||ids.has(c.id)||b.offline?.[c.id])continue
   ids.add(c.id)
   jobs.push({id:b.id,c:{...c,next:undefined,prev:undefined}})
  }
  persist()
 }
 async function drain(){
  if(running||paused||document.hidden)return
  const j=jobs.find(usable)
  if(!j)return
  const b=books.get(j.id)
  running=j;update()
  try{
   if(!b.offline?.[j.c.id])await transfer(b,j.c,null,{
    manual:true,
    progress:p=>{j.percent=p;update()},
    valid:()=>!paused&&jobs.includes(j)&&usable(j)&&!document.hidden
   })
   jobs=jobs.filter(row=>row!==j)
  }catch(e){
   if(!paused&&!document.hidden&&jobs.includes(j)&&usable(j)){
    failed.push({...j,error:e.message})
    jobs=jobs.filter(row=>row!==j)
   }
  }finally{
   running=null;persist()
   if(jobs.some(usable))setTimeout(drain,250)
   else if(!paused)toast(failed.some(usable)?'Cola finalizada con descargas pendientes.':'Descargas completadas.')
  }
 }
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)drain()})
 function batch(b,entries,saveTitle,back){
  const available=entries.filter(c=>remoteChapter(b,c)&&!b.offline?.[c.id])
  const selected=el('div','','queueFields'),count=el('small')
  if(!available.length)return manager(back)
  const start=el('select'),end=el('select'),volume=el('select')
  const volumes=[...new Set(available.map(c=>c.volume).filter(v=>v!=null&&v!==''))]
  volume.add(new Option('Todos los volúmenes',''))
  for(const v of volumes)volume.add(new Option('Volumen '+v,v))
  let rows
  const updateCount=()=>{
   const n=Number(end.value)-Number(start.value)+1
   submit.disabled=n<1
   count.textContent=n>0?n+(n===1?' capítulo':' capítulos')+' · Se usará tu conexión actual.':'El final debe ir después del inicio.'
  }
  const refresh=()=>{
   rows=available.filter(c=>!volume.value||String(c.volume)===volume.value)
   start.replaceChildren();end.replaceChildren()
   rows.forEach((c,i)=>{
    const name=c.label+' · '+c.lang.toUpperCase()
    start.add(new Option(name,i));end.add(new Option(name,i))
   })
   end.value=String(Math.min(4,rows.length-1));updateCount()
  }
  for(const [node,label] of [[volume,'Volumen'],[start,'Desde'],[end,'Hasta']]){
   if(node===volume&&!volumes.length)continue
   node.setAttribute('aria-label',label)
   selected.append(el('small',label),node)
  }
  const submit=action('Agregar a la cola',()=>{
   if(!saveTitle())return
   enqueue(b,rows.slice(+start.value,+end.value+1))
   paused=false;manager(back);drain()
  },'primary')
  start.onchange=end.onchange=updateCount
  volume.onchange=refresh;refresh()
  dialog(el('h2','Descargar capítulos'),el('p',b.title),el('small','Solo se incluyen los capítulos cargados en la ficha que todavía no descargaste.'),selected,
   action('Seleccionar todos',()=>{start.value='0';end.value=String(rows.length-1);updateCount()}),count,submit,action('Ver descargas',()=>manager(back)),action('Volver a la ficha',back))
 }
 async function erase(b,id){
  const entry=b.offline?.[id]
  if(!entry)return
  delete b.offline[id]
  if(!save(b)){b.offline[id]=entry;return}
  try{await remove(entry.hash)}catch{toast('No se pudo liberar todo el espacio.')}
 }
 function manager(back){
  const summary=el('small'),queue=el('div','','queueList'),saved=el('div','','queueList')
  const pause=action('',()=>{paused=!paused;update();drain()})
  const retry=action('Reintentar errores',()=>{
   for(const j of failed.filter(usable))enqueue(books.get(j.id),[j.c])
   failed=failed.filter(j=>!usable(j));paused=false;update();drain()
  })
  let signature=''
  const render=()=>{
   if(!summary.isConnected||!summary.closest('dialog[open]')){update=()=>{};return}
   const list=jobs.filter(usable),errors=failed.filter(usable)
   const files=[...books.values()].filter(visible).flatMap(b=>Object.entries(b.offline||{}).map(([id,v])=>({b,id,v})))
   const bytes=files.reduce((sum,f)=>sum+(f.v.size||0),0)
   summary.textContent=list.length+' en cola · '+files.length+' guardados · '+(files.some(f=>!f.v.size)?'mín. ':'')+(bytes/1048576).toFixed(1)+' MB'
   pause.hidden=!list.length;pause.textContent=paused?'Reanudar cola':'Pausar cola'
   retry.hidden=!errors.length
   const key=JSON.stringify([list.map(j=>[j.id,j.c.id]),errors.length,files.map(f=>f.v.hash)])
   function label(j){return books.get(j.id).title+' · '+j.c.label+(j.error?' · '+j.error:j===running?' · '+(j.percent||0)+'%':'')}
   if(key===signature){
    if(queue.firstChild&&running===list[0]&&running)queue.firstChild.firstChild.textContent=label(running)
    return
   }
   signature=key
   queue.replaceChildren();saved.replaceChildren()
   for(const j of [...list,...errors]){
    const item=el('div')
    item.append(el('span',label(j)),action('Cancelar',()=>{
     jobs=jobs.filter(k=>k!==j);failed=failed.filter(k=>k!==j);persist()
    }))
    queue.append(item)
   }
   for(const {b,id,v} of files){
    const item=el('div'),label=b.title+' · '+v.chapter.label
    item.append(el('span',label+(v.size?' · '+(v.size/1048576).toFixed(1)+' MB':'')),action('Quitar',()=>{
     dialog(el('h2','¿Quitar la descarga?'),el('p',label),el('small','Se conservarán tus notas y el progreso.'),action('Cancelar',()=>manager(back)),
      action('Quitar descarga',async()=>{await erase(b,id);manager(back)},'primary'))
    }))
    saved.append(item)
   }
  }
  dialog(el('h2','Descargas'),summary,el('small','Mantené la app abierta. Al reanudar se vuelve a iniciar el capítulo interrumpido.'),pause,retry,queue,el('h3','Guardados en este dispositivo'),saved,action('Volver',back))
  update=render;render()
 }
 return {batch,manager,erase,notify:()=>update(),drop:b=>{jobs=jobs.filter(j=>j.id!==b.id);failed=failed.filter(j=>j.id!==b.id);persist()}}
}
