import { buildHeatmap, fmtDate } from '../lib';
import type { CheckIn } from '../types';

const ALPHAS = [0.07, 0.26, 0.48, 0.74, 1];

function alphaFor(count: number) {
  if (count <= 0) return ALPHAS[0];
  if (count <= 2) return ALPHAS[1];
  if (count <= 4) return ALPHAS[2];
  if (count <= 6) return ALPHAS[3];
  return ALPHAS[4];
}

export function Heatmap({ year, checkins }: { year: number; checkins: CheckIn[] }) {
  const { weeks, ticks } = buildHeatmap(year, checkins);

  if (!weeks.length) {
    return <p className="muted small">Aucune journée à afficher pour cette année.</p>;
  }

  return (
    <div className="heat-wrap">
      <div className="heat-scroll">
        <div className="heat" style={{ ['--cols' as string]: weeks.length }}>
          <div className="heat__months" aria-hidden="true">
            {ticks.map((t) => (
              <span key={`${t.col}-${t.label}`} style={{ gridColumn: t.col + 1 }}>
                {t.label}
              </span>
            ))}
          </div>
          <div className="heat__grid" role="img" aria-label={`Check-ins par jour en ${year}`}>
            {weeks.map((week, wi) =>
              week.cells.map((cell, ci) => (
                <span
                  key={cell.date}
                  className="heat__cell"
                  style={{
                    gridColumn: wi + 1,
                    gridRow: ci + 1,
                    opacity: cell.inRange ? 1 : 0,
                    backgroundColor: cell.inRange
                      ? `rgba(17,17,16,${alphaFor(cell.count)})`
                      : 'transparent',
                  }}
                  title={cell.inRange ? `${fmtDate(cell.date)} · ${cell.count} check-in${cell.count > 1 ? 's' : ''}` : undefined}
                />
              )),
            )}
          </div>
        </div>
      </div>
      <div className="heat__legend" aria-hidden="true">
        <span>Moins</span>
        {ALPHAS.map((a) => (
          <i key={a} style={{ backgroundColor: `rgba(17,17,16,${a})` }} />
        ))}
        <span>Plus</span>
      </div>
    </div>
  );
}
