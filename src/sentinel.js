import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

const V = THREE.Vector3, Q = THREE.Quaternion
const { sin, cos, PI, exp } = Math
const clamp = THREE.MathUtils.clamp
const forward = new V(0,0,-1)
const up = new V(0,1,0)

// A tiled patina mask, used as both microsurface roughness and relief.
function patina() {
  const n=256, data=new Uint8Array(n*n*4)
  const dermis=new Uint8Array(n*n*4), oxide=new Uint8Array(n*n*4)
  let seed=423
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
  const field=Float32Array.from({length:n*n},random)
  function sample(x,y,f) {
    const a=Math.floor(x), b=Math.floor(y), u=x-a,v=y-b
    const at=(i,j)=>field[(j%f)*n+(i%f)]
    return (at(a,b)*(1-u)+at(a+1,b)*u)*(1-v)+(at(a,b+1)*(1-u)+at(a+1,b+1)*u)*v
  }
  for(let y=0;y<n;y++) for(let x=0;x<n;x++) {
    const k=(y*n+x)*4
    let h=0
    for(let f=4;f<=n;f*=2) h+=sample(x*f/n,y*f/n,f)/7
    const pore=random()<.036
    const a=clamp(160+(h-.5)*300+(pore?-66:0),40,255)
    data.set([a,a,a,255],k)
    // At the borders between large pigmentation cells, darken vessels and pits.
    const field=.56*sample(x/32,y/32,8)+.24*sample(x/8,y/8,32)+.2*h
    const rust=clamp((field+.5*h-.825)*7,0,1)
    const gash=Math.abs(sin(x*.41+y*.043+h*.57))>.996 && h>.487
    const steel=clamp(142+537*(h-.5)+(gash?96:0)-(pore?119:0),12,255)
    oxide.set([steel,steel*(1-rust*.63),steel*(1-rust*.8),255],k)
    const thin=exp(-((field-.46)**2)*2450)
    const mottling=clamp(192+420*(h-.5)+120*(field-.5)-(pore?91:0),17,255)
    dermis.set([mottling*(1-.37*thin),mottling*(1-.71*thin),mottling*(1-.63*thin),255],k)
  }
  const m=new THREE.DataTexture(data,n,n)
  m.wrapS=m.wrapT=THREE.RepeatWrapping
  m.repeat.set(2.4,2.4)
  m.minFilter=THREE.LinearMipmapLinearFilter
  m.magFilter=THREE.LinearFilter
  m.generateMipmaps=true; m.needsUpdate=true
  const pores=new THREE.DataTexture(dermis,n,n)
  pores.wrapS=pores.wrapT=THREE.RepeatWrapping
  pores.repeat.setScalar(2.14)
  pores.minFilter=THREE.LinearMipmapLinearFilter
  pores.magFilter=THREE.LinearFilter
  pores.generateMipmaps=true; pores.needsUpdate=true
  const metal=new THREE.DataTexture(oxide,n,n)
  metal.wrapS=metal.wrapT=THREE.RepeatWrapping
  metal.repeat.setScalar(1.42)
  metal.minFilter=THREE.LinearMipmapLinearFilter
  metal.magFilter=THREE.LinearFilter
  metal.generateMipmaps=true; metal.needsUpdate=true
  return {micro:m,pores,metal}
}

function radialTexture(power) {
  const n=64, data=new Uint8Array(n*n*4)
  for(let i=0;i<n*n;i++) {
    const d=Math.hypot((i%n+.5)*2/n-1,(Math.floor(i/n)+.5)*2/n-1)
    data.set([255,255,255,255*Math.max(0,1-d)**power],4*i)
  }
  const t=new THREE.DataTexture(data,n,n)
  t.magFilter=t.minFilter=THREE.LinearFilter
  t.needsUpdate=true
  return t
}

export async function createSentinel() {
  const loader=new GLTFLoader()
  const [{scene:root},{scene:far}]=await Promise.all(['sentinel','sentinel-far'].map(name=>
    loader.loadAsync(new URL('../assets/'+name+'.glb',import.meta.url).href)))
  const pat=patina(),pairs=new Map()
  function match(a,b){
    if(a.name!==b.name||a.children.length!==b.children.length)throw Error('Incompatible Sentinel LOD')
    if(a.isMesh)pairs.set(a.geometry,b.geometry)
    a.children.forEach((child,i)=>match(child,b.children[i]))
  }
  match(root,far)
  function create(){
    const actor=rig(root.clone(),pat)
    const parts=[]
    actor.root.traverse(o=>{
      if(o.isMesh&&pairs.has(o.geometry))parts.push([o,o.geometry,pairs.get(o.geometry)])
    })
    let low=false
    actor.lod=(range,budget)=>{
      const next=range>(budget?13:23)+(low?-1:1)
      if(next!==low)for(const [o,hi,lo] of parts)o.geometry=next?lo:hi
      low=next
    }
    return actor
  }
  return {...create(),create}
}

