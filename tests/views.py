from browser import *
dest=Path(os.getenv('GALLERY','../orbQA'))
dest.mkdir(parents=True,exist_ok=True)
w=int(os.getenv('WIDTH','960'))
with sync_playwright() as pw:
 page=open_game(pw,'api=gl&q='+os.getenv('QUALITY','2')+'&mode=exploration',w,w*9//16)
 ev=page.evaluate
 ev("""()=>{window.r=lab.start();window.fly=(pos,look,fov=60,dark=0)=>{
  lab.world.hands.root.visible=false
  document.querySelector('#hud').hidden=true
  lab.camera.position.fromArray(pos);lab.camera.lookAt(...look)
  lab.camera.fov=fov;lab.camera.updateProjectionMatrix()
  lab.draw(.05,r.elapsed,dark,false)
 }}""")
 def snap(k,code):
  if len(sys.argv)>1 and k not in sys.argv[1:]:return
  ev('()=>{'+code+'}')
  page.screenshot(path=dest/(k+'.jpg'),quality=96)
  print(k,ev('[lab.renderer.info.render.calls,lab.renderer.info.render.triangles]'),flush=True)
 snap('spawn','lab.advance(.08)')
 snap('torch','r.action("KeyF");lab.advance(.55)')
 snap('stone','r.action("KeyQ");lab.advance(.21)')
 snap('disk','fly([1,1010,310],[0,0,0],62,.08)')
 snap('above','fly([0,1025,.1],[0,0,0],59,0)')
 snap('oblique','fly([230,390,386],[0,16,0],66,.14)')
 snap('arena','fly([8,178,143],[0,23,-40],70,.08)')
 snap('arc','fly([-121,105,-302],[97,18,-337],64,.25)')
 snap('sprint','lab.start();lab.advance(3,()=>({forward:1,sprint:true}))')
 snap('run','lab.advance(3,()=>({forward:1,sprint:true}))')
 snap('survey','lab.run.action("KeyM");lab.advance(.06)')
 snap('activate','lab.start();const t=lab.world.maze.terminals[0];Object.assign(lab.run.p,{x:t.x,z:t.z+1.06,pitch:-.43});lab.advance(.2,null,false);lab.run.action("KeyE");lab.advance(.26)')
 snap('chalk','lab.start();lab.advance(.14,null,false);lab.run.action("KeyX");lab.advance(.27)')
 snap('brace','lab.start();lab.run.p.z=-47.05;lab.advance(.3)')
