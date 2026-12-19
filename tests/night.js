// Replay starts late in sunset, 14 seconds before the normal lockdown.
const start=1006
const mix=(t,a,b)=>{const x=Math.max(0,Math.min(1,(t-a)/(b-a)));return x*x*(3-2*x)}
export function controller(s){
  const t=s.elapsed-start,p=s.p
  const once=(key,at,id=key)=>{
    if(t>=at&&!s[id]){s[id]=true;s.action(key)}
  }
  once('KeyF',1.25)
  once('KeyE',3.15)
  once('KeyV',4.2)
  once('KeyV',9.15,'first')
  once('KeyM',9.9)
  once('KeyM',12.25,'close')
  once('KeyQ',20.3)
  once('KeyG',30.65)
  p.yaw=.51*(1-mix(t,0,1.65)) + Math.PI*(mix(t,21.8,23.1)-mix(t,25.4,26.68))
  p.pitch=.115-.38*mix(t,1.2,2.99)+.48*mix(t,3.4,6.5)-.277*mix(t,6.7,9.2)+.053*mix(t,16,19)
  const z=t<10 && p.z> -45.35 ? 1:t>21.35&&t<26.8?-1:0
  return {forward:z*Math.cos(p.yaw),right:z*Math.sin(p.yaw),sprint:t>4.1}
}
