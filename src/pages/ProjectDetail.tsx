import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useApp } from '../store';
import { useToast } from '../toast';
import type { Objective, ProjectStatus } from '../types';
import {
  deadlineLabel,
  deltaIsProgress,
  fmt,
  fmtDate,
  fmtValue,
  objectiveProgress,
  objectiveStatus,
  pct,
  projectStats,
} from '../lib';
import { ArtDraw } from '../components/ArtDraw';
import { TrackList } from '../components/TrackList';
import { ObjectiveDialog } from '../components/ObjectiveDialog';
import { ProjectDialog } from '../components/ProjectDialog';
import { ArrowLeft, Plus } from '../icons';

const STATUS_TAG: Record<ProjectStatus, string> = {
  active: 'En cours',
  paused: 'En pause',
  done: 'Terminé',
};

export function ProjectDetail() {
  const { id } = useParams<{ id: string }>();
  const { state, deleteProject } = useApp();
  const { push } = useToast();
  const navigate = useNavigate();

  const [editProjectOpen, setEditProjectOpen] = useState(false);
  const [objOpen, setObjOpen] = useState(false);
  const [editingObjective, setEditingObjective] = useState<Objective | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  const project = state.projects.find((p) => p.id === id);

  const objectives = useMemo(
    () => state.objectives.filter((o) => o.projectId === id),
    [state.objectives, id],
  );
  const checkinCount = useMemo(
    () => state.checkins.filter((c) => c.projectId === id).length,
    [state.checkins, id],
  );
  const journal = useMemo(
    () =>
      state.checkins
        .filter((c) => c.projectId === id)
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
        .slice(0, 8),
    [state.checkins, id],
  );

  if (!project) {
    return (
      <div className="empty">
        <p className="empty__title">Ce projet est introuvable.</p>
        <p>Il a peut-être été supprimé, ou le lien n'est plus à jour.</p>
        <Link className="btn" to="/projets">
          <ArrowLeft width={16} height={16} /> Retour aux projets
        </Link>
      </div>
    );
  }

  const stats = projectStats(project.id, state.objectives);
  const live = objectives
    .filter((o) => objectiveProgress(o) < 1)
    .sort((a, b) => (a.deadline || '9999').localeCompare(b.deadline || '9999'))[0];
  const sortedObjectives = [...objectives].sort((a, b) => {
    const pa = objectiveProgress(a) >= 1 ? 1 : 0;
    const pb = objectiveProgress(b) >= 1 ? 1 : 0;
    return pa - pb || (a.deadline || '9999').localeCompare(b.deadline || '9999');
  });

  async function handleDelete() {
    if (!project) return;
    setBusy(true);
    try {
      await deleteProject(project.id);
      push('Projet supprimé avec ses objectifs et son journal.');
      navigate('/projets');
    } catch (err) {
      push(err instanceof Error ? err.message : 'Suppression impossible.', 'error');
      setBusy(false);
    }
  }

  return (
    <>
      <Link className="back-link" to="/projets">
        <ArrowLeft width={16} height={16} /> Tous les projets
      </Link>

      <header className="project-hero">
        <div className="project-hero__copy">
          <p className="kicker">
            {project.category} · Revue {project.year} · {STATUS_TAG[project.status]}
          </p>
          <h1 className="display project-hero__title">{project.title}</h1>
          <p className="lead">
            {project.description || "Pas encore de description. Ajoute-en une pour te rappeler pourquoi ce projet compte."}
          </p>

          <div className="project-hero__actions">
            <button
              type="button"
              className="btn"
              onClick={() => {
                setEditingObjective(null);
                setObjOpen(true);
              }}
            >
              <Plus width={16} height={16} /> Ajouter un objectif
            </button>
            <button type="button" className="btn btn--ghost" onClick={() => setEditProjectOpen(true)}>
              Modifier le projet
            </button>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => setConfirmDelete(true)}
              aria-expanded={confirmDelete}
            >
              Supprimer
            </button>
          </div>

          {confirmDelete ? (
            <div className="confirm panel-confirm" role="alertdialog" aria-label="Confirmer la suppression">
              <p>
                Supprimer <strong>{project.title}</strong> efface aussi ses {objectives.length} objectif
                {objectives.length > 1 ? 's' : ''} et tout leur journal. C'est définitif.
              </p>
              <div className="confirm__actions">
                <button type="button" className="btn btn--danger btn--sm" onClick={() => void handleDelete()} disabled={busy}>
                  {busy ? 'Suppression…' : 'Oui, supprimer le projet'}
                </button>
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => setConfirmDelete(false)}>
                  Annuler
                </button>
              </div>
            </div>
          ) : null}
        </div>

        <aside className="project-hero__card" aria-label="Résumé du projet">
          <div className="project-hero__art">
            <ArtDraw kind={project.art} />
          </div>
          <div className="project-hero__stats">
            <div className="project-hero__main">
              <strong>{pct(stats.progress)}</strong>
              <span>Avancement moyen</span>
            </div>
            <dl className="project-hero__facts">
              <div>
                <dt>Objectifs</dt>
                <dd>
                  {stats.done} / {stats.total} terminés
                </dd>
              </div>
              <div>
                <dt>En retard</dt>
                <dd>{stats.late}</dd>
              </div>
              <div>
                <dt>Check-ins</dt>
                <dd>{checkinCount}</dd>
              </div>
              <div>
                <dt>Prochaine étape</dt>
                <dd>
                  {live
                    ? `${live.title} · ${deadlineLabel(live.deadline)}`
                    : objectives.length
                      ? 'Tout est terminé.'
                      : 'Ajoute un objectif.'}
                </dd>
              </div>
            </dl>
          </div>
        </aside>
      </header>

      <section className="section" aria-labelledby="project-objectives-title">
        <div className="section-head">
          <div>
            <p className="kicker">Objectifs · {objectives.length}</p>
            <h2 className="section-title" id="project-objectives-title">
              Ce que tu mesures ici.
            </h2>
          </div>
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={() => {
              setEditingObjective(null);
              setObjOpen(true);
            }}
          >
            <Plus width={15} height={15} /> Nouvel objectif
          </button>
        </div>

        <TrackList
          objectives={sortedObjectives}
          showProject={false}
          onEdit={(o) => {
            setEditingObjective(o);
            setObjOpen(true);
          }}
          empty={
            <div className="empty">
              <p className="empty__title">Ce projet n'a pas encore d'objectif.</p>
              <p>
                Découpe-le en résultats mesurables : une cible, une unité, une échéance. Le suivi
                fera le reste.
              </p>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setEditingObjective(null);
                  setObjOpen(true);
                }}
              >
                <Plus width={16} height={16} /> Ajouter le premier objectif
              </button>
            </div>
          }
        />
      </section>

      <section className="section" aria-labelledby="project-journal-title">
        <div className="section-head">
          <div>
            <p className="kicker">Journal du projet</p>
            <h2 className="section-title" id="project-journal-title">
              Les derniers check-ins.
            </h2>
          </div>
        </div>

        {journal.length ? (
          <ul className="journal-list">
            {journal.map((c) => {
              const objective = state.objectives.find((o) => o.id === c.objectiveId);
              return (
                <li key={c.id} className="journal-item">
                  <span className="journal-item__date">{fmtDate(c.date, true)}</span>
                  <div className="journal-item__body">
                    <p className="journal-item__title">
                      {objective ? objective.title : 'Objectif supprimé'}
                    </p>
                    {c.note ? <p className="journal-item__note">{c.note}</p> : null}
                  </div>
                  <span className="journal-item__value">
                    {objective?.metric === 'check'
                      ? c.value >= 1
                        ? 'Terminé'
                        : 'Rouvert'
                      : fmtValue(c.value, objective?.unit ?? '')}
                    {objective && objective.metric !== 'check' && c.delta !== 0 ? (
                      <em className={objective && deltaIsProgress(c.delta, objective) ? 'delta delta--up' : 'delta delta--down'}>
                        {c.delta > 0 ? '+' : '−'}
                        {fmt(Math.abs(c.delta))}
                      </em>
                    ) : null}
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="muted">
            Aucun check-in pour l'instant. Ouvre un objectif ci-dessus et note ta première avancée.
          </p>
        )}

        {objectives.length > 0 && objectives.some((o) => objectiveStatus(o) === 'late') ? (
          <p className="section-note">
            Certains objectifs ont dépassé leur échéance. Ouvre-les pour décider : prolonger, ajuster
            la cible ou les clôturer.
          </p>
        ) : null}
      </section>

      <ProjectDialog
        open={editProjectOpen}
        onClose={() => setEditProjectOpen(false)}
        project={project}
      />
      <ObjectiveDialog
        open={objOpen}
        onClose={() => {
          setObjOpen(false);
          setEditingObjective(null);
        }}
        objective={editingObjective}
        projectId={project.id}
      />
    </>
  );
}
