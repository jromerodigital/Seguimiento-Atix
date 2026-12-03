/**
 * SERVIDOR API DE TRIGGER RPA Y PUENTE DE DATOS PARA EL FRONTEND BI FONBIENES
 */
const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const { runAtixRpa } = require('./index');
const { cleanText, normalizeDate, generateHashId } = require('./utils');

const app = express();
const PORT = process.env.RPA_SERVER_PORT || 4000;

app.use(cors());
app.use(express.json());

const ROOT_DIR = path.resolve(__dirname, '../..');
const ENV_PATH = path.join(ROOT_DIR, '.env');
const LATEST_JSON_PATH = path.join(ROOT_DIR, 'logs', 'latest_prospectos.json');
const DASHBOARD_DIST = path.join(ROOT_DIR, 'dashboard', 'dist');

const USER_NAME_MAP = {
  AROMEROS: 'DIEGO ROMERO',
  JROMEROA: 'JORGE ROMERO',
  KVERAS: 'KEINER VERA',
  RGALINDOSS: 'LEE GALINDO',
  KVEGAB: 'JORDY VEGA',
  JVEGAB: 'JORDY VEGA',
};

function mapUserName(code) {
  const cleaned = cleanText(code).toUpperCase();
  if (!cleaned) return '';
  return USER_NAME_MAP[cleaned] || cleaned;
}

function parseCertificadoAmount(val) {
  if (val === null || val === undefined || val === '') return 0;
  if (typeof val === 'number') return isNaN(val) ? 0 : val;
  const rawStr = String(val).trim();
  if (
    rawStr.includes('GMT') ||
    rawStr.includes('Time') ||
    /^\d{4}-\d{2}-\d{2}/.test(rawStr) ||
    /^\d{2}\/\d{2}\/\d{4}/.test(rawStr)
  ) {
    return 0;
  }
  const str = rawStr.replace(/[^0-9.-]+/g, '');
  const num = parseFloat(str);
  return isNaN(num) ? 0 : num;
}

function mapProcesoLabel(val) {
  const cleaned = cleanText(val).toUpperCase();
  if (cleaned === 'CERRADO') return 'VENTA';
  return cleaned;
}

let rpaState = {
  isRunning: false,
  startedAt: null,
  finishedAt: null,
  lastResult: null,
  liveLogs: [],
};

/**
 * Convierte cualquier cadena de fecha a formato estándar YYYY-MM-DD
 */
function parseAnyDateToISO(val) {
  if (!val) return '';
  const str = String(val).trim();
  if (!str) return '';

  const isoMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;

  const latamMatch = str.match(/^(\d{2})[\/\-](\d{2})[\/\-](\d{4})/);
  if (latamMatch) return `${latamMatch[3]}-${latamMatch[2]}-${latamMatch[1]}`;

  const parsed = new Date(str);
  if (!isNaN(parsed.getTime()) && str.length > 8) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  return normalizeDate(str);
}

/**
 * Normaliza cada fila proveniente de Google Sheets (soporta automáticamente:
 *  1) El esquema de 11 columnas con CERTIFICADOS en Col C y Apps Script legacy desplazado.
 *  2) El esquema antiguo de 10 columnas sin CERTIFICADOS.
 *  3) El esquema nuevo de Apps Script con llave explícita `certificados`.)
 */
