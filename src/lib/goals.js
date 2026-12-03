// Goal helpers: presets, progress maths and display formatting.

export const GOAL_PRESETS = {
  weight: { label: 'Weight', unit: 'lb' },
  body_fat: { label: 'Body fat', unit: '%' },
  a1c: { label: 'A1C', unit: '%' },
}

const toNum = (v) => (v === null || v === undefined || v === '' || Number.isNaN(Number(v)) ? null : Number(v))

// 182.40 -> "182.4", 6 -> "6"
export function fmt(n) {
  const v = toNum(n)
  return v === null ? '–' : String(Math.round(v * 10) / 10)
}

// Weight follows your latest weigh-in; everything else is the value you typed.
export function effectiveCurrent(goal, latestWeight) {
  if (goal.metric === 'weight' && toNum(latestWeight) !== null) return Number(latestWeight)
  return toNum(goal.current_value)
}

// How far along a goal is, whichever way it needs to move (down for weight or
// A1C, up for things like muscle mass).
export function goalProgress({ start, current, target }) {
  const c = toNum(current)
  const t = toNum(target)
  const s = toNum(start) ?? c
  if (c === null || t === null) return { known: false }

  const direction = t < s ? 'down' : t > s ? 'up' : 'hold'
  const reached = direction === 'down' ? c <= t : direction === 'up' ? c >= t : Math.abs(c - t) < 1e-9
  const remaining = reached ? 0 : Math.abs(c - t)
  let pct
  if (reached) pct = 1
  else if (s === t) pct = 0
  else pct = Math.min(1, Math.max(0, (s - c) / (s - t)))
  return { known: true, direction, reached, remaining, pct }
}

export function progressText(goal, current) {
  const p = goalProgress({ start: goal.start_value, current, target: goal.target_value })
  if (!p.known) return 'Add your current value'
  if (p.reached) return 'Goal reached! 🎉'
  const unit = goal.unit ? (goal.unit === '%' ? '%' : ` ${goal.unit}`) : ''
  return `${fmt(p.remaining)}${unit} to go`
}
