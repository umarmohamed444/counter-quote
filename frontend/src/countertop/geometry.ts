// Countertop geometry. Plain functions with no React in them, so they can run
// (and be tested) on their own. Every length is in inches, y points down the
// screen, and (0, 0) is the top-left corner of the shape's bounding box.

export type ShapeType = 'rectangle' | 'l' | 'u';
export type Dimensions = Record<string, number>;
export type Side = 'top' | 'right' | 'bottom' | 'left';

export interface Point { x: number; y: number }
export interface Field { key: string; label: string; hint?: string }
export interface Edge { id: string; label: string; from: Point; to: Point; length: number }
/** A measurement drawn on the sketch: a segment of the outline, annotated on one side. */
export interface Dimension { key: string; from: Point; to: Point; side: Side }

export interface Geometry {
  outline: Point[];
  edges: Edge[];
  dimensions: Dimension[];
  area: number; // square inches
  width: number; // overall, inches
  height: number;
}

interface ShapeDef {
  label: string;
  fields: Field[];
  defaults: Dimensions;
  /** One entry per outline point: edge i runs from outline[i] to outline[i + 1], wrapping around. */
  edges: { id: string; label: string }[];
  outline(d: Dimensions): Point[];
  dimensions(d: Dimensions): Dimension[];
  /** Rules that involve several fields. Only called once every field is a valid number. */
  check(d: Dimensions): Record<string, string>;
}

export const MAX_INCHES = 1000;
const IN_PER_FT = 12;
const SQ_IN_PER_SQ_FT = 144;

const pt = (x: number, y: number): Point => ({ x, y });

const numberFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
/** Display only: full precision is kept everywhere else. */
export const formatNumber = (n: number) => numberFormat.format(n);

export const toFeet = (inches: number) => inches / IN_PER_FT;
export const toSquareFeet = (squareInches: number) => squareInches / SQ_IN_PER_SQ_FT;

// Each shape lists its edges in outline order, clockwise from the top-left
// corner. The ids are names, not positions, so they stay attached to the same
// physical edge when a measurement changes.
export const SHAPES: Record<ShapeType, ShapeDef> = {
  rectangle: {
    label: 'Rectangle',
    fields: [
      { key: 'width', label: 'Overall width' },
      { key: 'depth', label: 'Depth' },
    ],
    defaults: { width: 96, depth: 24 },
    edges: [
      { id: 'top', label: 'Top edge' },
      { id: 'right', label: 'Right edge' },
      { id: 'bottom', label: 'Bottom edge' },
      { id: 'left', label: 'Left edge' },
    ],
    outline: ({ width, depth }) => [pt(0, 0), pt(width, 0), pt(width, depth), pt(0, depth)],
    dimensions: ({ width, depth }) => [
      { key: 'width', from: pt(0, 0), to: pt(width, 0), side: 'top' },
      { key: 'depth', from: pt(width, 0), to: pt(width, depth), side: 'right' },
    ],
    check: () => ({}),
  },

  // Arms run along the top and the left side.
  l: {
    label: 'L-shape',
    fields: [
      { key: 'width', label: 'Overall width' },
      { key: 'height', label: 'Overall height' },
      { key: 'horizontalArmDepth', label: 'Horizontal arm depth', hint: 'top arm' },
      { key: 'verticalArmDepth', label: 'Vertical arm depth', hint: 'left arm' },
    ],
    defaults: { width: 120, height: 96, horizontalArmDepth: 24, verticalArmDepth: 24 },
    edges: [
      { id: 'top', label: 'Top edge' },
      { id: 'top-end', label: 'Right end of top arm' },
      { id: 'inner-top', label: 'Inside edge of top arm' },
      { id: 'inner-left', label: 'Inside edge of left arm' },
      { id: 'left-end', label: 'Bottom end of left arm' },
      { id: 'left', label: 'Left edge' },
    ],
    outline: ({ width: w, height: h, horizontalArmDepth: a, verticalArmDepth: b }) => [
      pt(0, 0), pt(w, 0), pt(w, a), pt(b, a), pt(b, h), pt(0, h),
    ],
    dimensions: ({ width: w, height: h, horizontalArmDepth: a, verticalArmDepth: b }) => [
      { key: 'width', from: pt(0, 0), to: pt(w, 0), side: 'top' },
      { key: 'height', from: pt(0, 0), to: pt(0, h), side: 'left' },
      { key: 'horizontalArmDepth', from: pt(w, 0), to: pt(w, a), side: 'right' },
      { key: 'verticalArmDepth', from: pt(0, h), to: pt(b, h), side: 'bottom' },
    ],
    check: ({ width, height, horizontalArmDepth, verticalArmDepth }) => {
      const errors: Record<string, string> = {};
      if (horizontalArmDepth >= height)
        errors.horizontalArmDepth = `Must be less than the overall height (${formatNumber(height)} in), or the left arm has no length.`;
      if (verticalArmDepth >= width)
        errors.verticalArmDepth = `Must be less than the overall width (${formatNumber(width)} in), or the top arm has no length.`;
      return errors;
    },
  },

  // The back runs along the top and the opening faces down.
  u: {
    label: 'U-shape',
    fields: [
      { key: 'width', label: 'Overall width' },
      { key: 'height', label: 'Overall height' },
      { key: 'leftArmWidth', label: 'Left arm width' },
      { key: 'rightArmWidth', label: 'Right arm width' },
      { key: 'backDepth', label: 'Back depth' },
    ],
    defaults: { width: 100, height: 60, leftArmWidth: 24, rightArmWidth: 24, backDepth: 20 },
    edges: [
      { id: 'top', label: 'Top edge' },
      { id: 'right', label: 'Right edge' },
      { id: 'right-end', label: 'Bottom end of right arm' },
      { id: 'inner-right', label: 'Inside edge of right arm' },
      { id: 'inner-back', label: 'Inside edge of back' },
      { id: 'inner-left', label: 'Inside edge of left arm' },
      { id: 'left-end', label: 'Bottom end of left arm' },
      { id: 'left', label: 'Left edge' },
    ],
    outline: ({ width: w, height: h, leftArmWidth: l, rightArmWidth: r, backDepth: d }) => [
      pt(0, 0), pt(w, 0), pt(w, h), pt(w - r, h), pt(w - r, d), pt(l, d), pt(l, h), pt(0, h),
    ],
    dimensions: ({ width: w, height: h, leftArmWidth: l, rightArmWidth: r, backDepth: d }) => [
      { key: 'width', from: pt(0, 0), to: pt(w, 0), side: 'top' },
      { key: 'height', from: pt(0, 0), to: pt(0, h), side: 'left' },
      { key: 'leftArmWidth', from: pt(0, h), to: pt(l, h), side: 'bottom' },
      { key: 'rightArmWidth', from: pt(w - r, h), to: pt(w, h), side: 'bottom' },
      { key: 'backDepth', from: pt(w, 0), to: pt(w, d), side: 'right' },
    ],
    check: ({ width, height, leftArmWidth, rightArmWidth, backDepth }) => {
      const errors: Record<string, string> = {};
      const arms = leftArmWidth + rightArmWidth;
      if (arms >= width) {
        const message = `The arms total ${formatNumber(arms)} in, which leaves no opening. Keep them under the overall width (${formatNumber(width)} in).`;
        errors.leftArmWidth = message;
        errors.rightArmWidth = message;
      }
      if (backDepth >= height)
        errors.backDepth = `Must be less than the overall height (${formatNumber(height)} in), or the arms have no length.`;
      return errors;
    },
  },
};

