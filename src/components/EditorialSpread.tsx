interface Props {
  year: number;
  projects: number;
  objectives: number;
  done: number;
  checkins: number;
}

const TABS = [
  { num: '001', label: 'Projets', href: '#projets' },
  { num: '002', label: 'Objectifs', href: '#objectifs' },
  { num: '003', label: 'Rythme', href: '#rythme' },
  { num: '004', label: 'Bilan', href: '#bilan' },
];

export function EditorialSpread({ year, projects, objectives, done, checkins }: Props) {
  return (
    <section className="spread" id="bilan" aria-labelledby="spread-title">
      <div className="spread__stage" aria-hidden="true">
        <div className="spread__sheets">
          <div className="spread__sheet spread__sheet--silver">
            <span className="spread__sheet-tag">Projets</span>
            <strong>{projects}</strong>
          </div>
          <div className="spread__sheet spread__sheet--ink">
            <span className="spread__sheet-tag">Objectifs</span>
            <strong>
              {done}/{objectives}
            </strong>
          </div>
          <div className="spread__sheet spread__sheet--cream">
            <span className="spread__sheet-tag">Check-ins</span>
            <strong>{checkins}</strong>
          </div>
          <div className="spread__sheet spread__sheet--sand">
            <span className="spread__sheet-tag">Revue {year}</span>
            <strong>31.12</strong>
          </div>
          <div className="spread__sheet spread__sheet--slate">
            <span className="spread__sheet-tag">Terminés</span>
            <strong>{done}</strong>
          </div>
        </div>
        <div className="spread__plane" />
        <svg className="spread__hand" viewBox="0 0 220 120" aria-hidden="true">
          <text x="6" y="34">
            Relire le 31 décembre
          </text>
          <path d="M52 66c34 22 70 20 98-6m0 0-13 5m13-5-4 13" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      </div>

      <nav className="spread__tabs" aria-label="Sections de la revue">
        {TABS.map((t) => (
          <a key={t.num} href={t.href}>
            <b>{t.num}</b>
            <span>{t.label}</span>
          </a>
        ))}
      </nav>

      <div className="spread__copy">
        <p className="spread__kicker">PlanIt — revue {year}</p>
        <h2 id="spread-title" className="spread__title">
          Cette année,
          <br />
          commence par
          <br />
          ce qui compte.
        </h2>
        <p className="spread__note">
          {projects === 0
            ? "Aucun projet pour cette année. Le premier suffit pour lancer la revue."
            : `${projects} projet${projects > 1 ? 's' : ''}, ${objectives} objectif${objectives > 1 ? 's' : ''} suivi${objectives > 1 ? 's' : ''} et ${checkins} check-in${checkins > 1 ? 's' : ''} pour garder le cap.`}
        </p>
      </div>
    </section>
  );
}
