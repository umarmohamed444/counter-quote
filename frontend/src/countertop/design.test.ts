import { describe, expect, it } from 'vitest';
import { defaultDesign, designFromJob, designToJobFields } from './design';

const empty = { shape: '', dimensionsJson: '', finishedEdgesJson: '' };

describe('saving and reopening a design', () => {
  it('restores the shape, dimensions and selected edges that were saved', () => {
    const design = {
      shape: 'u' as const,
      dimensions: { width: 100.5, height: 60, leftArmWidth: 24, rightArmWidth: 24.25, backDepth: 20 },
      edges: ['inner-back', 'top'],
    };
    const fields = designToJobFields(design);
    expect(fields.shape).toBe('u');
    expect(designFromJob(fields)).toEqual({ ...design, edges: ['top', 'inner-back'] }); // outline order
  });

  it('writes the same text for the same design, whatever order the edges were picked in', () => {
    const d = defaultDesign('rectangle').dimensions;
    const a = designToJobFields({ shape: 'rectangle', dimensions: d, edges: ['left', 'top'] });
    const b = designToJobFields({ shape: 'rectangle', dimensions: d, edges: ['top', 'left'] });
    expect(a).toEqual(b);
    expect(a.dimensionsJson).toBe('{"width":96,"depth":24}');
    expect(a.finishedEdgesJson).toBe('["top","left"]');
  });

  it('opens a job saved before the editor existed as a default rectangle with no finished edges', () => {
    expect(designFromJob(empty)).toEqual({ shape: 'rectangle', dimensions: { width: 96, depth: 24 }, edges: [] });
  });

  it('falls back to defaults instead of throwing on bad data', () => {
    expect(designFromJob({ ...empty, shape: 'hexagon' }).shape).toBe('rectangle');
    expect(designFromJob({ shape: 'l', dimensionsJson: '{oops', finishedEdgesJson: 'nope' })).toEqual(defaultDesign('l'));
    expect(designFromJob({ shape: 'l', dimensionsJson: '[1,2]', finishedEdgesJson: '{}' })).toEqual(defaultDesign('l'));
    // Saved measurements that no longer pass validation (arms use the whole width).
    const impossible = JSON.stringify({ width: 100, height: 60, leftArmWidth: 60, rightArmWidth: 60, backDepth: 20 });
    expect(designFromJob({ shape: 'u', dimensionsJson: impossible, finishedEdgesJson: '[]' }).dimensions).toEqual(defaultDesign('u').dimensions);
  });

  it('ignores saved edge ids that do not belong to the shape', () => {
    const job = { shape: 'rectangle', dimensionsJson: '{"width":96,"depth":24}', finishedEdgesJson: '["top","inner-back","nope",7]' };
    expect(designFromJob(job).edges).toEqual(['top']);
  });
});
