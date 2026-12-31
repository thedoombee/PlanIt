import { MONTHS_SHORT } from '../lib';

interface Point {
  month: number;
  value: number;
}

export function TrendChart({ data, title }: { data: Point[]; title?: string }) {
  if (!data.length) {
    return <p className="chart-empty">Aucune donnée à afficher pour cette période.</p>;
  }

  const W = 720;
  const H = 236;
  const padL = 40;
  const padR = 22;
  const padT = 22;
  const padB = 34;
  const n = data.length;
  const x = (i: number) => (n === 1 ? W / 2 : padL + (i * (W - padL - padR)) / (n - 1));
  const y = (v: number) => padT + (1 - Math.max(0, Math.min(100, v)) / 100) * (H - padT - padB);

  const line = data.map((d, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(d.value).toFixed(1)}`).join(' ');
  const area = `${line} L${x(n - 1).toFixed(1)},${y(0).toFixed(1)} L${x(0).toFixed(1)},${y(0).toFixed(1)} Z`;
  const last = data[n - 1];

  return (
    <div className="chart-scroll">
      <svg
        className="chart"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={
          title ??
          `Progression moyenne par mois : ${data.map((d) => `${MONTHS_SHORT[d.month]} ${d.value} %`).join(', ')}`
        }
      >
        <defs>
          <linearGradient id="trend-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--lime)" stopOpacity="0.95" />
            <stop offset="100%" stopColor="var(--lime)" stopOpacity="0.25" />
          </linearGradient>
        </defs>

        {[0, 25, 50, 75, 100].map((tick) => (
          <g key={tick}>
            <line
              x1={padL}
              x2={W - padR}
              y1={y(tick)}
              y2={y(tick)}
              stroke="var(--line)"
              strokeWidth="1"
              strokeDasharray={tick === 0 ? undefined : '2 4'}
            />
            <text x={padL - 10} y={y(tick) + 4} textAnchor="end" className="chart__tick">
              {tick}%
            </text>
          </g>
        ))}

        <path d={area} fill="url(#trend-fill)" />
        <path d={line} fill="none" stroke="var(--ink)" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" />

        {data.map((d, i) => (
          <g key={d.month}>
            <circle cx={x(i)} cy={y(d.value)} r="4.5" fill="var(--paper)" stroke="var(--ink)" strokeWidth="2">
              <title>{`${d.value} % de progression moyenne`}</title>
            </circle>
            <text x={x(i)} y={H - 10} textAnchor="middle" className="chart__month">
              {MONTHS_SHORT[d.month]}
            </text>
          </g>
        ))}

        <text
          x={Math.min(x(n - 1), W - padR)}
          y={Math.max(y(last.value) - 14, padT + 10)}
          textAnchor="end"
          className="chart__value"
        >
          {last.value} %
        </text>
      </svg>
    </div>
  );
}
