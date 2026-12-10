// Mock data for the Nutra Vida nutrition app

export interface FoodItem {
  id: string;
  gsId?: string;
  name: string;
  brand?: string;
  source?: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber?: number;
  sugar?: number;
  sodium?: number;
  servingSize: number;
  servingUnit: string;
  emoji?: string;
}

export interface Meal {
  id: string;
  type: 'breakfast' | 'lunch' | 'dinner' | 'snack';
  foodItem: FoodItem;
  quantity: number;
  timestamp: Date;
  photoUrls?: string[];
}

export interface UserProfile {
  height: number; // cm
  weight: number; // kg
  targetWeight?: number; // kg — optional ongoing goal
  gender: 'male' | 'female' | 'other';
  age: number;
  dietaryPreference?: 'no_restrictions' | 'vegetarian' | 'vegan' | 'pescatarian' | 'keto' | 'dairy_free' | 'gluten_free' | 'high_protein';
  mealPreferences?: {
    breakfast: number;
    lunch: number;
    dinner: number;
    snacks: number;
  };
  activityLevel: 'sedentary' | 'light' | 'moderate' | 'active' | 'very-active';
  goal: 'lose' | 'maintain' | 'build';
  dailyCalories: number;
  macros: {
    protein: number;
    carbs: number;
    fat: number;
    fiber?: number;
  };
  // Editable daily targets (null/undefined → derive from activityLevel)
  stepGoal?: number | null;
  activeCalorieGoal?: number | null;
  exerciseGoalMinutes?: number | null;
  sleepGoalMinutes?: number | null;
}

