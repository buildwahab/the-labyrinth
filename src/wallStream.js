import * as T from 'three'

// A bin contains only references to simulation objects. Geometry is shared
// between all sectors. Large moving leaves never belong to a fixed bin.
const SPAN=56
const hash=i=>(Math.imul(i+79,2654435761)>>>0)/4294967296
const vec=(x,y,z)=>new T.Vector3(x,y,z)
const sectorOf=w=>w.sector??(Math.round(Math.atan2(w.x,-w.z)*4/Math.PI)+8)%8
const typeOf=w=>w.moving?(w.w<6?'gate':'blade'):w.w<7?'pier':w.w<15?'short':'long'
const specs={
  pier:[4.5,4.5,46],short:[12,4.5,46],long:[20,4.5,46],
  gate:[4.75,3,46],blade:[10,2.5,42]
}

// Detail may drop to the structural shell only if a rectangle inside a concrete
// core covers the entire projected box, including the roof and a trim margin.
// No ray sampling, depth readback or guess based on a corridor's centreline.
function blocker(w,p,reuse){
  const c=Math.cos(w.angle),s=Math.sin(w.angle)
  const x=p.x-w.x,z=p.z-w.z
  let depth=s*x+c*z
  const sign=depth<0?-1:1
  depth=Math.abs(depth)-w.d*.5+.13
  if(depth<.4||depth>85||w.w<5||w.h<p.y+3)return null
  reuse.c=c;reuse.s=s;reuse.sign=sign;reuse.depth=depth
  reuse.u=c*x-s*z;reuse.width=w.w*.5-.17;reuse.rise=w.h-.32-p.y
  return reuse
}
function hidden(blocks,x,z,rise,r){
  for(let i=0;i<blocks.length;i++){
    const b=blocks[i]
    const forward=-b.sign*(b.s*x+b.c*z)
    if(forward-r<=b.depth)continue
    const hit=b.depth/(forward-r)
    if(hit*rise>=b.rise)continue
    const far=b.depth/(forward+r)
    const u=b.c*x-b.s*z
    // Both possible extrema of the interval must be covered.
    if(Math.abs(b.u+u*hit)+r*hit<b.width && Math.abs(b.u+u*far)+r*far<b.width)return true
  }
  return false
}

function instanced(root,prototype,capacity,name,exporting){
  const group={count:0,meshes:[],indices:new Int32Array(capacity)}
  for(const source of prototype.children){
    const mesh=new T.InstancedMesh(source.geometry,source.material,capacity)
    mesh.name=name+' / '+source.name
    mesh.castShadow=source.castShadow
    mesh.receiveShadow=source.receiveShadow
    mesh.renderOrder=source.renderOrder
    mesh.frustumCulled=false
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    // Allocate before the first draw so a newly visible batch cannot
    // switch shader variants when its first concrete slab comes into view.
    if(name==='Outer face'||source.material.userData.mineral){
      mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(capacity*3),3)
      mesh.instanceColor.setUsage(T.DynamicDrawUsage)
    }
    mesh.count=0
    mesh.userData.liveIndices=group.indices
    if(exporting)mesh.userData.sites=[]
    root.add(mesh)
    group.meshes.push(mesh)
  }
  return group
}
function upload(batch){
  for(const m of batch.meshes){
    m.visible=batch.count>0
    m.count=batch.count
    if(!batch.count)continue
    m.instanceMatrix.clearUpdateRanges()
    m.instanceMatrix.addUpdateRange(0,batch.count*16)
    m.instanceMatrix.needsUpdate=true
    if(m.instanceColor){
      m.instanceColor.clearUpdateRanges()
      m.instanceColor.addUpdateRange(0,batch.count*3)
      m.instanceColor.needsUpdate=true
    }
  }
  batch.count=0
}

