import {test} from 'node:test'
import assert from 'node:assert/strict'
import {analyze,fixture,wav,read} from './audio.mjs'
const data=fixture()
test('null',()=>assert.equal(analyze({...data,b:data.a}).count,0))
test('changed interval',()=>{const r=analyze(data);assert.ok(r.first>=96000&&r.first<96003&&r.last===143999&&r.peak>0)})
test('float stereo roundtrip',()=>{const r=read(wav([...data.a,...data.b],48000));assert.equal(r.rate,48000);assert.equal(analyze({...data,a:[r.ch[1]]}).count,0)})
test('reject truncation / length mismatch',()=>{assert.throws(()=>read(wav(data.a,48000).slice(0,200)));assert.throws(()=>analyze({...data,b:[new Float32Array(2)]}))})

import {diff,paired,lines} from './diff.mjs'
test('source review preserves both file versions',()=>{
 const before='one\ntwo\nthree\n',after='one\nnew\nthree\nend'
 const rows=diff(before,after)
 assert.equal(rows.map(r=>r.op).join(''),' -+ +')
 assert.equal(paired(rows).length,4)
 assert.equal(rows.filter(r=>r.a).map(r=>lines(before)[r.a-1]).join(''),before)
 assert.equal(rows.filter(r=>r.b).map(r=>lines(after)[r.b-1]).join(''),after)
})
test('empty, removed, newline and repeated lines',()=>{
 assert.deepEqual(diff('',''),[])
 assert.equal(diff('a\na\n','a\n').at(-1).op,'-')
 assert.equal(diff('x','x\n').length,2)
 assert.equal(diff('','\n').length,1)
 assert.equal(diff('x','')[0].b,null)
})
