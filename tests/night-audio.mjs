// Run from the project root. All HTTP requests are intercepted by Playwright.
import {chromium} from 'playwright'
import {strict as assert} from 'node:assert'
import {existsSync} from 'node:fs'
import {resolve} from 'node:path'
const binary = process.env.CHROMIUM_PATH ?? (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)
const browser = await chromium.launch({executablePath:binary})
try {
  const page = await browser.newPage()
  await page.route('https://localhost/**', route=>{
    const url = new URL(route.request().url())
    if (url.pathname === '/') return route.fulfill({
      contentType:'text/html',
      body:'<script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js"}}</script>'
    })
    return route.fulfill({path:resolve('.'+url.pathname)})
  })
  await page.goto('https://localhost/')
  const stats = await page.evaluate(async ()=>{
    const {createAudio} = await import('./src/audio.js')
    const {PerspectiveCamera} = await import('three')
    const cam = new PerspectiveCamera()
    const audio = createAudio(true)
    audio.start()
    cam.position.set(0,1.6,0)
    const enemies=[{x:-4,z:2,speed:3,state:'chase'},{x:13,z:-7,speed:2},{x:40,z:-5,speed:6},{x:-85,z:-3,speed:7}]
    const p={stamina:.11,sprinting:true}
    const cycle={night:false,phase:'sunset',remaining:30}
    const s={p,cycle,enemies,health:34,elapsed:123}
    const events=['injury','supply','battery','heal']
    let gap=false
    audio.play('sunset')
    for(let i=0;i<400;i++){
      if(i%100===0)audio.play(events[i/100])
      if(i===310){cycle.phase='night';cycle.night=true;audio.play('night')}
      if(i===380){cycle.phase='day';cycle.night=false;audio.play('sunrise')}
      cycle.remaining=30-i/10
      s.elapsed+=.1
      audio.update(.1,cam,enemies[0],cycle.night?1:.65,s)
      if(audio.telemetry.hush)gap=true
      if(audio.telemetry.creatures!==3)throw Error('source selection')
    }
    const fatigue=audio.telemetry.strain
    const state={p:{stamina:1},enemies:[],health:100,elapsed:0}
    audio.update(0,cam,null,0,state)
    if(audio.telemetry.strain||audio.telemetry.hush||audio.telemetry.creatures)throw Error('stale state after restart')
    const wav=await audio.wav()
    const data=new Int16Array(wav.buffer,44)
    let peak=0,diff=0
    for(let i=0;i<data.length;i+=2){
      peak=Math.max(peak,Math.abs(data[i]),Math.abs(data[i+1]))
      diff+=Math.abs(data[i]-data[i+1])
    }
    audio.start()
    audio.play('supply')
    audio.update(.5,cam,null,0,state)
    const again=await audio.wav()
    if(again.length!==44100*.5*4+44)throw Error('offline context did not reset')
    return {peak,diff:diff/data.length,fatigue,gap,cues:audio.telemetry.cues,size:wav.length}
  })
  console.log(stats)
  assert.equal(stats.size,44100*40*4+44)
  assert(stats.peak>400 && stats.peak<32767)
  assert(stats.diff>50 && stats.fatigue>.75 && stats.gap)
  assert.equal(stats.cues.finalCall,3)
  assert.equal(stats.cues.klaxon,2)
  for(const key of ['snarl','growl','farCry','servo','distantStep','talon','injury','supply','battery','heal','night','sunrise','heart','breath','distantLock'])assert(stats.cues[key],key)
} finally { await browser.close() }
