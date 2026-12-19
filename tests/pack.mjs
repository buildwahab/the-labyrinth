import assert from 'node:assert/strict'
import * as T from 'three'
import {createMaze} from '../src/maze.js'
import {createPack, createHatches} from '../src/pack.js'
import {createPlayer} from '../src/survival.js'
import {cycleAt} from '../src/cycle.js'

const dt=1/30
const range=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const modes={easy:[2,1380,1620],normal:[3,1020,1320],hard:[4,810,1170],quick:[4,660,780],story:[6,1020,1320],daily:[6,1020,1320],nightmare:[8,600,1020],exploration:[0,600,1020]}
for(const [mode,[total,dusk,dawn]] of Object.entries(modes)){
  const scene=new T.Scene()
  const maze=createMaze('DELTA',mode)
  const pack=createPack(maze,mode)
  const active=pack.enemies
  const hatches=createHatches(scene,pack)
  const p=createPlayer(maze)
  p.z=-46
  function step(elapsed){
    const c=cycleAt(elapsed,mode)
    maze.update(dt,false,p,c.closing,c)
    const hit=pack.update(dt,p,true,c)
    hatches.update(dt)
    assert.equal(active,pack.enemies)
    for(const e of active){
      assert.ok(Number.isFinite(e.x+e.z+e.y+e.speed))
      assert.ok(Math.abs(e.quaternion.length()-1)<.00001)
      assert.ok(maze.clear(e,e,.005),'static geometry collision '+mode+' '+elapsed+' '+e.state)
    }
    return hit
  }
  for(let frame=-150;frame<0;frame++){
    assert.equal(step(dusk+frame*dt),null)
    assert.equal(active.length,0)
  }
  assert.equal(step(dusk),null)
  assert.equal(active.length,total)
  assert.equal(scene.children.length,total)
  assert.equal(new Set(active.map(e=>e.slot)).size,total)
  if(!total){hatches.dispose();continue}
  assert.equal(active[0].z,-62)
  for(const e of active){
    assert.ok(range(e,p)>=11&&e.y<-3&&e.state==='emerge')
    assert.ok(active.every(b=>b===e||range(e,b)>11))
  }
  let firstHit=Infinity, chase=false
  for(let frame=1;frame<540;frame++){
    const t=frame*dt
    if(step(dusk+t))firstHit=Math.min(firstHit,t)
    if(frame===90)assert.ok(active[0].y>-2&&active[0].y<-1&&pack.hatches[0].open===1)
    if(t<4.3)assert.equal(active[0].state,'emerge')
    chase||=active[0].state==='chase'
    if(t>6&&t<10)assert(range(active[0],p)>2.55,'keep the near camera outside the mask')
    if(t>10)p.hidden=true
    if(t>10.1)assert.equal(firstHit<10,true)
  }
  assert.ok(firstHit>5.6&&firstHit<10&&chase)
  pack.hear({x:0,z:-58},120)
  assert.ok(active.some(e=>e.state==='investigate'))
  pack.relay(maze.terminals[0])
  p.hidden=false
  let end=0
  for(let frame=0;frame<1800;frame++){
    assert.equal(step(dawn+frame*dt),null)
    assert.ok(active.every(e=>e.state==='retreat'||e.state==='submerge'))
    if(!active.length){end=frame*dt;break}
  }
  assert.equal(active.length,0,'all threats descended by dawn +60s')
  assert.equal(scene.children.length,0)
  assert.ok(end>2)
  assert.equal(step(dawn+dusk),null)
  assert.equal(active.length,total)
  hatches.dispose()
  assert.equal(scene.children.length,0)
  console.log(mode,total,'Sentinels, contact at',firstHit.toFixed(2),'s, withdrawn',end.toFixed(2),'s after dawn')
}

// Sample the full radius of the maze. Every release must have enough
// clearance, even when the runner waits against the outside perimeter.
{
  const maze=createMaze('DELTA','nightmare')
  const p=createPlayer(maze), cycle=cycleAt(600,'nightmare')
  for(let i=0;i<maze.cells.length;i+=31){
    const pack=createPack(maze,'nightmare')
    Object.assign(p,maze.cells[i])
    maze.update(dt,false,p,cycle.closing,cycle)
    pack.update(dt,p,false,cycle)
    assert.equal(pack.enemies.length,8)
    assert.ok(pack.enemies.every(e=>range(e,p)>=11&&maze.clear(e,e,2.52)))
  }
}
