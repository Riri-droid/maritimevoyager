import './RouteSelector.css'

const PORTS = [
  'Dubai', 'Singapore', 'Rotterdam', 'Shanghai',
  'Los Angeles', 'Tokyo', 'Mumbai', 'Cape Town',
  'New York', 'Hamburg', 'Busan', 'Jeddah',
]

export default function RouteSelector({
  origin,
  destination,
  onOriginChange,
  onDestinationChange,
  onCalculate,
  loading = false,
}) {
  return (
    <div className="route-selector">
      <div className="selector-header">
        <h3>Configure Voyage</h3>
        <p>Select origin and destination ports to calculate route risk</p>
      </div>

      <div className="selector-fields">
        <div className="field-group">
          <label className="field-label">
            <span className="label-icon">🟢</span> Origin Port
          </label>
          <select
            value={origin}
            onChange={e => onOriginChange(e.target.value)}
            className="field-select"
          >
            <option value="">Select origin port...</option>
            {PORTS.map(port => (
              <option key={port} value={port} disabled={port === destination}>
                {port}
              </option>
            ))}
          </select>
        </div>

        <div className="swap-icon" title="Swap ports"
          onClick={() => {
            if (origin && destination) {
              onOriginChange(destination)
              onDestinationChange(origin)
            }
          }}
        >
          ⇄
        </div>

        <div className="field-group">
          <label className="field-label">
            <span className="label-icon">🔴</span> Destination Port
          </label>
          <select
            value={destination}
            onChange={e => onDestinationChange(e.target.value)}
            className="field-select"
          >
            <option value="">Select destination port...</option>
            {PORTS.map(port => (
              <option key={port} value={port} disabled={port === origin}>
                {port}
              </option>
            ))}
          </select>
        </div>
      </div>

      <button
        className="calculate-btn"
        onClick={onCalculate}
        disabled={!origin || !destination || loading}
      >
        {loading ? (
          <>
            <span className="spinner" />
            Analyzing Voyage Risk...
          </>
        ) : (
          <>
            🧠 Calculate Voyage Risk
          </>
        )}
      </button>
    </div>
  )
}
