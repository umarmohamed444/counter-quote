import { describe, expect, it, beforeEach } from 'vitest';
import {
  pointInPolygon,
  rectInPolygon,
  rectsOverlap,
  cutoutFootprint,
  rotateCutout,
  validateCutout,
  validateAllCutouts,
  findValidPosition,
  findValidPlacement,
  _resetCutoutIds,
  generateCutoutId,
} from './cutouts';
import type { Cutout } from './cutouts';
import type { Point } from './geometry';
import { SHAPES } from './geometry';

beforeEach(() => _resetCutoutIds());

// ---- Point in polygon --------------------------------------------------------

describe('pointInPolygon', () => {
  const rect: Point[] = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 24 }, { x: 0, y: 24 }];

  it('returns true for a point clearly inside', () => {
    expect(pointInPolygon({ x: 50, y: 12 }, rect)).toBe(true);
  });

  it('returns false for a point clearly outside', () => {
    expect(pointInPolygon({ x: 150, y: 12 }, rect)).toBe(false);
    expect(pointInPolygon({ x: 50, y: 30 }, rect)).toBe(false);
  });

  it('returns true for a point on the boundary', () => {
    // Ray-casting may or may not include exact boundary points (vertices, edges);
    // what matters is that interior points are detected and exterior are not.
    // The midpoint of a horizontal edge is reliably detected.
    expect(pointInPolygon({ x: 50, y: 0 }, rect)).toBe(true);
    expect(pointInPolygon({ x: 50, y: 24 }, rect)).toBe(true);
  });

  it('handles U-shape empty interior', () => {
    // U-shape: 100x60, left arm 24, right arm 24, back 20
    const outline = SHAPES.u.outline({ width: 100, height: 60, leftArmWidth: 24, rightArmWidth: 24, backDepth: 20 });
    // Point in the empty middle of the U
    expect(pointInPolygon({ x: 50, y: 30 }, outline)).toBe(false);
    // Point on the back (solid)
    expect(pointInPolygon({ x: 50, y: 10 }, outline)).toBe(true);
    // Point on left arm (solid)
    expect(pointInPolygon({ x: 12, y: 40 }, outline)).toBe(true);
  });
});

// ---- Rectangle in polygon ----------------------------------------------------

describe('rectInPolygon', () => {
  it('a cutout fully inside a rectangle is valid', () => {
    const rect: Point[] = [{ x: 0, y: 0 }, { x: 96, y: 0 }, { x: 96, y: 24 }, { x: 0, y: 24 }];
    expect(rectInPolygon(12, 3, 30, 18, rect)).toBe(true);
  });

  it('a cutout that extends outside is invalid', () => {
    const rect: Point[] = [{ x: 0, y: 0 }, { x: 96, y: 0 }, { x: 96, y: 24 }, { x: 0, y: 24 }];
    expect(rectInPolygon(80, 3, 30, 18, rect)).toBe(false); // extends past right
  });

  it('rejects a cutout that spans the empty middle of a U', () => {
    // Acceptance check 4: U 100x60, 24 in arms, 20 in back
    // Opening from x=20 to x=80, y=25 to y=35 — crosses the empty middle
    const outline = SHAPES.u.outline({ width: 100, height: 60, leftArmWidth: 24, rightArmWidth: 24, backDepth: 20 });
    expect(rectInPolygon(20, 25, 60, 10, outline)).toBe(false);
  });

  it('accepts a cutout that fits on a U arm', () => {
    const outline = SHAPES.u.outline({ width: 100, height: 60, leftArmWidth: 24, rightArmWidth: 24, backDepth: 20 });
    // On the left arm
    expect(rectInPolygon(2, 22, 20, 10, outline)).toBe(true);
    // On the back
    expect(rectInPolygon(30, 2, 40, 16, outline)).toBe(true);
  });

  it('rejects a cutout where all corners are on stone but it crosses the void (U-shape)', () => {
    // This is the key concave-shape test.
    // U: 100x60, leftArm 24, rightArm 24, back 20
    // Cutout: x=20 y=25 w=60 h=10
    // Corners: (20,25) on left arm edge, (80,25) on right arm edge,
    //          (80,35) on right arm, (20,35) on left arm
    // But the rectangle spans the empty region y>20 between x=24 and x=76
    const outline = SHAPES.u.outline({ width: 100, height: 60, leftArmWidth: 24, rightArmWidth: 24, backDepth: 20 });
    expect(rectInPolygon(20, 25, 60, 10, outline)).toBe(false);
  });

  it('handles L-shape concavity', () => {
    // L: 120x96, horizontalArmDepth 24, verticalArmDepth 24
    const outline = SHAPES.l.outline({ width: 120, height: 96, horizontalArmDepth: 24, verticalArmDepth: 24 });
    // In the empty bottom-right
    expect(rectInPolygon(30, 30, 80, 60, outline)).toBe(false);
    // On the top arm
    expect(rectInPolygon(30, 2, 60, 20, outline)).toBe(true);
    // On the left arm
    expect(rectInPolygon(2, 30, 20, 60, outline)).toBe(true);
  });
});

