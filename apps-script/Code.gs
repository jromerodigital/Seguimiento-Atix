/**
 * ============================================================================
 * CONECTOR GOOGLE SHEETS — REPORTE AATIX FONBIENES (HOJA: Data)
 * ============================================================================
 * Versión Blindada con Mapeo Dinámico de Cabeceras:
 * Detecta automáticamente la posición exacta de cada columna leyendo la Fila 1:
 *   - PERSONA
 *   - FEC. CONTACTO.
 *   - CERTIFICADOS
 *   - USUARIO ASIG.
 *   - MODALIDAD(E)
 *   - MEDIO CONTACTO
 *   - ULTIMA GESTIÓN
 *   - FECHA PROG. GESTIÓN
 *   - OBSERVACIONES
 *   - PROCESO
 *   - USUARIO
 *
 * Lógica Upsert en doPost(e):
 *   - Si el prospecto ya existe en la hoja (misma PERSONA + FEC. CONTACTO.),
 *     actualiza sus gestiones, observaciones, proceso, asesor y certificados
 *     (respetando montos manuales previos en CERTIFICADOS si Átix viene vacío).
 *   - Si no existe, lo agrega al final sin duplicar.
 * ============================================================================
 */

var DEFAULT_SHEET_NAME = 'Data';

var DEFAULT_HEADERS = [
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
  'USUARIO'
];

