// Exercise natural playback and the direct route. No teleport or inventory grants.
import assert from 'node:assert/strict'
import {launch} from './hardware.mjs'
const {browser,page}=await launch(1280,720)
try {
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
  await page.addInitScript(()=>{
    const start=AudioBufferSourceNode.prototype.start
    window.voices=[]
    AudioBufferSourceNode.prototype.start=function(...args){
      if(this.buffer?.duration>9&&this.buffer.duration<10){
        const a=this.buffer.getChannelData(0)
        voices.push({duration:this.buffer.duration,rms:Math.sqrt(a.reduce((sum,v)=>sum+v*v,0)/a.length),state:this.context.state})
      }
      return start.apply(this,args)
    }
  })
  await page.goto((process.env.GAME_URL||'http://127.0.0.1:3000/')+'?capture&mode=story&q=2')
  await page.waitForFunction(()=>window.lab||window.loadError,null,{timeout:120000})
  assert.equal(await page.evaluate(()=>window.loadError),undefined)
  await page.waitForSelector('#load',{state:'hidden'})
  const shot=name=>process.env.OUTPUT?page.screenshot({path:process.env.OUTPUT+'/'+name+'.jpg',quality:90}):null
  await shot('menu')
  await page.click('#start')
  await page.evaluate(()=>lab.advance(3.9))
  assert.equal(await page.evaluate(()=>lab.run.film),'intro')
  await page.waitForTimeout(350)
  const lines=[]
  for(const [i,dt] of [1.1,3.2,1.6,2,1.9].entries()){
    await page.evaluate(t=>lab.advance(t),dt)
    assert(await page.isVisible('#subtitles'))
    lines.push(await page.textContent('#subtitles'))
    if(!i)await shot('briefing')
  }
  assert.deepEqual(lines,['Surveyor Eight. You’re trapped inside the walls.','Enter the maze.','Restore three signals.','Find the exit.','Survive.'])
  const voices=await page.evaluate(()=>window.voices)
  assert(voices.length===1&&voices[0].rms>.03&&voices[0].state==='running')
  await page.evaluate(()=>lab.advance(1.1))
  assert(!(await page.isVisible('#subtitles')))
  await page.keyboard.press('q')
  await shot('inventory')
  await page.keyboard.press('Escape')
  await page.keyboard.down('w')
  const route=await page.evaluate(()=>{
    let pickup=false
    const s=lab.run
    for(let i=0;i<145&&s.p.z> -55;i++){
      lab.advance(.1)
      pickup||=s.mission.stock&&s.cells>0
    }
    return {z:s.p.z,radio:s.mission.radio,pickup,objective:s.mission.objective,direction:document.getElementById('bearing').textContent}
  })
  await page.keyboard.up('w')
  await shot('entry')
  console.log({voices,lines,route})
  assert(!route.radio&&route.pickup&&route.z< -51)
  assert.match(route.objective,/rotor|stripe/i)
  assert(route.direction)
  assert.deepEqual(errors,[])
} finally {await browser.close()}
