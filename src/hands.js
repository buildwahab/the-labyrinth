import * as T from 'three'
import { createImplements } from './implements.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
const {damp,clamp,lerp,smoothstep}=T.MathUtils
const {sin,cos,PI}=Math
const V=T.Vector3, Q=T.Quaternion
const identity=new Q()
const forward=new V(0,0,-1)
// MCP, PIP, DIP rotations fit to a 40 mm diameter lamp grip.
const cylinderGrip=[[.808,1.087,.524],[.981,1.214,.614],[.841,1.149,.54],[.569,.754,.448]]
const names=['Index','Middle','Ring','Little','Thumb']
const envelope=(t,a,b,c)=>smoothstep(t,0,a)*(1-smoothstep(t,b,c))
function texture(cloth) {
  const n=128,data=new Uint8Array(n*n*4)
  let seed=42
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  for(let i=0;i<n*n;i++){
    const x=i%n,y=Math.floor(i/n)
    const fibre=(sin(x*PI/2)+cos(y*PI/2))*sin((x+y)*PI/8)
    const h=cloth?177+31*fibre+28*rand():207+34*rand()-(rand()<.084?97:0)
    const dirt=rand()<.012?54:0
    data.set([h-dirt,h-dirt,h-dirt,255],4*i)
  }
  const tex=new T.DataTexture(data,n,n)
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.repeat.setScalar(cloth?16:24)
  tex.magFilter=T.LinearFilter
  tex.minFilter=T.LinearMipmapLinearFilter
  tex.generateMipmaps=true
  tex.needsUpdate=true
  return tex
}
export async function createHands() {
  const {scene:root}=await new GLTFLoader().loadAsync(new URL('../assets/hands.glb',import.meta.url).href)
  const node=n=>root.getObjectByName(n)
  const lamp=node('AngleLamp'),stone=node('Pebble')
  const weave=texture(true),skin=texture(false)
  // A baked light coordinate in bind space approximates short-range light
  // from the flare. The facing and range follow the deformed sleeve.
  const spill=new T.DataTexture(new Uint8Array([0,0,0,255,255,255,255,255]),2,1)
  spill.channel=1
  spill.minFilter=spill.magFilter=T.LinearFilter
  spill.needsUpdate=true
  const finishes=new Map()
  root.traverse(o=>{
    if(!o.isMesh)return
    o.frustumCulled=false
    o.receiveShadow=true
    o.castShadow=false
    const m=o.material
    if(o.isSkinnedMesh&&m.name!=='FieldMetal'){
      const {position,normal,color}=o.geometry.attributes
      const uv=new T.BufferAttribute(new Float32Array(2*position.count),2)
      const dir=new V(),n=new V(),light=new V(-.026,-.185,-.645)
      for(let i=0;i<position.count;i++){
        dir.fromBufferAttribute(position,i).sub(light)
        n.fromBufferAttribute(normal,i)
        const factor=.19+.81*Math.max(0,-dir.dot(n)/dir.length())
        const decay=.048/(.023+dir.lengthSq())
        const strength=clamp((color.getX(i)+.17)*decay*factor*1.48,0,1)
        uv.setXY(i,.25+.5*strength,.5)
      }
      o.geometry.setAttribute('uv1',uv)
      m.emissiveMap=spill
    }
    finishes.set(m.name,m)
    if(m.name==='Diode')return
    m.map=m.bumpMap=m.name==='Twill'?weave:skin
    m.bumpScale=m.name==='Dermis'?.000078:.00034
    m.color.setScalar(m.name==='Dermis'?1.15:1.37)
  })
  const arms=[-1,1].map(side=>{
    const k=side===1?'R':'L'
    const shoulder=node('Shoulder'+k), elbow=node('Elbow'+k), wrist=node('Wrist'+k)
    shoulder.position.set(side*.192,-.169,.111)
    const fingers=names.map((name,i)=>Array.from({length:i===4?2:3},(_,j)=>node(name+j+k)))
    return {side,shoulder,elbow,wrist,fingers,goal:new V(),orient:new T.Euler(0,0,0,'YXZ'),
      upper:elbow.position.length(),lower:wrist.position.length()}
  })
  arms[1].wrist.add(lamp);lamp.position.set(-.004,-.032,-.081)
  arms[0].wrist.add(stone);stone.position.set(-.001,-.041,-.076)
  const tools=createImplements(arms[0].wrist)
  let item='spear'
  lamp.visible=stone.visible=root.visible=false
  const axis=new V(),bend=new V(),tmp=new V(),q0=new Q(),q1=new Q(),q2=new Q(),twist=new Q()
  function solve(a) {
    const {side,goal,shoulder,elbow,wrist,upper,lower,orient}=a
    axis.copy(goal).sub(shoulder.position)
    const reach=clamp(axis.length(),Math.abs(upper-lower)+.001,upper+lower-.002)
    axis.normalize()
    const d=(upper*upper-lower*lower+reach*reach)/(2*reach)
    bend.set(.83*side,-1,.22)
    bend.addScaledVector(axis,-bend.dot(axis)).setLength(Math.sqrt(Math.max(0,upper*upper-d*d)))
    bend.addScaledVector(axis,d)
    q0.setFromUnitVectors(forward,tmp.copy(bend).normalize())
    q1.setFromUnitVectors(forward,tmp.copy(axis).multiplyScalar(reach).sub(bend).normalize())
    q2.setFromEuler(orient)
    // Transport roll down the forearm rather than twisting the wrist seam.
    twist.copy(q1).invert().multiply(q2)
    twist.set(0,0,twist.z,twist.w).normalize()
    if(twist.w<0) twist.set(0,0,-twist.z,-twist.w)
    q1.multiply(twist)
    q0.multiply(twist.slerp(identity,.58))
    shoulder.quaternion.copy(q0)
    elbow.quaternion.copy(q0).invert().multiply(q1)
    wrist.quaternion.copy(q1).invert().multiply(q2)
  }
  let phase=0,motion=0,run=0,lampWeight=0,climb=0,climbTime=0,air=0,land=0
  let brace=0,lastNear=0,clearance=1,check=-1,lastTime=-1,yaw=0,pitch=0,yawLag=0,pitchLag=0
  const events={KeyE:-10,KeyX:-10,KeyQ:-10,KeyF:-10,KeyB:-10,KeyL:-10}
  let owner=null
  function reset(s) {
    owner=s
    for(const key in events)events[key]=-10
    phase=motion=run=lampWeight=climb=climbTime=air=land=brace=lastNear=yawLag=pitchLag=0
    check=-1;clearance=1;lastTime=-1
  }
  function action(key,s){
    if(s!==owner||s.elapsed<lastTime)reset(s)
    if(key==='KeyB')item=s.tool==='pipe'?'pipe':'spear'
    if(['KeyB','KeyL','KeyQ'].includes(key)){
      for(const k of ['KeyQ','KeyB','KeyL'])events[k]=-10
    }
    if(key in events)events[key]=s.elapsed
  }
  const sample=new V(),probe=new V()
  const direction=new V()
  let previousYaw=0,resting=false
  function lower() {
    root.visible=false
    check=-1
    if(resting)return
    resting=true
    for(const a of arms){
      a.goal.set(a.side*.251,-.451,-.163)
      a.orient.set(-.832,a.side*.23,-a.side*.43,'YXZ')
      solve(a)
    }
  }
  function update(dt,s,maze,camera){
    const p=s.p,t=s.elapsed
    if(s!==owner||t<lastTime)reset(s)
    if(lastTime<0){yaw=previousYaw=p.yaw;pitch=p.pitch}
    lastTime=t
    const velocity=p.speed||0, grounded=p.grounded&&!p.climbing
    motion=damp(motion,grounded?Math.min(velocity/3.2,1):0,9,dt)
    run=damp(run,p.sprinting&&grounded&&velocity>2.1?1:0,11,dt)
    phase+=dt*(2.16+velocity*1.38)*motion
    lampWeight=damp(lampWeight,s.torch&&!p.climbing?1:0,14,dt)
    if(p.climbing)climbTime+=dt
    else climbTime=0
    climb=damp(climb,p.climbing?1:0,14,dt)
    if(grounded&&air>.47)land=.046
    air=damp(air,grounded||p.climbing?0:1,12,dt)
    land=damp(land,0,13,dt)
    // Normalize rotational lag to 60 Hz so slower frames do not amplify the swing.
    const rate=1/Math.max(.25,60*dt)
    // Crossing the wrap at ±π must not flick a held tool across the frame.
    const turn=yaw-p.yaw
    yawLag=damp(yawLag,clamp(Math.atan2(sin(turn),cos(turn))*rate,-.14,.14),13,dt)
    pitchLag=damp(pitchLag,clamp((pitch-p.pitch)*rate,-.12,.12),13,dt)
    yaw=p.yaw;pitch=p.pitch
    // Hide the camera rig throughout the perspective transition, as well
    // as when the third-person boom retracts because of an obstacle.
    if(s.film||s.free||s.third||s.viewThird||s.ended||(s.viewDistance||0)>.015){
      root.visible=false
      check=-1
      return
    }
    const release=t-events.KeyQ
    const jab=t-events.KeyB,burn=t-events.KeyL
    const braceTool=envelope(jab,.149,.389,.749)
    const strike=smoothstep(jab,.15,.299)*(1-smoothstep(jab,.318,.553))
    const shaft=item==='spear'
    // Keep maximum extension at the 300 ms collision check. The shorter
    // pipe follows through laterally while the spear retracts on its axis.
    const windup=envelope(jab,.117,.143,.267)
    const recoil=envelope(jab,.389,.404,.588)*smoothstep(jab,.301,.389)
    const releaseRoll=shaft?.07:.34
    const flare=envelope(burn,.139,.324,.684)
    const launch=smoothstep(burn,.15,.305)
    const hold=1-smoothstep(burn,.248,.326)
    const lit=burn>=0&&burn<.30
    const wield=jab>=0&&jab<.716
    tools.show(wield?item:null,lit,burn)
    // Subtle reflected light from the lamp bezel or flare on the arms.
    // Avoid adding a point light and invalidating every scene shader.
    const bounce=(lit?1:0)*(1+.075*sin(165*t))
    const glow=lampWeight
    finishes.get('Dermis')?.emissive.setRGB(.021*glow+.46*bounce,.011*glow+.077*bounce,.006*glow+.009*bounce)
    finishes.get('FieldMetal')?.emissive.setRGB(.0045*glow,.004*glow,.0035*glow)
    finishes.get('Twill')?.emissive.setRGB(.21*bounce,.046*bounce,.006*bounce)
    const use=p.climbing||p.underground?0:envelope(t-events.KeyE,.216,.333,.63)
    const mark=envelope(t-events.KeyX,.15,.349,.532)
    const toss=envelope(release,.144,.31,.625)
    const cast=smoothstep(release,.144,.291)
    const grip=1-smoothstep(release,.231,.287)
    const press=envelope(t-events.KeyF,.084,.122,.27)
    const squeeze=clamp(s.pressure||0,0,1)
    // Bracing is intentional contact under pressure, not an idle pose
    // whenever the player happens to look at a nearby wall.
    const busy=Math.max(run,air,climb,lampWeight,toss,mark,use,squeeze,brace,braceTool,flare)
    stone.visible=release>=0&&release<.28
    lamp.visible=lampWeight>.16
    if(busy<.017)return lower()
    if(t>=check||Math.abs(previousYaw-p.yaw)>.21){
      previousYaw=p.yaw
      check=t+.05
      lastNear=0
      direction.set(0,-.14,-1).applyQuaternion(camera.quaternion)
      for(const r of [.36,.49,.65]){
        sample.copy(camera.position).addScaledVector(direction,r)
        if(!maze.clear(camera.position,sample,.106)){lastNear=r;break}
      }
    }
    brace=damp(brace,(lastNear&&squeeze>.16)&&!p.climbing&&!p.underground?1:0,16,dt)
    if(Math.max(run,air,climb,lampWeight,toss,mark,use,brace,braceTool,flare)<.017)return lower()
    root.visible=true
    resting=false
    const aspect=clamp(camera.aspect/1.52,.401,1.12)
    const frame=clamp(Math.tan(camera.fov*PI/360)/.675,.42,1.54)
    const sway=sin(phase)
    const pulse=sin(t*1.77)*.003+sin(phase*2)*motion*.006
    let size=1
    for(const a of arms){
      const {side:h,goal,orient,fingers}=a
      const right=h>0,light=right?lampWeight:0
      const throwPose=right?0:toss
      const defend=right?0:braceTool
      const castFlare=right?0:flare
      const touch=right?Math.max(use,mark)*(1-lampWeight):Math.max(use,mark)*lampWeight
      const push=brace*(1-Math.max(touch,throwPose,light))
      const stride=h*sway
      const drive=run*smoothstep(stride,-.44,1)
      const lift=climb*(.61+.39*sin(climbTime*7.21+h*1.57))
      // The rest target is below the lower frustum boundary for both arms.
      // Only the advancing arm crosses that boundary on a sprint.
      goal.set(h*.251,-.451,-.163)
      orient.set(-.832,h*.23,-h*.43,'YXZ')
      function pose(x,y,z,rx,ry,rz,w){
        goal.x=lerp(goal.x,h*x,w);goal.y=lerp(goal.y,y,w);goal.z=lerp(goal.z,z,w)
        orient.x=lerp(orient.x,rx,w);orient.y=lerp(orient.y,h*ry,w);orient.z=lerp(orient.z,-h*rz,w)
      }
      // Shoulder anchored swing. The elbows stay low, the wrists cross
      // slightly inward, and each hand leads its return stroke by a beat.
      pose(.272-.032*drive,-.324+.139*drive+pulse,-.298-.079*drive,
        -.165+.412*drive,.404+.116*drive,.67+.249*drive,run)
      const fall=clamp(-(p.vy||0)*.16,0,1)
      pose(.286,-.253+.081*fall,-.332,.152+.346*fall,.28,.229,air)
      // Shoulder follows the stride, the heavier lamp lags and steadies.
      const drift=motion*sin(phase-.46)
      pose(.244+.013*drift+.028*strike,-.18+pulse+.013*run*stride-.063*strike,
        -.365-.016*drift+.028*strike,.043-.109*press+.026*drift,.082+.016*drift,
        1.416+.038*drift-.024*press,light)
      pose(.221,-.123+.027*h,-.387,1.234,.065,.049,push)
      pose(.21,-.237+lift*.187,-.346-lift*.071,.751-lift*.687,.112,.123,climb)
      // Index fingertip converges on the reticle. The marking stroke is
      // angled across the lower frame and releases after half a second.
      pose(.077+mark*.036*cos(24*t),-.092-.092*mark+mark*.019*sin(36*t),-.443,
        .321-.34*mark,.348,.231+.34*mark,touch)
      pose(.255-.146*cast,-.151+.097*cast,-.231-.211*cast,
        .41-.245*cast,.556-.26*cast,1.041-.79*cast,throwPose)
      // Draw at the left hip, rise to a guard, drive forward and recoil.
      const driveX=shaft?.244-.091*strike:.255-.118*strike
      pose(driveX+.031*windup-.11*releaseRoll*recoil,-.162+.072*strike+.014*windup-.023*recoil,
        -.278-.171*strike+.038*windup+.03*recoil,
        .078-.168*strike+.057*windup-.085*recoil,
        (shaft?-.59-.362*strike:-.174-.267*strike)+releaseRoll*(windup-recoil),
        (shaft?.425-.195*strike:.573-.374*strike)-.13*windup+.154*recoil,defend)
      pose(.236-.122*launch,-.124+.068*launch,-.316-.133*launch,
        .199-.059*launch,.289-.34*launch,1.061-.601*launch,castFlare)
      const active=Math.max(run,air,light,climb,push,touch,throwPose,defend,castFlare)
      goal.x*=aspect*frame
      if(light)goal.x+=.036*Math.max(0,1-aspect)*light
      goal.y=goal.y*frame-land*.81+pitchLag*.155
      goal.x+=yawLag*.121
      orient.y+=yawLag;orient.x+=pitchLag
      // Sweep each hand independently to catch jambs and diagonal walls.
      // Uniform depth scaling preserves the projected grip and the wrist seam.
      if(active>.12){
        probe.copy(goal).applyQuaternion(camera.quaternion)
        const len=probe.length()+.145
        probe.setLength(len)
        let lo=0,hi=1
        for(let i=0;i<5;i++){
          const f=i===0?1:(lo+hi)*.5
          sample.copy(camera.position).addScaledVector(probe,f)
          if(!maze.clear(camera.position,sample,.078))hi=f
          else {lo=f;if(f===1)break}
        }
        size=Math.min(size,Math.max(.39,lo))
      }
      if(!right&&(wield||lit)){
        // Probe the tool's tip separately. The prop is longer than the arm.
        const length=lit?.199:shaft?.738:.445
        probe.set(length+.002,-.035,-.079).applyEuler(orient).add(goal).applyQuaternion(camera.quaternion)
        let lo=0,hi=1
        for(let i=0;i<6;i++){
          const f=i===0?1:(lo+hi)*.5
          sample.copy(camera.position).addScaledVector(probe,f)
          if(!maze.clear(camera.position,sample,.05))hi=f
          else {lo=f;if(f===1)break}
        }
        size=Math.min(size,Math.max(.24,lo))
      }
      solve(a)
      for(let i=0;i<4;i++){
        const bones=fingers[i]
        let curl=.242+i*.057+.027*sin(phase+i)+run*.681+.05*drive
        curl=lerp(curl,.149+i*.032,air)
        curl=lerp(curl,.046+i*.015,push)
        curl=lerp(curl,.17+(.532-.5*lift)+.037*i,climb)
        curl=lerp(curl,i===0?.027+.374*mark:.769,touch)
        curl=lerp(curl,1.036-.027*i,light)
        curl=lerp(curl,.073+.857*grip,throwPose)
        curl=lerp(curl,.084+.863*hold,castFlare)
        const grasp=Math.max(light*(1-throwPose),Math.min(1,defend*3),Math.min(1,castFlare*3)*hold)
        const spread=.031+.066*Math.max(push,climb,air)
        bones[0].rotation.set(-lerp(.816*curl,cylinderGrip[i][0],grasp),0,h*(i-1.33)*spread)
        bones[1].rotation.set(-lerp(1.467*curl,cylinderGrip[i][1],grasp),0,0)
        bones[2].rotation.set(-lerp(.926*curl,cylinderGrip[i][2],grasp),0,0)
      }
      const thumb=fingers[4], opposition=Math.max(light,throwPose*grip,.87*run*(1-climb),touch*.72,defend,castFlare*hold)
      thumb[0].rotation.set(-.212-.391*opposition,h*(-.013-.043*opposition),h*(.073+.293*opposition))
      thumb[1].rotation.set(-.139-.382*opposition,h*(-.087-.445*opposition),0)
    }
    clearance=Math.min(size,damp(clearance,size,10,dt))
    root.scale.setScalar(clearance)
  }
  return {root,action,update}
}
