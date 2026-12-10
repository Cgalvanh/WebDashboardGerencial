#!/bin/bash
echo "========================================================"
echo "  DESPLIEGUE CON DOCKER - DASHBOARD CENAM"
echo "========================================================"
echo ""

if ! command -v docker &> /dev/null; then
    echo "[ERROR] Docker no está instalado en este sistema."
    exit 1
fi

cd "$(dirname "$0")"

echo "[*] Construyendo y levantando contenedor con Docker Compose..."
docker compose up -d --build

if [ $? -eq 0 ]; then
    echo ""
    echo "========================================================"
    echo "  [EXITO] CONTENEDOR DOCKER EN EJECUCION"
    echo "========================================================"
    echo ""
    docker compose ps
    echo ""
    echo "El Dashboard está disponible en:"
    echo "- Local:   http://localhost:5000"
    echo "- Red LAN: http://$(hostname -I | awk '{print $1}'):5000"
else
    echo "[ERROR] No se pudo iniciar el contenedor."
    exit 1
fi
