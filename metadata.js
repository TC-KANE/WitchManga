import {sourcePriority} from './catalog'
const preferred=r=>{try{return sourcePriority(new URL(r.url).hostname)}catch{return 0}}
const clean=s=>String(s||'').replace(/\s+/g,' ').trim()
export function humanTitle(url){
 try{
  const u=new URL(url),parts=u.pathname.split('/').filter(Boolean)
  const index=parts.findIndex(p=>/^(manga|manhwa|manhua|comic|series|title|obra|webcomic)$/i.test(p))
  const part=index>=0?parts[index+1]:parts.at(-1)
  if(!part||/^\d+$|^[a-f0-9-]{32,}$/i.test(part))return ''
  const text=clean(decodeURIComponent(part).replace(/\.(?:html?|php)$/i,'').replace(/[-_]+/g,' '))
  return text?text[0].toLocaleUpperCase()+text.slice(1):''
 }catch{return ''}
}
export function usefulTitle(title,url){
 const name=clean(title),host=new URL(url).hostname.replace(/^www\./,'')
 if(!name||name.toLowerCase()===host||name.includes(host+' ·')||/^(?:access denied|just a moment|forbidden|attention required|checking your browser|captcha|error\s*[45]\d\d|service unavailable|abrir enlace)/i.test(name))return ''
 return name.replace(/\s*[|–—]\s*[^|–—]*(?:manga online|leer manga|leer manhwa|lector ?xd|lectorxd\.com)\s*$/i,'').slice(0,180)
}
export function bestTitle(url,metadata,hitTitle){
 return usefulTitle(metadata,url)||usefulTitle(hitTitle,url)||humanTitle(url)||'Obra sin título confirmado'
}
export function chapterEvidence(rows,lang){
 if(rows.stale)return {stale:true,internal:0,external:0,partial:!!rows.more}
 const valid=rows.filter(c=>!c.inferred&&!c.locked&&['es','es-la','en'].includes(c.lang)&&(lang==='both'||lang===c.lang||lang==='es'&&c.lang==='es-la'))
 const key=c=>{
  const match=String(c.label||'').match(/(?:chapter|cap[ií]tulo|cap\.?|ch\.?|episode|episodio|ep\.?|issue)[\s.:#-]*(\d+(?:[.,]\d+)?)/i)
  const number=c.number??c.num??match?.[1]
  // Distinct translations of the same numbered chapter are not extra chapters.
  return number!==undefined&&number!==null&&Number.isFinite(Number(String(number).replace(',','.')))?'n:'+Number(String(number).replace(',','.')):'id:'+c.id
 }
 const internal=new Set(valid.filter(c=>!c.external).map(key)),external=new Set(valid.filter(c=>c.external).map(key))
 return {internal:internal.size,external:[...external].filter(k=>!internal.has(k)).length,partial:!!rows.more}
}
export function sourceOrder(rows){
 // Prefer the most internally listed chapters of the same title and edition.
 // Unknown results and inferred counts are never treated as confirmed coverage.
 const quality=r=>r.evidence?.readable?5:r.evidence?.blocked?-2:r.evidence?.internal?3:r.evidence?.external||r.externalOnly?-1:r.evidence?0:1
 return [...rows].sort((a,b)=>quality(b)-quality(a)||preferred(b)-preferred(a)||(b.evidence?.internal||0)-(a.evidence?.internal||0)||(b.evidence?.external||0)-(a.evidence?.external||0))
}
export function evidenceLabel(e){
 if(!e)return ''
 if(e.stale)return 'Datos guardados · sin comprobar'
 if(e.readable)return 'Lectura comprobada · '+e.internal+' cap. listados'
 if(e.blocked)return 'Acceso restringido'
 if(e.internal&&e.readable===false)return e.internal+' cap. listados · páginas sin comprobar'
 if(e.internal)return (e.partial?'Al menos ':'')+e.internal+' cap. listados'
 if(e.external)return e.external+' cap. sin lectura interna'
 return 'Sin capítulos verificados'
}
