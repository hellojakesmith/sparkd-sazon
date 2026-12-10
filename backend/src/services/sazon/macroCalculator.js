/**
 * Optional macro calculator — the Nutra Vida default path, exactly.
 *
 * Source: Nutra Vida backend/src/services/aiService.js calculateMacros
 * (HEAD 10a08e8, lines 312-385) + macroTargets.calculateFiberTarget.
 * Sazon has no diet preference, so only the original default (no_restrictions)
 * branch is ported: Mifflin-St Jeor BMR (male +5, female -161, other -78),
 * activity 1.2/1.375/1.55/1.725/1.9, goal lose x0.80 / maintain x1.0 /
 * build x1.10, protein build 2.0 / lose 1.7 / else 1.4 g per kg, fat
 * maintain 30% else 25% of calories, carbs = max(0, remaining), fiber
 * max(20, round(14g per 1000 kcal)). BMR/TDEE stay unrounded; only the
 * outputs are integers, as in the original. No calorie floor was added —
 * a small sedentary "lose" result comes back as calculated (the client can
 * edit it, and Diana can see the source).
 *
 * This is a preview only: nothing here writes. Coach-assigned macros stay
 * the main path in setup; PUT /sazon/setup stores what the client confirms.
 */
const { calculateFiberTarget } = require('../macroTargets');

const GENDERS = ['male', 'female', 'other'];
const ACTIVITY_MULTIPLIERS = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  'very-active': 1.9,
};
const GOAL_MULTIPLIERS = { lose: 0.80, maintain: 1.0, build: 1.10 };

function badRequest(message) {
  const err = new Error(message);
  err.statusCode = 400;
  return err;
}

/**
 * Validate + normalize calculator inputs. Unlike the original (which
 * silently defaulted an unknown activity/goal), unknown enums are a 400 —
 * a typo must never quietly change someone's targets. Ranges are sanity
 * bounds for adults, not a calorie floor.
 */
function validateCalculatorInputs(input = {}) {
  const heightCm = Number(input.heightCm);
  const weightKg = Number(input.weightKg);
  const age = Number(input.age);
  const { gender, activityLevel, goal } = input;
  if (!Number.isFinite(heightCm) || heightCm < 90 || heightCm > 260) {
    throw badRequest('heightCm must be a number between 90 and 260');
  }
  if (!Number.isFinite(weightKg) || weightKg < 25 || weightKg > 400) {
    throw badRequest('weightKg must be a number between 25 and 400');
  }
  if (!Number.isInteger(age) || age < 18 || age > 120) {
    throw badRequest('age must be a whole number between 18 and 120');
  }
  if (!GENDERS.includes(gender)) throw badRequest(`gender must be one of: ${GENDERS.join(', ')}`);
  if (!Object.hasOwn(ACTIVITY_MULTIPLIERS, activityLevel)) {
    throw badRequest(`activityLevel must be one of: ${Object.keys(ACTIVITY_MULTIPLIERS).join(', ')}`);
  }
  if (!Object.hasOwn(GOAL_MULTIPLIERS, goal)) {
    throw badRequest(`goal must be one of: ${Object.keys(GOAL_MULTIPLIERS).join(', ')}`);
  }
  return { heightCm, weightKg, age, gender, activityLevel, goal };
}

function calculateMacros(input) {
  const clean = validateCalculatorInputs(input);
  const { heightCm, weightKg, age, gender, activityLevel, goal } = clean;

  // 1. BMR via Mifflin-St Jeor ('other' = average of +5 and -161).
  const genderConstant = gender === 'male' ? 5 : gender === 'female' ? -161 : -78;
  const bmr = 10 * weightKg + 6.25 * heightCm - 5 * age + genderConstant;

  // 2. TDEE, 3. goal adjustment. Unrounded until the calorie output.
  const tdee = bmr * ACTIVITY_MULTIPLIERS[activityLevel];
  const dailyCalories = Math.round(tdee * GOAL_MULTIPLIERS[goal]);

  // 4. Default macro split (no diet preference exists in this product).
  const proteinPerKg = goal === 'build' ? 2.0 : goal === 'lose' ? 1.7 : 1.4;
  const fatPct = goal === 'maintain' ? 0.30 : 0.25;
  const protein = Math.round(proteinPerKg * weightKg);
  const fat = Math.round((dailyCalories * fatPct) / 9);
  const remainingCalories = dailyCalories - protein * 4 - fat * 9;
  const carbs = Math.max(0, Math.round(remainingCalories / 4));
  const fiber = calculateFiberTarget(dailyCalories);

  const goalText = goal === 'lose' ? 'fat loss (20% calorie deficit)'
    : goal === 'build' ? 'muscle building (10% calorie surplus)'
    : 'maintenance';
  const genderNote = gender === 'other'
    ? ' BMR was estimated using an average of male/female formulas.'
    : '';

  return {
    targets: { calories: dailyCalories, protein, carbs, fat },
    fiber,
    inputs: clean,
    explanation: `Targets calculated using the Mifflin-St Jeor equation (Mifflin et al., 1990) calibrated for ${goalText}. Protein targets based on ISSN position stand guidelines (Jager et al., 2017).${genderNote}`,
    sources: [
      { label: 'Mifflin-St Jeor Equation', ref: 'Mifflin MD et al. Am J Clin Nutr. 1990;51(2):241-247', url: 'https://pubmed.ncbi.nlm.nih.gov/2305711/' },
      { label: 'ISSN Protein Guidelines', ref: 'Jäger R et al. J Int Soc Sports Nutr. 2017;14:20', url: 'https://pubmed.ncbi.nlm.nih.gov/28642676/' },
    ],
  };
}

module.exports = { calculateMacros, validateCalculatorInputs };
