// Two paired sensors are fixed to the channels of the original maze drives.
// A circuit closes only after a continuous passage through the centre beam.
const {sin,cos,hypot,PI,abs}=Math
const distance=(a,b)=>hypot(a.x-b.x,a.z-b.z)

export function createInterlock(maze,s,completed,tip,play){
  const rotor=maze.walls.find(w=>w.kind==='rotate'&&w.band===0)
  const press=maze.walls.find(w=>w.kind==='compress'&&w.band===2&&w.pivot.x===0)
  function route(drive,label,angle,reach,release){
    const {pivot,kind}=drive
    const dx=sin(angle),dz=cos(angle)
    const mark=u=>({x:pivot.x+u*dx,z:pivot.z+u*dz})
    const entry=mark(reach),exit=mark(-reach)
    return {drive,kind,entry,exit,label,angle,pivot,dx,dz,reach,release,
      crossing:false,seen:false,green:false,last:null}
  }
  const routes=[route(rotor,'Rotor crossing',rotor.anchor.angle,7.65,5.1),
                route(press,'Compression crossing',press.anchor.angle-PI/2,9,6.62)]
  const current=()=>routes.find(r=>!completed.has(r.kind))
  const ready=r=>!r.drive.active&&!r.drive.warning&&maze.clear(r.entry,r.exit,1.05)
  function challenge(){
    const r=current()
    if(!r)return null
    const {entry,exit,kind,label,crossing}=r
    const close=distance(s.p,entry)<2.15
    const name=kind==='rotate'?'rotor':'pressure plates'
    return {kind,label,entry,exit,crossing,target:crossing?exit:entry,
      objective:crossing?'Run straight through the '+name+' to the far stripe':
        close?'Stay on the stripe until the lamps turn green':'Reach the striped pad by the '+name,
      hint:'Stand on the near stripe. When the lamps turn green, sprint between them to the stripe on the far side. A detour will not trip both beams.'}
  }
  function reset(r){
    r.crossing=false;r.seen=false;r.last=null
  }
  function update(){
    const r=current()
    if(!r)return
    const p=s.p
    r.green=ready(r)
    if(p.underground||p.climbing||p.hidden||s.free){
      reset(r);return
    }
    const x=p.x-r.pivot.x,z=p.z-r.pivot.z
    const along=x*r.dx+z*r.dz,side=x*r.dz-z*r.dx
    if(!r.crossing){
      if(!r.green||distance(p,r.entry)>2.15)return
      r.crossing=true
      tip('Green   ·   Run straight through the '+(r.kind==='rotate'?'rotor':'press'),2.6)
    }
    // A wrong turn, a retreat, an off-camera teleport, or a missed window
    // releases only this circuit. The upstream circuit remains latched.
    if(abs(side)>2.9||along>r.reach+2.3||r.last&&distance(p,r.last)>1.85||
       !r.green&&!r.seen&&along>r.reach-2.3||
       !r.seen&&r.drive.active&&!maze.clear(r.entry,r.exit,.65)){
      reset(r);return
    }
    r.last={x:p.x,z:p.z}
    if(abs(along)<1&&maze.clear(p,p,.32))r.seen=true
    if(r.seen&&along<=-r.release){
      completed.add(r.kind)
      reset(r)
      play('terminal',r.exit)
      tip(r.kind==='rotate'?'Rotor passed   ·   Find the pressure plates':'Press passed   ·   Reach the first signal',3)
    }
  }
  return {routes,challenge,update,ready:kind=>{
    const route=routes.find(r=>r.kind===kind)
    return !!route&&ready(route)
  }}
}

// Rank Machinery sites by route length from the ruins to the inlet. The
// permanently open graph is stable across all phases of the moving maze.
export function pumpController(maze,sites,ruins,inlet){
  if(!sites.length)throw Error('No safe capacitor site')
  const cells=maze.cells
  const near=p=>cells.reduce((a,b)=>distance(a,p)<=distance(b,p)?a:b).id
  const links=cells.map(()=>[])
  function link(i,j){
    const d=distance(cells[i],cells[j])
    links[i].push([j,d]);links[j].push([i,d])
  }
  for(const [i,j] of maze.bypass)link(i,j)
  // Courtyard doors have opened permanently by the time this task is live
  // if approached. Include their travel cost to account for the shortcut.
  const doors=cells.filter(c=>c.band===-1)
  for(let i=0;i<doors.length;i++)for(let j=0;j<i;j++)link(doors[i].id,doors[j].id)
  function costs(from){
    const cost=new Float64Array(cells.length).fill(Infinity)
    const queue=[near(from)]
    cost[queue[0]]=0
    for(let n=0;n<queue.length;n++){
      const i=queue[n]
      for(const [j,d] of links[i])if(cost[i]+d<cost[j]){
        cost[j]=cost[i]+d;queue.push(j)
      }
    }
    return cost
  }
  const a=costs(ruins),b=costs(inlet)
  let selected=sites[0],best=Infinity
  for(const site of sites){
    const cost=a[site.cell]+b[site.cell]
    if(cost<best){selected=site;best=cost}
  }
  return selected
}
