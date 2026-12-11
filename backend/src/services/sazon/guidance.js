/**
 * Spark'd Sazon macro guidance — pure, deterministic, no AI, no DB.
 *
 * Jake's ask: as meals are added, suggest/warn early enough that dinner can
 * still fix the day. Blank day = leave it alone (null).
 *
 * How "at risk" is judged: the empty slots normally carry a known share of
 * the day (their meal weights / all weights). Compare what is ACTUALLY left
 * for each macro with what those slots would normally carry:
 *   ratio = remaining / (target x empty-weight-share)
 * ratio 1.0 = exactly on pace. Protein ratio high = protein was skipped
 * earlier and the remaining meals must carry extra. Carbs/fat/calorie ratio
 * low = those are nearly used up with meals still to come.
 *
 * Thresholds (deliberately calm — portions already reflow, so this only
 * speaks up when the profile of the remaining meals matters):
 *   protein gap    ratio >= 1.25 and at least 20g protein left
 *   carbs/fat tight ratio <= 0.65
 *   calories tight ratio <= 0.60
 *   under-eating   calorie ratio >= 1.30 and at least 250 kcal left
 *   over           calories < -25, or a gram macro < -3g, with slots left
 *   inconsistent   calories used up but >= 15g of a macro still "left"
 *                  (targets/food records are not exact Atwater), or the
 *                  grams left imply 200+ kcal more than calories left
 * Copy is coach-calm: numbers and a next step, never guilt.
 */

const r0 = (v) => Math.round(Number(v) || 0);
const LABEL = { calories: 'Calories', protein: 'Protein', carbs: 'Carbs', fat: 'Fat' };
const VERB = { calories: 'are', protein: 'is', carbs: 'are', fat: 'is' }; // Fat is, never "Fat are"
const nearlyThere = (k) => `${LABEL[k]} ${VERB[k]} nearly there`;
const unit = (k) => (k === 'calories' ? ' kcal' : 'g');
const amt = (k, v) => `${r0(v)}${unit(k)}`;

function slotPhrase(slots) {
  const labels = slots.map((s) => s.label.toLowerCase());
  if (labels.length === 1) return labels[0];
  if (labels.length === 2) return `${labels[0]} + ${labels[1]}`;
  return `${labels.slice(0, -1).join(', ')} + ${labels[labels.length - 1]}`;
}

const isBlank = (day) => !day.slots.some((s) => s.status !== 'empty')
  && !['calories', 'protein', 'carbs', 'fat'].some((k) => Math.abs(day.unassigned?.[k] || 0) > 0.01);