export const MOCK_FOODS: FoodItem[] = [
  {
    id: '1',
    name: 'Banana',
    calories: 105,
    protein: 1.3,
    carbs: 27,
    fat: 0.4,
    fiber: 3.1,
    sugar: 14,
    sodium: 1,
    servingSize: 118,
    servingUnit: 'g',
    emoji: '🍌',
  },
  {
    id: '2',
    name: 'Chicken Breast',
    brand: 'Generic',
    calories: 165,
    protein: 31,
    carbs: 0,
    fat: 3.6,
    fiber: 0,
    sugar: 0,
    sodium: 74,
    servingSize: 100,
    servingUnit: 'g',
    emoji: '🍗',
  },
  {
    id: '3',
    name: 'Brown Rice',
    calories: 112,
    protein: 2.6,
    carbs: 24,
    fat: 0.9,
    fiber: 1.8,
    sugar: 0.4,
    sodium: 5,
    servingSize: 100,
    servingUnit: 'g',
  },
  {
    id: '4',
    name: 'Greek Yogurt',
    brand: 'Fage Total 0%',
    calories: 59,
    protein: 10.3,
    carbs: 3.6,
    fat: 0.4,
    fiber: 0,
    sugar: 3.2,
    sodium: 36,
    servingSize: 100,
    servingUnit: 'g',
  },
  {
    id: '5',
    name: 'Almonds',
    calories: 579,
    protein: 21,
    carbs: 22,
    fat: 50,
    fiber: 12.5,
    sugar: 4.4,
    sodium: 1,
    servingSize: 100,
    servingUnit: 'g',
  },
  {
    id: '6',
    name: 'Oatmeal',
    brand: 'Quaker',
    calories: 68,
    protein: 2.4,
    carbs: 12,
    fat: 1.4,
    fiber: 1.7,
    sugar: 0.5,
    sodium: 49,
    servingSize: 40,
    servingUnit: 'g',
  },
  {
    id: '7',
    name: 'Eggs',
    calories: 155,
    protein: 13,
    carbs: 1.1,
    fat: 11,
    fiber: 0,
    sugar: 1.1,
    sodium: 124,
    servingSize: 100,
    servingUnit: 'g',
    emoji: '🥚',
  },
  {
    id: '8',
    name: 'Sweet Potato',
    calories: 86,
    protein: 1.6,
    carbs: 20,
    fat: 0.1,
    fiber: 3,
    sugar: 4.2,
    sodium: 55,
    servingSize: 100,
    servingUnit: 'g',
  },
  {
    id: '9',
    name: 'Salmon',
    calories: 208,
    protein: 20,
    carbs: 0,
    fat: 13,
    fiber: 0,
    sugar: 0,
    sodium: 59,
    servingSize: 100,
    servingUnit: 'g',
  },
  {
    id: '10',
    name: 'Broccoli',
    calories: 34,
    protein: 2.8,
    carbs: 7,
    fat: 0.4,
    fiber: 2.6,
    sugar: 1.7,
    sodium: 33,
    servingSize: 100,
    servingUnit: 'g',
  },
  {
    id: '11',
    name: 'Whey Protein',
    brand: 'Optimum Nutrition',
    calories: 120,
    protein: 24,
    carbs: 3,
    fat: 1,
    fiber: 1,
    sugar: 1,
    sodium: 130,
    servingSize: 30,
    servingUnit: 'g',
  },
  {
    id: '12',
    name: 'Avocado',
    calories: 160,
    protein: 2,
    carbs: 8.5,
    fat: 15,
    fiber: 6.7,
    sugar: 0.7,
    sodium: 7,
    servingSize: 100,
    servingUnit: 'g',
  },
  // User's grocery list items
  {
    id: '13',
    name: 'Shrimp',
    brand: 'Peeled/Tail off',
    calories: 99,
    protein: 24,
    carbs: 0.2,
    fat: 0.3,
    fiber: 0,
    sugar: 0,
    sodium: 111,
    servingSize: 100,
    servingUnit: 'g',
    emoji: '🍤',
  },
  {
    id: '14',
    name: 'Ground Beef',
    brand: 'Lean (93/7)',
    calories: 182,
    protein: 25,
    carbs: 0,
    fat: 9,
    fiber: 0,
    sugar: 0,
    sodium: 75,
    servingSize: 100,
    servingUnit: 'g',
    emoji: '🥩',
  },
  {
    id: '15',
    name: 'Salad Mix',
    calories: 15,
    protein: 1,
    carbs: 3,
    fat: 0.2,
    fiber: 1.5,
    sugar: 1,
    sodium: 10,
    servingSize: 100,
    servingUnit: 'g',
    emoji: '🥗',
  },
  {
    id: '16',
    name: 'Asparagus',
    calories: 20,
    protein: 2.2,
    carbs: 3.9,
    fat: 0.2,
    fiber: 2.1,
    sugar: 1.9,
    sodium: 2,
    servingSize: 100,
    servingUnit: 'g',
  },
  {
    id: '17',
    name: 'Black Beans',
    calories: 132,
    protein: 8.9,
    carbs: 24,
    fat: 0.5,
    fiber: 8.7,
    sugar: 0.3,
    sodium: 2,
    servingSize: 100,
    servingUnit: 'g',
    emoji: '🫘',
  },
  {
    id: '18',
    name: 'Bell Peppers',
    brand: 'Red/Yellow/Orange',
    calories: 26,
    protein: 1,
    carbs: 6,
    fat: 0.3,
    fiber: 2.1,
    sugar: 4.2,
    sodium: 4,
    servingSize: 100,
    servingUnit: 'g',
    emoji: '🫑',
  },
  {
    id: '19',
    name: 'Onion',
    calories: 40,
    protein: 1.1,
    carbs: 9.3,
    fat: 0.1,
    fiber: 1.7,
    sugar: 4.2,
    sodium: 4,
    servingSize: 100,
    servingUnit: 'g',
    emoji: '🧅',
  },
  {
    id: '20',
    name: 'Cilantro',
    calories: 23,
    protein: 2.1,
    carbs: 3.7,
    fat: 0.5,
    fiber: 2.8,
    sugar: 0.9,
    sodium: 46,
    servingSize: 100,
    servingUnit: 'g',
    emoji: '🌿',
  },
  {
    id: '21',
    name: 'Blueberries',
    calories: 57,
    protein: 0.7,
    carbs: 14,
    fat: 0.3,
    fiber: 2.4,
    sugar: 10,
    sodium: 1,
    servingSize: 100,
    servingUnit: 'g',
    emoji: '🫐',
  },
  {
    id: '22',
    name: 'Keto Bread',
    brand: 'Low Carb',
    calories: 40,
    protein: 3,
    carbs: 9,
    fat: 1,
    fiber: 5,
    sugar: 0,
    sodium: 90,
    servingSize: 28,
    servingUnit: 'g',
    emoji: '🍞',
  },
  {
    id: '23',
    name: 'White Grapes',
    calories: 69,
    protein: 0.7,
    carbs: 18,
    fat: 0.2,
    fiber: 0.9,
    sugar: 15,
    sodium: 2,
    servingSize: 100,
    servingUnit: 'g',
    emoji: '🍇',
  },
  {
    id: '24',
    name: 'Watermelon',
    calories: 30,
    protein: 0.6,
    carbs: 8,
    fat: 0.2,
    fiber: 0.4,
    sugar: 6,
    sodium: 1,
    servingSize: 100,
    servingUnit: 'g',
    emoji: '🍉',
  },
  {
    id: '25',
    name: 'Potatoes',
    calories: 77,
    protein: 2,
    carbs: 17,
    fat: 0.1,
    fiber: 2.1,
    sugar: 0.8,
    sodium: 6,
    servingSize: 100,
    servingUnit: 'g',
    emoji: '🥔',
  },
  {
    id: '26',
    name: 'Protein Chips',
    brand: 'Legendary Ranch',
    calories: 140,
    protein: 10,
    carbs: 15,
    fat: 5,
    fiber: 2,
    sugar: 2,
    sodium: 250,
    servingSize: 28,
    servingUnit: 'g',
  },
  {
    id: '27',
    name: 'Honey Ham',
    brand: 'Lunch Meat',
    calories: 145,
    protein: 18,
    carbs: 5,
    fat: 5,
    fiber: 0,
    sugar: 4,
    sodium: 1025,
    servingSize: 100,
    servingUnit: 'g',
  },
  {
    id: '28',
    name: 'Honey',
    calories: 304,
    protein: 0.3,
    carbs: 82,
    fat: 0,
    fiber: 0.2,
    sugar: 82,
    sodium: 4,
    servingSize: 100,
    servingUnit: 'g',
    emoji: '🍯',
  },
  {
    id: '29',
    name: 'Peanut Butter',
    calories: 588,
    protein: 25,
    carbs: 20,
    fat: 50,
    fiber: 6,
    sugar: 9,
    sodium: 17,
    servingSize: 100,
    servingUnit: 'g',
    emoji: '🥜',
  },
  {
    id: '30',
    name: 'Vanilla Protein Powder',
    brand: 'Whey Isolate',
    calories: 110,
    protein: 25,
    carbs: 2,
    fat: 0.5,
    fiber: 0,
    sugar: 1,
    sodium: 50,
    servingSize: 30,
    servingUnit: 'g',
  },
];

