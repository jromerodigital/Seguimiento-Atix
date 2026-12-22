import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Database,
  CheckCircle2,
  AlertCircle,
  Target,
  ClipboardList,
  CalendarDays,
  Flame,
  LayoutGrid,
  X,
} from 'lucide-react';
import {
  DEFAULT_ASESORES,
  DEFAULT_SUPERVISORES,
  DEFAULT_TICKET_PROMEDIO,
  JEFE_DE_VENTAS,
  formatMesNombre,
  formatUSD,
  generateBiweeklyCutoffs,
  isCarteraPropiaLead,
  shiftMes,
} from './utils';
import CarteraPropiaRadar from './CarteraPropiaRadar';
import MatrizCompromisos from './MatrizCompromisos';
import SeguimientoBisemanal from './SeguimientoBisemanal';
import ClientesCalientesPanel from './ClientesCalientesPanel';

const LOCAL_STORAGE_KEY = 'FB_GESTION_COMERCIAL_CACHE_V1';

function loadLocalCache() {
  try {
    return JSON.parse(localStorage.getItem(LOCAL_STORAGE_KEY) || '{}');
  } catch {
    return {};
  }
}

function saveLocalCache(updater) {
  const prev = loadLocalCache();
  const next = typeof updater === 'function' ? updater(prev) : { ...prev, ...updater };
  localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next));
}

