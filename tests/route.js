// Continuous input replay of DELTA exploration. No actor or wall overrides.
function blend(a,b,t,start,end){
  const f=Math.max(0,Math.min(1,(t-start)/(end-start)))
  return a+(b-a)*f*f*(3-2*f)
}
export function controller(s){
  const {p,elapsed:t}=s
  const yaw=t<11.65?blend(.34,0,t,0,2.4)
    :t<17?blend(0,1.52,t,11.65,13.8)
    :t<26?blend(1.52,0,t,17,18.65)
    :blend(0,-.89,t,26,28.9)
  p.pitch=t<6?.085+.125*Math.sin(t*.62)+.161*Math.exp(-(((t-3.15)/.72)**2)):
    t<10?.034+.065*Math.sin(t*1.54):.063*Math.cos(t*1.55)+.045
  p.yaw=yaw
  if(t>16.9&&s.stones===5)s.action('KeyQ')
  if(t>24.6&&!s.torch)s.action('KeyF')
  const north=t<11&&p.z>-82.4||t>=17.65&&p.z>-101.45
  return {forward:north?Math.cos(yaw):0,right:north?Math.sin(yaw):0,sprint:north}
}
