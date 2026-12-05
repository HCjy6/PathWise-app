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

function FocusSelectedPoints({ start, end, route }) {
  const map = useMap()
  useEffect(() => {
    if (route) return // The routing result controls map bounds instead.
    if (start && end) {
      const bounds = L.latLngBounds([start.lat, start.lng], [end.lat, end.lng])
      if (bounds.isValid()) map.fitBounds(bounds, { padding: [30, 30], maxZoom: 15 })
    } else if (start) {
      map.setView([start.lat, start.lng], 14)
    } else if (end) {
      map.setView([end.lat, end.lng], 14)
    }
  }, [start, end, route, map])
  return null
}

export default function WalkingMap() {
  const [start, setStart] = useState(null)
  const [end, setEnd] = useState(null)
  const [startText, setStartText] = useState('')
  const [endText, setEndText] = useState('')
  const [matches, setMatches] = useState({ start: [], end: [] })
  const [searchBusy, setSearchBusy] = useState(null)
  const [route, setRoute] = useState(null)
  const [routeId, setRouteId] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  function setLocationText(which, value) {
    if (which === 'start') {
      setStartText(value)
      setStart(null)
    } else {
      setEndText(value)
      setEnd(null)
    }
    setMatches(previous => ({ ...previous, [which]: [] }))
    setRoute(null)
    setError('')
  }

  function choosePlace(which, match) {
    const point = { lng: match.coordinates[0], lat: match.coordinates[1] }
    if (which === 'start') {
      setStart(point)
      setStartText(match.label)
    } else {
      setEnd(point)
      setEndText(match.label)
    }
    setMatches(previous => ({ ...previous, [which]: [] }))
    setRoute(null)
    setError('')
  }

  async function searchPlace(which) {
    const query = (which === 'start' ? startText : endText).trim()
    if (query.length < 3 || searchBusy || busy) {
      if (query.length < 3) setError('Enter at least 3 characters to search for an address or landmark.')
      return
    }
    setSearchBusy(which)
    setError('')
    setMatches(previous => ({ ...previous, [which]: [] }))
    try {
      const response = await fetch(`/api/geocode?q=${encodeURIComponent(query)}`)
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Address search failed.')
      const next = result.matches || []
      if (!next.length) throw new Error(`No matches for "${query}". Try a more specific address.`)
      setMatches(previous => ({ ...previous, [which]: next }))
    } catch (err) {
      setError(err.message || 'Address search failed.')
    } finally {
      setSearchBusy(null)
    }
  }

  function pickPoint(point) {
    if (busy || searchBusy) return
    const label = `Map point (${point.lat.toFixed(5)}, ${point.lng.toFixed(5)})`
    if (!start || end) {
      setStart({ lat: point.lat, lng: point.lng })
      setStartText(label)
      setEnd(null)
      setEndText('')
    } else {
      setEnd({ lat: point.lat, lng: point.lng })
      setEndText(label)
    }
    setMatches({ start: [], end: [] })
    setRoute(null)
    setError('')
  }

  function reset() {
    setStart(null)
    setEnd(null)
    setStartText('')
    setEndText('')
    setMatches({ start: [], end: [] })
    setRoute(null)
    setError('')
  }

  async function findRoute() {
    if (!start || !end || busy || searchBusy) return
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

  function renderPlaceSearch(which, label, value) {
    return (
      <div className="pw-walk-search-field">
        <label htmlFor={`pw-${which}-search`}>{label}</label>
        <div className="pw-walk-search-row">
          <input id={`pw-${which}-search`} type="search" value={value}
            placeholder={which === 'start' ? 'e.g. Washington Square Park, NYC' : 'e.g. Union Square, NYC'}
            maxLength={160}
            onChange={event => setLocationText(which, event.target.value)} />
          <button type="button" className="secondary" disabled={!!searchBusy || busy}
            onClick={() => searchPlace(which)}>
            {searchBusy === which ? 'Searching…' : 'Search'}
          </button>
        </div>
        {matches[which].length > 0 && (
          <div className="pw-walk-matches" aria-label={`${label} search results`}>
            <p className="pw-walk-match-hint">Choose the correct location:</p>
            {matches[which].map((match, i) => (
              <button type="button" className="pw-walk-match" key={`${match.label}-${i}`}
                onClick={() => choosePlace(which, match)}>
                {match.label}
              </button>
            ))}
          </div>
        )}
        <p className="pw-walk-selected">{(which === 'start' ? start : end)
          ? '✓ Location selected'
          : 'No location selected yet'}</p>
      </div>
    )
  }

  return (
    <section className="pw-walk" aria-label="OpenStreetMap walking directions">
      <h2>Walking directions (OpenStreetMap)</h2>
      <p>Type a start and destination, search each address, and select the correct result. Or click the map to choose points directly.</p>
      <p className="pw-walk-disclaimer">
        This map provides geographical walking directions only. It does not use
        PathWise's synthetic K-means classifications to assess real-world street safety.
      </p>
      <div className="pw-walk-search-grid">
        {renderPlaceSearch("start", "Start location", startText)}
        {renderPlaceSearch("end", "Destination location", endText)}
      </div>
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
          <FocusSelectedPoints start={start} end={end} route={route} />
          <FitRoute route={route} />
        </MapContainer>
      </div>
      <div className="pw-walk-actions">
        <button type="button" onClick={findRoute} disabled={!start || !end || busy || !!searchBusy}>
          {busy ? 'Finding walking route…' : 'Find walking route'}
        </button>
        <button type="button" onClick={reset} disabled={busy || !!searchBusy}>Clear map points and addresses</button>
      </div>
      <p className="pw-walk-coords">
        {start ? `Start: ${start.lat.toFixed(5)}, ${start.lng.toFixed(5)}` : 'Start: select a search result or click map'}
        {' · '}
        {end ? `Destination: ${end.lat.toFixed(5)}, ${end.lng.toFixed(5)}` : 'Destination: select a search result or click map'}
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
