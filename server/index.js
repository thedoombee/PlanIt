import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSeed } from './seed.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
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
  const year = Number.isInteger(Number(body.year)) ? Number(body.year) : new Date().getFullYear();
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
  if (body.title !== undefined) {
    const title = text(body.title);
    if (!title) return fail(res, 400, 'Donne un titre au projet.');
    project.title = title;
  }
  if (body.description !== undefined) project.description = text(body.description);
  if (body.category !== undefined && CATEGORIES.includes(body.category)) project.category = body.category;
  if (body.status !== undefined && STATUSES.includes(body.status)) project.status = body.status;
  if (body.year !== undefined && Number.isInteger(Number(body.year))) project.year = Number(body.year);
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

  let deadline = body.deadline !== undefined ? text(body.deadline) : existing?.deadline ?? '';
  if (deadline && !/^\d{4}-\d{2}-\d{2}$/.test(deadline)) deadline = '';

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
    // On garde la valeur actuelle, bornée par le nouveau départ si besoin.
    if (objective.current < v.start) objective.current = v.start;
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
    if (value < objective.start) {
      return fail(res, 400, "La valeur ne peut pas être inférieure au point de départ.");
    }
  }

  let date = text(body.date) || todayISO();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) date = todayISO();
  const previous = objective.current;
  const delta = Math.round((value - previous) * 100) / 100;
  const reached = progressOf({ ...objective, current: value }) >= 1;
  const wasReached = progressOf(objective) >= 1;

  const checkin = {
    id: uid('c'),
    objectiveId: objective.id,
    projectId: objective.projectId,
    date,
    value,
    delta,
    note: text(body.note),
    createdAt: new Date().toISOString(),
  };
  db.checkins.push(checkin);
  objective.current = value;
  if (reached) objective.completedAt = wasReached ? objective.completedAt || date : date;
  else objective.completedAt = null;

  write(db);
  res.status(201).json(db);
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
