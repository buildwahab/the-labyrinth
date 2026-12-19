// CPU checks against the real scene graph and the shipped Sentinel rig.
// No renderer or device is required for the transform and light checks.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import * as T from 'three'
import {createProps} from '../src/props.js'
import {defense} from '../src/defense.js'
import {createSentinel} from '../src/sentinel.js'
import {createLighting} from '../src/light.js'

globalThis.document={createElement:()=>({getContext:()=>({fillText(){}})})}
const scene=new T.Scene(),camera=new T.PerspectiveCamera()
const maze={center:{x:0,z:0},terminals:[],hides:[],exits:[{x:0,z:-250}],clear:()=>true}
const materials=Object.fromEntries(['concrete','floor','rust','steel'].map(k=>[k,new T.MeshStandardMaterial()]))
const props=createProps(scene,maze,materials)
const s={
  p:{x:0,y:0,z:0,pitch:0,yaw:0},pack:{flare:()=>1},stats:{flares:0,lured:0},
  survey:{visible:false},flares:2,guardCd:0,flareCd:0
}
const noop=()=>{}
const effects=defense({maze,scene,props,rigs:[],audio:{play:noop}},s,noop,noop)
const flare=scene.getObjectByName('Burning flare')
const lamp=scene.getObjectByName('Outlet and flare light')
function step(frames){
  for(let i=0;i<frames;i++)effects.tick(1/60)
  props.update(camera)
  const visible=[]
  scene.traverseVisible(o=>{if(o.isPointLight)visible.push(o)})
  assert.deepEqual(visible,[lamp])
}
for(let i=0;i<2;i++){
  effects.action('KeyL')
  step(17)
  assert(!flare.visible)
  step(1)
  assert(flare.visible&&lamp.intensity>0)
  assert(lamp.position.equals(flare.position))
  step(90)
  assert.equal(flare.position.y,.16)
  assert.equal(s.stats.lured,i+1)
  step(496)
  assert(!flare.visible)
  assert.equal(lamp.intensity,0)
}
camera.position.z=-245
step(1)
assert.equal(lamp.intensity,72)
assert.equal(lamp.color.getHex(),0xffd99c)
effects.dispose()
assert(!flare.parent)

globalThis.fetch=async url=>new Response(await readFile(new URL(url.url||url)))
globalThis.ProgressEvent??=class{}
const rig=await createSentinel()
const mask=rig.root.getObjectByName('Mask'),fang=rig.root.getObjectByName('Fang0')
function cue(charge,snap){
  rig.update(1/60,0,4,null,{charge,snap})
  rig.root.updateMatrixWorld(true)
  rig.root.traverse(o=>assert(o.matrixWorld.elements.every(Number.isFinite)))
  return {z:mask.position.z,gape:fang.rotation.y}
}
const ready=cue(.72,0),contact=cue(1,0),impact=cue(0,1)
assert(ready.z-contact.z>.25&&ready.gape-contact.gape>.3)
assert(Math.abs(contact.z-impact.z)<.001)
assert(Math.abs(contact.gape-impact.gape)<.001)
console.log('Two visible flare cycles, outlet lamp reuse and Sentinel bite continuity passed')

// Check the alignment between the photographed sun and its shadow-casting
// direction, plus gradual night adaptation when the flashlight toggles.
T.TextureLoader.prototype.loadAsync=async()=>new T.Texture()
const renderer={shadowMap:{}}
const lighting=await createLighting(renderer,scene,camera,0,maze)
const sun=scene.children.find(o=>o.isDirectionalLight&&o.castShadow)
const dome=scene.children.find(o=>o.geometry?.type==='SphereGeometry')
const disc=new T.Vector3(.8272,Math.hypot(.8272,.562)*Math.tan(.836),-.562).normalize()
for(const dark of [0,.2,.55,.65,.8,1]){
  lighting.update(1/60,0,dark,false)
  const source=sun.position.clone().sub(sun.target.position).normalize()
  assert(source.dot(disc.clone().applyQuaternion(dome.quaternion))>.99999)
  assert(Math.exp(-((scene.fog.density*330)**2))>.08,'distant wall should retain some contrast')
}
const night=renderer.toneMappingExposure
lighting.update(1/60,0,1,true)
const first=renderer.toneMappingExposure
lighting.update(.5,.5,1,true)
assert(renderer.toneMappingExposure<first&&first<night)
lighting.dispose()
console.log('Sun alignment, long-corridor fog and nighttime exposure adaptation passed')
