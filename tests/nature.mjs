import * as T from 'three'
import assert from 'node:assert/strict'
import {access} from 'node:fs/promises'
import {createNature} from '../src/nature.js'
import {createDecay} from '../src/decay.js'
import {createRelics} from '../src/relics.js'
import {meadow} from '../src/meadow.js'
import {createMaze} from '../src/maze.js'

T.TextureLoader.prototype.loadAsync=async file=>{await access(file);return new T.Texture()}
const nature=await createNature()
const position=new T.Vector3(),matrix=new T.Matrix4()
let trunks
for(let quality=0;quality<4;quality++){
  const scene=new T.Scene()
  const camera=new T.PerspectiveCamera(67,16/9,.055,1650)
  const m=createMaze(quality%2?'RINGS':'DELTA',quality===3?'nightmare':'survival')
  camera.position.set(m.spawn.x,1.6,m.spawn.z)
  const start=performance.now()
  const foliage=nature.decorate(scene,m,quality,camera)
  const decay=await createDecay(scene,m,nature,quality,camera)
  const relics=createRelics(scene,m,nature,quality,camera)
  const blades=meadow(scene,camera,quality)
  const built=performance.now()-start
  if(trunks)assert.deepEqual(m.obstacles,trunks)
  trunks=m.obstacles
  assert.equal(trunks.length,17)
  assert.equal(m.gates.length,4)
  for(const gate of m.gates){
    const dir=new T.Vector3(gate.x,0,gate.z).normalize()
    assert(m.clear({x:dir.x*31,z:dir.z*31},{x:dir.x*43,z:dir.z*43},.6))
  }
  for(const tree of trunks){
    const p={x:tree.x,z:tree.z}
    m.move(p,0,0,.28)
    assert(Math.hypot(p.x-tree.x,p.z-tree.z)>=tree.w*.5+.279)
  }
  let bytes=0
  for(const mesh of scene.children) {
    const g=mesh.geometry
    bytes+=g.index.array.byteLength+(mesh.instanceMatrix?.array.byteLength??0)
    for(const a of Object.values(g.attributes)) {
      assert.equal(a.count,g.attributes.position.count)
      assert(a.array.every(Number.isFinite))
      bytes+=a.array.byteLength
    }
    assert(g.index.array.every(i=>i>=0&&i<g.attributes.position.count))
  }
  // Detect accidental allocation of a detailed mesh per wall.
  assert(scene.children.length<180)
  assert(bytes<32*1024*1024)
  function draw(){
    const active=new Set()
    foliage.update()
    decay.update()
    relics.update()
    blades(.016,1)
    for(const obj of scene.children){
      if(!obj.visible||!obj.isInstancedMesh)continue
      assert(obj.count>0&&obj.count<=obj.instanceMatrix.count)
      active.add(obj.name)
      if(obj.name==='Aerial overgrowth')continue
      for(let i=0;i<obj.count;i++){
        obj.getMatrixAt(i,matrix)
        assert(matrix.elements.every(Number.isFinite))
        position.setFromMatrixPosition(matrix)
        assert(Math.hypot(position.x-camera.position.x,position.z-camera.position.z)<121,
          'Distant detail leaked into active instances: '+obj.name)
      }
    }
    return active
  }
  const origin=draw()
  assert(origin.has('Meadow fescue')&&origin.has('Yarrow'))
  assert(!origin.has('Aerial overgrowth'))
  // Teleport to a middle and perimeter bay in every sector, so the
  // spatial index must refresh without relying on incremental motion.
  let visited=0
  for(let sector=0;sector<8;sector++)for(const perimeter of [false,true]){
    const wall=m.walls.find(w=>w.sector===sector&&!w.moving&&w.w>13&&
      (perimeter?w.outer:w.band>=7&&w.band<=14))
    assert(wall)
    camera.position.set(wall.x+Math.sin(wall.angle)*9,1.65,wall.z+Math.cos(wall.angle)*9)
    camera.lookAt(wall.x,2,wall.z)
    const active=draw()
    for(const layer of ['Cliff gardens','Crown ivy','Runoff'])assert(active.has(layer),layer)
    assert(!active.has('Meadow fescue'))
    visited++
  }
  camera.position.set(0,380,-465)
  camera.lookAt(0,0,0)
  assert.deepEqual([...draw()],['Aerial overgrowth'])
  camera.position.set(m.spawn.x,1.6,m.spawn.z)
  camera.lookAt(m.gate.x,2,m.gate.z)
  assert(draw().has('Meadow fescue'))
  console.log({quality,walls:m.walls.length,visited,buildMs:Math.round(built),objects:scene.children.length,MB:(bytes/1e6).toFixed(2)})
}
