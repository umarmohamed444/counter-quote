import { describe, expect, it } from 'vitest';
import {
  CANVAS,
  MAX_INCHES,
  SHAPES,
  SHAPE_TYPES,
  type ShapeType,
  buildGeometry,
  computeView,
  finishedLength,
  placeDimension,
  projectPoint,
  readDimensions,
  segmentLength,
  toFeet,
  toSquareFeet,
} from './geometry';

const text = (d: Record<string, number>) =>
  Object.fromEntries(Object.entries(d).map(([k, v]) => [k, String(v)]));

function build(shape: ShapeType, d: Record<string, number>) {
  const { dimensions, errors } = readDimensions(shape, text(d));
  expect(errors).toEqual({});
  return buildGeometry(shape, dimensions!);
}

describe('rectangle', () => {
  it('96 x 24 has 16 sq ft, and one 96 in edge is 8 linear ft', () => {
    const g = build('rectangle', { width: 96, depth: 24 });
    expect(toSquareFeet(g.area)).toBe(16);
    expect(toFeet(finishedLength(g, ['top']))).toBe(8);
  });

  it('depth 30 gives 20 sq ft and the selected edge stays 8 linear ft', () => {
    const g = build('rectangle', { width: 96, depth: 30 });
    expect(toSquareFeet(g.area)).toBe(20);
    expect(toFeet(finishedLength(g, ['top']))).toBe(8);
  });

  it('keeps the selection on the same edge when the shape is resized', () => {
    const before = build('rectangle', { width: 96, depth: 24 });
    const after = build('rectangle', { width: 96, depth: 30 });
    const right = (g: typeof before) => g.edges.find((e) => e.id === 'right')!.length;
    expect([right(before), right(after)]).toEqual([24, 30]);
    expect(toFeet(finishedLength(after, ['right']))).toBe(2.5);
  });

  it('keeps full precision internally', () => {
    const g = build('rectangle', { width: 96.125, depth: 24.0625 });
    expect(g.area).toBeCloseTo(96.125 * 24.0625, 10);
    expect(finishedLength(g, ['top'])).toBe(96.125);
  });
});

describe('L', () => {
  it('120 x 96 with two 24 in arms has 32 sq ft', () => {
    const g = build('l', { width: 120, height: 96, horizontalArmDepth: 24, verticalArmDepth: 24 });
    expect(toSquareFeet(g.area)).toBe(32);
    expect(g.edges.map((e) => e.length)).toEqual([120, 24, 96, 72, 24, 96]);
  });

  it('rejects an arm that leaves the other arm with no length', () => {
    const base = { width: '120', height: '96', horizontalArmDepth: '24', verticalArmDepth: '24' };
    expect(readDimensions('l', { ...base, horizontalArmDepth: '96' }).errors.horizontalArmDepth).toMatch(/less than the overall height/);
    expect(readDimensions('l', { ...base, horizontalArmDepth: '97' }).dimensions).toBeNull();
    expect(readDimensions('l', { ...base, verticalArmDepth: '120' }).errors.verticalArmDepth).toMatch(/less than the overall width/);
    expect(readDimensions('l', { ...base, verticalArmDepth: '119.5' }).dimensions).not.toBeNull();
  });
});

describe('U', () => {
  const u = { width: 100, height: 60, leftArmWidth: 24, rightArmWidth: 24, backDepth: 20 };

  it('100 x 60 with 24 in arms and a 20 in back has a 52 in opening', () => {
    const g = build('u', u);
    expect(g.edges.find((e) => e.id === 'inner-back')!.length).toBe(52);
    expect(g.area).toBe(100 * 60 - 52 * 40);
  });

  it('rejects arms that together use the whole width', () => {
    const result = readDimensions('u', text({ ...u, leftArmWidth: 50, rightArmWidth: 50 }));
    expect(result.dimensions).toBeNull();
    expect(result.errors.leftArmWidth).toMatch(/no opening/);
    expect(result.errors.rightArmWidth).toMatch(/no opening/);
    expect(readDimensions('u', text({ ...u, leftArmWidth: 49, rightArmWidth: 50 })).dimensions).not.toBeNull();
  });

  it('rejects a back as deep as the whole U', () => {
    expect(readDimensions('u', text({ ...u, backDepth: 60 })).errors.backDepth).toMatch(/less than the overall height/);
  });
});

