import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'
import { GOAL_PRESETS, effectiveCurrent, fmt, goalProgress, progressText } from '../lib/goals'

const EMPTY = { preset: 'weight', label: '', unit: '', start: '', current: '', target: '' }

const num = (v) => (String(v).trim() === '' || Number.isNaN(Number(v)) ? null : Number(v))

// Shared by "add" and "edit".
function GoalForm({ initial, latestWeight, onSave, onCancel, saving }) {
  const [form, setForm] = useState(initial)
  const [error, setError] = useState('')
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  const custom = form.preset === 'custom'
  const isWeight = form.preset === 'weight'

  function submit(e) {
    e.preventDefault()
    const target = num(form.target)
    if (target === null) return setError('Enter your target.')
    if (custom && !form.label.trim()) return setError('Give your goal a name.')
    const current = isWeight ? num(form.current) ?? latestWeight : num(form.current)
    setError('')
    onSave({
      metric: custom ? `custom:${form.label.trim().toLowerCase()}` : form.preset,
      label: custom ? form.label.trim() : GOAL_PRESETS[form.preset].label,
      unit: custom ? form.unit.trim() : GOAL_PRESETS[form.preset].unit,
      start_value: num(form.start) ?? current,
      current_value: current,
      target_value: target,
    })
  }

  return (
    <form className="goal-form" onSubmit={submit}>
      {initial.editing ? (
        <strong>{initial.heading}</strong>
      ) : (
        <label>
          What are you tracking?
          <select className="goal-select" value={form.preset} onChange={set('preset')}>
            <option value="weight">Weight (lb)</option>
            <option value="body_fat">Body fat (%)</option>
            <option value="a1c">A1C (%)</option>
            <option value="custom">Something else…</option>
          </select>
        </label>
      )}

      {custom && !initial.editing && (
        <div className="goal-form-row">
          <label>
            Name
            <input value={form.label} onChange={set('label')} placeholder="e.g. Waist" />
          </label>
          <label>
            Unit
            <input value={form.unit} onChange={set('unit')} placeholder="in" />
          </label>
        </div>
      )}

      <div className="goal-form-row">
        <label>
          Target
          <input type="number" step="any" inputMode="decimal" value={form.target} onChange={set('target')} required />
        </label>
        <label>
          {isWeight ? 'Now (auto)' : 'Now'}
          <input
            type="number"
            step="any"
            inputMode="decimal"
            value={isWeight && form.current === '' && latestWeight != null ? fmt(latestWeight) : form.current}
            onChange={set('current')}
            disabled={isWeight && latestWeight != null}
          />
        </label>
        <label>
          Started at
          <input type="number" step="any" inputMode="decimal" value={form.start} onChange={set('start')} placeholder="optional" />
        </label>
      </div>

      {error && <p className="error">{error}</p>}
      <div className="goal-form-actions">
        <button type="submit" disabled={saving}>
          {saving ? 'Saving…' : 'Save goal'}
        </button>
        <button type="button" className="secondary" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  )
}

export default function Goals() {
  const { user } = useAuth()
  const [goals, setGoals] = useState([])
  const [latestWeight, setLatestWeight] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [editing, setEditing] = useState(null) // goal id, 'new', or null
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')

  const load = useCallback(async () => {
    const [goalsRes, weightRes] = await Promise.all([
      supabase.from('goals').select('*').eq('user_id', user.id).order('created_at', { ascending: true }),
      supabase.from('body_weights').select('weight_lb').eq('user_id', user.id).order('logged_date', { ascending: false }).limit(1),
    ])
    setLoadError(goalsRes.error ? goalsRes.error.message : '')
    setGoals(goalsRes.data || [])
    setLatestWeight(weightRes.data?.[0]?.weight_lb ?? null)
    setLoading(false)
  }, [user.id])

  useEffect(() => {
    load()
  }, [load])

  async function save(values) {
    setSaving(true)
    setMessage('')
    const { error } = await supabase
      .from('goals')
      .upsert({ ...values, user_id: user.id, updated_at: new Date().toISOString() }, { onConflict: 'user_id,metric' })
    setSaving(false)
    if (error) return setMessage(`Couldn't save: ${error.message}`)
    setEditing(null)
    load()
  }

  async function remove(goal) {
    if (!window.confirm(`Remove your ${goal.label} goal?`)) return
    const { error } = await supabase.from('goals').delete().eq('id', goal.id)
    if (error) return setMessage(error.message)
    load()
  }

  if (loading) return <p className="muted">Loading…</p>

  const needsSetup = Boolean(loadError)

  return (
    <div className="page">
      <h1>Goals</h1>
      <p className="muted">What your daily targets are working toward. Shown at the top of Home.</p>

      {needsSetup && (
        <div className="home-card">
          <strong>One-time setup needed</strong>
          <p className="muted small">
            Run <code>supabase/migrations/0008_goals.sql</code> once in the Supabase Dashboard → SQL Editor, then
            come back and reload.
          </p>
          <p className="muted small">({loadError})</p>
        </div>
      )}

      {!needsSetup && goals.length === 0 && editing !== 'new' && (
        <p className="muted">No goals yet. Add one, like a goal weight, body fat %, or A1C.</p>
      )}

      {!needsSetup &&
        goals.map((goal) => {
          const current = effectiveCurrent(goal, latestWeight)
          const p = goalProgress({ start: goal.start_value, current, target: goal.target_value })
          const unit = goal.unit === '%' ? '%' : goal.unit ? ` ${goal.unit}` : ''
          if (editing === goal.id) {
            return (
              <div key={goal.id} className="home-card">
                <GoalForm
                  initial={{
                    editing: true,
                    heading: `Update ${goal.label}`,
                    preset: goal.metric.startsWith('custom:') ? 'custom' : goal.metric,
                    label: goal.label,
                    unit: goal.unit,
                    start: goal.start_value ?? '',
                    current: goal.metric === 'weight' ? '' : goal.current_value ?? '',
                    target: goal.target_value,
                  }}
                  latestWeight={latestWeight}
                  saving={saving}
                  onSave={save}
                  onCancel={() => setEditing(null)}
                />
              </div>
            )
          }
          return (
            <div key={goal.id} className={`home-card goal-detail${p.reached ? ' reached' : ''}`}>
              <div className="goal-line">
                <strong>{goal.label}</strong>
                <span className="goal-values">
                  {current === null ? 'set current' : `${fmt(current)}${unit}`} → <b>{fmt(goal.target_value)}{unit}</b>
                </span>
              </div>
              <div className="goal-track">
                <div className="goal-fill" style={{ width: `${Math.round((p.pct || 0) * 100)}%` }} />
              </div>
              <div className="goal-detail-foot">
                <span className="muted small">
                  {progressText(goal, current)}
                  {goal.start_value != null ? ` · started at ${fmt(goal.start_value)}${unit}` : ''}
                </span>
                <span className="goal-detail-actions">
                  <button type="button" className="secondary small" onClick={() => setEditing(goal.id)}>
                    Update
                  </button>
                  <button type="button" className="link-button" onClick={() => remove(goal)}>
                    Remove
                  </button>
                </span>
              </div>
            </div>
          )
        })}

      {!needsSetup &&
        (editing === 'new' ? (
          <div className="home-card">
            <GoalForm initial={EMPTY} latestWeight={latestWeight} saving={saving} onSave={save} onCancel={() => setEditing(null)} />
          </div>
        ) : (
          <button type="button" onClick={() => setEditing('new')}>
            + Add a goal
          </button>
        ))}

      {message && <p className="error">{message}</p>}
    </div>
  )
}
