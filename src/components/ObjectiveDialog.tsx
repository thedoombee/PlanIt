import { useEffect, useState, type FormEvent } from 'react';
import type { Metric, Objective } from '../types';
import { useApp } from '../store';
import { useToast } from '../toast';
import { Modal } from './Modal';

interface Props {
  open: boolean;
  onClose: () => void;
  objective?: Objective | null;
  projectId?: string;
  /** Année dont les projets sont proposés (un objectif se rattache à un projet de l'année affichée). */
  year: number;
}

const METRICS: { value: Metric; label: string; hint: string }[] = [
  { value: 'number', label: 'Nombre', hint: 'Une quantité qui monte ou qui baisse : kilomètres, livres, kilos…' },
  { value: 'percent', label: 'Pourcentage', hint: 'Un avancement de 0 à 100 %. La cible est toujours 100.' },
  { value: 'check', label: 'Case', hint: 'Une seule fois : fait ou pas encore. Idéal pour un jalon.' },
];

const UNIT_SUGGESTIONS = ['km', 'livres', 'pages', 'heures', 'séances', 'prospects', 'clients', '€', 'mots'];

export function ObjectiveDialog({ open, onClose, objective, projectId, year }: Props) {
  const { state, createObjective, updateObjective } = useApp();
  const { push } = useToast();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [metric, setMetric] = useState<Metric>('number');
  const [unit, setUnit] = useState('');
  const [start, setStart] = useState('0');
  const [target, setTarget] = useState('100');
  const [deadline, setDeadline] = useState('');
  const [selectedProject, setSelectedProject] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setTitle(objective?.title ?? '');
    setDescription(objective?.description ?? '');
    setMetric(objective?.metric ?? 'number');
    setUnit(objective?.unit ?? '');
    setStart(String(objective?.start ?? 0));
    setTarget(String(objective?.target ?? 100));
    setDeadline(objective?.deadline ?? '');
    const yearProjects = state.projects.filter((p) => p.year === year);
    const preferred =
      projectId && yearProjects.some((p) => p.id === projectId) ? projectId : yearProjects[0]?.id;
    setSelectedProject(objective?.projectId ?? preferred ?? '');
    setError('');
    setBusy(false);
  }, [open, objective, projectId, state.projects, year]);

  const yearProjects = state.projects.filter((p) => p.year === year);
  const hint = METRICS.find((m) => m.value === metric)?.hint ?? '';
  const project = state.projects.find((p) => p.id === (objective?.projectId ?? selectedProject));
  const numericStart = Number(start);
  const numericTarget = Number(target);
  const descending =
    metric === 'number' && Number.isFinite(numericStart) && Number.isFinite(numericTarget) && numericTarget < numericStart;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) {
      setError("Donne un titre à l'objectif.");
      return;
    }
    const pid = objective?.projectId ?? selectedProject;
    if (!pid) {
      setError('Choisis un projet.');
      return;
    }
    const startNum = metric === 'percent' ? Number(start || 0) : metric === 'check' ? 0 : Number(start);
    const targetNum = metric === 'percent' ? 100 : metric === 'check' ? 1 : Number(target);
    if (metric !== 'check') {
      if (!Number.isFinite(startNum) || !Number.isFinite(targetNum)) {
        setError('Le départ et la cible doivent être des nombres.');
        return;
      }
      if (targetNum === startNum) {
        setError('La cible doit être différente du départ.');
        return;
      }
      if (metric === 'percent' && (startNum < 0 || startNum > 100)) {
        setError('Le pourcentage de départ doit être entre 0 et 100.');
        return;
      }
    }
    setBusy(true);
    setError('');
    const payload = {
      title: title.trim(),
      description: description.trim(),
      metric,
      unit: metric === 'percent' ? '%' : metric === 'check' ? '' : unit.trim(),
      start: startNum,
      target: targetNum,
      deadline,
    };
    try {
      if (objective) {
        await updateObjective(objective.id, payload);
        push('Objectif mis à jour.');
      } else {
        await createObjective(pid, payload);
        push('Objectif ajouté. Le suivi peut commencer.');
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible d’enregistrer l’objectif.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={objective ? "Modifier l'objectif" : 'Nouvel objectif'}
      intro={
        objective
          ? 'La valeur actuelle se met à jour avec les check-ins, pas ici.'
          : 'Un objectif se mesure. Choisis une cible et une échéance pour pouvoir suivre où tu en es.'
      }
      wide
    >
      <form className="form" onSubmit={onSubmit}>
        <label className="field">
          <span className="field__label">Titre de l'objectif</span>
          <input
            className="input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ex. Courir 10 km sans m'arrêter"
            maxLength={100}
            required
          />
        </label>

        <label className="field">
          <span className="field__label">Précision (facultatif)</span>
          <textarea
            className="input input--area"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Le rythme, la méthode, ce qui compte vraiment."
            rows={2}
            maxLength={240}
          />
        </label>

        {!objective ? (
          <label className="field">
            <span className="field__label">Projet</span>
            <select
              className="input"
              value={selectedProject}
              onChange={(e) => setSelectedProject(e.target.value)}
            >
              {yearProjects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <p className="form__context">
            Projet : <strong>{project?.title ?? '—'}</strong>
          </p>
        )}

        <fieldset className="field metric-field">
          <legend className="field__label">Comment le suivre ?</legend>
          <div className="metric-picks" role="radiogroup" aria-label="Type de suivi">
            {METRICS.map((m) => (
              <button
                key={m.value}
                type="button"
                role="radio"
                aria-checked={metric === m.value}
                className={`metric-pick ${metric === m.value ? 'is-active' : ''}`}
                onClick={() => setMetric(m.value)}
              >
                {m.label}
              </button>
            ))}
          </div>
          <p className="field__hint">{hint}</p>
        </fieldset>

        {metric !== 'check' ? (
          <div className="form__row">
            <label className="field">
              <span className="field__label">{metric === 'percent' ? 'Départ (%)' : 'Point de départ'}</span>
              <input
                className="input"
                type="number"
                step="any"
                value={start}
                onChange={(e) => setStart(e.target.value)}
                required
              />
            </label>
            {metric === 'number' ? (
              <>
                <label className="field">
                  <span className="field__label">Cible</span>
                  <input
                    className="input"
                    type="number"
                    step="any"
                    value={target}
                    onChange={(e) => setTarget(e.target.value)}
                    required
                  />
                  {descending ? (
                    <span className="field__hint">Objectif à la baisse : la cible est sous le départ.</span>
                  ) : null}
                </label>
                <label className="field">
                  <span className="field__label">Unité</span>
                  <input
                    className="input"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    placeholder="km, livres, €…"
                    list="unit-suggestions"
                    maxLength={20}
                  />
                  <datalist id="unit-suggestions">
                    {UNIT_SUGGESTIONS.map((u) => (
                      <option key={u} value={u} />
                    ))}
                  </datalist>
                </label>
              </>
            ) : (
              <div className="field">
                <span className="field__label">Cible</span>
                <div className="input input--static">100 %</div>
              </div>
            )}
          </div>
        ) : null}

        <label className="field field--half">
          <span className="field__label">Échéance (facultatif)</span>
          <input
            className="input"
            type="date"
            value={deadline}
            onChange={(e) => setDeadline(e.target.value)}
          />
          <span className="field__hint">Laisse vide si l'objectif court sur toute l'année.</span>
        </label>

        {error ? <p className="form__error">{error}</p> : null}

        <div className="form__actions">
          <button type="button" className="btn btn--ghost" onClick={onClose} disabled={busy}>
            Annuler
          </button>
          <button type="submit" className="btn" disabled={busy || (!objective && !state.projects.length)}>
            {busy ? 'Enregistrement…' : objective ? 'Enregistrer' : "Ajouter l'objectif"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
