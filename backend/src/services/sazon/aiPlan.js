/**
 * "Plan My Day" AI chooser. The model ONLY picks recipe IDs from real
 * published candidates the server sends it; portions/macros are the
 * deterministic engine's. Every ID is validated server-side, duplicates
 * and ineligible picks are repaired from the ranked list, and any AI
 * failure falls back to a deterministic varied pick (labeled fallback).
 */
const crypto = require('crypto');

let testChooser = null;
const _setTestChooser = (fn) => { testChooser = fn; };

/** Deterministic varied pick: date+nonce+slot hash into the top fits. */
function fallbackPick(candidates, seed, used) {
  const pool = candidates.filter((c) => !used.has(c.id)).slice(0, 5);
  const list = pool.length ? pool : candidates.slice(0, 5);
  if (!list.length) return null;
  const h = crypto.createHash('sha256').update(seed).digest();
  return list[h[0] % list.length];
}

/** Validate/repair AI picks: real IDs only, eligible slot, no duplicates. */
function validatePicks(picks, slots, seedBase) {
  const used = new Set();
  const out = new Map();
  const bySlot = new Map((Array.isArray(picks) ? picks : []).map((p) => [p?.slotId, p?.recipeId]));
  for (const slot of slots) {
    const wanted = slot.candidates.find((c) => c.id === bySlot.get(slot.id) && !used.has(c.id));
    const pick = wanted || fallbackPick(slot.candidates, `${seedBase}:${slot.id}`, used);
    if (pick) { used.add(pick.id); out.set(slot.id, pick); }
  }
  return out;
}

async function chooseWithAI({ date, nonce, targets, guidance, slots, recentNames }) {
  if (testChooser) return testChooser({ date, nonce, targets, guidance, slots, recentNames });
  const { generateText, jsonSchema } = require('ai');
  const { getModel } = require('../ai/provider');
  const menu = slots.map((s) => ({
    slotId: s.id, meal: s.label, budget: s.budget,
    candidates: s.candidates.map((c) => ({
      recipeId: c.id, name: c.name, macros: c.macros, fitScore: c.fit?.score,
    })),
  }));
  const { toolCalls } = await generateText({
    model: getModel('fast'),
    maxOutputTokens: 600,
    temperature: 0.9,
    abortSignal: AbortSignal.timeout(20000),
    system: `You plan one day of eating for Spark'd Sazon from Diana's real menu.
Pick exactly ONE recipeId per slot, only from that slot's candidates. Never invent a dish or an ID.
Make the day feel like a real coach planned it: varied proteins and flavors across meals, no dish repeated, breakfast like breakfast, snacks light. Portions are already scaled to the client — prefer good fitScore, but variety and appetite appeal matter more than a point or two.
Date: ${date}. Variation key: ${nonce || date} — a different key should produce a noticeably different day.
${recentNames?.length ? `Recently eaten, avoid repeating: ${recentNames.join(', ')}.` : ''}
${guidance?.headline ? `Today's macro watch-out: ${guidance.headline} ${guidance.detail}` : ''}
Daily targets: ${JSON.stringify(targets)}.`,
    tools: {
      plan_day: {
        description: 'The chosen recipe for every slot',
        inputSchema: jsonSchema({
          type: 'object', required: ['picks'],
          properties: { picks: { type: 'array', items: {
            type: 'object', required: ['slotId', 'recipeId'],
            properties: { slotId: { type: 'string' }, recipeId: { type: 'string' } },
          } } },
        }),
      },
    },
    toolChoice: 'required',
    prompt: JSON.stringify(menu),
  });
  const picks = toolCalls?.[0]?.input?.picks;
  if (!Array.isArray(picks) || !picks.length) throw new Error('AI returned no picks');
  return picks;
}

module.exports = { chooseWithAI, validatePicks, fallbackPick, _setTestChooser };
