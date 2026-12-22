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
  'USUARIO',
  'FECHA GESTIÓN'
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
    usuario_creador: findIdx(['USUARIO'], 10),
    fecha_gestion: findIdx(['FECHA GESTION', 'FECHA GESTIÓN'], 11)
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

    // Rutas del Módulo de Dirección Comercial, Cartera Propia & Compromisos
    if (body && body.action) {
      if (body.action === 'setupGestionComercial') {
        return buildJsonResponse_(setupGestionComercialSheets());
      }
      if (body.action === 'saveAsesores') {
        return handleSaveAsesores_(body);
      }
      if (body.action === 'saveCompromisos') {
        return handleSaveCompromisos_(body);
      }
      if (body.action === 'saveSeguimiento') {
        return handleSaveSeguimiento_(body);
      }
      if (body.action === 'saveClientesCalientes') {
        return handleSaveClientesCalientes_(body);
      }
    }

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
        if (colMap.fecha_gestion >= 0 && item.fecha_gestion !== undefined) {
          rowArr[colMap.fecha_gestion] = item.fecha_gestion || rowArr[colMap.fecha_gestion] || '';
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
        if (colMap.fecha_gestion >= 0) {
          newRow[colMap.fecha_gestion] = item.fecha_gestion || '';
        }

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
    var action = (e && e.parameter && e.parameter.action) ? String(e.parameter.action).trim() : '';
    if (action === 'getGestionComercial') {
      return handleGetGestionComercial_(e.parameter.mes || '');
    }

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
        usuario_creador: String(row[colMap.usuario_creador] || '').trim(),
        fecha_gestion: colMap.fecha_gestion >= 0 && row[colMap.fecha_gestion] !== undefined ? String(row[colMap.fecha_gestion]).trim() : ''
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

// ============================================================================
// MÓDULO DIRECCIÓN COMERCIAL, CARTERA PROPIA & COMPROMISOS (2027+)
// ============================================================================

var SHEET_ASESORES = 'Equipo_Asesores';
var HEADERS_ASESORES = [
  'ID_ASESOR',
  'NOMBRE',
  'USUARIO_ATIX',
  'SUPERVISOR',
  'EQUIPO',
  'FECHA_INGRESO',
  'META_DIARIA_CP',
  'ESTADO'
];

var SHEET_COMPROMISOS = 'Compromisos_Mensuales';
var HEADERS_COMPROMISOS = [
  'MES',
  'ID_ASESOR',
  'TICKET_PROMEDIO',
  'RESULTADO_MES_ANT',
  'CORTES_JSON',
  'TOTAL_VENTAS',
  'MONTO_PROYECTADO',
  'ACTUALIZADO_EN'
];

var SHEET_SEGUIMIENTO = 'Seguimiento_Reuniones';
var HEADERS_SEGUIMIENTO = [
  'MES',
  'FECHA_CORTE',
  'ID_ASESOR',
  'PROSPECTOS_MKT',
  'PROSPECTOS_CP',
  'PROSPECTOS_AJUSTE',
  'CITAS',
  'SEPARACIONES',
  'VENTAS',
  'INMUEBLE',
  'ADV',
  'ACTUALIZADO_EN'
];

var SHEET_CLIENTES_CALIENTES = 'Clientes_Calientes';
var HEADERS_CLIENTES_CALIENTES = [
  'ID_REGISTRO',
  'MES',
  'FECHA_REUNION',
  'ID_ASESOR',
  'CLIENTE',
  'ORIGEN',
  'MONTO_ESTIMADO',
  'FECHA_CIERRE_EST',
  'ETAPA',
  'OBSERVACION'
];

function ensureCustomSheet_(sheetName, headers) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
    sheet.appendRow(headers);
    var headerRange = sheet.getRange(1, 1, 1, headers.length);
    headerRange.setFontWeight('bold');
    headerRange.setBackground('#002B5B');
    headerRange.setFontColor('#ffffff');
    sheet.setFrozenRows(1);
    for (var c = 1; c <= headers.length; c++) {
      sheet.autoResizeColumn(c);
    }
  } else if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

/**
 * Función ejecutable manualmente desde el editor de Apps Script
 * Crea las 4 hojas nuevas del módulo de Dirección Comercial sin alterar "Data".
 */
