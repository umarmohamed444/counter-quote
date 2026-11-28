import { describe, expect, it } from 'vitest';
import { defaultDesign, designFromJob, designToJobFields } from './design';

const empty = {
  shape: '',
  dimensionsJson: '',
  finishedEdgesJson: '',
  edgeProfile: '',
  cutoutsJson: '',
  treatedOutsideCorners: 0,
};

describe('saving and reopening a design', () => {
  it('restores the shape, dimensions and selected edges that were saved', () => {
    const design = {
      shape: 'u' as const,
      dimensions: { width: 100.5, height: 60, leftArmWidth: 24, rightArmWidth: 24.25, backDepth: 20 },
      edges: ['inner-back', 'top'],
      edgeProfile: 'eased' as const,
      cutouts: [],
      treatedOutsideCorners: 2,
    };
    const fields = designToJobFields(design);
    expect(fields.shape).toBe('u');
    const restored = designFromJob(fields);
    expect(restored.shape).toBe('u');
    expect(restored.dimensions).toEqual(design.dimensions);
    expect(restored.edges).toEqual(['top', 'inner-back']); // outline order
    expect(restored.edgeProfile).toBe('eased');
    expect(restored.cutouts).toEqual([]);
    expect(restored.treatedOutsideCorners).toBe(2);
  });

  it('writes the same text for the same design, whatever order the edges were picked in', () => {
    const d = defaultDesign('rectangle');
    const a = designToJobFields({ ...d, edges: ['left', 'top'] });
    const b = designToJobFields({ ...d, edges: ['top', 'left'] });
    expect(a).toEqual(b);
    expect(a.dimensionsJson).toBe('{"width":96,"depth":24}');
    expect(a.finishedEdgesJson).toBe('["top","left"]');
  });

  it('opens a job saved before the editor existed as a default rectangle with no finished edges', () => {
    const result = designFromJob(empty);
    expect(result.shape).toBe('rectangle');
    expect(result.dimensions).toEqual({ width: 96, depth: 24 });
    expect(result.edges).toEqual([]);
    expect(result.edgeProfile).toBe('eased');
    expect(result.cutouts).toEqual([]);
  });

  it('falls back to defaults instead of throwing on bad data', () => {
    expect(designFromJob({ ...empty, shape: 'hexagon' }).shape).toBe('rectangle');
    expect(designFromJob({ ...empty, shape: 'l', dimensionsJson: '{oops', finishedEdgesJson: 'nope' })).toEqual(defaultDesign('l'));
    expect(designFromJob({ ...empty, shape: 'l', dimensionsJson: '[1,2]', finishedEdgesJson: '{}' })).toEqual(defaultDesign('l'));
    // Saved measurements that no longer pass validation (arms use the whole width).
    const impossible = JSON.stringify({ width: 100, height: 60, leftArmWidth: 60, rightArmWidth: 60, backDepth: 20 });
    expect(designFromJob({ ...empty, shape: 'u', dimensionsJson: impossible, finishedEdgesJson: '[]' }).dimensions).toEqual(defaultDesign('u').dimensions);
  });

  it('ignores saved edge ids that do not belong to the shape', () => {
    const job = { ...empty, shape: 'rectangle', dimensionsJson: '{"width":96,"depth":24}', finishedEdgesJson: '["top","inner-back","nope",7]' };
    expect(designFromJob(job).edges).toEqual(['top']);
  });
});

describe('edge profile persistence', () => {
  it('saves and restores a non-default profile', () => {
    const design = {
      ...defaultDesign('rectangle'),
      edgeProfile: 'bevel' as const,
    };
    const fields = designToJobFields(design);
    expect(fields.edgeProfile).toBe('bevel');
    expect(designFromJob(fields).edgeProfile).toBe('bevel');
  });

  it('defaults to eased for jobs saved before profiles existed', () => {
    expect(designFromJob(empty).edgeProfile).toBe('eased');
  });

  it('defaults to eased for an invalid profile value', () => {
    expect(designFromJob({ ...empty, shape: 'rectangle', dimensionsJson: '{"width":96,"depth":24}', edgeProfile: 'fancy' }).edgeProfile).toBe('eased');
  });
});

describe('cutout persistence', () => {
  it('saves and restores cutouts including rotation', () => {
    const cutouts = [
      { id: 'sink-1', type: 'sink' as const, width: 30, depth: 18, x: 3, y: 25, rotation: 90 as const },
      { id: 'hob-1', type: 'hob' as const, width: 28, depth: 20, x: 60, y: 2, rotation: 0 as const },
    ];
    const design = { ...defaultDesign('u'), cutouts };
    const fields = designToJobFields(design);
    const restored = designFromJob(fields);
    expect(restored.cutouts).toEqual(cutouts);
  });

  it('treats missing rotation on older saved cutouts as 0°', () => {
    const job = {
      ...empty,
      shape: 'rectangle',
      dimensionsJson: '{"width":96,"depth":24}',
      cutoutsJson: '[{"id":"sink-1","type":"sink","width":30,"depth":18,"x":12,"y":3}]',
    };
    const restored = designFromJob(job);
    expect(restored.cutouts).toEqual([
      { id: 'sink-1', type: 'sink', width: 30, depth: 18, x: 12, y: 3, rotation: 0 },
    ]);
  });

  it('defaults to empty cutout list for jobs without cutoutsJson', () => {
    expect(designFromJob(empty).cutouts).toEqual([]);
  });

  it('drops malformed cutout entries', () => {
    const job = {
      ...empty,
      shape: 'rectangle',
      dimensionsJson: '{"width":96,"depth":24}',
      cutoutsJson: '[{"id":"sink-1","type":"sink","width":30,"depth":18,"x":12,"y":3},{"bad":"data"},{"id":"hob-1","type":"hob","width":-5,"depth":20,"x":60,"y":2}]',
    };
    const restored = designFromJob(job);
    expect(restored.cutouts).toHaveLength(1);
    expect(restored.cutouts[0].id).toBe('sink-1');
  });

  it('handles cutoutsJson that is not an array', () => {
    const job = { ...empty, shape: 'rectangle', dimensionsJson: '{"width":96,"depth":24}', cutoutsJson: '{"not":"array"}' };
    expect(designFromJob(job).cutouts).toEqual([]);
  });
});
