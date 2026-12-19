import {launch} from './hardware.mjs'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const {browser,page}=await launch(1280,720)
try{
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.goto((process.env.GAME_URL||'http://127.0.0.1:3000/')+'?capture&api=gl&mode=story&q=2&fast')
 await page.waitForFunction(()=>window.lab||window.loadError,null,{timeout:120000})
 const result=await page.evaluate(async data=>{
   const s=lab.start(),w=lab.world
   const hits=[]
   let i=0
   for(const [events,input] of JSON.parse(data)){
     for(const k of events)typeof k==='string'?s.action(k):s.turn(...k)
     const hp=s.health
     s.tick(1/60,input)
     if(hp>s.health)hits.push([s.elapsed,hp,s.health])
     if(i++%90===0||hp>s.health)lab.paint(1/60)
     if(s.ended||s.film==='escape')break
   }
   const report={hits,elapsed:s.elapsed,completed:[...s.sectors.completed],signals:s.active.size,escaped:s.escaped,health:s.health,stats:s.stats}
   // Play the full scripted ending, with sampled frames and all of its cues.
   report.finale=s.film
   for(let f=0;f<730&&s.film==='escape'&&!s.ended;f++){
     s.tick(1/60,{})
     if(f%6===0)lab.paint(.1)
   }
   report.finaleSeconds=s.filmTime
   report.end=lab.phase
   const night=lab.start()
   night.skip()
   night.elapsed=1014
   night.p.z=-46
   night.action('KeyF')
   report.nightHits=[]
   for(let f=0;f<21*60;f++){
     const before=night.health
     night.tick(1/60,{})
     if(f%6===0||before>night.health)lab.paint(.1)
     if(before>night.health)report.nightHits.push([night.elapsed,before,night.health,night.enemies.find(e=>e.snap>0)?.slot])
   }
   report.cues=w.audio.telemetry.cues
   return report
 },readFileSync(process.env.TAPE||'tests/delta-inputs.json','utf8'))
 console.log(JSON.stringify(result))
 assert.equal(result.finale,'escape')
 assert(result.finaleSeconds>11.99)
 assert.equal(result.end,'end')
 assert(result.escaped&&result.completed.length===5&&result.signals===3&&result.hits.length>0)
 assert(result.nightHits.length>=2&&result.cues.snarl&&result.cues.injury)
 assert.deepEqual(errors,[])
}finally{await browser.close()}
