// Field cases sit just off the centre of a traversable cell. Distribute resources
// deterministically. The player must approach and collect each case.
export function seedStock(maze){
  const stock=[]
  const add=(x,z,type)=>stock.push({x,z,type,taken:false})
  add(1.2,-27,'cell')
  add(-1.2,29,'stone')
  const scarce=maze.mode==='nightmare'
  const lean=maze.campaign||maze.mode==='endless'
  if(!scarce&&!lean){
    add(30,-1,'med')
    add(-29,1,'cell')
  }
  // Relay aprons offer a kit to runners with space in their pack.
  if(maze.campaign&&maze.mode!=='quick'){
    for(const t of maze.terminals){
      const site=maze.cells.reduce((a,c)=>Math.hypot(c.x-t.x,c.z-t.z)<Math.hypot(a.x-t.x,a.z-t.z)?c:a)
      if(maze.clear(site,site,.58))add(site.x,site.z,'med')
    }
  }
  const fixed=[...maze.terminals,...maze.hides,...maze.gates]
  for(const c of maze.cells){
    if(c.band<0||c.id%(scarce?49:lean?31:11)!==3||fixed.some(a=>Math.hypot(c.x-a.x,c.z-a.z)<8))continue
    const x=c.x+2.1*Math.cos(c.angle),z=c.z+2.1*Math.sin(c.angle)
    if(maze.clear(c,{x,z},.68))add(x,z,['med','stone','cell','cell','med'][c.id%5])
  }
  maze.supplies=stock
  return stock
}
export function stockpile(scene,maze,tools){
  const {group,batch,steel,rust,black,color}=tools
  const stock=seedStock(maze)
  const prototypes={}
  for(const type of ['med','stone','cell']){
    const g=group(scene,{x:0,z:0}),{box,pipe,finish}=batch(g)
    const stripe=color({med:0xff674b,cell:0x70ebda,stone:0xe8bd76}[type])
    box(black,0,.185,0,.65,.31,.43,.04)
    box(steel,0,.34,0,.68,.105,.46,.03)
    for(const sign of [-1,1]){
      box(rust,sign*.212,.21,0,.065,.38,.474,.009)
      box(black,sign*.105,.43,0,.036,.1,.035)
      box(stripe,sign*.212,.32,0,.045,.12,.486)
      box(stripe,0,.17,sign*.219,.138,.044,.012)
      if(type==='med')box(stripe,0,.17,sign*.222,.045,.14,.012)
      if(type==='cell')box(stripe,0,.225,sign*.22,.138,.02,.012)
    }
    pipe(black,0,.48,0,.023,.24,0,Math.PI/2)
    box(stripe,0,.4,.139,.164,.012,.025)
    if(type==='med')box(stripe,0,.401,.139,.025,.012,.135)
    finish()
    g.removeFromParent()
    prototypes[type]=g
  }
  const models=stock.map(o=>{
    const g=prototypes[o.type].clone()
    g.position.set(o.x,.012,o.z)
    g.rotation.y=Math.atan2(o.x,o.z)+.15
    g.name='Field cache · '+o.type
    scene.add(g)
    return g
  })
  return camera=>{
    for(let i=0;i<stock.length;i++){
      const o=stock[i]
      models[i].visible=!o.taken && (o.x-camera.position.x)**2+(o.z-camera.position.z)**2<42**2
    }
  }
}
