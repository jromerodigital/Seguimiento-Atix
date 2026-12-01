/**
 * Puente en el contexto MAIN de Átix (acceso nativo a jQuery / Select2 / DataTables / DateRangePicker de la página)
 */
(function () {
  window.addEventListener('message', function (event) {
    if (event.source !== window || !event.data || event.data.source !== 'FB_ATIX_CONTENT') {
      return;
    }

    const $ = window.jQuery || window.$;
    if (!$) return;

    if (event.data.action === 'APPLY_ESTE_MES') {
      try {
        const inputs = $('input').filter(function () {
          return $(this).data('daterangepicker') !== undefined;
        });
        if (inputs.length > 0) {
          const drp = inputs.first().data('daterangepicker');
          if (drp && drp.ranges && drp.ranges['Este Mes']) {
            drp.setStartDate(drp.ranges['Este Mes'][0]);
            drp.setEndDate(drp.ranges['Este Mes'][1]);
            drp.clickApply();
          }
        }
      } catch (e) {
        console.warn('[Reporte Aatix] Aviso daterangepicker:', e);
      }
    }

    if (event.data.action === 'SET_MAX_PAGE_LENGTH') {
      try {
        const $sel = $('.dataTables_length select');
        if ($sel.length > 0) {
          let bestVal = $sel.val();
          let maxNum = 0;
          $sel.find('option').each(function () {
            const v = $(this).val();
            const t = $(this).text().toUpperCase();
            if (v === '-1' || t.indexOf('TODOS') !== -1) {
              bestVal = v;
              return false;
            }
            const n = parseInt(v, 10);
            if (!isNaN(n) && n > maxNum) {
              maxNum = n;
              bestVal = v;
            }
          });
          if (String($sel.val()) !== String(bestVal)) {
            $sel.val(bestVal).trigger('change');
          }
        }
      } catch (e) {
        console.warn('[Reporte Aatix] Aviso page length:', e);
      }
    }
  });
})();
