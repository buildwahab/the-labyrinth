export {makeSurvey} from './survey.js'
export const $=id=>document.getElementById(id)
export const fmt=s=>[Math.floor(s/60),Math.floor(s%60)].map(x=>String(x).padStart(2,'0')).join(':')

export const names={
  story:'Story Survival',quick:'Quick Escape',nightmare:'Nightmare',endless:'Endless Survival',
  daily:'Daily Challenge',exploration:'Exploration',normal:'Normal'
}
export const modes={
  story:'Enter the maze. Restore three signals. Find the exit. Survive.',
  quick:'A shorter mission through the inner rings. Restore three signals and reach the north gate.',
  nightmare:'Short daylight, scarce supplies and a relentless pack. Every wrong turn costs time.',
  endless:'The exits stay sealed. Gather supplies and survive as many nights as you can.',
  daily:'One shared maze each day. Escape on today’s seed and compare your time with other runners.',
  exploration:'Explore freely without hunters or deadlines. Change the light and chart the maze at your own pace.'
}
Object.defineProperty(modes,'normal',{value:'Activate three signals. Escape before nightfall or survive the hunt until dawn.'})
export {createPanels} from './panels.js'
const guide=[
 ['Move / look','W A S D / Mouse'],['Sprint / crouch','Shift / C'],['Jump or climb','Space'],
 ['Interact / hide / skip','E'],['Flashlight','F'],['Quick inventory','Q'],['Use equipped item','Left click'],
 ['Map / zoom / pan','M / wheel / drag'],['Pause / field journal','Esc / J'],['Change light in Exploration','T']
]
export function prepareUI(){
  const updateMode=()=>{
    const i=Object.keys(modes).findIndex(k=>names[k]===$('mode').textContent)
    $('modeTrack').style.setProperty('--index',Math.max(i,0))
  }
  new MutationObserver(updateMode).observe($('mode'),{childList:true})
  updateMode()
  $('keys').innerHTML=guide.map(row=>'<div>'+row.map(key=>'<span>'+key+'</span>').join('')+'</div>').join('')
  $('full').onclick=async()=>{
    try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
    catch{$('full').textContent='Unavailable'}
  }
}
export function view(id){
  if(id){
    $('filmMatte').hidden=true
    delete document.documentElement.dataset.film
  }
  document.documentElement.classList.toggle('documentOpen',id==='end'||id==='journal')
  $('menu').scrollTop=0
  for(const section of document.querySelectorAll('section'))section.hidden=section.id!==id
  $('menu').hidden=$('shade').hidden=!id
  $('corner').hidden=id!=='home'
  $('hud').hidden=!!id||!$('show').checked
}
export function progress(v,text){
  $('load').hidden=false
  $('load').style.opacity='1'
  $('status').textContent=text
  $('progress').style.width=v+'%'
  $('start').disabled=true
}
export function loaded(){
  $('start').disabled=false
  $('progress').style.width='100%'
  $('load').style.opacity=0
  setTimeout(()=>{if(!$('start').disabled)$('load').hidden=true},680)
}
export function settings(query,mobile=false){
  const storage=mobile?'labyrinth-touch-options':'labyrinth-options'
  const cfg={quality:2,volume:65,mouse:45,distance:3.75,scale:1,limit:0,show:true,guidance:true,hints:true,motion:!!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches}
  if(mobile||!query.has('capture')){
    $('quality').add(new Option('Adaptive','4'))
    $('scale').add(new Option('Adaptive','0'))
    cfg.quality=4;cfg.scale=0
  }
  try{Object.assign(cfg,JSON.parse(localStorage.getItem(storage)))}catch{}
  if(/^[0-3]$/.test(query.get('q')))cfg.quality=Number(query.get('q'))
  for(const k of Object.keys(cfg)){
    const el=$(k)
    if(!el)continue
    if(el.type==='checkbox')el.checked=cfg[k]
    else if(k==='quality')el.selectedIndex=cfg[k]
    else el.value=cfg[k]
    el.oninput=()=>{
      cfg[k]=el.type==='checkbox'?el.checked:k==='quality'?el.selectedIndex:+el.value
      try{localStorage.setItem(storage,JSON.stringify(cfg))}catch{}
      cfg.onchange?.(k)
    }
  }
  return cfg
}
