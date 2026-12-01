/**
 * ============================================================================
 * FASE 2: CONECTOR GOOGLE SHEETS — SEGUIMIENTO DE PROSPECTOS ÁTIX (HOJA: Data)
 * ============================================================================
 * Esquema actualizado de 11 columnas de negocio en la hoja "Data":
 *   Columna A (0): PERSONA
 *   Columna B (1): FEC. CONTACTO.
 *   Columna C (2): CERTIFICADOS
 *   Columna D (3): USUARIO ASIG.
 *   Columna E (4): MODALIDAD(E)
 *   Columna F (5): MEDIO CONTACTO
 *   Columna G (6): ULTIMA GESTIÓN
 *   Columna H (7): FECHA PROG. GESTIÓN
 *   Columna I (8): OBSERVACIONES
 *   Columna J (9): PROCESO
 *   Columna K (10): USUARIO
 *   Columna L (11): HASH_ID (opcional)
 *   Columna M (12): ULTIMA_ACTUALIZACION_RPA (opcional)
 * ============================================================================
 */

var DEFAULT_SHEET_NAME = 'Data';

var HEADERS = [
  'PERSONA',
  'FEC. CONTACTO.',
  'CERTIFICADOS',
  'USUARIO ASIG.',
  'MODALIDAD(E)',
  'MEDIO CONTACTO',
  'ULTIMA GESTIÓN',
  'FECHA PROG. GESTIÓN',
  'OBSERVACIONES',
  'PROCESO',
  'USUARIO',
  'HASH_ID',
  'ULTIMA_ACTUALIZACION_RPA'
];

function getOrCreateSheet_(sheetName) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var name = sheetName || DEFAULT_SHEET_NAME;
  var sheet = ss.getSheetByName(name) || ss.getSheetByName('Data') || ss.getSheetByName('RAW_PROSPECTOS');

  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.appendRow(HEADERS);
    var headerRange = sheet.getRange(1, 1, 1, HEADERS.length);
    headerRange.setFontWeight('bold');
    headerRange.setBackground('#003366');
    headerRange.setFontColor('#ffffff');
    sheet.setFrozenRows(1);
  } else if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    sheet.setFrozenRows(1);
  }

  return sheet;
}

function formatCellDate_(val) {
  if (!val) return '';
  if (Object.prototype.toString.call(val) === '[object Date]') {
    if (isNaN(val.getTime())) return '';
    return Utilities.formatDate(val, Session.getScriptTimeZone() || 'America/Lima', 'yyyy-MM-dd');
  }
  var str = String(val).trim();
  var iso = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return iso[1] + '-' + iso[2] + '-' + iso[3];
  var d = new Date(str);
  if (!isNaN(d.getTime()) && str.length > 8) {
    return Utilities.formatDate(d, Session.getScriptTimeZone() || 'America/Lima', 'yyyy-MM-dd');
  }
  return str;
}

function buildCompositeKey_(persona, fechaContacto, usuarioAsignado) {
  return [
    String(persona || '').trim().toUpperCase(),
    formatCellDate_(fechaContacto),
    String(usuarioAsignado || '').trim().toUpperCase()
  ].join('|');
}

/**
 * doPost(e): Recibe los registros del Bot RPA y aplica Upsert sobre la hoja "Data"
 * preservando el monto manual en CERTIFICADOS si en Átix viniera vacío.
 */
