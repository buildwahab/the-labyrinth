import {driveClock} from './cycle.js'

// North is negative Z. Ring angles increase clockwise in a survey map.
const TAU=2*Math.PI, HALF=Math.PI/2
const snap=v=>Math.abs(v)<1e-9?0:v
const radial=(r,a)=>({x:snap(r*Math.sin(a)),z:snap(-r*Math.cos(a))})
const point=({x,z})=>({x,z})
const clamp=t=>Math.min(1,Math.max(0,t))
const ease=t=>t*t*(3-2*t)
// A safe narrow passage remains between opposed faces at the end of a squeeze.
const limitForGap=metres=>.5-Math.sin(Math.asin(1-2*(metres-.12)/9.38)/3)
const playerStop=limitForGap(1.20),sentinelStop=limitForGap(2.12)
const sector=a=>(Math.round(a*8/TAU)+8)%8

function mechanisms(walls,hard,rng){
  const motors=[],contacts=new Map()
  function install(kind,x,z,angle,band,side=1,delay,cluster=false){
    const lock=kind==='gate'||kind==='exit',pair=lock,compress=kind==='compress'
    const id=motors.length+1
    const pivot={x,z},c=Math.cos(angle),s=Math.sin(angle)
    const leaves=[]
    function add(u,v,turn,w,d){
      const p={x:x+c*u+s*v,z:z-s*u+c*v,w,d,h:lock?46:cluster?42:40,angle:angle+turn,
        moving:true,active:false,warning:0,kind,pivot,drive:id,band,sector:sector(Math.atan2(x,-z))}
      p.anchor={x:p.x,z:p.z,angle:p.angle}
      if(cluster)p.cluster=id
      if(compress)p.side=Math.sign(u)
      walls.push(p)
      leaves.push({p,u,v,turn})
    }
    if(compress){
      add(-1.31,0,HALF,12,2.5)
      add(1.31,0,HALF,12,2.5)
    }else if(pair){
      add(-2.375,0,0,4.75,3)
      add(2.375,0,0,4.75,3)
    }else add(0,0,0,9.5,2.5)
    if(cluster)for(const a of [-1,1])add(3.58*a,2.58,HALF,3,2.34)

    const duration=lock?(kind==='gate'?4.5:4):cluster?7:delay!=null?5:hard?3.6:5
    const period=delay!=null?34:(hard?25:36)+Math.floor(rng()*13)
    const phase=delay??Math.floor(rng()*period)
    let state=-1,progress=0,triggered=false,timer=0
    motors.push((m,dt,unlocked,player,expired,reset)=>{
      if(reset){state=-1;progress=0;timer=0;triggered=false}
      let warning=0,pressure=0,carry=0
      const prev=progress
      const cycle=m.cycle
      if(lock){
        const exit=kind==='exit'
        if(exit && m.activeExit!=null && pivot!==m.exitGates[m.activeExit]){
          const live=m.exitGates[m.activeExit]
          if(!live||live.x!==pivot.x||live.z!==pivot.z)unlocked=false
        }
        const near=player && (x-player.x)**2+(z-player.z)**2<28**2
        if(!triggered && (exit?unlocked:near)){
          triggered=true
          timer=exit ? .72 : 1.2
        }
        const poweredDt=Math.max(0,dt-timer)
        if(timer>0){timer=Math.max(0,timer-dt);warning=timer}
        if(exit&&cycle){
          // Outer locks follow the phase clock, including after a large
          // timestep. The internal glade doors remain bidirectional at night.
          if(!unlocked){
            progress=0;triggered=false;timer=0;warning=0
          }else if(cycle.night){
            progress=0;timer=0
            warning=cycle.remaining<=3?cycle.remaining:0
          }else if(cycle.phase==='sunset'&&cycle.remaining<=duration){
            progress=Math.min(progress,clamp(cycle.remaining/duration))
            warning=0
          }else{
            progress=clamp(progress+(expired?-dt:poweredDt)/duration)
            if(cycle.phase==='day'&&cycle.day>1)progress=Math.min(progress,cycle.phaseElapsed/duration)
            if(cycle.phase==='sunset'&&cycle.remaining<=duration+3)warning=cycle.remaining-duration
          }
        }else{
          const shut=expired&&!cycle
          progress=clamp(progress+(triggered&&!shut?poweredDt:-dt)/duration)
        }
      }else{
        const stroke=driveClock(m.time,cycle,id,period,phase,duration)
        warning=stroke.warning
        progress=stroke.progress
        if(compress){
          // The optical curtain covers the channel and its end caps. A
          // runner gets squeezed but always has at least 1.2 m of space.
          const inside=player&&!player.underground &&
            Math.abs(c*(player.x-x)-s*(player.z-z))<4.5 &&
            Math.abs(s*(player.x-x)+c*(player.z-z))<6.42
          const contact=contacts.get(id)
          const touched=contact?.until>m.time
          const stop=touched&&contact.radius>.6?sentinelStop:playerStop
          if(!reset && (inside||touched) && progress<=prev && prev>=stop-.0001){
            progress=Math.max(stop,progress)
            const force=clamp((.76-progress)/(.76-stop))
            if(inside)pressure=force
            carry=Math.min(dt,.1)*3.1*ease(force)
          }
          // Resume closing smoothly after the last occupant clears the lip.
          if(!reset&&progress<prev)progress=Math.max(progress,prev-dt/duration)
        }
      }
      const k=ease(progress),active=progress>0&&progress<1
      const turn=kind==='rotate'?side*k*HALF:0
      const offset=kind==='rotate'?side*Math.max(0,4.75-4.75*Math.cos(turn)-1.25*Math.abs(Math.sin(turn))):pair?0:9.5*k*side
      const a=angle+turn,ca=Math.cos(a),sa=Math.sin(a)
      const code=active?1:k>.5?2:0
      if(code!==state){m.revision++;state=code}
      for(const {p,u,v,turn:base} of leaves){
        const shift=compress?Math.sign(u)*4.69*k:pair?Math.sign(u)*4.75*k:offset
        p.x=x+c*shift+ca*u+sa*v
        p.z=z-s*shift-sa*u+ca*v
        p.angle=a+base
        p.active=active && (!compress || prev!==progress || reset)
        if(compress){p.pressure=pressure;p.carry=carry}
        p.warning=warning
      }
    })
  }
  return {install,contacts,advance(...args){for(const motor of motors)motor(...args)}}
}

