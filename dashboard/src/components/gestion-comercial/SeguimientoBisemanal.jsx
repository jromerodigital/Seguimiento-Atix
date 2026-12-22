import React, { useMemo, useState } from 'react';
import { Save, CalendarDays, LayoutGrid, Edit3 } from 'lucide-react';
import { isCarteraPropiaLead, matchesAdvisor } from './utils';

export default function SeguimientoBisemanal({
  selectedMes,
  cutoffs,
  activeCutoffIso,
  onSelectCutoff,
  asesores,
  prospectos,
  compromisosMap,
  seguimientosByCutoff,
  onUpdateSeguimientoField,
  onSaveSeguimiento,
  savingSeguimiento,
  resolveAdvisorName,
}) {
  const [viewMode, setViewMode] = useState('reunion'); // 'reunion' | 'comparativo'
  const activeAsesores = useMemo(
    () => asesores.filter((a) => a.estado !== 'INACTIVO'),
    [asesores]
  );

  const activeCutoff = cutoffs.find((c) => c.iso === activeCutoffIso) || cutoffs[0];

  // Calcular conteos automáticos desde Átix (MKT y Cartera Propia acumulados del mes hasta la fecha de corte)
  const autoAtixByAsesor = useMemo(() => {
    const map = {};
    const monthStart = `${selectedMes}-01`;
    const cutoffLimit = activeCutoff?.iso || `${selectedMes}-31`;

    activeAsesores.forEach((a) => {
      let mkt = 0;
      let cp = 0;
      (prospectos || []).forEach((p) => {
        if (!p.fecha_contacto) return;
        if (p.fecha_contacto < monthStart || p.fecha_contacto > cutoffLimit) return;
        if (!matchesAdvisor(p, a, resolveAdvisorName)) return;
        if (isCarteraPropiaLead(p)) cp += 1;
        else mkt += 1;
      });
      map[a.id_asesor] = { mkt, cp, total: mkt + cp };
    });
    return map;
  }, [activeAsesores, prospectos, selectedMes, activeCutoff, resolveAdvisorName]);

  // Compromiso acumulado hasta el corte actual por asesor
  const compromisoAcumByAsesor = useMemo(() => {
    const map = {};
    const cutoffLimit = activeCutoff?.iso || `${selectedMes}-31`;
    activeAsesores.forEach((a) => {
      const comp = compromisosMap[a.id_asesor]?.cortes || {};
      let acum = 0;
      cutoffs.forEach((c) => {
        if (c.iso <= cutoffLimit) {
          acum += Number(comp[c.iso]) || 0;
        }
      });
      map[a.id_asesor] = acum;
    });
    return map;
  }, [activeAsesores, compromisosMap, cutoffs, activeCutoff, selectedMes]);

  const currentCutoffRows = seguimientosByCutoff[activeCutoff?.iso] || {};

  // Totales de la reunión activa
  const totals = activeAsesores.reduce(
    (acc, a) => {
      const saved = currentCutoffRows[a.id_asesor] || {};
      const auto = autoAtixByAsesor[a.id_asesor] || { mkt: 0, cp: 0, total: 0 };
      const hasManual =
        saved.prospectos_ajuste !== '' &&
        saved.prospectos_ajuste !== undefined &&
        saved.prospectos_ajuste !== null;
      const effProsp = hasManual ? Number(saved.prospectos_ajuste) || 0 : auto.total;

      acc.prospectos += effProsp;
      acc.citas += Number(saved.citas) || 0;
      acc.separaciones += Number(saved.separaciones) || 0;
      acc.ventas += Number(saved.ventas) || 0;
      acc.inmueble += Number(saved.inmueble) || 0;
      acc.adv += Number(saved.adv) || 0;
      acc.compromisoAcum += compromisoAcumByAsesor[a.id_asesor] || 0;
      return acc;
    },
    { prospectos: 0, citas: 0, separaciones: 0, ventas: 0, inmueble: 0, adv: 0, compromisoAcum: 0 }
  );

  return (
    <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
      {/* Encabezado y selector de cortes */}
      <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xs sm:text-sm font-bold text-[#003366] uppercase tracking-wide flex items-center gap-2">
            <CalendarDays className="w-4 h-4 text-emerald-600" />
            Seguimiento Bisemanal de Reuniones (Martes y Viernes)
          </h2>
          <p className="text-[11px] text-slate-500">
            PROSPECTOS se alimenta automático desde Átix (MKT + Cartera Propia) con opción de ajuste manual
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-md border border-slate-300 bg-white p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setViewMode('reunion')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded font-semibold transition-colors ${
                viewMode === 'reunion'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Edit3 className="w-3 h-3" />
              Reunión Activa
            </button>
            <button
              type="button"
              onClick={() => setViewMode('comparativo')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded font-semibold transition-colors ${
                viewMode === 'comparativo'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <LayoutGrid className="w-3 h-3" />
              Comparativo Mes
            </button>
          </div>

          {viewMode === 'reunion' && activeCutoff && (
            <button
              type="button"
              onClick={() => onSaveSeguimiento(activeCutoff.iso, autoAtixByAsesor)}
              disabled={savingSeguimiento}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-md bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-60 transition-colors shadow-sm"
            >
              <Save className="w-3.5 h-3.5" />
              {savingSeguimiento
                ? 'Guardando...'
                : `Guardar Avance (${activeCutoff.label})`}
            </button>
          )}
        </div>
      </div>

      {/* Pills de las 8 reuniones del mes */}
      <div className="px-5 py-2.5 bg-white border-b border-slate-200 flex flex-wrap items-center gap-1.5">
        <span className="text-[10px] font-bold uppercase text-slate-400 mr-1">
          Reuniones del mes:
        </span>
        {cutoffs.map((c, idx) => {
          const isSelected = activeCutoff?.iso === c.iso;
          const hasSavedData = Object.keys(seguimientosByCutoff[c.iso] || {}).length > 0;
          return (
            <button
              key={c.iso}
              type="button"
              onClick={() => {
                onSelectCutoff(c.iso);
                setViewMode('reunion');
              }}
              className={`px-2.5 py-1 rounded-full text-xs font-semibold border transition-all flex items-center gap-1.5 ${
                isSelected
                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-emerald-400'
              }`}
            >
              <span>
                R{idx + 1}: {c.label} ({c.dayName})
              </span>
              {hasSavedData && (
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isSelected ? 'bg-white' : 'bg-emerald-500'
                  }`}
                />
              )}
            </button>
          );
        })}
      </div>

      {viewMode === 'reunion' && activeCutoff ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr>
                <th className="px-4 py-2 bg-[#002B5B] text-white font-bold border-r border-white/20">
                  Asesor
                </th>
                <th
                  colSpan={7}
                  className="px-4 py-2 bg-emerald-600 text-white text-center font-extrabold uppercase tracking-wide border-r border-white/20"
                >
                  Avance al {activeCutoff.fullDate} ({activeCutoff.dayName})
                </th>
                <th className="px-3 py-2 bg-[#002B5B] text-white text-center font-bold">
                  Vs. Compromiso
                </th>
              </tr>
              <tr className="bg-emerald-700 text-white text-[10px] uppercase">
                <th className="px-4 py-2 bg-[#003366] border-r border-white/15 min-w-[155px]">
                  Nombre
                </th>
                <th className="px-2 py-2 text-center border-r border-white/15 min-w-[125px]">
                  Átix Auto (MKT / CP)
                </th>
                <th className="px-2 py-2 text-center border-r border-white/15 min-w-[95px]">
                  Prospectos
                </th>
                <th className="px-2 py-2 text-center border-r border-white/15 min-w-[80px]">
                  Citas
                </th>
                <th className="px-2 py-2 text-center border-r border-white/15 min-w-[95px]">
                  Separaciones
                </th>
                <th className="px-2 py-2 text-center border-r border-white/15 min-w-[80px]">
                  Ventas
                </th>
                <th className="px-2 py-2 text-center border-r border-white/15 min-w-[85px]">
                  Inmueble
                </th>
                <th className="px-2 py-2 text-center border-r border-white/15 min-w-[80px]">
                  ADV
                </th>
                <th className="px-3 py-2 bg-[#003366] text-center min-w-[120px]">
                  Brecha al Corte
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {activeAsesores.map((asesor) => {
                const saved = currentCutoffRows[asesor.id_asesor] || {};
                const auto = autoAtixByAsesor[asesor.id_asesor] || { mkt: 0, cp: 0, total: 0 };
                const compAcum = compromisoAcumByAsesor[asesor.id_asesor] || 0;
                const ventasReales = Number(saved.ventas) || 0;
                const brecha = ventasReales - compAcum;

                return (
                  <tr key={asesor.id_asesor} className="hover:bg-emerald-50/30">
                    <td className="px-4 py-2 font-bold text-slate-800 border-r border-slate-200">
                      {asesor.nombre}
                    </td>
                    <td className="px-2 py-2 text-center border-r border-slate-200 bg-slate-50/70">
                      <span className="font-bold text-[#003366]">{auto.total}</span>
                      <span className="text-[10px] text-slate-500 ml-1">
                        ({auto.mkt} / {auto.cp})
                      </span>
                    </td>
                    <td className="px-2 py-1.5 text-center border-r border-slate-200">
                      <input
                        type="number"
                        min="0"
                        value={
                          saved.prospectos_ajuste === '' || saved.prospectos_ajuste === undefined
                            ? ''
                            : saved.prospectos_ajuste
                        }
                        placeholder={String(auto.total)}
                        title="Deja vacío para usar el valor automático de Átix, o escribe un ajuste manual"
                        onChange={(e) =>
                          onUpdateSeguimientoField(
                            activeCutoff.iso,
                            asesor.id_asesor,
                            'prospectos_ajuste',
                            e.target.value
                          )
                        }
                        className="w-16 px-1.5 py-1 text-center font-bold border border-slate-200 rounded bg-white focus:outline-none focus:border-emerald-500"
                      />
                    </td>
                    {['citas', 'separaciones', 'ventas', 'inmueble', 'adv'].map((field) => (
                      <td key={field} className="px-2 py-1.5 text-center border-r border-slate-200">
                        <input
                          type="number"
                          min="0"
                          value={saved[field] ?? ''}
                          placeholder="0"
                          onChange={(e) =>
                            onUpdateSeguimientoField(
                              activeCutoff.iso,
                              asesor.id_asesor,
                              field,
                              e.target.value
                            )
                          }
                          className={`w-16 px-1.5 py-1 text-center font-semibold border rounded focus:outline-none focus:border-emerald-500 ${
                            field === 'ventas' && Number(saved[field]) > 0
                              ? 'bg-emerald-50 border-emerald-300 text-emerald-800 font-bold'
                              : 'bg-white border-slate-200 text-slate-700'
                          }`}
                        />
                      </td>
                    ))}
                    <td className="px-3 py-2 text-center">
                      {compAcum === 0 ? (
                        <span className="text-[11px] text-slate-400">Sin meta al corte</span>
                      ) : brecha >= 0 ? (
                        <span className="inline-block px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800">
                          ✓ {ventasReales}/{compAcum} (+{brecha})
                        </span>
                      ) : (
                        <span className="inline-block px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-700">
                          {ventasReales}/{compAcum} ({brecha})
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="bg-emerald-50 font-extrabold text-[#002B5B] border-t-2 border-emerald-600">
                <td colSpan={2} className="px-4 py-2.5 text-right uppercase border-r border-slate-300">
                  Total Corte
                </td>
                <td className="px-2 py-2.5 text-center border-r border-slate-300">{totals.prospectos}</td>
                <td className="px-2 py-2.5 text-center border-r border-slate-300">{totals.citas}</td>
                <td className="px-2 py-2.5 text-center border-r border-slate-300">{totals.separaciones}</td>
                <td className="px-2 py-2.5 text-center border-r border-slate-300 text-emerald-700">
                  {totals.ventas}
                </td>
                <td className="px-2 py-2.5 text-center border-r border-slate-300">{totals.inmueble}</td>
                <td className="px-2 py-2.5 text-center border-r border-slate-300">{totals.adv}</td>
                <td className="px-3 py-2.5 text-center">
                  {totals.ventas} / {totals.compromisoAcum}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      ) : (
        /* Vista comparativa horizontal de todas las reuniones del mes (Foto 2) */
        <div className="p-4 overflow-x-auto">
          <div className="flex gap-4 min-w-max">
            {cutoffs.map((c) => {
              const rows = seguimientosByCutoff[c.iso] || {};
              const sumField = (f) =>
                activeAsesores.reduce((acc, a) => acc + (Number(rows[a.id_asesor]?.[f]) || 0), 0);
              return (
                <div
                  key={c.iso}
                  className="w-[370px] border border-slate-200 rounded-lg overflow-hidden shrink-0"
                >
                  <div className="px-3 py-2 bg-emerald-600 text-white text-center text-xs font-extrabold">
                    Avance al {c.fullDate} ({c.dayName})
                  </div>
                  <table className="w-full text-[11px] border-collapse">
                    <thead className="bg-emerald-700 text-white text-[9px] uppercase">
                      <tr>
                        <th className="px-2 py-1.5 text-left">Asesor</th>
                        <th className="px-1.5 py-1.5 text-center">PROSP</th>
                        <th className="px-1.5 py-1.5 text-center">CITAS</th>
                        <th className="px-1.5 py-1.5 text-center">SEP</th>
                        <th className="px-1.5 py-1.5 text-center">VTA</th>
                        <th className="px-1.5 py-1.5 text-center">INM</th>
                        <th className="px-1.5 py-1.5 text-center">ADV</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {activeAsesores.map((a) => {
                        const r = rows[a.id_asesor] || {};
                        const prospVal =
                          r.prospectos_ajuste !== '' && r.prospectos_ajuste !== undefined
                            ? r.prospectos_ajuste
                            : (Number(r.prospectos_mkt) || 0) + (Number(r.prospectos_cp) || 0);
                        return (
                          <tr key={a.id_asesor} className="hover:bg-slate-50">
                            <td className="px-2 py-1.5 font-semibold text-slate-700 truncate max-w-[110px]">
                              {a.nombre}
                            </td>
                            <td className="px-1.5 py-1.5 text-center">{prospVal || 0}</td>
                            <td className="px-1.5 py-1.5 text-center">{r.citas || 0}</td>
                            <td className="px-1.5 py-1.5 text-center">{r.separaciones || 0}</td>
                            <td className="px-1.5 py-1.5 text-center font-bold text-emerald-700">
                              {r.ventas || 0}
                            </td>
                            <td className="px-1.5 py-1.5 text-center">{r.inmueble || 0}</td>
                            <td className="px-1.5 py-1.5 text-center">{r.adv || 0}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot className="bg-slate-100 font-bold text-[#003366]">
                      <tr>
                        <td className="px-2 py-1.5">Total</td>
                        <td className="px-1.5 py-1.5 text-center">—</td>
                        <td className="px-1.5 py-1.5 text-center">{sumField('citas')}</td>
                        <td className="px-1.5 py-1.5 text-center">{sumField('separaciones')}</td>
                        <td className="px-1.5 py-1.5 text-center text-emerald-700">
                          {sumField('ventas')}
                        </td>
                        <td className="px-1.5 py-1.5 text-center">{sumField('inmueble')}</td>
                        <td className="px-1.5 py-1.5 text-center">{sumField('adv')}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
