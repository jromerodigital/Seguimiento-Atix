export const DEFAULT_TICKET_PROMEDIO = 50000;
export const JEFE_DE_VENTAS = 'JORGE ROMERO';

export const DEFAULT_SUPERVISORES = [
  { supervisor: 'SUPERVISOR 1', equipo: 'EQUIPO 1' },
  { supervisor: 'SUPERVISOR 2', equipo: 'EQUIPO 2' },
];

export const DEFAULT_ASESORES = [
  {
    id_asesor: 'AS-1',
    nombre: 'DIEGO ROMERO',
    usuario_atix: 'DROMERO',
    supervisor: 'SUPERVISOR 1',
    equipo: 'EQUIPO 1',
    fecha_ingreso: '2026-06-01',
    meta_diaria_cp: 5,
    estado: 'ACTIVO',
  },
  {
    id_asesor: 'AS-2',
    nombre: 'JORDY VEGA',
    usuario_atix: 'JVEGA',
    supervisor: 'SUPERVISOR 1',
    equipo: 'EQUIPO 1',
    fecha_ingreso: '2026-06-01',
    meta_diaria_cp: 5,
    estado: 'ACTIVO',
  },
  {
    id_asesor: 'AS-3',
    nombre: 'KEINER VERA',
    usuario_atix: 'KVERA',
    supervisor: 'SUPERVISOR 2',
    equipo: 'EQUIPO 2',
    fecha_ingreso: '2026-06-01',
    meta_diaria_cp: 5,
    estado: 'ACTIVO',
  },
  {
    id_asesor: 'AS-4',
    nombre: 'LEE GALINDO',
    usuario_atix: 'RGALINDOSS',
    supervisor: 'SUPERVISOR 2',
    equipo: 'EQUIPO 2',
    fecha_ingreso: '2026-06-01',
    meta_diaria_cp: 5,
    estado: 'ACTIVO',
  },
];

const MESES_CORTOS = [
  'Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun',
  'Jul', 'Ago', 'Set', 'Oct', 'Nov', 'Dic',
];

const MESES_LARGOS = [
  'ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO',
  'JULIO', 'AGOSTO', 'SETIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE',
];

export function formatMesNombre(mesStr) {
  if (!mesStr || !/^\d{4}-\d{2}$/.test(mesStr)) return mesStr || '';
  const [y, m] = mesStr.split('-').map(Number);
  return `${MESES_LARGOS[m - 1] || ''} ${y}`;
}

export function getPreviousMesNombre(mesStr) {
  if (!mesStr || !/^\d{4}-\d{2}$/.test(mesStr)) return 'MES ANTERIOR';
  const [y, m] = mesStr.split('-').map(Number);
  const prevIdx = m === 1 ? 11 : m - 2;
  return MESES_LARGOS[prevIdx] || 'MES ANTERIOR';
}

export function shiftMes(mesStr, delta) {
  const [y, m] = (mesStr || '2027-01').split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  const ny = d.getFullYear();
  const nm = String(d.getMonth() + 1).padStart(2, '0');
  return `${ny}-${nm}`;
}

/**
 * Genera los cortes bisemanales (Martes = 2 y Viernes = 5) para un mes YYYY-MM.
 * Omite 01-01 (Año Nuevo) si cae martes o viernes.
 */
export function generateBiweeklyCutoffs(mesStr) {
  const [year, month] = (mesStr || '2027-01').split('-').map(Number);
  const daysInMonth = new Date(year, month, 0).getDate();
  const cutoffs = [];

  for (let day = 1; day <= daysInMonth; day++) {
    if (month === 1 && day === 1) continue; // Feriado 1 de enero
    const dt = new Date(year, month - 1, day);
    const dow = dt.getDay(); // 2 = Martes, 5 = Viernes
    if (dow === 2 || dow === 5) {
      const dd = String(day).padStart(2, '0');
      const mm = String(month).padStart(2, '0');
      const iso = `${year}-${mm}-${dd}`;
      cutoffs.push({
        iso,
        label: `${day}-${MESES_CORTOS[month - 1]}`,
        dayName: dow === 2 ? 'Mar' : 'Vie',
        fullDate: `${dd}/${mm}/${year}`,
      });
    }
  }
  return cutoffs;
}

export function calcAntiguedadLabel(fechaIngreso, refMes) {
  if (!fechaIngreso) return '0.0 MES';
  const [iy, im, id] = fechaIngreso.split('-').map(Number);
  if (!iy || !im) return '0.0 MES';
  const [ry, rm] = (refMes || '2027-01').split('-').map(Number);
  const start = new Date(iy, im - 1, id || 1);
  const ref = new Date(ry, rm - 1, 1);
  const diffMonths = Math.max(0, (ref.getTime() - start.getTime()) / (1000 * 60 * 60 * 24 * 30.4375));
  return `${diffMonths.toFixed(1)} MES`;
}

export function isCarteraPropiaLead(item) {
  const mod = String(item?.modalidad || '').toUpperCase();
  const med = String(item?.medio_contacto || '').toUpperCase();
  return mod.includes('CARTERA PROPIA') || med.includes('CARTERA PROPIA');
}

export function matchesAdvisor(lead, asesor, resolveAdvisorName) {
  const rawAssigned = String(lead?.usuario_asignado || '').trim().toUpperCase();
  const rawCreator = String(lead?.usuario_creador || '').trim().toUpperCase();
  const resolved = String(
    resolveAdvisorName
      ? resolveAdvisorName(lead?.usuario_asignado || lead?.usuario_creador)
      : rawAssigned || rawCreator
  )
    .trim()
    .toUpperCase();

  const targetName = String(asesor?.nombre || '').trim().toUpperCase();
  const targetUser = String(asesor?.usuario_atix || '').trim().toUpperCase();

  if (targetName && resolved === targetName) return true;
  if (targetUser && (rawAssigned === targetUser || rawCreator === targetUser)) return true;
  return false;
}

export function formatUSD(val) {
  const num = Number(val) || 0;
  return `$${num.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
}
