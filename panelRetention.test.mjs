import test from 'node:test'
import assert from 'node:assert/strict'
import {createPanelRetention} from './panelRetention.mjs'
function setup(options={}){
 const pending=new Map(),released=[]
 let id=0
 const retention=createPanelRetention({setTimer:cb=>{pending.set(++id,cb);return id},clearTimer:id=>pending.delete(id),release:(row,img)=>released.push([row,img]),...options})
 return {retention,pending,released}
}
const img={naturalWidth:500,naturalHeight:800}
test('brief scroll away then back keeps the existing loaded image',()=>{
 const {retention,pending,released}=setup(),row={}
 retention.retain(row,img)
 assert.equal(pending.size,1)
 retention.reenter(row)
 assert.equal(pending.size,0);assert.deepEqual(released,[])
})
test('grace expiration removes offscreen image but not a returned row',()=>{
 const {retention,pending,released}=setup(),a={},b={}
 retention.retain(a,img);retention.retain(b,img);retention.reenter(b)
 for(const release of pending.values())release()
 assert.deepEqual(released,[[a,img]])
})
test('offscreen nodes and estimated pixels are bounded even while decoding',()=>{
 const {retention,released}=setup({maxRows:2,maxBytes:10*1024*1024}),a={},b={},c={}
 retention.retain(a,img);retention.retain(b,img);retention.retain(c,img)
 assert.deepEqual(released,[[a,img]])
 const large={naturalWidth:1,naturalHeight:1}
 retention.retain(c,large);large.naturalWidth=4000;large.naturalHeight=4000
 retention.update(c,large)
 assert.deepEqual(released,[[a,img],[b,img],[c,large]])
})
test('reset cancels all delayed closures without mutating a new chapter',()=>{
 const {retention,pending,released}=setup()
 retention.retain({},img);retention.clear()
 assert.equal(pending.size,0);assert.deepEqual(released,[])
})