describe('reading typed values', () => {
  const rect = { width: '96', depth: '24' };

  it('flags empty, non-numeric, zero, negative and oversized fields', () => {
    expect(readDimensions('rectangle', { ...rect, width: '' }).errors.width).toBe('Enter the overall width in inches.');
    expect(readDimensions('rectangle', { ...rect, depth: '   ' }).errors.depth).toBe('Enter the depth in inches.');
    expect(readDimensions('rectangle', { ...rect, width: 'abc' }).errors.width).toMatch(/Enter a number/);
    expect(readDimensions('rectangle', { ...rect, width: '0' }).errors.width).toBe('Must be greater than 0.');
    expect(readDimensions('rectangle', { ...rect, width: '-4' }).errors.width).toBe('Must be greater than 0.');
    expect(readDimensions('rectangle', { ...rect, width: String(MAX_INCHES + 1) }).errors.width).toMatch(/or less/);
  });

  it('reports every bad field at once and returns no dimensions', () => {
    const result = readDimensions('rectangle', { width: '', depth: '-1' });
    expect(Object.keys(result.errors).sort()).toEqual(['depth', 'width']);
    expect(result.dimensions).toBeNull();
  });

  it('accepts positive decimals', () => {
    expect(readDimensions('rectangle', { width: '96.5', depth: '.5' }).dimensions).toEqual({ width: 96.5, depth: 0.5 });
  });
});

describe('every shape', () => {
  it.each(SHAPE_TYPES)('%s: defaults are valid and edge ids are unique, one per outline point', (shape) => {
    const def = SHAPES[shape];
    const { dimensions, errors } = readDimensions(shape, text(def.defaults));
    expect(errors).toEqual({});
    const g = buildGeometry(shape, dimensions!);
    expect(g.edges).toHaveLength(g.outline.length);
    expect(new Set(g.edges.map((e) => e.id)).size).toBe(g.edges.length);
  });

  it.each(SHAPE_TYPES)('%s: edges join up into a closed loop and add up to the perimeter', (shape) => {
    const g = buildGeometry(shape, SHAPES[shape].defaults);
    g.edges.forEach((e, i) => expect(e.to).toEqual(g.edges[(i + 1) % g.edges.length].from));
    const perimeter = g.outline.reduce((sum, p, i) => sum + segmentLength(p, g.outline[(i + 1) % g.outline.length]), 0);
    expect(finishedLength(g, g.edges.map((e) => e.id))).toBeCloseTo(perimeter, 10);
  });

  it.each(SHAPE_TYPES)('%s: each drawn dimension equals the measurement it is named after', (shape) => {
    const d = SHAPES[shape].defaults;
    const g = buildGeometry(shape, d);
    expect(g.dimensions.map((x) => x.key).sort()).toEqual(SHAPES[shape].fields.map((f) => f.key).sort());
    for (const dim of g.dimensions) expect(segmentLength(dim.from, dim.to)).toBe(d[dim.key]);
  });
});

describe('preview scale', () => {
  const scaleFor = (w: number, h: number) => computeView(w, h).scale;

  it('stays put for ordinary edits and only shrinks when the shape outgrows the visible area', () => {
    expect(scaleFor(90, 24)).toBe(scaleFor(96, 30));
    expect(scaleFor(110, 24)).toBe(scaleFor(120, 40));
    expect(scaleFor(120.5, 24)).toBeLessThan(scaleFor(120, 24));
    expect(scaleFor(300, 24)).toBeLessThan(scaleFor(120, 24));
  });

  it('draws 1 inch the same length in both directions', () => {
    const v = computeView(120, 96);
    const a = projectPoint(v, { x: 0, y: 0 });
    const b = projectPoint(v, { x: 10, y: 10 });
    expect(b.x - a.x).toBeCloseTo(b.y - a.y, 10);
  });

  it.each([
    [1, 1], [96, 24], [120, 96], [100, 60], [1000, 40], [40, 1000], [1000, 1000], [100.01, 500.5],
  ])('keeps a %s x %s in shape and all its dimension labels inside the canvas', (w, h) => {
    const view = computeView(w, h);
    const far = projectPoint(view, { x: w, y: h });
    const near = projectPoint(view, { x: 0, y: 0 });
    expect(near.x).toBeGreaterThanOrEqual(CANVAS.left - 1e-9);
    expect(near.y).toBeGreaterThanOrEqual(CANVAS.top - 1e-9);
    expect(far.x).toBeLessThanOrEqual(CANVAS.width - CANVAS.right + 1e-9);
    expect(far.y).toBeLessThanOrEqual(CANVAS.height - CANVAS.bottom + 1e-9);

    for (const shape of SHAPE_TYPES) {
      const g = buildGeometry(shape, scaled(shape, w, h));
      const v = computeView(g.width, g.height);
      for (const dim of g.dimensions) {
        const { label } = placeDimension(v, dim);
        expect(label.x - label.width / 2).toBeGreaterThanOrEqual(0);
        expect(label.x + label.width / 2).toBeLessThanOrEqual(CANVAS.width);
        expect(label.y - label.height / 2).toBeGreaterThanOrEqual(0);
        expect(label.y + label.height / 2).toBeLessThanOrEqual(CANVAS.height);
      }
    }
  });
});

/** Valid measurements for any shape with the given overall size. */
function scaled(shape: ShapeType, w: number, h: number): Record<string, number> {
  if (shape === 'rectangle') return { width: w, depth: h };
  if (shape === 'l') return { width: w, height: h, horizontalArmDepth: h / 4, verticalArmDepth: w / 4 };
  return { width: w, height: h, leftArmWidth: w / 4, rightArmWidth: w / 4, backDepth: h / 4 };
}
