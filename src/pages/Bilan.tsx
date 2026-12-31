import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useApp, useYear } from '../store';
import {
  MONTHS_LONG,
  MONTHS_SHORT,
  fmt,
  fmtDate,
  fmtValue,
  monthlyCheckins,
  monthlyProgress,
  objectiveProgress,
  pct,
  projectStats,
} from '../lib';
import { TrendChart } from '../components/TrendChart';
import { Heatmap } from '../components/Heatmap';
import { ArrowUpRight } from '../icons';

export function Bilan() {
  const { state } = useApp();
  const { year } = useYear();

  const { projects, objectives, checkins } = useMemo(() => {
    const ps = state.projects.filter((p) => p.year === year);
    const ids = new Set(ps.map((p) => p.id));
    const os = state.objectives.filter((o) => ids.has(o.projectId));
    const oids = new Set(os.map((o) => o.id));
    const cs = state.checkins.filter((c) => oids.has(c.objectiveId));
    return { projects: ps, objectives: os, checkins: cs };
  }, [state, year]);

  const done = objectives.filter((o) => objectiveProgress(o) >= 1).length;
  const avg = objectives.length
    ? objectives.reduce((acc, o) => acc + objectiveProgress(o), 0) / objectives.length
    : 0;
  const series = useMemo(() => monthlyProgress(year, objectives, checkins), [year, objectives, checkins]);
  const monthly = useMemo(() => monthlyCheckins(year, checkins), [year, checkins]);
  const maxMonth = Math.max(1, ...monthly);
  const bestMonth = monthly.indexOf(Math.max(...monthly));

  const journal = useMemo(
    () =>
      [...checkins]
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
        .slice(0, 10),
    [checkins],
  );

  if (!projects.length) {
    return (
      <>
        <header className="page-head">
          <div>
            <p className="kicker">Rythme · {year}</p>
            <h1 className="display">Le bilan de l'année.</h1>
          </div>
        </header>
        <div className="empty">
          <p className="empty__title">Rien à résumer pour {year}.</p>
          <p>Crée un projet et quelques check-ins : les courbes et la carte d'activité apparaîtront ici.</p>
          <Link className="btn" to="/projets">
            Aller aux projets <ArrowUpRight width={16} height={16} />
          </Link>
        </div>
      </>
    );
  }

  return (
    <>
      <header className="page-head">
        <div>
          <p className="kicker">Rythme · {year}</p>
          <h1 className="display">Le bilan de l'année.</h1>
          <p className="lead">
            {objectives.length
              ? `${pct(avg)} de progression moyenne sur ${objectives.length} objectif${objectives.length > 1 ? 's' : ''}, ${checkins.length} check-in${checkins.length > 1 ? 's' : ''} et ${done} objectif${done > 1 ? 's' : ''} bouclé${done > 1 ? 's' : ''}.`
              : "Aucun objectif pour l'instant : ajoute-en à tes projets pour voir le suivi se remplir."}
          </p>
        </div>
      </header>

      <section className="bilan-stats" aria-label="Chiffres clés">
        <div className="bilan-stat bilan-stat--lime">
          <span className="micro">Progression moyenne</span>
          <strong>{pct(avg)}</strong>
          <span className="small">moyenne de tous les objectifs de l'année</span>
        </div>
        <div className="bilan-stat">
          <span className="micro">Check-ins enregistrés</span>
          <strong>{fmt(checkins.length)}</strong>
          <span className="small">
            {checkins.length ? `pic en ${MONTHS_LONG[bestMonth]} (${monthly[bestMonth]})` : 'le premier arrive bientôt'}
          </span>
        </div>
        <div className="bilan-stat bilan-stat--ink">
          <span className="micro">Objectifs terminés</span>
          <strong>
            {done}
            <small> / {objectives.length}</small>
          </strong>
          <span className="small">
            {objectives.length ? `${Math.round((done / Math.max(1, objectives.length)) * 100)} % des objectifs suivis` : 'aucun objectif'}
          </span>
        </div>
        <div className="bilan-stat">
          <span className="micro">Projets</span>
          <strong>{projects.length}</strong>
          <span className="small">
            {projects.filter((p) => p.status === 'active').length} en cours · {projects.filter((p) => p.status === 'paused').length} en pause
          </span>
        </div>
      </section>

      <section className="bilan-grid" aria-label="Courbes et activité">
        <div className="panel panel--wide">
          <div className="panel__head">
            <div>
              <h2>Progression moyenne, mois par mois</h2>
              <p className="muted small">Moyenne des objectifs existants à la fin de chaque mois.</p>
            </div>
            <span className="panel__value">{series.length ? `${series[series.length - 1].value} %` : '—'}</span>
          </div>
          <TrendChart data={series} />
        </div>

        <div className="panel">
          <div className="panel__head">
            <div>
              <h2>Check-ins par mois</h2>
              <p className="muted small">Le nombre de mises à jour enregistrées.</p>
            </div>
          </div>
          <div className="bars" role="img" aria-label={`Check-ins par mois : ${monthly.map((n, i) => `${MONTHS_SHORT[i]} ${n}`).join(', ')}`}>
            {monthly.map((n, i) => (
              <div key={i} className="bars__col">
                <span className="bars__count">{n > 0 ? n : ''}</span>
                <span
                  className={`bars__bar ${n > 0 && i === bestMonth ? 'is-best' : ''}`}
                  style={{ height: `${n > 0 ? Math.max(5, Math.round((n / maxMonth) * 76)) : 2}%` }}
                  title={`${MONTHS_LONG[i]} : ${n} check-in${n > 1 ? 's' : ''}`}
                />
                <span className="bars__label">{MONTHS_SHORT[i]}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="panel panel--full">
          <div className="panel__head">
            <div>
              <h2>Chaque case est un jour.</h2>
              <p className="muted small">Plus la case est sombre, plus tu as enregistré de check-ins ce jour-là.</p>
            </div>
          </div>
          <Heatmap year={year} checkins={checkins} />
        </div>
      </section>

      <section className="bilan-lists" aria-label="Détail par projet et journal">
        <div>
          <div className="section-head">
            <div>
              <p className="kicker">Par projet</p>
              <h2 className="section-title section-title--sm">Où en est chaque projet.</h2>
            </div>
          </div>
          <ul className="proj-progress">
            {[...projects]
              .map((p) => ({ p, s: projectStats(p.id, state.objectives) }))
              .sort((a, b) => b.s.progress - a.s.progress)
              .map(({ p, s }) => (
                <li key={p.id} className="proj-progress__item">
                  <div className="proj-progress__top">
                    <Link to={`/projets/${p.id}`} className="proj-progress__name">
                      {p.title}
                    </Link>
                    <span className="proj-progress__pct">{Math.round(s.progress * 100)} %</span>
                  </div>
                  <div className="bar" aria-hidden="true">
                    <span style={{ width: `${Math.round(s.progress * 100)}%` }} />
                  </div>
                  <p className="muted small">
                    {s.total === 0
                      ? 'Aucun objectif'
                      : `${s.done}/${s.total} objectif${s.total > 1 ? 's' : ''} terminé${s.done > 1 ? 's' : ''}${s.late ? ` · ${s.late} en retard` : ''}`}
                  </p>
                </li>
              ))}
          </ul>
        </div>

        <div>
          <div className="section-head">
            <div>
              <p className="kicker">Journal</p>
              <h2 className="section-title section-title--sm">Les derniers check-ins.</h2>
            </div>
          </div>
          {journal.length ? (
            <ul className="journal-list">
              {journal.map((c) => {
                const objective = state.objectives.find((o) => o.id === c.objectiveId);
                const project = state.projects.find((p) => p.id === c.projectId);
                return (
                  <li key={c.id} className="journal-item">
                    <span className="journal-item__date">{fmtDate(c.date, true)}</span>
                    <div className="journal-item__body">
                      <p className="journal-item__title">{objective ? objective.title : 'Objectif supprimé'}</p>
                      <p className="journal-item__note">
                        {project ? project.title : ''}
                        {c.note ? ` — ${c.note}` : ''}
                      </p>
                    </div>
                    <span className="journal-item__value">
                      {objective?.metric === 'check'
                        ? c.value >= 1
                          ? 'Terminé'
                          : 'Rouvert'
                        : fmtValue(c.value, objective?.unit ?? '')}
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="muted">Aucun check-in enregistré cette année.</p>
          )}
        </div>
      </section>
    </>
  );
}