// ---- Overlap detection -------------------------------------------------------

describe('rectsOverlap', () => {
  it('detects overlapping rectangles', () => {
    expect(rectsOverlap(0, 0, 10, 10, 5, 5, 10, 10)).toBe(true);
  });

  it('touching edges do not overlap', () => {
    expect(rectsOverlap(0, 0, 10, 10, 10, 0, 10, 10)).toBe(false);
  });

  it('separated rectangles do not overlap', () => {
    expect(rectsOverlap(0, 0, 10, 10, 20, 20, 10, 10)).toBe(false);
  });
});

// ---- Cutout validation -------------------------------------------------------

describe('validateCutout', () => {
  const rectOutline: Point[] = [{ x: 0, y: 0 }, { x: 96, y: 0 }, { x: 96, y: 24 }, { x: 0, y: 24 }];

  it('accepts a cutout that fits inside a rectangle', () => {
    const cutout: Cutout = { id: 'sink-1', type: 'sink', width: 30, depth: 18, x: 12, y: 3, rotation: 0 };
    expect(validateCutout(cutout, rectOutline, []).valid).toBe(true);
  });

  it('rejects a cutout that extends outside', () => {
    const cutout: Cutout = { id: 'sink-1', type: 'sink', width: 30, depth: 18, x: 80, y: 3, rotation: 0 };
    expect(validateCutout(cutout, rectOutline, []).valid).toBe(false);
  });

  it('rejects overlapping cutouts', () => {
    const sink: Cutout = { id: 'sink-1', type: 'sink', width: 30, depth: 18, x: 12, y: 3, rotation: 0 };
    const hob: Cutout = { id: 'hob-1', type: 'hob', width: 28, depth: 18, x: 20, y: 3, rotation: 0 };
    const result = validateCutout(hob, rectOutline, [sink]);
    expect(result.valid).toBe(false);
    expect(result.message).toMatch(/overlaps with the sink/);
  });

  it('accepts non-overlapping cutouts', () => {
    const sink: Cutout = { id: 'sink-1', type: 'sink', width: 30, depth: 18, x: 2, y: 3, rotation: 0 };
    const hob: Cutout = { id: 'hob-1', type: 'hob', width: 28, depth: 18, x: 60, y: 3, rotation: 0 };
    expect(validateCutout(hob, rectOutline, [sink]).valid).toBe(true);
  });

  it('rejects zero or negative dimensions', () => {
    const cutout: Cutout = { id: 'sink-1', type: 'sink', width: 0, depth: 18, x: 12, y: 3, rotation: 0 };
    expect(validateCutout(cutout, rectOutline, []).valid).toBe(false);
  });
});

describe('validateAllCutouts', () => {
  it('returns errors only for invalid cutouts', () => {
    const rectOutline: Point[] = [{ x: 0, y: 0 }, { x: 96, y: 0 }, { x: 96, y: 24 }, { x: 0, y: 24 }];
    const sink: Cutout = { id: 'sink-1', type: 'sink', width: 30, depth: 18, x: 2, y: 3, rotation: 0 };
    const hob: Cutout = { id: 'hob-1', type: 'hob', width: 28, depth: 18, x: 60, y: 3, rotation: 0 };
    const errors = validateAllCutouts([sink, hob], rectOutline);
    expect(Object.keys(errors)).toHaveLength(0);
  });

  it('detects when resizing makes a cutout invalid', () => {
    // Cutout was valid on 96x24 but not on 40x24
    const smallOutline: Point[] = [{ x: 0, y: 0 }, { x: 40, y: 0 }, { x: 40, y: 24 }, { x: 0, y: 24 }];
    const sink: Cutout = { id: 'sink-1', type: 'sink', width: 30, depth: 18, x: 12, y: 3, rotation: 0 };
    const errors = validateAllCutouts([sink], smallOutline);
    expect(errors['sink-1']).toBeDefined();
    expect(errors['sink-1'].valid).toBe(false);
  });
});

// ---- Placement ---------------------------------------------------------------

describe('findValidPosition', () => {
  it('finds a valid position on a rectangle', () => {
    const rectOutline: Point[] = [{ x: 0, y: 0 }, { x: 96, y: 0 }, { x: 96, y: 24 }, { x: 0, y: 24 }];
    const pos = findValidPosition('sink', 30, 18, rectOutline, []);
    expect(pos).not.toBeNull();
    // The returned position should be valid
    expect(rectInPolygon(pos!.x, pos!.y, 30, 18, rectOutline)).toBe(true);
  });

  it('returns null when the cutout cannot fit', () => {
    const tinyOutline: Point[] = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }];
    const pos = findValidPosition('sink', 30, 18, tinyOutline, []);
    expect(pos).toBeNull();
  });
});

