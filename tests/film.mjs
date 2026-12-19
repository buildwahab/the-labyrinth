import assert from 'node:assert/strict'
import {Scene,PerspectiveCamera,Group,Vector3,Raycaster} from 'three'
import {createFilm} from '../src/film.js'

const p={x:0,y:0,z:-15,eye:1.63,yaw:0,pitch:0}
const marker=new Vector3(1.1,1.25,-19.6),iris=new Vector3(0,22,-572.2),label=new Vector3(29,21.6,-576)
for(const motion of [false,true]){
  const s={campaign:true,p,filmTime:0,elapsed:0,fov:68}
  const camera=new PerspectiveCamera(68,16/9,.045,2200)
  const scene=new Scene(),hands={root:new Group()}
  const cues=[]
  const body=new Vector3()
  const avatar={root:new Group(),update(dt,actor){body.copy(actor);body.y+=1.68}}
  const film=createFilm({scene,camera,hands,avatar,maze:{},audio:{play:k=>cues.push(k)},cfg:{motion}},s)
  function frame(t){
    s.filmTime=t
    film.pose(1/60)
    camera.updateMatrixWorld()
    scene.updateMatrixWorld()
    assert(camera.position.toArray().every(Number.isFinite))
    assert(camera.quaternion.toArray().every(Number.isFinite))
    assert(!hands.root.visible)
  }
  function visible(point){
    const v=point.clone().project(camera)
    assert(Math.abs(v.x)<1&&Math.abs(v.y)<.89&&Math.abs(v.z)<1,v.toArray().join(','))
  }
  film.begin('intro')
  frame(0);assert(!film.tick())
  frame(3.6);visible(marker)
  frame(4.8);assert(film.tick())
  assert(Math.abs(camera.position.y-p.eye)<.001)
  assert(Math.abs(camera.rotation.z)<.00001)
  assert.equal(cues.filter(c=>c==='heart').length,2)
  film.approach()
  assert.equal(scene.children.length,0)
  camera.position.z=-465
  film.approach()
  assert.equal(scene.children.length,1)
  camera.position.z=-11;film.approach()
  assert(!scene.children[0].visible)
  Object.assign(p,{z:-501})
  film.begin('escape')
  for(let i=0;i<12*12;i++){
    const t=i/12
    frame(t)
    assert(!film.tick())
    assert.equal(avatar.root.visible,t>=3.3)
    if(t>=4.68){
      visible(body);visible(iris);visible(label)
      if(i%8===0){
        for(const point of [iris,label]){
          const ray=new Raycaster(camera.position,point.clone().sub(camera.position).normalize())
          const nearest=ray.intersectObject(scene)[0]
          assert(!nearest||nearest.distance>=point.distanceTo(camera.position)-1, JSON.stringify({t,point,motion,hit:nearest?.point}))
        }
      }
    }
  }
  frame(12);assert(film.tick())
  assert(cues.includes('terminal')&&cues.includes('release'))
  film.dispose()
  assert.equal(scene.children.length,0)
  film.begin('death')
  frame(.82);assert(!film.tick())
  assert(camera.position.y>0)
  frame(2.2);assert(film.tick())
  p.z=-15
}
console.log('Cinematics passed. Awaken, reverse angle, viaduct, iris sightlines, fall, reduced motion and disposal.')
