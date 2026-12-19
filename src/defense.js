import * as T from 'three'

// Strikes commit on input. Resolve against live positions when the wrist
// reaches full extension. No damage or permanent removal of hunters.
export function defense(world,s,tip,gesture){
  const {maze,audio,scene}=world,{p,pack,stats}=s
  const flare=new T.Vector3(),velocity=new T.Vector3(),to=new T.Vector3()
  const fx=scene&&world.rigs&&!s.peaceful?makeFlare(scene,world.mobile,world.props?.lightFlare):null
  let remaining=0,settled=false,pending='',windup=0,age=0
  function action(k){
    if(s.free||s.peaceful||p.climbing||p.underground||s.survey.visible||pending)return
    if(k==='KeyB'){
      if(s.guardCd>0)return tip('Recovering   ·   '+s.guardCd.toFixed(1)+' s',.6)
      if(!s.durability)return tip('Tool bent   ·   Break sight and run',2)
      stats.strikes++;s.durability--;s.guardCd=2.7
      s.flareCd=Math.max(s.flareCd,.84)
      audio.play('swing')
    }else if(k==='KeyL'){
      if(s.flareCd>0)return
      if(!s.flares)return tip('No flares left',1.5)
      stats.flares++;s.flares--;s.flareCd=10;s.guardCd=Math.max(s.guardCd,.85)
      audio.play('torch')
    }else return
    gesture(k);pending=k;windup=.30
  }
  function strike(){
    const iron=s.tool==='pipe'
    let target=null,nearest=iron?4.5:5.2
    for(const e of pack.enemies){
      const dx=e.x-p.x,dz=e.z-p.z,d=Math.hypot(dx,dz)
      if(d>nearest||Math.abs(p.y-e.y)>2.45||['emerge','retreat','submerge'].includes(e.state))continue
      if(-dx*Math.sin(p.yaw)-dz*Math.cos(p.yaw)<d*(iron?.49:.69))continue
      if(!maze.clear({x:p.x,z:p.z,y:p.y+1.22},{x:e.x,z:e.z,y:e.y+1.17},.05))continue
      nearest=d;target=e
    }
    if(target&&pack.repel(target,iron?7:5.8)){
      stats.repels++
      audio.play(iron?'clang':'parry',target)
      tip('Repelled   ·   Move now',1.45)
    }else tip('Missed   ·   Face the hunter within '+(iron?'4':'5')+' m',1.9)
  }
  function cast(){
    remaining=9;age=0;settled=false
    flare.set(p.x,p.y+1.42,p.z)
    velocity.set(-Math.sin(p.yaw)*14,4+Math.sin(p.pitch)*6,-Math.cos(p.yaw)*14)
    audio.play('flare',flare)
  }
  function tick(dt){
    s.guardCd=Math.max(0,s.guardCd-dt);s.flareCd=Math.max(0,s.flareCd-dt)
    if(pending&&(windup-=dt)<=1e-7){
      if(!p.underground)pending==='KeyB'?strike():cast()
      else if(pending==='KeyB'){s.durability++;stats.strikes--}
      else {s.flares++;stats.flares--}
      pending=''
    }
    if(remaining<=0)return
    age+=dt;remaining=Math.max(0,remaining-dt)
    if(!settled){
      to.copy(flare).addScaledVector(velocity,dt)
      velocity.y-=15*dt
      if(!maze.clear(flare,to,.08)){velocity.x=velocity.z=0;velocity.y=Math.min(velocity.y,0);flare.y+=velocity.y*dt}
      else flare.copy(to)
      if(flare.y<.16){
        settled=true;flare.y=.16
        stats.lured+=pack.flare(flare.clone(),remaining)||0
        audio.play('fizz',flare)
        tip('Flare burning   ·   Slip away quietly',2)
      }
    }
    fx?.update(flare,age,remaining)
  }
  return {action,tick,dispose:()=>fx?.dispose()}
}
function makeFlare(scene,mobile,lightFlare){
  const group=new T.Group(),core=new T.MeshBasicMaterial({color:0xfff4c1})
  const body=new T.Mesh(new T.CylinderGeometry(.038,.034,.28,8),core)
  const embers=new T.InstancedMesh(new T.OctahedronGeometry(.019),new T.MeshBasicMaterial({color:0xff7a28}),mobile?12:30)
  embers.frustumCulled=false
  embers.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const m=new T.Matrix4()
  group.name='Burning flare'
  group.visible=false
  group.add(body,embers);scene.add(group)
  return {
    update(v,t,left){
      group.visible=left>0
      lightFlare?.(v,Math.min(1,left)*(145+22*Math.sin(t*39)+13*Math.cos(t*22)))
      if(!group.visible)return
      group.position.copy(v);body.rotation.z=-Math.min(1.25,t*1.8)
      for(let i=0;i<embers.count;i++){
        const u=(t*1.76+i*.131)%1,f=i*3.82+t*.65
        m.makeScale(1-u,2*(1-u),1-u).setPosition(.13+Math.cos(f)*u*.45,u*(1.7-u),Math.sin(f)*u*.45)
        embers.setMatrixAt(i,m)
      }
      embers.instanceMatrix.needsUpdate=true
    },
    dispose(){
      lightFlare?.(null,0)
      group.removeFromParent();body.geometry.dispose();core.dispose()
      embers.geometry.dispose();embers.material.dispose();embers.dispose()
    }
  }
}
