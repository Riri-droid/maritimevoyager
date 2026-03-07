import './MapToggle.css'

export default function MapToggle({ is3D, onToggle }) {
  return (
    <button
      className={`map-toggle-btn ${is3D ? 'active-3d' : ''}`}
      onClick={onToggle}
      title={is3D ? 'Switch to 2D Map' : 'Switch to 3D Globe'}
      aria-label={is3D ? 'Switch to 2D Map' : 'Switch to 3D Globe'}
    >
      {is3D ? (
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8">
          <rect x="3" y="3" width="18" height="18" rx="2" />
          <path d="M3 9h18M3 15h18M9 3v18M15 3v18" opacity="0.5" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8">
          <circle cx="12" cy="12" r="9" />
          <ellipse cx="12" cy="12" rx="4" ry="9" />
          <path d="M3.5 9h17M3.5 15h17" />
        </svg>
      )}
    </button>
  )
}
