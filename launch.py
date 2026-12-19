"""Serve the self-contained release. Keep localhost for WebGPU secure context."""
import argparse
import http.server
import os
import pathlib
import webbrowser
parser=argparse.ArgumentParser(description='Launch THE LABYRINTH')
parser.add_argument('--bind',default='127.0.0.1')
parser.add_argument('--port',type=int,default=3000)
parser.add_argument('--headless',action='store_true')
args=parser.parse_args()
os.chdir(pathlib.Path(__file__).resolve().parent)
class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map={**http.server.SimpleHTTPRequestHandler.extensions_map,'.js':'text/javascript','.glb':'model/gltf-binary'}
    def log_message(self,*args):
        pass
# Chromium opens many connections at once when it loads the module graph.
class GameServer(http.server.ThreadingHTTPServer):
    request_queue_size=128
server=GameServer((args.bind,args.port),Handler)
url=f'http://localhost:{args.port}/'
print('THE LABYRINTH  •  '+url, flush=True)
if not args.headless: webbrowser.open(url)
try: server.serve_forever()
except KeyboardInterrupt: server.server_close()