/** Analyze a computeDay() result. Returns null for a blank day. */
function analyzeDay(day) {
  if (!day?.slots?.length) return null;
  const { targets, remaining } = day;
  const empty = day.slots.filter((s) => s.status === 'empty');
  // Blank: no warnings box ever, but quick-add suggestions still rank.
  if (isBlank(day)) return { state: 'blank', tone: 'calm', focus: null, headline: '', detail: '', notes: [], empty, ratios: {} };

  if (!empty.length) {
    const off = ['calories', 'protein', 'carbs', 'fat']
      .filter((k) => Math.abs(remaining[k]) > (k === 'calories' ? 75 : 8));
    return {
      state: 'complete', tone: 'complete', focus: null,
      headline: off.length ? 'Your day is planned.' : 'Right on your targets.',
      detail: off.length
        ? `Every meal is chosen. ${off.map((k) => remaining[k] > 0
          ? `${amt(k, remaining[k])} ${k === 'calories' ? '' : `${k} `}still open`.replace('  ', ' ')
          : `${amt(k, -remaining[k])} ${k === 'calories' ? '' : `${k} `}over`.replace('  ', ' ')).join(', ')} — swap any meal and the rest rebalances.`
        : 'Every meal is chosen and the day lands close to your macros.',
      notes: [], empty, ratios: {},
    };
  }

  const totalWeight = day.slots.reduce((s, x) => s + x.weight, 0) || 1;
  const share = empty.reduce((s, x) => s + x.weight, 0) / totalWeight;
  const ratios = {};
  for (const k of ['calories', 'protein', 'carbs', 'fat']) {
    const expected = targets[k] * share;
    ratios[k] = expected > 0 ? remaining[k] / expected : 1;
  }
  const where = slotPhrase(empty);
  const notes = [];

  const gramsKcal = 4 * Math.max(0, remaining.protein) + 4 * Math.max(0, remaining.carbs)
    + 9 * Math.max(0, remaining.fat);
  const bigGramLeft = ['protein', 'carbs', 'fat'].find((k) => remaining[k] >= 15);
  // gramsKcal floors at 0, so without a real gram remainder every day
  // 200+ kcal over read as "inconsistent" instead of plainly over.
  const inconsistent = (remaining.calories <= 25 && bigGramLeft)
    || (gramsKcal >= 150 && gramsKcal - remaining.calories >= 200
      && remaining.calories < targets.calories * 0.25);
  const overKeys = ['calories', 'protein', 'carbs', 'fat']
    .filter((k) => remaining[k] < (k === 'calories' ? -25 : -3));
  const proteinGap = ratios.protein >= 1.25 && remaining.protein >= 20;
  const tight = ['carbs', 'fat'].filter((k) => ratios[k] <= 0.65 && remaining[k] > -3)
    .sort((a, b) => ratios[a] - ratios[b]);
  const caloriesTight = ratios.calories <= 0.60 && remaining.calories > 25;
  const under = ratios.calories >= 1.30 && remaining.calories >= 250;

  if (proteinGap) notes.push(`Protein is the gap: ${r0(remaining.protein)}g left for ${where}.`);
  for (const k of tight) notes.push(`${nearlyThere(k)}: ${amt(k, Math.max(0, remaining[k]))} left for ${where}.`);
  if (caloriesTight) notes.push(`Calories are tight: ${r0(remaining.calories)} kcal left for ${where}.`);
  if (under) notes.push(`Plenty still open: ${r0(remaining.calories)} kcal for ${where} — don't leave yourself short.`);

  let out;
  if (inconsistent && (overKeys.length || remaining.calories <= 25)) {
    out = {
      state: 'inconsistent', tone: 'over', focus: 'calories',
      headline: remaining.calories < -300 ? 'Well over on calories, macros look mixed.' : 'Calories are full, macros look mixed.',
      detail: `${remaining.calories < 0 ? `${r0(-remaining.calories)} kcal over` : `${r0(remaining.calories)} kcal left`}, with ${r0(Math.max(0, remaining.protein))}g protein, ${r0(Math.max(0, remaining.carbs))}g carbs and ${r0(Math.max(0, remaining.fat))}g fat still showing. Targets and food records don't always add up exactly — keep ${where} light and protein-first rather than chasing every gram.`,
    };
  } else if (overKeys.length) {
    const k = overKeys[0];
    // Copy scales with the size of the over: 800 kcal over is not "a
    // little over — easy to balance", and the meals left cannot erase it.
    const over = -remaining[k];
    const [little, moderate] = k === 'calories' ? [100, 300] : k === 'fat' ? [5, 15] : [10, 30];
    out = {
      state: 'over', tone: 'over', focus: k,
      headline: over <= little ? `A little over on ${k} — easy to balance.`
        : over <= moderate ? `Over on ${k} today.` : `Well over on ${k} today.`,
      detail: over <= little
        ? `${amt(k, over)} over with ${where} still to come. Lighter portions below keep the rest of the day comfortable.`
        : over <= moderate
          ? `${amt(k, over)} over with ${where} still to come. Lighter, protein-first portions below limit the rest, but they may not fully balance it today.`
          : `${amt(k, over)} over with ${where} still to come. The meals left can't balance that away, and they don't need to — keep them light and protein-first rather than skipping meals or chasing the numbers.`,
    };
  } else if (proteinGap) {
    out = {
      state: 'protein_gap', tone: 'watch', focus: 'protein',
      headline: 'Protein is the gap.',
      detail: `${r0(remaining.protein)}g protein left for ${where}. These picks carry it best without blowing up the rest.`,
    };
  } else if (tight.length) {
    const k = tight[0];
    out = {
      state: `${k}_tight`, tone: 'watch', focus: k,
      headline: `${nearlyThere(k)}.`,
      detail: `Only ${amt(k, Math.max(0, remaining[k]))} ${k} left for ${where}. Lower-${k === 'carbs' ? 'carb' : 'fat'} picks below leave room to finish the day.`,
    };
  } else if (caloriesTight) {
    out = {
      state: 'calories_tight', tone: 'watch', focus: 'calories',
      headline: 'Calories are tight from here.',
      detail: `${r0(remaining.calories)} kcal left for ${where}. These portions fit what is actually left.`,
    };
  } else if (under) {
    out = {
      state: 'under', tone: 'watch', focus: 'calories',
      headline: 'You have room — use it.',
      detail: `${r0(remaining.calories)} kcal and ${r0(remaining.protein)}g protein still open for ${where}. Fuller portions below keep you from under-eating your targets.`,
    };
  } else {
    out = {
      state: 'on_track', tone: 'calm', focus: null,
      headline: "You're on pace.",
      detail: `${r0(remaining.calories)} kcal left for ${where}. These fit your remaining macros best.`,
    };
  }
  // The headline/detail already says the main thing; notes carry the rest.
  const said = `${out.headline} ${out.detail}`;
  return { ...out, notes: notes.filter((n) => !said.includes(n.split(':')[0])
    && !(out.state === 'under' && n.startsWith('Plenty still open'))).slice(0, 2), empty, ratios };
}

