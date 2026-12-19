import * as T from 'three'

const PI=Math.PI, TAU=PI*2
const dark=0x393333, iron=0x948476, brass=0xb68153, silver=0xd3cdc1
const primitives=new Map()
function primitive(key){
  if(!primitives.has(key)){
    const g=key==='box'?new T.BoxGeometry():key==='arc'?new T.TorusGeometry(1,.125,5,24):new T.CylinderGeometry(1,1,1,key,1)
    primitives.set(key,g)
  }
  return primitives.get(key)
}

// Bake each repeated casting once. UVs stay in metres so the scan's scale
// matches the structure surrounding it, including the small turned parts.
function casting(material,fill){
  const pos=[],norm=[],color=[],uv=[],index=[]
  const m=new T.Matrix4(),n=new T.Matrix3(),v=new T.Vector3(),col=new T.Color()
  function stamp(kind,x,y,z,w,h,d,tint,rx=0,ry=0,rz=0){
    const g=primitive(kind),a=g.attributes,base=pos.length/3
    m.makeRotationFromEuler(new T.Euler(rx,ry,rz)).scale(v.set(w,h,d)).setPosition(x,y,z)
    n.getNormalMatrix(m)
    col.setHex(tint)
    for(let i=0;i<a.position.count;i++){
      v.fromBufferAttribute(a.position,i).applyMatrix4(m)
      pos.push(v.x,v.y,v.z)
      const {x,y,z}=v
      v.fromBufferAttribute(a.normal,i).applyNormalMatrix(n)
      norm.push(v.x,v.y,v.z)
      color.push(col.r,col.g,col.b)
      if(Math.abs(v.z)>.54)uv.push(x,y)
      else if(Math.abs(v.y)>.6)uv.push(x,z)
      else uv.push(z,y)
    }
    for(const i of g.index.array)index.push(i+base)
  }
  fill((...a)=>stamp('box',...a),(x,y,z,r,h,tint,rx=0,sides=10)=>stamp(sides,x,y,z,r,h,r,tint,rx),
    (x,y,z,r,tint,rx=0)=>stamp('arc',x,y,z,r,r,r,tint,rx))
  const geo=new T.BufferGeometry()
  for(const [name,arr,size] of [['position',pos,3],['normal',norm,3],['color',color,3],['uv',uv,2]])
    geo.setAttribute(name,new T.Float32BufferAttribute(arr,size))
  geo.setIndex(index)
  const mesh=new T.Mesh(geo,material)
  mesh.receiveShadow=true
  return mesh
}

function carriage(material,pair){
  return casting(material,(box,rod,ring)=>{
    const w=pair?4.75:9.5
    const edge=w*.5
    for(const side of [-1,1]){
      // Recessed beacon cassette. Its face sits behind the amber lenses.
      const bezel=w*.428*side
      box(bezel,2.455,.111,w*.091,.92,.246,dark)
      for(const a of [-1,1]){
        box(bezel+w*.043*a,2.455,.239,w*.008,1.01,.092,iron)
        for(const y of [2.05,2.86])rod(bezel+w*.043*a,y,.298,.032,.045,silver,PI/2,6)
        box(bezel,2.455+a*.427,.246,w*.086,.064,.102,iron)
      }
      const x=(edge-.78)*side
      const low=pair?10.92:3.74
      const high=pair?16.26:10.3
      const mid=(low+high)/2
      box(x,mid,.053,.59,high-low,.097,dark)
      for(const s of [-1,1]){
        const u=x+s*.146
        // Sleeved cylinder, return line and tarnished compression fittings.
        rod(u,mid,.21,.093,high-low,silver)
        rod(u,mid-.85,.206,.136,high-low-1.8,s===1?iron:brass)
        for(const y of [low+.17,mid-1,high-1.9,high-.12]){
          rod(u,y,.204,.159,.14,dark)
          rod(u,y+.067,.204,.166,.037,silver)
        }
      }
      for(const y of [low,high,mid-.34]){
        box(x,y,.21,.79,.24,.31,iron)
        for(const a of [-1,1])rod(x+a*.31,y,.385,.067,.066,silver,PI/2,6)
      }
      const axle=side*(pair?1.41:1.16)
      box(axle,1.07,.049,1.038,1.32,.168,dark)
      rod(axle,1.07,.157,.55,.143,iron,PI/2,24)
      rod(axle,1.07,.23,.46,.077,dark,PI/2,24)
      for(const a of [-1,1]){
        const xx=axle+a*.392
        box(xx,1.93,.095,.069,2.32,.145,brass)
        for(const y of [.61,1.56,2.89])rod(xx,y,.186,.071,.104,silver,PI/2,6)
      }
      box(axle,2.92,.123,.97,.183,.176,iron)
      for(let i=0;i<6;i++){
        box(axle,1.89+i*.127,.104,.63,.052,.17,i%2?iron:dark,.29)
      }
      // Flat armored trunking and paired risers up the tall fin.
      const u=side*(edge-.36)
      for(const a of [-1,1])rod(u+a*.085,21.41,.203,.047,20.51,a===1?silver:dark)
      for(let i=0;i<10;i++)box(u,11.44+i*2.2,.227,.41,.105,.156,iron)
    }
  })
}

