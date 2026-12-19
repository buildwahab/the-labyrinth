import * as T from 'three'
import {createArray} from './array.js'

const {sin,cos,PI}=Math
const {lerp:mix,smoothstep:ease,clamp}=T.MathUtils
const length={intro:4.8,escape:12,death:2.2}
// All cues are tied to simulation ticks so they also land on the offline
// capture mix. No setTimeout callbacks can survive skipping or restarting.
const cues={
  intro:[[.09,'heart'],[.31,'breath'],[1.1,'heart'],[1.66,'bird'],[2.75,'climb'],[3.68,'breath']],
  escape:[[.2,'breath'],[1.3,'heart'],[3.01,'distantLock'],[3.38,'step'],[3.84,'step'],[4.32,'step'],[4.88,'step'],[5.64,'breath'],[6.6,'release'],[7.4,'distantLock'],[8.3,'servo'],[9.2,'terminal'],[10.36,'heart']],
  death:[[.16,'heart'],[.79,'land'],[1.12,'heart']]
}
export function createFilm(world,s,tip){
  const {camera,scene,avatar,hands,maze,audio}=world
  const reduced=!!world.cfg?.motion
  const p=s.p
  let kind,index=0,facility=null,initial
  const origin=new T.Vector3()
  const actor={grounded:true,stamina:.14,y:0}
  function install(){
    if(!scene||facility)return
    facility=createArray(world.nature)
    facility.update(0)
    scene.add(facility.root)
  }
  function approach(){
    if(!s.campaign||!camera)return
    const pos=camera.position
    const near=pos.z< -428&&Math.abs(pos.x)<111
    if(near)install()
    if(facility)facility.root.visible=near
  }
  function begin(k){
    kind=k
    index=0
    initial={x:p.x,y:p.y,z:p.z,yaw:p.yaw,pitch:p.pitch,eye:p.eye,fov:s.fov??68}
    if(k==='escape'){
      install()
      if(facility)facility.root.visible=true
    }
    if(k==='death'&&camera?.position)origin.copy(camera.position)
  }
  function tick(){
    const track=cues[kind]
    while(index<track.length&&s.filmTime>=track[index][0]){
      const [at,voice]=track[index++]
      const source=kind==='escape'&&at<3.2&&at>2.8?maze.exitGate:null
      audio?.play?.(voice,source,voice==='terminal'?.53:.8)
    }
    return s.filmTime>=length[kind]-1e-7
  }
  function awaken(t){
    const a=initial
    const eyes=ease(t,.32,2.6),rise=ease(t,2.48,4.42)
    const seat=ease(t,.61,2.63)
    const r=reduced?.074:1
    const height=.44+.5*seat+(a.eye-.94)*rise
    const roll=.24*(1-seat)-.041*sin(PI*rise)
    const pitch=1.2*(1-eyes)+.124*Math.sin(PI*eyes)-.184*Math.sin(PI*rise)
    camera.position.set(a.x-.19*r*(1-rise),mix(a.eye,height,r),a.z+.42*r*(1-seat))
    camera.rotation.set(a.pitch+pitch*r,a.yaw+r*(.23*(1-eyes)-.098*sin(PI*rise)),r*roll,'YXZ')
    camera.fov=a.fov-9*r*(1-ease(t,.1,4.19))
  }
  function fall(t){
    const a=initial
    const impact=ease(t,.18,.814),settle=ease(t,.81,1.13)
    const third=s.free||s.viewThird
    if(third&&reduced){camera.position.copy(origin);return}
    const n=reduced?.13:1
    const tremor=t<.796?0:sin((t-.796)*23)*Math.exp(-8*(t-.796))
    camera.position.set(a.x,a.y+a.eye*(1-n*impact)+n*(.173*impact+.083*tremor),a.z)
    const threat=s.enemy
    const bearing=threat?Math.atan2(a.x-threat.x,a.z-threat.z):a.yaw
    const turn=Math.atan2(sin(bearing-a.yaw),cos(bearing-a.yaw))
    camera.rotation.set(mix(a.pitch,.29,n*impact)-n*.084*settle,
      a.yaw+clamp(turn,-1.1,1.1)*n*ease(t,0,.87),n*(-1.28*impact+.13*settle+.174*tremor),'YXZ')
    camera.fov=a.fov+4*n*impact
  }
  function escape(t,dt){
    // Reverse angle on the actual sliding leaves. Cut on the brake impulse
    // to an over-the-shoulder shot following the survivor onto the viaduct.
    if(t<3.3){
      const glide=reduced?.56:ease(t,0,3.3)
      const j=t<2.96||reduced?0:.047*sin((t-2.96)*55)*Math.exp(-7*(t-2.96))
      camera.position.set(mix(-1.07,.13,glide),mix(1.52,.71,glide)+j,-504.6-glide*1.4)
      camera.lookAt(0,2.36+glide+j,-494)
      camera.fov=54-glide*6
    }else{
      const x=t-3.3
      const track=ease(x,.02,8.68)
      const dolly=reduced?.5:track
      const reveal=reduced?1:ease(x,.2,4.67)
      const walk=clamp(x/2.68,0,1)
      actor.x=-.48
      actor.z=-515.8-4.48*(2*walk-walk*walk)
      actor.speed=3.344*(1-walk)
      actor.yaw=.091*sin(1.67*x)-.154*reveal
      actor.pitch=-.055+.524*reveal
      if(avatar){
        avatar.root.visible=true
        avatar.update(dt,actor,{elapsed:s.elapsed+t,torch:false})
      }
      const z=actor.z+2.52+4.7*dolly
      camera.position.set(1.14+1.36*dolly,1.03+.29*reveal+.24*dolly,z)
      camera.lookAt(-.27,.94+9.21*reveal,-523-30*reveal)
      camera.fov=47+12*dolly
    }
    facility?.update(t)
  }
  function pose(dt){
    if(!camera)return
    if(hands)hands.root.visible=false
    if(avatar)avatar.root.visible=false
    camera.userData.torchMount=null
    const t=clamp(s.filmTime,0,length[kind])
    if(kind==='intro')awaken(t)
    if(kind==='death')fall(t)
    if(kind==='escape')escape(t,dt)
    camera.updateProjectionMatrix()
  }
  function dispose(){
    if(!facility)return
    facility.dispose()
    facility=null
  }
  function prepare(){
    if(!s.campaign||!scene)return
    install()
    facility.root.visible=false
  }
  return {begin,tick,pose,approach,prepare,dispose}
}
