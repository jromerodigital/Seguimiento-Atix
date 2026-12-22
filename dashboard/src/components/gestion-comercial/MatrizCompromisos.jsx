import React, { useState } from 'react';
import { Save, UserPlus, Users, Trash2, Check, X } from 'lucide-react';
import {
  JEFE_DE_VENTAS,
  calcAntiguedadLabel,
  formatMesNombre,
  getPreviousMesNombre,
  formatUSD,
} from './utils';

export default function MatrizCompromisos({
  selectedMes,
  cutoffs,
  asesores,
  allAsesores,
  selectedSupervisor = 'TODOS',
  supervisoresCatalog = [],
  onSaveSupervisoresCatalog,
  compromisosMap,
  ticketPromedio,
  onChangeTicketPromedio,
  onUpdateCompromisoCell,
  onUpdateResultadoAnt,
  onSaveCompromisos,
  savingCompromisos,
  onSaveAsesores,
  savingAsesores,
}) {
  const [showTeamManager, setShowTeamManager] = useState(false);
  const [draftAsesores, setDraftAsesores] = useState([]);
  const [draftSupervisores, setDraftSupervisores] = useState([]);

  const activeAsesores = asesores.filter((a) => a.estado !== 'INACTIVO');
  const fullTeamList = allAsesores || asesores;
  const selectedSupObj = supervisoresCatalog.find((s) => s.supervisor === selectedSupervisor);
  const headerPrimary =
    selectedSupervisor === 'TODOS'
      ? `JEFE DE VENTAS: ${JEFE_DE_VENTAS}`
      : `SUPERVISOR: ${selectedSupervisor}`;
  const headerSecondary =
    selectedSupervisor === 'TODOS'
      ? 'TODOS LOS EQUIPOS'
      : `${selectedSupObj?.equipo || activeAsesores[0]?.equipo || 'SIN EQUIPO'} · JV: ${JEFE_DE_VENTAS}`;

  const openTeamManager = () => {
    setDraftAsesores(fullTeamList.map((a) => ({ ...a })));
    setDraftSupervisores(
      supervisoresCatalog.length > 0
        ? supervisoresCatalog.map((s) => ({ ...s }))
        : [
            { supervisor: 'SUPERVISOR 1', equipo: 'EQUIPO 1' },
            { supervisor: 'SUPERVISOR 2', equipo: 'EQUIPO 2' },
          ]
    );
    setShowTeamManager(true);
  };

  const addNewSupervisorRow = () => {
    const nextNum = draftSupervisores.length + 1;
    setDraftSupervisores((prev) => [
      ...prev,
      { supervisor: `SUPERVISOR ${nextNum}`, equipo: `EQUIPO ${nextNum}` },
    ]);
  };

  const updateDraftSupervisor = (idx, field, val) => {
    const oldSup = draftSupervisores[idx]?.supervisor;
    const upperVal = String(val || '').toUpperCase();
    setDraftSupervisores((prev) =>
      prev.map((s, i) => (i === idx ? { ...s, [field]: upperVal } : s))
    );
    // Sincronizar automáticamente el nombre de supervisor o equipo en los asesores asignados
    if (oldSup) {
      setDraftAsesores((prev) =>
        prev.map((a) => {
          if (String(a.supervisor || '').toUpperCase() !== oldSup) return a;
          return field === 'supervisor'
            ? { ...a, supervisor: upperVal }
            : { ...a, equipo: upperVal };
        })
      );
    }
  };

  const removeDraftSupervisor = (idx) => {
    setDraftSupervisores((prev) => prev.filter((_, i) => i !== idx));
  };

  const addNewAdvisorRow = () => {
    const defaultSup =
      selectedSupervisor !== 'TODOS'
        ? selectedSupervisor
        : draftSupervisores[0]?.supervisor || 'SUPERVISOR 1';
    const defaultEq =
      draftSupervisores.find((s) => s.supervisor === defaultSup)?.equipo || 'EQUIPO 1';
    setDraftAsesores((prev) => [
      ...prev,
      {
        id_asesor: `AS-${Date.now().toString().slice(-5)}`,
        nombre: '',
        usuario_atix: '',
        supervisor: defaultSup,
        equipo: defaultEq,
        fecha_ingreso: `${selectedMes}-01`,
        meta_diaria_cp: 5,
        estado: 'ACTIVO',
      },
    ]);
  };

  const updateDraft = (idx, field, val) => {
    setDraftAsesores((prev) =>
      prev.map((a, i) => {
        if (i !== idx) return a;
        if (field === 'supervisor') {
          const matched = draftSupervisores.find((s) => s.supervisor === val);
          return {
            ...a,
            supervisor: val,
            equipo: matched ? matched.equipo : a.equipo,
          };
        }
        return { ...a, [field]: val };
      })
    );
  };

  const removeDraft = (idx) => {
    setDraftAsesores((prev) => prev.filter((_, i) => i !== idx));
  };

  const confirmSaveTeam = async () => {
    const cleanSups = draftSupervisores
      .filter((s) => String(s.supervisor || '').trim() !== '')
      .map((s) => ({
        supervisor: String(s.supervisor).trim().toUpperCase(),
        equipo: String(s.equipo || 'SIN EQUIPO').trim().toUpperCase(),
      }));
    if (onSaveSupervisoresCatalog) {
      onSaveSupervisoresCatalog(cleanSups);
    }

    const cleaned = draftAsesores
      .filter((a) => String(a.nombre || '').trim() !== '')
      .map((a) => ({
        ...a,
        nombre: String(a.nombre).trim().toUpperCase(),
        usuario_atix: String(a.usuario_atix || '').trim().toUpperCase(),
        supervisor: String(a.supervisor || cleanSups[0]?.supervisor || 'SUPERVISOR 1')
          .trim()
          .toUpperCase(),
        equipo: String(a.equipo || cleanSups[0]?.equipo || 'EQUIPO 1').trim().toUpperCase(),
        meta_diaria_cp: Number(a.meta_diaria_cp) || 5,
      }));
    await onSaveAsesores(cleaned);
    setShowTeamManager(false);
  };

  // Totales por columna
  const totalMesAnt = activeAsesores.reduce(
    (sum, a) => sum + (Number(compromisosMap[a.id_asesor]?.resultado_mes_ant) || 0),
    0
  );
  const cutoffTotals = cutoffs.map((c) =>
    activeAsesores.reduce(
      (sum, a) => sum + (Number(compromisosMap[a.id_asesor]?.cortes?.[c.iso]) || 0),
      0
    )
  );
  const grandTotalVentas = cutoffTotals.reduce((acc, n) => acc + n, 0);
  const grandTotalMonto = grandTotalVentas * (Number(ticketPromedio) || 50000);

  return (
    <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
      {/* Barra superior */}
      <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xs sm:text-sm font-bold text-[#003366] uppercase tracking-wide">
            Cuadro de Compromisos y Proyección de Ventas — {formatMesNombre(selectedMes)}
          </h2>
          <p className="text-[11px] text-slate-500">
            Editable en reunión de inicio de mes · Cortes automáticos Martes y Viernes
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white border border-slate-300 text-xs">
            <span className="text-slate-500 font-medium">Ticket Promedio:</span>
            <span className="font-bold text-[#003366]">$</span>
            <input
              type="number"
              min="1000"
              step="1000"
              value={ticketPromedio}
              onChange={(e) => onChangeTicketPromedio(Number(e.target.value) || 0)}
              className="w-20 font-bold text-[#003366] focus:outline-none text-right"
            />
          </div>

          <button
            type="button"
            onClick={openTeamManager}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 transition-colors"
          >
            <Users className="w-3.5 h-3.5" />
            Gestionar Equipo ({activeAsesores.length})
          </button>

          <button
            type="button"
            onClick={onSaveCompromisos}
            disabled={savingCompromisos}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-md bg-[#009FE3] text-white hover:bg-[#0086c2] disabled:opacity-60 transition-colors shadow-sm"
          >
            <Save className="w-3.5 h-3.5" />
            {savingCompromisos ? 'Guardando...' : 'Guardar Compromisos en Sheets'}
          </button>
        </div>
      </div>

      {/* Tabla estilo referencia Foto 1 */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr>
              <th
                colSpan={3}
                className="px-3 py-2 bg-[#002B5B] text-white text-center border-r border-white/20"
              >
                <div className="text-[11px] font-bold tracking-wide">{headerPrimary}</div>
                <div className="text-[10px] text-sky-200">{headerSecondary}</div>
              </th>
              <th className="px-3 py-2 bg-red-600 text-white text-center border-r border-white/20">
                <div className="text-[10px] font-semibold">Resultado mes:</div>
                <div className="text-[11px] font-extrabold">{getPreviousMesNombre(selectedMes)}</div>
              </th>
              <th
                colSpan={cutoffs.length + 2}
                className="px-3 py-2 bg-[#00205B] text-white text-center"
              >
                <div className="flex items-center justify-between px-2">
                  <span className="text-xs font-extrabold tracking-wider">
                    PROYECCIÓN {formatMesNombre(selectedMes)}
                  </span>
                  <span className="text-[10px] text-sky-200 font-medium">
                    *Certificado promedio: {formatUSD(ticketPromedio)} dólares
                  </span>
                </div>
              </th>
            </tr>
            <tr className="bg-[#002B5B] text-white text-[10px] uppercase">
              <th className="px-2 py-2 text-center w-8 border-r border-white/15">#</th>
              <th className="px-3 py-2 border-r border-white/15 min-w-[150px]">Asesor</th>
              <th className="px-2 py-2 text-center border-r border-white/15 whitespace-nowrap">
                Tiempo
              </th>
              <th className="px-3 py-2 text-right bg-red-700 border-r border-white/20 min-w-[110px]">
                Monto ($)
              </th>
              {cutoffs.map((c, i) => (
                <th
                  key={c.iso}
                  className={`px-1.5 py-2 text-center border-r border-white/15 min-w-[60px] ${
                    i === cutoffs.length - 1 ? 'bg-amber-400 text-[#002B5B] font-extrabold' : ''
                  }`}
                >
                  <div>{c.label}</div>
                  <div className="text-[9px] opacity-80">{c.dayName}</div>
                </th>
              ))}
              <th className="px-2 py-2 text-center bg-[#001a44] border-r border-white/15">Total</th>
              <th className="px-3 py-2 text-right bg-[#001a44] min-w-[110px]">Monto*</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-200">
            {activeAsesores.map((asesor, idx) => {
              const comp = compromisosMap[asesor.id_asesor] || {
                resultado_mes_ant: 0,
                cortes: {},
              };
              const rowTotalVentas = cutoffs.reduce(
                (sum, c) => sum + (Number(comp.cortes?.[c.iso]) || 0),
                0
              );
              const rowMonto = rowTotalVentas * (Number(ticketPromedio) || 50000);

              return (
                <tr key={asesor.id_asesor} className="hover:bg-sky-50/40">
                  <td className="px-2 py-2 text-center font-semibold text-slate-500 border-r border-slate-200">
                    {idx + 1}
                  </td>
                  <td className="px-3 py-2 font-bold text-slate-800 border-r border-slate-200">
                    <div>{asesor.nombre}</div>
                    {selectedSupervisor === 'TODOS' && (
                      <div className="text-[10px] font-medium text-slate-400">
                        {asesor.supervisor} · {asesor.equipo}
                      </div>
                    )}
                  </td>
                  <td className="px-2 py-2 text-center text-slate-500 whitespace-nowrap border-r border-slate-200">
                    {calcAntiguedadLabel(asesor.fecha_ingreso, selectedMes)}
                  </td>
                  <td className="px-2 py-1.5 border-r border-slate-200 bg-red-50/30">
                    <input
                      type="number"
                      min="0"
                      step="1000"
                      value={comp.resultado_mes_ant || ''}
                      placeholder="0"
                      onChange={(e) => onUpdateResultadoAnt(asesor.id_asesor, e.target.value)}
                      className="w-full px-1.5 py-1 text-right font-semibold text-slate-700 bg-white border border-slate-200 rounded focus:outline-none focus:border-red-400"
                    />
                  </td>

                  {cutoffs.map((c) => {
                    const val = comp.cortes?.[c.iso] ?? '';
                    return (
                      <td key={c.iso} className="px-1 py-1.5 text-center border-r border-slate-200">
                        <input
                          type="number"
                          min="0"
                          max="99"
                          value={val === 0 ? '' : val}
                          placeholder="—"
                          onChange={(e) =>
                            onUpdateCompromisoCell(asesor.id_asesor, c.iso, e.target.value)
                          }
                          className={`w-12 px-1 py-1 text-center font-bold rounded border focus:outline-none focus:border-[#009FE3] ${
                            Number(val) > 0
                              ? 'bg-sky-50 border-sky-300 text-[#003366]'
                              : 'bg-white border-slate-200 text-slate-500'
                          }`}
                        />
                      </td>
                    );
                  })}

                  <td className="px-2 py-2 text-center font-extrabold text-[#003366] bg-slate-50 border-r border-slate-200">
                    {rowTotalVentas}
                  </td>
                  <td className="px-3 py-2 text-right font-extrabold text-white bg-[#002B5B]">
                    {formatUSD(rowMonto)}
                  </td>
                </tr>
              );
            })}
          </tbody>

          <tfoot>
            <tr className="bg-sky-100/80 font-extrabold text-[#002B5B] border-t-2 border-[#002B5B]">
              <td colSpan={3} className="px-3 py-2.5 text-right uppercase border-r border-slate-300">
                Total Equipo
              </td>
              <td className="px-3 py-2.5 text-right border-r border-slate-300">
                {formatUSD(totalMesAnt)}
              </td>
              {cutoffTotals.map((t, i) => (
                <td key={i} className="px-1.5 py-2.5 text-center border-r border-slate-300">
                  {t}
                </td>
              ))}
              <td className="px-2 py-2.5 text-center bg-[#002B5B] text-white border-r border-white/20">
                {grandTotalVentas}
              </td>
              <td className="px-3 py-2.5 text-right bg-[#002B5B] text-white">
                {formatUSD(grandTotalMonto)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Modal de Gestión de Equipo */}
      {showTeamManager && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 bg-[#002B5B] text-white flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold uppercase">
                  Gestionar Equipo de Asesores (Conectado a Equipo_Asesores)
                </h3>
                <p className="text-[11px] text-sky-200">
                  Agrega nuevos asesores, actualiza su usuario Átix, fecha de ingreso o estado
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowTeamManager(false)}
                className="p-1 rounded hover:bg-white/15"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto flex-1 space-y-5">
              {/* Bloque 1: Estructura Jefe de Ventas -> Supervisores y Equipos */}
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-extrabold text-[#002B5B] uppercase">
                      Jefe de Ventas: {JEFE_DE_VENTAS} — Supervisores y Equipos
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Edita los nombres de tus supervisores y equipos; los asesores se vinculan automáticamente
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={addNewSupervisorRow}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-md border border-[#009FE3] bg-white text-[#003366] hover:bg-sky-50"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    Nuevo Supervisor / Equipo
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {draftSupervisores.map((sup, idx) => (
                    <div
                      key={idx}
                      className="flex items-center gap-2 bg-white p-2 rounded-md border border-slate-200"
                    >
                      <input
                        type="text"
                        value={sup.supervisor}
                        onChange={(e) => updateDraftSupervisor(idx, 'supervisor', e.target.value)}
                        placeholder="Nombre Supervisor"
                        className="flex-1 px-2 py-1 text-xs font-bold text-[#003366] border border-slate-300 rounded"
                      />
                      <input
                        type="text"
                        value={sup.equipo}
                        onChange={(e) => updateDraftSupervisor(idx, 'equipo', e.target.value)}
                        placeholder="Nombre Equipo"
                        className="w-32 px-2 py-1 text-xs font-semibold text-slate-700 border border-slate-300 rounded"
                      />
                      {draftSupervisores.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeDraftSupervisor(idx)}
                          className="p-1 text-rose-500 hover:bg-rose-50 rounded"
                          title="Quitar supervisor"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Bloque 2: Lista de Asesores */}
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase text-[#003366]">
                    <tr>
                      <th className="px-2 py-2">Nombre Asesor</th>
                      <th className="px-2 py-2">Usuario Átix</th>
                      <th className="px-2 py-2">Supervisor</th>
                      <th className="px-2 py-2">Equipo</th>
                      <th className="px-2 py-2">Fecha Ingreso</th>
                      <th className="px-2 py-2 text-center">Meta CP/Día</th>
                      <th className="px-2 py-2">Estado</th>
                      <th className="px-2 py-2"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {draftAsesores.map((a, idx) => (
                      <tr key={a.id_asesor || idx}>
                        <td className="px-1.5 py-1.5">
                          <input
                            type="text"
                            value={a.nombre}
                            onChange={(e) => updateDraft(idx, 'nombre', e.target.value)}
                            placeholder="Ej. CARLOS PEREZ"
                            className="w-full px-2 py-1 border border-slate-300 rounded text-xs"
                          />
                        </td>
                        <td className="px-1.5 py-1.5">
                          <input
                            type="text"
                            value={a.usuario_atix}
                            onChange={(e) => updateDraft(idx, 'usuario_atix', e.target.value)}
                            placeholder="Ej. CPEREZ"
                            className="w-28 px-2 py-1 border border-slate-300 rounded text-xs"
                          />
                        </td>
                        <td className="px-1.5 py-1.5">
                          <select
                            value={String(a.supervisor || '').toUpperCase()}
                            onChange={(e) => updateDraft(idx, 'supervisor', e.target.value)}
                            className="w-36 px-2 py-1 border border-slate-300 rounded text-xs bg-white font-semibold"
                          >
                            {draftSupervisores.map((s, sIdx) => (
                              <option key={sIdx} value={s.supervisor}>
                                {s.supervisor}
                              </option>
                            ))}
                            {!draftSupervisores.some(
                              (s) => s.supervisor === String(a.supervisor || '').toUpperCase()
                            ) &&
                              a.supervisor && (
                                <option value={String(a.supervisor).toUpperCase()}>
                                  {String(a.supervisor).toUpperCase()}
                                </option>
                              )}
                          </select>
                        </td>
                        <td className="px-1.5 py-1.5">
                          <input
                            type="text"
                            value={a.equipo}
                            onChange={(e) => updateDraft(idx, 'equipo', e.target.value)}
                            className="w-28 px-2 py-1 border border-slate-300 rounded text-xs bg-slate-50"
                          />
                        </td>
                        <td className="px-1.5 py-1.5">
                          <input
                            type="date"
                            value={a.fecha_ingreso}
                            onChange={(e) => updateDraft(idx, 'fecha_ingreso', e.target.value)}
                            className="px-2 py-1 border border-slate-300 rounded text-xs"
                          />
                        </td>
                        <td className="px-1.5 py-1.5 text-center">
                          <input
                            type="number"
                            min="1"
                            max="50"
                            value={a.meta_diaria_cp}
                            onChange={(e) => updateDraft(idx, 'meta_diaria_cp', e.target.value)}
                            className="w-14 px-1.5 py-1 border border-slate-300 rounded text-xs text-center"
                          />
                        </td>
                        <td className="px-1.5 py-1.5">
                          <select
                            value={a.estado}
                            onChange={(e) => updateDraft(idx, 'estado', e.target.value)}
                            className="px-2 py-1 border border-slate-300 rounded text-xs bg-white"
                          >
                            <option value="ACTIVO">ACTIVO</option>
                            <option value="INACTIVO">INACTIVO</option>
                          </select>
                        </td>
                        <td className="px-1.5 py-1.5 text-center">
                          <button
                            type="button"
                            onClick={() => removeDraft(idx)}
                            className="p-1 text-rose-500 hover:bg-rose-50 rounded"
                            title="Quitar"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <button
                type="button"
                onClick={addNewAdvisorRow}
                className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border border-dashed border-[#009FE3] text-[#003366] hover:bg-sky-50"
              >
                <UserPlus className="w-3.5 h-3.5" />
                Agregar Nuevo Asesor
              </button>
            </div>

            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowTeamManager(false)}
                className="px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmSaveTeam}
                disabled={savingAsesores}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold rounded-md bg-[#002B5B] text-white hover:bg-[#001f44] disabled:opacity-60"
              >
                <Check className="w-3.5 h-3.5" />
                {savingAsesores ? 'Guardando...' : 'Guardar Equipo en Sheets'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
