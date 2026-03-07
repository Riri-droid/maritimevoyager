import { useEffect, useRef } from 'react'
import { useMap } from 'react-leaflet'
import L from 'leaflet'

/**
 * Kernel-density risk heatmap layer.
 * Renders spatial risk intensity from zone-based data (not route waypoints).
 *
 * Props:
 *   data  - Array of [lat, lon, intensity] where intensity ∈ [0, 1]
 */
export default function RiskHeatmapLayer({ data }) {
  const map = useMap()
  const layerRef = useRef(null)

  useEffect(() => {
    if (!data || data.length === 0) {
      if (layerRef.current) {
        map.removeLayer(layerRef.current)
        layerRef.current = null
      }
      return
    }

    import('leaflet.heat').then(() => {
      if (layerRef.current) {
        map.removeLayer(layerRef.current)
      }

      layerRef.current = L.heatLayer(data, {
        radius: 40,
        blur: 25,
        maxZoom: 7,
        max: 1.0,
        gradient: {
          0.1: '#0000FF',
          0.3: '#00FFFF',
          0.5: '#FFFF00',
          0.7: '#FFA500',
          1.0: '#FF0000',
        },
      }).addTo(map)
    })

    return () => {
      if (layerRef.current) {
        map.removeLayer(layerRef.current)
        layerRef.current = null
      }
    }
  }, [data, map])

  return null
}
