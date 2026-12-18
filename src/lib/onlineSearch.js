// Online food search. Two ways, both keeping the key out of the app's code:
//  - a USDA key saved on this device -> the app asks USDA directly
//  - otherwise your own Google Apps Script web app, which holds the key

import { searchDirect } from './usdaSearch'

const URL_KEY = 'foodTracker.searchUrl'
const USDA_KEY = 'foodTracker.usdaKey'
const TOKEN_KEY = 'foodTracker.searchToken'

function read(key) {
  try {
    return localStorage.getItem(key) || ''
  } catch {
    return ''
  }
}

function write(key, value) {
  try {
    if (value) localStorage.setItem(key, value)
    else localStorage.removeItem(key)
  } catch {
    // Private mode etc. — the setting just won't be remembered.
  }
}

export const getSearchConfig = () => ({ url: read(URL_KEY), token: read(TOKEN_KEY), usdaKey: read(USDA_KEY) })

// True when either way of searching is set up.
export function searchConfigured() {
  const { url, usdaKey } = getSearchConfig()
  return !!usdaKey || /^https:\/\//i.test(url)
}

export function saveSearchConfig({ url, token, usdaKey }) {
  write(USDA_KEY, (usdaKey || '').trim())
  write(URL_KEY, (url || '').trim())
  write(TOKEN_KEY, (token || '').trim())
}

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0)

// Turns one result from the script into the shape of the New food form.
export function resultToForm(r) {
  const name = String(r.name || '').trim()
  return {
    name,
    // A closest-match result is a different product, so its brand would be wrong.
    brand: r.estimate ? '' : String(r.brand || '').trim(),
    quantity: num(r.quantity) || 1,
    unit: String(r.unit || 'serving'),
    calories: num(r.calories),
    protein_g: num(r.protein_g),
    carbs_g: num(r.carbs_g),
    fiber_g: num(r.fiber_g),
    fat_g: num(r.fat_g),
  }
}

// Returns an array of results, or throws an Error with a friendly message.
export async function searchOnline(query, { signal } = {}) {
  const { url, token, usdaKey } = getSearchConfig()

  // A key saved on this device means the app asks USDA itself.
  if (usdaKey) return searchDirect(query.trim(), usdaKey, { signal })

  if (!/^https:\/\//i.test(url)) throw new Error('Online search isn\'t set up yet.')

  const target = new URL(url)
  target.searchParams.set('q', query.trim())
  if (token) target.searchParams.set('token', token)

  let res
  try {
    res = await fetch(target.toString(), { signal })
  } catch (err) {
    if (err.name === 'AbortError') throw err
    throw new Error(
      "Couldn't reach your search script. Check the link in Settings and that the web app is deployed for \"Anyone\"."
    )
  }
  if (!res.ok) throw new Error(`Search failed (HTTP ${res.status}).`)

  let body
  try {
    body = await res.json()
  } catch {
    throw new Error('The link answered, but not with search results. Is it the Web app URL (ending in /exec)?')
  }
  if (!body.ok) throw new Error(body.error || 'Search failed.')
  return Array.isArray(body.results) ? body.results : []
}
