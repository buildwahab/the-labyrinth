// Complete input replays against the game simulation and its real colliders.
// Run from the project root. Pass one or more mode names or mode/seed pairs
// to focus a run. Use --extended for extra seeds, --trace for checkpoints.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import * as T from 'three'
import {createGuidance} from '../src/guidance.js'
import {createMaze} from '../src/maze.js'
import {createNature} from '../src/nature.js'
import {buildArchitecture} from '../src/architecture.js'
import {createProps} from '../src/props.js'

// Only GPU texture decoding, DOM drawing and audio output are stubbed.
globalThis.fetch=async path=>new Response(await readFile(path))
T.TextureLoader.prototype.loadAsync=async()=>new T.Texture()
const ctx=new Proxy({measureText:t=>({width:t.length*12}),createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}})},
  {get:(target,k)=>target[k]??(()=>{})})
const element=()=>({
  getContext:()=>ctx,querySelector:()=>element(),querySelectorAll:()=>[],style:{},classList:{toggle(){},add(){},remove(){}},
  dataset:{},addEventListener(){},removeEventListener(){},appendChild(){},replaceChildren(){},firstChild:{style:{}}
})
const ui=new Map()
globalThis.document={createElement:element,getElementById(id){if(!ui.has(id))ui.set(id,element());return ui.get(id)},querySelector:element}
const {startRun}=await import('../src/run.js')
const has=opt=>process.argv.includes('--'+opt)
const trace=has('trace'),guide=!has('planner'),unassisted=has('unassisted')
const r=n=>Math.round(n*10)/10
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a))
const dt=1/60
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const where=p=>'('+p.x.toFixed(1)+', '+p.z.toFixed(1)+')'
const n=await createNature()

async function level(mode,seed){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(67,16/9,.055,650)
  const maze=createMaze(seed,mode)
  await buildArchitecture(scene,maze,n,2,camera)
  await n.decorate(scene,maze,2,camera)
  const props=createProps(scene,maze,n)
  const audio={play(){},update(){},drives(){}}
  const cfg={guidance:true,motion:false,hints:true}
  return {scene,nature:n,maze,props,audio,camera,mode,seed,quality:2,cfg,films:true}
}

