// Per-profile reading preference. An official site viewer is a navigation
// action, not a way to extract or bypass the site's protected media.
const host=b=>{try{return new URL(b.url).hostname.replace(/^www\./,'')}catch{return ''}}
export function readerMode(book,prefs,offlineChapter=false){
 if(offlineChapter)return 'internal'
 const value=prefs.readerWorks?.[book.url]
 if(value==='site'||value==='internal')return value
 return host(book)==='manhwaweb.com'&&prefs.manhwaReader!=='internal'?'site':'internal'
}
export function setReaderMode(prefs,book,mode){
 if(!book.url||!host(book)||!['internal','site'].includes(mode))return
 const rows=new Map(Object.entries(prefs.readerWorks||{}).filter(([,value])=>['internal','site'].includes(value)))
 rows.delete(book.url);rows.set(book.url,mode)
 while(rows.size>100)rows.delete(rows.keys().next().value)
 prefs.readerWorks=Object.fromEntries(rows)
}
