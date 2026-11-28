// Cutout management: sink and hob openings on a countertop.
// Every length is in inches; positions are from the outer top-left of the shape's bounding box.

import type { Point } from './geometry';

// ---- Types -------------------------------------------------------------------

export type CutoutType = 'sink' | 'hob';
export type CutoutRotation = 0 | 90;

export interface Cutout {
  id: string;
  type: CutoutType;
  /** Entered opening width in inches (at 0° orientation). */
  width: number;
  /** Entered opening depth in inches (at 0° orientation). */
  depth: number;
  /** Horizontal offset from countertop left bound to oriented opening left edge, inches. */
  x: number;
  /** Vertical offset from countertop top bound to oriented opening top edge, inches. */
  y: number;
  /** Quarter-turn orientation in degrees (0 or 90). */
  rotation: CutoutRotation;
}

/** Oriented footprint of a cutout on the plan, in inches. */
export function cutoutFootprint(cutout: Pick<Cutout, 'width' | 'depth' | 'rotation'>): {
  width: number;
  depth: number;
} {
  return cutout.rotation === 90
    ? { width: cutout.depth, depth: cutout.width }
    : { width: cutout.width, depth: cutout.depth };
}

/**
 * Rotate a cutout by 90° (toggling 0° <-> 90°) around its center.
 * Keeps entered width and depth unchanged and recalculates left/top offsets.
 */
export function rotateCutout(cutout: Cutout): Cutout {
  const oldFp = cutoutFootprint(cutout);
  const cx = cutout.x + oldFp.width / 2;
  const cy = cutout.y + oldFp.depth / 2;
  const nextRotation: CutoutRotation = cutout.rotation === 90 ? 0 : 90;
  const newFp = cutoutFootprint({ width: cutout.width, depth: cutout.depth, rotation: nextRotation });
  return {
    ...cutout,
    rotation: nextRotation,
    x: cx - newFp.width / 2,
    y: cy - newFp.depth / 2,
  };
}

export const CUTOUT_DEFAULTS: Record<CutoutType, { width: number; depth: number }> = {
  sink: { width: 30, depth: 18 },
  hob: { width: 28, depth: 20 },
};

// ---- ID generation -----------------------------------------------------------

let nextId = 1;
export function generateCutoutId(type: CutoutType): string {
  return `${type}-${nextId++}`;
}

/** Reset for tests. */
export function _resetCutoutIds(): void {
  nextId = 1;
}

// ---- Polygon containment -----------------------------------------------------

/**
 * True if point p is inside or on the boundary of the polygon defined by `outline`.
 * Uses the ray-casting algorithm. The outline must be a simple, closed polygon
 * (the last point connects back to the first).
 */
export function pointInPolygon(p: Point, outline: Point[]): boolean {
  const n = outline.length;
  let inside = false;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = outline[i].x, yi = outline[i].y;
    const xj = outline[j].x, yj = outline[j].y;
    // Check if point is exactly on a horizontal or vertical edge segment
    if (
      ((yi <= p.y && p.y <= yj) || (yj <= p.y && p.y <= yi)) &&
      p.x <= Math.max(xi, xj)
    ) {
      if (yi !== yj) {
        const xIntersect = ((p.y - yi) * (xj - xi)) / (yj - yi) + xi;
        if (xi === xj || p.x <= xIntersect) {
          inside = !inside;
        }
      }
    }
  }
  return inside;
}

/**
 * True if the rectangle is fully contained within the polygon.
 * Tests all four corners AND does edge-vs-edge intersection tests to handle
 * concave polygons where all corners may lie on solid regions but the rectangle
 * spans across an empty interior region.
 */
export function rectInPolygon(
  rx: number, ry: number, rw: number, rh: number, outline: Point[],
): boolean {
  // All four corners must be inside the polygon
  const corners: Point[] = [
    { x: rx, y: ry },
    { x: rx + rw, y: ry },
    { x: rx + rw, y: ry + rh },
    { x: rx, y: ry + rh },
  ];
  for (const c of corners) {
    if (!pointInPolygon(c, outline)) return false;
  }

  // The rectangle edges must not cross any polygon edge.
  // This catches the case where a cutout spans the empty middle of a U/L shape.
  const rectEdges: [Point, Point][] = [
    [corners[0], corners[1]],
    [corners[1], corners[2]],
    [corners[2], corners[3]],
    [corners[3], corners[0]],
  ];
  const n = outline.length;
  for (let i = 0; i < n; i++) {
    const a = outline[i];
    const b = outline[(i + 1) % n];
    for (const [c, d] of rectEdges) {
      if (segmentsIntersectProperly(a, b, c, d)) return false;
    }
  }

  // Also sample midpoints of the cutout edges and centre to catch concave gaps
  const midpoints: Point[] = [
    { x: rx + rw / 2, y: ry },        // top mid
    { x: rx + rw / 2, y: ry + rh },   // bottom mid
    { x: rx, y: ry + rh / 2 },        // left mid
    { x: rx + rw, y: ry + rh / 2 },   // right mid
    { x: rx + rw / 2, y: ry + rh / 2 }, // center
  ];
  for (const m of midpoints) {
    if (!pointInPolygon(m, outline)) return false;
  }

  return true;
}

/**
 * True if segments AB and CD cross each other properly (not just touching at endpoints).
 * Uses the cross-product orientation test.
 */