// Each actor has independent joint transforms while sharing geometry and surface maps.
function rig(root,pat){
  const node=(name)=>root.getObjectByName(name)
  const body=node('Carapace'), mask=node('Mask')
  let amber
  root.traverse(o=>{
    if (!o.isMesh) return
    o.castShadow=true; o.receiveShadow=true
    const m=o.material
    m.side=THREE.FrontSide
    if (m.name==='Amber') { amber=o.material=m.clone(); return }
    m.bumpMap=m.roughnessMap=pat.micro
    if (m.name==='Chrysalis') {
      m.roughness=.55; m.bumpScale=.009; m.map=pat.pores; m.color.setScalar(1.89)
    } else {
      m.metalness=.59; m.roughness=.447; m.bumpScale=.003; m.map=pat.metal; m.color.setScalar(2.54)
    }
  })
  const halo=new THREE.SpriteMaterial({
    map:radialTexture(2.7),color:0xff6f14,transparent:true,opacity:.78,
    blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false
  })
  for(const side of [-1,1]){
    const eye=new THREE.Sprite(halo)
    eye.position.set(side*.253,side*.065-.127,-.902)
    eye.scale.setScalar(side>0?.36:.266)
    mask.add(eye)
  }
  const contactMap=radialTexture(1.7)
  const contactMat=new THREE.MeshBasicMaterial({map:contactMap,color:0x050200,transparent:true,depthWrite:false,opacity:.94})
  const plane=new THREE.PlaneGeometry(1,1)
  const contact=(x,z,w,h)=>{
    const o=new THREE.Mesh(plane,contactMat)
    o.rotation.x=-PI/2; o.position.set(x,.033,z); o.scale.set(w,h,1)
    root.add(o)
    return o
  }
  contact(0,0,4.6,6.3)
  contact(0,0,2.8,4.2)
  const fangs=[node('Fang0'),node('Fang1')]
  const tailSegments=Array.from({length:10},(_,i)=>node('Spine'+i))
  const legs=Array.from({length:8},(_,i)=>{
    const hip=node('Hip'+i), knee=node('Knee'+i), claw=node('Claw'+i)
    const [x,y,z]=claw.userData.toe
    const toe=new V(x,z,-y)
    const rest=body.position.clone().add(hip.position).add(knee.position).add(claw.position).add(toe)
    const offset=((i%2+(i>=4?1:0))%2)*.5+.066*(i%4)
    return {hip,knee,claw,toe,rest,offset,
      L:knee.position.length(),M:claw.position.length(),
      thigh:knee.position.clone().normalize(), shin:claw.position.clone().normalize(),
      shadow:contact(rest.x,rest.z,.54,.61),
      lock:new V(),from:new V(),target:new V(),swing:false}
  })
  let phase=0, effort=0, bank=0, focus=0, lastPos=null, lastRot=new Q()
  const start=new V(), ankle=new V(), goal=new V(), bend=new V(), axis=new V()
  const inv=new Q(), hipRot=new Q(),shinRot=new Q(),clawRot=new Q(),delta=new V()
  // Restrict stance and the knee pole to the creature side of each nearby
  // wall. Work with a small array of planes in root space, once per frame.
  const planes=[], localUp=new V(), correction=new V(), pole=new V(), perpendicular=new V()
  let planeCount=0
  function collectPlanes(maze) {
    planeCount=0
    if(!maze) return
    const p=root.position
    localUp.copy(up).applyQuaternion(inv)
    if(localUp.y<.96) return
    for(const w of maze.nearby?maze.nearby(p,5):maze.walls) {
      const dx=p.x-w.x, dz=p.z-w.z
      if(w.h<1 || Math.max(Math.abs(dx),Math.abs(dz))>(w.w+w.d)*.5+4) continue
      const c=cos(w.angle||0),s=sin(w.angle||0)
      const u=c*dx-s*dz, v=s*dx+c*dz
      const dU=Math.abs(u)-w.w/2, dV=Math.abs(v)-w.d/2
      const d=Math.max(dU,dV)
      if(d>4 || d<.24) continue
      const face=planes[planeCount]??={normal:new V(), tangent:new V()}
      planeCount++
      face.normal.set(dU>dV?c:s,0,dU>dV?-s:c)
        .multiplyScalar(Math.sign(dU>dV?u:v)).applyQuaternion(inv)
      face.tangent.set(dU>dV?s:c,0,dU>dV?c:-s).applyQuaternion(inv)
      face.offset=dU>dV?v:u
      face.halfLength=(dU>dV?w.d:w.w)/2
      face.distance=d
    }
  }
  function keepOut(v,radius) {
    for(let i=0;i<planeCount;i++) {
      const plane=planes[i]
      const intrusion=radius-plane.distance-v.dot(plane.normal)
      if(intrusion<=0) continue
      const edge=Math.abs(v.dot(plane.tangent)+plane.offset)-plane.halfLength
      if(edge<radius+.25) v.addScaledVector(plane.normal,intrusion*clamp(1+(radius-edge)*4,0,1))
    }
  }
  function update(dt,speed,time,maze,actor) {
    const t=time, current=root.position, orientation=root.quaternion
    inv.copy(orientation).invert()
    const rotationStep=lastRot.angleTo(orientation)
    const reset=!lastPos || current.distanceToSquared(lastPos)>4 || rotationStep>1
    if(!lastPos) lastPos=current.clone()
    collectPlanes(maze)
    delta.copy(current).sub(lastPos).applyQuaternion(inv)
    const turn=reset?0:rotationStep/Math.max(.001,dt)
    const rate=Math.min(4.22,.572+speed*.443+turn*.326)
    const yawDelta=reset?0:2*(orientation.y*lastRot.w-orientation.w*lastRot.y)
    bank+=(clamp(yawDelta/Math.max(.003,dt),-4,4)-bank)*(1-exp(-dt*8))
    const twitch=Math.tanh(6*sin(1.62*t+1.21*cos(t*.91)+.47*cos(t*4.11)))
    focus+=(twitch-focus)*(1-exp(-dt*15))
    const moving=speed>.06 || turn>.1
    effort+=((moving?Math.min(1,.22+speed*.13):0)-effort)*(1-exp(-dt*12))
    if(moving || effort>.04) phase+=dt*rate
    const rhythm=phase*PI*2
    const breath=sin(t*2.43+.28*sin(3*t)), flinch=Math.max(0,sin(t*2.13))**12
    const snatch=effort*Math.max(0,cos(t*5.61+.71*breath))**8
    body.position.y=1.34+.042*breath+effort*(.066*sin(rhythm*2)-.098)+.037*flinch
    body.position.x=effort*.098*cos(rhythm)-.039*bank
    body.rotation.set(.023*breath-.034*flinch-effort*.055,.026*cos(t*1.7)-bank*.028,effort*.068*cos(rhythm)+.021*sin(t*3.1)+bank*.037)
    mask.position.z=-.81-.036*breath-.134*snatch
    mask.rotation.set(.039*sin(t*3.7)+.09*effort-.045*flinch+.12*snatch,.159*focus*(1-effort)+bank*.052,.077*sin(2.71*t)+.106*focus)
    const charge=actor?.charge||0, snap=actor?.snap||0
    // Follow the simulation's variable day/night windup and confirmed
    // contact. A dodge may cancel the tell without triggering recovery.
    const strike=Math.max(THREE.MathUtils.smoothstep(snap,0,1),THREE.MathUtils.smoothstep(charge,.78,1))
    const coil=THREE.MathUtils.smoothstep(charge,0,.72)*(1-strike)
    const sight=Math.max(coil,strike)
    body.position.y+=.139*coil-.08*strike
    body.rotation.x+=.15*coil-.18*strike
    mask.position.z+=.146*coil-.187*strike
    mask.rotation.y*=1-sight
    mask.rotation.z*=1-.78*sight
    const open=.43*coil+.081+(.078*sin(t*3.8)+.041*cos(t*24)+.13*effort+.266*snatch)*(1-sight)
    fangs[0].rotation.set(.04*breath,open,.067*flinch)
    fangs[1].rotation.set(.04*cos(t*6.1),-open*.797-.047*breath,-.12*flinch)
    for(let i=0;i<10;i++) {
      const tail=tailSegments[i]
      tail.rotation.x=.038*sin(t*3.5-i*.41)+.015*effort+(.023*coil-.031*strike)*(1-i*.09)
      tail.rotation.z=.043*sin(t*2.87-i*.51)-.009*bank
    }
    amber.emissiveIntensity=5*Math.max(charge,strike)+3.4+effort*3+.56*sin(t*5)
    halo.opacity=Math.min(1,.66+effort*.29+.05*sin(t*5)+.22*sight)

    for(const leg of legs) {
      const {hip,knee,claw,L,M,rest,toe,shadow,from,lock,target}=leg
      const progress=(phase+leg.offset)%1
      const swing=progress<.43 && (moving||effort>.04)
      if(reset) { lock.copy(rest).applyQuaternion(orientation).add(current); leg.swing=false }
      if(swing&&!leg.swing || reset) from.copy(lock)
      if(swing) {
        // Plant the foot ahead of the centre of mass. Through stance its
        // world anchor stays fixed even when the torso turns on the spot.
        const u=progress/.43, lead=Math.min(.66,speed*.298/rate)
        target.copy(rest)
        if(delta.lengthSq()>1e-8) target.addScaledVector(axis.copy(delta).normalize(),lead)
        else target.addScaledVector(forward,lead)
        target.y=rest.y
        target.applyQuaternion(orientation).add(current)
        lock.copy(from).lerp(target,u*u*(3-2*u))
      } else if(leg.swing) lock.copy(target)
      leg.swing=swing
      const lift=swing?sin(PI*progress/.43)**1.36*(.131+.287*effort)*(1+.127*cos(leg.offset*12)):0
      goal.copy(lock).sub(current).applyQuaternion(inv)
      // During wall transitions discard the component normal to the surface.
      goal.y=rest.y
      if(goal.distanceToSquared(rest)>1.22**2) {
        goal.sub(rest).setLength(1.22).add(rest)
        lock.copy(goal).applyQuaternion(orientation).add(current)
      }
      if(planeCount) keepOut(goal,.16)
      shadow.position.set(goal.x,.028,goal.z)
      const contact=1-THREE.MathUtils.smoothstep(lift,.015,.255)
      shadow.visible=contact>.015
      shadow.scale.set(.54*contact,.61*contact,1)
      goal.y+=lift
      start.copy(hip.position).applyQuaternion(body.quaternion).add(body.position)
      clawRot.setFromAxisAngle(axis.copy(up).cross(toe).normalize(),lift*.92)
      ankle.copy(toe).applyQuaternion(clawRot).negate().add(goal)
      axis.copy(ankle).sub(start)
      const d=clamp(axis.length(),Math.abs(L-M)+.001,L+M-.001)
      axis.normalize()
      // Two-link IK in the plane containing this leg's rest-pose pole.
      const a=(L*L-M*M+d*d)/(2*d)
      const h=Math.sqrt(Math.max(0,L*L-a*a))
      bend.copy(leg.thigh).addScaledVector(axis,-leg.thigh.dot(axis)).normalize()
      bend.multiplyScalar(h).addScaledVector(axis,a)
      // The knee lies on a circle perpendicular to the hip-ankle axis.
      // Rotate along that circle to the closest admissible point on a wall.
      for(let i=0;i<planeCount;i++) {
        const plane=planes[i]
        pole.copy(start).add(bend)
        const intrusion=.215-plane.distance-pole.dot(plane.normal)
        if(intrusion<=0 || Math.abs(pole.dot(plane.tangent)+plane.offset)>plane.halfLength+.45) continue
        correction.copy(plane.normal).addScaledVector(axis,-axis.dot(plane.normal))
        const projection=correction.length()
        if(projection<1e-6) continue
        correction.multiplyScalar(1/projection)
        const edge=clamp(bend.dot(correction)+intrusion/projection,-h,h)
        perpendicular.crossVectors(axis,correction)
        let along=Math.sqrt(Math.max(0,h*h-edge*edge))*(bend.dot(perpendicular)<0?-1:1)
        // Of the two circle-plane intersections prefer the one keeping
        // the folded limb clear of the floor, including on sharp turns.
        const midHeight=start.y+axis.y*a+correction.y*edge
        if(midHeight+along*perpendicular.y<.35 && along*perpendicular.y<0) along=-along
        bend.copy(axis).multiplyScalar(a).addScaledVector(correction,edge).addScaledVector(perpendicular,along)
      }
      hipRot.setFromUnitVectors(leg.thigh,goal.copy(bend).normalize())
      shinRot.setFromUnitVectors(leg.shin,axis.multiplyScalar(d).sub(bend).normalize())
      hip.quaternion.copy(body.quaternion).invert().multiply(hipRot)
      knee.quaternion.copy(hipRot).invert().multiply(shinRot)
      claw.quaternion.copy(shinRot).invert().multiply(clawRot)
    }
    lastPos.copy(current)
    lastRot.copy(orientation)
  }
  update(0,0,0)
  return {root,update}
}
