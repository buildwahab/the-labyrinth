import {orbit} from './orbit.js'
// x/z world space, metres. Positive angles turn local +X towards -Z.
const point = (x,z) => ({x,z})
const dist2 = (a,b) => (a.x-b.x)**2 + (a.z-b.z)**2
const clamp = (v,min,max) => Math.max(min,Math.min(max,v))
const ease = t => t*t*(3-2*t)
const NAV = 1.05
function wall(x,z,w,d,h,angle=0,kind='wall'){
  return {x,z,w,d,h,angle,kind,moving:kind!=='wall',active:false}
}

// Slide against the nearest feature of the wall footprint, including rounded
// corner contacts. Handle centres carried inside by a changing transform too.
function separate(p,r,w,steer=false) {
  const dx=p.x-w.x, dz=p.z-w.z
  if (Math.max(Math.abs(dx),Math.abs(dz)) > (w.w+w.d)*.5+r) return false
  const a=w.angle||0,c=Math.cos(a),s=Math.sin(a), u=w.w/2,v=w.d/2
  const x=c*dx-s*dz, z=s*dx+c*dz
  let nx=x-clamp(x,-u,u),nz=z-clamp(z,-v,v)
  const l2=nx*nx+nz*nz
  if(l2>=r*r-1e-10) return false
  if(l2>1e-16){
    const scale=r/Math.sqrt(l2)-1
    nx*=scale
    nz*=scale
  } else if(u-Math.abs(x)<v-Math.abs(z)){
    nx=(x<0?-1:1)*(u+r)-x
  } else {
    nz=(z<0?-1:1)*(v+r)-z
  }
  // A moving panel carries the actor along its surface towards the
  // nearest free edge. Begin the ejection while the gap still fits the actor.
  if(steer && w.active){
    if(w.kind==='rotate'){
      const turn=a-w.anchor.angle
      if(Math.abs(turn)>.48 && nz>0) nx-=Math.sign(turn)*Math.min(.19,nz*1.8)
    } else if(Math.abs(nx)>Math.abs(nz)){
      nz+=(z<0?-1:1)*Math.min(.19,Math.abs(nx)*1.1)
    }
  }
  p.x+=c*nx+s*nz
  p.z+=c*nz-s*nx
  return true
}

// Swept-radius slab test in each block's local axes. A ray
// with explicit heights can see over equipment but never through pylons.
function blocks(a,b,r,w){
  const px=a.x-w.x,pz=a.z-w.z, dx=b.x-a.x,dz=b.z-a.z
  const limit=(w.w+w.d)*.5+r
  if(Math.abs(px+dx*.5)>limit+Math.abs(dx*.5) ||
     Math.abs(pz+dz*.5)>limit+Math.abs(dz*.5)) return false
  const angle=w.angle||0, c=Math.cos(angle),s=Math.sin(angle)
  let enter=0,leave=1
  const clip=(o,d,h)=>{
    if(Math.abs(d)<1e-10) return Math.abs(o)<=h
    const t1=(-h-o)/d,t2=(h-o)/d
    enter=Math.max(enter,Math.min(t1,t2))
    leave=Math.min(leave,Math.max(t1,t2))
    return enter<=leave
  }
  const x=c*px-s*pz,z=s*px+c*pz,vx=c*dx-s*dz,vz=s*dx+c*dz
  const u=w.w/2,v=w.d/2
  if(!clip(x,vx,u+r) || !clip(z,vz,v+r)) return false
  if(a.y!=null && b.y!=null && !clip(a.y-(w.y||0)-w.h/2,b.y-a.y,w.h/2)) return false
  if(r===0) return true
  // A segment wholly inside one square endcap may still miss the
  // rounded Minkowski corner, e.g. while sliding along a jamb.
  const x1=x+vx*enter,x2=x+vx*leave,z1=z+vz*enter,z2=z+vz*leave
  const i=x1>u && x2>u ? 1 : x1<-u && x2<-u ? -1 : 0
  const j=z1>v && z2>v ? 1 : z1<-v && z2<-v ? -1 : 0
  if(!i || !j) return true
  const ox=x-i*u,oz=z-j*v
  const t=clamp(-(ox*vx+oz*vz)/(vx*vx+vz*vz||1),enter,leave)
  return (ox+vx*t)**2+(oz+vz*t)**2<=r*r
}