function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.tryLock(30000);

  try {
    if (!e || !e.postData || !e.postData.contents) {
      return buildJsonResponse_({ ok: false, error: 'Payload vacío' });
    }

    var body = JSON.parse(e.postData.contents);
    var sheetName = body.hoja || DEFAULT_SHEET_NAME;
    var incomingList = Array.isArray(body) ? body : (body.prospectos || []);

    var sheet = getOrCreateSheet_(sheetName);
    var lastRow = sheet.getLastRow();
    var lastCol = Math.max(sheet.getLastColumn(), 13);

    var existingMap = {};
    var existingData = [];

    if (lastRow > 1) {
      existingData = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
      for (var i = 0; i < existingData.length; i++) {
        var r = existingData[i];
        var key = buildCompositeKey_(r[0], r[1], r[3] || r[10]);
        if (key && key !== '||') {
          existingMap[key] = i;
        }
      }
    }

    var insertados = 0;
    var actualizados = 0;
    var rowsToAppend = [];
    var nowIso = new Date().toISOString();

    for (var j = 0; j < incomingList.length; j++) {
      var item = incomingList[j];
      var key = buildCompositeKey_(item.persona, item.fecha_contacto, item.usuario_asignado || item.usuario_creador);
      if (!key || key === '||') continue;

      if (existingMap[key] !== undefined && existingMap[key] >= 0) {
        var idx = existingMap[key];
        // Si ya había un monto manual en CERTIFICADOS (col C = idx 2) y el RPA trae vacío, se respeta el monto existente
        if (item.certificados !== undefined && item.certificados !== '') {
          existingData[idx][2] = item.certificados;
        }
        existingData[idx][6] = item.ultima_gestion || existingData[idx][6] || '';
        existingData[idx][7] = item.fecha_prog_gestion || existingData[idx][7] || '';
        existingData[idx][8] = item.observaciones || existingData[idx][8] || '';
        existingData[idx][9] = item.proceso || existingData[idx][9] || '';
        existingData[idx][10] = item.usuario_creador || existingData[idx][10] || '';
        existingData[idx][11] = item.hash_id || '';
        existingData[idx][12] = nowIso;
        actualizados++;
      } else {
        rowsToAppend.push([
          item.persona || '',
          item.fecha_contacto || '',
          item.certificados !== undefined ? item.certificados : '',
          item.usuario_asignado || '',
          item.modalidad || '',
          item.medio_contacto || '',
          item.ultima_gestion || '',
          item.fecha_prog_gestion || '',
          item.observaciones || '',
          item.proceso || '',
          item.usuario_creador || '',
          item.hash_id || '',
          nowIso
        ]);
        existingMap[key] = -1;
        insertados++;
      }
    }

    if (actualizados > 0 && existingData.length > 0) {
      sheet.getRange(2, 1, existingData.length, 13).setValues(existingData);
    }

    if (rowsToAppend.length > 0) {
      var startRow = sheet.getLastRow() + 1;
      sheet.getRange(startRow, 1, rowsToAppend.length, 13).setValues(rowsToAppend);
    }

    return buildJsonResponse_({
      ok: true,
      insertados: insertados,
      actualizados: actualizados,
      total_recibidos: incomingList.length,
      updated_at: nowIso
    });
  } catch (err) {
    return buildJsonResponse_({ ok: false, error: err.toString() });
  } finally {
    lock.releaseLock();
  }
}

/**
 * doGet(e): Lee dinámicamente la hoja "Data" con CERTIFICADOS
 */
function doGet(e) {
  try {
    var sheetName = (e && e.parameter && e.parameter.hoja) ? e.parameter.hoja : DEFAULT_SHEET_NAME;
    var sheet = getOrCreateSheet_(sheetName);
    var lastRow = sheet.getLastRow();
    var lastCol = Math.max(sheet.getLastColumn(), 11);

    if (lastRow <= 1) {
      return buildJsonResponse_({ ok: true, total: 0, prospectos: [] });
    }

    var values = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
    var prospectos = [];

    for (var i = 0; i < values.length; i++) {
      var row = values[i];
      if (!row[0] && !row[1]) continue;

      prospectos.push({
        hash_id: String(row[11] || ('ROW-' + (i + 2))).trim(),
        persona: String(row[0] || '').trim(),
        fecha_contacto: formatCellDate_(row[1]),
        certificados: row[2] !== undefined && row[2] !== null ? String(row[2]).trim() : '',
        usuario_asignado: String(row[3] || '').trim(),
        modalidad: String(row[4] || '').trim(),
        medio_contacto: String(row[5] || '').trim(),
        ultima_gestion: String(row[6] || '').trim(),
        fecha_prog_gestion: formatCellDate_(row[7]),
        observaciones: String(row[8] || '').trim(),
        proceso: String(row[9] || '').trim(),
        usuario_creador: String(row[10] || '').trim()
      });
    }

    return buildJsonResponse_({
      ok: true,
      total: prospectos.length,
      updated_at: new Date().toISOString(),
      prospectos: prospectos
    });
  } catch (err) {
    return buildJsonResponse_({ ok: false, error: err.toString(), prospectos: [] });
  }
}

function buildJsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
