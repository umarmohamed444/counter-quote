import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { type Job, getJob, updateJob } from '../api';
import { Drawing } from '../countertop/Drawing';
import { defaultDesign, designFromJob, designToJobFields, dimensionsToText } from '../countertop/design';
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
  const [activeDimension, setActiveDimension] = useState<string | null>(null);
  const [highlightedEdge, setHighlightedEdge] = useState<string | null>(null);
  const inputs = useRef<Record<string, HTMLInputElement | null>>({});

  const { dimensions, errors } = readDimensions(shape, fields);
  const valid = dimensions !== null;
  const geometry = buildGeometry(shape, preview);

  const finishedFeet = toFeet(finishedLength(geometry, edges));
  const areaSqFt = toSquareFeet(geometry.area);

  // Compared as text, so "changed" means "would save something different".
  const savedFields = designToJobFields(designFromJob(job));
  const currentFields = dimensions && designToJobFields({ shape, dimensions, edges });
  const dirty = !currentFields || JSON.stringify(currentFields) !== JSON.stringify(savedFields);

  const save = useMutation({
    mutationFn: updateJob,
    onSuccess: (saved) => queryClient.setQueryData(['jobs', saved.id], saved),
  });

  const changeField = (key: string, text: string) => {
    const next = { ...fields, [key]: text };
    setFields(next);
    const result = readDimensions(shape, next);
    if (result.dimensions) setPreview(result.dimensions);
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
    save.reset();
  };

  const toggleEdge = (id: string) =>
    setEdges((current) => (current.includes(id) ? current.filter((e) => e !== id) : [...current, id]));

  const focusInput = (key: string) => {
    inputs.current[key]?.focus();
    inputs.current[key]?.select();
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!dimensions) return;
    // PUT replaces the whole job, so send every field and swap in the design.
    save.mutate({ ...job, ...designToJobFields({ shape, dimensions, edges }) });
  };

  const status = save.isPending ? 'Saving…'
    : !valid ? 'Fix the marked measurements to save.'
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
          <button type="submit" className="button" disabled={!valid || save.isPending}>Save</button>
        </div>
      </div>

      {save.isError && (
        <p className="errors" role="alert">
          Couldn’t save this job: {save.error.message} Your changes are still on this page.
        </p>
      )}

      <div className="editor">
        <section className="card drawing-pane" aria-label="Drawing">
          <Drawing
            shape={shape}
            geometry={geometry}
            finishedEdges={edges}
            activeDimension={activeDimension}
            highlightedEdge={highlightedEdge}
            stale={!valid}
            onToggleEdge={toggleEdge}
            onSelectDimension={focusInput}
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
        </section>
      </div>
    </form>
  );
}
