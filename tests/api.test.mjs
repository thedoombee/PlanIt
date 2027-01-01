// Tests d'intégration de l'API PlanIt.
// Lance une vraie instance du serveur sur un port libre, avec une base temporaire
// (PLANIT_DB) : la base de développement server/data/db.json n'est jamais touchée.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSeed, YEAR } from '../server/seed.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 20000 + Math.floor(Math.random() * 20000);
const BASE = `http://127.0.0.1:${PORT}/api`;
const TODAY = (() => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
})();

let child;
let tempDir;
let dbFile;
let serverLog = '';

/** Réécrit la base de test avec le jeu de démonstration. */
function resetDb() {
  writeFileSync(dbFile, JSON.stringify(buildSeed(), null, 2));
}

async function api(method, route, { body, raw } = {}) {
  const hasBody = raw !== undefined || body !== undefined;
  const res = await fetch(BASE + route, {
    method,
    headers: hasBody ? { 'Content-Type': 'application/json' } : undefined,
    body: raw ?? (body !== undefined ? JSON.stringify(body) : undefined),
  });
  const text = await res.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    /* réponse non JSON */
  }
  return { status: res.status, data, headers: res.headers, text };
}

const getState = async () => (await api('GET', '/state')).data;

async function waitForServer() {
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`Le serveur de test s'est arrêté.\n${serverLog}`);
    try {
      const res = await fetch(`${BASE}/health`);
      if (res.ok) return;
    } catch {
      /* pas encore prêt */
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`Le serveur de test ne répond pas.\n${serverLog}`);
}

