// Verify animated assemblies, live collision transforms and stereo drive audio.
// This browser test intercepts all requests and needs no server or GPU.
import {chromium} from 'playwright'
import {strict as assert} from 'node:assert'
import {existsSync} from 'node:fs'
import {resolve} from 'node:path'
const binary=process.env.CHROMIUM_PATH??(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined)
const browser=await chromium.launch({executablePath:binary})
try{
  const page=await browser.newPage()
  await page.route('https://localhost/**',route=>{
    const url=new URL(route.request().url())
    if(url.pathname==='/')return route.fulfill({
      contentType:'text/html',
      body:'<script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js"}}</script>'
    })
    return route.fulfill({path:resolve('.'+url.pathname)})
  })
  await page.goto('https://localhost/')
  const result=await page.evaluate(async()=>{
    const T=await import('three')
    const {createMaze}=await import('./src/maze.js')
    const {createDrives}=await import('./src/drives.js')
    const {createAudio}=await import('./src/audio.js')
    const scene=new T.Scene(),camera=new T.PerspectiveCamera()
    const m=createMaze('DELTA','survival'),panels=m.walls.filter(w=>w.moving)
    const audio=createAudio(true)
    const drives=createDrives(scene,m,{steel:new T.MeshStandardMaterial()},2,camera)
    audio.drives(panels,m.spawn)
    audio.start()
    const pools=scene.children.filter(o=>o.isInstancedMesh&&!o.name.startsWith('Drive /'))
    const counts=pools.map(()=>0)
    const machinery=scene.children.filter(o=>o.name.startsWith('Drive /'))
    const lamps=machinery.find(o=>o.name.endsWith('lamps'))
    lamps.geometry.computeBoundingBox()
    const bounds=lamps.geometry.boundingBox
    if(bounds.min.x<-.499||bounds.max.x>.499||bounds.max.z>.28)throw Error('Exposed beacon lenses')
    let pulse=0
    function check(){
      for(const mesh of machinery){
        if(mesh.count>mesh.instanceMatrix.count)throw Error('Pool capacity exceeded')
        if(!mesh.instanceMatrix.array.every(Number.isFinite))throw Error('Nonfinite mechanism')
      }
      pulse=Math.max(pulse,lamps.count)
      if(audio.telemetry.motors>2)throw Error('Station limit exceeded')
    }
    for(let frame=0;frame<240;frame++){
      camera.position.set(0,1.6,Math.max(-87,-35-frame*.32))
      const p=camera.position
      for(let i=0;i<5;i++){
        m.update(1/60,false,p)
        audio.drives(panels,p)
      }
      audio.update(1/12,camera,null,0)
      drives.update(1/12,m.time)
      check()
      for(const [i,mesh] of pools.entries()){
        if(!mesh.instanceMatrix.array.every(Number.isFinite))throw Error('Invalid debris transform')
        counts[i]=Math.max(counts[i],mesh.count)
      }
    }
    audio.drives([],camera.position)
    camera.position.set(0,180,0)
    drives.update(1/60,0)
    const visible=scene.children.filter(o=>o.visible).length
    const wav=await audio.wav(),data=new Int16Array(wav.buffer,44)
    let peak=0,stereo=0
    for(let i=0;i<data.length;i+=2){
      peak=Math.max(peak,Math.abs(data[i]),Math.abs(data[i+1]))
      stereo+=Math.abs(data[i]-data[i+1])
    }
    // Probe each cardinal assembly and each type of internal drive with
    // exactly its own leaves. Reversing leaf order cannot multiply the sound.
    const probe=createAudio(true)
    probe.start()
    const locks=panels.filter(p=>p.kind==='gate'||p.kind==='exit')
    const selected=new Set(locks.map(p=>p.drive))
    for(const kind of ['slide','compress','rotate','cluster']){
      const p=panels.find(w=>kind==='cluster'?w.cluster:w.kind===kind&&!w.cluster&&Math.abs(Math.sin(2*w.angle))>.08)
      if(!p)throw Error('Missing oblique '+kind)
      selected.add(p.drive)
    }
    const sectors=[]
    for(const id of selected){
      const list=panels.filter(p=>p.drive===id)
      const pivot=list[0].pivot
      const baseline=probe.telemetry.warning
      camera.position.set(pivot.x,1.7,pivot.z+8)
      camera.lookAt(pivot.x,1.7,pivot.z)
      for(const p of list){p.warning=1.24;p.active=false}
      probe.drives(list,camera.position)
      probe.drives(list.reverse(),camera.position)
      if(probe.telemetry.warning!==baseline+1)throw Error('Duplicate/missing warning')
      for(const p of list){p.active=true;p.warning=0}
      probe.drives(list,camera.position)
      if(probe.telemetry.motors!==1)throw Error('Incorrect motor count')
      drives.update(.04,m.time)
      check()
      const wheel=machinery.find(o=>o.name.endsWith('Sprockets'))
      const race=machinery.find(o=>o.name.endsWith('Carousel'))
      if(wheel.count<4*list.length)throw Error('Missing sprockets')
      if(list.some(p=>p.cluster)&&race.count<1)throw Error('Missing cluster bearing')
      if(list[0].kind==='gate'||list[0].kind==='exit')sectors.push(list[0].sector)
      if(list[0].kind==='compress'){
        let hz=0
        for(const load of [.1,.55,1]){
          for(const p of list)p.pressure=load
          probe.update(.1,camera,null,0)
          probe.drives(list,camera.position)
          if(!(probe.telemetry.pressureHz>hz))throw Error('Pressure pitch did not rise')
          hz=probe.telemetry.pressureHz
        }
      }
      probe.drives([],camera.position)
      if(probe.telemetry.pressureHz)throw Error('Pressure alarm still sounding')
    }
    // Inspect actual light frustum matrices without allocating GPU buffers.
    const {createLighting}=await import('./src/light.js')
    const lightScene=new T.Scene(),view=new T.PerspectiveCamera(67,16/9,.055,2200)
    const lights=await createLighting({shadowMap:{}},lightScene,view,0,m)
    const sun=lightScene.children.find(o=>o.isDirectionalLight&&o.castShadow)
    for(const height of [250,550,1100]){
      view.position.set(230,height,-325)
      lights.update(1/60,0,0,false)
      sun.updateMatrixWorld();sun.target.updateMatrixWorld()
      sun.shadow.updateMatrices(sun)
      if(view.near<2||lightScene.fog.density*height>.35)throw Error('Aerial depth range')
      for(let i=0;i<64;i++){
        const a=2*Math.PI*i/64
        for(const y of [0,60]){
          const u=new T.Vector3(500*Math.cos(a),y,500*Math.sin(a)).project(sun.shadow.camera)
          if(Math.max(Math.abs(u.x),Math.abs(u.y),Math.abs(u.z))>1)throw Error('Clipped ring')
        }
      }
    }
    view.position.set(0,1.6,-15)
    lights.update(1/60,1,0,false)
    if(view.near!==.055||Math.abs(lightScene.fog.density-.0028)>1e-6)throw Error('Ground settings changed')
    const torch=lightScene.children.find(o=>o.isSpotLight)
    lights.update(1/60,1,0,true)
    if(torch.position.distanceTo(view.position)<.56||torch.intensity<117)throw Error('Flashlight is behind the grip')
    const power=torch.intensity
    m.obstacles.push({x:0,z:-15.5,w:3,d:.2,angle:0,h:3})
    lights.update(1/60,1,0,true)
    if(!m.clear(view.position,torch.position,.114)||torch.intensity>=power*.22)throw Error('Blocked lamp')
    lights.dispose()
    return {counts,visible,pulse,sectors,assemblies:selected.size,events:audio.telemetry,
      frames:data.length/2,peak,stereo:stereo/data.length}
  })
  console.log(result)
  assert(result.counts.length===3&&result.counts.every(n=>n>0))
  assert.equal(result.visible,0)
  assert.equal(result.assemblies,12)
  assert.equal(result.sectors.length,8)
  assert.equal(new Set(result.sectors).size,4)
  assert(result.pulse>0)
  assert(result.events.warning>0&&result.events.release>0&&result.events.brake>0&&result.events.joint>0)
  assert.equal(result.frames,44100*20)
  assert(result.peak>400&&result.peak<32767)
  assert(result.stereo>50)
}finally{await browser.close()}
