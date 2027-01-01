import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSeed } from './seed.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, 'data');
// PLANIT_DB permet de faire tourner une instance sur un autre fichier (tests, démo…).
const DB_FILE = process.env.PLANIT_DB ? path.resolve(process.env.PLANIT_DB) : path.join(DATA_DIR, 'db.json');
const DIST = path.join(__dirname, '..', 'dist');
const PORT = Number(process.env.PORT) || 8787;

const CATEGORIES = ['Santé', 'Culture', 'Travail', 'Apprentissage', 'Finances', 'Maison', 'Autre'];
const STATUSES = ['active', 'paused', 'done'];
const METRICS = ['number', 'percent', 'check'];
const ART_BY_CATEGORY = {
  Santé: 'coil',
  Culture: 'disc',
  Travail: 'cubes',
  Apprentissage: 'stairs',
  Finances: 'grid',
  Maison: 'stack',
  Autre: 'coil',
};
const ART_CYCLE = ['coil', 'disc', 'cubes', 'stairs', 'grid', 'stack'];
const BACKUP_VERSION = 1;
const IMPORT_LIMITS = { projects: 100, objectives: 500, checkins: 5000 };
const YEAR_MIN = 2000;
const YEAR_MAX = 2100;

function ensureDb() {
  if (!fs.existsSync(DB_FILE)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(DB_FILE, JSON.stringify(buildSeed(), null, 2));
  }
}

function read() {
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const db = JSON.parse(raw);
    return {
      projects: Array.isArray(db.projects) ? db.projects : [],
      objectives: Array.isArray(db.objectives) ? db.objectives : [],
      checkins: Array.isArray(db.checkins) ? db.checkins : [],
    };
  } catch {
    return { projects: [], objectives: [], checkins: [] };
  }
}

function write(db) {
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}

function uid(prefix) {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

function todayISO() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function progressOf(o) {
  if (o.metric === 'check') return o.current >= 1 ? 1 : 0;
  const span = o.target - o.start;
  if (span === 0) return o.current >= o.target ? 1 : 0;
  return Math.min(1, Math.max(0, (o.current - o.start) / span));
}

function text(value, fallback = '') {
  return typeof value === 'string' ? value.trim() : fallback;
}

function num(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

/** Année de projet valide (entier entre 2000 et 2100), ou null. */
function parseYear(value) {
  if (value === undefined || value === null || value === '') return null;
  const year = Number(value);
  return Number.isInteger(year) && year >= YEAR_MIN && year <= YEAR_MAX ? year : null;
}

function fail(res, status, message) {
  return res.status(status).json({ error: message });
}

ensureDb();

const app = express();
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_req, res) => res.json({ ok: true }));

app.get('/api/state', (_req, res) => res.json(read()));

/* ---------------------------------- Projets --------------------------------- */

app.post('/api/projects', (req, res) => {
  const db = read();
  const body = req.body ?? {};
  const title = text(body.title);
  if (!title) return fail(res, 400, 'Donne un titre au projet.');
  const category = CATEGORIES.includes(body.category) ? body.category : 'Autre';
  const status = STATUSES.includes(body.status) ? body.status : 'active';
  const year = body.year === undefined ? new Date().getFullYear() : parseYear(body.year);
  if (year === null) return fail(res, 400, "L'année doit être comprise entre 2000 et 2100.");
  let art = ART_BY_CATEGORY[category] ?? 'coil';
  if (category === 'Autre') art = ART_CYCLE[db.projects.length % ART_CYCLE.length];
  const project = {
    id: uid('p'),
    title,
    description: text(body.description),
    category,
    status,
    year,
    art,
    createdAt: todayISO(),
  };
  db.projects.push(project);
  write(db);
  res.status(201).json(db);
});

