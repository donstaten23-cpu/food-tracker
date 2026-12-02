// Logging-streak helpers. Everything works on ISO date strings (YYYY-MM-DD),
// the same format as food_entries.logged_date, so there's no timezone maths.

export function shiftIso(iso, days) {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

// `dates`: any iterable of ISO dates the user logged food on.
// A streak is consecutive days ending today. If today has nothing yet, it
// still counts through yesterday (the day isn't over), flagged by loggedToday.
export function streakInfo(dates, today) {
  const set = new Set(dates)
  const loggedToday = set.has(today)

  let current = 0
  for (let day = loggedToday ? today : shiftIso(today, -1); set.has(day); day = shiftIso(day, -1)) {
    current++
  }

  let best = 0
  let run = 0
  let prev = null
  for (const day of [...set].sort()) {
    run = prev && shiftIso(prev, 1) === day ? run + 1 : 1
    best = Math.max(best, run)
    prev = day
  }

  const week = []
  for (let i = 6; i >= 0; i--) {
    const date = shiftIso(today, -i)
    const weekday = new Date(`${date}T00:00:00Z`).getUTCDay()
    week.push({ date, label: 'SMTWTFS'[weekday], logged: set.has(date), isToday: i === 0 })
  }

  return { current, best, loggedToday, week }
}

const MILESTONES = {
  1: 'Streak started! Come back tomorrow to build on it.',
  3: "3 days in a row. You're building a habit.",
  7: 'A full week! That is real consistency.',
  14: 'Two weeks strong. Keep it rolling.',
  21: "21 days. This is becoming second nature.",
  30: '30 days in a row. Incredible!',
  50: '50 days. You are on a serious run.',
  100: '100 days. Legendary.',
}

const CHEERS = [
  'Nice work. Keep it going.',
  'Showing up is the whole game.',
  'Every entry counts.',
  'Small habit, big results.',
  "You're doing great today.",
]

export function streakMessage({ current, best, loggedToday }) {
  if (!loggedToday) {
    if (current > 0) return `Keep your ${current}-day streak alive. Log something today!`
    return best > 0
      ? 'Fresh start. Log a food today to begin a new streak.'
      : 'Log your first food to start a streak.'
  }
  if (MILESTONES[current]) return MILESTONES[current]
  if (current === best && current > 3) return `New personal best: ${current} days! Keep it going.`
  return CHEERS[current % CHEERS.length]
}
