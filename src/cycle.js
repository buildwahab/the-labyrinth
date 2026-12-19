// Phase lengths are simulation seconds. Survival is the legacy name for Normal.
const lengths={
  story:[900,120,300],
  daily:[900,120,300],
  quick:[600,60,120],
  endless:[240,60,240],
  easy:[1200,180,240],
  normal:[900,120,300],
  hard:[720,90,360],
  nightmare:[540,60,420]
}
const ease=t=>{
  const x=Math.max(0,Math.min(1,t))
  return x*x*(3-2*x)
}

export function cycleAt(elapsed,mode='normal'){
  const seconds=Number.isFinite(elapsed)?Math.max(0,elapsed):0
  if(mode==='exploration')return {
    day:1,phase:'day',remaining:Infinity,dark:0,night:false,canEscape:true,
    phaseElapsed:seconds,duration:Infinity,closing:false,elapsed:seconds
  }
  const [daylight,sunset,nighttime]=lengths[mode]||lengths.normal
  const period=daylight+sunset+nighttime
  const day=Math.floor(seconds/period)+1
  const local=seconds%period
  const night=local>=daylight+sunset
  const phase=night?'night':local>=daylight?'sunset':'day'
  const duration=night?nighttime:phase==='sunset'?sunset:daylight
  const phaseElapsed=local-(night?daylight+sunset:phase==='sunset'?daylight:0)
  const remaining=duration-phaseElapsed
  const closing=night||(phase==='sunset'&&remaining<=4)
  // Dawn straddles the clock boundary. Brightening starts in the last
  // twenty seconds of night and continues for the first 35 seconds of day.
  const dark=night ? .5+.5*ease(remaining/20)
    :phase==='sunset' ? .32+.68*ease(phaseElapsed/sunset)
    :day>1&&phaseElapsed<35 ? .5*(1-ease(phaseElapsed/35))
    :.32*ease((phaseElapsed/daylight-.52)/.48)
  return {day,phase,remaining,dark,night,canEscape:!night&&mode!=='endless',phaseElapsed,duration,closing,elapsed:seconds}
}

// Each leaf follows a recurring schedule. The phase shift differs per drive
// and per day. Dawn and sunset sweep three overlapping groups across the
// maze, then release each one back to its own clock.
export function driveClock(time,cycle,id,period,phase,duration){
  const day=cycle?.day??1
  const daylight=!cycle||cycle.phase==='day'
  const skew=7+id%5
  const clock=cycle?.elapsed??time
  const epoch=cycle?.phaseElapsed??0
  const wave=cycle&&(cycle.phase==='sunset'||(daylight&&day>1))
  const offset=t=>((t-phase)%period+period)%period
  const fraction=f=>Math.max(0,Math.min(1,Math.min(f,period/2+duration-f)/duration))
  // Complete whole extra revolutions by dawn, avoiding jumps at phase
  // boundaries. Shorter nights fit fewer sweeps. Give three real seconds
  // of warning even while the mechanism is running faster.
  const turns=cycle?.night?Math.floor(cycle.duration*.25/period):0
  const speed=turns?1+turns*period/cycle.duration:1
  const f=offset(clock+(day-1)*skew+epoch*(speed-1))
  let progress=daylight?fraction(f):1-fraction(f)
  const wait=f<period/2?period/2-f:period-f
  const lead=cycle?.phase==='sunset'&&cycle.remaining<3?
    Math.min(wait,cycle.remaining)+Math.max(0,wait-cycle.remaining)/1.25:wait/speed
  // At the exact phase boundary the leaf has not displaced yet. Keep the
  // interlock red during this single tick, until actual movement begins.
  let warning=f<1e-8||Math.abs(f-period/2)<1e-8?.001:lead<=3?lead:0
  if(wave&&epoch<18){
    // Evaluate the previous phase at the exact boundary. This works after
    // a frame skip, without having to replay all earlier days.
    const start=offset(clock-epoch+(day-(daylight?2:1))*skew)
    const from=daylight?1-fraction(start):fraction(start)
    const target=from<.5?1:0
    const delay=from===0||from===1?(id%3)*.8:0
    if(epoch<11){
      const stroke=Math.max(0,Math.min(1,(epoch-delay)/duration))
      progress=from+(target-from)*stroke
      warning=epoch<delay?delay-epoch:epoch>=8?11-epoch:0
    }else{
      progress=target+(progress-target)*ease((epoch-11)/7)
      warning=0
    }
  }else if(cycle&&cycle.phase!=='sunset'&&cycle.remaining<=3)warning=cycle.remaining
  return {progress,warning}
}
