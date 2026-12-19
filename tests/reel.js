// Browser replay. Input is a sequence of action keys, look deltas and movement
// at 60 Hz. The controller never writes inventory, world state or positions.
export function reviewer(lab,stream){
  const s=lab.start(),audio=lab.world.audio
  const play=audio.play,drives=audio.drives
  let index=0
  function advance(until,dt,render){
    const begin=until-Math.round(dt*60)
    if(index<begin){
      audio.play=audio.drives=()=>{}
    }
    while(index<until){
      if(index===begin){audio.play=play;audio.drives=drives}
      if(s.ended)throw Error('Unexpected end '+index)
      const [events,controls]=stream[index++]
      for(const e of events){
        if(typeof e==='string')s.action(e)
        else s.turn(...e)
      }
      s.tick(1/60,controls)
    }
    if(render)lab.paint(dt)
    else s.pose(dt)
    return [s.elapsed.toFixed(2),s.p.x.toFixed(1),s.p.z.toFixed(1),s.active.size,s.health,s.stats.repels,s.stats.lured,
      [...s.sectors.completed],s.enemy?.state,document.querySelector('#bearing').textContent]
  }
  return advance
}