export function orbit(rng,hard,campaign=false,quick=false){
  const walls=[],cells=[],edges=[],rings=[],lookup=new Map()
  const motors=mechanisms(walls,hard,rng)
  const gates=[],exitGates=[],exits=[],chambers=[]
  function block(x,z,w,d,h,angle,band=-1,outer=false){
    walls.push({x,z,w,d,h,angle,band,outer,sector:sector(Math.atan2(x,-z)),
      kind:'wall',moving:false,active:false,warning:0})
  }
  function addCell(p,band,angle){
    const c={...p,angle,band,sector:sector(angle),id:cells.length}
    cells.push(c)
    return c
  }
  const n=b=>b<4?32:b<11?64:128
  for(let b=0;b<21;b++){
    const ring=[]
    for(let j=0;j<n(b);j++){
      const a=TAU*j/n(b)
      ring.push(addCell(radial(84+20*b,a),b,a))
    }
    rings.push(ring)
  }
  function cell(b,j){return rings[b][(j+n(b))%n(b)]}
  function edge(b,j,type,a,c,p,angle,w){
    const e={...p,b,j,type,a,c,w,angle,state:'unknown'}
    edges.push(e)
    lookup.set([b,j,type].join(),e)
  }
  for(let b=0;b<21;b++)for(let j=0;j<n(b);j++){
    const a=TAU*j/n(b),half=Math.PI/n(b),r=84+20*b,inner=r-10
    const q=radial(inner*Math.cos(half),a)
    const span=2*inner*Math.sin(half)
    const c=cell(b,j)
    edge(b,j,'spoke',c,cell(b,j+1),radial(r,a+half),HALF-a-half,20)
    if(b===0){
      if(j%8!==0)block(q.x,q.z,span+.42,4.2,47,-a,b)
    }else if(n(b)!==n(b-1)&&j%2===1){
      block(q.x,q.z,span+.42,4.2,48,-a,b)
    }else{
      edge(b,j,'arc',cell(b-1,j*n(b-1)/n(b)),c,q,-a,span)
    }
    if(b===20 && j%32!==0){
      const o=radial(494*Math.cos(half),a)
      block(o.x,o.z,988*Math.sin(half)+.42,4.5,59,-a,b,true)
    }
  }
  // The square court has four aligned, straight approaches to the first band.
  for(let i=0;i<4;i++){
    const a=i*HALF,c=Math.cos(a),s=Math.sin(a)
    const local=(x,r,w,d,h,turn=0,outer=false)=>block(c*x+s*r,s*x-c*r,w,d,h,turn-a,outer?20:-1,outer)
    const g=radial(49,a),e=radial(494,a)
    gates.push(g);exitGates.push(e);exits.push(radial(505,a))
    for(const sign of [-1,1]){
      for(let j=1;j<=3;j++)local(sign*j*14,49,14,4.5,49+j%2)
      local(sign*7,61.5,25.5,4.5,48,HALF)
      local(sign*8.55,494,7.64,4.5,59,0,true)
      local(sign*7,504,21,4.5,58,HALF,true)
    }
    if(i||!campaign)local(0,514,14,4.5,58,0,true)
    addCell(radial(62,a),-1,a)
    motors.install('gate',g.x,g.z,-a,-1)
    motors.install('exit',e.x,e.z,-a,20)
  }

  // A permanently open spanning tree remains intact at every motor phase.
  const parent=cells.map(c=>c.id)
  const find=i=>{while(i!==parent[i]){parent[i]=parent[parent[i]];i=parent[i]}return i}
  const get=(b,j,t='spoke')=>lookup.get([b,(j+n(b))%n(b),t].join())
  function join(e){
    const i=find(e.a.id),j=find(e.c.id)
    if(i!==j){parent[i]=j;e.state='open'}
  }
  const first=get(1,0,'arc'),pivot=get(0,-1),press=get(2,0,'arc')
  first.state='slide';first.delay=9;first.side=1
  pivot.state='rotate';pivot.delay=14;pivot.side=-1
  press.state='compress';press.delay=4
  for(const j of [-3,-2,0,1,2,3])join(get(0,j))
  join(get(1,-1,'arc'))
  join(get(1,1,'arc'))
  join(get(1,-1));join(get(1,0))
  // A continuous 40 m annulus and a second narrower inner loop.
  // Sector gates punctuate the two outer retaining walls every 22.5°.
  const reserved=[]
  for(const e of edges){
    if(e.state!=='unknown')continue
    const {b,j,type}=e
    if(type==='spoke'&&[4,12,13].includes(b) || type==='arc'&&b===13){
      join(e);e.state='open'
    }else if(type==='arc'&&(b===12||b===14)){
      if(j%8!==0)e.state='fixed'
      else if(j%16===0){join(e);e.state='open'}
      else{
        e.state=b===12?'slide':'compress'
        e.side=j%32===8?1:-1
        reserved.push(e)
      }
    }else if(b>=14&&type==='spoke'&&j%32===15 && b!==16 && b!==19){
      e.state='fixed'
    }else if(b>=14&&type==='spoke'&&b%2===0&&j%6<4){
      join(e)
    }
  }
  // Keep several radial spines across the long bands, with free choice of
  // lateral detours around moving closures and between sector boundaries.
  for(let b=1;b<21;b++)for(let i=0;i<8;i++){
    const e=get(b,n(b)*i/8,'arc')
    if(e.state==='unknown'&&rng()<(hard ? .57 : .77))join(e)
  }
  for(let i=edges.length-1;i>0;i--){
    const j=Math.floor(rng()*(i+1))
    ;[edges[i],edges[j]]=[edges[j],edges[i]]
  }
  for(const e of edges)if(e.state==='unknown')join(e)
  if(rings.some(r=>r.some(c=>find(c.id)!==find(0))))throw Error('Disconnected ring')
  const machines=[first,pivot,press,...reserved]
  for(const e of edges){
    if(machines.length>=(hard?106:84))break
    if(e.state!=='unknown'||e.w<17||e.b<1||machines.some(k=>(k.x-e.x)**2+(k.z-e.z)**2<27**2))continue
    e.state=['rotate','slide','compress','rotate','slide','cluster'][machines.length%6]
    e.side=rng()<.5?-1:1
    machines.push(e)
  }
  for(const e of edges){
    if(e.state==='open')continue
    const {x,z,angle,b,w}=e
    if(e.state==='unknown'||e.state==='fixed'){
      if(e.state==='unknown'&&rng()<(hard ? .11 : .21)){e.state='open';continue}
      e.state='fixed'
      const belt=e.type==='arc'&&(b===12||b===14)
      block(x,z,w+.4,3.8,belt?53:40+Math.floor(rng()*16),angle,b)
    }else{
      const jamb=(w-9.5)/2
      for(const sign of [-1,1]){
        const offset=sign*(4.75+jamb/2)
        block(x+Math.cos(angle)*offset,z-Math.sin(angle)*offset,jamb+.17,4.25,46,angle,b)
      }
      const cluster=e.state==='cluster'
      motors.install(cluster?'rotate':e.state,x,z,angle,b,e.side,e.delay,cluster)
    }
  }
  // Dead ends with three concrete faces provide out-of-sight refuges.
  const exposed=new Set()
  for(const e of machines){exposed.add(e.a.id);exposed.add(e.c.id)}
  const degrees=new Uint8Array(cells.length)
  for(const e of edges)if(e.state==='open'){degrees[e.a.id]++;degrees[e.c.id]++}
  for(let i=0;i<8;i++){
    const candidates=cells.filter(c=>degrees[c.id]===1&&!exposed.has(c.id)&&c.sector===i&&c.band>1&&c.band<20)
    for(const b of [3,10,17]){
      const c=candidates.sort((a,k)=>Math.abs(a.band-b)-Math.abs(k.band-b))[0]
      if(c){chambers.push({...c});candidates.splice(candidates.indexOf(c),1)}
    }
  }
  const patrol=[cell(0,-1),cell(0,0),cell(0,2),cell(1,0),cell(0,-2)].map(point)
  const terminals=(quick?[cell(0,3),cell(2,8),cell(4,24)]:
    [cell(0,campaign?3:2),cell(7,40),cell(14,48)]).map(point)
  const hides=[cell(0,-3),cell(0,4),cell(4,0),...chambers].map(point)
  const bypass=edges.filter(e=>e.state==='open').map(e=>[e.a.id,e.c.id])
  for(let i=0;i<4;i++)bypass.push([cells.length-4+i,cell(0,i*8).id])
  return {
    walls,cells,spawn:{x:0,z:-15},center:{x:0,z:0},radius:49,size:20,slice:false,
    gates,exits,exitGates,gate:gates[0],exit:exits[0],exitGate:exitGates[0],chambers,
    bounds:{minX:-518,maxX:518,minZ:-518,maxZ:518},enemySpawn:point(cell(0,-2)),
    terminals,patrol,hides,
    bypass,
    signalOccupancy(w,r){
      const prev=motors.contacts.get(w.drive)
      if(prev?.until>this.time&&prev.radius>r)return
      motors.contacts.set(w.drive,{until:this.time+.15,radius:r})
    },
    reset(){this.time=0;this.cycle=null;motors.contacts.clear();motors.advance(this,0,false,null,false,true);this.revision=0},
    update(dt,unlocked,player,closing=false,cycle=null){
      this.time+=dt
      this.cycle=cycle
      motors.advance(this,dt,unlocked,player,closing,false)
      if(cycle?.night&&player)this.returnFromBay(player,.335)
    }
  }
}
