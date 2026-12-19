import * as T from 'three'

// Seeded undertones used for both the flowers and their surroundings. Drifts
// grow in long wet hollows, leaving the packed path and camp floors bare.
const air=(x,z)=>.51+.21*Math.cos(x*.69-z*.27+Math.sin(z*.55))
  +.16*Math.sin(.24*x+.82*z)+.12*Math.cos(x*1.56+z*1.1)
// Same local coordinates as the timber camps and trampled trails.
const camps=[[-22,-27,.64,-.41,-18],[21,11,-1.78,.34,6],[-22,22,2.59,.12,5]]
const walks=camps.map(([x,z,angle,endX,endZ])=>{
  const c=Math.cos(angle),s=Math.sin(angle)
  const ax=x+.8*c+2.56*s,az=z-.8*s+2.56*c
  const dx=endX-ax,dz=endZ-az,len=Math.hypot(dx,dz)
  return {ax,az,dx:dx/len,dz:dz/len,len}
})
const pools=[[-2.23,-26,1.15],[11,-12,1.58],[7,-11,1.32],[-13,14,1.8],[-18.4,-21.5,1.13],[.1,-36,.81]]
function coverage(x,z){
  if(Math.max(Math.abs(x),Math.abs(z))>46.4)return 0
  const path=z<26?Math.abs(x-Math.cos(z*.19)*.97-Math.sin(z*.72)*.34):5
  const rim=.54+Math.pow(Math.max(0,(26-z)/75),3)*1.42
  if(path<rim-.28)return 0
  for(const [u,v,a] of camps){
    const c=Math.cos(a),s=Math.sin(a)
    if(Math.abs((x-u)*c-(z-v)*s)<3.93&&Math.abs((x-u)*s+(z-v)*c)<2.64)return 0
  }
  let strength=Math.min(1,.12+(path-rim+.28)*.88)
  // Keep the south, east and west gate thresholds open, as well as the
  // original trampled path leading to the northern lock.
  if(Math.abs(x)>38)strength=Math.min(strength,Math.abs(z)*.61-.58)
  if(z>38)strength=Math.min(strength,Math.abs(x)*.61-.58)
  for(const {ax,az,dx,dz,len} of walks){
    const f=((x-ax)*dx+(z-az)*dz)/len
    if(f<0 || f>1)continue
    const center=(1.18*Math.sin(7*f)+.47*Math.sin(17*f))*Math.sin(f*Math.PI)
    strength=Math.min(strength,Math.abs((x-ax)*dz-(z-az)*dx-center)-.29)
  }
  for(const [u,v,rad] of pools){
    const d=(x-u)**2+(z-v)**2
    if(d<8)strength=Math.min(strength,(d-rad*rad)*.68)
  }
  return Math.max(0,strength)*(.37+air(x,z)*1.19)
}

function geometry(n,r,flower,detailed){
  const points=[],colors=[],indices=[],normals=[]
  function vertex(x,y,z,c,nx=0,nz=0){
    points.push(x,y,z);colors.push(...c);normals.push(nx,Math.sqrt(1-nx*nx-nz*nz),nz)
  }
  for(let j=0;j<n;j++){
    const a=r()*6.283,dx=Math.cos(a),dz=Math.sin(a)
    const b=r()*6.283,d=Math.sqrt(r())*.39
    const x=Math.cos(b)*d,z=Math.sin(b)*d
    const pale=r()<.11
    const ear=flower && j<2
    const h=(.11+.22*r())*(1-d*.81)*(ear?1.96:1)
    const w=ear?.0035:(.004+r()*.006)*(detailed?1:1.36)
    const lean=(.08+r()*.53)*h
    const length=points.length/3
    const c=r()*.53+.64
    const foot=[.083*c,.109*c,.027*c],tip=pale?[.32*c,.262*c,.084*c]:[.178*c,.212*c,.057*c]
    const root=.009
    const topX=x+dx*lean+.04,topZ=z+dz*lean
    for(const k of [-1,1])vertex(x+dz*w*k,root,z-dx*w*k,foot)
    if(detailed || ear){
      for(const k of [-1,1])vertex(x+dz*w*.58*k+dx*lean*.23+.008,h*.58,z-dx*w*.58*k+dz*lean*.23,tip,dx*.31,dz*.31)
      vertex(topX,h,topZ,tip,dx*.46,dz*.46)
      for(const v of [0,1,2,2,1,3,2,3,4])indices.push(length+v)
    }else{
      vertex(topX,h,topZ,tip,dx*.28,dz*.28)
      indices.push(length,length+1,length+2)
    }
    if(ear){
      const petals=j===1?5:8
      const off=points.length/3
      vertex(topX,h,topZ,[.72,.29,.013])
      for(let k=0;k<petals*2;k++){
        const t=k*Math.PI/petals,l=(k%2?.041:.022)
        vertex(topX+l*Math.cos(t),h+l*(.31+.28*Math.sin(t)),topZ+l*Math.sin(t),
          j===1?[.91,.56,.052]:[1,.98,.87])
        indices.push(off,off+k+1,off+1+(k+1)%(2*petals))
      }
    }
  }
  const g=new T.BufferGeometry()
  for(const [name,data] of [['position',points],['color',colors],['normal',normals]])
    g.setAttribute(name,new T.Float32BufferAttribute(data,3))
  // The lamina transmits light. Give both windings the upward normal so
  // backlit blades stay green even under grazing sun at high contrast.
  const length=indices.length
  for(let i=0;i<length;i+=3)indices.push(indices[i+2],indices[i+1],indices[i])
  g.setIndex(indices)
  return g
}

