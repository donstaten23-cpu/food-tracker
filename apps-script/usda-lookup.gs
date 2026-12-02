/**
 * USDA FoodData Central lookup for the food tracker.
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

  // Default: per 100 g. Branded foods with a gram/ml serving size are
  // scaled to that serving, which is closer to how people log them.
  var quantity = 100;
  var unit = 'g';
  var servingUnit = String(food.servingSizeUnit || '').toLowerCase();
  if (
    food.dataType === 'Branded' &&
    food.servingSize > 0 &&
    (servingUnit === 'g' || servingUnit === 'grm' || servingUnit === 'ml' || servingUnit === 'mlt')
  ) {
    quantity = round_(food.servingSize);
    unit = servingUnit.charAt(0) === 'g' ? 'g' : 'ml';
  }
  var scale = quantity / 100;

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
