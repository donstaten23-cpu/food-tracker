import { useState } from 'react'
import { getSearchConfig, saveSearchConfig, searchOnline } from '../lib/onlineSearch'

export default function OnlineSearchSettings() {
  const [form, setForm] = useState(getSearchConfig)
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)

  async function handleSave(e) {
    e.preventDefault()
    const url = form.url.trim()
    if (url && !/^https:\/\//i.test(url)) {
      setStatus('error:Paste the Web app URL (it starts with https://).')
      return
    }
    saveSearchConfig(form)
    if (!url) {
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
        Lets the New food tab look up nutrition for you. It asks your own Google Apps Script
        (the one holding your USDA key), so the key never touches the app. Deploy that script as a
        web app and paste its URL here. This is saved on this device only.
      </p>
      <form className="settings-form" onSubmit={handleSave}>
        <label>
          Web app URL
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
