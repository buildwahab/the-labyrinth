import {createInterlock,pumpController} from './interlock.js'
import * as T from 'three'
import {detailField} from './nature.js'
const {PI,cos,sin,hypot,atan2}=Math
export const names=['Threshold','Overgrowth','Machinery','Flooded Sector','Underground','Ruins','Compression','Nest']
const sector=p=>(Math.round(atan2(p.x,-p.z)*4/PI)+8)%8
const distance=(a,b)=>hypot(a.x-b.x,a.z-b.z)
const local=(c,x,z,angle=c.angle||0)=>({x:c.x+x*cos(angle)+z*sin(angle),z:c.z+z*cos(angle)-x*sin(angle)})
const pulse=t=>t%6>=3.5
const spec=(target,label,objective,hint)=>({target,label,objective,hint})

export function createSectors(world,s,tip=()=>{}){
  const {maze,mode}=world,{p}=s
  const completed=new Set()
  const gates=['story','nightmare','daily'].includes(mode)
  const cells=maze.cells.filter(c=>c.band>=0)
  const solids=[],curtains=[],caches=[],relays=[],blocks=[],sites=[]
  const state={fuse:false,inlet:false,drain:false}
  const canPlay=maze.terminals.length===3&&cells.length>0
  const nearest=t=>cells.reduce((a,b)=>distance(t,b)<distance(t,a)?b:a)
  // A fixture stands off the graph centre, diagonally between the radial and
  // circumferential travel lanes. Pick from the actual free floor of this seed.
  function fixture(t,other){
    const c=nearest(t)
    let best=-Infinity,fixture
    for(const r of [4.9,4.35,3.75,3.1])for(let i=0;i<16;i++){
      const a=c.angle+(i+1)*PI/8
      const q=local(c,r,0,-a)
      if(!maze.clear(q,q,1.9)||!maze.clear(c,q,.5))continue
      const d=distance(t,q)
      const score=Math.min(7,d)+Math.abs(sin(2*(a-c.angle)))+r*.55+
        (other?Math.min(distance(q,other),8):0)
      if(score>best){best=score;fixture={...q,angle:atan2(c.x-q.x,c.z-q.z)}}
    }
    if(!fixture)throw Error('No safe floor for relay equipment')
    return fixture
  }
  function solid(q,w,h,d,climbable=false){
    const o={...q,w,h,d,climbable,navigation:true}
    solids.push(o);maze.obstacles.push(o)
    return o
  }
  const [,second,third]=maze.terminals
  const platform=gates&&canPlay?solid(fixture(second),2.4,1.62,2.4,true):null
  const inlet=gates&&canPlay?solid(fixture(third),.94,1.42,.84):null
  const drain=inlet?solid(fixture(third,inlet),.94,1.42,.84):null
  // Curtains across open graph links have no hard collision. They can be
  // pushed through from either side even if the nearby machines have shifted.
  for(const [a,b] of maze.bypass||[]){
    const u=maze.cells[a],v=maze.cells[b]
    if(u.sector!==1||v.sector!==1||(a+b*3)%5!==0)continue
    curtains.push({x:(u.x+v.x)/2,z:(u.z+v.z)/2,angle:atan2(u.x-v.x,u.z-v.z)})
  }
  for(const c of cells){
    const id=c.id
    if(c.band===0||c.band===20||![2,4,5,7].includes(c.sector))continue
    const ruin=c.sector===5
    if(c.sector!==2&&id%(ruin?16:9)!==(ruin?5:4))continue
    const q={...local(c,3.4,id%2?-3.4:3.4,-c.angle),angle:-c.angle}
    if(maze.terminals.some(t=>distance(t,q)<11)||!maze.clear(q,q,2.15)||!maze.clear(c,q,.65))continue
    if(ruin)blocks.push(solid(q,2.4,1.05+(id%3)*.23,2.4,true))
    else if(c.sector===2){
      if(sector(q)===2)sites.push({...q,cell:c.id})
    }else if(caches.every(r=>distance(q,r)>135))caches.push({...q,nest:c.sector===7})
  }
  const play=(key,target)=>world.audio?.play?.(key,target)
  // The east spoke in the open fourth band is reserved as a fallback if
  // custom scenery consumes every offset point in the machinery sector.
  if(!sites.length&&gates&&canPlay){
    const east=nearest({x:164,z:0})
    sites.push({...local(east,2,2,-east.angle),angle:-east.angle,cell:east.id})
  }
  const machine=gates&&canPlay?solid(pumpController(maze,sites,second,inlet),.94,1.33,.58):null
  if(machine)relays.push(machine)
  for(const q of sites)if(q.cell%9===4&&relays.every(r=>distance(q,r)>90))relays.push(q)
  const locks=gates&&canPlay?createInterlock(maze,s,completed,tip,play):null
  const ready=kind=>kind==='machine'?pulse(s.elapsed):locks?.ready(kind)??false
  const effects=world.scene&&canPlay?furnish(world,s,{cells,curtains,caches,relays,blocks,platform,inlet,drain,state,locks,completed,machine}):null
  function challenge(i){
    if(i===0&&locks)return locks.challenge()
    if(i===2&&machine&&!completed.has('machine')){
      const near=distance(p,machine)<2.65
      return {kind:'machine',...spec(machine,'Capacitor',near?(ready('machine')?'Green light   ·   Charge the pump circuit':'Wait for the green pulse'):'Charge the pumps at the east capacitor',
        'Use the cabinet with twin lamps during the green interval. Red trips an audible alarm. The circuit resets every six seconds.')}
    }
    if(i===1&&platform&&!state.fuse){
      const up=p.y>=1.51&&distance(p,platform)<2
      return spec(platform,'Fuse platform',up?'Take the bypass fuse from the platform':'Climb the broken platform and retrieve the fuse',
        'Jump beside the yellow handholds to climb. Interact on top to lift the fuse.')
    }
    if(i===2&&inlet&&!state.drain){
      return state.inlet?spec(drain,'Drain valve','Turn the second wheel to drain the channel',
        'Find the wheel with two lights. Open it to lower the water and expose the contacts.'):
        spec(inlet,'Inlet valve','Shut the inlet before opening the drain',
          'Turn the wheel with one light first. The wheel with two lights releases the water.')
    }
    return null
  }
  function interaction(){
    if(p.underground||p.climbing)return null
    if(platform&&!state.fuse&&s.active.has(0)&&p.y>=1.51&&p.grounded&&distance(p,platform)<2)
      return ['Retrieve bypass fuse',()=>{
        completed.add('climb');state.fuse=true;play('supply',platform);tip('Fuse recovered   ·   Return to signal 02')
      }]
    if(inlet&&s.active.has(1)&&!state.drain&&completed.has('machine')){
      if(!state.inlet&&distance(p,inlet)<2.8)return ['Shut inlet   ·   I',()=>{
        state.inlet=true;play('gate',inlet);tip('Inlet isolated   ·   Open the second valve')
      }]
      if(distance(p,drain)<2.8)return [state.inlet?'Open drain   ·   II':'Check drain   ·   II',()=>{
        if(!state.inlet)return tip('Back pressure   ·   Shut valve I first')
        completed.add('flood');state.drain=true;play('gate',drain);tip('Water receding   ·   Restore signal 03')
      }]
    }
    for(const c of relays)if(!c.taken&&distance(c,p)<2.65){
      if(c===machine&&!s.active.has(1))return ['Capacitor   ·   Locked',()=>tip('Restore signal 02 before charging the pumps')]
      const open=pulse(s.elapsed)
      return [open?(c===machine?'Green   ·   Charge pumps':'Green   ·   Tap capacitor'):'Wait for green   ·   '+(3.5-s.elapsed%6).toFixed(1)+' s',()=>{
        if(!pulse(s.elapsed)){play('alert',c);s.pack?.hear?.(c,28);return tip('Circuit overloaded   ·   Retry on green')}
        c.taken=true;play('battery',c)
        if(c===machine){
          completed.add('machine');tip('Pump circuit live   ·   Shut the inlet')
        }else{
          s.battery=Math.min(100,s.battery+18);tip('Capacitor tapped   ·   Partial charge')
        }
      }]
    }
    for(const c of caches)if(!c.taken&&distance(c,p)<2.65)return [c.nest?'Pry open nest cache   ·   Noisy':'Search service locker',()=>{
      if(c.nest?s.meds>=2:s.cells>=2)return tip('Pack full   ·   Leave this cache for later')
      c.taken=true;play('supply',c)
      if(c.nest){s.pack?.hear?.(c,65);s.meds++}else s.cells++
      tip(c.nest?'Medical kit   ·   Keep moving':'Hidden stash   ·   Spare cell')
    }]
    return null
  }
  const introduced=new Set()
  let wet=1,previous=-1
  function update(dt=0){
    locks?.update()
    const r=hypot(p.x,p.z)
    const i=p.underground?-2:Math.max(Math.abs(p.x),Math.abs(p.z))<51?-1:sector(p)
    s.zone=i===-2?'Refuge':i===-1?'Clearing':names[i]
    s.nest=i===7&&r>72
    s.tunnel=T.MathUtils.damp(s.tunnel||0,i===4&&r>=74&&r<=493?1:0,5,dt)
    wet=state.drain?Math.max(0,wet-dt*.43):1
    const wading=i===3&&r>=74&&r<493&&p.y<.15
    s.terrainSpeed=wading?1-.37*wet:1
    if(i===1)for(const c of curtains){
      const dx=p.x-c.x,dz=p.z-c.z
      if(Math.abs(dx*sin(c.angle)+dz*cos(c.angle))<1.4&&Math.abs(dx*cos(c.angle)-dz*sin(c.angle))<6){
        s.terrainSpeed=.8
        break
      }
    }
    if(i!==previous&&i>0&&world.cfg?.hints&&!introduced.has(i)){
      introduced.add(i)
      const advice=['','Push through hanging vines to uncover passages','Tap a capacitor on green to recharge','Shallow water slows your stride','Use your torch to search beneath the service deck','Climb broken concrete to gain height','Listen for hydraulic warnings','Caches draw hunters when opened']
      tip(names[i]+'   ·   '+advice[i],3)
    }
    previous=i
  }
  function dispose(){
    effects?.dispose()
    for(const o of solids){const i=maze.obstacles.indexOf(o);if(i>=0)maze.obstacles.splice(i,1)}
    // Force a spatial index refresh before the next run adds its equipment.
    maze.nearby?.(p,1)
  }
  update()
  return {machine,completed,ready,routes:locks?.routes||[],platform,inlet,drain,relays,caches,curtains,blocks,update,challenge,interaction,dispose,pose:dt=>effects?.pose(dt,wet)}
}

