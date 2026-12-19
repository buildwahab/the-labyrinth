// Diagnostic pass kept out of scored runs. CDP collects actual V8 pauses.
// Each sampled tick uses the recorded input stream and real WebGL render path.
import {launch} from './hardware.mjs'
import {readFileSync} from 'node:fs'
const stream=JSON.parse(readFileSync(process.env.TAPE||'tests/delta-inputs.json'))
const {browser,page}=await launch(1920,1080)
try{
  await page.goto((process.env.GAME_URL||'http://127.0.0.1:3000/')+'?capture&api=gl&q=2&mode=story')
  await page.waitForFunction(()=>window.lab||window.loadError,null,{timeout:120000})
  const cdp=await page.context().newCDPSession(page)
  await page.evaluate(data=>{
    const s=lab.start()
    window.simulate=i=>{
      const [events,input]=data[i]
      for(const k of events)typeof k==='string'?s.action(k):s.turn(...k)
      s.tick(1/60,input)
    }
    for(let i=0;i<272;i++)simulate(i)
    lab.paint(1/60)
  },stream.slice(0,4200))
  const pauses=[]
  cdp.on('Tracing.dataCollected',({value})=>{
    for(const e of value)if(['MinorGC','MajorGC'].includes(e.name)&&e.ph==='X')pauses.push([e.name,e.dur/1000])
  })
  await cdp.send('Tracing.start',{categories:'devtools.timeline,v8',transferMode:'ReportEvents'})
  const profile=await page.evaluate(async()=>{
    const r=lab.renderer,gl=r.getContext()
    const timer=gl.getExtension('EXT_disjoint_timer_query_webgl2')
    const pending=[],gpu=[],shadows=[],calls=[],draws=[],cpu=[]
    const shadow=r.shadowMap.render
    r.shadowMap.render=function(...args){
      const start=performance.now(),n=r.info.render.calls
      const result=shadow.apply(this,args)
      calls.push(r.info.render.calls-n)
      shadows.push(performance.now()-start)
      return result
    }
    function read(){
      if(!timer)return
      const discard=gl.getParameter(timer.GPU_DISJOINT_EXT)
      while(pending.length&&(discard||gl.getQueryParameter(pending[0],gl.QUERY_RESULT_AVAILABLE))){
        const q=pending.shift()
        if(!discard)gpu.push(gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6)
        gl.deleteQuery(q)
      }
    }
    let prev=r.info.programs.length
    const links=[],slow=[]
    for(let i=272;i<4200;i++){
      simulate(i)
      if(i%4!==0)continue
      await new Promise(requestAnimationFrame)
      read()
      if(timer){
        const q=gl.createQuery()
        pending.push(q)
        gl.beginQuery(timer.TIME_ELAPSED_EXT,q)
      }
      const t=performance.now()
      lab.paint(4/60)
      const dt=performance.now()-t
      cpu.push(dt)
      if(dt>50)slow.push([i/60,dt])
      if(prev!==r.info.programs.length)links.push([i/60,prev=r.info.programs.length])
      if(timer)gl.endQuery(timer.TIME_ELAPSED_EXT)
      draws.push(r.info.render.calls)
    }
    gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4))
    read()
    function summary(a){
      if(!a.length)return null
      a.sort((x,y)=>x-y)
      return {n:a.length,mean:a.reduce((x,y)=>x+y)/a.length,p99:a[Math.floor(.99*a.length)],max:a.at(-1)}
    }
    return {paintCPU:summary(cpu),shadowCPU:summary(shadows),shadowDraws:summary(calls),draws:summary(draws),gpuMS:summary(gpu),links,slow,damage:lab.run.stats.damage,flare:lab.run.stats.flares,repels:lab.run.stats.repels,textures:r.info.memory.textures}
  })
  const end=new Promise(resolve=>cdp.once('Tracing.tracingComplete',resolve))
  await cdp.send('Tracing.end')
  await end
  const gc={}
  for(const type of ['MinorGC','MajorGC']){
    const entries=pauses.filter(([name])=>name===type).map(a=>a[1])
    gc[type]={count:entries.length,ms:entries.reduce((x,y)=>x+y,0),peak:Math.max(0,...entries)}
  }
  console.log(JSON.stringify({...profile,gc}))
}finally{await browser.close()}
