/**
 * USDA FoodData Central lookup for Don's Macro Tracker.
 *
 * Paste this whole file into a Google Sheet's Apps Script editor
 * (Extensions > Apps Script), then:
 *   1. Project Settings (gear icon) > Script properties > Add property
 *        name:  USDA_API_KEY
 *        value: your key from https://fdc.nal.usda.gov/api-key-signup
 *      The key lives only here. It is never written to a cell, so it is
 *      not in the published CSV.
 *   2. Reload the sheet. A "Foods tools" menu appears.
 *   3. Foods tools > Set up sheets (creates the Search, Results, Foods tabs).
 *
 * Workflow:
 *   - Type foods in column A of the Search tab (one per row).
 *   - Foods tools > Look up foods: candidates land in the Results tab.
 *   - Tick "add" on the ones you want (edit numbers if you like).
 *   - Foods tools > Add checked results to Foods.
 *   - Publish the Foods tab as CSV (File > Share > Publish to web) and sync
 *     it into the tracker.
 *
 * Fixing foods you already have (listed per 100 g):
 *   - In the tracker: Settings > "Download my foods as CSV".
 *   - Paste those rows into the Foods tab (keep the header row).
 *   - Foods tools > Convert 100 g foods to household units. Rows in g/ml with
 *     no brand are changed to a typical serving and their numbers rescaled.
 *   - Publish, then in the tracker sync with "Update foods I already have"
 *     ticked. Foods you already logged keep the numbers they had.
 *
 * Search from the tracker app (optional):
 *   The same script can answer searches typed into the tracker's New food
 *   tab, so you never open the sheet. Deploy > New deployment > Web app,
 *   Execute as: Me, Who has access: Anyone. Copy the Web app URL into the
 *   tracker (Settings > Online food search). The USDA key stays here.
 *   Optional: add a script property SEARCH_TOKEN and paste the same value
 *   into the tracker, so only your app can use your quota.
 *   After editing this script, use Deploy > Manage deployments > Edit >
 *   New version so the web app picks up the change.
 *
 * Servings: results come back in everyday units, not grams. Generic foods use
 * a typical-size table (HOUSEHOLD, below) and the unit says so, e.g.
 * "slice (typical, ~28 g)", which shows in the tracker next to the food.
 * Branded foods use the label's own serving. Foods with no match stay per
 * 100 g. Add or tweak rows in HOUSEHOLD to fit what you eat.
 */

var SEARCH_SHEET = 'Search';
var RESULTS_SHEET = 'Results';
var FOODS_SHEET = 'Foods';

// Must match the tracker's CSV import columns.
var FOODS_HEADER = ['name', 'brand', 'quantity', 'unit', 'calories', 'protein_g', 'carbs_g', 'fiber_g', 'fat_g'];
var RESULTS_HEADER = ['add', 'search', 'fdc_id', 'type'].concat(FOODS_HEADER);
var SEARCH_HEADER = ['search', 'status'];

var RESULTS_PER_SEARCH = 6;
var DATA_TYPES = ['Foundation', 'SR Legacy', 'Branded'];

// USDA nutrient ids (per 100 g in search results).
var NUTRIENT = {
  energyKcal: [1008, 2047, 2048], // Energy, then Atwater general / specific
  energyKj: [1062],
  protein: [1003],
  fat: [1004],
  carbs: [1005],
  fiber: [1079],
};

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Foods tools')
    .addItem('Set up sheets', 'setupSheets')
    .addItem('Look up foods', 'lookUpFoods')
    .addItem('Add checked results to Foods', 'addCheckedToFoods')
    .addItem('Convert 100 g foods to household units', 'convertGramFoods')
    .addToUi();
}

// ---------- Setup ----------

function setupSheets() {
  ensureSheet_(SEARCH_SHEET, SEARCH_HEADER);
  ensureSheet_(RESULTS_SHEET, RESULTS_HEADER);
  ensureSheet_(FOODS_SHEET, FOODS_HEADER);
  SpreadsheetApp.getUi().alert(
    'Sheets are ready.\n\nType foods in column A of the Search tab, then use Foods tools > Look up foods.'
  );
}

function ensureSheet_(name, header) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(name) || ss.insertSheet(name);
  var current = sheet.getRange(1, 1, 1, header.length).getValues()[0];
  if (current.join('|') !== header.join('|')) {
    sheet.getRange(1, 1, 1, header.length).setValues([header]);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, header.length).setFontWeight('bold');
  }
  return sheet;
}

