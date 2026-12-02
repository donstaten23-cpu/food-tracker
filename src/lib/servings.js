// Unit choices for Quick add: lets a food stored per gram be logged in an
// everyday unit (slice, thigh, cup...) and vice versa. Weights are typical,
// not exact. The HOUSEHOLD table is shared in spirit with the Google Sheet
// script (apps-script/usda-lookup.gs); keep the two in step if you edit one.

// [pattern, quantity, unit, grams (raw), grams (cooked; defaults to raw)]
export const HOUSEHOLD = [
  // Specific things that would otherwise match a general rule below
  [/lemon juice|lime juice/, 1, 'tbsp', 15],
  [/\bjuice\b/, 1, 'cup', 248],
  [/peanut butter|almond butter|nut butter/, 2, 'tbsp', 32],
  [/\bcookie|biscuit/, 1, 'cookie', 16],
  [/hummus/, 2, 'tbsp', 30],
  [/popcorn/, 3, 'cups', 24],
  [/tortilla chips|corn chips/, 1, 'handful (~1 oz)', 28],
  [/potato chips|chips, potato/, 1, 'handful (~1 oz)', 28],
  [/pretzel/, 1, 'handful', 28],
  [/french fr|fries/, 1, 'medium order', 117],
  [/pizza/, 1, 'slice', 107],
  [/ice cream/, 0.5, 'cup', 66],
  [/granola/, 0.5, 'cup', 55],
  [/dark chocolate|chocolate, dark/, 1, 'square', 10],
  [/cola|carbonated beverage/, 1, 'can', 368],

  // Bread and grains
  [/tortilla.*corn|corn.*tortilla/, 1, 'tortilla', 26],
  [/tortilla/, 1, 'tortilla', 49],
  [/english muffin/, 1, 'muffin', 57],
  [/bagel/, 1, 'bagel', 105],
  [/bread(?!crumb)/, 1, 'slice', 28],
  [/brown rice/, 1, 'cup', 195],
  [/\brice\b/, 1, 'cup', 158],
  [/quinoa/, 1, 'cup', 185],
  [/\boats?\b|oatmeal/, 0.5, 'cup', 40],
  [/pasta|spaghetti|macaroni|noodle/, 1, 'cup', 140],
  [/sweet potato/, 1, 'medium', 130],
  [/potato/, 1, 'medium', 170],
  [/\bcorn\b.*sweet|sweet.*\bcorn\b/, 1, 'ear', 100],

  // Meat, fish, eggs, protein
  [/egg white/, 1, 'egg white', 33],
  [/egg yolk/, 1, 'egg yolk', 17],
  [/\beggs?\b/, 1, 'large egg', 50],
  [/chicken.*thigh|thigh.*chicken/, 1, 'thigh', 115, 90],
  [/chicken.*breast|breast.*chicken/, 1, 'breast', 175, 140],
  [/chicken.*drumstick|drumstick/, 1, 'drumstick', 110, 75],
  [/chicken.*wing|wing.*chicken/, 1, 'wing', 40, 28],
  [/bacon/, 1, 'slice', 14, 8],
  [/sausage/, 1, 'link', 45, 40],
  [/ground beef|beef.*ground/, 1, 'patty (quarter-pound raw)', 113, 85],
  [/ground turkey|turkey.*ground/, 1, 'patty (quarter-pound raw)', 113, 85],
  [/steak|beef.*(sirloin|ribeye|loin|strip)/, 1, 'steak', 225, 170],
  [/pork.*chop|\bchop\b/, 1, 'chop', 150, 100],
  [/pork.*tenderloin|tenderloin/, 1, 'palm-sized serving', 115],
  [/salmon/, 1, 'fillet', 170, 140],
  [/\btuna\b/, 1, 'can', 140],
  [/shrimp/, 10, 'large shrimp', 90, 85],
  [/\bcod\b|tilapia|haddock|catfish|fish/, 1, 'fillet', 170, 140],
  [/tofu/, 0.5, 'cup', 126],
  [/tempeh/, 0.5, 'cup', 83],
  [/luncheon|deli|sliced/, 4, 'slices', 56],
  [/lentil/, 0.5, 'cup', 96, 100],
  [/bean|chickpea|garbanzo/, 0.5, 'cup', 90, 125],

  // Vegetables
  [/spinach/, 1, 'cup', 30],
  [/kale/, 1, 'cup', 67],
  [/carrot/, 1, 'medium carrot', 61],
  [/cucumber/, 1, 'cup (sliced)', 104],
  [/tomato/, 1, 'medium tomato', 123],
  [/pepper.*sweet|sweet.*pepper|bell pepper/, 1, 'medium pepper', 120],
  [/onion/, 1, 'medium onion', 110],
  [/mushroom/, 1, 'cup (sliced)', 70],
  [/zucchini|squash.*summer/, 1, 'medium zucchini', 196],
  [/cauliflower/, 1, 'cup', 107, 124],
  [/broccoli/, 1, 'cup', 91, 156],
  [/asparagus/, 6, 'spears', 96],
  [/lettuce/, 1, 'cup', 47],
  [/collard/, 1, 'cup', 36, 190],
  [/green beans|snap beans/, 1, 'cup', 110, 125],
  [/brussels sprouts/, 1, 'cup', 88, 156],
  [/celery/, 1, 'stalk', 40],
  [/avocado/, 1, 'avocado', 200],

  // Fruit
  [/banana/, 1, 'medium banana', 118],
  [/\bapple\b|apples/, 1, 'medium apple', 182],
  [/orange/, 1, 'medium orange', 131],
  [/strawberr/, 1, 'cup', 152],
  [/blueberr/, 1, 'cup', 148],
  [/grape/, 1, 'cup', 151],
  [/watermelon/, 1, 'cup (diced)', 152],
  [/pineapple/, 1, 'cup (chunks)', 165],
  [/mango/, 1, 'cup (chunks)', 165],
  [/peach/, 1, 'medium peach', 150],
  [/\bpear\b|pears/, 1, 'medium pear', 178],
  [/raspberr/, 1, 'cup', 123],

  // Dairy, fats, condiments, nuts
  [/cottage cheese/, 0.5, 'cup', 113],
  [/cream cheese/, 1, 'tbsp', 14.5],
  [/parmesan/, 1, 'tbsp', 5],
  [/mozzarella/, 0.25, 'cup (shredded)', 28],
  [/cheese/, 1, 'slice', 28],
  [/sour cream/, 1, 'tbsp', 12],
  [/half and half|cream, fluid|half & half/, 1, 'tbsp', 15],
  [/milk/, 1, 'cup', 244],
  [/yogurt/, 1, 'cup', 245],
  [/\bbutter\b/, 1, 'tbsp', 14],
  [/\boil\b/, 1, 'tbsp', 13.6],
  [/mayonnaise/, 1, 'tbsp', 14],
  [/ketchup|catsup/, 1, 'tbsp', 17],
  [/mustard/, 1, 'tsp', 5],
  [/soy sauce/, 1, 'tbsp', 16],
  [/\bhoney\b/, 1, 'tbsp', 21],
  [/maple/, 1, 'tbsp', 20],
  [/\bsugars?\b/, 1, 'tsp', 4],
  [/salsa|pico/, 2, 'tbsp', 32],
  [/chia/, 1, 'tbsp', 12],
  [/flaxseed/, 1, 'tbsp', 7],
  [/sunflower/, 0.25, 'cup', 35],
  [/walnut/, 1, 'handful (~14 halves)', 28],
  [/almond/, 1, 'handful (~23 almonds)', 28],
  [/cashew/, 1, 'handful (~18 cashews)', 28],
  [/peanut/, 1, 'handful', 28],
];