app.patch('/api/projects/:id', (req, res) => {
  const db = read();
  const project = db.projects.find((p) => p.id === req.params.id);
  if (!project) return fail(res, 404, 'Projet introuvable.');
  const body = req.body ?? {};
  const nextYear = body.year === undefined ? project.year : parseYear(body.year);
  if (body.year !== undefined && nextYear === null) {
    return fail(res, 400, "L'année doit être comprise entre 2000 et 2100.");
  }
  if (body.title !== undefined) {
    const title = text(body.title);
    if (!title) return fail(res, 400, 'Donne un titre au projet.');
    project.title = title;
  }
  if (body.description !== undefined) project.description = text(body.description);
  if (body.category !== undefined && CATEGORIES.includes(body.category)) project.category = body.category;
  if (body.status !== undefined && STATUSES.includes(body.status)) project.status = body.status;
  project.year = nextYear;
  write(db);
  res.json(db);
});

app.delete('/api/projects/:id', (req, res) => {
  const db = read();
  const exists = db.projects.some((p) => p.id === req.params.id);
  if (!exists) return fail(res, 404, 'Projet introuvable.');
  db.projects = db.projects.filter((p) => p.id !== req.params.id);
  const removed = new Set(db.objectives.filter((o) => o.projectId === req.params.id).map((o) => o.id));
  db.objectives = db.objectives.filter((o) => o.projectId !== req.params.id);
  db.checkins = db.checkins.filter((c) => c.projectId !== req.params.id && !removed.has(c.objectiveId));
  write(db);
  res.json(db);
});