function normalizeSheetProspectos(rawList) {
  if (!Array.isArray(rawList)) return [];
  const seen = new Map();

  return rawList
    .map((item, idx) => {
      const looksShifted =
        item.hash_id &&
        !String(item.hash_id).startsWith('ATIX-') &&
        !String(item.hash_id).startsWith('ROW-') &&
        (String(item.persona).includes('GMT') ||
          /^\d{4}-\d{2}-\d{2}/.test(String(item.persona)) ||
          /^\d{2}\/\d{2}\/\d{4}/.test(String(item.persona)));

      let normalized;

      if (looksShifted) {
        // Determinar si en Col C viene CERTIFICADOS (cuando modalidad cae en item.modalidad y proceso en item.proceso)
        const hasCertificadosCol =
          item.certificados === undefined &&
          (String(item.modalidad || '').toUpperCase().includes('MKT') ||
            String(item.modalidad || '').toUpperCase().includes('EVENTO') ||
            String(item.medio_contacto || '').toUpperCase().includes('FACEBOOK') ||
            String(item.medio_contacto || '').toUpperCase().includes('ACTIVACION') ||
            String(item.medio_contacto || '').toUpperCase().includes('CARTERA') ||
            String(item.medio_contacto || '').toUpperCase().includes('PAGINA') ||
            /^\d+(\.\d+)?$/.test(String(item.fecha_contacto || '').trim()) ||
            ['GESTIONADO', 'ASIGNADO', 'PENDIENTE', 'CERRADO', 'VENTA', 'LIBERADO', 'ARCHIVADO'].includes(
              String(item.proceso || '').trim().toUpperCase()
            ));

        if (hasCertificadosCol) {
          // 11 columnas: A=PERSONA(hash_id), B=FEC.CONTACTO(persona), C=CERTIFICADOS(fecha_contacto), D=USUARIO ASIG.(usuario_asignado), E..K=exactos
          const rawAsig = cleanText(item.usuario_asignado);
          const rawCreador = cleanText(item.usuario_creador);
          normalized = {
            persona: cleanText(item.hash_id),
            fecha_contacto: parseAnyDateToISO(item.persona),
            certificados: parseCertificadoAmount(item.fecha_contacto),
            usuario_asignado_code: rawAsig || rawCreador,
            usuario_asignado: mapUserName(rawAsig || rawCreador),
            modalidad: cleanText(item.modalidad),
            medio_contacto: cleanText(item.medio_contacto),
            ultima_gestion: cleanText(item.ultima_gestion),
            fecha_prog_gestion: parseAnyDateToISO(item.fecha_prog_gestion),
            observaciones: cleanText(item.observaciones),
            proceso_raw: cleanText(item.proceso).toUpperCase(),
            proceso: mapProcesoLabel(item.proceso),
            usuario_creador_code: rawCreador,
            usuario_creador: mapUserName(rawCreador),
          };
        } else {
          // 10 columnas sin CERTIFICADOS
          const rawAsig = cleanText(item.fecha_contacto);
          const rawCreador = cleanText(item.proceso);
          normalized = {
            persona: cleanText(item.hash_id),
            fecha_contacto: parseAnyDateToISO(item.persona),
            certificados: 0,
            usuario_asignado_code: rawAsig || rawCreador,
            usuario_asignado: mapUserName(rawAsig || rawCreador),
            modalidad: cleanText(item.usuario_asignado),
            medio_contacto: cleanText(item.modalidad),
            ultima_gestion: cleanText(item.medio_contacto),
            fecha_prog_gestion: parseAnyDateToISO(item.ultima_gestion),
            observaciones: cleanText(item.fecha_prog_gestion),
            proceso_raw: cleanText(item.observaciones).toUpperCase(),
            proceso: mapProcesoLabel(item.observaciones),
            usuario_creador_code: rawCreador,
            usuario_creador: mapUserName(rawCreador),
          };
        }
      } else {
        const rawAsig = cleanText(item.usuario_asignado);
        const rawCreador = cleanText(item.usuario_creador);
        normalized = {
          persona: cleanText(item.persona),
          fecha_contacto: parseAnyDateToISO(item.fecha_contacto),
          certificados: parseCertificadoAmount(item.certificados ?? item.certificado ?? 0),
          usuario_asignado_code: rawAsig || rawCreador,
          usuario_asignado: mapUserName(rawAsig || rawCreador),
          modalidad: cleanText(item.modalidad),
          medio_contacto: cleanText(item.medio_contacto),
          ultima_gestion: cleanText(item.ultima_gestion),
          fecha_prog_gestion: parseAnyDateToISO(item.fecha_prog_gestion),
          observaciones: cleanText(item.observaciones),
          proceso_raw: cleanText(item.proceso).toUpperCase(),
          proceso: mapProcesoLabel(item.proceso),
          usuario_creador_code: rawCreador,
          usuario_creador: mapUserName(rawCreador),
        };
      }

      const sig = `${normalized.persona.toUpperCase()}|${normalized.fecha_contacto}|${normalized.usuario_asignado.toUpperCase()}`;
      const occ = (seen.get(sig) || 0) + 1;
      seen.set(sig, occ);

      normalized.hash_id =
        !looksShifted && item.hash_id && String(item.hash_id).startsWith('ATIX-')
          ? `${item.hash_id}-${idx}`
          : `${generateHashId(normalized, occ)}-${idx}`;

      return normalized;
    })
    .filter((p) => p.persona || p.fecha_contacto);
}

