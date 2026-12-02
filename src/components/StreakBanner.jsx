import { streakInfo, streakMessage } from '../lib/streak'

// Encouragement at the top of Today: current streak, a message that changes
// with progress, and the last 7 days as a quick check row.
export default function StreakBanner({ dates, today, onSelectDay }) {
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
        {week.map((d, i) => {
          const props = {
            className: `streak-day${d.logged ? ' logged' : ''}${d.isToday ? ' today' : ''}`,
            style: { animationDelay: `${i * 40}ms` },
          }
          const inner = (
            <>
              <span className="streak-dot">{d.logged ? '✓' : ''}</span>
              <span className="streak-label">{d.label}</span>
            </>
          )
          const nice = new Date(`${d.date}T00:00:00`).toLocaleDateString(undefined, {
            weekday: 'long',
            month: 'short',
            day: 'numeric',
          })
          return onSelectDay ? (
            <button key={d.date} type="button" {...props} onClick={() => onSelectDay(d.date)} aria-label={`${nice}: ${d.logged ? 'logged' : 'nothing logged'}. Open this day`}>
              {inner}
            </button>
          ) : (
            <span key={d.date} {...props} title={d.date}>
              {inner}
            </span>
          )
        })}
      </div>
      {onSelectDay && <p className="streak-hint">Tap a day to add or edit food.</p>}
    </div>
  )
}
