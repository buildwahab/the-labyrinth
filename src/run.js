import {equippedLabel} from './inventory.js'
import {defense} from './defense.js'
import {startStats,observe,assess} from './assessment.js'
import {createMission} from './mission.js'
import {createSectors} from './sectors.js'
import {createFilm} from './film.js'
import {createGuidance} from './guidance.js'
import * as T from 'three'
import {cycleAt} from './cycle.js'
import {createPack,createHatches} from './pack.js'
import {createView} from './view.js'
import {createPlayer} from './survival.js'
import {distance} from './props.js'
import {$,fmt,makeSurvey} from './interface.js'
const {clamp,lerp,damp}=T.MathUtils
const pi=Math.PI
const look=(a,b)=>Math.atan2(a.x-b.x,a.z-b.z)
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a))
const smooth=x=>x*x*(3-2*x)
const moving=w=>w.moving
const nearest=(p,points)=>points.reduce((a,b)=>distance(p,a)<=distance(p,b)?a:b)
const labelFor=t=>['North','East','South','West'][Math.round(Math.atan2(t.x,-t.z)*2/pi+4)%4]
const motionName={slide:'Sliding wall',rotate:'Pivot',compress:'Compression',gate:'Gate',exit:'Airlock'}

// Measure distance to the concrete face, not to the centre of a long wall.
function clearance(p,w){
  const x=p.x-w.x,z=p.z-w.z,c=Math.cos(w.angle),s=Math.sin(w.angle)
  return Math.hypot(Math.max(0,Math.abs(c*x-s*z)-w.w/2),Math.max(0,Math.abs(s*x+c*z)-w.d/2))
}
function direction(p,w){
  const a=wrap(look(p,w)-p.yaw)
  return Math.abs(a)<pi/4?'ahead':Math.abs(a)>3*pi/4?'behind':a>0?'left':'right'
}

