import { Link } from 'react-router-dom';
import { ArrowDown, ArrowUpRight, Star4 } from '../icons';
import type { CheckIn, Objective, Project } from '../types';
import {
  daysUntil,
  deadlineLabel,
  fmtValue,
  objectiveProgress,
  objectiveStatus,
  pct,
} from '../lib';

interface HeroProps {
  projects: Project[];
  objectives: Objective[];
  checkins: CheckIn[];
  year: number;
}

function urgency(o: Objective) {
  const status = objectiveStatus(o);
  const rank = status === 'late' ? 0 : status === 'soon' ? 1 : status === 'active' ? 2 : 3;
  const days = daysUntil(o.deadline) ?? 9999;
  return rank * 100000 + days;
}

export function Hero({ projects, objectives, checkins, year }: HeroProps) {
  const live = objectives.filter((o) => objectiveProgress(o) < 1);
  const focus = [...live].sort((a, b) => urgency(a) - urgency(b))[0] ?? null;
  const focusProject = focus ? projects.find((p) => p.id === focus.projectId) : null;
  const status = focus ? objectiveStatus(focus) : null;

  let sentence = "Ajoute un objectif à un projet pour lancer le suivi de l'année.";
  if (focus) {
    if (focus.metric === 'check') {
      sentence = focus.deadline
        ? `Un jalon à cocher. ${deadlineLabel(focus.deadline)}.`
        : 'Un jalon à cocher, sans échéance fixée pour le moment.';
    } else {
      const remaining = Math.max(0, focus.target - focus.current);
      const last = checkins
        .filter((c) => c.objectiveId === focus.id)
        .sort((a, b) => b.date.localeCompare(a.date))[0];
      sentence =
        remaining > 0
          ? `Il reste ${fmtValue(remaining, focus.unit)} pour boucler cet objectif.` +
            (last ? ` Dernier check-in le ${new Date(last.date + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}.` : ' Aucun check-in pour le moment.')
          : 'La cible est atteinte. Il reste à cloturer le suivi.';
    }
    if (status === 'late' && focus.deadline) sentence = `Échéance dépassée depuis ${Math.abs(daysUntil(focus.deadline) ?? 0)} jours. ` + sentence;
  }

  const badgeText = `SUIVI ANNUEL · ${year} · CHECK-INS · PROGRÈS · `;

  return (
    <header className="hero">
      <div className="hero__head">
        <h1 className="hero__title">
          <span className="hero__line">Tes projets.</span>
          <span className="hero__line hero__line--shift">
            <span className="pill pill--outline">Tes</span> objectifs.
          </span>
          <span className="hero__line">Mesurés.</span>
        </h1>

        <aside className="hero__welcome" aria-label="Bienvenue">
          <div className="hero__welcome-top">
            <span className="pill pill--ghost">Bienvenue</span>
            <Star4 className="hero__star" width={46} height={46} />
          </div>
          <p>
            Une année se joue sur ce qu'on mesure. Ici, chaque projet avance par ses objectifs et
            chaque check-in laisse une trace.
          </p>
          <a className="hero__welcome-link" href="#projets">
            Ouvrir la revue <ArrowDown width={16} height={16} />
          </a>
        </aside>
      </div>

      <div className="hero__mosaic">
        <div className="hero__visual" aria-hidden="true">
          <div className="hero__fingerprint" />
          <span className="hero__visual-caption">Momentum — {year}</span>
        </div>

        <div className="hero__stat hero__stat--light">
          <strong>{projects.length}</strong>
          <span>{projects.length > 1 ? 'Projets' : 'Projet'}</span>
        </div>

        <div className="hero__stat hero__stat--dark">
          <strong>{objectives.length}</strong>
          <span>{objectives.length > 1 ? 'Objectifs' : 'Objectif'}</span>
        </div>

        <div className="hero__feature">
          <div className="hero__feature-tags">
            <span className="pill pill--solid">{focusProject ? focusProject.title : 'PlanIt'}</span>
            {focusProject ? <span className="pill pill--line">{focusProject.category}</span> : null}
            {focus ? <span className="pill pill--line">{deadlineLabel(focus.deadline)}</span> : null}
            {focus ? <span className="pill pill--line">{pct(objectiveProgress(focus))}</span> : null}
          </div>
          <h2 className="hero__feature-title">{focus ? focus.title : 'Rien d’urgent cette semaine.'}</h2>
          <div className="hero__feature-foot">
            <p>{sentence}</p>
            <Link
              className="hero__feature-arrow"
              to={focus ? `/projets/${focus.projectId}` : '/projets'}
              aria-label={focus ? `Ouvrir le projet ${focusProject?.title ?? ''}` : 'Ouvrir les projets'}
            >
              <ArrowUpRight width={44} height={44} />
            </Link>
          </div>
        </div>

        <div className="hero__badge" aria-hidden="true">
          <svg className="hero__badge-text" viewBox="0 0 120 120">
            <defs>
              <path
                id="hero-badge-circle"
                d="M60,60 m-46,0 a46,46 0 1,1 92,0 a46,46 0 1,1 -92,0"
              />
            </defs>
            <text>
              <textPath href="#hero-badge-circle">{badgeText}</textPath>
            </text>
          </svg>
          <Star4 className="hero__badge-star" width={26} height={26} />
        </div>
      </div>
    </header>
  );
}
