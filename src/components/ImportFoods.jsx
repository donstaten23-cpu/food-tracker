import { useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'
import { parseCsv, foodsFromRows, foodsToCsv, changedFields } from '../lib/csv'
import { round } from '../lib/nutrition'

const CHUNK_SIZE = 200
const SHEET_URL_KEY = 'foodTracker.sheetCsvUrl'

function loadSheetUrl() {
  try {
    return localStorage.getItem(SHEET_URL_KEY) || ''
  } catch {
    return ''
  }
}

function saveSheetUrl(url) {
  try {
    localStorage.setItem(SHEET_URL_KEY, url)
  } catch {
    // Private mode etc. — the link just won't be remembered.
  }
}

// Same food = same name + brand, ignoring case.
const foodKey = (f) => `${f.name.trim().toLowerCase()}|${(f.brand || '').trim().toLowerCase()}`

export default function ImportFoods() {
  const { user, household } = useAuth()
  const [preview, setPreview] = useState(null) // { fresh, duplicates, errors }
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [inputKey, setInputKey] = useState(0) // bumping this resets the file input
  const [sheetUrl, setSheetUrl] = useState(loadSheetUrl)
  const [updateExisting, setUpdateExisting] = useState(false)

  // Shared by the file picker and "Sync from sheet": parse CSV text and
  // work out what's new versus already in the household's catalog.
  async function buildPreview(text) {
    setMessage('')
    setPreview(null)
    setBusy(true)

    try {
      const { foods, errors, columns = [] } = foodsFromRows(parseCsv(text))
      const hasFiber = columns.includes('fiber_g')

      // Skip anything already in the household's catalog, and repeats within
      // the file itself, so re-importing an edited file doesn't double up.
      const { data: existing, error } = await supabase
        .from('foods')
        .select('id, name, brand, serving_qty, serving_unit, calories, protein_g, carbs_g, fiber_g, fat_g')
        .eq('household_id', household.id)
      if (error) throw error

      const byKey = new Map((existing || []).map((f) => [foodKey(f), f]))
      const seen = new Set(byKey.keys())
      const fresh = []
      const duplicates = []
      const updates = [] // existing foods whose values differ from the CSV
      for (const food of foods) {
        const key = foodKey(food)
        if (seen.has(key)) {
          duplicates.push(food)
          const current = byKey.get(key)
          // Only the first CSV row per food can update it.
          if (current && !current.matched) {
            current.matched = true
            const changes = changedFields(current, food, hasFiber)
            if (Object.keys(changes).length) updates.push({ id: current.id, current, food, changes })
          }
        } else {
          seen.add(key)
          fresh.push(food)
        }
      }
      setPreview({ fresh, duplicates, updates, errors })
    } catch (err) {
      setMessage(`Couldn't read that CSV: ${err.message}`)
    } finally {
      setBusy(false)
    }
  }

  async function handleFile(e) {
    const file = e.target.files?.[0]
    if (!file) return
    await buildPreview(await file.text())
  }

  async function handleSync() {
    const url = sheetUrl.trim()
    if (!/^https:\/\//i.test(url)) {
      setMessage('Paste the https:// link from Publish to web (CSV) first.')
      return
    }
    saveSheetUrl(url)
    setMessage('')
    setPreview(null)
    setBusy(true)

    let text
    try {
      const res = await fetch(url)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      text = await res.text()
    } catch (err) {
      setBusy(false)
      setMessage(
        `Couldn't fetch the sheet (${err.message}). Check that the Foods tab is published as CSV and the link is correct.`
      )
      return
    }
    await buildPreview(text)
  }

  async function handleExport() {
    setBusy(true)
    setMessage('')
    try {
      const { data, error } = await supabase
        .from('foods')
        .select('name, brand, serving_qty, serving_unit, calories, protein_g, carbs_g, fiber_g, fat_g')
        .eq('household_id', household.id)
        .order('name')
      if (error) throw error
      const blob = new Blob([foodsToCsv(data || [])], { type: 'text/csv' })
      const link = document.createElement('a')
      link.href = URL.createObjectURL(blob)
      link.download = 'my-foods.csv'
      link.click()
      URL.revokeObjectURL(link.href)
    } catch (err) {
      setMessage(`Export failed: ${err.message}`)
    } finally {
      setBusy(false)
    }
  }

  async function handleImport() {
    const toUpdate = updateExisting ? preview?.updates || [] : []
    if (!preview?.fresh.length && !toUpdate.length) return
    setBusy(true)
    setMessage('')

    // Imported presets are stamped as "used long ago" so they don't crowd
    // out what you've actually eaten recently at the top of Quick add.
    const rows = preview.fresh.map((f) => ({
      ...f,
      household_id: household.id,
      created_by: user.id,
      source: 'exact',
      last_used_at: '2000-01-01T00:00:00Z',
    }))

    try {
      for (let i = 0; i < rows.length; i += CHUNK_SIZE) {
        const { error } = await supabase.from('foods').insert(rows.slice(i, i + CHUNK_SIZE))
        if (error) throw error
      }
      // Updates change the catalog only; foods you've already logged keep the
      // numbers they were logged with.
      for (let i = 0; i < toUpdate.length; i += 20) {
        const results = await Promise.all(
          toUpdate
            .slice(i, i + 20)
            .map((u) => supabase.from('foods').update(u.changes).eq('id', u.id))
        )
        const failed = results.find((r) => r.error)
        if (failed) throw failed.error
      }
      const parts = []
      if (rows.length) parts.push(`${rows.length} new food${rows.length === 1 ? '' : 's'}`)
      if (toUpdate.length) parts.push(`updated ${toUpdate.length}`)
      setMessage(`Imported ${parts.join(', ')}. They're in Quick add now.`)
      setPreview(null)
      setInputKey((k) => k + 1)
    } catch (err) {
      setMessage(`Import failed: ${err.message}`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="settings-section">
      <h2>Import foods from CSV</h2>
      <p className="muted">
        Add lots of presets at once. Each row becomes a food in Quick add — a single meal you
        eat regularly can be one row with its totals.
      </p>
      <p className="muted small">
        Columns: <strong>name</strong> and <strong>calories</strong> are required; optional:
        brand, quantity, unit, protein_g, carbs_g, fiber_g, fat_g.{' '}
        <a href={`${import.meta.env.BASE_URL}food-import-template.csv`} download>
          Download a template
        </a>{' '}
        (the numbers in it are just examples).
      </p>

      <input key={inputKey} type="file" accept=".csv,text/csv" onChange={handleFile} disabled={busy} />

      <p className="muted small">
        Want to tidy foods you already have, like turning 100 g entries into slices or pieces?{' '}
        <button type="button" className="link-button" onClick={handleExport} disabled={busy}>
          Download my foods as CSV
        </button>
        , fix it in the sheet, then sync with “Update foods I already have” ticked.
      </p>

      <h3>Sync from Google Sheet</h3>
      <p className="muted small">
        Paste the link from File → Share → Publish to web (choose the Foods tab and CSV). Foods
        already in your list are skipped, so you can sync as often as you like.
      </p>
      <input
        type="url"
        placeholder="https://docs.google.com/spreadsheets/d/e/…/pub?output=csv"
        value={sheetUrl}
        onChange={(e) => setSheetUrl(e.target.value)}
        disabled={busy}
      />
      <button onClick={handleSync} disabled={busy || !sheetUrl.trim()}>
        {busy ? 'Working…' : 'Sync from sheet'}
      </button>

      {preview && (
        <div className="import-preview">
          <p>
            <strong>{preview.fresh.length}</strong> ready to import
            {preview.duplicates.length > 0 && (
              <>
                {' · '}
                <span className="muted">{preview.duplicates.length} already in your list (skipped)</span>
              </>
            )}
            {preview.errors.length > 0 && (
              <>
                {' · '}
                <span className="error">{preview.errors.length} with problems (skipped)</span>
              </>
            )}
          </p>

          {preview.updates.length > 0 && (
            <>
              <label>
                <input
                  type="checkbox"
                  checked={updateExisting}
                  onChange={(e) => setUpdateExisting(e.target.checked)}
                />{' '}
                Update foods I already have ({preview.updates.length} differ from the sheet)
              </label>
              <ul className="import-list">
                {preview.updates.slice(0, 8).map((u) => (
                  <li key={u.id}>
                    <span>{u.food.name}</span>
                    <span className="muted small">
                      {round(u.current.calories)} cal per {u.current.serving_qty} {u.current.serving_unit} →{' '}
                      {round(u.food.calories)} per {u.food.serving_qty} {u.food.serving_unit}
                    </span>
                  </li>
                ))}
                {preview.updates.length > 8 && (
                  <li className="muted small">…and {preview.updates.length - 8} more</li>
                )}
              </ul>
            </>
          )}

          {preview.fresh.length > 0 && (
            <ul className="import-list">
              {preview.fresh.slice(0, 8).map((f, i) => (
                <li key={i}>
                  <span>
                    {f.name}
                    {f.brand ? <span className="muted small"> ({f.brand})</span> : null}
                  </span>
                  <span className="muted small">
                    {round(f.calories)} cal per {f.serving_qty} {f.serving_unit}
                  </span>
                </li>
              ))}
              {preview.fresh.length > 8 && (
                <li className="muted small">…and {preview.fresh.length - 8} more</li>
              )}
            </ul>
          )}

          {preview.errors.length > 0 && (
            <ul className="import-errors">
              {preview.errors.slice(0, 10).map((err, i) => (
                <li key={i} className="error small">
                  {err.line > 0 ? `Row ${err.line}: ` : ''}
                  {err.message}
                </li>
              ))}
              {preview.errors.length > 10 && (
                <li className="muted small">…and {preview.errors.length - 10} more</li>
              )}
            </ul>
          )}

          {(() => {
            const updateCount = updateExisting ? preview.updates.length : 0
            const total = preview.fresh.length + updateCount
            const label = [
              preview.fresh.length ? `Import ${preview.fresh.length} new` : '',
              updateCount ? `update ${updateCount}` : '',
            ]
              .filter(Boolean)
              .join(' and ')
            return (
              <button onClick={handleImport} disabled={busy || total === 0}>
                {busy ? 'Working…' : label ? label.charAt(0).toUpperCase() + label.slice(1) : 'Nothing to import'}
              </button>
            )
          })()}
        </div>
      )}

      {message && <p className={message.startsWith('Imported') ? 'muted' : 'error'}>{message}</p>}
    </section>
  )
}
