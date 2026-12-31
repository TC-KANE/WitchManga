import test from 'node:test'
import assert from 'node:assert/strict'
import {readerMode,setReaderMode} from './readerMode.mjs'
const mw={url:'https://www.manhwaweb.com/manhwa/atlas'},other={url:'https://example.test/series/book'}
test('ManhwaWeb defaults to normal site navigation, other sources stay internal, downloads stay internal',()=>{
 assert.equal(readerMode(mw,{}),'site')
 assert.equal(readerMode(other,{}),'internal')
 assert.equal(readerMode(mw,{},true),'internal')
 assert.equal(readerMode(mw,{manhwaReader:'internal'}),'internal')
})
test('explicit reading mode survives profile preferences serialization',()=>{
 const prefs={}
 setReaderMode(prefs,mw,'internal')
 setReaderMode(prefs,other,'site')
 const loaded=JSON.parse(JSON.stringify(prefs))
 assert.equal(readerMode(mw,loaded),'internal')
 assert.equal(readerMode(other,loaded),'site')
 assert.equal(readerMode(other,loaded,true),'internal')
 assert.equal(readerMode({url:'https://notmanhwaweb.com/xyz'},{}),'internal')
})
