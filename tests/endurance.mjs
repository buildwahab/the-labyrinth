import assert from 'node:assert/strict'
import * as T from 'three'
import {readFile} from 'node:fs/promises'
import {createMaze} from '../src/maze.js'
import {createNature} from '../src/nature.js'
import {buildArchitecture} from '../src/architecture.js'
import {createProps} from '../src/props.js'
import {startRun} from '../src/run.js'
globalThis.fetch=async url=>new Response(await readFile(url))
T.TextureLoader.prototype.loadAsync=async()=>new T.Texture()
const ctx={beginPath(){},lineTo(){},moveTo(){},stroke(){},save(){},restore(){},translate(){},fillText(){},fillRect(){},clearRect(){}}
const elem={getContext:()=>ctx,querySelector:()=>elem}
globalThis.document={createElement:()=>elem,getElementById:()=>elem,querySelector:()=>elem}
const n=await createNature(), maze=createMaze('DELTA','normal'),scene=new T.Scene(),camera=new T.PerspectiveCamera()
await buildArchitecture(scene,maze,n,2,camera)
await n.decorate(scene,maze,2,camera)
const props=createProps(scene,maze,n)
const cues=[]
const world={maze,scene,props,mode:'normal',camera,audio:{play(name){if(['sunset','night','sunrise','battery','injury'].includes(name))cues.push(name)}}}
const s=startRun(world,reason=>console.log('End',reason))
const step=1/60
let low=1e3,phase,seen=0
for(let i=0;i<2685*60;i++){
  const t=i*step
  if(i===190)s.action('KeyE')
  if(i===300){assert.equal(s.cells,2);s.action('KeyF')}
  if(i===60*200){assert(s.battery<95&&s.cells===1);s.action('KeyF')}
  if(i===60*202)s.action('KeyX')
  if(s.health<=60&&s.meds)s.action('KeyG')
  s.tick(step,{forward:t<3.2?1:t<14?-1:0,right:t>8&&t<17?1:0,crouch:t>14})
  if(phase!==s.cycle.phase){
    phase=s.cycle.phase
    console.log(s.elapsed.toFixed(3),phase,s.enemies.length,s.p.x,s.p.z,s.health)
  }
  if(s.ended)break
  if(s.cycle.night){
    seen=Math.max(seen,s.enemies.length)
    for(const e of s.enemies)low=Math.min(low,Math.hypot(e.x-s.p.x,e.z-s.p.z))
  }
}
console.log('health',s.health,'low',low,'actors',seen,cues)
assert(!s.ended&&s.cycle.day===3&&s.enemies.length===0)
assert(maze.supplies[0].taken&&props.marks.length===1&&s.cells===1)
assert(seen===3&&cues.includes('sunset')&&cues.includes('night')&&cues.includes('sunrise'))
s.dispose()
const r=startRun(world,()=>{})
assert(!maze.supplies[0].taken&&!props.marks.length)
for(const type of ['med','cell','stone']){
 const p=maze.supplies.find(o=>o.type===type)
 Object.assign(r.p,{x:p.x,z:p.z})
 r.action('KeyE')
 assert(p.taken)
}
assert.equal(r.meds,3);assert.equal(r.cells,2);assert.equal(r.stones,8)
r.cells=0;r.battery=.001;r.action('KeyF');r.tick(.1)
assert(!r.torch&&!r.battery)
r.active.add(0).add(1).add(2)
r.elapsed=1013
for(let i=0;i<500;i++)r.tick(step)
assert(r.cycle.night)
Object.assign(r.p,maze.exits[0]);r.tick(step)
assert(!r.escaped&&r.active.size===3)
r.elapsed=1319.75
for(let i=0;i<300;i++)r.tick(step)
assert(r.active.size===3&&r.cycle.day===2)
console.log('Two Normal cycles, inventories, restart, night lock and signal persistence passed')
assert(!r.ended)
for(let i=0;i<230&&!r.ended;i++)r.tick(step,{forward:1,sprint:true})
assert(r.escaped&&r.active.size===3,'day-two exit must be reachable after the bay returns a trapped runner')
console.log('Escaped on day two through the previously sealed north gate')
