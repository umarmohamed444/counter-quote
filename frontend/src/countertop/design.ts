// Turns a countertop design into the three fields saved on a job, and back.
import type { Job } from '../api';
import { type Dimensions, SHAPES, SHAPE_TYPES, type ShapeType, readDimensions } from './geometry';

export interface Design {
  shape: ShapeType;
  dimensions: Dimensions;
  /** Ids of the edges chosen for finishing. */
  edges: string[];
}

export type StoredDesign = Pick<Job, 'shape' | 'dimensionsJson' | 'finishedEdgesJson'>;

export const defaultDesign = (shape: ShapeType = 'rectangle'): Design => ({
  shape,
  dimensions: { ...SHAPES[shape].defaults },
  edges: [],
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

  return { shape, dimensions: dimensions ?? { ...SHAPES[shape].defaults }, edges };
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