// A shutter travels along its jamb or pivots into a recess. For pivoting
// shutters the offset follows the projected blade half-width. This leaves
// the centreline free when the blade stands perpendicular to the wall.
function actuator(panel,side,travel,spacing) {
  const {x,z,angle}=panel, c=Math.cos(angle),s=Math.sin(angle)
  panel.anchor={x,z,angle}
  const shift=panel.kind==='gate'||panel.kind==='exit'?side*panel.w/2:0
  const a=point(x-c*shift-spacing*s,z+s*shift-spacing*c)
  const b=point(x-c*shift+spacing*s,z+s*shift+spacing*c)
  let open=false
  return (maze,t)=>{
    const k=ease(clamp(t,0,1))
    panel.active=t>0 && t<1
    let offset=travel*k
    if(panel.kind==='rotate'){
      const turn=k*Math.PI/2
      panel.angle=angle+side*turn
      offset=Math.max(0,travel-(panel.w*Math.cos(turn)+panel.d*Math.sin(turn))/2)
    }
    panel.x=x+c*offset*side
    panel.z=z-s*offset*side
    const clear=!blocks(a,b,NAV,panel)
    if(clear!==open) maze.revision++
    open=clear
    return clear
  }
}

function cycle(panel,side,travel,spacing,period,offset,duration){
  const drive=actuator(panel,side,travel,spacing)
  return maze=>{
    const phase=((maze.time-offset)%period+period)%period
    return drive(maze,Math.min(phase,period/2+duration-phase)/duration)
  }
}

function surveyCorridor(){
  const walls=[], cells=[]
  for(let z=6;z>=-54;z-=12){
    walls.push(wall(-6,z,4,12,44),wall(6,z,4,12,44))
    cells.push(point(0,z))
  }
  const slide=wall(0,-20,8.2,2.5,42,0,'slide')
  const advance=cycle(slide,1,8.2,6,20,1,5)
  walls.push(wall(0,-60,16,4,44),wall(0,14,16,4,44),slide)
  return {
    slice:true,walls,cells,size:12,radius:0,spawn:point(0,5),enemySpawn:point(0,-7),
    center:point(0,0),gate:point(0,-20),exit:point(0,-54),terminals:[],hides:[],patrol:cells,
    bounds:{minX:-8,maxX:8,minZ:-60,maxZ:14},
    update(dt){
      this.time+=dt
      this.open=advance(this)
    }
  }
}

// Make a local visibility graph from walkable centres and obstacle corners.
// Geometry that moves is excluded at bake time, then tested at its *current*
// transform during the search so a queued path never cuts a rotating blade.
function navigation(maze) {
  const free=(a,b)=>maze.staticClear(a,b,NAV)
  const reach2=(maze.size*1.55)**2
  let count=-1, nodes, links, cost, prev
  const open=new Set()
  maze.preparePaths=()=>{if(count!==maze.obstacles.length)rebuild()}

  function rebuild(){
    count=maze.obstacles.length
    const candidates=[...maze.cells,...(maze.exits||[maze.exit])]
    if(maze.radius){
      for(let z=-maze.radius+maze.size/2;z<maze.radius;z+=maze.size)
        for(let x=-maze.radius+maze.size/2;x<maze.radius;x+=maze.size) candidates.push(point(x,z))
    }
    for(const w of maze.obstacles){
      if(Math.hypot(w.x,w.z)>75 && !w.navigation)continue
      const c=Math.cos(w.angle||0), s=Math.sin(w.angle||0)
      for(const i of [-1,1]) for(const j of [-1,1]){
        const x=i*(w.w/2+NAV+.02),z=j*(w.d/2+NAV+.02)
        candidates.push(point(w.x+c*x+s*z,w.z+c*z-s*x))
      }
    }
    nodes=candidates.filter(n=>free(n,n))
    links=nodes.map(()=>[])
    cost=new Float64Array(nodes.length)
    prev=new Int32Array(nodes.length)
    for(let i=0;i<nodes.length;i++) for(let j=0;j<i;j++){
      const d2=dist2(nodes[i],nodes[j])
      if(d2>reach2 || d2===0 || !free(nodes[i],nodes[j])) continue
      links[i].push([j,Math.sqrt(d2)])
      links[j].push([i,Math.sqrt(d2)])
    }
  }

  // Targets such as a crouching player hugging a wall can fit narrower
  // spaces than a Sentinel. Find the nearest larger clearance to investigate.
  function stand(p){
    const n=point(p.x,p.z)
    if(!maze.clear(n,n,NAV)) maze.move(n,0,0,NAV+.02,0,false)
    return n
  }

  return (a,b)=>{
    const from=stand(a),to=stand(b)
    if(maze.clear(from,to,NAV)) return [to]
    if(count!==maze.obstacles.length) rebuild()
    cost.fill(Infinity);prev.fill(-1);open.clear()
    for(let i=0;i<nodes.length;i++){
      const d2=dist2(from,nodes[i])
      if(d2<=reach2 && maze.clear(from,nodes[i],NAV)){
        open.add(i)
        cost[i]=Math.sqrt(d2)
      }
    }
    while(open.size){
      let i, best=Infinity
      for(const id of open){
        const f=cost[id]+Math.sqrt(dist2(nodes[id],to))
        if(f<best){best=f;i=id}
      }
      open.delete(i)
      if(dist2(nodes[i],to)<=reach2 && maze.clear(nodes[i],to,NAV)){
        const reverse=[to]
        for(let j=i;j!==-1;j=prev[j]){
          const n=nodes[j]
          if(dist2(n,reverse.at(-1))>.0001 && dist2(n,from)>.0001)
            reverse.push(point(n.x,n.z))
        }
        // String pulling avoids unnecessary stops at cell centres.
        const path=[]
        let last=from
        for(let j=reverse.length-1;j>=0;j--){
          if(j>0 && maze.clear(last,reverse[j-1],NAV)) continue
          path.push(last=reverse[j])
        }
        return path
      }
      for(const [j,d] of links[i]){
        if(cost[i]+d>=cost[j] || !maze.dynamicClear(nodes[i],nodes[j],NAV)) continue
        cost[j]=cost[i]+d
        prev[j]=i
        open.add(j)
      }
    }
    return []
  }
}

