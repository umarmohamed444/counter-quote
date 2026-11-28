// Turns a countertop design into the fields saved on a job, and back.
import type { Job } from '../api';
import type { Cutout } from './cutouts';
import type { EdgeProfile } from './EdgeProfileSelector';
import { DEFAULT_PROFILE, PROFILE_IDS } from './EdgeProfileSelector';
import { type Dimensions, SHAPES, SHAPE_TYPES, type ShapeType, readDimensions } from './geometry';
import { MAX_OUTSIDE_CORNERS } from './pricing';

export interface Design {
  shape: ShapeType;
  dimensions: Dimensions;
  /** Ids of the edges chosen for finishing. */
  edges: string[];
  /** Edge profile type. */
  edgeProfile: EdgeProfile;
  /** Sink and hob cutouts. */
  cutouts: Cutout[];
  /** Number of convex outside corners receiving special treatment. */
  treatedOutsideCorners: number;
}

export type StoredDesign = Pick<
  Job,
  'shape' | 'dimensionsJson' | 'finishedEdgesJson' | 'edgeProfile' | 'cutoutsJson' | 'treatedOutsideCorners'
>;

export const defaultDesign = (shape: ShapeType = 'rectangle'): Design => ({
  shape,
  dimensions: { ...SHAPES[shape].defaults },
  edges: [],
  edgeProfile: DEFAULT_PROFILE,
  cutouts: [],
  treatedOutsideCorners: 0,
});

/** The text shown in the measurement inputs. */
export const dimensionsToText = (d: Dimensions): Record<string, string> =>
  Object.fromEntries(Object.entries(d).map(([key, value]) => [key, String(value)]));

/** Always the same text for the same design, so two designs can be compared as strings. */
export function designToJobFields(design: Design): StoredDesign {
  const def = SHAPES[design.shape];
  return {
    shape: design.shape,
    dimensionsJson: JSON.stringify(
      Object.fromEntries(def.fields.map(({ key }) => [key, design.dimensions[key]])),
    ),
    finishedEdgesJson: JSON.stringify(
      def.edges.map((e) => e.id).filter((id) => design.edges.includes(id)),
    ),
    edgeProfile: design.edgeProfile,
    cutoutsJson: JSON.stringify(
      design.cutouts.map(({ id, type, width, depth, x, y, rotation }) => ({
        id,
        type,
        width,
        depth,
        x,
        y,
        rotation: rotation === 90 ? 90 : 0,
      })),
    ),
    treatedOutsideCorners: design.treatedOutsideCorners,
  };
}

/**
 * Reads a job's saved design. Jobs saved before the editor existed have empty
 * fields and open as a default rectangle. Anything unreadable falls back to
 * defaults instead of throwing, so a bad row can't break the page.
 */
export function designFromJob(job: StoredDesign): Design {
  const shape = SHAPE_TYPES.find((s) => s === job.shape);
  if (!shape) return defaultDesign();

  const stored = parseJson(job.dimensionsJson);
  const raw: Record<string, string> = {};
  for (const { key } of SHAPES[shape].fields) {
    const value = isRecord(stored) ? stored[key] : undefined;
    raw[key] = typeof value === 'number' ? String(value) : '';
  }
  const { dimensions } = readDimensions(shape, raw);

  const storedEdges = parseJson(job.finishedEdgesJson);
  const edges = Array.isArray(storedEdges)
    ? SHAPES[shape].edges.map((e) => e.id).filter((id) => storedEdges.includes(id))
    : [];

  // Edge profile: default to 'eased' for jobs saved before profiles existed
  const edgeProfile = (PROFILE_IDS as string[]).includes(job.edgeProfile)
    ? (job.edgeProfile as EdgeProfile)
    : DEFAULT_PROFILE;

  // Cutouts: parse and validate structure, dropping invalid entries
  const rawCutouts = parseJson(job.cutoutsJson);
  const cutouts: Cutout[] = [];
  if (Array.isArray(rawCutouts)) {
    for (const c of rawCutouts) {
      if (
        isRecord(c) &&
        typeof c.id === 'string' &&
        (c.type === 'sink' || c.type === 'hob') &&
        typeof c.width === 'number' && c.width > 0 &&
        typeof c.depth === 'number' && c.depth > 0 &&
        typeof c.x === 'number' &&
        typeof c.y === 'number'
      ) {
        cutouts.push({
          id: c.id as string,
          type: c.type as 'sink' | 'hob',
          width: c.width as number,
          depth: c.depth as number,
          x: c.x as number,
          y: c.y as number,
          rotation: c.rotation === 90 ? 90 : 0,
        });
      }
    }
  }

  const treatedOutsideCorners =
    typeof job.treatedOutsideCorners === 'number' &&
    Number.isInteger(job.treatedOutsideCorners) &&
    job.treatedOutsideCorners >= 0 &&
    job.treatedOutsideCorners <= MAX_OUTSIDE_CORNERS[shape]
      ? job.treatedOutsideCorners
      : 0;

  return {
    shape,
    dimensions: dimensions ?? { ...SHAPES[shape].defaults },
    edges,
    edgeProfile,
    cutouts,
    treatedOutsideCorners,
  };
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
