import { useEffect, useState } from 'react'
import { rankDemoRoutes } from './routeLogic.js'
import WalkingMap from './WalkingMap.jsx'

const FIELDS = [
  { name: 'night_crimes_per_month', label: 'Night incidents per month', step: 'any' },
  { name: 'streetlights_per_100m', label: 'Streetlights per 100m', step: 'any' },
  { name: 'night_foot_traffic_per_hr', label: 'Night foot traffic per hour', step: '1' },
  { name: 'open_businesses_night', label: 'Businesses open at night', step: '1' },
  { name: 'dist_to_subway_m', label: 'Distance to subway (meters)', step: 'any' },
]
const EXAMPLES = {
  dark: { label: 'Dark street', values: [5.5, 1.8, 30, 0, 700] },
  quiet: { label: 'Quiet residential', values: [1.2, 3.5, 40, 1, 600] },
  busy: { label: 'Busy and bright', values: [2, 6, 220, 8, 250] },
  unusual: { label: 'Unusual segment (V2 validation test)', values: [25, 0, 0, 0, 2500] },
}
const valuesToObject = (xs) => Object.fromEntries(FIELDS.map((f, i) => [f.name, String(xs[i])]))
const INITIAL = valuesToObject(EXAMPLES.dark.values)
const INITIAL_B = valuesToObject(EXAMPLES.busy.values)

// Three fabricated, predefined alternatives. This is a demonstration of how
// model decisions could inform route trade-offs, NOT real NYC routing.
const ROUTES = [
  { id: 'A', name: 'Main Avenue', minutes: 15, note: 'Well-lit commercial path (simulated)',
    segments: [
      { id: 'A1', values: EXAMPLES.busy.values },
      { id: 'A2', values: EXAMPLES.busy.values },
      { id: 'A3', values: EXAMPLES.quiet.values },
    ] },
  { id: 'B', name: 'Short Cut', minutes: 10, note: 'Shorter path with a dark segment (simulated)',
    segments: [
      { id: 'B1', values: EXAMPLES.quiet.values },
      { id: 'B2', values: EXAMPLES.dark.values },
      { id: 'B3', values: EXAMPLES.quiet.values },
    ] },
  { id: 'C', name: 'Market Connector', minutes: 18, note: 'Longer alternate path (simulated)',
    segments: [
      { id: 'C1', values: EXAMPLES.quiet.values },
      { id: 'C2', values: EXAMPLES.busy.values },
      { id: 'C3', values: EXAMPLES.quiet.values },
    ] },
]

async function classify(inputs) {
  const response = await fetch('/api/segment', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(Object.fromEntries(FIELDS.map((f) => [f.name, Number(inputs[f.name])]))),
  })
  let result
  try { result = await response.json() } catch { throw new Error('API returned an invalid response') }
  if (!response.ok) throw new Error(result.error || 'The model could not classify this segment')
  return result
}

function SegmentInputs({ title, value, onChange, disabled, initialExample = 'dark' }) {
  const [example, setExample] = useState(initialExample)
  return <fieldset className="segment-fields" disabled={disabled}>
    <legend>{title}</legend>
    <div className="example-row">
      <label>Load a simulated example
        <select value={example} onChange={(e) => setExample(e.target.value)}>
          {Object.entries(EXAMPLES).map(([id, entry]) => <option key={id} value={id}>{entry.label}</option>)}
        </select>
      </label>
      <button type="button" className="secondary" onClick={() => onChange(valuesToObject(EXAMPLES[example].values))}>Load example</button>
    </div>
    <div className="field-grid">
      {FIELDS.map((field) => <label key={field.name}>
        {field.label}
        <input type="number" name={field.name} min="0" step={field.step} required value={value[field.name]}
          onChange={(e) => onChange({ ...value, [field.name]: e.target.value })}/>
      </label>)}
    </div>
  </fieldset>
}

