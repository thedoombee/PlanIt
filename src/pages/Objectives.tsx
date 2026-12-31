import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp, useYear } from '../store';
import type { Objective, ObjStatus } from '../types';
import { daysUntil, objectiveStatus } from '../lib';
import { TrackList } from '../components/TrackList';
import { ObjectiveDialog } from '../components/ObjectiveDialog';
import { ArrowUpRight, Plus } from '../icons';

const STATUS_FILTERS: { value: 'all' | ObjStatus; label: string }[] = [
  { value: 'all', label: 'Tous' },
  { value: 'active', label: 'En cours' },
  { value: 'soon', label: 'Échéance proche' },
  { value: 'late', label: 'En retard' },
  { value: 'done', label: 'Terminés' },
];

function rank(o: Objective) {
  const s = objectiveStatus(o);
  const order: Record<ObjStatus, number> = { late: 0, soon: 1, active: 2, done: 3 };
  return order[s] * 100000 + (daysUntil(o.deadline) ?? 99999);
}

export function Objectives() {
  const { state } = useApp();
  const { year } = useYear();
  const [projectFilter, setProjectFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | ObjStatus>('all');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Objective | null>(null);

  const projects = useMemo(
    () => state.projects.filter((p) => p.year === year).sort((a, b) => a.title.localeCompare(b.title)),
    [state.projects, year],
  );

  const scoped = useMemo(() => {
    const ids = new Set(projects.map((p) => p.id));
    const all = state.objectives.filter((o) => ids.has(o.projectId));
    return projectFilter === 'all' ? all : all.filter((o) => o.projectId === projectFilter);
  }, [state.objectives, projects, projectFilter]);

  const visible = useMemo(
    () =>
      [...scoped]
        .filter((o) => statusFilter === 'all' || objectiveStatus(o) === statusFilter)
        .sort((a, b) => rank(a) - rank(b)),
    [scoped, statusFilter],
  );

  const countStatus = (status: 'all' | ObjStatus) =>
    status === 'all' ? scoped.length : scoped.filter((o) => objectiveStatus(o) === status).length;

  function openCreate() {
    setEditing(null);
    setDialogOpen(true);
  }

  return (
    <>
      <header className="page-head">
        <div>
          <p className="kicker">Objectifs · {year}</p>
          <h1 className="display">Tous tes objectifs.</h1>
          <p className="lead">
            Une seule liste pour garder le cap : ce qui avance, ce qui presse et ce qui est déjà
            bouclé. Ouvre une ligne pour faire un check-in.
          </p>
        </div>
        {state.projects.length ? (
          <button type="button" className="btn" onClick={openCreate}>
            <Plus width={16} height={16} /> Nouvel objectif
          </button>
        ) : null}
      </header>

      {projects.length === 0 ? (
        <div className="empty">
          <p className="empty__title">Aucun objectif pour {year}.</p>
          <p>
            Les objectifs vivent dans les projets. Crée d'abord un projet pour cette année, puis
            ajoute-lui ses objectifs.
          </p>
          <Link className="btn" to="/projets">
            Aller aux projets <ArrowUpRight width={16} height={16} />
          </Link>
        </div>
      ) : (
        <>
          <div className="filters">
            <div className="chips" role="group" aria-label="Filtrer par projet">
              <button
                type="button"
                className={`chip ${projectFilter === 'all' ? 'is-active' : ''}`}
                aria-pressed={projectFilter === 'all'}
                onClick={() => setProjectFilter('all')}
              >
                Tous les projets
              </button>
              {projects.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={`chip ${projectFilter === p.id ? 'is-active' : ''}`}
                  aria-pressed={projectFilter === p.id}
                  onClick={() => setProjectFilter(p.id)}
                >
                  {p.title}
                </button>
              ))}
            </div>
            <div className="chips" role="group" aria-label="Filtrer par statut">
              {STATUS_FILTERS.map((f) => (
                <button
                  key={f.value}
                  type="button"
                  className={`chip chip--status ${statusFilter === f.value ? 'is-active' : ''}`}
                  aria-pressed={statusFilter === f.value}
                  onClick={() => setStatusFilter(f.value)}
                >
                  {f.label}
                  <span className="chip__count">{countStatus(f.value)}</span>
                </button>
              ))}
            </div>
          </div>

          <TrackList
            objectives={visible}
            showProject
            onEdit={(o) => {
              setEditing(o);
              setDialogOpen(true);
            }}
            empty={
              <div className="empty">
                <p className="empty__title">Aucun objectif dans ce filtre.</p>
                <p>Change de filtre, ou ajoute un objectif à l'un de tes projets.</p>
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    setProjectFilter('all');
                    setStatusFilter('all');
                  }}
                >
                  Réinitialiser les filtres
                </button>
              </div>
            }
          />
        </>
      )}

      <ObjectiveDialog
        open={dialogOpen}
        onClose={() => {
          setDialogOpen(false);
          setEditing(null);
        }}
        objective={editing}
        projectId={projectFilter !== 'all' ? projectFilter : undefined}
      />
    </>
  );
}
