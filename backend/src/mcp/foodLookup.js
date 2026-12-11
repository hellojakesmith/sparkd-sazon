/**
 * Branded-food label lookup for Diana's Claude: the app database first,
 * then Open Food Facts (no key) and USDA FoodData Central branded foods
 * (only when a key env exists), so "my 60-calorie H-E-B buns" does not
 * bounce straight back to Diana as "send me the label".
 *
 * Honesty rules, same as foods.js: only values a source actually states
 * are returned. Per-serving numbers come from the source's per-serving
 * fields, or plain arithmetic from its per-100g fields and stated serving
 * grams (flagged as such); with no stated serving the label stays per
 * 100 g. Missing macros are named, never estimated. Crowd-sourced Open
 * Food Facts data is a candidate for Diana's quick yes, not a fact the
 * tool writes by itself — this module never writes anything.
 */
const GetSparkdFood = require('../models/GetSparkdFood');
const { presentFood } = require('./foods');
const { invalid } = require('./errors');

const OFF_BASE = 'https://world.openfoodfacts.org';
const USDA_BASE = 'https://api.nal.usda.gov/fdc/v1';
const TIMEOUT_MS = 6000;
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const CACHE_MAX = 200;
const LABEL_FIELDS = ['calories', 'protein', 'carbs', 'fat'];
// Per-process cache (serverless: per warm instance). Labels change rarely;
// a restart clears it. Only external answers are cached, never the app DB.
const cache = new Map();

