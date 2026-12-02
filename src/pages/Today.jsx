import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'
import { MEAL_TYPES, MEAL_LABELS, sumTotals, round, dateFromOffset, dayLabel, todayIso, offsetFromIso } from '../lib/nutrition'
import { streakInfo } from '../lib/streak'
import MealSection from '../components/MealSection'
import TargetBar from '../components/TargetBar'
import AddEntryModal from '../components/AddEntryModal'
import { fetchLoggedDates } from '../lib/loggedDates'
import { useLog } from '../context/LogContext'

export default function Today() {
  const { user, household } = useAuth()
  const [entries, setEntries] = useState([])
  const [target, setTarget] = useState(null)
  const [householdTotals, setHouseholdTotals] = useState([])
  const [loading, setLoading] = useState(true)
  const [addingMeal, setAddingMeal] = useState(null)
  // The day being viewed lives in the URL (?date=YYYY-MM-DD) so Home can link
  // straight to a past day and the bottom bar's + knows which day to log to.
  const [params, setParams] = useSearchParams()
  const dayOffset = offsetFromIso(params.get('date'))
  const setDayOffset = (change) => {
    const next = typeof change === 'function' ? change(dayOffset) : change
    setParams(next === 0 ? {} : { date: dateFromOffset(next) }, { replace: true })
  }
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
  }, [household.id, user.id, date, setFreshIds, setToast])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => () => timers.current.forEach(clearTimeout), [])

  const refresh = useCallback(() => load(true), [load])

  // Food logged from the bottom bar's + while on this page: reload in place.
  const { version } = useLog()
  const seenVersion = useRef(version)
  useEffect(() => {
    if (seenVersion.current === version) return
    seenVersion.current = version
    refresh()
  }, [version, refresh])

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
