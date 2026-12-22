import React, { useMemo, useState } from 'react';
import { Flame, Search, Plus, Trash2, Save, CheckCircle2 } from 'lucide-react';
import { formatUSD, isCarteraPropiaLead, matchesAdvisor } from './utils';

const ETAPAS = ['CITA', 'SEPARACIÓN', 'EN CIERRE', 'CERRADO', 'CAÍDO'];

export default function ClientesCalientesPanel({
  selectedMes,
  activeCutoffIso,
  asesores,
  prospectos,
  resolveAdvisorName,
  clientesCalientes,
  ticketPromedio,
  totalCompromisoMonto,
  onAddCliente,
  onUpdateCliente,
  onDeleteCliente,
  onSaveClientes,
  savingClientes,
}) {
  const [searchLead, setSearchLead] = useState('');
  const [filterAsesorId, setFilterAsesorId] = useState('TODOS');
  const [showPicker, setShowPicker] = useState(false);

  const activeAsesores = useMemo(
    () => asesores.filter((a) => a.estado !== 'INACTIVO'),
    [asesores]
  );

  const existingNamesSet = useMemo(() => {
    const s = new Set();
    clientesCalientes.forEach((c) => {
      if (c.cliente) s.add(String(c.cliente).trim().toUpperCase());
    });
    return s;
  }, [clientesCalientes]);

  // Sugerencias y búsqueda directa sobre los leads reales de Átix (hoja Data)
  const atixCandidates = useMemo(() => {
    const q = searchLead.trim().toLowerCase();
    const targetAsesor =
      filterAsesorId !== 'TODOS'
        ? activeAsesores.find((a) => a.id_asesor === filterAsesorId)
        : null;

    const scored = [];
    (prospectos || []).forEach((p) => {
      if (!p.persona) return;
      if (targetAsesor && !matchesAdvisor(p, targetAsesor, resolveAdvisorName)) return;

      const nameLower = String(p.persona).toLowerCase();
      const obsLower = String(p.observaciones || '').toLowerCase();
      if (q && !nameLower.includes(q) && !obsLower.includes(q)) return;

      const g = String(p.ultima_gestion || '').toUpperCase();
      const proc = String(p.proceso || '').toUpperCase();
      const isCP = isCarteraPropiaLead(p);
      const isHotGesture =
        g.includes('EFECTIVO') ||
        g.includes('INTERES') ||
        g.includes('CITA') ||
        g.includes('SEPAR') ||
        g.includes('EVALU') ||
        proc === 'SEGUIMIENTO' ||
        proc === 'INTERESADO';

      // Si no hay búsqueda escrita, priorizamos leads con gestión prometedora o Cartera Propia
      if (!q && !isHotGesture && !isCP) return;

      const score = (isHotGesture ? 3 : 0) + (isCP ? 2 : 0) + (p.fecha_contacto ? 1 : 0);
      scored.push({ lead: p, isCP, score });
    });

    return scored
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return String(b.lead.fecha_contacto || '').localeCompare(
          String(a.lead.fecha_contacto || '')
        );
      })
      .slice(0, 30);
  }, [prospectos, searchLead, filterAsesorId, activeAsesores, resolveAdvisorName]);

  const handleSelectAtixLead = (lead) => {
    const matchedAsesor = activeAsesores.find((a) =>
      matchesAdvisor(lead, a, resolveAdvisorName)
    );
    const certVal = Number(String(lead.certificados || '').replace(/[^0-9.]/g, '')) || 0;
    const isCP = isCarteraPropiaLead(lead);

    onAddCliente({
      id_registro: `CL-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 90 + 10)}`,
      mes: selectedMes,
      fecha_reunion: activeCutoffIso || `${selectedMes}-05`,
      id_asesor: matchedAsesor?.id_asesor || activeAsesores[0]?.id_asesor || '',
      cliente: String(lead.persona || '').trim(),
      origen: isCP ? 'CARTERA PROPIA' : 'MARKETING',
      monto_estimado: certVal > 0 ? certVal : ticketPromedio || 50000,
      fecha_cierre_est: activeCutoffIso || `${selectedMes}-15`,
      etapa: 'CITA',
      observacion: String(lead.observaciones || '').trim().slice(0, 120),
    });
  };

  const activos = clientesCalientes.filter((c) => c.etapa !== 'CAÍDO');
  const montoPipelineActivo = activos.reduce(
    (sum, c) => sum + (Number(c.monto_estimado) || 0),
    0
  );
  const montoCerrado = clientesCalientes
    .filter((c) => c.etapa === 'CERRADO')
    .reduce((sum, c) => sum + (Number(c.monto_estimado) || 0), 0);

  const coberturaPct =
    totalCompromisoMonto > 0 ? ((montoPipelineActivo / totalCompromisoMonto) * 100).toFixed(0) : '0';

  const getAsesorNombre = (id) =>
    asesores.find((a) => a.id_asesor === id)?.nombre || 'SIN ASIGNAR';

  return (
    <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 rounded-lg bg-orange-100 text-orange-600">
            <Flame className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-xs sm:text-sm font-bold text-[#003366] uppercase tracking-wide">
              Clientes "Calientes" de Átix en Seguimiento de Cierre ({selectedMes})
            </h2>
            <p className="text-[11px] text-slate-500">
              Selecciona leads reales sincronizados desde Átix para mapear su fecha probable de cierre en reunión
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowPicker((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border border-[#009FE3] text-[#003366] bg-sky-50/70 hover:bg-sky-100 transition-colors"
          >
            <Search className="w-3.5 h-3.5" />
            {showPicker ? 'Ocultar Buscador Átix' : 'Seleccionar Lead de Átix'}
          </button>

          <button
            type="button"
            onClick={onSaveClientes}
            disabled={savingClientes}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-md bg-[#002B5B] text-white hover:bg-[#001f44] disabled:opacity-60 transition-colors shadow-sm"
          >
            <Save className="w-3.5 h-3.5" />
            {savingClientes ? 'Guardando...' : 'Guardar Seguimiento en Sheets'}
          </button>
        </div>
      </div>

      {/* Buscador de leads reales de Átix */}
      {showPicker && (
        <div className="p-4 bg-sky-50/60 border-b border-sky-200 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
              <input
                type="text"
                value={searchLead}
                onChange={(e) => setSearchLead(e.target.value)}
                placeholder="Buscar cliente real en Átix por nombre u observación..."
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-md border border-slate-300 bg-white focus:outline-none focus:border-[#009FE3]"
              />
            </div>
            <select
              value={filterAsesorId}
              onChange={(e) => setFilterAsesorId(e.target.value)}
              className="px-2.5 py-1.5 text-xs rounded-md border border-slate-300 bg-white font-medium text-slate-700"
            >
              <option value="TODOS">Todos los asesores</option>
              {activeAsesores.map((a) => (
                <option key={a.id_asesor} value={a.id_asesor}>
                  {a.nombre}
                </option>
              ))}
            </select>
          </div>

          <div className="max-h-52 overflow-y-auto bg-white rounded-lg border border-slate-200 divide-y divide-slate-100">
            {atixCandidates.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-400">
                No se encontraron leads en Átix con ese criterio. Escribe el nombre del cliente para buscar en toda la base ({prospectos?.length || 0} registros).
              </div>
            ) : (
              atixCandidates.map(({ lead, isCP }, idx) => {
                const alreadyAdded = existingNamesSet.has(
                  String(lead.persona || '').trim().toUpperCase()
                );
                const resolvedAdv =
                  (resolveAdvisorName
                    ? resolveAdvisorName(lead.usuario_asignado || lead.usuario_creador)
                    : lead.usuario_asignado || lead.usuario_creador) || 'SIN ASIGNAR';
                return (
                  <div
                    key={lead.hash_id || idx}
                    className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs hover:bg-slate-50"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-slate-800">{lead.persona}</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-semibold">
                          {resolvedAdv}
                        </span>
                        <span
                          className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${
                            isCP
                              ? 'bg-purple-100 text-purple-700'
                              : 'bg-sky-100 text-sky-700'
                          }`}
                        >
                          {isCP ? 'CARTERA PROPIA' : 'MARKETING'}
                        </span>
                        {lead.ultima_gestion && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 font-medium">
                            {lead.ultima_gestion}
                          </span>
                        )}
                      </div>
                      {lead.observaciones && (
                        <div className="text-[11px] text-slate-500 truncate mt-0.5">
                          {lead.observaciones}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={alreadyAdded}
                      onClick={() => handleSelectAtixLead(lead)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-semibold transition-colors ${
                        alreadyAdded
                          ? 'bg-emerald-50 text-emerald-700 cursor-default'
                          : 'bg-[#009FE3] text-white hover:bg-[#0086c2]'
                      }`}
                    >
                      {alreadyAdded ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Incluido
                        </>
                      ) : (
                        <>
                          <Plus className="w-3.5 h-3.5" />
                          Incluir
                        </>
                      )}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Resumen de cobertura de proyección */}
      <div className="px-5 py-3 bg-orange-50/40 border-b border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div>
          <span className="text-[10px] font-bold uppercase text-slate-500 block">
            Pipeline Caliente Activo
          </span>
          <span className="text-lg font-extrabold text-orange-600">
            {formatUSD(montoPipelineActivo)}
          </span>
          <span className="text-[11px] text-slate-500 ml-1.5">({activos.length} clientes)</span>
        </div>

        <div>
          <span className="text-[10px] font-bold uppercase text-slate-500 block">
            Cobertura vs. Compromiso del Mes
          </span>
          <span className="text-lg font-extrabold text-[#003366]">{coberturaPct}%</span>
          <span className="text-[11px] text-slate-500 ml-1.5">
            sobre {formatUSD(totalCompromisoMonto)} comprometidos
          </span>
        </div>

        <div>
          <span className="text-[10px] font-bold uppercase text-slate-500 block">
            Cerrados en esta Lista
          </span>
          <span className="text-lg font-extrabold text-emerald-600">
            {formatUSD(montoCerrado)}
          </span>
        </div>
      </div>

      {/* Tabla de clientes seleccionados desde Átix */}
      <div className="overflow-x-auto">
        {clientesCalientes.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">
            No hay clientes de Átix marcados en seguimiento de cierre para {selectedMes}. Pulsa{' '}
            <strong>"Seleccionar Lead de Átix"</strong> para elegir directamente clientes reales de tu base.
          </div>
        ) : (
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase text-[#003366]">
              <tr>
                <th className="px-3 py-2 font-bold min-w-[130px]">Asesor</th>
                <th className="px-3 py-2 font-bold min-w-[175px]">Cliente (Átix)</th>
                <th className="px-3 py-2 font-bold min-w-[115px]">Origen</th>
                <th className="px-3 py-2 font-bold text-right min-w-[110px]">Monto Est. ($)</th>
                <th className="px-3 py-2 font-bold min-w-[125px]">Fecha Cierre Est.</th>
                <th className="px-3 py-2 font-bold min-w-[120px]">Etapa</th>
                <th className="px-3 py-2 font-bold min-w-[200px]">Acuerdo / Próximo paso</th>
                <th className="px-2 py-2"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {clientesCalientes.map((cl, idx) => (
                <tr key={cl.id_registro || idx} className="hover:bg-slate-50/70">
                  <td className="px-3 py-2 font-semibold text-slate-700">
                    {getAsesorNombre(cl.id_asesor)}
                  </td>
                  <td className="px-3 py-2 font-bold text-[#003366]">{cl.cliente}</td>
                  <td className="px-3 py-2">
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                        cl.origen === 'CARTERA PROPIA'
                          ? 'bg-purple-100 text-purple-700'
                          : 'bg-sky-100 text-sky-700'
                      }`}
                    >
                      {cl.origen}
                    </span>
                  </td>
                  <td className="px-2 py-1.5">
                    <input
                      type="number"
                      min="0"
                      step="1000"
                      value={cl.monto_estimado}
                      onChange={(e) =>
                        onUpdateCliente(idx, 'monto_estimado', Number(e.target.value) || 0)
                      }
                      className="w-full px-2 py-1 border border-slate-200 rounded text-right font-bold text-[#003366]"
                    />
                  </td>
                  <td className="px-2 py-1.5">
                    <input
                      type="date"
                      value={cl.fecha_cierre_est}
                      onChange={(e) => onUpdateCliente(idx, 'fecha_cierre_est', e.target.value)}
                      className="w-full px-2 py-1 border border-slate-200 rounded text-xs"
                    />
                  </td>
                  <td className="px-2 py-1.5">
                    <select
                      value={cl.etapa}
                      onChange={(e) => onUpdateCliente(idx, 'etapa', e.target.value)}
                      className={`w-full px-2 py-1 border rounded text-xs font-bold ${
                        cl.etapa === 'CERRADO'
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                          : cl.etapa === 'EN CIERRE' || cl.etapa === 'SEPARACIÓN'
                          ? 'bg-amber-50 border-amber-300 text-amber-800'
                          : cl.etapa === 'CAÍDO'
                          ? 'bg-rose-50 border-rose-200 text-rose-700'
                          : 'bg-white border-slate-200 text-slate-700'
                      }`}
                    >
                      {ETAPAS.map((et) => (
                        <option key={et} value={et}>
                          {et}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-2 py-1.5">
                    <input
                      type="text"
                      value={cl.observacion}
                      placeholder="Ej. Firma viernes 4pm / falta sustento..."
                      onChange={(e) => onUpdateCliente(idx, 'observacion', e.target.value)}
                      className="w-full px-2 py-1 border border-slate-200 rounded text-xs focus:outline-none focus:border-[#009FE3]"
                    />
                  </td>
                  <td className="px-2 py-1.5 text-center">
                    <button
                      type="button"
                      onClick={() => onDeleteCliente(idx)}
                      className="p-1 text-rose-500 hover:bg-rose-50 rounded"
                      title="Quitar de la lista"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
