import * as T from 'three'

// Aerial details belong to the same walls as the playable routes. There are
// no duplicate scenic maze rings. Surface obstructions stop at the rampart.
export function horizon(scene,maze,nature,camera){
  const root=new T.Group();root.name='Crown gardens'
  scene.add(root)
  let seed=9274
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223|0)>>>0)/4294967296
  const stone=nature.concrete.clone(),turf=nature.grass.clone()
  stone.color.set(0x928b79)
  turf.color.set(0x788354)
  const m=new T.Matrix4(),v=new T.Vector3()
  const outer=[],walls=[]
  for(const w of maze.walls)if(!w.moving){
    walls.push(w)
    if(w.outer&&w.w>19&&Math.hypot(w.x,w.z)<498)outer.push(w)
  }
  const crowns=new T.Group()
  root.add(crowns)
  // Share four weathered roof patches. Alpha holes expose concrete without
  // needing a per-wall texture, tessellated roof or separate cap object.
  for(let j=0;j<4;j++){
    const positions=[],colors=[],normals=[],uv=[],indices=[]
    const n=11,d=4
    for(let a=0;a<=n;a++)for(let b=0;b<=d;b++){
      const u=a/n-.5,z=b/d-.5,edge=a===0||a===n||b===0||b===d
      const cov=Math.max(.05,Math.min(.94,.47+.17*Math.sin(a*2+b*.45+j)+random()*.54-(edge?.28:0)))
      positions.push(u,.065+cov*random()*.177,z)
      colors.push(.63,.76,.55,cov)
      normals.push(0,1,0)
      uv.push(u*18+j*1.5,z*4)
      if(a<n&&b<d){
        const k=a*(d+1)+b
        indices.push(k,k+1,k+d+1,k+1,k+d+2,k+d+1)
      }
    }
    const g=new T.BufferGeometry()
    for(const [name,data,size] of [['position',positions,3],['color',colors,4],['normal',normals,3],['uv',uv,2]])
      g.setAttribute(name,new T.Float32BufferAttribute(data,size))
    g.setIndex(indices)
    const mat=turf.clone()
    mat.vertexColors=mat.transparent=true
    mat.depthWrite=false
    const mesh=new T.InstancedMesh(g,mat,Math.ceil(walls.length/4))
    let i=0
    for(let k=j;k<walls.length;k+=4){
      const w=walls[k]
      mesh.setMatrixAt(i++,m.makeRotationY(w.angle).scale(v.set(w.w,.98,w.d)).setPosition(w.x,w.h,w.z))
    }
    mesh.count=i
    mesh.name='Crown growth'
    mesh.receiveShadow=true
    crowns.add(mesh)
  }
  // Buttresses grow outward, on the opposite side from all playable cells.
  // Three taller piers distinguish each sector boundary at a distance.
  if(outer.length){
    const pillarGeometry=new T.BoxGeometry()
    const uv=pillarGeometry.attributes.uv
    for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*5,uv.getY(i)*59)
    const pillars=new T.InstancedMesh(pillarGeometry,stone,outer.length*2)
    let count=0
    for(const w of outer){
      const a=Math.atan2(w.x,-w.z),s=Math.sin(a),c=Math.cos(a)
      const junction=Math.cos(a*8)<-.91
      const h=w.h+(junction?6.8:1.2)+random()*.83
      const width=junction?7.1:3.34,depth=junction?6.4:4.4
      pillars.setMatrixAt(count++,m.makeRotationY(-a).scale(v.set(width,h,depth)).setPosition(w.x+2.9*s,h/2,w.z-2.9*c))
      if(junction)
        pillars.setMatrixAt(count++,m.makeRotationY(-a).scale(v.set(9.8,1.6,7.4)).setPosition(w.x+3*s,h-2,w.z-3*c))
    }
    pillars.name='Perimeter fins'
    pillars.castShadow=pillars.receiveShadow=true
    pillars.count=count
    root.add(pillars)
  }
  // Sloping basalt escarpment below the outside wall. The four external
  // door bays sit on their own aprons. World-space UVs retain stone scale.
  const positions=[],colors=[],normals=[],uv=[],ix=[]
  const rows=[[494,-.08],[499,-.09],[506,-1.2],[523,-11],[530,-46],[555,-68]]
  for(let i=1;i<=40;i++)rows.push([555+i*15,-69])
  const saturate=x=>Math.min(1,Math.max(0,x))
  const smooth=x=>saturate(x)**2*(3-2*saturate(x))
  const N=320
  for(let j=0;j<rows.length;j++){
    const [radius,y]=rows[j]
    for(let i=0;i<=N;i++){
      const a=i/N*Math.PI*2,c=Math.cos(a),s=Math.sin(a)
      const rough=j<2?0:Math.sin(19*a)*.8+Math.sin(113*a)*.4+Math.cos(82*a)*.72
      const r=radius+rough*(j<3?1:3.44)
      const x=r*s,z=-r*c
      // World-space ridges and mottling remove the spoke pattern of strips
      // tapering to a single pole. Match the seam using continuous x,z noise.
      const ridges=Math.sin(x*.043+z*.02)+Math.cos(z*.025+.5*Math.sin(x*.1))
      const scree=Math.sin(z*.17+x*.09)*Math.cos(z*.13-x*.05)
      const hills=19*Math.sin(x*.014+z*.016)+6*ridges+3*scree+8*Math.cos(x*.038-z*.026)
      const height=y+(j<3?rough*.24:j<5?rough*1.6:hills*(.45+.55*smooth((r-530)/100)))
      const shade=j<5?.27+.043*rough:.15+.022*ridges+.021*scree+.0017*hills
      positions.push(x,height,z)
      colors.push(shade*.89,shade,shade*.72,1-smooth((radius-680)/470))
      normals.push(0,1,0)
      uv.push(x*.36,z*.36+height*.19)
      const k=j*(N+1)+i
      if(j&&i)ix.push(k-N-2,k-N-1,k-1,k-1,k-N-1,k)
    }
  }
  const g=new T.BufferGeometry()
  for(const [name,data,size] of [['position',positions,3],['color',colors,4],['normal',normals,3],['uv',uv,2]])
    g.setAttribute(name,new T.Float32BufferAttribute(data,size))
  g.setIndex(ix);g.computeVertexNormals()
  const slope=new T.Mesh(g,new T.MeshLambertMaterial({map:nature.grass.map,vertexColors:true,transparent:true,depthWrite:false}))
  slope.name='Escarpment'
  slope.renderOrder=-10
  slope.receiveShadow=true
  root.add(slope)
  // Crown planes face upwards and cannot be seen below the lowest parapet.
  // Keep the rim and external buttresses in the scene at every eye height.
  const update=()=>{
    crowns.visible=!camera||camera.position.y>26
    slope.visible=!camera||camera.position.y>22||
      camera.position.x**2+camera.position.z**2>450**2
  }
  update()
  return update
}
