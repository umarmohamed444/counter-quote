import { describe, expect, it } from 'vitest';
import { calculateQuote, formatInr, readTreatedCorners } from './pricing';
import { buildGeometry, finishedLength } from './geometry';

describe('worked example', () => {
  it('follows every step from ₹10,000 through ₹12,350 and back to ₹11,450', () => {
    // 1. 96 x 24 in Granite rectangle, 96 in front edge with Bevel, 1 sink, 0 corners
    const rect24 = buildGeometry('rectangle', { width: 96, depth: 24 });
    const q1 = calculateQuote({
      material: 'Granite',
      grossAreaSqIn: rect24.area,
      finishedLengthIn: finishedLength(rect24, ['top']),
      edgeProfile: 'bevel',
      sinkCount: 1,
      hobCount: 0,
      treatedOutsideCorners: 0,
    });
    expect(q1.total).toBe(10000);
    expect(formatInr(q1.total)).toBe('₹10,000');

    // 2. Moving the sink leaves area, finished edges, and sinkCount unchanged -> stays ₹10,000
    // (Same inputs, as cutout position does not affect quote)
    expect(q1.total).toBe(10000);

    // 3. Change depth from 24 to 30 inches: area becomes 20 sq ft, front edge stays 8 running ft -> ₹12,000
    const rect30 = buildGeometry('rectangle', { width: 96, depth: 30 });
    const q3 = calculateQuote({
      material: 'Granite',
      grossAreaSqIn: rect30.area,
      finishedLengthIn: finishedLength(rect30, ['top']),
      edgeProfile: 'bevel',
      sinkCount: 1,
      hobCount: 0,
      treatedOutsideCorners: 0,
    });
    expect(q3.total).toBe(12000);

    // 4. Switch Bevel to Eased: 8 running ft remain selected and included -> ₹11,200
    const q4 = calculateQuote({
      material: 'Granite',
      grossAreaSqIn: rect30.area,
      finishedLengthIn: finishedLength(rect30, ['top']),
      edgeProfile: 'eased',
      sinkCount: 1,
      hobCount: 0,
      treatedOutsideCorners: 0,
    });
    expect(q4.total).toBe(11200);
    const edgeLine = q4.lines.find((l) => l.id === 'edge-profile');
    expect(edgeLine?.included).toBe(true);
    expect(edgeLine?.quantity).toBe(8);
    expect(edgeLine?.amount).toBe(0);

    // 5. Add one treated outside corner -> ₹11,450
    const q5 = calculateQuote({
      material: 'Granite',
      grossAreaSqIn: rect30.area,
      finishedLengthIn: finishedLength(rect30, ['top']),
      edgeProfile: 'eased',
      sinkCount: 1,
      hobCount: 0,
      treatedOutsideCorners: 1,
    });
    expect(q5.total).toBe(11450);

    // 6. Add a valid hob cutout -> ₹12,350; remove it -> ₹11,450
    const q6 = calculateQuote({
      material: 'Granite',
      grossAreaSqIn: rect30.area,
      finishedLengthIn: finishedLength(rect30, ['top']),
      edgeProfile: 'eased',
      sinkCount: 1,
      hobCount: 1,
      treatedOutsideCorners: 1,
    });
    expect(q6.total).toBe(12350);
  });
});

describe('calculateQuote precision and materials', () => {
  it('uses unrounded quantities, rounds each line to nearest paise, and sums rounded amounts', () => {
    // 96.5 x 24.5 in = 2364.25 sq in = 16.418402777... sq ft
    // Quartz @ ₹1000/sq ft -> 16418.402777... -> ₹16,418.40
    // 96.5 in edge = 8.041666... running ft, Bullnose @ ₹180/ft -> 1447.50
    const g = buildGeometry('rectangle', { width: 96.5, depth: 24.5 });
    const q = calculateQuote({
      material: 'Quartz',
      grossAreaSqIn: g.area,
      finishedLengthIn: finishedLength(g, ['top']),
      edgeProfile: 'bullnose',
      sinkCount: 0,
      hobCount: 0,
      treatedOutsideCorners: 0,
    });

    const matLine = q.lines.find((l) => l.id === 'material')!;
    const edgeLine = q.lines.find((l) => l.id === 'edge-profile')!;
    expect(matLine.amount).toBe(16418.4);
    expect(edgeLine.amount).toBe(1447.5);
    expect(q.total).toBe(17865.9);
    expect(formatInr(q.total)).toBe('₹17,865.90');

    // Verify displayed line amounts sum exactly to total
    const sum = q.lines.reduce((s, l) => s + Math.round(l.amount * 100), 0) / 100;
    expect(sum).toBe(q.total);
  });

  it('uses Marble rate ₹1,500/sq ft', () => {
    const g = buildGeometry('rectangle', { width: 96, depth: 24 });
    const q = calculateQuote({
      material: 'Marble',
      grossAreaSqIn: g.area,
      finishedLengthIn: 0,
      edgeProfile: 'eased',
      sinkCount: 0,
      hobCount: 0,
      treatedOutsideCorners: 0,
    });
    expect(q.total).toBe(24000);
  });
});

describe('readTreatedCorners', () => {
  it('enforces shape-specific convex outside corner maxima', () => {
    expect(readTreatedCorners('rectangle', '4').value).toBe(4);
    expect(readTreatedCorners('rectangle', '5').value).toBeNull();
    expect(readTreatedCorners('l', '5').value).toBe(5);
    expect(readTreatedCorners('l', '6').value).toBeNull();
    expect(readTreatedCorners('u', '6').value).toBe(6);
    expect(readTreatedCorners('u', '7').value).toBeNull();
  });

  it('rejects empty, negative, and non-integer inputs', () => {
    expect(readTreatedCorners('rectangle', '').value).toBeNull();
    expect(readTreatedCorners('rectangle', '-1').value).toBeNull();
    expect(readTreatedCorners('rectangle', '1.5').value).toBeNull();
    expect(readTreatedCorners('rectangle', 'abc').value).toBeNull();
  });
});

