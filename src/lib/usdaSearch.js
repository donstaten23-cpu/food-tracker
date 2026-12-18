// Direct food search from the browser: USDA FoodData Central (needs your own
// key, stored only on this device) plus Open Food Facts (no key). Mirrors what
// the Apps Script web app does, so results look the same either way.
import { HOUSEHOLD } from './servings'

const COOKED_WORDS = /cooked|roasted|boiled|baked|grilled|fried|broiled|steamed|canned|drained|braised/
const RESULTS_PER_SEARCH = 6
const DATA_TYPES = 'Foundation,SR Legacy,Branded'

const round1 = (n) => Math.round(n * 10) / 10

// USDA nutrient ids (per 100 g in search results).
const NUTRIENT = {
  energyKcal: [1008, 2047, 2048],
  energyKj: [1062],
  protein: [1003],
  fat: [1004],
  carbs: [1005],
  fiber: [1079],
}

function nutrientValue(nutrients, ids) {
  for (const id of ids) {
    const hit = nutrients.find((n) => n.nutrientId === id && n.value !== null && n.value !== undefined)
    if (hit) return hit.value
  }
  return null
}

// USDA branded entries are often ALL CAPS; make them readable.
function tidyName(text) {
  const t = String(text || '').trim()
  if (!t || t !== t.toUpperCase()) return t
  return t.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase())
}

// "1 CUP", "2 TBSP", "1/2 cup", "3 slices" -> { quantity, unit }
export function parseHousehold(text) {
  const m = String(text || '').trim().toLowerCase().match(/^(\d+\s+\d\/\d|\d+\/\d+|\d*\.?\d+)\s*(.*)$/)
  if (!m || !m[2]) return null
  let qty
  if (m[1].includes('/')) {
    const parts = m[1].split(/\s+/)
    const frac = parts[parts.length - 1].split('/')
    qty = (parts.length === 2 ? Number(parts[0]) : 0) + Number(frac[0]) / Number(frac[1])
  } else {
    qty = Number(m[1])
  }
  if (!(qty > 0)) return null
  return { quantity: round1(qty), unit: m[2].trim() }
}

// { quantity, unit, grams } for an everyday serving, or null to stay per 100 g.
export function householdServing(food, query) {
  const desc = String(food.description || '').toLowerCase()

  if (food.dataType === 'Branded' && food.servingSize > 0) {
    const grams = food.servingSize
    const su = String(food.servingSizeUnit || '').toLowerCase()
    const isMass = su === 'g' || su === 'grm'
    const isVolume = su === 'ml' || su === 'mlt'
    if (isMass || isVolume) {
      const parsed = parseHousehold(food.householdServingFullText)
      const gramNote = `${round1(grams)} ${isMass ? 'g' : 'ml'}`
      if (parsed) return { quantity: parsed.quantity, unit: `${parsed.unit} (${gramNote})`, grams }
      return { quantity: round1(grams), unit: isMass ? 'g' : 'ml', grams }
    }
  }

  const q = String(query || '').toLowerCase()
  const cooked = COOKED_WORDS.test(desc) || (!/\braw\b/.test(desc) && COOKED_WORDS.test(q))
  for (const [pattern, qty, baseUnit, raw, cookedGrams] of HOUSEHOLD) {
    if (!pattern.test(desc)) continue
    const grams = cooked && cookedGrams !== undefined ? cookedGrams : raw
    // Volume measures are self-explanatory; counted things get a "typical" note.
    const unit = /^(cups?|tbsp|tsp)\b/.test(baseUnit) ? baseUnit : `${baseUnit} (typical, ~${grams} g)`
    return { quantity: qty, unit, grams }
  }
  return null
}

