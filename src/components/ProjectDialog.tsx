import { useEffect, useState, type FormEvent } from 'react';
import { CATEGORIES, type Project, type ProjectStatus } from '../types';
import { useApp, useYear } from '../store';
import { useToast } from '../toast';
import { Modal } from './Modal';

interface Props {
  open: boolean;
  onClose: () => void;
  project?: Project | null;
}

const STATUS_OPTIONS: { value: ProjectStatus; label: string }[] = [
  { value: 'active', label: 'En cours' },
  { value: 'paused', label: 'En pause' },
  { value: 'done', label: 'Terminé' },
];

export function ProjectDialog({ open, onClose, project }: Props) {
  const { createProject, updateProject } = useApp();
  const { year } = useYear();
  const { push } = useToast();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Santé');
  const [status, setStatus] = useState<ProjectStatus>('active');
  const [projectYear, setProjectYear] = useState(String(year));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setTitle(project?.title ?? '');
    setDescription(project?.description ?? '');
    setCategory(project?.category ?? 'Autre');
    setStatus(project?.status ?? 'active');
    setProjectYear(String(project?.year ?? year));
    setError('');
    setBusy(false);
  }, [open, project, year]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) {
      setError('Donne un titre au projet.');
      return;
    }
    const nextYear = Number(projectYear);
    if (projectYear.trim() === '' || !Number.isInteger(nextYear) || nextYear < 2000 || nextYear > 2100) {
      setError('Choisis une année entre 2000 et 2100.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const payload = {
        title: title.trim(),
        description: description.trim(),
        category,
        status,
        year: nextYear,
      };
      if (project) {
        await updateProject(project.id, payload);
        push('Projet mis à jour.');
      } else {
        await createProject(payload);
        push('Projet créé. Ajoute-lui un premier objectif.');
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible d’enregistrer le projet.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={project ? 'Modifier le projet' : 'Nouveau projet'}
      intro={
        project
          ? 'Ajuste le cadre. Les objectifs et les check-ins du projet restent intacts.'
          : 'Un projet regroupe les objectifs qui vont dans la même direction.'
      }
    >
      <form className="form" onSubmit={onSubmit} noValidate>
        <label className="field">
          <span className="field__label">Titre du projet</span>
          <input
            className="input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ex. Courir 10 km"
            maxLength={80}
            required
          />
        </label>

        <label className="field">
          <span className="field__label">En une phrase</span>
          <textarea
            className="input input--area"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Ce que tu veux obtenir, et pourquoi ça compte."
            rows={3}
            maxLength={280}
          />
        </label>

        <div className="form__row">
          <label className="field">
            <span className="field__label">Catégorie</span>
            <select className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="field__label">Statut</span>
            <select
              className="input"
              value={status}
              onChange={(e) => setStatus(e.target.value as ProjectStatus)}
            >
              {STATUS_OPTIONS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="field__label">Année</span>
            <input
              className="input"
              type="number"
              min={2000}
              max={2100}
              step={1}
              required
              value={projectYear}
              onChange={(e) => setProjectYear(e.target.value)}
            />
          </label>
        </div>

        {error ? <p className="form__error">{error}</p> : null}

        <div className="form__actions">
          <button type="button" className="btn btn--ghost" onClick={onClose} disabled={busy}>
            Annuler
          </button>
          <button type="submit" className="btn" disabled={busy}>
            {busy ? 'Enregistrement…' : project ? 'Enregistrer' : 'Créer le projet'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
