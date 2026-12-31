// The native reader is the only reading destination. Previously saved external
// preferences must not affect navigation; local copies remain readable offline.
export function migrateReaderPrefs(prefs){
 const changed=Object.hasOwn(prefs,'manhwaReader')||Object.hasOwn(prefs,'readerWorks')
 delete prefs.manhwaReader
 delete prefs.readerWorks
 return changed
}
export const localChapter=(book,chapter)=>!!book?.offline?.[chapter?.id]
export const remoteChapter=(book,chapter)=>!!(chapter?.id&&!book?.externalOnly&&!chapter.external&&!chapter.locked&&!chapter.inferred)
export const nativeChapter=(book,chapter)=>localChapter(book,chapter)||remoteChapter(book,chapter)
export const accessDenied=e=>[401,403].includes(e?.status)||e?.code==='SOURCE_RESTRICTED'
