import os
import sys
import socket

# Asegurar path base
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
if BASE_DIR not in sys.path:
    sys.path.insert(0, BASE_DIR)

from app import app
from waitress import serve

def get_local_ip():
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return "127.0.0.1"

if __name__ == '__main__':
    port = int(os.environ.get('PORT', 5000))
    local_ip = get_local_ip()
    host_name = socket.gethostname()

    print("=" * 60)
    print("   SERVIDOR DE PRODUCCION - DASHBOARD CENAM")
    print("   Motor WSGI: Waitress (Multihilo para Red Local)")
    print("=" * 60)
    print(f"[*] Escuchando en todas las interfaces de red (0.0.0.0:{port})")
    print()
    print("   Accesos disponibles para los usuarios de la red:")
    print(f"   - Local:                http://localhost:{port}")
    print(f"   - Por IP de red:        http://{local_ip}:{port}")
    print(f"   - Por nombre de equipo: http://{host_name}:{port}")
    print("=" * 60)
    print("   Presione Ctrl + C para detener el servidor.\n")

    serve(app, host='0.0.0.0', port=port, threads=8)