export interface Recipe {
  id: string;
  name: string;
  description?: string;
  instructions?: string;
  category?: 'breakfast' | 'lunch' | 'dinner' | 'snack';
  ingredients: Array<{
    foodItem: FoodItem;
    quantity: number;
  }>;
  servings: number;
  totalNutrition: {
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    fiber: number;
  };
  perServingNutrition: {
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    fiber: number;
  };
  photoUrls?: string[];
}

export const MOCK_RECIPES: Recipe[] = [
  {
    id: '1',
    name: 'High Protein Breakfast Bowl',
    ingredients: [
      { foodItem: MOCK_FOODS[3], quantity: 200 }, // Greek Yogurt
      { foodItem: MOCK_FOODS[5], quantity: 40 }, // Oatmeal
      { foodItem: MOCK_FOODS[0], quantity: 118 }, // Banana
      { foodItem: MOCK_FOODS[4], quantity: 15 }, // Almonds
    ],
    servings: 1,
    totalNutrition: {
      calories: 418,
      protein: 26,
      carbs: 55,
      fat: 10,
      fiber: 8,
    },
    perServingNutrition: {
      calories: 418,
      protein: 26,
      carbs: 55,
      fat: 10,
      fiber: 8,
    },
  },
];

export interface MealPlanItem {
  name: string;
  ingredients: Array<{
    foodItem: FoodItem;
    quantity: number;
  }>;
  nutrition: {
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    fiber: number;
  };
}

