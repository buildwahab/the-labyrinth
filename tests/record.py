"""Play back excerpts of a recorded QA input trace. Bundled DELTA input stream. See tests/stick.py for regeneration. Requires Playwright, Chrome and ffmpeg."""
from browser import *
import subprocess
dest=Path(os.getenv('OUTPUT','../pursuit-replay/frames'))
tape=Path(os.getenv('TAPE','tests/delta-inputs.json'))
fps=int(os.getenv("FPS","12"))
clips=[(4,8),(15,21),(40,46),(46,50),(60,64),(173,176),(226,229),(278,281),(353,358)]
assert 60%fps==0
times=[a*60+(f+1)*(60//fps) for a,b in clips for f in range((b-a)*fps)]
dest.mkdir(parents=True,exist_ok=True)
width=int(os.getenv('WIDTH','768'))
height=width*9//16
bench='--bench' in sys.argv
with sync_playwright() as pw:
 page=open_game(pw,'api=gl&mode=story&fast&q='+os.getenv('QUALITY','2')+'&record',width,height)
 page.evaluate("async data=>{window.step=(await import('./tests/reel.js')).reviewer(lab,JSON.parse(data))}",tape.read_text())
 start=time.time()
 resume=int(os.getenv('RESUME_FRAME','0'))
 for i,t in enumerate(times):
  output=(not bench or i%fps==0) and i>=resume
  if i<resume:assert (dest/f'{i:04}.jpg').exists()
  data=page.evaluate("([t,dt,render])=>step(t,dt,render)",[t,1/fps,output])
  if output:
   page.screenshot(path=dest/f'{i:04}.jpg',quality=94,timeout=120000)
   if i%fps==0:print(i,round(time.time()-start,2),data,flush=True)
 if not bench:
  assert data[3]==3 and data[5]>0 and len(data[7])==5,data
  size=page.evaluate('async()=>{window.pcm=await lab.world.audio.wav();return pcm.length}')
  with open(dest/'preview.wav','wb') as f:
   for off in range(0,size,131072):
    f.write(base64.b64decode(page.evaluate("""off=>{let s='';for(const x of pcm.subarray(off,off+131072))s+=String.fromCharCode(x);return btoa(s)}""",off)))
  subprocess.run(['ffmpeg','-loglevel','error','-y','-framerate',str(fps),'-i',str(dest/'%04d.jpg'),'-i',str(dest/'preview.wav'),'-c:v','libx264','-pix_fmt','yuv420p','-preset','fast','-crf','19','-c:a','aac','-b:a','128k','-af','apad','-shortest','-movflags','+faststart',str(dest.parent/'Labyrinth-Pursuit.mp4')],check=True)
