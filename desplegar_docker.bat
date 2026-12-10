@echo off
title Desplegar Dashboard CENAM con Docker
color 0B

echo ========================================================
echo   DESPLIEGUE CON DOCKER - DASHBOARD CENAM
echo ========================================================
echo.

:: 1. Verificar si Docker está instalado y corriendo
docker --version >nul 2>&1
if %errorlevel% neq 0 (
    color 0C
    echo [ERROR] Docker no esta instalado o no se encuentra en el PATH.
    echo Asegurese de tener instalado Docker Desktop y de que este ejecutandose.
    echo.
    pause
    exit /b 1
)

echo [*] Docker detectado:
docker --version
echo.

:: 2. Construir y levantar el contenedor en segundo plano
echo [*] Construyendo imagen y levantando contenedor con Docker Compose...
cd /d "%~dp0"
docker compose up -d --build

if %errorlevel% neq 0 (
    color 0C
    echo.
    echo [ERROR] Ocurrio un error al construir o iniciar el contenedor Docker.
    echo Verifique que Docker Desktop este iniciado.
    pause
    exit /b 1
)

echo.
echo ========================================================
echo   [EXITO] CONTENEDOR DOCKER EN EJECUCION
echo ========================================================
echo.
docker compose ps
echo.
echo El Dashboard Gerencial ya esta disponible en la red:
echo - Local:   http://localhost:8088
echo - Red LAN: http://[IP_DEL_SERVIDOR]:8088
echo.
echo Para ver los logs en tiempo real: docker compose logs -f
echo Para detener el contenedor:       docker compose down
echo.
pause
