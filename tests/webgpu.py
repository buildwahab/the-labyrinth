"""WebGPU compatibility check with Chromium software Vulkan.
Run with the game server at GAME_URL. The default is localhost:3123.
"""
import os
import shutil
import time
from playwright.sync_api import sync_playwright

url = os.environ.get('GAME_URL', 'http://127.0.0.1:3123/')
preset=int(os.getenv('QUALITY', '2'))
with sync_playwright() as p:
    browser = p.chromium.launch(
        executable_path=os.getenv('CHROME') or shutil.which('chromium'),
        args=['--enable-unsafe-swiftshader', '--use-angle=swiftshader',
              '--enable-unsafe-webgpu', '--enable-features=Vulkan',
              '--use-vulkan=swiftshader', '--disable-dev-shm-usage'])
    page = browser.new_page(viewport={'width': 640, 'height': 360})
    errors = []
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('response', lambda r: errors.append(f'{r.status} {r.url}') if r.status >= 400 else None)
    start = time.monotonic()
    page.goto(url + '?capture&api=gpu&q='+str(preset), timeout=160000)
    page.wait_for_function('window.lab||window.loadError', timeout=160000)
    assert not page.evaluate('window.loadError'), page.evaluate('window.loadError')
    backend, quality, walls = page.evaluate(
        '()=>[lab.renderer.backend?.constructor?.name,lab.world.quality,lab.world.maze.walls.length]')
    print(backend, quality, walls, time.monotonic() - start)
    assert backend == 'WebGPUBackend' and quality == preset and walls > 0
    page.evaluate('()=>{lab.start().skip();lab.advance(.016)}')
    page.wait_for_timeout(600)
    page.screenshot(path=os.getenv('GPU_CAPTURE', 'WebGPU.png'), timeout=120000)
    if os.getenv('GPU_SECOND'):
        page.evaluate('''async()=>{const s=lab.start();s.skip();s.elapsed=1014;s.p.z=-46;s.action('KeyF');lab.advance(12.3,null,false);lab.advance(.08);if(s.enemies.filter(e=>e.encounter==="night").length<6||!s.enemy||!lab.world.rigs.some(r=>r.root.visible))throw Error('No night pack')}''')
        page.screenshot(path=os.getenv('GPU_SECOND'),timeout=120000)
    browser.close()
    assert not errors, errors
