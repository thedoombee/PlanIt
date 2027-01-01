import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp, useYear } from '../store';
import type { Objective } from '../types';
import {
  MONTHS_LONG,
  daysUntil,
  fmt,
  monthlyCheckins,
  monthlyProgress,
  objectiveProgress,
  objectiveStatus,
  pct,
} from '../lib';
import { Hero } from '../components/Hero';
import { ProjectStrips } from '../components/ProjectStrips';
import { TrackList } from '../components/TrackList';
import { TrendChart } from '../components/TrendChart';
import { EditorialSpread } from '../components/EditorialSpread';
import { ObjectiveDialog } from '../components/ObjectiveDialog';
import { ProjectDialog } from '../components/ProjectDialog';
import { ArrowUpRight, Plus } from '../icons';

function featuredRank(o: Objective) {
  const status = objectiveStatus(o);
  const rank = status === 'soon' ? 0 : status === 'late' ? 1 : status === 'active' ? 2 : 3;
  return rank * 100000 + (daysUntil(o.deadline) ?? 9999);
}

export function Dashboard() {
  const { state } = useApp();
  const { year } = useYear();
  const [projectOpen, setProjectOpen] = useState(false);
  const [objOpen, setObjOpen] = useState(false);
  const [editing, setEditing] = useState<Objective | null>(null);

  const { projects, objectives, checkins } = useMemo(() => {
    const ps = state.projects
      .filter((p) => p.year === year)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    const ids = new Set(ps.map((p) => p.id));
    const os = state.objectives.filter((o) => ids.has(o.projectId));
    const oids = new Set(os.map((o) => o.id));
    const cs = state.checkins.filter((c) => oids.has(c.objectiveId));
    return { projects: ps, objectives: os, checkins: cs };
  }, [state, year]);

  const featured = useMemo(
    () => [...objectives].sort((a, b) => featuredRank(a) - featuredRank(b)).slice(0, 5),
    [objectives],
  );
  const doneCount = objectives.filter((o) => objectiveProgress(o) >= 1).length;
  const series = useMemo(() => monthlyProgress(year, objectives, checkins), [year, objectives, checkins]);
  const monthly = useMemo(() => monthlyCheckins(year, checkins), [year, checkins]);
  const activeMonth = monthly.indexOf(Math.max(...monthly));
  const totalProgress = objectives.length
    ? objectives.reduce((acc, o) => acc + objectiveProgress(o), 0) / objectives.length
    : 0;

  function openObjectiveEditor(o: Objective) {
    setEditing(o);
    setObjOpen(true);
  }

  return (
    <>
      <Hero projects={projects} objectives={objectives} checkins={checkins} year={year} />

      <section className="section" id="projets" aria-labelledby="dash-projects-title">
        <div className="section-head">
          <div>
            <p className="kicker">01 — Projets</p>
            <h2 className="section-title" id="dash-projects-title">
              Ce sur quoi tu travailles.
            </h2>
          </div>
          <Link to="/projets" className="text-link">
            Tous les projets <ArrowUpRight width={16} height={16} />
          </Link>
        </div>

        {projects.length ? (
          <ProjectStrips projects={projects} objectives={objectives} />
        ) : (
          <div className="empty">
            <p className="empty__title">Aucun projet pour {year}.</p>
            <p>
              Commence par un projet qui te tient à cœur, puis découpe-le en objectifs mesurables.
            </p>
            <button type="button" className="btn" onClick={() => setProjectOpen(true)}>
              <Plus width={16} height={16} /> Créer un projet
            </button>
          </div>
        )}
      </section>

      <section className="section" id="objectifs" aria-labelledby="dash-objectives-title">
        <div className="section-head">
          <div>
            <p className="kicker">02 — Objectifs</p>
            <h2 className="section-title" id="dash-objectives-title">
              Ce que tu mesures.
            </h2>
          </div>
          <div className="section-head__actions">
            {projects.length ? (
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => {
                  setEditing(null);
                  setObjOpen(true);
                }}
              >
                <Plus width={15} height={15} /> Nouvel objectif
              </button>
            ) : null}
            <Link to="/objectifs" className="text-link">
              Tous les objectifs <ArrowUpRight width={16} height={16} />
            </Link>
          </div>
        </div>

        <TrackList
          objectives={featured}
          onEdit={openObjectiveEditor}
          empty={
            <div className="empty">
              <p className="empty__title">Aucun objectif pour {year}.</p>
              <p>
                Un objectif se mesure : une cible, une unité, une échéance. Ouvre un objectif pour
                donner du relief à un projet.
              </p>
              {projects.length ? (
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    setEditing(null);
                    setObjOpen(true);
                  }}
                >
                  <Plus width={16} height={16} /> Ajouter un objectif
                </button>
              ) : (
                <button type="button" className="btn" onClick={() => setProjectOpen(true)}>
                  <Plus width={16} height={16} /> Créer un projet d'abord
                </button>
              )}
            </div>
          }
        />
      </section>

      <section className="section" id="rythme" aria-labelledby="dash-rhythm-title">
        <div className="section-head">
          <div>
            <p className="kicker">03 — Rythme</p>
            <h2 className="section-title" id="dash-rhythm-title">
              Ta progression, mois par mois.
            </h2>
          </div>
          <Link to="/rythme" className="text-link">
            Voir le bilan <ArrowUpRight width={16} height={16} />
          </Link>
        </div>

        <div className="rhythm-teaser">
          <div className="panel">
            <div className="panel__head">
              <h3>Progression moyenne des objectifs</h3>
              <span className="panel__value">{pct(totalProgress)}</span>
            </div>
            <TrendChart data={series} />
          </div>
          <div className="rhythm-teaser__stats">
            <div className="stat-card">
              <span className="micro">Check-ins enregistrés</span>
              <strong>{fmt(checkins.length)}</strong>
              <span className="muted small">sur {fmt(objectives.length)} objectifs suivis</span>
            </div>
            <div className="stat-card stat-card--lime">
              <span className="micro">Mois le plus actif</span>
              <strong>{checkins.length ? MONTHS_LONG[activeMonth] : '—'}</strong>
              <span className="small">{checkins.length ? `${monthly[activeMonth]} check-in${monthly[activeMonth] > 1 ? 's' : ''}` : 'en attente du premier check-in'}</span>
            </div>
            <div className="stat-card stat-card--ink">
              <span className="micro">Objectifs terminés</span>
              <strong>
                {doneCount}
                <small> / {objectives.length}</small>
              </strong>
              <span className="small">
                {objectives.length ? `${Math.round((doneCount / objectives.length) * 100)} % du projet de l'année` : 'aucun objectif pour le moment'}
              </span>
            </div>
          </div>
        </div>
      </section>

      <section className="section section--flush" aria-label="Revue de fin d'année">
        <EditorialSpread
          year={year}
          projects={projects.length}
          objectives={objectives.length}
          done={doneCount}
          checkins={checkins.length}
        />
      </section>

      <ProjectDialog open={projectOpen} onClose={() => setProjectOpen(false)} />
      <ObjectiveDialog
        open={objOpen}
        onClose={() => setObjOpen(false)}
        objective={editing}
        projectId={editing?.projectId}
        year={year}
      />
    </>
  );
}
