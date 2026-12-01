@echo off
chcp 65001 >nul
title Panel Web + Servidor Trigger RPA Atix
echo =====================================================================
echo   INICIANDO SERVIDOR TRIGGER RPA (PUERTO 4000) Y DASHBOARD (5173)
echo =====================================================================
start "Servidor Trigger RPA Atix" cmd /k "cd /d "%~dp0..\rpa-bot" && npm run server"
timeout /t 2 >nul
start "Dashboard Seguimiento Atix" cmd /k "cd /d "%~dp0..\dashboard" && npm run dev"
timeout /t 3 >nul
start http://localhost:5173
