import { useEffect, useRef, useMemo } from 'react'
import * as Cesium from 'cesium'
import 'cesium/Build/Cesium/Widgets/widgets.css'

/* ── Colour helpers ── */
function riskColorToCesium(hex) {
  switch (hex) {
    case '#22c55e': return Cesium.Color.fromCssColorString('#22c55e')
    case '#84cc16': return Cesium.Color.fromCssColorString('#84cc16')
    case '#eab308': return Cesium.Color.fromCssColorString('#eab308')
    case '#f97316': return Cesium.Color.fromCssColorString('#f97316')
    case '#ef4444': return Cesium.Color.fromCssColorString('#ef4444')
    default:        return Cesium.Color.fromCssColorString(hex || '#00C2FF')
  }
}

function routeColorToCesium(color) {
  switch (color) {
    case '#3b82f6': return Cesium.Color.fromCssColorString('#3b82f6') // Fastest (blue)
    case '#22c55e': return Cesium.Color.fromCssColorString('#22c55e') // Safest  (green)
    case '#eab308': return Cesium.Color.fromCssColorString('#eab308') // Balanced (yellow)
    default:        return Cesium.Color.fromCssColorString(color || '#00C2FF')
  }
}

/* ── Heatmap intensity → colour (matches 2D leaflet.heat gradient) ── */
function heatIntensityToColor(intensity) {
  if (intensity >= 0.85) return Cesium.Color.fromCssColorString('#FF0000')
  if (intensity >= 0.65) return Cesium.Color.fromCssColorString('#FFA500')
  if (intensity >= 0.45) return Cesium.Color.fromCssColorString('#FFFF00')
  if (intensity >= 0.25) return Cesium.Color.fromCssColorString('#00FFFF')
  return Cesium.Color.fromCssColorString('#0000FF')
}

