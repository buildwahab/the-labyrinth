import assert from 'node:assert/strict'
import {startStats,assess} from '../src/assessment.js'
import {defense} from '../src/defense.js'
import {cycleAt,driveClock} from '../src/cycle.js'
import {createMaze} from '../src/maze.js'
import {seedStock} from '../src/stock.js'

const report={mode:'story',stats:startStats(),cycle:{day:2},elapsed:1645,active:new Set([0,1,2]),escaped:true}
const base=assess(report)
for(const k of ['damage','kits','cells','stones','strikes','flares']){
  report.stats[k]++
  assert(assess(report).points<base.points)
  report.stats[k]--
}
assert(assess({...report,mode:'nightmare'}).points>base.points)
assert(assess({...report,elapsed:2000}).points<base.points)
assert(assess({...report,cycle:{day:1}}).points<base.points)
assert(assess({...report,escaped:false}).points<base.points)
for(const mode of ['story','nightmare','quick']){
 const m=createMaze('DELTA',mode),supply=seedStock(m)
 assert(supply.length<70)
 console.log(mode,'field cases',supply.length)
}
function combat({x=0,z=-4,blocked=false}={}){
 const p={x:0,z:0,y:0,yaw:0,pitch:0},stats=startStats()
 const enemy={x,z,y:0,state:'chase'}
 const pack={enemies:[enemy],repel(e,t){assert.equal(e,enemy);assert(t>5);return true},
   flare(end,duration){assert(end.z< -5&&duration>5);return 2}}
 const s={p,stats,pack,survey:{},durability:3,tool:'spear',guardCd:0,flareCd:0,flares:1}
 const tool=defense({maze:{clear:()=>!blocked},audio:{play(){}}},s,()=>{},()=>{})
 const tick=n=>{for(let i=0;i<n;i++)tool.tick(1/60)}
 tool.action('KeyB');tool.action('KeyB')
 assert.equal(s.durability,2)
 tick(17);assert.equal(stats.repels,0)
 tick(1);assert.equal(stats.repels,Number(!blocked&&z<0&&Math.abs(z)<5.2))
 tick(160)
 if(!blocked){
   tool.action('KeyL');tick(180);tool.action('KeyL')
   assert.equal(stats.lured,2);assert.equal(s.flares,0);assert.equal(stats.flares,1)
 }
 assert.equal(pack.enemies.length,1)
}
combat();combat({blocked:true});combat({z:-7});combat({z:3})
for(const period of [25,34,43]){
  const sample=t=>driveClock(t,cycleAt(t,'story'),1,period,0,4)
  let prev=sample(1019.99),starts=0
  for(let i=0;i<=30000;i++){
    const cur=sample(1020+i/100)
    assert(Math.abs(cur.progress-prev.progress)<.02)
    if([0,1].includes(prev.progress)&&cur.progress!==prev.progress){
      assert(sample(1020+i/100-2.95).warning>0,"missing warning "+period+" "+i)
      starts++
    }
    prev=cur
  }
  assert(starts>Math.ceil(300*2/period))
}
console.log('Defensive reach, wall occlusion, release timing, recovery, scarcity, grades and faster night strokes passed.')
