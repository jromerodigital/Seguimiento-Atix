/**
 * FASE 1: BOT RPA EXTRACTOR DE ÁTIX (Playwright)
 * Extrae la tabla "LISTADO DE PROSPECTOS" siguiendo el flujo exacto de video1.mp4 y video 2.mp4:
 *   1. Usa un perfil persistente (chrome-profile) + User-Agent estándar para que Átix recuerde
 *      el dispositivo autorizado y reutilice la sesión activa sin pedir OTP en cada corrida.
 *   2. Si es la primera vez en el perfil y Átix muestra "Nuevo dispositivo - Verifica tu identidad"
 *      (validarAcceso.jsp), espera en modo visible a que el usuario ingrese el código OTP por única vez.
 *   3. Cierra automáticamente el popup de cumpleaños/bienvenida en principal.jsp.
 *   4. Navega por el menú lateral VENTAS -> PROSPECTO -> LISTADO.
 *   5. Selecciona "Este Mes" en Periodo, hace clic en BUSCAR, habilita PROCESO y USUARIO en el botón
 *      del ojo (Columnas), cambia Mostrar a 100 y pagina con "Siguiente" sin errores de selector.
 *   6. Sincroniza por POST (Upsert sin duplicados) hacia Google Sheets (hoja "Data").
 */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const {
  cleanText,
  normalizeDate,
  getCurrentMonthRange,
  generateHashId,
} = require('./utils');

const ROOT_DIR = path.resolve(__dirname, '../..');
const LOGS_DIR = path.join(ROOT_DIR, 'logs');
const USER_DATA_DIR = path.join(ROOT_DIR, 'rpa-bot', 'chrome-profile');
const STORAGE_STATE_PATH = path.join(ROOT_DIR, 'rpa-bot', 'storageState.json');
const LATEST_JSON_PATH = path.join(LOGS_DIR, 'latest_prospectos.json');

const STANDARD_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

if (!fs.existsSync(LOGS_DIR)) {
  fs.mkdirSync(LOGS_DIR, { recursive: true });
}
if (!fs.existsSync(USER_DATA_DIR)) {
  fs.mkdirSync(USER_DATA_DIR, { recursive: true });
}

/**
 * Espera explícita a que desaparezcan los spinners y overlays de carga de Átix / DataTables
 * @param {import('playwright').Page} page
 */
async function waitForLoaders(page) {
  await page.waitForLoadState('domcontentloaded', { timeout: 25000 }).catch(() => {});
  await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});

  const loaderSelectors = [
    '.dataTables_processing:visible',
    '.blockUI:visible',
    '.blockOverlay:visible',
    '.loading:visible',
    '.spinner:visible',
    '.preloader:visible',
    '#loading:visible',
  ];

  for (const sel of loaderSelectors) {
    const loc = page.locator(sel);
    if ((await loc.count().catch(() => 0)) > 0) {
      await loc.first().waitFor({ state: 'hidden', timeout: 20000 }).catch(() => {});
    }
  }
  await page.waitForTimeout(600);
}

/**
 * Cierra modales informativos (ej. popup de Feliz Cumpleaños en principal.jsp visto en video 2.mp4)
 * @param {import('playwright').Page} page
 * @param {function} logStep
 */
async function dismissPopups(page, logStep) {
  try {
    const closeSelectors = [
      '.modal.in button.close',
      '.modal.show button.close',
      '.modal:visible button.close',
      '.modal:visible [data-dismiss="modal"]',
      '.swal2-confirm:visible',
      '.bootbox-close-button:visible',
    ];

    for (const sel of closeSelectors) {
      const btn = page.locator(sel).first();
      if (await btn.isVisible({ timeout: 800 }).catch(() => false)) {
        logStep('Cerrando ventana emergente (popup de bienvenida/cumpleaños)...');
        await btn.click({ force: true }).catch(() => {});
        await page.waitForTimeout(500);
      }
    }
  } catch {
    // Ignorar si no hay popup
  }
}

