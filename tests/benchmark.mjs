import {launch} from './hardware.mjs'
import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
// Keep the same input file across builds. Lows use the reciprocal of the
// mean slowest ceil(fraction * frame count) requestAnimationFrame intervals.
const stream=JSON.parse(readFileSync(process.env.TAPE||'tests/delta-inputs.json')).slice(0,1800)
for(const test of process.argv.slice(2)){
  const [api,q,w]=test.split('-'),mobile=api==='mobile'
  const {browser,page}=await launch(+w,Math.round(w*9/16))
  try{
    const faults=[]
    page.on('pageerror',e=>faults.push(e.message))
    page.on('console',m=>{if(m.type()==='error')faults.push(m.text().slice(0,150))})
    await page.addInitScript(()=>{
      window.links=[]
      for(const key of ['compileShader','linkProgram']){
        const proto=WebGL2RenderingContext.prototype,fn=proto[key]
        proto[key]=function(...args){const t=performance.now(),ret=fn.apply(this,args);links.push([key,t,performance.now()-t]);return ret}
      }
    })
    const cdp=await browser.newBrowserCDPSession()
    await page.goto((process.env.GAME_URL||'http://127.0.0.1:3000/')+'?capture&mode=story&'+(mobile?'touch=1&api=gl':'api='+api+'&q='+q))
    await page.waitForFunction(()=>window.lab||window.loadError,null,{timeout:120000})
    const setup=await page.evaluate(async stream=>{
      if(window.loadError) throw Error(loadError)
      const s=lab.start(),r=lab.renderer
      window.frame=i=>{
        const [events,input]=stream[i]
        for(const k of events)typeof k==='string'?s.action(k):s.turn(...k)
        s.tick(1/60,input)
      }
      for(let i=0;i<240;i++)frame(i)
      for(let i=240;i<272;i++){frame(i);lab.paint(1/60);await new Promise(requestAnimationFrame)}
      const a=r.backend?.device?.adapterInfo||r.backend?.adapter?.info
      return [lab.world.quality,r.domElement.width,r.domElement.height,r.backend?.isWebGPUBackend?'WebGPU':'WebGL',a?.vendor,a?.architecture]
    },stream)
    const sample=async()=>{
      const {processInfo}=await cdp.send('SystemInfo.getProcessInfo')
      const ids=processInfo.map(p=>p.id).join(',')
      const ram=+execFileSync('powershell.exe',['-NoProfile','-Command','(Get-Process -Id '+ids+' -ErrorAction SilentlyContinue | Measure-Object WorkingSet64 -Sum).Sum / 1MB'],{encoding:'utf8'})
      const [vram,load,mhz,power,temp]=execFileSync('nvidia-smi',['--query-gpu=memory.used,utilization.gpu,clocks.gr,power.draw,temperature.gpu','--format=csv,noheader,nounits'],{encoding:'utf8'}).trim().split(',').map(Number)
      return {ram:Math.round(ram),vram,load,mhz,power,temp}
    }
    console.log(test,setup)
    const run=page.evaluate(async()=>{
      const raf=()=>new Promise(requestAnimationFrame)
      const drain=async()=>{
        const r=lab.renderer
        if(r.backend?.device)await r.backend.device.queue.onSubmittedWorkDone()
        else {
          const gl=r.getContext()
          gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4))
        }
      }
      await drain()
      await raf()
      const profile={}, spikes=[], drops=[]
      function instrument(obj,key,name){
        const fn=obj?.[key]
        if(typeof fn!=='function')return
        const m=profile[name]={count:0,total:0,peak:0}
        obj[key]=function(...args){
          const t=performance.now(),x=fn.apply(this,args),d=performance.now()-t
          m.count++;m.total+=d;m.peak=Math.max(m.peak,d)
          return x
        }
      }
      for(const k of ['path','move','clear','update','nearby'])instrument(lab.world.maze,k,'maze.'+k)
      instrument(lab.run.pack,'update','creatures')
      instrument(lab,'paint','paint')
      instrument(lab.run,'tick','simulation')
      instrument(lab.light,'render','render')
      const calls=[],r=lab.renderer,prewarm=links.length
      let shadowUpdates=0,heap=performance.memory?.usedJSHeapSize,prevCPU=0
      let i=272,last=performance.now(),start=last,times=[]
      while(last-start<20000){
        await raf()
        const now=performance.now()
        times.push(now-last)
        if(now-last>33.34)spikes.push({second:i/60,ms:now-last,prevCPU,calls:calls.at(-1),programs:links.length})
        const h=performance.memory?.usedJSHeapSize
        if(h<heap-524288)drops.push([i/60,(heap-h)/1048576,now-last])
        heap=h
        while(i<272+(now-start)*.06)frame(i++)
        lab.paint(Math.min(.15,(now-last)/1000))
        prevCPU=performance.now()-now
        calls.push(r.info.render.calls??r.info.render.drawCalls)
        if(r.shadowMap?.autoUpdate||r.shadowMap?.needsUpdate)shadowUpdates++
        last=now
      }
      await drain()
      const ms=performance.now()-start
      times.sort((a,b)=>a-b)
      const low=f=>{const a=times.slice(-Math.ceil(times.length*f));return 1000*a.length/a.reduce((x,y)=>x+y)}
      return {low1:low(.01),low01:low(.001),over50:times.filter(t=>t>50).length,spikes,profile,heapDrops:drops,shadowUpdates,prewarm,shaderWork:links.slice(prewarm).map(([k,t,d])=>[k,t-start,d]),resources:performance.getEntriesByType('resource').filter(e=>e.startTime>start).map(e=>e.name),maxCalls:Math.max(...calls),meanCalls:calls.reduce((x,y)=>x+y)/calls.length,frames:times.length,ms,fps:times.length*1000/ms,mean:ms/times.length,p95:times[Math.floor(.95*times.length)],max:times.at(-1),health:lab.run.health}
    })
    const samples=[]
    for(let j=0;j<9;j++){await new Promise(r=>setTimeout(r,1520));samples.push(await sample())}
    console.log(JSON.stringify({test,setup,...await run,samples,faults}))
  }finally{await browser.close()}
}