const COOKED_WORDS = /cooked|roasted|boiled|baked|grilled|fried|broiled|steamed|canned|drained|braised/;

const GRAM_UNITS = new Set(['g', 'gram', 'grams'])

// "slice (typical, ~28 g)" -> "slice"; "cup (113 g)" -> "cup"
export function cleanUnit(unit) {
  return String(unit || '').replace(/\s*\([^)]*\d\s*g\)\s*$/i, '').trim() || 'serving'
}

// Total grams for the food's whole stored serving, when the unit says so.
function servingGrams(food) {
  const unit = String(food.serving_unit || '').trim().toLowerCase()
  if (GRAM_UNITS.has(unit)) return Number(food.serving_qty) || null
  const note = unit.match(/\(([^)]*?)(\d+(?:\.\d+)?)\s*g\)\s*$/)
  return note ? Number(note[2]) : null
}

function tableUnitFor(food) {
  const name = String(food.name || '').toLowerCase()
  const cooked = COOKED_WORDS.test(name)
  for (const [pattern, qty, unit, raw, cookedGrams] of HOUSEHOLD) {
    if (!pattern.test(name)) continue
    const grams = cooked && cookedGrams !== undefined ? cookedGrams : raw
    return { label: unit, gramsPerUnit: grams / qty }
  }
  return null
}

// What units can this food be logged in? Returns null when we can't convert
// (no gram weight known), so the row keeps its plain quantity box.
//   { servingGrams, base: key, options: [{ key, label, gramsPerUnit }] }
export function servingOptions(food) {
  const grams = servingGrams(food)
  if (!grams) return null
  const qty = Number(food.serving_qty) || 1
  const stored = String(food.serving_unit || '').trim().toLowerCase()

  const gramOption = { key: 'g', label: 'g', gramsPerUnit: 1 }
  if (GRAM_UNITS.has(stored)) {
    const alt = tableUnitFor(food)
    const options = [gramOption]
    if (alt) options.push({ key: 'alt', label: alt.label, gramsPerUnit: alt.gramsPerUnit })
    return options.length > 1 ? { servingGrams: grams, base: 'g', options } : null
  }

  const own = { key: 'own', label: cleanUnit(food.serving_unit), gramsPerUnit: grams / qty }
  return { servingGrams: grams, base: 'own', options: [own, gramOption] }
}

// Quantity expressed in another unit, rounded the way people read it.
export function convertQuantity(qty, fromGramsPerUnit, toGramsPerUnit) {
  const value = (Number(qty) * fromGramsPerUnit) / toGramsPerUnit
  if (!Number.isFinite(value)) return qty
  return value >= 10 ? Math.round(value) : Math.round(value * 10) / 10
}
