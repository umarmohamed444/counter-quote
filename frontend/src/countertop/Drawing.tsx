import { useRef, useState } from 'react';
import {
  CANVAS,
  type Geometry,
  SHAPES,
  type ShapeType,
  type View,
  computeView,
  formatNumber,
  placeDimension,
  projectPoint,
} from './geometry';
import { type Cutout, type CutoutValidation, cutoutFootprint } from './cutouts';

interface Props {
  shape: ShapeType;
  geometry: Geometry;
  finishedEdges: string[];
  cutouts: Cutout[];
  cutoutErrors: Record<string, CutoutValidation>;
  selectedCutoutId: string | null;
  /** The measurement whose input is focused. */
  activeDimension: string | null;
  /** An edge to point out, e.g. while its checkbox is hovered. */
  highlightedEdge: string | null;
  stale: boolean;
  onToggleEdge(id: string): void;
  onSelectDimension(key: string): void;
  onSelectCutout(id: string): void;
  onMoveCutout?(id: string, x: number, y: number): void;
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
  shape, geometry, finishedEdges, cutouts, cutoutErrors, selectedCutoutId,
  activeDimension, highlightedEdge, stale, onToggleEdge, onSelectDimension, onSelectCutout, onMoveCutout,
}: Props) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [drag, setDrag] = useState<{
    id: string;
    startX: number;
    startY: number;
    startPointerX: number;
    startPointerY: number;
    view: View;
  } | null>(null);

  // Keep the scale steady during a drag gesture by freezing `view` until pointerup.
  const view = drag?.view ?? computeView(geometry.width, geometry.height);
  const project = (p: { x: number; y: number }) => projectPoint(view, p);
  const grid = view.gridInches * view.scale;
  const paper = { x: view.originX, y: view.originY, width: view.viewWidth * view.scale, height: view.viewHeight * view.scale };
  const fields = SHAPES[shape].fields;

  const clientToInches = (clientX: number, clientY: number, v: View) => {
    const svg = svgRef.current;
    if (!svg) return null;
    const ctm = svg.getScreenCTM();
    if (!ctm) return null;
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const svgPt = pt.matrixTransform(ctm.inverse());
    return {
      x: (svgPt.x - v.originX) / v.scale,
      y: (svgPt.y - v.originY) / v.scale,
    };
  };

  const handleCutoutPointerDown = (e: React.PointerEvent<SVGGElement>, cutout: Cutout) => {
    e.stopPropagation();
    onSelectCutout(cutout.id);
    if (!onMoveCutout) return;
    const pos = clientToInches(e.clientX, e.clientY, view);
    if (!pos) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({
      id: cutout.id,
      startX: cutout.x,
      startY: cutout.y,
      startPointerX: pos.x,
      startPointerY: pos.y,
      view,
    });
  };

  const handleCutoutPointerMove = (e: React.PointerEvent<SVGGElement>) => {
    if (!drag || !onMoveCutout) return;
    const pos = clientToInches(e.clientX, e.clientY, drag.view);
    if (!pos) return;
    const dx = pos.x - drag.startPointerX;
    const dy = pos.y - drag.startPointerY;
    const nextX = Math.round((drag.startX + dx) * 4) / 4;
    const nextY = Math.round((drag.startY + dy) * 4) / 4;
    onMoveCutout(drag.id, Math.max(0, nextX), Math.max(0, nextY));
  };

  const handleCutoutPointerUp = () => {
    if (drag) setDrag(null);
  };

  return (
    <figure className={stale ? 'drawing stale' : 'drawing'}>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${CANVAS.width} ${CANVAS.height}`}
        role="img"
        aria-label={`Top-down drawing of the ${SHAPES[shape].label.toLowerCase()} countertop, ${formatNumber(geometry.width)} in by ${formatNumber(geometry.height)} in`}
      >
        <defs>
          <pattern id="paper-grid" x={paper.x} y={paper.y} width={grid} height={grid} patternUnits="userSpaceOnUse">
            <path d={`M ${grid} 0 L 0 0 L 0 ${grid}`} className="grid-line" />
          </pattern>
          <pattern id="cutout-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="6" stroke="#b55" strokeWidth="0.5" opacity="0.3" />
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

        {/* Cutout openings */}
        {cutouts.map((cutout) => {
          const fp = cutoutFootprint(cutout);
          const topLeft = project({ x: cutout.x, y: cutout.y });
          const bottomRight = project({ x: cutout.x + fp.width, y: cutout.y + fp.depth });
          const w = bottomRight.x - topLeft.x;
          const h = bottomRight.y - topLeft.y;
          const isSelected = cutout.id === selectedCutoutId;
          const isInvalid = !!cutoutErrors[cutout.id];
          const isRotated = cutout.rotation === 90;

          return (
            <g
              key={cutout.id}
              className={`cutout-group ${isSelected ? 'selected' : ''} ${isInvalid ? 'invalid' : ''}`}
              onPointerDown={(e) => handleCutoutPointerDown(e, cutout)}
              onPointerMove={handleCutoutPointerMove}
              onPointerUp={handleCutoutPointerUp}
              onPointerCancel={handleCutoutPointerUp}
              style={{ cursor: onMoveCutout ? 'grab' : 'pointer', touchAction: 'none' }}
            >
              <title>{`${cutout.type === 'sink' ? 'Sink' : 'Hob'} cutout: ${formatNumber(cutout.width)} × ${formatNumber(cutout.depth)} in${isRotated ? ' (rotated 90°)' : ''} at (${formatNumber(cutout.x)}, ${formatNumber(cutout.y)})`}</title>
              {/* Cut boundary */}
              <rect
                x={topLeft.x} y={topLeft.y} width={w} height={h}
                className={`cutout-opening ${isInvalid ? 'cutout-invalid' : ''}`}
              />
              {/* Appliance illustration rotated together with the opening */}
              {isRotated ? (
                <g transform={`translate(${topLeft.x + w}, ${topLeft.y}) rotate(90)`}>
                  {cutout.type === 'sink' ? (
                    <SinkIllustration x={0} y={0} w={h} h={w} />
                  ) : (
                    <HobIllustration x={0} y={0} w={h} h={w} />
                  )}
                </g>
              ) : cutout.type === 'sink' ? (
                <SinkIllustration x={topLeft.x} y={topLeft.y} w={w} h={h} />
              ) : (
                <HobIllustration x={topLeft.x} y={topLeft.y} w={w} h={h} />
              )}
              {/* Selection highlight */}
              {isSelected && (
                <rect
                  x={topLeft.x - 2} y={topLeft.y - 2} width={w + 4} height={h + 4}
                  className="cutout-selection"
                />
              )}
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

/** Schematic basin outline with drain mark. */
function SinkIllustration({ x, y, w, h }: { x: number; y: number; w: number; h: number }) {
  const pad = Math.min(w, h) * 0.12;
  const cx = x + w / 2;
  const cy = y + h / 2;
  const drainR = Math.min(w, h) * 0.06;
  return (
    <g className="cutout-illustration sink-illustration">
      {/* Basin outline with rounded corners */}
      <rect
        x={x + pad} y={y + pad}
        width={w - pad * 2} height={h - pad * 2}
        rx={Math.min(w, h) * 0.08}
        className="sink-basin"
      />
      {/* Drain */}
      <circle cx={cx} cy={cy + h * 0.1} r={drainR} className="sink-drain" />
      {/* Drain cross */}
      <line x1={cx - drainR * 0.7} y1={cy + h * 0.1} x2={cx + drainR * 0.7} y2={cy + h * 0.1} className="sink-drain-cross" />
      <line x1={cx} y1={cy + h * 0.1 - drainR * 0.7} x2={cx} y2={cy + h * 0.1 + drainR * 0.7} className="sink-drain-cross" />
      {/* Faucet area indicator */}
      <circle cx={cx} cy={y + pad * 1.5} r={drainR * 0.5} className="sink-faucet" />
    </g>
  );
}

/** Subtle burner rings. */
function HobIllustration({ x, y, w, h }: { x: number; y: number; w: number; h: number }) {
  const cols = w > h * 1.3 ? 2 : 1;
  const rows = h > w * 1.3 ? 2 : (cols === 2 ? 2 : 1);
  const cellW = w / cols;
  const cellH = h / rows;
  const maxR = Math.min(cellW, cellH) * 0.3;
  const burners: { cx: number; cy: number; r: number }[] = [];

  if (cols === 2 && rows === 2) {
    // 4 burners in a 2x2 grid
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 2; c++) {
        burners.push({
          cx: x + cellW * (c + 0.5),
          cy: y + cellH * (r + 0.5),
          r: maxR * (r === 0 && c === 0 ? 0.75 : (r === 1 && c === 1 ? 0.75 : 1)),
        });
      }
    }
  } else {
    // Single large burner centered
    burners.push({ cx: x + w / 2, cy: y + h / 2, r: maxR });
  }

  return (
    <g className="cutout-illustration hob-illustration">
      {burners.map((b, i) => (
        <g key={i}>
          <circle cx={b.cx} cy={b.cy} r={b.r} className="hob-ring-outer" />
          <circle cx={b.cx} cy={b.cy} r={b.r * 0.6} className="hob-ring-inner" />
          <circle cx={b.cx} cy={b.cy} r={b.r * 0.15} className="hob-center" />
        </g>
      ))}
    </g>
  );
}
