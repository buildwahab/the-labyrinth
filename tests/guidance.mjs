import assert from 'node:assert/strict'
import {createMaze} from '../src/maze.js'
import {createGuidance} from '../src/guidance.js'
import {makeSurvey} from '../src/survey.js'

function fixture(maze,p,target){
  const world={maze,cfg:{guidance:true}}
  const s={cycle:{night:false},elapsed:0,mission:{target,label:'Test'},survey:{},p}
  const bearing=createGuidance(world,s)
  const update=()=>{
    s.elapsed+=.05
    const out=bearing()
    const nav=s.nav
    assert.equal(nav,s.survey.navigation)
    if(nav.distance!==null){
      let a=s.p,n=0
      assert(nav.path.length>0)
      for(const b of nav.path){
        assert(maze.clear(a,b,.33499))
        n+=Math.hypot(a.x-b.x,a.z-b.z)
        a=b
      }
      assert(Math.abs(n-nav.distance)<.001)
    }
    return out
  }
  return {s,world,update}
}

const maze=createMaze('DELTA','story')
const {world,s,update}=fixture(maze,{...maze.spawn,yaw:0},maze.gates[0])
assert.equal(update(),'Continue straight')
assert(s.nav.distance<s.nav.straight)
world.cfg.guidance=false
assert.equal(update(),'')
assert.equal(s.nav.distance,null)
world.cfg.guidance=true
s.cycle.night=true
s.p.yaw=Math.PI/2
assert.equal(update(),'Turn right')
assert(s.nav.night)
s.p.yaw=-Math.PI/2
assert.equal(update(),'Turn left')
s.p.yaw=Math.PI
assert.equal(update(),'Turn around')
s.p.underground=true
assert.equal(update(),'')
assert.equal(s.nav.distance,null)

const start={x:0,z:5},end={x:0,z:-5}
let closed=true
const fake={
  clear(a,b,r){return !closed||a.x>1||b.x>1||a.z*b.z>0},
  path(){return [{x:3,z:4},{x:3,z:-4},end]}
}
const detour=fixture(fake,start,end)
detour.update()
detour.s.elapsed=62
// A missing permanent route must not clear the valid live route for 80 seconds.
detour.update()
assert(detour.s.nav.distance>detour.s.nav.straight)
closed=false
detour.update()
assert.equal(detour.s.nav.distance,10)
closed=true
detour.update()
assert(detour.s.nav.distance>10)
detour.s.challenge={crossing:true,target:end}
assert.match(detour.update(),/Wait/)
assert.equal(detour.s.nav.distance,null)
assert.deepEqual(detour.s.nav.waypoint,end)
closed=false
assert.equal(detour.update(),'Continue straight')

// The vertical slice's moving shutter isolates the destination while closed.
const corridor=createMaze('lane','story',true)
const run=fixture(corridor,{x:0,z:-10},{x:0,z:-30})
const states=new Set()
for(let i=0;i<500;i++){
  corridor.update(.05)
  run.update()
  states.add(run.s.nav.distance==null?'blocked':'open')
}
assert.equal(states.size,2)
// A right-angle bend with a destination hidden directly behind the wall.
const turn=fixture({
  clear(a,b){return a.x===b.x||a.z===b.z},
  path(){return [{x:0,z:0},{x:8,z:0}]}
},{x:0,z:8,yaw:0},{x:8,z:0})
assert.equal(turn.update(),'Take the next right')
turn.s.p.z=0
assert.equal(turn.update(),'Turn right')
turn.s.p.yaw=-Math.PI/2
assert.equal(turn.update(),'Continue straight')

const platform=fixture({
  clear(a,b){return a.x>=1.5},
  path(){return []}
},{x:0,z:0,y:1.62,yaw:-Math.PI/2},{x:7,z:0})
assert.equal(platform.update(),'Step down to continue')
assert.equal(platform.s.nav.waypoint,null)
platform.s.p.x=1.8
assert.equal(platform.update(),'Continue straight')

