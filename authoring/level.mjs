// Serialise genuine Three.js scene buffers in a form that Blender can bulk-load.
// Usage from project root: node authoring/level.mjs /path/to/cache SEED [--slice]
import * as T from 'three'
import {readFile,writeFile,open,mkdir} from 'node:fs/promises'
import {createMaze} from '../src/maze.js'
import {createNature} from '../src/nature.js'
import {horizon} from '../src/outer.js'
import {createDecay} from '../src/decay.js'
import {createRelics} from '../src/relics.js'
import {createDrives} from '../src/drives.js'
import {buildArchitecture} from '../src/architecture.js'

const dir=process.argv[2],seed=process.argv[3]||'DELTA',slice=process.argv.includes('--slice')
if(!dir)throw Error('Provide a working directory for the intermediate files.')
await mkdir(dir,{recursive:true})
globalThis.fetch=async url=>new Response(await readFile(url))
// Skip browser-only painted stencils in the editable geometry file.
const ctx={createRadialGradient(){return {addColorStop(){}}},save(){},restore(){},translate(){},fillText(){},fillRect(){},clearRect(){}}
globalThis.document={createElement:()=>({getContext:()=>ctx})}
T.TextureLoader.prototype.loadAsync=async path=>{
  const tex=new T.Texture()
  tex.name=path
  return tex
}
const scene=new T.Scene()
const maze=createMaze(seed,'survival',slice),nature=await createNature()
const quality=Number(process.env.LEVEL_QUALITY||0)
await buildArchitecture(layer('01 • Concrete and services'),maze,nature,quality)
await nature.decorate(layer('03 • Flora'),maze,quality)
const camera=new T.PerspectiveCamera()
function layer(name){
  const group=new T.Group()
  group.userData.layer=name
  scene.add(group)
  return group
}
await createDecay(layer('05 • Exposed masonry'),maze,nature,quality)
if(!maze.slice){
  horizon(layer('06 • Outer terrain and crowns'),maze,nature)
  createRelics(layer('07 • Observation galleries'),maze,nature,quality)
  const machines=layer('08 • Sills and carriages')
  // Sample a single panel per draw so that a frustum, budget or neighbour
  // cannot obscure the link between the carriage and its moving wall.
  const drives=new Map(),hubs=new Set()
  maze.walls.forEach((w,k)=>{
    if(!w.moving)return
    const unit=new T.Group()
    camera.position.set(w.x,2,w.z)
    createDrives(unit,{walls:[w]},nature,0,camera)
    const inverse=new T.Matrix4().makeRotationY(w.angle).setPosition(w.x,0,w.z).invert()
    for(const part of unit.children){
      if(!part.count||!/^Drive \/ (Shutters|Leaves|Sprockets|Slides|Pivots|Locks|Carousel)$/.test(part.name))continue
      if(part.name.endsWith('Carousel')){
        if(hubs.has(w.cluster))continue
        hubs.add(w.cluster)
      }
      let batch=drives.get(part.name)
      if(!batch){
        batch={g:part.geometry,m:part.material,sites:[]}
        drives.set(part.name,batch)
      }
      const moving=/(Shutters|Leaves|Sprockets)$/.test(part.name)
      for(let i=0;i<part.count;i++){
        const local=new T.Matrix4()
        part.getMatrixAt(i,local)
        if(moving)local.premultiply(inverse)
        batch.sites.push({local,wallIndex:moving?k:undefined})
      }
    }
  })
  for(const [name,{g,m,sites}] of drives){
    const mesh=new T.InstancedMesh(g,m,sites.length)
    mesh.name=name
    mesh.userData.sites=sites
    machines.add(mesh)
  }
}
const out=await open(dir+'/level.bin','w')
const data={seed,spawn:maze.spawn,gate:maze.gate,meshes:[],materials:{},motion:{}}
const list=[]
scene.updateMatrixWorld()
scene.traverse(o=>{
  if(!o.isMesh||o.count===0||/\/ (shadow|paint|halo)$/.test(o.name))return
  list.push(o)
})
const shared=new Map()
for(const o of list){
  const mat=o.material
  const name=o.name||o.parent.name||mat.name||'Assembly'
  let mobile,layer,relative=o.matrixWorld
  for(let a=o.parent;a;a=a.parent){
    if(a.userData.wallIndex!=null){
      mobile=a.userData.wallIndex
      relative=a.matrixWorld.clone().invert().multiply(o.matrixWorld)
    }
    if(a.userData.layer)layer=a.userData.layer
  }
  const repeated=layer&&!o.isInstancedMesh
  const idKey=o.geometry.uuid+mat.uuid
  if(repeated&&shared.has(idKey)){
    shared.get(idKey).push({mobile,matrix:relative.toArray()})
    continue
  }
  const g=o.geometry.clone()
  if(!repeated)g.applyMatrix4(relative)
  const pos=g.attributes.position,uv=g.attributes.uv,color=g.attributes.color
  const ix=g.index?Uint32Array.from(g.index.array):Uint32Array.from({length:pos.count},(_,i)=>i)
  const tint=new Float32Array(pos.count*3)
  for(let i=0;i<pos.count;i++){
    tint[i*3]=mat.color.r*(color?.getX(i)??1)
    tint[i*3+1]=mat.color.g*(color?.getY(i)??1)
    tint[i*3+2]=mat.color.b*(color?.getZ(i)??1)
  }
  const coords=uv?.array||new Float32Array(pos.count*2)
  const scale=mat.map?.repeat.x||mat.normalMap?.repeat.x||1
  for(let i=0;i<coords.length;i++)coords[i]*=scale
  const id=mat.uuid
  data.materials[id]={name,albedo:mat.map?.name,normal:mat.normalMap?.name,rough:mat.roughnessMap?.name,
    alpha:!!mat.alphaTest,roughness:mat.roughness,metal:mat.metalness}
  let instances
  if(repeated){
    instances=[{mobile,matrix:relative.toArray()}]
    shared.set(idKey,instances)
  }
  if(o.isInstancedMesh){
    instances=[]
    for(let j=0;j<o.count;j++){
      const local=new T.Matrix4(),site=o.userData.sites?.[j]
      o.getMatrixAt(j,local)
      // Keep dense hanging growth, chips and fissures local to the courtyard.
      // All eight sectors retain their true wall shells, crowns and conveyors.
      const matrix=(site?.local||local).toArray()
      if((layer?.startsWith('05')||layer?.startsWith('03'))&&Math.hypot(matrix[12],matrix[14])>127)continue
      instances.push({mobile:site?.wallIndex,matrix})
    }
  }
  if(instances&&!instances.length)continue
  const rgba=color?.itemSize===4
  const alpha=new Float32Array(pos.count)
  for(let i=0;i<pos.count;i++)alpha[i]=rgba?color.getW(i):1
  data.materials[id].fade=rgba
  data.meshes.push({name,id,layer,count:pos.count,indices:ix.length,mobile,instances})
  for(const buf of [pos.array,coords,tint,alpha,ix])await out.writeFile(Buffer.from(buf.buffer,buf.byteOffset,buf.byteLength))
}
await out.close()
for(let i=0;i<100;i++){
  maze.walls.forEach((w,k)=>{
    if(!w.moving)return
    const m=data.motion[k]??={name:w.kind,points:[]}
    m.points.push([i*6+1,w.x,-w.z,w.angle])
  })
  maze.update(.25,i>69,i>7?maze.gate:maze.spawn)
}
await writeFile(dir+'/level.json',JSON.stringify(data))
