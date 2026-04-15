import { SHAPE_SVG_POINTS, STATUS_COLORS, type WeldStatusColorKey } from '@/lib/weld-map/constants';

interface Props {
  size: number;
  weldNumber: string; // e.g. "W-047" or "W-047.1"
  welderStencil: string; // e.g. "L-17" or "" when no welder assigned yet
  status: WeldStatusColorKey;
  selected?: boolean;
}

// Strip "W-" prefix and leading zeros; keep repair dot notation.
// "W-047" -> "47"; "W-047.1" -> "47.1"; "W-003" -> "3"; "47" -> "47".
function displayNumber(weldNumber: string): string {
  const stripped = weldNumber.replace(/^[A-Za-z]+-?/, '');
  const [head, tail] = stripped.split('.');
  const headClean = String(parseInt(head ?? '0', 10));
  return tail !== undefined ? `${headClean}.${tail}` : headClean;
}

export function WeldHexagon({ size, weldNumber, welderStencil, status, selected }: Props) {
  const color = STATUS_COLORS[status].hex;
  const scale = size / 56;
  const filter = selected
    ? 'drop-shadow(0 0 4px rgba(59,130,246,0.8)) drop-shadow(0 0 8px rgba(59,130,246,0.5))'
    : undefined;

  return (
    <g
      transform={`scale(${scale})`}
      style={filter ? { filter } : undefined}
      data-testid="weld-hexagon"
    >
      <polygon
        points={SHAPE_SVG_POINTS['hexagon-pointy']}
        fill="white"
        stroke={color}
        strokeWidth={2.5}
      />
      <line x1={4} y1={29} x2={52} y2={29} stroke={color} strokeWidth={2} />
      <text
        x={28}
        y={18}
        textAnchor="middle"
        dominantBaseline="central"
        fill={color}
        fontSize={13}
        fontWeight={700}
      >
        {displayNumber(weldNumber)}
      </text>
      {welderStencil && (
        <text
          x={28}
          y={42}
          textAnchor="middle"
          dominantBaseline="central"
          fill={color}
          fontSize={11}
          fontWeight={700}
        >
          {welderStencil}
        </text>
      )}
    </g>
  );
}
