"""Diagnostic samples of the in-game hand poses. Requires launch.py."""
from browser import open_game, sync_playwright, Path, sys
out=Path(sys.argv[1] if len(sys.argv)>1 else '../poses')
out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
 page=open_game(pw,'mode=exploration&api=gl&q=1',960,540)
 page.evaluate("""()=>{
   const s=lab.start()
   s.skip?.()
   s.p.z=-44
   document.getElementById('hud').hidden=true
   window.pose=({key,dt,dark,tool})=>{
     s.tool=tool
     if(key==='KeyF')s.torch=!s.torch
     if(key)lab.world.hands.action(key,s)
     s.elapsed+=dt
     s.pose(dt)
     lab.draw(dt,s.elapsed,dark,s.torch)
   }
 }""")
 def snap(name,key=None,dt=.16,dark=.05,tool='pipe'):
  page.evaluate('a=>window.pose(a)',dict(key=key,dt=dt,dark=dark,tool=tool))
  if name:
   page.screenshot(path=out/(name+'.jpg'),quality=95)
   print(name,flush=True)
 snap('lamp','KeyF',.55)
 snap('dark','',.067,1)
 snap('stone','KeyQ',.16)
 snap('touch','KeyE',.26)
 snap(None,'KeyF',.85)
 snap('pipe','KeyB',.155)
 snap('deflect',None,.15)
 snap('recover',None,.135)
 snap(None,None,.9)
 snap('spear','KeyB',.16,tool='spear')
 snap('thrust',None,.14,tool='spear')
 snap(None,None,.9)
 snap('flare','KeyL',.162,.95)
 snap('cast',None,.11,.95)
 snap('release',None,.062,.95)
