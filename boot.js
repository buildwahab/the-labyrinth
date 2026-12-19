const query=new URLSearchParams(location.search)
const mobile=query.has('touch') ? query.get('touch')!=='0' :
  navigator.maxTouchPoints>0 && (matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad|iPod|Macintosh/i.test(navigator.userAgent))
document.documentElement.classList.toggle('mobile',mobile)
const offline = query.has('capture')
const stage = document.getElementById('stage')
// Install the corner control before loading Three.js or requesting a GPU.
async function landscape(){
  const root=document.documentElement
  const toggle=document.getElementById('screenToggle')
  const notice=document.getElementById('orientation')
  const active=()=>!!(document.fullscreenElement||document.webkitFullscreenElement)
  const sync=()=>{
    toggle.setAttribute('aria-pressed',String(active()))
    toggle.querySelector('span').textContent=active()?'Exit fullscreen':'Fullscreen'
  }
  let timer
  toggle.onclick=async()=>{
    notice.hidden=true
    try{
      if(active()){
        await (document.exitFullscreen||document.webkitExitFullscreen).call(document)
      }else{
        await (root.requestFullscreen||root.webkitRequestFullscreen).call(root)
        try{await screen.orientation.lock('landscape')}catch{}
      }
      sync()
    }catch{
      notice.textContent='For fullscreen, try Add to Home Screen and launch from there.'
      notice.hidden=false
      clearTimeout(timer)
      timer=setTimeout(()=>notice.hidden=true,4500)
    }
  }
  document.addEventListener('fullscreenchange',sync)
  document.addEventListener('webkitfullscreenchange',sync)
  const wide=matchMedia('(orientation: landscape)')
  if(!wide.matches)await new Promise(resolve=>wide.addEventListener('change',resolve,{once:true}))
}
async function init(){
  if(mobile)await landscape()
  let gpu=false
  if (query.get('api')==='gpu' && navigator.gpu) {
    try {
      const adapter=await navigator.gpu.requestAdapter({powerPreference:'high-performance'})
      gpu=!!adapter
    } catch {}
  }
  const map=document.createElement('script')
  map.type='importmap'
  const path='./vendor/three/'
  map.textContent=JSON.stringify({imports:{
    three:path+'build/three.'+(gpu?'webgpu':'module')+'.js',
    'three/webgpu':path+'build/three.webgpu.js',
    'three/tsl':path+'build/three.tsl.js',
    'three/addons/':path+'examples/jsm/'
  }})
  document.head.appendChild(map)
  const THREE=await import('three')
  const options={antialias:!mobile&&!query.has('fast'),powerPreference:'high-performance',preserveDrawingBuffer:offline}
  const renderer=gpu?new THREE.WebGPURenderer(options):new THREE.WebGLRenderer(options)
  if(gpu)await renderer.init()
  stage.appendChild(renderer.domElement)
  renderer.domElement.id='viewport'
  const {main}=await import('./src/game.js')
  await main(renderer,query)
}
init().catch(error=>{
  console.error(error)
  if(new URLSearchParams(location.search).get('api')==='gpu' && navigator.gpu){
    const url=new URL(location.href)
    url.searchParams.set('api','gl')
    location.replace(url)
    return
  }
  document.getElementById('status').textContent='Load failed • '+error.message
  window.loadError=String(error)
})