/** Décale une échéance AAAA-MM-JJ de `delta` années (29 février → 28 février si besoin). */
function shiftDeadlineYear(iso, delta) {
  if (!isIsoDate(iso) || !delta) return iso;
  const [y, m, d] = iso.split('-').map(Number);
  const ny = y + delta;
  if (ny < 2000 || ny > 2100) return iso;
  if (m === 2 && d === 29 && !(ny % 4 === 0 && (ny % 100 !== 0 || ny % 400 === 0))) {
    return `${ny}-02-28`;
  }
  return `${String(ny).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

// Reconduire un projet : copie le projet et ses objectifs pour une autre année,
// objectifs remis au point de départ et sans les check-ins.
app.post('/api/projects/:id/duplicate', (req, res) => {
  const db = read();
  const source = db.projects.find((p) => p.id === req.params.id);
  if (!source) return fail(res, 404, 'Projet introuvable.');
  const body = req.body ?? {};
  const targetYear = body.year === undefined ? source.year + 1 : parseYear(body.year);
  if (!Number.isInteger(targetYear) || targetYear < YEAR_MIN || targetYear > YEAR_MAX) {
    return fail(res, 400, "L'année cible doit être comprise entre 2000 et 2100.");
  }
  const delta = targetYear - source.year;
  const project = {
    id: uid('p'),
    title: source.title,
    description: source.description,
    category: source.category,
    status: 'active',
    year: targetYear,
    art: source.art,
    createdAt: todayISO(),
  };
  const objectives = db.objectives
    .filter((o) => o.projectId === source.id)
    .map((o) => ({
      id: uid('o'),
      projectId: project.id,
      title: o.title,
      description: o.description,
      metric: o.metric,
      unit: o.unit,
      start: o.start,
      target: o.target,
      deadline: shiftDeadlineYear(o.deadline, delta),
      current: o.metric === 'check' ? 0 : o.start,
      createdAt: todayISO(),
      completedAt: null,
    }));
  db.projects.push(project);
  db.objectives.push(...objectives);
  write(db);
  res.status(201).json(db);
});

/* --------------------------------- Objectifs -------------------------------- */

function readObjectiveInput(body, db, existing = null) {
  const base = existing ?? {
    title: '',
    description: '',
    metric: 'number',
    unit: '',
    start: 0,
    target: 100,
    current: 0,
  };
  const metric = body.metric !== undefined ? body.metric : base.metric;
  if (!METRICS.includes(metric)) return { error: 'Type de suivi inconnu.' };
  const title = body.title !== undefined ? text(body.title) : base.title;
  if (!title) return { error: "Donne un titre à l'objectif." };
  const description = body.description !== undefined ? text(body.description) : base.description;

  let deadline = existing?.deadline ?? '';
  if (body.deadline !== undefined) {
    const candidate = text(body.deadline);
    if (candidate && !isIsoDate(candidate)) {
      return { error: "L'échéance est invalide (date AAAA-MM-JJ attendue)." };
    }
    deadline = candidate;
  }

  if (metric === 'check') {
    return { value: { title, description, metric, unit: '', start: 0, target: 1, deadline } };
  }

  let start = body.start !== undefined ? num(body.start, NaN) : base.start;
  let target = body.target !== undefined ? num(body.target, NaN) : base.target;
  if (metric === 'percent') {
    start = body.start !== undefined ? num(body.start, 0) : base.start;
    target = 100;
  }
  if (!Number.isFinite(start) || !Number.isFinite(target)) {
    return { error: 'Les valeurs de départ et cible doivent être des nombres.' };
  }
  if (metric === 'percent') {
    if (start < 0 || start > 100) return { error: 'Le pourcentage de départ doit être entre 0 et 100.' };
  }
  if (target === start) return { error: 'La cible doit être différente du départ.' };
  const unit = metric === 'percent' ? '%' : body.unit !== undefined ? text(body.unit) : base.unit;

  return { value: { title, description, metric, unit, start, target, deadline } };
}

app.post('/api/projects/:id/objectives', (req, res) => {
  const db = read();
  const project = db.projects.find((p) => p.id === req.params.id);
  if (!project) return fail(res, 404, 'Projet introuvable.');
  const parsed = readObjectiveInput(req.body ?? {}, db);
  if ('error' in parsed) return fail(res, 400, parsed.error);
  const v = parsed.value;
  const objective = {
    id: uid('o'),
    projectId: project.id,
    ...v,
    deadline: v.deadline ?? '',
    current: v.metric === 'check' ? 0 : v.start,
    createdAt: todayISO(),
    completedAt: null,
  };
  db.objectives.push(objective);
  write(db);
  res.status(201).json(db);
});

app.patch('/api/objectives/:id', (req, res) => {
  const db = read();
  const objective = db.objectives.find((o) => o.id === req.params.id);
  if (!objective) return fail(res, 404, 'Objectif introuvable.');
  const body = req.body ?? {};
  const parsed = readObjectiveInput(body, db, objective);
  if ('error' in parsed) return fail(res, 400, parsed.error);
  const v = parsed.value;

  if (v.metric !== objective.metric) {
    objective.current = v.metric === 'check' ? (objective.current >= 1 ? 1 : 0) : v.start;
  } else if (v.metric !== 'check') {
    // On garde la valeur actuelle ; si le nouveau cadre la place derrière le départ, on la ramène au départ.
    const descending = v.target < v.start;
    if (descending ? objective.current > v.start : objective.current < v.start) {
      objective.current = v.start;
    }
  } else {
    objective.current = Math.min(1, Math.max(0, objective.current));
  }

  Object.assign(objective, v);
  objective.completedAt = progressOf(objective) >= 1 ? objective.completedAt || todayISO() : null;
  write(db);
  res.json(db);
});

app.delete('/api/objectives/:id', (req, res) => {
  const db = read();
  const exists = db.objectives.some((o) => o.id === req.params.id);
  if (!exists) return fail(res, 404, 'Objectif introuvable.');
  db.objectives = db.objectives.filter((o) => o.id !== req.params.id);
  db.checkins = db.checkins.filter((c) => c.objectiveId !== req.params.id);
  write(db);
  res.json(db);
});

/* --------------------------------- Check-ins -------------------------------- */

app.post('/api/objectives/:id/checkins', (req, res) => {
  const db = read();
  const objective = db.objectives.find((o) => o.id === req.params.id);
  if (!objective) return fail(res, 404, 'Objectif introuvable.');
  const body = req.body ?? {};

  let value;
  if (objective.metric === 'check') {
    value = body.value ? 1 : 0;
  } else {
    value = num(body.value, NaN);
    if (!Number.isFinite(value)) return fail(res, 400, 'Entre une valeur numérique.');
    if (objective.metric === 'percent') value = Math.min(100, Math.max(0, value));
    const descending = objective.target < objective.start;
    if (descending ? value > objective.start : value < objective.start) {
      return fail(
        res,
        400,
        descending
          ? 'La valeur ne peut pas être supérieure au point de départ.'
          : 'La valeur ne peut pas être inférieure au point de départ.',
      );
    }
  }

  let date = text(body.date);
  if (!date) date = todayISO();
  else if (!isIsoDate(date)) return fail(res, 400, 'La date du check-in est invalide.');

  const checkin = {
    id: uid('c'),
    objectiveId: objective.id,
    projectId: objective.projectId,
    date,
    value,
    delta: 0,
    note: text(body.note).slice(0, 300),
    createdAt: new Date().toISOString(),
  };
  db.checkins.push(checkin);
  // Le journal se lit par date : antidater un check-in le replace à sa place
  // et recalcule les écarts, la valeur actuelle et la complétion.
  replayCheckins(db, objective);

  write(db);
  res.status(201).json(db);
});

/**
 * Rejoue les check-ins par date croissante (puis par ordre d'enregistrement) :
 * deltas, valeur actuelle et date de complétion. C'est l'ordre inverse du journal affiché.
 */
function replayCheckins(db, objective) {
  const ordered = db.checkins
    .map((checkin, index) => ({ checkin, index }))
    .filter(({ checkin }) => checkin.objectiveId === objective.id)
    .sort(
      (a, b) =>
        a.checkin.date.localeCompare(b.checkin.date) ||
        a.checkin.createdAt.localeCompare(b.checkin.createdAt) ||
        a.index - b.index,
    )
    .map(({ checkin }) => checkin);
  let running = objective.metric === 'check' ? 0 : objective.start;
  let completedAt = null;
  for (const c of ordered) {
    c.delta = Math.round((c.value - running) * 100) / 100;
    running = c.value;
    if (progressOf({ ...objective, current: running }) >= 1) {
      if (!completedAt) completedAt = c.date;
    } else {
      completedAt = null;
    }
  }
  objective.current = running;
  objective.completedAt = completedAt;
}

app.patch('/api/objectives/:id/checkins/:checkinId', (req, res) => {
  const db = read();
  const objective = db.objectives.find((o) => o.id === req.params.id);
  if (!objective) return fail(res, 404, 'Objectif introuvable.');
  const checkin = db.checkins.find((c) => c.id === req.params.checkinId && c.objectiveId === objective.id);
  if (!checkin) return fail(res, 404, 'Check-in introuvable.');
  const body = req.body ?? {};
  if (body.note === undefined && body.date === undefined && body.value === undefined) {
    return fail(res, 400, 'Indique ce qui doit être modifié (note, date ou valeur).');
  }

  let note = checkin.note;
  if (body.note !== undefined) {
    if (body.note !== null && typeof body.note !== 'string') return fail(res, 400, 'La note doit être un texte.');
    note = text(body.note ?? '').slice(0, 300);
  }

  let date = checkin.date;
  if (body.date !== undefined) {
    const candidate = text(body.date);
    if (!isIsoDate(candidate)) return fail(res, 400, 'La date du check-in est invalide.');
    date = candidate;
  }

  let value = checkin.value;
  if (body.value !== undefined) {
    if (objective.metric === 'check') {
      value = body.value ? 1 : 0;
    } else {
      value = num(body.value, NaN);
      if (!Number.isFinite(value)) return fail(res, 400, 'Entre une valeur numérique.');
      if (objective.metric === 'percent') value = Math.min(100, Math.max(0, value));
      const descending = objective.target < objective.start;
      if (descending ? value > objective.start : value < objective.start) {
        return fail(
          res,
          400,
          descending
            ? 'La valeur ne peut pas être supérieure au point de départ.'
            : 'La valeur ne peut pas être inférieure au point de départ.',
        );
      }
    }
  }

  const trackingChanged = value !== checkin.value || date !== checkin.date;
  checkin.note = note;
  checkin.date = date;
  checkin.value = value;
  // La valeur et la date peuvent changer les écarts, la valeur actuelle et la complétion.
  if (trackingChanged) replayCheckins(db, objective);
  write(db);
  res.json(db);
});

app.delete('/api/objectives/:id/checkins/:checkinId', (req, res) => {
  const db = read();
  const objective = db.objectives.find((o) => o.id === req.params.id);
  if (!objective) return fail(res, 404, 'Objectif introuvable.');
  const exists = db.checkins.some((c) => c.id === req.params.checkinId && c.objectiveId === objective.id);
  if (!exists) return fail(res, 404, 'Check-in introuvable.');
  db.checkins = db.checkins.filter((c) => c.id !== req.params.checkinId);
  replayCheckins(db, objective);
  write(db);
  res.json(db);
});

/* ------------------------- Sauvegarde (export / import) --------------------- */

function isIsoDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(`${value}T12:00:00Z`);
  return (
    !Number.isNaN(date.getTime()) &&
    date.getUTCFullYear() === year &&
    date.getUTCMonth() + 1 === month &&
    date.getUTCDate() === day
  );
}

function isoOr(value, fallback) {
  return isIsoDate(value) ? value : fallback;
}

/** Valide une sauvegarde et renvoie un état propre, ou une erreur lisible. */
function sanitizeBackup(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { error: "Ce fichier ne contient pas une sauvegarde PlanIt." };
  }
  const { projects: pIn, objectives: oIn, checkins: cIn } = body;
  if (!Array.isArray(pIn) || !Array.isArray(oIn) || !Array.isArray(cIn)) {
    return { error: 'Sauvegarde incomplète : il faut les projets, les objectifs et les check-ins.' };
  }
  if (pIn.length > IMPORT_LIMITS.projects || oIn.length > IMPORT_LIMITS.objectives || cIn.length > IMPORT_LIMITS.checkins) {
    return {
      error: `Sauvegarde trop volumineuse (maximum ${IMPORT_LIMITS.projects} projets, ${IMPORT_LIMITS.objectives} objectifs, ${IMPORT_LIMITS.checkins} check-ins).`,
    };
  }

  const today = todayISO();
  const year = new Date().getFullYear();
  const projects = [];
  const projectIds = new Set();
  for (const raw of pIn) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { error: 'Un projet de la sauvegarde est invalide.' };
    const id = text(raw.id);
    const title = text(raw.title);
    if (!id) return { error: "Un projet de la sauvegarde n'a pas d'identifiant." };
    if (projectIds.has(id)) return { error: `Deux projets partagent l'identifiant « ${id} ».` };
    if (!title) return { error: "Un projet de la sauvegarde n'a pas de titre." };
    projectIds.add(id);
    const category = CATEGORIES.includes(raw.category) ? raw.category : 'Autre';
    projects.push({
      id,
      title: title.slice(0, 120),
      description: text(raw.description).slice(0, 600),
      category,
      status: STATUSES.includes(raw.status) ? raw.status : 'active',
      year: parseYear(raw.year) ?? year,
      art: ART_CYCLE.includes(raw.art) ? raw.art : ART_BY_CATEGORY[category],
      createdAt: isoOr(raw.createdAt, today),
    });
  }

  const objectives = [];
  const objectiveById = new Map();
  for (const raw of oIn) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { error: 'Un objectif de la sauvegarde est invalide.' };
    const id = text(raw.id);
    const title = text(raw.title);
    if (!id) return { error: "Un objectif de la sauvegarde n'a pas d'identifiant." };
    if (objectiveById.has(id)) return { error: `Deux objectifs partagent l'identifiant « ${id} ».` };
    if (!projectIds.has(raw.projectId)) return { error: `L'objectif « ${title || id} » référence un projet absent de la sauvegarde.` };
    if (!title) return { error: "Un objectif de la sauvegarde n'a pas de titre." };
    const metric = raw.metric;
    if (!METRICS.includes(metric)) return { error: `L'objectif « ${title} » a un type de suivi inconnu.` };

    let start = 0;
    let target = 1;
    let unit = '';
    if (metric === 'percent') {
      start = num(raw.start, NaN);
      target = 100;
      if (!Number.isFinite(start) || start < 0 || start > 100) {
        return { error: `L'objectif « ${title} » a un pourcentage de départ invalide.` };
      }
      unit = '%';
    } else if (metric === 'number') {
      start = num(raw.start, NaN);
      target = num(raw.target, NaN);
      if (!Number.isFinite(start) || !Number.isFinite(target) || target === start) {
        return { error: `L'objectif « ${title} » a des valeurs de départ ou de cible invalides.` };
      }
      unit = text(raw.unit).slice(0, 24);
    }

    let current = num(raw.current, start);
    if (metric === 'check') current = current >= 1 ? 1 : 0;
    else if (metric === 'percent') current = Math.max(start, Math.min(100, current));
    else if (target < start) current = Math.min(start, current);
    else current = Math.max(start, current);

    const objective = {
      id,
      projectId: raw.projectId,
      title: title.slice(0, 160),
      description: text(raw.description).slice(0, 400),
      metric,
      unit,
      start,
      target,
      deadline: isoOr(raw.deadline, ''),
      current,
      createdAt: isoOr(raw.createdAt, today),
      completedAt: isIsoDate(raw.completedAt) ? raw.completedAt : null,
    };
    objectiveById.set(id, objective);
    objectives.push(objective);
  }

  const checkins = [];
  const checkinIds = new Set();
  for (const raw of cIn) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { error: 'Un check-in de la sauvegarde est invalide.' };
    const id = text(raw.id);
    if (!id) return { error: "Un check-in de la sauvegarde n'a pas d'identifiant." };
    if (checkinIds.has(id)) return { error: `Deux check-ins partagent l'identifiant « ${id} ».` };
    const objective = objectiveById.get(raw.objectiveId);
    if (!objective) return { error: "Un check-in référence un objectif absent de la sauvegarde." };
    const value = num(raw.value, NaN);
    if (!Number.isFinite(value)) return { error: `Le check-in du ${text(raw.date) || id} a une valeur invalide.` };
    checkinIds.add(id);
    const date = isoOr(raw.date, today);
    checkins.push({
      id,
      objectiveId: objective.id,
      projectId: objective.projectId,
      date,
      value: objective.metric === 'check' ? (value >= 1 ? 1 : 0) : value,
      delta: num(raw.delta, 0),
      note: text(raw.note).slice(0, 300),
      createdAt: typeof raw.createdAt === 'string' && raw.createdAt ? raw.createdAt : `${date}T12:00:00.000Z`,
    });
  }

  return { value: { projects, objectives, checkins } };
}

