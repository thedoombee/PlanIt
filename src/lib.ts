import type { CheckIn, Objective, ObjStatus, Project } from './types';

export const DAY = 86400000;

export function clamp(n: number, min = 0, max = 1) {
  return Math.min(max, Math.max(min, n));
}

export function pad(n: number) {
  return String(n).padStart(2, '0');
}

export function toISO(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function todayISO() {
  return toISO(new Date());
}

export function parseISO(iso: string) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

export function daysUntil(iso: string) {
  if (!iso) return null;
  const target = parseISO(iso).getTime();
  const now = parseISO(todayISO()).getTime();
  return Math.round((target - now) / DAY);
}

export function objectiveProgress(o: Objective) {
  if (o.metric === 'check') return o.current >= 1 ? 1 : 0;
  const span = o.target - o.start;
  if (span === 0) return o.current >= o.target ? 1 : 0;
  return clamp((o.current - o.start) / span);
}

/** +1 si l'objectif monte vers sa cible, -1 s'il descend (cible inférieure au départ). */
export function objectiveDirection(o: Pick<Objective, 'metric' | 'start' | 'target'>) {
  return o.metric === 'number' && o.target < o.start ? -1 : 1;
}

/** Vrai si un écart va dans le sens de l'objectif (positif quand il monte, négatif quand il descend). */
export function deltaIsProgress(delta: number, o: Pick<Objective, 'metric' | 'start' | 'target'>) {
  return delta * objectiveDirection(o) > 0;
}

export function objectiveStatus(o: Objective): ObjStatus {
  if (objectiveProgress(o) >= 1) return 'done';
  const days = daysUntil(o.deadline);
  if (days !== null && days < 0) return 'late';
  if (days !== null && days <= 14) return 'soon';
  return 'active';
}

export const STATUS_LABEL: Record<ObjStatus, string> = {
  done: 'Terminé',
  late: 'En retard',
  soon: 'Échéance proche',
  active: 'En cours',
};

export interface ProjectStats {
  progress: number;
  total: number;
  done: number;
  late: number;
}

export function projectStats(projectId: string, objectives: Objective[]): ProjectStats {
  const list = objectives.filter((o) => o.projectId === projectId);
  const total = list.length;
  if (!total) return { progress: 0, total: 0, done: 0, late: 0 };
  const sum = list.reduce((acc, o) => acc + objectiveProgress(o), 0);
  return {
    progress: sum / total,
    total,
    done: list.filter((o) => objectiveProgress(o) >= 1).length,
    late: list.filter((o) => objectiveStatus(o) === 'late').length,
  };
}

const nf = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });
const nfInt = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });

export function fmt(n: number) {
  return Number.isInteger(n) ? nfInt.format(n) : nf.format(n);
}

export function pct(ratio: number) {
  return `${Math.round(clamp(ratio) * 100)} %`;
}

export function fmtValue(n: number, unit: string) {
  const unitLabel =
    unit === '%' ? ' %' : unit === '€' ? ' €' : unit ? ` ${unit}` : '';
  return `${fmt(n)}${unitLabel}`;
}

export function fmtDate(iso: string, short = false) {
  if (!iso) return '';
  const d = parseISO(iso);
  return new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: short ? 'short' : 'long',
    year: 'numeric',
  }).format(d);
}

export function fmtDay(iso: string) {
  if (!iso) return '';
  return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' }).format(parseISO(iso));
}

export function deadlineLabel(iso: string) {
  if (!iso) return 'Sans échéance';
  const days = daysUntil(iso) ?? 0;
  if (days === 0) return "Échéance aujourd'hui";
  if (days < 0) return `${Math.abs(days)} j de retard`;
  return `Dans ${days} j`;
}

export function roman(n: number) {
  const map: [number, string][] = [
    [1000, 'M'],
    [900, 'CM'],
    [500, 'D'],
    [400, 'CD'],
    [100, 'C'],
    [90, 'XC'],
    [50, 'L'],
    [40, 'XL'],
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I'],
  ];
  let rest = Math.max(1, Math.round(n));
  let out = '';
  for (const [value, glyph] of map) {
    while (rest >= value) {
      out += glyph;
      rest -= value;
    }
  }
  return out;
}

export const MONTHS_SHORT = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
export const MONTHS_LONG = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
];

