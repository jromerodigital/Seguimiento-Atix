/**
 * Service Worker (Background) — Sincronizador Átix Fonbienes
 * Realiza el envío POST hacia Google Apps Script sin restricciones CORS del navegador.
 */
const DEFAULT_WEBHOOK_URL =
  'https://script.google.com/macros/s/AKfycbxpY-nSAxuQ4m53VR_pprwgiqjjHx22BKvvsoRC5199nTbGGZ8oEKPlJdHi-FO-KMeMkw/exec';
const DEFAULT_SHEET_NAME = 'Data';

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message && message.type === 'SYNC_PROSPECTOS_TO_SHEETS') {
    handleSyncToSheets(message.payload)
      .then((result) => sendResponse(result))
      .catch((err) =>
        sendResponse({
          ok: false,
          error: err.message || String(err),
        })
      );
    return true; // Mantener canal asíncrono abierto
  }
});

async function handleSyncToSheets(payload) {
  const stored = await chrome.storage.local.get(['webhookUrl', 'sheetName']);
  const webhookUrl = (stored.webhookUrl || DEFAULT_WEBHOOK_URL).trim();
  const sheetName = (stored.sheetName || DEFAULT_SHEET_NAME).trim();

  if (!webhookUrl.startsWith('https://script.google.com')) {
    throw new Error('URL de Apps Script inválida. Verifica la configuración de la extensión.');
  }

  const response = await fetch(webhookUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify({
      hoja: sheetName,
      prospectos: payload.prospectos || [],
    }),
    redirect: 'follow',
  });

  const text = await response.text();
  try {
    const data = JSON.parse(text);
    return {
      ok: Boolean(data.ok !== false),
      sheetName,
      insertados: data.insertados ?? 0,
      actualizados: data.actualizados ?? 0,
      total_recibidos: data.total_recibidos ?? (payload.prospectos || []).length,
      error: data.error || null,
    };
  } catch {
    throw new Error(
      `Google Apps Script devolvió una respuesta no esperada. Verifica haber actualizado Code.gs con acceso "Cualquier persona". Detalle: ${text.slice(0, 140)}`
    );
  }
}
