// Scanned aggregate with baked runoff and plant atlases. See authoring/nature.py.
import * as T from 'three'

export async function createNature() {
  const loader = new T.TextureLoader(), cache = new Map()
  async function texture(name,meters=0,color=false) {
    const file = './assets/nature/'+name+(meters ? '.jpg' : '.webp')
    if (!cache.has(file)) cache.set(file,loader.loadAsync(file))
    const t=await cache.get(file)
    if (color) t.colorSpace=T.SRGBColorSpace
    if (meters) {
      t.wrapS=t.wrapT=T.RepeatWrapping
      t.repeat.set(1/meters,1/meters)
    }
    t.anisotropy=4
    return t
  }
  async function scan(name,meters,normalStrength,roughness,metalness=0,roughMap=true) {
    const detail=name==='steel'?'rust':name
    const [map,normalMap,roughnessMap]=await Promise.all([
      texture(name,meters,true),texture(detail+'_n',meters),
      roughMap?texture(detail+'_r',meters):null])
    return new T.MeshStandardMaterial({name,map,normalMap,normalScale:new T.Vector2(normalStrength,normalStrength),roughness,roughnessMap,metalness})
  }
  const [concrete,floor,steel,rust,wood,grass,bark,sheet]=await Promise.all([
    scan('wall',7.4,1.13,1),scan('path',5.8,1.25,.94),scan('steel',2,1.1,.87,.69),
    scan('rust',2,1.35,1,.41),scan('wood',2.3,1,.8,0,false),scan('grass',3.5,.68,1,0,false),scan('bark',2.4,1,.97,0,false),
    texture('hedgerow',0,true)])
  bark.color.setHex(0xc6bca3)
  bark.vertexColors=true
  grass.color.setHex(0xf7f0ed)
  const leaves=new T.MeshLambertMaterial({name:'Hedgerow',map:sheet,alphaTest:.24,side:T.DoubleSide,vertexColors:true})
  const boughs=leaves.clone()
  boughs.side=T.FrontSide
  const root=new T.MeshLambertMaterial({name:'Tendrils',map:bark.map,color:0x736453,side:T.DoubleSide,vertexColors:true})
  return {concrete,floor,steel,rust,wood,grass,bark,decorate(scene,maze,quality=2,camera){
    return plant(scene,maze,quality,leaves,root,bark,camera,boughs)
  }}
}

const V=(x,y,z)=>new T.Vector3(x,y,z)
const tau=2*Math.PI
const up=V(0,1,0)

// Shared spatial index for static details. A template is uploaded once, and
// only the local transforms are copied into its active instance range. The
// index follows the camera in Cartesian space across ring and sector seams.
export function detailField(scene,camera){
  const groups=[],bins=new Map(),step=48
  const direction=V(0,0,0),lastDirection=V(0,0,0),lastPosition=V(Infinity,0,0)
  const bucket=(x,z)=>Math.floor(x/step)*10000+Math.floor(z/step)
  let maximum=0
  function add(template,sites,range,options={}){
    if(!template || !sites.length)return
    const mesh=new T.InstancedMesh(template.geometry,template.material,sites.length)
    mesh.name=template.name
    mesh.castShadow=template.castShadow
    mesh.receiveShadow=template.receiveShadow
    mesh.frustumCulled=false
    mesh.renderOrder=template.renderOrder
    scene.add(mesh)
    if(!camera){
      sites.forEach((s,i)=>mesh.setMatrixAt(i,s.transform))
      return
    }
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    const group={mesh,range2:range*range,enter2:(range-3)**2,minY:options.minY??-Infinity,maxY:options.maxY??Infinity}
    groups.push(group)
    maximum=Math.max(maximum,range)
    for(const site of sites){
      const key=bucket(site.center.x,site.center.z)
      if(!bins.has(key))bins.set(key,[])
      bins.get(key).push({site,group,near:false})
    }
  }
  function update(){
    if(!camera)return
    const eye=camera.position
    direction.set(0,0,-1).applyQuaternion(camera.quaternion)
    if(eye.distanceToSquared(lastPosition)<1.8 && direction.dot(lastDirection)>.998)return
    lastPosition.copy(eye)
    lastDirection.copy(direction)
    for(const {mesh} of groups)mesh.count=0
    const reach=Math.ceil(maximum/step)
    const origin=bucket(eye.x,eye.z)
    for(let i=-reach;i<=reach;i++)for(let j=-reach;j<=reach;j++){
      const cell=bins.get(origin+i*10000+j)
      if(!cell)continue
      for(const record of cell){
        const {site,group}=record
        if(eye.y>group.maxY||eye.y<group.minY)continue
        const {center,forward,transform}=site
        const dx=eye.x-center.x,dz=eye.z-center.z
        // A three-metre overlap prevents a whole facade of plants and
        // weathering flickering when the camera rocks at its range limit.
        record.near=dx*dx+dz*dz<=(record.near?group.range2:group.enter2)
        if(!record.near)continue
        if(eye.y<22){
          if(forward && dx*forward.x+dz*forward.z< -6)continue
          if(dx*direction.x+dz*direction.z>20)continue
        }
        const mesh=group.mesh
        mesh.setMatrixAt(mesh.count++,transform)
      }
    }
    for(const {mesh} of groups){
      mesh.visible=mesh.count>0
      if(!mesh.visible)continue
      mesh.instanceMatrix.clearUpdateRanges()
      mesh.instanceMatrix.addUpdateRange(0,mesh.count*16)
      mesh.instanceMatrix.needsUpdate=true
    }
  }
  return {add,update}
}

