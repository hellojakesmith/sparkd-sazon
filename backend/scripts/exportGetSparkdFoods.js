require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const GetSparkdFood = require('../src/models/GetSparkdFood');

const COLUMNS = [
  'gsId',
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
  'barcode',
  'barcodeIdentifiers',
  'isActive',
  'createdAt',
  'updatedAt',
];

function csvEscape(value) {
  if (value === null || value === undefined) return '';
  let str;
  if (Array.isArray(value)) {
    str = value.join('; ');
  } else if (value instanceof Date) {
    str = value.toISOString();
  } else {
    str = String(value);
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function rowToCsv(food) {
  return COLUMNS.map((col) => csvEscape(food[col])).join(',');
}

async function run() {
  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI is required');
  }

  const outputPath = path.resolve(
    process.argv[2] || path.join(__dirname, 'getsparkdfoods.csv')
  );

  await mongoose.connect(process.env.MONGODB_URI);
  console.log('Connected to MongoDB');

  const foods = await GetSparkdFood.find({}).sort({ name: 1 }).lean();
  console.log(`Found ${foods.length} GetSparkd foods`);

  const lines = [COLUMNS.join(',')];
  for (const food of foods) {
    lines.push(rowToCsv(food));
  }

  fs.writeFileSync(outputPath, lines.join('\n') + '\n', 'utf8');
  console.log(`Wrote ${foods.length} rows to ${outputPath}`);

  await mongoose.disconnect();
}

run().catch(async (err) => {
  console.error('Export failed:', err);
  try {
    await mongoose.disconnect();
  } catch (_) {
    // ignore disconnect errors during failure
  }
  process.exit(1);
});
