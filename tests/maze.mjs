import assert from 'node:assert/strict'
import {createMaze} from '../src/maze.js'

const corridor=createMaze('test','survival',true)
const player={...corridor.spawn}
corridor.move(player,0,-100,.38)
assert.equal(player.z,-18.37,'large timesteps cannot tunnel through the slide')
assert.deepEqual(corridor.path(corridor.spawn,corridor.exit),[])
corridor.update(3)
assert.equal(corridor.walls.find(w=>w.moving).active,true)
corridor.update(3)
assert.equal(corridor.revision,1)
assert.equal(corridor.path(player,corridor.exit).length,1)

for(const radius of [.38,.96]){
  const m=createMaze('','survival',true)
  m.update(10)
  const p={x:0,z:-20}
  for(let i=0;i<420;i++){
    m.update(1/60)
    m.move(p,0,0,radius)
    assert.ok(m.clear(p,p,radius-.001),'slide cannot trap the actor in its jamb')
  }
  assert.ok(p.z>-20+radius+1.24)
  assert.equal(m.revision,2)
}

const box={x:0,z:-6,w:2,d:2,h:1,angle:Math.PI/4}
corridor.obstacles.push(box)
assert.equal(corridor.clear(player,corridor.spawn),false)
assert.equal(corridor.clear({...player,y:2},{...corridor.spawn,y:2}),true)
assert.ok(corridor.path(player,corridor.spawn).length>1,'waypoints should steer around equipment')
corridor.move(player,0,16,.38,1.01)
assert.ok(player.z>-4,'a climbable can be crossed above its top')
console.log('Corridor checks passed')

// Spin the test shutter through a range of yaw angles. Rays, swept discs
// and contact projection should agree even when travelling in reverse.
{
  const m=createMaze('angular','exploration',true)
  const panel=m.walls.find(w=>w.moving)
  const p={x:0,z:-17.75}
  for(let i=0;i<361;i++){
    panel.angle=Math.PI*i/180
    m.move(p,0,0,.96)
    assert(m.clear(p,p,.96-.001),'angular contact must not leave the disc embedded')
    const a={x:2*Math.sin(i),z:-30},b={x:2*Math.cos(3*i),z:-10}
    assert.equal(m.clear(a,b,.56),m.clear(b,a,.56))
    const c={x:panel.x+Math.sin(panel.angle)*2,z:panel.z+Math.cos(panel.angle)*2}
    assert(m.clear(c,c,.74))
    assert(!m.clear(c,c,.76))
  }
}
console.log('Rotation checks passed')

function route(m,a,b,maxLength=Infinity){
  const path=m.path(a,b)
  assert(path.length,'missing route to '+JSON.stringify(b))
  let sum=0
  for(const p of path){
    assert(m.clear(a,p,.96),'unsafe waypoint')
    sum+=Math.hypot(a.x-p.x,a.z-p.z)
    a=p
  }
  assert.deepEqual(a,b)
  assert(sum<maxLength)
}

// Prove that the entire fixed network spans all 21 bands and every sector.
// Then exercise the real actor-width sweeps over every protected edge at
// different times, independently of the game's path planner.
function verifyAllPhases(m,seed){
  const adj=m.cells.map(()=>[])
  for(const [a,b] of m.bypass){adj[a].push(b);adj[b].push(a)}
  const seen=new Set([0])
  for(const a of seen)for(const b of adj[a])seen.add(b)
  assert.equal(seen.size,m.cells.length,'disconnected bypass for '+seed)
  assert.deepEqual(m.gates.map(g=>[g.x,g.z]),[[0,-49],[49,0],[0,49],[-49,0]])
  assert.equal(new Set(m.cells.map(c=>c.sector)).size,8)
  assert.equal(m.chambers.length,24)
  assert.equal(m.exits.length,4)
  for(const g of m.gates){
    assert(!m.clear(m.spawn,g,.34))
    m.update(6,false,g)
    assert(m.clear(m.spawn,g,.96))
  }
  assert.equal(m.path(m.spawn,m.exit).length,0,'exit locked')
  // Campaign signal one is one sector cell farther east in Overgrowth.
  route(m,m.gate,m.terminals[0],m.campaign?90:72)
  m.update(6,true,m.gate)
  for(let i=0;i<=32;i++){
    m.update(1.673,true,m.gate)
    for(const [a,b] of m.bypass){
      assert(m.clear(m.cells[a],m.cells[b],1.05),'unsafe bypass '+[a,b,seed,m.time])
    }
    if(i%8===0){
      for(const [index,exit] of m.exits.entries()){
        if(m.campaign&&index!==0)assert.equal(m.path(m.spawn,exit).length,0,'non-north campaign exit unlocked')
        else route(m,m.spawn,exit)
      }
      for(const objective of m.terminals)route(m,m.enemySpawn,objective)
      for(const g of m.gates)route(m,m.spawn,g)
    }
  }
  m.update(6,true,m.gate,true)
  for(const goal of m.exits)assert.equal(m.path(m.spawn,goal).length,0,'timeout closes gates')
}

