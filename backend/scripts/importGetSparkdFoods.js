require('../src/config/loadEnv');
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const GetSparkdFood = require('../src/models/GetSparkdFood');

// Columns supported on import. `gsId` is the upsert key.
// Required for new docs: gsId, name, calories, protein, carbs, fat, servingSize, servingUnit.
const NUMBER_FIELDS = new Set([
  'calories', 'protein', 'carbs', 'fat',
  'fiber', 'sugar', 'sodium', 'servingSize',
]);
const BOOLEAN_FIELDS = new Set(['isActive']);
const ARRAY_FIELDS = new Set(['aliases', 'barcodeIdentifiers']);
const STRING_FIELDS = new Set([
  'gsId', 'name', 'brand', 'servingUnit', 'servingNote',
  'source', 'barcode',
]);
// Ignored if present (managed by Mongo / not user-editable here)
const IGNORED_FIELDS = new Set(['createdAt', 'updatedAt', '_id', '__v', 'id']);

// ── CSV parser ───────────────────────────────────────────────────────────────
// RFC 4180–style: handles quoted fields, embedded quotes ("") and newlines.
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  let i = 0;
  // Strip BOM if present
  if (text.charCodeAt(0) === 0xfeff) i = 1;

  while (i < text.length) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i += 2; continue; }
        inQuotes = false; i += 1; continue;
      }
      field += ch; i += 1; continue;
    }
    if (ch === '"') { inQuotes = true; i += 1; continue; }
    if (ch === ',') { row.push(field); field = ''; i += 1; continue; }
    if (ch === '\r') { i += 1; continue; }
    if (ch === '\n') {
      row.push(field); rows.push(row);
      row = []; field = ''; i += 1; continue;
    }
    field += ch; i += 1;
  }
  // Final field/row (only push if non-empty to avoid trailing blank row)
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

function coerce(field, raw) {
  const v = (raw ?? '').trim();
  if (IGNORED_FIELDS.has(field)) return undefined;
  if (ARRAY_FIELDS.has(field)) {
    if (v === '') return [];
    return v.split(';').map((s) => s.trim()).filter(Boolean);
  }
  if (NUMBER_FIELDS.has(field)) {
    if (v === '') return undefined;
    const n = Number(v);
    if (Number.isNaN(n)) throw new Error(`Invalid number for "${field}": ${raw}`);
    return n;
  }
  if (BOOLEAN_FIELDS.has(field)) {
    if (v === '') return undefined;
    if (/^(true|1|yes|y)$/i.test(v)) return true;
    if (/^(false|0|no|n)$/i.test(v)) return false;
    throw new Error(`Invalid boolean for "${field}": ${raw}`);
  }
  if (STRING_FIELDS.has(field)) {
    if (field === 'barcode' && v === '') return null;
    return v;
  }
  // Unknown column — silently ignore so foreign columns don't break import
  return undefined;
}

function rowToDoc(headers, row) {
  const doc = {};
  headers.forEach((h, idx) => {
    const value = coerce(h, row[idx]);
    if (value !== undefined) doc[h] = value;
  });
  return doc;
}

