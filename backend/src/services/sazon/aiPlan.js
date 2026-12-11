/**
 * "Plan My Day" AI chooser. The model ONLY picks recipe IDs from real
 * published candidates the server sends it; portions/macros are the
 * deterministic engine's. Every ID is validated server-side, duplicates
 * and ineligible picks are repaired from the ranked list, and any AI
 * failure falls back to a deterministic varied pick (labeled fallback).
 *
 * Shuffle is an exclusion, not a hint. The client sends the plan on
 * screen plus the plans before it, and all three paths honor them: the
 * AI is only offered candidates from the best rotation tier, a model
 * pick outside that tier is repaired away, and the no-AI fallback
 * hashes into that same tier. A nonce alone never decided anything —
 * the model happily re-picked the same best fits, and the fallback
 * hash could land back on them too. Tiers, best first:
 *   unseen in the recent plans
 *   seen in an earlier shuffle, oldest first (so shuffles rotate
 *     through the menu instead of bouncing between two days)
 *   in the previous plan, but in a different meal (a swapped-around
 *     day is still the same dishes, so this only happens when the
 *     menu has nothing else)
 *   the exact dish that meal just had — last resort, and the client
 *     is told plainly when a meal had to stay.
 * Candidates arrive macro-ranked and already capped to the good fits
 * (sazonService), and the fallback hashes into the first few of the
 * tier, so variety never buys a bad macro fit.
 */
const crypto = require('crypto');

let testChooser = null;
const _setTestChooser = (fn) => { testChooser = fn; };

// The plan on screen plus up to five before it is plenty of rotation
// memory; anything older is fair game again.
const MAX_PLANS = 6;

/** Sanitize the client's shuffle memory into plans, most recent first:
 * [previousPlan, ...shuffleHistory]. Garbage in, no exclusions out —
 * IDs that match no candidate simply never exclude anything. */
function parseShufflePlans({ previousPlan, shuffleHistory } = {}) {
  const clean = (plan) => {
    if (!Array.isArray(plan)) return [];
    const seen = new Set();
    const out = [];
    for (const pick of plan.slice(0, 32)) {
      const slotId = typeof pick?.slotId === 'string' ? pick.slotId.trim() : '';
      const recipeId = typeof pick?.recipeId === 'string' ? pick.recipeId.trim() : '';
      if (!slotId || !recipeId || slotId.length > 32 || recipeId.length > 64 || seen.has(slotId)) continue;
      seen.add(slotId);
      out.push({ slotId, recipeId });
    }
    return out;
  };
  return [clean(previousPlan),
    ...(Array.isArray(shuffleHistory) ? shuffleHistory.slice(0, MAX_PLANS - 1).map(clean) : [])]
    .filter((plan) => plan.length)
    .slice(0, MAX_PLANS);
}

/** Rotation tier for one candidate in one slot — lower is fresher. A
 * dish counts as seen wherever in the day it appeared, not just in
 * this meal, so a shuffle can't serve the same dishes rearranged. */
function repeatTier(slot, recipeId, plans) {
  if (!plans.length) return 0;
  const [previous, ...history] = plans;
  if (previous.some((p) => p.slotId === slot.id && p.recipeId === recipeId)) return 100;
  if (previous.some((p) => p.recipeId === recipeId)) return 90;
  const ago = history.findIndex((plan) => plan.some((p) => p.recipeId === recipeId));
  // history is most recent first, so a later index is an older sighting
  // and earns the better (lower) tier.
  return ago < 0 ? 0 : 10 + (history.length - ago);
}

/** The candidates a slot may actually take right now: unused in this
 * day (unless the menu is exhausted), best rotation tier only, in the
 * server's macro-ranked order. */
function allowedCandidates(slot, plans = [], used = new Set()) {
  const unused = slot.candidates.filter((c) => !used.has(c.id));
  const pool = unused.length ? unused : slot.candidates;
  if (!pool.length) return [];
  const best = Math.min(...pool.map((c) => repeatTier(slot, c.id, plans)));
  return pool.filter((c) => repeatTier(slot, c.id, plans) === best);
}

/** Deterministic varied pick: date+nonce+slot hash into the top fits
 * of the allowed tier. */
function fallbackPick(allowed, seed) {
  const list = allowed.slice(0, 5);
  if (!list.length) return null;
  const h = crypto.createHash('sha256').update(seed).digest();
  return list[h.readUInt32BE(0) % list.length];
}

