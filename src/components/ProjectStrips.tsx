import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { Objective, Project } from '../types';
import { ArrowUpRight } from '../icons';
import { deadlineLabel, objectiveProgress, objectiveStatus, pad, projectStats } from '../lib';

interface Props {
  projects: Project[];
  objectives: Objective[];
}

const VARIANTS = ['barcode', 'ghost', 'blueprint', 'mega', 'dots', 'ink'];

export function ProjectStrips({ projects, objectives }: Props) {
  const [openId, setOpenId] = useState<string | null>(projects[0]?.id ?? null);

  return (
    <div className="strips">
      {projects.map((project, i) => {
        const stats = projectStats(project.id, objectives);
        const variant = VARIANTS[i % VARIANTS.length];
        const open = openId === project.id;
        const projectObjectives = objectives.filter((o) => o.projectId === project.id);
        const next = [...projectObjectives]
          .filter((o) => objectiveProgress(o) < 1)
          .sort((a, b) => (a.deadline || '9999').localeCompare(b.deadline || '9999'))[0];
        const nextStatus = next ? objectiveStatus(next) : null;

        return (
          <article key={project.id} className={`strip ${open ? 'is-open' : ''}`}>
            <button
              type="button"
              className="strip__bar"
              aria-expanded={open}
              onClick={() => setOpenId(open ? null : project.id)}
            >
              <span className="strip__x" aria-hidden="true">
                ×
              </span>
              <span className="strip__label">
                {pad(i + 1)} — {project.title} · {project.category}
              </span>
              <span className="strip__pct">{Math.round(stats.progress * 100)} %</span>
            </button>

            <div className="strip__body">
              <div className="strip__inner">
                <div className={`strip__art strip__art--${variant}`} aria-hidden="true">
                  {variant === 'barcode' && (
                    <div className="aw-barcode">
                      {Array.from({ length: 5 }).map((_, k) => (
                        <span key={k}>{project.title.toUpperCase()}</span>
                      ))}
                    </div>
                  )}
                  {variant === 'ghost' && (
                    <div className="aw-ghost">
                      <span>{project.title.toUpperCase()}</span>
                      <span aria-hidden="true">{project.title.toUpperCase()}</span>
                    </div>
                  )}
                  {variant === 'blueprint' && (
                    <div className="aw-blueprint">
                      <span>{project.title}</span>
                    </div>
                  )}
                  {variant === 'mega' && (
                    <div className="aw-mega">
                      <span>{project.title.toUpperCase()}</span>
                    </div>
                  )}
                  {variant === 'dots' && (
                    <div className="aw-dots">
                      <i />
                      <span>{project.title.toUpperCase()}</span>
                    </div>
                  )}
                  {variant === 'ink' && (
                    <div className="aw-ink">
                      <span>{project.title.toUpperCase()}</span>
                      <span>{project.title.toUpperCase()}</span>
                    </div>
                  )}
                </div>

                <div className="strip__meta">
                  <div className="strip__meta-copy">
                    <h3>{project.title}</h3>
                    <p>
                      {stats.total === 0
                        ? 'Aucun objectif pour le moment.'
                        : `${stats.done} objectif${stats.done > 1 ? 's' : ''} sur ${stats.total} terminé${stats.done > 1 ? 's' : ''}`}
                      {next
                        ? ` · Prochaine étape : ${next.title} (${nextStatus === 'late' ? deadlineLabel(next.deadline) : deadlineLabel(next.deadline).toLowerCase()})`
                        : ''}
                    </p>
                  </div>
                  <Link to={`/projets/${project.id}`} className="btn btn--ghost btn--sm">
                    Ouvrir le projet <ArrowUpRight width={15} height={15} />
                  </Link>
                </div>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
