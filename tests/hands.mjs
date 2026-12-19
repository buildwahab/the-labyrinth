/** Validate the shipping GLB, skeleton and pose solver. Run node tests/hands.mjs. */
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import * as T from 'three'
import { createHands } from '../src/hands.js'

// The GLB loader normally gets its bytes over HTTP.
const binary=await readFile(new URL('../assets/hands.glb',import.meta.url))
const originalFetch=globalThis.fetch
globalThis.fetch=async()=>new Response(binary)
globalThis.ProgressEvent??=class {}
const hands=await createHands()
globalThis.fetch=originalFetch
const {root}=hands
const node=name=>root.getObjectByName(name)
let parts=0,triangles=0
root.traverse(o=>{
  if(o.isMesh)triangles+=o.geometry.index.count/3
  const tex=o.material?.map
  if(tex?.isDataTexture)assert.equal(tex.image.data.length,4*tex.image.width*tex.image.height,"RGBA texture size")
  if(!o.isSkinnedMesh)return
  parts++
  assert.equal(o.skeleton.bones.length,34)
  const w=o.geometry.getAttribute('skinWeight')
  for(let i=0;i<w.count;i++) {
    const sum=w.getX(i)+w.getY(i)+w.getZ(i)+w.getW(i)
    assert(Math.abs(sum-1)<.001,'Non-normalised weights on '+o.name)
  }
})
assert(parts>0 && triangles<65000)
for(const h of ['L','R']){
  assert.equal(node('Index2'+h).parent,node('Index1'+h))
  assert.equal(node('Thumb1'+h).parent,node('Thumb0'+h))
  assert.equal(node('Wrist'+h).parent,node('Elbow'+h))
}
const p={speed:0,grounded:true,yaw:0,pitch:0,climbing:false}
const s={p,elapsed:0,torch:false,third:false,free:false,ended:false}
const maze={clear:()=>true}
const camera=new T.PerspectiveCamera(68,16/9,.055,650)
camera.add(root)
function step(dt=.016) {
  s.elapsed+=dt
  hands.update(dt,s,maze,camera)
  camera.updateMatrixWorld(true)
  root.traverse(o=>assert(o.matrixWorld.elements.every(Number.isFinite),o.name))
}
step()
assert(!root.visible&&!node('AngleLamp').visible)
const wrist=new T.Vector3()
for (const side of ['L','R']) {
  node('Wrist'+side).getWorldPosition(wrist)
  assert(wrist.y<-.42)
}
p.speed=3.75
for(let i=0;i<90;i++){
  step()
  assert(!root.visible,'Walking must have an unobstructed view')
}
p.speed=7.15;p.sprinting=true
let highest=-1,lowest=1
for(let i=0;i<120;i++){
  step()
  assert(root.visible)
  node('WristL').getWorldPosition(wrist)
  highest=Math.max(highest,wrist.y)
  lowest=Math.min(lowest,wrist.y)
}
assert(highest-lowest>.1,'Sprint arm swing')
p.sprinting=false;p.speed=0
for(let i=0;i<45;i++)step()
assert(!root.visible)
p.climbing=true
for(let i=0;i<20;i++)step()
assert(root.visible)
p.climbing=false
for(let i=0;i<45;i++)step()
assert(!root.visible)
hands.action('KeyF',s);s.torch=true
for(let i=0;i<32;i++)step()
assert(node('AngleLamp').visible)
const grip=node('AngleLamp').getWorldPosition(new T.Vector3())
assert(grip.x>0 && grip.y<0 && grip.z<-.22)
assert(node('WristL').getWorldPosition(wrist).y<-.38,'Unused arm stays out of the shot')
hands.action('KeyQ',s)
step(.18)
assert(node('Pebble').visible)
step(.12)
assert(!node('Pebble').visible)
hands.action('KeyE',s)
step(.25)
assert(node('WristL').getWorldPosition(new T.Vector3()).z<-.41)
for(let i=0;i<480;i++){
  p.speed=i%90/12
  p.sprinting=p.speed>4.6
  p.grounded=i%40<34
  p.climbing=i%180>130
  p.yaw=2.2*Math.sin(i/8);p.pitch=Math.cos(i/26)
  camera.aspect=i%2?16/9:9/16
  camera.fov=p.sprinting?72:68
  step()
}
maze.clear=()=>false
step(.14)
assert(root.scale.x<.7)
s.free=true;step();assert(!root.visible)
s.third=true;s.free=false;step();assert(!root.visible)
p.sprinting=false;p.speed=0;p.grounded=true;p.climbing=false;s.third=false;s.elapsed=0;s.torch=false;step()
assert(!root.visible&&!node('AngleLamp').visible&&!node('Pebble').visible)

maze.clear=()=>true
const pipe=node('SalvagedPipe'),spear=node('FieldSpear'),flare=node('RescueFlare')
const hand=node('WristL')
for(const tool of [pipe,spear,flare]){
  assert.equal(tool.parent,hand)
  assert(!tool.visible)
}
camera.fov=68;camera.aspect=16/9
s.torch=true
step(.63)
for(const [kind,held,stowed] of [['spear',spear,pipe],['pipe',pipe,spear]]){
  s.tool=kind
  hands.action('KeyB',s)
  step(.146)
  assert(root.visible&&held.visible&&!stowed.visible)
  s.tool=kind==='spear'?'pipe':'spear'
  const ready=hand.getWorldPosition(wrist).clone()
  step(.154)
  assert(held.visible&&!stowed.visible,'Held object changed mid-shove')
  assert(node('AngleLamp').visible)
  assert(hand.getWorldPosition(wrist).z<ready.z-.1,'Must thrust at impact')
  step(.5)
  assert(!held.visible&&!stowed.visible)
}
hands.action('KeyL',s)
step(.155)
assert(root.visible&&flare.visible&&!pipe.visible&&!spear.visible)
const gripFlare=flare.getWorldPosition(wrist).clone()
step(.14)
assert(flare.visible&&flare.getWorldPosition(wrist).z<gripFlare.z-.06)
step(.013)
assert(!flare.visible,'Released flare still held')
step(.81)
hands.action('KeyQ',s)
step(.071)
hands.action('KeyL',s)
step(.13)
assert(!node('Pebble').visible&&flare.visible)
s.film='death';step();assert(!root.visible)
s.film=null;s.third=true;step();assert(!root.visible)
s.third=false;s.torch=false;s.elapsed=0;step()
assert(!root.visible&&!flare.visible)
// A two-milliradian turn that crosses ±π must give exactly the same
// wrist lag as the equivalent turn near zero.
function lampTurn(a,b){
  s.torch=true;s.elapsed=0;p.yaw=a;step(0);step(.5)
  p.yaw=b;step(1/60)
  return node('AngleLamp').getWorldPosition(new T.Vector3())
}
const wrapped=lampTurn(Math.PI-.001,-Math.PI+.001)
assert(wrapped.distanceTo(lampTurn(0,.002))<1e-6,'Yaw wrap caused a lamp jerk')
console.log('Hands passed.',triangles,'triangles,',parts,'skinned material groups and 34 bones.')