export const SHAPE_TYPES = Object.keys(SHAPES) as ShapeType[];

// ---- Reading and validating what the user typed -------------------------------

export interface ReadResult {
  /** The parsed measurements, or null when any field is invalid. */
  dimensions: Dimensions | null;
  /** Field key -> message. Empty when everything is valid. */
  errors: Record<string, string>;
}

export function readDimensions(shape: ShapeType, raw: Record<string, string>): ReadResult {
  const def = SHAPES[shape];
  const dimensions: Dimensions = {};
  const errors: Record<string, string> = {};

  for (const { key, label } of def.fields) {
    const text = (raw[key] ?? '').trim();
    const value = Number(text);
    if (text === '') errors[key] = `Enter the ${label.toLowerCase()} in inches.`;
    else if (!Number.isFinite(value)) errors[key] = 'Enter a number, like 96 or 24.5.';
    else if (value <= 0) errors[key] = 'Must be greater than 0.';
    else if (value > MAX_INCHES) errors[key] = `Must be ${formatNumber(MAX_INCHES)} in or less.`;
    else dimensions[key] = value;
  }

  if (Object.keys(errors).length === 0) Object.assign(errors, def.check(dimensions));
  return Object.keys(errors).length === 0 ? { dimensions, errors } : { dimensions: null, errors };
}

// ---- One outline, everything else derived from it ------------------------------

export function buildGeometry(shape: ShapeType, d: Dimensions): Geometry {
  const def = SHAPES[shape];
  const outline = def.outline(d);
  const edges = def.edges.map((edge, i) => {
    const from = outline[i];
    const to = outline[(i + 1) % outline.length];
    return { ...edge, from, to, length: Math.hypot(to.x - from.x, to.y - from.y) };
  });
  return {
    outline,
    edges,
    dimensions: def.dimensions(d),
    area: polygonArea(outline),
    width: Math.max(...outline.map((p) => p.x)),
    height: Math.max(...outline.map((p) => p.y)),
  };
}

