#!/usr/bin/env node
/**
 * Dump the in-code GETSPARKD_FOODS array (src/data/getsparkdFoods.js) to disk.
 *
 * No DB connection required — this is the source-of-truth list used by the
 * AI prompts, the seeder, and the macro resolver. Use it when you want to
 * share, diff, or import the food list without spinning up MongoDB.
 *
 * Usage:
 *   node scripts/dumpGetSparkdFoods.js                  → writes JSON to scripts/getsparkdfoods.json
 *   node scripts/dumpGetSparkdFoods.js out.json         → writes JSON to ./out.json
 *   node scripts/dumpGetSparkdFoods.js out.csv          → writes CSV to ./out.csv (auto-detected by extension)
 *   node scripts/dumpGetSparkdFoods.js --format=csv     → writes CSV to default path
 *   node scripts/dumpGetSparkdFoods.js --pretty         → pretty-print JSON (default: 2-space indent)
 */

const fs = require('fs');
const path = require('path');
const { GETSPARKD_FOODS } = require('../src/data/getsparkdFoods');

const COLUMNS = [
  'id',
  'name',
  'brand',
  'aliases',
  'calories',
  'protein',
  'carbs',
  'fat',
  'fiber',
  'sugar',
  'sodium',
  'servingSize',
  'servingUnit',
  'servingNote',
  'source',
];

function parseArgs(argv) {
  const args = { positional: [], flags: {} };
  for (const a of argv) {
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      if (eq === -1) args.flags[a.slice(2)] = true;
      else args.flags[a.slice(2, eq)] = a.slice(eq + 1);
    } else {
      args.positional.push(a);
    }
  }
  return args;
}

function csvEscape(value) {
  if (value === null || value === undefined) return '';
  const str = Array.isArray(value) ? value.join('; ') : String(value);
  if (/[",\n\r]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
  return str;
}

function toCsv(foods) {
  const lines = [COLUMNS.join(',')];
  for (const food of foods) {
    lines.push(COLUMNS.map((col) => csvEscape(food[col])).join(','));
  }
  return lines.join('\n') + '\n';
}

function toJson(foods, { pretty }) {
  return JSON.stringify(foods, null, pretty ? 2 : 0) + '\n';
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const explicitPath = args.positional[0];
  const explicitFormat = args.flags.format;

  // Determine format
  let format;
  if (explicitFormat) {
    format = explicitFormat.toLowerCase();
  } else if (explicitPath && /\.csv$/i.test(explicitPath)) {
    format = 'csv';
  } else if (explicitPath && /\.json$/i.test(explicitPath)) {
    format = 'json';
  } else {
    format = 'json';
  }

  if (format !== 'json' && format !== 'csv') {
    console.error(`Unsupported format: ${format}. Use json or csv.`);
    process.exit(1);
  }

  // Determine output path
  const defaultName = format === 'csv' ? 'getsparkdfoods.csv' : 'getsparkdfoods.json';
  const outputPath = path.resolve(explicitPath || path.join(__dirname, defaultName));

  const foods = [...GETSPARKD_FOODS].sort((a, b) => a.name.localeCompare(b.name));
  const body = format === 'csv'
    ? toCsv(foods)
    : toJson(foods, { pretty: args.flags.pretty !== 'false' });

  fs.writeFileSync(outputPath, body, 'utf8');
  console.log(`Wrote ${foods.length} foods (${format.toUpperCase()}) → ${outputPath}`);
}

try {
  main();
} catch (err) {
  console.error('Dump failed:', err);
  process.exit(1);
}
