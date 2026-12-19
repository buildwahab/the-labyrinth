"""Capture the playable page, then use free camera angles for environment studies.
No image edits, overlay compositing, supersampling or upscaling.
"""
from browser import *
dest=Path(os.getenv('GALLERY','../stills'))
dest.mkdir(exist_ok=True)
width=int(os.getenv('WIDTH','1920'))
selected=sys.argv[1:]
with sync_playwright() as pw:
 page=open_game(pw,'api=gl&q='+os.getenv('QUALITY','2'),width,width*9//16)
 page.wait_for_timeout(710)
 def snap(name,src=''):
  if selected and name not in selected:return
  start=time.time()
  if src:page.evaluate('()=>{'+src+'}')
  page.screenshot(path=dest/(name+'.jpg'),quality=97,timeout=180000)
  print(name,round(time.time()-start,1),flush=True)
 snap('01-Threshold')
 page.evaluate("""async()=>{
  window.controller=(await import('./tests/route.js')).controller
  const r=lab.start()
  window.playTo=(t,third=false,hud=false)=>{
    document.getElementById('hud').hidden=!hud
    r.third=third
    while(r.elapsed<t-.1)lab.advance(1/12,controller,false)
    lab.advance(Math.max(.001,t-r.elapsed),controller)
  }
  window.study=(pos,look,fov=60,dark=0,torch=false)=>{
    document.getElementById('hud').hidden=true
    lab.camera.position.fromArray(pos);lab.camera.lookAt(...look)
    lab.camera.fov=fov;lab.camera.updateProjectionMatrix()
    lab.draw(.016,r.elapsed,dark,torch)
  }
 }""")
 snap('02-The-Glade','study([8,2.8,29],[-6,15,-36],68)')
 snap('03-Shelter','study([-17,1.74,-17],[-22,3.33,-27],60)')
 snap('26-Hearth','study([-22,1.31,-13],[-22,3.7,-27],55)')
 snap('27-Loft','study([-28,1.32,-18],[-22,3.2,-27],52)')
 snap('23-Storehouse','study([13,1.63,4],[22,2.6,10],64)')
 snap('24-Footpath','study([-6,.84,1],[-21,3.83,-27],58,.09)')
 snap('25-Clearing','study([6.5,1.78,-7],[-6,7,-30],68,0)')
 snap('04-The-Rings','study([145,169,-134],[13,39,-9],64,.18)')
 snap('05-High-Noon','study([-4,1.28,-32],[0,19,-49],76,.1)')
 snap('19-Summer','study([2.4,1.02,-18],[.32,6,-49],63,.1)')
 snap('06-Runner','playTo(4.04,true)')
 snap('07-Into-the-Maze','playTo(5.96)')
 snap('21-Gallery','study([3.1,1.47,-52],[-3,4.8,-60],69)')
 snap('22-Fracture','study([-1.23,1.36,-55],[-4.7,1.69,-58.15],61)')
 snap('08-Sluice','playTo(10.5)')
 snap('09-Pivot','playTo(16.58)')
 snap('10-Pursuit','playTo(19.39,false,true)')
 snap('11-Sentinel','playTo(19.82)')
 snap('12-Carapace','study([-1.31,2.29,-66.28],[-6.03,1.32,-69.93],53,.16)')
 snap('13-Nightfall','study([3,1.47,-68.5],[-5,1.4,-70],48,1,true)')
 snap('14-Relay','playTo(24.22,false,true)')
 snap('15-Dusk','study([-15,3.4,18],[12,13,-31],62,.51)')
 snap('16-Wall-Crown','study([-33,60,-64],[12,43,-88],62,.28)')
 snap('20-Afterglow','study([14,65,91],[2,55,-72],70,.37)')
 snap('17-Refuge',"""const s=lab.run,h=lab.world.maze.hides[0];Object.assign(s.p,h);s.action('KeyE');
 study([h.x-1,-5.5,h.z+1],[h.x,-5.6,h.z-8],69,0,false)""")
 snap('18-Outbound',"""const m=lab.world.maze;m.update(5,true,m.spawn)
 study([.5,1.56,97],[0,2.65,111],62,.83,true)""")
