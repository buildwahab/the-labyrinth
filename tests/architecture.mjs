import * as T from 'three'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {createMaze} from '../src/maze.js'
import {buildArchitecture} from '../src/architecture.js'
import {horizon} from '../src/outer.js'

// Build the live meshes, stubbing only canvas text and texture image decoding.
globalThis.fetch=async url=>new Response(await readFile(url))
const ctx={save(){},restore(){},translate(){},fillText(){},fillRect(){},clearRect(){}}
globalThis.document={createElement:()=>({getContext:()=>ctx})}
T.TextureLoader.prototype.loadAsync=async()=>new T.Texture()
const n=Object.fromEntries(['concrete','steel','floor','grass','wood'].map(id=>[id,new T.MeshStandardMaterial()]))
const maze=createMaze(process.env.MAZE_SEED||'DELTA',process.env.MODE||'survival',process.argv.includes('--slice'))
const scene=new T.Scene(),camera=new T.PerspectiveCamera(66,16/9,.045,2200)
const q=Number(process.env.QUALITY??2)
camera.position.set(maze.spawn.x,1.6,maze.spawn.z)
const start=performance.now()
const arch=await buildArchitecture(scene,maze,n,q,camera)
const outer=maze.slice?()=>{}:horizon(scene,maze,n,camera)
console.log('Build time',Math.round(performance.now()-start),'ms')
let bytes=0
const unique=new Set(),batches=[]
scene.traverse(o=>{
  if(!o.isMesh)return
  const g=o.geometry
  if(o.userData.liveIndices)batches.push(o)
  if(o.isInstancedMesh)bytes+=o.instanceMatrix.array.byteLength+ (o.instanceColor?.array.byteLength||0)
  if(unique.has(g))return
  unique.add(g)
  for(const a of Object.values(g.attributes)){
    assert.equal(a.count,g.attributes.position.count)
    assert(a.array.every(Number.isFinite))
    bytes+=a.array.byteLength
  }
  assert(g.index.array.every(i=>i>=0&&i<g.attributes.position.count))
  bytes+=g.index.array.byteLength
})
assert(bytes<20e6,'avoid per-wall mesh duplication')
const mat=new T.Matrix4(),seen=new Set()
const bounds=new T.Box3(),frustum=new T.Frustum(),viewProjection=new T.Matrix4()
const forms=new Set(),ray=new T.Raycaster()
let compared=0,longest=0
function verifyForm(m){
  if(forms.has(m.name))return
  forms.add(m.name)
  const geo=m.geometry
  geo.computeBoundingBox()
  const {max}=geo.boundingBox
  // Every elevation course needs a face on either side. Check the streamed
  // geometry itself, including rear elevations and both ends of the wall.
  const test=new T.Mesh(geo,m.material)
  for(const y of [.02,.51,3,8.36,max.y*.73,max.y-.009]){
    for(const dir of [[1,0,0],[-1,0,0],[0,0,1],[0,0,-1]]){
      ray.ray.direction.set(...dir)
      ray.ray.origin.copy(ray.ray.direction).multiplyScalar(-50)
      ray.ray.origin.y=y
      const h=ray.intersectObject(test,false)[0]
      assert(h&&h.distance<50,m.name+' has an open elevation at '+y+' facing '+dir)
    }
  }
}
function verifyCoverage(){
  viewProjection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
  frustum.setFromProjectionMatrix(viewProjection,camera.coordinateSystem)
  for(const [i,w] of maze.walls.entries()){
    // Independent unpadded, axis-aligned bounds of each collision prism.
    const c=Math.abs(Math.cos(w.angle)),s=Math.abs(Math.sin(w.angle))
    const x=.5*(w.w*c+w.d*s),z=.5*(w.w*s+w.d*c)
    bounds.min.set(w.x-x,0,w.z-z)
    bounds.max.set(w.x+x,w.h,w.z+z)
    if(!frustum.intersectsBox(bounds))continue
    assert(seen.has(i),'missing visible wall #'+i+' at '+w.x+', '+w.z)
    compared++
    if(camera.position.y<2)
      longest=Math.max(longest,Math.hypot(w.x-camera.position.x,w.z-camera.position.z))
  }
}
function check(){
  arch.update()
  outer()
  seen.clear()
  for(const m of batches){
    assert(m.count<=m.instanceMatrix.count)
    assert.equal(m.visible,m.count>0)
    if(!/^(Detail .*concrete|Outer face .*envelope)$/.test(m.name))continue
    verifyForm(m)
    for(let j=0;j<m.count;j++){
      const i=m.userData.liveIndices[j],w=maze.walls[i]
      assert(w&&!seen.has(i),'missing or duplicate wall in the geometry stream')
      seen.add(i)
      m.getMatrixAt(j,mat)
      const a=mat.elements
      assert(Math.abs(w.x-a[12])<.0001&&Math.abs(w.z-a[14])<.0001,'stale collision transform')
      assert(Math.cos(Math.atan2(-a[2],a[0])-w.angle)>.99999,'stale panel rotation')
    }
  }
  verifyCoverage()
  assert.equal(seen.size,arch.stats.visible)
  assert.equal(arch.stats.detailed+arch.stats.far,seen.size)
}
function sample(label){
  check()
  let calls=0,tris=0
  const view=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
  scene.updateMatrixWorld()
  scene.traverseVisible(o=>{
    if(!o.isMesh||o.frustumCulled&&!view.intersectsObject(o))return
    tris+=o.geometry.index.count/3*(o.isInstancedMesh?o.count:1)
    calls++
  })
  assert(tris>0&&calls>0)
  console.log(label,{tris,calls,MB:+(bytes/1e6).toFixed(1),...arch.stats})
}
sample('Spawn')
if(!maze.slice){
  assert(maze.obstacles.some(o=>o.climbable))
  assert(!maze.path(maze.spawn,maze.exit).length)
  assert(arch.stats.visible<maze.walls.length/3)
  maze.update(7,true,maze.gate)
  for(const goal of [...maze.terminals,maze.exit])assert(maze.path(maze.spawn,goal).length,'unreachable goal')
  camera.position.set(0,1.65,-62)
  sample('Gate')
  // Former distance cutoffs were visible at eye height along two chords
  // of the belt. Include the old 28 m altitude switch and fast camera cuts.
  for(const [x,z,tx,tz] of [[0,384,0,52],[-308.43169,228.74853,25.1592,350.1657]]){
    for(const y of [1.66,13,24,27.99,28.01,31,61]){
      camera.position.set(x,y,z)
      camera.lookAt(tx,y+8,tz)
      check()
    }
  }
  assert(longest>600,'distant hulls must survive the ground-level pass')
  for(let j=0;j<8;j++){
    const a=Math.PI*j/4
    camera.position.set(Math.sin(a)*338,1.6,-Math.cos(a)*338)
    camera.lookAt(0,12,0)
    check()
  }
  // WebGL and WebGPU use different near clipping conventions. Test wide
  // and narrow lenses on both projections without requiring either GPU.
  const originalSystem=camera.coordinateSystem
  for(const system of [T.WebGLCoordinateSystem,T.WebGPUCoordinateSystem]){
    camera.coordinateSystem=system
    for(const [fov,aspect] of [[24,16/9],[68,2.25],[96,4/3]]){
      camera.fov=fov;camera.aspect=aspect;camera.updateProjectionMatrix()
      camera.position.set(0,1.62,384);camera.lookAt(0,1.62,52)
      check()
      for(const [i,w] of maze.walls.entries())
        if(w.kind==='gate'&&w.z>40)assert(seen.has(i),'south glade gate must span the service road')
    }
  }
  camera.coordinateSystem=originalSystem
  camera.aspect=16/9;camera.fov=66;camera.updateProjectionMatrix()
  camera.position.set(0,978,0)
  camera.lookAt(0,0,0)
  sample('Survey')
  assert.equal(arch.stats.activeSectors,8)
  assert.equal(arch.stats.visible,maze.walls.length,'all routes must be present in the aerial view')
  assert.equal(arch.stats.detailed,0)
  assert.equal(arch.stats.occluded,0)
}
let blocked=0
const kinds=new Set()
for(let i=0;i<68;i++){
  maze.update(.73,true,maze.gate)
  if(!maze.slice){
    const w=maze.walls.find(w=>w.active&&!kinds.has(w.kind))||maze.walls.find(w=>w.active)
    if(w){
      camera.position.set(w.x+11,1.65,w.z+8)
      camera.lookAt(w.x,3,w.z)
      kinds.add(w.kind)
    }
  }
  check()
  blocked+=arch.stats.occluded
  if(!maze.slice&&i%18===0)assert(maze.path(maze.spawn,maze.exit).length,'route lost during motion')
}
if(!maze.slice){
  assert(blocked>0,'opaque walls should demote covered details to textured shells')
  for(const kind of ['slide','rotate','compress'])assert(kinds.has(kind))
}
console.log('Checked streaming, topology, wall positions and orientation',{compared,forms:forms.size,longest:Math.round(longest)})
