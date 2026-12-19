import {stockpile} from './stock.js'
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'

export const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const color=(n)=>new T.MeshBasicMaterial({color:n})
const group=(scene,p,y=0)=>{
  const g=new T.Group()
  scene.add(g)
  g.position.set(p.x,y,p.z)
  return g
}
function batch(g){
  const batches=new Map()
  function add(m,geo,x,y,z,rx=0,ry=0,rz=0){
    geo.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,y,z)
    if(geo.index)geo=geo.toNonIndexed()
    if(!batches.has(m))batches.set(m,[])
    batches.get(m).push(geo)
  }
  return {
    box(m,x,y,z,w,h,d,r=0,rz=0){
      const b=r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d)
      const a=b.attributes.uv
      for(let i=0;i<a.count;i++)a.setXY(i,a.getX(i)*Math.max(w,d),a.getY(i)*Math.max(h,d))
      add(m,b,x,y,z,0,0,rz)
    },
    pipe(m,x,y,z,r,h,rx=0,rz=0){add(m,new T.CylinderGeometry(r,r,h,14),x,y,z,rx,0,rz)},
    finish(){
      for(const [material,list] of batches){
        const mesh=new T.Mesh(mergeGeometries(list),material)
        mesh.castShadow=mesh.receiveShadow=!material.isMeshBasicMaterial
        g.add(mesh)
      }
    }
  }
}
function decal(parent,w,h,x,y,z,paint,floor=false){
  const c=document.createElement('canvas')
  c.width=512;c.height=Math.round(h/w*512)
  const ctx=c.getContext('2d')
  paint(ctx,c.height)
  const t=new T.CanvasTexture(c)
  t.colorSpace=T.SRGBColorSpace;t.anisotropy=4
  const plane=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:t,transparent:true,depthWrite:false}))
  plane.position.set(x,y,z)
  if(floor)plane.rotation.x=-Math.PI/2
  parent.add(plane)
  return plane
}
export function createProps(scene,maze,nature){
  const {concrete,floor,steel,rust}=nature
  const black=steel.clone();black.color.setHex(0x494747)
  const blue=color(0x7afaff),amber=color(0xffad45)
  const lights=[]
  function offset(p){
    const options=[[2.4,0],[-2.4,0],[0,2.4],[0,-2.4],[1.85,0],[-1.85,0]]
    const spot=options.map(([x,z])=>({x:p.x+x,z:p.z+z})).find(v=>maze.clear(p,v,.98))
    return spot||{x:p.x,z:p.z}
  }
  for(const [i,t] of maze.terminals.entries()){
    const q=offset(t)
    Object.assign(t,q)
    maze.obstacles.push({...q,w:1.04,d:.74,h:3.9,angle:0,navigation:true})
    const stem=group(scene,q),{box,pipe,finish}=batch(stem),lit=amber.clone()
    lights.push(lit)
    box(black,0,1.1,0,.85,2.17,.62,.09)
    box(steel,0,.18,0,1.05,.36,.82,.065)
    box(steel,0,1.94,0,1.04,.39,.74,.06)
    for(const s of [-1,1]){
      pipe(rust,s*.421,1,0,.09,1.5)
      box(lit,s*.45,1.93,0,.045,.26,.76)
      box(steel,0,1.22,s*.32,.72,.81,.14,.06)
      box(black,0,1.22,s*.4,.62,.66,.04)
      box(lit,0,1.25,s*.433,.27,.27,.024,.01,Math.PI/4)
      box(black,0,1.25,s*.45,.19,.19,.02,0,Math.PI/4)
      for(let n=-4;n<=4;n++)box(steel,n*.052,.57,s*.32,.023,.23,.058)
      for(let j=0;j<=i;j++)box(lit,(j-i/2)*.082,1.93,.376*s,.043,.22,.018)
      box(steel,.29*s,2.94,0,.07,1.65,.13)
      box(lit,.29*s,3.39,0,.08,.54,.142)
    }
    pipe(black,0,2.8,0,.08,1.41)
    pipe(lit,0,3.06,0,.127,.7)
    for(let j=0;j<5;j++)pipe(rust,0,2.24+j*.09,0,.18,.055)
    finish()
    stem.name='Signal '+(i+1)
  }
  // Outbound pressure lock. The lit rings can be seen from the final corridor.
  let radio
  const beacon=amber.clone()
  if(maze.radio){
    const at=maze.radio
    maze.obstacles.push({...at,w:.97,h:1.4,d:.57,angle:0,navigation:true})
    radio=group(scene,at)
    const {box,pipe,finish}=batch(radio)
    box(black,0,.095,0,1.06,.17,.68,.03)
    box(steel,0,.57,0,.74,.95,.39,.02)
    box(black,0,1.23,0,.96,.61,.46,.052)
    box(steel,-.108,1.26,.235,.65,.4,.035,.01)
    box(black,-.108,1.26,.26,.575,.34,.024,.008)
    box(rust,0,.92,.275,.94,.09,.31,.02)
    for(let j=0;j<9;j++)box(black,-.27+j*.068,.975,.343,.047,.024,.061)
    for(let j=0;j<3;j++){
      pipe(steel,.333,1.12+j*.113,.25,.04,.083,Math.PI/2)
      box(beacon,.331,1.45,.24,.118,.023,.01)
    }
    for(let i=-16;i<=16;i++)box(beacon,-.107+i*.015,1.25,.276,.006,.012+.17*Math.cos(i*4.15)**2*Math.exp(-i*i/78),.006)
    for(let i=0;i<7;i++)box(black,-.31+i*.102,.71,.201,.055,.15,.015)
    pipe(black,-.36,1.66,-.098,.051,.31)
    pipe(steel,-.36,2.12,-.098,.012,1)
    pipe(beacon,-.36,2.62,-.098,.024,.12)
    finish()
    decal(radio,.57,.088,0,.45,.21,c=>{
      c.fillStyle='#cec39a';c.fillRect(0,0,512,80);c.fillStyle='#1e2421';c.font='bold 52px monospace'
      c.fillText('RX  /  01',104,54)
    })
  }
  // Keep the number of outdoor lights fixed. Adding and removing a point
  // light during a chase forces every lit WebGL program to recompile.
  const outdoor=new T.PointLight(0xffd99c,0,11)
  outdoor.name='Outlet and flare light'
  scene.add(outdoor)
  let burning=false
  function lightFlare(position,intensity){
    burning=intensity>0
    outdoor.intensity=intensity
    outdoor.color.setHex(burning?0xff3308:0xffd99c)
    outdoor.distance=burning?15:11
    outdoor.decay=burning?1.65:2
    if(burning)outdoor.position.copy(position)
  }
  const outlets=[]
  for(const goal of maze.exits||(maze.exitGate?[maze.exit]:[])){
    if(maze.campaign && goal===maze.exits[0])continue
    const lock=group(scene,goal),{box,pipe,finish}=batch(lock)
    outlets.push(lock)
    lock.rotation.y=Math.atan2(goal.x,goal.z)
    const light=color(0xffedb3)
    box(black,0,6,0,9.56,12,1)
    box(steel,0,6,-3.3,9.58,1,6.3)
    for(let i=0;i<4;i++){
      const z=-.64-i*1.42
      box(rust,0,5,z,8.5,.38,.52,.04)
      for(const side of [-1,1]){
        box(steel,3.94*side,2.5,z,.54,5,.56,.08)
        box(light,3.6*side,2.6,z,.14,4.61,.18)
      }
    }
    for(let i=0;i<32;i++)box(light,0,2.96,-.55-i*.001,5.81,.27,.08,0,i*Math.PI/32)

    for(let j=0;j<12;j++)box(steel,0,.031,-j*.54,9.45,.05,.1)
    for(let j=0;j<3;j++)pipe(amber,0,6.33+j*.18,-.67,.044,4.4,0,Math.PI/2)
    finish()
    // Amber direction bars double as low-level approach lights.
    for(const side of [-1,1])for(let j=0;j<4;j++){
      const o=new T.Mesh(new T.BoxGeometry(.1,.03,.96),amber)
      o.position.set(side*2,.034,-7.6-j*1.35);lock.add(o)
    }
    lock.userData.wash=new T.Vector3(0,2.2,-1.6).applyQuaternion(lock.quaternion).add(lock.position)
    lock.userData.outlet=true
  }
  const refuges=[]
  for(const h of maze.hides){
    const q=offset(h)
    Object.assign(h,q)
    const frame=group(scene,q),{box,pipe,finish}=batch(frame)
    box(steel,0,.04,0,1.8,.08,1.8)
    pipe(black,0,.09,0,.81,.08)
    pipe(rust,0,.14,0,.72,.025)
    for(let j=-3;j<=3;j++)box(black,0,.16,j*.15,Math.sqrt(1.65-(j*.3)**2),.04,.09)
    for(const s of [-1,1]){
      box(blue,.8*s,.09,0,.055,.02,1.53)
      pipe(steel,.54*s,.42,-.69,.048,.8)
      pipe(blue,.54*s,.84,-.69,.052,.144)
    }
    pipe(steel,0,.8,-.69,.048,1.12,0,Math.PI/2)
    finish()
    refuges.push(frame)
  }
  // A buried service vault, translated to the current hatch. Access is time-limited.
  const vault=group(scene,{x:0,z:0},-7)
  vault.visible=false
  {
    const {box,pipe,finish}=batch(vault)
    box(floor,0,-.16,-4,7,.32,14)
    box(concrete,0,3.75,-4,7,.5,14)
    for(const s of [-1,1]){
      box(concrete,s*3.3,1.75,-4,.4,3.5,14)
      box(concrete,0,1.75,-4+s*6.8,7,3.5,.4)
      for(let i=0;i<4;i++){
        pipe(i%2?rust:steel,(2.4-i*.35)*s,3,-4,.11,13.8,Math.PI/2)
        pipe(rust,s*.47,1.8,2,.038,3.6)
      }
    }
    for(let j=0;j<11;j++)pipe(steel,0,j*.32+.17,2,.031,1,0,Math.PI/2)
    for(let i=0;i<6;i++){
      const z=2-i*2.4
      for(const s of [-1,1])box(steel,s*3,1.7,z,.25,3.4,.25,.03)
      box(black,0,2.82,z,6,.22,.32)
      box(i%2?amber:blue,0,2.698,z,1.65,.034,.132)
    }
    for(let i=0;i<11;i++){
      box(black,(i-5)*.42,1.19,-10.3,.416,2.38,.45,.073)
      for(let j=0;j<12;j++)box((i+j)%3?blue:amber,(i-5)*.42,1+j*.09,-10.068,.11,.015,.04)
    }
    finish()
    for(let j=0;j<3;j++){
      const l=new T.PointLight(j===1?0xff9545:0x86dfff,11,6.4)
      l.position.set(0,2.45,1.8-j*4.8)
      vault.add(l)
    }
    decal(vault,2.4,2,0,.012,.3,(c,h)=>{
      c.fillStyle='#bbffff';c.textAlign='center';c.font='bold 60px monospace';c.fillText('ASCEND',256,h/2)
      c.font='100px sans-serif';c.fillText('↓',256,h*.84)
    },true)
  }
  const stock=maze.gates?stockpile(scene,maze,{group,batch,steel,rust,black,color}):null
  const marks=[]
  function mark(p){
    const pos={x:p.x,z:p.z}
    const obj=decal(scene,.85,.94,p.x,p.y+.034,p.z,(c,h)=>{
      c.lineWidth=21;c.lineCap='round';c.strokeStyle='#fffad9'
      c.beginPath();c.moveTo(110,266);c.lineTo(261,80);c.lineTo(409,270);c.moveTo(258,87);c.lineTo(250,482);c.stroke()
      for(let i=0;i<6000;i++)c.clearRect(Math.random()*512,Math.random()*h,1+Math.random()*8,5)
    },true)
    obj.rotation.order='YXZ';obj.rotation.y=p.yaw
    marks.push({...pos,obj})
    if(marks.length>64)removeMark()
  }
  function removeMark(){
    const {obj}=marks.shift()
    scene.remove(obj);obj.geometry.dispose();obj.material.map.dispose();obj.material.dispose()
  }
  const rock=new T.Mesh(new T.IcosahedronGeometry(.08,0),concrete)
  scene.add(rock);rock.visible=false
  const velocity=new T.Vector3()
  function throwStone(p){
    rock.visible=true
    velocity.set(0,0,-15).applyEuler(new T.Euler(p.pitch,p.yaw,0,'YXZ'))
    velocity.y+=4
    rock.position.set(p.x,p.y+p.eye-.19,p.z)
  }
  function step(dt,onImpact){
    if(!rock.visible)return
    const a=rock.position,b=a.clone().addScaledVector(velocity,dt)
    velocity.y-=15*dt
    rock.rotation.x+=dt*6
    if(b.y<.075||!maze.clear(a,b,.075)){
      rock.visible=false;onImpact(a.clone())
    }else a.copy(b)
  }
  function reset(){
    for(const o of maze.supplies||[])o.taken=false
    beacon.color.copy(amber.color)
    while(marks.length)removeMark()
    rock.visible=vault.visible=false
    lightFlare(null,0)
    for(const l of lights)l.color.copy(amber.color)
  }
  function update(camera){
    if(radio)radio.visible=distance(camera.position,maze.radio)<68
    stock?.(camera)
    for(const frame of refuges)frame.visible=distance(frame.position,camera.position)<74
    let nearest=102
    if(!burning)outdoor.intensity=0
    for(const lock of outlets){
      const range=distance(lock.position,camera.position)
      lock.visible=range<102
      if(!burning&&range<nearest){
        nearest=range
        outdoor.position.copy(lock.userData.wash)
        outdoor.intensity=72*(1-T.MathUtils.smoothstep(range,80,102))
      }
    }
  }
  return {beacon,lights,marks,mark,throwStone,step,reset,vault,update,lightFlare}
}
