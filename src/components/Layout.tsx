import { useMemo, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { useApp, useYear } from '../store';
import { ProjectDialog } from './ProjectDialog';
import { ArrowDown, Plus, Star4 } from '../icons';

const LINKS = [
  { to: '/', label: 'Revue', end: true },
  { to: '/projets', label: 'Projets', end: false },
  { to: '/objectifs', label: 'Objectifs', end: false },
  { to: '/rythme', label: 'Rythme', end: false },
];

export function Layout() {
  const { state, loading, error, reload } = useApp();
  const { year, setYear } = useYear();
  const [dialogOpen, setDialogOpen] = useState(false);

  const years = useMemo(() => {
    const current = new Date().getFullYear();
    const set = new Set<number>([current - 1, current, current + 1]);
    for (const p of state.projects) set.add(p.year);
    return [...set].sort((a, b) => a - b);
  }, [state.projects]);

  return (
    <div className="site">
      <a className="skip-link" href="#contenu">
        Aller au contenu
      </a>
      <header className="site-header">
        <NavLink to="/" className="logo" aria-label="PlanIt, accueil">
          <span className="logo__mark" aria-hidden="true">
            <Star4 width={15} height={15} />
          </span>
          <span className="logo__word">PlanIt</span>
        </NavLink>

        <nav className="site-nav" aria-label="Navigation principale">
          {LINKS.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              end={l.end}
              className={({ isActive }) => `site-nav__link ${isActive ? 'is-active' : ''}`}
            >
              {l.label}
            </NavLink>
          ))}
        </nav>

        <div className="site-actions">
          <label className="year-pick">
            <span className="sr-only">Année de la revue</span>
            <select value={year} onChange={(e) => setYear(Number(e.target.value))} aria-label="Année de la revue">
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
            <ArrowDown width={14} height={14} aria-hidden="true" />
          </label>
          <button type="button" className="btn btn--sm" onClick={() => setDialogOpen(true)}>
            <Plus width={16} height={16} /> Nouveau projet
          </button>
        </div>
      </header>

      {error ? (
        <div className="banner" role="alert">
          <span>{error}</span>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => void reload()}>
            Réessayer
          </button>
        </div>
      ) : null}

      <main id="contenu" className="site-main">
        {loading ? (
          <p className="page-loader">Chargement de l’année…</p>
        ) : (
          <Outlet />
        )}
      </main>

      <footer className="site-footer">
        <div>
          <p className="site-footer__brand">PlanIt</p>
          <p>Tes projets, tes objectifs, au même endroit. Les données restent sur ta machine.</p>
        </div>
        <p className="site-footer__meta">
          Revue {year} · React, TypeScript &amp; Node
        </p>
      </footer>

      <ProjectDialog open={dialogOpen} onClose={() => setDialogOpen(false)} />
    </div>
  );
}
