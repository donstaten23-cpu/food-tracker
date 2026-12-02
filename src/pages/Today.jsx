import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'
import { MEAL_TYPES, MEAL_LABELS, sumTotals, round, dateFromOffset, dayLabel, todayIso } from '../lib/nutrition'
import { streakInfo } from '../lib/streak'
import MealSection from '../components/MealSection'
import TargetBar from '../components/TargetBar'
import AddEntryModal from '../components/AddEntryModal'
import StreakBanner from '../components/StreakBanner'

// Every date this user has logged food on (for the streak). Pages through
// the results because the API returns at most 1000 rows per request.
async function fetchLoggedDates(userId, householdId) {
  const since = dateFromOffset(-400)
  const dates = new Set()
  for (let page = 0; page < 10; page++) {
    const { data, error } = await supabase
      .from('food_entries')
      .select('logged_date')
      .eq('household_id', householdId)
      .eq('user_id', userId)
      .gte('logged_date', since)
      .order('logged_date', { ascending: false })
      .range(page * 1000, page * 1000 + 999)
    if (error || !data) break
    for (const row of data) dates.add(row.logged_date)
    if (data.length < 1000) break
  }
  return [...dates]
}

export default function Today() {
  const { user, household } = useAuth()
  const [entries, setEntries] = useState([])
  const [target, setTarget] = useState(null)
  const [householdTotals, setHouseholdTotals] = useState([])
  const [loading, setLoading] = useState(true)
  const [addingMeal, setAddingMeal] = useState(null)
  const [dayOffset, setDayOffset] = useState(0)
  const [loggedDates, setLoggedDates] = useState([])
  const [freshIds, setFreshIds] = useState(() => new Set()) // entries just added, for the pop animation
  const [toast, setToast] = useState(null)
  const knownIds = useRef(null) // entry ids from the previous load of the same day
  const knownDate = useRef(null)
  const prevStreak = useRef(null)
  const timers = useRef([])

  const date = dateFromOffset(dayOffset)

  // `silent` reloads in place (after logging or editing) instead of flashing
  // the loading state, so the new entry can animate in.
  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true)
    const [entriesRes, targetRes, householdRes, dates] = await Promise.all([
      supabase
        .from('food_entries')
        .select('*')
        .eq('household_id', household.id)
        .eq('user_id', user.id)
        .eq('logged_date', date)
        .order('created_at', { ascending: true }),
      supabase.from('daily_targets').select('*').eq('user_id', user.id).maybeSingle(),
      supabase
        .from('food_entries')
        .select('user_id, calories')
        .eq('household_id', household.id)
        .eq('logged_date', date),
      fetchLoggedDates(user.id, household.id),
    ])

    const loaded = entriesRes.data || []
    setEntries(loaded)
    setTarget(targetRes.data)
    setLoggedDates(dates)

    // Anything not there on the previous load of this same day is new.
    const ids = new Set(loaded.map((e) => e.id))
    if (knownIds.current && knownDate.current === date) {
      const added = new Set([...ids].filter((id) => !knownIds.current.has(id)))
      if (added.size) {
        const streak = streakInfo(dates, todayIso()).current
        const extended = prevStreak.current !== null && streak > prevStreak.current
        setFreshIds(added)
        setToast(extended ? `🔥 Day ${streak} streak!` : '✓ Logged')
        timers.current.forEach(clearTimeout)
        timers.current = [
          setTimeout(() => setFreshIds(new Set()), 1800),
          setTimeout(() => setToast(null), 2200),
        ]
      }
    }
    knownIds.current = ids
    knownDate.current = date
    prevStreak.current = streakInfo(dates, todayIso()).current

    const byUser = {}
    for (const row of householdRes.data || []) {
      byUser[row.user_id] = (byUser[row.user_id] || 0) + Number(row.calories || 0)
    }
    setHouseholdTotals(Object.entries(byUser).map(([userId, calories]) => ({ userId, calories })))

    setLoading(false)
  }, [household.id, user.id, date])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => () => timers.current.forEach(clearTimeout), [])

  const refresh = useCallback(() => load(true), [load])

  if (loading) return <p className="muted">Loading…</p>

  const totals = sumTotals(entries)

  return (
    <div className="page">
      <div className="day-nav">
        <button className="icon-button" onClick={() => setDayOffset((o) => o - 1)} aria-label="Previous day">
          ‹
        </button>
        <h1>{dayLabel(dayOffset, date)}</h1>
        <button className="icon-button" onClick={() => setDayOffset((o) => o + 1)} aria-label="Next day">
          ›
        </button>
        {dayOffset !== 0 && (
          <button className="link-button day-nav-today" onClick={() => setDayOffset(0)}>
            Today
          </button>
        )}
      </div>

      {dayOffset === 0 && <StreakBanner dates={loggedDates} today={todayIso()} />}

      <TargetBar totals={totals} target={target} />

      {householdTotals.length > 1 && (
        <div className="household-strip">
          {householdTotals.map((h) => (
            <span key={h.userId} className={h.userId === user.id ? 'me' : ''}>
              {h.userId === user.id ? 'You' : 'Partner'}: {round(h.calories)} cal
            </span>
          ))}
        </div>
      )}

      {MEAL_TYPES.map((mealType) => (
        <MealSection
          key={mealType}
          label={MEAL_LABELS[mealType]}
          entries={entries.filter((e) => e.meal_type === mealType)}
          freshIds={freshIds}
          onAdd={() => setAddingMeal(mealType)}
          onChanged={refresh}
        />
      ))}

      {addingMeal && (
        <AddEntryModal
          mealType={addingMeal}
          date={date}
          onClose={() => setAddingMeal(null)}
          onLogged={() => {
            setAddingMeal(null)
            refresh()
          }}
        />
      )}

      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  )
}
