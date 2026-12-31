interface ArtProps {
  kind?: string;
  className?: string;
}

/** Illustrations linéaires : ressort, disque, cubes, escalier, blocs, cylindre. */
export function ArtDraw({ kind = 'coil', className }: ArtProps) {
  const common = {
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.3,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };

  return (
    <svg className={`art ${className ?? ''}`} viewBox="0 0 240 240" aria-hidden="true" focusable="false">
      {kind === 'coil' && (
        <g {...common}>
          {Array.from({ length: 11 }).map((_, i) => (
            <ellipse key={i} cx={120} cy={66 + i * 11} rx={82 - i * 1.2} ry={25} />
          ))}
        </g>
      )}

      {kind === 'disc' && (
        <g {...common}>
          <circle cx={126} cy={122} r={84} />
          <circle cx={126} cy={122} r={56} />
          <ellipse cx={126} cy={122} rx={84} ry={30} transform="rotate(-34 126 122)" />
          <circle cx={58} cy={72} r={20} />
          <path d="M196 164c14 2 22 10 24 22" />
        </g>
      )}

      {kind === 'cubes' && (
        <g {...common}>
          <IsoCube x={104} y={74} w={40} />
          <IsoCube x={156} y={124} w={34} />
          <IsoCube x={96} y={162} w={30} />
        </g>
      )}

      {kind === 'stairs' && (
        <g {...common}>
          <path
            d="M40 198v-30h36v-28h36v-28h36V84h36v114Z"
            fill="currentColor"
            fillOpacity={0.92}
            stroke="none"
          />
          <path d="M40 168h36M76 140h36M112 112h36M148 84h36" />
          <path d="M76 198v-30h36v-28h36v-28h36" opacity={0.45} />
        </g>
      )}

      {kind === 'stack' && (
        <g {...common} strokeWidth={1.1}>
          <IsoCube x={100} y={92} w={42} />
          <IsoCube x={158} y={124} w={36} />
          <IsoCube x={104} y={160} w={34} />
          <IsoCube x={168} y={182} w={26} />
        </g>
      )}

      {kind === 'grid' && (
        <g {...common}>
          {Array.from({ length: 8 }).map((_, i) => (
            <ellipse key={i} cx={120} cy={52 + i * 18} rx={66} ry={18} />
          ))}
          <path d="M54 52v126M186 52v126" />
        </g>
      )}
    </svg>
  );
}

function IsoCube({ x, y, w }: { x: number; y: number; w: number }) {
  const h = w * 0.5;
  const d = w * 0.86;
  return (
    <g>
      <path d={`M${x} ${y - h} L${x + w} ${y} L${x} ${y + h} L${x - w} ${y} Z`} />
      <path d={`M${x - w} ${y} L${x} ${y + h} L${x} ${y + h + d} L${x - w} ${y + d} Z`} />
      <path d={`M${x + w} ${y} L${x} ${y + h} L${x} ${y + h + d} L${x + w} ${y + d} Z`} />
    </g>
  );
}
