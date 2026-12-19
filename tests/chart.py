"""Test the game's live field survey. Set CHART_SHOTS to save browser captures."""
from browser import *

with sync_playwright() as p:
 page=open_game(p,'api=gl&q=0&fast&seed=DELTA',1280,800)
 page.set_default_timeout(60000)
 errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 ev=page.evaluate
 def shot(name):
  if os.getenv('CHART_SHOTS'):
   dest=Path(os.environ['CHART_SHOTS'])
   dest.mkdir(parents=True,exist_ok=True)
   page.screenshot(path=str(dest/(name+'.png')))
 page.click('#start')
 page.keyboard.press('e')
 page.keyboard.press('m')
 ev('lab.advance(.15,null,true)')
 page.wait_for_selector('#atlas')
 shot('overview')
 assert ev('lab.world.maze.terminals.every(t=>!lab.run.survey.known.has(t))')
 # Validate every drawn polygon against independent local-space probes
 # at both sides of all four panel edges, including mid-stroke samples.
 print(ev("""async()=>{
   const {footprint}=await import('./src/survey.js')
   const {createMaze}=await import('./src/maze.js')
   const ctx=document.createElement('canvas').getContext('2d')
   let shapes=0, probes=0, occupancy=0
   for(const seed of ['DELTA','STUDY']){
     const maze=createMaze(seed,'nightmare')
     for(const t of [0,3,4,4.3,7,9]){
       maze.update(t,true,maze.gate)
       const union=new Path2D()
       for(const w of maze.walls){
         footprint(w,union)
         if(t&&!w.moving)continue
         const path=new Path2D()
         footprint(w,path)
         shapes++
         for(const s of [-1,1])for(const offset of [-.15,.15]){
           for(const [a,b] of [[s*(w.w/2+offset),0],[0,s*(w.d/2+offset)]]){
             const x=w.x+a*Math.cos(w.angle)+b*Math.sin(w.angle)
             const z=w.z-a*Math.sin(w.angle)+b*Math.cos(w.angle)
             if(ctx.isPointInPath(path,x,z)!==(offset<0))throw Error('Footprint mismatch')
             probes++
           }
         }
       }
       // Check the combined chart against actual physics. Include free
       // passages, overlapping corners and the machinery, at each time.
       for(let i=0;i<400;i++){
         const angle=i*2.399963229728653
         const r=Math.sqrt((i+.25)/400)*501
         const q={x:r*Math.cos(angle),z:r*Math.sin(angle)}
         if(ctx.isPointInPath(union,q.x,q.z)===maze.clear(q,q))
           throw Error('Map and collision disagree at '+JSON.stringify(q))
         occupancy++
       }
     }
   }
   return {shapes,probes,occupancy}
 }"""),flush=True)
 for i in range(8):
  page.locator('#sectorList button').nth(i).click()
  assert ev('lab.run.survey.viewport.selected')==i
  assert ev('lab.run.survey.viewport.zoom>2')
 shot('sector')
 page.keyboard.press('0')
 page.keyboard.press('1')
 assert ev('lab.run.survey.viewport.selected===0')
 page.click('#overview')
 assert ev('lab.run.survey.viewport.zoom===1')
 ev("""()=>{
   const {p,survey}=lab.run
   const m=lab.world.maze
   m.update(7,false,m.gate,false,m.cycle)
   for(let z=-15;z>=-80;z-=1.5)survey.visit({x:0,z})
   Object.assign(p,{x:0,z:-80})
   survey.draw(p,lab.run.active,lab.world.props.marks)
 }""")
 page.click('#centre')
 page.click('#zoomIn')
 shot('detail')
 assert ev('lab.run.survey.viewport.follow')
 ev("""()=>{
   const {p,survey}=lab.run
   const m=lab.world.maze
   Object.assign(p,m.terminals[0])
   survey.visit(p)
   m.update(.12,false,p,false,m.cycle)
   survey.draw(p,lab.run.active,[])
 }""")
 assert ev('lab.run.survey.known.has(lab.world.maze.terminals[0])')
 page.click('#overview')
 # Check phone landscape geometry under the actual mobile styles.
 ev("document.documentElement.classList.add('mobile','playing')")
 for w,h in [(844,390),(667,375),(568,320),(740,360)]:
  page.set_viewport_size(dict(width=w,height=h))
  shot('phone'+str(w))
  assert ev("""()=>{
    const a=document.querySelector('#atlas').getBoundingClientRect()
    const widgets=document.querySelectorAll('#atlas button,#atlas canvas,#legend')
    return [...widgets].every(el=>{
     const b=el.getBoundingClientRect()
     return b.top>=a.top && b.bottom<=a.bottom+1 && b.left>0 && b.right<innerWidth
    })
  }"""),(w,h)
 assert not errors,errors
 print('Field survey, sectors, discovery and layout passed',flush=True)