// Each patch is a single indexed buffer. Cutouts carry baked local occlusion
// in their gradient and use a crown-normal approximation for soft lighting.
class Patch {
  constructor(){this.p=[];this.n=[];this.c=[];this.uv=[];this.i=[]}
  quad(a,b,c,d,n,tint,k,bottom=1){
    const u=(k%4)*.25,v=1-Math.floor(k/4)*.25,l=this.p.length/3
    this.p.push(...a,...b,...c,...d)
    this.i.push(l,l+1,l+2,l,l+2,l+3)
    this.uv.push(u,v-.25,u+.25,v-.25,u+.25,v,u,v)
    for (let i=0;i<4;i++) {
      this.n.push(...n)
      const x=i<2?tint*bottom:tint
      // Small variations in leaf age and shade, baked once per card. Avoid
      // taking samples from the generator used for the collision-tree layout.
      const sun=(l*37%101)/100
      if(k<4 || k===12 || k===13)this.c.push(x*(1.05+.2*sun),x*.84,x*(1.46-.14*sun))
      else if(k<8)this.c.push(x*(1.36+.32*sun),x*1.22,x*(1.61-.21*sun))
      else this.c.push(x,x,x)
    }
  }
  card(p,width,height,n,tint,k,shade=1){
    const a=p.clone().addScaledVector(width,-.5),b=a.clone().add(width)
    this.quad(a,b,b.clone().add(height),a.clone().add(height),n,tint,k,shade)
  }
  mesh(mat){
    const g=new T.BufferGeometry()
    for(const [name,a,count] of [['position',this.p,3],['normal',this.n,3],['color',this.c,3],['uv',this.uv,2]])
      if(a.length)g.setAttribute(name,new T.Float32BufferAttribute(a,count))
    g.setIndex(this.i)
    const m=new T.Mesh(g,mat)
    m.receiveShadow=true
    m.matrixAutoUpdate=false
    return m
  }
}