async function run() {
  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI is required');
  }

  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const allowDuplicates = args.includes('--allow-duplicates');
  const inputArg = args.find((a) => !a.startsWith('--'));
  const inputPath = path.resolve(
    inputArg || path.join(__dirname, 'getsparkdfoods.csv')
  );
  if (!fs.existsSync(inputPath)) {
    throw new Error(`File not found: ${inputPath}`);
  }

  const text = fs.readFileSync(inputPath, 'utf8');
  const rows = parseCsv(text).filter((r) => r.some((c) => c && c.trim() !== ''));
  if (rows.length < 2) {
    throw new Error('CSV must include a header row and at least one data row');
  }

  const headers = rows[0].map((h) => h.trim());
  if (!headers.includes('gsId')) {
    throw new Error('CSV must include a "gsId" column (used as the upsert key)');
  }
  const dataRows = rows.slice(1);

  await mongoose.connect(process.env.MONGODB_URI);
  console.log(`Connected to MongoDB${dryRun ? ' (DRY RUN — no writes)' : ''}`);
  console.log(`Parsing ${dataRows.length} rows from ${inputPath}`);

  let created = 0, updated = 0, skipped = 0, failed = 0;
  const errors = [];

  // Track names/barcodes seen within THIS CSV so two new rows that collide
  // with each other are caught even before any DB lookup.
  const seenNames = new Map();    // nameLower -> gsId
  const seenBarcodes = new Map(); // barcode   -> gsId

  for (let i = 0; i < dataRows.length; i++) {
    const lineNo = i + 2; // header is line 1
    let doc;
    try {
      doc = rowToDoc(headers, dataRows[i]);
    } catch (err) {
      failed += 1; errors.push(`Line ${lineNo}: ${err.message}`); continue;
    }

    const gsId = doc.gsId;
    if (!gsId) {
      skipped += 1; errors.push(`Line ${lineNo}: missing gsId`); continue;
    }
    delete doc.gsId; // not part of $set body — used in filter

    if (Object.keys(doc).length === 0) {
      skipped += 1; continue;
    }

    try {
      const existing = await GetSparkdFood.findOne({ gsId }).lean();

      // Duplicate guard — only relevant when creating a NEW food.
      // (Updating an existing gsId is fine even if the name matches itself.)
      if (!existing && !allowDuplicates) {
        const nameLower = (doc.name || '').toLowerCase().trim();
        const barcode = doc.barcode || null;
        const collisions = [];

        if (nameLower) {
          if (seenNames.has(nameLower) && seenNames.get(nameLower) !== gsId) {
            collisions.push(`name "${doc.name}" already used by gsId="${seenNames.get(nameLower)}" earlier in this CSV`);
          } else {
            const dbHit = await GetSparkdFood.findOne({
              name: new RegExp(`^${nameLower.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
              gsId: { $ne: gsId },
            }).select('gsId name').lean();
            if (dbHit) collisions.push(`name "${doc.name}" already exists as gsId="${dbHit.gsId}"`);
          }
        }
        if (barcode) {
          if (seenBarcodes.has(barcode) && seenBarcodes.get(barcode) !== gsId) {
            collisions.push(`barcode "${barcode}" already used by gsId="${seenBarcodes.get(barcode)}" earlier in this CSV`);
          } else {
            const dbHit = await GetSparkdFood.findOne({
              barcode,
              gsId: { $ne: gsId },
            }).select('gsId').lean();
            if (dbHit) collisions.push(`barcode "${barcode}" already exists as gsId="${dbHit.gsId}"`);
          }
        }

        if (collisions.length) {
          skipped += 1;
          errors.push(`Line ${lineNo} (gsId=${gsId}): possible duplicate — ${collisions.join('; ')}. Use --allow-duplicates to override.`);
          continue;
        }
      }

      if (dryRun) {
        if (existing) updated += 1; else created += 1;
      } else if (existing) {
        await GetSparkdFood.updateOne({ gsId }, { $set: doc }, { runValidators: true });
        updated += 1;
      } else {
        await GetSparkdFood.create({ gsId, ...doc });
        created += 1;
      }

      if (doc.name) seenNames.set(doc.name.toLowerCase().trim(), gsId);
      if (doc.barcode) seenBarcodes.set(doc.barcode, gsId);
    } catch (err) {
      failed += 1; errors.push(`Line ${lineNo} (gsId=${gsId}): ${err.message}`);
    }
  }

  console.log('───────────────────────────────────────');
  console.log(`Created: ${created}`);
  console.log(`Updated: ${updated}`);
  console.log(`Skipped: ${skipped}`);
  console.log(`Failed:  ${failed}`);
  if (errors.length) {
    console.log('\nErrors:');
    errors.slice(0, 50).forEach((e) => console.log(`  ${e}`));
    if (errors.length > 50) console.log(`  ...and ${errors.length - 50} more`);
  }

  await mongoose.disconnect();
  if (failed > 0) process.exit(1);
}

run().catch(async (err) => {
  console.error('Import failed:', err);
  try {
    await mongoose.disconnect();
  } catch (_) {
    // ignore disconnect errors during failure
  }
  process.exit(1);
});
