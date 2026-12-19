import assert from 'node:assert/strict'
import * as T from 'three'
import {createMaze} from '../src/maze.js'
import {createSectors} from '../src/sectors.js'

const noise=[]
function run(mode,seed='DELTA',render=false){
  const maze=createMaze(seed,mode)
  const world={maze,mode}
  if(render){
    world.scene=new T.Scene()
    world.camera=new T.PerspectiveCamera()
    world.nature={floor:new T.MeshStandardMaterial({normalMap:new T.Texture()})}
    const ivy=new T.Mesh(new T.PlaneGeometry(),new T.MeshLambertMaterial({name:'Hedgerow'}))
    world.scene.add(ivy)
  }
  // Mirror terminal base offsets when the browser has loaded its props.
  for(const t of maze.terminals){
    t.x+=2.4
    maze.obstacles.push({...t,w:1.04,d:.74,h:3.9,angle:0,navigation:true})
  }
  const state={p:{...maze.spawn,y:0,grounded:true},active:new Set(),elapsed:0,
    pack:{hear:(at,range)=>noise.push(range)},stones:0,meds:0,battery:23,cells:0}
  const sectors=createSectors(world,state)
  const {p}=state
  const at=(c,height=0)=>{
    p.x=c.x;p.z=c.z;p.y=height
    world.camera?.position.set(c.x,height+1.65,c.z)
    sectors.update(.5)
    sectors.pose(.5)
  }
  const use=()=>sectors.interaction()[1]()
  assert.equal(state.zone,'Clearing')
  if(['story','nightmare','daily'].includes(mode)){
    for(const route of sectors.routes){
      const {entry,exit,kind}=route
      assert.equal(sectors.challenge(0).target,entry)
      at(entry)
      let n=0
      while(!sectors.ready(kind)){
        maze.update(.1,false,p)
        sectors.update(.1)
        assert(++n<390)
      }
      at(entry)
      assert.equal(sectors.challenge(0).target,exit)
      at(exit)
      assert(!sectors.completed.has(kind),'teleport bypass')
      at(entry)
      for(let j=1;j<=48;j++){
        maze.update(.06,false,p)
        at({x:entry.x+(exit.x-entry.x)*j/48,z:entry.z+(exit.z-entry.z)*j/48})
        assert(maze.clear(p,p,.336),'crossing clipped a moving wall')
      }
      assert(sectors.completed.has(kind))
    }
    assert.equal(sectors.challenge(0),null)
    assert.equal(sectors.challenge(1).target,sectors.platform)
    const {platform,inlet,drain}=sectors
    for(const q of [platform,inlet,drain]){
      assert(!maze.clear(q,q,.01))
      const goal={x:q.x+2.2*Math.sin(q.angle),z:q.z+2.2*Math.cos(q.angle)}
      assert(maze.clear(goal,goal,.34))
    }
    at(platform,platform.h)
    assert(!sectors.interaction())
    state.active.add(0)
    assert.equal(state.zone,'Ruins')
    use()
    assert(!sectors.challenge(1))
    state.active.add(1)
    assert.equal(sectors.challenge(2).target,sectors.machine)
    at(inlet)
    assert.equal(sectors.interaction(),null)
    const m=sectors.machine
    assert(!maze.clear(m,m,.1),'controller has a solid base')
    const from=maze.cells[m.cell]
    assert(maze.path(from,m).length,'controller needs a reachable use point')
    const stand={x:(m.x+from.x)*.5,z:(m.z+from.z)*.5}
    assert(maze.clear(stand,stand,.34),'clear approach')
    at(stand)
    assert.equal(state.zone,'Machinery')
    use()
    assert(!sectors.completed.has('machine'))
    state.elapsed=4
    use()
    assert(sectors.completed.has('machine'))
    at(drain)
    assert.equal(state.zone,'Flooded Sector')
    assert(state.terrainSpeed<.7)
    use()
    assert.equal(sectors.challenge(2).target,inlet)
    at(inlet)
    use()
    assert.equal(sectors.challenge(2).target,drain)
    at(drain)
    use()
    sectors.update(3)
    assert(!sectors.challenge(2))
    assert.equal(state.terrainSpeed,1)
    assert.deepEqual([...sectors.completed],['rotate','compress','climb','machine','flood'])
  }else{
    assert.equal(sectors.challenge(1),null)
    assert.equal(sectors.challenge(2),null)
  }
  at(sectors.curtains[0]);assert(state.terrainSpeed<1)
  state.elapsed=0
  at(sectors.relays[1]);use()
  assert.equal(state.battery,23)
  state.elapsed=3.6
  use()
  assert.equal(state.battery,41)
  assert.equal(state.cells,0)
  assert.equal(sectors.interaction(),null)
  const locker=sectors.caches.find(c=>!c.nest)
  at(locker)
  use()
  assert(state.tunnel>.9)
  assert.equal(state.cells,1)
  at(sectors.caches.find(c=>c.nest))
  assert(state.nest)
  use()
  assert.equal(noise.at(-1),65)
  assert.equal(state.meds,1)
  assert.equal(state.stones,0)
  sectors.dispose()
  assert.equal(maze.obstacles.length,3)
  if(render)assert.equal(world.scene.children.length,1)
}
for(const mode of ['story','nightmare','daily','quick','endless','exploration']){
  for(const seed of ['DELTA','2026-08-20','ASH-72'])run(mode,seed,seed==='DELTA')
}
console.log('Sector fixtures, valve ordering, loot, timing, terrain, instancing and teardown passed')
