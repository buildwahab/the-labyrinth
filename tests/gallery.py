"""Diagnostic first-person frames from the recorded DELTA input stream."""
from browser import *
dest=Path(os.getenv('GALLERY','../pursuit-stills'))
dest.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
 page=open_game(pw,'api=gl&mode=story&q=2',1920,1080)
 errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.evaluate("async data=>{window.step=(await import('./tests/reel.js')).reviewer(lab,JSON.parse(data))}",Path('tests/delta-inputs.json').read_text())
 # Step the physics at 60 Hz and sample the visible animation before each shot.
 for name,at in [('01-Threshold',5.1),('02-Rotor',17.6),('03-Press',41.65),('04-Repel',48.69),
                 ('05-Flare',62.10),('06-Climb',174.15),('07-Pipe',227.55),('08-Flood',354.16)]:
  data=page.evaluate("""end=>{
    const start=end-60
    step(start,1/60,false)
    for(let i=start+3;i<end;i+=3)step(i,.05,false)
    return step(end,.05,true)
  }""",round(at*60))
  page.screenshot(path=dest/(name+'.jpg'),quality=95,timeout=120000)
  print(name,data,flush=True)
 page.keyboard.press('m')
 page.evaluate("lab.paint(.1)")
 page.screenshot(path=dest/'09-Survey.jpg',quality=95)
 page.keyboard.press('m')
 page.keyboard.press('j')
 page.wait_for_selector('#journal')
 page.screenshot(path=dest/'10-Journal.jpg',quality=95)
 assert not errors,errors
