// Macro calculator maths (Mifflin-St Jeor, same approach as calculator.net).

export const ACTIVITY_LEVELS = [
  { id: 'bmr', label: 'Basal Metabolic Rate (BMR)', factor: 1 },
  { id: 'sedentary', label: 'Little or no exercise', factor: 1.2 },
  { id: 'light', label: 'Exercise 1-3 times/week', factor: 1.375 },
  { id: 'moderate', label: 'Exercise 4-5 times/week', factor: 1.465 },
  { id: 'active', label: 'Daily exercise or intense exercise 3-4 times/week', factor: 1.55 },
  { id: 'intense', label: 'Intense exercise 6-7 times/week', factor: 1.725 },
  { id: 'extreme', label: 'Very intense exercise daily, or physical job', factor: 1.9 },
]

// Daily calorie change; 1 lb of body weight is roughly 3,500 calories.
export const GOALS = [
  { id: 'maintain', label: 'Maintain weight', delta: 0 },
  { id: 'loss-mild', label: 'Mild weight loss (0.5 lb / week)', delta: -250 },
  { id: 'loss', label: 'Weight loss (1 lb / week)', delta: -500 },
  { id: 'loss-extreme', label: 'Extreme weight loss (2 lb / week)', delta: -1000 },
  { id: 'gain-mild', label: 'Mild weight gain (0.5 lb / week)', delta: 250 },
  { id: 'gain', label: 'Weight gain (1 lb / week)', delta: 500 },
]

// Protein is set by body weight (grams per lb), not by calories, so it
// doesn't balloon when calories are high.
export const PROTEIN_LEVELS = [
  { id: 'low', label: 'Basic (0.6 g per lb)', perLb: 0.6 },
  { id: 'recommended', label: 'Recommended (0.8 g per lb)', perLb: 0.8 },
  { id: 'high', label: 'High (1 g per lb)', perLb: 1 },
]

// How the calories left after protein are shared between carbs and fat.
export const SPLITS = [
  { id: 'balanced', label: 'Balanced', carbShare: 0.55 },
  { id: 'low-carb', label: 'Lower carb', carbShare: 0.35 },
  { id: 'keto', label: 'Keto', carbShare: 0.07 },
  { id: 'low-fat', label: 'Lower fat', carbShare: 0.75 },
]

// Protein never takes more than this share of calories (matters on small budgets).
const MAX_PROTEIN_SHARE = 0.4

export const lbToKg = (lb) => lb * 0.45359237
export const inchesToCm = (inches) => inches * 2.54

export function bmr({ sex, age, weightKg, heightCm }) {
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age
  return sex === 'female' ? base - 161 : base + 5
}

// Returns { bmr, maintenance, calories, protein_g, carbs_g, fat_g, floored }.
// Calories never drop below a commonly used safe minimum (1,200 / 1,500).
export function calculateMacros({ sex, age, weightKg, heightCm, activityId, goalId, splitId, proteinId }) {
  const activity = ACTIVITY_LEVELS.find((a) => a.id === activityId) || ACTIVITY_LEVELS[3]
  const goal = GOALS.find((g) => g.id === goalId) || GOALS[0]
  const split = SPLITS.find((s) => s.id === splitId) || SPLITS[0]
  const level = PROTEIN_LEVELS.find((p) => p.id === proteinId) || PROTEIN_LEVELS[1]

  const base = bmr({ sex, age, weightKg, heightCm })
  const maintenance = base * activity.factor
  const minimum = sex === 'female' ? 1200 : 1500
  const wanted = maintenance + goal.delta
  const calories = Math.round(Math.max(minimum, wanted))

  const weightLb = weightKg / 0.45359237
  const protein_g = Math.round(Math.min(level.perLb * weightLb, (calories * MAX_PROTEIN_SHARE) / 4))
  const rest = calories - protein_g * 4

  return {
    bmr: Math.round(base),
    maintenance: Math.round(maintenance),
    calories,
    protein_g,
    carbs_g: Math.round((rest * split.carbShare) / 4),
    fat_g: Math.round((rest * (1 - split.carbShare)) / 9),
    floored: wanted < minimum,
  }
}