/** Progression moyenne (%) de tous les objectifs à la fin de chaque mois. */
export function monthlyProgress(
  year: number,
  objectives: Objective[],
  checkins: CheckIn[],
): { month: number; value: number }[] {
  const now = new Date();
  const isCurrentYear = year === now.getFullYear();
  const lastMonth = isCurrentYear ? now.getMonth() : year < now.getFullYear() ? 11 : -1;
  // Un objectif ajouté après coup à une année passée (ou importé sans date d'origine)
  // est compté dès janvier de cette année-là, sinon la courbe resterait à zéro.
  const yearEnd = toISO(new Date(year, 11, 31, 12));
  const createdAtForYear = (o: Objective) => {
    const iso = o.createdAt.slice(0, 10);
    return iso > yearEnd ? `${year}-01-01` : iso;
  };
  const out: { month: number; value: number }[] = [];
  for (let m = 0; m <= lastMonth; m++) {
    const end = toISO(new Date(year, m + 1, 0, 12));
    const active = objectives.filter((o) => createdAtForYear(o) <= end);
    if (!active.length) {
      out.push({ month: m, value: 0 });
      continue;
    }
    let sum = 0;
    for (const o of active) {
      let currentValue = o.start;
      let best = '';
      for (const c of checkins) {
        if (c.objectiveId === o.id && c.date <= end && c.date >= best) {
          best = c.date;
          currentValue = c.value;
        }
      }
      const fake: Objective = { ...o, current: currentValue };
      sum += objectiveProgress(fake);
    }
    out.push({ month: m, value: Math.round((sum / active.length) * 100) });
  }
  return out;
}

export function monthlyCheckins(year: number, checkins: CheckIn[]) {
  const counts = Array(12).fill(0) as number[];
  for (const c of checkins) {
    const d = parseISO(c.date);
    if (d.getFullYear() === year) counts[d.getMonth()] += 1;
  }
  return counts;
}

export interface HeatCell {
  date: string;
  count: number;
  inRange: boolean;
}

export interface HeatWeek {
  cells: HeatCell[];
}

export function buildHeatmap(year: number, checkins: CheckIn[]): { weeks: HeatWeek[]; ticks: { col: number; label: string }[] } {
  const now = new Date();
  const first = new Date(year, 0, 1, 12);
  const last = year === now.getFullYear() ? new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12) : new Date(year, 11, 31, 12);
  if (first > last) return { weeks: [], ticks: [] };

  const counts = new Map<string, number>();
  for (const c of checkins) {
    const d = parseISO(c.date);
    if (d.getFullYear() === year) counts.set(c.date, (counts.get(c.date) ?? 0) + 1);
  }

  const start = new Date(first);
  const dow = (start.getDay() + 6) % 7; // lundi = 0
  start.setDate(start.getDate() - dow);

  const weeks: HeatWeek[] = [];
  const ticks: { col: number; label: string }[] = [];
  const seenMonths = new Set<number>();
  const cursor = new Date(start);
  let col = 0;

  while (cursor <= last) {
    const week: HeatCell[] = [];
    for (let row = 0; row < 7; row++) {
      const inMonth = cursor.getMonth();
      const inRange = cursor >= first && cursor <= last;
      const iso = toISO(cursor);
      if (inRange && !seenMonths.has(inMonth)) {
        seenMonths.add(inMonth);
        ticks.push({ col, label: MONTHS_SHORT[inMonth] });
      }
      if (inRange && cursor.getDate() === 1) {
        // s'assure que le libellé du mois tombe sur la première semaine du mois
      }
      week.push({ date: iso, count: inRange ? counts.get(iso) ?? 0 : 0, inRange });
      cursor.setDate(cursor.getDate() + 1);
    }
    weeks.push({ cells: week });
    col++;
  }
  // Replace ticks by exact first-week-of-month positions
  const exact: { col: number; label: string }[] = [];
  for (let m = 0; m < 12; m++) {
    const d = new Date(year, m, 1, 12);
    if (d > last) break;
    const diff = Math.round((d.getTime() - start.getTime()) / DAY);
    exact.push({ col: Math.floor(diff / 7), label: MONTHS_SHORT[m] });
  }
  return { weeks, ticks: exact };
}

export function artForProject(project: Project, index: number): string {
  return project.art || ['coil', 'disc', 'cubes', 'stairs', 'grid'][index % 5];
}

/** Minuscules sans accents, pour comparer une recherche. */
export function normalizeText(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

/** Vrai si chaque mot de la recherche apparaît dans le texte (accents et casse ignorés). */
export function matchesQuery(haystack: string, query: string) {
  const q = normalizeText(query).trim();
  if (!q) return true;
  const text = normalizeText(haystack);
  return q.split(/\s+/).every((token) => text.includes(token));
}

export function plural(count: number, singular: string, pluralForm?: string) {
  return `${count} ${count > 1 ? pluralForm ?? `${singular}s` : singular}`;
}
