# Reporte Aatix — Seguimiento Comercial & Automatización RPA (Fonbienes)

Solución integral de **Automatización RPA (Playwright)** + **Sincronización Google Sheets (Apps Script)** + **Dashboard Ejecutivo de Inteligencia Comercial (React + Tailwind CSS + Recharts)** para el control y análisis de prospectos de **Fonbienes Perú**.

## 🌐 Visualización en Vivo
- **Dashboard Web Público (GitHub Pages):** `https://jromerodigital.github.io/Seguimiento-Atix/`

---

## 🏗️ Arquitectura del Proyecto

```text
├── rpa-bot/          # Bot RPA en Node.js + Playwright y Servidor API Trigger (:4000)
├── apps-script/      # Conector Google Sheets (Code.gs con lógica Upsert y API doGet)
├── dashboard/        # Frontend BI Interactivo (React + Vite + Tailwind CSS + Recharts)
├── scripts/          # Lanzadores 1-clic (.bat) e instalador de tareas en Windows (.ps1)
└── .env.example      # Plantilla de variables de entorno (credenciales excluidas de Git)
```

## 🚀 Ejecución Local

1. Copia `.env.example` a `.env` y completa tus credenciales locales (`ATIX_USER`, `ATIX_PASS` y `WEBHOOK_APPS_SCRIPT`).
2. Instala dependencias:
   ```bash
   npm --prefix rpa-bot install
   npm --prefix dashboard install --legacy-peer-deps
   npx --prefix rpa-bot playwright install chromium
   ```
3. Inicia el sistema completo haciendo doble clic en `scripts/iniciar_dashboard_y_trigger.bat` o ejecutando:
   ```bash
   # Terminal 1: Servidor API Trigger RPA (puerto 4000)
   npm --prefix rpa-bot run server

   # Terminal 2: Dashboard React (puerto 5173)
   npm --prefix dashboard run dev
   ```
