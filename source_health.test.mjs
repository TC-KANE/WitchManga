import test from 'node:test'
import assert from 'node:assert/strict'
import {sourceCircuit} from './core/source-health.mjs'
test('restriction temporarily excludes source; offline and busy do not count',()=>{
 let time=1000;const m=new Map()
 const circuit=sourceCircuit({now:()=>time,storage:{getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v)}})
 for(const code of ['MOTOR_BUSY','OFFLINE','MOTOR_UNAVAILABLE'])circuit.failure('SOURCE_A',code)
 assert(circuit.allowed('SOURCE_A'));assert.equal(circuit.rank('SOURCE_A'),0)
 circuit.failure('SOURCE_A','RESTRICTED');assert(!circuit.allowed('SOURCE_A'))
 time+=1800001;assert(circuit.allowed('SOURCE_A'))
 circuit.success('SOURCE_A',true);assert.equal(circuit.rank('SOURCE_A'),150)
 assert.equal(sourceCircuit({now:()=>time,storage:{getItem:k=>m.get(k)}}).rank('SOURCE_A'),150)
})
test('3 independent failures suspend; duplicate concurrent failures count once',()=>{
 let time=1000;const c=sourceCircuit({now:()=>time,storage:null})
 for(let i=0;i<10;i++)c.failure('PARSER_A','NO_PAGES')
 assert(c.allowed('PARSER_A'))
 time+=310000;c.failure('PARSER_A','NO_PAGES');assert(c.allowed('PARSER_A'))
 time+=310000;c.failure('PARSER_A','NO_PAGES');assert(!c.allowed('PARSER_A'))
 time+=86400001;assert(c.allowed('PARSER_A'))
})
