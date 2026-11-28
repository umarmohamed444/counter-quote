// Illustrative demo shop rate card and pure quote calculation.
// No React, DOM, SVG, or API calls in this module.

import type { EdgeProfile } from './EdgeProfileSelector';
import { type ShapeType, toFeet, toSquareFeet } from './geometry';

export const MATERIALS = ['Granite', 'Quartz', 'Marble'] as const;
export type Material = (typeof MATERIALS)[number];

export interface RateCard {
  /** Installed countertop base rate per sq ft (material, standard fab, install, eased edge). */
  materials: Record<string, number>;
  /** Edge upgrade surcharge per running ft on selected finished edges. */
  edgeUpgrades: Record<EdgeProfile, number>;
  /** Flat fabrication fee per sink cutout. */
  sinkCutout: number;
  /** Flat fabrication fee per hob cutout. */
  hobCutout: number;
  /** Flat fee per treated convex outside corner. */
  treatedOutsideCorner: number;
}

export const DEMO_RATE_CARD: RateCard = {
  materials: {
    Granite: 500,
    Quartz: 1000,
    Marble: 1500,
  },
  edgeUpgrades: {
    eased: 0,
    bevel: 100,
    bullnose: 180,
  },
  sinkCutout: 1200,
  hobCutout: 900,
  treatedOutsideCorner: 250,
};

/** Maximum convex outside corners for each preset shape. */
export const MAX_OUTSIDE_CORNERS: Record<ShapeType, number> = {
  rectangle: 4,
  l: 5,
  u: 6,
};

export interface CornerReadResult {
  value: number | null;
  error?: string;
}

/** Parses and validates the treated outside corners input for a given shape. */
export function readTreatedCorners(shape: ShapeType, raw: string): CornerReadResult {
  const max = MAX_OUTSIDE_CORNERS[shape];
  const text = raw.trim();
  if (text === '') {
    return { value: null, error: `Enter a whole number from 0 to ${max}.` };
  }
  const value = Number(text);
  if (!Number.isFinite(value) || !Number.isInteger(value)) {
    return { value: null, error: 'Enter a whole number, like 0 or 2.' };
  }
  if (value < 0) {
    return { value: null, error: 'Cannot be negative.' };
  }
  if (value > max) {
    return { value: null, error: `This shape has at most ${max} convex outside corners.` };
  }
  return { value };
}

export interface QuoteInput {
  material: string;
  /** Gross polygon area in square inches (full precision). */
  grossAreaSqIn: number;
  /** Combined length of selected finished outer edges in inches (full precision). */
  finishedLengthIn: number;
  edgeProfile: EdgeProfile;
  sinkCount: number;
  hobCount: number;
  treatedOutsideCorners: number;
}

export interface QuoteLineItem {
  id: string;
  description: string;
  /** Quantity in the item's unit (unrounded). */
  quantity: number;
  unit: string;
  /** Unit rate in INR. */
  rate: number;
  /** Rounded to nearest paise (2 decimal places). */
  amount: number;
  /** True when the item is included at ₹0 (e.g. eased edge finishing). */
  included?: boolean;
}

export interface Quote {
  lines: QuoteLineItem[];
  /** Sum of the rounded line amounts, in INR. */
  total: number;
}

const EDGE_LABELS: Record<EdgeProfile, string> = {
  eased: 'Eased edge finish',
  bevel: 'Bevel upgrade',
  bullnose: 'Full bullnose upgrade',
};

/** Round an INR amount to the nearest paise (1/100 rupee). */
export const roundPaise = (amount: number): number => Math.round(amount * 100) / 100;

/**
 * Pure quote calculation.
 * Each line is calculated from its unrounded quantity, rounded to the nearest
 * paise, and summed so the displayed line amounts always add up to the total.
 */
export function calculateQuote(input: QuoteInput, rateCard: RateCard = DEMO_RATE_CARD): Quote {
  const areaSqFt = toSquareFeet(input.grossAreaSqIn);
  const finishedFt = toFeet(input.finishedLengthIn);
  const materialRate = rateCard.materials[input.material] ?? rateCard.materials.Granite;

  const lines: QuoteLineItem[] = [
    {
      id: 'material',
      description: `${input.material || 'Granite'} countertop (installed)`,
      quantity: areaSqFt,
      unit: 'sq ft',
      rate: materialRate,
      amount: roundPaise(areaSqFt * materialRate),
    },
  ];

  if (finishedFt > 0) {
    const edgeRate = rateCard.edgeUpgrades[input.edgeProfile] ?? 0;
    const isIncluded = edgeRate === 0;
    lines.push({
      id: 'edge-profile',
      description: EDGE_LABELS[input.edgeProfile],
      quantity: finishedFt,
      unit: 'running ft',
      rate: edgeRate,
      amount: roundPaise(finishedFt * edgeRate),
      included: isIncluded,
    });
  }

  if (input.sinkCount > 0) {
    lines.push({
      id: 'sink-cutouts',
      description: input.sinkCount === 1 ? 'Sink cutout' : 'Sink cutouts',
      quantity: input.sinkCount,
      unit: 'each',
      rate: rateCard.sinkCutout,
      amount: roundPaise(input.sinkCount * rateCard.sinkCutout),
    });
  }

  if (input.hobCount > 0) {
    lines.push({
      id: 'hob-cutouts',
      description: input.hobCount === 1 ? 'Hob cutout' : 'Hob cutouts',
      quantity: input.hobCount,
      unit: 'each',
      rate: rateCard.hobCutout,
      amount: roundPaise(input.hobCount * rateCard.hobCutout),
    });
  }

  if (input.treatedOutsideCorners > 0) {
    lines.push({
      id: 'treated-corners',
      description: input.treatedOutsideCorners === 1 ? 'Treated outside corner' : 'Treated outside corners',
      quantity: input.treatedOutsideCorners,
      unit: 'corner',
      rate: rateCard.treatedOutsideCorner,
      amount: roundPaise(input.treatedOutsideCorners * rateCard.treatedOutsideCorner),
    });
  }

  // Sum in integer paise to avoid floating-point drift.
  const totalPaise = lines.reduce((sum, line) => sum + Math.round(line.amount * 100), 0);
  return {
    lines,
    total: totalPaise / 100,
  };
}

/** Format an INR amount using Indian digit grouping, e.g. ₹13,400 or ₹13,400.50. */
export function formatInr(amount: number): string {
  const hasPaise = Math.round(amount * 100) % 100 !== 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: hasPaise ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(amount);
}

