@echo off
chcp 65001 >nul
title Ejecucion Manual Bot RPA Atix - Fonbienes
echo =====================================================================
echo   INICIANDO EXTRACCION RPA ATIX (LISTADO DE PROSPECTOS)
echo =====================================================================
cd /d "%~dp0..\rpa-bot"
node src/index.js %*
echo.
echo Presiona cualquier tecla para cerrar esta ventana...
pause >nul