function sprocket(material){
  return casting(material,(box,rod,ring)=>{
    rod(0,0,0,.349,.09,iron,PI/2,24)
    ring(0,0,.034,.308,brass)
    rod(0,0,.066,.249,.055,dark,PI/2,24)
    for(let i=0;i<20;i++){
      const a=i*TAU/20,c=Math.cos(a),s=Math.sin(a)
      box(c*.372,s*.372,0,.091,.065,.099,i%3?silver:iron,0,0,a)
      if(i%2===0)rod(c*.205,s*.205,.095,.037,.079,silver,PI/2,6)
    }
    rod(0,0,.132,.128,.11,iron,PI/2)
    rod(0,0,.191,.089,.067,brass,PI/2,6)
    box(.074,0,.231,.152,.034,.027,silver)
  })
}

function sill(material,pivot,length){
  return casting(material,(box,rod,ring)=>{
    const count=Math.floor(length/.36)
    for(const side of [-1,1]){
      const z=side*1.45
      box(0,.007,z,length,.055,.51,dark)
      for(const s of [-1,1])box(0,.042,z+s*.216,length,.04,.062,silver)
      for(let i=0;i<count;i++){
        const x=(i-(count-1)/2)*.36
        box(x,.034,z,.176,.056,.286,i%4?iron:brass)
        rod(x,.063,z,.053,.055,dark,0,6)
        box(x+.147,.034,z,.04,.027,.282,silver)
        if(i%3===0)box(x,.034,z+side*.344,.11,.029,.23,iron)
      }
      // Scored wear strips polished by the shoes of the traveling block.
      box(0,.036,.81*side,length,.038,.059,silver)
      box(0,.023,.68*side,length,.03,.083,iron)
    }
    if(pivot){
      for(let i=0;i<64;i++){
        const a=i*TAU/64,c=Math.cos(a),s=Math.sin(a)
        box(3.71*c,.016,3.71*s,.29,.034,.36,dark,0,-a)
        box(3.71*c,.038,3.71*s,.118,.032,.36,silver,0,-a)
        if(i%2===0)rod(3.94*c,.028,3.94*s,.061,.059,brass,0,6)
      }
      rod(0,.018,0,.82,.052,iron,0,32)
      ring(0,.028,0,.57,dark,PI/2)
    }
  })
}

