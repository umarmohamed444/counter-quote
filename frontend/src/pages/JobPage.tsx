import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { type Job, getJob, updateJob } from '../api';
import { Drawing } from '../countertop/Drawing';
import { defaultDesign, designFromJob, designToJobFields, dimensionsToText } from '../countertop/design';
import {
  type Cutout,
  type CutoutType,
  CUTOUT_DEFAULTS,
  generateCutoutId,
  findValidPosition,
  validateAllCutouts,
  validateCutout,
} from '../countertop/cutouts';
import { EdgeProfileSelector } from '../countertop/EdgeProfileSelector';
import type { EdgeProfile } from '../countertop/EdgeProfileSelector';
import {
  SHAPES,
  SHAPE_TYPES,
  type ShapeType,
  buildGeometry,
  finishedLength,
  formatNumber,
  readDimensions,
  toFeet,
  toSquareFeet,
} from '../countertop/geometry';

// Small outlines for the shape buttons, drawn in a 20 x 20 box.
const SHAPE_ICONS: Record<ShapeType, string> = {
  rectangle: 'M2 6h16v8H2z',
  l: 'M2 3h16v6H8v8H2z',
  u: 'M2 3h16v14h-6V9H8v8H2z',
};

export function JobPage() {
  const id = Number(useParams().id);
  const { data: job, error } = useQuery({ queryKey: ['jobs', id], queryFn: () => getJob(id) });

  if (error) return <p className="errors">{error.message}</p>;
  if (!job) return <p>Loading…</p>;

  return <CountertopEditor key={job.id} job={job} />;
}