/** Validate/repair AI picks: real IDs only, eligible slot, no
 * duplicates, shuffle exclusions enforced. An AI pick is kept only
 * when it sits in the slot's best rotation tier — a model that hands
 * back the previous day gets repaired into a different one. Slots go
 * most-constrained first, so a meal with one fresh option claims it
 * before a meal with plenty can take it and force a repeat. */
function validatePicks(picks, slots, seedBase, plans = []) {
  const used = new Set();
  const out = new Map();
  const bySlot = new Map((Array.isArray(picks) ? picks : []).map((p) => [p?.slotId, p?.recipeId]));
  const remaining = [...slots];
  while (remaining.length) {
    const ranked = remaining.map((slot, i) => {
      const unused = slot.candidates.filter((c) => !used.has(c.id));
      const pool = unused.length ? unused : slot.candidates;
      return {
        slot, i,
        // Options that actually change this meal, then freshest-tier size.
        changing: pool.filter((c) => repeatTier(slot, c.id, plans) < 100).length,
        allowed: allowedCandidates(slot, plans, used),
      };
    }).sort((a, b) => a.changing - b.changing || a.allowed.length - b.allowed.length || a.i - b.i);
    const { slot, allowed } = ranked[0];
    remaining.splice(remaining.indexOf(slot), 1);
    const pick = allowed.find((c) => c.id === bySlot.get(slot.id))
      || fallbackPick(allowed, `${seedBase}:${slot.id}`);
    if (pick) { used.add(pick.id); out.set(slot.id, pick); }
  }
  return out;
}

/** Plain wording when a shuffle could not move a meal, else null. */
function repeatNote(slots, chosen, plans = []) {
  if (!plans.length) return null;
  const stuck = slots.filter((slot) => {
    const before = plans[0].find((p) => p.slotId === slot.id);
    return before && chosen.get(slot.id)?.id === before.recipeId;
  });
  if (!stuck.length) return null;
  const labels = stuck.map((s) => s.label);
  const meals = labels.length === 1 ? labels[0]
    : `${labels.slice(0, -1).join(', ')} and ${labels[labels.length - 1]}`;
  return `${meals} stayed the same — Diana's menu doesn't have another good fit for ${stuck.length === 1 ? 'that meal' : 'those meals'} yet.`;
}

async function chooseWithAI({ date, nonce, targets, guidance, slots, recentNames, shufflePlans = [] }) {
  if (testChooser) return testChooser({ date, nonce, targets, guidance, slots, recentNames, shufflePlans });
  const { generateText, jsonSchema } = require('ai');
  const { getModel } = require('../ai/provider');
  // On a shuffle the model never even sees the dishes it must not
  // repeat (best rotation tier per slot); repair in validatePicks is
  // the backstop, not the plan.
  const menu = slots.map((s) => ({
    slotId: s.id, meal: s.label, budget: s.budget,
    candidates: allowedCandidates(s, shufflePlans).map((c) => ({
      recipeId: c.id, name: c.name, macros: c.macros, fitScore: c.fit?.score,
    })),
  }));
  const nameOf = new Map(slots.flatMap((s) => s.candidates.map((c) => [c.id, c.name])));
  const describe = (plan) => plan.map((p) => nameOf.get(p.recipeId) || p.recipeId).join(', ');
  const { toolCalls } = await generateText({
    model: getModel('fast'),
    maxOutputTokens: 600,
    temperature: 0.9,
    abortSignal: AbortSignal.timeout(20000),
    system: `You plan one day of eating for Spark'd Sazon from Diana's real menu.
Pick exactly ONE recipeId per slot, only from that slot's candidates. Never invent a dish or an ID.
Make the day feel like a real coach planned it: varied proteins and flavors across meals, no dish repeated, breakfast like breakfast, snacks light. Portions are already scaled to the client — prefer good fitScore, but variety and appetite appeal matter more than a point or two.
Date: ${date}. Variation key: ${nonce || date} — a different key should produce a noticeably different day.
${shufflePlans.length ? `This is a Shuffle: the client asked for a different day. They just saw: ${describe(shufflePlans[0])}.${shufflePlans.length > 1 ? ` Earlier shuffles showed: ${shufflePlans.slice(1).map(describe).join(' | ')}.` : ''} The candidates below already leave those dishes out wherever the menu allows — pick a day that feels genuinely different from them, not the nearest lookalikes.` : ''}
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

module.exports = {
  chooseWithAI, validatePicks, fallbackPick, allowedCandidates,
  parseShufflePlans, repeatNote, _setTestChooser,
};
