export function startStats(){
  return {damage:0,kits:0,cells:0,stones:0,strikes:0,repels:0,flares:0,lured:0,encounters:0,chase:0,usedLight:0}
}
// One encounter starts on clear line of sight inside 25 metres. Re-entry
// by the same hunter counts again only after 3 continuous seconds apart.
export function observe(s,maze){
  const seen=new WeakMap()
  let next=0
  return dt=>{
    if(s.enemies.some(e=>e.state==='chase'))s.stats.chase+=dt
    if(s.elapsed<next||s.p.underground)return
    next=s.elapsed+.12
    const p=s.p,eye={x:p.x,y:p.y+p.eye,z:p.z}
    for(const e of s.enemies){
      const d=Math.hypot(e.x-p.x,e.z-p.z)
      if(d>25||Math.abs(e.y-p.y)>5||e.y<-.6||!maze.clear(eye,{x:e.x,z:e.z,y:e.y+1.2},.03))continue
      if(s.elapsed-(seen.get(e)??-10)>3)s.stats.encounters++
      seen.set(e,s.elapsed)
    }
  }
}
export function assess(s){
  const a=s.stats, nights=s.cycle.day-1
  if(s.mode==='exploration')return {points:s.survey.visited.size*10,rank:'—'}
  const cost=a.kits*38+a.cells*13+a.stones*4+a.strikes*7+a.flares*15+a.usedLight*.06
  const harm=a.damage*2.2
  const challenge={nightmare:110,quick:-45}[s.mode]||0
  // Early pace matters most. Taper after ten minutes so a player
  // surviving a lockdown can still earn a competitive grade.
  const speed=s.mode==='quick'?1.75:1
  const pace=(Math.min(s.elapsed,600)/3.2+Math.max(0,s.elapsed-600)/10)*speed
  const endurance=s.mode==='endless'
  const points=Math.max(0,Math.round(endurance?
    nights*310+s.elapsed*.19+s.active.size*95-.42*(cost+harm):
    (s.escaped?825:0)+s.active.size*100+challenge-pace-cost-harm+Math.min(2,nights)*65))
  const rank=points>=920?'S':points>=730?'A':points>=525?'B':points>=240?'C':'D'
  return {rank,points}
}
