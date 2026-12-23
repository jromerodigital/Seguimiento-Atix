import React, { useState, useEffect, useMemo, useRef } from 'react';
import SinExitoAnalysis from './components/SinExitoAnalysis';
import GestionComercialTab from './components/gestion-comercial/GestionComercialTab';
import {
  Play,
  RefreshCw,
  Eye,
  EyeOff,
  CheckCircle2,
  Users,
  PhoneCall,
  PhoneOff,
  Search,
  Terminal,
  Database,
  Settings,
  X,
  ChevronDown,
  TrendingUp,
  PieChart as PieChartIcon,
  BarChart3,
  Layers,
  Award,
  Clock,
  RotateCcw,
  Download,
  Maximize2,
  DollarSign,
} from 'lucide-react';
import {
  ResponsiveContainer,
  ComposedChart,
  Line,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  BarChart,
  Cell,
  Legend,
  PieChart,
  Pie,
  LabelList,
} from 'recharts';

/**
 * PALETA CORPORATIVA FONBIENES PERÚ (www.fonbienes.com.pe)
 */
const FONBIENES_PALETTE = [
  '#003366', // Azul Corporativo Fonbienes
  '#009FE3', // Celeste Fonbienes
  '#0D9488', // Teal / Esmeralda
  '#1E40AF', // Azul Real
  '#D97706', // Ámbar Ejecutivo
  '#475569', // Gris Pizarra
  '#E11D48', // Rojo Coral
  '#0284C7', // Azul Cielo
];

const PROCESO_COLORS = {
  VENTA: '#059669',
  GESTIONADO: '#0D9488',
  ASIGNADO: '#009FE3',
  PENDIENTE: '#D97706',
  LIBERADO: '#0284C7',
  ARCHIVADO: '#475569',
  CERRADO: '#059669',
  'SIN PROCESO': '#94A3B8',
};

const USER_NAME_MAP = {
  AROMEROS: 'DIEGO ROMERO',
  JROMEROA: 'JORGE ROMERO',
  KVERAS: 'KEINER VERA',
  RGALINDOSS: 'LEE GALINDO',
  KVEGAB: 'JORDY VEGA',
  JVEGAB: 'JORDY VEGA',
};

function resolveAdvisorName(raw) {
  const key = (raw || '').trim().toUpperCase();
  if (!key) return '';
  return USER_NAME_MAP[key] || key;
}

function resolveProcesoLabel(raw) {
  const key = (raw || '').trim().toUpperCase();
  if (!key) return 'SIN PROCESO';
  if (key === 'CERRADO') return 'VENTA';
  return key;
}

function formatUsd(amount) {
  const num = Number(amount) || 0;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(num);
}

const GESTION_COLORS = {
  CONTACTADO: {
    badge: 'bg-teal-50 text-teal-800 border-teal-200',
    hex: '#0D9488',
  },
  'BUZON DE VOZ': {
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
    hex: '#D97706',
  },
  'TELEFONO APAGADO': {
    badge: 'bg-orange-50 text-orange-800 border-orange-200',
    hex: '#EA580C',
  },
  'TELEFONO OCUPADO': {
    badge: 'bg-yellow-50 text-yellow-800 border-yellow-200',
    hex: '#F59E0B',
  },
  'DATO FALSO': {
    badge: 'bg-rose-50 text-rose-800 border-rose-200',
    hex: '#E11D48',
  },
  'SIN DATA': {
    badge: 'bg-red-50 text-red-800 border-red-200',
    hex: '#BE123C',
  },
  'SIN EXITO': {
    badge: 'bg-slate-100 text-slate-700 border-slate-300',
    hex: '#64748B',
  },
  'MENSAJE ENVIADO': {
    badge: 'bg-sky-50 text-sky-800 border-sky-200',
    hex: '#009FE3',
  },
  EXITOSO: {
    badge: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    hex: '#059669',
  },
  CONFIRMADO: {
    badge: 'bg-green-50 text-green-800 border-green-200',
    hex: '#10B981',
  },
  REPROGRAMADO: {
    badge: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    hex: '#4F46E5',
  },
  'PACTO DE LLAMADA': {
    badge: 'bg-violet-50 text-violet-800 border-violet-200',
    hex: '#7C3AED',
  },
  'SIN GESTIÓN': {
    badge: 'bg-slate-100 text-slate-600 border-slate-200',
    hex: '#94A3B8',
  },
};

function getGestionBadge(val) {
  const key = (val || '').trim().toUpperCase();
  if (!key) return GESTION_COLORS['SIN GESTIÓN'].badge;
  return GESTION_COLORS[key]?.badge || 'bg-blue-50 text-blue-800 border-blue-200';
}

const MESES_CORTOS_ES = [
  'Ene',
  'Feb',
  'Mar',
  'Abr',
  'May',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Oct',
  'Nov',
  'Dic',
];

function formatShortDateEs(isoDate) {
  if (!isoDate || typeof isoDate !== 'string') return isoDate || '';
  const m = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return isoDate;
  const day = parseInt(m[3], 10);
  const monthIdx = parseInt(m[2], 10) - 1;
  const mesStr = MESES_CORTOS_ES[monthIdx] || m[2];
  return `${day} ${mesStr}`;
}

function getGestionColor(val) {
  const key = (val || '').trim().toUpperCase();
  if (!key) return GESTION_COLORS['SIN GESTIÓN'].hex;
  return GESTION_COLORS[key]?.hex || '#005691';
}

const DEFAULT_CLOUD_WEBHOOK =
  'https://script.google.com/macros/s/AKfycbxpY-nSAxuQ4m53VR_pprwgiqjjHx22BKvvsoRC5199nTbGGZ8oEKPlJdHi-FO-KMeMkw/exec';
const DEFAULT_CLOUD_SHEET = 'Data';

