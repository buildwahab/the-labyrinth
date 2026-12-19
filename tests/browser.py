"""Headless renderer and diagnostic client. Run with python launch.py --headless in another terminal."""
import sys, os, time, json, base64, shutil
from pathlib import Path
from playwright.sync_api import sync_playwright
url=os.getenv('GAME_URL','http://127.0.0.1:3123/')
def open_game(p,args='slice&api=gl&q=2',w=960,h=540):
 mesa=os.getenv('MESA')=='1'
 opts=['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=gl-egl'] if mesa else ['--use-angle=swiftshader','--enable-unsafe-webgpu']
 if os.getenv('HARDWARE_GPU')=='1':opts=['--enable-gpu','--use-angle=d3d11','--force-high-performance-gpu','--ignore-gpu-blocklist']
 env=dict(os.environ,EGL_PLATFORM='surfaceless',LIBGL_ALWAYS_SOFTWARE='1') if mesa else os.environ
 b=p.chromium.launch(executable_path=os.getenv('CHROME') or shutil.which('chromium'),args=['--enable-unsafe-swiftshader','--disable-dev-shm-usage',*opts],env=env)
 page=b.new_page(viewport={'width':w,'height':h})
 page.on('console',lambda m: print(m.type,m.text[:1200],flush=True) if m.type!='debug' else None)
 page.on('pageerror',lambda e:print('ERROR',str(e),e.stack,flush=True))
 page.on('response',lambda r: print(r.status,r.url) if r.status>=400 else None)
 page.goto(url+'?capture&'+args,timeout=120000)
 page.wait_for_function('window.lab||window.loadError',timeout=120000)
 assert not page.evaluate('window.loadError'),page.evaluate('window.loadError')
 return page
def shot(page,opts,path,func='frame'):
 start=time.time()
 data=page.evaluate('''([o,func])=>{lab[func](o);return lab.renderer.domElement.toDataURL('image/jpeg',.965).split(',')[1]}''',[opts,func])
 Path(path).write_bytes(base64.b64decode(data))
 print(path,round(time.time()-start,2),page.evaluate('()=>lab.renderer.info.render.calls'),flush=True)
if __name__=='__main__':
 Path('../checks').mkdir(exist_ok=True)
 with sync_playwright() as p:
  page=open_game(p,*sys.argv[1:2])
  shot(page,{},'../checks/first.jpg')
  shot(page,dict(pos=[1.25,1.16,-2.7],look=[0,1.38,-7],dt=1.8,angle=2.87),'../checks/close.jpg')
  shot(page,dict(pos=[-2,1.7,-13],look=[-.4,3.7,-20],dt=1.8,monster=False),'../checks/wall.jpg')
  shot(page,dict(dt=1.8,dark=.84,torch=True),'../checks/night.jpg')
