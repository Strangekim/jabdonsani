import {test} from 'node:test'
import assert from 'node:assert/strict'
import {analyze,fixture,wav,read} from './audio.mjs'
const data=fixture()
test('null',()=>assert.equal(analyze({...data,b:data.a}).count,0))
test('changed interval',()=>{const r=analyze(data);assert.ok(r.first>=96000&&r.first<96003&&r.last===143999&&r.peak>0)})
test('float stereo roundtrip',()=>{const r=read(wav([...data.a,...data.b],48000));assert.equal(r.rate,48000);assert.equal(analyze({...data,a:[r.ch[1]]}).count,0)})
test('reject truncation / length mismatch',()=>{assert.throws(()=>read(wav(data.a,48000).slice(0,200)));assert.throws(()=>analyze({...data,b:[new Float32Array(2)]}))})
