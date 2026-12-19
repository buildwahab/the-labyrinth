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
    const enemy = {x:8,y:1,z:0,speed:4,state:'chase'}
    const sounds = 'step run land stone wall terminal hide torch chalk alert death win gate climb'.split(' ')
    for(let i=0;i<420;i++){
      cam.position.set(0,1.6,-i/50)
      cam.rotation.y=i/70
      if(i%30===0)audio.play(sounds[i/30],{x:5,y:0,z:0})
      audio.update(1/30,cam,enemy,i/420)
    }
    const wav = await audio.wav()
    const data = new Int16Array(wav.buffer,44)
    let peak=0,diff=0
    for(let i=0;i<data.length;i+=2){
      peak=Math.max(peak,Math.abs(data[i]),Math.abs(data[i+1]))
      diff+=Math.abs(data[i]-data[i+1])
    }
    return {size:wav.length,peak,diff:diff/data.length}
  })
  console.log(stats)
  assert.equal(stats.size,44100*14*4+44)
  assert(stats.peak>400 && stats.peak<32767)
  assert(stats.diff>50)
} finally { await browser.close() }
