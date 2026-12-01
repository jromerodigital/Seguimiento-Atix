/**
 * Content Script — Sincronizador Automático de Prospectos Átix -> Google Sheets ("Data")
 * Ejecuta automáticamente en el propio navegador del usuario:
 *   1. Filtro de Periodo ("Este Mes" + clic en BUSCAR) o captura del filtro actual en pantalla.
 *   2. Espera de loaders / spinners de Átix y DataTables.
 *   3. Apertura del botón "Columnas" (icono ojo) para activar PROCESO, USUARIO y CERTIFICADO si están ocultas.
 *   4. Cambio de "Mostrar: 10" a "100" (máximo disponible) y recorrido completo de paginación ("Siguiente").
 *   5. Identificación exacta de las 11 columnas por nombre de cabecera y envío Upsert a Google Sheets.
 */
(function () {
  const url = window.location.href;

  // No mostrar en login ni en validación OTP
  if (
    url.includes('/vista/index.jsp') ||
    url.includes('/vista/validarAcceso.jsp') ||
    document.querySelector('#txtUsuario')
  ) {
    return;
  }

  const isProspectosPage = url.includes('/vtas/prospcto/');
  const DASHBOARD_LIVE_URL = 'https://jromerodigital.github.io/Seguimiento-Atix/';

  const sleep = (ms) => new Promise((res) => setTimeout(res, ms));

  function cleanText(val) {
    if (!val) return '';
    return String(val)
      .replace(/[\r\n\t]+/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  function normalizeHeader(val) {
    return cleanText(val)
      .toUpperCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^A-Z0-9 ]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function normalizeDateIso(val) {
    const str = cleanText(val);
    if (!str) return '';
    const iso = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
    const latam = str.match(/^(\d{2})[\/\-](\d{2})[\/\-](\d{4})/);
    if (latam) return `${latam[3]}-${latam[2]}-${latam[1]}`;
    return str;
  }

  function getCurrentMonthRangeDmy() {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth();
    const lastDay = new Date(y, m + 1, 0).getDate();
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(1)}/${pad(m + 1)}/${y} - ${pad(lastDay)}/${pad(m + 1)}/${y}`;
  }

  function isVisible(el) {
    if (!el) return false;
    const style = window.getComputedStyle(el);
    return (
      style.display !== 'none' &&
      style.visibility !== 'hidden' &&
      el.offsetParent !== null
    );
  }

  async function waitForTableReady(maxWaitMs = 25000) {
    const start = Date.now();
    await sleep(450);

    while (Date.now() - start < maxWaitMs) {
      const spinners = document.querySelectorAll(
        '.dataTables_processing, .blockUI, .blockOverlay, .loading, .preloader'
      );
      const anyBusy = Array.from(spinners).some((el) => isVisible(el));
      if (!anyBusy) break;
      await sleep(350);
    }
    await sleep(450);
  }

  /**
   * Identifica la tabla principal de LISTADO DE PROSPECTOS buscando la que contiene PERSONA y FEC. CONTACTO
   */
  function findProspectosTable() {
    const tables = Array.from(document.querySelectorAll('table'));
    for (const tbl of tables) {
      const headerText = normalizeHeader(
        Array.from(tbl.querySelectorAll('thead th'))
          .map((th) => th.innerText)
          .join(' ')
      );
      if (headerText.includes('PERSONA') && headerText.includes('CONTACTO')) {
        return tbl;
      }
    }
    return null;
  }

  function getVisibleTableHeaders(table) {
    if (!table) return [];
    return Array.from(table.querySelectorAll('thead tr th'))
      .filter((th) => isVisible(th))
      .map((th) => normalizeHeader(th.innerText));
  }

  /**
   * Paso 1: Aplicar filtro "Este Mes" en el campo Periodo y hacer clic en BUSCAR
   */
  async function applyEsteMesAndSearch(setStatus) {
    setStatus('Aplicando filtro "Este Mes" en Periodo...');

    // Intentar primero vía API nativa de jQuery daterangepicker en page-bridge.js
    window.postMessage({ source: 'FB_ATIX_CONTENT', action: 'APPLY_ESTE_MES' }, '*');
    await sleep(350);

    // Localizar botón BUSCAR
    const allButtons = Array.from(
      document.querySelectorAll('button, input[type="button"], input[type="submit"], a.btn')
    );
    const buscarBtn = allButtons.find(
      (b) => isVisible(b) && cleanText(b.innerText || b.value).toUpperCase() === 'BUSCAR'
    );

    // Localizar input de Periodo (cerca de BUSCAR o daterangepicker)
    const textInputs = Array.from(
      document.querySelectorAll('.content-wrapper input[type="text"], input[type="text"]')
    ).filter((inp) => isVisible(inp) && inp.type !== 'search' && !inp.closest('.dataTables_filter'));

    const periodoInput =
      textInputs.find(
        (inp) =>
          (inp.name || '').toLowerCase().includes('periodo') ||
          (inp.id || '').toLowerCase().includes('periodo') ||
          (inp.value || '').includes('/')
      ) || textInputs[0];

    const expectedRange = getCurrentMonthRangeDmy();
    if (periodoInput && cleanText(periodoInput.value) !== expectedRange) {
      periodoInput.focus();
      periodoInput.click();
      await sleep(500);

      // Buscar la opción "Este Mes" en el menú desplegable del daterangepicker
      const rangeItems = Array.from(
        document.querySelectorAll('.daterangepicker li, .ranges li, li')
      ).filter((li) => isVisible(li) && cleanText(li.innerText).toLowerCase() === 'este mes');

      if (rangeItems.length > 0) {
        rangeItems[0].click();
        await sleep(350);
      } else {
        periodoInput.value = expectedRange;
        periodoInput.dispatchEvent(new Event('input', { bubbles: true }));
        periodoInput.dispatchEvent(new Event('change', { bubbles: true }));

        const applyBtn = Array.from(
          document.querySelectorAll('.daterangepicker .applyBtn, button')
        ).find((b) => isVisible(b) && cleanText(b.innerText).toLowerCase() === 'aplicar');
        if (applyBtn) applyBtn.click();
        await sleep(350);
      }
    }

    if (!buscarBtn) {
      throw new Error('No se encontró el botón BUSCAR en la pantalla de Prospectos.');
    }

    setStatus('Ejecutando búsqueda en Átix (BUSCAR)...');
    buscarBtn.click();
    await waitForTableReady(30000);
  }

  /**
   * Paso 2: Verificar y activar columnas ocultas (PROCESO, USUARIO, CERTIFICADO) usando el botón del ojo ("Columnas")
   */
  async function ensureRequiredColumnsVisible(setStatus) {
    let table = findProspectosTable();
    if (!table) {
      await sleep(1000);
      table = findProspectosTable();
    }
    if (!table) {
      throw new Error(
        'No se detectó la tabla de Prospectos. Verifica que el botón BUSCAR haya cargado resultados.'
      );
    }

    const requiredCols = ['PROCESO', 'USUARIO', 'CERTIFICADO'];
    let visibleHeaders = getVisibleTableHeaders(table);
    const missing = requiredCols.filter(
      (req) => !visibleHeaders.some((h) => h === req || h.includes(req))
    );

    if (missing.length === 0) {
      return;
    }

    setStatus(`Activando columnas (${missing.join(', ')}) en panel de Columnas...`);

    // Localizar botón circular del ojo (Columnas)
    const eyeIcon = document.querySelector(
      'i.fa-eye, i.icon-eye, [title*="Columna" i], [data-original-title*="Columna" i]'
    );
    const eyeBtn = eyeIcon ? eyeIcon.closest('button, a') || eyeIcon : null;

    if (eyeBtn && isVisible(eyeBtn)) {
      eyeBtn.click();
      await sleep(550);
    }

    // Buscar los botones toggle de cada columna faltante
    for (const colName of missing) {
      const candidates = Array.from(
        document.querySelectorAll('button, a, span.btn, div.btn, .dt-button')
      ).filter((el) => {
        if (!isVisible(el)) return false;
        // Evitar hacer clic en cabeceras th
        if (el.closest('thead')) return false;
        const txt = normalizeHeader(el.innerText);
        return txt === colName || (colName === 'CERTIFICADO' && txt === 'CERTIFICADOS');
      });

      if (candidates.length > 0) {
        candidates[0].click();
        await sleep(350);
      }
    }

    await waitForTableReady(8000);
  }

  /**
   * Paso 3: Cambiar "Mostrar:" al máximo disponible (100 o Todos) y volver a la página 1
   */
  async function setMaxPageLength(setStatus) {
    const lengthSelect = document.querySelector(
      '.dataTables_length select, select[name*="_length"]'
    );

    if (lengthSelect) {
      let bestValue = lengthSelect.value;
      let maxNum = 0;

      for (const opt of Array.from(lengthSelect.options)) {
        const val = opt.value;
        const txt = opt.text.toUpperCase();
        if (val === '-1' || txt.includes('TODOS') || txt.includes('ALL')) {
          bestValue = val;
          break;
        }
        const n = parseInt(val, 10);
        if (!isNaN(n) && n > maxNum) {
          maxNum = n;
          bestValue = val;
        }
      }

      if (lengthSelect.value !== bestValue) {
        setStatus(`Cambiando vista a ${bestValue} registros por página...`);
        window.postMessage(
          { source: 'FB_ATIX_CONTENT', action: 'SET_MAX_PAGE_LENGTH' },
          '*'
        );
        await sleep(300);
        if (lengthSelect.value !== bestValue) {
          lengthSelect.value = bestValue;
          lengthSelect.dispatchEvent(new Event('change', { bubbles: true }));
        }
        await waitForTableReady(15000);
      }
    }

    // Asegurar que empezamos desde la Página 1
    const pageOneLink = Array.from(
      document.querySelectorAll('.dataTables_paginate a, .dataTables_paginate button')
    ).find((a) => isVisible(a) && cleanText(a.innerText) === '1');

    if (
      pageOneLink &&
      !pageOneLink.classList.contains('current') &&
      !(pageOneLink.parentElement && pageOneLink.parentElement.classList.contains('active'))
    ) {
      pageOneLink.click();
      await waitForTableReady(10000);
    }
  }

  /**
   * Paso 4: Recorrer todas las páginas extrayendo las 11 columnas requeridas
   */
  async function extractAllPages(setStatus) {
    const allProspectos = [];
    let pageNum = 1;

    while (true) {
      await waitForTableReady(15000);
      const table = findProspectosTable();
      if (!table) break;

      const visibleThs = Array.from(table.querySelectorAll('thead tr th')).filter((th) =>
        isVisible(th)
      );
      const headers = visibleThs.map((th) => normalizeHeader(th.innerText));

      const trs = Array.from(table.querySelectorAll('tbody tr'));
      let rowsInPage = 0;

      for (const tr of trs) {
        if (
          tr.classList.contains('dataTables_empty') ||
          tr.innerText.includes('Ningún dato') ||
          tr.innerText.includes('No se encontraron')
        ) {
          continue;
        }

        const tds = Array.from(tr.querySelectorAll('td')).filter((td) => isVisible(td));
        if (tds.length < 3) continue;

        const rowMap = {};
        tds.forEach((td, idx) => {
          const hKey = headers[idx] || `COL_${idx}`;
          rowMap[hKey] = cleanText(td.innerText);
        });

        const getCol = (candidates) => {
          for (const c of candidates) {
            const normC = normalizeHeader(c);
            if (rowMap[normC] !== undefined) return rowMap[normC];
          }
          const keys = Object.keys(rowMap);
          for (const c of candidates) {
            const normC = normalizeHeader(c);
            const match = keys.find((k) => k.includes(normC));
            if (match) return rowMap[match];
          }
          return '';
        };

        const persona = getCol(['PERSONA']);
        const fechaContacto = normalizeDateIso(getCol(['FEC CONTACTO', 'FECHA CONTACTO']));
        if (!persona && !fechaContacto) continue;

        const rawCert = getCol(['CERTIFICADOS', 'CERTIFICADO']);
        const certNum = parseFloat(String(rawCert).replace(/[^0-9.-]+/g, ''));

        allProspectos.push({
          persona,
          fecha_contacto: fechaContacto,
          certificados: !isNaN(certNum) && certNum > 0 ? certNum : '',
          usuario_asignado: getCol(['USUARIO ASIG']),
          modalidad: getCol(['MODALIDADE', 'MODALIDAD']),
          medio_contacto: getCol(['MEDIO CONTACTO']),
          ultima_gestion: getCol(['ULTIMA GESTION']),
          fecha_prog_gestion: normalizeDateIso(
            getCol(['FECHA PROG GESTION', 'FECHA PROG'])
          ),
          observaciones: getCol(['OBSERVACIONES']),
          proceso: getCol(['PROCESO']),
          usuario_creador: getCol(['USUARIO']),
        });
        rowsInPage++;
      }

      const infoEl = document.querySelector('.dataTables_info');
      const infoText = infoEl ? cleanText(infoEl.innerText) : '';
      setStatus(
        `Página ${pageNum} capturada (${allProspectos.length} acumulados)...`
      );

      // Comprobar si completamos el total según el pie de tabla
      if (infoText) {
        const m = infoText.match(/al\s+(\d+)\s+de\s+un\s+total\s+de\s+(\d+)/i);
        if (m && parseInt(m[1], 10) >= parseInt(m[2], 10)) {
          break;
        }
      }

      // Buscar botón "Siguiente" habilitado
      const paginate = document.querySelector('.dataTables_paginate');
      if (!paginate) break;

      const nextCandidates = Array.from(paginate.querySelectorAll('a, li, button'));
      const nextEl =
        nextCandidates.find(
          (el) =>
            cleanText(el.innerText) === 'Siguiente' || cleanText(el.innerText) === '→'
        ) || paginate.querySelector('.next a, .next');

      if (!nextEl || !isVisible(nextEl)) break;

      const isDisabled =
        nextEl.classList.contains('disabled') ||
        nextEl.getAttribute('aria-disabled') === 'true' ||
        (nextEl.parentElement && nextEl.parentElement.classList.contains('disabled'));

      if (isDisabled || rowsInPage === 0) break;

      const prevFirstRowText = table.querySelector('tbody tr')?.innerText || '';
      const clickableNext = nextEl.tagName === 'LI' ? nextEl.querySelector('a') || nextEl : nextEl;
      clickableNext.click();

      // Esperar cambio de página
      for (let w = 0; w < 15; w++) {
        await sleep(350);
        const currFirstRowText = findProspectosTable()?.querySelector('tbody tr')?.innerText || '';
        if (currFirstRowText && currFirstRowText !== prevFirstRowText) break;
      }

      pageNum++;
      if (pageNum > 50) break; // Tope de seguridad
    }

    return allProspectos;
  }

  /**
   * Construye el Widget Flotante Corporativo Fonbienes dentro de Átix
   */
  function mountWidget() {
    if (document.getElementById('fonbienes-atix-sync-widget')) return;

    const root = document.createElement('div');
    root.id = 'fonbienes-atix-sync-widget';
    root.style.cssText = `
      position: fixed;
      bottom: 20px;
      right: 20px;
      z-index: 999999;
      width: 315px;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 12px;
      box-shadow: 0 12px 28px rgba(0, 43, 91, 0.22);
      font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
      overflow: hidden;
    `;

    root.innerHTML = `
      <div id="fb-sync-header" style="background:#002B5B;color:#fff;padding:10px 14px;display:flex;align-items:center;justify-content:space-between;cursor:pointer;border-bottom:2px solid #009FE3;">
        <div style="display:flex;align-items:center;gap:8px;">
          <span style="display:inline-block;width:8px;height:16px;background:#009FE3;border-radius:2px;"></span>
          <strong style="font-size:12.5px;letter-spacing:0.2px;">Reporte Aatix — Sincronizador</strong>
        </div>
        <span id="fb-sync-toggle" style="font-size:14px;font-weight:bold;opacity:0.85;">—</span>
      </div>
      <div id="fb-sync-body" style="padding:12px 14px;font-size:12px;color:#1e293b;">
        ${
          isProspectosPage
            ? `
          <div style="margin-bottom:9px;">
            <label style="display:block;font-size:10px;font-weight:700;text-transform:uppercase;color:#003366;margin-bottom:4px;">
              Modo de Extracción
            </label>
            <select id="fb-sync-mode" style="width:100%;padding:6px 8px;border:1px solid #cbd5e1;border-radius:6px;font-size:11.5px;background:#f8fafc;color:#0f172a;">
              <option value="AUTO_ESTE_MES">Automático: Filtrar "Este Mes" + Buscar</option>
              <option value="CURRENT_TABLE">Capturar filtro actual en pantalla</option>
            </select>
          </div>
          <button id="fb-sync-run-btn" style="width:100%;padding:9px 12px;background:#009FE3;color:#fff;border:none;border-radius:7px;font-size:12px;font-weight:700;cursor:pointer;box-shadow:0 2px 6px rgba(0,159,227,0.3);">
            ⚡ Sincronizar con Google Sheets
          </button>
        `
            : `
          <p style="margin:0 0 10px;font-size:11.5px;color:#475569;line-height:1.4;">
            Ve al módulo de Prospectos para extraer y actualizar automáticamente la hoja <strong>Data</strong>.
          </p>
          <button id="fb-sync-goto-btn" style="width:100%;padding:9px 12px;background:#009FE3;color:#fff;border:none;border-radius:7px;font-size:12px;font-weight:700;cursor:pointer;">
            📂 Ir a Prospectos y Sincronizar
          </button>
        `
        }
        <div id="fb-sync-status" style="margin-top:9px;font-size:11px;color:#475569;line-height:1.4;display:none;background:#f1f5f9;padding:8px 10px;border-radius:6px;border-left:3px solid #009FE3;"></div>
        <a href="${DASHBOARD_LIVE_URL}" target="_blank" style="display:block;margin-top:9px;text-align:center;font-size:11px;font-weight:600;color:#003366;text-decoration:none;">
          Ver Dashboard Reporte Aatix en Vivo &rarr;
        </a>
      </div>
    `;

    document.body.appendChild(root);

    const headerEl = document.getElementById('fb-sync-header');
    const bodyEl = document.getElementById('fb-sync-body');
    const toggleEl = document.getElementById('fb-sync-toggle');
    let collapsed = false;

    headerEl.addEventListener('click', () => {
      collapsed = !collapsed;
      bodyEl.style.display = collapsed ? 'none' : 'block';
      toggleEl.textContent = collapsed ? '+' : '—';
    });

    const gotoBtn = document.getElementById('fb-sync-goto-btn');
    if (gotoBtn) {
      gotoBtn.addEventListener('click', () => {
        sessionStorage.setItem('FB_ATIX_AUTORUN', 'AUTO_ESTE_MES');
        window.location.href = '/Atix/vista/vtas/prospcto/index.jsp';
      });
    }

    const runBtn = document.getElementById('fb-sync-run-btn');
    const statusBox = document.getElementById('fb-sync-status');

    const setStatus = (msg, type = 'info') => {
      if (!statusBox) return;
      statusBox.style.display = 'block';
      statusBox.style.borderLeftColor =
        type === 'success' ? '#059669' : type === 'error' ? '#e11d48' : '#009FE3';
      statusBox.style.background =
        type === 'success' ? '#ecfdf5' : type === 'error' ? '#fff1f2' : '#f1f5f9';
      statusBox.style.color =
        type === 'success' ? '#065f46' : type === 'error' ? '#9f1239' : '#334155';
      statusBox.innerHTML = msg;
    };

    async function executeFullSync(forcedMode) {
      if (!runBtn || runBtn.disabled) return;
      const modeSelect = document.getElementById('fb-sync-mode');
      const mode = forcedMode || (modeSelect ? modeSelect.value : 'AUTO_ESTE_MES');

      runBtn.disabled = true;
      runBtn.style.opacity = '0.65';
      runBtn.textContent = 'Sincronizando...';

      try {
        if (mode === 'AUTO_ESTE_MES') {
          await applyEsteMesAndSearch(setStatus);
        } else {
          await waitForTableReady(8000);
        }

        await ensureRequiredColumnsVisible(setStatus);
        await setMaxPageLength(setStatus);
        const prospectos = await extractAllPages(setStatus);

        if (prospectos.length === 0) {
          throw new Error(
            'No se encontraron filas en la tabla. Verifica el rango de fechas y que haya prospectos cargados.'
          );
        }

        setStatus(
          `Enviando <strong>${prospectos.length}</strong> prospectos hacia Google Sheets...`
        );

        const syncResp = await chrome.runtime.sendMessage({
          type: 'SYNC_PROSPECTOS_TO_SHEETS',
          payload: { prospectos },
        });

        if (!syncResp || !syncResp.ok) {
          throw new Error(syncResp?.error || 'Error desconocido al conectar con Google Sheets.');
        }

        setStatus(
          `✅ <strong>¡Sincronización Completada!</strong><br/>` +
            `Extraídos: <strong>${prospectos.length}</strong> | Nuevos: <strong>${syncResp.insertados}</strong> | Actualizados: <strong>${syncResp.actualizados}</strong>`,
          'success'
        );
      } catch (err) {
        setStatus(`❌ <strong>Error:</strong> ${err.message}`, 'error');
      } finally {
        runBtn.disabled = false;
        runBtn.style.opacity = '1';
        runBtn.textContent = '⚡ Sincronizar con Google Sheets';
      }
    }

    if (runBtn) {
      runBtn.addEventListener('click', () => executeFullSync());
    }

    // Si venía redirigido desde principal.jsp con autorun activo, iniciar solo
    if (isProspectosPage && sessionStorage.getItem('FB_ATIX_AUTORUN')) {
      const pendingMode = sessionStorage.getItem('FB_ATIX_AUTORUN');
      sessionStorage.removeItem('FB_ATIX_AUTORUN');
      setTimeout(() => executeFullSync(pendingMode), 1200);
    }
  }

  if (document.readyState === 'complete') {
    mountWidget();
  } else {
    window.addEventListener('load', mountWidget);
  }
})();