async function play(mode,seed){
  const buildStart=performance.now(),world=await level(mode,seed)
  const {maze}=world,begin=performance.now()
  const {campaign}=maze
  const overnight=mode==='story'&&process.argv.includes('--overnight')
  let result,travel=0,lowest=100,injuries=0,kits=0,hunters=0,chasing=0,frames=0
  const timings=[],skips=[],puzzles=[]
  const s=startRun(world,reason=>{result=reason}),{p}=s
  const stream=[]
  let events=[]
  if(process.env.TAPE){
    const {action,turn}=s
    s.action=k=>{events.push(k);action(k)}
    s.turn=(x,y)=>{events.push([x,y]);turn(x,y)}
  }
  const bearing=createGuidance(world,s)
  // Survey the actual HUD route at 10 Hz. Restrict coverage to travel toward
  // the current mission objective, excluding optional detours and cover waits.
  let leg=null,estimated=0,walked=0,direct=0,stale=0
  const navigation={samples:0,found:0,occluded:0,legs:0}
  function sampleRoute(){
    bearing()
    if(!leg||!s.mission.target||s.film||s.nav.refuge||distance(s.mission.target,leg.dest)>.1)return
    navigation.samples++
    const mark=s.nav.waypoint
    if(!mark||s.nav.distance==null)return
    navigation.found++
    if(!maze.clear(p,mark,.33499))navigation.occluded++
    if(leg.at==null&&s.nav.distance>6){
      leg.at=travel
      leg.estimate=s.nav.distance
      leg.direct=distance(p,leg.dest)
    }
  }
  function arrive(){
    if(leg?.at!=null){
      const actual=travel-leg.at
      estimated+=leg.estimate
      direct+=leg.direct
      walked+=actual
      navigation.legs++
      if(trace)console.log('leg',leg.label,'straight',r(leg.direct),'plan',r(leg.estimate),'walked',r(actual))
    }
    leg=null
  }
  const loot=[],supplies=[...maze.supplies,...s.sectors.caches.filter(v=>v.nest)]
  let item=null
  function relayKit(signal){
    if(unassisted||!campaign||s.meds>=2)return
    const kit=maze.supplies.find(o=>!o.taken&&o.type==='med'&&distance(o,signal)<4)
    if(!kit)return
    item=null
    for(let i=0;i<240&&distance(p,kit)>2.23;i++){
      const angle=striking?Math.PI:face(kit)
      tick({forward:angle<.62?1:0})
    }
    if(/Medical kit/.test(s.interaction()?.[0])){
      s.action('KeyE')
      if(kit.taken){loot.push(['relay',r(s.elapsed)]);log('relay kit')}
    }
  }
  function scavenge(){
    if(!campaign||unassisted||!s.mission.stock||s.elapsed<50||p.climbing||striking)return null
    if(s.tunnel>.72&&!s.torch&&s.battery>8||s.tunnel<.24&&s.torch)s.action('KeyF')
    if(!item&&frames%12===0)item=supplies.find(o=>
      !o.taken&&!maze.terminals.some(t=>distance(o,t)<4)&&((o.nest||o.type==='med')&&s.meds<2||o.type==='stone'&&s.stones===0)&&
      distance(o,p)<13&&Math.abs(delta(o))<1.8&&maze.clear(p,o,.36))
    if(!item)return null
    if(distance(item,p)<2.46){
      if(/Medical kit|Pry open|stones/i.test(s.interaction()?.[0])){
        s.action('KeyE')
        if(item.taken){loot.push([item.type||'nest',r(s.elapsed)]);log('loot')}
      }
      item=null
    }else if(!maze.clear(p,item,.36))item=null
    return item
  }
  const encounters=[],stages=[],checkpoints=[]
  let lastLOS=-Infinity,los=0,damage=0,pursuits=0,lastPursuit=-Infinity,nextThrow=0
  let striking=null,until=0,turnUsed=false,guideSteps=0
  const close=(e,limit=25)=>e.y>-.5&&distance(p,e)<=limit&&maze.clear(
    {x:p.x,z:p.z,y:p.y+p.eye},{x:e.x,z:e.z,y:e.y+1.25},.02)
  const delta=goal=>wrap(p.yaw-Math.atan2(p.x-goal.x,p.z-goal.z))
  function face(goal){
    const amount=delta(goal)
    if(!turnUsed){
      s.turn(T.MathUtils.clamp(amount,-1.5*Math.PI*dt,1.5*Math.PI*dt),p.pitch)
      turnUsed=true
    }
    return Math.abs(delta(goal))
  }
  function defense(input){
    if(!campaign||unassisted||s.ended||s.film||p.climbing||p.underground)return
    const threats=s.enemies.filter(e=>e.state==='chase'&&!e.distracted&&close(e,8))
      .sort((a,b)=>distance(a,p)-distance(b,p))
    const hunter=threats[0]
    if(!hunter&&s.stones&&s.elapsed>=nextThrow&&!striking&&s.enemies.some(e=>
      e.state==='chase'&&close(e,19)&&distance(e,p)>11)){
      s.action('KeyQ')
      nextThrow=s.elapsed+52
      log('stone')
    }
    if(hunter&&s.flares>0&&s.flareCd<=0&&(threats.length>1||s.durability===0&&distance(hunter,p)<5.7)){
      s.action('KeyL');log('flare')
    }
    if(s.elapsed>=until){
      striking=null
      if(hunter&&s.durability>0&&s.guardCd<=0&&distance(hunter,p)<=4.2){
        striking=hunter
        until=s.elapsed+.8
      }
    }
    if(striking){
      const a=face(striking)
      input.forward=-.35
      input.sprint=false
      if(a<.36&&s.guardCd<=0&&s.durability>0){
        s.action('KeyB');until=s.elapsed+.34
        log('strike')
      }
    }
  }
  function state(){
    return [mode,seed,s.elapsed.toFixed(2)+'s',where(p),s.active.size+' relays',s.health+' HP',result||'',document.getElementById('notice').textContent].join(' ')
  }
  function log(label){if(trace)console.log(label,state())}
  function tick(input={}){
    const {x,z}=p,before=s.health
    if(s.film==='death')throw new Error('taken')
    defense(input)
    if(process.env.TAPE){stream.push([events,{...input}]);events=[]}
    s.tick(dt,input)
    turnUsed=false
    if(s.mission.chapter!==stages.at(-1))stages.push(s.mission.chapter)

    if(s.enemies.some(e=>e.state==='chase')){
      chasing+=dt
      if(s.elapsed-lastPursuit>3){pursuits++;log('pursuit')}
      lastPursuit=s.elapsed
    }
    const seen=s.enemies.filter(e=>close(e))
    if(seen.length){
      if(s.elapsed-lastLOS>3){
        encounters.push({at:r(s.elapsed),x:r(p.x),z:r(p.z),min:25,front:false})
        log('contact')
      }
      const encounter=encounters.at(-1)
      for(const e of seen){
        encounter.min=Math.min(encounter.min,r(distance(p,e)))
        if(Math.abs(delta(e))<.85)encounter.front=true
      }
      lastLOS=s.elapsed
      los+=dt
    }
    frames++
    travel+=Math.hypot(p.x-x,p.z-z)
    if(guide&&frames%6===1)sampleRoute()
    if(s.health<before){injuries++;damage+=before-s.health;log('injury')}
    lowest=Math.min(lowest,s.health)
    hunters=Math.max(hunters,s.enemies.length)
    if(!unassisted&&s.health>0&&s.health<=55&&s.meds>0&&!s.film&&!s.ended){
      const meds=s.meds
      s.action('KeyG')
      if(s.meds<meds)kits++
    }
    if(mode==='exploration')assert(!s.enemies.length&&!s.cycle.night,'unexpected pursuit in exploration')
    if(mode==='endless')assert(!s.cycle.canEscape&&!s.escaped,'unexpected extraction in endless')
    if(!s.film&&!s.ended&&!p.underground&&!p.climbing&&p.y<.03&&!maze.clear(p,p,.328))
      assert.fail('embedded '+state())
  }
  function skip(){
    if(!s.film)return
    const kind=s.film
    skips.push(kind)
    s.action('KeyE')
    for(let i=0;i<60&&s.film===kind&&!s.ended;i++)tick()
    assert(s.film!==kind||s.ended,'film skip failed '+kind+' '+state())
  }
  function use(target){
    for(let i=0;i<60&&face(target)>.2;i++)tick()
    if(s.film==='death')throw new Error('taken')
    s.action('KeyE')
    tick()
  }

  // The pathfinder only supplies steering goals. Every metre still uses the
  // normal movement, acceleration, stamina, gates and creature update path.
  function go(dest,radius,label){
    assert(dest,'missing destination '+label+' '+state())
    let path=[],lastDistance=Infinity,progressAt=s.elapsed
    leg={dest,label}
    let nextPlan=0
    for(let i=0;i<60*720;i++){
      if(s.escaped||s.film==='escape')return arrive()
      if(s.film==='death')throw new Error('taken')
      if(s.ended)assert.fail('run ended en route to '+label+' '+state())
      const d=distance(p,dest)
      if(d<radius){log(label);return arrive()}
      if(d<lastDistance-1){lastDistance=d;progressAt=s.elapsed}
      if(s.elapsed-progressAt>140)assert.fail('stalled en route to '+label+' '+where(dest)+' '+state())
      while(path.length>1&&distance(p,path[0])<.55)path.shift()
      // Keep a visible intermediate target as distant shutters cycle.
      // Otherwise two routes of similar length can reverse every few steps.
      if(s.elapsed>=nextPlan && (!path[0]||!maze.clear(p,path[0],.36))){
        path=maze.path(p,dest)
        nextPlan=s.elapsed+1
      }
      while(path.length>1&&distance(p,path[0])<.55)path.shift()
      let goal=path[0]
      if(d<7&&maze.clear(p,dest,.33))goal=dest
      if(guide&&s.nav?.waypoint&&!s.nav.refuge&&s.mission.target&&
        distance(s.mission.target,dest)<.1&&distance(p,s.nav.waypoint)>.8){
        if(maze.clear(p,s.nav.waypoint,.34)){
          goal=s.nav.waypoint
          guideSteps++
        }else stale++
      }
      goal=scavenge()||goal
      const angle=goal&&!striking?face(goal):Math.PI
      tick({forward:angle<.62?1:0,sprint:angle<.34&&d>2.85})
    }
    assert.fail('timeout going to '+label+' '+state())
  }
  function challenge(idx){
    for(let i=0;i<6;i++){
      const task=s.sectors?.challenge(idx)??s.challenge
      if(!task)return
      puzzles.push(task.label)
      if(['rotate','compress'].includes(task.kind)){
        go(task.entry,.65,task.label)
        let safe=0
        for(let i=0;i<60*65;i++){
          safe=s.sectors.ready(task.kind)?safe+1:0
          if(safe>1&&p.stamina>.43&&Math.abs(delta(task.exit))<.28&&s.challenge.crossing)break
          if(!striking)face(task.exit)
          tick()
        }
        assert(s.sectors.ready(task.kind),'missing safe window '+task.kind+' '+state())
        log('cross')
        for(let i=0;i<60*12&&!s.sectors.completed.has(task.kind);i++){
          const angle=striking?Math.PI:face(task.exit)
          tick({forward:angle<.6?1:0,sprint:true})
          if(s.film==='death')throw new Error('taken')
        }
        assert(s.sectors.completed.has(task.kind),'crossing failed '+task.kind+' '+state())
        checkpoints.push(r(s.elapsed))
        continue
      }
      go(task.target,task.kind==='machine'?2.2:task.label==='Fuse platform'?2.79:2.41,task.label)
      if(task.kind==='machine'){
        // Face the pump before committing. The light can change during the turn.
        for(let i=0;i<60*20;i++){
          if(face(task.target)<.2&&s.sectors.ready('machine'))break
          tick()
        }
      }
      use(task.target)
      if(p.climbing){
        for(let i=0;i<120&&p.climbing;i++)tick()
        assert(!p.climbing&&p.y>.1,'climb failed '+state())
        use(task.target)
      }
      tick()
      checkpoints.push(r(s.elapsed))
    }
    assert.fail('challenge not resolved '+state())
  }
  function attempt(){
    skip()
    assert.equal(s.active.size,0)
    assert(distance(p,maze.spawn)<.01,'first frame must start inside the glade')
    if(campaign){
      assert.equal(maze.activeExit,0)
      assert(!s.mission.radio&&!s.mission.stock,'radio and supply should start incomplete')
      assert.equal(s.mission.allow(0),null)
      assert.equal(s.mission.target,maze.gate)
      // Keep the optional detour in the long regression for comparability.
      if(!has('direct')){
        go(maze.radio,2.28,'radio')
        use(maze.radio)
        assert(s.mission.radio,'failed radio '+state())
        const supply=maze.supplies.find(o=>distance(o,{x:1.2,z:-27})<1)
        go(supply,1.9,'supply')
        assert(s.mission.stock&&supply.taken,'failed automatic pickup '+state())
        use(supply)
      }
      assert(s.mission.allow(1),'signal order must be enforced')
    }
    if(mode!=='endless')go({x:0,z:-36},1.3,'gate approach')
    if(has('negative')&&campaign&&mode!=='quick'){
      go(maze.terminals[0],3.1,'premature signal')
      use(maze.terminals[0])
      assert(!s.active.size&&s.mission.chapter===2,'bypassed the crossing requirement')
      assert(!maze.path(p,maze.exits[0]).length,'early extraction')
      log('signal blocked')
    }
    if(campaign||mode==='exploration'){
      for(const i of [0,1,2]){
        if(campaign)challenge(i)
        const signal=maze.terminals[i]
        go(signal,3.16,'signal '+(i+1))
        use(signal)
        assert(s.active.has(i),'signal '+(i+1)+' failed '+state())
        timings.push(+s.elapsed.toFixed(1))
        relayKit(signal)
        if(i===0&&overnight){
          go({x:0,z:-66},1.4,'return gate')
          go({x:-35,z:31},1,'clearing cover')
          const charted=s.survey.visited.size
          let nightTicks=0
          while(s.elapsed<1335&&!s.ended&&!s.film){
            tick({crouch:true})
            if(s.cycle.night){
              nightTicks++
              assert(!s.cycle.canEscape&&s.mission.chapter===4&&s.active.has(0))
            }
          }
          assert.equal(nightTicks,300*60)
          assert.equal(s.cycle.day,2)
          assert.equal(s.mission.chapter,3)
          assert(s.mission.stock&&s.survey.visited.size>=charted&&s.active.has(0))
          assert(s.mission.history.some(c=>c.number===4&&c.status==='Complete'))
          console.log('Full Story lockdown passed, 18000 night ticks. Signal, routes, supply and chapter resumed on day two.')
          go({x:0,z:-36},1.3,'re-enter')
        }
      }
      const goal=maze.exits[0]
      go(goal,2.8,'exit')
      assert(s.escaped,'runner did not escape '+state())
      assert(s.cycle.day===(overnight?2:1)&&!s.cycle.night,'missed the first extraction window '+state())
      for(const other of maze.exits.slice(1))
        assert.equal(maze.path(maze.spawn,other).length>0,!campaign,'unexpected secondary exit state')
      skip()
      if(campaign){
        assert.deepEqual(skips,['intro','escape'])
        assert.equal(s.mission.chapter,7)
        assert.deepEqual(puzzles,mode==='quick'?[]:['Rotor crossing','Compression crossing','Fuse platform','Capacitor','Inlet valve','Drain valve'])
      }
      assert(s.ended&&result==='Escaped'&&s.score>0,'final outcome '+state())
    }else{
      assert.equal(mode,'endless')
      assert.equal(maze.activeExit,-1)
      go({x:0,z:-21},1.1,'inside clearing')
      while(!s.cycle.night&&!s.ended&&!s.film&&s.elapsed<1800)tick()
      assert(s.cycle.night,'missing endless night '+state())
      // Remain exposed until the pack depletes the last medical kit.
      for(let i=0;i<60*180&&!s.ended&&!s.film;i++)tick()
      assert(hunters>0,'night patrol did not emerge')
      assert(!s.escaped)
      for(const goal of maze.exits)assert(!maze.path(maze.spawn,goal).length,'endless exit open')
      assert.equal(s.film,'death','expected an exposed player to be caught')
      skip()
      assert(s.ended&&result==='Taken','death should conclude the run')
    }
  }
  let error
  try{attempt()}
  catch(ex){
    if(s.film==='death'){
      skip()
      assert.equal(result,'Taken')
      if(!unassisted)error=new Error('taken '+state(),{cause:ex})
    }else error=ex
  }
  assert.equal(s.stats.kits,kits)
  assert.equal(s.stats.damage,damage)
  assert(Math.abs(s.stats.chase-chasing)<.05,'chase counter drift')
  assert.equal(navigation.occluded,0,'fresh waypoint occluded')
  if(s.ended){
    assert(['S','A','B','C','D','—'].includes(s.rank)&&Number.isInteger(s.score)&&s.score>=0)
    if(unassisted)assert(!kits&&!s.stats.stones&&!s.stats.strikes&&!s.stats.flares)
    if(s.escaped&&campaign){
      assert.deepEqual(stages,overnight?[1,2,3,4,3,5,6,7]:[1,2,3,5,6,7])
      if(mode!=='quick')for(const key of ['rotate','compress','climb','machine','flood'])
        assert(s.sectors.completed.has(key),'incomplete hazard '+key)
    }
  }
  const simMs=performance.now()-begin
  if(process.env.TAPE){
    const {writeFileSync}=await import('node:fs')
    writeFileSync(process.env.TAPE,JSON.stringify(stream))
  }
  const report={mode,seed,timings,puzzles,seconds:+s.elapsed.toFixed(1),meters:Math.round(travel),
    lowest,injuries,damage,kits,hunters,pursuit:r(chasing),pursuits,contacts:encounters.length,
    facing:encounters.filter(c=>c.front).length,los:r(los),stats:s.stats,
    remaining:{health:s.health,meds:s.meds,durability:s.durability,flares:s.flares,stones:s.stones,cells:s.cells},
    rank:s.rank,score:s.score,stages,checkpoints,loot,guideSteps,skips,result:result||'Incomplete',
    navigation:{...navigation,coverage:navigation.samples?r(100*navigation.found/navigation.samples):null,
      direct:r(direct),estimated:r(estimated),walked:r(walked),stale},
    setupMs:Math.round(begin-buildStart),tickUs:Math.round(simMs*1000/frames)}
  s.dispose()
  const restart=startRun(world,()=>assert.fail('unexpected outcome on restart'))
  assert.equal(restart.active.size,0)
  assert.equal(restart.elapsed,0)
  assert.equal(restart.health,100)
  assert(maze.supplies.every(o=>!o.taken),'supply not restored')
  assert(distance(restart.p,maze.spawn)<.01)
  restart.dispose()
  if(trace)console.log(JSON.stringify(encounters))
  console.log(JSON.stringify(report))
  if(error)throw error
}
const selected=process.argv.slice(2).filter(k=>!k.startsWith('--'))
const runs=selected.length?selected:['story','quick','daily/2026-08-20','nightmare','endless','exploration']
if(process.argv.includes('--extended'))runs.push('story/BOREAL','quick/CEDAR','daily/2026-08-21','nightmare/ORBIT')
let failed=0
for(const name of runs){
  const [mode,seed='DELTA']=name.split('/')
  try{await play(mode,seed)}
  catch(error){console.error(name,error.stack);failed++}
}
if(failed)process.exitCode=1