app.get('/api/rpa-status', (req, res) => {
  res.json({
    ...rpaState,
    webhookConfigured: Boolean(
      process.env.WEBHOOK_APPS_SCRIPT &&
        process.env.WEBHOOK_APPS_SCRIPT.startsWith('https://script.google.com')
    ),
    webhookUrl: process.env.WEBHOOK_APPS_SCRIPT || '',
    sheetName: process.env.NOMBRE_HOJA_SHEETS || 'Data',
  });
});

app.post('/api/trigger-rpa', async (req, res) => {
  if (rpaState.isRunning) {
    return res.status(409).json({
      ok: false,
      message: 'El Bot RPA ya se encuentra en ejecución en este momento.',
      state: rpaState,
    });
  }

  const { headed = false, periodo } = req.body || {};

  rpaState = {
    isRunning: true,
    startedAt: new Date().toISOString(),
    finishedAt: null,
    lastResult: null,
    liveLogs: [],
  };

  const wait = req.query.wait === 'true';

  const executionPromise = runAtixRpa({
    headed: Boolean(headed),
    periodo: periodo || process.env.PERIODO_EXTRACCION || 'DESDE_NOVIEMBRE',
    onProgress: (msg) => {
      rpaState.liveLogs.push(msg);
    },
  })
    .then((result) => {
      rpaState.isRunning = false;
      rpaState.finishedAt = new Date().toISOString();
      rpaState.lastResult = {
        ok: result.ok,
        extracted_at: result.extracted_at,
        periodo: result.periodo,
        total: result.total,
        sync: result.sync,
        error: result.error,
        step: result.step,
      };
      return result;
    })
    .catch((err) => {
      rpaState.isRunning = false;
      rpaState.finishedAt = new Date().toISOString();
      rpaState.lastResult = {
        ok: false,
        error: err.message,
      };
      return rpaState.lastResult;
    });

  if (wait) {
    const finalResult = await executionPromise;
    return res.json(finalResult);
  }

  return res.json({
    ok: true,
    message: 'Trigger RPA iniciado correctamente.',
    state: rpaState,
  });
});

