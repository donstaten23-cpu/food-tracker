import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'
import { round, scaleMacros, sumMacros } from '../lib/nutrition'
import { servingOptions, convertQuantity } from '../lib/servings'
import OnlineSearch from './OnlineSearch'

const EMPTY_EXACT = {
  name: '',
  brand: '',
  quantity: 1,
  unit: 'serving',
  calories: '',
  protein_g: '',
  carbs_g: '',
  fat_g: '',
  fiber_g: '',
}

export default function AddEntryModal({ mealType, date, onClose, onLogged }) {
  const { user, household } = useAuth()
  const [tab, setTab] = useState('quick')

  // --- new food tab ---
  const [exact, setExact] = useState(EMPTY_EXACT)
  const [saveAsPreset, setSaveAsPreset] = useState(true)
  const [pickedNote, setPickedNote] = useState('') // shown after filling the form from a search result
  const [onlineQuery, setOnlineQuery] = useState('') // carried over from Quick add's "No match"

  // --- quick add tab ---
  const [favorites, setFavorites] = useState([])
  const [favoritesLoading, setFavoritesLoading] = useState(false)
  const [search, setSearch] = useState('')
  const [quantities, setQuantities] = useState({}) // food.id -> quantity typed in
  const [units, setUnits] = useState({}) // food.id -> chosen unit key (see servingOptions)

  // --- recipes tab ---
  const [recipes, setRecipes] = useState([])
  const [recipesLoading, setRecipesLoading] = useState(false)
  const [recipeSearch, setRecipeSearch] = useState('')
  const [recipeServings, setRecipeServings] = useState({}) // recipe.id -> servings typed in

  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (tab !== 'quick') return
    setFavoritesLoading(true)
    supabase
      .from('foods')
      .select('*')
      .eq('household_id', household.id)
      .order('last_used_at', { ascending: false })
      .order('name', { ascending: true })
      .limit(1000)
      .then(({ data }) => {
        setFavorites(data || [])
        setFavoritesLoading(false)
      })
  }, [tab, household.id])

  useEffect(() => {
    if (tab !== 'recipes') return
    setRecipesLoading(true)
    supabase
      .from('recipes')
      .select('*, recipe_ingredients(*)')
      .eq('household_id', household.id)
      .order('last_used_at', { ascending: false })
      .order('name', { ascending: true })
      .then(({ data }) => {
        setRecipes(data || [])
        setRecipesLoading(false)
      })
  }, [tab, household.id])

  const filteredFavorites = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return favorites
    return favorites.filter(
      (f) => f.name.toLowerCase().includes(q) || (f.brand || '').toLowerCase().includes(q)
    )
  }, [favorites, search])

  const filteredRecipes = useMemo(() => {
    const q = recipeSearch.trim().toLowerCase()
    if (!q) return recipes
    return recipes.filter((r) => r.name.toLowerCase().includes(q))
  }, [recipes, recipeSearch])

  // Writes one food_entries row (the log line for today). Macros are copied
  // in so later edits to a preset never rewrite history.
  async function logEntry(item, foodId) {
    const { error: entryErr } = await supabase.from('food_entries').insert({
      household_id: household.id,
      user_id: user.id,
      food_id: foodId,
      logged_date: date,
      meal_type: mealType,
      description: item.name,
      quantity: item.quantity,
      unit: item.unit,
      calories: item.calories,
      protein_g: item.protein_g,
      carbs_g: item.carbs_g,
      fat_g: item.fat_g,
      fiber_g: item.fiber_g,
      source: 'exact',
    })
    if (entryErr) throw entryErr
  }

  // Runs a save, shows any failure in the modal instead of swallowing it, and
  // closes the modal only on success.
  async function run(action) {
    setSaving(true)
    setError('')
    try {
      await action()
      onLogged()
    } catch (err) {
      setError(err.message || 'Something went wrong. Nothing was saved.')
    } finally {
      setSaving(false)
    }
  }

  // "New food": adds the preset to the catalog AND logs it once. Only this
  // path creates catalog rows — Quick add reuses the existing one.
  function saveNewFood(item) {
    return run(async () => {
      const { data: food, error: foodErr } = await supabase
        .from('foods')
        .insert({
          household_id: household.id,
          created_by: user.id,
          name: item.name,
          brand: item.brand || null,
          serving_qty: item.quantity,
          serving_unit: item.unit,
          calories: item.calories,
          protein_g: item.protein_g,
          carbs_g: item.carbs_g,
          fat_g: item.fat_g,
          fiber_g: item.fiber_g,
          source: 'exact',
        })
        .select()
        .single()
      if (foodErr) throw foodErr
      await logEntry(item, food.id)
    })
  }

  // Logs the numbers once without touching the catalog — for a one-off meal
  // that isn't worth cluttering Quick add with.
  function logOnce(item) {
    return run(() => logEntry(item, null))
  }

  function handleSaveExact(e) {
    e.preventDefault()
    const item = {
      name: exact.name.trim(),
      quantity: Number(exact.quantity) || 1,
      unit: exact.unit,
      calories: Number(exact.calories) || 0,
      protein_g: Number(exact.protein_g) || 0,
      carbs_g: Number(exact.carbs_g) || 0,
      fat_g: Number(exact.fat_g) || 0,
      fiber_g: Number(exact.fiber_g) || 0,
    }
    return saveAsPreset ? saveNewFood(item) : logOnce(item)
  }

  // Logs a preset food, scaling its stored macros if the user changed the
  // quantity (e.g. "usually 1 banana" but logging 2 today).
  function handleQuickAdd(food) {
    const qty = Number(quantities[food.id] ?? food.serving_qty) || food.serving_qty
    let ratio = qty / (food.serving_qty || 1)
    let unit = food.serving_unit

    // A different unit was picked (e.g. grams instead of slices): scale by
    // total grams against the grams in the food's stored serving.
    const opts = servingOptions(food)
    const chosen = opts?.options.find((o) => o.key === (units[food.id] ?? opts.base))
    if (opts && chosen && chosen.key !== opts.base) {
      ratio = (qty * chosen.gramsPerUnit) / opts.servingGrams
      unit = chosen.label
    }

    return run(async () => {
      await logEntry(
        {
          name: food.name,
          quantity: qty,
          unit,
          calories: food.calories * ratio,
          protein_g: food.protein_g * ratio,
          carbs_g: food.carbs_g * ratio,
          fat_g: food.fat_g * ratio,
          fiber_g: (food.fiber_g || 0) * ratio,
        },
        food.id
      )
      // Bumps it to the top of Quick add next time. Best-effort: the entry is
      // already saved, so a failure here is deliberately not surfaced.
      await supabase.from('foods').update({ last_used_at: new Date().toISOString() }).eq('id', food.id)
    })
  }

  // Switching unit keeps the amount the same: 57 g -> 2 slices, and back.
  function handleUnitChange(food, opts, newKey) {
    const from = opts.options.find((o) => o.key === (units[food.id] ?? opts.base))
    const to = opts.options.find((o) => o.key === newKey)
    const qty = Number(quantities[food.id] ?? food.serving_qty)
    setUnits({ ...units, [food.id]: newKey })
    if (from && to && qty > 0) {
      setQuantities({
        ...quantities,
        [food.id]: String(convertQuantity(qty, from.gramsPerUnit, to.gramsPerUnit)),
      })
    }
  }

  // Logs a recipe as one entry: total ingredient macros / servings the
  // recipe yields, scaled to however many servings were actually eaten.
  function handleLogRecipe(recipe) {
    const loggedServings = Number(recipeServings[recipe.id] ?? 1) || 1
    const totals = sumMacros(recipe.recipe_ingredients || [])
    const perServing = scaleMacros(totals, 1 / (Number(recipe.servings) || 1))
    const macros = scaleMacros(perServing, loggedServings)

    return run(async () => {
      const { error: entryErr } = await supabase.from('food_entries').insert({
        household_id: household.id,
        user_id: user.id,
        recipe_id: recipe.id,
        logged_date: date,
        meal_type: mealType,
        description: recipe.name,
        quantity: loggedServings,
        unit: 'serving',
        ...macros,
        source: 'exact',
      })
      if (entryErr) throw entryErr
      await supabase.from('recipes').update({ last_used_at: new Date().toISOString() }).eq('id', recipe.id)
    })
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Log food</h2>
          <button className="icon-button" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>

        <div className="tabs">
          <button className={tab === 'quick' ? 'active' : ''} onClick={() => setTab('quick')}>
            Quick add
          </button>
          <button className={tab === 'recipes' ? 'active' : ''} onClick={() => setTab('recipes')}>
            Recipes
          </button>
          <button className={tab === 'exact' ? 'active' : ''} onClick={() => setTab('exact')}>
            New food
          </button>
        </div>

        {error && <p className="error">{error}</p>}

        {tab === 'quick' && (
          <div className="tab-panel">
            {favorites.length > 0 && (
              <input
                placeholder="Search your foods…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            )}
            {favoritesLoading && <p className="muted">Loading…</p>}
            {!favoritesLoading && favorites.length === 0 && (
              <p className="muted">
                Nothing preset yet — add something under "New food" and it'll show up here for
                one-tap logging every time after. Have a list already? Import a CSV in Settings.
              </p>
            )}
            {!favoritesLoading && favorites.length > 0 && filteredFavorites.length === 0 && (
              <p className="muted">
                No match — add it under "New food", or{' '}
                <button
                  type="button"
                  className="link-button"
                  onClick={() => {
                    setOnlineQuery(search.trim())
                    setTab('exact')
                  }}
                >
                  search online for "{search.trim()}"
                </button>
                .
              </p>
            )}
            <div className="favorites-list">
              {filteredFavorites.map((food) => {
                const opts = servingOptions(food)
                return (
                <div key={food.id} className="favorite-row">
                  <div className="favorite-info">
                    <span>
                      {food.name}
                      {food.brand ? <span className="muted small"> ({food.brand})</span> : null}
                    </span>
                    <span className="muted small">
                      {round(food.calories)} cal per {food.serving_qty} {food.serving_unit}
                    </span>
                  </div>
                  <input
                    type="number"
                    step="any"
                    className="favorite-qty"
                    value={quantities[food.id] ?? food.serving_qty}
                    onChange={(e) => setQuantities({ ...quantities, [food.id]: e.target.value })}
                    onClick={(e) => e.stopPropagation()}
                  />
                  {opts && (
                    <select
                      className="favorite-unit"
                      aria-label={`Unit for ${food.name}`}
                      value={units[food.id] ?? opts.base}
                      onChange={(e) => handleUnitChange(food, opts, e.target.value)}
                    >
                      {opts.options.map((o) => (
                        <option key={o.key} value={o.key}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  )}
                  <button onClick={() => handleQuickAdd(food)} disabled={saving}>
                    Log
                  </button>
                </div>
                )
              })}
            </div>
          </div>
        )}

        {tab === 'recipes' && (
          <div className="tab-panel">
            {recipes.length > 0 && (
              <input
                placeholder="Search your recipes…"
                value={recipeSearch}
                onChange={(e) => setRecipeSearch(e.target.value)}
              />
            )}
            {recipesLoading && <p className="muted">Loading…</p>}
            {!recipesLoading && recipes.length === 0 && (
              <p className="muted">
                No recipes yet — build one from your saved foods under Recipes in the nav, then it shows up
                here.
              </p>
            )}
            {!recipesLoading && recipes.length > 0 && filteredRecipes.length === 0 && (
              <p className="muted">No match.</p>
            )}
            <div className="favorites-list">
              {filteredRecipes.map((recipe) => {
                const totals = sumMacros(recipe.recipe_ingredients || [])
                const perServing = scaleMacros(totals, 1 / (Number(recipe.servings) || 1))
                return (
                  <div key={recipe.id} className="favorite-row">
                    <div className="favorite-info">
                      <span>{recipe.name}</span>
                      <span className="muted small">{round(perServing.calories)} cal per serving</span>
                    </div>
                    <input
                      type="number"
                      step="any"
                      className="favorite-qty"
                      value={recipeServings[recipe.id] ?? 1}
                      onChange={(e) => setRecipeServings({ ...recipeServings, [recipe.id]: e.target.value })}
                      onClick={(e) => e.stopPropagation()}
                    />
                    <button onClick={() => handleLogRecipe(recipe)} disabled={saving}>
                      Log
                    </button>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {tab === 'exact' && (
          <form className="tab-panel" onSubmit={handleSaveExact}>
            <OnlineSearch
              initialQuery={onlineQuery}
              onPick={(form, raw) => {
                setExact({ ...EMPTY_EXACT, ...form })
                setPickedNote(
                  raw.estimate
                    ? `Filled from ${raw.source}: ${raw.note} Check the numbers before saving.`
                    : `Filled from ${raw.source}. Check the numbers before saving.`
                )
              }}
            />
            {pickedNote && <p className="muted small picked-note">{pickedNote}</p>}
            <p className="muted small">Enter the numbers once (from a label, a recipe, or wherever you look it up).</p>
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={saveAsPreset}
                onChange={(e) => setSaveAsPreset(e.target.checked)}
              />
              Save as a reusable food (shows up in Quick add)
            </label>
            <details className="muted small">
              <summary>Worth saving?</summary>
              Save it if: it's a brand-name product, a recipe/combo you make a specific way
              regularly, or a restaurant order you'd get again roughly the same way. Skip saving
              (just log this once) if: it's a one-off improvised meal, a close variant of an
              existing preset, or an unusual one-time portion. The test: will you make/order this
              again, roughly this way, in the next few months?
            </details>
            <label>
              Name
              <input value={exact.name} onChange={(e) => setExact({ ...exact, name: e.target.value })} required />
            </label>
            <div className="field-row">
              <label>
                Quantity
                <input
                  type="number"
                  step="any"
                  value={exact.quantity}
                  onChange={(e) => setExact({ ...exact, quantity: e.target.value })}
                  required
                />
              </label>
              <label>
                Unit
                <input value={exact.unit} onChange={(e) => setExact({ ...exact, unit: e.target.value })} placeholder="g, oz, cup…" required />
              </label>
            </div>
            <div className="field-row">
              <label>
                Calories
                <input type="number" step="any" value={exact.calories} onChange={(e) => setExact({ ...exact, calories: e.target.value })} required />
              </label>
              <label>
                Protein (g)
                <input type="number" step="any" value={exact.protein_g} onChange={(e) => setExact({ ...exact, protein_g: e.target.value })} />
              </label>
            </div>
            <div className="field-row">
              <label>
                Carbs (g)
                <input type="number" step="any" value={exact.carbs_g} onChange={(e) => setExact({ ...exact, carbs_g: e.target.value })} />
              </label>
              <label>
                Fiber (g)
                <input type="number" step="any" value={exact.fiber_g} onChange={(e) => setExact({ ...exact, fiber_g: e.target.value })} />
              </label>
            </div>
            <div className="field-row">
              <label>
                Fat (g)
                <input type="number" step="any" value={exact.fat_g} onChange={(e) => setExact({ ...exact, fat_g: e.target.value })} />
              </label>
            </div>
            <button type="submit" disabled={saving}>
              {saving ? 'Saving…' : saveAsPreset ? `Save & log to ${mealType}` : `Log to ${mealType} (one-off)`}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