// A cheap, opaque structural hull for distant views. The four elevation
// courses carry baked contact darkening at the base and runoff at the crown.
function silhouette(nature){
  const side=new T.MeshLambertMaterial({map:nature.concrete.map,vertexColors:true})
  const top=new T.MeshLambertMaterial({map:nature.grass.map,vertexColors:true})
  const group=new T.Group()
  const x=[],n=[],u=[],t=[],ix=[]
  const levels=[[-.08,.26],[5,.77],[38,.99],[46,.69]]
  for(let j=0;j<4;j++){
    const c=Math.cos(j*Math.PI/2),s=Math.sin(j*Math.PI/2)
    const a=j%2?2:9,b=j%2?9:2
    const start=x.length/3
    for(let i=0;i<levels.length;i++){
      const [y,shade]=levels[i]
      for(const d of [-a,a]){
        x.push(c*d+s*b,y,c*b-s*d)
        n.push(s,0,c)
        u.push(d+j*1.38,y)
        t.push(shade,shade,shade)
      }
      const k=start+2*i
      if(i)ix.push(k-2,k-1,k,k,k-1,k+1)
    }
  }
  const g=new T.BufferGeometry()
  for(const [name,array,size] of [['position',x,3],['normal',n,3],['uv',u,2],['color',t,3]])
    g.setAttribute(name,new T.Float32BufferAttribute(array,size))
  g.setIndex(ix)
  const m=new T.Mesh(g,side)
  m.name='Structural envelope'
  m.receiveShadow=m.castShadow=true
  group.add(m)
  // Split the parapet into weathered strips. Fingerprints are shared, but
  // every roof receives a local tint and alternates its orientation.
  const roof=new T.PlaneGeometry(18,4,6,3)
  roof.rotateX(-Math.PI/2).translate(0,46,0)
  const rgb=[]
  for(let i=0;i<roof.attributes.position.count;i++){
    const a=hash(i*93),b=hash(i*145)
    roof.attributes.uv.setXY(i,roof.attributes.position.getX(i),roof.attributes.position.getZ(i))
    rgb.push(.38+.5*a,.49+.36*a,.32+.3*b)
  }
  roof.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  const moss=new T.Mesh(roof,top)
  moss.name='Mossy coping'
  moss.receiveShadow=true
  group.add(moss)
  return group
}

