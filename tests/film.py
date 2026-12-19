"""Sample actual campaign shots, including chapter overlays, on the local server."""
from browser import Path, sync_playwright, open_game, sys

out=Path(sys.argv[1] if len(sys.argv)>1 else '../film-review')
out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as p:
 page=open_game(p,'mode=story&api=gl&q=2',960,540)
 page.evaluate('()=>{lab.start()}')
 def shot(at):
  kind=page.evaluate('''at=>{
    const s=lab.run
    lab.advance(Math.max(.001,at-s.filmTime),()=>({}))
    return s.film
  }''',at)
  assert kind
  name=out/f'{kind}-{at:.1f}.jpg'
  page.screenshot(path=str(name),quality=92,animations='disabled')
  print(name,flush=True)
 for t in [.8,2.5,3.7,4.6]:shot(t)
 page.evaluate('''()=>{
   const s=lab.run
   s.action("KeyE")
   for(let i=0;i<3;i++)s.active.add(i)
   Object.assign(s.p,{x:0,z:-502,y:0,yaw:0})
   lab.world.maze.update(8,true,s.p,false,s.cycle)
   lab.advance(.03,()=>({}),false)
   if(s.film!=="escape")throw Error("No escape at north exit")
 }''')
 for t in [.4,1.5,3.1,3.4,4.3,5.6,6.7,8.4,10.7,11.5]:shot(t)
