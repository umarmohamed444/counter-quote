import {
  CANVAS,
  type Geometry,
  SHAPES,
  type ShapeType,
  computeView,
  formatNumber,
  placeDimension,
  projectPoint,
} from './geometry';

interface Props {
  shape: ShapeType;
  geometry: Geometry;
  finishedEdges: string[];
  /** The measurement whose input is focused. */
  activeDimension: string | null;
  /** An edge to point out, e.g. while its checkbox is hovered. */
  highlightedEdge: string | null;
  stale: boolean;
  onToggleEdge(id: string): void;
  onSelectDimension(key: string): void;
}

const pointsAttr = (points: { x: number; y: number }[]) => points.map((p) => `${p.x},${p.y}`).join(' ');

/** A thin rectangle along an edge, used as its click target (a bare line has no area to hit). */
function hitArea(a: { x: number; y: number }, b: { x: number; y: number }, half = 11) {
  const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const nx = ((b.y - a.y) / length) * half;
  const ny = ((a.x - b.x) / length) * half;
  return pointsAttr([
    { x: a.x + nx, y: a.y + ny }, { x: b.x + nx, y: b.y + ny },
    { x: b.x - nx, y: b.y - ny }, { x: a.x - nx, y: a.y - ny },
  ]);
}

export function Drawing({
  shape, geometry, finishedEdges, activeDimension, highlightedEdge, stale, onToggleEdge, onSelectDimension,
}: Props) {
  const view = computeView(geometry.width, geometry.height);
  const project = (p: { x: number; y: number }) => projectPoint(view, p);
  const grid = view.gridInches * view.scale;
  const paper = { x: view.originX, y: view.originY, width: view.viewWidth * view.scale, height: view.viewHeight * view.scale };
  const fields = SHAPES[shape].fields;

  return (
    <figure className={stale ? 'drawing stale' : 'drawing'}>
      <svg
        viewBox={`0 0 ${CANVAS.width} ${CANVAS.height}`}
        role="img"
        aria-label={`Top-down drawing of the ${SHAPES[shape].label.toLowerCase()} countertop, ${formatNumber(geometry.width)} in by ${formatNumber(geometry.height)} in`}
      >
        <defs>
          <pattern id="paper-grid" x={paper.x} y={paper.y} width={grid} height={grid} patternUnits="userSpaceOnUse">
            <path d={`M ${grid} 0 L 0 0 L 0 ${grid}`} className="grid-line" />
          </pattern>
        </defs>
        <rect className="paper" x={paper.x} y={paper.y} width={paper.width} height={paper.height} />
        <rect fill="url(#paper-grid)" x={paper.x} y={paper.y} width={paper.width} height={paper.height} />

        <polygon className="slab" points={pointsAttr(geometry.outline.map(project))} />

        {geometry.edges.map((edge) => {
          const [a, b] = [project(edge.from), project(edge.to)];
          const finished = finishedEdges.includes(edge.id);
          return (
            <g key={edge.id}>
              {edge.id === highlightedEdge && <line className="edge-ring hint" x1={a.x} y1={a.y} x2={b.x} y2={b.y} />}
              <line className={finished ? 'edge finished' : 'edge'} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
            </g>
          );
        })}

        {geometry.dimensions.map((dimension) => {
          const { line, extensions, ticks, span } = placeDimension(view, dimension);
          return (
            <g key={dimension.key} className={dimension.key === activeDimension ? 'dim active' : 'dim'}>
              <line className="dim-span" x1={span[0].x} y1={span[0].y} x2={span[1].x} y2={span[1].y} />
              {[...extensions, ...ticks].map(([p, q], i) => (
                <line key={i} className="dim-line thin" x1={p.x} y1={p.y} x2={q.x} y2={q.y} />
              ))}
              <line className="dim-line" x1={line[0].x} y1={line[0].y} x2={line[1].x} y2={line[1].y} />
            </g>
          );
        })}

        {/* Clickable edges sit on top of the artwork, each with a wider invisible target. */}
        {geometry.edges.map((edge) => {
          const [a, b] = [project(edge.from), project(edge.to)];
          return (
            <g key={edge.id} className="edge-hit" onClick={() => onToggleEdge(edge.id)}>
              <title>{`${edge.label}, ${formatNumber(edge.length)} in`}</title>
              <line className="edge-ring" x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
              <polygon className="edge-target" points={hitArea(a, b)} />
            </g>
          );
        })}

        {geometry.dimensions.map((dimension) => {
          const { label } = placeDimension(view, dimension);
          const name = fields.find((f) => f.key === dimension.key)?.label ?? dimension.key;
          return (
            <g key={dimension.key} className={dimension.key === activeDimension ? 'dim active' : 'dim'}>
              <g className="dim-label" onClick={() => onSelectDimension(dimension.key)}>
                <title>{`Edit ${name.toLowerCase()}`}</title>
                <rect x={label.x - label.width / 2} y={label.y - label.height / 2} width={label.width} height={label.height} rx={6} />
                <text x={label.x} y={label.y} dy="0.35em">{label.text}</text>
              </g>
            </g>
          );
        })}
      </svg>
      <figcaption className="muted">Top-down view. Grid squares are {view.gridInches === 12 ? '1 ft' : '10 ft'}.</figcaption>
    </figure>
  );
}