export function streamWalls(root,maze,nature,camera,q,makeTemplate){
  const exporting=!camera
  const bins=new Map(),moving=[],walls=maze.walls
  const stats={activeSectors:0,activeBins:0,visible:0,occluded:0,detailed:0,far:0,shadowOnly:0}
  const counts={}
  const entries=walls.map((w,i)=>{
    const type=typeOf(w)
    counts[type]=(counts[type]||0)+1
    // Use the same mineral and lichen tones on both sides of the LOD
    // transition. The variations are anchored to a wall, never a draw slot.
    const value=.92+hash(i)*.14,lichen=hash(i*37)
    const e={w,i,type,sector:sectorOf(w),r:Math.hypot(w.w,w.d)*.5+1.65,
      tint:new T.Color(value,value*(.968+.074*lichen),value*(.982-.068*lichen)),rich:false,
      blocker:{}}
    if(w.moving)moving.push(e)
    else {
      const x=SPAN*Math.round(w.x/SPAN),z=SPAN*Math.round(w.z/SPAN)
      const key=(x+2000)*10000+z
      if(!bins.has(key))bins.set(key,{x,z,items:[],bound:new T.Box3()})
      const bin=bins.get(key)
      bin.items.push(e)
      bin.bound.expandByPoint(vec(w.x-e.r,-.5,w.z-e.r))
      bin.bound.expandByPoint(vec(w.x+e.r,w.h+1,w.z+e.r))
    }
    return e
  })
  const batches=[],near={},floor={}
  const create=(template,cap,title)=>{
    const batch=instanced(root,template,Math.max(1,cap),title,exporting)
    batches.push(batch)
    return batch
  }
  for(const [type,n] of Object.entries(counts)){
    const [w,d,h]=specs[type]
    const [main,ground]=makeTemplate(type,w,d,h)
    near[type]=create(main,n,'Detail '+type)
    if(ground?.children.length)floor[type]=create(ground,n,'Rubble '+type)
  }
  const stamps=[]
  for(let i=0;i<8;i++){
    const cap=entries.filter(e=>e.sector===i&&e.w.w>=9).length
    if(cap)stamps[i]=create(makeTemplate('stamp',i)[0],cap*2,'Sector '+(i+1))
  }
  const far=create(silhouette(nature),walls.length,'Outer face')
  // Quality governs the decorative bands only. A view down the ring can
  // extend for >350 m from the ground, even on the lowest mobile preset.
  const detail=[106,124,146,166][q],scatter=[32,38,46,56][q]
  // The sun can project a wall across the camera without the wall itself
  // being visible. Keep a single, unlit proxy batch for these casters.
  let sun
  if(camera){
    const group=new T.Group()
    const geo=new T.BoxGeometry(18,46,4).translate(0,23,0)
    const shadow=new T.Mesh(geo,new T.MeshBasicMaterial({
      colorWrite:false,depthWrite:false,depthFunc:T.NeverDepth
    }))
    shadow.castShadow=true
    shadow.name='Shadow casters'
    group.add(shadow)
    sun=create(group,walls.length,'Culled walls')
  }
  const view=new T.Frustum(),projection=new T.Matrix4(),box=new T.Box3()
  const matrix=new T.Matrix4(),scale=new T.Vector3()
  const counters=Object.keys(stats)
  const visible=new Uint8Array(walls.length)
  const p=camera?.position||vec(0,0,0)
  const candidates=[],blockers=[]
  const distanceScale=[18,4,46]
  let mask=0
  function push(batch,e){
    const {i,w}=e,k=batch.count++
    batch.indices[k]=i
    for(const mesh of batch.meshes){
      mesh.setMatrixAt(k,matrix)
      if(mesh.instanceColor)mesh.setColorAt(k,e.tint)
      if(exporting){
        const site={local:matrix.clone()}
        if(w.moving){
          site.wallIndex=i
          site.local.makeScale(scale.x,scale.y,scale.z)
        }
        // Static walls are already in world space.
        mesh.userData.sites[k]=site
      }
    }
  }
  function collect(e,aerial){
    const w=e.w,x=w.x-p.x,z=w.z-p.z,d2=x*x+z*z
    e.dist=Math.sqrt(d2)
    candidates.push(e)
    if(!exporting&&!aerial&&!w.moving&&e.dist-e.r<78){
      const b=blocker(w,p,e.blocker)
      if(b)blockers.push(b)
    }
  }
  function update(){
    if(camera){
      camera.updateMatrixWorld()
      projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
      view.setFromProjectionMatrix(projection,camera.coordinateSystem)
    }
    const aerial=exporting||p.y>28
    // Include offscreen casters under the oblique setting sun. Once the
    // directional shadow camera expands to the whole site, keep them all.
    const shadowReach=aerial?Infinity:178
    const radius2=shadowReach**2
    mask=0
    for(const key of counters)stats[key]=0
    visible.fill(0)
    candidates.length=blockers.length=0
    for(const b of bins.values()){
      if(!aerial&&!view.intersectsBox(b.bound)&&b.bound.distanceToPoint(p)**2>radius2)continue
      stats.activeBins++
      for(const e of b.items)collect(e,aerial)
    }
    for(const e of moving)collect(e,aerial)
    for(const e of candidates){
      const {w,i,type,dist,r}=e
      const nearDist=Math.sqrt(dist*dist+Math.max(0,p.y-w.h)**2)
      // Hysteresis prevents repeated exchanges when the camera bobs or a
      // panel cycles across the detail boundary. Bounds include its trim.
      e.rich=exporting?dist<100:nearDist<detail+r+(e.rich?14:0)
      let detailed=e.rich,seen=true
      if(camera){
        box.min.set(w.x-r,-.5,w.z-r)
        box.max.set(w.x+r,w.h+1,w.z+r)
        seen=view.intersectsBox(box)
        // Even a completely masked panel retains its real, textured hull
        // at full scale. Camera turns can never expose an unfilled bin.
        if(seen&&detailed&&!aerial&&dist>r+15&&hidden(blockers,w.x-p.x,w.z-p.z,w.h+1-p.y,r)){
          stats.occluded++
          detailed=false
        }
      }
      if(!seen&&dist>shadowReach+r)continue
      const dims=detailed&&seen?specs[type]:distanceScale
      scale.set(w.w/dims[0],w.h/dims[2],w.d/dims[1])
      matrix.makeRotationY(w.angle).scale(scale).setPosition(w.x,0,w.z)
      if(!seen){
        stats.shadowOnly++
        push(sun,e)
        continue
      }
      visible[i]=1
      mask|=1<<e.sector
      stats.visible++
      if(detailed){
        stats.detailed++
        push(near[type],e)
        if(floor[type]&&nearDist<scatter+r)push(floor[type],e)
        if(!exporting&&w.w>=9&&(w.moving||((i+2)%6===0&&w.band>=0))){
          const size=w.moving?5.2:4.32
          const off=w.d*.5+.023,s=Math.sin(w.angle),c=Math.cos(w.angle)
          scale.set(size,size,1)
          for(const sign of [-1,1]){
            matrix.makeRotationY(w.angle).scale(scale).setPosition(w.x+s*off*sign,w.moving?6.86:4.92,w.z+c*off*sign)
            push(stamps[e.sector],e)
          }
        }
      }else{
        stats.far++
        push(far,e)
      }
    }
    for(let j=0;j<8;j++)if(mask&(1<<j))stats.activeSectors++
    for(const batch of batches)upload(batch)
  }
  update()
  return {stats,visible,update,entries}
}
