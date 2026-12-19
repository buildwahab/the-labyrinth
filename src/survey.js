import {names as districts} from './sectors.js'
// One chart unit represents one metre. +X points east, -Z points north.
const $=id=>document.getElementById(id)
const TAU=2*Math.PI, clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
const bearing=p=>(Math.round(Math.atan2(p.x,-p.z)*8/TAU)+8)%8
const names=['North','Northeast','East','Southeast','South','Southwest','West','Northwest']
const dist=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z)
const bucket=(x,z)=>Math.floor(x/32)+Math.floor(z/32)*100
const polar=(i,r)=>[r*Math.sin(i*TAU/8),-r*Math.cos(i*TAU/8)]
const num=n=>String(n).padStart(2,'0')
const ink='#081214',gold='#f1cb90',mint='#54ffda'
const extent=580

// Keep the same winding for every wall so overlapping pieces remain solid.
// This is the inverse of the local projection used by maze.clear.
export function footprint(w,path){
  const c=Math.cos(w.angle||0),s=Math.sin(w.angle||0),a=c*w.w/2,b=-s*w.w/2
  const u=s*w.d/2,v=c*w.d/2
  path.moveTo(w.x-a-u,w.z-b-v)
  path.lineTo(w.x+a-u,w.z+b-v)
  path.lineTo(w.x+a+u,w.z+b+v)
  path.lineTo(w.x-a+u,w.z-b+v)
  path.closePath()
}

