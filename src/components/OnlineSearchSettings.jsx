import { useState } from 'react'
import { getSearchConfig, saveSearchConfig, searchOnline } from '../lib/onlineSearch'

export default function OnlineSearchSettings() {
  const [form, setForm] = useState(getSearchConfig)
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)

  async function handleSave(e) {
    e.preventDefault()
    const url = form.url.trim()
    const direct = form.usdaKey.trim()
    if (url && !/^https:\/\//i.test(url)) {
      setStatus('error:Paste the Web app URL (it starts with https://).')
      return
    }
    saveSearchConfig(form)
    if (!url && !direct) {
      setStatus('Online search turned off.')
      return
    }
    setBusy(true)
    setStatus('Testing…')
    try {
      const results = await searchOnline('banana')
      setStatus(`Saved. Test search worked (${results.length} result${results.length === 1 ? '' : 's'}).`)
    } catch (err) {
      setStatus(`error:Saved, but the test search failed: ${err.message}`)
    } finally {
      setBusy(false)
    }
  }

  const failed = status.startsWith('error:')
  return (
    <section className="settings-section">
      <h2>Online food search</h2>
      <p className="muted small">
        Lets the New food tab look up nutrition for you. Pick one way, both are saved on this
        device only (never in the app's code or GitHub):
      </p>
      <ul className="muted small">
        <li>
          <strong>USDA key</strong> — the app asks USDA directly. Easiest. Get a free key at
          fdc.nal.usda.gov/api-key-signup.
        </li>
        <li>
          <strong>Apps Script URL</strong> — the app asks your own Google script, which holds the key,
          so the key never leaves Google. Used when no USDA key is saved here.
        </li>
      </ul>
      <form className="settings-form" onSubmit={handleSave}>
        <label>
          USDA API key (direct)
          <input
            type="password"
            autoComplete="off"
            placeholder="Paste your key"
            value={form.usdaKey}
            onChange={(e) => setForm({ ...form, usdaKey: e.target.value })}
          />
        </label>
        <label>
          Or: Apps Script web app URL
          <input
            type="url"
            placeholder="https://script.google.com/macros/s/…/exec"
            value={form.url}
            onChange={(e) => setForm({ ...form, url: e.target.value })}
          />
        </label>
        <label>
          Access token (only if you set SEARCH_TOKEN in the script)
          <input
            type="text"
            autoComplete="off"
            value={form.token}
            onChange={(e) => setForm({ ...form, token: e.target.value })}
          />
        </label>
        <button type="submit" disabled={busy}>
          {busy ? 'Testing…' : 'Save and test'}
        </button>
        {status && <span className={failed ? 'error small' : 'muted small'}>{failed ? status.slice(6) : status}</span>}
      </form>
    </section>
  )
}
