// Camera regression checks against the production slab and corner sweeps.
import {strict as assert} from 'node:assert'
import {Vector3,PerspectiveCamera,Group} from 'three'
import {createView} from '../src/view.js'
import {createMaze} from '../src/maze.js'

const maze=createMaze('camera','normal',true)
const camera=new PerspectiveCamera(68,16/9,.055,650)
const p={x:0,y:0,z:0,pitch:0,yaw:0,eye:1.63,grounded:true,vy:0}
const s={p,elapsed:0,fov:68,third:false,cameraDistance:3.75}
let updates=0
const avatar={root:new Group(),update(dt,player,state){
  assert.equal(player,p)
  assert.equal(state,s)
  updates++
}}
const update=createView({camera,avatar,maze})
const eye=new Vector3()
const step=(n=1,fly=null)=>{
  for(let i=0;i<n;i++){
    s.elapsed+=1/60
    update(1/60,s,0,0,0,fly)
    eye.set(p.x,p.y+p.eye,p.z)
    assert(camera.position.toArray().every(Number.isFinite))
    if(!s.free&&!p.underground){
      assert(maze.clear(eye,camera.position,.149),'Camera crossed a wall')
      assert(Math.abs(camera.position.distanceTo(eye)-s.viewDistance)<.00001)
      assert(camera.position.y>.15,'Camera clipped the ground')
      const mount=camera.userData.torchMount
      if(mount){
        assert(maze.clear(eye,mount.origin,.09))
        assert(Math.abs(mount.direction.length()-1)<.00001)
        assert(mount.reach>=0&&mount.reach<=1)
      }
    }
  }
}
step()
assert(!avatar.root.visible)
assert.equal(camera.position.distanceTo(eye),0)
s.third=true
step(7)
assert(s.viewDistance>0&&s.viewDistance<2)
step(50)
assert(Math.abs(s.viewDistance-3.75)<.001)
assert(avatar.root.visible&&s.viewThird&&updates)
assert(camera.userData.torchMount)
s.cameraDistance=9
step(90)
assert(Math.abs(s.viewDistance-6)<.001)
s.cameraDistance=1
step(90)
assert(Math.abs(s.viewDistance-2)<.001)
// A wall closes behind the character over one frame. Retraction must be
// immediate. The camera must recover smoothly when the panel moves back.
const block={x:0,z:.79,h:43,w:8,d:.53,angle:0}
maze.obstacles.push(block)
step()
assert(s.viewDistance<.52&&!avatar.root.visible)
block.z=8
step()
assert(s.viewDistance<1)
step(60)
assert(s.viewDistance>1.99)
s.cameraDistance=6
block.z=2.74
for(let j=0;j<420;j++){
  p.pitch=1.5*Math.sin(j*.042)
  p.yaw=2*Math.PI*Math.sin(j*.017)
  block.angle=1.14*Math.cos(j*.014)
  camera.aspect=j%2===0?16/9:9/16
  s.fov=j%2===0?96:52
  step()
}
p.yaw=p.pitch=0
block.z=8
step(90)
assert(s.viewDistance>5)
s.enemies=[{x:0,z:3,y:0}]
step()
assert(s.viewDistance<1,'third-person arm must retract before entering the chassis')
s.enemies=[]
step(90)
assert(s.viewDistance>5)
s.third=false;step(24)
assert(!avatar.root.visible&&s.viewDistance===0)
s.free=true;s.roll=.18
const fly={pos:new Vector3(-11,38,27),pitch:-.7,yaw:1.77}
step(2,fly)
assert(avatar.root.visible&&camera.position.equals(fly.pos))
assert.equal(camera.rotation.z,s.roll)
s.free=false;s.third=true;p.underground=true;p.y=-7
step()
assert.equal(s.viewDistance,0)
assert(!avatar.root.visible)
console.log('Camera passed. 420 live orbit sweeps, zoom bounds, moving blocker, refuge, free camera and lamp.')
