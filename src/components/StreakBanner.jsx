import { streakInfo, streakMessage } from '../lib/streak'

// Encouragement at the top of Today: current streak, a message that changes
// with progress, and the last 7 days as a quick check row.
export default function StreakBanner({ dates, today }) {
  const info = streakInfo(dates, today)
  const { current, best, loggedToday, week } = info
  const active = current > 0

  return (
    <div className={`streak-banner${loggedToday ? ' done' : ''}`}>
      <div className="streak-main">
        {/* key restarts the pop animation whenever the count changes */}
        <span key={`${current}-${loggedToday}`} className={`streak-flame${active ? ' lit' : ''}`} aria-hidden="true">
          {active ? '🔥' : '🌱'}
        </span>
        <div className="streak-text">
          <strong>
            {active ? `${current}-day streak` : 'No streak yet'}
            {best > current && best > 1 ? <span className="streak-best"> · best {best}</span> : null}
          </strong>
          <span className="streak-message">{streakMessage(info)}</span>
        </div>
      </div>
      <div className="streak-week" aria-label="Last 7 days">
        {week.map((d, i) => (
          <span
            key={d.date}
            className={`streak-day${d.logged ? ' logged' : ''}${d.isToday ? ' today' : ''}`}
            style={{ animationDelay: `${i * 40}ms` }}
            title={d.date}
          >
            <span className="streak-dot">{d.logged ? '✓' : ''}</span>
            <span className="streak-label">{d.label}</span>
          </span>
        ))}
      </div>
    </div>
  )
}