export default function GestionComercialTab({
  prospectos,
  webhookUrl,
  resolveAdvisorName,
}) {
  const [selectedMes, setSelectedMes] = useState('2027-01');
  const [asesores, setAsesores] = useState(() => {
    const cache = loadLocalCache();
    return Array.isArray(cache.asesores) && cache.asesores.length > 0
      ? cache.asesores
      : DEFAULT_ASESORES;
  });
  const [ticketPromedio, setTicketPromedio] = useState(DEFAULT_TICKET_PROMEDIO);
  const [compromisosMap, setCompromisosMap] = useState({});
  const [seguimientosByCutoff, setSeguimientosByCutoff] = useState({});
  const [clientesCalientes, setClientesCalientes] = useState([]);

  const cutoffs = useMemo(() => generateBiweeklyCutoffs(selectedMes), [selectedMes]);
  const [activeCutoffIso, setActiveCutoffIso] = useState('');
  const [activeSection, setActiveSection] = useState('compromisos'); // 'compromisos' | 'seguimiento' | 'cartera' | 'calientes' | 'todo'
  const [selectedSupervisor, setSelectedSupervisor] = useState('TODOS');
  const [supervisoresCatalog, setSupervisoresCatalog] = useState(() => {
    const cache = loadLocalCache();
    return Array.isArray(cache.supervisoresCatalog) && cache.supervisoresCatalog.length > 0
      ? cache.supervisoresCatalog
      : DEFAULT_SUPERVISORES;
  });

  // Catálogo combinado de supervisores (los configurados + los que ya existan en los asesores de Sheets)
  const mergedSupervisores = useMemo(() => {
    const map = new Map();
    supervisoresCatalog.forEach((s) => {
      const key = String(s.supervisor || '').trim().toUpperCase();
      if (key) map.set(key, { supervisor: key, equipo: String(s.equipo || '').trim().toUpperCase() });
    });
    asesores.forEach((a) => {
      const sup = String(a.supervisor || '').trim().toUpperCase();
      const eq = String(a.equipo || '').trim().toUpperCase();
      if (sup && !map.has(sup)) {
        map.set(sup, { supervisor: sup, equipo: eq || 'SIN EQUIPO' });
      }
    });
    return Array.from(map.values());
  }, [supervisoresCatalog, asesores]);

  const filteredAsesores = useMemo(() => {
    if (selectedSupervisor === 'TODOS') return asesores;
    return asesores.filter(
      (a) => String(a.supervisor || '').trim().toUpperCase() === selectedSupervisor
    );
  }, [asesores, selectedSupervisor]);

  const handleSaveSupervisoresCatalog = (nextCatalog) => {
    setSupervisoresCatalog(nextCatalog);
    saveLocalCache((prev) => ({ ...prev, supervisoresCatalog: nextCatalog }));
  };

  const [loading, setLoading] = useState(false);
  const [savingAsesores, setSavingAsesores] = useState(false);
  const [savingCompromisos, setSavingCompromisos] = useState(false);
  const [savingSeguimiento, setSavingSeguimiento] = useState(false);
  const [savingClientes, setSavingClientes] = useState(false);
  const [syncNotice, setSyncNotice] = useState(null); // { type: 'ok' | 'warn' | 'error', text }

  useEffect(() => {
    if (cutoffs.length > 0) {
      setActiveCutoffIso((prev) =>
        cutoffs.some((c) => c.iso === prev) ? prev : cutoffs[0].iso
      );
    }
  }, [cutoffs]);

  const postToSheets = async (payload) => {
    if (!webhookUrl) {
      throw new Error('No hay URL de Webhook de Google Sheets configurada.');
    }
    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
    });
    const text = await res.text();
    let data = {};
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error('Respuesta no válida de Google Apps Script (verifica la implementación).');
    }
    if (!data.ok) {
      throw new Error(data.error || 'Error guardando en Google Sheets.');
    }
    return data;
  };

  const fetchGestionData = async (mesToLoad = selectedMes) => {
    setLoading(true);
    setSyncNotice(null);

    // Cargar copia local primero para respuesta instantánea
    const cache = loadLocalCache();
    const localMes = cache.meses?.[mesToLoad];
    if (localMes) {
      setCompromisosMap(localMes.compromisosMap || {});
      setSeguimientosByCutoff(localMes.seguimientosByCutoff || {});
      setClientesCalientes(localMes.clientesCalientes || []);
      if (localMes.ticketPromedio) setTicketPromedio(localMes.ticketPromedio);
    } else {
      setCompromisosMap({});
      setSeguimientosByCutoff({});
      setClientesCalientes([]);
    }

    if (!webhookUrl) {
      setLoading(false);
      return;
    }

    try {
      const sep = webhookUrl.includes('?') ? '&' : '?';
      // Traer todos los meses y filtrar en cliente por YYYY-MM para evitar desfases si Sheets convirtió "2027-01" en Date ("2027-01-01")
      const url = `${webhookUrl}${sep}action=getGestionComercial&_t=${Date.now()}`;
      const res = await fetch(url);
      const data = await res.json();

      // Si el Apps Script aún no tiene la nueva versión publicada, devolvió formato antiguo ({prospectos})
      if (!data.ok || !Array.isArray(data.asesores)) {
        setSyncNotice({
          type: 'warn',
          text: 'Modo local activo: actualiza y publica la nueva versión de Code.gs en Apps Script para sincronizar las 4 hojas nuevas con Google Sheets.',
        });
        setLoading(false);
        return;
      }

      const matchMes = (rawMes) => String(rawMes || '').trim().slice(0, 7) === mesToLoad;

      if (data.asesores.length > 0) {
        setAsesores(data.asesores);
      }

      const nextCompMap = {};
      let detectedTicket = DEFAULT_TICKET_PROMEDIO;
      (data.compromisos || []).filter((c) => matchMes(c.mes)).forEach((c) => {
        nextCompMap[c.id_asesor] = {
          resultado_mes_ant: Number(c.resultado_mes_ant) || 0,
          cortes: c.cortes || {},
        };
        if (c.ticket_promedio) detectedTicket = Number(c.ticket_promedio);
      });
      setCompromisosMap(nextCompMap);
      setTicketPromedio(detectedTicket);

      const nextSegMap = {};
      (data.seguimientos || []).filter((s) => matchMes(s.mes)).forEach((s) => {
        if (!nextSegMap[s.fecha_corte]) nextSegMap[s.fecha_corte] = {};
        nextSegMap[s.fecha_corte][s.id_asesor] = s;
      });
      setSeguimientosByCutoff(nextSegMap);

      const filteredClientes = (data.clientesCalientes || []).filter((cl) => matchMes(cl.mes));
      setClientesCalientes(filteredClientes);

      saveLocalCache((prev) => ({
        ...prev,
        asesores: data.asesores.length > 0 ? data.asesores : prev.asesores,
        meses: {
          ...(prev.meses || {}),
          [mesToLoad]: {
            ticketPromedio: detectedTicket,
            compromisosMap: nextCompMap,
            seguimientosByCutoff: nextSegMap,
            clientesCalientes: filteredClientes,
          },
        },
      }));

      setSyncNotice({
        type: 'ok',
        text: `Datos de ${formatMesNombre(mesToLoad)} sincronizados con Google Sheets.`,
      });
    } catch (err) {
      setSyncNotice({
        type: 'warn',
        text: `Trabajando con respaldo local (${err.message}).`,
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchGestionData(selectedMes);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedMes, webhookUrl]);

  const handleSetupSheets = async () => {
    setLoading(true);
    setSyncNotice(null);
    try {
      const resp = await postToSheets({ action: 'setupGestionComercial' });
      setSyncNotice({
        type: 'ok',
        text: resp.message || 'Las 4 hojas nuevas fueron creadas/verificadas en Google Sheets.',
      });
    } catch (err) {
      setSyncNotice({
        type: 'error',
        text: `No se pudo inicializar en Sheets: ${err.message}. Asegúrate de publicar la nueva versión de Code.gs.`,
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSaveAsesores = async (newList) => {
    setAsesores(newList);
    saveLocalCache((prev) => ({ ...prev, asesores: newList }));
    setSavingAsesores(true);
    try {
      await postToSheets({ action: 'saveAsesores', asesores: newList });
      setSyncNotice({ type: 'ok', text: `Equipo guardado en Equipo_Asesores (${newList.length} asesores).` });
    } catch (err) {
      setSyncNotice({
        type: 'warn',
        text: `Equipo guardado localmente. Pendiente sincronizar con Sheets (${err.message}).`,
      });
    } finally {
      setSavingAsesores(false);
    }
  };

  const handleUpdateCompromisoCell = (idAsesor, cutoffIso, rawVal) => {
    const num = rawVal === '' ? '' : Math.max(0, parseInt(rawVal, 10) || 0);
    setCompromisosMap((prev) => {
      const curr = prev[idAsesor] || { resultado_mes_ant: 0, cortes: {} };
      return {
        ...prev,
        [idAsesor]: {
          ...curr,
          cortes: { ...(curr.cortes || {}), [cutoffIso]: num },
        },
      };
    });
  };

  const handleUpdateResultadoAnt = (idAsesor, rawVal) => {
    const num = rawVal === '' ? 0 : Math.max(0, Number(rawVal) || 0);
    setCompromisosMap((prev) => {
      const curr = prev[idAsesor] || { resultado_mes_ant: 0, cortes: {} };
      return {
        ...prev,
        [idAsesor]: { ...curr, resultado_mes_ant: num },
      };
    });
  };

  const handleSaveCompromisos = async () => {
    const activeAsesores = asesores.filter((a) => a.estado !== 'INACTIVO');
    const payloadList = activeAsesores.map((a) => {
      const comp = compromisosMap[a.id_asesor] || { resultado_mes_ant: 0, cortes: {} };
      const totalVentas = cutoffs.reduce(
        (sum, c) => sum + (Number(comp.cortes?.[c.iso]) || 0),
        0
      );
      return {
        id_asesor: a.id_asesor,
        ticket_promedio: Number(ticketPromedio) || DEFAULT_TICKET_PROMEDIO,
        resultado_mes_ant: Number(comp.resultado_mes_ant) || 0,
        cortes: comp.cortes || {},
        total_ventas: totalVentas,
        monto_proyectado: totalVentas * (Number(ticketPromedio) || DEFAULT_TICKET_PROMEDIO),
      };
    });

    saveLocalCache((prev) => ({
      ...prev,
      meses: {
        ...(prev.meses || {}),
        [selectedMes]: {
          ...(prev.meses?.[selectedMes] || {}),
          ticketPromedio,
          compromisosMap,
        },
      },
    }));

    setSavingCompromisos(true);
    try {
      await postToSheets({
        action: 'saveCompromisos',
        mes: selectedMes,
        compromisos: payloadList,
      });
      setSyncNotice({
        type: 'ok',
        text: `Compromisos de ${formatMesNombre(selectedMes)} guardados en Google Sheets.`,
      });
    } catch (err) {
      setSyncNotice({
        type: 'warn',
        text: `Compromisos guardados localmente. Pendiente publicar Code.gs (${err.message}).`,
      });
    } finally {
      setSavingCompromisos(false);
    }
  };

  const handleUpdateSeguimientoField = (cutoffIso, idAsesor, field, rawVal) => {
    const val =
      field === 'prospectos_ajuste' && rawVal === ''
        ? ''
        : Math.max(0, parseInt(rawVal, 10) || 0);
    setSeguimientosByCutoff((prev) => {
      const cutoffMap = prev[cutoffIso] || {};
      const curr = cutoffMap[idAsesor] || {};
      return {
        ...prev,
        [cutoffIso]: {
          ...cutoffMap,
          [idAsesor]: { ...curr, [field]: val },
        },
      };
    });
  };

  const handleSaveSeguimiento = async (cutoffIso, autoAtixByAsesor) => {
    const activeAsesores = asesores.filter((a) => a.estado !== 'INACTIVO');
    const cutoffMap = seguimientosByCutoff[cutoffIso] || {};
    const payloadList = activeAsesores.map((a) => {
      const r = cutoffMap[a.id_asesor] || {};
      const auto = autoAtixByAsesor[a.id_asesor] || { mkt: 0, cp: 0 };
      return {
        id_asesor: a.id_asesor,
        prospectos_mkt: auto.mkt,
        prospectos_cp: auto.cp,
        prospectos_ajuste: r.prospectos_ajuste === undefined ? '' : r.prospectos_ajuste,
        citas: Number(r.citas) || 0,
        separaciones: Number(r.separaciones) || 0,
        ventas: Number(r.ventas) || 0,
        inmueble: Number(r.inmueble) || 0,
        adv: Number(r.adv) || 0,
      };
    });

    saveLocalCache((prev) => ({
      ...prev,
      meses: {
        ...(prev.meses || {}),
        [selectedMes]: {
          ...(prev.meses?.[selectedMes] || {}),
          seguimientosByCutoff,
        },
      },
    }));

    setSavingSeguimiento(true);
    try {
      await postToSheets({
        action: 'saveSeguimiento',
        mes: selectedMes,
        fecha_corte: cutoffIso,
        seguimientos: payloadList,
      });
      setSyncNotice({
        type: 'ok',
        text: `Avance de reunión (${cutoffIso}) guardado en Seguimiento_Reuniones.`,
      });
    } catch (err) {
      setSyncNotice({
        type: 'warn',
        text: `Avance guardado localmente. Pendiente publicar Code.gs (${err.message}).`,
      });
    } finally {
      setSavingSeguimiento(false);
    }
  };

  const handleAddCliente = (row) => {
    setClientesCalientes((prev) => [...prev, row]);
  };

  const handleUpdateCliente = (idx, field, val) => {
    setClientesCalientes((prev) => prev.map((c, i) => (i === idx ? { ...c, [field]: val } : c)));
  };

  const handleDeleteCliente = (idx) => {
    setClientesCalientes((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSaveClientes = async () => {
    saveLocalCache((prev) => ({
      ...prev,
      meses: {
        ...(prev.meses || {}),
        [selectedMes]: {
          ...(prev.meses?.[selectedMes] || {}),
          clientesCalientes,
        },
      },
    }));

    setSavingClientes(true);
    try {
      await postToSheets({
        action: 'saveClientesCalientes',
        mes: selectedMes,
        clientesCalientes,
      });
      setSyncNotice({
        type: 'ok',
        text: `Clientes calientes de ${formatMesNombre(selectedMes)} guardados en Google Sheets.`,
      });
    } catch (err) {
      setSyncNotice({
        type: 'warn',
        text: `Clientes guardados localmente. Pendiente publicar Code.gs (${err.message}).`,
      });
    } finally {
      setSavingClientes(false);
    }
  };

  const executiveSummary = useMemo(() => {
    const activeAsesores = filteredAsesores.filter((a) => a.estado !== 'INACTIVO');
    const activeIds = new Set(activeAsesores.map((a) => a.id_asesor));
    const totalVentasComp = activeAsesores.reduce((sum, a) => {
      const comp = compromisosMap[a.id_asesor]?.cortes || {};
      return sum + cutoffs.reduce((s, c) => s + (Number(comp[c.iso]) || 0), 0);
    }, 0);
    const totalCompromisoMonto = totalVentasComp * (Number(ticketPromedio) || DEFAULT_TICKET_PROMEDIO);

    const cortesConDatos = cutoffs.filter((c) => {
      const rowMap = seguimientosByCutoff[c.iso] || {};
      return Object.keys(rowMap).some((id) => activeIds.has(id));
    }).length;

    const cpMesCount = (prospectos || []).filter(
      (p) => isCarteraPropiaLead(p) && String(p.fecha_contacto || '').startsWith(selectedMes)
    ).length;
    const cpMetaMes = activeAsesores.reduce(
      (sum, a) => sum + (Number(a.meta_diaria_cp) || 5) * 24,
      0
    );

    const hotActivos = clientesCalientes.filter(
      (c) => c.etapa !== 'CAÍDO' && (selectedSupervisor === 'TODOS' || activeIds.has(c.id_asesor))
    );
    const hotMonto = hotActivos.reduce((sum, c) => sum + (Number(c.monto_estimado) || 0), 0);

    return {
      totalVentasComp,
      totalCompromisoMonto,
      cortesConDatos,
      cpMesCount,
      cpMetaMes,
      hotCount: hotActivos.length,
      hotMonto,
    };
  }, [
    filteredAsesores,
    selectedSupervisor,
    compromisosMap,
    cutoffs,
    ticketPromedio,
    seguimientosByCutoff,
    prospectos,
    selectedMes,
    clientesCalientes,
  ]);

  const navItems = [
    {
      id: 'compromisos',
      title: 'Compromisos del Mes',
      subtitle: `${executiveSummary.totalVentasComp} ventas · ${formatUSD(
        executiveSummary.totalCompromisoMonto
      )}`,
      icon: ClipboardList,
      accent: 'sky',
    },
    {
      id: 'seguimiento',
      title: 'Reuniones Mar / Vie',
      subtitle: `${executiveSummary.cortesConDatos} de ${cutoffs.length} cortes registrados`,
      icon: CalendarDays,
      accent: 'emerald',
    },
    {
      id: 'cartera',
      title: 'Cartera Propia (5/día)',
      subtitle: `${executiveSummary.cpMesCount} / ${executiveSummary.cpMetaMes} leads del mes`,
      icon: Target,
      accent: 'indigo',
    },
    {
      id: 'calientes',
      title: 'Clientes Calientes',
      subtitle: `${executiveSummary.hotCount} en cierre · ${formatUSD(executiveSummary.hotMonto)}`,
      icon: Flame,
      accent: 'orange',
    },
  ];

  const accentClasses = {
    sky: {
      active: 'border-[#009FE3] bg-sky-50/70 ring-2 ring-[#009FE3]/20 shadow-md',
      iconActive: 'bg-[#009FE3] text-white',
      iconIdle: 'bg-sky-100 text-[#003366]',
    },
    emerald: {
      active: 'border-emerald-500 bg-emerald-50/70 ring-2 ring-emerald-500/20 shadow-md',
      iconActive: 'bg-emerald-600 text-white',
      iconIdle: 'bg-emerald-100 text-emerald-700',
    },
    indigo: {
      active: 'border-[#002B5B] bg-slate-100/90 ring-2 ring-[#002B5B]/20 shadow-md',
      iconActive: 'bg-[#002B5B] text-white',
      iconIdle: 'bg-indigo-100 text-[#002B5B]',
    },
    orange: {
      active: 'border-orange-500 bg-orange-50/70 ring-2 ring-orange-500/20 shadow-md',
      iconActive: 'bg-orange-500 text-white',
      iconIdle: 'bg-orange-100 text-orange-600',
    },
  };

  return (
    <div className="space-y-4">
      {/* Cabecera Ejecutiva Compacta + Menú de Navegación */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center rounded-lg border border-slate-300 bg-slate-50 overflow-hidden shadow-xs">
              <button
                type="button"
                onClick={() => setSelectedMes((m) => shiftMes(m, -1))}
                className="px-2 py-1.5 hover:bg-slate-200 text-slate-700 transition-colors"
                title="Mes anterior"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <input
                type="month"
                value={selectedMes}
                onChange={(e) => e.target.value && setSelectedMes(e.target.value)}
                className="px-2.5 py-1 text-xs font-bold text-[#003366] bg-white border-x border-slate-200 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setSelectedMes((m) => shiftMes(m, 1))}
                className="px-2 py-1.5 hover:bg-slate-200 text-slate-700 transition-colors"
                title="Mes siguiente"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
            <div>
              <span className="text-sm font-extrabold text-[#002B5B] uppercase tracking-wide">
                {formatMesNombre(selectedMes)}
              </span>
              <span className="ml-2 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-sky-100 text-[#003366]">
                {cutoffs.length} cortes Mar/Vie
              </span>
            </div>

            {/* Jerarquía Comercial: Jefe de Ventas -> Supervisor / Equipo */}
            <div className="flex items-center gap-2 pl-2 border-l border-slate-200">
              <span className="text-[10px] font-bold uppercase px-2 py-1 rounded-md bg-[#002B5B]/10 text-[#002B5B]">
                Jefe de Ventas: {JEFE_DE_VENTAS}
              </span>
              <select
                value={selectedSupervisor}
                onChange={(e) => setSelectedSupervisor(e.target.value)}
                className="px-2.5 py-1.5 text-xs font-bold rounded-lg border border-slate-300 bg-white text-[#003366] focus:outline-none focus:border-[#009FE3]"
                title="Filtrar por Supervisor / Equipo"
              >
                <option value="TODOS">Todos los Supervisores / Equipos</option>
                {mergedSupervisores.map((s) => (
                  <option key={s.supervisor} value={s.supervisor}>
                    {s.supervisor} — {s.equipo}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setActiveSection((prev) => (prev === 'todo' ? 'compromisos' : 'todo'))
              }
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-all ${
                activeSection === 'todo'
                  ? 'bg-[#002B5B] text-white border-[#002B5B]'
                  : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
              }`}
              title="Alternar entre vista enfocada por módulo y vista completa"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              {activeSection === 'todo' ? 'Vista Enfocada' : 'Ver Todo'}
            </button>

            <button
              type="button"
              onClick={handleSetupSheets}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 transition-colors"
              title="Verifica o crea las 4 hojas en Google Sheets"
            >
              <Database className="w-3.5 h-3.5 text-[#009FE3]" />
              <span className="hidden sm:inline">Hojas Sheets</span>
            </button>

            <button
              type="button"
              onClick={() => fetchGestionData(selectedMes)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#002B5B] text-white hover:bg-[#001f44] disabled:opacity-60 transition-colors shadow-xs"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Recargar
            </button>
          </div>
        </div>

        {/* Tarjetas Interactivas de Navegación */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            const theme = accentClasses[item.accent];
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveSection(item.id)}
                className={`group flex items-center gap-3 p-3 rounded-xl border text-left transition-all duration-150 ${
                  isActive
                    ? theme.active
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/80 hover:-translate-y-0.5 hover:shadow-sm'
                }`}
              >
                <div
                  className={`p-2.5 rounded-lg shrink-0 transition-colors ${
                    isActive ? theme.iconActive : theme.iconIdle
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-extrabold text-[#002B5B] truncate">
                    {item.title}
                  </div>
                  <div className="text-[11px] font-medium text-slate-500 truncate mt-0.5">
                    {item.subtitle}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Aviso de estado de sincronización (descartable) */}
      {syncNotice && (
        <div
          className={`flex items-center justify-between gap-2 px-4 py-2 rounded-xl text-xs border ${
            syncNotice.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : syncNotice.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-amber-50 border-amber-200 text-amber-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {syncNotice.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{syncNotice.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setSyncNotice(null)}
            className="p-0.5 rounded hover:bg-black/5"
            title="Cerrar aviso"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Renderizado dinámico según ítem seleccionado */}
      {(activeSection === 'compromisos' || activeSection === 'todo') && (
        <MatrizCompromisos
          selectedMes={selectedMes}
          cutoffs={cutoffs}
          asesores={filteredAsesores}
          allAsesores={asesores}
          selectedSupervisor={selectedSupervisor}
          supervisoresCatalog={mergedSupervisores}
          onSaveSupervisoresCatalog={handleSaveSupervisoresCatalog}
          compromisosMap={compromisosMap}
          ticketPromedio={ticketPromedio}
          onChangeTicketPromedio={setTicketPromedio}
          onUpdateCompromisoCell={handleUpdateCompromisoCell}
          onUpdateResultadoAnt={handleUpdateResultadoAnt}
          onSaveCompromisos={handleSaveCompromisos}
          savingCompromisos={savingCompromisos}
          onSaveAsesores={handleSaveAsesores}
          savingAsesores={savingAsesores}
        />
      )}

      {(activeSection === 'seguimiento' || activeSection === 'todo') && (
        <SeguimientoBisemanal
          selectedMes={selectedMes}
          cutoffs={cutoffs}
          activeCutoffIso={activeCutoffIso}
          onSelectCutoff={setActiveCutoffIso}
          asesores={filteredAsesores}
          prospectos={prospectos}
          compromisosMap={compromisosMap}
          seguimientosByCutoff={seguimientosByCutoff}
          onUpdateSeguimientoField={handleUpdateSeguimientoField}
          onSaveSeguimiento={handleSaveSeguimiento}
          savingSeguimiento={savingSeguimiento}
          resolveAdvisorName={resolveAdvisorName}
        />
      )}

      {(activeSection === 'cartera' || activeSection === 'todo') && (
        <CarteraPropiaRadar
          prospectos={prospectos}
          asesores={filteredAsesores}
          selectedMes={selectedMes}
          resolveAdvisorName={resolveAdvisorName}
        />
      )}

      {(activeSection === 'calientes' || activeSection === 'todo') && (
        <ClientesCalientesPanel
          selectedMes={selectedMes}
          activeCutoffIso={activeCutoffIso}
          asesores={filteredAsesores}
          prospectos={prospectos}
          resolveAdvisorName={resolveAdvisorName}
          clientesCalientes={
            selectedSupervisor === 'TODOS'
              ? clientesCalientes
              : clientesCalientes.filter((c) =>
                  filteredAsesores.some((a) => a.id_asesor === c.id_asesor)
                )
          }
          ticketPromedio={ticketPromedio}
          totalCompromisoMonto={executiveSummary.totalCompromisoMonto}
          onAddCliente={handleAddCliente}
          onUpdateCliente={handleUpdateCliente}
          onDeleteCliente={handleDeleteCliente}
          onSaveClientes={handleSaveClientes}
          savingClientes={savingClientes}
        />
      )}
    </div>
  );
}