const num = (v) => (v === undefined || v === null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const round1 = (v) => (v === null ? null : Math.round(v * 10) / 10);
const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

async function fetchJson(fetchImpl, url, { timeoutMs = TIMEOUT_MS, headers = {} } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json', 'User-Agent': 'SparkdSazon/1.0 (coach recipe tool)', ...headers },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

/** One candidate shape for every source, with a create_food-ready label. */
function candidate({ source, sourceUrl, name, brand, barcode, label, servingNote, basis, packageQuantity }) {
  const missing = LABEL_FIELDS.filter((k) => label[k] === null || label[k] === undefined);
  const clean = Object.fromEntries(Object.entries(label).filter(([, v]) => v !== null && v !== undefined));
  return {
    source, sourceUrl: sourceUrl || null,
    name: String(name || '').trim(), brand: String(brand || '').trim(),
    barcode: barcode || null,
    complete: !missing.length,
    ...(missing.length ? { missing } : {}),
    labelBasis: basis,
    ...(packageQuantity ? { packageQuantity } : {}),
    // Ready to pass to create_ingredient/create_food (or inline in
    // add_recipe) once Diana says yes — nothing here is written yet.
    suggestedFood: {
      name: String(name || '').trim(),
      ...(String(brand || '').trim() ? { brand: String(brand).trim() } : {}),
      ...clean,
      ...(servingNote ? { servingNote } : {}),
      ...(barcode ? { barcode: String(barcode) } : {}),
    },
  };
}

// ── Open Food Facts ─────────────────────────────────────────────────────────

const OFF_FIELDS = 'code,product_name,brands,serving_size,serving_quantity,nutriments,quantity';

function offCandidate(p) {
  const n = p.nutriments || {};
  const servingGrams = num(p.serving_quantity);
  const per = (key, suffix) => num(n[`${key}${suffix}`]);
  const keys = {
    calories: 'energy-kcal', protein: 'proteins', carbs: 'carbohydrates',
    fat: 'fat', fiber: 'fiber', sugar: 'sugars',
  };
  let label = {}; let basis;
  if (Object.values(keys).some((k) => per(k, '_serving') !== null) && servingGrams) {
    basis = 'Open Food Facts per-serving label';
    for (const [field, k] of Object.entries(keys)) label[field] = round1(per(k, '_serving'));
    label.sodium = per('sodium', '_serving') === null ? null : Math.round(per('sodium', '_serving') * 1000);
    label.servingSize = servingGrams; label.servingUnit = 'g';
  } else if (servingGrams) {
    // Arithmetic on the source's own numbers, said out loud — not an estimate.
    basis = `Open Food Facts per-100g values scaled to its stated ${servingGrams} g serving`;
    for (const [field, k] of Object.entries(keys)) {
      const v = per(k, '_100g');
      label[field] = v === null ? null : round1((v * servingGrams) / 100);
    }
    label.sodium = per('sodium', '_100g') === null ? null : Math.round(per('sodium', '_100g') * servingGrams * 10);
    label.servingSize = servingGrams; label.servingUnit = 'g';
  } else {
    basis = 'Open Food Facts per-100g values (no serving stated)';
    for (const [field, k] of Object.entries(keys)) label[field] = round1(per(k, '_100g'));
    label.sodium = per('sodium', '_100g') === null ? null : Math.round(per('sodium', '_100g') * 1000);
    label.servingSize = 100; label.servingUnit = 'g';
  }
  if (LABEL_FIELDS.every((k) => !label[k])) return null; // no label, or a crowd-sourced all-zero one
  return candidate({
    source: 'open_food_facts',
    sourceUrl: p.code ? `${OFF_BASE}/product/${p.code}` : null,
    name: p.product_name, brand: String(p.brands || '').split(',')[0],
    barcode: p.code || null, label, basis,
    servingNote: p.serving_size ? `label serving: ${p.serving_size}` : '',
    packageQuantity: p.quantity || null,
  });
}

async function lookupOff({ query, barcode, limit, fallbackQueries = [] }, fetchImpl) {
  if (barcode) {
    const data = await fetchJson(fetchImpl,
      `${OFF_BASE}/api/v2/product/${encodeURIComponent(barcode)}.json?fields=${OFF_FIELDS}`);
    const found = data?.status === 1 && data.product ? offCandidate(data.product) : null;
    return found ? [found] : [];
  }
  // OFF search is strict (every word must hit) and occasionally 503s:
  // one retry, then the caller's shorter wordings, first non-empty wins.
  let lastError = null; let answered = false;
  for (const terms of [...new Set([query, ...fallbackQueries].filter(Boolean))]) {
    const params = new URLSearchParams({
      search_terms: terms, search_simple: '1', action: 'process', json: '1',
      page_size: String(Math.max(limit, 10)), fields: OFF_FIELDS,
    });
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const data = await fetchJson(fetchImpl, `${OFF_BASE}/cgi/search.pl?${params}`);
        answered = true;
        const found = (data?.products || []).map(offCandidate).filter(Boolean);
        if (found.length) return found;
        break;
      } catch (err) {
        lastError = err;
        if (!/HTTP 5/.test(err.message)) break;
        await new Promise((r) => setTimeout(r, 400));
      }
    }
  }
  if (lastError && !answered) throw lastError;
  return [];
}

// ── USDA FoodData Central (branded; key optional) ───────────────────────────

const usdaKey = () => process.env.USDA_FDC_API_KEY || process.env.FDC_API_KEY || process.env.USDA_API_KEY || null;
const USDA_NUTRIENTS = { calories: 1008, protein: 1003, carbs: 1005, fat: 1004, fiber: 1079, sugar: 2000, sodium: 1093 };
const USDA_LABEL = { calories: 'calories', protein: 'protein', carbs: 'carbohydrates', fat: 'fat', fiber: 'fiber', sugar: 'sugars', sodium: 'sodium' };

