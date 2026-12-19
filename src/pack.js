import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {createEnemy} from './survival.js'

const range=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const ease=(t,a,b)=>T.MathUtils.smoothstep(t,a,b)
const count={exploration:0,easy:2,quick:4,story:6,daily:6,endless:6,normal:3,survival:3,hard:4,nightmare:8}
const snapshot=({x,z})=>({x,z})
const yaw=(a,b)=>Math.atan2(a.x-b.x,a.z-b.z)
const ground=new T.Euler(0,0,0,'YXZ')

// Choose actual cell centres. The north service shaft has a deterministic
// location for the first night. No hatch opens underneath a player or refuge.
function sites(maze,p,n){
  const candidates=maze.cells.filter(c=>range(c,p)>=11&&range(c,p)<240)
  const valid=c=>maze.clear(c,c,2.52)&&
    !maze.terminals.some(t=>range(t,c)<4)&&!maze.hides.some(t=>range(t,c)<4)
  const court=Math.max(Math.abs(p.x),Math.abs(p.z))<50
  const out=[]
  const north=candidates.find(c=>Math.abs(c.x)<.1&&Math.abs(c.z+62)<.1)
  if(court&&north&&valid(north))out.push(north)
  // A survivor who never opens an internal gate can still hear and see a
  // service shaft within the enclosure. Choose a clear paved bay.
  if(court&&Math.max(Math.abs(p.x),Math.abs(p.z))<30){
    const inner=[{x:0,z:-33},{x:33,z:0},{x:0,z:33},{x:-33,z:0}]
      .filter(c=>range(p,c)>11&&valid(c)&&maze.clear(c,p,.5))
      .sort((a,b)=>range(a,p)-range(b,p))
    if(inner[0])out.push({...inner[0],inner:true})
  }
  const cells=candidates.sort((a,b)=>range(a,p)-range(b,p))
  for(let round=0;round<2&&out.length<n;round++){
    for(const c of cells){
      if(out.length===n)break
      if(out.some(d=>range(d,c)<(round?12:22)))continue
      if(!round&&out.length===0&&!maze.clear(p,c,.46))continue
      if(!valid(c))continue
      out.push(c)
    }
  }
  return out
}

// A circuit starts at a junction, not at the player's coordinates. The
// creature changes course in response to sight, noise and relay signals.
function circuit(maze,h,slot,day){
  const cells=maze.cells.filter(c=>range(h,c)>12&&range(h,c)<72)
  cells.sort((a,b)=>range(a,h)-range(b,h))
  const route=[]
  for(let i=0;i<Math.min(5,cells.length);i++){
    route.push(cells[(i*7+slot+day-1)%cells.length])
  }
  route.push(h)
  return route
}

function lift(e,h,progress,rising){
  e.x=h.x;e.z=h.z
  e.y=-3.86*(1-progress)
  e.speed=1.84*Math.sin(Math.PI*progress)
  const curl=Math.sin(Math.PI*progress)
  ground.set((rising ? .45 : -.41)*curl,e.yaw+.17*curl,.11*curl,'YXZ')
  e.quaternion.setFromEuler(ground)
}

