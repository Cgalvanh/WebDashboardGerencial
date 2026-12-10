@echo off
title Servidor Local - Dashboard Gerencial CENAM
color 0A

echo ========================================================
echo   INICIANDO DASHBOARD GERENCIAL CENAM (MODO LOCAL)
echo   Pestaas: Servicios - Infraestructura M-M - Auditora
echo ========================================================
echo.

cd /d "%~dp0\backend"

:: Si existe entorno virtual local o del proyecto padre
if exist ".venv\Scripts\python.exe" (
    set PYTHON_CMD=.venv\Scripts\python.exe
) else if exist "..\..\WebDashboard\backend\.venv\Scripts\python.exe" (
    set PYTHON_CMD=..\..\WebDashboard\backend\.venv\Scripts\python.exe
) else (
    set PYTHON_CMD=python
)

echo [*] Ejecutando con %PYTHON_CMD%...
%PYTHON_CMD% app.py

pause
