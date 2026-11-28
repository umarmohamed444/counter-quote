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
 * Enlarged 3D-style SVG illustration of a short piece of countertop viewed at
 * an angle, showing the top surface, the long finished edge, and the exposed
 * end face. Orientation, thickness, and lighting stay identical across all
 * three profiles so the silhouette difference is immediately clear.
 *
 * Coordinate system (isometric-style oblique projection):
 * - Front-left top corner (where finished edge meets exposed end): O = (68, 66)
 * - Long finished edge runs up-right: L = (+112, -28) -> far-right (180, 38)
 * - Slab depth runs up-left: B = (-46, -18) -> back-left (22, 48), back-right (134, 20)
 * - Slab thickness runs straight down: T = (0, +34)
 */
export function EdgeProfileDetail({ profile }: EdgeProfileDetailProps) {
  const info = EDGE_PROFILES.find((p) => p.id === profile)!;

  return (
    <figure className="edge-profile-detail" aria-label={`Edge detail: ${info.label}`}>
      <svg
        viewBox="0 0 210 125"
        role="img"
        aria-label={`${info.label} edge profile: ${info.description}. 3D close-up of a countertop sample showing the top surface, the long finished edge, and the exposed end face.`}
        className="edge-profile-svg"
      >
        <defs>
          {/* Consistent lighting: top-lit, medium front, slightly shadowed left end */}
          <linearGradient id="ep-top" x1="0" y1="0" x2="0.4" y2="1">
            <stop offset="0%" stopColor="#ede9e0" />
            <stop offset="100%" stopColor="#dcd6ca" />
          </linearGradient>
          <linearGradient id="ep-front" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#cdc7ba" />
            <stop offset="100%" stopColor="#b2ac9e" />
          </linearGradient>
          <linearGradient id="ep-bevel" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#e2ddd2" />
            <stop offset="100%" stopColor="#cbc5b8" />
          </linearGradient>
          <linearGradient id="ep-bullnose" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#e3ded3" />
            <stop offset="40%" stopColor="#d2ccc0" />
            <stop offset="80%" stopColor="#b7b1a3" />
            <stop offset="100%" stopColor="#9c9688" />
          </linearGradient>
          <linearGradient id="ep-end" x1="0" y1="0" x2="1" y2="0.4">
            <stop offset="0%" stopColor="#a8a296" />
            <stop offset="100%" stopColor="#bcb6aa" />
          </linearGradient>
        </defs>

        {/* Top surface (adjusted slightly at the front edge per profile) */}
        <polygon
          points={topSurfacePoints(profile)}
          fill="url(#ep-top)"
          stroke="#7b7569"
          strokeWidth="1"
          strokeLinejoin="round"
        />

        {/* Subtle stone veining on top surface */}
        <path d="M 38,52 Q 82,42 138,29" fill="none" stroke="#c8c1b4" strokeWidth="0.7" opacity="0.6" />
        <path d="M 52,58 Q 100,48 156,34" fill="none" stroke="#c8c1b4" strokeWidth="0.6" opacity="0.45" />

        {/* Long finished edge face(s) */}
        <ProfileLongEdge profile={profile} />

        {/* Exposed end face (shows the true cross-section silhouette) */}
        <path
          d={endFacePath(profile)}
          fill="url(#ep-end)"
          stroke="#7b7569"
          strokeWidth="1.1"
          strokeLinejoin="round"
        />

        {/* Subtle accent along the profile edge of the cross-section so it pops */}
        <path
          d={endSilhouetteAccent(profile)}
          fill="none"
          stroke="#0b7a75"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <div className="edge-profile-info">
        <span className="edge-profile-label">Edge detail</span>
        <strong>{info.label}</strong>
        <span className="edge-profile-desc muted">{info.description}</span>
      </div>
    </figure>
  );
}

function topSurfacePoints(profile: EdgeProfile): string {
  switch (profile) {
    case 'eased':
      // Stops just shy of the sharp corner for the 2.5px eased lip
      return '22,48 134,20 177.5,37 65.5,65';
    case 'bevel':
      // Chamfer cuts 9px back into the top surface along the whole length
      return '22,48 134,20 171,34.5 59,62.5';
    case 'bullnose':
      // Rounded nose curves back 10px into the top surface along the whole length
      return '22,48 134,20 170,34 58,62';
  }
}

function ProfileLongEdge({ profile }: { profile: EdgeProfile }) {
  switch (profile) {
    case 'eased':
      return (
        <g>
          {/* Subtle softened upper lip carried along the length */}
          <polygon
            points="65.5,65 177.5,37 180,40.5 68,68.5"
            fill="url(#ep-bevel)"
            stroke="#7b7569"
            strokeWidth="0.8"
            strokeLinejoin="round"
          />
          {/* Mostly flat vertical face */}
          <polygon
            points="68,68.5 180,40.5 180,69.5 68,97.5"
            fill="url(#ep-front)"
            stroke="#7b7569"
            strokeWidth="1"
            strokeLinejoin="round"
          />
          {/* Subtle softened lower lip */}
          <polygon
            points="68,97.5 180,69.5 177.5,71 65.5,99"
            fill="#a39d90"
            stroke="#7b7569"
            strokeWidth="0.8"
            strokeLinejoin="round"
          />
        </g>
      );

    case 'bevel':
      return (
        <g>
          {/* Distinct diagonal bevel facet along the upper lip */}
          <polygon
            points="59,62.5 171,34.5 180,48 68,76"
            fill="url(#ep-bevel)"
            stroke="#7b7569"
            strokeWidth="1"
            strokeLinejoin="round"
          />
          {/* Vertical lower face */}
          <polygon
            points="68,76 180,48 180,72 68,100"
            fill="url(#ep-front)"
            stroke="#7b7569"
            strokeWidth="1"
            strokeLinejoin="round"
          />
        </g>
      );

    case 'bullnose':
      return (
        <g>
          {/* Continuous rounded nose from top surface to bottom, carried along the length */}
          <path
            d="M 58,62 L 170,34 C 192,43 192,63 170,68 L 58,96 C 80,91 80,71 58,62 Z"
            fill="url(#ep-bullnose)"
            stroke="#7b7569"
            strokeWidth="1"
            strokeLinejoin="round"
          />
          {/* Subtle specular highlight ridge along the rounded nose */}
          <path
            d="M 71,74 L 183,46"
            fill="none"
            stroke="#f5f2eb"
            strokeWidth="1.5"
            strokeLinecap="round"
            opacity="0.55"
          />
        </g>
      );
  }
}

function endFacePath(profile: EdgeProfile): string {
  switch (profile) {
    case 'eased':
      return 'M 22,48 L 65.5,65 Q 68,66 68,68.5 L 68,97.5 Q 68,99.5 65.5,99 L 22,82 Z';
    case 'bevel':
      return 'M 22,48 L 59,62.5 L 68,76 L 68,100 L 22,82 Z';
    case 'bullnose':
      return 'M 22,48 L 58,62 C 80,71 80,91 58,96 L 22,82 Z';
  }
}

function endSilhouetteAccent(profile: EdgeProfile): string {
  switch (profile) {
    case 'eased':
      return 'M 65.5,65 Q 68,66 68,68.5 L 68,97.5 Q 68,99.5 65.5,99';
    case 'bevel':
      return 'M 59,62.5 L 68,76 L 68,100';
    case 'bullnose':
      return 'M 58,62 C 80,71 80,91 58,96';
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