function usdaFoodToResult(food, query, estimate, note) {
  const nutrients = food.foodNutrients || []
  const serving = householdServing(food, query) || { quantity: 100, unit: 'g', grams: 100 }
  const scale = serving.grams / 100

  let kcal = nutrientValue(nutrients, NUTRIENT.energyKcal)
  if (kcal === null) {
    const kj = nutrientValue(nutrients, NUTRIENT.energyKj)
    kcal = kj === null ? 0 : kj / 4.184
  }
  const per = (ids) => round1((nutrientValue(nutrients, ids) || 0) * scale)

  return {
    name: tidyName(food.description),
    brand: tidyName(food.brandName || food.brandOwner || ''),
    quantity: serving.quantity,
    unit: serving.unit,
    calories: round1(kcal * scale),
    protein_g: per(NUTRIENT.protein),
    carbs_g: per(NUTRIENT.carbs),
    fiber_g: per(NUTRIENT.fiber),
    fat_g: per(NUTRIENT.fat),
    source: `USDA ${food.dataType}`,
    estimate,
    note,
  }
}

async function usdaSearch(text, key, signal) {
  // The key goes in the query string (not a header) so this stays a "simple"
  // cross-origin request with no preflight.
  const url =
    'https://api.nal.usda.gov/fdc/v1/foods/search' +
    `?api_key=${encodeURIComponent(key)}&query=${encodeURIComponent(text)}` +
    `&pageSize=${RESULTS_PER_SEARCH}&dataType=${encodeURIComponent(DATA_TYPES)}`
  const res = await fetch(url, { signal })
  if (res.status === 403 || res.status === 401) throw new Error('USDA rejected the key. Check it in Settings.')
  if (res.status === 429) throw new Error('USDA rate limit reached. Try again in a bit.')
  if (!res.ok) throw new Error(`USDA returned HTTP ${res.status}.`)
  return (await res.json()).foods || []
}

async function openFoodFacts(query, signal) {
  const url =
    'https://world.openfoodfacts.org/cgi/search.pl?search_simple=1&action=process&json=1&page_size=6' +
    `&fields=product_name,brands,serving_size,serving_quantity,nutriments&search_terms=${encodeURIComponent(query)}`
  const res = await fetch(url, { signal })
  if (!res.ok) return []
  const products = (await res.json()).products || []
  const out = []
  for (const p of products) {
    const n = p.nutriments || {}
    const name = String(p.product_name || '').trim()
    if (!name) continue
    const servingG = Number(p.serving_quantity) || 0
    const perServing = servingG > 0 && n['energy-kcal_serving'] !== undefined
    const pick = (field) => round1(Number(perServing ? n[`${field}_serving`] : n[`${field}_100g`]) || 0)
    const calories = pick('energy-kcal')
    if (!calories) continue
    out.push({
      name,
      brand: String(p.brands || '').split(',')[0].trim(),
      quantity: perServing ? 1 : 100,
      unit: perServing ? `serving (${p.serving_size || `${servingG} g`})` : 'g',
      calories,
      protein_g: pick('proteins'),
      carbs_g: pick('carbohydrates'),
      fiber_g: pick('fiber'),
      fat_g: pick('fat'),
      source: 'Open Food Facts',
      estimate: false,
      note: '',
    })
  }
  return out
}

// USDA first (dropping leading words if nothing matches, flagged as a closest
// match), then Open Food Facts when there are few results.
export async function searchDirect(query, key, { signal } = {}) {
  let results = []
  if (key) {
    const found = await usdaSearch(query, key, signal)
    results = found.map((f) => usdaFoodToResult(f, query, false, ''))

    const words = query.trim().split(/\s+/)
    for (let drop = 1; !results.length && drop <= 2 && words.length - drop >= 2; drop++) {
      const looser = words.slice(drop).join(' ')
      const loose = await usdaSearch(looser, key, signal)
      const note = `Closest match for "${looser}" (no exact result for "${query}").`
      results = loose.map((f) => usdaFoodToResult(f, query, true, note))
    }
  }
  if (results.length < 3) {
    try {
      results = results.concat(await openFoodFacts(query, signal)).slice(0, RESULTS_PER_SEARCH + 4)
    } catch (err) {
      if (err.name === 'AbortError') throw err
      // Open Food Facts is a bonus; ignore its failures.
    }
  }
  return results
}