function plant(scene,maze,q,leaves,root,bark,camera,boughs){
  let seed=13925
  const r=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
  const range=(a,b)=>a+(b-a)*r()
  const rate=[.61,.7,.91,1.16][q]
  const patches=new Map()
  let template=null
  function patch(p,type=0) {
    if(type===0 && p.y>15)type=2
    if(template)return template[type]??=new Patch()
    const id=Math.floor(p.x/28)+':'+Math.floor(p.z/28)+':'+type
    if(!patches.has(id))patches.set(id,{batch:new Patch(),type})
    return patches.get(id).batch
  }
  const flat=(angle,w)=>V(Math.cos(angle)*w,0,Math.sin(angle)*w)
  function tuft(p,h,k){
    const batch=patch(p),a=tau*r(),t=range(1.45,2.28)
    for(let j=0;j<(q===0?2:3);j++){
      const angle=a+j*1.12
      const n=flat(angle+Math.PI*.5,.21).add(up).normalize()
      batch.card(p,flat(angle,h*range(.86,1.45)),V(range(-.09,.09)*h,h,range(-.1,.1)*h),n,t,k,.41)
    }
  }
  function side(center,forward,right,length,h){
    const spot=(s,y,d)=>center.clone().addScaledVector(right,s).addScaledVector(up,y).addScaledVector(forward,d)
    const wide=x=>right.clone().multiplyScalar(x)
    const normal=forward.clone().addScaledVector(up,.6).normalize()
    // Grass drifts and fern fans alternate with larger windblown litter.
    for(let j=0;j<length*rate*4.3;j++) {
      const w=range(-length*.5,length*.5)
      if (r()<.15) {
        const angle=r()*tau, sz=range(.64,1.66)
        const p=spot(w,range(.015,.04),range(.14,1.9))
        patch(p).card(p,flat(angle,sz),flat(angle-Math.PI/2,sz),up,range(.31,.82),14+(r()>.5))
      }
      const p=spot(w,-.025,.1+.67*r()**2)
      tuft(p,range(.19,.74),r()<.19?7:r()<.72?5:4)
    }
    // Irregular creepers. Secondary leaf clusters lean away from the wall
    // and use the same atlas as the crown so there are no extra draw calls.
    const colonized=maze.slice || r()<.86
    const vines=colonized?Math.ceil(length*rate*range(.21,.54)):0
    function vine(s,H,stance,thick,top,density,spread) {
      const amplitude=range(.21,.8), freq=range(.55,1.96), phase=tau*r()
      const stem=(y)=>spot(s+amplitude*Math.sin(y*freq+phase)+.06*Math.cos(y*7+phase)
        +.27*Math.sin(2.13*y+phase*3)+stance*y/H,top-y,.113+Math.sin(4*y)*.037+Math.sin(y*.8)*spread+spread)
      let prev=stem(0)
      const branch=patch(prev,1)
      const stride=H>10?.32:.18
      const anchor=top===H
      let last
      function ring(p,t,w){
        const across=up.clone().multiplyScalar(t.dot(right)).addScaledVector(right,-t.y).normalize()
        const row=[]
        for(let i=0;i<=4;i++){
          const a=Math.PI*(i/4-.5)
          row.push(p.clone().addScaledVector(across,w*Math.sin(a)).addScaledVector(forward,w*Math.cos(a)*.87))
        }
        return row
      }
      for(let y=stride;y<H+stride;y+=stride){
        const p=stem(Math.min(y,H))
        const radius=(thick*(anchor?y/H:1-y/H)+.007)*range(.81,1.16)
        if(anchor && top-y<7){
          const axis=p.clone().sub(prev)
          const row=ring(p,axis,radius)
          last??=ring(prev,axis,radius)
          for(let i=0;i<4;i++) {
            const facing=normal.clone().addScaledVector(right,(i-1.5)*.76).normalize()
            branch.quad(last[i],last[i+1],row[i+1],row[i],facing,range(.87,1.32),4)
          }
          last=row
        }else{
          const w=wide(radius)
          branch.quad(prev.clone().sub(w),prev.clone().add(w),p.clone().add(w),p.clone().sub(w),normal,range(.8,1.82),0)
        }
        if(r()<rate*density) {
          const leaf=p.clone().addScaledVector(forward,.07)
          const height=range(.95,2.47)
          const width=range(.54,1.39)
          const offset=range(-.35,.35)
          leaf.addScaledVector(up,-height).addScaledVector(right,-offset)
          patch(leaf).card(leaf,wide(width).addScaledVector(forward,range(-.45,.45)),V(0,height,0).addScaledVector(right,offset).addScaledVector(forward,range(-.22,.1)),normal,range(.51,1.37),Math.floor(r()*4))
        }
        if(r()<rate*.76) {
          const leaf=p.clone().addScaledVector(forward,.02)
          const height=range(.09,.22)
          patch(leaf).card(leaf,wide(height*range(.65,1)),V(0,-height*.8,0).addScaledVector(forward,height*.62).addScaledVector(right,range(-.18,.18)),normal,range(.64,1.42),r()<.5?12:13)
        }
        prev=p
      }
    }
    for(let j=0;j<vines;j++) {
      const s=range(-.38,.38)*length,H=range(4.7,17.1),stance=range(-1.65,1.65)
      const cluster=j===0 || r()<.34
      vine(s,H,stance,range(.043,.087),H,cluster?.85:.21,.1)
      if(cluster) {
        vine(s+.39,H*.82,stance-.53,.024,H*.95,.46,.22)
        vine(s-1.14,H*1.24,stance+.63,.019,H*1.3,.25,.1)
      }
    }
    if(colonized || r()<.24) {
      const s=range(-length*.33,length*.33),H=h-range(3.8,13)
      for(let j=0;j<(q?4:3);j++) {
        vine(s+j*.53,H*range(.68,1.1),range(-2,2),range(.021,.065),h+.2,range(.15,.52),range(.13,.59))
      }
    }
    for(let j=0;j<length*rate*1.57;j++) {
      const w=range(-length*.5,length*.5)
      let y=h+range(-.15,.7), levels=1+Math.floor(4*r()**3)
      const bank=spot(w,h+.06,range(-1.72,.21))
      const size=range(1.35,3.21)
      patch(bank).card(bank,wide(size),forward.clone().multiplyScalar(-size*.73).addScaledVector(up,.37),up,range(.61,1.01),8+Math.floor(4*r()))
      while(levels-->0) {
        const height=range(2.2,5.1)
        const p=spot(w+range(-.45,.45),y-height,range(.15,.52))
        patch(p).card(p,wide(range(1.4,3.35)),V(0,height,0),normal,range(.64,1.24),Math.floor(4*r()))
        y-=height*.51
      }
    }
  }
  function garland(a,b,dip) {
    const n=b.clone().sub(a).normalize()
    const outward=V(-n.z,0,n.x).normalize()
    let prev=a
    for(let i=1;i<=36;i++){
      const t=i/36
      const p=a.clone().lerp(b,t)
      p.y-=4*t*(1-t)*dip+Math.cos(i)*.032
      const h=V(0,range(.046,.08),0)
      patch(p,1).quad(prev,p,p.clone().add(h),prev.clone().add(h),outward,1.1,0)
      if(r()<.77){
        const long=r()<.17?range(1.3,2.3):range(.19,.98)
        const base=p.clone().addScaledVector(up,-long)
        patch(p).card(base,n.clone().multiplyScalar(range(.25,.72)).addScaledVector(outward,range(-.31,.32)),V(.02,long,.02),outward,range(.65,1.05),Math.floor(r()*4))
      }
      prev=p
    }
  }
  if(maze.slice){
    garland(V(-4.2,9,-9),V(4.2,8,-12),2)
    garland(V(-4.2,9,-9),V(4.2,10,-12.1),1.16)
    garland(V(-4.2,11,-30),V(4.2,10,-33),3.5)
  }
  // Keep the number of buffers nearly constant. Each facade reuses one
  // of several local-space plant communities at the wall's actual scale.
  const variants=[]
  if(!maze.slice)for(let k=0;k<[5,7,10,13][q];k++){
    template=[]
    side(V(0,0,0),V(0,0,1),V(1,0,0),14,44)
    variants.push({parts:template,sites:[]})
    template=null
  }
  const lush=variants.slice().sort((a,b)=>b.parts[0].i.length-a.parts[0].i.length)
  const roofs=[]
  const field=detailField(scene,camera)
  const roofSites=[]
  for(const wall of maze.walls){
    if(wall.moving)continue
    const {x,z,w,d,h,angle}=wall
    for(let j=0;j<4;j++){
      const length=j%2?d:w
      if(length<5)continue
      const a=j*Math.PI*.5+(angle||0)
      const forward=V(Math.sin(a),0,Math.cos(a)),right=V(Math.cos(a),0,-Math.sin(a))
      const center=V(x,0,z).addScaledVector(forward,(j%2?w:d)*.5)
      if(maze.slice){
        if(center.dot(forward)<=0)side(center,forward,right,length,h)
        continue
      }
      // Split broad sections so scanned leaf sizes stay consistent from
      // the central square all the way to the long rim segments.
      const sections=Math.max(1,Math.round(length/14))
      const glade=Math.max(Math.abs(x),Math.abs(z))<=64
      for(let k=0;k<sections;k++){
        const p=center.clone().addScaledVector(right,((k+.5)/sections-.5)*length)
        const transform=new T.Matrix4().makeRotationY(a).scale(V(length/sections/14,h/44,1)).setPosition(p)
        const picked=glade?lush[Math.floor(r()*Math.min(3,lush.length))]:variants[Math.floor(r()*variants.length)]
        picked.sites.push({center:p,forward,transform})
      }
    }
    if(!maze.slice && w>=5)roofSites.push({
      center:V(x,h,z),transform:new T.Matrix4().makeRotationY(angle||0).scale(V(w/14,1,d/4.5)).setPosition(x,h+.13,z)
    })
  }
  if(!maze.slice){
    // The four entrance frames are the only fixed supports shared by seeds.
    for(let i=0;i<4;i++){
      const a=i*Math.PI*.5
      const end=(x,y,z)=>V(x,y,z).applyAxisAngle(up,a)
      garland(end(-6,16.9,-45.8),end(6,17.7,-46.6),1.84)
    }
    garland(V(-4.8,9.6,-54),V(4.8,8.9,-58),2.76)
    garland(V(-4.8,9.7,-54),V(4.8,10.3,-56),1.84)
  }
  for(const {parts,sites} of variants){
    parts.forEach((batch,type)=>{
      const mesh=batch.mesh(type===1?root:leaves)
      mesh.name=type===2?'Crown ivy':'Cliff gardens'
      mesh.castShadow=q>=1 && type!==1
      field.add(mesh,sites,type===2?[65,78,98,119][q]:[45,48,56,63][q],{maxY:type===2?113:49})
    })
  }
  // Aerial views use broad, irregular patches in place of thousands of
  // individual vine stems. All sectors share four low-poly canopies.
  if(roofSites.length){
    const canopies=Array.from({length:4},()=>new Patch())
    for(const bank of canopies){
      const count=Math.floor(range(2,6))
      for(let i=0;i<count;i++){
        const x=range(-4.1,4.1),z=range(-2.25,-1.01),size=range(3.85,6.4)
        bank.card(V(x,.03*i,z),V(-size,0,0),V(range(-.6,.6),.13,range(2.85,4.5)),up,range(.34,.83),8+Math.floor(4*r()))
      }
      for(const s of [-1,1]){
        const size=range(4.4,10.1),height=range(2.8,7.8)
        bank.card(V(range(-2,2),-height,2.36*s),V(size*s,0,0),V(.57,height,0),V(0,.5,s*.866),range(.38,.82),Math.floor(4*r()))
      }
    }
    for(let i=0;i<canopies.length;i++){
      const mesh=canopies[i].mesh(leaves)
      mesh.name='Aerial overgrowth'
      const selection=roofSites.filter((_,j)=>j%canopies.length===i)
      // The instance list never changes. Avoid per-frame visits to the rim.
      const batch=new T.InstancedMesh(mesh.geometry,mesh.material,selection.length)
      batch.name=mesh.name
      batch.receiveShadow=true
      selection.forEach((s,j)=>batch.setMatrixAt(j,s.transform))
      scene.add(batch)
      roofs.push(batch)
    }
  }
  let woodGroup
  if(maze.radius>0) {
    // Tree positions and trunk radii are gameplay geometry. They must not
    // depend on scatter count, graphic quality or the maze seed.
    const groves=[
      [-11,-22,1.08],[-14.4,-18,.65],[14,-31,1.17],[19,-34,.78],
      [-32,-17,1.21],[-36,-20,.82],[32,-7,1.26],[37,-4,.97],
      [7,15,.95],[-19,9,1.19],[-24,8,.69],[-11,35,1.24],[24,31,.88],
      [36,34,1.26],[-35,32,.89],[-37,-38,.76],[34,-36,1.04]]
    const trunk=new Patch()
    // Distorted sweeps avoid a synthetic, spoke-like profile. Parallel
    // transport keeps the bark seams continuous across bent limbs.
    function limb(knots,widths,n,sub=1) {
      const a=trunk.p.length/3
      const path=new T.CatmullRomCurve3(knots)
      const points=path.getPoints((knots.length-1)*sub)
      let y=0,axis=V(1,0,0)
      const phase=tau*r()
      for(let i=0;i<points.length;i++) {
        const p=points[i],v=points[Math.min(i+1,points.length-1)].clone().sub(points[Math.max(0,i-1)]).normalize()
        const lateral=axis.clone().cross(v).normalize()
        axis=v.clone().cross(lateral)
        if(i)y+=p.distanceTo(points[i-1])
        const k=Math.min(widths.length-2,Math.floor(i/sub)),f=i/sub-k
        const radius=widths[k]*(1-f)+widths[k+1]*f
        for(let j=0;j<=n;j++){
          const t=tau*j/n
          const normal=axis.clone().multiplyScalar(Math.cos(t)).addScaledVector(lateral,Math.sin(t))
          const ribs=1+.08*Math.sin(5*t+phase+y*.4)+.06*Math.cos(3*t+phase+y*.63)
          trunk.p.push(...p.clone().addScaledVector(normal,radius*ribs))
          trunk.n.push(...normal)
          trunk.uv.push(j/n*2.4,y)
          const value=Math.min(1,.34+p.y*.46)*(.85+.14*Math.cos(5*t+phase+y*.4))
          trunk.c.push(value,value,value*.94)
          if(j<n && i>0) {
            const l=a+i*(n+1)+j
            trunk.i.push(l-n-1,l,l+1,l-n-1,l+1,l-n)
          }
        }
      }
      return path
    }
    function leavesAt(p,size,light,tone=0) {
      const cluster=patch(p,3)
      const angle=tau*r()
      for(let j=0;j<[5,8,11,14][q];j++){
        const a=angle+j*2.4
        const scale=size*range(.8,1.68)
        const off=flat(a,range(.14,.63)*size)
        const u=flat(a+Math.PI/2,scale)
        const v=flat(a,-scale*r())
        v.y=scale*range(.56,1)
        const pt=p.clone().add(off).addScaledVector(up,range(-.42,.48)*size).addScaledVector(v,-.5)
        const norm=off.normalize().addScaledVector(up,range(.54,1.92)).normalize()
        cluster.card(pt,u,v,norm,light*range(.87,1.53),8+Math.floor(4*r()),.51)
        const l=cluster.p.length/3-4
        cluster.i.push(l,l+2,l+1,l,l+3,l+2)
        for(let i=cluster.c.length-12;i<cluster.c.length;i+=3) {
          cluster.c[i]*=1.09+tone
          cluster.c[i+1]*=1.02+.14*tone
          cluster.c[i+2]*=1.32-tone
        }
      }
    }
    function underbrush(p,size,tone){
      const start=p.clone().addScaledVector(up,-.02)
      for(let i=0;i<5;i++){
        const dir=flat(tau*r(),range(.14,.72)*size)
        const end=p.clone().add(dir).addScaledVector(up,range(.44,.96)*size)
        limb([start,start.clone().lerp(end,.52).addScaledVector(up,.14*size),end],[.038,.022,.009],4)
        leavesAt(end,size*range(.39,.82),range(.77,1.17),tone)
      }
    }
    for(let k=0;k<groves.length;k++){
      const [x,z,s]=groves[k],base=V(x,0,z)
      seed=87948+k*493
      const turn=tau*r(),drift=flat(turn,range(.61,1.3)*s)
      const at=(y,lean)=>base.clone().addScaledVector(drift,lean).addScaledVector(up,y*s)
      maze.obstacles.push({x,z,w:s*.92,d:s*.92,h:s*5,angle:0})
      const narrow=k%4===3
      const spread=narrow?.69:range(.82,1.27)
      const height=narrow?1.43:range(.78,1.21)
      const tone=range(-.35,.29)
      const knots=[at(-.1,0),at(.42,0),at(1.66,.07)]
      for(let i=0;i<5;i++)knots.push(at(2.4+1.63*i*height,range(.23,.67)+.17*i).add(flat(tau*r(),.39*s)))
      const path=limb(knots,[.9,.53,.43,.36,.285,.201,.14,.044].map(v=>v*s),q?12:9,3)
      for(let j=0;j<6;j++) {
        const t=turn+j*1.15
        limb([at(.84,.01),at(.16,0).add(flat(t,.58*s)),at(-.11,0).add(flat(t+.3,1.56*s))],[.22*s,.18*s,.05*s],5,2)
      }
      const crowns=[],count=10+Math.floor(r()*7)
      for(let j=0;j<count;j++){
        const f=j/count,a=turn+j*2.4+range(-.36,.36)
        const length=range(3.3,5.72)*(1-f*.59)*s*spread
        const p=path.getPoint(.35+f*.61)
        const q1=p.clone().add(flat(a,length*.23)).addScaledVector(up,s*range(.63,1.59))
        const q2=q1.clone().add(flat(a+.27,length*.42)).addScaledVector(up,s*range(-.36,1.15))
        const q3=q2.clone().add(flat(a-.24,length*.34)).addScaledVector(up,s*range(-.27,1.33))
        limb([p,q1,q2,q3],[.2,.145,.085,.017].map(v=>v*s*(1-.46*f)),6,2)
        crowns.push([q3,s*range(1.21,1.98),.72+f*.51,tone])
        for(const dir of [-1,1]){
          const end=q2.clone().add(flat(a+dir*1.3,s*1.61)).addScaledVector(up,range(.39,1.87)*s)
          limb([q2,end.clone().lerp(q2,.47).add(flat(a,.32*s)),end],[.09*s,.05*s,.014*s],4)
          crowns.push([end,s*range(1.08,1.8),.71+f*.44,tone])
          if(j%2===0 || q>1){
            const tip=end.clone().add(flat(a+dir*.7,range(.97,1.53)*s))
            tip.y+=range(-1.12,.37)*s
            limb([end,tip],[.034*s,.006*s],3)
            crowns.push([tip,s*range(.59,1.13),.77+f*.49,tone])
          }
        }
      }
      for(const args of crowns)leavesAt(...args)
      for(let j=0;j<15*rate;j++)tuft(base.clone().add(flat(tau*r(),range(.41,1.32)*s)),range(.19,.69),r()<.55?7:4)
      if(k%4!==1)for(let j=0;j<3;j++){
        const p=base.clone().add(flat(turn+j*.68,range(1.2,2.61)))
        underbrush(p,range(.54,1.44),range(-.21,.34))
      }
    }
    seed=74425
    for(let j=0;j<51;j++) {
      const a=j%4*Math.PI*.5
      const p=flat(a,range(42,45)).add(flat(a+Math.PI/2,range(-42,42)))
      if(Math.abs(p.x)<8||Math.abs(p.z)<8)continue
      underbrush(p,range(.72,2.81),range(-.28,.38))
    }
    const wood=trunk.mesh(bark)
    wood.castShadow=true
    wood.name='Willow grove'
    woodGroup=wood
    scene.add(wood)
  }
  const meshes=[]
  for(const {type,batch} of patches.values()){
    const mesh=batch.mesh(type===1?root:type===3?boughs:leaves)
    mesh.name=['Understory','Old roots','Cascades','Canopies'][type]
    mesh.castShadow=type!==1
    mesh.geometry.computeBoundingSphere()
    const {center,radius}=mesh.geometry.boundingSphere
    meshes.push({mesh,type,center,radius})
    scene.add(mesh)
  }
  patches.clear()
  const update=()=>{
    if(!camera)return
    const pos=camera.position
    field.update()
    for(const mesh of roofs)mesh.visible=pos.y>32
    if(woodGroup)woodGroup.visible=pos.y>32||Math.max(Math.abs(pos.x),Math.abs(pos.z))<125
    for(const {mesh,type,center,radius} of meshes) {
      const canopy=type===3 || type===0&&Math.abs(center.x)<48&&Math.abs(center.z)<48
      const limit=radius+(canopy?[95,100,115,135]:type===2 ? [72,100,126,178] : [32,42,57,72])[q]
      const x=camera.position.x-center.x, z=camera.position.z-center.z
      mesh.visible=x*x+z*z<limit*limit || ((type===2 || canopy) && pos.y>28)
    }
  }
  update()
  return {update}
}