function randomStream(seed) {
  // FNV-1a seed mixing, then Mulberry32. Keep layout independent of art RNG.
  let state=2166136261
  for(const ch of String(seed)) state=Math.imul(state^ch.codePointAt(0),16777619)
  return ()=>{
    let t=state=(state+0x6d2b79f5)|0
    t=Math.imul(t^t>>>15,t|1)
    t^=t+Math.imul(t^t>>>7,t|61)
    return ((t^t>>>14)>>>0)/4294967296
  }
}

/**
 * Deterministic collision and navigation model shared by player, Sentinel,
 * renderer and survey map. Update once per physics step before actor movement.
 * Register stationary scenery in obstacles before requesting the first path.
 * Move modifies x and z in place, including when an actor is standing still.
 * Reset preserves all panel and obstacle references held by the renderer.
 *
 * The optional corridor is the original visual study and QA fixture.
 */
export function createMaze(seedString,mode,slice=false){
  const campaign=!slice&&['story','quick','nightmare','daily'].includes(mode)
  const maze = slice ? surveyCorridor() : orbit(randomStream(seedString),mode==='nightmare',campaign,mode==='quick')
  Object.assign(maze,{seed:seedString,mode,campaign,activeExit:campaign?0:mode==='endless'?-1:null})
  if(campaign)maze.radio={x:1.1,z:-19.6}
  maze.obstacles=[]
  maze.time=0
  maze.revision=0

  // A fixed hash covers full swept bounds for moving leaves. Narrow-phase
  // queries always use the current transform, including between path requests.
  const bins=new Map()
  let indexed=0
  const bucket=x=>Math.floor(x/24)
  function insert(w){
    const p=w.pivot||w.anchor||w
    const r=w.moving?17:Math.hypot(w.w,w.d)*.5
    for(let i=bucket(p.x-r);i<=bucket(p.x+r);i++)for(let j=bucket(p.z-r);j<=bucket(p.z+r);j++){
      const k=i+1024*j
      if(!bins.has(k))bins.set(k,[])
      bins.get(k).push(w)
    }
  }
  function sync(){
    if(indexed>maze.obstacles.length){
      indexed=0;bins.clear();maze.walls.forEach(insert)
    }
    while(indexed<maze.obstacles.length)insert(maze.obstacles[indexed++])
  }
  maze.walls.forEach(insert)
  function test(a,b,r,filter){
    sync()
    const i0=bucket(Math.min(a.x,b.x)-r),i1=bucket(Math.max(a.x,b.x)+r)
    const j0=bucket(Math.min(a.z,b.z)-r),j1=bucket(Math.max(a.z,b.z)+r)
    for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++){
      const bin=bins.get(i+1024*j)
      if(bin)for(const w of bin){
        if(filter!==null && !!w.moving!==filter)continue
        if(blocks(a,b,r,w))return false
      }
    }
    return true
  }
  maze.staticClear=(a,b,r=0)=>test(a,b,r,false)
  maze.dynamicClear=(a,b,r=0)=>test(a,b,r,true)
  maze.clear=(a,b,r=0)=>test(a,b,r,null)
  const nearbySet=new Set(),movementWalls=[]
  maze.nearby=(p,r=12,out=[])=>{
    sync()
    const set=nearbySet
    set.clear()
    out.length=0
    for(let i=bucket(p.x-r);i<=bucket(p.x+r);i++)for(let j=bucket(p.z-r);j<=bucket(p.z+r);j++){
      const bin=bins.get(i+1024*j)
      if(bin)for(const w of bin)if(dist2(w,p)<=(r+Math.hypot(w.w,w.d)*.5)**2)set.add(w)
    }
    for(const w of set)out.push(w)
    return out
  }

  // A rotating leaf against a nearly parallel wall can pinch an actor
  // into an acute wedge. In the exceptional case where the iterative
  // solver stalls, find the nearest unoccupied pocket around the contact.
  function unpin(p,r,footY){
    const q=point(0,0)
    const blockers=maze.nearby(p,r+8).filter(w=>(w.y||0)+w.h>footY+.001 && (w.y||0)<footY+1.75)
    for(let d=.12;d<8;d+=.12){
      for(let i=0;i<24;i++){
        q.x=p.x+d*Math.cos(i*Math.PI/12)
        q.z=p.z+d*Math.sin(i*Math.PI/12)
        if(blockers.some(w=>blocks(q,q,r,w))) continue
        p.x=q.x
        p.z=q.z
        return
      }
    }
  }

  // A runner who crosses the outer doors without reaching the extraction
  // marker before dark must not spend the night in a sealed exit bay.
  // Return to a free point on the maze side and leave all four doors shut.
  maze.returnFromBay=(p,r=.335)=>{
    if(!maze.cycle?.night||p.underground||p.hidden)return false
    const eastWest=Math.abs(p.x)>Math.abs(p.z)
    const depth=eastWest?p.x:p.z,offset=eastWest?p.z:p.x
    if(Math.abs(depth)<494-1.5-r+.01||Math.abs(offset)>5.75||Math.abs(depth)>517)return false
    if(maze.exits.includes(p)||maze.exitGates.includes(p))return false
    const inward=Math.sign(depth)
    for(const [distance,side] of [[490.5,clamp(offset,-2.75,2.75)],[488,0],[484,0]]){
      const q=eastWest?point(inward*distance,side):point(side,inward*distance)
      if(!maze.clear(q,q,r+.01))continue
      p.x=q.x;p.z=q.z
      return true
    }
    return false
  }
  const carried=new WeakMap()
  maze.move=(p,dx,dz,r,footY=0,actor=true)=>{
    if(actor&&maze.cycle?.night)maze.returnFromBay(p,r)
    const count=Math.max(1,Math.ceil(Math.hypot(dx,dz)/Math.max(.25,r)))
    for(let i=0;i<count;i++){
      p.x+=dx/count
      p.z+=dz/count
      const nearby=maze.nearby(p,r+6,movementWalls)
      if(actor&&maze.signalOccupancy)for(const w of nearby)if(w.kind==='compress'){
        const c=Math.cos(w.angle),s=Math.sin(w.angle),x=p.x-w.pivot.x,z=p.z-w.pivot.z
        const along=c*x-s*z
        if(Math.abs(along)>=6+r+.18 || Math.abs(s*x+c*z)>=4.5)continue
        maze.signalOccupancy(w,r)
        // Motion is applied once per physics step even if the player code
        // subdivides its movement, and always towards the nearer opening.
        if(w.carry>0 && carried.get(p)!==maze.time){
          const step=(along<0?-1:1)*w.carry
          p.x+=c*step
          p.z-=s*step
          carried.set(p,maze.time)
        }
      }
      let pushedBy=null
      for(let pass=0;pass<12;pass++){
        let hit=false
        for (const w of nearby) if((w.y||0)+w.h>footY+.001 && (w.y||0)<footY+1.75 && separate(p,r,w,pass===0)) {
          if(w.moving) pushedBy=w
          hit=true
        }
        if(!hit) break
        if(pass===11) unpin(p,r,footY)
        // If a closing panel and its jamb pinch a disc from opposite
        // sides, normal projection oscillates. Expel to the nearer face.
        if(pass===4 && pushedBy){
          const w=pushedBy,c=Math.cos(w.angle),s=Math.sin(w.angle)
          const z=s*(p.x-w.x)+c*(p.z-w.z)
          const d=(z<0?-1:1)*(w.d/2+r+.002)-z
          p.x+=s*d
          p.z+=c*d
        }
      }
    }
    return p
  }
  maze.path=navigation(maze)
  if(slice) maze.reset=function(){this.time=0;this.update(0);this.revision=0}
  maze.reset()
  return maze
}