function CountertopEditor({ job }: { job: Job }) {
  const queryClient = useQueryClient();

  // What the person is editing. The inputs hold text so a half-typed or empty
  // field can exist; `preview` is the last set of measurements that was valid,
  // and is what the drawing and the totals show.
  const [initial] = useState(() => designFromJob(job));
  const [shape, setShape] = useState(initial.shape);
  const [fields, setFields] = useState(() => dimensionsToText(initial.dimensions));
  const [preview, setPreview] = useState(initial.dimensions);
  const [edges, setEdges] = useState(initial.edges);
  const [edgeProfile, setEdgeProfile] = useState<EdgeProfile>(initial.edgeProfile);
  const [cutouts, setCutouts] = useState<Cutout[]>(initial.cutouts);
  const [selectedCutoutId, setSelectedCutoutId] = useState<string | null>(null);
  const [activeDimension, setActiveDimension] = useState<string | null>(null);
  const [highlightedEdge, setHighlightedEdge] = useState<string | null>(null);
  const [cutoutError, setCutoutError] = useState<string | null>(null);
  const inputs = useRef<Record<string, HTMLInputElement | null>>({});

  const { dimensions, errors } = readDimensions(shape, fields);
  const valid = dimensions !== null;
  const geometry = buildGeometry(shape, preview);

  // Validate all cutouts against current outline
  const cutoutErrors = validateAllCutouts(cutouts, geometry.outline);
  const hasCutoutErrors = Object.keys(cutoutErrors).length > 0;

  const finishedFeet = toFeet(finishedLength(geometry, edges));
  const areaSqFt = toSquareFeet(geometry.area);

  // Compared as text, so "changed" means "would save something different".
  const savedFields = designToJobFields(designFromJob(job));
  const currentFields = dimensions && designToJobFields({ shape, dimensions, edges, edgeProfile, cutouts });
  const dirty = !currentFields || JSON.stringify(currentFields) !== JSON.stringify(savedFields);

  const save = useMutation({
    mutationFn: updateJob,
    onSuccess: (saved) => queryClient.setQueryData(['jobs', saved.id], saved),
  });

  const changeField = (key: string, text: string) => {
    const next = { ...fields, [key]: text };
    setFields(next);
    const result = readDimensions(shape, next);
    if (result.dimensions) {
      setPreview(result.dimensions);
      // Revalidate cutouts when shape dimensions change
      const newGeometry = buildGeometry(shape, result.dimensions);
      const newErrors = validateAllCutouts(cutouts, newGeometry.outline);
      if (Object.keys(newErrors).length > 0) {
        setCutoutError('Some cutouts no longer fit the resized countertop. Adjust or remove them before saving.');
      } else {
        setCutoutError(null);
      }
    }
  };

  const changeShape = (next: ShapeType) => {
    if (next === shape) return;
    const { dimensions: defaults } = defaultDesign(next);
    setShape(next);
    setFields(dimensionsToText(defaults));
    setPreview(defaults);
    setEdges([]); // the old shape's edges don't exist on the new one
    setActiveDimension(null);
    setHighlightedEdge(null);
    // Revalidate cutouts against new shape
    const newGeometry = buildGeometry(next, defaults);
    const newErrors = validateAllCutouts(cutouts, newGeometry.outline);
    if (Object.keys(newErrors).length > 0) {
      setCutoutError('Some cutouts no longer fit the new shape. Adjust or remove them before saving.');
    } else {
      setCutoutError(null);
    }
    save.reset();
  };

  const toggleEdge = (id: string) =>
    setEdges((current) => (current.includes(id) ? current.filter((e) => e !== id) : [...current, id]));

  const focusInput = (key: string) => {
    inputs.current[key]?.focus();
    inputs.current[key]?.select();
  };

  // ---- Cutout operations ----

  const addCutout = (type: CutoutType) => {
    const defaults = CUTOUT_DEFAULTS[type];
    const position = findValidPosition(type, defaults.width, defaults.depth, geometry.outline, cutouts);
    if (!position) {
      setCutoutError(
        `Cannot place a ${defaults.width} × ${defaults.depth} in ${type} cutout — there's not enough room on the countertop. Try a smaller size or remove another cutout first.`,
      );
      return;
    }
    const newCutout: Cutout = {
      id: generateCutoutId(type),
      type,
      width: defaults.width,
      depth: defaults.depth,
      ...position,
    };
    setCutouts((prev) => [...prev, newCutout]);
    setSelectedCutoutId(newCutout.id);
    setCutoutError(null);
  };

  const removeCutout = (id: string) => {
    setCutouts((prev) => prev.filter((c) => c.id !== id));
    if (selectedCutoutId === id) setSelectedCutoutId(null);
    // Clear error if the removed cutout was the problem
    setCutoutError(null);
  };

  const updateCutout = (id: string, changes: Partial<Omit<Cutout, 'id' | 'type'>>) => {
    setCutouts((prev) => {
      const updated = prev.map((c) => {
        if (c.id !== id) return c;
        return { ...c, ...changes };
      });
      // Validate the updated cutout
      const target = updated.find((c) => c.id === id);
      if (target) {
        const others = updated.filter((c) => c.id !== id);
        const result = validateCutout(target, geometry.outline, others);
        if (!result.valid) {
          setCutoutError(result.message);
        } else {
          setCutoutError(null);
        }
      }
      return updated;
    });
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!dimensions) return;
    if (hasCutoutErrors) return;
    // PUT replaces the whole job, so send every field and swap in the design.
    save.mutate({ ...job, ...designToJobFields({ shape, dimensions, edges, edgeProfile, cutouts }) });
  };

  const status = save.isPending ? 'Saving…'
    : !valid ? 'Fix the marked measurements to save.'
    : hasCutoutErrors ? 'Fix cutout issues to save.'
    : dirty ? 'Unsaved changes'
    : save.isSuccess ? 'Saved'
    : '';


  return (
    <form className="editor-form" onSubmit={handleSubmit} noValidate>
      <div className="job-header">
        <div>
          <h1>{job.customerName}</h1>
          <p className="muted">{job.material}</p>
        </div>
        <div className="save-bar">
          <span className="save-status" role="status">{status}</span>
          <button type="submit" className="button" disabled={!valid || save.isPending || hasCutoutErrors}>Save</button>
        </div>
      </div>

      {save.isError && (
        <p className="errors" role="alert">
          Couldn't save this job: {save.error.message} Your changes are still on this page.
        </p>
      )}

      <div className="editor">
        <section className="card drawing-pane" aria-label="Drawing">
          <Drawing
            shape={shape}
            geometry={geometry}
            finishedEdges={edges}
            cutouts={cutouts}
            cutoutErrors={cutoutErrors}
            selectedCutoutId={selectedCutoutId}
            activeDimension={activeDimension}
            highlightedEdge={highlightedEdge}
            stale={!valid}
            onToggleEdge={toggleEdge}
            onSelectDimension={focusInput}
            onSelectCutout={setSelectedCutoutId}
            onMoveCutout={(id, x, y) => updateCutout(id, { x, y })}
          />
          {!valid && <p className="notice">Showing the last valid drawing. Fix the marked measurements to update it.</p>}
          <dl className="stats">
            <div><dt>Area</dt><dd>{formatNumber(areaSqFt)} sq ft</dd></div>
            <div><dt>Finished edges</dt><dd>{formatNumber(finishedFeet)} linear ft</dd></div>
          </dl>
        </section>

        <section className="card controls">
          <fieldset>
            <legend>Shape</legend>
            <div className="segmented">
              {SHAPE_TYPES.map((type) => (
                <label key={type}>
                  <input type="radio" name="shape" value={type} checked={shape === type} onChange={() => changeShape(type)} />
                  <span>
                    <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d={SHAPE_ICONS[type]} /></svg>
                    {SHAPES[type].label}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend>Measurements</legend>
            {SHAPES[shape].fields.map(({ key, label, hint }) => {
              const error = errors[key];
              return (
                <div className="field" key={`${shape}-${key}`}>
                  <label htmlFor={`measure-${key}`}>
                    {label}{hint && <span className="muted"> ({hint})</span>}
                  </label>
                  <div className="field-input">
                    <input
                      id={`measure-${key}`}
                      ref={(el) => { inputs.current[key] = el; }}
                      type="number"
                      inputMode="decimal"
                      step="any"
                      value={fields[key] ?? ''}
                      aria-invalid={error ? true : undefined}
                      aria-describedby={error ? `measure-${key}-error` : undefined}
                      onChange={(e) => changeField(key, e.target.value)}
                      onFocus={() => setActiveDimension(key)}
                      onBlur={() => setActiveDimension(null)}
                      onWheel={(e) => e.currentTarget.blur()}
                    />
                    <span className="unit">in</span>
                  </div>
                  {error && <p className="field-error" id={`measure-${key}-error`}>{error}</p>}
                </div>
              );
            })}
          </fieldset>

          <fieldset>
            <legend>Edges to finish</legend>
            <p className="muted hint">Select edges here or on the drawing.</p>
            <ul className="edge-list">
              {geometry.edges.map((edge) => (
                <li key={edge.id}>
                  <label
                    className="edge-option"
                    onMouseEnter={() => setHighlightedEdge(edge.id)}
                    onMouseLeave={() => setHighlightedEdge(null)}
                    onFocus={() => setHighlightedEdge(edge.id)}
                    onBlur={() => setHighlightedEdge(null)}
                  >
                    <input type="checkbox" checked={edges.includes(edge.id)} onChange={() => toggleEdge(edge.id)} />
                    <span>{edge.label}</span>
                    <span className="length">{formatNumber(edge.length)} in</span>
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>

          <fieldset>
            <legend>Edge profile</legend>
            <EdgeProfileSelector
              profile={edgeProfile}
              hasSelectedEdges={edges.length > 0}
              onChange={setEdgeProfile}
            />
          </fieldset>

          <fieldset>
            <legend>Cutouts</legend>
            <div className="cutout-actions">
              <button type="button" className="button button-sm" onClick={() => addCutout('sink')}>+ Add sink cutout</button>
              <button type="button" className="button button-sm" onClick={() => addCutout('hob')}>+ Add hob cutout</button>
            </div>
            {cutoutError && <p className="cutout-notice" role="alert">{cutoutError}</p>}
            {cutouts.length === 0 && (
              <p className="muted hint">No cutouts yet. Add a sink or hob opening above.</p>
            )}
            <ul className="cutout-list">
              {cutouts.map((cutout) => {
                const isSelected = cutout.id === selectedCutoutId;
                const error = cutoutErrors[cutout.id];
                return (
                  <li key={cutout.id} className={`cutout-item ${isSelected ? 'selected' : ''} ${error ? 'invalid' : ''}`}>
                    <div
                      className="cutout-item-header"
                      onClick={() => setSelectedCutoutId(isSelected ? null : cutout.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setSelectedCutoutId(isSelected ? null : cutout.id); }}
                    >
                      <span className="cutout-type-badge">
                        {cutout.type === 'sink' ? '🔵 Sink' : '🔴 Hob'}
                      </span>
                      <span className="cutout-summary muted">
                        {formatNumber(cutout.width)} × {formatNumber(cutout.depth)} in
                      </span>
                      <button
                        type="button"
                        className="cutout-remove"
                        title={`Remove ${cutout.type} cutout`}
                        onClick={(e) => { e.stopPropagation(); removeCutout(cutout.id); }}
                      >
                        ×
                      </button>
                    </div>
                    {error && <p className="cutout-error">{error.message}</p>}
                    {isSelected && (
                      <CutoutEditor
                        cutout={cutout}
                        onUpdate={(changes) => updateCutout(cutout.id, changes)}
                      />
                    )}
                  </li>
                );
              })}
            </ul>
          </fieldset>
        </section>
      </div>
    </form>
  );
}

function CutoutEditor({
  cutout,
  onUpdate,
}: {
  cutout: Cutout;
  onUpdate: (changes: Partial<Omit<Cutout, 'id' | 'type'>>) => void;
}) {
  const changeNumber = (key: 'width' | 'depth' | 'x' | 'y', text: string) => {
    const value = Number(text);
    if (Number.isFinite(value) && value >= 0) {
      onUpdate({ [key]: value });
    }
  };

  return (
    <div className="cutout-editor">
      <div className="cutout-fields">
        <div className="cutout-field">
          <label htmlFor={`cutout-${cutout.id}-width`}>Opening width</label>
          <div className="field-input">
            <input
              id={`cutout-${cutout.id}-width`}
              type="number"
              inputMode="decimal"
              step="any"
              min="0"
              value={cutout.width}
              onChange={(e) => changeNumber('width', e.target.value)}
              onWheel={(e) => e.currentTarget.blur()}
            />
            <span className="unit">in</span>
          </div>
        </div>
        <div className="cutout-field">
          <label htmlFor={`cutout-${cutout.id}-depth`}>Opening depth</label>
          <div className="field-input">
            <input
              id={`cutout-${cutout.id}-depth`}
              type="number"
              inputMode="decimal"
              step="any"
              min="0"
              value={cutout.depth}
              onChange={(e) => changeNumber('depth', e.target.value)}
              onWheel={(e) => e.currentTarget.blur()}
            />
            <span className="unit">in</span>
          </div>
        </div>
        <div className="cutout-field">
          <label htmlFor={`cutout-${cutout.id}-x`}>Left offset</label>
          <div className="field-input">
            <input
              id={`cutout-${cutout.id}-x`}
              type="number"
              inputMode="decimal"
              step="any"
              min="0"
              value={cutout.x}
              onChange={(e) => changeNumber('x', e.target.value)}
              onWheel={(e) => e.currentTarget.blur()}
            />
            <span className="unit">in</span>
          </div>
        </div>
        <div className="cutout-field">
          <label htmlFor={`cutout-${cutout.id}-y`}>Top offset</label>
          <div className="field-input">
            <input
              id={`cutout-${cutout.id}-y`}
              type="number"
              inputMode="decimal"
              step="any"
              min="0"
              value={cutout.y}
              onChange={(e) => changeNumber('y', e.target.value)}
              onWheel={(e) => e.currentTarget.blur()}
            />
            <span className="unit">in</span>
          </div>
        </div>
      </div>
      <p className="muted cutout-offset-hint">
        Offsets are measured from the countertop's outer left and top bounds to the opening's left and top edges.
      </p>
    </div>
  );
}