before(async () => {
  tempDir = mkdtempSync(path.join(tmpdir(), 'planit-test-'));
  dbFile = path.join(tempDir, 'db.json');
  child = spawn(process.execPath, ['server/index.js'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(PORT), PLANIT_DB: dbFile },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout.on('data', (chunk) => (serverLog += chunk));
  child.stderr.on('data', (chunk) => (serverLog += chunk));
  await waitForServer();
});

after(() => {
  if (child && child.exitCode === null) child.kill();
  if (tempDir) rmSync(tempDir, { recursive: true, force: true });
});

/* ---------------------------------- Général --------------------------------- */

test('santé, état initial et route inconnue', async () => {
  resetDb();
  const health = await api('GET', '/health');
  assert.equal(health.status, 200);
  assert.deepEqual(health.data, { ok: true });

  const state = await getState();
  assert.equal(state.projects.length, 4);
  assert.equal(state.objectives.length, 13);
  assert.equal(state.checkins.length, 45);
  assert.ok(state.projects.every((p) => p.year === YEAR));

  // Intégrité référentielle du jeu de démonstration
  const objectives = new Map(state.objectives.map((o) => [o.id, o]));
  for (const c of state.checkins) {
    const objective = objectives.get(c.objectiveId);
    assert.ok(objective, `check-in ${c.id} sans objectif`);
    assert.equal(c.projectId, objective.projectId);
  }

  const unknown = await api('GET', '/nulle-part');
  assert.equal(unknown.status, 404);
  assert.ok(unknown.data.error);
});

/* --------------------------------- Projets ---------------------------------- */

test('création de projet : validation, catégorie, année et illustration', async () => {
  resetDb();

  const noTitle = await api('POST', '/projects', { body: { title: '   ' } });
  assert.equal(noTitle.status, 400);
  assert.match(noTitle.data.error, /titre/);

  const created = await api('POST', '/projects', {
    body: { title: '  Apprendre le piano  ', description: ' Dix minutes par jour ', category: 'Travail', status: 'active', year: YEAR },
  });
  assert.equal(created.status, 201);
  assert.equal(created.data.projects.length, 5);
  const project = created.data.projects.at(-1);
  assert.equal(project.title, 'Apprendre le piano');
  assert.equal(project.description, 'Dix minutes par jour');
  assert.equal(project.art, 'cubes');
  assert.equal(project.createdAt, TODAY);
  assert.match(project.id, /^p_/);

  const fallback = await api('POST', '/projects', { body: { title: 'Sans catégorie', year: YEAR } });
  const other = fallback.data.projects.at(-1);
  assert.equal(other.category, 'Autre');
  assert.equal(other.status, 'active');
  assert.ok(['coil', 'disc', 'cubes', 'stairs', 'grid', 'stack'].includes(other.art));
});

test('modification et suppression en cascade d’un projet', async () => {
  resetDb();
  const before = await getState();

  const patched = await api('PATCH', '/projects/p_course', {
    body: { title: 'Courir un semi', status: 'paused', category: 'Santé', description: 'Nouveau cap' },
  });
  assert.equal(patched.status, 200);
  const project = patched.data.projects.find((p) => p.id === 'p_course');
  assert.equal(project.title, 'Courir un semi');
  assert.equal(project.status, 'paused');
  assert.equal(project.description, 'Nouveau cap');

  const emptyTitle = await api('PATCH', '/projects/p_course', { body: { title: '' } });
  assert.equal(emptyTitle.status, 400);
  const missing = await api('PATCH', '/projects/inconnu', { body: { title: 'X' } });
  assert.equal(missing.status, 404);

  // Suppression : le projet part avec ses objectifs et leurs check-ins, pas ceux des autres.
  const removedObjectives = before.objectives.filter((o) => o.projectId === 'p_course');
  const removedIds = new Set(removedObjectives.map((o) => o.id));
  const expectedCheckins = before.checkins.filter((c) => c.projectId !== 'p_course' && !removedIds.has(c.objectiveId));

  const deleted = await api('DELETE', '/projects/p_course');
  assert.equal(deleted.status, 200);
  assert.equal(deleted.data.projects.length, before.projects.length - 1);
  assert.equal(deleted.data.objectives.length, before.objectives.length - removedObjectives.length);
  assert.equal(deleted.data.checkins.length, expectedCheckins.length);
  assert.ok(deleted.data.objectives.every((o) => o.projectId !== 'p_course'));
  assert.ok(deleted.data.checkins.every((c) => c.projectId !== 'p_course' && !removedIds.has(c.objectiveId)));

  const again = await api('DELETE', '/projects/p_course');
  assert.equal(again.status, 404);
});

/* --------------------------------- Objectifs -------------------------------- */

test('création d’objectif : les trois types de suivi et les erreurs', async () => {
  resetDb();

  const unknownProject = await api('POST', '/projects/inconnu/objectives', { body: { title: 'X' } });
  assert.equal(unknownProject.status, 404);

  const post = (body) => api('POST', '/projects/p_course/objectives', { body });

  assert.equal((await post({ title: '' })).status, 400);
  assert.match((await post({ title: 'X', metric: 'magique' })).data.error, /Type de suivi inconnu/);
  assert.match((await post({ title: 'X', metric: 'number', start: 0, target: 0 })).data.error, /cible doit être différente/);
  assert.match((await post({ title: 'X', metric: 'number', start: 'abc', target: 10 })).data.error, /nombres/);
  assert.match((await post({ title: 'X', metric: 'percent', start: 150 })).data.error, /pourcentage de départ/);

  const number = await post({ title: 'Kilomètres', metric: 'number', start: 10, target: 40, unit: 'km', deadline: '2026-12-31' });
  assert.equal(number.status, 201);
  const num = number.data.objectives.at(-1);
  assert.equal(num.current, 10);
  assert.equal(num.unit, 'km');
  assert.equal(num.deadline, '2026-12-31');
  assert.equal(num.completedAt, null);

  const percent = await post({ title: 'Avancement', metric: 'percent', start: 25, target: 999, unit: 'ignorée' });
  const pct = percent.data.objectives.at(-1);
  assert.equal(pct.start, 25);
  assert.equal(pct.target, 100);
  assert.equal(pct.unit, '%');
  assert.equal(pct.current, 25);

  for (const deadline of ['pas-une-date', '2026-02-31', '2026-13-01']) {
    const invalid = await post({ title: 'Dossier déposé', metric: 'check', deadline });
    assert.equal(invalid.status, 400, `échéance refusée : ${deadline}`);
    assert.match(invalid.data.error, /échéance/i);
  }

  const check = await post({ title: 'Dossier déposé', metric: 'check', start: 5, target: 9, unit: 'x' });
  const chk = check.data.objectives.at(-1);
  assert.equal(chk.start, 0);
  assert.equal(chk.target, 1);
  assert.equal(chk.current, 0);
  assert.equal(chk.unit, '');
  assert.equal(chk.deadline, '');
});

test('modification d’objectif : cible, changement de type, valeur actuelle conservée', async () => {
  resetDb();

  const created = await api('POST', '/projects/p_course/objectives', {
    body: { title: 'Séances', metric: 'number', start: 0, target: 20, unit: 'séances' },
  });
  const objective = created.data.objectives.at(-1);

  await api('POST', `/objectives/${objective.id}/checkins`, { body: { value: 8 } });

  // Nouvelle cible : la valeur actuelle est conservée.
  const retarget = await api('PATCH', `/objectives/${objective.id}`, { body: { target: 40, title: 'Séances de sport' } });
  assert.equal(retarget.status, 200);
  let updated = retarget.data.objectives.find((o) => o.id === objective.id);
  assert.equal(updated.target, 40);
  assert.equal(updated.current, 8);
  assert.equal(updated.title, 'Séances de sport');
  assert.equal(updated.completedAt, null);

  // Départ relevé au-dessus de la valeur actuelle : la valeur actuelle suit.
  updated = (await api('PATCH', `/objectives/${objective.id}`, { body: { start: 12 } })).data.objectives.find((o) => o.id === objective.id);
  assert.equal(updated.start, 12);
  assert.equal(updated.current, 12);

  // Passage nombre -> case : la valeur actuelle est ramenée à 0/1.
  updated = (await api('PATCH', `/objectives/${objective.id}`, { body: { metric: 'check' } })).data.objectives.find((o) => o.id === objective.id);
  assert.equal(updated.metric, 'check');
  assert.equal(updated.target, 1);
  assert.equal(updated.unit, '');
  assert.ok(updated.current === 0 || updated.current === 1);

  // Erreurs
  assert.equal((await api('PATCH', '/objectives/inconnu', { body: { title: 'X' } })).status, 404);
  assert.equal((await api('PATCH', `/objectives/${objective.id}`, { body: { title: '' } })).status, 400);
  assert.equal((await api('PATCH', `/objectives/${objective.id}`, { body: { metric: 'percent', start: 101 } })).status, 400);
});

test('suppression d’un objectif : son journal part avec lui', async () => {
  resetDb();
  const before = await getState();
  const objective = before.objectives.find((o) => before.checkins.some((c) => c.objectiveId === o.id));
  const removedCount = before.checkins.filter((c) => c.objectiveId === objective.id).length;

  const deleted = await api('DELETE', `/objectives/${objective.id}`);
  assert.equal(deleted.status, 200);
  assert.equal(deleted.data.checkins.length, before.checkins.length - removedCount);
  assert.ok(deleted.data.checkins.every((c) => c.objectiveId !== objective.id));

  assert.equal((await api('DELETE', `/objectives/${objective.id}`)).status, 404);
});

/* --------------------------------- Check-ins -------------------------------- */

test('check-ins numériques : delta, complétion, réouverture et refus', async () => {
  resetDb();
  const created = await api('POST', '/projects/p_course/objectives', {
    body: { title: 'Pompes', metric: 'number', start: 0, target: 20, unit: 'pompes' },
  });
  const id = created.data.objectives.at(-1).id;
  const post = (body) => api('POST', `/objectives/${id}/checkins`, { body });
  const current = (data) => data.objectives.find((o) => o.id === id);

  assert.equal((await api('POST', '/objectives/inconnu/checkins', { body: { value: 1 } })).status, 404);
  assert.match((await post({ value: 'abc' })).data.error, /numérique/);
  assert.match((await post({ value: -1 })).data.error, /inférieure au point de départ/);

  let res = await post({ value: 8, note: '  bonne séance  ', date: '2026-03-04' });
  assert.equal(res.status, 201);
  let checkin = res.data.checkins.at(-1);
  assert.equal(checkin.value, 8);
  assert.equal(checkin.delta, 8);
  assert.equal(checkin.note, 'bonne séance');
  assert.equal(checkin.date, '2026-03-04');
  assert.equal(checkin.projectId, 'p_course');
  assert.equal(current(res.data).current, 8);
  assert.equal(current(res.data).completedAt, null);

  res = await post({ value: 20 });
  checkin = res.data.checkins.at(-1);
  assert.equal(checkin.delta, 12);
  assert.equal(current(res.data).current, 20);
  assert.equal(current(res.data).completedAt, TODAY);

  // Date fournie invalide : refusée sans rien modifier.
  const beforeInvalid = await getState();
  const invalidDate = await post({ value: 5, date: 'date-invalide' });
  assert.equal(invalidDate.status, 400);
  assert.match(invalidDate.data.error, /date/i);
  assert.deepEqual(await getState(), beforeInvalid);

  // Redescendre sous la cible rouvre l'objectif (date omise : aujourd'hui).
  res = await post({ value: 5 });
  checkin = res.data.checkins.at(-1);
  assert.equal(checkin.delta, -15);
  assert.equal(checkin.date, TODAY);
  assert.equal(current(res.data).current, 5);
  assert.equal(current(res.data).completedAt, null);

  // Le journal garde l'historique complet.
  const journal = res.data.checkins.filter((c) => c.objectiveId === id);
  assert.deepEqual(journal.map((c) => c.value), [8, 20, 5]);
  assert.deepEqual(journal.map((c) => c.delta), [8, 12, -15]);
});

test('check-ins : pourcentage borné à 100 et objectif « case »', async () => {
  resetDb();
  const pct = (await api('POST', '/projects/p_course/objectives', { body: { title: 'Pct', metric: 'percent', start: 20 } })).data.objectives.at(-1);
  const high = await api('POST', `/objectives/${pct.id}/checkins`, { body: { value: 150 } });
  assert.equal(high.status, 201);
  assert.equal(high.data.checkins.at(-1).value, 100);
  assert.equal(high.data.objectives.find((o) => o.id === pct.id).completedAt, TODAY);

  const chk = (await api('POST', '/projects/p_course/objectives', { body: { title: 'Case', metric: 'check' } })).data.objectives.at(-1);
  let res = await api('POST', `/objectives/${chk.id}/checkins`, { body: { value: true, note: 'Fait' } });
  assert.equal(res.data.checkins.at(-1).value, 1);
  assert.equal(res.data.checkins.at(-1).delta, 1);
  assert.equal(res.data.objectives.find((o) => o.id === chk.id).current, 1);
  assert.ok(res.data.objectives.find((o) => o.id === chk.id).completedAt);

  res = await api('POST', `/objectives/${chk.id}/checkins`, { body: { value: 0 } });
  assert.equal(res.data.checkins.at(-1).value, 0);
  assert.equal(res.data.objectives.find((o) => o.id === chk.id).current, 0);
  assert.equal(res.data.objectives.find((o) => o.id === chk.id).completedAt, null);
});

test('suppression d’un check-in : deltas, valeur actuelle et complétion recalculés', async () => {
  resetDb();
  const created = await api('POST', '/projects/p_course/objectives', {
    body: { title: 'Marche', metric: 'number', start: 0, target: 20, unit: 'km' },
  });
  const id = created.data.objectives.at(-1).id;
  const add = (value, date) => api('POST', `/objectives/${id}/checkins`, { body: { value, date } });
  const del = (checkinId) => api('DELETE', `/objectives/${id}/checkins/${checkinId}`);
  const objective = (data) => data.objectives.find((o) => o.id === id);
  const journal = (data) => data.checkins.filter((c) => c.objectiveId === id);

  for (const [value, date] of [[8, '2026-03-01'], [15, '2026-04-01'], [20, '2026-05-01'], [5, '2026-06-01']]) {
    assert.equal((await add(value, date)).status, 201);
  }
  let data = (await getState());
  assert.deepEqual(journal(data).map((c) => c.delta), [8, 7, 5, -15]);
  assert.equal(objective(data).current, 5);
  assert.equal(objective(data).completedAt, null);

  // Supprimer un check-in intermédiaire : les écarts suivants sont recalculés.
  data = (await del(journal(data)[1].id)).data;
  assert.deepEqual(journal(data).map((c) => c.value), [8, 20, 5]);
  assert.deepEqual(journal(data).map((c) => c.delta), [8, 12, -15]);
  assert.equal(objective(data).current, 5);
  assert.equal(objective(data).completedAt, null);

  // Supprimer la dernière baisse : l'objectif redevient terminé à la date où la cible a été atteinte.
  data = (await del(journal(data)[2].id)).data;
  assert.deepEqual(journal(data).map((c) => c.value), [8, 20]);
  assert.deepEqual(journal(data).map((c) => c.delta), [8, 12]);
  assert.equal(objective(data).current, 20);
  assert.equal(objective(data).completedAt, '2026-05-01');

  // Puis le check-in qui avait atteint la cible, puis le premier.
  data = (await del(journal(data)[1].id)).data;
  assert.deepEqual(journal(data).map((c) => [c.value, c.delta]), [[8, 8]]);
  assert.equal(objective(data).current, 8);
  assert.equal(objective(data).completedAt, null);
  data = (await del(journal(data)[0].id)).data;
  assert.equal(journal(data).length, 0);
  assert.equal(objective(data).current, 0);
  assert.equal(objective(data).completedAt, null);
});

test('suppression d’un check-in : objectif « case », erreurs et isolement', async () => {
  resetDb();
  const before = await getState();
  const check = (await api('POST', '/projects/p_course/objectives', { body: { title: 'Jalon', metric: 'check' } })).data.objectives.at(-1);
  const other = before.objectives[0];
  const otherCheckin = before.checkins.find((c) => c.objectiveId === other.id);
  const add = (value) => api('POST', `/objectives/${check.id}/checkins`, { body: { value } });

  let data = (await add(1)).data;
  assert.equal(data.objectives.find((o) => o.id === check.id).current, 1);
  data = (await add(0)).data;
  assert.equal(data.objectives.find((o) => o.id === check.id).current, 0);
  assert.equal(data.objectives.find((o) => o.id === check.id).completedAt, null);
  const done = data.checkins.at(-2);
  const reopened = data.checkins.at(-1);

  // On supprime le dernier check-in (réouverture) : l'objectif redevient tel qu'il était après le premier.
  data = (await api('DELETE', `/objectives/${check.id}/checkins/${reopened.id}`)).data;
  const objective = data.objectives.find((o) => o.id === check.id);
  assert.equal(objective.current, 1);
  assert.ok(objective.completedAt);
  assert.deepEqual(data.checkins.filter((c) => c.objectiveId === check.id).map((c) => [c.id, c.value, c.delta]), [[done.id, 1, 1]]);

  // Erreurs : objectif inconnu, check-in inconnu, check-in d'un autre objectif.
  assert.equal((await api('DELETE', `/objectives/inconnu/checkins/${done.id}`)).status, 404);
  assert.equal((await api('DELETE', `/objectives/${check.id}/checkins/inconnu`)).status, 404);
  assert.equal((await api('DELETE', `/objectives/${check.id}/checkins/${otherCheckin.id}`)).status, 404);
  const after = await getState();
  assert.equal(after.checkins.length, before.checkins.length + 1);
  assert.ok(after.checkins.some((c) => c.id === otherCheckin.id));
});

test('modification de la note d’un check-in : enregistrement, retrait et erreurs', async () => {
  resetDb();
  const before = await getState();
  const objective = before.objectives.find((o) => o.metric !== 'check');
  const checkin = before.checkins.find((c) => c.objectiveId === objective.id);
  const patch = (objectiveId, checkinId, body) =>
    api('PATCH', `/objectives/${objectiveId}/checkins/${checkinId}`, { body });

  // Remplacer la note, avec espaces retirés ; rien d'autre ne bouge.
  let res = await patch(objective.id, checkin.id, { note: '  Séance plus facile que prévu  ' });
  assert.equal(res.status, 200);
  let updated = res.data.checkins.find((c) => c.id === checkin.id);
  assert.equal(updated.note, 'Séance plus facile que prévu');
  assert.equal(updated.value, checkin.value);
  assert.equal(updated.delta, checkin.delta);
  assert.equal(updated.date, checkin.date);
  assert.deepEqual(res.data.objectives, before.objectives);
  assert.deepEqual(
    res.data.checkins.filter((c) => c.id !== checkin.id),
    before.checkins.filter((c) => c.id !== checkin.id),
  );

  // Ajouter une note à un check-in qui n'en avait pas, puis la retirer.
  const withoutNote = res.data.checkins.find((c) => c.objectiveId === objective.id && c.id !== checkin.id && !c.note);
  assert.ok(withoutNote);
  res = await patch(objective.id, withoutNote.id, { note: 'Nouvelle note' });
  assert.equal(res.data.checkins.find((c) => c.id === withoutNote.id).note, 'Nouvelle note');
  res = await patch(objective.id, withoutNote.id, { note: '   ' });
  assert.equal(res.data.checkins.find((c) => c.id === withoutNote.id).note, '');
  res = await patch(objective.id, withoutNote.id, { note: null });
  assert.equal(res.data.checkins.find((c) => c.id === withoutNote.id).note, '');

  // Note trop longue : tronquée à 300 caractères, comme à l'import.
  const long = 'a'.repeat(350);
  res = await patch(objective.id, checkin.id, { note: long });
  assert.equal(res.status, 200);
  assert.equal(res.data.checkins.find((c) => c.id === checkin.id).note.length, 300);

  // À la création aussi, la note est limitée à 300 caractères.
  const withLongNote = await api('POST', `/objectives/${objective.id}/checkins`, {
    body: { value: objective.start, date: checkin.date, note: long },
  });
  assert.equal(withLongNote.status, 201);
  assert.equal(withLongNote.data.checkins.at(-1).note.length, 300);

  // Erreurs : note absente, type invalide, objectif ou check-in inconnu, check-in d'un autre objectif.
  assert.equal((await patch(objective.id, checkin.id, {})).status, 400);
  assert.equal((await patch(objective.id, checkin.id, { note: 42 })).status, 400);
  assert.equal((await patch('inconnu', checkin.id, { note: 'x' })).status, 404);
  assert.equal((await patch(objective.id, 'inconnu', { note: 'x' })).status, 404);
  const otherCheckin = before.checkins.find((c) => c.objectiveId !== objective.id);
  assert.equal((await patch(objective.id, otherCheckin.id, { note: 'x' })).status, 404);
  assert.equal((await getState()).checkins.find((c) => c.id === otherCheckin.id).note, otherCheckin.note);
});

test('modification de la valeur et de la date d’un check-in : suivi recalculé', async () => {
  resetDb();
  const created = await api('POST', '/projects/p_course/objectives', {
    body: { title: 'Marche', metric: 'number', start: 0, target: 20, unit: 'km' },
  });
  const id = created.data.objectives.at(-1).id;
  const add = (value, date) => api('POST', `/objectives/${id}/checkins`, { body: { value, date } });
  const patch = (checkinId, body) => api('PATCH', `/objectives/${id}/checkins/${checkinId}`, { body });
  const objective = (data) => data.objectives.find((o) => o.id === id);
  const journal = (data) => data.checkins.filter((c) => c.objectiveId === id);

  for (const [value, date] of [[8, '2026-03-01'], [15, '2026-04-01'], [20, '2026-05-01']]) {
    assert.equal((await add(value, date)).status, 201);
  }
  let data = await getState();
  let [first, second, third] = journal(data);
  assert.equal(objective(data).completedAt, '2026-05-01');

  // Corriger la valeur intermédiaire : les écarts suivants sont recalculés.
  let res = await patch(second.id, { value: 12 });
  assert.equal(res.status, 200);
  assert.deepEqual(journal(res.data).map((c) => [c.value, c.delta]), [[8, 8], [12, 4], [20, 8]]);
  assert.equal(objective(res.data).current, 20);
  assert.equal(objective(res.data).completedAt, '2026-05-01');

  // Corriger la valeur finale sous la cible : l'objectif est rouvert, l'écart devient négatif.
  res = await patch(third.id, { value: 5 });
  assert.deepEqual(journal(res.data).map((c) => [c.value, c.delta]), [[8, 8], [12, 4], [5, -7]]);
  assert.equal(objective(res.data).current, 5);
  assert.equal(objective(res.data).completedAt, null);

  // Corriger la valeur et la date du dernier check-in : l'objectif se termine à la nouvelle date.
  res = await patch(third.id, { value: 20, date: '2026-04-20' });
  assert.equal(res.status, 200);
  assert.equal(journal(res.data).at(-1).date, '2026-04-20');
  assert.equal(objective(res.data).current, 20);
  assert.equal(objective(res.data).completedAt, '2026-04-20');

  // Changer seulement la date du check-in qui atteint la cible déplace la complétion.
  res = await patch(third.id, { date: '2026-04-25' });
  assert.equal(res.status, 200);
  assert.equal(objective(res.data).completedAt, '2026-04-25');

  // Changer la date d'un check-in devant les autres le replace chronologiquement :
  // 12 le 15/02 (+12), 8 le 01/03 (-4), 20 le 25/04 (+12), sans toucher à la complétion.
  res = await patch(second.id, { date: '2026-02-15' });
  assert.equal(res.status, 200);
  assert.deepEqual(
    journal(res.data).map((c) => [c.id, c.date]),
    [[first.id, '2026-03-01'], [second.id, '2026-02-15'], [third.id, '2026-04-25']],
  );
  assert.deepEqual(
    journal(res.data).map((c) => [c.id, c.delta]),
    [[first.id, -4], [second.id, 12], [third.id, 12]],
  );
  assert.equal(objective(res.data).current, 20);
  assert.equal(objective(res.data).completedAt, '2026-04-25');

  // Valeur invalide, sous le départ, date invalide, corps vide : refus sans rien modifier.
  const before = await getState();
  assert.equal((await patch(first.id, { value: 'abc' })).status, 400);
  assert.equal((await patch(first.id, { value: -1 })).status, 400);
  assert.equal((await patch(first.id, { date: '2026-13-40' })).status, 400);
  assert.equal((await patch(first.id, { date: '' })).status, 400);
  assert.equal((await patch(first.id, {})).status, 400);
  assert.deepEqual(await getState(), before);

  // Pourcentage : valeur bornée à 100 sans erreur ; case : bascule terminé/rouvert.
  const pct = (await api('POST', '/projects/p_course/objectives', { body: { title: 'Lecture', metric: 'percent', start: 20 } })).data.objectives.at(-1);
  const pctCheck = (await api('POST', `/objectives/${pct.id}/checkins`, { body: { value: 50, date: '2026-02-01' } })).data.checkins.at(-1);
  res = await api('PATCH', `/objectives/${pct.id}/checkins/${pctCheck.id}`, { body: { value: 150 } });
  assert.equal(res.status, 200);
  assert.equal(res.data.checkins.find((c) => c.id === pctCheck.id).value, 100);
  assert.equal(res.data.objectives.find((o) => o.id === pct.id).completedAt, '2026-02-01');

  const check = (await api('POST', '/projects/p_course/objectives', { body: { title: 'Jalon', metric: 'check' } })).data.objectives.at(-1);
  const checkIn = (await api('POST', `/objectives/${check.id}/checkins`, { body: { value: 1, date: '2026-02-02' } })).data.checkins.at(-1);
  res = await api('PATCH', `/objectives/${check.id}/checkins/${checkIn.id}`, { body: { value: 0 } });
  assert.equal(res.status, 200);
  assert.equal(res.data.checkins.find((c) => c.id === checkIn.id).value, 0);
  assert.equal(res.data.objectives.find((o) => o.id === check.id).current, 0);
  assert.equal(res.data.objectives.find((o) => o.id === check.id).completedAt, null);

  // Isolement : objectif ou check-in inconnu, check-in d'un autre objectif.
  assert.equal((await patch('inconnu', { value: 1 })).status, 404);
  assert.equal((await api('PATCH', `/objectives/${id}/checkins/inconnu`, { body: { value: 1 } })).status, 404);
  const other = before.checkins.find((c) => c.objectiveId !== id);
  assert.equal((await api('PATCH', `/objectives/${id}/checkins/${other.id}`, { body: { value: 1 } })).status, 404);
  assert.equal((await getState()).checkins.find((c) => c.id === other.id).value, other.value);
});

test('journal chronologique : antidater un check-in recalcule les écarts suivants', async () => {
  resetDb();
  const created = await api('POST', '/projects/p_course/objectives', {
    body: { title: 'Marche', metric: 'number', start: 0, target: 20, unit: 'km' },
  });
  const id = created.data.objectives.at(-1).id;
  const add = (value, date, note) => api('POST', `/objectives/${id}/checkins`, { body: { value, date, note } });
  const objective = (data) => data.objectives.find((o) => o.id === id);
  const journal = (data) => data.checkins.filter((c) => c.objectiveId === id);
  const byDate = (data) =>
    [...journal(data)]
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((c) => [c.date, c.value, c.delta]);

  // Deux check-ins normaux : la cible est atteinte le 10 mai.
  await add(10, '2026-04-10');
  let res = await add(20, '2026-05-10');
  assert.equal(res.status, 201);
  assert.equal(objective(res.data).current, 20);
  assert.equal(objective(res.data).completedAt, '2026-05-10');

  // Un check-in antidaté (5 le 10 mars) s'insère au début : son écart part du départ,
  // pas de la valeur 20 enregistrée juste avant, et les suivants sont recalculés.
  res = await add(5, '2026-03-10', '  Sortie du matin  ');
  assert.equal(res.status, 201);
  const backdated = res.data.checkins.at(-1);
  assert.equal(backdated.note, 'Sortie du matin');
  assert.equal(backdated.delta, 5);
  assert.deepEqual(byDate(res.data), [
    ['2026-03-10', 5, 5],
    ['2026-04-10', 10, 5],
    ['2026-05-10', 20, 10],
  ]);
  // Un check-in plus ancien que tout le reste (0 le 1er février) ne casse rien.
  res = await add(0, '2026-02-01');
  assert.deepEqual(byDate(res.data), [
    ['2026-02-01', 0, 0],
    ['2026-03-10', 5, 5],
    ['2026-04-10', 10, 5],
    ['2026-05-10', 20, 10],
  ]);
  assert.equal(objective(res.data).current, 20);
  assert.equal(objective(res.data).completedAt, '2026-05-10');

  // Un check-in antidaté intercalé sous la cible modifie les écarts sans rouvrir l'objectif.
  res = await add(3, '2026-04-20');
  assert.deepEqual(byDate(res.data), [
    ['2026-02-01', 0, 0],
    ['2026-03-10', 5, 5],
    ['2026-04-10', 10, 5],
    ['2026-04-20', 3, -7],
    ['2026-05-10', 20, 17],
  ]);
  assert.equal(objective(res.data).current, 20);
  assert.equal(objective(res.data).completedAt, '2026-05-10');

  // Un check-in plus récent que la cible la rouvre ; en le déplaçant avant la cible,
  // le suivi se referme tout seul.
  res = await add(5, '2026-06-01');
  const latest = res.data.checkins.at(-1);
  assert.equal(objective(res.data).current, 5);
  assert.equal(objective(res.data).completedAt, null);
  res = await api('PATCH', `/objectives/${id}/checkins/${latest.id}`, { body: { date: '2026-04-15' } });
  assert.equal(res.status, 200);
  assert.equal(objective(res.data).current, 20);
  assert.equal(objective(res.data).completedAt, '2026-05-10');
  assert.deepEqual(byDate(res.data), [
    ['2026-02-01', 0, 0],
    ['2026-03-10', 5, 5],
    ['2026-04-10', 10, 5],
    ['2026-04-15', 5, -5],
    ['2026-04-20', 3, -2],
    ['2026-05-10', 20, 17],
  ]);

  // Objectif « case » antidaté : la chronologie décide de l'état actuel.
  const check = (await api('POST', '/projects/p_course/objectives', { body: { title: 'Jalon', metric: 'check' } })).data.objectives.at(-1);
  const checkState = (data) => data.objectives.find((o) => o.id === check.id);
  const addCheck = (value, date) => api('POST', `/objectives/${check.id}/checkins`, { body: { value, date } });
  await addCheck(1, '2026-04-01');
  res = await addCheck(0, '2026-05-01');
  assert.equal(checkState(res.data).current, 0);
  res = await addCheck(1, '2026-03-01');
  assert.equal(checkState(res.data).current, 0);
  assert.equal(checkState(res.data).completedAt, null);
  const checkJournal = res.data.checkins.filter((c) => c.objectiveId === check.id);
  const deltas = Object.fromEntries(checkJournal.map((c) => [c.date, c.delta]));
  assert.deepEqual(deltas, { '2026-03-01': 1, '2026-04-01': 0, '2026-05-01': -1 });
  // En supprimant la réouverture du 1er mai, le jalon redevient terminé dès le 1er mars.
  const reopen = checkJournal.find((c) => c.date === '2026-05-01');
  res = await api('DELETE', `/objectives/${check.id}/checkins/${reopen.id}`);
  assert.equal(checkState(res.data).current, 1);
  assert.equal(checkState(res.data).completedAt, '2026-03-01');
  resetDb();
});

test('validation : dates réelles, échéances et années de projet', async () => {
  resetDb();
  const before = await getState();

  // Années de projet : bornées à 2000–2100 à la création et à la modification.
  for (const year of [1999, 2101, 2026.5, 'abc', null, '', true]) {
    const res = await api('POST', '/projects', { body: { title: 'Bornes', year } });
    assert.equal(res.status, 400, `année refusée à la création : ${JSON.stringify(year)}`);
    assert.match(res.data.error, /année/i);
  }
  assert.deepEqual(await getState(), before);
  const omitted = await api('POST', '/projects', { body: { title: 'Année courante' } });
  assert.equal(omitted.status, 201);
  const project = omitted.data.projects.at(-1);
  assert.equal(project.year, Number(TODAY.slice(0, 4)));
  for (const year of [1999, 2101, 2026.5, 'abc', null, '']) {
    const res = await api('PATCH', `/projects/${project.id}`, { body: { title: 'Ne doit pas changer', year } });
    assert.equal(res.status, 400, `année refusée à la modification : ${JSON.stringify(year)}`);
    assert.match(res.data.error, /année/i);
  }
  const patched = await api('PATCH', `/projects/${project.id}`, { body: { year: 2030 } });
  assert.equal(patched.status, 200);
  assert.equal(patched.data.projects.find((p) => p.id === project.id).year, 2030);
  assert.equal(patched.data.projects.find((p) => p.id === project.id).title, 'Année courante');

  // Check-ins : une date fournie doit exister au calendrier (pas de report silencieux).
  const objective = (await api('POST', `/projects/${project.id}/objectives`, { body: { title: 'Dates', metric: 'number', start: 0, target: 10 } })).data.objectives.at(-1);
  const add = (body) => api('POST', `/objectives/${objective.id}/checkins`, { body });
  const beforeDates = await getState();
  for (const date of ['2026-02-31', '2026-02-29', '2026-04-31', '2025-02-29', '2026-13-01', '2026-00-10', '2026-01-00', 'date-invalide', '2026-1-01']) {
    const res = await add({ value: 5, date });
    assert.equal(res.status, 400, `date refusée : ${date}`);
    assert.match(res.data.error, /date/i);
  }
  assert.deepEqual(await getState(), beforeDates);

  // Année bissextile, date vide (aujourd'hui) : acceptées.
  let res = await add({ value: 4, date: '2024-02-29' });
  assert.equal(res.status, 201);
  assert.equal(res.data.checkins.at(-1).date, '2024-02-29');
  res = await add({ value: 6, date: '' });
  assert.equal(res.status, 201);
  const latest = res.data.checkins.at(-1);
  assert.equal(latest.date, TODAY);
  assert.equal(res.data.objectives.find((o) => o.id === objective.id).current, 6);

  // Modification : mêmes règles strictes sur la date.
  for (const date of ['2026-02-30', '2026-02-31', '2026-04-31', '2025-02-29', '2026-13-40', '']) {
    const bad = await api('PATCH', `/objectives/${objective.id}/checkins/${latest.id}`, { body: { date } });
    assert.equal(bad.status, 400, `date modifiée refusée : ${date}`);
    assert.match(bad.data.error, /date/i);
  }
  res = await api('PATCH', `/objectives/${objective.id}/checkins/${latest.id}`, { body: { date: '2024-03-01' } });
  assert.equal(res.status, 200);
  assert.equal(res.data.checkins.find((c) => c.id === latest.id).date, '2024-03-01');

  // Échéances d'objectif : date réelle exigée, conservée si non fournie, effaçable avec ''.
  const objPost = (body) => api('POST', `/projects/${project.id}/objectives`, { body: { title: 'Échéance', metric: 'check', ...body } });
  for (const deadline of ['2026-02-31', '2026-04-31', '2025-02-29', '2026-13-01', 'pas-une-date']) {
    const bad = await objPost({ deadline });
    assert.equal(bad.status, 400, `échéance refusée : ${deadline}`);
    assert.match(bad.data.error, /échéance/i);
  }
  const withDeadline = await objPost({ deadline: '2024-02-29' });
  assert.equal(withDeadline.status, 201);
  const deadlineObjective = withDeadline.data.objectives.at(-1);
  assert.equal(deadlineObjective.deadline, '2024-02-29');
  const badDeadline = await api('PATCH', `/objectives/${deadlineObjective.id}`, { body: { title: 'Modifié', deadline: '2026-02-31' } });
  assert.equal(badDeadline.status, 400);
  assert.match(badDeadline.data.error, /échéance/i);
  const kept = await api('PATCH', `/objectives/${deadlineObjective.id}`, { body: { title: 'Modifié' } });
  assert.equal(kept.status, 200);
  const keptObjective = kept.data.objectives.find((o) => o.id === deadlineObjective.id);
  assert.equal(keptObjective.deadline, '2024-02-29');
  assert.equal(keptObjective.title, 'Modifié');
  const cleared = await api('PATCH', `/objectives/${deadlineObjective.id}`, { body: { deadline: '' } });
  assert.equal(cleared.status, 200);
  assert.equal(cleared.data.objectives.find((o) => o.id === deadlineObjective.id).deadline, '');

  // Import : les dates impossibles retombent sur les valeurs par défaut, les dates réelles sont gardées.
  const imported = await api('POST', '/import', {
    body: {
      projects: [{ id: 'p_bad', title: 'Import', year: 2027, createdAt: '2026-02-31' }],
      objectives: [{ id: 'o_bad', projectId: 'p_bad', title: 'Obj', metric: 'check', deadline: '2026-04-31', createdAt: '2025-02-29', completedAt: '2026-02-31' }],
      checkins: [{ id: 'c_bad', objectiveId: 'o_bad', value: 1, date: '2026-02-30' }],
    },
  });
  assert.equal(imported.status, 200);
  assert.equal(imported.data.projects[0].createdAt, TODAY);
  assert.equal(imported.data.objectives[0].deadline, '');
  assert.equal(imported.data.objectives[0].createdAt, TODAY);
  assert.equal(imported.data.objectives[0].completedAt, null);
  assert.equal(imported.data.checkins[0].date, TODAY);
  const importedLeap = await api('POST', '/import', {
    body: {
      projects: [{ id: 'p_ok', title: 'Import bissextile', year: 2027, createdAt: '2024-02-29' }],
      objectives: [{ id: 'o_ok', projectId: 'p_ok', title: 'Obj', metric: 'check', deadline: '2024-02-29', createdAt: '2024-02-29', completedAt: '2024-02-29' }],
      checkins: [{ id: 'c_ok', objectiveId: 'o_ok', value: 1, date: '2024-02-29' }],
    },
  });
  assert.equal(importedLeap.status, 200);
  assert.equal(importedLeap.data.projects[0].createdAt, '2024-02-29');
  assert.equal(importedLeap.data.objectives[0].deadline, '2024-02-29');
  assert.equal(importedLeap.data.objectives[0].completedAt, '2024-02-29');
  assert.equal(importedLeap.data.checkins[0].date, '2024-02-29');
  resetDb();
});

test('reconduction d’un projet : copie, objectifs remis au départ, échéances décalées, sans check-ins', async () => {
  resetDb();
  const before = await getState();
  const source = before.projects.find((p) => p.id === 'p_course');
  const sourceObjectives = before.objectives.filter((o) => o.projectId === source.id);
  const sourceCheckinCount = before.checkins.filter((c) => c.projectId === source.id).length;
  assert.ok(sourceObjectives.length >= 3 && sourceCheckinCount > 0);

  // Reconduction par défaut : année suivante.
  let res = await api('POST', `/projects/${source.id}/duplicate`);
  assert.equal(res.status, 201);
  const copy = res.data.projects.at(-1);
  assert.notEqual(copy.id, source.id);
  assert.equal(copy.title, source.title);
  assert.equal(copy.description, source.description);
  assert.equal(copy.category, source.category);
  assert.equal(copy.art, source.art);
  assert.equal(copy.status, 'active');
  assert.equal(copy.year, source.year + 1);
  assert.equal(copy.createdAt, TODAY);
  assert.equal(res.data.projects.length, before.projects.length + 1);

  const copied = res.data.objectives.filter((o) => o.projectId === copy.id);
  assert.equal(copied.length, sourceObjectives.length);
  for (const original of sourceObjectives) {
    const clone = copied.find((o) => o.title === original.title);
    assert.ok(clone, `objectif copié : ${original.title}`);
    assert.notEqual(clone.id, original.id);
    assert.equal(clone.description, original.description);
    assert.equal(clone.metric, original.metric);
    assert.equal(clone.unit, original.unit);
    assert.equal(clone.start, original.start);
    assert.equal(clone.target, original.target);
    assert.equal(clone.current, original.metric === 'check' ? 0 : original.start);
    assert.equal(clone.completedAt, null);
    assert.equal(clone.createdAt, TODAY);
    assert.equal(clone.deadline, original.deadline ? `${Number(original.deadline.slice(0, 4)) + 1}${original.deadline.slice(4)}` : '');
  }
  // Aucun check-in copié, et l'original reste intact.
  const cloneIds = new Set(copied.map((o) => o.id));
  assert.equal(res.data.checkins.filter((c) => cloneIds.has(c.objectiveId)).length, 0);
  assert.deepEqual(res.data.checkins, before.checkins);
  assert.deepEqual(res.data.projects.slice(0, -1), before.projects);
  assert.deepEqual(res.data.objectives.filter((o) => !cloneIds.has(o.id)), before.objectives);

  // Année cible explicite : les échéances sont décalées d'autant.
  const livres = before.projects.find((p) => p.id === 'p_livres');
  const livreObjective = before.objectives.find((o) => o.projectId === livres.id && o.deadline);
  res = await api('POST', `/projects/${livres.id}/duplicate`, { body: { year: YEAR + 3 } });
  assert.equal(res.status, 201);
  const copy3 = res.data.projects.at(-1);
  assert.equal(copy3.year, YEAR + 3);
  const cloneLivre = res.data.objectives.find((o) => o.projectId === copy3.id && o.title === livreObjective.title);
  assert.equal(cloneLivre.deadline, `${Number(livreObjective.deadline.slice(0, 4)) + 3}${livreObjective.deadline.slice(4)}`);
  // Le 29 février devient le 28 février vers une année non bissextile.
  const leap = (await api('POST', '/projects', { body: { title: 'Année bissextile', year: 2028 } })).data.projects.at(-1);
  const leapDeadline = (await api('POST', `/projects/${leap.id}/objectives`, { body: { title: 'Échéance', metric: 'check', deadline: '2028-02-29' } })).data.objectives.at(-1);
  res = await api('POST', `/projects/${leap.id}/duplicate`, { body: { year: 2029 } });
  assert.equal(res.status, 201);
  assert.equal(res.data.objectives.find((o) => o.title === 'Échéance' && o.projectId === res.data.projects.at(-1).id).deadline, '2029-02-28');
  assert.equal(leapDeadline.deadline, '2028-02-29');

  // Projet sans objectif : copie simple.
  const bare = (await api('POST', '/projects', { body: { title: 'Projet vide', year: YEAR } })).data.projects.at(-1);
  res = await api('POST', `/projects/${bare.id}/duplicate`, { body: { year: YEAR + 2 } });
  assert.equal(res.status, 201);
  const bareCopy = res.data.projects.at(-1);
  assert.equal(bareCopy.title, 'Projet vide');
  assert.equal(bareCopy.year, YEAR + 2);
  assert.equal(res.data.objectives.filter((o) => o.projectId === bareCopy.id).length, 0);

  // Erreurs : projet inconnu, années invalides — sans rien modifier.
  const snapshot = await getState();
  assert.equal((await api('POST', '/projects/inconnu/duplicate', { body: { year: YEAR + 1 } })).status, 404);
  for (const year of ['abc', 1999, 2101, 2026.5, null, '']) {
    const bad = await api('POST', `/projects/${source.id}/duplicate`, { body: { year } });
    assert.equal(bad.status, 400, `année refusée : ${JSON.stringify(year)}`);
    assert.match(bad.data.error, /année/i);
  }
  assert.deepEqual(await getState(), snapshot);
});

/* --------------------------- Sauvegarde (export/import) ---------------------- */

test('objectif à la baisse : cible sous le départ, check-ins, suppression et import', async () => {
  resetDb();
  const created = await api('POST', '/projects/p_course/objectives', {
    body: { title: 'Perdre du poids', metric: 'number', start: 85, target: 75, unit: 'kg' },
  });
  assert.equal(created.status, 201);
  const id = created.data.objectives.at(-1).id;
  const post = (body) => api('POST', `/objectives/${id}/checkins`, { body });
  const current = (data) => data.objectives.find((o) => o.id === id);

  assert.equal(current(created.data).current, 85);
  // Interdit de monter au-dessus du point de départ quand la cible est plus basse.
  assert.match((await post({ value: 86 })).data.error, /supérieure au point de départ/);

  let res = await post({ value: 82, date: '2026-03-01' });
  assert.equal(res.status, 201);
  assert.equal(res.data.checkins.at(-1).delta, -3);
  assert.equal(current(res.data).current, 82);
  assert.equal(current(res.data).completedAt, null);

  res = await post({ value: 75, date: '2026-04-01' });
  assert.equal(res.data.checkins.at(-1).delta, -7);
  assert.equal(current(res.data).current, 75);
  assert.equal(current(res.data).completedAt, '2026-04-01');

  // Remonter au-dessus de la cible rouvre l'objectif.
  res = await post({ value: 78, date: '2026-05-01' });
  assert.equal(res.data.checkins.at(-1).delta, 3);
  assert.equal(current(res.data).completedAt, null);

  // Supprimer le check-in à 75 recalcule les écarts restants.
  const targetCheckin = res.data.checkins.filter((c) => c.objectiveId === id).find((c) => c.value === 75);
  res = await api('DELETE', `/objectives/${id}/checkins/${targetCheckin.id}`);
  assert.equal(res.status, 200);
  const remaining = res.data.checkins.filter((c) => c.objectiveId === id);
  assert.deepEqual(remaining.map((c) => c.value), [82, 78]);
  assert.deepEqual(remaining.map((c) => c.delta), [-3, -4]);
  assert.equal(current(res.data).current, 78);

  // Changer de cadre : la valeur actuelle reste tant qu'elle est derrière le départ...
  res = await api('PATCH', `/objectives/${id}`, { body: { start: 85, target: 80 } });
  assert.equal(current(res.data).current, 78);
  // ... et elle est ramenée au départ si le nouveau cadre la dépasse.
  res = await api('PATCH', `/objectives/${id}`, { body: { start: 70, target: 60 } });
  assert.equal(current(res.data).start, 70);
  assert.equal(current(res.data).current, 70);

  // Import : un objectif à la baisse borne la valeur actuelle par le départ (et non par 0).
  const imported = await api('POST', '/import', {
    body: {
      projects: [{ id: 'pb', title: 'Baisse' }],
      objectives: [{ id: 'ob', projectId: 'pb', title: 'Baisse', metric: 'number', start: 80, target: 70, current: 90, unit: 'kg' }],
      checkins: [],
    },
  });
  assert.equal(imported.status, 200);
  assert.equal(imported.data.objectives[0].current, 80);
  assert.equal(imported.data.objectives[0].target, 70);
  resetDb();
});

test('export : en-tête de téléchargement et contenu complet', async () => {
  resetDb();
  const res = await api('GET', '/export');
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-disposition') ?? '', /attachment; filename="planit-sauvegarde-\d{4}-\d{2}-\d{2}\.json"/);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.equal(res.data.app, 'PlanIt');
  assert.equal(res.data.version, 1);
  assert.ok(!Number.isNaN(Date.parse(res.data.exportedAt)));
  assert.equal(res.data.projects.length, 4);
  assert.equal(res.data.objectives.length, 13);
  assert.equal(res.data.checkins.length, 45);
});

test('import : aller-retour fidèle avec l’export', async () => {
  resetDb();
  const exported = (await api('GET', '/export')).data;
  const backup = { projects: exported.projects, objectives: exported.objectives, checkins: exported.checkins };

  const res = await api('POST', '/import', { body: exported });
  assert.equal(res.status, 200);
  assert.deepEqual(res.data, backup);
  assert.deepEqual(await getState(), backup);
});

test('import : fichiers invalides refusés sans toucher aux données', async () => {
  resetDb();
  const before = await getState();
  const project = { id: 'p1', title: 'Projet' };
  const objective = { id: 'o1', projectId: 'p1', title: 'Objectif', metric: 'number', start: 0, target: 10 };
  const cases = [
    [{}, /Sauvegarde incomplète/],
    [[], /pas une sauvegarde/],
    [{ projects: [], objectives: [] }, /Sauvegarde incomplète/],
    [{ projects: [project, { ...project, title: 'Doublon' }], objectives: [], checkins: [] }, /partagent l'identifiant/],
    [{ projects: [{ id: 'p1', title: '  ' }], objectives: [], checkins: [] }, /pas de titre/],
    [{ projects: [project], objectives: [{ ...objective, projectId: 'absent' }], checkins: [] }, /projet absent/],
    [{ projects: [project], objectives: [{ ...objective, metric: 'magique' }], checkins: [] }, /type de suivi inconnu/],
    [{ projects: [project], objectives: [{ ...objective, start: 5, target: 5 }], checkins: [] }, /cible invalides/],
    [{ projects: [project], objectives: [{ ...objective, metric: 'percent', start: 120 }], checkins: [] }, /pourcentage de départ/],
    [{ projects: [project], objectives: [objective, { ...objective, title: 'Bis' }], checkins: [] }, /partagent l'identifiant/],
    [{ projects: [project], objectives: [objective], checkins: [{ id: 'c1', objectiveId: 'absent', value: 3 }] }, /objectif absent/],
    [{ projects: [project], objectives: [objective], checkins: [{ id: 'c1', objectiveId: 'o1', value: 'abc' }] }, /valeur invalide/],
  ];
  for (const [body, pattern] of cases) {
    const res = await api('POST', '/import', { body });
    assert.equal(res.status, 400, `aurait dû refuser : ${JSON.stringify(body).slice(0, 90)}`);
    assert.match(res.data.error, pattern);
  }

  // Trop volumineux (limites métier)
  const tooMany = { projects: Array.from({ length: 101 }, (_, i) => ({ id: `p${i}`, title: `Projet ${i}` })), objectives: [], checkins: [] };
  const limited = await api('POST', '/import', { body: tooMany });
  assert.equal(limited.status, 400);
  assert.match(limited.data.error, /trop volumineuse/);

  // JSON mal formé et corps démesuré
  const broken = await api('POST', '/import', { raw: '{ pas du json' });
  assert.equal(broken.status, 400);
  assert.match(broken.data.error, /JSON valide/);
  const huge = await api('POST', '/import', { raw: `{"x":"${'a'.repeat(1_100_000)}"}` });
  assert.equal(huge.status, 413);
  assert.match(huge.data.error, /trop volumineux/);

  assert.deepEqual(await getState(), before);
});

test('import : sauvegarde minimale complétée proprement', async () => {
  resetDb();
  const minimal = {
    projects: [{ id: 'pa', title: 'Projet manuel', year: 2027 }],
    objectives: [
      { id: 'oa', projectId: 'pa', title: 'Lire', metric: 'number', start: 0, target: 10, current: 4, unit: 'livres' },
      { id: 'ob', projectId: 'pa', title: 'Jalon', metric: 'check', current: 9 },
      { id: 'oc', projectId: 'pa', title: 'Avancer', metric: 'percent', start: 30, current: 150 },
    ],
    checkins: [{ id: 'ca', objectiveId: 'oa', value: 4, date: '2026-12-30' }],
  };
  const res = await api('POST', '/import', { body: minimal });
  assert.equal(res.status, 200);
  const [p] = res.data.projects;
  const [oa, ob, oc] = res.data.objectives;
  const [ca] = res.data.checkins;

  assert.deepEqual(p, {
    id: 'pa',
    title: 'Projet manuel',
    description: '',
    category: 'Autre',
    status: 'active',
    year: 2027,
    art: 'coil',
    createdAt: TODAY,
  });
  assert.equal(oa.current, 4);
  assert.equal(oa.unit, 'livres');
  assert.equal(oa.deadline, '');
  assert.deepEqual([ob.start, ob.target, ob.current, ob.unit], [0, 1, 1, '']);
  assert.deepEqual([oc.start, oc.target, oc.current, oc.unit], [30, 100, 100, '%']);
  assert.equal(ca.projectId, 'pa');
  assert.equal(ca.objectiveId, 'oa');
  assert.equal(ca.date, '2026-12-30');
  assert.equal(ca.note, '');

  // L'import remplace bien tout le contenu précédent.
  const state = await getState();
  assert.equal(state.projects.length, 1);
  assert.equal(state.projects[0].id, 'pa');
});
