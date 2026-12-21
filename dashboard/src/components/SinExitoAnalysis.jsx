import React, { useMemo, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from 'recharts';
import { Sparkles, PhoneOff, AlertCircle, CheckCircle2, Maximize2, X } from 'lucide-react';

const CATEGORY_COLORS = {
  'Desvío / Buzón / Apagado': '#f59e0b',
  'No contesta / Timbra': '#3b82f6',
  'Número equivocado / Inválido': '#ef4444',
  'Ocupado / Llamar luego': '#8b5cf6',
  'Derivado a WhatsApp / Mensaje': '#10b981',
  'Sin observación': '#94a3b8',
  'Otros motivos': '#64748b',
};

const SIN_EXITO_GESTIONES = [
  'SIN RESPUESTA',
  'NO CONTESTA',
  'BUZON',
  'BUZÓN',
  'APAGADO',
  'SIN EXITO',
  'SIN ÉXITO',
  'DESVIO',
  'DESVÍO',
  'NO CONTACTO',
  'NO CONTACTADO',
];

function classifyByRules(obsRaw) {
  const obs = String(obsRaw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

  if (!obs || obs === '-' || obs === 'na' || obs === 'n/a' || obs === 'sin observacion') {
    return 'Sin observación';
  }
  if (/(desvio|buzon|apagado|fuera de servicio|casilla|no disponible|sin senal)/.test(obs)) {
    return 'Desvío / Buzón / Apagado';
  }
  if (/(equivocado|errado|no existe|incorrecto|falso|invalido|otro numero|desconoce)/.test(obs)) {
    return 'Número equivocado / Inválido';
  }
  if (/(ocupado|mas tarde|luego|reprogram|en reunion|trabajando|manejando|devolver llamada)/.test(obs)) {
    return 'Ocupado / Llamar luego';
  }
  if (/(whatsapp|wsp|msj|mensaje|escribio|envio info|por chat)/.test(obs)) {
    return 'Derivado a WhatsApp / Mensaje';
  }
  if (/(no contesta|timbra|no responde|sin respuesta|repica|corta|cuelga)/.test(obs)) {
    return 'No contesta / Timbra';
  }
  return 'Otros motivos';
}

export default function SinExitoAnalysis({ prospectos, resolveAdvisorName }) {
  const [geminiKey, setGeminiKey] = useState(
    () => import.meta.env.VITE_GEMINI_API_KEY || localStorage.getItem('FB_GEMINI_API_KEY') || ''
  );
  const [isMaximized, setIsMaximized] = useState(false);
  const [aiCache, setAiCache] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('FB_SIN_EXITO_AI_CACHE') || '{}');
    } catch {
      return {};
    }
  });
  const [analyzing, setAnalyzing] = useState(false);
  const [aiStatus, setAiStatus] = useState('');
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [selectedObsGroup, setSelectedObsGroup] = useState(null);

  const sinExitoLeads = useMemo(() => {
    return (prospectos || []).filter((p) => {
      const g = String(p.ultima_gestion || '').trim().toUpperCase();
      return SIN_EXITO_GESTIONES.some((kw) => g.includes(kw));
    });
  }, [prospectos]);

  const classifiedData = useMemo(() => {
    const counts = {};
    const advisorMap = {};
    const ambiguousTexts = new Set();

    sinExitoLeads.forEach((p) => {
      const obs = String(p.observaciones || '').trim();
      let category = classifyByRules(obs);
      if (category === 'Otros motivos' && obs && aiCache[obs]) {
        category = aiCache[obs];
      } else if (category === 'Otros motivos' && obs) {
        ambiguousTexts.add(obs);
      }

      counts[category] = (counts[category] || 0) + 1;

      const asesor =
        (resolveAdvisorName
          ? resolveAdvisorName(p.usuario_asignado || p.usuario_creador)
          : p.usuario_asignado || p.usuario_creador) || 'SIN ASIGNAR';

      if (!advisorMap[asesor]) {
        advisorMap[asesor] = { asesor, total: 0, categories: {} };
      }
      advisorMap[asesor].total += 1;
      advisorMap[asesor].categories[category] =
        (advisorMap[asesor].categories[category] || 0) + 1;
    });

    const total = sinExitoLeads.length;
    const chartData = Object.entries(counts)
      .map(([name, value]) => ({
        name,
        value,
        pct: total > 0 ? ((value / total) * 100).toFixed(1) : '0.0',
        color: CATEGORY_COLORS[name] || '#64748b',
      }))
      .sort((a, b) => b.value - a.value);

    const advisors = Object.values(advisorMap).sort((a, b) => b.total - a.total);

    return {
      total,
      chartData,
      advisors,
      ambiguousList: Array.from(ambiguousTexts),
      withObsCount: total - (counts['Sin observación'] || 0),
    };
  }, [sinExitoLeads, aiCache, resolveAdvisorName]);

  const drilldownData = useMemo(() => {
    if (!selectedCategory) return { leads: [], groupedObs: [] };

    const matching = sinExitoLeads.filter((p) => {
      const obs = String(p.observaciones || '').trim();
      let cat = classifyByRules(obs);
      if (cat === 'Otros motivos' && obs && aiCache[obs]) {
        cat = aiCache[obs];
      }
      return cat === selectedCategory;
    });

    const obsGroups = {};
    matching.forEach((p) => {
      const raw = String(p.observaciones || '').trim() || '(Sin observación)';
      const normKey = raw
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      if (!obsGroups[normKey]) {
        obsGroups[normKey] = { key: normKey, label: raw, count: 0 };
      }
      obsGroups[normKey].count += 1;
    });

    const groupedObs = Object.values(obsGroups).sort((a, b) => b.count - a.count);

    const filteredLeads = selectedObsGroup
      ? matching.filter((p) => {
          const raw = String(p.observaciones || '').trim() || '(Sin observación)';
          const normKey = raw
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/\s+/g, ' ')
            .trim();
          return normKey === selectedObsGroup;
        })
      : matching;

    return { leads: filteredLeads, groupedObs, totalInCat: matching.length };
  }, [sinExitoLeads, selectedCategory, selectedObsGroup, aiCache]);

  const handleAnalyzeWithGemini = async () => {
    let activeKey = geminiKey.trim();
    if (!activeKey) {
      const entered = window.prompt('Ingresa tu Gemini API Key (se guardará localmente en tu navegador):');
      if (!entered || !entered.trim()) return;
      activeKey = entered.trim();
      setGeminiKey(activeKey);
      localStorage.setItem('FB_GEMINI_API_KEY', activeKey);
    }
    if (classifiedData.ambiguousList.length === 0) {
      setAiStatus('No hay observaciones ambiguas pendientes por clasificar.');
      return;
    }

    setAnalyzing(true);
    setAiStatus(`Analizando ${classifiedData.ambiguousList.length} observaciones con Gemini...`);

    try {
      const batch = classifiedData.ambiguousList.slice(0, 60);
      const categories = Object.keys(CATEGORY_COLORS).filter((c) => c !== 'Sin observación');
      const prompt = `Eres un analista comercial BI. Clasifica cada observación de llamada "Sin éxito" en UNA de estas categorías exactas: ${categories.join(', ')}.\n\nObservaciones:\n${batch.map((t, i) => `${i + 1}. "${t}"`).join('\n')}\n\nResponde SOLO en JSON válido con formato: {"0": "Categoría", "1": "Categoría", ...} usando el índice base 0.`;

      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(activeKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.1 },
          }),
        }
      );

      const data = await res.json();
      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      const jsonMatch = rawText.match(/\{[\s\S]*\}/);
      if (!jsonMatch) throw new Error('Respuesta no válida de Gemini');

      const parsed = JSON.parse(jsonMatch[0]);
      const updatedCache = { ...aiCache };
      batch.forEach((obsText, idx) => {
        const cat = parsed[String(idx)];
        if (cat && CATEGORY_COLORS[cat]) {
          updatedCache[obsText] = cat;
        }
      });

      setAiCache(updatedCache);
      localStorage.setItem('FB_SIN_EXITO_AI_CACHE', JSON.stringify(updatedCache));
      setAiStatus(`Clasificación IA completada (${batch.length} observaciones procesadas).`);
    } catch (err) {
      setAiStatus(`Error con Gemini: ${err.message}`);
    } finally {
      setAnalyzing(false);
    }
  };

  const topReason = classifiedData.chartData[0];

  return (
    <section
      className={
        isMaximized
          ? 'fixed inset-0 z-50 bg-white overflow-y-auto p-6 space-y-5'
          : 'bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-5'
      }
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-lg bg-amber-50 text-amber-600">
            <PhoneOff className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[#003366] uppercase tracking-wide">
              Análisis BI de Llamadas "Sin Éxito" (Observaciones)
            </h2>
            <p className="text-xs text-slate-500">
              Agrupación automática de motivos según Última Gestión y Observaciones (motor híbrido)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleAnalyzeWithGemini}
            disabled={analyzing}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-[#003366] text-white hover:bg-[#002244] disabled:opacity-60 transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {analyzing
              ? 'Analizando...'
              : `Analizar ambiguos con IA (${classifiedData.ambiguousList.length})`}
          </button>
          <button
            type="button"
            onClick={() => setIsMaximized(!isMaximized)}
            title={isMaximized ? 'Minimizar' : 'Agrandar para analizar'}
            className="inline-flex items-center justify-center p-1.5 rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-[#003366] transition-colors"
          >
            {isMaximized ? <X className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {aiStatus && (
        <div className="flex items-center gap-2 text-xs px-3 py-2 rounded-md bg-sky-50 text-[#003366] border border-sky-100">
          {aiStatus.startsWith('Error') ? (
            <AlertCircle className="w-4 h-4 text-red-500 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          )}
          <span>{aiStatus}</span>
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/50">
          <div className="text-[11px] font-bold uppercase text-slate-500">
            Total "Sin Éxito" Analizados
          </div>
          <div className="text-2xl font-extrabold text-[#003366] mt-1">
            {classifiedData.total}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            Según los filtros activos actuales
          </div>
        </div>

        <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/50">
          <div className="text-[11px] font-bold uppercase text-slate-500">
            Motivo Principal
          </div>
          <div className="text-base font-bold text-[#003366] mt-1 truncate" title={topReason?.name}>
            {topReason ? topReason.name : 'Sin datos'}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {topReason ? `${topReason.value} leads (${topReason.pct}%)` : '—'}
          </div>
        </div>

        <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/50">
          <div className="text-[11px] font-bold uppercase text-slate-500">
            Con Observación Detallada
          </div>
          <div className="text-2xl font-extrabold text-[#003366] mt-1">
            {classifiedData.total > 0
              ? `${((classifiedData.withObsCount / classifiedData.total) * 100).toFixed(1)}%`
              : '0%'}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {classifiedData.withObsCount} de {classifiedData.total} registros
          </div>
        </div>
      </div>

      {/* Gráfico + Tabla por Asesor */}
      {classifiedData.total === 0 ? (
        <div className="py-10 text-center text-xs text-slate-400">
          No hay registros de llamadas "Sin éxito" en el rango o filtros actuales.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={classifiedData.chartData}
                layout="vertical"
                margin={{ top: 5, right: 30, left: 10, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
                <XAxis type="number" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={175}
                  tick={{ fontSize: 11, fill: '#334155', fontWeight: 500 }}
                />
                <Tooltip
                  formatter={(value, _name, props) => [
                    `${value} leads (${props.payload.pct}%)`,
                    'Cantidad',
                  ]}
                  contentStyle={{ fontSize: '12px', borderRadius: '8px' }}
                />
                <Bar
                  dataKey="value"
                  radius={[0, 6, 6, 0]}
                  barSize={22}
                  className="cursor-pointer"
                  onClick={(data) => {
                    if (!data?.name) return;
                    setSelectedCategory((prev) => (prev === data.name ? null : data.name));
                    setSelectedObsGroup(null);
                  }}
                >
                  {classifiedData.chartData.map((entry, idx) => (
                    <Cell
                      key={idx}
                      fill={entry.color}
                      opacity={
                        selectedCategory && selectedCategory !== entry.name ? 0.35 : 1
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="lg:col-span-5 overflow-x-auto border border-slate-200 rounded-lg max-h-72 overflow-y-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 sticky top-0 border-b border-slate-200">
                <tr>
                  <th className="px-3 py-2 font-bold text-[#003366]">Asesor</th>
                  <th className="px-3 py-2 font-bold text-[#003366] text-right">Total</th>
                  <th className="px-3 py-2 font-bold text-[#003366]">Motivo Principal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {classifiedData.advisors.map((adv) => {
                  const topCat = Object.entries(adv.categories).sort((a, b) => b[1] - a[1])[0];
                  return (
                    <tr key={adv.asesor} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2 font-medium text-slate-700">{adv.asesor}</td>
                      <td className="px-3 py-2 text-right font-bold text-[#003366]">
                        {adv.total}
                      </td>
                      <td className="px-3 py-2 text-slate-600">
                        {topCat ? `${topCat[0]} (${topCat[1]})` : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Desglose interactivo al hacer clic en una barra */}
      {selectedCategory && (
        <div className="border border-sky-200 bg-sky-50/30 rounded-xl p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wide text-[#003366]">
                Desglose: {selectedCategory} ({drilldownData.totalInCat} leads)
              </h3>
              <p className="text-[11px] text-slate-500">
                Haz clic en una observación agrupada para filtrar la tabla de leads
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setSelectedCategory(null);
                setSelectedObsGroup(null);
              }}
              className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-300 bg-white text-slate-600 hover:bg-slate-50"
            >
              Cerrar desglose
            </button>
          </div>

          {/* Observaciones agrupadas por similitud */}
          <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto p-1">
            {drilldownData.groupedObs.map((g) => {
              const active = selectedObsGroup === g.key;
              return (
                <button
                  key={g.key}
                  type="button"
                  onClick={() => setSelectedObsGroup(active ? null : g.key)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs border transition-colors ${
                    active
                      ? 'bg-[#003366] text-white border-[#003366]'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-[#009FE3]'
                  }`}
                >
                  <span className="truncate max-w-xs" title={g.label}>
                    {g.label}
                  </span>
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                      active ? 'bg-white/20 text-white' : 'bg-slate-100 text-[#003366]'
                    }`}
                  >
                    {g.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Tabla de leads filtrados */}
          <div className="overflow-x-auto border border-slate-200 rounded-lg bg-white max-h-72 overflow-y-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 sticky top-0 border-b border-slate-200">
                <tr>
                  <th className="px-3 py-2 font-bold text-[#003366]">Cliente</th>
                  <th className="px-3 py-2 font-bold text-[#003366]">Fecha</th>
                  <th className="px-3 py-2 font-bold text-[#003366]">Asesor</th>
                  <th className="px-3 py-2 font-bold text-[#003366]">Última Gestión</th>
                  <th className="px-3 py-2 font-bold text-[#003366]">Observaciones</th>
                  <th className="px-3 py-2 font-bold text-[#003366]">Estatus</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {drilldownData.leads.map((lead, idx) => {
                  const asesor =
                    (resolveAdvisorName
                      ? resolveAdvisorName(lead.usuario_asignado || lead.usuario_creador)
                      : lead.usuario_asignado || lead.usuario_creador) || 'SIN ASIGNAR';
                  return (
                    <tr key={idx} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2 font-medium text-slate-800">{lead.persona || '—'}</td>
                      <td className="px-3 py-2 text-slate-600 whitespace-nowrap">
                        {lead.fecha_contacto || '—'}
                      </td>
                      <td className="px-3 py-2 text-slate-600">{asesor}</td>
                      <td className="px-3 py-2 text-slate-600">{lead.ultima_gestion || '—'}</td>
                      <td className="px-3 py-2 text-slate-700">{lead.observaciones || '—'}</td>
                      <td className="px-3 py-2 text-slate-600">{lead.proceso || '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
