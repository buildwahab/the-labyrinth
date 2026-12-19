// Offline edit. Track times are seconds, physics and poses always run at 60 Hz.
export function sequence(lab,tape,gameplay=false){
  const {world:w,camera:c}=lab,{audio,hands,avatar}=w,dt=1/60
  let s,index=0
  const reset=()=>{s=lab.start();index=0}
  const mix=(a,b,u)=>a+(b-a)*u
  function seek(n){
    const {play,drives}=audio
    if(n>index+1)audio.play=audio.drives=()=>{}
    while(index<n&&s.film!=='escape'){
      if(index===n-1){audio.play=play;audio.drives=drives}
      const [events,input]=tape[index++]
      for(const e of events)typeof e==='string'?s.action(e):s.turn(...e)
      s.tick(dt,input)
      if(s.film==='death')throw Error('Replay diverged at '+index)
    }
    audio.play=play;audio.drives=drives
  }
  function dolly(a,b,target,end,fov,last,u,dark,render){
    const t=u*.62+.38*u*u*(3-2*u)
    c.position.set(...a.map((x,i)=>mix(x,b[i],t)))
    c.lookAt(...target.map((x,i)=>mix(x,end[i],t)))
    c.fov=mix(fov,last,t);c.updateProjectionMatrix()
    c.userData.torchMount=null
    hands.root.visible=avatar.root.visible=false
    w.props.update(c)
    audio.update(dt,c,s.enemy,dark,s)
    if(render)lab.draw(dt,s.elapsed,dark,false)
  }
  reset()
  return (f,render=true)=>{
    const t=f/60
    if(gameplay)seek(f+1)
    else if(f<540){
      if(!f)s.skip()
      s.tick(dt,{})
      if(t<5)return dolly([356,776,699],[80,573,538],[0,0,0],[0,2,-46],63,59,t/5,.07,render)
      return dolly([-37,83,172],[16,57,80],[-10,14,0],[5,20,-49],60,54,(t-5)/4,.14,render)
    }else if(t<13){
      if(f===540)reset()
      seek(f-540+121)
      return dolly([-7,1.25,-28],[1.6,2.7,-39],[0,9,-49],[0,5,-62],61,59,(t-9)/4,.05,render)
    }else if(t<30){
      const [at,source]=t<17?[13,6]:t<21?[17,16.6]:t<24?[21,40.7]:t<27?[24,172.6]:[27,353.5]
      seek(Math.round((source-at)*60)+f+1)
    }else if(t<44){
      if(f===1800){
        reset();s.skip();s.elapsed=1016;s.p.z=-46
      }
      if(f===2040)s.action('KeyF')
      if(t>=34){
        const x=t-34
        s.p.yaw=.22*Math.exp(-.7*x)*Math.cos(x*1.6)
        s.p.pitch=-.055+.095*Math.exp(-.8*x)*Math.sin(x*1.8)
        s.fov=61-7*Math.sin(Math.min(1,x/6)*Math.PI/2)+13*Math.min(1,Math.max(0,x-6.6))
      }
      s.tick(dt,t>41.6?{forward:-.72}:{})
      if(t<34)return dolly([17,4,12],[-4,1.4,-15],[0,29,-49],[0,13,-49],56,62,(t-30)/4,.54+.35*(t-30)/4,render)

    }else if(t<50){
      if(f===2640)reset()
      s.third=t<47
      s.cameraDistance=4.4
      seek(tape.length-359+f-2640)
    }else{
      if(!s.escaped)throw Error('Airlock did not open at '+s.elapsed)
      s.tick(dt,{})
    }
    if(render)lab.paint(dt)
    else s.pose(dt)
    return [s.elapsed,s.health,s.film,s.active.size,s.p.z,s.enemy?.state,s.enemy?.windup]
  }
}