export function makeSurvey(maze){
  const atlas=$('atlas'),canvas=atlas.querySelector('canvas'),c=canvas.getContext('2d')
  const visited=new Set(),known=new Set(),grids=new Map(),fingers=new Map()
  const moving=[],legs=[]
  // Store surveyed patches in a 4 m grid. A known objective does not
  // disclose intervening passages the player has never seen.
  const surveyed=new Set()
  const cell=(x,z)=>Math.round(x/4)+Math.round(z/4)*512
  let routeVisible=true
  let staticPlan,props,trail
  const exits=maze.exits||[maze.exit]
  const sectorButtons=$('sectorList')
  let zoom=1,cx=0,cz=0,follow=false,selected=-1,pos=maze.spawn,last,dirty=true,time=-1
  let tap,prev,cache
  // Defer canvas allocation until the chart is first requested.
  function prepare(){
    staticPlan=new Path2D();props=new Path2D();trail=new Path2D()
    for(const w of maze.walls){
      if(w.moving)moving.push(w)
      else footprint(w,staticPlan)
    }
    for(const w of maze.obstacles||[])if(w.w&&w.d&&w.h>.3)footprint(w,props)
    for(const [method,x,z] of legs)trail[method](x,z)
    legs.length=0
  }
  for(const obj of maze.cells){
    const k=bucket(obj.x,obj.z)
    if(!grids.has(k))grids.set(k,[])
    grids.get(k).push(obj)
  }
  // Reveal an objective only within sight of the player. Use the interior
  // gate, not a point beyond a sealed door, for perimeter discovery.
  function discover(p){
    function reveal(o,r=28,point=o){
      if(known.has(o))return
      const d=dist(p,point)
      if(d<r&&(d<3.6||maze.clear(p,point,.03)))known.add(o)
    }
    if(maze.radio)reveal(maze.radio)
    for(const t of maze.terminals)reveal(t,38)
    for(const h of maze.hides)reveal(h,23)
    for(const s of maze.supplies||[])if(!s.taken)reveal(s,23)
    exits.forEach((o,i)=>{
      const g=maze.exitGates?.[i]||o
      reveal(o,39,{x:g.x*.989,z:g.z*.989})
    })
  }
  function visit(p){
    if(last&&dist(p,last)<1.25)return
    last={x:p.x,z:p.z}
    const gap=prev?dist(prev,last):Infinity
    if(gap>=1.2){
      const method=gap>9?'moveTo':'lineTo'
      if(trail)trail[method](p.x,p.z)
      else legs.push([method,p.x,p.z])
      prev=last
    }
    const k=bucket(p.x,p.z)
    for(let u=-1;u<=1;u++)for(let v=-1;v<=1;v++){
      const batch=grids.get(k+u+100*v)
      if(batch)for(const a of batch)if(dist(a,p)<17)visited.add(a)
    }
    for(let dx=-4;dx<=4;dx++)for(let dz=-4;dz<=4;dz++){
      if(dx*dx+dz*dz>16)continue
      const key=cell(p.x,p.z)+dx+512*dz
      if(surveyed.has(key))continue
      const q={x:Math.round(p.x/4)*4+dx*4,z:Math.round(p.z/4)*4+dz*4}
      if(maze.clear(p,q,.02))surveyed.add(key)
    }
    discover(p)
  }
  const refresh=()=>{
    dirty=true
    if(api.visible&&cache)draw(...cache)
  }
  function recenter(){
    selected=-1;follow=true;zoom=Math.max(zoom,5);cx=pos.x;cz=pos.z;refresh()
  }
  function overview(){selected=-1;follow=false;zoom=1;cx=cz=0;refresh()}
  function select(i){
    if(i<0||i>7||!Number.isInteger(i))return overview()
    selected=i;follow=false;zoom=2.15
    ;[cx,cz]=polar(i,270)
    refresh()
  }
  function pan(x,z){
    follow=false
    cx=clamp(cx-x/zoom,-512,512);cz=clamp(cz-z/zoom,-512,512);refresh()
  }
  function scale(f,x=0,z=0){
    const old=zoom
    zoom=clamp(f*zoom,1,18)
    if(zoom===1)return overview()
    if(x||z)return pan(x*(1-zoom/old),z*(1-zoom/old))
    if(old===1)follow=true
    refresh()
  }
  const api={visit,visited,visible:false,zoom:scale,select,known,
    get viewport(){return {cx,cz,zoom,selected,follow}},
    open(v){
      api.visible=v;atlas.hidden=!v;fingers.clear();tap=null;dirty=true
      api.onToggle?.(v)
      if(v)$('fold').focus?.({preventScroll:true})
    },
    key(k){
      if(/^(Digit|Numpad)[1-8]$/.test(k)){select(Number(k.at(-1))-1);return true}
      switch(k){
        case 'Equal':case 'NumpadAdd':scale(1.4);break
        case 'Minus':case 'NumpadSubtract':scale(1/1.4);break
        case 'Digit0':case 'Numpad0':overview();break
        case 'Home':recenter();break
        case 'ArrowUp':pan(0,110);break
        case 'ArrowDown':pan(0,-110);break
        case 'ArrowLeft':pan(110,0);break
        case 'ArrowRight':pan(-110,0);break
        default:return false
      }
      return true
    },draw}
  const toggle=$('routeToggle')
  const guidance=$('surveyDirection')
  toggle.setAttribute?.('aria-describedby','surveyDirection')
  atlas.onkeydown=e=>{
    if(e.key!=='Tab')return
    const buttons=atlas.querySelectorAll('button:not(:disabled)')
    const first=buttons[0],last=buttons[buttons.length-1]
    if(e.shiftKey?document.activeElement===first:document.activeElement===last){
      e.preventDefault()
      ;(e.shiftKey?last:first).focus({preventScroll:true})
    }
  }
  function syncToggle(){
    toggle.setAttribute?.('aria-pressed',String(routeVisible&&!toggle.disabled))
    if(toggle.lastElementChild)toggle.lastElementChild.textContent=routeVisible?'On':'Off'
  }
  syncToggle()
  toggle.onclick=()=>{routeVisible=!routeVisible;syncToggle();refresh()}
  $('zoomIn').onclick=()=>scale(1.6)
  $('zoomOut').onclick=()=>scale(.625)
  $('centre').onclick=recenter
  $('overview').onclick=overview
  sectorButtons.replaceChildren?.(...names.map((name,i)=>{
    const b=document.createElement('button')
    b.textContent=num(i+1)
    b.title=name+' · '+districts[i]
    b.ariaLabel='Sector '+(i+1)+' '+name+' '+districts[i]
    b.onclick=()=>select(i)
    return b
  }))
  function pixel(e){
    const r=canvas.getBoundingClientRect()
    return {x:(e.clientX-r.left)*1160/r.width-580,z:(e.clientY-r.top)*1160/r.height-580}
  }
  canvas.onwheel=e=>{e.preventDefault();const p=pixel(e);scale(Math.exp(-e.deltaY*.0018),p.x,p.z)}
  canvas.onpointerdown=e=>{
    e.preventDefault()
    canvas.setPointerCapture(e.pointerId)
    fingers.set(e.pointerId,pixel(e))
    tap=fingers.size===1?{x:e.clientX,z:e.clientY}:null
  }
  function midpoint(){
    const [p,q]=fingers.values()
    return q?{x:(p.x+q.x)/2,z:(p.z+q.z)/2,d:Math.max(8,dist(p,q))}:p
  }
  canvas.onpointermove=e=>{
    if(!fingers.has(e.pointerId))return
    if(tap&&Math.hypot(e.clientX-tap.x,e.clientY-tap.z)<5)return
    tap=null
    const old=midpoint()
    fingers.set(e.pointerId,pixel(e))
    const cur=midpoint()
    if(cur.d)scale(cur.d/old.d,old.x,old.z)
    pan(cur.x-old.x,cur.z-old.z)
  }
  canvas.onpointerup=e=>{
    fingers.delete(e.pointerId)
    if(tap&&zoom===1){
      const p=pixel(e),r=Math.hypot(p.x,p.z)
      if(r>70&&r<572)select(bearing(p))
      else if(r<=70)recenter()
    }
    tap=null
  }
  canvas.onlostpointercapture=canvas.onpointercancel=e=>{tap=null;fingers.delete(e.pointerId)}
  const fill=(path,color)=>{c.fillStyle=color;c.fill(path)}
  const line=(path,color,width)=>{c.strokeStyle=color;c.lineWidth=width;c.stroke(path)}
  const circle=(x,y,r,color,width=0)=>{
    c.beginPath();c.arc(x,y,r,0,TAU)
    if(width){c.strokeStyle=color;c.lineWidth=width;c.stroke()}
    else{c.fillStyle=color;c.fill()}
  }
  function label(s,x,z,color,size=22){
    c.fillStyle=color;c.font='500 '+size+'px Barlow, sans-serif'
    c.textAlign='center';c.textBaseline='middle';c.fillText(s,x,z)
  }
  function plate(){
    c.fillStyle=ink;c.fillRect(-580,-580,1160,1160)
    const grid=new Path2D()
    for(let d=-560;d<580;d+=40){
      grid.moveTo(d,-580);grid.lineTo(d,580)
      grid.moveTo(-580,d);grid.lineTo(580,d)
    }
    line(grid,'#7892951f',1)
    const k=1/zoom
    circle(0,0,498,'#151f21')
    c.fillStyle='#254740';c.fillRect(-49,-49,98,98)
    for(let i=0;i<8;i++){
      const wedge=new Path2D()
      wedge.arc(0,0,498,(i-2.5)*TAU/8,(i-1.5)*TAU/8)
      wedge.arc(0,0,70,(i-1.5)*TAU/8,(i-2.5)*TAU/8,true)
      wedge.closePath()
      if(i===selected)fill(wedge,'#ad95632e')
      else if(i%2)fill(wedge,'#cde2ee06')
      const edge=new Path2D()
      edge.moveTo(...polar(i-.5,70));edge.lineTo(...polar(i-.5,505))
      c.setLineDash([6*k,6*k])
      line(edge,i===selected||(i+7)%8===selected?gold:'#ffffff63',1.8*k)
      c.setLineDash([])
    }
    // Past footsteps and a broader wash describe exploration, never a
    // generated route. Opaque walls cover that wash as gates shift.
    line(trail,'#1d6159',16)
    line(trail,'#26776a',9)
    fill(staticPlan,'#879092')
    fill(props,'#acb4af')
    line(trail,'#07191eb0',6.3*k)
    line(trail,mint,3.4*k)
    const stamped=new Set()
    for(const w of moving){
      if(Math.max(Math.abs(w.x-cx),Math.abs(w.z-cz))>extent*k+13)continue
      const leaf=new Path2D()
      footprint(w,leaf)
      const color=w.warning?'#ffdc70':w.active?'#ff673c':'#f68a5b'
      if(zoom<2.5)line(leaf,'#ee623777',3*k)
      fill(leaf,color)
      if(w.warning||w.active){
        if(stamped.has(w.drive))continue
        stamped.add(w.drive)
        const m=w.pivot||w
        circle(m.x,m.z,Math.max(10*k,8),w.warning?'#ffde7999':'#ff764daa',2*k)
        if(w.warning&&zoom>=4){
          circle(m.x,m.z-9-13*k,13*k,'#101511')
          label(Math.ceil(w.warning),m.x,m.z-9-13*k,color,21*k)
        }
      }
    }
  }
  function route(p){
    const nav=api.navigation
    const inactive=!!p.underground||nav?.enabled===false
    if(toggle.lastElementChild){
      if(toggle.disabled!==inactive){toggle.disabled=inactive;syncToggle()}
      const text=inactive||!routeVisible?'Off':nav?.distance==null?'No route':Math.ceil(nav.distance)+' m walk'
      if(toggle.lastElementChild.textContent!==text)toggle.lastElementChild.textContent=text
    }
    const message=p.underground?'Return to the ladder to leave':inactive?'Enable guidance in Settings':
      !routeVisible?'Route hidden':!nav?.turn?'Explore to chart passages':
      /refuge/i.test(nav.turn)?nav.turn:nav.label+' · '+nav.turn
    if(guidance&&guidance.textContent!==message)guidance.textContent=message
    if(!routeVisible||inactive||!nav?.path?.length)return
    const stroke=new Path2D()
    let a=p,drawing=false
    // Stop at the first unexplored patch. Detached lines on the far
    // side of an unknown passage would give away its destination.
    surveyedRoute:for(const b of nav.path){
      const steps=Math.max(1,Math.ceil(dist(a,b)/1.5))
      for(let j=0;j<=steps;j++){
        const u=j/steps,x=a.x+(b.x-a.x)*u,z=a.z+(b.z-a.z)*u
        if(!surveyed.has(cell(x,z)))break surveyedRoute
        if(drawing)stroke.lineTo(x,z)
        else stroke.moveTo(x,z)
        drawing=true
      }
      a=b
    }
    c.setLineDash([9/zoom,8/zoom])
    line(stroke,ink,7/zoom)
    line(stroke,nav.refuge?'#8ddcfc':gold,4.2/zoom)
    c.setLineDash([])
  }
  function icons(p,active,marks){
    const k=1/zoom
    function symbol(o,angle,paint){
      if(Math.max(Math.abs(o.x-cx),Math.abs(o.z-cz))>600*k)return
      c.save();c.translate(o.x,o.z);c.scale(k,k)
      // Separate a discovered point from the player when symbols overlap.
      if(o!==p&&dist(o,p)<41*k){
        const dx=o.x>=p.x?32:-32,dz=o.z>p.z?32:-32
        c.beginPath();c.moveTo(0,0);c.lineTo(dx,dz);c.strokeStyle='#e4e7d8';c.lineWidth=2;c.stroke()
        c.translate(dx,dz)
      }
      c.rotate(angle);paint();c.restore()
    }
    function badge(points,color){
      const path=new Path2D()
      for(const [x,y] of points)path.lineTo(x,y)
      path.closePath()
      line(path,ink,6);fill(path,color)
    }
    if(maze.radio&&known.has(maze.radio))symbol(maze.radio,0,()=>{circle(0,0,14,ink);label('RX',0,0,gold,18)})
    for(const t of maze.hides)if(known.has(t))symbol(t,0,()=>{
      c.fillStyle=ink;c.fillRect(-13,-13,26,26)
      c.strokeStyle='#8ddcfc';c.lineWidth=4;c.strokeRect(-9,-9,18,18)
    })
    for(const s of maze.supplies||[])if(known.has(s)&&!s.taken)symbol(s,0,()=>{
      circle(0,0,15,ink);c.fillStyle='#edf3f5';c.fillRect(-10,-3,20,6);c.fillRect(-3,-10,6,20)
      if(zoom>3){
        c.fillStyle=ink;c.fillRect(-33,15,66,22)
        label(({cell:'CELL',med:'MED',stone:'STONE'})[s.type]||'KIT',0,25,'#f4f4ed',18)
      }
    })
    for(const t of marks)symbol(t,-(t.obj?.rotation.y||0),()=>badge([[-10,8],[0,-11],[10,8],[0,3]],'#fff6c8'))
    for(const t of exits)if(known.has(t))symbol(t,0,()=>{
      const available=(maze.activeExit==null||t===maze.exits[maze.activeExit])&&active.size===maze.terminals.length&&maze.cycle?.canEscape!==false
      badge([[0,-18],[17,13],[-17,13]],available?'#bfec98':'#a2abb0')
      if(!available)label('×',0,2,ink,22)
    })
    maze.terminals.forEach((t,i)=>{
      const lit=active.has(i)
      if(lit||known.has(t))symbol(t,0,()=>{
        badge([[0,-22],[21,0],[0,22],[-21,0]],lit?mint:'#ffd282')
        label(lit?'✓':i+1,0,0,ink,23)
      })
    })
    symbol(p,-(p.yaw||0),()=>{
      const cone=c.createRadialGradient(0,0,7,0,0,70)
      cone.addColorStop(0,'#68ffda9e');cone.addColorStop(1,'#68ffda00')
      c.beginPath();c.moveTo(0,0);c.arc(0,0,70,-2.2,-.94);c.fillStyle=cone;c.fill()
      circle(0,0,23,'#081817dc');circle(0,0,24,mint,2.3)
      badge([[0,-19],[13,13],[0,8],[-13,13]],'#ffffff')
    })
  }
  function compass(){
    const compact=canvas.clientWidth<520
    if(zoom===1){
      const ticks=new Path2D()
      for(let j=0;j<144;j++){
        ticks.moveTo(...polar(j/18,508))
        ticks.lineTo(...polar(j/18,j%9===0?526:514))
      }
      line(ticks,'#92a29b9e',1.3)
      for(let i=0;i<8;i++){
        const [x,z]=polar(i,546)
        if(i===2||i===6){
          label(names[i],x*.98,z-16,'#e0e6e4',compact?32:29)
          label(num(i+1),x,z+16,'#c7d1cf',compact?29:24)
        }else label(num(i+1)+'  '+names[i],x,z,i?'#dfe6e4':gold,compact?35:28)
      }
    }else{
      circle(504,-505,51,'#071415e8')
      circle(504,-505,51,'#aab7b1aa',1.5)
      label('North',504,-530,gold,24)
      c.beginPath();c.moveTo(504,-515);c.lineTo(516,-481);c.lineTo(504,-489);c.lineTo(492,-481);c.fillStyle=gold;c.fill()
    }
    const m=[100,50,25,10,5].find(x=>x*zoom<165)||5
    c.fillStyle='#081214df';c.fillRect(-562,493,197,68);c.fillRect(425,493,139,68)
    c.fillStyle='#d2d9d6';c.fillRect(-543,543,m*zoom,3)
    c.fillRect(-543,537,3,9);c.fillRect(-546+m*zoom,537,3,9)
    label(m+' m',-543+m*zoom/2,516,'#d2d9d6',24)
    label(zoom.toFixed(1)+'×',500,527,'#d2d9d6',28)
  }
  function status(p){
    const region=bearing(p),home=Math.max(Math.abs(p.x),Math.abs(p.z))<maze.radius
    const set=(id,text)=>{if($(id).textContent!==text)$(id).textContent=text}
    set('district',p.underground?'Refuge':home?'The clearing':num(region+1)+' · '+districts[region])
    const heading=(Math.round(-(p.yaw||0)*360/TAU)%360+360)%360
    set('chartCoords','Facing '+names[Math.round(heading/45)%8]+' · '+heading+'°')
    set('surveyCount',visited.size+' / '+maze.cells.length+' areas surveyed')
    const meter=atlas.querySelector('.chartRule b')
    meter.style.width=(100*visited.size/maze.cells.length)+'%'
    const cycle=maze.cycle
    let status='Time is running'
    if(cycle){
      const s=Math.ceil(cycle.remaining)
      status='Day '+num(cycle.day)+' · '+(cycle.phase==='day'?'daylight':cycle.phase)+(Number.isFinite(s)?' · '+num(Math.floor(s/60))+':'+num(s%60):'')
    }
    set('surveyClock',status)
    for(const [i,b] of [...sectorButtons.children].entries())b.ariaPressed=String(i===selected)
    $('centre').ariaPressed=String(follow)
    $('overview').ariaPressed=String(zoom===1)
  }
  function draw(p,active=new Set(),marks=[]){
    if(!staticPlan)prepare()
    pos=p;cache=[p,active,marks]
    if(!dirty&&maze.time>=time&&maze.time-time<.06)return
    time=maze.time;dirty=false
    if(follow){cx=p.x;cz=p.z}
    const r=canvas.width/1160
    c.setTransform(r,0,0,r,580*r,580*r)
    c.lineJoin=c.lineCap='round'
    c.save();c.scale(zoom,zoom);c.translate(-cx,-cz)
    plate()
    route(p)
    icons(p,active,marks)
    c.restore()
    compass()
    status(p)
  }
  return api
}
