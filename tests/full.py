from browser import *
Path('../checks').mkdir(exist_ok=True)
with sync_playwright() as pw:
 page=open_game(pw,sys.argv[1] if len(sys.argv)>1 else 'api=gl&q=2',1280,720)
 for name,code in [('menu','lab.menu(.01)'),('spawn','lab.start();lab.advance(.016)'),('meadow','lab.camera.position.set(13,1.7,22);lab.camera.lookAt(0,10,-49);lab.draw(.01,0,0,false)'),('gate','lab.camera.position.set(1.5,1.7,-35);lab.camera.lookAt(0,5,-49);lab.draw(.01,0,0,false)')]:
  start=time.time()
  page.evaluate('()=>{'+code+'}')
  page.wait_for_timeout(710 if name=='menu' else 10)
  page.screenshot(path='../checks/'+name+'.jpg',quality=93,timeout=120000)
  print(name,time.time()-start,flush=True)
 print(page.evaluate('()=>[lab.world.maze.terminals,lab.world.maze.obstacles.length,lab.world.maze.walls.length]'))
