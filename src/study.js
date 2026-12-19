import * as T from 'three'
import {createDecay} from './decay.js'
import {createDrives} from './drives.js'
import {createMaze} from './maze.js'
import {createNature} from './nature.js'
import {createLighting} from './light.js'
import {buildArchitecture} from './architecture.js'
import {createSentinel} from './sentinel.js'

export async function main(renderer,query) {
  const slice=query.has('slice'), capture=query.has('capture')
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(67,innerWidth/innerHeight,.055,650)
  const quality=+(query.get('q')??2)
  renderer.setSize(innerWidth,innerHeight,false)
  const maze=createMaze('DELTA','survival',slice)
  const [nature,light,sentinel]=await Promise.all([createNature(),createLighting(renderer,scene,camera,quality,maze),createSentinel()])
  const arch=await buildArchitecture(scene,maze,nature,quality,camera)
  const greenery=await nature.decorate(scene,maze,quality,camera)
  const decay=await createDecay(scene,maze,nature,quality,camera)
  const drives=createDrives(scene,maze,nature,quality,camera)
  scene.add(sentinel.root)
  for(const id of ['menu','shade','corner','load'])document.getElementById(id).hidden=true; document.querySelector('#status').hidden=true
  let t=0
  function frame(opts={}){
    const {pos=[.7,1.58,1],look=[0,1.6,-8],dark=0,torch=false,monster=[0,0,-7],angle=Math.PI,dt=.05,speed=1,fov=65}=opts
    camera.position.fromArray(pos)
    camera.lookAt(...look)
    camera.fov=fov
    camera.updateProjectionMatrix()
    maze.update(dt,false,maze.spawn)
    t+=dt
    arch.update(dt,t);greenery?.update?.(dt,t)
    decay.update(dt,t);drives.update(dt,t)
    sentinel.root.visible=!!monster
    if(monster){
      sentinel.root.position.fromArray(monster)
      sentinel.root.rotation.y=angle
      sentinel.update(Math.min(.05,dt),speed,t,maze)
    }
    light.update(dt,t,dark,torch)
    light.render()
  }
  window.lab={frame,renderer,camera,maze,scene,light,arch,sentinel}
  if(!capture)renderer.setAnimationLoop(()=>frame({dt:.016}))
}
