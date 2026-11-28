// Edge profile types and 3D-style close-up illustration.
// Pure data + a small React SVG component.

export type EdgeProfile = 'eased' | 'bevel' | 'bullnose';

export const EDGE_PROFILES: { id: EdgeProfile; label: string; description: string }[] = [
  { id: 'eased', label: 'Eased', description: 'Mostly flat face with subtly softened lips' },
  { id: 'bevel', label: 'Bevel', description: 'Visible diagonal facet along the upper lip' },
  { id: 'bullnose', label: 'Full bullnose', description: 'Continuous rounded nose from top to bottom' },
];

export const DEFAULT_PROFILE: EdgeProfile = 'eased';

export const PROFILE_IDS = EDGE_PROFILES.map((p) => p.id);

interface EdgeProfileDetailProps {
  profile: EdgeProfile;
}

/**
 * An SVG illustration showing a short piece of countertop at an angle,
 * with the selected edge profile clearly visible. Shows top surface,
 * finished front edge, and exposed end face.
 */
export function EdgeProfileDetail({ profile }: EdgeProfileDetailProps) {
  const info = EDGE_PROFILES.find((p) => p.id === profile)!;

  // The illustration is an isometric-style view of a countertop sample.
  // Dimensions: the sample is roughly 120px wide, 30px thick, 60px deep.
  // We show it at an angle so the top, front edge, and right end are visible.

  return (
    <figure className="edge-profile-detail" aria-label={`Edge detail: ${info.label}`}>
      <svg
        viewBox="0 0 200 130"
        role="img"
        aria-label={`${info.label} edge profile: ${info.description}. Isometric view of a countertop sample showing the top surface, finished front edge, and exposed end face.`}
        className="edge-profile-svg"
      >
        <defs>
          {/* Lighting gradients for the three visible faces */}
          <linearGradient id="ep-top" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#e8e3d9" />
            <stop offset="100%" stopColor="#d4cfc5" />
          </linearGradient>
          <linearGradient id="ep-front" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#c8c3b9" />
            <stop offset="100%" stopColor="#b0ab9f" />
          </linearGradient>
          <linearGradient id="ep-end" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#bab5aa" />
            <stop offset="100%" stopColor="#a8a398" />
          </linearGradient>
        </defs>

        {/* Top surface - parallelogram */}
        <polygon
          points="20,45 150,25 175,50 45,70"
          fill="url(#ep-top)"
          stroke="#8a8578"
          strokeWidth="1"
        />

        {/* Front edge face - the profile-defining face */}
        <path
          d={frontEdgePath(profile)}
          fill="url(#ep-front)"
          stroke="#8a8578"
          strokeWidth="1"
        />

        {/* Right end face */}
        <polygon
          points="175,50 175,80 150,100 150,25"
          fill="url(#ep-end)"
          stroke="#8a8578"
          strokeWidth="1"
          opacity="0.85"
        />

        {/* Top front edge highlight to show the profile clearly */}
        <path
          d={profileHighlightPath(profile)}
          fill="none"
          stroke="#0b7a75"
          strokeWidth="2.5"
          strokeLinecap="round"
        />

        {/* Subtle grain lines on top surface */}
        <line x1="40" y1="52" x2="140" y2="35" stroke="#ccc7bd" strokeWidth="0.5" opacity="0.6" />
        <line x1="50" y1="58" x2="155" y2="40" stroke="#ccc7bd" strokeWidth="0.5" opacity="0.4" />
        <line x1="35" y1="62" x2="130" y2="47" stroke="#ccc7bd" strokeWidth="0.5" opacity="0.3" />
      </svg>
      <div className="edge-profile-info">
        <span className="edge-profile-label">Edge detail</span>
        <strong>{info.label}</strong>
        <span className="edge-profile-desc muted">{info.description}</span>
      </div>
    </figure>
  );
}