function ResultCard({ title, result, error }) {
  if (error) return <section className="result-card error" role="alert"><h3>{title}</h3><p>{error}</p></section>
  if (!result) return null
  return <section className="result-card" aria-label={`${title} results`}>
    <div className="result-top"><h3>{title}</h3><span className="version-tag">V2 model</span></div>
    <p><strong>Pattern:</strong> {result.segment_pattern}</p>
    <p><strong>Model rule:</strong> {result.model_decision}</p>
    <p><strong>Demo action:</strong> {result.demo_action}</p>
    <p><strong>Validation:</strong> {result.validation_status}</p>
    {result.atypical_input && <p className="validation-warning" role="status">⚠ Atypical input: {result.validation_notice}</p>}
    {!result.atypical_input && <p className="small">{result.validation_notice}</p>}
    <p className="small">{result.disclaimer}</p>
  </section>
}

export default function App() {
  const [mode, setMode] = useState('single')
  const [a, setA] = useState(INITIAL)
  const [b, setB] = useState(INITIAL_B)
  const [busy, setBusy] = useState(false)
  const [singleResult, setSingleResult] = useState(null)
  const [singleError, setSingleError] = useState('')
  const [comparison, setComparison] = useState(null)
  const [sample, setSample] = useState({ status: 'Loading database preview…', columns: [], rows: [] })
  const [period, setPeriod] = useState('night')
  const [preference, setPreference] = useState(75)
  const [demoClosure, setDemoClosure] = useState(false)
  const [routeBusy, setRouteBusy] = useState(false)
  const [routeResults, setRouteResults] = useState(null)
  const [routeError, setRouteError] = useState('')


  useEffect(() => {
    let cancelled = false
    async function loadSample() {
      try {
        const response = await fetch('/api/sample')
        const data = await response.json()
        if (!response.ok) throw new Error(data.error || 'Database unavailable')
        if (!cancelled) setSample({ status: `Showing ${data.rows.length} sample rows`, columns: data.columns, rows: data.rows })
      } catch (e) {
        if (!cancelled) setSample({ status: `Optional database preview unavailable: ${e.message}`, columns: [], rows: [] })
      }
    }
    loadSample()
    return () => { cancelled = true }
  }, [])

  function changeA(next) { setA(next); setSingleResult(null); setSingleError(''); setComparison(null) }
  function changeB(next) { setB(next); setComparison(null) }
  function switchMode(next) { setMode(next); setSingleResult(null); setSingleError(''); setComparison(null) }
  function reset() { changeA(INITIAL); changeB(INITIAL_B) }

  async function evaluateDemoRoutes() {
    setRouteResults(null)
    setRouteError('')
    if (period !== 'night') {
      setRouteError('The five model inputs describe night-time conditions. No daytime model is available; select Night demo to evaluate the fabricated routes.')
      return
    }
    setRouteBusy(true)
    try {
      // Reuse the SAME V1 /api/segment endpoint for every simulated segment.
      const pairs = await Promise.all(ROUTES.map(async (route) => [
        route.id,
        await Promise.all(route.segments.map((segment) => classify(valuesToObject(segment.values)))),
      ]))
      setRouteResults(Object.fromEntries(pairs))
    } catch (err) {
      setRouteError(`Could not evaluate all three routes: ${err.message}. No route is recommended.`)
    } finally { setRouteBusy(false) }
  }
  const rankedRoutes = routeResults && period === 'night'
    ? rankDemoRoutes(ROUTES, routeResults, preference / 100, demoClosure ? ['A2'] : [])
    : null
  const selectedRoute = rankedRoutes?.find((route) => !route.blocked)

  async function submitSingle(e) {
    e.preventDefault(); setBusy(true); setSingleError(''); setSingleResult(null)
    try { setSingleResult(await classify(a)) } catch (err) { setSingleError(err.message) }
    finally { setBusy(false) }
  }

  async function submitCompare(e) {
    e.preventDefault(); setBusy(true); setComparison(null)
    const [left, right] = await Promise.allSettled([classify(a), classify(b)])
    setComparison({
      left: left.status === 'fulfilled' ? left.value : null,
      right: right.status === 'fulfilled' ? right.value : null,
      leftError: left.status === 'rejected' ? left.reason.message : '',
      rightError: right.status === 'rejected' ? right.reason.message : '',
    })
    setBusy(false)
  }

  return <main>
    <header className="hero">
      <p className="eyebrow">PATHWISE · CLASSROOM PROTOTYPE</p>
      <h1>Explore simulated street patterns</h1>
      <p className="lede">V2 adds input-validation checks and a clearer way to compare two simulated street segments. It does not provide real navigation or verified walking-safety guidance.</p>
      <p className="safety-notice"><strong>Synthetic data only.</strong> These examples are invented; do not use these results to make walking decisions.</p>
    </header>

    <section aria-label="Classification demo">
      <div className="tabs" role="group" aria-label="Demo mode">
        <button className={mode === 'single' ? 'selected' : 'secondary'} type="button" onClick={() => switchMode('single')}>Single segment</button>
        <button className={mode === 'compare' ? 'selected' : 'secondary'} type="button" onClick={() => switchMode('compare')}>Compare two segments</button>
      </div>
      {mode === 'single' ? <form onSubmit={submitSingle}>
        <SegmentInputs title="Segment inputs" value={a} onChange={changeA} disabled={busy}/>
        <div className="form-actions"><button type="submit" disabled={busy}>{busy ? 'Classifying…' : 'Classify simulated segment'}</button><button type="button" className="secondary" disabled={busy} onClick={reset}>Reset</button></div>
        <div aria-live="polite"><ResultCard title="Classification result" result={singleResult} error={singleError}/></div>
      </form> : <form onSubmit={submitCompare}>
        <div className="compare-grid">
          <SegmentInputs title="Segment A" value={a} onChange={changeA} disabled={busy}/>
          <SegmentInputs title="Segment B" value={b} onChange={changeB} disabled={busy} initialExample="busy"/>
        </div>
        <div className="form-actions"><button type="submit" disabled={busy}>{busy ? 'Comparing…' : 'Compare simulated segments'}</button><button type="button" className="secondary" disabled={busy} onClick={reset}>Reset</button></div>
        {comparison && <div className="compare-results" aria-live="polite">
          <ResultCard title="Segment A" result={comparison.left} error={comparison.leftError}/>
          <ResultCard title="Segment B" result={comparison.right} error={comparison.rightError}/>
          {comparison.left && comparison.right && <p className="comparison-summary">
            {comparison.left.model_decision === comparison.right.model_decision
              ? 'Both segments receive the same simulated model rule.'
              : 'The segments receive different simulated model rules. This is not a real route recommendation.'}
          </p>}
        </div>}
      </form>}
    </section>

    <section className="route-lab" aria-label="Roadmap MVP simulation">
      <p className="eyebrow">ROADMAP DEMONSTRATION · NO LIVE NAVIGATION</p>
      <h2>Compare simulated route alternatives</h2>
      <p>Three invented routes contain three invented street segments each. The app classifies each segment using the unchanged <code>/api/segment</code> endpoint, counts AVOID flags, and compares a fabricated duration. This is a transparent routing <em>prototype</em>, not real geospatial navigation.</p>
      <div className="route-controls">
        <label>Departure-time context
          <select value={period} onChange={(event) => { setPeriod(event.target.value); setRouteResults(null); setRouteError('') }}>
            <option value="night">Night (model supported — simulation)</option>
            <option value="day">Daytime (model unavailable)</option>
          </select>
        </label>
        <label>Preference: prioritize fewer AVOID flags ({preference}%)
          <input type="range" min="0" max="100" step="5" value={preference}
            onChange={(event) => { setPreference(Number(event.target.value)); setRouteResults(null) }} />
          <span className="small">0% = prioritize shorter invented duration; 100% = prioritize fewer AVOID flags. Temporary preference, not a saved profile.</span>
        </label>
        <label className="closure-toggle">
          <input type="checkbox" checked={demoClosure}
            onChange={(event) => { setDemoClosure(event.target.checked); setRouteResults(null) }} />
          Simulate a reported closure of segment A2
        </label>
        {demoClosure && <p role="status" className="demo-alert"><strong>SIMULATED HAZARD ALERT:</strong> A2 is marked unavailable, so Route A is excluded. This is manually triggered, not a real-time incident feed.</p>}
        <button type="button" onClick={evaluateDemoRoutes} disabled={routeBusy}>
          {routeBusy ? 'Evaluating alternatives…' : 'Evaluate simulated routes'}
        </button>
      </div>
      <p className="small">Scoring assumption: penalty = preference × (AVOID flags / 3) + (1 − preference) × (fabricated minutes / 20). Lower is favored. This is a UI trade-off, not a risk probability or verified safety score.</p>
      {routeError && <p className="result-card error" role="alert">{routeError}</p>}
      {rankedRoutes && <div aria-live="polite">
        {selectedRoute
          ? <p className="route-recommendation"><strong>Demo preference result: Route {selectedRoute.id} — {selectedRoute.name}.</strong> {demoClosure ? 'The simulated closure has been excluded.' : 'No closure is currently simulated.'} This does not mean the route is safe or recommended in NYC.</p>
          : <p role="status">All sample alternatives are blocked. No demo route available.</p>}
        <div className="route-cards">
          {rankedRoutes.map((route) => <article key={route.id} className={`route-card ${route.blocked ? 'blocked' : ''}`}>
            <div className="route-card-top"><h3>Route {route.id} · {route.name}</h3><span>{route.blocked ? 'Unavailable' : `${route.minutes} demo min`}</span></div>
            <p className="small">{route.note}</p>
            <p><strong>{route.warningCount} / {route.segments.length}</strong> segments have an AVOID rule · {route.atypicalCount} atypical inputs</p>
            <p className="small">{route.results.map((r, i) => `${route.segments[i].id}: ${r.segment_pattern}`).join(' · ')}</p>
            <p className="small">{route.blocked ? 'Excluded by a simulated closure.' : `Preference penalty: ${route.penalty.toFixed(3)} (lower first)`}</p>
          </article>)}
        </div>
      </div>}
    </section>

    <WalkingMap />
    
    <section className="explainer">
      <h2>How the model works</h2>
      <p>Flask standardizes five numbers, matches them to the nearest of three frozen K-means centers, then applies a fixed demonstration rule. V2 also compares input distance to a threshold learned on the training sample. The threshold is <strong>not</strong> a safety confidence percentage.</p>
      <h3>Fairness and data limits</h3>
      <p>The 300 model-training records are synthetic and cannot validate fair outcomes across real neighborhoods. Incident-reporting intensity and coverage can bias an eventual real system. Editable preferences give the user visibility and control over a <em>demo trade-off</em>; they do not establish algorithmic fairness. We have not implemented GPS routing, real-time alerts, a verified daytime model, or reviewed live hazards.</p>
    </section>

    <section className="db-section">
      <h2>Optional PostgreSQL sample</h2>
      <p className="small">The database preview is separate from the classifier. It displays up to three rows and columns from <code>public.complaints</code>.</p>
      <p role="status" className="small">{sample.status}</p>
      {sample.columns.length > 0 && <div className="table-wrap"><table>
        <thead><tr>{sample.columns.map(col => <th key={col}>{col}</th>)}</tr></thead>
        <tbody>{sample.rows.map((row, i) => <tr key={i}>{row.map((item, j) => <td key={j}>{item}</td>)}</tr>)}</tbody>
      </table></div>}
    </section>
  </main>
}