// ---------- Look up ----------

function lookUpFoods() {
  var key = PropertiesService.getScriptProperties().getProperty('USDA_API_KEY');
  if (!key) {
    SpreadsheetApp.getUi().alert(
      'No API key found.\n\nAdd a script property named USDA_API_KEY (Project Settings > Script properties).'
    );
    return;
  }

  var search = ensureSheet_(SEARCH_SHEET, SEARCH_HEADER);
  var results = ensureSheet_(RESULTS_SHEET, RESULTS_HEADER);

  var lastRow = search.getLastRow();
  if (lastRow < 2) {
    SpreadsheetApp.getUi().alert('Type some foods in column A of the Search tab first.');
    return;
  }

  var rows = search.getRange(2, 1, lastRow - 1, 2).getValues();
  var processed = 0;

  for (var i = 0; i < rows.length; i++) {
    var query = String(rows[i][0]).trim();
    var status = String(rows[i][1]).trim();
    if (!query || status) continue; // blank row, or already looked up

    var rowNumber = i + 2;
    try {
      var foods = searchUsda_(query, key);
      var out = foods.map(function (f) {
        return foodToResultRow_(query, f);
      });
      if (out.length) {
        var start = results.getLastRow() + 1;
        results.getRange(start, 1, out.length, RESULTS_HEADER.length).setValues(out);
        results.getRange(start, 1, out.length, 1).insertCheckboxes();
      }
      search.getRange(rowNumber, 2).setValue(out.length ? 'done (' + out.length + ')' : 'no matches');
    } catch (err) {
      search.getRange(rowNumber, 2).setValue('error: ' + err.message);
      if (/API key|rate limit/i.test(err.message)) break; // no point continuing
    }
    processed++;
    Utilities.sleep(250); // be polite to the API
  }

  SpreadsheetApp.getActiveSpreadsheet().toast(
    processed + ' search' + (processed === 1 ? '' : 'es') + ' done. Check the Results tab.',
    'Foods tools',
    6
  );
}

function searchUsda_(query, key) {
  var url =
    'https://api.nal.usda.gov/fdc/v1/foods/search' +
    '?query=' + encodeURIComponent(query) +
    '&pageSize=' + RESULTS_PER_SEARCH +
    '&dataType=' + encodeURIComponent(DATA_TYPES.join(','));

  // Key goes in a header, not the URL, so it doesn't show up in logs.
  var response = UrlFetchApp.fetch(url, {
    headers: { 'X-Api-Key': key },
    muteHttpExceptions: true,
  });

  var code = response.getResponseCode();
  if (code === 403 || code === 401) throw new Error('API key rejected (check USDA_API_KEY)');
  if (code === 429) throw new Error('API rate limit hit, try again later');
  if (code !== 200) throw new Error('USDA returned HTTP ' + code);

  var body = JSON.parse(response.getContentText());
  return body.foods || [];
}

function foodToResultRow_(query, food) {
  var nutrients = food.foodNutrients || [];

  // USDA nutrients are per 100 g. Convert to an everyday serving:
  //   - Branded: the label's own household serving ("1 slice (28g)").
  //   - Generic: the typical-size table below (slice, thigh, cup, ...).
  //   - Anything unmatched stays per 100 g.
  // The unit text carries a "typical" note, so it shows up in the tracker.
  var serving = householdServing_(food, query) || { quantity: 100, unit: 'g', grams: 100 };
  var quantity = serving.quantity;
  var unit = serving.unit;
  var scale = serving.grams / 100;

  var kcal = nutrientValue_(nutrients, NUTRIENT.energyKcal);
  if (kcal === null) {
    var kj = nutrientValue_(nutrients, NUTRIENT.energyKj);
    kcal = kj === null ? 0 : kj / 4.184;
  }

  var brand = food.brandName || food.brandOwner || '';

  return [
    false, // add
    query,
    food.fdcId,
    food.dataType,
    tidyName_(food.description || ''),
    tidyName_(brand),
    quantity,
    unit,
    round_(kcal * scale),
    round_((nutrientValue_(nutrients, NUTRIENT.protein) || 0) * scale),
    round_((nutrientValue_(nutrients, NUTRIENT.carbs) || 0) * scale),
    round_((nutrientValue_(nutrients, NUTRIENT.fiber) || 0) * scale),
    round_((nutrientValue_(nutrients, NUTRIENT.fat) || 0) * scale),
  ];
}

