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

// Percent of calories from carbs / protein / fat (each set adds to 100).
export const SPLITS = [
  { id: 'balanced', label: 'Balanced', carbs: 40, protein: 30, fat: 30 },
  { id: 'high-protein', label: 'High protein', carbs: 35, protein: 40, fat: 25 },
  { id: 'low-carb', label: 'Low carb', carbs: 25, protein: 35, fat: 40 },
  { id: 'keto', label: 'Keto', carbs: 5, protein: 25, fat: 70 },
  { id: 'low-fat', label: 'Low fat', carbs: 60, protein: 25, fat: 15 },
]

export const lbToKg = (lb) => lb * 0.45359237
export const inchesToCm = (inches) => inches * 2.54

export function bmr({ sex, age, weightKg, heightCm }) {
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age
  return sex === 'female' ? base - 161 : base + 5
}

// Returns { bmr, maintenance, calories, protein_g, carbs_g, fat_g, floored }.
// Calories never drop below a commonly used safe minimum (1,200 / 1,500).
export function calculateMacros({ sex, age, weightKg, heightCm, activityId, goalId, splitId }) {
  const activity = ACTIVITY_LEVELS.find((a) => a.id === activityId) || ACTIVITY_LEVELS[3]
  const goal = GOALS.find((g) => g.id === goalId) || GOALS[0]
  const split = SPLITS.find((s) => s.id === splitId) || SPLITS[0]

  const base = bmr({ sex, age, weightKg, heightCm })
  const maintenance = base * activity.factor
  const minimum = sex === 'female' ? 1200 : 1500
  const wanted = maintenance + goal.delta
  const calories = Math.round(Math.max(minimum, wanted))

  return {
    bmr: Math.round(base),
    maintenance: Math.round(maintenance),
    calories,
    protein_g: Math.round((calories * split.protein) / 100 / 4),
    carbs_g: Math.round((calories * split.carbs) / 100 / 4),
    fat_g: Math.round((calories * split.fat) / 100 / 9),
    floored: wanted < minimum,
  }
}