// ---- ID generation -----------------------------------------------------------

describe('generateCutoutId', () => {
  it('generates unique ids', () => {
    const a = generateCutoutId('sink');
    const b = generateCutoutId('sink');
    const c = generateCutoutId('hob');
    expect(a).not.toBe(b);
    expect(b).not.toBe(c);
  });
});

// ---- Concave-shape acceptance check 4 ----------------------------------------

describe('acceptance check 4: U-shape concave containment', () => {
  it('rejects an opening spanning x=20..80, y=25..35 on a 100×60 U with 24 in arms and 20 in back', () => {
    const dims = { width: 100, height: 60, leftArmWidth: 24, rightArmWidth: 24, backDepth: 20 };
    const outline = SHAPES.u.outline(dims);
    const cutout: Cutout = { id: 'test-1', type: 'sink', width: 60, depth: 10, x: 20, y: 25, rotation: 0 };
    const result = validateCutout(cutout, outline, []);
    expect(result.valid).toBe(false);
    expect(result.message).toMatch(/beyond the countertop|crosses an empty region/);
  });
});

// ---- 90° rotation ------------------------------------------------------------

describe('90° cutout rotation', () => {
  it('derives oriented footprint without mutating entered width and depth', () => {
    const sink: Cutout = { id: 'sink-1', type: 'sink', width: 30, depth: 18, x: 10, y: 10, rotation: 0 };
    expect(cutoutFootprint(sink)).toEqual({ width: 30, depth: 18 });

    const rotated = rotateCutout(sink);
    expect(rotated.rotation).toBe(90);
    expect(rotated.width).toBe(30);
    expect(rotated.depth).toBe(18);
    expect(cutoutFootprint(rotated)).toEqual({ width: 18, depth: 30 });
    // Center preserved: old center (25, 19) -> new x = 25 - 9 = 16, y = 19 - 15 = 4
    expect(rotated.x).toBe(16);
    expect(rotated.y).toBe(4);
  });

  it('fits a 30×18 sink rotated to 18×30 on a 100×60 U left arm at (3, 25), rejects rotating back, and fits again', () => {
    const outline = SHAPES.u.outline({ width: 100, height: 60, leftArmWidth: 24, rightArmWidth: 24, backDepth: 20 });
    const rotatedSink: Cutout = { id: 'sink-1', type: 'sink', width: 30, depth: 18, x: 3, y: 25, rotation: 90 };

    // Valid at 90° on the 24 in left arm
    expect(validateCutout(rotatedSink, outline, []).valid).toBe(true);

    // Rotating back around the same center (12, 40) -> (-3, 31) with 30×18 footprint -> invalid
    const rotatedBack = rotateCutout(rotatedSink);
    expect(rotatedBack.rotation).toBe(0);
    expect(rotatedBack.x).toBe(-3);
    expect(rotatedBack.y).toBe(31);
    expect(validateCutout(rotatedBack, outline, []).valid).toBe(false);

    // Rotating again restores (3, 25) and is valid
    const rotatedAgain = rotateCutout(rotatedBack);
    expect(rotatedAgain).toEqual(rotatedSink);
    expect(validateCutout(rotatedAgain, outline, []).valid).toBe(true);
  });

  it('checks overlap using oriented footprints', () => {
    const rectOutline: Point[] = [{ x: 0, y: 0 }, { x: 96, y: 0 }, { x: 96, y: 40 }, { x: 0, y: 40 }];
    const sink: Cutout = { id: 'sink-1', type: 'sink', width: 30, depth: 18, x: 10, y: 5, rotation: 90 }; // 18x30: x=10..28, y=5..35
    const hob: Cutout = { id: 'hob-1', type: 'hob', width: 20, depth: 18, x: 25, y: 20, rotation: 0 }; // x=25..45, y=20..38
    expect(validateCutout(hob, rectOutline, [sink]).valid).toBe(false);
  });

  it('tries 90° orientation during automatic placement when 0° cannot fit', () => {
    // Vertical 24 x 60 rectangle: 30 x 18 cannot fit at 0°, but fits at 90° (18 x 30)
    const narrowVertical: Point[] = [{ x: 0, y: 0 }, { x: 24, y: 0 }, { x: 24, y: 60 }, { x: 0, y: 60 }];
    const placement = findValidPlacement('sink', 30, 18, narrowVertical, []);
    expect(placement).not.toBeNull();
    expect(placement!.rotation).toBe(90);
    const placed: Cutout = { id: 'sink-1', type: 'sink', width: 30, depth: 18, ...placement! };
    expect(validateCutout(placed, narrowVertical, []).valid).toBe(true);
  });
});
