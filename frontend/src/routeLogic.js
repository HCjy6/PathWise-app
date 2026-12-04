/** Transparent demonstration-only route comparison.
 * The durations, geometry, and segments are fabricated teaching inputs.
 * This does NOT generate a street network route or a safety prediction.
 */
export function rankDemoRoutes(routes, responsesById, riskWeight = 0.75, closedSegmentIds = []) {
  const weight = Math.min(1, Math.max(0, Number(riskWeight)))
  const closed = new Set(closedSegmentIds)
  return routes.map((route) => {
    const results = responsesById[route.id]
    if (!Array.isArray(results) || results.length !== route.segments.length) {
      throw new Error(`Missing complete classification for Route ${route.id}`)
    }
    const warningCount = results.filter((r) => r.model_decision === 'AVOID at night').length
    const atypicalCount = results.filter((r) => r.atypical_input).length
    const blocked = route.segments.some((segment) => closed.has(segment.id))
    // Explicit product design assumption: one warning contributes its fractional
    // portion of a route; duration is normalized against a 20-minute demo scale.
    // Neither term is a validated personal safety probability.
    const penalty = weight * (warningCount / route.segments.length) +
      (1 - weight) * (route.minutes / 20)
    return { ...route, results, warningCount, atypicalCount, blocked, penalty }
  }).sort((a, b) => Number(a.blocked) - Number(b.blocked) || a.penalty - b.penalty || a.id.localeCompare(b.id))
}