// The closest refuge by air is behind a long partition. The second hatch
// is directly ahead until a shutter closes between planner revisions.
const near={x:3,z:0},ahead={x:0,z:-12},far={x:0,z:40}
let gate=true,searches=0
const room={
  mode:'story',hides:[far,near,ahead],
  clear(a,b){
    if(b.z===-12)return gate
    return a.x===b.x||a.z===b.z&&a.z===14
  },
  path(a,b){
    searches++
    if(b===near)return [{x:0,z:14},{x:3,z:14},near]
    if(b===ahead)return [{x:1,z:-12}]
    return []
  }
}
const chase=fixture(room,{x:0,z:0,yaw:0},far)
const enemy={state:'chase'}
chase.s.enemies=[enemy]
chase.s.cycle.night=true
assert.equal(chase.update(),'Refuge ahead')
assert.equal(chase.s.nav.refuge,ahead)
assert.equal(chase.s.nav.distance,12)
assert.match(chase.s.nav.advice,/hatch/)
assert.equal(chase.s.mission.target,far)
for(let i=0;i<120;i++)chase.update()
assert.equal(searches,1,'stationary players should reuse their route')
gate=false
assert.match(chase.update(),/Refuge.*Turn around/)
assert.equal(chase.s.nav.refuge,near)
assert.equal(chase.s.nav.distance,31)
chase.s.vaultCooldown=chase.s.elapsed+28
chase.update()
assert.equal(chase.s.nav.refuge,null)
assert.match(chase.s.nav.advice,/locked/)
chase.s.vaultCooldown=0
chase.s.mode='nightmare'
chase.update()
assert.equal(chase.s.nav.refuge,null)
chase.s.mode='quick'
chase.world.cfg.guidance=false
assert.equal(chase.update(),'')
assert.equal(chase.s.nav.refuge,null)
chase.world.cfg.guidance=true
enemy.state='search'
chase.update()
assert.equal(chase.s.nav.label,'Test')
assert.equal(chase.s.nav.advice,'')
chase.s.active=new Set([0,1,2])
chase.s.mission.target=null
chase.update()
assert.equal(chase.s.nav.refuge,near)
chase.s.p.underground=true
assert.equal(chase.update(),'')
assert.equal(chase.s.nav.refuge,null)

// Walk a real route through the generated map while its shutters change.
const hunt=fixture(maze,{...maze.terminals[1],yaw:0},maze.exit)
hunt.s.enemies=[{state:'chase'}]
for(let i=0;i<1600;i++){
  const {p,nav}=hunt.s
  maze.update(.05,false,p)
  const cue=hunt.update()
  assert(nav.refuge&&nav.distance!==null)
  if(nav.distance<2.5){
    assert.equal(cue,'Enter the refuge')
    break
  }
  const dx=nav.waypoint.x-p.x,dz=nav.waypoint.z-p.z
  const k=Math.min(1,.29/Math.hypot(dx,dz))
  p.yaw=Math.atan2(-dx,-dz)
  maze.move(p,dx*k,dz*k,.335)
}
assert(hunt.s.nav.distance<2.5)

// Exercise the chart's actual drawing instructions without a GPU. Two
// surveyed patches divided by unknown ground must not show a route across it.
const strokes=[]
const ctx=new Proxy({
  stroke(path){if(this.strokeStyle==='#8ddcfc')strokes.push(path.points)},
  createRadialGradient:()=>({addColorStop(){}})
},{get:(object,key)=>object[key]??(()=>{})})
globalThis.Path2D=class{
  points=[]
  lineTo(x,z){this.points.push({x,z})}
  moveTo(x,z){this.points.push({x,z})}
  arc(){} closePath(){}
}
const element=()=>({
  style:{},children:[],lastElementChild:{},setAttribute(k,v){this[k]=v},
  replaceChildren(...children){this.children=children},
  focus(){document.activeElement=this}
})
const dom=new Map()
const el=id=>{
  if(!dom.has(id))dom.set(id,element())
  return dom.get(id)
}
globalThis.document={getElementById:el,createElement:element}
el('atlas').querySelector=q=>q==='canvas'?{getContext:()=>ctx,width:1440,clientWidth:600}:el('meter')
const chart=makeSurvey(corridor)
const here={x:0,z:5,yaw:0}
chart.navigation={night:true,enabled:true,label:'Refuge',turn:'Continue straight',
  distance:55,path:[{x:0,z:-50}],refuge:{x:0,z:-50}}
chart.visit({x:0,z:-50})
chart.visit(here)
chart.open(true)
assert.equal(document.activeElement,el('fold'))
chart.draw(here)
assert.equal(el('chartCoords').textContent,'Facing North · 0°')
assert.equal(el('surveyDirection').textContent,'Refuge · Continue straight')
assert.equal(el('routeToggle').disabled,false)
assert(strokes[0].length>2&&strokes[0].every(v=>v.z>-20))
el('routeToggle').onclick()
assert.equal(el('routeToggle')['aria-pressed'],'false')
assert.equal(el('surveyDirection').textContent,'Route hidden')
assert.equal(strokes.length,1)
el('routeToggle').onclick()
chart.navigation.enabled=false
corridor.update(.1)
chart.draw(here)
assert.equal(el('routeToggle').disabled,true)
assert.equal(el('routeToggle')['aria-pressed'],'false')
assert.equal(el('surveyDirection').textContent,'Enable guidance in Settings')
delete globalThis.document
delete globalThis.Path2D
console.log('Turn guidance, moving walls, timed gates, reachable refuge assistance and surveyed-only night routes passed')
