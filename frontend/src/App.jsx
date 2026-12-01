import { useEffect, useState } from 'react'

const FIELDS = [
  { name: 'night_crimes_per_month', label: 'Night incidents per month', step: 'any', defaultValue: '5.5' },
  { name: 'streetlights_per_100m', label: 'Streetlights per 100m', step: 'any', defaultValue: '1.8' },
  { name: 'night_foot_traffic_per_hr', label: 'Night foot traffic per hour', step: 'any', defaultValue: '30' },
  { name: 'open_businesses_night', label: 'Businesses open at night', step: '1', defaultValue: '0' },
  { name: 'dist_to_subway_m', label: 'Distance to subway (meters)', step: 'any', defaultValue: '700' },
]

export default function App() {
  const [status, setStatus] = useState('Loading…')
  const [columns, setColumns] = useState([])
  const [rows, setRows] = useState([])
  const [answer, setAnswer] = useState('Click the button to see a model decision.')

  useEffect(() => {
    let cancelled = false
    async function showSample() {
      try {
        const response = await fetch('/api/sample')
        const data = await response.json()
        if (!response.ok) throw new Error(data.error || 'Database unavailable')
        if (cancelled) return
        setStatus(data.rows.length ? `Showing ${data.rows.length} sample rows` : 'The table has no rows yet.')
        setColumns(data.columns)
        setRows(data.rows)
      } catch (err) {
        if (!cancelled) setStatus(err.message)
      }
    }
    showSample()
    return () => {
      cancelled = true
    }
  }, [])

  async function onSubmit(event) {
    event.preventDefault()
    setAnswer('Running v1…')
    const data = Object.fromEntries(new FormData(event.target).entries())
    for (const key of Object.keys(data)) data[key] = Number(data[key])
    try {
      const response = await fetch('/api/segment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Model unavailable')
      setAnswer(
        `Pattern: ${result.segment_pattern}. Model rule: ${result.model_decision}. Demo decision: ${result.demo_action}. ${result.disclaimer}`,
      )
    } catch (err) {
      setAnswer(err.message)
    }
  }

  return (
    <>
      <h1>PathWise — V1 Model Demo</h1>
      <p className="small">
        <strong>Synthetic-data demonstration.</strong> These patterns are not real street safety ratings and must not be used to make walking decisions.
      </p>
      <h2>Sample of the database</h2>
      <p className="small">
        Up to three rows / three columns from <code>public.complaints</code>.
      </p>
      <p id="status">{status}</p>
      <table id="preview">
        {columns.length > 0 && (
          <thead>
            <tr>
              {columns.map((name) => (
                <th key={name}>{name}</th>
              ))}
            </tr>
          </thead>
        )}
        <tbody>
          {rows.map((row, rowIndex) => (
            <tr key={rowIndex}>
              {row.map((value, colIndex) => (
                <td key={colIndex}>{value}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <h2>Classify a simulated street segment</h2>
      <form id="segmentForm" onSubmit={onSubmit}>
        {FIELDS.map((field) => (
          <label key={field.name}>
            {field.label}{' '}
            <input
              name={field.name}
              type="number"
              step={field.step}
              min="0"
              required
              defaultValue={field.defaultValue}
            />
          </label>
        ))}
        <button type="submit">Classify simulated segment</button>
      </form>
      <div id="answer" className="result" aria-live="polite">{answer}</div>
    </>
  )
}