function normalizeHeader_(text) {
  return String(text || '')
    .toUpperCase()
    .replace(/[ÁÀÄ]/g, 'A')
    .replace(/[ÉÈË]/g, 'E')
    .replace(/[ÍÌÏ]/g, 'I')
    .replace(/[ÓÒÖ]/g, 'O')
    .replace(/[ÚÙÜ]/g, 'U')
    .replace(/[^A-Z0-9 ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function getOrCreateSheet_(sheetName) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var name = sheetName || DEFAULT_SHEET_NAME;
  var sheet = ss.getSheetByName(name) || ss.getSheetByName('Data') || ss.getSheetByName('RAW_PROSPECTOS');

  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.appendRow(DEFAULT_HEADERS);
    var headerRange = sheet.getRange(1, 1, 1, DEFAULT_HEADERS.length);
    headerRange.setFontWeight('bold');
    headerRange.setBackground('#002B5B');
    headerRange.setFontColor('#ffffff');
    sheet.setFrozenRows(1);
  } else if (sheet.getLastRow() === 0) {
    sheet.appendRow(DEFAULT_HEADERS);
    sheet.setFrozenRows(1);
  }

  return sheet;
}

/**
 * Descubre en qué índice (0-based) está cada columna según la Fila 1 de la hoja
 */
function resolveColumnMap_(sheet) {
  var lastCol = Math.max(sheet.getLastColumn(), DEFAULT_HEADERS.length);
  var rawHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var normHeaders = rawHeaders.map(normalizeHeader_);

  function findIdx(candidates, fallbackIdx) {
    for (var c = 0; c < candidates.length; c++) {
      var target = normalizeHeader_(candidates[c]);
      for (var i = 0; i < normHeaders.length; i++) {
        if (normHeaders[i] === target) return i;
      }
    }
    for (var c2 = 0; c2 < candidates.length; c2++) {
      var target2 = normalizeHeader_(candidates[c2]);
      for (var j = 0; j < normHeaders.length; j++) {
        if (normHeaders[j] && normHeaders[j].indexOf(target2) !== -1) return j;
      }
    }
    return fallbackIdx;
  }

  return {
    totalCols: lastCol,
    persona: findIdx(['PERSONA', 'CLIENTE'], 0),
    fecha_contacto: findIdx(['FEC CONTACTO', 'FECHA CONTACTO'], 1),
    certificados: findIdx(['CERTIFICADOS', 'CERTIFICADO'], 2),
    usuario_asignado: findIdx(['USUARIO ASIG', 'ASESOR'], 3),
    modalidad: findIdx(['MODALIDADE', 'MODALIDAD'], 4),
    medio_contacto: findIdx(['MEDIO CONTACTO', 'ORIGEN'], 5),
    ultima_gestion: findIdx(['ULTIMA GESTION'], 6),
    fecha_prog_gestion: findIdx(['FECHA PROG GESTION', 'FECHA PROG'], 7),
    observaciones: findIdx(['OBSERVACIONES'], 8),
    proceso: findIdx(['PROCESO', 'ESTATUS'], 9),
    usuario_creador: findIdx(['USUARIO'], 10)
  };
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
  var latam = str.match(/^(\d{2})[\/\-](\d{2})[\/\-](\d{4})/);
  if (latam) return latam[3] + '-' + latam[2] + '-' + latam[1];
  var d = new Date(str);
  if (!isNaN(d.getTime()) && str.length > 8) {
    return Utilities.formatDate(d, Session.getScriptTimeZone() || 'America/Lima', 'yyyy-MM-dd');
  }
  return str;
}

function buildKey_(persona, fecha) {
  var p = String(persona || '').replace(/\s+/g, ' ').trim().toUpperCase();
  var f = formatCellDate_(fecha);
  if (!p) return '';
  return p + '|' + f;
}

/**
 * doPost(e): Recibe prospectos desde la Extensión de Chrome o Bot RPA y hace Upsert en "Data"
 */
function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.tryLock(30000);

  try {
    if (!e || !e.postData || !e.postData.contents) {
      return buildJsonResponse_({ ok: false, error: 'No se recibieron datos en POST.' });
    }

    var body = JSON.parse(e.postData.contents);
    var sheetName = body.hoja || DEFAULT_SHEET_NAME;
    var incomingList = Array.isArray(body) ? body : (body.prospectos || []);

    var sheet = getOrCreateSheet_(sheetName);
    var colMap = resolveColumnMap_(sheet);
    var lastRow = sheet.getLastRow();
    var numCols = colMap.totalCols;

    // Contar ocurrencias para soportar si una misma persona ingresó 2 veces el mismo día
    var existingMap = {};
    var existingData = [];
    var existingKeyCounts = {};

    if (lastRow > 1) {
      existingData = sheet.getRange(2, 1, lastRow - 1, numCols).getValues();
      for (var i = 0; i < existingData.length; i++) {
        var r = existingData[i];
        var baseK = buildKey_(r[colMap.persona], r[colMap.fecha_contacto]);
        if (!baseK) continue;
        var count = (existingKeyCounts[baseK] || 0) + 1;
        existingKeyCounts[baseK] = count;
        existingMap[baseK + '#' + count] = i;
      }
    }

    var insertados = 0;
    var actualizados = 0;
    var rowsToAppend = [];
    var incomingKeyCounts = {};

    for (var j = 0; j < incomingList.length; j++) {
      var item = incomingList[j];
      var baseKey = buildKey_(item.persona, item.fecha_contacto);
      if (!baseKey) continue;

      var occ = (incomingKeyCounts[baseKey] || 0) + 1;
      incomingKeyCounts[baseKey] = occ;
      var uniqueKey = baseKey + '#' + occ;

      if (existingMap[uniqueKey] !== undefined && existingMap[uniqueKey] >= 0) {
        var idx = existingMap[uniqueKey];
        var rowArr = existingData[idx];

        // Conservar monto manual en CERTIFICADOS si el entrante viene vacío o 0
        if (colMap.certificados >= 0 && item.certificados !== undefined && item.certificados !== '' && item.certificados !== 0) {
          rowArr[colMap.certificados] = item.certificados;
        }
        if (item.usuario_asignado) {
          rowArr[colMap.usuario_asignado] = item.usuario_asignado;
        }
        if (item.modalidad) {
          rowArr[colMap.modalidad] = item.modalidad;
        }
        if (item.medio_contacto) {
          rowArr[colMap.medio_contacto] = item.medio_contacto;
        }
        if (item.ultima_gestion !== undefined) {
          rowArr[colMap.ultima_gestion] = item.ultima_gestion || rowArr[colMap.ultima_gestion] || '';
        }
        if (item.fecha_prog_gestion !== undefined) {
          rowArr[colMap.fecha_prog_gestion] = item.fecha_prog_gestion || rowArr[colMap.fecha_prog_gestion] || '';
        }
        if (item.observaciones !== undefined) {
          rowArr[colMap.observaciones] = item.observaciones || rowArr[colMap.observaciones] || '';
        }
        if (item.proceso) {
          // Si en Sheets ya fue marcado manualmente como CERRADO o VENTA y Átix aún dice otro estado, respetar CERRADO/VENTA si tiene certificado
          var currentProc = String(rowArr[colMap.proceso] || '').trim().toUpperCase();
          var hasManualSale = (currentProc === 'CERRADO' || currentProc === 'VENTA') && rowArr[colMap.certificados];
          if (!hasManualSale) {
            rowArr[colMap.proceso] = item.proceso;
          }
        }
        if (item.usuario_creador) {
          rowArr[colMap.usuario_creador] = item.usuario_creador;
        }

        actualizados++;
      } else {
        var newRow = new Array(numCols).fill('');
        newRow[colMap.persona] = item.persona || '';
        newRow[colMap.fecha_contacto] = formatCellDate_(item.fecha_contacto);
        if (colMap.certificados >= 0) {
          newRow[colMap.certificados] = item.certificados !== undefined && item.certificados !== 0 ? item.certificados : '';
        }
        newRow[colMap.usuario_asignado] = item.usuario_asignado || '';
        newRow[colMap.modalidad] = item.modalidad || '';
        newRow[colMap.medio_contacto] = item.medio_contacto || '';
        newRow[colMap.ultima_gestion] = item.ultima_gestion || '';
        newRow[colMap.fecha_prog_gestion] = formatCellDate_(item.fecha_prog_gestion);
        newRow[colMap.observaciones] = item.observaciones || '';
        newRow[colMap.proceso] = item.proceso || '';
        newRow[colMap.usuario_creador] = item.usuario_creador || '';

        rowsToAppend.push(newRow);
        existingMap[uniqueKey] = -1;
        insertados++;
      }
    }

    if (actualizados > 0 && existingData.length > 0) {
      sheet.getRange(2, 1, existingData.length, numCols).setValues(existingData);
    }

    if (rowsToAppend.length > 0) {
      var startRow = sheet.getLastRow() + 1;
      sheet.getRange(startRow, 1, rowsToAppend.length, numCols).setValues(rowsToAppend);
    }

    return buildJsonResponse_({
      ok: true,
      insertados: insertados,
      actualizados: actualizados,
      total_recibidos: incomingList.length,
      updated_at: new Date().toISOString()
    });
  } catch (err) {
    return buildJsonResponse_({ ok: false, error: err.toString() });
  } finally {
    lock.releaseLock();
  }
}