export function createPack(maze,mode){
  const capacity=count[mode]??3
  const campaign=['story','daily','quick','nightmare'].includes(mode)
  const modern=campaign||mode==='endless'
  const enemies=[],hatches=[],relays=[]
  const appeared=new Set()
  let night=false,elapsed=0,day=0,rest=0,dawn=0,lead=null
  const clearBay=c=>maze.clear(c,c,2.52)&&
    !maze.terminals.some(t=>range(t,c)<4)&&!maze.hides.some(t=>range(t,c)<4)

  const slots=Array.from({length:8},(_,i)=>i)
  const retiring=e=>e.state==='retreat'||e.state==='submerge'
  const moving=e=>!retiring(e)&&e.state!=='emerge'
  const quick=mode==='quick',brutal=mode==='nightmare'
  let nextDeploy=0,firstGate=false,flarePost=null,flareUntil=0,lastPlayer=null,revision=0
  const sheltered=p=>p.hidden||p.underground
  function repel(e,seconds=6){
    if(!lastPlayer||!enemies.includes(e)||!moving(e))return false
    // Move out along a clear passage rather than recoiling through a wall.
    const a=yaw(e,lastPlayer)
    let post=e.hatch
    find:for(const r of [19,11,6])for(const sign of [0,.39,-.39,.85,-.85,1.35,-1.35]){
      const test={x:e.x+r*Math.sin(a+sign),z:e.z+r*Math.cos(a+sign)}
      if(maze.clear(e,test,.97)){post=test;break find}
    }
    if(!e.repel(post,Math.max(.85,seconds)))return false
    rest=Math.max(rest,elapsed+1.9)
    e.windup=0
    return true
  }
  function flare(post,seconds=9){
    flarePost=snapshot(post)
    flareUntil=elapsed+seconds
    let attracted=0
    for(const e of enemies){
      if(!moving(e)||range(e,flarePost)>58)continue
      if(e.flare(flarePost,seconds)){attracted++;e.windup=0}
    }
    return attracted
  }
  // Patrols guard physical junctions along routes to active relays. The
  // route is selected when deploying a lift and remains fixed thereafter.
  function patrolBays(p,n,goal){
    const path=maze.path(p,goal)
    const posts=[]
    let last=p,length=0
    for(const v of path){
      const d=range(last,v)
      for(let j=1;j<=Math.ceil(d/11);j++){
        const k=Math.min(1,j*11/d)
        posts.push({x:last.x+(v.x-last.x)*k,z:last.z+(v.z-last.z)*k,at:length+k*d})
      }
      length+=d
      last=v
      if(length>175)break
    }
    const cells=maze.cells.filter(c=>{
      const d=range(c,p)
      return d>22&&d<168&&Math.max(Math.abs(c.x),Math.abs(c.z))>52&&
        !enemies.some(e=>range(c,e)<18||range(c,e.hatch)<12)&&clearBay(c)
    })
    const found=[]
    for(let i=0;i<n&&cells.length;i++){
      const desired=54+42*i+(revision%3)*7
      const sample=posts.find(a=>a.at>=desired)||posts.at(-1)||goal
      const index=posts.indexOf(sample)
      const back=posts[Math.max(0,index-3)]
      let best=Infinity,pick=null
      for(const c of cells){
        if(found.some(b=>range(c,b)<25))continue
        const score=range(c,sample)+Math.abs(range(c,p)-desired)*.35
        if(score<best){best=score;pick=c}
      }
      if(!pick)break
      found.push({...pick,back:(i===0&&revision%2===0||night)?back:null})
    }
    revision++
    return found
  }

  // The last lift always opens on the approach side of the runner. Even the
  // fastest release gives a visible warning and leaves the escape lane clear.
  function rearBay(p){
    for(const dist of [12,15,18,20,23,26,29,32]){
      for(const x of [0,p.x]){
        const c={x,z:p.z+dist}
        if(clearBay(c)&&maze.clear(c,p,.5))return c
      }
    }
    return maze.cells.filter(c=>c.z>p.z+11&&range(c,p)<65&&clearBay(c))
      .sort((a,b)=>range(a,p)-range(b,p))[0]
  }
  function open(p,cycle,kind='night',bays){
    const final=kind==='escape'
    const total=Math.min(8,capacity+(modern?Math.floor((cycle.day-1)/2):0))
    const points=bays||(final?[rearBay(p)].filter(Boolean):sites(maze,p,total))
    let created=0
    if(!points.length)return false
    for(const [index,site] of points.entries()){
      if(enemies.length>=8)break
      if(!final&&enemies.some(e=>range(e,site)<6))continue
      const slot=slots.find(k=>!enemies.some(e=>e.slot===k))
      const join=elapsed+(modern?1.16:1.7)*index
      const h={...snapshot(site),open:0,angle:-(site.angle||0),slot,join,active:true}
      hatches.push(h)
      const patrol=circuit(maze,h,slot,day)
      const facing=final?maze.exits[0]:site.back||
        (slot===0&&Math.abs(h.x)<.1&&h.z===-62?maze.spawn:
        patrol.find(post=>maze.clear(h,post,.85))||patrol[0])
      if(final)patrol.unshift(snapshot(maze.exits[0]))
      if(site.back)patrol.unshift(snapshot(site.back))
      if(facing===maze.spawn)patrol.unshift({x:0,z:-35})
      if(site.inner)patrol.unshift(maze.spawn,{x:0,z:22},{x:0,z:-32})
      const actor=createEnemy(maze,mode,{slot,rover:modern,spawn:h,patrol,yaw:yaw(h,site.inner?maze.center:facing),
        pace:(kind==='rover'?(brutal?.81:.91):1)*(1-.025*slot)*(1+.14*(1-1/day)),vigilance:final?1.85:(kind==='night'&&modern?1.18:1)+.28*(1-1/day),
        climbWait:(2.7+slot*1.3)/(1+.4*(1-1/day))})
      Object.assign(actor,{slot,hatch:h,state:'emerge',shout:0,join,grace:0,
        encounter:kind,release:final?1.85:kind==='rover'?3.35:4.4,hits:0,windup:0})
      lift(actor,h,0,true)
      enemies.push(actor)
      created++
    }
    return created>0
  }
  function recall(e){
    if(e.state==='submerge'||e.state==='retreat')return
    let h=e.hatch
    if(e.state==='emerge'){
      e.state='submerge'
      e.down=1-ease(elapsed-e.join,e.release*.318,e.release)
      return
    }
    const nearby=maze.cells.filter(c=>range(e,c)<60&&clearBay(c)&&
      !hatches.some(k=>k!==h&&range(k,c)<5)).sort((a,b)=>range(e,a)-range(e,b))
    const local=nearby.find(c=>maze.clear(e,c,.8))||nearby[0]
    if(local&&range(e,h)>48){
      h.active=false
      h=e.hatch={...h,...snapshot(local),active:true,angle:-(local.angle||0)}
      hatches.push(h)
    }
    h.open=0
    e.withdraw(h)
  }
  function relay(t){
    if(!relays.includes(t))relays.push(t)
    for(const e of enemies)if(e.state!=='emerge')e.relay(t)
  }
  function hear(v,r){
    for(const e of enemies)if(e.state!=='emerge')e.hear(v,r)
  }
  function deploy(p,s,cycle){
    if(!modern||sheltered(p)||s?.film||elapsed<dawn)return
    const signals=s?.active?.size||0
    const outside=Math.max(Math.abs(p.x),Math.abs(p.z))>54
    firstGate ||= outside
    const final=!night&&campaign&&signals===3&&Math.abs(p.x)<=13&&p.z<=-388&&p.z>-493
    if(final&&!appeared.has('escape')&&open(p,cycle,'escape')){
      appeared.add('escape')
      for(const e of enemies)if(e.encounter!=='escape'&&moving(e)&&range(e,p)<100)
        e.hear(maze.exits[0],195,false)
    }
    if(elapsed<nextDeploy)return
    nextDeploy=elapsed+2.5
    if(!night&&!firstGate)return
    const alive=enemies.filter(e=>!retiring(e))
    const desired=night?Math.min(8,capacity+Math.floor((day-1)/2)):
      Math.min(3,(brutal?3:quick?1:2)+(signals>0||s?.nest?1:0))
    let count=alive.length
    for(const e of alive){
      const distance=range(e,p)
      if(!moving(e))continue
      const far=distance>147 || (distance>97&&elapsed-e.join>35&&e.state!=='chase')
      if(far&&e.encounter!=='escape'&&!e.distracted){
        recall(e)
        count--
      }
    }
    if(count>=desired||(!outside&&!night)||final||enemies.length>=8)return
    const n=Math.min(desired-count,(night?8:desired)-enemies.length)
    if(n<=0)return
    const goal=maze.terminals[signals]||{x:0,z:-482}
    const bays=patrolBays(p,n,goal)
    if(bays.length)open(p,cycle,night?'night':'rover',bays)
  }
  // Only the closest hunter commits to the strike. Others try to flank a
  // visible target from alternating sides using directions relative to the
  // leader. A blocked flank falls back to the hunter's normal pathfinding.
  function coordinate(p){
    lead=null
    for(const e of enemies){
      e.flank=null
      if(!e.sighted||e.climbing||e.grace>0)continue
      if(!lead||e.windup>0||(!lead.windup&&range(e,p)<range(lead,p)))lead=e
    }
    if(!lead||p.hidden||p.underground)return
    const d=range(lead,p)||1
    const dx=(p.x-lead.x)/d,dz=(p.z-lead.z)/d
    let wing=0
    for(const e of enemies){
      if(e===lead||!e.sighted||range(e,p)>30||e.climbing)continue
      const side=(wing++%2?1:-1)*(4+wing*.6)
      const post={x:p.x+dx*3-dz*side,z:p.z+dz*3+dx*side}
      if(maze.clear(p,post,.98))e.flank=post
    }
  }
  function update(dt,p,torch,cycle,s,protectedNow=false){
    if(!capacity)return null
    elapsed+=dt
    lastPlayer=p
    day=cycle.day||1
    if(cycle.night&&!night){
      // Recall isolated daylight guards and send out the regular patrol.
      // An actor close enough to be seen must walk back to its own hatch.
      enemies.forEach(recall)
      open(p,cycle)
      nextDeploy=elapsed+5
    }else if(!cycle.night&&night){
      enemies.forEach(recall)
      appeared.clear()
      dawn=elapsed+8
    }
    night=cycle.night
    deploy(p,s,cycle)
    for(let i=hatches.length-1;i>=0;i--)if(!hatches[i].active)hatches.splice(i,1)
    coordinate(p)
    const crossing=!night&&['compress','rotate'].includes(s?.challenge?.kind)&&
      !s.challenge.crossing&&s.challenge.entry&&range(s.challenge.entry,p)<2.15&&
      !s.sectors?.ready(s.challenge.kind)
    let contact=null
    for(let i=enemies.length-1;i>=0;i--){
      const e=enemies[i],h=e.hatch
      const t=elapsed-e.join
      if(e.state==='emerge'){
        h.open=ease(t,0,e.release*.382)
        const rise=ease(t,e.release*.318,e.release)
        lift(e,h,rise,true)
        if(rise<1)continue
        e.state='patrol'
        e.grace=1.25
        if(e.encounter==='escape')e.hear(maze.exits[0],150,false)
        else if(night&&relays.length&&e.slot===enemies.length-1)e.relay(relays[relays.length-1])
      }
      if(e.state==='submerge'){
        e.down+=dt/2.2
        lift(e,h,1-ease(e.down,0,1),false)
        h.open=1-ease(e.down,.87,1.52)
        if(e.down>=1.52){
          h.active=false
          enemies.splice(i,1)
        }
        continue
      }
      if(e.state==='retreat'){
        const d=range(e,h)
        if(d<7)h.open=Math.min(1,h.open+dt)
        if(d<.38&&!e.climbing&&h.open===1){
          e.state='submerge'
          e.down=0
          continue
        }
      }else h.open=1-ease(t,e.release+.7,e.release+2.3)
      if(flareUntil>elapsed&&moving(e)&&!e.distracted&&range(e,flarePost)<58)e.flare(flarePost,flareUntil-elapsed)
      e.night=night
      e.recovering=elapsed<rest
      e.snap=Math.max(0,(e.snap||0)-dt*4)
      const prev=e.state
      e.grace-=dt
      const hit=e.update(dt,p,torch)
      const delay=night?.49:brutal?.85:.94
      // One committed attacker at a time. A dodge or an obstruction cancels
      // the tell. Collision and refuge protection must not consume a hit.
      const ready=!protectedNow&&!crossing&&e.grace<=0&&!contact&&elapsed>=rest&&(!lead||lead===e)
      if(modern){
        const d=range(e,p)
        const facing=((e.x-p.x)*Math.sin(e.yaw)+(e.z-p.z)*Math.cos(e.yaw))/(d||1)
        const armed=ready&&e.sighted&&!e.climbing&&!e.distracted&&!sheltered(p)&&
          d<=4.45&&facing>=.67&&Math.abs(e.y-p.y)<2.25&&
          maze.clear({x:e.x,z:e.z,y:e.y+1.3},{x:p.x,z:p.z,y:p.y+p.eye},.05)
        e.windup=armed?Math.min(delay,e.windup+dt):0
        e.charge=e.windup/delay
      }
      if(hit&&ready&&(!modern||e.windup>=delay)){
        contact=e
        e.hits++
        e.snap=1
        e.windup=e.charge=0
        rest=elapsed+(modern?(night?5.3:brutal?8:9):4.15)
        if(modern&&!night)nextDeploy=Math.max(nextDeploy,elapsed+32)
        e.recoil(modern?1.85:1.28)
      }
      // An alarm reports only the place where a sighting happened.
      if(prev!=='chase'&&e.state==='chase'&&elapsed>=e.shout){
        e.shout=elapsed+6
        for(const other of enemies){
          if(other===e||other.state==='emerge'||other.state==='chase'||range(e,other)>59)continue
          other.hear(p,85,false)
        }
      }
    }
    // Keep bodies from occupying the same point when they round a corner.
    for(let i=0;i<enemies.length;i++)for(let j=0;j<i;j++){
      const a=enemies[i],b=enemies[j]
      if(a.y!==0||b.y!==0||a.state==='retreat'||b.state==='retreat'||a.climbing||b.climbing)continue
      const d=range(a,b)
      if(d>=3.16||d<.001)continue
      const f=Math.min(dt*2.35,(3.16-d)*.5)/d
      const x=(a.x-b.x)*f,z=(a.z-b.z)*f
      maze.move(a,x,z,.96)
      maze.move(b,-x,-z,.96)
    }
    // The chassis origin sits behind the head. Keep the eye outside the
    // shell, including while a hunter recovers or the player charges it.
    if(!p.underground&&!p.hidden)for(const e of enemies){
      if(e.climbing||e.state==='retreat'||e.state==='submerge'||e.state==='emerge'||Math.abs(e.y-p.y)>2.25)continue
      const d=range(e,p)
      if(d>=2.72||d===0||e.state==='repelled'&&p.speed>4.4)continue
      const separation=(2.72-d)/d
      maze.move(e,(e.x-p.x)*separation,(e.z-p.z)*separation,.96)
    }
    return contact
  }
  return {enemies,hatches,relay,hear,repel,flare,update}
}

