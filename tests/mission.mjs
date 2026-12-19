import assert from 'node:assert/strict'
import {createMission} from '../src/mission.js'
import {createMaze} from '../src/maze.js'
import {createSectors} from '../src/sectors.js'
import {seedStock} from '../src/stock.js'
import {cycleAt} from '../src/cycle.js'

function setup(mode){
  const maze=createMaze('DELTA',mode)
  const stock=seedStock(maze)
  const world={mode,maze,cfg:{hints:true,guidance:true}}
  const s={p:{...maze.spawn,y:0,grounded:true},active:new Set(),cycle:cycleAt(0,mode),
    elapsed:0,health:100,battery:100,cells:1,meds:1,stones:5,enemies:[],survey:{known:new Set()}}
  const notices=[]
  const mission=s.mission=createMission(world,s,(...a)=>notices.push(a))
  const sectors=createSectors(world,s)
  const update=(dt=.2)=>{
    sectors.update(dt)
    s.challenge=sectors.challenge(s.active.size)
    mission.update(dt)
  }
  function signal(i){
    assert.equal(mission.allow(i),null)
    assert.equal(s.challenge,null)
    s.active.add(i)
    mission.signal(i);update()
  }
  function interact(q,y=0){
    Object.assign(s.p,{x:q.x,z:q.z,y})
    update()
    const use=sectors.interaction()
    assert.ok(use,'sector interaction expected')
    use[1]();update()
  }
  update(0)
  return {world,maze,s,mission,sectors,stock,notices,update,signal,interact}
}
for(const mode of ['story','daily','nightmare','quick']){
  const {maze,s,mission:m,notices,update,signal,interact,sectors,stock}=setup(mode)
  assert.equal(m.chapter,1)
  assert.equal(m.target,maze.gate)
  assert.equal(m.allow(0),null)
  assert.match(m.clues[0],/Enter the maze/)
  if(mode==='quick'){
    m.read()
    assert.match(m.clues.at(-1),/Restore the three signals/)
    m.collect(stock[0]);update()
    assert.equal(m.target,maze.gate)
    assert.equal(m.chapter,1)
  }
  assert.ok(m.allow(2))
  Object.assign(s.p,maze.gate);update()
  for(const route of sectors.routes){
    assert.equal(m.target,route.entry)
    Object.assign(s.p,route.entry)
    let waited=0
    do{
      maze.update(.2,false,s.p)
      update()
      assert(++waited<200,'drive never opened')
    }while(!sectors.ready(route.kind))
    assert.equal(m.target,route.exit)
    for(let j=1;j<=40;j++){
      s.p.x=route.entry.x+(route.exit.x-route.entry.x)*j/40
      s.p.z=route.entry.z+(route.exit.z-route.entry.z)*j/40
      maze.update(.08,false,s.p)
      update(.08)
    }
    assert(sectors.completed.has(route.kind))
  }
  assert.equal(m.target,maze.terminals[0])
  Object.assign(s.p,maze.spawn);update()
  assert.equal(m.target,maze.terminals[0],'do not reset the target when returning to the clearing')
  Object.assign(s.p,maze.terminals[0])
  signal(0)
  assert.equal(m.chapter,3)
  if(mode!=='quick'){
    assert.equal(m.target,sectors.platform)
    assert.match(m.help(),/fuse/)
    interact(sectors.platform,1.62)
  }
  assert.equal(m.target,maze.terminals[1])
  signal(1)
  assert.equal(m.chapter,5)
  if(mode!=='quick'){
    assert.equal(m.target,sectors.machine)
    interact(sectors.machine)
    assert.equal(m.target,sectors.machine,'red lamp must not charge the controller')
    s.elapsed=4
    interact(sectors.machine)
    assert.equal(m.target,sectors.inlet)
    interact(sectors.drain)
    assert.equal(m.target,sectors.inlet,'wrong valve must not bypass challenge')
    interact(sectors.inlet)
    assert.equal(m.target,sectors.drain)
    s.cycle=cycleAt(mode==='nightmare'?603:1023,mode)
    update()
    assert.equal(m.chapter,4)
    assert.ok(m.history.some(row=>row.number===5&&row.status==='Paused'))
    assert.equal(m.target,sectors.drain)
    s.cycle=cycleAt(1321,mode);update()
    assert.equal(m.chapter,5)
    assert.equal(m.target,sectors.drain)
    interact(sectors.drain)
  }
  assert.equal(m.target,maze.terminals[2])
  signal(2)
  assert.equal(m.target,maze.exits[0])
  assert.equal(m.chapter,6)
  if(mode==='story'){
    s.cycle=cycleAt(2400,mode);update()
    assert.equal(m.chapter,4)
    assert.equal(m.target,null,'do not expose an unknown refuge')
    s.survey.known.add(maze.hides[1]);update(4)
    assert.equal(m.target,null,'guidance selects by route, not straight line')
    s.cycle=cycleAt(2641,mode);update()
    assert.equal(m.chapter,6)
  }
  m.complete();m.complete();update()
  assert.equal(m.chapter,7)
  assert.equal(m.target,null)
  assert.equal(m.clues.length,new Set(m.clues).size)
  assert.equal(m.history.some(row=>row.number===4),mode!=='quick')
  assert.ok(m.history.every(row=>row.status==='Complete'))
  assert.equal(m.title,'Beyond the Walls')
  assert.match(m.ending,/Wake the next surveyor/)
  sectors.dispose()
}
{
  const {s,stock,world,mission:m,update,notices}=setup('story')
  s.film='intro'
  update(25)
  assert.equal(notices.length,0)
  s.film=null
  world.cfg.hints=false;update(60)
  assert.equal(notices.length,0)
  world.cfg.hints=true;update(23)
  assert.match(notices[0][0],/gate/)
  m.collect(stock[1])
  assert.equal(m.allow(0),null)
  m.read()
  assert.equal(m.chapter,1)
  s.health=30
  assert.match(m.help(),/injuries/)
  s.nest=true
  assert.match(m.retry,/nest/)
  s.nest=false;s.meds=0
  assert.match(m.retry,/medical/)
  assert.ok(m.guide.every(row=>row.title&&row.text))
}
for(const mode of ['exploration','normal','endless']){
  const {mission:m,signal}=setup(mode)
  assert.equal(m.chapter,0)
  assert.equal(m.allow(2),null)
  for(const i of [2,1,0])signal(i)
  assert.equal(m.target===null,mode==='endless')
}
console.log('Mission transitions, puzzle targets, hints, optional nights, finale and unrestricted modes passed.')
