// Game-time scheduler. A fixed seed keeps a recorded run and a restart in sync.
export function soundscape(play, telemetry) {
  let seed, actors, run, previous, breath, pulse, birds, rumble, nextGap, hush, exertion;
  let countdown, lastPhase, suspended;
  const random = () => ((seed = Math.imul(1664525,seed)+1013904223 >>> 0)/4294967296);
  const sources=[];
  const order=(a,b)=>a.range-b.range;
  function reset(s) {
    seed=4774928;
    actors=new WeakMap();
    run=s?.p;
    previous=0;
    breath=1.6;
    pulse=0;
    birds=2;
    rumble=6;
    nextGap=13;
    hush=exertion=0;
    lastPhase=undefined;
    suspended=false;
    countdown=Infinity;
  }
  reset();

  function update(dt,pos,enemy,dark,s,stop){
    if(s?.p && (run!==s.p || s.elapsed<previous)) {
      if(run) stop();
      reset(s);
    }
    previous=s?.elapsed??0;
    const cycle=s?.cycle, p=s?.p, night=cycle?.night??dark>.8;
    const under=!!p?.underground;
    if(cycle?.phase==='sunset'){
      if(lastPhase!=='sunset')countdown=Infinity;
      // Two long sweeps, then the last three short calls before the locks seal.
      const sec=Math.ceil(cycle.remaining);
      if(sec<countdown && (sec===30||sec===10||sec===3||sec===2||sec===1))
        play(sec>3?'klaxon':'finalCall');
      countdown=sec;
    }
    lastPhase=cycle?.phase;

    // Select by real 3D distance. Each moving creature has its own stride
    // accumulator, throat and bearing rattles regardless of proximity order.
    sources.length=0;
    for(const e of s?.enemies??(enemy?[enemy]:[])){
      if(!e || e.active===false || e.dormant || under || e.y< -3.5)continue;
      const range=Math.hypot(pos.x-e.x,pos.z-e.z,pos.y-(e.y??0));
      if(!(range<95))continue;
      let a=actors.get(e);
      if(!a){
        a={stride:random()*.72,range,call:.5+random()*2.5,pitch:.83+.31*random(),
          side:random()>.5?1:-1,scrape:1+random()*3};
        actors.set(e,a);
      }
      a.range=range;
      a.e=e;
      sources.push(a);
    }
    sources.sort(order);
    const near=sources[0]?.range??Infinity;
    let danger=0;
    telemetry.creatures=Math.min(3,sources.length);
    for(let i=0;i<telemetry.creatures;i++){
      const a=sources[i],e=a.e;
      const pursuit=e.state==='chase'||e.state==='attack';
      const urgency=Math.max(0,1-a.range/32);
      danger=Math.max(danger,urgency*(pursuit?1.25:.79));
      // Give the attack tell priority over idle calls. The three nearest
      // positional sources stay bounded even with eight creatures in earshot.
      const bite=e.windup>0;
      if(bite&&!a.primed){
        play('snarl',e,a.pitch*(cycle?.night?1.24:1.12));
        a.call=3.2;
      }
      if(e.snap>0&&!a.snap)play('talon',e,a.pitch*.72);
      a.snap=e.snap>0;
      a.primed=bite;
      if(e.state==='repelled'&&a.previous!=='repelled'){
        play('servo',e,a.pitch*.76);
        a.scrape=2;
      }
      a.previous=e.state;
      const speed=Math.min(14,e.speed||0);
      if(speed>.21 && (a.stride-=speed*dt)<=0){
        const yaw=e.yaw||0;
        const foot={x:e.x+Math.cos(yaw)*a.side,z:e.z-Math.sin(yaw)*a.side,y:e.y??0};
        play(a.range>29?'distantStep':'talon',foot,a.pitch);
        a.side*=-1;
        a.stride=(a.range>29?2.4:1.13)+random()*.24;
      }
      if(speed>.15 && (a.scrape-=dt)<=0){
        play('servo',e,a.pitch);
        a.scrape=1.25+random()*3.9;
      }
      if((a.call-=dt)<=0){
        play(a.range>32?'farCry':pursuit?'snarl':'growl',e,a.pitch);
        a.call=(pursuit?2.9:5.2)+random()*4;
      }
    }
    danger=Math.min(1,danger);
    // Pull the ambience down as prey and hunter meet. Player footsteps,
    // positional threats and warning devices remain audible through the cut.
    if((nextGap-=dt)<=0 || (near<8 && !suspended)){
      hush=near<8?2.3:1.1+random()*2.8;
      nextGap=(night?13:26)+random()*17;
    }
    suspended=near<8;
    hush=Math.max(0,hush-dt);
    const quiet=hush>0 || s?.ended;
    if(!quiet && !under && !night && dark<.43 && (birds-=dt)<=0){
      play('bird',{x:pos.x+random()*16-8,y:7,z:pos.z+random()*16-8});
      birds=6+random()*13;
    }
    if(!quiet && !under && (rumble-=dt)<=0){
      const a=6.283*random();
      play('distantLock',{x:pos.x+Math.cos(a)*36,y:6,z:pos.z+Math.sin(a)*36});
      rumble=(night?8:14)+random()*17;
    }
    const hurt=Math.max(0,1-(s?.health??100)/100);
    const strain=Math.min(1,Math.max(hurt,danger,(p?.sprinting?.55:0)+.78*(1-(p?.stamina??1))));
    exertion+=(strain-exertion)*(1-Math.exp(-dt*(strain>exertion?3:.42)));
    if(!s?.ended){
      if((exertion>.17||danger>.28||hurt>.22) && (pulse-=dt)<=0){
        play('heart',null,.42+.58*exertion);
        pulse=.96-.56*exertion;
      }
      if(p && (breath-=dt)<=0){
        if(exertion>.24||under||night)play('breath',null,Math.max(under?.35:.16,exertion));
        breath=3.65-2.5*exertion+random()*.21;
      }
    }
    telemetry.strain=exertion;
    telemetry.hush=!!quiet;
    return {danger,quiet,under,night};
  }
  return {update,reset};
}