function cleanClientText(val) {
  if (!val) return '';
  return String(val).replace(/[\r\n\t]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
}

function parseClientDateToIso(val) {
  if (!val) return '';
  const str = String(val).trim();
  if (!str) return '';
  const isoMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  const latamMatch = str.match(/^(\d{2})[\/\-](\d{2})[\/\-](\d{4})/);
  if (latamMatch) return `${latamMatch[3]}-${latamMatch[2]}-${latamMatch[1]}`;
  const parsed = new Date(str);
  if (!isNaN(parsed.getTime()) && str.length > 8) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return str;
}

function parseClientCertificado(val) {
  if (val === null || val === undefined || val === '') return 0;
  if (typeof val === 'number') return isNaN(val) ? 0 : val;
  const rawStr = String(val).trim();
  if (
    rawStr.includes('GMT') ||
    rawStr.includes('Time') ||
    /^\d{4}-\d{2}-\d{2}/.test(rawStr) ||
    /^\d{2}\/\d{2}\/\d{4}/.test(rawStr)
  ) {
    return 0;
  }
  const num = parseFloat(rawStr.replace(/[^0-9.-]+/g, ''));
  return isNaN(num) ? 0 : num;
}

function formatClientFechaGestion(val) {
  if (!val) return '';
  const str = String(val).trim();
  if (!str) return '';
  // Formato DD/MM/YYYY HH:mm o YYYY-MM-DD HH:mm ya legible
  if (/^\d{2}\/\d{2}\/\d{4}(\s+\d{2}:\d{2})?/.test(str)) {
    return str.slice(0, 16);
  }
  if (/^\d{4}-\d{2}-\d{2}(\s+\d{2}:\d{2})?/.test(str)) {
    const m = str.match(/^(\d{4})-(\d{2})-(\d{2})(?:\s+(\d{2}:\d{2}))?/);
    if (m) return `${m[3]}/${m[2]}/${m[1]}${m[4] ? ' ' + m[4] : ''}`;
  }
  // Si Google Sheets lo convirtió a Date string (ej. Mon Dec 21 2026 17:21:00 GMT...)
  const parsed = new Date(str);
  if (!isNaN(parsed.getTime()) && str.length > 10) {
    const dd = String(parsed.getDate()).padStart(2, '0');
    const mm = String(parsed.getMonth() + 1).padStart(2, '0');
    const yyyy = parsed.getFullYear();
    const hh = String(parsed.getHours()).padStart(2, '0');
    const min = String(parsed.getMinutes()).padStart(2, '0');
    return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
  }
  return str;
}

function normalizeClientProspectos(rawList) {
  if (!Array.isArray(rawList)) return [];
  return rawList
    .map((item, idx) => {
      const looksShifted =
        item.hash_id &&
        !String(item.hash_id).startsWith('ATIX-') &&
        !String(item.hash_id).startsWith('ROW-') &&
        (String(item.persona).includes('GMT') ||
          /^\d{4}-\d{2}-\d{2}/.test(String(item.persona)) ||
          /^\d{2}\/\d{2}\/\d{4}/.test(String(item.persona)));

      let normalized;
      if (looksShifted) {
        const hasCertificadosCol =
          item.certificados === undefined &&
          (String(item.modalidad || '').toUpperCase().includes('MKT') ||
            String(item.modalidad || '').toUpperCase().includes('EVENTO') ||
            String(item.medio_contacto || '').toUpperCase().includes('FACEBOOK') ||
            String(item.medio_contacto || '').toUpperCase().includes('ACTIVACION') ||
            String(item.medio_contacto || '').toUpperCase().includes('CARTERA') ||
            String(item.medio_contacto || '').toUpperCase().includes('PAGINA') ||
            /^\d+(\.\d+)?$/.test(String(item.fecha_contacto || '').trim()) ||
            ['GESTIONADO', 'ASIGNADO', 'PENDIENTE', 'CERRADO', 'VENTA', 'LIBERADO', 'ARCHIVADO'].includes(
              String(item.proceso || '').trim().toUpperCase()
            ));

        if (hasCertificadosCol) {
          const rawAsig = cleanClientText(item.usuario_asignado);
          const rawCreador = cleanClientText(item.usuario_creador);
          normalized = {
            persona: cleanClientText(item.hash_id),
            fecha_contacto: parseClientDateToIso(item.persona),
            certificados: parseClientCertificado(item.fecha_contacto),
            usuario_asignado: resolveAdvisorName(rawAsig || rawCreador),
            modalidad: cleanClientText(item.modalidad),
            medio_contacto: cleanClientText(item.medio_contacto),
            ultima_gestion: cleanClientText(item.ultima_gestion),
            fecha_prog_gestion: parseClientDateToIso(item.fecha_prog_gestion),
            observaciones: cleanClientText(item.observaciones),
            proceso: resolveProcesoLabel(item.proceso),
            usuario_creador: resolveAdvisorName(rawCreador),
            fecha_gestion: formatClientFechaGestion(item.fecha_gestion),
          };
        } else {
          const rawAsig = cleanClientText(item.fecha_contacto);
          const rawCreador = cleanClientText(item.proceso);
          normalized = {
            persona: cleanClientText(item.hash_id),
            fecha_contacto: parseClientDateToIso(item.persona),
            certificados: 0,
            usuario_asignado: resolveAdvisorName(rawAsig || rawCreador),
            modalidad: cleanClientText(item.usuario_asignado),
            medio_contacto: cleanClientText(item.modalidad),
            ultima_gestion: cleanClientText(item.medio_contacto),
            fecha_prog_gestion: parseClientDateToIso(item.ultima_gestion),
            observaciones: cleanClientText(item.fecha_prog_gestion),
            proceso: resolveProcesoLabel(item.observaciones),
            usuario_creador: resolveAdvisorName(rawCreador),
            fecha_gestion: formatClientFechaGestion(item.fecha_gestion),
          };
        }
      } else {
        const rawAsig = cleanClientText(item.usuario_asignado);
        const rawCreador = cleanClientText(item.usuario_creador);
        normalized = {
          persona: cleanClientText(item.persona),
          fecha_contacto: parseClientDateToIso(item.fecha_contacto),
          certificados: parseClientCertificado(item.certificados ?? item.certificado ?? 0),
          usuario_asignado: resolveAdvisorName(rawAsig || rawCreador),
          modalidad: cleanClientText(item.modalidad),
          medio_contacto: cleanClientText(item.medio_contacto),
          ultima_gestion: cleanClientText(item.ultima_gestion),
          fecha_prog_gestion: parseClientDateToIso(item.fecha_prog_gestion),
          observaciones: cleanClientText(item.observaciones),
          proceso: resolveProcesoLabel(item.proceso),
          usuario_creador: resolveAdvisorName(rawCreador),
          fecha_gestion: formatClientFechaGestion(item.fecha_gestion),
        };
      }

      normalized.hash_id = `CLOUD-${idx}-${normalized.persona}`;
      return normalized;
    })
    .filter((p) => p.persona || p.fecha_contacto);
}

export default function App() {
  // Datos principales de la hoja Data
  const [prospectos, setProspectos] = useState([]);
  const [dataSource, setDataSource] = useState('GOOGLE_SHEETS');
  const [sheetName, setSheetName] = useState('Data');
  const [lastUpdated, setLastUpdated] = useState(null);
  const [loadingData, setLoadingData] = useState(false);

  // Estado del Trigger RPA
  const [rpaRunning, setRpaRunning] = useState(false);
  const [headedMode, setHeadedMode] = useState(true);
  const [periodoExtraccion, setPeriodoExtraccion] = useState('DESDE_NOVIEMBRE');
  const [rpaLogs, setRpaLogs] = useState([]);
  const [rpaResult, setRpaResult] = useState(null);
  const [showRpaDrawer, setShowRpaDrawer] = useState(false);

  // Configuración Webhook Google Sheets
  const [showWebhookModal, setShowWebhookModal] = useState(false);
  const [webhookUrl, setWebhookUrl] = useState('');
  const [webhookConfigured, setWebhookConfigured] = useState(false);
  const [savingWebhook, setSavingWebhook] = useState(false);

  // Pestaña principal activa ('marketing' | 'gestion')
  const [activeMainTab, setActiveMainTab] = useState('marketing');

  // Filtros interactivos estilo Power BI
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [selectedAsesores, setSelectedAsesores] = useState([]);
  const [asesorDropdownOpen, setAsesorDropdownOpen] = useState(false);
  const [selectedMedios, setSelectedMedios] = useState([]);
  const [medioDropdownOpen, setMedioDropdownOpen] = useState(false);
  const [selectedProceso, setSelectedProceso] = useState('TODOS');
  const [selectedModalidades, setSelectedModalidades] = useState([]);
  const [modalidadDropdownOpen, setModalidadDropdownOpen] = useState(false);
  const [selectedGestion, setSelectedGestion] = useState('TODOS');
  const [searchQuery, setSearchQuery] = useState('');

  // Switch de líneas de tendencia
  const [mostrarCurvas, setMostrarCurvas] = useState(false);

  // Base de cálculo para el gráfico de torta de Última Gestión (false = 100% Total Leads, true = Solo Abordados)
  const [soloAbordadosGestion, setSoloAbordadosGestion] = useState(false);
  const [maximizedTable, setMaximizedTable] = useState(false);

  // Modal para maximizar gráficos
  const [maximizedChart, setMaximizedChart] = useState(null);

  const logsEndRef = useRef(null);
  const filtersContainerRef = useRef(null);

  useEffect(() => {
    if (!asesorDropdownOpen && !medioDropdownOpen && !modalidadDropdownOpen) return;

    const handleClickOutside = (e) => {
      if (filtersContainerRef.current && !filtersContainerRef.current.contains(e.target)) {
        setAsesorDropdownOpen(false);
        setMedioDropdownOpen(false);
        setModalidadDropdownOpen(false);
      }
    };

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setAsesorDropdownOpen(false);
        setMedioDropdownOpen(false);
        setModalidadDropdownOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [asesorDropdownOpen, medioDropdownOpen, modalidadDropdownOpen]);

  const isLocalHost =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1');

  const fetchProspectos = async () => {
    setLoadingData(true);
    try {
      // 1. Intentar API local únicamente cuando se ejecuta en localhost
      if (isLocalHost) {
        const res = await fetch('./api/prospectos').catch(() => null);
        if (res && res.ok) {
          const contentType = res.headers.get('content-type') || '';
          if (contentType.includes('application/json')) {
            const data = await res.json();
            if (data.ok && Array.isArray(data.prospectos)) {
              setProspectos(data.prospectos);
              setDataSource(data.source || 'GOOGLE_SHEETS');
              if (data.sheetName) setSheetName(data.sheetName);
              setLastUpdated(data.extracted_at);
              return;
            }
          }
        }
      }

      // 2. Conexión directa a Google Sheets Web App (instantánea en GitHub Pages / versión web pública)
      const targetWebhook =
        localStorage.getItem('ATIX_WEBHOOK_URL') || webhookUrl || DEFAULT_CLOUD_WEBHOOK;
      const targetSheet =
        localStorage.getItem('ATIX_SHEET_NAME') || sheetName || DEFAULT_CLOUD_SHEET;
      const sep = targetWebhook.includes('?') ? '&' : '?';
      const cloudRes = await fetch(
        `${targetWebhook}${sep}hoja=${encodeURIComponent(targetSheet)}&_t=${Date.now()}`,
        { cache: 'no-store' }
      );
      const cloudData = await cloudRes.json();
      if (cloudData && Array.isArray(cloudData.prospectos)) {
        const cleanRows = normalizeClientProspectos(cloudData.prospectos);
        setProspectos(cleanRows);
        setDataSource('GOOGLE_SHEETS');
        setSheetName(targetSheet);
        setLastUpdated(cloudData.updated_at || new Date().toISOString());
        setWebhookConfigured(true);
        if (!webhookUrl) setWebhookUrl(targetWebhook);
      }
    } catch (err) {
      console.error('Error cargando prospectos:', err);
    } finally {
      setLoadingData(false);
    }
  };

  const fetchRpaStatus = async () => {
    if (!isLocalHost) return null;
    try {
      const res = await fetch('/api/rpa-status');
      const status = await res.json();
      setRpaRunning(Boolean(status.isRunning));
      setRpaLogs(status.liveLogs || []);
      if (status.lastResult) setRpaResult(status.lastResult);
      setWebhookConfigured(Boolean(status.webhookConfigured));
      if (status.webhookUrl && !webhookUrl) setWebhookUrl(status.webhookUrl);
      if (status.sheetName) setSheetName(status.sheetName);
      return status;
    } catch {
      return null;
    }
  };

  useEffect(() => {
    fetchProspectos();
    fetchRpaStatus();
  }, []);

  useEffect(() => {
    if (!rpaRunning) return;
    const interval = setInterval(async () => {
      const status = await fetchRpaStatus();
      if (status && !status.isRunning) {
        setRpaRunning(false);
        fetchProspectos();
      }
    }, 1200);
    return () => clearInterval(interval);
  }, [rpaRunning]);

  useEffect(() => {
    if (logsEndRef.current) {
      logsEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [rpaLogs]);

  const handleTriggerRpa = async () => {
    if (rpaRunning) return;
    setShowRpaDrawer(true);
    setRpaRunning(true);
    setRpaResult(null);
    setRpaLogs(['Iniciando extracción RPA en Átix...']);

    try {
      const res = await fetch('/api/trigger-rpa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          headed: headedMode,
          periodo: periodoExtraccion || 'DESDE_NOVIEMBRE',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setRpaRunning(false);
        alert(data.message || 'No se pudo iniciar el Bot RPA');
      }
    } catch {
      setRpaRunning(false);
      alert('Error conectando con el servidor RPA local (puerto 4000).');
    }
  };

  const handleSaveWebhook = async (e) => {
    e.preventDefault();
    setSavingWebhook(true);
    try {
      localStorage.setItem('ATIX_WEBHOOK_URL', webhookUrl.trim());
      localStorage.setItem('ATIX_SHEET_NAME', (sheetName || 'Data').trim());

      const res = await fetch('./api/config-webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ webhookUrl, sheetName }),
      }).catch(() => null);

      if (res && res.ok) {
        const data = await res.json();
        if (!data.ok) {
          alert(data.error || 'URL inválida');
          return;
        }
      }

      setWebhookConfigured(true);
      setShowWebhookModal(false);
      fetchProspectos();
    } catch {
      alert('Error guardando configuración');
    } finally {
      setSavingWebhook(false);
    }
  };

  const handleExportCsv = () => {
    if (filteredProspectos.length === 0) return;
    const headers = [
      'PERSONA',
      'FEC. CONTACTO',
      'CERTIFICADOS (USD)',
      'ASESOR',
      'MODALIDAD',
      'MEDIO CONTACTO',
      'ULTIMA GESTION',
      'FECHA PROG. GESTION',
      'OBSERVACIONES',
      'ESTATUS',
      'REGISTRADO POR',
    ];
    const rows = filteredProspectos.map((r) => [
      r.persona,
      r.fecha_contacto,
      r.certificados || '',
      resolveAdvisorName(r.usuario_asignado || r.usuario_creador) || '',
      r.modalidad,
      r.medio_contacto,
      r.ultima_gestion,
      r.fecha_prog_gestion,
      r.observaciones,
      resolveProcesoLabel(r.proceso),
      resolveAdvisorName(r.usuario_creador),
    ]);
    const csvContent =
      '\uFEFF' +
      [headers, ...rows]
        .map((e) =>
          e.map((cell) => `"${String(cell || '').replace(/"/g, '""')}"`).join(',')
        )
        .join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Reporte_Comercial_Fonbienes_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Opciones dinámicas de filtros
  const filterOptions = useMemo(() => {
    const asesoresSet = new Set();
    const mediosSet = new Set();
    const procesosSet = new Set();
    const modalidadesSet = new Set();
    const gestionesSet = new Set();

    prospectos.forEach((p) => {
      const finalAsesor =
        resolveAdvisorName(p.usuario_asignado || p.usuario_creador) || 'SIN ASIGNAR';
      asesoresSet.add(finalAsesor);

      const m = p.medio_contacto ? p.medio_contacto.trim().toUpperCase() : 'NO ESPECIFICADO';
      mediosSet.add(m);

      procesosSet.add(resolveProcesoLabel(p.proceso));
      if (p.modalidad) modalidadesSet.add(p.modalidad.trim());
      gestionesSet.add(p.ultima_gestion ? p.ultima_gestion.trim().toUpperCase() : 'SIN GESTIÓN');
    });

    return {
      asesores: Array.from(asesoresSet).sort(),
      medios: Array.from(mediosSet).sort(),
      procesos: Array.from(procesosSet).sort(),
      modalidades: Array.from(modalidadesSet).sort(),
      gestiones: Array.from(gestionesSet).sort(),
    };
  }, [prospectos]);

  // Motor de Filtrado Cruzado
  const filteredProspectos = useMemo(() => {
    return prospectos.filter((item) => {
      if (dateFrom && item.fecha_contacto && item.fecha_contacto < dateFrom) return false;
      if (dateTo && item.fecha_contacto && item.fecha_contacto > dateTo) return false;

      const itemAsesor =
        resolveAdvisorName(item.usuario_asignado || item.usuario_creador) || 'SIN ASIGNAR';
      if (selectedAsesores.length > 0 && !selectedAsesores.includes(itemAsesor)) {
        return false;
      }

      const itemMedio = item.medio_contacto ? item.medio_contacto.trim().toUpperCase() : 'NO ESPECIFICADO';
      if (selectedMedios.length > 0 && !selectedMedios.includes(itemMedio)) {
        return false;
      }

      const itemProceso = resolveProcesoLabel(item.proceso);
      if (selectedProceso !== 'TODOS' && itemProceso !== selectedProceso) {
        return false;
      }

      const itemModalidad = (item.modalidad || 'SIN MODALIDAD').trim();
      if (
        selectedModalidades.length > 0 &&
        !selectedModalidades.includes(itemModalidad)
      ) {
        return false;
      }

      const itemGestion = item.ultima_gestion ? item.ultima_gestion.trim().toUpperCase() : 'SIN GESTIÓN';
      if (selectedGestion !== 'TODOS' && itemGestion !== selectedGestion) {
        return false;
      }

      if (searchQuery.trim() !== '') {
        const q = searchQuery.toLowerCase();
        const matchPersona = (item.persona || '').toLowerCase().includes(q);
        const matchObs = (item.observaciones || '').toLowerCase().includes(q);
        const matchAsesor = itemAsesor.toLowerCase().includes(q);
        if (!matchPersona && !matchObs && !matchAsesor) return false;
      }
      return true;
    });
  }, [
    prospectos,
    dateFrom,
    dateTo,
    selectedAsesores,
    selectedMedios,
    selectedProceso,
    selectedModalidades,
    selectedGestion,
    searchQuery,
  ]);

  // Opciones dinámicas con conteo y ocultamiento de ítems en 0 según filtros activos
  const facetedFilterOptions = useMemo(() => {
    const matchesBaseFilters = (item, ignoreField) => {
      if (dateFrom && item.fecha_contacto && item.fecha_contacto < dateFrom) return false;
      if (dateTo && item.fecha_contacto && item.fecha_contacto > dateTo) return false;

      const itemAsesor =
        resolveAdvisorName(item.usuario_asignado || item.usuario_creador) || 'SIN ASIGNAR';
      if (ignoreField !== 'asesor' && selectedAsesores.length > 0 && !selectedAsesores.includes(itemAsesor)) {
        return false;
      }

      const itemMedio = item.medio_contacto ? item.medio_contacto.trim().toUpperCase() : 'NO ESPECIFICADO';
      if (ignoreField !== 'medio' && selectedMedios.length > 0 && !selectedMedios.includes(itemMedio)) {
        return false;
      }

      const itemProceso = resolveProcesoLabel(item.proceso);
      if (selectedProceso !== 'TODOS' && itemProceso !== selectedProceso) {
        return false;
      }

      const itemModalidad = (item.modalidad || 'SIN MODALIDAD').trim();
      if (
        ignoreField !== 'modalidad' &&
        selectedModalidades.length > 0 &&
        !selectedModalidades.includes(itemModalidad)
      ) {
        return false;
      }

      const itemGestion = item.ultima_gestion ? item.ultima_gestion.trim().toUpperCase() : 'SIN GESTIÓN';
      if (selectedGestion !== 'TODOS' && itemGestion !== selectedGestion) {
        return false;
      }

      if (searchQuery.trim() !== '') {
        const q = searchQuery.toLowerCase();
        const matchPersona = (item.persona || '').toLowerCase().includes(q);
        const matchObs = (item.observaciones || '').toLowerCase().includes(q);
        const matchAsesor = itemAsesor.toLowerCase().includes(q);
        if (!matchPersona && !matchObs && !matchAsesor) return false;
      }

      return true;
    };

    const asesorCounts = {};
    const modalidadCounts = {};
    const medioCounts = {};

    prospectos.forEach((item) => {
      if (matchesBaseFilters(item, 'asesor')) {
        const a = resolveAdvisorName(item.usuario_asignado || item.usuario_creador) || 'SIN ASIGNAR';
        asesorCounts[a] = (asesorCounts[a] || 0) + 1;
      }
      if (matchesBaseFilters(item, 'modalidad')) {
        const mod = (item.modalidad || 'SIN MODALIDAD').trim();
        modalidadCounts[mod] = (modalidadCounts[mod] || 0) + 1;
      }
      if (matchesBaseFilters(item, 'medio')) {
        const med = item.medio_contacto ? item.medio_contacto.trim().toUpperCase() : 'NO ESPECIFICADO';
        medioCounts[med] = (medioCounts[med] || 0) + 1;
      }
    });

    const buildList = (countsMap, selectedList) => {
      const keys = new Set([...Object.keys(countsMap), ...selectedList]);
      return Array.from(keys)
        .map((name) => ({ name, count: countsMap[name] || 0 }))
        .filter((opt) => opt.count > 0 || selectedList.includes(opt.name))
        .sort((a, b) => a.name.localeCompare(b.name));
    };

    return {
      asesores: buildList(asesorCounts, selectedAsesores),
      modalidades: buildList(modalidadCounts, selectedModalidades),
      medios: buildList(medioCounts, selectedMedios),
    };
  }, [
    prospectos,
    dateFrom,
    dateTo,
    selectedAsesores,
    selectedMedios,
    selectedProceso,
    selectedModalidades,
    selectedGestion,
    searchQuery,
  ]);

  const hasActiveFilters =
    Boolean(dateFrom) ||
    Boolean(dateTo) ||
    selectedAsesores.length > 0 ||
    selectedMedios.length > 0 ||
    selectedProceso !== 'TODOS' ||
    selectedModalidades.length > 0 ||
    selectedGestion !== 'TODOS' ||
    searchQuery.trim() !== '';

  const resetFilters = () => {
    setDateFrom('');
    setDateTo('');
    setSelectedAsesores([]);
    setSelectedMedios([]);
    setSelectedProceso('TODOS');
    setSelectedModalidades([]);
    setSelectedGestion('TODOS');
    setSearchQuery('');
  };

  // Métricas Clave de Negocio (incluye Ventas = CERRADO y suma de CERTIFICADOS en USD)
  const biMetrics = useMemo(() => {
    const total = filteredProspectos.length;
    if (total === 0) {
      return {
        total: 0,
        ventasCount: 0,
        ventasMontoUsd: 0,
        tasaCierre: '0.0',
        gestionadosProceso: 0,
        asignadosPendientes: 0,
        tasaCoberturaGestion: '0.0',
        contactadosEfectivos: 0,
        tasaContactabilidadTotal: '0.0',
        tasaContactabilidadSobreGestionados: '0.0',
        sinRespuesta: 0,
        tasaSinRespuesta: '0.0',
        datosFalsos: 0,
        tasaDatosFalsos: '0.0',
        promedioDiario: '0.0',
      };
    }

    let ventasCount = 0;
    let ventasMontoUsd = 0;
    let gestionadosProceso = 0;
    let asignadosPendientes = 0;
    let contactadosEfectivos = 0;
    let sinRespuesta = 0;
    let datosFalsos = 0;
    const uniqueDays = new Set();

    filteredProspectos.forEach((p) => {
      if (p.fecha_contacto) uniqueDays.add(p.fecha_contacto);

      const proc = resolveProcesoLabel(p.proceso);
      const gest = (p.ultima_gestion || '').trim().toUpperCase();
      const certMonto = Number(p.certificados) || 0;

      if (proc === 'VENTA') {
        ventasCount++;
        ventasMontoUsd += certMonto;
      }

      if (proc === 'GESTIONADO' || proc === 'VENTA' || gest !== '') {
        gestionadosProceso++;
      } else {
        asignadosPendientes++;
      }

      if (gest === 'CONTACTADO' || gest === 'EXITOSO' || proc === 'VENTA') {
        contactadosEfectivos++;
      }
      if (gest === 'BUZON DE VOZ' || gest === 'TELEFONO APAGADO' || gest === 'SIN EXITO' || gest === 'TELEFONO OCUPADO') {
        sinRespuesta++;
      }
      if (gest === 'DATO FALSO') datosFalsos++;
    });

    const daysCount = Math.max(uniqueDays.size, 1);

    return {
      total,
      ventasCount,
      ventasMontoUsd,
      tasaCierre: ((ventasCount / total) * 100).toFixed(1),
      gestionadosProceso,
      asignadosPendientes,
      tasaCoberturaGestion: ((gestionadosProceso / total) * 100).toFixed(1),
      contactadosEfectivos,
      tasaContactabilidadTotal: ((contactadosEfectivos / total) * 100).toFixed(1),
      tasaContactabilidadSobreGestionados:
        gestionadosProceso > 0
          ? ((contactadosEfectivos / gestionadosProceso) * 100).toFixed(1)
          : '0.0',
      sinRespuesta,
      tasaSinRespuesta: ((sinRespuesta / total) * 100).toFixed(1),
      datosFalsos,
      tasaDatosFalsos: ((datosFalsos / total) * 100).toFixed(1),
      promedioDiario: (total / daysCount).toFixed(1),
    };
  }, [filteredProspectos]);

  // 1. Línea de Tiempo de Leads (con secuencia continua de todos los días calendario, incluyendo días con 0 leads)
  const timelineChartData = useMemo(() => {
    const map = {};
    const validIsoDates = [];

    filteredProspectos.forEach((p) => {
      const fecha = (p.fecha_contacto || '').trim();
      if (!fecha) return;

      if (/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
        validIsoDates.push(fecha);
      }

      if (!map[fecha]) {
        map[fecha] = {
          fecha,
          fechaCorta: formatShortDateEs(fecha),
          recibidos: 0,
          gestionados: 0,
          contactados: 0,
          pendientes: 0,
        };
      }
      map[fecha].recibidos += 1;

      const proc = resolveProcesoLabel(p.proceso);
      const gest = (p.ultima_gestion || '').trim().toUpperCase();

      if (proc === 'GESTIONADO' || proc === 'VENTA' || gest !== '') {
        map[fecha].gestionados += 1;
      } else {
        map[fecha].pendientes += 1;
      }

      if (gest === 'CONTACTADO' || gest === 'EXITOSO' || proc === 'VENTA') {
        map[fecha].contactados += 1;
      }
    });

    if (validIsoDates.length === 0 && !dateFrom && !dateTo) {
      return Object.values(map).sort((a, b) => a.fecha.localeCompare(b.fecha));
    }

    validIsoDates.sort();
    const minDateStr = dateFrom || validIsoDates[0];
    const maxDateStr = dateTo || validIsoDates[validIsoDates.length - 1] || minDateStr;

    if (
      minDateStr &&
      maxDateStr &&
      /^\d{4}-\d{2}-\d{2}$/.test(minDateStr) &&
      /^\d{4}-\d{2}-\d{2}$/.test(maxDateStr) &&
      minDateStr <= maxDateStr
    ) {
      const [sy, sm, sd] = minDateStr.split('-').map(Number);
      const [ey, em, ed] = maxDateStr.split('-').map(Number);
      const cursor = new Date(Date.UTC(sy, sm - 1, sd));
      const end = new Date(Date.UTC(ey, em - 1, ed));

      const continuousSeries = [];
      let safetyCounter = 0;
      while (cursor <= end && safetyCounter < 366) {
        const y = cursor.getUTCFullYear();
        const m = String(cursor.getUTCMonth() + 1).padStart(2, '0');
        const d = String(cursor.getUTCDate()).padStart(2, '0');
        const isoKey = `${y}-${m}-${d}`;

        continuousSeries.push(
          map[isoKey] || {
            fecha: isoKey,
            fechaCorta: formatShortDateEs(isoKey),
            recibidos: 0,
            gestionados: 0,
            contactados: 0,
            pendientes: 0,
          }
        );

        cursor.setUTCDate(cursor.getUTCDate() + 1);
        safetyCounter++;
      }
      return continuousSeries;
    }

    return Object.values(map).sort((a, b) => a.fecha.localeCompare(b.fecha));
  }, [filteredProspectos, dateFrom, dateTo]);

  // 2. Participación por Asesor
  const participacionAsesorData = useMemo(() => {
    const map = {};
    const total = filteredProspectos.length || 1;

    filteredProspectos.forEach((p) => {
      const asesor =
        resolveAdvisorName(p.usuario_asignado || p.usuario_creador) || 'SIN ASIGNAR';
      if (!map[asesor]) {
        map[asesor] = {
          asesor,
          total: 0,
          gestionados: 0,
          pendientes: 0,
          contactados: 0,
          ventas: 0,
          montoUsd: 0,
        };
      }
      map[asesor].total += 1;
      const proc = resolveProcesoLabel(p.proceso);
      const gest = (p.ultima_gestion || '').trim().toUpperCase();

      if (proc === 'VENTA') {
        map[asesor].ventas += 1;
        map[asesor].montoUsd += Number(p.certificados) || 0;
      }

      if (proc === 'GESTIONADO' || proc === 'VENTA' || gest !== '') {
        map[asesor].gestionados += 1;
      } else {
        map[asesor].pendientes += 1;
      }

      if (gest === 'CONTACTADO' || gest === 'EXITOSO' || proc === 'VENTA') {
        map[asesor].contactados += 1;
      }
    });

    return Object.values(map)
      .map((item) => ({
        ...item,
        participacionPct: Number(((item.total / total) * 100).toFixed(1)),
        avanceGestionPct:
          item.total > 0
            ? Number(((item.gestionados / item.total) * 100).toFixed(1))
            : 0,
        efectividadPct:
          item.gestionados > 0
            ? Number(((item.contactados / item.gestionados) * 100).toFixed(1))
            : 0,
      }))
      .sort((a, b) => b.total - a.total);
  }, [filteredProspectos]);

  // 3. Origen de Leads
  const origenPieData = useMemo(() => {
    const counts = {};
    const total = filteredProspectos.length || 1;

    filteredProspectos.forEach((p) => {
      const origen = (p.medio_contacto || 'NO ESPECIFICADO').trim().toUpperCase();
      counts[origen] = (counts[origen] || 0) + 1;
    });

    return Object.entries(counts)
      .map(([name, value], index) => ({
        name,
        value,
        porcentaje: Number(((value / total) * 100).toFixed(1)),
        color: FONBIENES_PALETTE[index % FONBIENES_PALETTE.length],
      }))
      .sort((a, b) => b.value - a.value);
  }, [filteredProspectos]);

  // 4. Estatus de Proceso
  const procesoStatusData = useMemo(() => {
    const counts = {};
    const total = filteredProspectos.length || 1;

    filteredProspectos.forEach((p) => {
      const proc = resolveProcesoLabel(p.proceso);
      counts[proc] = (counts[proc] || 0) + 1;
    });

    return Object.entries(counts)
      .map(([proceso, cantidad]) => ({
        proceso,
        cantidad,
        porcentaje: Number(((cantidad / total) * 100).toFixed(1)),
        color: PROCESO_COLORS[proceso] || '#005691',
      }))
      .sort((a, b) => b.cantidad - a.cantidad);
  }, [filteredProspectos]);

  // 5. Participación de Última Gestión (Torta 100% + Resumen Cuantitativo para Área de Leads)
  const resultadoGestionAnalysis = useMemo(() => {
    const counts = {};
    const sourceRows = soloAbordadosGestion
      ? filteredProspectos.filter((p) => Boolean((p.ultima_gestion || '').trim()))
      : filteredProspectos;

    const baseTotal = sourceRows.length || 1;

    let grupoEfectivos = 0;
    let grupoNoContestan = 0;
    let grupoInvalidos = 0;
    let grupoSinGestion = 0;

    sourceRows.forEach((p) => {
      const gest = (p.ultima_gestion || '').trim().toUpperCase() || 'SIN GESTIÓN';
      counts[gest] = (counts[gest] || 0) + 1;

      if (
        ['CONTACTADO', 'EXITOSO', 'CONFIRMADO', 'REPROGRAMADO', 'PACTO DE LLAMADA'].includes(
          gest
        )
      ) {
        grupoEfectivos++;
      } else if (['DATO FALSO', 'SIN DATA'].includes(gest)) {
        grupoInvalidos++;
      } else if (gest === 'SIN GESTIÓN') {
        grupoSinGestion++;
      } else {
        grupoNoContestan++;
      }
    });

    const items = Object.entries(counts)
      .map(([estado, cantidad], idx) => ({
        estado,
        cantidad,
        porcentaje: Number(((cantidad / baseTotal) * 100).toFixed(1)),
        color:
          GESTION_COLORS[estado]?.hex ||
          FONBIENES_PALETTE[idx % FONBIENES_PALETTE.length],
      }))
      .sort((a, b) => b.cantidad - a.cantidad);

    return {
      totalBase: sourceRows.length,
      items,
      macro: {
        efectivos: {
          cant: grupoEfectivos,
          pct: sourceRows.length ? ((grupoEfectivos / baseTotal) * 100).toFixed(1) : '0.0',
        },
        noContestan: {
          cant: grupoNoContestan,
          pct: sourceRows.length ? ((grupoNoContestan / baseTotal) * 100).toFixed(1) : '0.0',
        },
        invalidos: {
          cant: grupoInvalidos,
          pct: sourceRows.length ? ((grupoInvalidos / baseTotal) * 100).toFixed(1) : '0.0',
        },
        sinGestion: {
          cant: grupoSinGestion,
          pct: sourceRows.length ? ((grupoSinGestion / baseTotal) * 100).toFixed(1) : '0.0',
        },
      },
    };
  }, [filteredProspectos, soloAbordadosGestion]);

  const resultadoGestionData = resultadoGestionAnalysis.items;

  // 6. Modalidades y Campañas (MODALIDAD(E))
  const modalidadData = useMemo(() => {
    const counts = {};
    const total = filteredProspectos.length || 1;

    filteredProspectos.forEach((p) => {
      const mod = (p.modalidad || 'SIN MODALIDAD').trim();
      if (!counts[mod]) {
        counts[mod] = {
          modalidad: mod,
          shortName: mod.length > 34 ? mod.slice(0, 32) + '…' : mod,
          total: 0,
          gestionados: 0,
          pendientes: 0,
          contactados: 0,
          ventas: 0,
          montoUsd: 0,
        };
      }
      counts[mod].total += 1;
      const proc = resolveProcesoLabel(p.proceso);
      const g = (p.ultima_gestion || '').trim().toUpperCase();

      if (proc === 'VENTA') {
        counts[mod].ventas += 1;
        counts[mod].montoUsd += Number(p.certificados) || 0;
      }

      if (proc === 'GESTIONADO' || proc === 'VENTA' || g !== '') {
        counts[mod].gestionados += 1;
      } else {
        counts[mod].pendientes += 1;
      }

      if (
        g === 'CONTACTADO' ||
        g === 'EXITOSO' ||
        g === 'CONFIRMADO' ||
        proc === 'VENTA'
      ) {
        counts[mod].contactados += 1;
      }
    });

    return Object.values(counts)
      .map((m) => ({
        ...m,
        pctTotal: Number(((m.total / total) * 100).toFixed(1)),
        tasaContacto:
          m.total > 0 ? Number(((m.contactados / m.total) * 100).toFixed(1)) : 0,
      }))
      .sort((a, b) => b.total - a.total);
  }, [filteredProspectos]);

  const toggleModalidad = (mod) => {
    setSelectedModalidades((prev) =>
      prev.includes(mod) ? prev.filter((m) => m !== mod) : [...prev, mod]
    );
  };

  const toggleAsesor = (asesor) => {
    setSelectedAsesores((prev) =>
      prev.includes(asesor) ? prev.filter((a) => a !== asesor) : [...prev, asesor]
    );
  };

  const toggleMedio = (medio) => {
    setSelectedMedios((prev) =>
      prev.includes(medio) ? prev.filter((m) => m !== medio) : [...prev, medio]
    );
  };

  const toggleDateFilter = (fecha) => {
    if (!fecha) return;
    if (dateFrom === fecha && dateTo === fecha) {
      setDateFrom('');
      setDateTo('');
    } else {
      setDateFrom(fecha);
      setDateTo(fecha);
    }
  };

  return (
    <div className="min-h-screen bg-[#F3F5F8] text-slate-800 flex flex-col font-sans">
      {/* CABECERA CORPORATIVA FONBIENES */}
      <header className="sticky top-0 z-30 bg-[#002B5B] text-white shadow-md border-b border-[#004080]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <a
              href="https://www.fonbienes.com.pe/inicio"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center bg-white px-3 py-1.5 rounded-lg shadow-sm hover:opacity-95 transition"
              title="Fonbienes Perú EAFC S.A."
            >
              <img
                src={`${import.meta.env.BASE_URL}logo-fonbienes.png`}
                alt="Fonbienes"
                className="h-7 sm:h-8 w-auto object-contain"
              />
            </a>
            <div className="h-6 w-[1px] bg-white/20 hidden sm:block" />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-sm sm:text-base font-semibold tracking-tight text-white">
                  Control de Gestión Comercial &amp; Rendimiento de Leads
                </h1>
                <span className="hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-[#009FE3]/20 text-[#7AD7FF] border border-[#009FE3]/40">
                  <Database className="w-3 h-3" />
                  {prospectos.length} leads en base
                </span>
              </div>
              <p className="text-[11px] text-slate-300">
                {lastUpdated
                  ? `Sincronización en tiempo real • ${new Date(lastUpdated).toLocaleString('es-PE')}`
                  : 'Conectado a la base comercial'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={fetchProspectos}
              disabled={loadingData}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium bg-white/10 hover:bg-white/20 text-white border border-white/15 transition"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin text-[#009FE3]' : ''}`}
              />
              Actualizar Datos
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium bg-white/10 hover:bg-white/20 text-white border border-white/15 transition"
              title="Descargar datos filtrados en Excel / CSV"
            >
              <Download className="w-3.5 h-3.5" />
              Exportar CSV
            </button>

            {(window.location.hostname === 'localhost' ||
              window.location.hostname === '127.0.0.1') && (
              <button
                type="button"
                onClick={() => setShowRpaDrawer(!showRpaDrawer)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded text-xs font-semibold transition shadow-sm ${
                  rpaRunning
                    ? 'bg-amber-500 text-slate-950 animate-pulse'
                    : 'bg-[#009FE3] hover:bg-[#008AC5] text-white'
                }`}
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                {rpaRunning ? 'Sincronizando con Átix...' : 'Sincronizar con Átix (RPA)'}
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowWebhookModal(true)}
              className="p-1.5 rounded bg-white/10 hover:bg-white/20 text-white border border-white/15 transition"
              title="Configurar conexión de base de datos"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Panel RPA Drawer */}
        {showRpaDrawer && (
          <div className="bg-[#001D3D] border-t border-[#004080] px-4 sm:px-6 py-3">
            <div className="max-w-[1440px] mx-auto space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs">
                  <Terminal className="w-4 h-4 text-[#009FE3]" />
                  <span className="font-semibold text-white">
                    Extractor Automatizado de Leads (Átix &rarr; Base Central Fonbienes)
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={periodoExtraccion}
                    onChange={(e) => setPeriodoExtraccion(e.target.value)}
                    disabled={rpaRunning}
                    className="px-2.5 py-1 rounded text-xs bg-[#002B5B] text-white border border-[#004890]"
                  >
                    <option value="DESDE_NOVIEMBRE">Desde 01/11/2026 hasta hoy</option>
                    <option value="ESTE_MES">Periodo: Mes Actual</option>
                    <option value="01/11/2026 - 30/11/2026">
                      Noviembre 2026 (01/11 - 30/11)
                    </option>
                  </select>

                  <button
                    type="button"
                    onClick={() => setHeadedMode(!headedMode)}
                    disabled={rpaRunning}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium border ${
                      headedMode
                        ? 'bg-amber-500/20 text-amber-300 border-amber-400/40'
                        : 'bg-white/10 text-slate-300 border-white/15'
                    }`}
                  >
                    {headedMode ? (
                      <>
                        <Eye className="w-3.5 h-3.5" /> Ver Navegador en Vivo
                      </>
                    ) : (
                      <>
                        <EyeOff className="w-3.5 h-3.5" /> En Segundo Plano
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleTriggerRpa}
                    disabled={rpaRunning}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white shadow"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    {rpaRunning ? 'Extrayendo datos de Átix...' : 'Iniciar Sincronización Ahora'}
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowRpaDrawer(false)}
                    className="text-slate-400 hover:text-white text-xs ml-2"
                  >
                    Cerrar
                  </button>
                </div>
              </div>

              <div className="bg-slate-950 rounded p-2.5 font-mono text-[11px] max-h-36 overflow-y-auto border border-slate-800 space-y-0.5">
                {rpaLogs.length === 0 ? (
                  <div className="text-slate-500">
                    Presiona &quot;Iniciar Sincronización Ahora&quot; para extraer los prospectos actualizados desde Átix y cargarlos sin duplicados.
                  </div>
                ) : (
                  rpaLogs.map((l, idx) => (
                    <div
                      key={idx}
                      className={
                        l.includes('ERROR')
                          ? 'text-rose-400'
                          : l.includes('finalizada')
                          ? 'text-emerald-400 font-semibold'
                          : 'text-slate-300'
                      }
                    >
                      {l}
                    </div>
                  ))
                )}
                <div ref={logsEndRef} />
              </div>
            </div>
          </div>
        )}
      </header>

      {/* NAVEGACIÓN DE PESTAÑAS PRINCIPALES */}
      <div className="bg-[#001f44] border-b border-white/10">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 flex items-center gap-1 pt-1.5">
          <button
            type="button"
            onClick={() => setActiveMainTab('marketing')}
            className={`px-4 py-2 text-xs font-bold rounded-t-lg transition-colors flex items-center gap-2 ${
              activeMainTab === 'marketing'
                ? 'bg-white text-[#002B5B] shadow-sm'
                : 'text-sky-100/80 hover:text-white hover:bg-white/10'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            Marketing & Leads (Átix)
          </button>
          <button
            type="button"
            onClick={() => setActiveMainTab('gestion')}
            className={`px-4 py-2 text-xs font-bold rounded-t-lg transition-colors flex items-center gap-2 ${
              activeMainTab === 'gestion'
                ? 'bg-slate-100 text-[#002B5B] shadow-sm'
                : 'text-sky-100/80 hover:text-white hover:bg-white/10'
            }`}
          >
            <Award className="w-3.5 h-3.5" />
            Dirección Comercial, Cartera Propia & Compromisos 2027
          </button>
        </div>
      </div>

      {activeMainTab === 'gestion' ? (
        <main className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-5 flex-1">
          <GestionComercialTab
            prospectos={prospectos}
            webhookUrl={
              localStorage.getItem('ATIX_WEBHOOK_URL') || webhookUrl || DEFAULT_CLOUD_WEBHOOK
            }
            resolveAdvisorName={resolveAdvisorName}
          />
        </main>
      ) : (
      <>
      {/* BARRA DE FILTROS LIMPIOS (SLICERS) */}
      <div className="bg-white border-b border-slate-200 shadow-sm">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-end">
            <div className="lg:col-span-2">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-[#003366] mb-1">
                Búsqueda (Lead / Obs.)
              </label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cliente, asesor u obs..."
                  className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded border border-slate-300 focus:outline-none focus:border-[#009FE3]"
                />
              </div>
            </div>

            <div className="lg:col-span-2">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-[#003366] mb-1">
                Fecha de Contacto
              </label>
              <div className="flex items-center gap-1">
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="w-1/2 px-1.5 py-1.5 text-[11px] rounded border border-slate-300 focus:outline-none focus:border-[#009FE3]"
                />
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="w-1/2 px-1.5 py-1.5 text-[11px] rounded border border-slate-300 focus:outline-none focus:border-[#009FE3]"
                />
              </div>
            </div>

            <div ref={filtersContainerRef} className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-5 gap-3 contents">
            <div className="lg:col-span-2 relative">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-[#003366] mb-1">
                Asesor Responsable
              </label>
              <button
                type="button"
                onClick={() => {
                  setAsesorDropdownOpen(!asesorDropdownOpen);
                  setMedioDropdownOpen(false);
                  setModalidadDropdownOpen(false);
                }}
                className={`w-full flex items-center justify-between px-2.5 py-1.5 text-xs rounded-md border transition-all duration-150 text-left ${
                  asesorDropdownOpen || selectedAsesores.length > 0
                    ? 'border-[#009FE3] bg-sky-50/50 text-[#003366] shadow-sm ring-2 ring-[#009FE3]/15'
                    : 'border-slate-300 bg-white text-slate-700 hover:border-[#009FE3]/70 hover:bg-slate-50/60'
                }`}
              >
                <span className="truncate font-medium flex items-center gap-1.5">
                  {selectedAsesores.length === 0 ? (
                    'Todos los Asesores'
                  ) : (
                    <>
                      <span>Asesores</span>
                      <span className="px-1.5 py-0.2 text-[10px] font-bold rounded-full bg-[#009FE3] text-white">
                        {selectedAsesores.length}
                      </span>
                    </>
                  )}
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${
                    asesorDropdownOpen ? 'rotate-180 text-[#009FE3]' : 'text-slate-400'
                  }`}
                />
              </button>
              {asesorDropdownOpen && (
                <div className="absolute z-30 mt-1.5 w-full bg-white rounded-lg shadow-xl border border-slate-200/90 ring-1 ring-black/5 max-h-60 overflow-y-auto p-1.5 space-y-0.5">
                  {facetedFilterOptions.asesores.length === 0 ? (
                    <div className="px-2.5 py-2 text-xs text-slate-400 text-center">
                      Sin datos para este filtro
                    </div>
                  ) : (
                    facetedFilterOptions.asesores.map(({ name: asesor, count }) => {
                      const isSelected = selectedAsesores.includes(asesor);
                      return (
                        <label
                          key={asesor}
                          className={`flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs rounded-md cursor-pointer transition-colors duration-100 ${
                            isSelected
                              ? 'bg-sky-50 text-[#003366] font-semibold'
                              : 'text-slate-700 hover:bg-slate-100/80'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleAsesor(asesor)}
                              className="w-3.5 h-3.5 rounded border-slate-300 accent-[#009FE3] cursor-pointer shrink-0"
                            />
                            <span className="truncate" title={asesor}>{asesor}</span>
                          </div>
                          <span
                            className={`shrink-0 px-1.5 py-0.5 text-[10px] font-semibold rounded-full ${
                              isSelected
                                ? 'bg-[#009FE3]/15 text-[#003366]'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {count}
                          </span>
                        </label>
                      );
                    })
                  )}
                </div>
              )}
            </div>

            <div className="lg:col-span-2 relative">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-[#003366] mb-1">
                Tipo de Campaña
              </label>
              <button
                type="button"
                onClick={() => {
                  setModalidadDropdownOpen(!modalidadDropdownOpen);
                  setAsesorDropdownOpen(false);
                  setMedioDropdownOpen(false);
                }}
                className={`w-full flex items-center justify-between px-2.5 py-1.5 text-xs rounded-md border transition-all duration-150 text-left ${
                  modalidadDropdownOpen || selectedModalidades.length > 0
                    ? 'border-[#009FE3] bg-sky-50/50 text-[#003366] shadow-sm ring-2 ring-[#009FE3]/15'
                    : 'border-slate-300 bg-white text-slate-700 hover:border-[#009FE3]/70 hover:bg-slate-50/60'
                }`}
              >
                <span className="truncate font-medium flex items-center gap-1.5">
                  {selectedModalidades.length === 0 ? (
                    'Todas las Campañas'
                  ) : (
                    <>
                      <span>Campañas</span>
                      <span className="px-1.5 py-0.2 text-[10px] font-bold rounded-full bg-[#009FE3] text-white">
                        {selectedModalidades.length}
                      </span>
                    </>
                  )}
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${
                    modalidadDropdownOpen ? 'rotate-180 text-[#009FE3]' : 'text-slate-400'
                  }`}
                />
              </button>
              {modalidadDropdownOpen && (
                <div className="absolute z-30 mt-1.5 w-80 bg-white rounded-lg shadow-xl border border-slate-200/90 ring-1 ring-black/5 max-h-64 overflow-y-auto p-1.5 space-y-0.5">
                  {facetedFilterOptions.modalidades.length === 0 ? (
                    <div className="px-2.5 py-2 text-xs text-slate-400 text-center">
                      Sin datos para este filtro
                    </div>
                  ) : (
                    facetedFilterOptions.modalidades.map(({ name: mod, count }) => {
                      const isSelected = selectedModalidades.includes(mod);
                      return (
                        <label
                          key={mod}
                          className={`flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs rounded-md cursor-pointer transition-colors duration-100 ${
                            isSelected
                              ? 'bg-sky-50 text-[#003366] font-semibold'
                              : 'text-slate-700 hover:bg-slate-100/80'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleModalidad(mod)}
                              className="w-3.5 h-3.5 rounded border-slate-300 accent-[#009FE3] cursor-pointer shrink-0"
                            />
                            <span className="truncate" title={mod}>{mod}</span>
                          </div>
                          <span
                            className={`shrink-0 px-1.5 py-0.5 text-[10px] font-semibold rounded-full ${
                              isSelected
                                ? 'bg-[#009FE3]/15 text-[#003366]'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {count}
                          </span>
                        </label>
                      );
                    })
                  )}
                </div>
              )}
            </div>

            <div className="lg:col-span-1 relative">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-[#003366] mb-1">
                Origen
              </label>
              <button
                type="button"
                onClick={() => {
                  setMedioDropdownOpen(!medioDropdownOpen);
                  setAsesorDropdownOpen(false);
                  setModalidadDropdownOpen(false);
                }}
                className={`w-full flex items-center justify-between px-2 py-1.5 text-xs rounded-md border transition-all duration-150 text-left ${
                  medioDropdownOpen || selectedMedios.length > 0
                    ? 'border-[#009FE3] bg-sky-50/50 text-[#003366] shadow-sm ring-2 ring-[#009FE3]/15'
                    : 'border-slate-300 bg-white text-slate-700 hover:border-[#009FE3]/70 hover:bg-slate-50/60'
                }`}
              >
                <span className="truncate font-medium flex items-center gap-1">
                  {selectedMedios.length === 0 ? (
                    'Todos'
                  ) : (
                    <>
                      <span>Sel.</span>
                      <span className="px-1.5 py-0.2 text-[10px] font-bold rounded-full bg-[#009FE3] text-white">
                        {selectedMedios.length}
                      </span>
                    </>
                  )}
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${
                    medioDropdownOpen ? 'rotate-180 text-[#009FE3]' : 'text-slate-400'
                  }`}
                />
              </button>
              {medioDropdownOpen && (
                <div className="absolute z-30 mt-1.5 w-52 bg-white rounded-lg shadow-xl border border-slate-200/90 ring-1 ring-black/5 max-h-60 overflow-y-auto p-1.5 space-y-0.5">
                  {facetedFilterOptions.medios.length === 0 ? (
                    <div className="px-2.5 py-2 text-xs text-slate-400 text-center">
                      Sin datos para este filtro
                    </div>
                  ) : (
                    facetedFilterOptions.medios.map(({ name: medio, count }) => {
                      const isSelected = selectedMedios.includes(medio);
                      return (
                        <label
                          key={medio}
                          className={`flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs rounded-md cursor-pointer transition-colors duration-100 ${
                            isSelected
                              ? 'bg-sky-50 text-[#003366] font-semibold'
                              : 'text-slate-700 hover:bg-slate-100/80'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleMedio(medio)}
                              className="w-3.5 h-3.5 rounded border-slate-300 accent-[#009FE3] cursor-pointer shrink-0"
                            />
                            <span className="truncate" title={medio}>{medio}</span>
                          </div>
                          <span
                            className={`shrink-0 px-1.5 py-0.5 text-[10px] font-semibold rounded-full ${
                              isSelected
                                ? 'bg-[#009FE3]/15 text-[#003366]'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {count}
                          </span>
                        </label>
                      );
                    })
                  )}
                </div>
              )}
            </div>
            </div>

            <div className="lg:col-span-1">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-[#003366] mb-1">
                Estatus
              </label>
              <select
                value={selectedProceso}
                onChange={(e) => setSelectedProceso(e.target.value)}
                className="w-full px-2 py-1.5 text-xs rounded border border-slate-300 bg-white focus:outline-none focus:border-[#009FE3]"
              >
                <option value="TODOS">Todos</option>
                {filterOptions.procesos.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-1">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-[#003366] mb-1">
                Resultado
              </label>
              <select
                value={selectedGestion}
                onChange={(e) => setSelectedGestion(e.target.value)}
                className="w-full px-2 py-1.5 text-xs rounded border border-slate-300 bg-white focus:outline-none focus:border-[#009FE3]"
              >
                <option value="TODOS">Todos</option>
                {filterOptions.gestiones.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-1 flex justify-end">
              <button
                type="button"
                onClick={resetFilters}
                disabled={!hasActiveFilters}
                className={`w-full inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded text-xs font-semibold border transition ${
                  hasActiveFilters
                    ? 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                    : 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                }`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Limpiar
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* LIENZO PRINCIPAL */}
      <main className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-5 space-y-5 flex-1">
        {/* FILA 1: TARJETAS EJECUTIVAS (INCLUYE TARJETA DE VENTAS EN DÓLARES) */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3.5">
          {/* Tarjeta Protagonista: VENTAS (CERRADO = VENTA + SUMA CERTIFICADOS USD) */}
          <div
            onClick={() =>
              setSelectedProceso(selectedProceso === 'VENTA' ? 'TODOS' : 'VENTA')
            }
            className={`rounded-lg border p-4 shadow-sm cursor-pointer transition ${
              selectedProceso === 'VENTA'
                ? 'bg-emerald-50/90 border-emerald-500 border-l-4 border-l-emerald-700'
                : 'bg-gradient-to-br from-white to-emerald-50/40 border-slate-200/90 border-l-4 border-l-emerald-600 hover:bg-emerald-50/50'
            }`}
            title="Clic para filtrar únicamente las operaciones de VENTA (CERRADO)"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                Ventas (Certificados)
              </span>
              <DollarSign className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="mt-2 flex items-baseline justify-between gap-1">
              <span className="text-2xl xl:text-3xl font-extrabold text-emerald-700 tracking-tight">
                {formatUsd(biMetrics.ventasMontoUsd)}
              </span>
              <span className="text-[11px] font-bold text-emerald-900 bg-emerald-100/90 px-2 py-0.5 rounded border border-emerald-300 shrink-0">
                {biMetrics.ventasCount} {biMetrics.ventasCount === 1 ? 'Venta' : 'Ventas'}
              </span>
            </div>
            <p className="text-[11px] text-slate-600 mt-1.5">
              Etapa Venta ({biMetrics.tasaCierre}% cierre en USD)
            </p>
          </div>

          <div className="bg-white rounded-lg border border-slate-200/90 border-l-4 border-l-[#003366] p-4 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Total Leads Ingresados
              </span>
              <Users className="w-4 h-4 text-[#003366]" />
            </div>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="text-2xl xl:text-3xl font-extrabold text-[#002B5B]">
                {biMetrics.total.toLocaleString('es-PE')}
              </span>
              <span className="text-[11px] font-semibold text-[#005691] bg-blue-50 px-1.5 py-0.5 rounded">
                ~{biMetrics.promedioDiario}/día
              </span>
            </div>
            <p className="text-[11px] text-slate-500 mt-1.5">
              100% de la cartera analizada
            </p>
          </div>

          <div
            onClick={() =>
              setSelectedProceso(
                selectedProceso === 'GESTIONADO' ? 'TODOS' : 'GESTIONADO'
              )
            }
            className="bg-white rounded-lg border border-slate-200/90 border-l-4 border-l-[#0D9488] p-4 shadow-sm cursor-pointer hover:bg-slate-50/60 transition"
            title="Clic para filtrar solo GESTIONADOS"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Leads Abordados
              </span>
              <CheckCircle2 className="w-4 h-4 text-[#0D9488]" />
            </div>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="text-3xl font-extrabold text-[#0D9488]">
                {biMetrics.gestionadosProceso.toLocaleString('es-PE')}
              </span>
              <span className="text-xs font-bold text-teal-800 bg-teal-50 px-2 py-0.5 rounded border border-teal-200">
                {biMetrics.tasaCoberturaGestion}% cobertura
              </span>
            </div>
            <div className="w-full bg-slate-100 h-1.5 rounded-full mt-2 overflow-hidden">
              <div
                className="bg-[#0D9488] h-full rounded-full"
                style={{ width: `${Math.min(Number(biMetrics.tasaCoberturaGestion), 100)}%` }}
              />
            </div>
          </div>

          <div
            onClick={() =>
              setSelectedProceso(
                selectedProceso === 'ASIGNADO' ? 'TODOS' : 'ASIGNADO'
              )
            }
            className="bg-white rounded-lg border border-slate-200/90 border-l-4 border-l-[#009FE3] p-4 shadow-sm cursor-pointer hover:bg-slate-50/60 transition"
            title="Clic para filtrar leads ASIGNADOS pendientes de contactar"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Pendientes de Contacto
              </span>
              <Clock className="w-4 h-4 text-[#009FE3]" />
            </div>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="text-3xl font-extrabold text-[#009FE3]">
                {biMetrics.asignadosPendientes.toLocaleString('es-PE')}
              </span>
              <span className="text-xs font-semibold text-sky-800 bg-sky-50 px-2 py-0.5 rounded">
                {(100 - Number(biMetrics.tasaCoberturaGestion)).toFixed(1)}% pendiente
              </span>
            </div>
            <p className="text-[11px] text-slate-500 mt-1.5">
              En cola para primer abordaje
            </p>
          </div>

          <div
            onClick={() =>
              setSelectedGestion(
                selectedGestion === 'CONTACTADO' ? 'TODOS' : 'CONTACTADO'
              )
            }
            className="bg-white rounded-lg border border-slate-200/90 border-l-4 border-l-emerald-600 p-4 shadow-sm cursor-pointer hover:bg-slate-50/60 transition"
            title="Clic para filtrar leads CONTACTADOS"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Contactados Efectivos
              </span>
              <PhoneCall className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="text-3xl font-extrabold text-slate-900">
                {biMetrics.contactadosEfectivos.toLocaleString('es-PE')}
              </span>
              <span className="text-xs font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                {biMetrics.tasaContactabilidadSobreGestionados}% efect.
              </span>
            </div>
            <p className="text-[11px] text-slate-500 mt-1.5">
              {biMetrics.tasaContactabilidadTotal}% sobre el total recibido
            </p>
          </div>

          <div className="bg-white rounded-lg border border-slate-200/90 border-l-4 border-l-amber-500 p-4 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                No Contactados / Descartados
              </span>
              <PhoneOff className="w-4 h-4 text-amber-600" />
            </div>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="text-3xl font-extrabold text-slate-800">
                {(biMetrics.sinRespuesta + biMetrics.datosFalsos).toLocaleString('es-PE')}
              </span>
              <span className="text-xs font-semibold text-rose-700 bg-rose-50 px-2 py-0.5 rounded">
                {biMetrics.datosFalsos} No Válidos ({biMetrics.tasaDatosFalsos}%)
              </span>
            </div>
            <p className="text-[11px] text-slate-500 mt-1.5">
              {biMetrics.sinRespuesta} en Buzón/Apagado/Sin respuesta ({biMetrics.tasaSinRespuesta}%)
            </p>
          </div>
        </section>

        {/* FILA 2: LÍNEA DE TIEMPO + ESTATUS OPERATIVO */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Evolución Diaria */}
          <div className="lg:col-span-8 bg-white rounded-lg border border-slate-200/90 p-5 shadow-sm relative">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4 pb-2 border-b border-slate-100">
              <div>
                <div className="flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-[#003366]" />
                  <h2 className="text-sm font-bold text-[#002B5B] uppercase tracking-wide">
                    Evolución Diaria: Ingresados vs. Abordados
                  </h2>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Conteo directo de leads ingresados por día frente al avance de gestión
                </p>
              </div>

              <div className="flex items-center gap-3 text-xs">
                <label className="inline-flex items-center gap-1.5 cursor-pointer bg-slate-50 border border-slate-200 px-2 py-1 rounded text-slate-600 hover:bg-slate-100 transition">
                  <input
                    type="checkbox"
                    checked={mostrarCurvas}
                    onChange={(e) => setMostrarCurvas(e.target.checked)}
                    className="rounded border-slate-300 text-[#003366] focus:ring-0"
                  />
                  <span className="text-[11px] font-semibold text-slate-700">Ver Líneas de Tendencia</span>
                </label>

                <button
                  type="button"
                  onClick={() => setMaximizedChart('timeline')}
                  className="p-1 rounded text-slate-400 hover:text-[#003366] hover:bg-slate-100 transition"
                  title="Maximizar gráfico para presentación"
                >
                  <Maximize2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="h-72">
              {timelineChartData.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-slate-400">
                  No hay datos para el filtro seleccionado
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart
                    data={timelineChartData}
                    margin={{ top: 20, right: 15, left: -15, bottom: 10 }}
                    onClick={(state) => {
                      const fecha = state?.activePayload?.[0]?.payload?.fecha;
                      if (fecha) toggleDateFilter(fecha);
                    }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="fechaCorta"
                      interval={0}
                      angle={timelineChartData.length > 12 ? -35 : 0}
                      textAnchor={timelineChartData.length > 12 ? 'end' : 'middle'}
                      height={timelineChartData.length > 12 ? 48 : 30}
                      tick={{ fontSize: 10, fill: '#334155', fontWeight: 600 }}
                    />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                    <Tooltip
                      labelFormatter={(label, payload) => {
                        const fullDate = payload?.[0]?.payload?.fecha;
                        return fullDate ? `${label} (${fullDate})` : label;
                      }}
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        borderColor: '#CBD5E1',
                        borderRadius: '8px',
                        fontSize: '12px',
                        boxShadow: '0 4px 12px rgba(0,0,0,0.08)',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '6px' }} />

                    <Bar
                      dataKey="recibidos"
                      name="Leads Ingresados"
                      fill="#003366"
                      radius={[4, 4, 0, 0]}
                      className="cursor-pointer"
                    >
                      <LabelList
                        dataKey="recibidos"
                        position="top"
                        formatter={(val) => (val === 0 ? '0' : val)}
                        fill="#002B5B"
                        fontSize={10}
                        fontWeight="bold"
                      />
                    </Bar>

                    <Bar
                      dataKey="gestionados"
                      name="Leads Abordados"
                      fill="#009FE3"
                      radius={[4, 4, 0, 0]}
                      className="cursor-pointer"
                    >
                      <LabelList
                        dataKey="gestionados"
                        position="top"
                        formatter={(val) => (val > 0 ? val : '')}
                        fill="#008AC5"
                        fontSize={10}
                        fontWeight="bold"
                      />
                    </Bar>

                    {mostrarCurvas && (
                      <Line
                        type="monotone"
                        dataKey="contactados"
                        name="Contactados Efectivos"
                        stroke="#0D9488"
                        strokeWidth={2.5}
                        dot={{ r: 4, fill: '#0D9488' }}
                      />
                    )}
                  </ComposedChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          {/* Estatus Operativo */}
          <div className="lg:col-span-4 bg-white rounded-lg border border-slate-200/90 p-5 shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between pb-2 mb-4 border-b border-slate-100">
                <div>
                  <div className="flex items-center gap-2">
                    <Layers className="w-4 h-4 text-[#003366]" />
                    <h2 className="text-sm font-bold text-[#002B5B] uppercase tracking-wide">
                      Estatus del Proceso
                    </h2>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Proporción de avance y estado de la cartera
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setMaximizedChart('proceso')}
                  className="p-1 rounded text-slate-400 hover:text-[#003366] hover:bg-slate-100 transition"
                  title="Maximizar gráfico"
                >
                  <Maximize2 className="w-4 h-4" />
                </button>
              </div>

              <div className="h-44">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={procesoStatusData}
                    layout="vertical"
                    margin={{ top: 5, right: 35, left: 10, bottom: 5 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                    <XAxis type="number" tick={{ fontSize: 11, fill: '#475569' }} />
                    <YAxis
                      type="category"
                      dataKey="proceso"
                      width={95}
                      tick={{ fontSize: 11, fill: '#1E293B', fontWeight: 600 }}
                    />
                    <Tooltip
                      formatter={(val, name, props) => [
                        `${val} leads (${props.payload.porcentaje}%)`,
                        'Volumen',
                      ]}
                      contentStyle={{
                        fontSize: '12px',
                        borderRadius: '8px',
                        borderColor: '#CBD5E1',
                      }}
                    />
                    <Bar
                      dataKey="cantidad"
                      radius={[0, 4, 4, 0]}
                      barSize={24}
                      onClick={(entry) =>
                        setSelectedProceso(
                          selectedProceso === entry.proceso ? 'TODOS' : entry.proceso
                        )
                      }
                      className="cursor-pointer"
                    >
                      {procesoStatusData.map((entry, idx) => (
                        <Cell key={idx} fill={entry.color} />
                      ))}
                      <LabelList
                        dataKey="cantidad"
                        position="right"
                        fill="#334155"
                        fontSize={11}
                        fontWeight="bold"
                      />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="space-y-2 pt-3 border-t border-slate-100">
              {procesoStatusData.map((item) => (
                <div
                  key={item.proceso}
                  onClick={() =>
                    setSelectedProceso(
                      selectedProceso === item.proceso ? 'TODOS' : item.proceso
                    )
                  }
                  className={`flex items-center justify-between px-3 py-2 rounded border text-xs cursor-pointer transition ${
                    selectedProceso === item.proceso
                      ? 'bg-sky-50 border-[#009FE3] font-semibold'
                      : 'bg-slate-50/70 border-slate-200/80 hover:bg-slate-100'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="font-semibold text-slate-800">{item.proceso}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-bold text-slate-900">{item.cantidad} leads</span>
                    <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-700 w-14 text-right">
                      {item.porcentaje}%
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* FILA 3: PARTICIPACIÓN POR ASESOR + CANALES DE ORIGEN + TIPIFICACIÓN */}
        {/* Usamos items-start para evitar que una tarjeta alta fuerce espacios blancos vacíos en las demás */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Participación por Asesor (5 Columnas) */}
          <div className="lg:col-span-5 bg-white rounded-lg border border-slate-200/90 p-5 shadow-sm">
            <div className="flex items-center justify-between pb-2 mb-3 border-b border-slate-100">
              <div>
                <div className="flex items-center gap-2">
                  <Award className="w-4 h-4 text-[#003366]" />
                  <h2 className="text-sm font-bold text-[#002B5B] uppercase tracking-wide">
                    Distribución por Asesor
                  </h2>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Volumen asignado, avance de gestión y efectividad
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMaximizedChart('asesor')}
                className="p-1 rounded text-slate-400 hover:text-[#003366] hover:bg-slate-100 transition"
                title="Maximizar gráfico"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
            </div>

            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={participacionAsesorData}
                  margin={{ top: 5, right: 10, left: -15, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="asesor"
                    tick={{ fontSize: 10, fill: '#1E293B', fontWeight: 600 }}
                  />
                  <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                  <Tooltip
                    contentStyle={{
                      fontSize: '12px',
                      borderRadius: '8px',
                      borderColor: '#CBD5E1',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar
                    dataKey="gestionados"
                    name="Abordados"
                    stackId="a"
                    fill="#003366"
                  >
                    <LabelList
                      dataKey="gestionados"
                      position="center"
                      fill="#FFFFFF"
                      fontSize={11}
                      fontWeight="bold"
                      formatter={(v) => (v > 0 ? v : '')}
                    />
                  </Bar>
                  <Bar
                    dataKey="pendientes"
                    name="Pendientes"
                    stackId="a"
                    fill="#009FE3"
                    radius={[4, 4, 0, 0]}
                  >
                    <LabelList
                      dataKey="pendientes"
                      position="center"
                      fill="#FFFFFF"
                      fontSize={11}
                      fontWeight="bold"
                      formatter={(v) => (v > 0 ? v : '')}
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* Matriz Compacta de Asesores */}
            <div className="mt-2.5 overflow-x-auto border-t border-slate-100 pt-2.5">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="text-[10px] uppercase tracking-wider text-slate-500 border-b border-slate-200">
                    <th className="py-1.5 px-2">Asesor</th>
                    <th className="py-1.5 px-2 text-right">Leads</th>
                    <th className="py-1.5 px-2 text-right">% Cartera</th>
                    <th className="py-1.5 px-2 text-right">Abordados</th>
                    <th className="py-1.5 px-2 text-right">Contactados</th>
                    <th className="py-1.5 px-2 text-right">Ventas (USD)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {participacionAsesorData.map((a) => (
                    <tr
                      key={a.asesor}
                      onClick={() => toggleAsesor(a.asesor)}
                      className={`cursor-pointer transition ${
                        selectedAsesores.includes(a.asesor)
                          ? 'bg-sky-50 font-semibold'
                          : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-1.5 px-2 font-semibold text-[#002B5B] whitespace-nowrap">
                        {a.asesor}
                      </td>
                      <td className="py-1.5 px-2 text-right font-bold text-slate-800">
                        {a.total}
                      </td>
                      <td className="py-1.5 px-2 text-right text-slate-600">
                        {a.participacionPct}%
                      </td>
                      <td className="py-1.5 px-2 text-right whitespace-nowrap">
                        <span className="text-teal-700 font-medium">
                          {a.gestionados} ({a.avanceGestionPct}%)
                        </span>
                      </td>
                      <td className="py-1.5 px-2 text-right">
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-semibold bg-emerald-50 text-emerald-800">
                          {a.contactados}
                        </span>
                      </td>
                      <td className="py-1.5 px-2 text-right whitespace-nowrap">
                        {a.ventas > 0 ? (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-bold bg-emerald-100 text-emerald-900 border border-emerald-300">
                            {a.ventas} ({formatUsd(a.montoUsd)})
                          </span>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Origen de Leads (3 Columnas) - Espacios ajustados sin huecos en blanco */}
          <div className="lg:col-span-3 bg-white rounded-lg border border-slate-200/90 p-5 shadow-sm">
            <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-100">
              <div>
                <div className="flex items-center gap-2">
                  <PieChartIcon className="w-4 h-4 text-[#003366]" />
                  <h2 className="text-sm font-bold text-[#002B5B] uppercase tracking-wide">
                    Canales de Captación
                  </h2>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Distribución de origen de la cartera
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMaximizedChart('origen')}
                className="p-1 rounded text-slate-400 hover:text-[#003366] hover:bg-slate-100 transition"
                title="Maximizar gráfico"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
            </div>

            {/* Dona centrada con tamaño equilibrado */}
            <div className="h-48">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart margin={{ top: 0, bottom: 0, left: 0, right: 0 }}>
                  <Pie
                    data={origenPieData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={80}
                    paddingAngle={3}
                    onClick={(entry) => toggleMedio(entry.name)}
                    className="cursor-pointer"
                  >
                    {origenPieData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(val, name, props) => [
                      `${val} leads (${props.payload.porcentaje}%)`,
                      name,
                    ]}
                    contentStyle={{
                      fontSize: '12px',
                      borderRadius: '8px',
                      borderColor: '#CBD5E1',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>

            {/* Lista detallada de Canales */}
            <div className="space-y-1.5 pt-2 border-t border-slate-100">
              {origenPieData.map((o) => (
                <div
                  key={o.name}
                  onClick={() => toggleMedio(o.name)}
                  className={`flex items-center justify-between px-2.5 py-1.5 rounded text-xs cursor-pointer transition ${
                    selectedMedios.includes(o.name)
                      ? 'bg-sky-50 border border-[#009FE3] font-semibold'
                      : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-2 truncate">
                    <span
                      className="w-2.5 h-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: o.color }}
                    />
                    <span className="truncate font-medium text-slate-700">
                      {o.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-bold text-slate-900">{o.value}</span>
                    <span className="text-[11px] text-slate-500 w-11 text-right">
                      ({o.porcentaje}%)
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Participación de Última Gestión - Gráfico de Torta 100% y Análisis Cuantitativo (4 Columnas) */}
          <div className="lg:col-span-4 bg-white rounded-lg border border-slate-200/90 p-5 shadow-sm">
            <div className="flex items-start justify-between gap-2 pb-2 mb-2 border-b border-slate-100">
              <div>
                <div className="flex items-center gap-2">
                  <PieChartIcon className="w-4 h-4 text-[#003366]" />
                  <h2 className="text-sm font-bold text-[#002B5B] uppercase tracking-wide">
                    Participación por Última Gestión
                  </h2>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Distribución del 100% para reporte de calidad y seguimiento
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setSoloAbordadosGestion(!soloAbordadosGestion)}
                  className={`px-2 py-1 rounded text-[10px] font-semibold border transition ${
                    soloAbordadosGestion
                      ? 'bg-[#003366] text-white border-[#003366]'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                  title="Alternar base 100% entre Todos los Leads o Solo Leads ya Gestionados"
                >
                  {soloAbordadosGestion ? 'Base: Abordados' : 'Base: 100% Total'}
                </button>
                <button
                  type="button"
                  onClick={() => setMaximizedChart('gestion')}
                  className="p-1 rounded text-slate-400 hover:text-[#003366] hover:bg-slate-100 transition"
                  title="Maximizar gráfico de torta para presentación"
                >
                  <Maximize2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Gráfico de Torta / Dona con indicador central del 100% */}
            <div className="relative h-48">
              {resultadoGestionData.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-slate-400">
                  Sin registros en esta vista
                </div>
              ) : (
                <>
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart margin={{ top: 0, bottom: 0, left: 0, right: 0 }}>
                      <Pie
                        data={resultadoGestionData}
                        dataKey="cantidad"
                        nameKey="estado"
                        cx="50%"
                        cy="50%"
                        innerRadius={52}
                        outerRadius={82}
                        paddingAngle={2}
                        onClick={(entry) =>
                          setSelectedGestion(
                            selectedGestion === entry.estado ? 'TODOS' : entry.estado
                          )
                        }
                        className="cursor-pointer"
                      >
                        {resultadoGestionData.map((entry, idx) => (
                          <Cell key={`gest-pie-${idx}`} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(val, name, props) => [
                          `${val} leads (${props.payload.porcentaje}%)`,
                          name,
                        ]}
                        contentStyle={{
                          fontSize: '12px',
                          borderRadius: '8px',
                          borderColor: '#CBD5E1',
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-base font-extrabold text-[#002B5B] leading-none">
                      100%
                    </span>
                    <span className="text-[10px] font-semibold text-slate-500 mt-0.5">
                      {resultadoGestionAnalysis.totalBase} leads
                    </span>
                  </div>
                </>
              )}
            </div>

            {/* Resumen Cuantitativo Agrupado para Retroalimentar al Área de Captación */}
            <div className="grid grid-cols-3 gap-1.5 my-2.5 text-center">
              <div className="bg-teal-50/70 border border-teal-200/80 rounded px-1.5 py-1.5">
                <span className="block text-[10px] font-semibold text-teal-800">
                  Contacto Efectivo
                </span>
                <span className="text-xs font-extrabold text-teal-900">
                  {resultadoGestionAnalysis.macro.efectivos.pct}%
                </span>
                <span className="block text-[10px] text-teal-700">
                  ({resultadoGestionAnalysis.macro.efectivos.cant})
                </span>
              </div>
              <div className="bg-amber-50/70 border border-amber-200/80 rounded px-1.5 py-1.5">
                <span className="block text-[10px] font-semibold text-amber-800">
                  Sin Respuesta
                </span>
                <span className="text-xs font-extrabold text-amber-900">
                  {resultadoGestionAnalysis.macro.noContestan.pct}%
                </span>
                <span className="block text-[10px] text-amber-700">
                  ({resultadoGestionAnalysis.macro.noContestan.cant})
                </span>
              </div>
              <div className="bg-rose-50/70 border border-rose-200/80 rounded px-1.5 py-1.5">
                <span className="block text-[10px] font-semibold text-rose-800">
                  Dato Inválido
                </span>
                <span className="text-xs font-extrabold text-rose-900">
                  {resultadoGestionAnalysis.macro.invalidos.pct}%
                </span>
                <span className="block text-[10px] text-rose-700">
                  ({resultadoGestionAnalysis.macro.invalidos.cant})
                </span>
              </div>
            </div>

            {/* Desglose Cuantitativo Ítem por Ítem (% del 100%) */}
            <div className="space-y-1 pt-2 border-t border-slate-100 max-h-48 overflow-y-auto pr-1">
              {resultadoGestionData.map((item) => (
                <div
                  key={item.estado}
                  onClick={() =>
                    setSelectedGestion(
                      selectedGestion === item.estado ? 'TODOS' : item.estado
                    )
                  }
                  className={`flex items-center justify-between px-2 py-1.5 rounded text-xs cursor-pointer transition ${
                    selectedGestion === item.estado
                      ? 'bg-sky-50 border border-[#009FE3] font-semibold'
                      : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-2 truncate">
                    <span
                      className="w-2.5 h-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="truncate font-medium text-slate-800">
                      {item.estado}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-bold text-slate-900">{item.cantidad}</span>
                    <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 w-14 text-right">
                      {item.porcentaje}%
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* FILA 3.5: RENDIMIENTO POR TIPO DE CAMPAÑA (MODALIDAD(E)) */}
        <section className="bg-white rounded-lg border border-slate-200/90 p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-4 border-b border-slate-100">
            <div>
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-[#003366]" />
                <h2 className="text-sm font-bold text-[#002B5B] uppercase tracking-wide">
                  Rendimiento por Tipo de Campaña
                </h2>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Comparativa de leads captados, abordados, contacto efectivo y ventas cerradas por campaña (clic para filtrar)
              </p>
            </div>
            <button
              type="button"
              onClick={() => setMaximizedChart('campana')}
              className="p-1 rounded text-slate-400 hover:text-[#003366] hover:bg-slate-100 transition"
              title="Maximizar gráfico de campañas"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
            <div className="lg:col-span-6 h-60">
              {modalidadData.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-slate-400">
                  Sin datos de campaña para mostrar
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={modalidadData}
                    layout="vertical"
                    margin={{ top: 5, right: 35, left: 10, bottom: 5 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                    <YAxis
                      type="category"
                      dataKey="shortName"
                      width={185}
                      tick={{ fontSize: 10, fill: '#1E293B', fontWeight: 600 }}
                    />
                    <Tooltip
                      formatter={(val, name) => [val, name]}
                      labelFormatter={(label, payload) => payload?.[0]?.payload?.modalidad || label}
                      contentStyle={{
                        fontSize: '12px',
                        borderRadius: '8px',
                        borderColor: '#CBD5E1',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar
                      dataKey="total"
                      name="Total Leads"
                      fill="#003366"
                      radius={[0, 4, 4, 0]}
                      barSize={14}
                      onClick={(entry) => toggleModalidad(entry.modalidad)}
                      className="cursor-pointer"
                    >
                      <LabelList
                        dataKey="total"
                        position="right"
                        fill="#002B5B"
                        fontSize={10}
                        fontWeight="bold"
                      />
                    </Bar>
                    <Bar
                      dataKey="contactados"
                      name="Contactados Efectivos"
                      fill="#0D9488"
                      radius={[0, 4, 4, 0]}
                      barSize={14}
                      onClick={(entry) => toggleModalidad(entry.modalidad)}
                      className="cursor-pointer"
                    />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>

            <div className="lg:col-span-6 overflow-x-auto max-h-60">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-slate-50">
                  <tr className="text-[10px] uppercase tracking-wider text-slate-500 border-b border-slate-200">
                    <th className="py-2 px-2">Campaña</th>
                    <th className="py-2 px-2 text-right">Leads</th>
                    <th className="py-2 px-2 text-right">% Part.</th>
                    <th className="py-2 px-2 text-right">Abordados</th>
                    <th className="py-2 px-2 text-right">Contactados</th>
                    <th className="py-2 px-2 text-right">Ventas (USD)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {modalidadData.map((m) => (
                    <tr
                      key={m.modalidad}
                      onClick={() => toggleModalidad(m.modalidad)}
                      className={`cursor-pointer transition ${
                        selectedModalidades.includes(m.modalidad)
                          ? 'bg-sky-50 font-semibold'
                          : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-2 px-2 font-semibold text-[#002B5B] max-w-[220px] truncate" title={m.modalidad}>
                        {m.modalidad}
                      </td>
                      <td className="py-2 px-2 text-right font-bold text-slate-800">
                        {m.total}
                      </td>
                      <td className="py-2 px-2 text-right text-slate-600">
                        {m.pctTotal}%
                      </td>
                      <td className="py-2 px-2 text-right text-[#005691] font-medium">
                        {m.gestionados}
                      </td>
                      <td className="py-2 px-2 text-right whitespace-nowrap">
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-semibold bg-emerald-50 text-emerald-800">
                          {m.contactados} ({m.tasaContacto}%)
                        </span>
                      </td>
                      <td className="py-2 px-2 text-right whitespace-nowrap">
                        {m.ventas > 0 ? (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-bold bg-emerald-100 text-emerald-900 border border-emerald-300">
                            {m.ventas} ({formatUsd(m.montoUsd)})
                          </span>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* NUEVA SECCIÓN BI: ANÁLISIS DE LLAMADAS SIN ÉXITO */}
        <SinExitoAnalysis
          prospectos={filteredProspectos}
          resolveAdvisorName={resolveAdvisorName}
        />

        {/* FILA 4: TABLA DETALLADA */}
        <section
          className={
            maximizedTable
              ? 'fixed inset-0 z-50 bg-white flex flex-col overflow-hidden'
              : 'bg-white rounded-lg border border-slate-200/90 shadow-sm overflow-hidden'
          }
        >
          <div className="px-5 py-3.5 bg-[#002B5B] text-white flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div>
              <h2 className="text-xs sm:text-sm font-bold uppercase tracking-wide">
                Seguimiento Detallado de Prospectos ({filteredProspectos.length} registros)
              </h2>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-[11px] text-sky-200 hidden sm:inline">
                Haz clic en cualquier barra o segmento de los gráficos superiores para filtrar esta tabla
              </span>
              <button
                type="button"
                onClick={() => setMaximizedTable(!maximizedTable)}
                className="p-1.5 rounded text-sky-200 hover:text-white hover:bg-white/10 transition"
                title={maximizedTable ? 'Salir de pantalla completa' : 'Ampliar tabla a pantalla completa'}
              >
                {maximizedTable ? <X className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className={maximizedTable ? 'flex-1 overflow-auto' : 'overflow-x-auto max-h-[500px]'}>
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-100 text-[#002B5B] sticky top-0 z-20 border-b border-slate-300 text-[11px] uppercase">
                <tr>
                  <th className="py-2.5 px-3 font-bold sticky left-0 z-30 bg-slate-100 min-w-[180px] max-w-[230px] shadow-[2px_0_5px_-2px_rgba(0,0,0,0.08)]">
                    CLIENTE
                  </th>
                  <th className="py-2.5 px-3 font-bold whitespace-nowrap">
                    FECHA REGISTRO
                  </th>
                  <th className="py-2.5 px-3 font-bold whitespace-nowrap">
                    FECHA GESTIÓN
                  </th>
                  <th className="py-2.5 px-3 font-bold whitespace-nowrap">
                    ASESOR ASIGNADO
                  </th>
                  <th className="py-2.5 px-3 font-bold min-w-[160px]">CAMPAÑA</th>
                  <th className="py-2.5 px-3 font-bold whitespace-nowrap">CANAL ORIGEN</th>
                  <th className="py-2.5 px-3 font-bold whitespace-nowrap">ÚLTIMA GESTIÓN</th>
                  <th className="py-2.5 px-3 font-bold whitespace-nowrap">
                    PRÓXIMA GESTIÓN
                  </th>
                  <th className="py-2.5 px-3 font-bold min-w-[230px]">
                    OBSERVACIONES
                  </th>
                  <th className="py-2.5 px-3 font-bold whitespace-nowrap">ESTATUS</th>
                  <th className="py-2.5 px-3 font-bold whitespace-nowrap">REGISTRADO POR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70">
                {filteredProspectos.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="py-10 text-center text-slate-400">
                      No se encontraron prospectos con los filtros seleccionados.
                    </td>
                  </tr>
                ) : (
                  filteredProspectos.map((row) => {
                    const finalAsesor = resolveAdvisorName(
                      row.usuario_asignado || row.usuario_creador
                    );
                    const finalProceso = resolveProcesoLabel(row.proceso);
                    const certMonto = Number(row.certificados) || 0;
                    return (
                      <tr
                        key={row.hash_id}
                        className={`hover:bg-blue-50/40 transition ${
                          finalProceso === 'VENTA' ? 'bg-emerald-50/30' : ''
                        }`}
                      >
                        <td
                          className={`py-2 px-3 font-semibold text-slate-900 sticky left-0 z-10 min-w-[180px] max-w-[230px] shadow-[2px_0_5px_-2px_rgba(0,0,0,0.08)] ${
                            finalProceso === 'VENTA' ? 'bg-emerald-50' : 'bg-white'
                          }`}
                        >
                          {row.persona}
                        </td>
                        <td className="py-2 px-3 whitespace-nowrap text-slate-600 font-mono text-[11px]">
                          {row.fecha_contacto}
                        </td>
                        <td className="py-2 px-3 whitespace-nowrap text-slate-700 font-mono text-[11px]">
                          {row.fecha_gestion ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded bg-sky-50 text-[#003366] font-semibold">
                              {row.fecha_gestion}
                            </span>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                        <td className="py-2 px-3 whitespace-nowrap">
                          {finalAsesor ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-[#003366]/10 text-[#002B5B]">
                              {finalAsesor}
                            </span>
                          ) : (
                            <span className="text-slate-400 italic">Sin asignar</span>
                          )}
                        </td>
                        <td className="py-2 px-3 text-slate-600 text-[11px] min-w-[160px] max-w-[220px]">
                          {row.modalidad || '—'}
                        </td>
                        <td className="py-2 px-3 whitespace-nowrap font-medium text-slate-700">
                          {row.medio_contacto || '—'}
                        </td>
                        <td className="py-2 px-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold border ${getGestionBadge(
                              row.ultima_gestion
                            )}`}
                          >
                            {row.ultima_gestion || 'SIN GESTIÓN'}
                          </span>
                        </td>
                        <td className="py-2 px-3 whitespace-nowrap text-slate-600 font-mono text-[11px]">
                          {row.fecha_prog_gestion || '—'}
                        </td>
                        <td className="py-2 px-3 text-slate-600 max-w-xs">
                          {row.observaciones || (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                        <td className="py-2 px-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold ${
                              finalProceso === 'VENTA'
                                ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                                : finalProceso === 'GESTIONADO'
                                ? 'bg-teal-50 text-teal-800 border border-teal-200'
                                : 'bg-sky-50 text-[#005691] border border-sky-200'
                            }`}
                          >
                            {finalProceso || '—'}
                          </span>
                        </td>
                        <td className="py-2 px-3 whitespace-nowrap text-slate-500 text-[11px]">
                          {resolveAdvisorName(row.usuario_creador) || '—'}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>
      </>
      )}

      {/* MODAL PARA MAXIMIZAR CUALQUIER GRÁFICO */}
      {maximizedChart && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 sm:p-8">
          <div className="bg-white rounded-2xl w-full max-w-6xl h-[85vh] p-6 shadow-2xl flex flex-col justify-between border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <div className="w-3 h-6 bg-[#009FE3] rounded-sm" />
                <h3 className="text-base sm:text-lg font-bold text-[#002B5B] uppercase tracking-wide">
                  {maximizedChart === 'timeline' && 'Evolución Diaria de Leads (Ingresados vs. Abordados)'}
                  {maximizedChart === 'proceso' && 'Estatus Operativo del Proceso'}
                  {maximizedChart === 'asesor' && 'Distribución y Avance por Asesor'}
                  {maximizedChart === 'origen' && 'Canales de Captación'}
                  {maximizedChart === 'campana' && 'Rendimiento por Tipo de Campaña'}
                  {maximizedChart === 'gestion' &&
                    `Análisis de Participación por Última Gestión (${
                      soloAbordadosGestion ? 'Base 100%: Solo Leads Abordados' : 'Base 100%: Total Leads Recibidos'
                    })`}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setMaximizedChart(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="flex-1 py-4 w-full h-full min-h-0">
              {maximizedChart === 'timeline' && (
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart
                    data={timelineChartData}
                    margin={{ top: 25, right: 30, left: 0, bottom: 25 }}
                    onClick={(state) => {
                      const fecha = state?.activePayload?.[0]?.payload?.fecha;
                      if (fecha) toggleDateFilter(fecha);
                    }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis
                      dataKey="fechaCorta"
                      interval={0}
                      angle={timelineChartData.length > 16 ? -30 : 0}
                      textAnchor={timelineChartData.length > 16 ? 'end' : 'middle'}
                      height={timelineChartData.length > 16 ? 55 : 35}
                      tick={{ fontSize: 12, fill: '#1E293B', fontWeight: 600 }}
                    />
                    <YAxis allowDecimals={false} tick={{ fontSize: 13, fill: '#1E293B' }} />
                    <Tooltip
                      labelFormatter={(label, payload) => {
                        const fullDate = payload?.[0]?.payload?.fecha;
                        return fullDate ? `${label} (${fullDate})` : label;
                      }}
                      contentStyle={{ fontSize: '13px', borderRadius: '8px' }}
                    />
                    <Legend wrapperStyle={{ fontSize: '13px', paddingTop: '10px' }} />
                    <Bar dataKey="recibidos" name="Leads Ingresados" fill="#003366" radius={[6, 6, 0, 0]} className="cursor-pointer">
                      <LabelList
                        dataKey="recibidos"
                        position="top"
                        formatter={(val) => (val === 0 ? '0' : val)}
                        fill="#002B5B"
                        fontSize={12}
                        fontWeight="bold"
                      />
                    </Bar>
                    <Bar dataKey="gestionados" name="Leads Abordados" fill="#009FE3" radius={[6, 6, 0, 0]} className="cursor-pointer">
                      <LabelList
                        dataKey="gestionados"
                        position="top"
                        formatter={(val) => (val > 0 ? val : '')}
                        fill="#008AC5"
                        fontSize={12}
                        fontWeight="bold"
                      />
                    </Bar>
                    {mostrarCurvas && (
                      <Line type="monotone" dataKey="contactados" name="Contactados Efectivos" stroke="#0D9488" strokeWidth={3} dot={{ r: 5 }} />
                    )}
                  </ComposedChart>
                </ResponsiveContainer>
              )}

              {maximizedChart === 'proceso' && (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={procesoStatusData} layout="vertical" margin={{ top: 20, right: 60, left: 40, bottom: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis type="number" tick={{ fontSize: 13 }} />
                    <YAxis type="category" dataKey="proceso" width={140} tick={{ fontSize: 14, fontWeight: 'bold' }} />
                    <Tooltip contentStyle={{ fontSize: '14px', borderRadius: '8px' }} />
                    <Bar dataKey="cantidad" radius={[0, 6, 6, 0]} barSize={40}>
                      {procesoStatusData.map((e, i) => (
                        <Cell key={i} fill={e.color} />
                      ))}
                      <LabelList dataKey="cantidad" position="right" fill="#1E293B" fontSize={14} fontWeight="bold" />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}

              {maximizedChart === 'asesor' && (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={participacionAsesorData} margin={{ top: 20, right: 30, left: 10, bottom: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="asesor" tick={{ fontSize: 13, fontWeight: 'bold' }} />
                    <YAxis tick={{ fontSize: 13 }} />
                    <Tooltip contentStyle={{ fontSize: '13px' }} />
                    <Legend wrapperStyle={{ fontSize: '13px' }} />
                    <Bar dataKey="gestionados" name="Abordados" stackId="a" fill="#003366">
                      <LabelList
                        dataKey="gestionados"
                        position="center"
                        fill="#FFFFFF"
                        fontSize={14}
                        fontWeight="bold"
                        formatter={(v) => (v > 0 ? v : '')}
                      />
                    </Bar>
                    <Bar dataKey="pendientes" name="Pendientes" stackId="a" fill="#009FE3" radius={[6, 6, 0, 0]}>
                      <LabelList
                        dataKey="pendientes"
                        position="center"
                        fill="#FFFFFF"
                        fontSize={14}
                        fontWeight="bold"
                        formatter={(v) => (v > 0 ? v : '')}
                      />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}

              {maximizedChart === 'origen' && (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={origenPieData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={100}
                      outerRadius={180}
                      paddingAngle={4}
                      label={({ name, porcentaje }) => `${name}: ${porcentaje}%`}
                    >
                      {origenPieData.map((e, i) => (
                        <Cell key={i} fill={e.color} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={{ fontSize: '14px' }} />
                    <Legend wrapperStyle={{ fontSize: '13px' }} />
                  </PieChart>
                </ResponsiveContainer>
              )}

              {maximizedChart === 'campana' && (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={modalidadData}
                    layout="vertical"
                    margin={{ top: 20, right: 60, left: 40, bottom: 20 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 13 }} />
                    <YAxis
                      type="category"
                      dataKey="modalidad"
                      width={260}
                      tick={{ fontSize: 12, fontWeight: 'bold', fill: '#1E293B' }}
                    />
                    <Tooltip contentStyle={{ fontSize: '13px', borderRadius: '8px' }} />
                    <Legend wrapperStyle={{ fontSize: '13px' }} />
                    <Bar dataKey="total" name="Total Leads" fill="#003366" radius={[0, 6, 6, 0]} barSize={22}>
                      <LabelList dataKey="total" position="right" fill="#002B5B" fontSize={12} fontWeight="bold" />
                    </Bar>
                    <Bar dataKey="contactados" name="Contactados Efectivos" fill="#0D9488" radius={[0, 6, 6, 0]} barSize={22}>
                      <LabelList dataKey="contactados" position="right" fill="#0D9488" fontSize={12} fontWeight="bold" />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}

              {maximizedChart === 'gestion' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 h-full items-center">
                  <div className="lg:col-span-7 h-full min-h-[360px] relative">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={resultadoGestionData}
                          dataKey="cantidad"
                          nameKey="estado"
                          cx="50%"
                          cy="50%"
                          innerRadius={95}
                          outerRadius={170}
                          paddingAngle={2.5}
                          label={({ estado, porcentaje }) =>
                            porcentaje >= 3 ? `${estado}: ${porcentaje}%` : ''
                          }
                        >
                          {resultadoGestionData.map((e, i) => (
                            <Cell key={i} fill={e.color} />
                          ))}
                        </Pie>
                        <Tooltip
                          formatter={(val, name, props) => [
                            `${val} leads (${props.payload.porcentaje}%)`,
                            name,
                          ]}
                          contentStyle={{ fontSize: '14px', borderRadius: '8px' }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                      <span className="text-3xl font-extrabold text-[#002B5B]">
                        100%
                      </span>
                      <span className="text-xs font-semibold text-slate-500">
                        {resultadoGestionAnalysis.totalBase} leads analizados
                      </span>
                    </div>
                  </div>

                  <div className="lg:col-span-5 h-full flex flex-col justify-between overflow-y-auto pr-2">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold uppercase tracking-wider text-[#002B5B]">
                          Tabla Cuantitativa de Participación
                        </span>
                        <button
                          type="button"
                          onClick={() => setSoloAbordadosGestion(!soloAbordadosGestion)}
                          className="px-2.5 py-1 rounded text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-[#002B5B] transition"
                        >
                          {soloAbordadosGestion ? 'Ver sobre 100% Total' : 'Ver solo sobre Abordados'}
                        </button>
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-center">
                        <div className="bg-teal-50 border border-teal-200 rounded-lg p-2">
                          <span className="block text-[11px] font-semibold text-teal-800">
                            Contacto Efectivo
                          </span>
                          <span className="text-base font-extrabold text-teal-900">
                            {resultadoGestionAnalysis.macro.efectivos.pct}%
                          </span>
                          <span className="block text-[11px] text-teal-700">
                            {resultadoGestionAnalysis.macro.efectivos.cant} leads
                          </span>
                        </div>
                        <div className="bg-amber-50 border border-amber-200 rounded-lg p-2">
                          <span className="block text-[11px] font-semibold text-amber-800">
                            Sin Respuesta
                          </span>
                          <span className="text-base font-extrabold text-amber-900">
                            {resultadoGestionAnalysis.macro.noContestan.pct}%
                          </span>
                          <span className="block text-[11px] text-amber-700">
                            {resultadoGestionAnalysis.macro.noContestan.cant} leads
                          </span>
                        </div>
                        <div className="bg-rose-50 border border-rose-200 rounded-lg p-2">
                          <span className="block text-[11px] font-semibold text-rose-800">
                            Dato Inválido
                          </span>
                          <span className="text-base font-extrabold text-rose-900">
                            {resultadoGestionAnalysis.macro.invalidos.pct}%
                          </span>
                          <span className="block text-[11px] text-rose-700">
                            {resultadoGestionAnalysis.macro.invalidos.cant} leads
                          </span>
                        </div>
                      </div>

                      <table className="w-full text-left border-collapse text-xs mt-2">
                        <thead>
                          <tr className="border-b border-slate-200 text-slate-500 uppercase text-[11px]">
                            <th className="py-2 px-2">Ítem (Última Gestión)</th>
                            <th className="py-2 px-2 text-right">Cantidad</th>
                            <th className="py-2 px-2 text-right">% Part.</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {resultadoGestionData.map((row) => (
                            <tr key={row.estado} className="hover:bg-slate-50">
                              <td className="py-2 px-2 font-semibold text-slate-800 flex items-center gap-2">
                                <span
                                  className="w-3 h-3 rounded-sm shrink-0"
                                  style={{ backgroundColor: row.color }}
                                />
                                {row.estado}
                              </td>
                              <td className="py-2 px-2 text-right font-bold text-slate-900">
                                {row.cantidad}
                              </td>
                              <td className="py-2 px-2 text-right font-semibold text-[#003366]">
                                {row.porcentaje}%
                              </td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot>
                          <tr className="border-t-2 border-slate-300 font-bold text-[#002B5B] bg-slate-50">
                            <td className="py-2 px-2">TOTAL EVALUADO</td>
                            <td className="py-2 px-2 text-right">
                              {resultadoGestionAnalysis.totalBase}
                            </td>
                            <td className="py-2 px-2 text-right">100.0%</td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setMaximizedChart(null)}
                className="px-5 py-2 rounded-lg text-xs font-semibold bg-[#002B5B] text-white hover:bg-[#003366] transition"
              >
                Cerrar Presentación
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL CONFIGURACIÓN */}
      {showWebhookModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-lg w-full p-6 shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-100">
              <h3 className="text-sm font-bold uppercase tracking-wide text-[#002B5B]">
                Conexión con Base de Datos
              </h3>
              <button
                type="button"
                onClick={() => setShowWebhookModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveWebhook} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nombre de la Hoja
                </label>
                <input
                  type="text"
                  required
                  value={sheetName}
                  onChange={(e) => setSheetName(e.target.value)}
                  placeholder="Data"
                  className="w-full px-3 py-2 text-xs rounded border border-slate-300 focus:outline-none focus:border-[#009FE3]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  URL de Implementación Apps Script
                </label>
                <input
                  type="url"
                  required
                  value={webhookUrl}
                  onChange={(e) => setWebhookUrl(e.target.value)}
                  placeholder="https://script.google.com/macros/s/.../exec"
                  className="w-full px-3 py-2 text-xs rounded border border-slate-300 focus:outline-none focus:border-[#009FE3]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowWebhookModal(false)}
                  className="px-4 py-2 rounded text-xs font-medium text-slate-600 hover:bg-slate-100"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingWebhook}
                  className="px-4 py-2 rounded text-xs font-semibold bg-[#002B5B] text-white hover:bg-[#003366]"
                >
                  {savingWebhook ? 'Guardando...' : 'Guardar y Sincronizar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
