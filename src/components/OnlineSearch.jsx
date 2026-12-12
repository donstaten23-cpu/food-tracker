import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { getSearchConfig, searchOnline, resultToForm } from '../lib/onlineSearch'
import { round } from '../lib/nutrition'

// Search box for the New food tab. Picking a result fills the form; nothing
// is saved until you press the form's own button.
export default function OnlineSearch({ initialQuery = '', onPick }) {
  const configured = /^https:\/\//i.test(getSearchConfig().url)
  const [query, setQuery] = useState(initialQuery)
  const [results, setResults] = useState(null) // null = haven't searched
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const aborter = useRef(null)

  async function run(text) {
    const q = text.trim()
    if (q.length < 2) return
    aborter.current?.abort()
    const controller = new AbortController()
    aborter.current = controller
    setBusy(true)
    setError('')
    try {
      const found = await searchOnline(q, { signal: controller.signal })
      if (controller.signal.aborted) return
      setResults(found)
    } catch (err) {
      if (err.name === 'AbortError') return
      setResults(null)
      setError(err.message)
    } finally {
      if (aborter.current === controller) setBusy(false)
    }
  }

  // Arriving from Quick add's "No match" with a word already typed.
  useEffect(() => {
    if (initialQuery && configured) run(initialQuery)
    return () => aborter.current?.abort()
    // Only on first show.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (!configured) {
    return (
      <p className="muted small online-search-hint">
        Want to look foods up instead of typing the numbers? Set up{' '}
        <Link to="/settings">online food search</Link> in Settings.
      </p>
    )
  }

  return (
    <div className="online-search">
      {/* Not a <form>: this sits inside the New food form, and forms can't nest. */}
      <div className="online-search-row">
        <input
          type="search"
          placeholder="Search online (e.g. chicken street taco)…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              run(query)
            }
          }}
        />
        <button type="button" onClick={() => run(query)} disabled={busy || query.trim().length < 2}>
          {busy ? '…' : 'Search'}
        </button>
      </div>

      {error && <p className="error small">{error}</p>}
      {results && results.length === 0 && (
        <p className="muted small">Nothing found. Try fewer words, or enter the numbers below.</p>
      )}

      {results && results.length > 0 && (
        <ul className="online-results">
          {results.map((r, i) => (
            <li key={i}>
              <button type="button" className="online-result" onClick={() => onPick(resultToForm(r), r)}>
                <span className="online-result-name">
                  {r.name}
                  {r.brand ? <span className="muted small"> ({r.brand})</span> : null}
                </span>
                <span className="muted small">
                  {round(r.calories)} cal · {round(r.protein_g)}P · {round(r.carbs_g)}C · {round(r.fat_g)}F per{' '}
                  {r.quantity} {r.unit}
                </span>
                <span className="muted small">
                  {r.source}
                  {r.estimate ? ' · closest match, treat as an estimate' : ''}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