export interface MealPlan {
  id: string;
  name: string;
  date: Date;
  mealStructure?: Array<{
    key: string;
    mealType: 'breakfast' | 'lunch' | 'dinner' | 'snack';
    label: string;
    meal: MealPlanItem;
  }>;
  breakfast: MealPlanItem;
  lunch: MealPlanItem;
  dinner: MealPlanItem;
  snacks: MealPlanItem[];
  totalNutrition: {
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    fiber: number;
  };
}

// Helper function to calculate nutrition from ingredients
function calculateNutrition(
  ingredients: Array<{ foodItem: FoodItem; quantity: number }>
): { calories: number; protein: number; carbs: number; fat: number; fiber: number } {
  return ingredients.reduce(
    (total, { foodItem, quantity }) => {
      const multiplier = quantity / foodItem.servingSize;
      return {
        calories: total.calories + foodItem.calories * multiplier,
        protein: total.protein + foodItem.protein * multiplier,
        carbs: total.carbs + foodItem.carbs * multiplier,
        fat: total.fat + foodItem.fat * multiplier,
        fiber: total.fiber + (foodItem.fiber ?? 0) * multiplier,
      };
    },
    { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 }
  );
}

// Meal plan templates using the user's grocery list
export const MEAL_PLAN_TEMPLATES = {
  highProtein: {
    breakfast: {
      name: 'Protein Power Breakfast',
      ingredients: [
        { foodItem: MOCK_FOODS.find((f) => f.id === '7')!, quantity: 200 }, // 4 Eggs
        { foodItem: MOCK_FOODS.find((f) => f.id === '22')!, quantity: 56 }, // 2 slices Keto Bread
        { foodItem: MOCK_FOODS.find((f) => f.id === '16')!, quantity: 100 }, // Asparagus
        { foodItem: MOCK_FOODS.find((f) => f.id === '1')!, quantity: 118 }, // Banana
      ],
    },
    lunch: {
      name: 'Grilled Chicken Power Bowl',
      ingredients: [
        { foodItem: MOCK_FOODS.find((f) => f.id === '2')!, quantity: 200 }, // Chicken Breast
        { foodItem: MOCK_FOODS.find((f) => f.id === '15')!, quantity: 100 }, // Salad Mix
        { foodItem: MOCK_FOODS.find((f) => f.id === '18')!, quantity: 80 }, // Bell Peppers
        { foodItem: MOCK_FOODS.find((f) => f.id === '19')!, quantity: 50 }, // Onion
        { foodItem: MOCK_FOODS.find((f) => f.id === '25')!, quantity: 150 }, // Potatoes
      ],
    },
    dinner: {
      name: 'Garlic Shrimp & Veggies',
      ingredients: [
        { foodItem: MOCK_FOODS.find((f) => f.id === '13')!, quantity: 200 }, // Shrimp
        { foodItem: MOCK_FOODS.find((f) => f.id === '16')!, quantity: 150 }, // Asparagus
        { foodItem: MOCK_FOODS.find((f) => f.id === '18')!, quantity: 100 }, // Bell Peppers
        { foodItem: MOCK_FOODS.find((f) => f.id === '19')!, quantity: 50 }, // Onion
        { foodItem: MOCK_FOODS.find((f) => f.id === '25')!, quantity: 100 }, // Potatoes
      ],
    },
    snacks: [
      {
        name: 'Protein Shake',
        ingredients: [
          { foodItem: MOCK_FOODS.find((f) => f.id === '30')!, quantity: 30 }, // Protein Powder
          { foodItem: MOCK_FOODS.find((f) => f.id === '21')!, quantity: 75 }, // Blueberries
          { foodItem: MOCK_FOODS.find((f) => f.id === '1')!, quantity: 118 }, // Banana
        ],
      },
      {
        name: 'Ranch Protein Chips',
        ingredients: [
          { foodItem: MOCK_FOODS.find((f) => f.id === '26')!, quantity: 28 }, // Protein Chips
        ],
      },
    ],
  },
  balanced: {
    breakfast: {
      name: 'Berry Oatmeal Bowl',
      ingredients: [
        { foodItem: MOCK_FOODS.find((f) => f.id === '6')!, quantity: 80 }, // Oatmeal
        { foodItem: MOCK_FOODS.find((f) => f.id === '21')!, quantity: 100 }, // Blueberries
        { foodItem: MOCK_FOODS.find((f) => f.id === '1')!, quantity: 118 }, // Banana
        { foodItem: MOCK_FOODS.find((f) => f.id === '29')!, quantity: 20 }, // Peanut Butter
        { foodItem: MOCK_FOODS.find((f) => f.id === '28')!, quantity: 10 }, // Honey
      ],
    },
    lunch: {
      name: 'Beef & Black Bean Bowl',
      ingredients: [
        { foodItem: MOCK_FOODS.find((f) => f.id === '14')!, quantity: 150 }, // Ground Beef
        { foodItem: MOCK_FOODS.find((f) => f.id === '17')!, quantity: 150 }, // Black Beans
        { foodItem: MOCK_FOODS.find((f) => f.id === '15')!, quantity: 100 }, // Salad Mix
        { foodItem: MOCK_FOODS.find((f) => f.id === '18')!, quantity: 80 }, // Bell Peppers
        { foodItem: MOCK_FOODS.find((f) => f.id === '20')!, quantity: 10 }, // Cilantro
      ],
    },
    dinner: {
      name: 'Honey Ham Sandwich Bowl',
      ingredients: [
        { foodItem: MOCK_FOODS.find((f) => f.id === '27')!, quantity: 100 }, // Honey Ham
        { foodItem: MOCK_FOODS.find((f) => f.id === '22')!, quantity: 56 }, // 2 slices Keto Bread
        { foodItem: MOCK_FOODS.find((f) => f.id === '15')!, quantity: 100 }, // Salad Mix
        { foodItem: MOCK_FOODS.find((f) => f.id === '16')!, quantity: 100 }, // Asparagus
      ],
    },
    snacks: [
      {
        name: 'Fruit Mix',
        ingredients: [
          { foodItem: MOCK_FOODS.find((f) => f.id === '23')!, quantity: 100 }, // Grapes
          { foodItem: MOCK_FOODS.find((f) => f.id === '24')!, quantity: 150 }, // Watermelon
        ],
      },
      {
        name: 'PB Keto Toast',
        ingredients: [
          { foodItem: MOCK_FOODS.find((f) => f.id === '22')!, quantity: 28 }, // Keto Bread
          { foodItem: MOCK_FOODS.find((f) => f.id === '29')!, quantity: 15 }, // Peanut Butter
        ],
      },
    ],
  },
  leanMuscle: {
    breakfast: {
      name: 'Egg White & Chicken Start',
      ingredients: [
        { foodItem: MOCK_FOODS.find((f) => f.id === '7')!, quantity: 150 }, // 3 Eggs
        { foodItem: MOCK_FOODS.find((f) => f.id === '2')!, quantity: 100 }, // Chicken Breast
        { foodItem: MOCK_FOODS.find((f) => f.id === '18')!, quantity: 80 }, // Bell Peppers
        { foodItem: MOCK_FOODS.find((f) => f.id === '19')!, quantity: 50 }, // Onion
        { foodItem: MOCK_FOODS.find((f) => f.id === '21')!, quantity: 75 }, // Blueberries
      ],
    },
    lunch: {
      name: 'Shrimp Salad Supreme',
      ingredients: [
        { foodItem: MOCK_FOODS.find((f) => f.id === '13')!, quantity: 200 }, // Shrimp
        { foodItem: MOCK_FOODS.find((f) => f.id === '15')!, quantity: 150 }, // Salad Mix
        { foodItem: MOCK_FOODS.find((f) => f.id === '18')!, quantity: 100 }, // Bell Peppers
        { foodItem: MOCK_FOODS.find((f) => f.id === '19')!, quantity: 50 }, // Onion
        { foodItem: MOCK_FOODS.find((f) => f.id === '20')!, quantity: 10 }, // Cilantro
      ],
    },
    dinner: {
      name: 'Lean Beef & Sweet Potato',
      ingredients: [
        { foodItem: MOCK_FOODS.find((f) => f.id === '14')!, quantity: 200 }, // Ground Beef
        { foodItem: MOCK_FOODS.find((f) => f.id === '25')!, quantity: 200 }, // Potatoes
        { foodItem: MOCK_FOODS.find((f) => f.id === '16')!, quantity: 150 }, // Asparagus
        { foodItem: MOCK_FOODS.find((f) => f.id === '18')!, quantity: 80 }, // Bell Peppers
      ],
    },
    snacks: [
      {
        name: 'Post-Workout Shake',
        ingredients: [
          { foodItem: MOCK_FOODS.find((f) => f.id === '30')!, quantity: 60 }, // 2 scoops Protein
          { foodItem: MOCK_FOODS.find((f) => f.id === '1')!, quantity: 118 }, // Banana
          { foodItem: MOCK_FOODS.find((f) => f.id === '29')!, quantity: 15 }, // Peanut Butter
        ],
      },
      {
        name: 'Ham & Peppers',
        ingredients: [
          { foodItem: MOCK_FOODS.find((f) => f.id === '27')!, quantity: 75 }, // Honey Ham
          { foodItem: MOCK_FOODS.find((f) => f.id === '18')!, quantity: 80 }, // Bell Peppers
        ],
      },
    ],
  },
};