function usdaCandidate(f) {
  const servingSize = num(f.servingSize);
  const servingUnit = String(f.servingSizeUnit || '').toLowerCase();
  let label = {}; let basis;
  const stated = f.labelNutrients || {};
  if (Object.values(USDA_LABEL).some((k) => num(stated[k]?.value) !== null) && servingSize && servingUnit) {
    basis = 'USDA branded label, per stated serving';
    for (const [field, k] of Object.entries(USDA_LABEL)) label[field] = round1(num(stated[k]?.value));
    label.servingSize = servingSize; label.servingUnit = servingUnit === 'grm' ? 'g' : servingUnit;
  } else {
    const per100 = {};
    for (const [field, id] of Object.entries(USDA_NUTRIENTS)) {
      per100[field] = num((f.foodNutrients || []).find((n) => n.nutrientId === id)?.value);
    }
    if (servingSize && ['g', 'grm'].includes(servingUnit)) {
      basis = `USDA per-100g values scaled to its stated ${servingSize} g serving`;
      for (const [k, v] of Object.entries(per100)) label[k] = v === null ? null : round1((v * servingSize) / 100);
      label.servingSize = servingSize; label.servingUnit = 'g';
    } else {
      // An ml serving is not scaled from per-100g: density is not stated.
      basis = 'USDA per-100g values (no gram serving stated)';
      label = Object.fromEntries(Object.entries(per100).map(([k, v]) => [k, round1(v)]));
      label.servingSize = 100; label.servingUnit = 'g';
    }
  }
  if (LABEL_FIELDS.every((k) => label[k] === null)) return null;
  return candidate({
    source: 'usda_fdc',
    sourceUrl: f.fdcId ? `https://fdc.nal.usda.gov/food-details/${f.fdcId}/nutrients` : null,
    name: f.description, brand: f.brandName || f.brandOwner,
    barcode: f.gtinUpc || null, label, basis,
    servingNote: f.householdServingFullText ? `label serving: ${f.householdServingFullText}` : '',
  });
}

async function lookupUsda({ query, barcode, limit }, fetchImpl, key) {
  const params = new URLSearchParams({
    query: barcode || query, dataType: 'Branded', pageSize: String(Math.max(limit, 10)), api_key: key,
  });
  const data = await fetchJson(fetchImpl, `${USDA_BASE}/foods/search?${params}`);
  return (data?.foods || []).map(usdaCandidate).filter(Boolean);
}

// ── Rank, cache, combine ────────────────────────────────────────────────────

function rank(candidates, { query, barcode }) {
  const words = norm(query).split(' ').filter(Boolean);
  const score = (c) => {
    let s = c.complete ? 20 : 0;
    if (barcode && String(c.barcode || '').replace(/^0+/, '') === String(barcode).replace(/^0+/, '')) s += 100;
    const hay = norm(`${c.brand} ${c.name}`);
    s += words.filter((w) => hay.includes(w)).length * 10;
    return s;
  };
  return candidates
    .map((c) => ({ c, s: score(c) }))
    .sort((a, b) => b.s - a.s || a.c.name.localeCompare(b.c.name))
    .map(({ c }) => c);
}

/** External sources only (injectable fetch for tests). Never throws for a
 * source being down — its status is reported and the other source stands. */
async function lookupExternal({ query, barcode, limit = 5, fallbackQueries = [] }, { fetchImpl = globalThis.fetch, key = usdaKey() } = {}) {
  const cacheKey = barcode ? `barcode:${barcode}` : `name:${norm(query)}:${limit}`;
  const hit = cache.get(cacheKey);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return { ...hit.value, cached: true };

  const jobs = [['open_food_facts', lookupOff({ query, barcode, limit, fallbackQueries }, fetchImpl)]];
  if (key) jobs.push(['usda_fdc', lookupUsda({ query, barcode, limit }, fetchImpl, key)]);
  const settled = await Promise.allSettled(jobs.map(([, p]) => p));
  const sources = {};
  let candidates = [];
  settled.forEach((r, i) => {
    const name = jobs[i][0];
    if (r.status === 'fulfilled') { sources[name] = { ok: true, count: r.value.length }; candidates.push(...r.value); }
    else sources[name] = { ok: false, error: r.reason?.name === 'AbortError' ? `timed out after ${TIMEOUT_MS} ms` : String(r.reason?.message || 'unavailable') };
  });
  if (!key) sources.usda_fdc = { ok: false, skipped: 'no USDA key configured (USDA_FDC_API_KEY)' };
  // One row per barcode: the complete one wins.
  const byBarcode = new Map(); const rest = [];
  for (const c of rank(candidates, { query, barcode })) {
    if (!c.barcode) { rest.push(c); continue; }
    if (!byBarcode.has(String(c.barcode))) byBarcode.set(String(c.barcode), c);
  }
  candidates = rank([...byBarcode.values(), ...rest], { query, barcode }).slice(0, limit);
  const value = { candidates, sources, cached: false };
  // A total outage is not worth remembering for six hours.
  if (Object.values(sources).some((s) => s.ok)) {
    if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value);
    cache.set(cacheKey, { at: Date.now(), value });
  }
  return value;
}