export default function Map3D({
  routes = [],
  riskSegments = [],
  stormZones = [],
  piracyZones = [],
  congestionZones = [],
  riskMarkers = [],
  routeCoordinates = [],
  fitBounds = null,
  height = '500px',
  highlightedRoute = null,
  showHeatmap = false,
  heatmapPoints = [],
}) {
  const containerRef = useRef(null)
  const viewerRef = useRef(null)

  /* ── Initialize Cesium Viewer once on mount ── */
  useEffect(() => {
    if (!containerRef.current) return

    /* Suppress default Ion token warning — we use ArcGIS tiles, not Ion */
    Cesium.Ion.defaultAccessToken = undefined

    const viewer = new Cesium.Viewer(containerRef.current, {
      /* Start with no base layer — we add ArcGIS imagery async below */
      baseLayer: false,
      baseLayerPicker: false,
      terrainProvider: new Cesium.EllipsoidTerrainProvider(),
      animation: false,
      timeline: false,
      sceneModePicker: false,
      geocoder: false,
      navigationHelpButton: false,
      fullscreenButton: false,
      homeButton: false,
      infoBox: false,
      selectionIndicator: false,
      shadows: false,
      requestRenderMode: false,
    })
    viewerRef.current = viewer

    /* ── Atmosphere & realism ── */
    viewer.scene.globe.enableLighting = true
    viewer.scene.skyAtmosphere.show = true
    viewer.scene.globe.showGroundAtmosphere = true
    viewer.scene.highDynamicRange = false
    viewer.scene.fog.enabled = true
    viewer.scene.fog.density = 2.0e-4

    /* Dim the globe slightly to match the dark dashboard theme */
    viewer.scene.globe.imageryLayersUpdatedEvent.addEventListener(() => {
      viewer.scene.globe.imageryLayers._layers.forEach(layer => {
        layer.brightness = 0.8
        layer.contrast = 1.1
        layer.saturation = 0.9
      })
    })

    /* Hide the default Cesium credit display */
    viewer.cesiumWidget.creditContainer.style.display = 'none'

    /* ── Load ArcGIS World Imagery (same tile source as the 2D map) ── */
    Cesium.ArcGisMapServerImageryProvider.fromUrl(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer'
    ).then(provider => {
      if (viewerRef.current && !viewerRef.current.isDestroyed()) {
        viewerRef.current.imageryLayers.addImageryProvider(provider)
      }
    })

    return () => {
      if (viewerRef.current && !viewerRef.current.isDestroyed()) {
        viewerRef.current.destroy()
      }
      viewerRef.current = null
    }
  }, [])

  /* ── Sync entities whenever data props change ── */
  useEffect(() => {
    const viewer = viewerRef.current
    if (!viewer || viewer.isDestroyed()) return

    viewer.entities.removeAll()

    /* ── Risk-colored route segments (main single-route mode) ── */
    if (riskSegments && riskSegments.length > 0) {
      for (const seg of riskSegments) {
        viewer.entities.add({
          polyline: {
            positions: Cesium.Cartesian3.fromDegreesArray([
              seg.start[1], seg.start[0],
              seg.end[1], seg.end[0],
            ]),
            width: 4,
            material: riskColorToCesium(seg.color),
            arcType: Cesium.ArcType.GEODESIC,
            clampToGround: true,
          },
        })
      }
    }

    /* ── Simple coloured route lines (compare / optimised-routes mode) ── */
    if (routes && routes.length > 0) {
      for (const route of routes) {
        const isHighlighted = !highlightedRoute || route.highlighted
        const flatCoords = []
        for (const c of route.coordinates) {
          flatCoords.push(c[1], c[0]) // lon, lat (Cesium order)
        }
        viewer.entities.add({
          polyline: {
            positions: Cesium.Cartesian3.fromDegreesArray(flatCoords),
            width: isHighlighted ? 4 : 2,
            material: routeColorToCesium(route.color),
            arcType: Cesium.ArcType.GEODESIC,
            clampToGround: true,
          },
        })
      }
    }

    /* ── Risk markers along route ── */
    if (riskMarkers && riskMarkers.length > 0) {
      for (const marker of riskMarkers) {
        if (marker.total_risk <= 40) continue
        const c = marker.risk_level === 'high'
          ? Cesium.Color.fromCssColorString('#ef4444')
          : Cesium.Color.fromCssColorString('#eab308')
        viewer.entities.add({
          position: Cesium.Cartesian3.fromDegrees(marker.lon, marker.lat),
          point: {
            pixelSize: 6,
            color: c,
            outlineColor: c.withAlpha(0.4),
            outlineWidth: 3,
            scaleByDistance: new Cesium.NearFarScalar(1e5, 1, 8e6, 0.5),
          },
        })
      }
    }

    /* ── Storm zones ── */
    for (const zone of stormZones) {
      const zc = Cesium.Color.fromCssColorString('#f97316')
      viewer.entities.add({
        position: Cesium.Cartesian3.fromDegrees(zone.center[1], zone.center[0]),
        ellipse: {
          semiMajorAxis: zone.radius * 111000,
          semiMinorAxis: zone.radius * 111000,
          material: zc.withAlpha(0.18),
          outline: true,
          outlineColor: zc.withAlpha(0.55),
          outlineWidth: 1,
        },
        label: {
          text: zone.name,
          font: '11px sans-serif',
          fillColor: zc,
          outlineColor: Cesium.Color.BLACK,
          outlineWidth: 2,
          style: Cesium.LabelStyle.FILL_AND_OUTLINE,
          pixelOffset: new Cesium.Cartesian2(0, -20),
          scaleByDistance: new Cesium.NearFarScalar(1e5, 1, 8e6, 0.4),
        },
      })
    }

    /* ── Piracy zones ── */
    for (const zone of piracyZones) {
      const zc = Cesium.Color.fromCssColorString('#ef4444')
      viewer.entities.add({
        position: Cesium.Cartesian3.fromDegrees(zone.center[1], zone.center[0]),
        ellipse: {
          semiMajorAxis: zone.radius * 111000,
          semiMinorAxis: zone.radius * 111000,
          material: zc.withAlpha(0.22),
          outline: true,
          outlineColor: zc.withAlpha(0.6),
          outlineWidth: 2,
        },
        label: {
          text: zone.name,
          font: '11px sans-serif',
          fillColor: zc,
          outlineColor: Cesium.Color.BLACK,
          outlineWidth: 2,
          style: Cesium.LabelStyle.FILL_AND_OUTLINE,
          pixelOffset: new Cesium.Cartesian2(0, -20),
          scaleByDistance: new Cesium.NearFarScalar(1e5, 1, 8e6, 0.4),
        },
      })
    }

    /* ── Congestion zones ── */
    for (const zone of congestionZones) {
      const zc = Cesium.Color.fromCssColorString('#a855f7')
      viewer.entities.add({
        position: Cesium.Cartesian3.fromDegrees(zone.center[1], zone.center[0]),
        ellipse: {
          semiMajorAxis: zone.radius * 111000,
          semiMinorAxis: zone.radius * 111000,
          material: zc.withAlpha(0.18),
          outline: true,
          outlineColor: zc.withAlpha(0.5),
          outlineWidth: 1,
        },
        label: {
          text: zone.name,
          font: '11px sans-serif',
          fillColor: zc,
          outlineColor: Cesium.Color.BLACK,
          outlineWidth: 2,
          style: Cesium.LabelStyle.FILL_AND_OUTLINE,
          pixelOffset: new Cesium.Cartesian2(0, -20),
          scaleByDistance: new Cesium.NearFarScalar(1e5, 1, 8e6, 0.4),
        },
      })
    }

    /* ── Risk heatmap — glowing ellipses on the globe surface ── */
    if (showHeatmap && heatmapPoints && heatmapPoints.length > 0) {
      for (const pt of heatmapPoints) {
        const lat = pt[0], lon = pt[1], intensity = pt[2] || 0.5
        const baseColor = heatIntensityToColor(intensity)
        const radius = 40000 + intensity * 80000 // 40–120 km

        // Outer glow ring
        viewer.entities.add({
          position: Cesium.Cartesian3.fromDegrees(lon, lat),
          ellipse: {
            semiMajorAxis: radius * 1.6,
            semiMinorAxis: radius * 1.6,
            material: baseColor.withAlpha(0.08),
            outline: false,
          },
        })
        // Core heat spot
        viewer.entities.add({
          position: Cesium.Cartesian3.fromDegrees(lon, lat),
          ellipse: {
            semiMajorAxis: radius,
            semiMinorAxis: radius,
            material: baseColor.withAlpha(0.22 + intensity * 0.18),
            outline: true,
            outlineColor: baseColor.withAlpha(0.35),
            outlineWidth: 1,
          },
        })
      }
    }

    /* ── Fly camera to route region ── */
    let coords = []
    if (fitBounds && fitBounds.length >= 2) {
      coords = fitBounds
    } else if (routeCoordinates.length > 0) {
      coords = routeCoordinates
    } else if (riskSegments.length > 0) {
      coords = riskSegments.map(s => s.start)
    }

    if (coords.length > 0) {
      let minLat = 90, maxLat = -90, minLon = 180, maxLon = -180
      for (const c of coords) {
        const lat = c[0], lon = c[1]
        if (lat < minLat) minLat = lat
        if (lat > maxLat) maxLat = lat
        if (lon < minLon) minLon = lon
        if (lon > maxLon) maxLon = lon
      }
      const padLat = Math.max((maxLat - minLat) * 0.25, 2)
      const padLon = Math.max((maxLon - minLon) * 0.25, 2)
      viewer.camera.flyTo({
        destination: Cesium.Rectangle.fromDegrees(
          minLon - padLon, minLat - padLat,
          maxLon + padLon, maxLat + padLat,
        ),
        duration: 1.5,
      })
    }
  }, [routes, riskSegments, stormZones, piracyZones, congestionZones,
      riskMarkers, routeCoordinates, fitBounds, highlightedRoute,
      showHeatmap, heatmapPoints])

  return (
    <div
      ref={containerRef}
      style={{ height, width: '100%', borderRadius: 'var(--radius-lg)', overflow: 'hidden' }}
    />
  )
}