function setupGestionComercialSheets() {
  ensureCustomSheet_(SHEET_ASESORES, HEADERS_ASESORES);
  ensureCustomSheet_(SHEET_COMPROMISOS, HEADERS_COMPROMISOS);
  ensureCustomSheet_(SHEET_SEGUIMIENTO, HEADERS_SEGUIMIENTO);
  ensureCustomSheet_(SHEET_CLIENTES_CALIENTES, HEADERS_CLIENTES_CALIENTES);
  return {
    ok: true,
    sheets: [SHEET_ASESORES, SHEET_COMPROMISOS, SHEET_SEGUIMIENTO, SHEET_CLIENTES_CALIENTES],
    message: 'Hojas de Dirección Comercial verificadas/creadas correctamente.'
  };
}

function readSheetRowsAsObjects_(sheetName, headers) {
  var sheet = ensureCustomSheet_(sheetName, headers);
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];
  var values = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
  var list = [];
  for (var i = 0; i < values.length; i++) {
    var r = values[i];
    var obj = {};
    var hasData = false;
    for (var j = 0; j < headers.length; j++) {
      var val = r[j];
      if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
        val = Utilities.formatDate(val, Session.getScriptTimeZone() || 'America/Lima', 'yyyy-MM-dd');
      }
      obj[headers[j]] = val !== undefined && val !== null ? val : '';
      if (String(obj[headers[j]]).trim() !== '') hasData = true;
    }
    if (hasData) list.push(obj);
  }
  return list;
}

function normalizeMes_(val) {
  if (!val) return '';
  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, Session.getScriptTimeZone() || 'America/Lima', 'yyyy-MM');
  }
  var s = String(val).trim();
  var m = s.match(/^(\d{4})-(\d{2})/);
  if (m) return m[1] + '-' + m[2];
  return s;
}

function handleGetGestionComercial_(mes) {
  var targetMes = normalizeMes_(mes);
  var asesoresRaw = readSheetRowsAsObjects_(SHEET_ASESORES, HEADERS_ASESORES);
  var compromisosRaw = readSheetRowsAsObjects_(SHEET_COMPROMISOS, HEADERS_COMPROMISOS);
  var seguimientosRaw = readSheetRowsAsObjects_(SHEET_SEGUIMIENTO, HEADERS_SEGUIMIENTO);
  var clientesRaw = readSheetRowsAsObjects_(SHEET_CLIENTES_CALIENTES, HEADERS_CLIENTES_CALIENTES);

  var mesesMap = {};
  compromisosRaw.forEach(function (c) {
    var m = normalizeMes_(c.MES);
    if (m) mesesMap[m] = true;
  });
  seguimientosRaw.forEach(function (s) {
    var m = normalizeMes_(s.MES);
    if (m) mesesMap[m] = true;
  });

  var compromisos = compromisosRaw
    .filter(function (c) { return !targetMes || normalizeMes_(c.MES) === targetMes; })
    .map(function (c) {
      var cortes = {};
      try {
        cortes = c.CORTES_JSON ? JSON.parse(String(c.CORTES_JSON)) : {};
      } catch (err) {
        cortes = {};
      }
      return {
        mes: normalizeMes_(c.MES),
        id_asesor: String(c.ID_ASESOR).trim(),
        ticket_promedio: Number(c.TICKET_PROMEDIO) || 50000,
        resultado_mes_ant: Number(c.RESULTADO_MES_ANT) || 0,
        cortes: cortes,
        total_ventas: Number(c.TOTAL_VENTAS) || 0,
        monto_proyectado: Number(c.MONTO_PROYECTADO) || 0,
        actualizado_en: String(c.ACTUALIZADO_EN || '')
      };
    });

  var seguimientos = seguimientosRaw
    .filter(function (s) { return !targetMes || normalizeMes_(s.MES) === targetMes; })
    .map(function (s) {
      return {
        mes: normalizeMes_(s.MES),
        fecha_corte: formatCellDate_(s.FECHA_CORTE),
        id_asesor: String(s.ID_ASESOR).trim(),
        prospectos_mkt: Number(s.PROSPECTOS_MKT) || 0,
        prospectos_cp: Number(s.PROSPECTOS_CP) || 0,
        prospectos_ajuste: s.PROSPECTOS_AJUSTE === '' ? '' : Number(s.PROSPECTOS_AJUSTE),
        citas: Number(s.CITAS) || 0,
        separaciones: Number(s.SEPARACIONES) || 0,
        ventas: Number(s.VENTAS) || 0,
        inmueble: Number(s.INMUEBLE) || 0,
        adv: Number(s.ADV) || 0,
        actualizado_en: String(s.ACTUALIZADO_EN || '')
      };
    });

  var clientesCalientes = clientesRaw
    .filter(function (cl) { return !targetMes || normalizeMes_(cl.MES) === targetMes; })
    .map(function (cl) {
      return {
        id_registro: String(cl.ID_REGISTRO).trim(),
        mes: normalizeMes_(cl.MES),
        fecha_reunion: formatCellDate_(cl.FECHA_REUNION),
        id_asesor: String(cl.ID_ASESOR).trim(),
        cliente: String(cl.CLIENTE || '').trim(),
        origen: String(cl.ORIGEN || 'MKT').trim(),
        monto_estimado: Number(cl.MONTO_ESTIMADO) || 50000,
        fecha_cierre_est: formatCellDate_(cl.FECHA_CIERRE_EST),
        etapa: String(cl.ETAPA || 'CITA').trim(),
        observacion: String(cl.OBSERVACION || '').trim()
      };
    });

  var asesores = asesoresRaw.map(function (a) {
    return {
      id_asesor: String(a.ID_ASESOR).trim(),
      nombre: String(a.NOMBRE || '').trim(),
      usuario_atix: String(a.USUARIO_ATIX || '').trim(),
      supervisor: String(a.SUPERVISOR || 'JORGE ROMERO').trim(),
      equipo: String(a.EQUIPO || 'EQUIPO 112').trim(),
      fecha_ingreso: formatCellDate_(a.FECHA_INGRESO),
      meta_diaria_cp: Number(a.META_DIARIA_CP) || 5,
      estado: String(a.ESTADO || 'ACTIVO').trim().toUpperCase()
    };
  });

  return buildJsonResponse_({
    ok: true,
    mes: targetMes,
    meses_disponibles: Object.keys(mesesMap).sort(),
    asesores: asesores,
    compromisos: compromisos,
    seguimientos: seguimientos,
    clientesCalientes: clientesCalientes,
    updated_at: new Date().toISOString()
  });
}

