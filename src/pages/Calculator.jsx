import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'
import { ACTIVITY_LEVELS, GOALS, PROTEIN_LEVELS, SPLITS, calculateMacros, inchesToCm, lbToKg } from '../lib/macros'

const STORAGE_KEY = 'foodTracker.macroCalc'
const DEFAULTS = {
  units: 'us',
  sex: 'male',
  age: '',
  feet: '',
  inches: '',
  cm: '',
  weight: '',
  activityId: 'moderate',
  goalId: 'maintain',
  splitId: 'balanced',
  proteinId: 'recommended',
}

function loadForm() {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') }
  } catch {
    return DEFAULTS
  }
}

const toNum = (v) => (String(v).trim() === '' ? NaN : Number(v))

export default function Calculator() {
  const { user, household } = useAuth()
  const [form, setForm] = useState(loadForm)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const us = form.units === 'us'

  // Remember inputs on this device (nothing sensitive leaves the browser).
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(form))
    } catch {
      // Private mode etc. — inputs just won't be remembered.
    }
  }, [form])

  // First visit: fill the weight from the latest weigh-in.
  useEffect(() => {
    if (form.weight !== '') return
    supabase
      .from('body_weights')
      .select('weight_lb')
      .eq('user_id', user.id)
      .order('logged_date', { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data }) => {
        if (!data) return
        setForm((f) =>
          f.weight !== '' ? f : { ...f, weight: String(f.units === 'us' ? data.weight_lb : Math.round(data.weight_lb * 0.45359237 * 10) / 10) }
        )
      })
    // Only on first load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function switchUnits(e) {
    const next = e.target.value
    setForm((f) => {
      if (next === f.units) return f
      const w = toNum(f.weight)
      const ft = toNum(f.feet) || 0
      const inch = toNum(f.inches) || 0
      const cm = toNum(f.cm)
      if (next === 'metric') {
        const totalIn = ft * 12 + inch
        return {
          ...f,
          units: next,
          weight: Number.isNaN(w) ? '' : String(Math.round(lbToKg(w) * 10) / 10),
          cm: totalIn > 0 ? String(Math.round(inchesToCm(totalIn))) : '',
        }
      }
      const totalIn = Number.isNaN(cm) ? 0 : cm / 2.54
      return {
        ...f,
        units: next,
        weight: Number.isNaN(w) ? '' : String(Math.round((w / 0.45359237) * 10) / 10),
        feet: totalIn > 0 ? String(Math.floor(totalIn / 12)) : '',
        inches: totalIn > 0 ? String(Math.round(totalIn % 12)) : '',
      }
    })
  }

  const result = useMemo(() => {
    const age = toNum(form.age)
    const w = toNum(form.weight)
    const heightCm = us ? inchesToCm((toNum(form.feet) || 0) * 12 + (toNum(form.inches) || 0)) : toNum(form.cm)
    if (!(age >= 15 && age <= 100) || !(w > 0) || !(heightCm > 0)) return null
    return calculateMacros({
      sex: form.sex,
      age,
      weightKg: us ? lbToKg(w) : w,
      heightCm,
      activityId: form.activityId,
      goalId: form.goalId,
      splitId: form.splitId,
      proteinId: form.proteinId,
    })
  }, [form, us])

  // Share of calories each macro ends up with, for display.
  const pct = (grams, perGram) => (result ? Math.round(((grams * perGram) / result.calories) * 100) : 0)

  async function useAsTargets() {
    if (!result) return
    setSaving(true)
    setMessage('')
    const { error } = await supabase.from('daily_targets').upsert({
      user_id: user.id,
      household_id: household.id,
      calories: result.calories,
      protein_g: result.protein_g,
      carbs_g: result.carbs_g,
      fat_g: result.fat_g,
      updated_at: new Date().toISOString(),
    })
    setSaving(false)
    setMessage(error ? `Couldn't save: ${error.message}` : 'Saved — these are now your daily targets.')
  }

  return (
    <div className="page">
      <h1>Macro calculator</h1>
      <p className="muted">
        Estimates how much to eat each day from your body and activity, then sets it as your
        daily targets. It's a starting point — adjust after a few weeks based on how your weight
        responds.
      </p>

      <section className="settings-section">
        <div className="calc-form">
          <label>
            Units
            <select value={form.units} onChange={switchUnits}>
              <option value="us">US (ft, in, lb)</option>
              <option value="metric">Metric (cm, kg)</option>
            </select>
          </label>
          <label>
            Sex
            <select value={form.sex} onChange={set('sex')}>
              <option value="male">Male</option>
              <option value="female">Female</option>
            </select>
          </label>
          <label>
            Age
            <input type="number" inputMode="numeric" min="15" max="100" value={form.age} onChange={set('age')} />
          </label>
          {us ? (
            <div className="calc-row">
              <label>
                Height (ft)
                <input type="number" inputMode="numeric" min="0" value={form.feet} onChange={set('feet')} />
              </label>
              <label>
                (in)
                <input type="number" inputMode="numeric" min="0" max="11" value={form.inches} onChange={set('inches')} />
              </label>
            </div>
          ) : (
            <label>
              Height (cm)
              <input type="number" inputMode="numeric" min="0" value={form.cm} onChange={set('cm')} />
            </label>
          )}
          <label>
            Weight ({us ? 'lb' : 'kg'})
            <input type="number" inputMode="decimal" min="0" value={form.weight} onChange={set('weight')} />
          </label>
          <label>
            Activity level
            <select value={form.activityId} onChange={set('activityId')}>
              {ACTIVITY_LEVELS.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Your goal
            <select value={form.goalId} onChange={set('goalId')}>
              {GOALS.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Protein
            <select value={form.proteinId} onChange={set('proteinId')}>
              {PROTEIN_LEVELS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Carbs vs fat
            <select value={form.splitId} onChange={set('splitId')}>
              {SPLITS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>

      {result ? (
        <section className="settings-section calc-result">
          <h2>Your daily targets</h2>
          <p className="calc-calories">
            <strong>{result.calories.toLocaleString()}</strong> calories / day
          </p>
          <div className="calc-macros">
            <div className="stat-protein">
              <strong>{result.protein_g} g</strong>
              <span className="muted small">Protein ({pct(result.protein_g, 4)}%)</span>
            </div>
            <div className="stat-carbs">
              <strong>{result.carbs_g} g</strong>
              <span className="muted small">Net carbs ({pct(result.carbs_g, 4)}%)</span>
            </div>
            <div className="stat-fat">
              <strong>{result.fat_g} g</strong>
              <span className="muted small">Fat ({pct(result.fat_g, 9)}%)</span>
            </div>
          </div>
          <p className="muted small">
            Resting burn (BMR) about {result.bmr.toLocaleString()} cal; with your activity you
            maintain at about {result.maintenance.toLocaleString()} cal.
          </p>
          {result.floored && (
            <p className="error small">
              That goal would go below a safe minimum, so calories were held at {result.calories.toLocaleString()}.
              Pick a gentler goal or talk to a doctor or dietitian first.
            </p>
          )}
          <button onClick={useAsTargets} disabled={saving}>
            {saving ? 'Saving…' : 'Use as my daily targets'}
          </button>
          {message && <p className={message.startsWith('Saved') ? 'muted' : 'error'}>{message}</p>}
          <p className="muted small">
            You can fine-tune the numbers any time in <Link to="/settings">Settings</Link>. Carbs
            here are treated as net carbs (total minus fiber), matching the rest of the app.
          </p>
        </section>
      ) : (
        <p className="muted">Enter your age, height and weight to see your targets.</p>
      )}
    </div>
  )
}
