/**
 * Utilidades de limpieza, normalización de fechas y generación de hash_id determinístico
 */
const crypto = require('crypto');

/**
 * Limpia espacios múltiples, saltos de línea y tabulaciones
 * @param {string} text
 * @returns {string}
 */
function cleanText(text) {
  if (!text) return '';
  return String(text)
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Normaliza fechas en formato YYYY-MM-DD o DD/MM/YYYY a YYYY-MM-DD
 * @param {string} rawDate
 * @returns {string}
 */
function normalizeDate(rawDate) {
  const cleaned = cleanText(rawDate);
  if (!cleaned) return '';

  // Caso 1: Ya viene como YYYY-MM-DD (ej. 2026-11-26 o 2026-11-26 10:00)
  const isoMatch = cleaned.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  }

  // Caso 2: Viene como DD/MM/YYYY o DD-MM-YYYY
  const latamMatch = cleaned.match(/^(\d{2})[\/\-](\d{2})[\/\-](\d{4})/);
  if (latamMatch) {
    return `${latamMatch[3]}-${latamMatch[2]}-${latamMatch[1]}`;
  }

  return cleaned;
}

/**
 * Calcula el rango del mes actual en formato DD/MM/YYYY - DD/MM/YYYY
 * usado por el daterangepicker de Átix
 * @returns {{ startStr: string, endStr: string, fullRange: string }}
 */
function getCurrentMonthRange() {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth(); // 0-11

  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);

  const pad = (n) => String(n).padStart(2, '0');
  const startStr = `${pad(firstDay.getDate())}/${pad(month + 1)}/${year}`;
  const endStr = `${pad(lastDay.getDate())}/${pad(month + 1)}/${year}`;

  return {
    startStr,
    endStr,
    fullRange: `${startStr} - ${endStr}`,
  };
}

/**
 * Genera un hash_id determinístico basado en persona + fecha_contacto + usuario_asignado
 * Además incluye un índice de ocurrencia si en la misma extracción hay 2 filas idénticas
 * de la misma persona, fecha y asesor.
 * @param {object} row
 * @param {number} occurrence
 * @returns {string}
 */
function generateHashId(row, occurrence = 1) {
  const rawKey = [
    cleanText(row.persona).toUpperCase(),
    normalizeDate(row.fecha_contacto),
    cleanText(row.usuario_asignado).toUpperCase(),
    occurrence > 1 ? `#${occurrence}` : '',
  ]
    .filter(Boolean)
    .join('|');

  const md5 = crypto.createHash('md5').update(rawKey, 'utf8').digest('hex').substring(0, 12);
  return `ATIX-${md5.toUpperCase()}`;
}

module.exports = {
  cleanText,
  normalizeDate,
  getCurrentMonthRange,
  generateHashId,
};
