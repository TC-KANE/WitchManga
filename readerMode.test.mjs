import test from 'node:test'
import assert from 'node:assert/strict'
import {migrateReaderPrefs,nativeChapter,remoteChapter,accessDenied} from './readerMode.mjs'
const b={url:'https://example.test/work'}
const c={id:'chapter-1',label:'Chapter 1',lang:'en'}
test('migrates legacy settings without changing language, theme or progress',()=>{
 const prefs={lang:'es',mode:'night',manhwaReader:'site',readerWorks:{[b.url]:'site'},wifi:true}
 assert.equal(migrateReaderPrefs(prefs),true)
 assert.deepEqual(prefs,{lang:'es',mode:'night',wifi:true})
 assert.equal(migrateReaderPrefs(prefs),false)
})
test('only compatible chapters may request pages; an existing local file can still be read',()=>{
 assert.equal(nativeChapter(b,c),true)
 for(const flag of [{external:'https://site.test/c'},{locked:true},{inferred:true}]){
  assert.equal(nativeChapter(b,{...c,...flag}),false)
  assert.equal(remoteChapter({...b,offline:{[c.id]:{hash:'local'}}},{...c,...flag}),false)
  assert.equal(nativeChapter({...b,offline:{[c.id]:{hash:'local'}}},{...c,...flag}),true)
 }
 assert.equal(nativeChapter({...b,externalOnly:true},c),false)
 assert.equal(nativeChapter(b,null),false)
})
test('authentication and source restrictions differ from missing pages',()=>{
 for(const e of [{status:401},{status:403},{code:'SOURCE_RESTRICTED'}])assert.equal(accessDenied(e),true)
 for(const e of [{status:404},{status:429},{code:'EMPTY_PAGES'},{}])assert.equal(accessDenied(e),false)
})
