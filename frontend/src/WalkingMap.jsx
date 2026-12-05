import { useEffect, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { CircleMarker, GeoJSON, MapContainer, TileLayer, Tooltip, useMap, useMapEvents } from 'react-leaflet'
import './walkingMap.css'

function ClickToPick({ onPick }) {
  useMapEvents({ click(event) { onPick(event.latlng) } })
  return null
}

function FitRoute({ route }) {
  const map = useMap()
  useEffect(() => {
    if (!route) return
    const bounds = L.geoJSON(route).getBounds()
    if (bounds.isValid()) map.fitBounds(bounds, { padding: [25, 25] })
  }, [route, map])
  return null
}

export default function WalkingMap() {
  const [start, setStart] = useState(null)
  const [end, setEnd] = useState(null)
  const [route, setRoute] = useState(null)
  const [routeId, setRouteId] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  function pickPoint(point) {
    if (busy) return
    if (!start || end) {
      setStart({ lat: point.lat, lng: point.lng })
      setEnd(null)
    } else {
      setEnd({ lat: point.lat, lng: point.lng })
    }
    setRoute(null)
    setError('')
  }

  function reset() {
    setStart(null)
    setEnd(null)
    setRoute(null)
    setError('')
  }

  async function findRoute() {
    if (!start || !end || busy) return
    setBusy(true)
    setRoute(null)
    setError('')
    try {
      const response = await fetch('/api/walking-route', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          start: [start.lng, start.lat],
          end: [end.lng, end.lat],
        }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not obtain a walking route.')
      if (!result.features?.length) throw new Error('No route was returned.')
      setRoute(result)
      setRouteId(x => x + 1)
    } catch (err) {
      setError(err.message || 'Routing request failed.')
    } finally {
      setBusy(false)
    }
  }

  const summary = route?.features?.[0]?.properties?.summary

  return (
    <section className="pw-walk" aria-label="OpenStreetMap walking directions">
      <h2>Walking directions (OpenStreetMap)</h2>
      <p>Click the map once to select your start, then click a second time for your destination.</p>
      <p className="pw-walk-disclaimer">
        This map provides geographical walking directions only. It does not use
        PathWise's synthetic K-means classifications to assess real-world street safety.
      </p>
      <div className="pw-walk-map">
        <MapContainer center={[40.7308, -73.9973]} zoom={13} scrollWheelZoom={true} style={{ width: '100%', height: '100%' }}>
          <TileLayer
            url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'
          />
          <ClickToPick onPick={pickPoint} />
          {start && <CircleMarker center={[start.lat, start.lng]} radius={8} pathOptions={{ color: '#2563eb' }}>
            <Tooltip permanent direction="top">Start</Tooltip>
          </CircleMarker>}
          {end && <CircleMarker center={[end.lat, end.lng]} radius={8} pathOptions={{ color: '#d97706' }}>
            <Tooltip permanent direction="top">Destination</Tooltip>
          </CircleMarker>}
          {route && <GeoJSON key={routeId} data={route} style={{ color: '#2563eb', weight: 5 }} />}
          <FitRoute route={route} />
        </MapContainer>
      </div>
      <div className="pw-walk-actions">
        <button type="button" onClick={findRoute} disabled={!start || !end || busy}>
          {busy ? 'Finding walking route…' : 'Find walking route'}
        </button>
        <button type="button" onClick={reset} disabled={busy}>Clear map points</button>
      </div>
      <p className="pw-walk-coords">
        {start ? `Start: ${start.lat.toFixed(5)}, ${start.lng.toFixed(5)}` : 'Start: click map'}
        {' · '}
        {end ? `Destination: ${end.lat.toFixed(5)}, ${end.lng.toFixed(5)}` : 'Destination: click map'}
      </p>
      {error && <p role="alert" className="pw-walk-error">{error}</p>}
      {summary && <p role="status" className="pw-walk-result">
        <strong>Walking distance:</strong> {(summary.distance / 1000).toFixed(2)} km
        {' · '}<strong>Estimated time:</strong> {Math.ceil(summary.duration / 60)} minutes
      </p>}
      <p className="pw-walk-disclaimer">Approximate route and travel time from OpenRouteService. Check actual walking conditions independently.</p>
    </section>
  )
}
