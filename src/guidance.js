// World north is -Z. The camera's positive yaw turns west.
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const point=p=>({x:p.x,z:p.z})
const radius=.33499 // Contact tolerance for the .335 m player disc.
const clear=(maze,a,b)=>maze.clear(a,b,radius)
const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x))
const yawTo=(a,b)=>Math.atan2(a.x-b.x,a.z-b.z)
const chasing=e=>e.state==='chase'
const assistedModes=new Set(['story','quick','easy','normal'])
const walk=(p,path)=>path.reduce((n,v,i)=>n+distance(i?path[i-1]:p,v),0)

function valid(maze,p,path,cached=false){
  if(path.length&&!clear(maze,p,path[0]))return false
  // Static geometry between previously checked corners cannot change.
  const test=cached&&maze.dynamicClear||maze.clear
  for(let i=1;i<path.length;i++)if(!test.call(maze,path[i-1],path[i],radius))return false
  return true
}

// The shared planner has broader shoulders than the player. It may shift
// either endpoint to stand off a prop, so test the actual start as well.
function plan(maze,p,target){
  if(clear(maze,p,target))return [point(target)]
  // Closed automatic gates remain reachable from their courtyard side.
  if(maze.gates?.includes(target)&&Math.max(Math.abs(p.x),Math.abs(p.z))<maze.radius){
    const q={x:target.x*.94,z:target.z*.94}
    if(clear(maze,p,q))return [q]
  }
  const path=maze.path(p,target)
  if(!path.length)return []
  const end=path.at(-1)
  // Never accept a projection on the opposite side of a large obstacle.
  if(distance(end,target)>3.1)return []
  if(!clear(maze,p,path[0])&&maze.move){
    const from=point(p)
    maze.move(from,0,0,1.07,0,false)
    if(clear(maze,p,from))path.unshift(from)
  }
  if(distance(end,target)>.01&&clear(maze,end,target))path.push(point(target))
  return path
}

// Euclidean distance is a lower bound only. Once the next untested hatch
// is farther than the best walk, the remaining searches cannot improve it.
function nearestRefuge(maze,p){
  const candidates=maze.hides.map(h=>({h,lower:distance(p,h)})).sort((a,b)=>a.lower-b.lower)
  let best=Infinity,choice=null
  for(const {h,lower} of candidates){
    if(lower>=best)break
    const path=plan(maze,p,h)
    if(!path.length||distance(path.at(-1),h)>.01||!valid(maze,p,path))continue
    while(path.length>1&&clear(maze,p,path[1]))path.shift()
    const reach=walk(p,path)
    if(reach<best){best=reach;choice={target:h,path}}
  }
  return choice
}

// When distant shutters alternately shorten two competing routes, take
// the permanent passages to the next objective. Validate every leg against
// live collisions, including props near both endpoints.
function protectedRoute(maze,p,target){
  if(!maze.bypass?.length)return []
  const nodes=maze.cells,adj=nodes.map(()=>[]),prev=new Int32Array(nodes.length).fill(-1)
  for(const [a,b] of maze.bypass){adj[a].push(b);adj[b].push(a)}
  const queue=[]
  const end=point(target)
  if(!clear(maze,end,end))maze.move(end,0,0,.84,0,false)
  for(let i=0;i<nodes.length;i++){
    if(distance(p,nodes[i])<24&&clear(maze,p,nodes[i])){prev[i]=i;queue.push(i)}
  }
  for(let i of queue){
    if(distance(nodes[i],end)<24&&clear(maze,nodes[i],end)){
      const turns=[end]
      for(;;){
        turns.push(point(nodes[i]))
        if(prev[i]===i)break
        i=prev[i]
      }
      return turns.reverse()
    }
    for(const j of adj[i])if(prev[j]<0&&clear(maze,nodes[i],nodes[j])){
      queue.push(j);prev[j]=i
    }
  }
  return []
}

function strip(){
  const dial=globalThis.document?.getElementById('compass')
  const pin=dial?.querySelector?.('i')
  if(!pin)return ()=>{}
  return (delta,refuge)=>{
    const hide=delta==null
    if(dial.hidden!==hide)dial.hidden=hide
    if(hide)return
    if(pin.hidden)pin.hidden=false
    const left=Math.max(2,Math.min(98,50-delta*100/Math.PI)).toFixed(1)+'%'
    if(pin.style.left!==left)pin.style.left=left
    if(pin.dataset&&pin.dataset.refuge!==String(refuge))pin.dataset.refuge=String(refuge)
  }
}

function instruction(nav,p,delta,through){
  if(p.climbing)return 'Climbing'
  // Ground sweeps intersect the solid beneath a player on a raised
  // platform. Never point through that block while waiting for a landing.
  if(nav.distance==null&&p.y>.3&&!through)return nav.straight<2?'You’re here':'Step down to continue'
  if(nav.distance==null)return through?'Wait for the passage to open':'Finding a safe route'
  if(nav.refuge&&nav.distance<2.5)return 'Enter the refuge'
  if(nav.distance<1.15)return 'You’re here'
  const angle=Math.abs(delta)
  if(angle>2.56)return 'Turn around'
  if(angle>.29)return (angle<.72?'Bear ':'Turn ')+(delta>0?'left':'right')
  const [first,second]=nav.path
  if(second&&distance(p,first)<12){
    const bend=wrap(yawTo(first,second)-yawTo(p,first))
    if(Math.abs(bend)>.63&&Math.abs(bend)<2.56)return 'Take the next '+(bend>0?'left':'right')
  }
  if(nav.refuge&&!second&&nav.distance<20)return 'Refuge ahead'
  return 'Continue straight'
}