/** Shoelace formula, in square inches. */
export function polygonArea(outline: Point[]): number {
  let twice = 0;
  outline.forEach((p, i) => {
    const q = outline[(i + 1) % outline.length];
    twice += p.x * q.y - q.x * p.y;
  });
  return Math.abs(twice) / 2;
}

export const segmentLength = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);

/** Combined length, in inches, of the edges whose ids are listed. */
export function finishedLength(geometry: Geometry, ids: readonly string[]): number {
  return geometry.edges.filter((e) => ids.includes(e.id)).reduce((sum, e) => sum + e.length, 0);
}

// ---- Putting the outline on the canvas -----------------------------------------

// The SVG has a fixed canvas. The shape is drawn at a scale chosen from the
// size of the "visible area" in inches, and that area only grows in whole
// steps. Nudging a measurement therefore changes the drawing, not the scale,
// and the scale only drops when the shape would otherwise run out of room.
export const CANVAS = { width: 560, height: 400, left: 84, right: 84, top: 48, bottom: 56 };
const VIEW_STEP = 24;
const MIN_VIEW_WIDTH = 96;
const MIN_VIEW_HEIGHT = 48;
// How far a dimension line sits from the edge it measures. Side lines sit further
// out because their label is a wide box centred on the line.
const OFFSET_TOP_BOTTOM = 28;
const OFFSET_SIDE = 40;

export interface View {
  scale: number; // canvas units per inch
  originX: number; // canvas position of the visible area's top-left corner
  originY: number;
  viewWidth: number; // visible area, inches
  viewHeight: number;
  gridInches: number;
}

export function computeView(width: number, height: number): View {
  const viewWidth = Math.max(MIN_VIEW_WIDTH, Math.ceil(width / VIEW_STEP) * VIEW_STEP);
  const viewHeight = Math.max(MIN_VIEW_HEIGHT, Math.ceil(height / VIEW_STEP) * VIEW_STEP);
  const availableWidth = CANVAS.width - CANVAS.left - CANVAS.right;
  const availableHeight = CANVAS.height - CANVAS.top - CANVAS.bottom;
  const scale = Math.min(availableWidth / viewWidth, availableHeight / viewHeight);
  return {
    scale,
    originX: CANVAS.left + (availableWidth - viewWidth * scale) / 2,
    originY: CANVAS.top + (availableHeight - viewHeight * scale) / 2,
    viewWidth,
    viewHeight,
    gridInches: scale * IN_PER_FT >= 8 ? IN_PER_FT : IN_PER_FT * 10,
  };
}

export const projectPoint = (view: View, p: Point): Point => ({
  x: view.originX + p.x * view.scale,
  y: view.originY + p.y * view.scale,
});

const NORMALS: Record<Side, Point> = {
  top: pt(0, -1),
  right: pt(1, 0),
  bottom: pt(0, 1),
  left: pt(-1, 0),
};
const clamp = (n: number, min: number, max: number) => Math.min(Math.max(n, min), max);

export interface DimensionLayout {
  line: [Point, Point];
  extensions: [Point, Point][];
  ticks: [Point, Point][];
  span: [Point, Point]; // the measured segment itself, for highlighting
  label: { x: number; y: number; width: number; height: number; text: string };
}

/** Where to draw a dimension line and its label, kept inside the canvas. */
export function placeDimension(view: View, dimension: Dimension): DimensionLayout {
  const a = projectPoint(view, dimension.from);
  const b = projectPoint(view, dimension.to);
  const n = NORMALS[dimension.side];
  const shift = (p: Point, distance: number) => pt(p.x + n.x * distance, p.y + n.y * distance);
  const tick = (p: Point): [Point, Point] => [
    pt(p.x - n.y * 6, p.y + n.x * 6),
    pt(p.x + n.y * 6, p.y - n.x * 6),
  ];

  const offset = n.x === 0 ? OFFSET_TOP_BOTTOM : OFFSET_SIDE;
  const lineA = shift(a, offset);
  const lineB = shift(b, offset);
  const text = `${formatNumber(segmentLength(dimension.from, dimension.to))} in`;
  const width = Math.max(56, text.length * 8.8 + 18);
  const height = 30;

  return {
    line: [lineA, lineB],
    extensions: [
      [shift(a, 4), shift(a, offset + 6)],
      [shift(b, 4), shift(b, offset + 6)],
    ],
    ticks: [tick(lineA), tick(lineB)],
    span: [a, b],
    label: {
      x: clamp((lineA.x + lineB.x) / 2, width / 2 + 2, CANVAS.width - width / 2 - 2),
      y: clamp((lineA.y + lineB.y) / 2, height / 2 + 2, CANVAS.height - height / 2 - 2),
      width,
      height,
      text,
    },
  };
}
