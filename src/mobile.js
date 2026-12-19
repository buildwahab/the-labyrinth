import {$} from './interface.js'
import {equippedIcon,useEquipped} from './inventory.js'

const paths={
  Sprint:'M4 18l7-6-7-6m9 12 7-6-7-6',
  Jump:'M12 19V3M5 10l7-7 7 7M4 21h16',
  Crouch:'M5 7l7 7 7-7M4 19h16',
  Use:'M8 4H4v5m12-5h4v5M8 20H4v-5m12 5h4v-5M12 7l5 5-5 5-5-5z',
  Light:'M3 17l7-7 4 4-7 7zM10 10l1-4 7 7-4 1M15 4l1-2m2 5 3-3m-1 6 2-1',
  Pack:'M4 20V8q0-4 4-4h8q4 0 4 4v12H4zM9 4V2h6v2M7 20v-7h10v7M8 9h8',
  Item:'',
  Map:'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15m6-12v15',
  Pause:'M8 5v14M16 5v14'
}
const action={Use:'KeyE',Light:'KeyF',Map:'KeyM'}
function buttons(names,labels=false){
  return names.split(' ').map(name=>`<button aria-label="${name}" data-pad="${name}"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[name]}"/></svg>${labels?name:''}</button>`).join('')
}
export function controls(cfg,current,pause,resize,openInventory){
  const pad=document.createElement('div')
  pad.id='pad';pad.hidden=true
  pad.innerHTML=`<div id="stick"><i></i></div>
    <div id="tools">${buttons('Map Pack',true)}</div>
    <div id="system">${buttons('Pause')}</div>
    <div id="actions">${buttons('Light Item Use Sprint Crouch Jump',true)}</div>`
  document.body.append(pad)
  const stick=$('stick'),nub=stick.firstChild,root=document.documentElement
  const keys=Object.fromEntries([...pad.querySelectorAll('button')].map(b=>[b.dataset.pad,b]))
  const icon=keys.Item.querySelector('path')
  icon.parentElement.setAttribute('viewBox','0 0 32 32')
  const toggles={}
  let itemShape
  const pressed=(name,v)=>{
    if(toggles[name]===v)return
    toggles[name]=v
    keys[name].setAttribute('aria-pressed',String(v))
  }
  function syncGear(state){
    const shape=equippedIcon(state)
    if(shape!==itemShape){
      icon.setAttribute('d',shape)
      itemShape=shape
    }
    pressed('Light',state.torch)
  }
  $('keys').innerHTML=[
    ['Move / look','Left stick / swipe right side'],['Sprint / crouch','Tap to toggle'],['Jump / climb','Jump'],
    ['Interact / hide','Use'],['Flashlight','Light'],['Equip / use gear','Pack / Item'],
    ['Journal / mark ground','Open Pack'],['Map','Pinch to zoom / drag to pan']
  ].map(([l,r])=>'<div><span>'+l+'</span><span>'+r+'</span></div>').join('')
  $('full').textContent='Toggle'
  $('full').onclick=()=>$('screenToggle').click()
  let move,look,forward=0,right=0,jump=false,sprint=false,crouch=false
  function neutral(){
    move=undefined;forward=right=0;nub.style.transform=''
  }
  function reset(){
    neutral();look=undefined;jump=sprint=crouch=false
    pressed('Sprint',false);pressed('Crouch',false)
    pressed('Light',current().torch)
  }
  function act(k){
    if(pad.hidden||current().film||current().survey.visible&&k!=='Map')return
    if(k==='Pack')return openInventory()
    if(k==='Pause')return pause()
    if(k==='Jump')jump=!current().action('Space')
    else if(k==='Item')useEquipped(current())
    else if(k==='Sprint'){sprint=!sprint;crouch=false}
    else if(k==='Crouch'){crouch=!crouch;sprint=false}
    else if(action[k])current().action(action[k])
    pressed('Sprint',sprint);pressed('Crouch',crouch)
    pressed('Light',current().torch)
  }
  // Track movement and look independently. Other fingers can tap actions without
  // stealing a pointer or resetting the analog stick.
  function update(e){
    if(move?.id===e.pointerId){
      const x=e.clientX-move.x,y=e.clientY-move.y,d=Math.hypot(x,y)||1
      const length=Math.min(d,move.radius)
      const force=Math.max(0,(length/move.radius-.09)/.91)
      forward=-y/d*force;right=x/d*force
      nub.style.transform='translate('+x/d*length+'px,'+y/d*length+'px)'
    }else if(look?.id===e.pointerId){
      const gain=(.75+cfg.mouse*.024)/Math.min(innerHeight,innerWidth)
      current().turn((e.clientX-look.x)*gain,(e.clientY-look.y)*gain)
      look.x=e.clientX;look.y=e.clientY
    }
  }
  pad.onpointerdown=e=>{
    const b=e.target.closest('button')
    e.preventDefault()
    if(b)return act(b.dataset.pad)
    if(current().survey.visible)return
    const point={id:e.pointerId,x:e.clientX,y:e.clientY}
    if(e.target.closest('#stick')&&!move){
      const r=stick.getBoundingClientRect()
      move={...point,x:r.left+r.width/2,y:r.top+r.height/2,radius:r.width*.36}
    }else if(e.clientX>innerWidth*.39&&!look)look=point
    else return
    pad.setPointerCapture(e.pointerId)
    update(e)
  }
  pad.onpointermove=update
  pad.onpointerup=pad.onpointercancel=pad.onlostpointercapture=e=>{
    if(e.pointerId===move?.id)neutral()
    if(e.pointerId===look?.id)look=undefined
  }
  pad.onclick=e=>{const k=e.target.closest('button')?.dataset.pad;if(e.detail===0&&k)act(k)}
  for(const type of ['touchmove','gesturestart','gesturechange','contextmenu','wheel','selectstart'])
    document.addEventListener(type,e=>{if(!pad.hidden&&e.cancelable)e.preventDefault()},{passive:false})
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&!pad.hidden)pause()})
  window.addEventListener('resize',()=>{neutral();look=undefined})
  // Change the pixel budget slowly. Don't rebuild a running maze or change physics.
  let budget=.78,seconds=0,frames=0,headroom=0,shadowFrame=0
  return {
    reset,
    show(){
      reset();pad.hidden=false;root.classList.add('playing')
      syncGear(current())
      seconds=frames=headroom=0
    },
    hide(){pad.hidden=true;root.classList.remove('playing');neutral();look=undefined},
    apply(input){
      syncGear(current())
      input.forward+=forward;input.right+=right
      input.sprint||=sprint;input.crouch||=crouch;input.jump||=jump
      jump=false
    },
    scale(){
      return Math.min(1,1.7/devicePixelRatio,Math.sqrt(950000/(innerWidth*innerHeight))/devicePixelRatio)*budget
    },
    sample(dt,renderer){
      if(cfg.quality===4&&renderer.isWebGLRenderer){
        renderer.shadowMap.autoUpdate=budget>.65
        if(!renderer.shadowMap.autoUpdate)renderer.shadowMap.needsUpdate=++shadowFrame%2===0
      }else if(renderer.isWebGLRenderer)renderer.shadowMap.autoUpdate=true
      if((cfg.scale!==0&&cfg.quality!==4)||dt>1)return
      seconds+=dt;frames++
      if(seconds<1.8)return
      const fps=frames/seconds,old=budget
      headroom=fps>44?headroom+1:0
      if(fps<26)budget=Math.max(.48,budget-.10)
      else if(headroom>=2){budget=Math.min(1,budget+.06);headroom=0}
      seconds=frames=0
      if(cfg.scale===0&&old!==budget)resize()
    }
  }
}
