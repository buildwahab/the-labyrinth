import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {createSentinel} from '../src/sentinel.js'
globalThis.fetch=async u=>new Response(await readFile(new URL(u.url||u)))
globalThis.ProgressEvent??=class{}
const a=await createSentinel(), b=a.create()
const count=r=>{let sum=0;r.root.traverse(o=>{if(o.isMesh)sum+=o.geometry.index.count/3});return sum}
const source=count(a)
a.lod(50)
console.log('Sentinel near and distant triangles',source,count(a))
assert(count(a)<source*.25&&count(b)===source)
a.lod(8)
assert(count(a)===source)