function oilFilm(){
  let seed=227
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const xyz=[],idx=[]
  for(let j=0;j<57;j++){
    const x=rand()*8.9-4.45,z=(rand()-.5)*3.85,s=.041+rand()**4*.45
    const k=xyz.length/3
    xyz.push(x,.024,z)
    for(let i=0;i<13;i++){
      const a=i*TAU/13,r=(.65+rand()*.35)*s
      xyz.push(x+Math.cos(a)*r,.024,z+Math.sin(a)*r*.69)
      idx.push(k,k+(i+1)%13+1,k+i+1)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return new T.Mesh(g,new T.MeshStandardMaterial({color:0x221f18,roughness:.2,metalness:.41,transparent:true,opacity:.71,depthWrite:false}))
}

function fallout(scene,camera,q){
  let seed=272646
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  // Several offset eddies give each billboard a soft, irregular contour.
  const c=document.createElement('canvas')
  c.width=c.height=128
  const ctx=c.getContext('2d')
  for(let i=0;i<126;i++){
    const a=rand()*TAU,r=rand()*40,x=64+Math.cos(a)*r,y=64+Math.sin(a)*r,s=4+rand()*21
    const g=ctx.createRadialGradient(x,y,0,x,y,s)
    g.addColorStop(0,'rgba(255,255,255,.23)')
    g.addColorStop(1,'rgba(255,255,255,0)')
    ctx.fillStyle=g
    ctx.fillRect(x-s,y-s,s*2,s*2)
  }
  const dust=new T.MeshBasicMaterial({map:new T.CanvasTexture(c),transparent:true,opacity:.15,depthWrite:false})
  const spark=new T.MeshBasicMaterial({color:0xff842d,transparent:true,blending:T.AdditiveBlending,depthWrite:false})
  const stone=new T.MeshStandardMaterial({color:0xa89782,flatShading:true})
  const matrix=new T.Object3D(),color=new T.Color(),up=new T.Vector3(0,1,0),dir=new T.Vector3()
  const pools=[dust,spark,stone].map((material,i)=>{
    const max=[40,68,30][i]*(q+1)
    const g=[()=>new T.PlaneGeometry(),()=>new T.BoxGeometry(),()=>new T.DodecahedronGeometry(.5)][i]()
    const mesh=new T.InstancedMesh(g,material,max)
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.frustumCulled=false
    mesh.count=0
    mesh.renderOrder=i===1?5:3
    mesh.name=['Airborne grit','Bearing sparks','Concrete chips'][i]
    scene.add(mesh)
    return {max,mesh,data:[],next:0}
  })
  function burst(w,impact,preRoll=0){
    const ca=Math.cos(w.angle),sa=Math.sin(w.angle)
    const tall=rand()<.24
    const edge=rand()<.5?-1:1
    const pos=edge*(w.w/2-.39)
    const view=sa*(camera.position.x-w.x)+ca*(camera.position.z-w.z)
    const front=rand()<.23?(view<0?1:-1):(view<0?-1:1)
    for(let type=0;type<3;type++){
      const pool=pools[type]
      const count=(impact?[13,20,9]:[4,rand()<.33?9:0,rand()<.27?3:0])[type]
      for(let i=0;i<count;i++){
        const d=type===0,s=type===1
        const side=d?(rand()<.5?-1:1):front
        const u=d?(rand()-.5)*w.w:pos+(rand()-.5)*.2
        const v=side*(w.d*.5+.32+rand()*.1)
        const du=(rand()-.5)*(s?4:1.9),dv=side*(.36+rand()*(s?2.6:1.35))
        const particle=pool.data[pool.next++%pool.max]??={}
        Object.assign(particle,{
          x:w.x+u*ca+v*sa,z:w.z+v*ca-u*sa,
          y:d ? .07+rand()*.53:tall?3.5+rand()*.14:.33+rand()*.1,
          vx:ca*du+sa*dv,vz:ca*dv-sa*du,vy:d ? .34+rand()*.64:rand()*(s?3.45:1.87),
          age:0,ttl:d?1.17+rand()*1.55:s ? .25+rand()*.63:.9+rand()*.52,
          radius:d ? .76+rand()*1.23:s ? .006+rand()*.009:.019+rand()*.068,turn:rand()*TAU
        })
        // When a distant actuator comes into view during a stroke, populate
        // its wake with the same ballistic integration as foreground debris.
        for(let t=0;t<preRoll;t+=1/30) integrate(particle,type,1/30)
      }
    }
  }
  function integrate(p,i,dt){
    p.age+=dt
    if(i)p.vy-=9.8*dt
    p.x+=p.vx*dt;p.z+=p.vz*dt;p.y+=p.vy*dt
    if(p.y<.043){
      p.y=.043;p.vy*=-.34;p.vx*=.67;p.vz*=.67
    }
  }
  function update(dt){
    pools.forEach(({mesh,data},i)=>{
      let j=0
      for(const p of data){
        if(!p||p.age>=p.ttl)continue
        integrate(p,i,dt)
        if(p.age>=p.ttl)continue
        const age=Math.min(1,p.age/p.ttl),fade=1-age
        matrix.position.set(p.x,p.y,p.z)
        if(i===0){
          const r=p.radius*(.43+age*1.46)*Math.min(1,fade*3)
          matrix.scale.set(r*1.5,r,1)
          matrix.quaternion.copy(camera.quaternion)
          matrix.rotateZ(p.turn+.39*age)
          color.setRGB(.75,.68,.54).multiplyScalar(.44+fade*.44)
        }else if(i===1){
          const r=p.radius*Math.sqrt(fade)
          matrix.scale.set(r,r*(6+Math.abs(p.vy)),r)
          matrix.quaternion.setFromUnitVectors(up,dir.set(p.vx,p.vy,p.vz).normalize())
          color.setRGB(5*fade,2.9*fade,1.7*fade)
        }else{
          const r=p.radius*Math.min(1,fade*3)
          matrix.scale.set(r,r*.73,r*.84)
          matrix.rotation.set(p.turn,age*6,age*9)
          color.setScalar(.47+.39*Math.abs(Math.cos(p.turn)))
        }
        matrix.updateMatrix()
        mesh.setMatrixAt(j,matrix.matrix)
        mesh.setColorAt(j++,color)
      }
      mesh.count=j
      mesh.visible=j>0
      if(j){
        mesh.instanceMatrix.needsUpdate=true
        mesh.instanceColor.needsUpdate=true
      }
    })
  }
  return {burst,update,clear(){for(const pool of pools){pool.data.length=0;pool.next=0}}}
}

// Race shared by three clustered blades. Each blade's arc around the assembly
// pivot determines the radius, so it works for hubs in any sector.
function turntable(steel){
  return casting(steel,(box,rod,ring)=>{
    const r=6.2,n=96
    for(let i=0;i<n;i++){
      const a=i*TAU/n,c=Math.cos(a),s=Math.sin(a)
      box(r*c,.013,r*s,.68,.042,.42,dark,0,-a)
      for(const sign of [-1,1]){
        const t=r+sign*.245
        box(t*c,.042,t*s,.064,.037,.422,silver,0,-a)
      }
      box(r*c,.044,r*s,.36,.032,.16,i%6?iron:brass,0,-a)
    }
    rod(0,.02,0,1.37,.08,dark,0,32)
    ring(0,.029,0,1.02,iron,PI/2)
    for(let i=0;i<16;i++){
      const a=i*TAU/16
      rod(.66*Math.cos(a),.087,.66*Math.sin(a),.095,.106,brass,0,6)
    }
  })
}

function warnings(){
  // Bands of amber lenses on both outer edges. Instanced colors control
  // individual pulses even when many drives share the same draw call.
  return casting(new T.MeshBasicMaterial({vertexColors:true}),(box)=>{
    for(const sign of [-1,1]){
      for(let i=0;i<4;i++){
        box(.428*sign,2.14+i*.21,.242,.069,.094,.032,0xffffff)
      }
    }
  })
}

export function createDrives(scene,maze,nature,quality,camera){
  const steel=nature.steel.clone()
  steel.vertexColors=true
  steel.color.setScalar(1.41)
  steel.metalness=.39
  steel.roughness=.64
  const budget=[5,8,12,17][quality]
  const radius=[21,31,44,59][quality]
  const fx=fallout(scene,camera,quality)
  const batches=[]
  const cursor=new T.Object3D(),lampColor=new T.Color()
  function batch(name,source,capacity=budget){
    const mesh=new T.InstancedMesh(source.geometry,source.material,capacity)
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.receiveShadow=source.receiveShadow
    mesh.frustumCulled=false
    mesh.name='Drive / '+name
    mesh.count=0
    batches.push(mesh)
    scene.add(mesh)
    return mesh
  }
  const gears=batch('Sprockets',sprocket(steel),4*budget)
  const frames=[batch('Shutters',carriage(steel,false),2*budget),
    batch('Leaves',carriage(steel,true),2*budget)]
  const tracks=[batch('Slides',sill(steel,false,9.5)),
    batch('Pivots',sill(steel,true,9.5)),batch('Locks',sill(steel,false,4.75))]
  const circle=batch('Carousel',turntable(steel))
  const oil=batch('Oil',oilFilm())
  const lamps=batch('Warning lamps',warnings(),2*budget)
  function put(mesh,x,y,z,yaw,roll=0,sx=1,sy=1,sz=1){
    cursor.rotation.set(0,yaw,roll,'YXZ')
    cursor.position.set(x,y,z)
    cursor.scale.set(sx,sy,sz)
    cursor.updateMatrix()
    mesh.setMatrixAt(mesh.count++,cursor.matrix)
  }
  const drives=maze.walls.filter(w=>w.moving).map(w=>{
    const a=w.anchor
    const orbit=w.cluster?Math.hypot(a.x-w.pivot.x,a.z-w.pivot.z):0
    return {w,x:w.x,z:w.z,angle:w.angle,active:false,grit:0,near:false,orbit,
      ca:Math.cos(a.angle),sa:Math.sin(a.angle),distance:Infinity}
  })
  const candidates=[],hubs=new Set()
  const frustum=new T.Frustum(),clip=new T.Matrix4(),volume=new T.Sphere()
  const panelOrder=(a,b)=>a.distance-b.distance
  let prev=-1
  function update(dt,t){
    const reset=t<prev || t-prev>.6 || prev<0
    prev=t
    const step=Math.max(0,Math.min(.09,dt))
    const eye=camera.position
    const high=eye.y>100||eye.y<-2
    if(reset||high)fx.clear()
    candidates.length=0
    hubs.clear()
    for(const mesh of batches)mesh.count=0
    if(!high){
      camera.updateMatrixWorld()
      clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
      frustum.setFromProjectionMatrix(clip)
      // Check actual centres as well as anchors. A shutter may have crossed a
      // bin boundary and a carousel's closed bearing can be behind the viewer.
      for(const d of drives){
        const w=d.w,a=w.anchor
        const dx=w.x-eye.x,dz=w.z-eye.z,ax=a.x-eye.x,az=a.z-eye.z
        const distance=Math.min(dx*dx+dz*dz,ax*ax+az*az)+(eye.y*.62)**2
        if(distance>=radius*radius){d.near=false;continue}
        volume.center.set((w.x+a.x)*.5,13,(w.z+a.z)*.5)
        volume.radius=17+Math.max(0,d.orbit-2)
        if(!frustum.intersectsSphere(volume)){d.near=false;continue}
        d.distance=distance
        candidates.push(d)
      }
      candidates.sort(panelOrder)
    }
    for(let i=budget;i<candidates.length;i++)candidates[i].near=false
    for(let i=0;i<Math.min(candidates.length,budget);i++){
      const d=candidates[i],w=d.w,a=w.anchor
      const distance=Math.sqrt(d.distance)
      const pair=w.w<6,pivot=w.kind==='rotate'
      const sw=w.w/(pair?4.75:9.5),sy=Math.min(1,w.h/32.2)
      const c=Math.cos(w.angle),s=Math.sin(w.angle)
      const angle=w.angle-a.angle
      const travel=w.kind==='compress'&&w.side
        ?(w.x-a.x)*d.sa+(w.z-a.z)*d.ca
        :(w.x-a.x)*d.ca-(w.z-a.z)*d.sa
      const turn=(d.orbit?d.orbit*angle:travel+angle*2.4)/.39
      if(d.orbit){
        if(!hubs.has(w.cluster)){
          const sc=d.orbit/6.2
          put(circle,w.pivot.x,0,w.pivot.z,a.angle,0,sc,1,sc)
          hubs.add(w.cluster)
        }
      }else if(w.kind==='compress'&&w.side){
        // Press travels outwards along local Z instead of sliding on X.
        const x=a.x+2.345*w.side*d.sa,z=a.z+2.345*w.side*d.ca
        put(tracks[2],x,0,z,a.angle-PI/2,0,1,1,w.w/4.2)
      }else{
        const bed=pair?2:pivot&&!w.cluster?1:0
        put(tracks[bed],a.x,0,a.z,a.angle,0,sw,1,w.d/2.75)
      }
      if(!pair&&distance<29)put(oil,a.x,0,a.z,a.angle)
      const alarm=w.warning>0
      if(alarm){
        const flash=(Math.ceil(w.warning*2)-w.warning*2)<.59
        lampColor.setRGB(flash?3.65:.27,flash?.56:.035,.012)
      }else if(w.active){
        lampColor.setRGB(1.79,.22,.009)
      }
      for(const sign of [-1,1]){
        const yaw=w.angle+(sign<0?PI:0)
        const x=w.x+s*w.d*.5*sign,z=w.z+c*w.d*.5*sign
        put(frames[+pair],x,0,z,yaw,0,sw,sy)
        if(alarm||w.active){
          lamps.setColorAt(lamps.count,lampColor)
          put(lamps,x,0,z,yaw,0,w.w,sy)
        }
        if(distance<21+quality*5){
          for(const side of [-1,1]){
            const gx=sign*side*(pair?1.41:1.16)*sw
            put(gears,x+c*gx+s*.31*sign,1.07*sy,z-s*gx+c*.31*sign,yaw,-sign*turn,sw,sy)
          }
        }
      }
      const motion=Math.hypot(w.x-d.x,w.z-d.z)+3*Math.abs(w.angle-d.angle)
      const near=distance<33
      if(near&&w.active){
        if(reset||!d.near){
          d.grit=0
          for(let j=0;j<5;j++)fx.burst(w,false,j*.114)
        }
        d.grit+=Math.min(.32,motion)
        if(d.grit>.095){fx.burst(w,false);d.grit=0}
      }
      if(near&&d.near&&!reset&&d.active&&!w.active)fx.burst(w,true)
      d.near=near;d.x=w.x;d.z=w.z;d.angle=w.angle;d.active=w.active
    }
    for(const mesh of batches){
      mesh.visible=mesh.count>0
      if(!mesh.visible)continue
      mesh.instanceMatrix.needsUpdate=true
      if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
    }
    fx.update(step)
  }
  update(0,0)
  return {update}
}
