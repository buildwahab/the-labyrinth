"""Record long sightlines inside the live browser renderer at fixed native resolution."""
from browser import *
dest=Path(os.getenv('WALL_FRAMES','../cqa/walls'))
dest.mkdir(parents=True,exist_ok=True)
frames={
 'south':([0,1.66,384],[0,14,52],34),
 'belt':([-308.43169,1.66,228.74853],[25.1592,13,350.1657],44),
 'court':([-28,1.68,33],[4,10,-48],58),
 'lowflight':([0,24,312],[0,23,0],66),
 'panorama':([230,390,386],[0,16,0],66),
}
with sync_playwright() as pw:
 for q in [int(s) for s in sys.argv[1:]] or [0,2]:
  page=open_game(pw,'api=gl&mode=story&seed=DELTA&q='+str(q),1280,720)
  errors=[]
  page.on('pageerror',lambda e:errors.append(str(e)))
  page.wait_for_selector('#load',state='hidden')
  page.evaluate('''()=>{
    lab.start()
    lab.run.skip()
    lab.run.action('KeyH')
    lab.world.maze.reset()
    lab.world.maze.update(7,false,lab.world.maze.gate)
    window.take=([pos,aim,fov])=>{
      const {camera,world}=lab
      camera.position.set(...pos)
      camera.lookAt(...aim)
      camera.fov=fov
      camera.updateProjectionMatrix()
      world.props.update(camera)
      lab.draw(0,7,.04,false)
      return {q:world.quality, ...world.arch.stats, calls:lab.renderer.info.render.calls,
        triangles:lab.renderer.info.render.triangles, near:camera.near, farPlane:camera.far}
    }
  }''')
  # Probe the submitted instances directly. A proxy used only for shadows
  # must not count as a wall, even if it happens to intersect every ray.
  page.evaluate("""async()=>{
    const T=await import('three')
    window.checkBarrier=()=>{
      const {camera,scene,world}=lab
      const ray=new T.Raycaster(), samples=[]
      const meshes=[]
      scene.traverseVisible(o=>{
        if(!o.userData.liveIndices||!/^(Detail .*concrete|Outer face .*envelope)$/.test(o.name))return
        o.computeBoundingSphere()
        meshes.push(o)
      })
      for(const x of [-16,-10,-6,-3,0,3,6,10,16]){
        const target=new T.Vector3(x,camera.position.y,49)
        ray.set(camera.position,target.clone().sub(camera.position).normalize())
        const hit=ray.intersectObjects(meshes,false)[0]
        if(!hit)throw Error('Sky leak above ground at lateral offset '+x)
        const index=hit.object.userData.liveIndices[hit.instanceId]
        const wall=world.maze.walls[index]
        const {y,z}=hit.point
        samples.push({x,distance:hit.distance,wall:index,kind:wall.kind,y,z})
        if(x===0&&!(hit.distance>330&&hit.distance<340&&wall.kind==='gate'))
          throw Error('South gate absent from camera sightline '+JSON.stringify(samples))
      }
      return samples
    }
  }""")
  log={}
  for label,frame in frames.items():
   log[label]=page.evaluate('f=>take(f)',frame)
   assert log[label]['q']==q
   page.screenshot(path=dest/f'{q}-{label}.png',timeout=120000)
   if label=='south':
    log['rays']=page.evaluate('checkBarrier()')
    print('South centre hit',log['rays'][4],flush=True)
    page.evaluate('lab.scene.fog.density=0;lab.light.render()')
    page.screenshot(path=dest/f'{q}-diagnostic-no-fog.png',timeout=120000)
   print(label,log[label],flush=True)
  (dest/f'{q}-counts.json').write_text(json.dumps(log,indent=2))
  assert not errors,errors
  page.context.browser.close()
