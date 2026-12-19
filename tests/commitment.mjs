import assert from 'node:assert/strict'
import {createMaze} from '../src/maze.js'
import {createPack} from '../src/pack.js'
import {createPlayer,createEnemy} from '../src/survival.js'
import {cycleAt} from '../src/cycle.js'
const dt=1/60
function trial(kind){
  const maze=createMaze('DELTA','story'),p=createPlayer(maze),pack=createPack(maze,'story')
  const e=createEnemy(maze,'story',{spawn:{x:p.x,z:p.z-3.4},yaw:Math.PI,patrol:[maze.spawn],rover:true})
  Object.assign(e,{state:'chase',hatch:{x:e.x,z:e.z},slot:0,encounter:'rover',release:0,join:-5,grace:0,windup:0,hits:0,shout:0})
  pack.enemies.push(e)
  const s={active:new Set()},c=cycleAt(120,'story')
  const states=[],hits=[]
  for(let frame=0;frame<60*26;frame++){
    p.speed=kind==='rush'&&frame<2?6:0
    if(kind==='shutter'){
      if(frame===40)maze.obstacles.push({x:p.x,z:p.z-1.3,w:12,d:.2,h:5,angle:0})
      if(frame===65)maze.obstacles.pop()
    }
    if(kind==='hide')p.hidden=frame>=38&&frame<74
    if(kind==='dodge'){
      if(frame===45)p.z+=5
      if(frame===60)p.z-=5
    }
    if(kind==='red'){
      s.challenge={kind:'rotate',entry:{x:p.x,z:p.z},crossing:false}
      s.sectors={ready:()=>frame>=100}
    }
    const protectedNow=kind==='grace'&&frame<90
    const hit=pack.update(dt,p,true,c,s,protectedNow)
    if(kind==='shutter'&&frame===42)assert.equal(e.windup,0)
    if(hit)hits.push(+(frame*dt).toFixed(2))
    if(states.at(-1)?.[0]!==e.state)states.push([e.state,+(frame*dt).toFixed(2)])
  }
  console.log(kind,states,hits)
  return {hits,states}
}
const idle=trial('idle'),rush=trial('rush'),grace=trial('grace')
assert(idle.hits.length>=2&&idle.states.every(([state])=>state==='chase'))
assert(rush.hits[0]<2)
assert(grace.hits[0]>=1.5&&grace.hits[0]<3)

for(const [kind,resume] of [['shutter',65],['hide',74],['dodge',60],['red',100]]){
  const {hits,states}=trial(kind)
  assert(hits[0]>=resume/60+.89&&hits[0]<resume/60+2.2,kind+' must restart the warning')
  assert(!states.some(([state])=>state==='repelled'),kind+' caused a free repel')
}