/**
 * Returns the SVG path for the front edge face, which changes shape
 * based on the profile. This is the key visual difference.
 *
 * The front face runs from top-left (20,45) down to bottom-left (20,75)
 * across to bottom-right (150,100) up to the top front edge at (150,25).
 * But the top-left to top-right edge gets the profile shape.
 */
function frontEdgePath(profile: EdgeProfile): string {
  // Front face corners:
  // Top-left of front: (20, 45) — where top surface front edge starts
  // Top-right of front: (45, 70) — where front meets the top surface at right
  // Bottom-right: (45, 100) — bottom right of front face
  // Bottom-left: (20, 75) — bottom left of front face

  switch (profile) {
    case 'eased':
      // Mostly flat face with subtly rounded top and bottom lips
      // Small 2px radius curves at the top and bottom transitions
      return 'M 20,47 Q 20,45 22,44.5 L 43,69 Q 45,69.5 45,71 L 45,100 L 20,75 Z';

    case 'bevel':
      // Visible diagonal facet (chamfer) along the upper lip
      // The top 8px of the front face is angled inward
      return 'M 25,50 L 20,47 Q 20,45 20,45 L 45,70 Q 45,70 45,70 L 40,74 L 45,100 L 20,75 Z';

    case 'bullnose':
      // Continuous rounded nose from top surface to bottom of front face
      // Large curve that creates a half-round profile
      return 'M 20,45 Q 14,55 20,70 L 20,75 L 45,100 L 45,95 Q 39,80 45,70 Z';
  }
}

/**
 * A highlight path along the profile edge to make the shape difference
 * immediately obvious. This traces the actual profile curve on the front face.
 */
function profileHighlightPath(profile: EdgeProfile): string {
  switch (profile) {
    case 'eased':
      // Subtle curve at the lip
      return 'M 20,47 Q 20,45 22,44.5 M 43,69 Q 45,69.5 45,71';

    case 'bevel':
      // Diagonal chamfer line
      return 'M 20,45 L 25,50 M 45,70 L 40,74';

    case 'bullnose':
      // Full rounded curve
      return 'M 20,45 Q 14,55 20,70 M 45,70 Q 39,80 45,95';
  }
}

interface EdgeProfileSelectorProps {
  profile: EdgeProfile;
  hasSelectedEdges: boolean;
  onChange: (profile: EdgeProfile) => void;
}

export function EdgeProfileSelector({ profile, hasSelectedEdges, onChange }: EdgeProfileSelectorProps) {
  return (
    <div className="edge-profile-section">
      <div className="edge-profile-options">
        {EDGE_PROFILES.map((opt) => (
          <label key={opt.id} className="edge-profile-option">
            <input
              type="radio"
              name="edge-profile"
              value={opt.id}
              checked={profile === opt.id}
              onChange={() => onChange(opt.id)}
            />
            <span className="edge-profile-chip">
              <EdgeProfileMiniIcon profile={opt.id} />
              {opt.label}
            </span>
          </label>
        ))}
      </div>
      {!hasSelectedEdges && (
        <p className="muted hint">Select an edge above to apply this profile.</p>
      )}
      <EdgeProfileDetail profile={profile} />
    </div>
  );
}

/** Tiny inline icon showing the profile cross-section shape. */
function EdgeProfileMiniIcon({ profile }: { profile: EdgeProfile }) {
  const path =
    profile === 'eased' ? 'M 2,2 Q 2,2 2,3 L 2,14 Q 2,15 2,15 L 15,15 L 15,2 Z'
    : profile === 'bevel' ? 'M 5,2 L 2,5 L 2,15 L 15,15 L 15,2 Z'
    : 'M 2,8 Q 2,2 8,2 L 15,2 L 15,15 L 2,15 Z';

  return (
    <svg viewBox="0 0 17 17" width="16" height="16" aria-hidden="true" className="edge-profile-mini">
      <path d={path} fill="currentColor" opacity="0.3" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