export function startRun(world,onEnd){
  const {maze,avatar,props,audio,camera,mode}=world
  maze.reset();props.reset()
  const campaign=!!maze.campaign&&mode!=='exploration',endless=mode==='endless'
  const films=!!(world.rigs||world.films)
  const reduced=()=>!!world.cfg?.motion
  audio.drives?.([],maze.spawn)
  const p=createPlayer(maze),peaceful=mode==='exploration',pack=createPack(maze,mode)
  const view=createView(world)
  const hatches=world.scene&&!peaceful?createHatches(world.scene,pack):null
  const cycle=maze.cycle=cycleAt(0,mode)
  const damage={easy:18,quick:20,hard:36,nightmare:30,story:22,daily:22}[mode]||28
  const limited=campaign||endless
  const batteryLife={easy:360,hard:145,nightmare:88,story:135,daily:135,endless:135,quick:150}[mode]||180
  const survey=makeSurvey(maze),active=new Set(),panels=maze.walls.filter(moving)
  const gates=maze.gates||[maze.gate],exits=maze.exits||[maze.exit]
  survey.open?.(false)
  const s={p,mode,campaign,equipped:peaceful?'stone':'tool',vaultCooldown:0,stoneReadyAt:0,briefing:false,film:null,filmTime:0,enemy:null,enemies:pack.enemies,pack,elapsed:0,active,survey,cycle,peaceful,
    cameraDistance:world.cfg?.distance??3.75,health:100,battery:100,cells:mode==='easy'?2:1,
    meds:mode==='easy'?3:damage>=36?1:2,hit:0,ended:false,torch:false,third:false,free:false,slow:false,night:0,shake:0,pressure:0,stones:5,roll:0,fov:68,hideTime:0,marker:null,score:0,escaped:false}
  Object.assign(s,{stats:startStats(),tool:'spear',guardCd:0,flareCd:0,durability:mode==='nightmare'?2:3,flares:1})
  if(limited)Object.assign(s,{meds:1,cells:0,stones:mode==='nightmare'?2:3})
  const monitor=observe(s,maze)
  const recent=new Set(),nearbyScratch=[],local=[]
  let timeError=0
  let releaseAt=0,escapeGrace=0,discovery=false,collisionGrace=0,pushCooldown=0
  let nextStep=0,head=0,impact=0,climb=null,msgUntil=0
  let immunity=0,lastAlert=-10,openMap=false,fly=null,stepLen=0
  const play=(...args)=>audio.play(...args)
  const tip=(str,secs=3)=>{
    if(!str)return
    msgUntil=s.elapsed+secs;$('notice').textContent=str
  }
  $('atlas').hidden=true;$('notice').textContent=''
  const mission=s.mission=createMission(world,s,tip)
  const help=()=>mission.help()
  const sectors=s.sectors=mode==='normal'?null:createSectors(world,s,tip)
  const film=films?createFilm(world,s,tip):null
  if(world.rigs)film?.prepare()
  const bearing=createGuidance(world,s)
  function refresh(dt=0){
    s.challenge=campaign?sectors?.challenge(active.size):null
    mission.update(dt)
  }
  function begin(kind){
    s.film=kind;s.filmTime=0
    if(openMap){openMap=false;survey.open(false)}
    s.free=false
    film.begin(kind)
  }
  function dismiss(){
    msgUntil=0
    $('notice').textContent=''
    if(s.briefing){s.briefing=false;audio.silenceVoice?.()}
  }
  function wake(narrate=false){
    s.film=null
    if(narrate){
      s.briefing=true
      audio.narrate?.()
    }
    if(world.cfg?.hints!==false)tip(world.mobile?'Left stick to move · Swipe to look':'WASD to move · Mouse to look · Shift to sprint',4)
    refresh()
  }
  function skip(natural=false){
    if(!s.film||s.ended)return
    if(s.film==='intro')return wake(natural)
    finish(s.escaped?'Escaped':'Taken')
  }
  if(campaign&&films)begin('intro')
  else wake()
  const gesture=k=>{world.hands?.action(k,s);avatar?.action?.(k,s)}
  const tools=defense(world,s,tip,gesture)
  function refill(){
    if(!s.cells)return false
    s.battery=100;s.cells--;s.stats.cells++
    play('battery');tip('Fresh battery    ·    '+s.cells+' spare',2)
    return true
  }
  function interaction(){
    if(p.climbing)return
    if(p.underground){
      if(distance(p,s.marker)<2.35)return ['Return to the surface',exitVault]
      return
    }
    if(campaign&&!mission.radio&&distance(p,maze.radio)<2.75)return ['Read the receiver',()=>{
      props.beacon?.color.set(0x63fadd)
      play('terminal',maze.radio);mission.read()
    }]
    const sectorAction=sectors?.interaction()
    if(sectorAction)return sectorAction
    const ledge=sectors?.platform
    if(ledge&&active.has(0)&&sectors.challenge(1)&&distance(p,ledge)<3.05&&p.y<1.51)
      return ['Climb to the fuse',()=>ascend(ledge)]
    for(const [i,t] of maze.terminals.entries())if(!active.has(i)&&distance(p,t)<3.5){
      const blocked=campaign?(mission.allow(i)||sectors.challenge(i)?.objective):null
      if(blocked)return ['Inspect signal 0'+(i+1),()=>tip(blocked,4)]
      return ['Activate signal 0'+(i+1),()=>{
        active.add(i)
        if(i===1&&limited){
          s.tool='pipe'
          s.durability=mode==='nightmare'?3:4
        }
        props.lights[i].color.set(0x67ffe1)
        play('terminal',t)
        pack.relay(t)
        mission.signal(i)
        if(endless){
          s.meds=Math.min(2,s.meds+1);s.cells=Math.min(2,s.cells+1)
          tip('Relay restored    ·    Kit and battery recovered',4)
        }
      }]
    }
    for(const h of maze.hides)if(distance(p,h)<2.5&&s.vaultCooldown<=s.elapsed)return ['Descend into refuge',()=>{
      play('hide',h);s.marker=h;p.underground=true;s.hideTime=24
      Object.assign(p,{x:h.x,z:h.z,y:-7,yaw:0,pitch:0})
      props.vault.position.set(h.x,-7,h.z)
      props.vault.visible=true
      s.third=false
      tip('Refuge    ·    Air supply 24 s    ·    Ladder behind you',5)
    }]
    for(const o of maze.supplies||[]){
      if(o.taken||Math.abs(p.x-o.x)>2.6||distance(p,o)>2.6||!maze.clear(p,o,.06))continue
      return [caseLabel(o),()=>hasSpace(o)?collect(o):tip('Pack full   ·   Leave this case for later',2)]
    }
    for(const o of maze.obstacles)if(o.climbable&&distance(p,o)<Math.max(o.w,o.d)*.65+1.25&&p.y<o.h-.1)
      return ['Climb',()=>ascend(o)]
  }
  const caseLabel=o=>o.type==='med'?'Medical kit':o.type==='cell'?'Spare battery':limited?'Two stones':'Three stones'
  const hasSpace=o=>!limited||(o.type==='med'?s.meds<2:o.type==='cell'?s.cells<2:s.stones<5)
  function collect(o){
    o.taken=true;mission.collect(o)
    if(o.type==='med')s.meds++
    if(o.type==='stone')s.stones=limited?Math.min(s.stones+2,5):s.stones+3
    if(o.type==='cell'){s.cells++;if(!s.battery)refill()}
    play('supply',o);tip(caseLabel(o)+' collected',2)
  }
  function ascend(o){
    climb={x:p.x,y:p.y,z:p.z,target:o,t:0}
    p.climbing=true;play('climb')
  }
  function exitVault(){
    props.vault.visible=false
    Object.assign(p,{...s.marker,y:0,underground:false})
    s.vaultCooldown=s.elapsed+28;escapeGrace=2
    play('hide');tip('Back on the surface')
  }
  function action(k){
    if(s.ended)return
    if(s.film){if(k==='KeyE'||k==='Space')skip();return}
    if(k==='KeyH'){
      $('show').checked=!$('show').checked
      $('show').oninput()
      $('hud').hidden=!$('show').checked
    }
    if(k==='KeyF'){
      if(!s.torch&&!s.battery&&!refill())return tip('Battery empty   ·   Find a green case')
      s.torch=!s.torch;play('torch');gesture(k)
    }
    if(k==='KeyG'&&!s.free){
      if(!s.meds)return tip('Out of kits   ·   Find a red case')
      if(s.health===100)return tip('Health full',1)
      s.health=Math.min(100,s.health+(limited?40:55));s.meds--;s.stats.kits++;play('heal');tip('Treated    ·   '+s.health+' HP',2)
    }
    if(k==='KeyP'&&world.internalCamera){
      s.free=!s.free
      if(s.free)fly={yaw:p.yaw,pitch:p.pitch,pos:camera.position.clone()}
      else {s.roll=0;s.fov=68}
      tip(s.free?'Free camera   ·   Space / C altitude    ·    Wheel lens':'Player camera')
    }
    if(mode==='exploration'){
      if(k==='KeyT')s.night=(s.night+1)%3
      if(k==='KeyB')s.slow=!s.slow
    }
    if(k==='KeyM'){openMap=!openMap;survey.open?.(openMap)}
    if(s.free)return
    if(k==='KeyE'||k==='Space'){
      const option=interaction()
      if(k==='Space'&&!option?.[0].startsWith('Climb'))return false
      if(k==='KeyE')dismiss()
      if(option){option[1]();gesture('KeyE');refresh()}
      return !!option
    }
    if(k==='KeyV'&&world.internalCamera&&!p.underground)s.third=!s.third
    if(limited&&!releaseAt&&(k==='KeyB'||k==='KeyL'))tools.action(k)
    if(k==='KeyQ'&&!p.climbing&&s.guardCd<1.95&&!p.underground&&s.stones&&s.elapsed>=s.stoneReadyAt){
      s.stones--;s.stats.stones++;s.stoneReadyAt=s.elapsed+2
      releaseAt=s.elapsed+.28;gesture(k)
    }
    if(k==='KeyX'&&p.grounded&&!p.underground){props.mark(p);play('chalk');gesture(k);tip('Chalk arrow placed',1.5)}
  }
  function conclude(won){
    s.escaped=won
    s.torch=false
    if(won)mission.complete()
    if(!films||won&&!campaign)return finish(won?'Escaped':'Taken')
    s.hit=0;audio.drives?.([],p)
    begin(won?'escape':'death')
  }
  function finish(reason){
    survey.open?.(false)
    audio.drives?.([],p)
    s.ended=true
    s.escaped=reason==='Escaped'
    s.score=Math.round(active.size*1000+survey.visited.size*12+(s.cycle.day-1)*800+(s.escaped?(mode==='nightmare'?4000:2000)+Math.max(0,1800-s.elapsed)*2+s.stones*60:0))
    if(limited||peaceful){
      const report=assess(s)
      s.rank=report.rank;s.score=report.points
    }
    play(s.escaped?'win':'death')
    onEnd(reason,s)
  }
  function tick(dt,input={}){
    if(s.ended)return
    if(s.film){
      s.filmTime+=dt
      if(s.film==='escape'){
        maze.update(dt*4/3,true,p,true,null)
        audio.drives?.(maze.nearby(p,26).filter(moving),p)
      }
      if(film.tick(dt))skip(true)
      return
    }
    if(s.free){
      const v=new T.Vector3(input.right||0,0,-(input.forward||0)).applyEuler(new T.Euler(fly.pitch,fly.yaw,0,'YXZ'))
      v.y+=(input.jump?1:0)-(input.crouch?1:0)
      fly.pos.addScaledVector(v,dt*(input.sprint?22:5))
      s.roll+=dt*(input.roll||0)
      input={}
    }
    if(s.slow)dt*=.22
    // Compensate tick rounding so an exact 60 Hz run crosses the phase at its boundary.
    const advance=dt-timeError,elapsed=s.elapsed+advance
    timeError=(elapsed-s.elapsed)-advance
    s.elapsed=elapsed
    const t=s.elapsed
    if(s.briefing&&t>=9.75)s.briefing=false
    const prev=s.cycle
    const c=s.cycle=maze.cycle=cycleAt(t,mode)
    if(prev.phase!==c.phase){
      if(c.phase==='sunset'){tip('Siren    ·    Escape gates closing in '+fmt(c.duration),6);play('sunset')}
      if(c.night){tip('Gates sealed · Stay quiet and move between refuges until sunrise',5);play('night')}
      if(c.phase==='day'){tip('Dawn    ·    Hunters withdrawing    /    Maze shifting',5);play('sunrise')}
    }
    if(c.phase==='sunset'&&prev.remaining>15&&c.remaining<=15){tip('Lockdown in 15 seconds',5);play('gate')}
    maze.update(dt,!endless&&active.size===3,p,c.closing,c)
    s.hit=Math.max(0,s.hit-dt*1.05)
    immunity=Math.max(0,immunity-dt)
    if(s.torch&&!peaceful){
      s.stats.usedLight+=dt
      s.battery=Math.max(0,s.battery-dt*100/batteryLife)
      if(!s.battery&&!refill()){s.torch=false;play('torch');tip('Light exhausted   ·   Find a green case')}
    }
    if(world.cfg?.hints!==false&&!discovery&&Math.max(Math.abs(p.x),Math.abs(p.z))>maze.radius+4){
      discovery=true
      tip('Blue hatches offer 24 seconds of cover. Return to the ladder for air.',5)
    }
    sectors?.update(dt)
    p.speedScale=s.terrainSpeed??1
    const ground=p.grounded
    p.update(dt,input)
    if(climb){
      climb.t=Math.min(1,climb.t+dt*1.3)
      const u=smooth(climb.t),f=smooth(Math.min(1,climb.t*1.55))
      p.x=lerp(climb.x,climb.target.x,u);p.z=lerp(climb.z,climb.target.z,u)
      p.y=lerp(climb.y,climb.target.h,f)
      if(climb.t===1){climb=null;p.climbing=false}
    }
    if(p.underground){
      p.x=clamp(p.x,s.marker.x-2.54,s.marker.x+2.54)
      p.z=clamp(p.z,s.marker.z-9.35,s.marker.z+1.55)
      if((s.hideTime-=dt)<=0)exitVault()
    }else {
      survey.visit(p)
      if(!p.climbing&&p.grounded&&p.y<.8&&!s.free)for(const o of maze.supplies||[]){
        if(!o.taken&&Math.abs(o.x-p.x)<=2&&distance(p,o)<=2&&hasSpace(o)&&maze.clear(p,o,.06))collect(o)
      }
    }
    if(!ground&&p.grounded)play('land')
    if(p.grounded&&p.speed>.45){
      stepLen+=p.speed*dt
      if(stepLen>nextStep){
        play(p.sprinting?'run':'step')
        nextStep=stepLen+(p.crouched?1.05:p.sprinting?1.88:1.42)
      }
    }
    head=damp(head,p.grounded?Math.min(p.speed,7):0,10,dt)
    if(releaseAt&&t>=releaseAt){
      releaseAt=0
      if(p.underground){s.stones++;s.stats.stones--}
      else props.throwStone(p)
    }
    props.step(dt,v=>{play('stone',v);pack.hear(v,42)})
    local.length=0
    for(const w of maze.nearby?maze.nearby(p,53,nearbyScratch):panels)if(w.moving)local.push(w)
    audio.drives?.(local,p)
    let motion=0,closest=24,preparing=22
    s.hazard=s.preparing=s.press=null
    s.pressure=0
    impact*=Math.exp(-dt*8)
    collisionGrace=Math.max(0,collisionGrace-dt)
    escapeGrace=Math.max(0,escapeGrace-dt)
    for(const w of local){
      const d=clearance(p,w)
      const attenuation=(1-clamp(d/29,0,1))**2
      if(w.warning>0&&d<preparing){
        preparing=d;s.preparing=w
        motion=Math.max(motion,.16*attenuation*(1+Math.sin(t*9)))
      }
      if(w.pressure>s.pressure&&!p.underground){
        s.pressure=w.pressure
        s.press=w
        motion=Math.max(motion,.65+.68*w.pressure)
      }
      if(w.active){
        recent.add(w)
        const compression=w.kind==='compress'
        motion=Math.max(motion,attenuation*(compression?1.25:1))
        if(d<closest){
          closest=d;s.hazard=w
        }
      }else if(recent.delete(w))impact=Math.max(impact,attenuation)
    }
    // A panel that pushes the runner onto a waiting Sentinel grants a
    // brief chance to sidestep. Standing beside a stationary panel does not.
    if((s.pressure>.42||closest<.55)&&p.push>dt*.35&&t>pushCooldown){collisionGrace=1.1;pushCooldown=t+5}
    if(p.underground){s.hazard=s.preparing=null;impact=0}
    s.shake=damp(s.shake,p.underground?0:motion,11,dt)
    refresh(dt)
    if(!endless&&c.canEscape&&active.size===3&&!p.underground&&
      exits.some((goal,i)=>(!campaign||i===0)&&distance(p,goal)<4))return conclude(true)
    tools.tick(dt)
    const contact=pack.update(dt,p,s.torch,c,s,immunity>0||collisionGrace>0||escapeGrace>0)
    s.enemies=pack.enemies
    monitor(dt)
    const nearestHunter=s.enemies.length?nearest(p,s.enemies):null
    s.enemy=nearestHunter
    if(s.enemies.some(e=>e.state==='chase')&&t-lastAlert>13&&!p.underground){
      lastAlert=t;play('alert',nearestHunter)
    }
    if(contact&&!immunity&&!collisionGrace&&!escapeGrace&&!p.underground){
      const before=s.health
      s.health=Math.max(0,s.health-(mode==='nightmare'&&!c.night?24:damage)-Math.min(20,3*(c.day-1)))
      s.stats.damage+=before-s.health
      s.hit=1;immunity=3.5;play('injury',contact)
      if(!s.health)return conclude(false)
      // A short stamina reserve lets a cornered survivor break contact.
      p.stamina=Math.max(p.stamina,.66)
      tip(s.meds?(world.mobile?'Injured · Pack → Medical kit':'Injured · Q → Medical kit'):'Injured   ·   Find a medical kit',2.8)
    }
    s.dark=peaceful?damp(s.dark||0,[0,.46,1][s.night],1.35,dt):c.dark
  }
  function turn(dx,dy){
    if(s.film)return
    const target=s.free?fly:p
    target.yaw-=dx;target.pitch=clamp(target.pitch-dy,-1.53,1.53)
  }
  // Only near, potentially visible actors pay for per-leg contact IK. Instances
  // reuse the same meshes and maps and keep their own joints through restarts.
  const frustum=new T.Frustum(),clip=new T.Matrix4(),bounds=new T.Sphere()
  function pose(dt){
    if(s.film)film.pose(dt)
    else {
      if(reduced())s.shake=0
      view(dt,s,stepLen,reduced()?0:head,reduced()?0:impact,fly)
      film?.approach?.()
    }
    sectors?.pose(dt)
    camera.updateMatrixWorld()
    frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse),camera.coordinateSystem)
    hatches?.update(dt)
    const pool=world.rigs||[]
    for(const rig of pool)rig.root.visible=false
    if(!p.underground)for(const e of s.enemies){
      const d=distance(e,camera.position)
      if(e.y< -3.5||d>(world.mobile?65:95))continue
      bounds.center.set(e.x,e.y+1,e.z);bounds.radius=4.5
      if(!frustum.intersectsSphere(bounds))continue
      if(d>14&&!s.free&&!maze.clear(camera.position,{x:e.x,y:e.y+1.5,z:e.z},0))continue
      while(pool.length<=e.slot){
        const rig=world.sentinel.create()
        rig.root.visible=false
        world.scene.add(rig.root);pool.push(rig)
      }
      const rig=pool[e.slot]
      rig.lod(d,world.mobile||world.quality===0)
      rig.root.visible=true
      rig.root.position.copy(e);rig.root.quaternion.copy(e.quaternion)
      const since=s.elapsed-(rig.last??-10)
      if(d<24||since<0||since>(world.mobile?.083:.05)){
        rig.update(Math.min(.12,since>.25||since<=0?dt:since),e.speed,s.elapsed,maze,e)
        rig.last=s.elapsed
      }
    }
    if(!s.film)world.hands?.update(dt,s,maze,camera)
    props.update?.(camera)
    audio.update(dt,camera,s.enemy,s.dark||0,s)
    if(!s.ended){hud();world.panels?.hud(s,world)}
  }
  function write(id,value){
    const el=$(id)
    if(el.textContent!==value)el.textContent=value
  }
  function hud(){
    $('atlas').hidden=!openMap
    if($('hud').hidden&&openMap){bearing();survey.draw(p,active,props.marks)}
    if($('hud').hidden)return
    const t=s.elapsed,c=s.cycle,enemy=s.enemy
    if(s.film)return
    write('timer',peaceful?fmt(t):fmt(Math.ceil(c.remaining)))
    write('period',peaceful?'Exploration':c.night?'Sunrise in':c.phase==='sunset'?'Lockdown in':'Sunset in')
    if($('period').dataset.phase!==c.phase)$('period').dataset.phase=c.phase
    $('damage').style.opacity=s.hit*.78+(s.health<=30?.2:0)
    $('stamina').firstChild.style.width=Math.round(p.stamina*100)+'%'
    write('vitals',peaceful?'':s.health+' HP'+(s.torch||s.battery<15?'  ·  Light '+Math.ceil(s.battery)+'%':''))
    const critical=String(s.health<=30)
    if($('vitals').dataset.critical!==critical)$('vitals').dataset.critical=critical
    write('items',p.underground?'Air '+Math.ceil(s.hideTime)+' s':equippedLabel(s,world.mobile))
    const w=s.hazard&&clearance(p,s.hazard)<4?s.hazard:s.preparing||s.hazard
    let warn=w?motionName[w.kind]+' '+direction(p,w.pivot||w)+(w.warning>0?' · '+Math.ceil(w.warning)+' s':''):''
    if(s.press){
      const {angle,pivot}=s.press,c=Math.cos(angle),sn=Math.sin(angle)
      const side=(p.x-pivot.x)*c-(p.z-pivot.z)*sn<0?-1:1
      const opening={x:pivot.x+side*8*c,z:pivot.z-side*8*sn}
      warn='Compression  ·  Escape '+direction(p,opening)
    }
    const threat=s.enemies.some(e=>e.state==='chase')?'Pursuit':enemy&&distance(enemy,p)<13?'Sentinel nearby':''
    write('threat',p.underground?'Concealed':[warn,threat].filter(Boolean).join('   /   '))
    const prompt=!s.free&&interaction(),climbing=prompt?.[0]?.startsWith('Climb')
    const button=climbing?(world.mobile?'Jump':'Space'):(world.mobile?'Use':'E')
    write('prompt',prompt?button+'  ·  '+prompt[0]:'')
    if(t>msgUntil)write('notice','')
    write('bearing',bearing())
    if(openMap)survey.draw(p,active,props.marks)
  }
  function dispose(){
    dismiss();tools.dispose();film?.dispose();sectors?.dispose()
    hatches?.dispose()
    survey.open?.(false)
    audio.drives?.([],p)
  }
  return Object.assign(s,{shaft:hatches?.prototype,action,pose,tick,turn,dispose,skip,interaction,help,dismiss})
}
