import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../store';
import type { ProjectStatus } from '../types';
import { ArtDraw } from '../components/ArtDraw';
import { ProjectDialog } from '../components/ProjectDialog';
import { ArrowUpRight, Close, Plus } from '../icons';
import { matchesQuery, objectiveStatus, projectStats } from '../lib';

const FILTERS: { value: 'all' | ProjectStatus; label: string }[] = [
  { value: 'all', label: 'Tous' },
  { value: 'active', label: 'En cours' },
  { value: 'paused', label: 'En pause' },
  { value: 'done', label: 'Terminés' },
];

const STATUS_TAG: Record<ProjectStatus, string> = {
  active: 'En cours',
  paused: 'En pause',
  done: 'Terminé',
};

export function Projects() {
  const { state } = useApp();
  const [filter, setFilter] = useState<'all' | ProjectStatus>('all');
  const [query, setQuery] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);

  const projects = useMemo(() => {
    const order: Record<ProjectStatus, number> = { active: 0, paused: 1, done: 2 };
    return [...state.projects].sort(
      (a, b) => order[a.status] - order[b.status] || b.year - a.year || a.createdAt.localeCompare(b.createdAt),
    );
  }, [state.projects]);

  const searched = useMemo(
    () => projects.filter((p) => matchesQuery(`${p.title} ${p.description} ${p.category} ${p.year}`, query)),
    [projects, query],
  );
  const visible = searched.filter((p) => filter === 'all' || p.status === filter);
  const count = (status: ProjectStatus) => searched.filter((p) => p.status === status).length;
  const hasQuery = query.trim().length > 0;

  function resetFilters() {
    setFilter('all');
    setQuery('');
  }

  function openCreate() {
    setDialogOpen(true);
  }

  const cards = visible.map((project) => {
    const stats = projectStats(project.id, state.objectives);
    const late = state.objectives.filter(
      (o) => o.projectId === project.id && objectiveStatus(o) === 'late',
    ).length;
    return (
      <Link
        key={project.id}
        to={`/projets/${project.id}`}
        className={`svc-card svc-card--${project.art}`}
        aria-label={`Ouvrir le projet ${project.title}`}
      >
        <span className="svc-card__arrow" aria-hidden="true">
          <ArrowUpRight width={22} height={22} />
        </span>
        <div className="svc-card__top">
          <p className="svc-card__meta">
            {project.category} · {project.year}
          </p>
          <h2 className="svc-card__title">{project.title}</h2>
          {project.description ? <p className="svc-card__desc">{project.description}</p> : null}
        </div>
        <ArtDraw kind={project.art} className="svc-card__art" />
        <div className="svc-card__foot">
          <div className="svc-card__tags">
            <span className="tag tag--soft">{stats.total} objectif{stats.total > 1 ? 's' : ''}</span>
            {stats.done > 0 ? <span className="tag tag--soft">{stats.done} terminé{stats.done > 1 ? 's' : ''}</span> : null}
            {late > 0 ? <span className="tag tag--soft">{late} en retard</span> : null}
            {project.status !== 'active' ? (
              <span className="tag tag--soft">{STATUS_TAG[project.status]}</span>
            ) : null}
          </div>
          <span className="svc-card__pct">{Math.round(stats.progress * 100)} %</span>
        </div>
      </Link>
    );
  });

  // La grande carte noire (réf. 4) s'insère après les trois premières cartes.
  const firstBatch = cards.slice(0, 3);
  const rest = cards.slice(3);

  return (
    <>
      <header className="page-head">
        <div>
          <p className="kicker">Projets · {projects.length}</p>
          <h1 className="display">Tous tes projets.</h1>
          <p className="lead">
            Chaque projet rassemble ses objectifs. Ouvre-en un pour suivre les chiffres de près, ou
            pose un nouveau cap pour l'année.
          </p>
        </div>
        <button type="button" className="btn" onClick={openCreate}>
          <Plus width={16} height={16} /> Nouveau projet
        </button>
      </header>

      {projects.length > 0 ? (
        <div className="filters">
          <div className="filters__search">
            <div className="search">
              <input
                className="search__input"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Rechercher un projet…"
                aria-label="Rechercher un projet"
                maxLength={80}
              />
              {query ? (
                <button
                  type="button"
                  className="search__clear"
                  onClick={() => setQuery('')}
                  aria-label="Effacer la recherche"
                >
                  <Close width={12} height={12} />
                </button>
              ) : null}
            </div>
            <p className="sr-only" role="status">
              {visible.length} projet{visible.length > 1 ? 's' : ''} affiché{visible.length > 1 ? 's' : ''}
            </p>
          </div>
          <div className="chips" role="group" aria-label="Filtrer les projets par statut">
            {FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                className={`chip ${filter === f.value ? 'is-active' : ''}`}
                aria-pressed={filter === f.value}
                onClick={() => setFilter(f.value)}
              >
                {f.label}
                <span className="chip__count">
                  {f.value === 'all' ? searched.length : count(f.value)}
                </span>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {visible.length === 0 ? (
        <div className="empty">
          <p className="empty__title">
            {projects.length === 0
              ? 'Aucun projet pour le moment.'
              : hasQuery && searched.length === 0
                ? `Aucun projet pour « ${query.trim()} ».`
                : 'Aucun projet dans ce filtre.'}
          </p>
          <p>
            {projects.length === 0
              ? "Un projet, c'est un cap pour l'année. Ajoute le premier, puis un objectif mesurable pour l'accompagner."
              : hasQuery && searched.length === 0
                ? 'Essaie un autre mot-clé, ou élargis le filtre de statut.'
                : 'Change de filtre pour revoir tes projets.'}
          </p>
          {projects.length === 0 ? (
            <button type="button" className="btn" onClick={openCreate}>
              <Plus width={16} height={16} /> Créer mon premier projet
            </button>
          ) : (
            <button type="button" className="btn btn--ghost" onClick={resetFilters}>
              Voir tous les projets
            </button>
          )}
        </div>
      ) : (
        <div className="svc-grid">
          {firstBatch}
          <article className="svc-card svc-card--ink" aria-labelledby="svc-new-title">
            <ArtDraw kind="stack" className="svc-card__art svc-card__art--ink" />
            <div className="svc-card__top">
              <p className="svc-card__meta">Prochain cap</p>
              <h2 className="svc-card__title" id="svc-new-title">
                Un projet en tête ?
              </h2>
              <p className="svc-card__desc">
                Pose-le ici. Ajoute un premier objectif mesurable, puis avance check-in après
                check-in.
              </p>
            </div>
            <div className="svc-card__foot">
              <button type="button" className="btn btn--paper" onClick={openCreate}>
                <Plus width={16} height={16} /> Créer un projet
              </button>
            </div>
          </article>
          {rest}
        </div>
      )}

      <ProjectDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
      />
    </>
  );
}
