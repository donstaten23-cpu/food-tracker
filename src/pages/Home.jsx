import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'
import { useLog } from '../context/LogContext'
import { MEAL_TYPES, MEAL_LABELS, sumTotals, netCarbs, round, todayIso, suggestedMeal } from '../lib/nutrition'
import { fetchLoggedDates } from '../lib/loggedDates'
import StreakBanner from '../components/StreakBanner'
import GoalsStrip from '../components/GoalsStrip'
import { StatBar } from '../components/TargetBar'

const RING_RADIUS = 54
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS

function greeting(hour = new Date().getHours()) {
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

// Big calorie ring: fills as you eat toward the daily target.
function CalorieRing({ eaten, target }) {
  const pct = target > 0 ? Math.min(1, eaten / target) : 0
  const remaining = target - eaten
  const over = target > 0 && remaining < 0
  return (
    <div className="ring-wrap">
      <svg className="ring" viewBox="0 0 140 140" role="img" aria-label={`${round(eaten)} of ${round(target)} calories`}>
        <circle className="ring-track" cx="70" cy="70" r={RING_RADIUS} />
        <circle
          className={`ring-fill${over ? ' over' : ''}`}
          cx="70"
          cy="70"
          r={RING_RADIUS}
          style={{
            '--circ': RING_CIRCUMFERENCE,
            strokeDasharray: RING_CIRCUMFERENCE,
            strokeDashoffset: RING_CIRCUMFERENCE * (1 - pct),
          }}
        />
      </svg>
      <div className="ring-center">
        <strong>{round(Math.abs(remaining))}</strong>
        <span>{over ? 'kcal over' : 'kcal left'}</span>
      </div>
    </div>
  )
}

export default function Home() {
  const { user, household } = useAuth()
  const { version, openAdd } = useLog()
  const navigate = useNavigate()
  const [data, setData] = useState(null)

  const load = useCallback(async () => {
    const today = todayIso()
    const [entriesRes, targetRes, dates, weightRes, goalsRes] = await Promise.all([
      supabase
        .from('food_entries')
        .select('meal_type, calories, protein_g, carbs_g, fat_g, fiber_g')
        .eq('household_id', household.id)
        .eq('user_id', user.id)
        .eq('logged_date', today),
      supabase.from('daily_targets').select('*').eq('user_id', user.id).maybeSingle(),
      fetchLoggedDates(user.id, household.id),
      supabase
        .from('body_weights')
        .select('weight_lb, logged_date')
        .eq('user_id', user.id)
        .order('logged_date', { ascending: false })
        .limit(1),
      // Fails harmlessly (empty) until the goals migration has been run.
      supabase.from('goals').select('*').eq('user_id', user.id).order('created_at', { ascending: true }),
    ])
    setData({
      today,
      entries: entriesRes.data || [],
      target: targetRes.data,
      dates,
      weight: weightRes.data?.[0] || null,
      goals: goalsRes.data || [],
    })
  }, [household.id, user.id])

  useEffect(() => {
    load()
  }, [load, version])

  if (!data) return <p className="muted">Loading…</p>

  const { today, entries, target, dates, weight, goals } = data
  const totals = sumTotals(entries)
  const meal = suggestedMeal()
  const dateText = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })

  return (
    <div className="page home">
      <div className="home-greeting">
        <h1>{greeting()}</h1>
        <span className="muted">{dateText}</span>
      </div>

      <GoalsStrip goals={goals} latestWeight={weight?.weight_lb ?? null} />

      <StreakBanner
        dates={dates}
        today={today}
        onSelectDay={(day) => navigate(day === today ? '/diary' : `/diary?date=${day}`)}
      />

      <section className="home-card">
        <h2 className="home-card-title">Today</h2>
        {target ? (
          <>
            <div className="home-energy">
              <CalorieRing eaten={totals.calories} target={target.calories} />
              <div className="home-energy-text">
                <div>
                  <strong>{round(totals.calories)}</strong>
                  <span className="muted"> eaten</span>
                </div>
                <div>
                  <strong>{round(target.calories)}</strong>
                  <span className="muted"> goal</span>
                </div>
              </div>
            </div>
            <div className="home-macros">
              <StatBar className="stat-protein" label="Protein" value={totals.protein_g} target={target.protein_g} unit="g" />
              <StatBar className="stat-carbs" label="Net Carbs" value={netCarbs(totals)} target={target.carbs_g} unit="g" />
              <StatBar className="stat-fat" label="Fat" value={totals.fat_g} target={target.fat_g} unit="g" />
            </div>
          </>
        ) : (
          <p className="muted">
            Set your daily targets in <Link to="/settings">Settings</Link> to see your progress here.
          </p>
        )}
        <button className="home-cta" onClick={() => openAdd(meal)}>
          + Log {MEAL_LABELS[meal].toLowerCase()}
        </button>
      </section>

      <section className="home-card">
        <h2 className="home-card-title">Meals</h2>
        <ul className="home-meals">
          {MEAL_TYPES.map((m) => {
            const mealEntries = entries.filter((e) => e.meal_type === m)
            const cals = sumTotals(mealEntries).calories
            return (
              <li key={m}>
                <button type="button" className="home-meal-row" onClick={() => navigate('/diary')}>
                  <span>{MEAL_LABELS[m]}</span>
                  <span className="muted">
                    {mealEntries.length ? `${round(cals)} cal · ${mealEntries.length} item${mealEntries.length === 1 ? '' : 's'}` : 'Nothing yet'}
                  </span>
                </button>
                <button type="button" className="icon-button" onClick={() => openAdd(m)} aria-label={`Add to ${MEAL_LABELS[m].toLowerCase()}`}>
                  +
                </button>
              </li>
            )
          })}
        </ul>
      </section>

      <Link to="/weight" className="home-card home-weight">
        <div>
          <h2 className="home-card-title">Weight</h2>
          <span className="muted">
            {weight ? `Last logged ${new Date(`${weight.logged_date}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}` : 'Track it here'}
          </span>
        </div>
        <strong className="home-weight-value">{weight ? `${round(weight.weight_lb * 10) / 10} lb` : 'Log →'}</strong>
      </Link>
    </div>
  )
}