function handleSaveAsesores_(body) {
  var list = Array.isArray(body.asesores) ? body.asesores : [];
  var sheet = ensureCustomSheet_(SHEET_ASESORES, HEADERS_ASESORES);
  var lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    sheet.getRange(2, 1, lastRow - 1, HEADERS_ASESORES.length).clearContent();
  }
  if (list.length > 0) {
    var rows = list.map(function (a) {
      return [
        String(a.id_asesor || '').trim(),
        String(a.nombre || '').trim().toUpperCase(),
        String(a.usuario_atix || '').trim().toUpperCase(),
        String(a.supervisor || 'JORGE ROMERO').trim().toUpperCase(),
        String(a.equipo || 'EQUIPO 112').trim().toUpperCase(),
        formatCellDate_(a.fecha_ingreso),
        Number(a.meta_diaria_cp) || 5,
        String(a.estado || 'ACTIVO').trim().toUpperCase()
      ];
    });
    sheet.getRange(2, 1, rows.length, HEADERS_ASESORES.length).setValues(rows);
  }
  return buildJsonResponse_({ ok: true, total: list.length, updated_at: new Date().toISOString() });
}

function handleSaveCompromisos_(body) {
  var mes = normalizeMes_(body.mes);
  var list = Array.isArray(body.compromisos) ? body.compromisos : [];
  if (!mes) return buildJsonResponse_({ ok: false, error: 'Falta el parámetro mes.' });

  var sheet = ensureCustomSheet_(SHEET_COMPROMISOS, HEADERS_COMPROMISOS);
  var existing = readSheetRowsAsObjects_(SHEET_COMPROMISOS, HEADERS_COMPROMISOS);
  var keptRows = [];
  for (var i = 0; i < existing.length; i++) {
    if (normalizeMes_(existing[i].MES) !== mes) {
      var rowOut = HEADERS_COMPROMISOS.map(function (h) { return existing[i][h]; });
      rowOut[0] = "'" + normalizeMes_(existing[i].MES);
      keptRows.push(rowOut);
    }
  }

  var nowIso = new Date().toISOString();
  list.forEach(function (c) {
    keptRows.push([
      "'" + mes,
      String(c.id_asesor || '').trim(),
      Number(c.ticket_promedio) || 50000,
      Number(c.resultado_mes_ant) || 0,
      JSON.stringify(c.cortes || {}),
      Number(c.total_ventas) || 0,
      Number(c.monto_proyectado) || 0,
      nowIso
    ]);
  });

  var lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    sheet.getRange(2, 1, lastRow - 1, HEADERS_COMPROMISOS.length).clearContent();
  }
  if (keptRows.length > 0) {
    sheet.getRange(2, 1, keptRows.length, HEADERS_COMPROMISOS.length).setValues(keptRows);
  }
  return buildJsonResponse_({ ok: true, mes: mes, total: list.length, updated_at: nowIso });
}