// ---------- Household servings ----------

// [pattern, quantity, unit, grams for that amount (raw), grams (cooked; defaults to raw)]
// Matched against the USDA description, first match wins, so specific
// entries come before general ones. Weights are typical, not exact.
var HOUSEHOLD = [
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

var COOKED_WORDS = /cooked|roasted|boiled|baked|grilled|fried|broiled|steamed|canned|drained|braised/;

// Returns { quantity, unit, grams } for an everyday serving, or null to
// leave the food per 100 g.
function householdServing_(food, query) {
  var desc = String(food.description || '').toLowerCase();

  // Branded foods: use the label's own serving, e.g. "1 slice (28g)".
  if (food.dataType === 'Branded' && food.servingSize > 0) {
    var grams = food.servingSize;
    var su = String(food.servingSizeUnit || '').toLowerCase();
    var isMass = su === 'g' || su === 'grm';
    var isVolume = su === 'ml' || su === 'mlt';
    if (isMass || isVolume) {
      var parsed = parseHousehold_(food.householdServingFullText);
      var gramNote = round_(grams) + (isMass ? ' g' : ' ml');
      if (parsed) {
        return { quantity: parsed.quantity, unit: parsed.unit + ' (' + gramNote + ')', grams: grams };
      }
      return { quantity: round_(grams), unit: isMass ? 'g' : 'ml', grams: grams };
    }
  }

  // Generic foods: typical-size table. Cooked vs raw comes from the
  // description (or the search words if the description doesn't say).
  var q = String(query || '').toLowerCase();
  var cooked = COOKED_WORDS.test(desc) || (!/\braw\b/.test(desc) && COOKED_WORDS.test(q));

  for (var i = 0; i < HOUSEHOLD.length; i++) {
    var row = HOUSEHOLD[i];
    if (!row[0].test(desc)) continue;
    var g = cooked && row[4] !== undefined ? row[4] : row[3];
    var unit = row[2];
    // Volume measures are self-explanatory; counted things get a "typical" note.
    if (!/^(cups?|tbsp|tsp)\b/.test(unit)) {
      unit += ' (typical, ~' + g + ' g)';
    }
    return { quantity: row[1], unit: unit, grams: g };
  }
  return null;
}

// "1 CUP", "2 TBSP", "1/2 cup", "3 slices" -> { quantity, unit }
function parseHousehold_(text) {
  var m = String(text || '').trim().toLowerCase().match(/^(\d+\s+\d\/\d|\d+\/\d+|\d*\.?\d+)\s*(.*)$/);
  if (!m || !m[2]) return null;
  var qty;
  if (m[1].indexOf('/') !== -1) {
    var parts = m[1].split(/\s+/);
    var frac = parts[parts.length - 1].split('/');
    qty = (parts.length === 2 ? Number(parts[0]) : 0) + Number(frac[0]) / Number(frac[1]);
  } else {
    qty = Number(m[1]);
  }
  if (!(qty > 0)) return null;
  return { quantity: round_(qty), unit: m[2].trim() };
}

function nutrientValue_(nutrients, ids) {
  for (var i = 0; i < ids.length; i++) {
    for (var j = 0; j < nutrients.length; j++) {
      if (nutrients[j].nutrientId === ids[i] && nutrients[j].value !== null && nutrients[j].value !== undefined) {
        return nutrients[j].value;
      }
    }
  }
  return null;
}

// USDA branded entries are often ALL CAPS; make them readable.
function tidyName_(text) {
  text = String(text).trim();
  if (!text || text !== text.toUpperCase()) return text;
  return text.toLowerCase().replace(/\b[a-z]/g, function (c) {
    return c.toUpperCase();
  });
}

function round_(n) {
  return Math.round(n * 10) / 10;
}

// ---------- Convert existing gram-based foods ----------

// Rewrites rows in the Foods tab that are listed in g or ml (e.g. "100 g") to
// a typical household serving, rescaling calories and macros to match. Rows
// with a brand are left alone, because the typical-size table is for generic
// foods and a branded label serving is better found by looking the food up.
function convertGramFoods() {
  var foods = ensureSheet_(FOODS_SHEET, FOODS_HEADER);
  var last = foods.getLastRow();
  if (last < 2) {
    SpreadsheetApp.getUi().alert('The Foods tab is empty. Paste your foods in first.');
    return;
  }

  var range = foods.getRange(2, 1, last - 1, FOODS_HEADER.length);
  var rows = range.getValues();
  var converted = 0;
  var skippedBrand = 0;
  var unmatched = [];

  rows.forEach(function (row) {
    var qty = Number(row[2]);
    var unit = String(row[3]).trim().toLowerCase();
    if (!(qty > 0) || (unit !== 'g' && unit !== 'ml')) return; // already household

    if (String(row[1]).trim()) {
      skippedBrand++;
      return;
    }

    var serving = householdServing_({ description: String(row[0]), dataType: 'Generic' }, '');
    if (!serving) {
      unmatched.push(String(row[0]));
      return;
    }

    var factor = serving.grams / qty; // new serving as a multiple of the old one
    row[2] = serving.quantity;
    row[3] = serving.unit;
    for (var c = 4; c < 9; c++) row[c] = round_((Number(row[c]) || 0) * factor);
    converted++;
  });

  range.setValues(rows);

  var summary = 'Converted ' + converted + ' food' + (converted === 1 ? '' : 's') + '.';
  if (skippedBrand) summary += '\nLeft ' + skippedBrand + ' branded food(s) as they were.';
  if (unmatched.length) {
    summary +=
      '\n\nNo typical serving known for ' + unmatched.length + ' (still in grams):\n' +
      unmatched.slice(0, 15).join('\n') +
      (unmatched.length > 15 ? '\n...and ' + (unmatched.length - 15) + ' more' : '') +
      '\n\nEdit those by hand, or add a line for them to the HOUSEHOLD list in the script.';
  }
  SpreadsheetApp.getUi().alert(summary);
}

// ---------- Add to Foods ----------

function addCheckedToFoods() {
  var results = ensureSheet_(RESULTS_SHEET, RESULTS_HEADER);
  var foods = ensureSheet_(FOODS_SHEET, FOODS_HEADER);

  var lastRow = results.getLastRow();
  if (lastRow < 2) {
    SpreadsheetApp.getUi().alert('Nothing in Results yet. Run Look up foods first.');
    return;
  }

  var data = results.getRange(2, 1, lastRow - 1, RESULTS_HEADER.length).getValues();

  // Existing foods, so re-adding doesn't create duplicates (same rule as the app:
  // name + brand, ignoring case).
  var seen = {};
  var foodsLast = foods.getLastRow();
  if (foodsLast >= 2) {
    foods
      .getRange(2, 1, foodsLast - 1, 2)
      .getValues()
      .forEach(function (r) {
        seen[foodKey_(r[0], r[1])] = true;
      });
  }

  var toAppend = [];
  var rowsToDelete = [];
  var skipped = 0;

  data.forEach(function (row, i) {
    if (row[0] !== true) return;
    var foodRow = row.slice(4); // name .. fat_g
    var key = foodKey_(foodRow[0], foodRow[1]);
    rowsToDelete.push(i + 2);
    if (seen[key]) {
      skipped++;
      return;
    }
    seen[key] = true;
    toAppend.push(foodRow);
  });

  if (!rowsToDelete.length) {
    SpreadsheetApp.getUi().alert('Tick the "add" box on the results you want first.');
    return;
  }

  if (toAppend.length) {
    foods.getRange(foods.getLastRow() + 1, 1, toAppend.length, FOODS_HEADER.length).setValues(toAppend);
  }

  // Remove handled rows from Results (bottom-up so row numbers stay valid).
  rowsToDelete.reverse().forEach(function (r) {
    results.deleteRow(r);
  });

  SpreadsheetApp.getActiveSpreadsheet().toast(
    'Added ' + toAppend.length + (skipped ? ', skipped ' + skipped + ' already in Foods' : ''),
    'Foods tools',
    6
  );
}

function foodKey_(name, brand) {
  return String(name).trim().toLowerCase() + '|' + String(brand || '').trim().toLowerCase();
}


// ---------- Web app: search from the tracker ----------
//
// GET <web app url>?q=chicken+street+taco[&token=...]
// -> { ok: true, results: [ { name, brand, quantity, unit, calories,
//      protein_g, carbs_g, fiber_g, fat_g, source, estimate, note } ] }
//
// Sources, in order: USDA (generic and branded foods), then, when USDA has
// nothing, a looser USDA search for the closest generic match, then Open Food
// Facts (packaged foods, no key needed). Closest matches are flagged as
// estimates so the app can say so.

var CACHE_SECONDS = 6 * 60 * 60;

function doGet(e) {
  var params = (e && e.parameter) || {};
  try {
    var token = PropertiesService.getScriptProperties().getProperty('SEARCH_TOKEN');
    if (token && params.token !== token) return json_({ ok: false, error: 'Wrong or missing token.' });

    var query = String(params.q || '').trim();
    if (query.length < 2) return json_({ ok: false, error: 'Type at least 2 letters.' });
    if (query.length > 100) query = query.slice(0, 100);

    var cache = CacheService.getScriptCache();
    var cacheKey = 'q:' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, query.toLowerCase()));
    var cached = cache.get(cacheKey);
    if (cached) return ContentService.createTextOutput(cached).setMimeType(ContentService.MimeType.JSON);

    var results = webSearch_(query);
    var text = JSON.stringify({ ok: true, results: results });
    if (text.length < 90000) cache.put(cacheKey, text, CACHE_SECONDS);
    return ContentService.createTextOutput(text).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return json_({ ok: false, error: String(err.message || err) });
  }
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function webSearch_(query) {
  var key = PropertiesService.getScriptProperties().getProperty('USDA_API_KEY');
  var results = [];

  if (key) {
    results = usdaResults_(query, query, key, false);

    // Nothing found: drop leading words one at a time ("Superica chicken
    // street taco" -> "chicken street taco" -> "street taco") and flag the
    // matches as closest-generic estimates.
    var words = query.split(/\s+/);
    for (var drop = 1; !results.length && drop <= 2 && words.length - drop >= 2; drop++) {
      var looser = words.slice(drop).join(' ');
      results = usdaResults_(looser, query, key, true);
    }
  }

  if (results.length < 3) {
    try {
      results = results.concat(openFoodFactsResults_(query)).slice(0, RESULTS_PER_SEARCH + 4);
    } catch (err) {
      // Open Food Facts is a bonus; ignore its failures.
    }
  }
  return results;
}