app.get('/api/export', (_req, res) => {
  const db = read();
  res.setHeader('Content-Disposition', `attachment; filename="planit-sauvegarde-${todayISO()}.json"`);
  res.setHeader('Cache-Control', 'no-store');
  res.json({ app: 'PlanIt', version: BACKUP_VERSION, exportedAt: new Date().toISOString(), ...db });
});

app.post('/api/import', (req, res) => {
  const parsed = sanitizeBackup(req.body);
  if ('error' in parsed) return fail(res, 400, parsed.error);
  write(parsed.value);
  res.json(parsed.value);
});

/* ------------------------------- Static (prod) ------------------------------ */

if (fs.existsSync(DIST)) {
  app.use(express.static(DIST));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(DIST, 'index.html'));
  });
}

app.use('/api', (_req, res) => fail(res, 404, 'Route inconnue.'));

app.use((err, _req, res, _next) => {
  if (err?.type === 'entity.too.large') return fail(res, 413, 'Fichier trop volumineux (1 Mo maximum).');
  if (err?.type === 'entity.parse.failed') return fail(res, 400, "Le fichier n'est pas un JSON valide.");
  console.error(err);
  res.status(500).json({ error: 'Erreur interne du serveur.' });
});

const server = app.listen(PORT, () => {
  console.log(`PlanIt API prête sur http://localhost:${PORT}`);
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(
      [
        `Le port ${PORT} est déjà utilisé : une autre instance de PlanIt tourne probablement déjà.`,
        `Ferme-la puis relance « npm run dev ». Pour trouver le processus : netstat -ano | findstr :${PORT}`,
      ].join('\n'),
    );
    process.exit(1);
  }
  throw err;
});