export function createGuidance(world,s){
  const {maze}=world,show=strip()
  const nav=s.nav={distance:null,straight:null,waypoint:null,path:[],turn:'',label:''}
  if(s.survey)s.survey.navigation=nav
  let lastTarget,origin,next=0,revision,crossing,failed=false
  let best=Infinity,lastProgress=0,commitUntil=0
  let shelterCheck=0,shelterOrigin,shelterRevision
  function route(p,target,through,time){
    const changed=!lastTarget||distance(lastTarget,target)>.01||through!==crossing
    const gap=distance(p,target)
    if(changed){best=gap;lastProgress=time;commitUntil=0}
    if(gap<best-2){best=gap;lastProgress=time}
    // When two distant shortcuts alternate, stop switching the first turn.
    // Revalidate every leg and break the hold immediately on obstruction.
    if(!nav.refuge&&!through&&time-lastProgress>(s.active?.size===3 ? 23 : 60)&&time>=commitUntil){
      const fixed=protectedRoute(maze,p,target)
      if(fixed.length)nav.path=fixed
      commitUntil=fixed.length?Infinity:time+80
      best=gap;lastProgress=time
    }
    let path=nav.path
    // Only remove a bend if the next leg really is walkable.
    while(path.length>1&&(commitUntil!==Infinity||distance(p,path[0])<1.5)&&clear(maze,p,path[1]))path.shift()
    let blocked=path.length&&!valid(maze,p,path,true)
    if(blocked&&!changed&&!through&&time<commitUntil){
      // A shutter fifteen corners away can switch the planner to a
      // different sector. Preserve the leading walkable legs and rejoin
      // a live route beyond the last clear corner.
      let end=0
      while(end<path.length&&clear(maze,end?path[end-1]:p,path[end]))end++
      if(end&&distance(p,path[0])>.85){
        const tail=plan(maze,path[end-1],target)
        const amended=path.slice(0,end).concat(tail)
        if(tail.length&&valid(maze,p,amended)){
          path=amended
          blocked=false
        }
      }
    }
    // Timed crossings must aim through their channel. Test the moving
    // blade directly so an opening is indicated as soon as the player fits.
    const refresh=through?!path.length&&clear(maze,p,target):
      !origin||(!path.length&&!failed)||(failed&&distance(origin,p)>1.5)||(time>=commitUntil&&distance(origin,p)>12)||
      (time>=next&&(failed||time>=commitUntil&&(maze.revision!==revision||distance(origin,p)>3)))
    if(changed||blocked||refresh){
      path=through?[point(target)]:plan(maze,p,target)
      if(!valid(maze,p,path))path=[]
      failed=!path.length
      lastTarget=point(target);origin=point(p)
      revision=maze.revision;crossing=through
      next=time+(failed?.32:1.1)
    }
    return path
  }
  return function bearing(){
    const {p,mission:m,cycle:c}=s
    const time=s.elapsed??maze.time??0
    const hidden=!!(s.free||s.film||p.underground)
    const enabled=world.cfg?.guidance!==false
    nav.night=!!c?.night
    nav.enabled=enabled
    nav.hunted=!hidden&&!!(s.enemies?.some(chasing)||s.enemy?.state==='chase')
    const assisted=assistedModes.has(s.mode??world.mode??maze.mode)
    const cooling=s.vaultCooldown>time
    const shelter=enabled&&!hidden&&assisted&&!cooling&&maze.hides?.length&&
      (nav.hunted||nav.night&&s.active?.size===3)
    if(shelter){
      const blocked=nav.refuge&&!valid(maze,p,nav.path,true)
      // Re-score when the player changes corridors or a wall cuts the
      // route. Unrelated moving walls share a short refresh interval.
      if(!shelterOrigin||blocked||distance(p,shelterOrigin)>9||
         time>=shelterCheck&&(shelterRevision!==maze.revision||distance(p,shelterOrigin)>2||!nav.refuge)){
        const choice=nearestRefuge(maze,p)
        nav.refuge=choice?.target||null
        if(choice)nav.path=choice.path
        shelterOrigin=point(p);shelterRevision=maze.revision;shelterCheck=time+1.1
      }
      if(nav.refuge){
        lastTarget=null
        while(nav.path.length>1&&clear(maze,p,nav.path[1]))nav.path.shift()
      }
    }else{
      nav.refuge=null;shelterOrigin=null
    }
    nav.advice=!nav.hunted?'':cooling?'Refuges locked · Break line of sight':
      nav.refuge?'Break line of sight · Reach the blue hatch':
      s.flares>0?'Use a flare to gain distance':'Turn a corner to break line of sight'
    const target=enabled&&!hidden&&(nav.refuge||m?.target)
    if(!target){
      if(nav.path.length)nav.path=[]
      nav.distance=nav.straight=nav.waypoint=lastTarget=null
      nav.turn=nav.label=''
      show(null)
      return ''
    }
    const through=!nav.refuge&&!!s.challenge?.crossing&&distance(target,s.challenge.target)<.1
    nav.label=nav.refuge?'Refuge':m.label||'Objective'
    if(!nav.refuge)nav.path=route(p,target,through,time)
    nav.straight=distance(p,target)
    nav.distance=nav.path.length?walk(p,nav.path):null
    nav.waypoint=nav.path[0]||(through?target:null)
    const mark=nav.waypoint
    const delta=mark?wrap(yawTo(p,mark)-(p.yaw||0)):null
    show(nav.distance==null||nav.distance<1.15||p.climbing?null:delta,!!nav.refuge)
    nav.turn=instruction(nav,p,delta,through)
    return nav.refuge&&!/refuge/i.test(nav.turn)?'Refuge · '+nav.turn:nav.turn
  }
}