function segmentsIntersectProperly(a: Point, b: Point, c: Point, d: Point): boolean {
  const cross = (o: Point, p: Point, q: Point) =>
    (p.x - o.x) * (q.y - o.y) - (p.y - o.y) * (q.x - o.x);

  const d1 = cross(c, d, a);
  const d2 = cross(c, d, b);
  const d3 = cross(a, b, c);
  const d4 = cross(a, b, d);

  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) &&
      ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) {
    return true;
  }

  // Collinear cases: check if segments overlap
  if (d1 === 0 && onSegment(c, d, a)) return true;
  if (d2 === 0 && onSegment(c, d, b)) return true;
  if (d3 === 0 && onSegment(a, b, c)) return true;
  if (d4 === 0 && onSegment(a, b, d)) return true;

  return false;
}

function onSegment(p: Point, q: Point, r: Point): boolean {
  return (
    Math.min(p.x, q.x) <= r.x && r.x <= Math.max(p.x, q.x) &&
    Math.min(p.y, q.y) <= r.y && r.y <= Math.max(p.y, q.y)
  );
}

// ---- Overlap detection -------------------------------------------------------

/** True if two axis-aligned rectangles overlap (share interior area). Touching edges don't count. */
export function rectsOverlap(
  ax: number, ay: number, aw: number, ah: number,
  bx: number, by: number, bw: number, bh: number,
): boolean {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

// ---- Validation --------------------------------------------------------------

export interface CutoutValidation {
  valid: boolean;
  message: string;
}

/**
 * Validate a single cutout against the countertop outline and other cutouts.
 * Returns { valid: true } or { valid: false, message: 'reason' }.
 */
export function validateCutout(
  cutout: Cutout,
  outline: Point[],
  otherCutouts: Cutout[],
): CutoutValidation {
  if (cutout.width <= 0 || cutout.depth <= 0) {
    return { valid: false, message: 'Opening width and depth must be greater than 0.' };
  }

  const fp = cutoutFootprint(cutout);

  // Check containment within the countertop using the oriented footprint
  if (!rectInPolygon(cutout.x, cutout.y, fp.width, fp.depth, outline)) {
    return {
      valid: false,
      message: 'This opening extends beyond the countertop surface or crosses an empty region of the shape.',
    };
  }

  // Check overlap with other cutouts using each cutout's oriented footprint
  for (const other of otherCutouts) {
    if (other.id === cutout.id) continue;
    const otherFp = cutoutFootprint(other);
    if (rectsOverlap(
      cutout.x, cutout.y, fp.width, fp.depth,
      other.x, other.y, otherFp.width, otherFp.depth,
    )) {
      const otherLabel = other.type === 'sink' ? 'sink' : 'hob';
      return {
        valid: false,
        message: `This opening overlaps with the ${otherLabel} cutout. Move it or change its size.`,
      };
    }
  }

  return { valid: true, message: '' };
}

/**
 * Validate all cutouts against a (possibly changed) outline.
 * Returns a map of cutout id -> validation result. Only invalid cutouts appear.
 */
export function validateAllCutouts(
  cutouts: Cutout[],
  outline: Point[],
): Record<string, CutoutValidation> {
  const results: Record<string, CutoutValidation> = {};
  for (const cutout of cutouts) {
    const others = cutouts.filter((c) => c.id !== cutout.id);
    const result = validateCutout(cutout, outline, others);
    if (!result.valid) {
      results[cutout.id] = result;
    }
  }
  return results;
}

// ---- Placement ---------------------------------------------------------------

/**
 * Find a valid position for a new cutout on the countertop at a specific orientation.
 * Tries several candidate positions and returns the first valid one, or null.
 */
export function findValidPosition(
  type: CutoutType,
  width: number,
  depth: number,
  outline: Point[],
  existingCutouts: Cutout[],
  rotation: CutoutRotation = 0,
): { x: number; y: number } | null {
  const fp = cutoutFootprint({ width, depth, rotation });
  // Get bounding box of outline
  const xs = outline.map((p) => p.x);
  const ys = outline.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);

  // Try positions: center, then grid search
  const candidates: { x: number; y: number }[] = [];

  // Center of bounding box
  candidates.push({
    x: minX + (maxX - minX - fp.width) / 2,
    y: minY + (maxY - minY - fp.depth) / 2,
  });

  // Try positions with margin from edges, scanning in a grid
  const stepX = Math.max(1, Math.floor((maxX - minX) / 10));
  const stepY = Math.max(1, Math.floor((maxY - minY) / 10));
  for (let y = minY + 2; y + fp.depth <= maxY - 2; y += stepY) {
    for (let x = minX + 2; x + fp.width <= maxX - 2; x += stepX) {
      candidates.push({ x, y });
    }
  }

  // Also try near corners with small offsets
  const margin = 3;
  candidates.push({ x: minX + margin, y: minY + margin });
  candidates.push({ x: maxX - fp.width - margin, y: minY + margin });
  candidates.push({ x: minX + margin, y: maxY - fp.depth - margin });
  candidates.push({ x: maxX - fp.width - margin, y: maxY - fp.depth - margin });

  const dummyCutout: Cutout = { id: '__placement__', type, width, depth, x: 0, y: 0, rotation };
  for (const pos of candidates) {
    dummyCutout.x = pos.x;
    dummyCutout.y = pos.y;
    const result = validateCutout(dummyCutout, outline, existingCutouts);
    if (result.valid) return pos;
  }

  return null;
}

/**
 * Find a valid placement (position + orientation) for a new cutout.
 * Tries 0° first, then 90° if 0° cannot fit.
 */
export function findValidPlacement(
  type: CutoutType,
  width: number,
  depth: number,
  outline: Point[],
  existingCutouts: Cutout[],
): { x: number; y: number; rotation: CutoutRotation } | null {
  const pos0 = findValidPosition(type, width, depth, outline, existingCutouts, 0);
  if (pos0) return { ...pos0, rotation: 0 };

  const pos90 = findValidPosition(type, width, depth, outline, existingCutouts, 90);
  if (pos90) return { ...pos90, rotation: 90 };

  return null;
}
