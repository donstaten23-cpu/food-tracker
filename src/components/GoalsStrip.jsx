import { Link } from 'react-router-dom'
import { effectiveCurrent, fmt, goalProgress, progressText } from '../lib/goals'

// "Working toward" card at the top of Home: each goal with a progress bar.
export default function GoalsStrip({ goals, latestWeight }) {
  if (!goals.length) {
    return (
      <Link to="/goals" className="home-card goals-empty">
        <span className="goals-empty-icon" aria-hidden="true">
          🎯
        </span>
        <span>
          <strong>What are you working toward?</strong>
          <span className="muted small goals-empty-hint">Set a goal for weight, body fat %, A1C and more.</span>
        </span>
        <span className="more-chevron" aria-hidden="true">
          ›
        </span>
      </Link>
    )
  }

  return (
    <Link to="/goals" className="home-card goals-card" aria-label="Your goals">
      <h2 className="home-card-title">🎯 Working toward</h2>
      <ul className="goals-list">
        {goals.map((goal) => {
          const current = effectiveCurrent(goal, latestWeight)
          const p = goalProgress({ start: goal.start_value, current, target: goal.target_value })
          const unit = goal.unit === '%' ? '%' : goal.unit ? ` ${goal.unit}` : ''
          return (
            <li key={goal.id} className={p.reached ? 'reached' : undefined}>
              <div className="goal-line">
                <strong>{goal.label}</strong>
                <span className="goal-values">
                  {current === null ? 'set current' : `${fmt(current)}${unit}`} → <b>{fmt(goal.target_value)}{unit}</b>
                </span>
              </div>
              <div className="goal-track">
                <div className="goal-fill" style={{ width: `${Math.round((p.pct || 0) * 100)}%` }} />
              </div>
              <span className="muted small">{progressText(goal, current)}</span>
            </li>
          )
        })}
      </ul>
    </Link>
  )
}