function usdaResults_(searchText, originalQuery, key, estimate) {
  return searchUsda_(searchText, key).map(function (food) {
    var row = foodToResultRow_(originalQuery, food);
    // row: [add, search, fdc_id, type, name, brand, quantity, unit, cal, protein, carbs, fiber, fat]
    return {
      name: row[4],
      brand: row[5],
      quantity: row[6],
      unit: row[7],
      calories: row[8],
      protein_g: row[9],
      carbs_g: row[10],
      fiber_g: row[11],
      fat_g: row[12],
      source: 'USDA ' + row[3],
      estimate: !!estimate,
      note: estimate ? 'Closest match for "' + searchText + '" (no exact result for "' + originalQuery + '")' : '',
    };
  });
}

function openFoodFactsResults_(query) {
  var url =
    'https://world.openfoodfacts.org/cgi/search.pl?search_simple=1&action=process&json=1&page_size=6' +
    '&fields=product_name,brands,serving_size,serving_quantity,nutriments' +
    '&search_terms=' + encodeURIComponent(query);
  var response = UrlFetchApp.fetch(url, {
    headers: { 'User-Agent': 'DonsMacroTracker/1.0 (personal food tracker)' },
    muteHttpExceptions: true,
  });
  if (response.getResponseCode() !== 200) return [];
  var products = (JSON.parse(response.getContentText()).products || []);

  var out = [];
  products.forEach(function (p) {
    var n = p.nutriments || {};
    var name = String(p.product_name || '').trim();
    if (!name) return;
    var servingG = Number(p.serving_quantity) || 0;
    var perServing = servingG > 0 && n['energy-kcal_serving'] !== undefined;
    var pick = function (field) {
      var v = perServing ? n[field + '_serving'] : n[field + '_100g'];
      return round_(Number(v) || 0);
    };
    var kcal = pick('energy-kcal');
    if (!kcal) return; // no usable calories
    out.push({
      name: name,
      brand: String(p.brands || '').split(',')[0].trim(),
      quantity: perServing ? 1 : 100,
      unit: perServing ? 'serving (' + (p.serving_size || servingG + ' g') + ')' : 'g',
      calories: kcal,
      protein_g: pick('proteins'),
      carbs_g: pick('carbohydrates'),
      fiber_g: pick('fiber'),
      fat_g: pick('fat'),
      source: 'Open Food Facts',
      estimate: false,
      note: '',
    });
  });
  return out;
}
