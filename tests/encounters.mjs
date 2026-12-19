// Sensor, difficulty and response tests isolated from rendering and mission logic.
import assert from 'node:assert/strict'
import {createMaze} from '../src/maze.js'
import {createPack} from '../src/pack.js'
import {createPlayer} from '../src/survival.js'
import {seedStock} from '../src/stock.js'
import {cycleAt} from '../src/cycle.js'
const dt=1/30
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
function setup(mode,start=120){
  const m=createMaze('DELTA',mode)
  const p=createPlayer(m),pack=createPack(m,mode)
  const state={active:new Set(),nest:false}
  let clock=start
  function step(input={}){
    const c=cycleAt(clock,mode)
    m.update(dt,state.active.size===3,p,c.closing,c)
    p.update(dt,input)
    const strike=pack.update(dt,p,true,c,state)
    assert.ok(!p.hidden&&!p.underground||strike===null)
    assert.ok(new Set(pack.enemies.map(e=>e.slot)).size===pack.enemies.length)
    for(const e of pack.enemies){
      assert.ok(Number.isFinite(e.x+e.y+e.z+e.speed))
      assert.ok(Math.abs(e.quaternion.length()-1)<.00001)
      assert.ok(m.clear(e,e,.005),mode+' hunter intersects wall at '+clock)
    }
    clock+=dt
    return strike
  }
  return {m,p,pack,state,step,actors:pack.enemies}
}
for(const [mode,total] of Object.entries({story:2,quick:1,nightmare:3,daily:2,exploration:0,endless:2})){
  const {m,p,step,state,actors}=setup(mode)
  for(let i=0;i<120;i++)step()
  assert.equal(actors.length,0,'clearing is protected before departure')
  p.z=-57
  for(let i=0;i<90;i++)step()
  assert.equal(actors.length,total)
  for(const e of actors)assert.ok(distance(e,p)>21)
  state.active.add(0)
  const before=actors.map(e=>({x:e.x,z:e.z}))
  for(let i=0;i<210;i++)step()
  const active=Math.min(3,total+1)
  if(total){
    assert.equal(actors.length,active)
    assert.ok(actors.some((e,i)=>before[i]&&distance(e,before[i])>4))
  }
  assert.ok(actors.every(e=>e.encounter==='rover'))
  console.log(mode,'patrol before and after first signal',total,actors.length)
}
for(const mode of ['story','quick','nightmare','daily']){
  const {p,step,state,actors}=setup(mode)
  p.z=-412
  state.active.add(0).add(1).add(2)
  let chase=false,hits=0
  for(let frame=0;frame<18*30&&p.z>=-501;frame++){
    const strike=step(frame>=60?{forward:1,sprint:true}:{})
    if(!frame)assert.ok(actors[0].z>=p.z+11)
    if(strike)hits++
    chase||=actors.some(e=>e.state==='chase')
  }
  assert.ok(chase&&p.z<-501&&hits<=1,mode+' must admit an escape')
  console.log(mode,'pursuit completed with',hits,'contacts')
}
{
  const {m,p,step,state,actors,pack}=setup('nightmare',600)
  const refuge=m.cells.find(c=>c.sector===7&&c.band===4)
  p.x=refuge.x;p.z=refuge.z;state.nest=true
  let hits=[],flank=false,peak=0,lured=false
  for(let frame=0;frame<1800;frame++){
    if(frame===485)p.hidden=true
    if(frame===550)pack.hear({x:p.x+6,z:p.z+3},50)
    if(step())hits.push(frame*dt)
    flank||=actors.some(e=>e.flank)
    lured||=actors.some(e=>e.distracted)
    peak=Math.max(peak,...actors.map(e=>e.y))
  }
  assert.ok(hits.length>=1&&hits.every((v,i)=>!i||v-hits[i-1]>=5.29))
  assert.ok(flank&&lured&&peak>5)
  console.log('Night squad flanked, staggered attacks, investigated stone and climbed',peak.toFixed(1),'m')
}
{
  const {p,step,actors,pack}=setup('story',1020)
  p.z=-46
  for(let i=0;i<193;i++)assert.equal(step(),null)
  const lead=actors[0]
  assert.equal(lead.state,'chase')
  const d=distance(lead,p)
  assert.ok(pack.repel(lead,6))
  assert.equal(lead.state,'repelled')
  for(let i=0;i<96;i++)step()
  assert.ok(distance(lead,p)>d+3)
  const count=pack.flare({x:0,z:-67},9)
  assert.ok(count>=2)
  for(let i=0;i<240;i++)assert.equal(step(),null)
  assert.ok(actors.filter(e=>e.distracted).length>=count)
  p.underground=true
  for(let i=0;i<420;i++)assert.equal(step(),null)
  assert.ok(actors.every(e=>!e.sighted))
  console.log('Strike retreat, flare and refuge passed')
}
{
  const story=seedStock(createMaze('DELTA','story')),nightmare=seedStock(createMaze('DELTA','nightmare'))
  assert.deepEqual(nightmare,seedStock(createMaze('DELTA','nightmare')))
  assert.deepEqual(story[0],nightmare[0])
  assert.ok(nightmare.length<story.length*.7)
  for(const type of ['cell','med','stone'])assert.ok(nightmare.some(o=>o.type===type))
  console.log('Nightmare stock',nightmare.length,'vs Story',story.length)
}
{
  const a=setup('endless',300),b=setup('endless',300+4*540)
  a.step();b.step()
  assert.equal(a.actors.length,6)
  assert.equal(b.actors.length,8)
  const fast=setup('normal'),slow=setup('normal')
  slow.p.speedScale=.5
  for(let i=0;i<60;i++){fast.step({forward:1});slow.step({forward:1})}
  assert.ok(Math.abs((fast.p.z+15)/(slow.p.z+15)-2)<.01)
}
