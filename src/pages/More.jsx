import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

const LINKS = [
  { to: '/goals', emoji: '🎯', label: 'Goals', hint: 'Weight, body fat %, A1C and more' },
  { to: '/calculator', emoji: '🧮', label: 'Macro calculator', hint: 'Work out your daily calories and macros' },
  { to: '/recipes', emoji: '🍲', label: 'Recipes', hint: 'Build meals from your foods' },
  { to: '/history', emoji: '📈', label: 'History', hint: 'Past days and averages' },
  { to: '/weight', emoji: '⚖️', label: 'Weight', hint: 'Log and chart your weight' },
  { to: '/settings', emoji: '⚙️', label: 'Settings', hint: 'Targets, import and sync' },
]

export default function More() {
  const { user, signOut } = useAuth()

  return (
    <div className="page">
      <h1>More</h1>
      <ul className="more-list">
        {LINKS.map((l) => (
          <li key={l.to}>
            <Link to={l.to} className="more-row">
              <span className="more-emoji" aria-hidden="true">
                {l.emoji}
              </span>
              <span className="more-text">
                <strong>{l.label}</strong>
                <span className="muted small">{l.hint}</span>
              </span>
              <span className="more-chevron" aria-hidden="true">
                ›
              </span>
            </Link>
          </li>
        ))}
      </ul>

      <div className="more-account">
        <span className="muted small">{user?.email}</span>
        <button className="secondary" onClick={signOut}>
          Sign out
        </button>
      </div>
    </div>
  )
}