// Generate a complete meal plan from a template
export function generateMealPlan(
  templateKey: keyof typeof MEAL_PLAN_TEMPLATES,
  date: Date = new Date()
): MealPlan {
  const template = MEAL_PLAN_TEMPLATES[templateKey];

  const breakfast: MealPlanItem = {
    ...template.breakfast,
    nutrition: calculateNutrition(template.breakfast.ingredients),
  };

  const lunch: MealPlanItem = {
    ...template.lunch,
    nutrition: calculateNutrition(template.lunch.ingredients),
  };

  const dinner: MealPlanItem = {
    ...template.dinner,
    nutrition: calculateNutrition(template.dinner.ingredients),
  };

  const snacks: MealPlanItem[] = template.snacks.map((snack) => ({
    ...snack,
    nutrition: calculateNutrition(snack.ingredients),
  }));

  const totalNutrition = [breakfast, lunch, dinner, ...snacks].reduce(
    (total, meal) => ({
      calories: total.calories + meal.nutrition.calories,
      protein: total.protein + meal.nutrition.protein,
      carbs: total.carbs + meal.nutrition.carbs,
      fat: total.fat + meal.nutrition.fat,
      fiber: total.fiber + meal.nutrition.fiber,
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 }
  );

  return {
    id: `plan-${Date.now()}`,
    name:
      templateKey === 'highProtein'
        ? 'High Protein Plan'
        : templateKey === 'balanced'
        ? 'Balanced Nutrition Plan'
        : 'Lean Muscle Plan',
    date,
    breakfast,
    lunch,
    dinner,
    snacks,
    totalNutrition,
  };
}