function handleSaveSeguimiento_(body) {
  var mes = normalizeMes_(body.mes);
  var fechaCorte = formatCellDate_(body.fecha_corte);
  var list = Array.isArray(body.seguimientos) ? body.seguimientos : [];
  if (!mes || !fechaCorte) {
    return buildJsonResponse_({ ok: false, error: 'Falta mes o fecha_corte.' });
  }

  var sheet = ensureCustomSheet_(SHEET_SEGUIMIENTO, HEADERS_SEGUIMIENTO);
  var existing = readSheetRowsAsObjects_(SHEET_SEGUIMIENTO, HEADERS_SEGUIMIENTO);
  var keptRows = [];
  for (var i = 0; i < existing.length; i++) {
    var sameMes = normalizeMes_(existing[i].MES) === mes;
    var sameFecha = formatCellDate_(existing[i].FECHA_CORTE) === fechaCorte;
    if (!(sameMes && sameFecha)) {
      var rowOut = HEADERS_SEGUIMIENTO.map(function (h) { return existing[i][h]; });
      rowOut[0] = "'" + normalizeMes_(existing[i].MES);
      keptRows.push(rowOut);
    }
  }

  var nowIso = new Date().toISOString();
  list.forEach(function (s) {
    keptRows.push([
      "'" + mes,
      "'" + fechaCorte,
      String(s.id_asesor || '').trim(),
      Number(s.prospectos_mkt) || 0,
      Number(s.prospectos_cp) || 0,
      s.prospectos_ajuste === '' || s.prospectos_ajuste === null || s.prospectos_ajuste === undefined ? '' : Number(s.prospectos_ajuste),
      Number(s.citas) || 0,
      Number(s.separaciones) || 0,
      Number(s.ventas) || 0,
      Number(s.inmueble) || 0,
      Number(s.adv) || 0,
      nowIso
    ]);
  });

  var lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    sheet.getRange(2, 1, lastRow - 1, HEADERS_SEGUIMIENTO.length).clearContent();
  }
  if (keptRows.length > 0) {
    sheet.getRange(2, 1, keptRows.length, HEADERS_SEGUIMIENTO.length).setValues(keptRows);
  }
  return buildJsonResponse_({ ok: true, mes: mes, fecha_corte: fechaCorte, total: list.length, updated_at: nowIso });
}

function handleSaveClientesCalientes_(body) {
  var mes = normalizeMes_(body.mes);
  var list = Array.isArray(body.clientesCalientes) ? body.clientesCalientes : [];
  if (!mes) return buildJsonResponse_({ ok: false, error: 'Falta el parámetro mes.' });

  var sheet = ensureCustomSheet_(SHEET_CLIENTES_CALIENTES, HEADERS_CLIENTES_CALIENTES);
  var existing = readSheetRowsAsObjects_(SHEET_CLIENTES_CALIENTES, HEADERS_CLIENTES_CALIENTES);
  var keptRows = [];
  for (var i = 0; i < existing.length; i++) {
    if (normalizeMes_(existing[i].MES) !== mes) {
      var rowOut = HEADERS_CLIENTES_CALIENTES.map(function (h) { return existing[i][h]; });
      rowOut[1] = "'" + normalizeMes_(existing[i].MES);
      keptRows.push(rowOut);
    }
  }

  list.forEach(function (cl) {
    keptRows.push([
      String(cl.id_registro || ('CL-' + new Date().getTime())).trim(),
      "'" + mes,
      formatCellDate_(cl.fecha_reunion),
      String(cl.id_asesor || '').trim(),
      String(cl.cliente || '').trim(),
      String(cl.origen || 'MKT').trim(),
      Number(cl.monto_estimado) || 50000,
      formatCellDate_(cl.fecha_cierre_est),
      String(cl.etapa || 'CITA').trim(),
      String(cl.observacion || '').trim()
    ]);
  });

  var lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    sheet.getRange(2, 1, lastRow - 1, HEADERS_CLIENTES_CALIENTES.length).clearContent();
  }
  if (keptRows.length > 0) {
    sheet.getRange(2, 1, keptRows.length, HEADERS_CLIENTES_CALIENTES.length).setValues(keptRows);
  }
  return buildJsonResponse_({ ok: true, mes: mes, total: list.length, updated_at: new Date().toISOString() });
}