/**
 * doGet(e): Devuelve todos los prospectos de "Data" mapeados dinámicamente por cabecera
 */
function doGet(e) {
  try {
    var sheetName = (e && e.parameter && e.parameter.hoja) ? e.parameter.hoja : DEFAULT_SHEET_NAME;
    var sheet = getOrCreateSheet_(sheetName);
    var colMap = resolveColumnMap_(sheet);
    var lastRow = sheet.getLastRow();

    if (lastRow <= 1) {
      return buildJsonResponse_({ ok: true, total: 0, prospectos: [] });
    }

    var values = sheet.getRange(2, 1, lastRow - 1, colMap.totalCols).getValues();
    var prospectos = [];

    for (var i = 0; i < values.length; i++) {
      var row = values[i];
      var personaVal = String(row[colMap.persona] || '').trim();
      var fechaVal = formatCellDate_(row[colMap.fecha_contacto]);
      if (!personaVal && !fechaVal) continue;

      prospectos.push({
        hash_id: 'ROW-' + (i + 2),
        persona: personaVal,
        fecha_contacto: fechaVal,
        certificados: colMap.certificados >= 0 && row[colMap.certificados] !== undefined ? String(row[colMap.certificados]).trim() : '',
        usuario_asignado: String(row[colMap.usuario_asignado] || '').trim(),
        modalidad: String(row[colMap.modalidad] || '').trim(),
        medio_contacto: String(row[colMap.medio_contacto] || '').trim(),
        ultima_gestion: String(row[colMap.ultima_gestion] || '').trim(),
        fecha_prog_gestion: formatCellDate_(row[colMap.fecha_prog_gestion]),
        observaciones: String(row[colMap.observaciones] || '').trim(),
        proceso: String(row[colMap.proceso] || '').trim(),
        usuario_creador: String(row[colMap.usuario_creador] || '').trim()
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