app.get('/api/prospectos', async (req, res) => {
  const sourcePref = req.query.source || 'auto';
  const webhookUrl = process.env.WEBHOOK_APPS_SCRIPT || '';
  const sheetName = process.env.NOMBRE_HOJA_SHEETS || 'Data';

  if (
    sourcePref !== 'local' &&
    webhookUrl &&
    webhookUrl.startsWith('https://script.google.com')
  ) {
    try {
      const separator = webhookUrl.includes('?') ? '&' : '?';
      const targetUrl = `${webhookUrl}${separator}hoja=${encodeURIComponent(sheetName)}`;
      const response = await fetch(targetUrl, {
        method: 'GET',
        redirect: 'follow',
      });
      const data = await response.json();
      if (data && Array.isArray(data.prospectos)) {
        const cleanProspectos = normalizeSheetProspectos(data.prospectos);
        return res.json({
          ok: true,
          source: 'GOOGLE_SHEETS',
          sheetName,
          extracted_at: data.updated_at || new Date().toISOString(),
          total: cleanProspectos.length,
          prospectos: cleanProspectos,
        });
      }
    } catch (err) {
      console.warn(
        'No se pudo leer desde Google Sheets doGet, usando caché local:',
        err.message
      );
    }
  }

  if (fs.existsSync(LATEST_JSON_PATH)) {
    try {
      const raw = fs.readFileSync(LATEST_JSON_PATH, 'utf8');
      const parsed = JSON.parse(raw);
      const cleanProspectos = normalizeSheetProspectos(parsed.prospectos || []);
      return res.json({
        ok: true,
        source: 'LOCAL_CACHE',
        sheetName,
        extracted_at: parsed.extracted_at,
        periodo: parsed.periodo,
        total: cleanProspectos.length,
        prospectos: cleanProspectos,
      });
    } catch (err) {
      return res.status(500).json({
        ok: false,
        error: `Error leyendo caché local: ${err.message}`,
        prospectos: [],
      });
    }
  }

  return res.json({
    ok: true,
    source: 'EMPTY',
    sheetName,
    extracted_at: null,
    total: 0,
    prospectos: [],
  });
});

app.post('/api/config-webhook', (req, res) => {
  const { webhookUrl, sheetName } = req.body || {};
  if (!webhookUrl || !webhookUrl.startsWith('https://script.google.com')) {
    return res.status(400).json({
      ok: false,
      error:
        'La URL debe ser una Web App válida de Google Apps Script (https://script.google.com/macros/s/.../exec)',
    });
  }

  process.env.WEBHOOK_APPS_SCRIPT = webhookUrl.trim();
  if (sheetName) {
    process.env.NOMBRE_HOJA_SHEETS = sheetName.trim();
  }

  if (fs.existsSync(ENV_PATH)) {
    let envContent = fs.readFileSync(ENV_PATH, 'utf8');
    if (envContent.includes('WEBHOOK_APPS_SCRIPT=')) {
      envContent = envContent.replace(
        /WEBHOOK_APPS_SCRIPT=.*/,
        `WEBHOOK_APPS_SCRIPT=${webhookUrl.trim()}`
      );
    } else {
      envContent += `\nWEBHOOK_APPS_SCRIPT=${webhookUrl.trim()}\n`;
    }
    if (sheetName) {
      if (envContent.includes('NOMBRE_HOJA_SHEETS=')) {
        envContent = envContent.replace(
          /NOMBRE_HOJA_SHEETS=.*/,
          `NOMBRE_HOJA_SHEETS=${sheetName.trim()}`
        );
      } else {
        envContent += `\nNOMBRE_HOJA_SHEETS=${sheetName.trim()}\n`;
      }
    }
    fs.writeFileSync(ENV_PATH, envContent, 'utf8');
  }

  return res.json({
    ok: true,
    webhookUrl: process.env.WEBHOOK_APPS_SCRIPT,
    sheetName: process.env.NOMBRE_HOJA_SHEETS,
    message: 'Configuración de Google Sheets guardada correctamente en .env',
  });
});

if (fs.existsSync(DASHBOARD_DIST)) {
  app.use(express.static(DASHBOARD_DIST));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(DASHBOARD_DIST, 'index.html'));
  });
}

app.listen(PORT, '0.0.0.0', () => {
  console.log(`\n======================================================`);
  console.log(`🚀 Servidor Trigger RPA Átix escuchando en http://localhost:${PORT}`);
  console.log(`   - Trigger POST : http://localhost:${PORT}/api/trigger-rpa`);
  console.log(`   - Estado RPA   : http://localhost:${PORT}/api/rpa-status`);
  console.log(`   - Datos JSON   : http://localhost:${PORT}/api/prospectos`);
  console.log(`======================================================\n`);
});