/**
 * Rank ACTUALLY SCALED candidates for one slot. Scaling already portions to
 * the reserved budget, so quality = how close the bounded scaling landed,
 * with the day's focus weighted hardest: overshooting a tight macro costs
 * double, missing protein in a protein gap costs double.
 */
function rankCandidates(scaledList, guidance) {
  const focus = guidance?.focus;
  const floors = { calories: 50, protein: 5, carbs: 5, fat: 3 };
  const scored = scaledList.map((r) => {
    let penalty = 0;
    for (const k of ['calories', 'protein', 'carbs', 'fat']) {
      const d = (r.macros[k] || 0) - (r.budget?.[k] || 0);
      let w = k === 'protein' ? 1.5 : k === 'calories' ? 0.7 : 1;
      if (k === focus) {
        if (guidance.state === 'protein_gap' && d < 0) w *= 2.5;
        else if (guidance.state !== 'under' && d > 0) w *= 2.5;
        else if (guidance.state === 'under' && d < 0) w *= 2;
        else w *= 1.5;
      }
      penalty += w * Math.abs(d) / Math.max(r.budget?.[k] || 0, floors[k]);
    }
    return { r, penalty };
  }).sort((a, b) => a.penalty - b.penalty || (b.r.fit?.score || 0) - (a.r.fit?.score || 0)
    || a.r.name.localeCompare(b.r.name));
  return scored.map(({ r }, i) => ({ ...r, why: whyFor(r, guidance, i, scaledList) }));
}

function whyFor(r, guidance, index, all) {
  if (r.fit?.label === 'poor') return index === 0 ? 'Closest fit available' : 'A stretch for this slot';
  if (index === 0 && (!guidance?.focus || guidance.state === 'on_track'))
    return r.fit?.label === 'poor' ? 'Closest fit available' : 'Best overall fit';
  switch (guidance?.state) {
    case 'protein_gap': return r.macros.protein >= Math.max(...all.map((x) => x.macros.protein)) - 2
      ? 'Highest protein fit' : 'Strong protein, clean fit';
    case 'carbs_tight': return 'Lower carb';
    case 'fat_tight': return 'Lighter on fat';
    case 'calories_tight': case 'over': case 'inconsistent': return 'Light, fits what is left';
    case 'under': return 'Fuller portion';
    default: return index === 0 ? (r.fit?.label === 'poor' ? 'Closest fit available' : 'Best overall fit')
      : r.fit?.label === 'poor' ? 'A stretch for this slot' : 'Close fit';
  }
}

