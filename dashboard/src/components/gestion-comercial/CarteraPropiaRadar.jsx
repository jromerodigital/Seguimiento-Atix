import React, { useMemo } from 'react';
import { Target, Flame, TrendingUp, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { isCarteraPropiaLead, matchesAdvisor } from './utils';

export default function CarteraPropiaRadar({
  prospectos,
  asesores,
  selectedMes,
  resolveAdvisorName,
}) {
  const activeAsesores = useMemo(
    () => asesores.filter((a) => a.estado !== 'INACTIVO'),
    [asesores]
  );

  const todayIso = useMemo(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }, []);

  const weekStartIso = useMemo(() => {
    const now = new Date();
    const day = now.getDay();
    const diff = day === 0 ? 6 : day - 1; // Lunes inicio de semana
    const monday = new Date(now);
    monday.setDate(now.getDate() - diff);
    const y = monday.getFullYear();
    const m = String(monday.getMonth() + 1).padStart(2, '0');
    const d = String(monday.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }, []);

  const radarData = useMemo(() => {
    const cpLeadsAll = (prospectos || []).filter(isCarteraPropiaLead);

    const rows = activeAsesores.map((asesor) => {
      const metaDiaria = Number(asesor.meta_diaria_cp) || 5;
      const metaSemanal = metaDiaria * 6; // 30/sem
      const metaMensual = metaSemanal * 4; // 120/mes

      const ownAll = cpLeadsAll.filter((p) => matchesAdvisor(p, asesor, resolveAdvisorName));
      const ownMes = ownAll.filter((p) => String(p.fecha_contacto || '').startsWith(selectedMes));
      const ownHoy = ownAll.filter((p) => p.fecha_contacto === todayIso);
      const ownSemana = ownAll.filter(
        (p) => p.fecha_contacto && p.fecha_contacto >= weekStartIso && p.fecha_contacto <= todayIso
      );

      // Si en el mes futuro (ej. 2027-01) aún no hay data, también mostramos su acumulado histórico de referencia
      const abordados = ownMes.filter((p) => {
        const g = String(p.ultima_gestion || '').trim().toUpperCase();
        return g && g !== 'SIN GESTIÓN' && g !== 'SIN GESTION';
      }).length;

      const ventas = ownMes.filter((p) => {
        const proc = String(p.proceso || '').trim().toUpperCase();
        const cert = Number(p.certificados) || 0;
        return proc === 'VENTA' || proc === 'CERRADO' || cert > 0;
      }).length;

      const pctMes = metaMensual > 0 ? Math.min(999, (ownMes.length / metaMensual) * 100) : 0;
      const pctSem = metaSemanal > 0 ? Math.min(999, (ownSemana.length / metaSemanal) * 100) : 0;

      let diagnostico = 'Ritmo saludable';
      let diagTone = 'emerald';
      if (ownMes.length === 0) {
        diagnostico = 'Sin registros CP en el mes';
        diagTone = 'slate';
      } else if (pctMes < 60) {
        diagnostico = 'Foco: Disciplina diaria (5/día)';
        diagTone = 'rose';
      } else if (ownMes.length >= 15 && abordados / ownMes.length < 0.6) {
        diagnostico = 'Foco: Seguimiento a leads propios';
        diagTone = 'amber';
      } else if (ownMes.length >= 60 && ventas === 0) {
        diagnostico = 'Foco: Conversión / Cierre';
        diagTone = 'amber';
      }

      return {
        asesor,
        metaDiaria,
        metaSemanal,
        metaMensual,
        hoy: ownHoy.length,
        semana: ownSemana.length,
        mes: ownMes.length,
        totalHistorico: ownAll.length,
        abordados,
        ventas,
        pctMes,
        pctSem,
        brechaMes: Math.max(0, metaMensual - ownMes.length),
        diagnostico,
        diagTone,
      };
    });

    const totalMes = rows.reduce((acc, r) => acc + r.mes, 0);
    const totalMetaMes = rows.reduce((acc, r) => acc + r.metaMensual, 0);
    const totalHoy = rows.reduce((acc, r) => acc + r.hoy, 0);
    const totalMetaHoy = rows.reduce((acc, r) => acc + r.metaDiaria, 0);
    const totalSemana = rows.reduce((acc, r) => acc + r.semana, 0);
    const totalMetaSemana = rows.reduce((acc, r) => acc + r.metaSemanal, 0);
    const totalVentasCP = rows.reduce((acc, r) => acc + r.ventas, 0);

    return {
      rows,
      totalMes,
      totalMetaMes,
      totalHoy,
      totalMetaHoy,
      totalSemana,
      totalMetaSemana,
      totalVentasCP,
      totalHistoricoEquipo: cpLeadsAll.length,
    };
  }, [prospectos, activeAsesores, selectedMes, todayIso, weekStartIso, resolveAdvisorName]);

  const badgeTone = (pct) => {
    if (pct >= 100) return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    if (pct >= 60) return 'bg-amber-100 text-amber-800 border-amber-200';
    return 'bg-rose-100 text-rose-800 border-rose-200';
  };

  return (
    <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="px-5 py-3.5 bg-gradient-to-r from-[#002B5B] to-[#004080] text-white flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 rounded-lg bg-white/15">
            <Target className="w-4 h-4 text-sky-300" />
          </div>
          <div>
            <h2 className="text-xs sm:text-sm font-bold uppercase tracking-wide">
              Radar de Cartera Propia — DERCOBIENES INMOBILIARIO
            </h2>
            <p className="text-[11px] text-sky-100/85">
              Meta estándar: 5 leads/día · 30/semana · 120/mes por asesor (embudo objetivo: 2 ventas propias/mes)
            </p>
          </div>
        </div>
        <div className="text-[11px] px-2.5 py-1 rounded-full bg-white/15 font-medium">
          Histórico CP en Átix: <strong>{radarData.totalHistoricoEquipo}</strong> leads
        </div>
      </div>

      {/* KPIs de Resumen */}
      <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-slate-50/60 border-b border-slate-200">
        <div className="bg-white p-3.5 rounded-lg border border-slate-200">
          <div className="text-[10px] font-bold uppercase text-slate-500">Producción Hoy ({todayIso})</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-2xl font-extrabold text-[#003366]">{radarData.totalHoy}</span>
            <span className="text-xs font-semibold text-slate-500">Meta: {radarData.totalMetaHoy}/día</span>
          </div>
        </div>

        <div className="bg-white p-3.5 rounded-lg border border-slate-200">
          <div className="text-[10px] font-bold uppercase text-slate-500">Semana Actual (Lun–Sáb)</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-2xl font-extrabold text-[#003366]">{radarData.totalSemana}</span>
            <span className="text-xs font-semibold text-slate-500">Meta: {radarData.totalMetaSemana}/sem</span>
          </div>
        </div>

        <div className="bg-white p-3.5 rounded-lg border border-slate-200">
          <div className="text-[10px] font-bold uppercase text-slate-500">Acumulado Mes ({selectedMes})</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-2xl font-extrabold text-[#009FE3]">{radarData.totalMes}</span>
            <span className="text-xs font-semibold text-slate-500">Meta: {radarData.totalMetaMes}/mes</span>
          </div>
        </div>

        <div className="bg-white p-3.5 rounded-lg border border-slate-200">
          <div className="text-[10px] font-bold uppercase text-slate-500">Ventas Cartera Propia ({selectedMes})</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-2xl font-extrabold text-emerald-600">{radarData.totalVentasCP}</span>
            <span className="text-xs font-semibold text-slate-500">Obj.: {activeAsesores.length * 2} ventas</span>
          </div>
        </div>
      </div>

      {/* Tabla por asesor */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase text-[#003366]">
            <tr>
              <th className="px-4 py-2.5 font-bold">Asesor</th>
              <th className="px-3 py-2.5 font-bold text-center">Hoy / 5</th>
              <th className="px-3 py-2.5 font-bold text-center">Semana / 30</th>
              <th className="px-3 py-2.5 font-bold text-center">Mes / 120</th>
              <th className="px-3 py-2.5 font-bold">Avance Mensual</th>
              <th className="px-3 py-2.5 font-bold text-center">Brecha Mes</th>
              <th className="px-3 py-2.5 font-bold text-center">Ventas CP</th>
              <th className="px-4 py-2.5 font-bold">Diagnóstico Comercial</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {radarData.rows.map((row) => (
              <tr key={row.asesor.id_asesor} className="hover:bg-slate-50/70">
                <td className="px-4 py-2.5">
                  <div className="font-bold text-slate-800">{row.asesor.nombre}</div>
                  <div className="text-[10px] text-slate-400">
                    Usuario Átix: {row.asesor.usuario_atix || '—'} · Hist.: {row.totalHistorico}
                  </div>
                </td>
                <td className="px-3 py-2.5 text-center">
                  <span
                    className={`inline-block px-2 py-0.5 rounded-full font-bold border ${badgeTone(
                      (row.hoy / row.metaDiaria) * 100
                    )}`}
                  >
                    {row.hoy} / {row.metaDiaria}
                  </span>
                </td>
                <td className="px-3 py-2.5 text-center">
                  <span
                    className={`inline-block px-2 py-0.5 rounded-full font-bold border ${badgeTone(
                      row.pctSem
                    )}`}
                  >
                    {row.semana} / {row.metaSemanal}
                  </span>
                </td>
                <td className="px-3 py-2.5 text-center font-bold text-[#003366]">
                  {row.mes} / {row.metaMensual}
                </td>
                <td className="px-3 py-2.5 min-w-[140px]">
                  <div className="flex items-center gap-2">
                    <div className="flex-1 h-2 rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          row.pctMes >= 100
                            ? 'bg-emerald-500'
                            : row.pctMes >= 60
                            ? 'bg-amber-500'
                            : 'bg-rose-500'
                        }`}
                        style={{ width: `${Math.min(100, row.pctMes)}%` }}
                      />
                    </div>
                    <span className="text-[11px] font-bold text-slate-600 w-10 text-right">
                      {row.pctMes.toFixed(0)}%
                    </span>
                  </div>
                </td>
                <td className="px-3 py-2.5 text-center text-slate-600 font-semibold">
                  {row.brechaMes > 0 ? `-${row.brechaMes}` : '✓ Meta'}
                </td>
                <td className="px-3 py-2.5 text-center font-bold text-emerald-700">
                  {row.ventas}
                </td>
                <td className="px-4 py-2.5">
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium ${
                      row.diagTone === 'emerald'
                        ? 'bg-emerald-50 text-emerald-700'
                        : row.diagTone === 'amber'
                        ? 'bg-amber-50 text-amber-700'
                        : row.diagTone === 'rose'
                        ? 'bg-rose-50 text-rose-700'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {row.diagTone === 'emerald' ? (
                      <CheckCircle2 className="w-3 h-3" />
                    ) : row.diagTone === 'rose' || row.diagTone === 'amber' ? (
                      <AlertTriangle className="w-3 h-3" />
                    ) : (
                      <TrendingUp className="w-3 h-3" />
                    )}
                    {row.diagnostico}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
