#!/usr/bin/env python3
"""Abre o Estudio no computador para testar: python3 estudio/servidor.py [porta]
Junta as pastas do mesmo jeito que o APK: estudio/ na raiz, jogo/js e jogo/vendor em /jogo, jogo/assets em /assets."""
import sys, os
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
AQUI = os.path.dirname(os.path.abspath(__file__)); JOGO = os.path.join(os.path.dirname(AQUI), 'jogo')
class S(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm'}
    def __init__(self, *a, **k): super().__init__(*a, directory=AQUI, **k)
    def translate_path(self, p):
        r = super().translate_path(p); rel = os.path.relpath(r, AQUI).replace(os.sep, '/')
        for de, para in (('jogo/js', 'js'), ('jogo/vendor', 'vendor'), ('assets', 'assets')):
            if rel == de or rel.startswith(de + '/'): return os.path.join(JOGO, para) + rel[len(de):]
        return r
    def end_headers(self): self.send_header('Cache-Control', 'no-store'); super().end_headers()
    def log_message(self, *a): pass
if __name__ == '__main__': ThreadingHTTPServer(('127.0.0.1', int(sys.argv[1]) if len(sys.argv) > 1 else 8090), S).serve_forever()