function northDrive(m,kind){
  return m.walls.find(w=>w.kind===kind && w.pivot.z<0 && w.pivot.z>-120 && w.pivot.x<=0 && w.pivot.x>-10)
}
{
  const m=createMaze('DELTA','survival')
  m.update(7,false,m.gate)
  assert.equal(northDrive(m,'slide').warning,2)
  m.update(3,false)
  assert(northDrive(m,'slide').active)
  m.update(3,false)
  assert.equal(northDrive(m,'rotate').warning,1)
  m.update(6,false)
  assert.equal(northDrive(m,'compress').warning,2)
  const piston=northDrive(m,'compress')
  const trapped={...piston.pivot}
  const cross=()=>m.clear({x:0,z:-104},{x:0,z:-124},1.05)
  assert(cross())
  // A six-second approach from the warning gate takes a player through
  // the safety stop. The same sensor supports the larger enemy collider.
  for(const radius of [.335,.96]){
    if(radius>.6){m.reset();m.update(19,false)}
    Object.assign(trapped,piston.pivot)
    let peak=0,minGap=Infinity
    for(let i=0;i<600;i++){
      m.update(1/60,false,radius<.6?trapped:null)
      m.move(trapped,0,0,radius)
      assert(m.clear(trapped,trapped,radius-.001))
      peak=Math.max(peak,piston.pressure)
      if(Math.abs(trapped.z-piston.pivot.z)<6)
        minGap=Math.min(minGap,2*Math.abs(piston.x)-piston.d)
    }
    assert(Math.abs(minGap-(radius<.6?1.2:2.12))<.003)
    if(radius<.6)assert(peak>.95)
    assert(Math.abs(trapped.z-piston.pivot.z)>6+radius)
    assert(!cross()&&!piston.active)
    assert(Math.abs(Math.abs(piston.x)-1.31)<.001)
  }
  m.reset()
  const cluster=m.walls.filter(w=>w.cluster===m.walls.find(p=>p.cluster).cluster)
  const spacing=()=>Math.hypot(cluster[0].x-cluster[1].x,cluster[0].z-cluster[1].z)
  const rest=spacing()
  let max=0
  for(let i=0;i<110;i++){
    m.update(.5,false)
    max=Math.max(max,Math.abs(cluster[0].angle-cluster[0].anchor.angle))
    assert(Math.abs(spacing()-rest)<1e-6)
  }
  assert(Math.abs(max-Math.PI/2)<1e-6)
}
console.log('Warnings, compression interlock and rigid cluster checks passed')

const seeds=['DELTA','2026-08-20','冥',...Array.from({length:process.argv.includes('--stress')?9:1},(_,i)=>'salt'+i)]
for(const mode of ['exploration','survival','nightmare']){
  for(const seed of seeds){
    const m=createMaze(seed,mode)
    assert(!m.path(m.spawn,m.terminals[0]).length,'gate starts shut')
    const panels=m.walls.filter(w=>w.moving)
    const before=structuredClone(m.walls)
    assert(panels.some(w=>w.kind==='slide') && panels.some(w=>w.kind==='rotate'))
    verifyAllPhases(m,seed)
    assert(m.revision>10)
    m.reset()
    assert.equal(m.time,0)
    assert.equal(m.revision,0)
    assert(panels.every(w=>m.walls.includes(w)),'reset keeps transform references')
    assert.deepEqual(m.walls,before)
    assert.deepEqual(m.walls,createMaze(seed,mode).walls)
  }
  console.log(mode+': '+seeds.length+' seeds connected through dynamic changes')
}

// Optional extended test for moving-wall contact. Probe each end and
// centre of every actuator, including initial positions inside a jamb.
if(process.argv.includes('--stress')){
  let samples=0
  for(const mode of ['survival','nightmare']){
    const m=createMaze('DELTA',mode)
    const actors=[]
    for(const w of m.walls.filter(w=>w.moving)){
      for(const r of [.335,.96]) for(const off of [-3,0,3]){
        const p={x:w.anchor.x+off*Math.cos(w.anchor.angle),z:w.anchor.z-off*Math.sin(w.anchor.angle),r}
        m.move(p,0,0,r)
        actors.push(p)
      }
    }
    for(let i=0;i<1200;i++){
      m.update(1/30,true,m.gate,i>950)
      for(const p of actors){
        m.move(p,0,0,p.r)
        assert(m.clear(p,p,p.r-.01),'moving wall left an actor embedded')
        samples++
      }
    }
  }
  console.log(samples+' actuator contact samples passed')
}
