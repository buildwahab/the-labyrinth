import assert from 'node:assert/strict'
import {cycleAt} from '../src/cycle.js'
import {createMaze} from '../src/maze.js'

const periods={easy:[1200,180,240],normal:[900,120,300],hard:[720,90,360],nightmare:[540,60,420]}
const near=(a,b)=>assert(Math.abs(a-b)<1e-6,'expected '+a+' to equal '+b)
const cycleProbe=(t,mode,day,phase,remaining)=>{
  const c=cycleAt(t,mode)
  assert.equal(c.day,day)
  assert.equal(c.phase,phase)
  near(c.remaining,remaining)
  assert.equal(c.night,phase==='night')
  assert.equal(c.canEscape,!c.night)
  return c
}

for(const [mode,[day,sunset,night]] of Object.entries(periods)){
  const length=day+sunset+night
  for(let round=0;round<3;round++){
    const start=round*length
    cycleProbe(start,mode,1+round,'day',day)
    cycleProbe(start+day-.01,mode,1+round,'day',.01)
    cycleProbe(start+day,mode,1+round,'sunset',sunset)
    assert.equal(cycleProbe(start+day+sunset-4,mode,round+1,'sunset',4).closing,true)
    cycleProbe(start+day+sunset,mode,round+1,'night',night)
    cycleProbe(start+length-.01,mode,round+1,'night',.01)
  }
  let previous=0
  for(let i=0;i<=length*8;i++){
    const {dark}=cycleAt(i/4,mode)
    assert(dark>=0&&dark<=1)
    assert(Math.abs(previous-dark)<.012,'lighting jumps at '+mode+' '+i/4)
    previous=dark
  }
}
assert.deepEqual(cycleAt(1019,'survival'),cycleAt(1019,'normal'))
for(const t of [0,1020,1320,1e9]){
  const c=cycleAt(t,'exploration')
  assert(c.day===1&&c.phase==='day'&&c.remaining===Infinity&&c.canEscape&&!c.night&&!c.closing&&c.dark===0)
}

// Check that every protected graph edge is physically passable for the
// Sentinel, and every node in every band can reach the same component.
let edges=0,phases=0
function checkLayers(m){
  const graph=m.cells.map(()=>[])
  for(const [i,j] of m.bypass){
    assert(m.clear(m.cells[i],m.cells[j],1.05),'blocked fixed link '+[i,j,m.time])
    graph[i].push(j)
    graph[j].push(i)
  }
  const seen=new Set([0])
  for(const i of seen)for(const j of graph[i])seen.add(j)
  assert.equal(seen.size,m.cells.length)
  for(const relay of m.terminals)assert(m.path(m.spawn,relay).length,'relay cut off')
  edges+=m.bypass.length
  phases++
}
function step(m,t,mode,player=m.spawn,unlocked=true){
  const c=cycleAt(t,mode)
  m.update(t-m.time,unlocked,player,c.closing,c)
  return c
}
function outer(m){return m.walls.filter(w=>w.kind==='exit')}
function powered(m,w){return !m.campaign||w.pivot.z===m.exitGates[0].z}
function checkExits(m){
  for(const [index,goal] of m.exits.entries()){
    assert.equal(m.path(m.spawn,goal).length>0,!m.campaign||index===0,'wrong exit available at '+m.time)
  }
}
function aperture(m){
  const w=outer(m)[0]
  return Math.abs(w.x)*2-w.w
}

for(const [mode,[day,sunset,night]] of Object.entries(periods)){
  const m=createMaze('DELTA',mode),dusk=day,seal=day+sunset,rise=seal+night
  for(const g of m.gates)step(m,m.time+6,mode,g,false)
  step(m,day-10,mode,m.spawn,true)
  near(aperture(m),9.5)
  checkExits(m)
  const interior=m.walls.filter(w=>w.moving&&!['gate','exit'].includes(w.kind))
  for(const edge of [dusk,rise]){
    step(m,edge-2,mode)
    assert(interior.every(w=>w.warning>0))
    step(m,edge,mode)
    const old=interior.map(w=>[w.x,w.z,w.angle])
    checkLayers(m)
    for(const t of [2,5,9,13,18,25]){
      step(m,edge+t,mode)
      checkLayers(m)
      if(t===2)assert(interior.filter(w=>w.active).length>=interior.length*.8,'insufficient coordinated motion')
      if(t===9){
        const changed=interior.filter((w,i)=>Math.hypot(w.x-old[i][0],w.z-old[i][1],w.angle-old[i][2])>.4)
        assert(changed.length>=interior.length*.8,'no substantial rearrangement')
      }
      if(edge===rise&&t===2)near(aperture(m),4.75)
      if(edge===rise&&t===5){
        near(aperture(m),9.5)
        checkExits(m)
      }
    }
    if(edge===rise)break

    step(m,seal-6,mode)
    for(const w of outer(m))assert.equal(w.warning, powered(m,w)?2:0)
    let gap=9.5
    for(let i=0;i<=240;i++){
      step(m,seal-4+i/60,mode)
      const next=aperture(m)
      assert(next<=gap+1e-7)
      gap=next
    }
    near(gap,0)
    for(const t of [seal,seal+night/2,seal+night-3]){
      step(m,t,mode)
      checkLayers(m)
      for(const w of outer(m)){
        near(w.x,w.anchor.x)
        near(w.z,w.anchor.z)
        assert(!w.active)
      }
      for(const goal of m.exits){
        assert.equal(m.path(m.spawn,goal).length,0)
        const actor={...goal}
        m.move(actor,0,0,.96)
        assert(m.clear(actor,actor,.959))
        assert(m.path(actor,m.spawn).length)
      }
      for(const gate of m.gates)assert(m.clear(m.spawn,gate,.96))
    }
  }
  // Unlocking during the hunt must not open the locks ahead of sunrise.
  m.reset()
  step(m,seal+30,mode,m.gate,false)
  step(m,seal+80,mode,m.gate,true)
  near(aperture(m),0)
  step(m,rise+5,mode)
  near(aperture(m),9.5)
  m.reset()
  step(m,rise+5,mode,m.gate,false)
  near(aperture(m),0)
}

// The threshold safety response affects an occupant inside the airlock,
// leaving a runner already standing on the inner apron undisturbed.
for(let i=0;i<4;i++){
  const m=createMaze('DELTA','normal')
  step(m,1016,'normal',m.gates[i])
  const p={...m.exitGates[i]}
  step(m,1020,'normal',p)
  assert(m.clear(p,p,.335))
  assert(m.path(p,m.spawn).length)
  const rest={...p}
  step(m,1021,'normal',p)
  assert.deepEqual(p,rest)
}
console.log('Cycle phases, safety, sunrise and sunset passed.',edges,'fixed links checked across',phases,'snapshots.')
