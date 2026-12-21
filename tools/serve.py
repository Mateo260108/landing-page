import http.server, os, sys

class NoCache(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, *args):  
        pass

class Server(http.server.ThreadingHTTPServer):
    allow_reuse_address = False  # en Windows, True deja que dos servidores compartan puerto sin avisar

os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
port = int(sys.argv[1]) if len(sys.argv) > 1 else 5173

for p in range(port, port + 10):
    try:
        server = Server(("127.0.0.1", p), NoCache)
        break
    except OSError:
        print(f"Puerto {p} ocupado, probando {p + 1}…")
else:
    sys.exit("No hay puertos libres.")

print(f"\n  Landing page en marcha: http://localhost:{p}\n  (deja esta ventana abierta; Ctrl + C para parar)\n", flush=True)
try:
    server.serve_forever()
except KeyboardInterrupt:
    print("Servidor parado.")