/**
 * The tool: app database first (an exact barcode already here ends the
 * search), then the external labels. Writes nothing.
 */
async function lookupBrandedFood({ query, barcode, brand, limit = 5 } = {}, deps = {}) {
  const code = barcode ? String(barcode).replace(/[\s-]/g, '') : null;
  if (code && !/^\d{6,14}$/.test(code)) throw invalid(`barcode "${barcode}" is not a UPC/EAN (6-14 digits).`, { field: 'barcode' });
  const text = [brand, query].filter(Boolean).join(' ').trim();
  if (!code && !text) throw invalid('Give a barcode, or a product name (brand helps: "H-E-B low carb buns").', { field: 'query' });

  let inApp = [];
  if (code) {
    inApp = await GetSparkdFood.find({
      isActive: true, $or: [{ barcode: code }, { barcodeIdentifiers: code }],
    }).lean();
  } else {
    const words = norm(text).split(' ').filter((w) => w.length > 2);
    const foods = await GetSparkdFood.find({ isActive: true }).lean();
    inApp = foods
      .map((f) => ({ f, hits: words.filter((w) => norm(`${f.brand} ${f.name} ${(f.aliases || []).join(' ')}`).includes(w)).length }))
      .filter((x) => x.hits >= Math.max(1, Math.ceil(words.length / 2)))
      .sort((a, b) => b.hits - a.hits).slice(0, 5).map((x) => x.f);
  }
  const appMatches = inApp.map(presentFood);
  if (code && appMatches.length && !appMatches[0].nutritionIncomplete) {
    return {
      inApp: appMatches, candidates: [], sources: { app: { ok: true } },
      note: `Already in the app as "${appMatches[0].foodId}" — use that foodId, no outside lookup needed.`,
    };
  }
  const external = await lookupExternal({ query: text, barcode: code, limit }, deps);
  const complete = external.candidates.filter((c) => c.complete);
  return {
    inApp: appMatches,
    candidates: external.candidates,
    sources: external.sources,
    cached: external.cached,
    note: complete.length
      ? 'Show Diana the best match in one line (product, serving, calories/protein/total carbs/fat) and ask for a quick yes — Open Food Facts is crowd-sourced, so her yes matters. On yes, pass suggestedFood to create_ingredient or inline as the ingredient\'s food in add_recipe. If the servingNote says the label serving is a count (1 bun), you may set servingSize 1 and that unit instead of grams. Do not ask her for a label photo when a complete match fits.'
      : external.candidates.length
        ? 'Only incomplete labels came back (missing is named per candidate). Ask Diana just for the missing values or a label photo — or, if she wants to keep moving, create it with allowIncomplete=true and the serving: the recipe drafts fine and publishing stays blocked until the label is complete. Never estimate the missing macros.'
        : 'Not found in the app or the label databases. Now ask Diana for the label values or a label photo — or, if she only knows the calories and wants to keep moving, create it with allowIncomplete=true plus the serving (e.g. 60 cal, 1 bun): the recipe drafts fine and publishing stays blocked until protein/total carbs/fat are filled in with update_food. Never estimate macros.',
  };
}

module.exports = {
  lookupBrandedFood, lookupExternal,
  _internals: { lookupExternal, offCandidate, usdaCandidate, rank, cache, TIMEOUT_MS },
};