// Three groups per active lift. Geometry and materials are built once for
// the entire pack and released on restart, including during the first night.
function shaftKit(){
  const hull=new T.MeshStandardMaterial({vertexColors:true,roughness:.63,metalness:.53})
  const light=new T.MeshBasicMaterial({color:0xff8625})
  const voidMat=new T.MeshBasicMaterial({color:0x030303})
  const geometries=[]
  function batch(){
    const pieces=[]
    return {
      add(x,y,z,w,h,d,hex,rotation=0){
        const geo=new T.BoxGeometry(w,h,d)
        const color=new T.Color(hex)
        const rgb=new Float32Array(geo.attributes.position.count*3)
        for(let i=0;i<rgb.length;i+=3)color.toArray(rgb,i)
        geo.setAttribute('color',new T.BufferAttribute(rgb,3))
        pieces.push(geo.rotateY(rotation).translate(x,y,z))
      },
      mesh(mat=hull){
        const merged=mergeGeometries(pieces)
        geometries.push(merged)
        const mesh=new T.Mesh(merged,mat)
        mesh.receiveShadow=mat===hull
        return mesh
      }
    }
  }
  const rim=batch(),lamp=batch(),pit=batch(),leaf=batch()
  pit.add(0,.044,0,4.5,.024,4.5,0xffffff)
  for(const sign of [-1,1]){
    rim.add(0,.074,sign*2.31,4.86,.124,.23,0x696961)
    rim.add(sign*2.31,.07,0,.239,.12,4.47,0x65554a)
    for(let i=-8;i<=8;i++){
      rim.add(i*.264,.146,sign*2.32,.2,.03,.123,i%2===0?0x3d372f:0xaa7a33,.246)
      rim.add(sign*2.298,.144,i*.25,.159,.02,.161,0x3b403e)
      rim.add(sign*2.298,.159,i*.25,.06,.02,.07,0x939088,.31)
    }
    for(const q of [-1,1]){
      lamp.add(q*1.69,.159,sign*2.208,.62,.035,.032,0xffffff)
      lamp.add(sign*2.195,.159,q*1.68,.034,.035,.64,0xffffff)
    }
    leaf.add(1.1,.125,sign*1.94,2.16,.032,.146,0x665348)
  }
  leaf.add(1.11,.085,0,2.206,.055,4.39,0x232829)
  for(let j=-9;j<=9;j++){
    leaf.add(1.12,.121,j*.187,2.139,.022,.157,j%3===0?0x5e5a52:0x414846)
    for(let k=0;k<3;k++)leaf.add(.496+.664*k,.135,j*.187,.474,.015,.055,0x151b1a)
  }
  for(let i=0;i<4;i++)leaf.add(.283+.574*i,.145,0,.071,.028,4.336,0x7c7464)
  const base=new T.Group()
  const shutter=leaf.mesh()
  const twin=shutter.clone()
  twin.rotation.y=Math.PI
  base.add(rim.mesh(),pit.mesh(voidMat),shutter,twin,lamp.mesh(light))
  return {base,dispose(){for(const g of geometries)g.dispose();hull.dispose();voidMat.dispose();light.dispose()}}
}

export function createHatches(scene,pack){
  const loaded=new Map()
  const kit=shaftKit()
  function update(dt){
    for(const [h,g] of loaded){
      if(!h.active||!pack.hatches.includes(h)){scene.remove(g);loaded.delete(h)}
    }
    for(const h of pack.hatches){
      if(!h.active)continue
      let g=loaded.get(h)
      if(!g){
        g=kit.base.clone()
        g.name='Shaft '+(h.slot+1)
        loaded.set(h,g)
        scene.add(g)
      }
      g.position.set(h.x,0,h.z)
      g.rotation.y=h.angle
      // Panels descend into opposing guide recesses as the lift rises.
      const depth=-.19*h.open*h.open
      g.children[2].position.set(h.open*2.26,depth,0)
      g.children[3].position.set(-h.open*2.26,depth,0)
      g.children[4].visible=h.open>.82||Math.floor(h.open*12)%2===0
    }
  }
  function dispose(){
    for(const g of loaded.values())scene.remove(g)
    loaded.clear()
    scene.remove(kit.base)
    kit.dispose()
  }
  return {update,dispose,prototype:kit.base}
}
