import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { useApp, useYear } from '../store';
import { useToast } from '../toast';
import { ProjectDialog } from './ProjectDialog';
import { Modal } from './Modal';
import { ArrowDown, Plus, Star4 } from '../icons';

const LINKS = [
  { to: '/', label: 'Revue', end: true },
  { to: '/projets', label: 'Projets', end: false },
  { to: '/objectifs', label: 'Objectifs', end: false },
  { to: '/rythme', label: 'Rythme', end: false },
];

const MAX_BACKUP_BYTES = 1024 * 1024;

interface PendingImport {
  fileName: string;
  raw: unknown;
  counts: { projects: number; objectives: number; checkins: number };
}

export function Layout() {
  const { state, loading, error, reload, importData } = useApp();
  const { year, setYear } = useYear();
  const { push } = useToast();
  const [dialogOpen, setDialogOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [pendingImport, setPendingImport] = useState<PendingImport | null>(null);
  const [importError, setImportError] = useState('');
  const [importing, setImporting] = useState(false);

  const years = useMemo(() => {
    const current = new Date().getFullYear();
    const set = new Set<number>([current - 1, current, current + 1]);
    for (const p of state.projects) set.add(p.year);
    return [...set].sort((a, b) => a - b);
  }, [state.projects]);

  async function onFilePicked(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > MAX_BACKUP_BYTES) {
      push('Fichier trop volumineux (1 Mo maximum).', 'error');
      return;
    }
    let raw: unknown;
    try {
      raw = JSON.parse(await file.text());
    } catch {
      push("Ce fichier n'est pas un JSON valide.", 'error');
      return;
    }
    if (
      !raw ||
      typeof raw !== 'object' ||
      Array.isArray(raw) ||
      !Array.isArray((raw as Record<string, unknown>).projects) ||
      !Array.isArray((raw as Record<string, unknown>).objectives) ||
      !Array.isArray((raw as Record<string, unknown>).checkins)
    ) {
      push("Ce fichier ne ressemble pas à une sauvegarde PlanIt.", 'error');
      return;
    }
    const data = raw as { projects: unknown[]; objectives: unknown[]; checkins: unknown[] };
    setImportError('');
    setPendingImport({
      fileName: file.name,
      raw,
      counts: { projects: data.projects.length, objectives: data.objectives.length, checkins: data.checkins.length },
    });
  }

  function closeImport() {
    if (importing) return;
    setPendingImport(null);
    setImportError('');
  }

  async function confirmImport() {
    if (!pendingImport) return;
    setImporting(true);
    setImportError('');
    try {
      await importData(pendingImport.raw);
      const importedYears = (pendingImport.raw as { projects: { year?: unknown }[] }).projects
        .map((p) => Number(p.year))
        .filter((y) => Number.isInteger(y));
      if (importedYears.length && !importedYears.includes(year)) setYear(Math.max(...importedYears));
      push(
        `Sauvegarde importée : ${pendingImport.counts.projects} projet${pendingImport.counts.projects > 1 ? 's' : ''}, ${pendingImport.counts.objectives} objectif${pendingImport.counts.objectives > 1 ? 's' : ''}.`,
      );
      setPendingImport(null);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : "Import impossible.");
    } finally {
      setImporting(false);
    }
  }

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
        <div className="site-footer__side">
          <div className="site-footer__backup" role="group" aria-label="Sauvegarde des données">
            <a className="footer-link" href="/api/export" download>
              Exporter mes données
            </a>
            <span aria-hidden="true" className="site-footer__dot">
              ·
            </span>
            <button type="button" className="footer-link" onClick={() => fileRef.current?.click()}>
              Importer une sauvegarde
            </button>
            <input
              ref={fileRef}
              className="backup-input"
              type="file"
              accept="application/json,.json"
              onChange={(e) => void onFilePicked(e)}
              tabIndex={-1}
              aria-hidden="true"
            />
          </div>
          <p className="site-footer__meta">Revue {year} · React, TypeScript &amp; Node</p>
        </div>
      </footer>

      <ProjectDialog open={dialogOpen} onClose={() => setDialogOpen(false)} />

      <Modal
        open={pendingImport !== null}
        onClose={closeImport}
        title="Remplacer tes données ?"
        intro="L'import remplace tout le contenu actuel par la sauvegarde choisie. Exporte d'abord si tu veux garder l'existant."
      >
        {pendingImport ? (
          <div className="import-confirm">
            <p className="import-confirm__file">{pendingImport.fileName}</p>
            <dl className="import-confirm__counts">
              <div>
                <dt>Projets</dt>
                <dd>{pendingImport.counts.projects}</dd>
              </div>
              <div>
                <dt>Objectifs</dt>
                <dd>{pendingImport.counts.objectives}</dd>
              </div>
              <div>
                <dt>Check-ins</dt>
                <dd>{pendingImport.counts.checkins}</dd>
              </div>
            </dl>
            {importError ? (
              <p className="form__error" role="alert">
                {importError}
              </p>
            ) : null}
            <div className="form__actions">
              <button type="button" className="btn btn--ghost" onClick={closeImport} disabled={importing}>
                Annuler
              </button>
              <button type="button" className="btn" onClick={() => void confirmImport()} disabled={importing}>
                {importing ? 'Import en cours…' : 'Remplacer mes données'}
              </button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