/**
 * Gentle pre-add caution for one scaled recipe vs its reserved budget.
 * Under-shoot counts too — a meal that cannot carry its carbs leaves the
 * day short just as surely as a fat bomb blows it — and the copy never
 * promises a rebalance that cannot happen: on the last open slot there is
 * no "rest of your day", and a fixed pour cannot carry macros at all.
 * context: {isLastSlot, alcohol, scaling, budgetKind}
 */
function cautionFor(scaled, context = {}) {
  if (!scaled?.budget || !scaled.fit) return null;
  const d = scaled.fit.deltas;
  const alcohol = context.alcohol ?? scaled.alcohol;
  // A used-up budget (floored at 0 when the day is at/over target) cannot
  // be adjusted around: anything added lands on top, and the copy says so
  // instead of promising a rebalance that has no calories to work with.
  if ((context.budgetKind ?? scaled.budgetKind) !== 'typical'
    && (scaled.budget.calories || 0) <= 0 && (scaled.macros?.calories || 0) > 0) {
    const kcal = r0(scaled.macros.calories);
    return `No calories left in this meal's budget: this adds ${kcal} kcal on top of a day that is already used up, so the day will land over target.${alcohol ? " A drink also can't carry your protein, carbs or fat." : ''} You can still add it, but the rest of your day can't adjust this away.`;
  }
  if (alcohol) {
    const kcal = r0(scaled.macros?.calories || 0);
    return context.isLastSlot
      ? `Fixed pour: ${kcal} kcal counts toward your day, but a drink can't carry your protein, carbs or fat — as the last meal, the day will land short on macros.`
      : `Fixed pour: ${kcal} kcal counts toward your day, but a drink can't carry your protein, carbs or fat — your meals adjust around the calories, so expect to land a little short on macros.`;
  }
  const parts = [];
  if (d.calories >= 75 && d.calories > scaled.budget.calories * 0.15) parts.push(`${r0(d.calories)} kcal over this meal's reserve`);
  if (d.calories <= -100 && -d.calories > scaled.budget.calories * 0.2) parts.push(`${r0(-d.calories)} kcal under this meal's reserve`);
  if (d.carbs >= 12) parts.push(`${r0(d.carbs)}g carbs over`);
  if (d.carbs <= -15) parts.push(`${r0(-d.carbs)}g carbs short`);
  if (d.fat >= 6) parts.push(`${r0(d.fat)}g fat over`);
  if (d.fat <= -8) parts.push(`${r0(-d.fat)}g fat short`);
  if (d.protein <= -12) parts.push(`${r0(-d.protein)}g protein short`);
  if (d.protein >= 15) parts.push(`${r0(d.protein)}g protein over`);
  if (!parts.length) return null;
  const partial = (context.scaling ?? scaled.scaling) === 'partial'
    ? ' This recipe has no ingredient to scale for every macro.' : '';
  if (context.isLastSlot) {
    return `Heads up: ${parts.join(', ')}.${partial} This is the last open meal, so nothing later can balance it — the day will land about that far off unless you swap an earlier meal.`;
  }
  if (context.budgetKind === 'typical') {
    return `Heads up: ${parts.join(', ')} against a typical meal of this kind.${partial} You can still add it — the rest of your day will adjust around it.`;
  }
  return `Heads up: ${parts.join(', ')}.${partial} You can still add it — the rest of your day will adjust around it.`;
}

module.exports = { analyzeDay, rankCandidates, cautionFor, isBlank };
