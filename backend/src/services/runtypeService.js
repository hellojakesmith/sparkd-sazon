const { FlowBuilder, Runtype } = require('@runtypelabs/sdk');
const { calculateFiberTarget } = require('./macroTargets');

Runtype.configure({ apiKey: process.env.RUNTYPE_API_KEY });

const FLOW_IDS = {
  calculateMacros: 'flow_01knn6m9tbe8nvw2crykr6y45x',
  proteinShakeIdeas: 'flow_01knn6mxjhecrtrp1m4n8gmz1a',
  magicMacros: 'flow_01kp41m9ecesqa563exm2d11km',
  generateMealPlan: 'flow_01kp41mrnqeh7vm8pycnjatq44',
};

async function calculateMacros({ heightCm, weightKg, age, gender, activityLevel, goal, dietaryPreference = 'no_restrictions' }) {
  const client = Runtype.getClient();
  const flowResult = await new FlowBuilder()
    .useExistingFlow(FLOW_IDS.calculateMacros)
    .withInputs({
      heightCm: String(heightCm),
      weightKg: String(weightKg),
      age: String(age),
      gender: String(gender),
      activityLevel: String(activityLevel),
      goal: String(goal),
      dietaryPreference: String(dietaryPreference),
    })
    .run(client);

  const result = await flowResult.getResult('Calculate Macros');
  const dailyCalories = Number(result?.dailyCalories) || 0;
  const macros = result?.macros
    ? {
        ...result.macros,
        fiber: Number(result.macros.fiber) > 0
          ? Number(result.macros.fiber)
          : calculateFiberTarget(dailyCalories, dietaryPreference),
      }
    : result?.macros;

  return macros ? { ...result, macros } : result;
}

async function generateProteinShakes(userId) {
  console.log('[runtypeService] generateProteinShakes called', { userId, flowId: FLOW_IDS.proteinShakeIdeas });

  const client = Runtype.getClient();
  const flowResult = await new FlowBuilder()
    .useExistingFlow(FLOW_IDS.proteinShakeIdeas)
    .withInputs({ userId: String(userId) })
    .run(client);

  console.log('[runtypeService] flowResult constructor:', flowResult && flowResult.constructor && flowResult.constructor.name);
  console.log('[runtypeService] flowResult ownKeys:', flowResult ? Object.getOwnPropertyNames(flowResult) : null);
  console.log('[runtypeService] flowResult protoKeys:', flowResult ? Object.getOwnPropertyNames(Object.getPrototypeOf(flowResult)) : null);

  const data = await flowResult.getResult('Generate Shake Ideas');

  console.log('[runtypeService] getResult("Generate Shake Ideas")', { type: typeof data, isNull: data == null, value: JSON.stringify(data) });

  const shakes = data.shakes.map((shake) => {
    const totals = (shake.ingredients || []).reduce(
      (acc, ing) => ({
        calories: acc.calories + (Number(ing.calories) || 0),
        protein:  acc.protein  + (Number(ing.protein)  || 0),
        carbs:    acc.carbs    + (Number(ing.carbs)    || 0),
        fat:      acc.fat      + (Number(ing.fat)      || 0),
        fiber:    acc.fiber    + (Number(ing.fiber)    || 0),
      }),
      { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 }
    );
    return { ...shake, macros: totals };
  });

  console.log('[runtypeService] returning', { shakeCount: shakes.length });
  return { ...data, shakes };
}

async function adjustMacros({ loggedMeals, dailyTargets }) {
  const client = Runtype.getClient();
  const flowResult = await new FlowBuilder()
    .useExistingFlow(FLOW_IDS.magicMacros)
    .withInputs({ loggedMeals, dailyTargets })
    .run(client);

  return flowResult.getResult('Adjust Macros with AI');
}

async function generateMealPlan({ style, customNote, userProfile, lockedMealTypes, todayConsumed }) {
  const client = Runtype.getClient();
  const flowResult = await new FlowBuilder()
    .useExistingFlow(FLOW_IDS.generateMealPlan)
    .withInputs({ style, customNote, userProfile, lockedMealTypes, todayConsumed })
    .run(client);

  return flowResult.getResult('Generate Meal Plan with AI');
}

module.exports = { calculateMacros, generateProteinShakes, adjustMacros, generateMealPlan };
