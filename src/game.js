import * as T from 'three'
import {createMaze} from './maze.js'
import {createNature} from './nature.js'
import {createLighting} from './light.js'
import {buildArchitecture} from './architecture.js'
import {createSentinel} from './sentinel.js'
import {createHands} from './hands.js'
import {createAvatar} from './survival.js'
import {createProps} from './props.js'
import {createAudio} from './audio.js'
import {horizon} from './outer.js'
import {meadow} from './meadow.js'
import {createDrives} from './drives.js'
import {createDecay} from './decay.js'
import {createRelics} from './relics.js'
import {startRun} from './run.js'
import {createInventory,useEquipped} from './inventory.js'
import {$,settings,prepareUI,progress,loaded,view,createPanels,names,modes} from './interface.js'

export async function main(renderer,query){
  if(query.has('slice'))return (await import('./study.js')).main(renderer,query)
  const capture=query.has('capture')
  const mobile=document.documentElement.classList.contains('mobile')
  const portrait=mobile&&matchMedia('(orientation: portrait)')
  const cfg=settings(query,mobile)
  const camera=new T.PerspectiveCamera(67,innerWidth/innerHeight,.045,2200)
  const audio=createAudio(query.has('record'))
  const surface=renderer.domElement
  const keys=new Set(),pressed=k=>keys.has(k)
  let mode=Object.hasOwn(modes,query.get('mode'))?query.get('mode'):'story'
  let seed=query.get('seed')||'DELTA'
  let scene,world,run,prepared,light,phase='loading',drag=false,tm=0
  const daily=new Date().toISOString().slice(0,10)
  const currentSeed=()=>mode==='daily'?daily:seed
  const tier=!mobile ? ((navigator.hardwareConcurrency||8)<=4 || (navigator.deviceMemory||8)<4 ? 1 : 2) : mobile && renderer.backend?.isWebGPUBackend && navigator.hardwareConcurrency>=8 && navigator.deviceMemory>=6 ? 1 : 0
  const quality=()=>cfg.quality===4?tier:cfg.quality
  const frame=()=>new Promise(r=>requestAnimationFrame(r))
  prepareUI()
  const panels=createPanels()
  const inventory=createInventory(mobile,closeInventory)
  const touch=mobile?(await import('./mobile.js')).controls(cfg,()=>run,pause,resize,openInventory):null
  progress(12,'Reading survey data')
  audio.volume(cfg.volume/100)
  const [nature,sentinel,avatar,hands]=await Promise.all([createNature(),createSentinel(),createAvatar(),createHands(),document.fonts.ready,audio.loadVoice().catch(()=>{})])
  const rigs=[sentinel]
  camera.add(hands.root)
  // Adaptive desktop resolution leaves manual selections and capture sizes intact.
  let budget=1, frames=0, seconds=0, headroom=0
  function adapt(dt){
    if(mobile||capture||cfg.scale!==0||dt>0.5||document.hidden)return
    seconds+=dt;frames++
    if(seconds<2)return
    const target=Math.min(cfg.limit||60,60)
    const rate=frames/seconds, old=budget
    headroom=rate>target*.93?headroom+1:0
    if(rate<target*.74)budget=Math.max(.65,budget-.08)
    if(headroom>=3){budget=Math.min(1,budget+.05);headroom=0}
    seconds=frames=0
    if(old!==budget)resize()
  }
  function resize(){
    if(portrait.matches)return
    const scale=mobile ? (cfg.scale || touch.scale()) : capture ? 1 : (cfg.scale || Math.min(1,Math.sqrt(3686400/(innerWidth*innerHeight))/devicePixelRatio)*budget)
    let w=Math.round(scale>2?scale:innerWidth*scale)
    let h=Math.round(scale>2?scale*9/16:innerHeight*scale)
    if((!capture||mobile)&&scale<=2){w=Math.round(w*devicePixelRatio);h=Math.round(h*devicePixelRatio)}
    camera.aspect=w/h;camera.updateProjectionMatrix()
    if(surface.width!==w||surface.height!==h){
      renderer.setSize(w,h,false)
      light?.resize(w,h)
    }
    stats()
  }
  function stats(){
    const gpu=renderer.isWebGPURenderer&&renderer.backend.isWebGPUBackend
    $('device').textContent=(gpu?'WebGPU':'WebGL 2')+'   ·   '+surface.width+' × '+surface.height+(run&&quality()!==world.quality?'   ·   Graphics apply on return to menu':'')
  }
  window.addEventListener('resize',resize)
  if(mobile)portrait.addEventListener('change',()=>{
    if(portrait.matches){
      if(phase==='play'||phase==='inventory')pause()
    }else resize()
  })
  cfg.onchange=k=>{
    if(k==='distance'&&run)run.cameraDistance=cfg.distance
    if(k==='volume')audio.volume(cfg.volume/100)
    if(k==='scale')resize()
    if(k==='quality')stats()
  }
  function homeUI(){
    $('daily').checked=mode==='daily'
    $('mode').textContent=names[mode]
    $('description').textContent=modes[mode]
    $('seed').textContent=($('daily').checked?'Daily   /   ':'Seed   /   ')+currentSeed()
    $('shuffle').hidden=$('daily').checked
  }
  async function generate(){
    homeUI()
    phase='loading'
    progress(32,'Assembling the labyrinth')
    await frame()
    if(scene){
      prepared?.dispose();prepared=null
      scene.remove(...rigs.map(r=>r.root),avatar.root,camera)
      light.dispose()
      const used=new Set()
      scene.traverse(o=>{
        if(o.geometry)o.geometry.dispose()
        if(o.isInstancedMesh)o.dispose()
        if(o.material)used.add(o.material)
      })
      for(const m of used){
        if(m.map?.isCanvasTexture)m.map.dispose()
        m.dispose()
      }
      light=null
    }
    scene=new T.Scene()
    resize()
    const maze=createMaze(currentSeed(),mode)
    const q=quality()
    const [l,arch]=await Promise.all([createLighting(renderer,scene,camera,q,maze),buildArchitecture(scene,maze,nature,q,camera)])
    light=l
    progress(62,'Growing the canopy')
    await frame()
    const greenery=await nature.decorate(scene,maze,q,camera)
    const props=createProps(scene,maze,nature)
    scene.add(...rigs.map(r=>r.root),avatar.root,camera)
    world={nature,panels,seed:currentSeed(),mobile,rigs,cfg,hands,scene,maze,sentinel,avatar,props,audio,camera,mode,arch,greenery,quality:q,meadow:meadow(scene,camera,q),horizon:horizon(scene,maze,nature,camera),decay:await createDecay(scene,maze,nature,q,camera),drives:createDrives(scene,maze,nature,q,camera),relics:createRelics(scene,maze,nature,q,camera)}
    progress(84,'Focusing light')
    await frame()
    // Prepare the real first run, including sector materials and the hunter
    // route graph. Never tick it or advance the campaign before Start.
    prepared=startRun(world,end)
    // Pool additional skeletons before several hunters can emerge together.
    const count=mode==='exploration'?1:mobile?2:4
    while(rigs.length<count){
      const rig=sentinel.create()
      rig.root.visible=false
      scene.add(rig.root)
      rigs.push(rig)
    }
    maze.preparePaths()
    menu(.01)
    progress(90,'Calibrating equipment')
    await frame()
    if(prepared.shaft){
      prepared.shaft.position.set(-1,0,-47)
      scene.add(prepared.shaft)
    }
    if(renderer.isWebGLRenderer)await light.warm()
    // Material compilation alone misses driver state created on first draw.
    // Exercise the gate, a close hunter, the underground lights and the hands.
    camera.position.set(0,1.65,-42)
    camera.lookAt(0,1.6,-62)
    sentinel.root.position.set(0,0,-48)
    sentinel.root.visible=mode!=='exploration'
    hands.root.visible=true
    const flare=scene.getObjectByName('Burning flare')
    if(flare){flare.position.set(1,.5,-46);flare.visible=true}
    draw(.01,0,0,true)
    prepared.shaft?.removeFromParent()
    if(flare)flare.visible=false
    sentinel.root.visible=false
    await frame()
    progress(96,'Checking refuge lights')
    props.vault.visible=true
    camera.position.set(0,-5.4,0)
    camera.lookAt(0,-5.4,-5)
    draw(.01,0,1,false)
    props.vault.visible=false
    await frame()
    menu(.01)
    phase='home'
    view('home')
    loaded()
  }
  function draw(dt,t,dark,torch){
    world.horizon();world.meadow(dt,t)
    world.arch.update(dt,t)
    world.drives.update(dt,t)
    world.decay.update(dt,t)
    world.relics.update()
    world.greenery?.update?.(dt,t)
    light.update(dt,t,dark,torch)
    light.render()
  }
  function menu(dt){
    tm+=dt
    const {maze}=world
    for(const rig of rigs)rig.root.visible=false
    hands.root.visible=sentinel.root.visible=avatar.root.visible=false
    camera.position.set(-9+Math.sin(tm*.09)*1.3,2.15+Math.sin(tm*.15)*.15,-12)
    camera.lookAt(-12,10+Math.sin(tm*.08)*.45,maze.gate.z)
    camera.fov=58;camera.updateProjectionMatrix()
    maze.update(dt,false,null)
    draw(dt,tm,.04,false)
  }
  let unlocking=false,jumpQueued=false,clickPending=false
  function resetInput(){
    keys.clear();drag=jumpQueued=clickPending=false
    touch?.reset()
  }
  function unlock(){
    if(document.pointerLockElement===surface){
      unlocking=true
      document.exitPointerLock()
    }
  }
  function release(){
    resetInput();touch?.hide()
    if(mobile&&renderer.isWebGLRenderer)renderer.shadowMap.autoUpdate=true
    unlock()
  }
  function lock(){
    if(!mobile&&!capture&&!run?.survey?.visible&&!document.pointerLockElement){
      try{surface.requestPointerLock?.()?.catch(()=>{})}catch{}
    }
  }
  function end(reason,s){
    phase='end';release()
    panels.results(s,world,reason)
  }
  function openInventory(){
    if(phase!=='play'||run.film||run.survey.visible)return
    phase='inventory'
    release();audio.suspend()
    $('hud').hidden=true
    inventory.open(run)
  }
  function closeInventory(action){
    if(phase!=='inventory')return
    inventory.close()
    if(action==='journal')return journal()
    resume()
    if(action)run.action(action)
  }
  function journal(){
    if(!run||run.film||!$('options').hidden||!$('guide').hidden)return
    if(phase==='journal'){
      panels.journal(run,world,false)
      resume()
    }else if(phase==='play'||phase==='pause'||phase==='inventory'){
      phase='journal'
      if(run.survey.visible)run.action('KeyM')
      release();audio.suspend()
      panels.journal(run,world,true)
    }
  }
  $('journalOpen').onclick=$('journalClose').onclick=journal
  $('hint').onclick=()=>{run.help();journal()}
  $('subtitles').onclick=$('notice').onclick=()=>run?.dismiss()
  $('skipFilm').onclick=()=>run?.skip()
  $('newRun').onclick=async()=>{
    if(phase!=='end')return
    run.dispose();run=null;audio.suspend()
    if(mode==='daily')mode='story'
    seed=Math.random().toString(36).slice(2,8).toUpperCase()
    try{await generate();start()}catch(err){handleFailure(err)}
  }
  function resume(){
    if(portrait.matches)return
    phase='play';keys.clear();prev=performance.now()
    view(null);lock();touch?.show()
    audio.start()
  }
  function start(){
    if(portrait.matches)return
    camera.fov=68
    run?.dispose()
    if(prepared){
      world.maze.reset();world.props.reset()
      run=prepared;prepared=null
    }else run=startRun(world,end)
    run.survey.onToggle=open=>{
      resetInput()
      if(open)unlock()
      if(!open&&phase==='play')lock()
    }
    $('fold').onclick=()=>{if(phase==='play')run.action('KeyM')}
    resume()
    return run
  }
  function pause(){
    if(phase==='inventory')inventory.close()
    phase='pause'
    if(run.survey.visible)run.action('KeyM')
    release();audio.suspend()
    view('pause')
  }
  async function home(){
    run?.dispose()
    run=null
    audio.suspend()
    if(world.quality!==quality())return generate()
    world.maze.reset();world.props.reset()
    phase='home';view('home')
  }
  function handleFailure(err){
    console.error(err);progress(0,'Load failed • '+err.message);window.loadError=String(err)
  }
  function back(){
    if(!run&&world.quality!==quality())generate().catch(handleFailure)
    else view(run?'pause':'home')
  }
  function cycle(dir){
    const order=Object.keys(modes)
    if(phase!=='home')return
    mode=order[(order.indexOf(mode)+dir+order.length)%order.length]
    generate().catch(handleFailure)
  }
  $('prev').onclick=()=>cycle(-1)
  $('next').onclick=()=>cycle(1)
  $('daily').onchange=()=>generate().catch(handleFailure)
  $('shuffle').onclick=()=>{seed=Math.random().toString(36).slice(2,8).toUpperCase();generate().catch(handleFailure)}
  $('retry').onclick=$('reset').onclick=$('start').onclick=start
  $('resume').onclick=resume
  document.querySelectorAll('.quit').forEach(el=>el.onclick=()=>home().catch(handleFailure))
  document.querySelectorAll('[data-view]').forEach(el=>el.onclick=()=>view(el.dataset.view))
  document.querySelectorAll('.back').forEach(el=>el.onclick=back)
  surface.onmousedown=e=>{
    if(e.button!==0||mobile||phase!=='play'||run.survey.visible||run.film)return
    drag=true
    // Without pointer lock a drag is for looking. Only spend an item on a click.
    clickPending=!document.pointerLockElement
    if(!clickPending)useEquipped(run)
    lock()
  }
  window.addEventListener('mouseup',e=>{
    if(e.button!==0)return
    if(clickPending&&phase==='play')useEquipped(run)
    drag=clickPending=false
  })
  window.addEventListener('mousemove',e=>{
    if(phase==='play'&&!run.survey.visible&&(drag||document.pointerLockElement)){
      if(e.movementX||e.movementY)clickPending=false
      const gain=.00032+cfg.mouse*.000042
      run.turn(e.movementX*gain,e.movementY*gain)
    }
  })
  surface.onwheel=e=>{if(phase==='play'&&run.survey.visible)run.survey.zoom(Math.exp(-e.deltaY*.001))}
  document.addEventListener('pointerlockchange',()=>{
    const playing=phase==='play'&&!run?.survey?.visible
    if(document.pointerLockElement===surface){
      unlocking=false
      if(!playing)unlock()
    }else if(unlocking){
      unlocking=false
      if(playing)lock()
    }else if(playing)pause()
  })
  window.addEventListener('blur',()=>{keys.clear();if(phase==='play'&&!capture)pause()})
  window.addEventListener('keyup',e=>keys.delete(e.code))
  window.addEventListener('keydown',e=>{
    if(portrait.matches||e.repeat||phase==='loading'||e.metaKey||e.altKey||e.ctrlKey)return
    const k=e.code
    if(phase==='inventory'){
      if(k==='Escape'||k==='KeyQ'||k==='KeyJ'){
        e.preventDefault()
        closeInventory(k==='KeyJ'?'journal':null)
      }
      return
    }
    if(phase==='journal'||k==='KeyJ'){
      if(k==='KeyJ'||k==='Escape')journal()
      return
    }
    if(phase==='play'&&run.survey.visible){
      if(k==='Escape'||k==='KeyM'){run.action('KeyM');return}
      if(run.survey.key(k))e.preventDefault()
      return
    }
    if(k==='Escape'){
      if(phase==='play')pause()
      else if(!$('guide').hidden||!$('options').hidden)back()
      else if(phase==='pause')resume()
      return
    }
    if(phase!=='play')return
    if(!k.startsWith('F'))e.preventDefault()
    if(run.film)return run.action(k)
    if(k==='KeyQ')return openInventory()
    if(k==='Space'){
      if(!run.action(k))jumpQueued=true
      return
    }
    keys.add(k)
    if(k==='KeyE'||k==='KeyF'||k==='KeyM'||k==='KeyH'||k==='KeyX'||k==='KeyT')run.action(k)
  })
  function input(dt){
    run.turn((pressed('ArrowRight')-pressed('ArrowLeft'))*dt*1.82,(pressed('ArrowDown')-pressed('ArrowUp'))*dt*1.5)
    const result={forward:pressed('KeyW')-pressed('KeyS'),right:pressed('KeyD')-pressed('KeyA'),
      sprint:pressed('ShiftLeft')||pressed('ShiftRight'),jump:jumpQueued,
      crouch:pressed('KeyC')}
    jumpQueued=false
    touch?.apply(result)
    return result
  }
  function advance(dt,controller,render=true){
    const steps=Math.max(1,Math.ceil(dt*60))
    for(let i=0;i<steps&&phase==='play';i++){
      const f=dt/steps
      run.tick(f,controller?controller(run,f):input(f))
    }
    if(render)paint(dt)
  }
  function paint(dt){
      run.pose(dt)
      const dark=run.film==='escape'?Math.min(.3,run.dark||0):Math.max(run.dark||0,.95*(run.tunnel||0))
      draw(dt,run.elapsed+(run.film?run.filmTime:0),dark,run.torch&&!run.film)
  }
  function loop(now){
    if(portrait.matches||(phase!=='home'&&phase!=='play'))return
    const d=(now-prev)*.001
    const fps=phase==='home'?Math.min(cfg.limit||30,30):cfg.limit
    if(fps&&d<1/fps-.0007)return
    prev=now
    const dt=Math.min(d,.15)
    if(phase==='home')menu(dt)
    else {touch?.sample(d,renderer);adapt(d);advance(dt)}
  }
  await generate()
  let prev=performance.now()
  if(!capture)renderer.setAnimationLoop(loop)
  else window.lab={renderer,camera,scene,light,get world(){return world},get run(){return run},get phase(){return phase},menu,start,advance,draw,loop,paint}
}
