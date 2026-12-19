"""Smoke test the ordinary entry point with the browser frame loop enabled."""
from browser import *
with sync_playwright() as pw:
 opts=['--use-angle=gl-egl','--ignore-gpu-blocklist','--use-gl=angle'] if os.getenv('MESA') else ['--use-angle=swiftshader']
 if os.getenv('HARDWARE_GPU')=='1':opts=['--enable-gpu','--use-angle=d3d11','--force-high-performance-gpu','--ignore-gpu-blocklist']
 b=pw.chromium.launch(executable_path=os.getenv('CHROME') or shutil.which('chromium'),args=['--enable-unsafe-swiftshader','--disable-dev-shm-usage',*opts],env=dict(os.environ,EGL_PLATFORM='surfaceless',LIBGL_ALWAYS_SOFTWARE='1'))
 page=b.new_page(viewport={'width':850,'height':560})
 page.set_default_timeout(120000)
 errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.on('console',lambda m:errors.append(m.text) if m.type=='error' else None)
 page.on('response',lambda r: errors.append(str(r.status)+r.url) if r.status>=400 else None)
 page.goto(url+'?api=gl&q=0&fast',wait_until='domcontentloaded')
 page.wait_for_function('document.querySelector("#load").hidden || window.loadError')
 assert not page.evaluate('window.loadError'),errors
 page.click('#start')
 page.wait_for_selector('#skipFilm',state='visible')
 page.keyboard.press('e')
 page.wait_for_function("document.querySelector('#task').textContent.includes('Enter the maze')")
 page.keyboard.down('w')
 page.wait_for_function("document.querySelector('#task').textContent.includes('rotor')")
 page.keyboard.up('w')
 print(page.locator('#bearing').inner_text(),page.evaluate('document.pointerLockElement?.id'),flush=True)
 page.keyboard.press('q')
 page.wait_for_selector('#inventory',state='visible')
 page.click('#inventory [data-item=stone]')
 page.wait_for_selector('#inventory',state='hidden')
 page.wait_for_function("document.querySelector('#items').textContent.startsWith('Stone × 3')")
 page.mouse.click(425,280)
 page.wait_for_function("document.querySelector('#items').textContent.startsWith('Stone × 2')")
 page.keyboard.press('m')
 page.wait_for_selector('#atlas',state='visible')
 page.keyboard.press('Escape')
 page.wait_for_selector('#atlas',state='hidden')
 page.keyboard.press('Escape')
 page.wait_for_selector('#pause',state='visible')
 page.click('#resume')
 page.wait_for_selector('#hud',state='visible')
 assert not errors,errors
 b.close()
 print('Live requestAnimationFrame, menu, keyboard travel, quick inventory, item use, survey and pause/resume passed',flush=True)