export function meadow(scene,camera,q){
  let seed=15473
  const r=()=>((seed=Math.imul(1664525,seed)+1013904223|0)>>>0)/4294967296
  const material=new T.MeshLambertMaterial({vertexColors:true,side:T.FrontSide})
  const bins=[],step=4
  const reach=[19,24,30,37][q]
  const samples=[47,59,77,92][q]
  const batches=[]
  for(let i=0;i<4;i++){
    const detail=i===0 || i===3
    const count=detail?[29,34,43,52][q]:[18,22,26,31][q]
    const cap=Math.ceil((2*reach/step+3)**2*samples*.62)
    const mesh=new T.InstancedMesh(geometry(count,r,i===3,detail),material,cap)
    mesh.frustumCulled=false
    mesh.receiveShadow=true;mesh.name=i===3?'Yarrow':'Meadow fescue'
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.count=0
    scene.add(mesh)
    batches.push(mesh)
  }
  for(let u=-46;u<=46;u+=step)for(let v=-46;v<=46;v+=step){
    const items=[]
    for(let i=0;i<samples;i++){
      const x=u+(r()-.5)*step,z=v+(r()-.5)*step
      const weight=coverage(x,z)
      if(!weight || r()>.57+weight*.56)continue
      const h=(.52+r()*.73)*weight
      const flowers=air(x*.5+7,z*.55+1)>.62 && weight>.55 && r()<.19
      const width=.64+r()*.69
      const turn=r()*6.283
      items.push(x,z,h,width*Math.cos(turn),width*Math.sin(turn),flowers?1:0,r())
    }
    bins.push({u,v,items:new Float32Array(items)})
  }
  const scratch=new T.Matrix4()
  const frustum=new T.Frustum(),bounds=new T.Sphere(new T.Vector3(),4.1)
  return (dt,time=0)=>{
    const {x,y,z}=camera.position
    for(const m of batches){m.count=0;m.visible=false}
    if(y>=12||y<=0||Math.max(Math.abs(x),Math.abs(z))>48+reach)return
    camera.updateMatrixWorld()
    frustum.setFromProjectionMatrix(scratch.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse),camera.coordinateSystem)
    for(const {u,v,items} of bins){
      const dx=u-x,dz=v-z,d=Math.sqrt(dx*dx+dz*dz)
      if(d>reach)continue
      bounds.center.set(u,.32,v)
      if(!frustum.intersectsSphere(bounds))continue
      const fade=Math.min(1,(reach-d)*.19,(12-y)*.28)
      const wind=.095*Math.sin(time*1.71+u*.56+v*.49)+.042*Math.cos(time*3.82+u)
      for(let i=0;i<items.length;i+=7){
        const flowers=items[i+5],choice=items[i+6]
        if(d>reach*.6 && choice>.65 && !flowers)continue
        const batch=batches[flowers?3:d<[6,7,9,12][q]?0:choice<.46?1:2]
        if(batch.count>=batch.instanceMatrix.count)continue
        const c=items[i+3],s=items[i+4],height=items[i+2]*fade
        scratch.set(c,wind*height,s,items[i], 0,height,0,.007, -s,0,c,items[i+1], 0,0,0,1)
        batch.setMatrixAt(batch.count++,scratch)
      }
    }
    for(const m of batches) {
      m.visible=m.count>0
      if(m.visible){
        m.instanceMatrix.clearUpdateRanges()
        m.instanceMatrix.addUpdateRange(0,m.count*16)
        m.instanceMatrix.needsUpdate=true
      }
    }
  }
}