/**
 * Ejecuta el flujo completo de extracción RPA en Átix
 */
async function runAtixRpa(options = {}) {
  // Recargar .env en cada corrida por si se actualizó desde la UI
  require('dotenv').config({ path: path.resolve(__dirname, '../../.env'), override: true });

  const logs = [];
  const logStep = (msg) => {
    const timestamp = new Date().toLocaleTimeString('es-PE', { hour12: false });
    const formatted = `[${timestamp}] ${msg}`;
    console.log(formatted);
    logs.push(formatted);
    if (typeof options.onProgress === 'function') {
      options.onProgress(formatted);
    }
  };

  const isHeaded =
    options.headed !== undefined
      ? Boolean(options.headed)
      : process.argv.includes('--headed');

  const ATIX_USER = (process.env.ATIX_USER || '').trim();
  const ATIX_PASS = (process.env.ATIX_PASS || '').trim();
  const URL_LOGIN =
    (process.env.URL_LOGIN || '').trim() ||
    'https://atix.fonbienes.com.pe/Atix/vista/index.jsp';
  const URL_PRINCIPAL = 'https://atix.fonbienes.com.pe/Atix/vista/principal.jsp';
  const URL_LISTADO_PROSPECTOS =
    (process.env.URL_LISTADO_PROSPECTOS || '').trim() ||
    'https://atix.fonbienes.com.pe/Atix/vista/vtas/prospcto/index.jsp';
  const PERIODO_EXTRACCION =
    options.periodo || process.env.PERIODO_EXTRACCION || 'DESDE_NOVIEMBRE';
  const WEBHOOK_APPS_SCRIPT = (process.env.WEBHOOK_APPS_SCRIPT || '').trim();

  if (!ATIX_USER || !ATIX_PASS) {
    throw new Error('Faltan las credenciales ATIX_USER o ATIX_PASS en el archivo .env');
  }

  let context = null;
  let page = null;
  let currentStep = 'Inicialización del navegador con perfil persistente';

  try {
    logStep(
      `Iniciando navegador (${isHeaded ? 'Modo Visible en Vivo' : 'Modo Segundo Plano'}) con perfil persistente...`
    );

    // Usamos launchPersistentContext para conservar cookies + localStorage + dispositivo autorizado de Átix
    context = await chromium.launchPersistentContext(USER_DATA_DIR, {
      headless: !isHeaded,
      slowMo: isHeaded ? 80 : 0,
      viewport: isHeaded ? null : { width: 1600, height: 900 },
      userAgent: STANDARD_USER_AGENT,
      ignoreHTTPSErrors: true,
      args: ['--start-maximized', '--disable-blink-features=AutomationControlled'],
    });

    const existingPages = context.pages();
    page = existingPages.length > 0 ? existingPages[0] : await context.newPage();

    // =========================================================================
    // PASO 1: VERIFICACIÓN DE SESIÓN ACTIVA O LOGIN CON #txtUsuario / #txtContraseña
    // =========================================================================
    currentStep = 'Verificación de sesión activa en Átix';
    logStep('Abriendo Átix y comprobando si la sesión ya está iniciada...');

    await page.goto(URL_PRINCIPAL, {
      waitUntil: 'domcontentloaded',
      timeout: 45000,
    });
    await waitForLoaders(page);

    const isAtLogin = async () => {
      const url = page.url();
      if (url.includes('/vista/index.jsp')) return true;
      const hasLoginInput = await page.locator('#txtUsuario').isVisible({ timeout: 1000 }).catch(() => false);
      return hasLoginInput;
    };

    if (await isAtLogin()) {
      currentStep = 'Autenticación en pantalla de Login (#txtUsuario / #txtContraseña)';
      logStep(`Iniciando sesión con el usuario ${ATIX_USER}...`);

      if (!page.url().includes('/vista/index.jsp')) {
        await page.goto(URL_LOGIN, { waitUntil: 'domcontentloaded', timeout: 30000 });
        await waitForLoaders(page);
      }

      const userInput = page.locator('#txtUsuario');
      const passInput = page.locator('#txtContraseña');
      const loginBtn = page.locator('#login-btn');

      await userInput.waitFor({ state: 'visible', timeout: 20000 });
      await userInput.click();
      await userInput.fill('');
      await userInput.fill(ATIX_USER);

      await passInput.click();
      await passInput.fill('');
      await passInput.fill(ATIX_PASS);

      await page.waitForTimeout(300);
      await loginBtn.click();

      // Esperar navegación posterior al clic en Ingresar
      await page.waitForLoadState('domcontentloaded', { timeout: 30000 }).catch(() => {});
      await page.waitForTimeout(2000);

      // Comprobar si Átix redirigió a "validarAcceso.jsp" (Verificación OTP de Nuevo Dispositivo por única vez)
      if (page.url().includes('validarAcceso.jsp')) {
        currentStep = 'Verificación de Nuevo Dispositivo (OTP de Átix)';
        if (!isHeaded) {
          throw new Error(
            'Átix solicita autorizar este Nuevo Dispositivo por primera vez (código OTP por correo/WhatsApp). Activa "Ver Navegador en Vivo" en el Dashboard e inicia la sincronización para ingresar el código una única vez.'
          );
        }

        logStep(
          '⚠️ ATENCIÓN: Átix detectó un Nuevo Navegador (validarAcceso.jsp). Por favor completa en la ventana abierta de Chromium la confirmación de correo/WhatsApp y el código OTP de 6 dígitos (solo se pide esta primera vez; quedará guardado permanentemente). Esperando hasta 3 minutos...'
        );

        await page.waitForURL((url) => url.href.includes('principal.jsp') || url.href.includes('prospcto/index.jsp'), {
          timeout: 180000,
        });
        logStep('✅ Dispositivo verificado exitosamente. Átix recordará este navegador en próximas ejecuciones.');
      }

      // Verificar si hubo error de credenciales y seguimos en index.jsp
      if (await isAtLogin()) {
        const errAlert = await page
          .locator('.swal2-content:visible, .alert-danger:visible, label.validation-error-label:visible')
          .first()
          .innerText()
          .catch(() => '');
        throw new Error(
          `No se pudo completar el inicio de sesión en Átix. Detalle en pantalla: ${errAlert || 'Verifica usuario/contraseña o captcha.'}`
        );
      }

      await context.storageState({ path: STORAGE_STATE_PATH }).catch(() => {});
      logStep('Sesión iniciada correctamente en Átix.');
    } else {
      logStep('✅ Sesión activa detectada y reutilizada sin necesidad de volver a loguearse.');
    }

    await page.waitForTimeout(1200);
    await dismissPopups(page, logStep);

    // =========================================================================
    // PASO 2: NAVEGAR DESDE EL MENÚ LATERAL: VENTAS -> PROSPECTO -> LISTADO
    // =========================================================================
    currentStep = 'Navegación por menú VENTAS -> PROSPECTO -> LISTADO';
    if (!page.url().includes('prospcto/index.jsp')) {
      logStep('Navegando por el menú lateral: VENTAS -> PROSPECTO -> LISTADO...');
      await dismissPopups(page, logStep);

      const listadoLink = page.locator('a[href*="prospcto/index.jsp"]').first();

      // Si el submenú LISTADO aún está contraído, desplegar VENTAS y PROSPECTO tal como en video 2.mp4
      if (!(await listadoLink.isVisible({ timeout: 1000 }).catch(() => false))) {
        const ventasMenu = page
          .locator('.navigation-main a:has-text("VENTAS"), ul a:has-text("VENTAS"), a:has-text("VENTAS")')
          .first();
        if (await ventasMenu.isVisible({ timeout: 5000 }).catch(() => false)) {
          await ventasMenu.click();
          await page.waitForTimeout(500);
        }

        const prospectoMenu = page
          .locator('.navigation-main a:has-text("PROSPECTO"), ul a:has-text("PROSPECTO")')
          .last();
        if (await prospectoMenu.isVisible({ timeout: 5000 }).catch(() => false)) {
          await prospectoMenu.click();
          await page.waitForTimeout(500);
        }
      }

      if (await listadoLink.isVisible({ timeout: 5000 }).catch(() => false)) {
        await listadoLink.click();
      } else {
        // Fallback directo solo cuando ya tenemos sesión válida en principal.jsp
        await page.goto(URL_LISTADO_PROSPECTOS, { waitUntil: 'domcontentloaded', timeout: 35000 });
      }

      await waitForLoaders(page);
    }

    // GUARDIA DE SEGURIDAD: Confirmar al 100% que estamos en LISTADO DE PROSPECTOS y NO en Login
    if (
      page.url().includes('/vista/index.jsp') ||
      page.url().includes('validarAcceso.jsp') ||
      !page.url().includes('prospcto')
    ) {
      throw new Error(
        `Navegación inesperada: se esperaba estar en Listado de Prospectos pero la URL actual es ${page.url()}`
      );
    }

    logStep('Módulo LISTADO DE PROSPECTOS cargado correctamente.');

    // =========================================================================
    // PASO 3: APLICAR FILTRO PERIODO ("Este Mes") Y PULSAR "BUSCAR"
    // =========================================================================
    currentStep = 'Aplicación de filtro Periodo y botón BUSCAR';
    const monthRange = getCurrentMonthRange();
    const nowDate = new Date();
    const dd = String(nowDate.getDate()).padStart(2, '0');
    const mm = String(nowDate.getMonth() + 1).padStart(2, '0');
    const yyyy = nowDate.getFullYear();
    const sinceNovRange = `01/11/2026 - ${dd}/${mm}/${yyyy}`;

    const resolvedPeriodoLabel =
      PERIODO_EXTRACCION === 'DESDE_NOVIEMBRE'
        ? sinceNovRange
        : PERIODO_EXTRACCION === 'ESTE_MES'
          ? `Este Mes: ${monthRange.fullRange}`
          : PERIODO_EXTRACCION;

    logStep(`Seleccionando Periodo (${resolvedPeriodoLabel})...`);

    const buscarBtn = page
      .locator('button:has-text("BUSCAR"), input[value="BUSCAR"], a:has-text("BUSCAR")')
      .first();
    await buscarBtn.waitFor({ state: 'visible', timeout: 20000 });

    // Localizar específicamente el input de Periodo (excluyendo #txtUsuario o buscadores de tabla)
    const periodoInput = page
      .locator(
        'input[id*="periodo" i], input[name*="periodo" i], input[id*="fecha" i], input[name*="fecha" i], .content-wrapper input[type="text"]:not([type="search"])'
      )
      .first();

    await periodoInput.waitFor({ state: 'visible', timeout: 15000 });
    await periodoInput.click();
    await page.waitForTimeout(600);

    const esteMesOption = page
      .locator('.daterangepicker li:has-text("Este Mes"), .ranges li:has-text("Este Mes"), li:text-is("Este Mes")')
      .first();

    if (
      PERIODO_EXTRACCION !== 'DESDE_NOVIEMBRE' &&
      (PERIODO_EXTRACCION === 'ESTE_MES' || PERIODO_EXTRACCION.toLowerCase().includes('mes')) &&
      (await esteMesOption.isVisible({ timeout: 3000 }).catch(() => false))
    ) {
      logStep('Clic en opción "Este Mes" del calendario desplegable...');
      await esteMesOption.click();
    } else {
      const targetRange =
        PERIODO_EXTRACCION === 'DESDE_NOVIEMBRE'
          ? sinceNovRange
          : PERIODO_EXTRACCION === 'ESTE_MES' || PERIODO_EXTRACCION.toLowerCase().includes('mes')
            ? monthRange.fullRange
            : PERIODO_EXTRACCION;
      logStep(`Ingresando rango de fechas en Periodo: ${targetRange}`);
      await periodoInput.fill('');
      await periodoInput.fill(targetRange);
      const applyBtn = page.locator('.daterangepicker .applyBtn:visible, button:has-text("Aplicar"):visible').first();
      if (await applyBtn.isVisible({ timeout: 1200 }).catch(() => false)) {
        await applyBtn.click();
      } else {
        await periodoInput.press('Escape').catch(() => {});
      }
    }

    await page.waitForTimeout(400);
    logStep('Haciendo clic en botón BUSCAR...');
    await buscarBtn.click();
    await waitForLoaders(page);

    await page
      .locator('table tbody tr')
      .first()
      .waitFor({ state: 'visible', timeout: 30000 })
      .catch(() => {});
    await waitForLoaders(page);

    // =========================================================================
    // PASO 4: ACTIVAR COLUMNAS "PROCESO" Y "USUARIO" DESDE EL ICONO OJO (COLUMNAS)
    // =========================================================================
    currentStep = 'Activación de columnas PROCESO y USUARIO (icono ojo)';
    const getVisibleHeaders = async () => {
      return await page.evaluate(() => {
        const tables = Array.from(document.querySelectorAll('table'));
        const targetTable =
          tables.find((t) => t.innerText.toUpperCase().includes('PERSONA')) || tables[0];
        if (!targetTable) return [];
        return Array.from(targetTable.querySelectorAll('thead th'))
          .filter((th) => th.offsetParent !== null)
          .map((th) => th.innerText.replace(/\s+/g, ' ').trim().toUpperCase());
      });
    };

    const currentHeaders = await getVisibleHeaders();
    const requiredToEnable = ['PROCESO', 'USUARIO'];
    const missingCols = requiredToEnable.filter(
      (col) => !currentHeaders.some((h) => h === col)
    );

    if (missingCols.length > 0) {
      logStep(`Habilitando columnas adicionales (${missingCols.join(', ')}) en botón Columnas (ojo)...`);
      const eyeBtn = page
        .locator(
          'button[data-original-title*="Columna" i], a[data-original-title*="Columna" i], button[title*="Columna" i], a[title*="Columna" i], button:has(i.fa-eye), a:has(i.fa-eye), i.fa-eye, i.icon-eye'
        )
        .first();

      if (await eyeBtn.isVisible({ timeout: 5000 }).catch(() => false)) {
        await eyeBtn.click();
        await page.waitForTimeout(600);

        for (const colName of missingCols) {
          const colToggle = page
            .locator(
              `button:text-is("${colName}"), a:text-is("${colName}"), span:text-is("${colName}"), .dt-button:text-is("${colName}")`
            )
            .first();
          if (await colToggle.isVisible({ timeout: 2500 }).catch(() => false)) {
            await colToggle.click();
            await page.waitForTimeout(350);
          }
        }
      }
    }

    // =========================================================================
    // PASO 5: CAMBIAR SELECTOR "MOSTRAR:" A 100 (O MÁXIMO DISPONIBLE)
    // =========================================================================
    currentStep = 'Cambio de selector Mostrar a 100 registros';
    const lengthSelect = page
      .locator('.dataTables_length select, select[name*="_length"]')
      .first();

    if (await lengthSelect.isVisible({ timeout: 5000 }).catch(() => false)) {
      const maxOptionValue = await lengthSelect.evaluate((selectEl) => {
        const options = Array.from(selectEl.options);
        let bestVal = selectEl.value;
        let maxNum = 0;
        for (const opt of options) {
          const val = opt.value;
          const text = opt.text.toUpperCase();
          if (val === '-1' || text.includes('TODOS') || text.includes('ALL')) {
            return val;
          }
          const num = parseInt(val, 10);
          if (!isNaN(num) && num > maxNum) {
            maxNum = num;
            bestVal = val;
          }
        }
        return bestVal;
      });

      logStep(`Cambiando selector "Mostrar:" a ${maxOptionValue} filas por página...`);
      await lengthSelect.selectOption(maxOptionValue);
      await waitForLoaders(page);
    } else {
      // En algunos temas Limitless/Select2 de Átix el select está envuelto en Select2
      const select2Length = page.locator('.dataTables_length .select2-selection').first();
      if (await select2Length.isVisible({ timeout: 2000 }).catch(() => false)) {
        logStep('Cambiando selector Mostrar (Select2) a 100...');
        await select2Length.click();
        await page.waitForTimeout(300);
        const opt100 = page.locator('.select2-results__option:text-is("100")').first();
        if (await opt100.isVisible({ timeout: 2000 }).catch(() => false)) {
          await opt100.click();
          await waitForLoaders(page);
        }
      }
    }

    // =========================================================================
    // PASO 6: EXTRACCIÓN MASIVA CON PAGINACIÓN SEGURA (CSS VÁLIDO)
    // =========================================================================
    currentStep = 'Extracción de tabla con paginación';
    const allProspectos = [];
    const seenKeysCount = new Map();
    let pageNum = 1;

    while (true) {
      await waitForLoaders(page);

      const pageData = await page.evaluate(() => {
        const tables = Array.from(document.querySelectorAll('table'));
        const targetTable =
          tables.find((t) => t.innerText.toUpperCase().includes('PERSONA')) || tables[0];
        if (!targetTable) return { headers: [], rows: [], infoText: '' };

        // Tomar únicamente los th visibles para que coincidan 1 a 1 con los td renderizados
        const thElements = Array.from(targetTable.querySelectorAll('thead tr th')).filter(
          (th) => th.offsetParent !== null
        );
        const headers = thElements.map((th) =>
          th.innerText.replace(/[\r\n\t]+/g, ' ').replace(/\s{2,}/g, ' ').trim().toUpperCase()
        );

        const trElements = Array.from(targetTable.querySelectorAll('tbody tr'));
        const rows = [];

        for (const tr of trElements) {
          if (
            tr.classList.contains('dataTables_empty') ||
            tr.innerText.includes('Ningún dato disponible') ||
            tr.innerText.includes('No se encontraron')
          ) {
            continue;
          }

          const tds = Array.from(tr.querySelectorAll('td')).filter(
            (td) => td.offsetParent !== null
          );
          if (tds.length < 3) continue;

          const rowMap = {};
          tds.forEach((td, idx) => {
            const headerName = headers[idx] || `COL_${idx}`;
            rowMap[headerName] = td.innerText
              .replace(/[\r\n\t]+/g, ' ')
              .replace(/\s{2,}/g, ' ')
              .trim();
          });

          rows.push(rowMap);
        }

        const infoEl = document.querySelector('.dataTables_info');
        const infoText = infoEl ? infoEl.innerText.trim() : '';

        return { headers, rows, infoText };
      });

      logStep(
        `Página ${pageNum}: ${pageData.rows.length} prospectos leídos. (${pageData.infoText || 'Tabla activa'})`
      );

      for (const rawRow of pageData.rows) {
        const findCol = (candidates) => {
          for (const cand of candidates) {
            if (rawRow[cand] !== undefined) return rawRow[cand];
          }
          const keys = Object.keys(rawRow);
          for (const cand of candidates) {
            const foundKey = keys.find((k) => k.includes(cand));
            if (foundKey) return rawRow[foundKey];
          }
          return '';
        };

        const rawUsuarioAsig = cleanText(findCol(['USUARIO ASIG.', 'USUARIO ASIG']));
        const rawUsuarioCreador = cleanText(findCol(['USUARIO']));
        const rawCertificado = cleanText(findCol(['CERTIFICADOS', 'CERTIFICADO']));
        const certNum = parseFloat(rawCertificado.replace(/[^0-9.-]+/g, ''));

        const item = {
          persona: cleanText(findCol(['PERSONA'])),
          fecha_contacto: normalizeDate(findCol(['FEC. CONTACTO', 'FECHA CONTACTO'])),
          certificados: isNaN(certNum) ? '' : certNum,
          usuario_asignado: rawUsuarioAsig || rawUsuarioCreador,
          modalidad: cleanText(findCol(['MODALIDAD(E)', 'MODALIDAD'])),
          medio_contacto: cleanText(findCol(['MEDIO CONTACTO'])),
          ultima_gestion: cleanText(findCol(['ULTIMA GESTIÓN', 'ULTIMA GESTION'])),
          fecha_prog_gestion: normalizeDate(
            findCol(['FECHA PROG. GESTIÓN', 'FECHA PROG. GESTION', 'FECHA PROG'])
          ),
          observaciones: cleanText(findCol(['OBSERVACIONES'])),
          proceso: cleanText(findCol(['PROCESO'])),
          usuario_creador: rawUsuarioCreador,
        };

        if (!item.persona && !item.fecha_contacto) continue;

        const baseSignature = `${item.persona.toUpperCase()}|${item.fecha_contacto}|${item.usuario_asignado.toUpperCase()}`;
        const count = (seenKeysCount.get(baseSignature) || 0) + 1;
        seenKeysCount.set(baseSignature, count);

        item.hash_id = generateHashId(item, count);
        item.ultima_actualizacion_rpa = new Date().toISOString();

        allProspectos.push(item);
      }

      // Validar fin de paginación con selectores DOM estándar (sin pseudo-selectores inválidos)
      const isNextDisabled = await page.evaluate(() => {
        const paginateContainer = document.querySelector('.dataTables_paginate');
        if (!paginateContainer) return true;

        const candidates = Array.from(paginateContainer.querySelectorAll('a, li, button'));
        const nextEl =
          candidates.find((el) => el.innerText.trim() === 'Siguiente' || el.innerText.trim() === '→') ||
          paginateContainer.querySelector('.next');

        if (!nextEl) return true;
        if (
          nextEl.classList.contains('disabled') ||
          nextEl.getAttribute('aria-disabled') === 'true' ||
          (nextEl.parentElement && nextEl.parentElement.classList.contains('disabled'))
        ) {
          return true;
        }
        return false;
      });

      if (pageData.infoText) {
        const matchInfo = pageData.infoText.match(/al\s+(\d+)\s+de\s+un\s+total\s+de\s+(\d+)/i);
        if (matchInfo && parseInt(matchInfo[1], 10) >= parseInt(matchInfo[2], 10)) {
          logStep(`Total de registros (${matchInfo[2]}) completado según pie de tabla.`);
          break;
        }
      }

      if (isNextDisabled) {
        logStep(`Fin de la paginación alcanzado en la página ${pageNum}.`);
        break;
      }

      const nextBtn = page
        .locator(
          '.dataTables_paginate li.next:not(.disabled) a, .dataTables_paginate a.next:not(.disabled), .dataTables_paginate a:has-text("Siguiente")'
        )
        .first();

      if (!(await nextBtn.isVisible({ timeout: 2000 }).catch(() => false))) {
        logStep(`No hay más páginas disponibles después de la página ${pageNum}.`);
        break;
      }

      await nextBtn.click();
      await page.waitForTimeout(800);
      pageNum++;
    }

    logStep(`Extracción finalizada con éxito. Total prospectos capturados: ${allProspectos.length}`);

    // Guardar copia local inmediata
    const payload = {
      extracted_at: new Date().toISOString(),
      periodo:
        PERIODO_EXTRACCION === 'DESDE_NOVIEMBRE'
          ? sinceNovRange
          : PERIODO_EXTRACCION === 'ESTE_MES'
            ? monthRange.fullRange
            : PERIODO_EXTRACCION,
      total: allProspectos.length,
      prospectos: allProspectos,
    };
    fs.writeFileSync(LATEST_JSON_PATH, JSON.stringify(payload, null, 2), 'utf8');
    logStep('Respaldo local actualizado en: logs/latest_prospectos.json');

    // =========================================================================
    // PASO 7: SINCRONIZACIÓN CON GOOGLE SHEETS (HOJA "Data")
    // =========================================================================
    let syncResult = {
      insertados: 0,
      actualizados: 0,
      total_procesados: allProspectos.length,
      status: 'LOCAL_ONLY',
    };

    if (WEBHOOK_APPS_SCRIPT && WEBHOOK_APPS_SCRIPT.startsWith('https://script.google.com')) {
      currentStep = 'Sincronización POST hacia Google Sheets';
      const targetSheet = process.env.NOMBRE_HOJA_SHEETS || 'Data';
      logStep(`Sincronizando ${allProspectos.length} prospectos hacia Google Sheets (Hoja "${targetSheet}")...`);

      const response = await fetch(WEBHOOK_APPS_SCRIPT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hoja: targetSheet,
          prospectos: allProspectos,
        }),
        redirect: 'follow',
      });

      const respText = await response.text();
      try {
        const jsonResp = JSON.parse(respText);
        syncResult = {
          ...jsonResp,
          status: 'SYNCED_SHEETS',
        };
        logStep(
          `✅ Sincronización Google Sheets completada: Insertados=${syncResult.insertados ?? 0} | Actualizados=${syncResult.actualizados ?? 0}`
        );
      } catch {
        throw new Error(
          `Respuesta no válida de Google Apps Script: ${respText.substring(0, 180)}`
        );
      }
    }

    await context.close();

    return {
      ok: true,
      extracted_at: payload.extracted_at,
      periodo: payload.periodo,
      total: allProspectos.length,
      sync: syncResult,
      logs,
      prospectos: allProspectos,
    };
  } catch (error) {
    const errTimestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const screenshotPath = path.join(LOGS_DIR, `error-${errTimestamp}.png`);
    logStep(`ERROR en paso [${currentStep}]: ${error.message}`);

    if (page) {
      await page.screenshot({ path: screenshotPath, fullPage: true }).catch(() => {});
      logStep(`Captura de pantalla del error guardada en: ${screenshotPath}`);
    }

    if (context) {
      await context.close().catch(() => {});
    }

    return {
      ok: false,
      step: currentStep,
      error: error.message,
      screenshot: screenshotPath,
      logs,
    };
  }
}

if (require.main === module) {
  runAtixRpa()
    .then((res) => {
      console.log('\n==================================================');
      console.log('RESUMEN DE EJECUCIÓN RPA ÁTIX');
      console.log('==================================================');
      if (res.ok) {
        console.log(`Estado           : EXITOSO`);
        console.log(`Periodo          : ${res.periodo}`);
        console.log(`Total Extraídos  : ${res.total}`);
        console.log(`Estado Sheets    : ${res.sync.status}`);
        console.log(`Insertados       : ${res.sync.insertados ?? 0}`);
        console.log(`Actualizados     : ${res.sync.actualizados ?? 0}`);
        console.log('==================================================\n');
        process.exit(0);
      } else {
        console.error(`Estado           : FALLIDO`);
        console.error(`Paso del Fallo   : ${res.step}`);
        console.error(`Detalle Error    : ${res.error}`);
        console.error(`Captura Error    : ${res.screenshot}`);
        console.log('==================================================\n');
        process.exit(1);
      }
    })
    .catch((err) => {
      console.error('Error fatal no controlado:', err);
      process.exit(1);
    });
}

module.exports = { runAtixRpa };
