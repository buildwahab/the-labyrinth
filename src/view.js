import {Vector3, MathUtils} from 'three'

const {damp, clamp, smoothstep, degToRad}=MathUtils
const {sin,cos,tan,min,max,hypot}=Math

/**
 * Player-relative camera. Track a scalar distance along the current orbit
 * rather than interpolating world positions across a corner or moving leaf.
 * All vectors are local scratch storage for this run.
 */
export function createView({camera,avatar,maze}) {
  const eye=new Vector3(), axis=new Vector3(), right=new Vector3(), candidate=new Vector3()
  const a=new Vector3(), b=new Vector3(), sample=new Vector3()
  const mount={origin:new Vector3(),direction:new Vector3(),reach:1}
  let mode=0, distance=0, boom=0, lateral=1, showing=false
  let previous=-1,wasGrounded=true,previousVy=0,kick=0,fall=0,stride=0
  function clear(from,to,radius) {
    // maze.clear performs a horizontal sweep with a height-aware slab test.
    // Include both vertical ends of the near plane at low props and lintels.
    if(!maze.clear(from,to,radius))return false
    a.copy(from);b.copy(to)
    a.y-=radius;b.y-=radius
    if(!maze.clear(a,b,radius))return false
    a.y+=2*radius;b.y+=2*radius
    return maze.clear(a,b,radius)
  }
  function reachable(direction,length,radius){
    let maxLength=length
    if(direction.y<0)maxLength=min(length,max(0,(eye.y-radius-.042)/-direction.y))
    candidate.copy(eye).addScaledVector(direction,maxLength)
    if(clear(eye,candidate,radius))return maxLength
    let lo=0,hi=maxLength
    for(let i=0;i<9;i++){
      const mid=(lo+hi)/2
      candidate.copy(eye).addScaledVector(direction,mid)
      if(clear(eye,candidate,radius))lo=mid
      else hi=mid
    }
    return max(0,lo-.023)
  }
  function torchMount(p) {
    // The beam starts in front of the player, not at the camera looking into
    // the character's back. Its axis converges on the camera sightline.
    const cp=cos(p.pitch),sp=sin(p.pitch)
    axis.set(-sin(p.yaw)*cp,sp,-cos(p.yaw)*cp)
    sample.copy(axis).multiplyScalar(.675).addScaledVector(right,.188)
    sample.y-=.133
    const full=sample.length()
    sample.normalize()
    const reach=reachable(sample,full,.104)
    mount.origin.copy(eye).addScaledVector(sample,reach)
    mount.reach=reach/full
    camera.getWorldDirection(mount.direction)
    mount.direction.multiplyScalar(12).add(camera.position).sub(mount.origin).normalize()
    camera.userData.torchMount=mount
  }
  return function update(dt,s,stepLen=0,head=0,impact=0,fly=null) {
    const p=s.p, t=s.elapsed
    const target=clamp(s.cameraDistance??3.7,2,6)
    const third=s.third&&!p.underground
    if(previous<0||t<previous){
      previousVy=kick=fall=stride=mode=boom=0
      wasGrounded=true;showing=false;lateral=1;distance=target
    }
    previous=t
    camera.userData.torchMount=null
    // Ease into the new perspective over 0.36 s. Restart and refuge
    // changes cut immediately to eye level, even in an interrupted transition.
    mode=p.underground?0:clamp(mode+(third?1:-1)*dt/.36,0,1)
    const blend=smoothstep(mode,0,1)
    distance=damp(distance,target,9,dt)
    const grounded=p.grounded!==false
    if(grounded&&!wasGrounded&&!p.climbing)kick=clamp(-previousVy*.011,0,.073)
    wasGrounded=grounded
    previousVy=p.vy||0
    kick=damp(kick,0,12,dt)
    fall=damp(fall,grounded?0:clamp(previousVy*.004,-.027,.021),10,dt)
    const sprint=p.sprinting&&!p.crouched
    stride=damp(stride,clamp(head/6.8,0,1)*(p.crouched?.58:1),17,dt)
    const walk=stepLen*1.86
    const tremor=clamp((s.shake||0)*(.012*sin(t*52)+.006*sin(t*32))+
      impact*(.039*sin(t*61)+.018*sin(t*37)),-.076,.076)
    const sway=(1-.84*blend)*stride
    const bob=sway*(.021*sin(2*walk)+.004*sin(4*walk-.6))
    const tilt=.0038*sin(walk)*sway
    right.set(cos(p.yaw),0,-sin(p.yaw))
    eye.set(p.x,p.y+p.eye+bob+tremor*.83-kick*.72+fall,p.z)
    eye.addScaledVector(right,.012*cos(walk)*sway)
    camera.fov=damp(camera.fov,(s.fov??68)+(sprint&&!s.free?3.5:0),8,dt)
    if(s.free&&fly){
      camera.position.copy(fly.pos)
      camera.rotation.set(fly.pitch,fly.yaw,s.roll||0,'YXZ')
      // Keep the survey camera from exposing the inside of the head.
      const dy=fly.pos.y-p.y
      showing=hypot(fly.pos.x-p.x,fly.pos.z-p.z)>.57||dy>p.eye+.41||dy<-.19
      s.viewDistance=fly.pos.distanceTo(eye)
    }else{
      camera.position.copy(eye)
      if(blend>0){
        const desired=distance*blend
        const f=tan(degToRad(camera.fov)*.5)
        const radius=clamp(camera.near*hypot(1,f,f*camera.aspect)+.056,.168,.293)
        // The orbit follows head pitch. An elevated, right-shoulder view
        // leaves the centre open, but centres itself alongside a right wall.
        const pitch=clamp(p.pitch,-1.39,1.28)
        const up=.071+.051*min(1,3/distance)
        const offset=.146*clamp(camera.aspect/1.54,.64,1)
        axis.set(sin(p.yaw)*cos(pitch),-sin(pitch)+up,cos(p.yaw)*cos(pitch)).normalize()
        sample.copy(axis).addScaledVector(right,offset).normalize()
        const shoulderReach=reachable(sample,desired,radius)
        const recenter=shoulderReach<desired-.05 && reachable(axis,desired,radius)>shoulderReach+.13
        lateral=damp(lateral,recenter?0:1,recenter?22:6,dt)
        axis.addScaledVector(right,offset*lateral).normalize()
        let limit=lateral>.999?shoulderReach:reachable(axis,desired,radius)
        // Retract before a creature runs through the follow camera.
        for(const hunter of s.enemies||[]){
          sample.set(hunter.x,hunter.y+1.28,hunter.z).sub(eye)
          const along=sample.dot(axis)
          if(along<=0)continue
          const gap=2.35**2-(sample.lengthSq()-along**2)
          if(gap>0)limit=min(limit,max(0,along-Math.sqrt(gap)))
        }
        // Compress immediately on contact. Smooth only the return to the
        // unobstructed orbit to avoid pumping as we pass pillars and gates.
        boom=min(limit,boom<desired&&limit>=desired-.001&&mode<1?desired:damp(boom,limit,11,dt))
        if(boom<.006)boom=0
        camera.position.addScaledVector(axis,boom)
      }else boom=0
      s.viewDistance=boom
      showing=boom>(showing?.72:.88)
      const framing=smoothstep(boom,.18,1.81)
      camera.rotation.set(p.pitch-.119*framing*cos(p.pitch)+.32*tremor-.137*kick,p.yaw,tilt+tremor*.18,'YXZ')
      if(showing)torchMount(p)
    }
    s.viewThird=showing&&!s.free
    avatar.root.visible=showing
    if(showing)avatar.update(dt,p,s)
    camera.updateProjectionMatrix()
  }
}
