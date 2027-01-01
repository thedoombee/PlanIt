import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp, useYear } from '../store';
import type { Objective, ObjStatus } from '../types';
import { daysUntil, matchesQuery, objectiveProgress, objectiveStatus } from '../lib';
import { TrackList } from '../components/TrackList';
import { ObjectiveDialog } from '../components/ObjectiveDialog';
import { ArrowDown, ArrowUpRight, Close, Plus } from '../icons';

const STATUS_FILTERS: { value: 'all' | ObjStatus; label: string }[] = [
  { value: 'all', label: 'Tous' },
  { value: 'active', label: 'En cours' },
  { value: 'soon', label: 'Échéance proche' },
  { value: 'late', label: 'En retard' },
  { value: 'done', label: 'Terminés' },
];

const SORTS = [
  { value: 'priority', label: 'Priorité' },
  { value: 'deadline', label: 'Échéance' },
  { value: 'progress', label: 'Progression' },
  { value: 'title', label: 'A → Z' },
] as const;

type SortKey = (typeof SORTS)[number]['value'];

function rank(o: Objective) {
  const s = objectiveStatus(o);
  const order: Record<ObjStatus, number> = { late: 0, soon: 1, active: 2, done: 3 };
  return order[s] * 100000 + (daysUntil(o.deadline) ?? 99999);
}

function compare(sort: SortKey) {
  if (sort === 'deadline') {
    return (a: Objective, b: Objective) =>
      (a.deadline || '9999-12-31').localeCompare(b.deadline || '9999-12-31') || rank(a) - rank(b);
  }
  if (sort === 'progress') {
    return (a: Objective, b: Objective) => objectiveProgress(b) - objectiveProgress(a) || rank(a) - rank(b);
  }
  if (sort === 'title') {
    return (a: Objective, b: Objective) =>
      a.title.localeCompare(b.title, 'fr', { sensitivity: 'base' }) || rank(a) - rank(b);
  }
  return (a: Objective, b: Objective) => rank(a) - rank(b);
}

export function Objectives() {
  const { state } = useApp();
  const { year } = useYear();
  const [projectFilter, setProjectFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | ObjStatus>('all');
  const [sort, setSort] = useState<SortKey>('priority');
  const [query, setQuery] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Objective | null>(null);

  const projects = useMemo(
    () => state.projects.filter((p) => p.year === year).sort((a, b) => a.title.localeCompare(b.title)),
    [state.projects, year],
  );

  // Un filtre projet appartient à une année : s'il ne correspond à aucun projet
  // de l'année affichée (changement d'année), on revient à « Tous les projets ».
  const validProjectFilter = projectFilter === 'all' || projects.some((p) => p.id === projectFilter);
  const activeProjectFilter = validProjectFilter ? projectFilter : 'all';

  useEffect(() => {
    if (!validProjectFilter) setProjectFilter('all');
  }, [validProjectFilter]);

  const scoped = useMemo(() => {
    const ids = new Set(projects.map((p) => p.id));
    const all = state.objectives.filter((o) => ids.has(o.projectId));
    return activeProjectFilter === 'all' ? all : all.filter((o) => o.projectId === activeProjectFilter);
  }, [state.objectives, projects, activeProjectFilter]);

  const searched = useMemo(() => {
    const titles = new Map(projects.map((p) => [p.id, p.title]));
    return scoped.filter((o) => matchesQuery(`${o.title} ${o.description} ${titles.get(o.projectId) ?? ''}`, query));
  }, [scoped, projects, query]);

  const visible = useMemo(
    () =>
      [...searched]
        .filter((o) => statusFilter === 'all' || objectiveStatus(o) === statusFilter)
        .sort(compare(sort)),
    [searched, statusFilter, sort],
  );

  const countStatus = (status: 'all' | ObjStatus) =>
    status === 'all' ? searched.length : searched.filter((o) => objectiveStatus(o) === status).length;

  const hasQuery = query.trim().length > 0;
  const searchEmpty = hasQuery && searched.length === 0;

  function resetFilters() {
    setProjectFilter('all');
    setStatusFilter('all');
    setSort('priority');
    setQuery('');
  }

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
        {projects.length ? (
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
            <div className="filters__search">
              <div className="search">
                <input
                  className="search__input"
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Rechercher un objectif…"
                  aria-label="Rechercher un objectif"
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
                {visible.length} objectif{visible.length > 1 ? 's' : ''} affiché{visible.length > 1 ? 's' : ''}
              </p>
            </div>
            <div className="chips" role="group" aria-label="Filtrer par projet">
              <button
                type="button"
                className={`chip ${activeProjectFilter === 'all' ? 'is-active' : ''}`}
                aria-pressed={activeProjectFilter === 'all'}
                onClick={() => setProjectFilter('all')}
              >
                Tous les projets
              </button>
              {projects.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={`chip ${activeProjectFilter === p.id ? 'is-active' : ''}`}
                  aria-pressed={activeProjectFilter === p.id}
                  onClick={() => setProjectFilter(p.id)}
                >
                  {p.title}
                </button>
              ))}
            </div>
            <div className="filters__toolbar">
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
              <label className="sort-pick">
                <span className="sort-pick__label" aria-hidden="true">
                  Trier
                </span>
                <span className="sort-pick__wrap">
                  <select
                    value={sort}
                    onChange={(e) => setSort(e.target.value as SortKey)}
                    aria-label="Trier les objectifs"
                  >
                    {SORTS.map((s) => (
                      <option key={s.value} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                  <ArrowDown width={14} height={14} aria-hidden="true" />
                </span>
              </label>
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
                <p className="empty__title">
                  {searchEmpty ? `Aucun objectif pour « ${query.trim()} ».` : 'Aucun objectif dans ce filtre.'}
                </p>
                <p>
                  {searchEmpty
                    ? 'Essaie un autre mot-clé, ou élargis les filtres.'
                    : "Change de filtre, ou ajoute un objectif à l'un de tes projets."}
                </p>
                <button type="button" className="btn" onClick={resetFilters}>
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
        projectId={activeProjectFilter !== 'all' ? activeProjectFilter : projects[0]?.id}
        year={year}
      />
    </>
  );
}
