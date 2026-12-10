/**
 * Seed script: Daily Food Dataset → MongoDB
 *
 * Usage:
 *   node backend/src/seeds/seedDailyFoodDataset.js /path/to/daily_food_nutrition_dataset.csv
 *
 * The CSV is not in this repo. Reads argv[2] or DAILY_FOOD_CSV and
 * upserts all rows into the DailyFoodDataset collection. Safe to re-run.
 */

require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });

const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const DailyFoodDataset = require('../models/DailyFoodDataset');

const CSV_PATH = process.argv[2] || process.env.DAILY_FOOD_CSV;
if (!CSV_PATH) { console.error('Pass the dataset CSV path or set DAILY_FOOD_CSV.'); process.exit(1); }

// ── CSV Parser ────────────────────────────────────────────────────────────────

/**
 * Parse a single CSV row, respecting double-quoted fields that may contain commas.
 * Returns an array of field strings.
 */
function parseCSVRow(line) {
  const fields = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];

    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        // Escaped quote inside quoted field
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      fields.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }

  fields.push(current.trim());
  return fields;
}

/**
 * Parse a full CSV text string. Row 1 is the header.
 * Returns { headers: string[], rows: string[][] }
 */
function parseCSV(text) {
  const lines = text.split('\n').filter((l) => l.trim() !== '');
  if (lines.length === 0) return { headers: [], rows: [] };

  const headers = parseCSVRow(lines[0]);
  const rows = lines.slice(1).map((line) => parseCSVRow(line));
  return { headers, rows };
}

// ── Slug / dsId Generation ────────────────────────────────────────────────────

const slugsSeen = new Map();

function slugify(name) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

function generateDsId(name) {
  const base = 'ds-' + slugify(name);
  const count = slugsSeen.get(base) || 0;
  slugsSeen.set(base, count + 1);

  if (count === 0) return base;
  return `${base}-${count + 1}`;
}

// ── Serving Size Parser ───────────────────────────────────────────────────────

/**
 * Extract serving info from the food name.
 * Looks for the last parenthetical group, e.g. "(2 large)", "(1 cup cooked)", "(4oz)".
 * Returns { servingSize, servingUnit, servingNote }.
 */
function parseServing(foodName) {
  // Match the last (...) in the name
  const parenMatch = foodName.match(/\(([^)]+)\)[^(]*$/);

  if (!parenMatch) {
    return { servingSize: 1, servingUnit: 'serving', servingNote: '' };
  }

  const inner = parenMatch[1].trim();
  const servingNote = inner;

  // Check if it starts with a number (integer or decimal), optionally followed by a unit
  const numMatch = inner.match(/^(\d+(?:\.\d+)?)\s*(.*)/);

  if (numMatch) {
    const servingSize = parseFloat(numMatch[1]);
    const servingUnit = numMatch[2].trim() || 'serving';
    return { servingSize, servingUnit, servingNote };
  }

  // No leading number (e.g. "black", "plain") — use defaults
  return { servingSize: 1, servingUnit: 'serving', servingNote };
}

// ── Main ──────────────────────────────────────────────────────────────────────

async function main() {
  // Connect to MongoDB
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('✅  Connected to MongoDB');

  // Read and parse CSV
  const csvText = fs.readFileSync(CSV_PATH, 'utf8');
  const { headers, rows } = parseCSV(csvText);

  // Build a header → index map for resilient column access
  const col = {};
  headers.forEach((h, i) => {
    col[h.trim()] = i;
  });

  const total = rows.length;
  console.log(`Seeding ${total} foods...`);

  let upserted = 0;
  let failed = 0;

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];

    try {
      const foodName = row[col['Food_Item']] || '';
      const category = (row[col['Category']] || '').trim();

      const dsId = generateDsId(foodName);
      const { servingSize, servingUnit, servingNote } = parseServing(foodName);

      const doc = {
        dsId,
        name: foodName,
        brand: 'Daily Foods Dataset',
        category,
        aliases: category ? [category] : [],
        calories: parseFloat(row[col['Calories (kcal)']]) || 0,
        protein: parseFloat(row[col['Protein (g)']]) || 0,
        carbs: parseFloat(row[col['Carbohydrates (g)']]) || 0,
        fat: parseFloat(row[col['Fat (g)']]) || 0,
        fiber: parseFloat(row[col['Fiber (g)']]) || 0,
        sugar: parseFloat(row[col['Sugars (g)']]) || 0,
        sodium: parseFloat(row[col['Sodium (mg)']]) || 0,
        servingSize,
        servingUnit,
        servingNote,
        source: 'daily_dataset',
        isActive: true,
      };

      await DailyFoodDataset.findOneAndUpdate(
        { dsId },
        { $set: doc },
        { upsert: true, new: true }
      );

      upserted++;
    } catch (err) {
      failed++;
      console.error(`  [ERROR] Row ${i + 1}: ${err.message}`);
    }

    // Progress log every 100 records
    if ((i + 1) % 100 === 0) {
      console.log(`  [${i + 1}/${total}] ...`);
    }
  }

  console.log(`✅  Done: ${upserted} upserted, ${failed} failed`);
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