// Reuse the environment's scanned materials. The moving water owns its own
// normal-map transform. Both large surfaces match the polar sector boundaries.
function furnish(world,s,data){
  const {platform,inlet,drain,state,blocks,relays,caches,curtains,cells,locks,completed,machine}=data
  const {camera,scene,maze,nature={}}=world
  const root=new T.Group()
  root.name='Sector infrastructure'
  scene.add(root)
  const field=detailField(root,camera)
  const materials=new Set(),textures=[],animated=[],batches=new Map()
  const own=m=>{materials.add(m);return m}
  const flat=(color,roughness=.65,metalness=.4)=>own(new T.MeshStandardMaterial({color,roughness,metalness}))
  const lamp=color=>own(new T.MeshBasicMaterial({color}))
  const tint=(base,color)=>{const m=own(base.clone());m.color.setHex(color);return m}
  const stone=nature.concrete||flat(0x89867c),steel=nature.steel||flat(0x615c56),rust=nature.rust||flat(0x764d37)
  const dark=tint(steel,0x5b646a),brass=tint(rust,0xffbd65)
  const salt=flat(0xe4ad41,.62,.25),red=flat(0x9f3821),turquoise=flat(0x257578)
  const orange=lamp(0xffad41),blue=lamp(0x68ddff),signal=lamp(0xa5ffe4),danger=lamp(0xff551a)
  const exit=lamp(0x997048),pulseLamp=lamp(0xfb6814),lampA=lamp(0xffc064),lampB=lamp(0x81ddff)
  const egg=flat(0x78614c,.28,.12),shell=tint(steel,0x2a2925)
  const box=new T.BoxGeometry(),rod=new T.CylinderGeometry(.5,.5,1,12)
  const sphere=new T.SphereGeometry(.5,12,8),ring=new T.TorusGeometry(.36,.037,8,32)
  const matrix=new T.Matrix4(),q=new T.Quaternion(),e=new T.Euler(),scale=new T.Vector3()
  let randomSeed=4389
  const rnd=()=>((randomSeed=Math.imul(1664525,randomSeed)+1013904223>>>0)/4294967296)
  const add=(a,m,x,y,z,w,h,d,g=box,rx=0,rz=0,ry=0)=>{
    const p=local(a,x,z)
    const center=new T.Vector3(p.x,y,p.z)
    q.setFromEuler(e.set(rx,(a.angle||0)+ry,rz,'YXZ'))
    matrix.compose(center,q,scale.set(w,h,d))
    const key=m.uuid+g.uuid
    if(!batches.has(key))batches.set(key,{g,m,sites:[]})
    batches.get(key).sites.push({center,transform:matrix.clone()})
  }
  const moving=(a,g,m,y,z=0,w=1,h=1,d=1)=>{
    const mesh=new T.Mesh(g,m),p=local(a,0,z)
    mesh.position.set(p.x,y,p.z)
    mesh.rotation.y=a.angle
    mesh.scale.set(w,h,d)
    mesh.receiveShadow=true
    root.add(mesh)
    return mesh
  }
  // Pressure mats remain flush with the floor. No posts protrude into
  // the swept volume of either drive or the adjacent bypass lanes.
  for(const r of locks?.routes||[]){
    const indicator=lamp(0xff6132)
    for(const [i,mark] of [r.entry,r.exit].entries()){
      const mat={...mark,angle:r.angle}
      add(mat,steel,0,.026,0,4.32,.046,3.4)
      add(mat,dark,0,.05,0,4.04,.008,2.92)
      for(const side of [-1,1]){
        add(mat,indicator,0,.061,side*1.52,4.12,.022,.077)
        for(let n=-4;n<=4;n++){
          const z=n*.296
          add(mat,salt,side*1.71,.064,z,.46,.012,.121,box,0,0,side*.53)
        }
        for(let n=-1;n<=1;n++)add(mat,i?indicator:salt,side*.47,.065,n*.69,1.08,.013,.126,box,0,0,-side*.54)
        // Recessed tracking lamps run between the paired pads.
        for(let n=2;n<2*r.reach-1.5;n+=1.2)if(!i){
          add(mat,dark,side*1.48,.025,-n,.172,.044,.58)
          add(mat,indicator,side*1.48,.054,-n,.091,.016,.47)
        }
      }
    }
    animated.push(()=>{
      const done=completed.has(r.kind)
      const waiting=r.kind==='compress'&&!completed.has('rotate')
      indicator.color.setHex(done?0x81e4ff:waiting?0x554a3a:r.green?0x79ff9b:0xff5530)
    })
  }
  // Keep suspended fixtures tied to masonry, including on the wider rings.
  const ties=(a,h,span)=>{
    for(const side of [-1,1]){
      const start=local(a,side*span,0)
      const near=maze.nearby(start,25).filter(w=>!w.moving&&w.h>h+5)
      let best=Infinity,end
      for(const w of near){
        const d=distance(w,start)
        if(d<best){end=w;best=d}
      }
      if(!end)continue
      const y=h+Math.min(21,4+best*.7),length=hypot(best,y-h)
      add({x:(start.x+end.x)/2,z:(start.z+end.z)/2,angle:atan2(end.x-start.x,end.z-start.z)},
        dark,0,(h+y)/2,0,.074,length,.074,rod,Math.atan2(best,y-h))
      add(a,rust,side*span,h,0,.19,.42,.18)
    }
  }
  // Tilted fragments preserve a flat surface for the player controller.
  for(const a of [...blocks,...(platform?[platform]:[])]){
    add(a,stone,0,a.h*.45,0,2.24,a.h*.9,2.21)
    add(a,stone,0,a.h-.111,0,2.4,.222,2.4)
    for(const side of [-1,1]){
      for(let i=0;i<4;i++){
        const z=rnd()*1.7-.85
        add(a,rust,side*1.16,a.h*.5,z,.046,a.h*.9,.046,rod,.17*rnd(),.12*rnd())
      }
      add(a,steel,side*.96,a.h*.5,1.108,.1,a.h,.1)
      add(a,stone,side*.6,.21,-1.12,.83,.42,.39,box,0,side*.12)
    }
    const paint=a===platform?salt:rust
    for(let j=.26;j<a.h;j+=.38)add(a,paint,0,j,1.22,.75,.057,.09)
    for(const side of [-1,1])add(a,rust,side*.38,a.h*.48,1.18,.063,a.h,.117)
    if(a===platform){
      add(a,dark,0,a.h+.095,-.81,1.08,.19,.54)
      for(const side of [-1,1]){
        add(a,brass,side*.39,a.h+.25,-.81,.064,.25,.35)
        add(a,orange,side*1.04,a.h-.09,1.207,.25,.038,.02)
      }
      const fuse=moving(a,rod,orange,a.h+.31,-.81,.155,.73,.155)
      fuse.rotateZ(PI/2)
      animated.push(()=>{fuse.visible=!state.fuse})
    }
  }
  // Valve wheels are bidirectional for access from either approach. One
  // illuminated strip identifies the inlet, two identify the discharge.
  if(inlet)for(const a of [inlet,drain]){
    const first=a===inlet,key=first?'inlet':'drain'
    const enamel=first?salt:turquoise,lit=first?lampA:lampB
    add(a,steel,0,.32,0,.91,.64,.83)
    add(a,rust,0,.87,0,.57,1.2,.57,rod)
    for(const y of [.31,.64,.7,1.24,1.33])add(a,enamel,0,y,0,.68,.053,.68,rod)
    add(a,dark,0,1.58,0,.85,.39,.53)
    for(const side of [-1,1]){
      add(a,steel,0,1.05,.38*side,.17,.43,.17,rod,PI/2)
      for(let j=0;j<(first?1:2);j++)add(a,lit,(first?0:j*.22-.11),1.58,.272*side,.086,.244,.025)
      const wheel=moving(a,ring,enamel,1.05,.53*side)
      for(let j=0;j<3;j++){
        const bar=new T.Mesh(box,enamel)
        bar.scale.set(.715,.041,.049);bar.rotation.z=j*PI/3
        wheel.add(bar)
      }
      const handle=new T.Mesh(rod,lit)
      handle.rotation.x=PI/2
      handle.scale.set(.074,.195,.074);handle.position.set(0,.352,.087*side)
      wheel.add(handle)
      const bind=wheel.quaternion.clone(),spin=new T.Quaternion(),axis=new T.Vector3(0,0,1)
      let turn=0
      animated.push(dt=>{
        turn=T.MathUtils.damp(turn,state[key]?PI*2.5:0,5,dt)
        wheel.quaternion.copy(bind).multiply(spin.setFromAxisAngle(axis,turn))
        if(state[key])lit.color.setHex(0x72ffb2)
      })
    }
  }
  for(const c of [...caches,...relays]){
    const relay=c.nest==null,h=relay?1.33:.61
    add(c,dark,0,h*.5,0,.8,h,.53)
    add(c,steel,0,h-.036,0,.86,.08,.56)
    for(const side of [-1,1]){
      add(c,rust,side*.3,h*.5,0,.074,h+.073,.58)
      if(relay){
        add(c,brass,side*.42,.59,0,.128,1.23,.128,rod)
        for(let j=0;j<6;j++)add(c,steel,0,.27+j*.08,side*.269,.42,.035,.026)
      }
    }
    if(c===machine){
      // A pair of tall pulse lamps distinguish the pump feed from one-shot
      // flashlight charging cabinets, even when approaching from behind.
      for(const side of [-1,1]){
        add(c,steel,side*.34,1.84,0,.085,1.09,.085,rod)
        add(c,salt,side*.34,1.42,0,.14,.17,.14,rod)
        const mast=moving({...c,...local(c,side*.34,0)},rod,pulseLamp,2.1,0,.112,.56,.112)
        animated.push(()=>{mast.visible=!c.taken&&(!camera||distance(camera.position,c)<68)})
      }
      add(c,dark,0,1.67,0,.68,.28,.18)
      for(const side of [-1,1])for(let j=-1;j<=1;j++)
        add(c,blue,j*.095,1.67,side*.1,.038,.145,.033)
    }
    const light=moving(c,box,relay?pulseLamp:c.nest?orange:blue,h-.14,0,.45,.078,.58)
    animated.push(()=>{light.visible=!c.taken&&(!camera||distance(camera.position,c)<46)})
  }
  // The nest packs shed exoskeletons into clumps. Ribbed collars, binders
  // and sensor pods surround the caches, including specular inner sacs.
  for(const c of caches)if(c.nest){
    for(let j=0;j<12;j++){
      const x=(j%2?1:-1)*(.58+rnd()*.86),z=rnd()*1.6-1.27,h=.37+rnd()*1.24
      add(c,egg,x,h*.45,z,.56,h,.54,sphere)
      for(let k=0;k<4;k++)add(c,shell,x,h*(.16+k*.14),z,.48+.11*sin(k),.064,.48+.11*sin(k),rod)
      add(c,danger,x,h*.76,z+.178,.079,.142,.081,sphere)
    }
  }
  // Steel vault under the southern deck. Ceiling ribs and warm guide strips
  // line the runs. The west compression fields use contrasting red chevrons.
  for(const c of cells){
    const a={x:c.x,z:c.z,angle:-c.angle}
    const span=2*hypot(c.x,c.z)*sin(PI/(c.band<4?32:c.band<11?64:128))
    if(c.sector===4){
      for(const sign of [-1,1]){
        add(a,steel,0,4.15,sign*5,span+.94,.38,.35)
        add(a,dark,0,3.96,sign*5,span+.94,.07,.68)
        add(a,rust,3*sign,4.07,0,.33,21,.33,rod,PI/2)
        add(a,dark,3*sign,3.81,sign*5,1.58,.19,.41)
        if(c.id%3!==1)add(a,orange,3*sign,3.71,sign*5,1.3,.039,.19)
      }
    }
    if(c.sector===2&&c.id%3!==0){
      ties(a,6.73,span*.36)
      for(let k=0;k<3;k++){
        const z=-.9+k*.91
        add(a,k===0?rust:steel,0,6.77,z,.69,span+1.84,.69,rod,0,PI/2)
        for(const sign of [-1,1])add(a,dark,sign*3.54,6.77,z,.85,.23,.85,rod,0,PI/2)
      }
      add(a,dark,0,6.11,0,span+1.8,.36,3.09)
      for(let j=-4;j<=4;j++)add(a,pulseLamp,j*.59,5.92,0,.31,.05,.43)
    }
    if(c.sector===6&&c.id%3===0)for(let j=-2;j<=2;j++)for(const side of [-1,1]){
      add(a,red,side*.56,.041,j*.91,1.41,.022,.17,box,0,0,side*.49)
      add(a,danger,side*1.29,.041,j*.91,.077,.022,.18)
    }
  }
  // Drive supports are embedded in concrete so they never obstruct an open
  // bypass. Suspended cables create distinct silhouettes on long sight lines.
  for(const w of maze.walls)if(!w.moving&&w.w>7){
    if(w.sector===0&&w.z< -176)for(const side of [-1,1]){
      const z=side*(w.d*.5+.05)
      add(w,dark,0,5.7,z,1.08,11.4,.16)
      for(const x of [-.46,.46])add(w,brass,x,5.7,z,.074,11.4,.2)
      for(let i=0;i<3;i++)add(w,exit,0,3+i*.89,z+side*.089,.54,.18,.068)
    }
    if(w.sector===2||w.sector===6){
      for(const side of [-1,1]){
        const z=side*(w.d*.5+.14)
        for(let j=-1;j<=1;j++){
          add(w,j?rust:dark,j*.6,9,z,.47,18,.47,rod)
          for(let k=0;k<5;k++)add(w,steel,j*.6,1+k*3.7,z,.57,.29,.57,rod)
        }
        add(w,w.sector===6?danger:pulseLamp,0,2.68,z,.59,.081,.59,rod)
      }
    }
    if(w.sector===5&&w.w>13){
      for(const sign of [-1,1]){
        const h=1+rnd()*6
        add(w,stone,0,h*.46,sign*(w.d*.5-.35),w.w*.54,h,1.41,box,0,sign*.08)
        for(let j=-3;j<=3;j++)
          add(w,rust,j*.29,h,sign*(w.d*.5+.14),.049,1+rnd()*2,.049,rod,0,rnd()*.41-.23)
      }
    }
    if(w.sector===7&&w.w>9)for(const side of [-1,1]){
      for(let j=0;j<6;j++){
        const h=2+rnd()*5
        const z=side*(w.d*.5+.22),x=rnd()*3-1.5
        add(w,shell,x,h,z,.77,2.35,.83,sphere)
        add(w,egg,x,h,z+side*.23,.64,1.54,.64,sphere)
        add(w,shell,x,h+4,z,.074,8,.074,rod)
        for(let k=-1;k<=1;k++)add(w,danger,x+k*.095,h+.09,z+side*.55,.054,.068,.078,sphere)
      }
    }
  }
  for(let z=-158;z>-493;z-=10){
    const a={x:0,z}
    if(!maze.clear(a,a,1.3))continue
    for(const side of [-1,1]){
      add(a,dark,side*2.3,.028,0,.23,.04,3.22)
      add(a,exit,side*2.3,.052,0,.105,.017,2.82)
      add(a,exit,side*.48,.052,0,1.26,.019,.135,box,0,0,-side*.63)
    }
  }
  let leaves
  scene.traverse(o=>{if(o.material?.name==='Hedgerow')leaves=o.material})
  const card=new T.PlaneGeometry()
  if(leaves){
    const green=own(leaves.clone())
    green.vertexColors=false
    green.color.setHex(0x9ca384)
    const cards=Array.from({length:4},(_,i)=>{
      const geo=card.clone(),uv=geo.attributes.uv
      for(let j=0;j<uv.count;j++)uv.setXY(j,(uv.getX(j)+i)*.25,.75+uv.getY(j)*.25)
      return geo
    })
    for(const c of curtains){
      ties(c,5.75,6.5)
      add(c,rust,0,5.75,0,.161,15,.16,rod,0,PI/2)
      for(let j=-9;j<=9;j++){
        const x=j*.67,z=.61*rnd()-.31
        const base=.11+rnd()**2*3.2
        add(c,dark,x,(5.75+base)/2,z,.027,5.75-base,.032,rod,.036,.035)
        for(let y=5.52;y>base;y-=.92){
          add(c,green,x+.22*rnd(),y,z,1.6+rnd(),2.06,1,cards[Math.floor(rnd()*4)],rnd()*.48-.24,rnd()*.36-.18,rnd()-.5)
        }
      }
    }
  }
  for(const {g,m,sites} of batches.values()){
    const mesh=new T.Mesh(g,m)
    mesh.name='Sector dressing'
    mesh.receiveShadow=true
    mesh.castShadow=m===steel||m===stone||m===rust
    field.add(mesh,sites,world.mobile?63:89)
  }
  // RingGeometry looks up in +Y after rotation. Its local +Y points north.
  function wedge(index,y,mat,period){
    const g=new T.RingGeometry(74,493,80,13,PI/2-index*PI/4-PI/8,PI/4)
    const {position,uv}=g.attributes
    for(let i=0;i<position.count;i++)uv.setXY(i,position.getX(i)/period,position.getY(i)/period)
    g.rotateX(-PI/2)
    const m=new T.Mesh(g,mat)
    m.position.y=y;m.receiveShadow=true;root.add(m)
    return m
  }
  const ceiling=tint(stone,0x6a6861)
  ceiling.side=T.DoubleSide
  const roof=wedge(4,4.31,ceiling,1)
  roof.castShadow=true
  // Keep the sky's day/night response and a broad rippled reflection
  // without a second camera pass. No change to the gameplay water height.
  const waterMat=flat(0x42696c,.135,.16)
  waterMat.transparent=true;waterMat.opacity=.73;waterMat.depthWrite=false
  const normal=nature.floor?.normalMap?.clone()
  if(normal){
    textures.push(normal)
    waterMat.normalMap=normal;waterMat.normalScale.set(.215,.386)
    normal.repeat.set(.233,.519)
    normal.rotation=.41
  }
  const water=wedge(3,.146,waterMat,1)
  // Mesh bounds enclose most of the maze. Clip the two polar surfaces by
  // eye distance to the nearest point on their angular extent.
  function nearWedge(index){
    if(!camera||camera.position.y>25)return true
    const {x,z}=camera.position,angle=atan2(x,-z)-index*PI/4
    const delta=Math.max(0,Math.abs(atan2(sin(angle),cos(angle)))-PI/8)
    return delta<=PI/2?hypot(x,z)*sin(delta)<177:hypot(x,z)<147
  }
  function pose(dt,wet){
    field.update()
    pulseLamp.color.setHex(pulse(s.elapsed)?0x7affab:0xff661b)
    exit.color.setHex(s.active.size===3?0x89ffdd:0x997048)
    water.position.y=.153*wet-.006
    water.visible=wet>.02&&nearWedge(3)
    if(normal&&water.visible){
      const t=s.elapsed
      normal.offset.set(t*.017+.013*sin(t*.69),t*-.011+.018*sin(t*.51))
      waterMat.normalScale.y=.348+.058*sin(t*.83)
      waterMat.opacity=.73*T.MathUtils.smoothstep(wet,.02,.25)
    }
    roof.visible=nearWedge(4)
    for(const update of animated)update(dt)
  }
  pose(0,1)
  function dispose(){
    root.removeFromParent()
    const geometries=new Set([box,rod,sphere,ring,card])
    root.traverse(o=>{
      if(o.geometry)geometries.add(o.geometry)
      if(o.isInstancedMesh)o.dispose()
    })
    for(const g of geometries)g.dispose()
    for(const m of materials)m.dispose()
    for(const t of textures)t.dispose()
  }
  return {pose,dispose}
}
