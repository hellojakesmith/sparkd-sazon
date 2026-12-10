/**
 * Diet baseline configurations for meal plan generation.
 *
 * Rebuilt with a stronger bodybuilding / physique-first hierarchy:
 * - topTier = bodybuilding staples
 * - middleTier = flexible lifestyle foods
 * - bottomTier = occasional foods
 *
 * The AI should heavily prefer topTier foods, use middleTier for variety,
 * and only use bottomTier occasionally.
 */

const DIET_BASELINES = {
  no_restrictions: {
    dietType: 'no_restrictions',
    label: 'No Restrictions',
    description:
      'Default bodybuilding-focused ingredient pool with no dietary exclusions. Prioritizes high-protein, high-satiety, physique-friendly meals using staple bodybuilding foods first, flexible foods second, and occasional foods sparingly.',
    isDefault: true,

    rules: {
      excludeIngredients: [],
      requiredProteinWithMainMeals: true,
      minimumProteinGramsPerMainMeal: 30,
      minimumProteinGramsPerSnack: 20,
      prioritizeHouseIngredients: true,
      prioritizeCookbookStyleMeals: true,
      prioritizeTopTierFoods: true,
      avoidRepeatingPrimaryProteinInConsecutiveMeals: true,
      avoidRepeatingExactMealWithinDays: 5,
      maxTreatMealsPerDay: 1,
      allowProteinPowderRecipes: true,
      allowConvenienceFoods: true,
      allowCulturalMeals: true,
      notes: [
        'Build meals like a physique-focused household would: protein first, then training carbs, then controlled fats.',
        'Use topTier foods by default.',
        'Use middleTier foods for flexibility, variety, and lifestyle balance.',
        'Use bottomTier foods sparingly and do not let them dominate meal generation.',
        'Favor repeatable meal prep formats: bowls, wraps, plates, scrambles, shakes, oats.',
        'Keep cookbook-style flavor profiles: tomato, onion, garlic, cilantro, lime, beans, tortillas, plantains.',
      ],
    },

    ingredientStrategy: {
      selectionOrder: ['top_tier', 'middle_tier', 'cookbook_core', 'bottom_tier'],
      rotationStrategy: {
        rotateProteins: true,
        rotateCarbBases: true,
        rotateVegetables: true,
        rotateFlavorProfiles: true,
        rotateCookingMethods: true,
      },
      cookingMethodPool: [
        'scramble', 'skillet', 'air_fryer', 'baked', 'grilled', 'stovetop',
        'blended', 'wrap', 'bowl', 'tacos', 'taquitos', 'omelette', 'smoothie', 'baked_oats',
      ],
      flavorProfiles: [
        'american_high_protein', 'latin_high_protein', 'sweet_breakfast',
        'savory_breakfast', 'macro_friendly_comfort', 'spicy_tomato_garlic', 'creamy_yogurt_based',
      ],
    },

    ingredientHierarchy: {
      topTier: {
        proteins: [
          'egg_whites', 'eggs', 'chicken_breast', 'lean_ground_turkey',
          'lean_ground_beef_93_7', 'salmon', 'shrimp', 'tuna',
          'greek_yogurt_nonfat', 'cottage_cheese_low_fat', 'fairlife_milk',
          'whey_protein', 'vanilla_protein_powder', 'chocolate_protein_powder',
          'fairlife_elite_shake',
        ],
        carbs: [
          'white_rice', 'jasmine_rice', 'oats', 'oat_flour', 'sweet_potato',
          'russet_potato', 'rice_cakes', 'keto_bread', 'low_carb_tortillas',
          'corn_tortillas', 'banana', 'blueberries', 'mixed_berries_frozen', 'pineapple',
        ],
        vegetables: [
          'spinach', 'mixed_greens', 'lettuce', 'romaine', 'iceberg_lettuce',
          'zucchini', 'broccoli', 'green_beans', 'cauliflower', 'cucumber',
          'red_cabbage', 'roma_tomato', 'red_bell_pepper', 'green_bell_pepper',
          'yellow_onion', 'red_onion', 'cilantro',
        ],
        fats: ['avocado', 'olive_oil', 'pb2', 'peanut_butter', 'walnuts'],
      },

      middleTier: {
        proteins: [
          'ground_chicken', 'chicken_thigh', 'sirloin_steak', 'turkey_bacon',
          'turkey_sausage', 'deli_turkey', 'deli_chicken', 'cottage_cheese',
          'reduced_fat_mozzarella', 'light_cheddar', 'high_protein_yogurt',
          'skyr', 'casein_protein', 'cod', 'tilapia',
        ],
        carbs: [
          'brown_rice', 'basmati_rice', 'quinoa', 'whole_wheat_tortilla',
          'whole_wheat_bread', 'keto_buns', 'black_beans', 'beans_pinto',
          'beans_refried', 'lentils', 'chickpeas', 'mango', 'watermelon',
          'apple', 'orange', 'strawberries', 'raspberries', 'blackberries',
        ],
        vegetables: [
          'yellow_squash', 'jalapeno', 'scallions', 'carrots', 'asparagus',
          'mushrooms', 'snap_peas', 'kale', 'arugula', 'celery', 'radish',
        ],
        fats: [
          'feta_cheese', 'queso_seco', 'laughing_cow_cheese', 'almond_butter',
          'cashew_butter', 'chia_seeds', 'flax_seeds', 'pumpkin_seeds',
          'goat_cheese', 'parmesan',
        ],
      },

      bottomTier: {
        proteins: ['ground_beef', 'sausage', 'ham_deli'],
        carbs: [
          'bread', 'tortillas', 'english_muffin', 'bagel_thins', 'pasta',
          'chickpea_pasta', 'granola', 'plantain_ripe', 'plantain_green',
          'kiwi', 'grapes', 'peach',
        ],
        vegetables: [],
        fats: ['shredded_mozzarella', 'mayonnaise'],
        condimentsAndExtras: [
          'ketchup', 'bbq_sauce', 'salad_dressing', 'chocolate_syrup', 'orange_juice',
        ],
      },
    },

    dessertsAndSnacks: {
      topTier: [
        'greek_yogurt_nonfat', 'high_protein_yogurt', 'skyr',
        'cottage_cheese_low_fat', 'rice_cakes', 'banana', 'blueberries',
        'mixed_berries_frozen', 'pb2', 'whey_protein', 'fairlife_milk',
      ],
      middleTier: [
        'halo_top_ice_cream', 'yasso_bars', 'sugar_free_pudding',
        'protein_mug_cake', 'protein_brownie', 'dark_chocolate_squares',
      ],
      bottomTier: [
        'regular_ice_cream', 'cookies', 'brownies', 'candy', 'high_sugar_pastries',
      ],
    },

    housePriority: {
      proteins: [
        'egg_whites', 'eggs', 'chicken_breast', 'lean_ground_beef_93_7',
        'deli_turkey', 'deli_chicken', 'greek_yogurt_nonfat', 'fairlife_milk',
        'whey_protein', 'vanilla_protein_powder', 'chocolate_protein_powder',
      ],
      carbs: [
        'oats', 'white_rice', 'keto_bread', 'keto_buns', 'low_carb_tortillas',
        'banana', 'blueberries', 'mixed_berries_frozen', 'watermelon',
      ],
      fats: ['pb2', 'peanut_butter', 'reduced_fat_mozzarella'],
      vegetables: ['lettuce', 'mixed_greens', 'carrots', 'red_cabbage', 'green_onions'],
      condimentsAndExtras: [
        'mustard', 'pickles', 'hot_sauce', 'cooking_spray', 'sparkling_water',
      ],
    },

    cookbookCore: {
      proteins: [
        'eggs', 'egg_whites', 'chicken_breast', 'lean_ground_beef_93_7',
        'lean_ground_turkey', 'turkey_bacon', 'turkey_sausage',
        'greek_yogurt_nonfat', 'cottage_cheese', 'cottage_cheese_low_fat',
        'feta_cheese', 'queso_seco', 'reduced_fat_mozzarella', 'light_cheddar',
        'whey_protein', 'vanilla_protein_powder', 'chocolate_protein_powder', 'salmon',
      ],
      carbs: [
        'oats', 'oat_flour', 'corn_tortillas', 'whole_wheat_tortilla',
        'low_carb_tortillas', 'white_rice', 'sweet_potato', 'russet_potato',
        'plantain_ripe', 'plantain_green', 'whole_wheat_bread', 'keto_bread',
        'keto_buns', 'banana', 'blueberries', 'mango', 'pineapple',
        'granola', 'black_beans',
      ],
      vegetables: [
        'roma_tomato', 'red_onion', 'yellow_onion', 'garlic', 'red_bell_pepper',
        'green_bell_pepper', 'zucchini', 'spinach', 'romaine', 'iceberg_lettuce',
        'red_cabbage', 'green_beans', 'cauliflower', 'yellow_squash', 'cilantro',
        'jalapeno', 'scallions',
      ],
      fats: [
        'avocado', 'olive_oil', 'pb2', 'peanut_butter', 'walnuts',
        'light_cheddar', 'feta_cheese', 'laughing_cow_cheese',
      ],
      saucesSeasonings: [
        'cooking_spray', 'paprika', 'smoked_paprika', 'garlic_powder', 'onion_powder',
        'salt', 'black_pepper', 'lime_juice', 'yellow_mustard', 'goya_tomato_sauce',
        'sazon', 'adobo', 'mrs_dash_everything_bagel', 'mrs_dash_garlic_herb',
        'cinnamon', 'vanilla_extract', 'sugar_free_syrup', 'sugar_free_chocolate_syrup',
        'monkfruit_sweetener', 'splenda', 'cocoa_powder', 'pesto',
      ],
    },

    expansionPool: {
      proteins: [
        'cod', 'tilapia', 'ground_chicken', 'sirloin_steak',
        'casein_protein', 'high_protein_yogurt', 'skyr',
      ],
      carbs: [
        'brown_rice', 'basmati_rice', 'quinoa', 'beans_pinto',
        'lentils', 'chickpeas', 'sweet_corn_tortillas',
      ],
      vegetables: [
        'asparagus', 'mushrooms', 'snap_peas', 'kale',
        'arugula', 'celery', 'radish',
      ],
      fruits: [
        'strawberries', 'raspberries', 'blackberries', 'apple',
        'orange', 'kiwi', 'grapes', 'peach',
      ],
      fats: [
        'almond_butter', 'cashew_butter', 'chia_seeds', 'flax_seeds',
        'pumpkin_seeds', 'parmesan', 'goat_cheese',
      ],
    },

    mealTemplates: {
      breakfast: [
        {
          name: 'protein_egg_scramble_plate',
          proteinOptions: ['egg_whites', 'eggs', 'turkey_sausage', 'lean_ground_turkey'],
          carbOptions: ['oats', 'sweet_potato', 'corn_tortillas', 'low_carb_tortillas', 'keto_bread'],
          vegOptions: ['spinach', 'red_bell_pepper', 'green_bell_pepper', 'yellow_onion', 'roma_tomato', 'green_onions'],
          fatOptions: ['avocado', 'light_cheddar', 'feta_cheese'],
          styleTags: ['savory_breakfast', 'high_protein', 'cookbook_aligned'],
        },
        {
          name: 'protein_oats_or_baked_oats',
          proteinOptions: ['whey_protein', 'vanilla_protein_powder', 'chocolate_protein_powder', 'greek_yogurt_nonfat'],
          carbOptions: ['oats', 'oat_flour', 'banana', 'blueberries'],
          fatOptions: ['pb2', 'peanut_butter', 'walnuts'],
          styleTags: ['sweet_breakfast', 'meal_prep_friendly', 'macro_friendly'],
        },
        {
          name: 'protein_toast_or_flatbread',
          proteinOptions: ['egg_whites', 'eggs', 'deli_turkey', 'turkey_bacon', 'greek_yogurt_nonfat'],
          carbOptions: ['keto_bread', 'whole_wheat_tortilla', 'low_carb_tortillas'],
          vegOptions: ['romaine', 'roma_tomato', 'red_onion'],
          fatOptions: ['pesto', 'avocado', 'feta_cheese'],
          styleTags: ['quick_breakfast', 'portable', 'balanced'],
        },
        {
          name: 'banana_oats_protein_shake',
          proteinOptions: ['whey_protein', 'vanilla_protein_powder', 'chocolate_protein_powder', 'fairlife_milk'],
          carbOptions: ['banana', 'oats', 'blueberries', 'mixed_berries_frozen', 'pineapple'],
          fatOptions: ['pb2'],
          styleTags: ['top_tier', 'bodybuilding_staple', 'post_workout', 'quick', 'repeatable'],
        },
      ],

      lunch: [
        {
          name: 'protein_rice_bowl',
          proteinOptions: ['chicken_breast', 'lean_ground_beef_93_7', 'lean_ground_turkey', 'salmon', 'shrimp'],
          carbOptions: ['white_rice', 'jasmine_rice', 'sweet_potato', 'black_beans'],
          vegOptions: ['red_cabbage', 'romaine', 'red_bell_pepper', 'green_bell_pepper', 'red_onion', 'roma_tomato', 'cilantro'],
          fatOptions: ['avocado', 'feta_cheese', 'light_cheddar'],
          sauceOptions: ['hot_sauce', 'goya_tomato_sauce', 'salsa_verde', 'greek_yogurt_sauce'],
          styleTags: ['bowl', 'meal_prep', 'high_protein'],
        },
        {
          name: 'tacos_wraps_or_taquitos',
          proteinOptions: ['chicken_breast', 'lean_ground_beef_93_7', 'lean_ground_turkey', 'shrimp'],
          carbOptions: ['corn_tortillas', 'whole_wheat_tortilla', 'low_carb_tortillas', 'lettuce_wrap'],
          vegOptions: ['red_cabbage', 'red_onion', 'cilantro', 'romaine', 'roma_tomato'],
          fatOptions: ['avocado', 'queso_seco', 'reduced_fat_mozzarella'],
          sauceOptions: ['goya_tomato_sauce', 'hot_sauce', 'chipotle_sauce', 'lime_juice'],
          styleTags: ['latin_high_protein', 'crispy_option', 'macro_friendly'],
        },
        {
          name: 'salad_or_lettuce_wrap_meal',
          proteinOptions: ['chicken_breast', 'deli_turkey', 'salmon', 'hard_boiled_eggs'],
          vegOptions: ['lettuce', 'mixed_greens', 'romaine', 'cucumber', 'roma_tomato', 'red_onion'],
          fatOptions: ['avocado', 'feta_cheese', 'goat_cheese'],
          sauceOptions: ['salad_dressing', 'greek_yogurt_sauce', 'mustard'],
          styleTags: ['lighter_meal', 'high_protein', 'quick'],
        },
      ],

      dinner: [
        {
          name: 'skillet_protein_and_veg',
          proteinOptions: ['chicken_breast', 'lean_ground_beef_93_7', 'lean_ground_turkey', 'sirloin_steak'],
          carbOptions: ['white_rice', 'jasmine_rice', 'russet_potato', 'sweet_potato', 'black_beans'],
          vegOptions: ['zucchini', 'red_bell_pepper', 'green_bell_pepper', 'yellow_onion', 'cauliflower', 'yellow_squash', 'broccoli'],
          fatOptions: ['olive_oil', 'avocado', 'reduced_fat_mozzarella'],
          sauceOptions: ['bbq_sauce', 'goya_tomato_sauce', 'hot_sauce'],
          styleTags: ['home_style', 'high_protein', 'balanced'],
        },
        {
          name: 'comfort_macro_plate',
          proteinOptions: ['lean_ground_beef_93_7', 'chicken_breast', 'turkey_sausage', 'salmon'],
          carbOptions: ['white_rice', 'corn_tortillas', 'low_carb_tortillas', 'plantain_green', 'plantain_ripe', 'russet_potato'],
          vegOptions: ['red_cabbage', 'mixed_greens', 'roma_tomato', 'red_onion', 'cilantro'],
          fatOptions: ['avocado', 'queso_seco', 'feta_cheese'],
          styleTags: ['comfort_food', 'cookbook_aligned', 'cultural'],
        },
        {
          name: 'soup_or_bowl_meal',
          proteinOptions: ['lean_ground_beef_93_7', 'chicken_breast', 'shrimp'],
          carbOptions: ['white_rice', 'beans_pinto', 'russet_potato'],
          vegOptions: ['roma_tomato', 'red_onion', 'garlic', 'cauliflower', 'yellow_squash', 'cilantro', 'scallions'],
          styleTags: ['warm_meal', 'high_volume', 'cookbook_aligned'],
        },
      ],

      snacks: [
        {
          name: 'yogurt_parfait',
          proteinOptions: ['greek_yogurt_nonfat', 'high_protein_yogurt', 'skyr'],
          carbOptions: ['blueberries', 'banana', 'mixed_berries_frozen'],
          fatOptions: ['pb2', 'peanut_butter'],
          styleTags: ['easy', 'sweet', 'high_protein'],
        },
        {
          name: 'protein_shake',
          proteinOptions: ['whey_protein', 'vanilla_protein_powder', 'chocolate_protein_powder', 'fairlife_milk'],
          carbOptions: ['banana', 'blueberries', 'mixed_berries_frozen', 'oats'],
          fatOptions: ['pb2', 'peanut_butter'],
          styleTags: ['fast', 'post_workout', 'portable'],
        },
        {
          name: 'protein_snack_plate',
          proteinOptions: ['deli_turkey', 'deli_chicken', 'hard_boiled_eggs', 'greek_yogurt_nonfat', 'cottage_cheese_low_fat'],
          carbOptions: ['rice_cakes', 'keto_bread', 'apple', 'orange', 'strawberries', 'raspberries', 'blackberries'],
          fatOptions: ['pickles', 'mustard', 'reduced_fat_mozzarella'],
          styleTags: ['savory', 'quick', 'simple'],
        },
        {
          name: 'protein_ice_cream_bowl',
          proteinOptions: ['halo_top_ice_cream', 'greek_yogurt_nonfat', 'high_protein_yogurt'],
          carbOptions: ['banana', 'blueberries', 'mixed_berries_frozen'],
          fatOptions: ['pb2', 'dark_chocolate_squares'],
          styleTags: ['dessert', 'macro_friendly', 'sweet', 'satisfying'],
        },
        {
          name: 'greek_yogurt_dessert_bowl',
          proteinOptions: ['greek_yogurt_nonfat', 'high_protein_yogurt', 'skyr', 'cottage_cheese_low_fat'],
          carbOptions: ['blueberries', 'mixed_berries_frozen', 'banana', 'rice_cakes'],
          fatOptions: ['pb2', 'peanut_butter', 'dark_chocolate_squares'],
          styleTags: ['dessert', 'high_protein', 'sweet', 'easy'],
        },
        {
          name: 'protein_mug_cake_or_brownie',
          proteinOptions: ['whey_protein', 'vanilla_protein_powder', 'chocolate_protein_powder'],
          carbOptions: ['oat_flour', 'banana'],
          fatOptions: ['pb2', 'peanut_butter'],
          styleTags: ['dessert', 'macro_friendly', 'sweet', 'indulgent'],
        },
        {
          name: 'rice_cake_sweet_snack',
          proteinOptions: ['whey_protein', 'greek_yogurt_nonfat', 'fairlife_milk'],
          carbOptions: ['rice_cakes', 'banana', 'blueberries'],
          fatOptions: ['pb2', 'peanut_butter', 'dark_chocolate_squares'],
          styleTags: ['dessert', 'quick', 'crunchy', 'sweet'],
        },
      ],
    },

    treatFoods: [
      'frozen_pizza', 'frozen_chicken_bites', 'chocolate_syrup',
      'goober', 'full_fat_sausage', 'high_sugar_spreads',
    ],

    treatFoodRules: {
      allowed: true,
      maxPerDay: 1,
      preferHigherProteinAlternativeFirst: true,
    },
  },

  // ─────────────────────────────────────────────────────────────────────────────
  // VEGETARIAN
  // ─────────────────────────────────────────────────────────────────────────────
  vegetarian: {
    dietType: 'vegetarian',
    label: 'Vegetarian',
    description:
      'Vegetarian physique-focused ingredient pool with no meat or seafood. Includes eggs and dairy. Prioritizes bodybuilding staples first, flexible foods second, and occasional foods sparingly.',
    isDefault: false,

    rules: {
      excludeIngredients: [
        'chicken_breast', 'chicken_thigh', 'ground_beef', 'lean_ground_beef_93_7',
        'lean_ground_turkey', 'ground_chicken', 'sirloin_steak', 'turkey_bacon',
        'turkey_sausage', 'sausage', 'deli_turkey', 'deli_chicken', 'ham_deli',
        'salmon', 'shrimp', 'tuna', 'tilapia', 'cod',
        'chicken_frozen', 'ground_beef_frozen', 'sausage_frozen', 'frozen_chicken_bites',
      ],
      requiredProteinWithMainMeals: true,
      minimumProteinGramsPerMainMeal: 30,
      minimumProteinGramsPerSnack: 20,
      prioritizeHouseIngredients: true,
      prioritizeCookbookStyleMeals: true,
      prioritizeTopTierFoods: true,
      avoidRepeatingPrimaryProteinInConsecutiveMeals: true,
      avoidRepeatingExactMealWithinDays: 5,
      maxTreatMealsPerDay: 1,
      allowProteinPowderRecipes: true,
      allowConvenienceFoods: true,
      allowCulturalMeals: true,
      notes: [
        'Build meals like a physique-focused vegetarian household would: protein first, then training carbs, then controlled fats.',
        'Use topTier foods by default.',
        'Use middleTier foods for flexibility and variety.',
        'Use bottomTier foods sparingly.',
        'Favor egg whites, eggs, Greek yogurt, cottage cheese, beans, tofu, tempeh, edamame, and protein powder.',
      ],
    },

    ingredientStrategy: {
      selectionOrder: ['top_tier', 'middle_tier', 'cookbook_core', 'bottom_tier'],
      rotationStrategy: {
        rotateProteins: true,
        rotateCarbBases: true,
        rotateVegetables: true,
        rotateFlavorProfiles: true,
        rotateCookingMethods: true,
      },
      cookingMethodPool: [
        'scramble', 'skillet', 'air_fryer', 'baked', 'stovetop', 'blended',
        'wrap', 'bowl', 'tacos', 'omelette', 'smoothie', 'baked_oats', 'egg_bites', 'pancakes',
      ],
      flavorProfiles: [
        'american_high_protein', 'latin_high_protein', 'sweet_breakfast',
        'savory_breakfast', 'macro_friendly_comfort', 'spicy_tomato_garlic',
        'creamy_yogurt_based', 'bean_forward',
      ],
    },

    ingredientHierarchy: {
      topTier: {
        proteins: [
          'egg_whites', 'eggs', 'greek_yogurt_nonfat', 'cottage_cheese_low_fat',
          'fairlife_milk', 'whey_protein', 'vanilla_protein_powder',
          'chocolate_protein_powder', 'tofu', 'tempeh', 'edamame',
          'black_beans', 'lentils', 'high_protein_yogurt', 'skyr',
        ],
        carbs: [
          'white_rice', 'jasmine_rice', 'oats', 'oat_flour', 'sweet_potato',
          'russet_potato', 'rice_cakes', 'keto_bread', 'low_carb_tortillas',
          'corn_tortillas', 'banana', 'blueberries', 'mixed_berries_frozen', 'pineapple',
        ],
        vegetables: [
          'spinach', 'mixed_greens', 'lettuce', 'romaine', 'iceberg_lettuce',
          'zucchini', 'broccoli', 'green_beans', 'cauliflower', 'cucumber',
          'red_cabbage', 'roma_tomato', 'red_bell_pepper', 'green_bell_pepper',
          'yellow_onion', 'red_onion', 'cilantro',
        ],
        fats: ['avocado', 'olive_oil', 'pb2', 'peanut_butter', 'walnuts'],
      },

      middleTier: {
        proteins: [
          'cottage_cheese', 'reduced_fat_mozzarella', 'light_cheddar',
          'feta_cheese', 'queso_seco', 'laughing_cow_cheese', 'casein_protein',
          'beans_pinto', 'beans_refried', 'chickpeas',
        ],
        carbs: [
          'brown_rice', 'basmati_rice', 'quinoa', 'whole_wheat_tortilla',
          'whole_wheat_bread', 'keto_buns', 'black_beans', 'mango', 'watermelon',
          'apple', 'orange', 'strawberries', 'raspberries', 'blackberries',
        ],
        vegetables: [
          'yellow_squash', 'jalapeno', 'scallions', 'carrots', 'asparagus',
          'mushrooms', 'snap_peas', 'kale', 'arugula', 'celery', 'radish',
        ],
        fats: [
          'almond_butter', 'cashew_butter', 'chia_seeds', 'flax_seeds',
          'pumpkin_seeds', 'goat_cheese', 'parmesan',
        ],
      },

      bottomTier: {
        proteins: [],
        carbs: [
          'bread', 'tortillas', 'english_muffin', 'bagel_thins', 'pasta',
          'chickpea_pasta', 'granola', 'plantain_ripe', 'plantain_green',
          'kiwi', 'grapes', 'peach',
        ],
        vegetables: [],
        fats: ['shredded_mozzarella', 'mayonnaise'],
        condimentsAndExtras: [
          'ketchup', 'bbq_sauce', 'salad_dressing', 'chocolate_syrup',
          'orange_juice', 'goober',
        ],
      },
    },

    dessertsAndSnacks: {
      topTier: [
        'greek_yogurt_nonfat', 'high_protein_yogurt', 'skyr',
        'cottage_cheese_low_fat', 'rice_cakes', 'banana', 'blueberries',
        'mixed_berries_frozen', 'pb2', 'whey_protein', 'fairlife_milk',
      ],
      middleTier: [
        'halo_top_ice_cream', 'yasso_bars', 'sugar_free_pudding',
        'protein_mug_cake', 'protein_brownie', 'dark_chocolate_squares',
      ],
      bottomTier: [
        'regular_ice_cream', 'cookies', 'brownies', 'candy', 'high_sugar_pastries',
      ],
    },

    housePriority: {
      proteins: [
        'egg_whites', 'eggs', 'greek_yogurt_nonfat', 'cottage_cheese_low_fat',
        'fairlife_milk', 'whey_protein', 'vanilla_protein_powder',
        'chocolate_protein_powder', 'reduced_fat_mozzarella',
      ],
      carbs: [
        'oats', 'white_rice', 'keto_bread', 'keto_buns', 'low_carb_tortillas',
        'banana', 'blueberries', 'mixed_berries_frozen', 'watermelon',
      ],
      fats: ['pb2', 'peanut_butter', 'avocado'],
      vegetables: [
        'lettuce', 'mixed_greens', 'spinach', 'carrots', 'red_cabbage', 'green_onions',
      ],
      condimentsAndExtras: [
        'mustard', 'pickles', 'hot_sauce', 'cooking_spray', 'sparkling_water',
      ],
    },

    cookbookCore: {
      proteins: [
        'eggs', 'egg_whites', 'greek_yogurt_nonfat', 'cottage_cheese',
        'cottage_cheese_low_fat', 'feta_cheese', 'queso_seco',
        'reduced_fat_mozzarella', 'light_cheddar', 'laughing_cow_cheese',
        'whey_protein', 'vanilla_protein_powder', 'chocolate_protein_powder',
        'black_beans',
      ],
      carbs: [
        'oats', 'oat_flour', 'corn_tortillas', 'whole_wheat_tortilla',
        'low_carb_tortillas', 'white_rice', 'sweet_potato', 'russet_potato',
        'plantain_ripe', 'plantain_green', 'whole_wheat_bread', 'keto_bread',
        'keto_buns', 'banana', 'blueberries', 'mango', 'pineapple',
        'granola', 'black_beans',
      ],
      vegetables: [
        'roma_tomato', 'red_onion', 'yellow_onion', 'garlic', 'red_bell_pepper',
        'green_bell_pepper', 'zucchini', 'spinach', 'romaine', 'iceberg_lettuce',
        'red_cabbage', 'green_beans', 'cauliflower', 'yellow_squash', 'cilantro',
        'jalapeno', 'scallions',
      ],
      fats: [
        'avocado', 'olive_oil', 'pb2', 'peanut_butter', 'walnuts',
        'light_cheddar', 'feta_cheese', 'laughing_cow_cheese',
      ],
      saucesSeasonings: [
        'cooking_spray', 'paprika', 'smoked_paprika', 'garlic_powder', 'onion_powder',
        'salt', 'black_pepper', 'lime_juice', 'yellow_mustard', 'goya_tomato_sauce',
        'sazon', 'adobo', 'mrs_dash_everything_bagel', 'mrs_dash_garlic_herb',
        'cinnamon', 'vanilla_extract', 'sugar_free_syrup', 'sugar_free_chocolate_syrup',
        'monkfruit_sweetener', 'splenda', 'cocoa_powder', 'pesto',
      ],
    },

    expansionPool: {
      proteins: [
        'beans_pinto', 'beans_refried', 'chickpeas', 'casein_protein',
      ],
      carbs: ['brown_rice', 'basmati_rice', 'quinoa'],
      vegetables: [
        'asparagus', 'mushrooms', 'snap_peas', 'kale',
        'arugula', 'celery', 'radish',
      ],
      fruits: [
        'strawberries', 'raspberries', 'blackberries', 'apple',
        'orange', 'kiwi', 'grapes', 'peach',
      ],
      fats: [
        'almond_butter', 'cashew_butter', 'chia_seeds', 'flax_seeds',
        'pumpkin_seeds', 'parmesan', 'goat_cheese',
      ],
    },

    mealTemplates: {
      breakfast: [
        {
          name: 'vegetarian_protein_egg_scramble_plate',
          proteinOptions: ['egg_whites', 'eggs', 'greek_yogurt_nonfat', 'black_beans'],
          carbOptions: ['oats', 'sweet_potato', 'corn_tortillas', 'low_carb_tortillas', 'keto_bread'],
          vegOptions: ['spinach', 'red_bell_pepper', 'green_bell_pepper', 'yellow_onion', 'roma_tomato', 'green_onions'],
          fatOptions: ['avocado', 'feta_cheese', 'light_cheddar'],
          styleTags: ['savory_breakfast', 'high_protein', 'cookbook_aligned', 'vegetarian'],
        },
        {
          name: 'vegetarian_protein_oats_or_baked_oats',
          proteinOptions: ['whey_protein', 'vanilla_protein_powder', 'chocolate_protein_powder', 'greek_yogurt_nonfat'],
          carbOptions: ['oats', 'oat_flour', 'banana', 'blueberries'],
          fatOptions: ['pb2', 'peanut_butter', 'walnuts'],
          styleTags: ['sweet_breakfast', 'meal_prep_friendly', 'macro_friendly', 'vegetarian'],
        },
        {
          name: 'vegetarian_protein_toast_or_flatbread',
          proteinOptions: ['egg_whites', 'eggs', 'greek_yogurt_nonfat', 'cottage_cheese'],
          carbOptions: ['keto_bread', 'whole_wheat_tortilla', 'low_carb_tortillas'],
          vegOptions: ['romaine', 'roma_tomato', 'red_onion'],
          fatOptions: ['pesto', 'avocado', 'feta_cheese'],
          styleTags: ['quick_breakfast', 'portable', 'balanced', 'vegetarian'],
        },
        {
          name: 'vegetarian_banana_oats_protein_shake',
          proteinOptions: ['whey_protein', 'vanilla_protein_powder', 'chocolate_protein_powder', 'fairlife_milk'],
          carbOptions: ['banana', 'oats', 'blueberries', 'mixed_berries_frozen', 'pineapple'],
          fatOptions: ['pb2'],
          styleTags: ['top_tier', 'bodybuilding_staple', 'post_workout', 'quick', 'repeatable', 'vegetarian'],
        },
      ],

      lunch: [
        {
          name: 'vegetarian_protein_rice_bowl',
          proteinOptions: ['eggs', 'egg_whites', 'black_beans', 'tofu', 'tempeh', 'cottage_cheese'],
          carbOptions: ['white_rice', 'jasmine_rice', 'sweet_potato', 'black_beans'],
          vegOptions: ['red_cabbage', 'romaine', 'red_bell_pepper', 'green_bell_pepper', 'red_onion', 'roma_tomato', 'cilantro'],
          fatOptions: ['avocado', 'feta_cheese', 'light_cheddar'],
          sauceOptions: ['hot_sauce', 'goya_tomato_sauce', 'salsa_verde', 'greek_yogurt_sauce'],
          styleTags: ['bowl', 'meal_prep', 'high_protein', 'vegetarian'],
        },
        {
          name: 'vegetarian_tacos_wraps_or_taquitos',
          proteinOptions: ['black_beans', 'eggs', 'egg_whites', 'tofu', 'tempeh'],
          carbOptions: ['corn_tortillas', 'whole_wheat_tortilla', 'low_carb_tortillas', 'lettuce_wrap'],
          vegOptions: ['red_cabbage', 'red_onion', 'cilantro', 'romaine', 'roma_tomato'],
          fatOptions: ['avocado', 'queso_seco', 'reduced_fat_mozzarella', 'feta_cheese'],
          sauceOptions: ['goya_tomato_sauce', 'hot_sauce', 'chipotle_sauce', 'lime_juice'],
          styleTags: ['latin_high_protein', 'crispy_option', 'macro_friendly', 'vegetarian'],
        },
        {
          name: 'vegetarian_salad_or_lettuce_wrap_meal',
          proteinOptions: ['hard_boiled_eggs', 'greek_yogurt_nonfat', 'cottage_cheese', 'tofu'],
          vegOptions: ['lettuce', 'mixed_greens', 'romaine', 'cucumber', 'roma_tomato', 'red_onion'],
          fatOptions: ['avocado', 'feta_cheese', 'goat_cheese'],
          sauceOptions: ['salad_dressing', 'greek_yogurt_sauce', 'mustard'],
          styleTags: ['lighter_meal', 'high_protein', 'quick', 'vegetarian'],
        },
      ],

      dinner: [
        {
          name: 'vegetarian_skillet_protein_and_veg',
          proteinOptions: ['eggs', 'egg_whites', 'black_beans', 'tofu', 'tempeh', 'lentils'],
          carbOptions: ['white_rice', 'jasmine_rice', 'russet_potato', 'sweet_potato', 'black_beans'],
          vegOptions: ['zucchini', 'red_bell_pepper', 'green_bell_pepper', 'yellow_onion', 'cauliflower', 'yellow_squash', 'broccoli'],
          fatOptions: ['olive_oil', 'avocado', 'feta_cheese', 'light_cheddar'],
          sauceOptions: ['bbq_sauce', 'goya_tomato_sauce', 'hot_sauce'],
          styleTags: ['home_style', 'high_protein', 'balanced', 'vegetarian'],
        },
        {
          name: 'vegetarian_comfort_macro_plate',
          proteinOptions: ['black_beans', 'eggs', 'egg_whites', 'tofu', 'lentils'],
          carbOptions: ['white_rice', 'corn_tortillas', 'low_carb_tortillas', 'plantain_green', 'plantain_ripe', 'russet_potato'],
          vegOptions: ['red_cabbage', 'mixed_greens', 'roma_tomato', 'red_onion', 'cilantro'],
          fatOptions: ['greek_yogurt_nonfat', 'avocado', 'queso_seco', 'feta_cheese'],
          styleTags: ['comfort_food', 'cookbook_aligned', 'cultural', 'vegetarian'],
        },
        {
          name: 'vegetarian_soup_or_bowl_meal',
          proteinOptions: ['black_beans', 'lentils', 'tofu', 'eggs'],
          carbOptions: ['white_rice', 'beans_pinto', 'russet_potato'],
          vegOptions: ['roma_tomato', 'red_onion', 'garlic', 'cauliflower', 'yellow_squash', 'cilantro', 'scallions'],
          styleTags: ['warm_meal', 'high_volume', 'cookbook_aligned', 'vegetarian'],
        },
      ],

      snacks: [
        {
          name: 'vegetarian_yogurt_parfait',
          proteinOptions: ['greek_yogurt_nonfat', 'high_protein_yogurt', 'skyr'],
          carbOptions: ['blueberries', 'banana', 'mixed_berries_frozen'],
          fatOptions: ['pb2', 'peanut_butter'],
          styleTags: ['easy', 'sweet', 'high_protein', 'vegetarian'],
        },
        {
          name: 'vegetarian_protein_shake',
          proteinOptions: ['whey_protein', 'vanilla_protein_powder', 'chocolate_protein_powder', 'fairlife_milk'],
          carbOptions: ['banana', 'blueberries', 'mixed_berries_frozen', 'oats'],
          fatOptions: ['pb2', 'peanut_butter'],
          styleTags: ['fast', 'post_workout', 'portable', 'vegetarian'],
        },
        {
          name: 'vegetarian_protein_snack_plate',
          proteinOptions: ['hard_boiled_eggs', 'greek_yogurt_nonfat', 'cottage_cheese_low_fat', 'reduced_fat_mozzarella'],
          carbOptions: ['rice_cakes', 'keto_bread', 'apple', 'orange', 'strawberries', 'raspberries', 'blackberries'],
          fatOptions: ['pickles', 'mustard', 'pb2'],
          styleTags: ['savory', 'quick', 'simple', 'vegetarian'],
        },
        {
          name: 'vegetarian_protein_ice_cream_bowl',
          proteinOptions: ['halo_top_ice_cream', 'greek_yogurt_nonfat', 'high_protein_yogurt'],
          carbOptions: ['banana', 'blueberries', 'mixed_berries_frozen'],
          fatOptions: ['pb2', 'dark_chocolate_squares'],
          styleTags: ['dessert', 'macro_friendly', 'sweet', 'satisfying', 'vegetarian'],
        },
        {
          name: 'vegetarian_greek_yogurt_dessert_bowl',
          proteinOptions: ['greek_yogurt_nonfat', 'high_protein_yogurt', 'skyr', 'cottage_cheese_low_fat'],
          carbOptions: ['blueberries', 'mixed_berries_frozen', 'banana', 'rice_cakes'],
          fatOptions: ['pb2', 'peanut_butter', 'dark_chocolate_squares'],
          styleTags: ['dessert', 'high_protein', 'sweet', 'easy', 'vegetarian'],
        },
        {
          name: 'vegetarian_protein_mug_cake_or_brownie',
          proteinOptions: ['whey_protein', 'vanilla_protein_powder', 'chocolate_protein_powder'],
          carbOptions: ['oat_flour', 'banana'],
          fatOptions: ['pb2', 'peanut_butter'],
          styleTags: ['dessert', 'macro_friendly', 'sweet', 'indulgent', 'vegetarian'],
        },
        {
          name: 'vegetarian_rice_cake_sweet_snack',
          proteinOptions: ['whey_protein', 'greek_yogurt_nonfat', 'fairlife_milk'],
          carbOptions: ['rice_cakes', 'banana', 'blueberries'],
          fatOptions: ['pb2', 'peanut_butter', 'dark_chocolate_squares'],
          styleTags: ['dessert', 'quick', 'crunchy', 'sweet', 'vegetarian'],
        },
      ],
    },

    treatFoods: [
      'frozen_pizza', 'chocolate_syrup', 'goober', 'high_sugar_spreads',
    ],

    treatFoodRules: {
      allowed: true,
      maxPerDay: 1,
      preferHigherProteinAlternativeFirst: true,
    },
  },

  // ─────────────────────────────────────────────────────────────────────────────
  // VEGAN
  // ─────────────────────────────────────────────────────────────────────────────
  vegan: {
    dietType: 'vegan',
    label: 'Vegan',
    description:
      'Vegan physique-focused ingredient pool with no animal products. Prioritizes plant protein staples, legumes, tofu, tempeh, seitan, and plant-based protein powder.',
    isDefault: false,

    rules: {
      excludeIngredients: [
        'chicken_breast', 'chicken_thigh', 'ground_beef', 'lean_ground_beef_93_7',
        'lean_ground_turkey', 'ground_chicken', 'sirloin_steak', 'turkey_bacon',
        'turkey_sausage', 'sausage', 'deli_turkey', 'deli_chicken', 'ham_deli',
        'salmon', 'shrimp', 'tuna', 'tilapia', 'cod',
        'chicken_frozen', 'ground_beef_frozen', 'sausage_frozen', 'frozen_chicken_bites',
        'eggs', 'egg_whites',
        'greek_yogurt_nonfat', 'cottage_cheese', 'cottage_cheese_low_fat',
        'feta_cheese', 'queso_seco', 'reduced_fat_mozzarella', 'shredded_mozzarella',
        'light_cheddar', 'laughing_cow_cheese', 'goat_cheese', 'parmesan',
        'whey_protein', 'casein_protein', 'fairlife_milk', 'fairlife_elite_shake',
        'high_protein_yogurt', 'skyr', 'mayonnaise',
      ],
      requiredProteinWithMainMeals: true,
      minimumProteinGramsPerMainMeal: 25,
      minimumProteinGramsPerSnack: 15,
      prioritizeTopTierFoods: true,
      avoidRepeatingPrimaryProteinInConsecutiveMeals: true,
      avoidRepeatingExactMealWithinDays: 5,
      maxTreatMealsPerDay: 1,
      allowProteinPowderRecipes: true,
      allowCulturalMeals: true,
      notes: [
        'Build meals protein-first using tofu, tempeh, seitan, edamame, lentils, chickpeas, black beans, and plant protein powder.',
        'Use topTier foods by default. Stack multiple plant proteins to hit 25g+ per meal.',
        'Use nutritional yeast and hemp seeds for extra protein boosts.',
        'Keep cookbook-style flavor profiles: tomato, onion, garlic, cilantro, lime, beans, tortillas, plantains.',
      ],
    },

    ingredientStrategy: {
      selectionOrder: ['top_tier', 'middle_tier', 'cookbook_core', 'bottom_tier'],
      rotationStrategy: {
        rotateProteins: true,
        rotateCarbBases: true,
        rotateVegetables: true,
        rotateFlavorProfiles: true,
        rotateCookingMethods: true,
      },
      cookingMethodPool: [
        'skillet', 'air_fryer', 'baked', 'stovetop', 'blended', 'wrap',
        'bowl', 'tacos', 'smoothie', 'baked_oats', 'stir_fry', 'roasted',
      ],
      flavorProfiles: [
        'latin_high_protein', 'asian_stir_fry', 'mediterranean',
        'sweet_breakfast', 'savory_breakfast', 'spicy_tomato_garlic',
        'bean_forward', 'macro_friendly_comfort',
      ],
    },

    ingredientHierarchy: {
      topTier: {
        proteins: [
          'tofu', 'tempeh', 'edamame', 'black_beans', 'lentils', 'chickpeas',
          'pea_protein_powder', 'plant_protein_powder', 'hemp_seeds', 'nutritional_yeast',
        ],
        carbs: [
          'white_rice', 'jasmine_rice', 'oats', 'oat_flour', 'sweet_potato',
          'russet_potato', 'rice_cakes', 'corn_tortillas', 'banana',
          'blueberries', 'mixed_berries_frozen', 'pineapple',
        ],
        vegetables: [
          'spinach', 'mixed_greens', 'lettuce', 'romaine', 'zucchini',
          'broccoli', 'green_beans', 'cauliflower', 'cucumber', 'red_cabbage',
          'roma_tomato', 'red_bell_pepper', 'green_bell_pepper', 'yellow_onion',
          'red_onion', 'cilantro', 'mushrooms',
        ],
        fats: ['avocado', 'olive_oil', 'pb2', 'peanut_butter', 'walnuts', 'tahini'],
      },
      middleTier: {
        proteins: [
          'seitan', 'beans_pinto', 'beans_refried', 'soy_milk_protein',
        ],
        carbs: [
          'brown_rice', 'basmati_rice', 'quinoa', 'whole_wheat_tortilla',
          'whole_wheat_bread', 'chickpea_pasta', 'mango', 'watermelon',
          'apple', 'orange', 'strawberries', 'raspberries',
        ],
        vegetables: [
          'yellow_squash', 'jalapeno', 'scallions', 'carrots', 'asparagus',
          'snap_peas', 'kale', 'arugula', 'celery',
        ],
        fats: [
          'almond_butter', 'cashew_butter', 'chia_seeds', 'flax_seeds',
          'pumpkin_seeds', 'coconut_oil',
        ],
      },
      bottomTier: {
        proteins: [],
        carbs: [
          'bread', 'tortillas', 'pasta', 'granola', 'plantain_ripe',
          'plantain_green', 'kiwi', 'grapes', 'peach',
        ],
        vegetables: [],
        fats: ['vegan_mayo'],
        condimentsAndExtras: ['bbq_sauce', 'salad_dressing', 'chocolate_syrup'],
      },
    },

    dessertsAndSnacks: {
      topTier: [
        'rice_cakes', 'banana', 'blueberries', 'mixed_berries_frozen',
        'pb2', 'peanut_butter', 'plant_protein_powder',
      ],
      middleTier: [
        'dairy_free_ice_cream', 'dark_chocolate_squares', 'protein_brownie_vegan',
        'sugar_free_pudding_vegan', 'nice_cream',
      ],
      bottomTier: [
        'regular_ice_cream_vegan', 'cookies_vegan', 'candy', 'high_sugar_pastries',
      ],
    },

    housePriority: {
      proteins: ['tofu', 'tempeh', 'black_beans', 'lentils', 'pea_protein_powder', 'plant_protein_powder', 'edamame'],
      carbs: ['oats', 'white_rice', 'banana', 'blueberries', 'mixed_berries_frozen', 'corn_tortillas'],
      fats: ['pb2', 'peanut_butter', 'avocado'],
      vegetables: ['lettuce', 'mixed_greens', 'spinach', 'carrots', 'red_cabbage'],
    },

    cookbookCore: {
      proteins: [
        'tofu', 'tempeh', 'edamame', 'seitan', 'black_beans', 'lentils',
        'chickpeas', 'beans_pinto', 'pea_protein_powder', 'plant_protein_powder',
        'hemp_seeds', 'nutritional_yeast',
      ],
      carbs: [
        'oats', 'oat_flour', 'corn_tortillas', 'whole_wheat_tortilla',
        'white_rice', 'sweet_potato', 'russet_potato', 'plantain_ripe',
        'plantain_green', 'whole_wheat_bread', 'banana', 'blueberries',
        'mango', 'pineapple', 'black_beans',
      ],
      vegetables: [
        'roma_tomato', 'red_onion', 'yellow_onion', 'garlic', 'red_bell_pepper',
        'green_bell_pepper', 'zucchini', 'spinach', 'romaine', 'red_cabbage',
        'green_beans', 'cauliflower', 'cilantro', 'jalapeno', 'scallions', 'mushrooms',
      ],
      fats: ['avocado', 'olive_oil', 'pb2', 'peanut_butter', 'walnuts', 'tahini', 'coconut_oil'],
      saucesSeasonings: [
        'cooking_spray', 'paprika', 'smoked_paprika', 'garlic_powder', 'onion_powder',
        'salt', 'black_pepper', 'lime_juice', 'goya_tomato_sauce', 'sazon', 'adobo',
        'soy_sauce', 'sriracha', 'cinnamon', 'vanilla_extract',
        'sugar_free_syrup', 'monkfruit_sweetener', 'cocoa_powder', 'cumin', 'oregano',
      ],
    },

    expansionPool: {
      proteins: ['seitan', 'soy_milk_protein'],
      carbs: ['quinoa', 'brown_rice', 'basmati_rice', 'chickpea_pasta'],
      vegetables: ['asparagus', 'snap_peas', 'kale', 'arugula', 'celery', 'radish'],
      fruits: ['strawberries', 'raspberries', 'blackberries', 'apple', 'orange', 'kiwi', 'grapes', 'peach'],
      fats: ['almond_butter', 'cashew_butter', 'chia_seeds', 'flax_seeds', 'pumpkin_seeds'],
    },

    mealTemplates: {
      breakfast: [
        {
          name: 'vegan_tofu_scramble_plate',
          proteinOptions: ['tofu', 'black_beans', 'tempeh'],
          carbOptions: ['corn_tortillas', 'sweet_potato', 'oats', 'whole_wheat_bread'],
          vegOptions: ['spinach', 'red_bell_pepper', 'yellow_onion', 'roma_tomato'],
          fatOptions: ['avocado', 'olive_oil'],
          styleTags: ['savory_breakfast', 'high_protein', 'vegan'],
        },
        {
          name: 'vegan_protein_oats',
          proteinOptions: ['pea_protein_powder', 'plant_protein_powder', 'hemp_seeds'],
          carbOptions: ['oats', 'oat_flour', 'banana', 'blueberries'],
          fatOptions: ['pb2', 'peanut_butter', 'walnuts'],
          styleTags: ['sweet_breakfast', 'macro_friendly', 'vegan'],
        },
        {
          name: 'vegan_protein_smoothie',
          proteinOptions: ['pea_protein_powder', 'plant_protein_powder', 'hemp_seeds'],
          carbOptions: ['banana', 'blueberries', 'mixed_berries_frozen', 'oats', 'pineapple'],
          fatOptions: ['pb2', 'peanut_butter'],
          styleTags: ['quick', 'post_workout', 'vegan'],
        },
      ],
      lunch: [
        {
          name: 'vegan_protein_rice_bowl',
          proteinOptions: ['tofu', 'tempeh', 'black_beans', 'lentils', 'chickpeas'],
          carbOptions: ['white_rice', 'jasmine_rice', 'sweet_potato', 'quinoa'],
          vegOptions: ['red_cabbage', 'romaine', 'red_bell_pepper', 'red_onion', 'cilantro'],
          fatOptions: ['avocado', 'tahini'],
          styleTags: ['bowl', 'meal_prep', 'high_protein', 'vegan'],
        },
        {
          name: 'vegan_tacos_or_wraps',
          proteinOptions: ['black_beans', 'lentils', 'tofu', 'tempeh'],
          carbOptions: ['corn_tortillas', 'whole_wheat_tortilla'],
          vegOptions: ['red_cabbage', 'cilantro', 'romaine', 'roma_tomato', 'red_onion'],
          fatOptions: ['avocado'],
          styleTags: ['latin_high_protein', 'macro_friendly', 'vegan'],
        },
      ],
      dinner: [
        {
          name: 'vegan_stir_fry_bowl',
          proteinOptions: ['tofu', 'tempeh', 'edamame', 'seitan'],
          carbOptions: ['white_rice', 'jasmine_rice', 'rice_noodles'],
          vegOptions: ['broccoli', 'red_bell_pepper', 'zucchini', 'mushrooms', 'snap_peas', 'scallions'],
          fatOptions: ['olive_oil', 'peanut_butter'],
          styleTags: ['asian_stir_fry', 'high_protein', 'vegan'],
        },
        {
          name: 'vegan_comfort_macro_plate',
          proteinOptions: ['black_beans', 'lentils', 'tofu'],
          carbOptions: ['white_rice', 'russet_potato', 'plantain_ripe', 'corn_tortillas'],
          vegOptions: ['red_cabbage', 'roma_tomato', 'red_onion', 'cilantro'],
          fatOptions: ['avocado', 'olive_oil'],
          styleTags: ['comfort_food', 'cookbook_aligned', 'vegan'],
        },
      ],
      snacks: [
        {
          name: 'vegan_protein_shake',
          proteinOptions: ['pea_protein_powder', 'plant_protein_powder'],
          carbOptions: ['banana', 'blueberries', 'mixed_berries_frozen', 'oats'],
          fatOptions: ['pb2', 'peanut_butter'],
          styleTags: ['fast', 'portable', 'vegan'],
        },
        {
          name: 'vegan_rice_cake_snack',
          proteinOptions: ['pea_protein_powder', 'hemp_seeds'],
          carbOptions: ['rice_cakes', 'banana', 'blueberries'],
          fatOptions: ['pb2', 'peanut_butter', 'dark_chocolate_squares'],
          styleTags: ['dessert', 'quick', 'vegan'],
        },
        {
          name: 'vegan_edamame_snack_plate',
          proteinOptions: ['edamame', 'chickpeas', 'hemp_seeds'],
          carbOptions: ['rice_cakes', 'apple', 'orange'],
          fatOptions: ['peanut_butter', 'tahini'],
          styleTags: ['savory', 'simple', 'vegan'],
        },
      ],
    },

    treatFoods: ['cookies_vegan', 'candy', 'high_sugar_pastries'],
    treatFoodRules: { allowed: true, maxPerDay: 1, preferHigherProteinAlternativeFirst: true },
  },

  // ─────────────────────────────────────────────────────────────────────────────
  // PESCATARIAN
  // ─────────────────────────────────────────────────────────────────────────────
  pescatarian: {
    dietType: 'pescatarian',
    label: 'Pescatarian',
    description:
      'Pescatarian physique-focused pool — no land meats. Includes fish, seafood, eggs, dairy. Prioritizes fish, egg whites, and dairy proteins alongside bodybuilding staple carbs.',
    isDefault: false,

    rules: {
      excludeIngredients: [
        'chicken_breast', 'chicken_thigh', 'ground_beef', 'lean_ground_beef_93_7',
        'lean_ground_turkey', 'ground_chicken', 'sirloin_steak', 'turkey_bacon',
        'turkey_sausage', 'sausage', 'deli_turkey', 'deli_chicken', 'ham_deli',
        'chicken_frozen', 'ground_beef_frozen', 'sausage_frozen', 'frozen_chicken_bites',
      ],
      requiredProteinWithMainMeals: true,
      minimumProteinGramsPerMainMeal: 30,
      minimumProteinGramsPerSnack: 20,
      prioritizeTopTierFoods: true,
      avoidRepeatingPrimaryProteinInConsecutiveMeals: true,
      avoidRepeatingExactMealWithinDays: 5,
      maxTreatMealsPerDay: 1,
      allowProteinPowderRecipes: true,
      allowCulturalMeals: true,
      notes: [
        'Build meals protein-first using salmon, shrimp, tuna, cod, tilapia, egg whites, eggs, and Greek yogurt.',
        'Use topTier foods by default. Rotate fish/seafood with egg and dairy proteins.',
        'Keep cookbook-style flavor profiles: tomato, onion, garlic, cilantro, lime, beans, tortillas.',
      ],
    },

    ingredientStrategy: {
      selectionOrder: ['top_tier', 'middle_tier', 'cookbook_core', 'bottom_tier'],
      rotationStrategy: {
        rotateProteins: true, rotateCarbBases: true, rotateVegetables: true,
        rotateFlavorProfiles: true, rotateCookingMethods: true,
      },
      cookingMethodPool: [
        'scramble', 'skillet', 'air_fryer', 'baked', 'grilled', 'stovetop',
        'blended', 'wrap', 'bowl', 'tacos', 'omelette', 'smoothie', 'baked_oats', 'seared',
      ],
      flavorProfiles: [
        'american_high_protein', 'latin_high_protein', 'asian_seafood',
        'sweet_breakfast', 'savory_breakfast', 'macro_friendly_comfort',
        'spicy_tomato_garlic', 'creamy_yogurt_based', 'mediterranean',
      ],
    },

    ingredientHierarchy: {
      topTier: {
        proteins: [
          'egg_whites', 'eggs', 'salmon', 'shrimp', 'tuna', 'cod', 'tilapia',
          'greek_yogurt_nonfat', 'cottage_cheese_low_fat', 'fairlife_milk',
          'whey_protein', 'vanilla_protein_powder', 'chocolate_protein_powder',
          'fairlife_elite_shake',
        ],
        carbs: [
          'white_rice', 'jasmine_rice', 'oats', 'oat_flour', 'sweet_potato',
          'russet_potato', 'rice_cakes', 'keto_bread', 'low_carb_tortillas',
          'corn_tortillas', 'banana', 'blueberries', 'mixed_berries_frozen', 'pineapple',
        ],
        vegetables: [
          'spinach', 'mixed_greens', 'lettuce', 'romaine', 'zucchini', 'broccoli',
          'green_beans', 'cauliflower', 'cucumber', 'red_cabbage', 'roma_tomato',
          'red_bell_pepper', 'green_bell_pepper', 'yellow_onion', 'red_onion', 'cilantro',
        ],
        fats: ['avocado', 'olive_oil', 'pb2', 'peanut_butter', 'walnuts'],
      },
      middleTier: {
        proteins: [
          'cottage_cheese', 'reduced_fat_mozzarella', 'light_cheddar',
          'high_protein_yogurt', 'skyr', 'casein_protein', 'feta_cheese',
          'black_beans', 'lentils', 'chickpeas', 'tofu',
        ],
        carbs: [
          'brown_rice', 'basmati_rice', 'quinoa', 'whole_wheat_tortilla',
          'whole_wheat_bread', 'keto_buns', 'black_beans', 'beans_pinto',
          'mango', 'watermelon', 'apple', 'orange', 'strawberries', 'raspberries',
        ],
        vegetables: [
          'yellow_squash', 'jalapeno', 'scallions', 'carrots', 'asparagus',
          'mushrooms', 'snap_peas', 'kale', 'arugula',
        ],
        fats: [
          'feta_cheese', 'queso_seco', 'laughing_cow_cheese', 'almond_butter',
          'chia_seeds', 'flax_seeds', 'parmesan', 'goat_cheese',
        ],
      },
      bottomTier: {
        proteins: [],
        carbs: ['bread', 'tortillas', 'pasta', 'granola', 'plantain_ripe', 'plantain_green'],
        vegetables: [],
        fats: ['shredded_mozzarella', 'mayonnaise'],
        condimentsAndExtras: ['ketchup', 'bbq_sauce', 'salad_dressing', 'chocolate_syrup'],
      },
    },

    dessertsAndSnacks: {
      topTier: [
        'greek_yogurt_nonfat', 'high_protein_yogurt', 'skyr', 'cottage_cheese_low_fat',
        'rice_cakes', 'banana', 'blueberries', 'mixed_berries_frozen', 'pb2', 'whey_protein', 'fairlife_milk',
      ],
      middleTier: ['halo_top_ice_cream', 'yasso_bars', 'sugar_free_pudding', 'protein_mug_cake', 'protein_brownie', 'dark_chocolate_squares'],
      bottomTier: ['regular_ice_cream', 'cookies', 'brownies', 'candy', 'high_sugar_pastries'],
    },

    housePriority: {
      proteins: ['egg_whites', 'eggs', 'salmon', 'shrimp', 'tuna', 'greek_yogurt_nonfat', 'fairlife_milk', 'whey_protein'],
      carbs: ['oats', 'white_rice', 'keto_bread', 'low_carb_tortillas', 'banana', 'blueberries', 'mixed_berries_frozen'],
      fats: ['pb2', 'peanut_butter', 'avocado'],
      vegetables: ['lettuce', 'mixed_greens', 'spinach', 'carrots', 'red_cabbage'],
    },

    cookbookCore: {
      proteins: [
        'eggs', 'egg_whites', 'salmon', 'shrimp', 'tuna', 'cod', 'tilapia',
        'greek_yogurt_nonfat', 'cottage_cheese', 'cottage_cheese_low_fat', 'feta_cheese',
        'reduced_fat_mozzarella', 'whey_protein', 'vanilla_protein_powder', 'chocolate_protein_powder',
      ],
      carbs: [
        'oats', 'oat_flour', 'corn_tortillas', 'whole_wheat_tortilla', 'low_carb_tortillas',
        'white_rice', 'sweet_potato', 'russet_potato', 'whole_wheat_bread', 'keto_bread',
        'keto_buns', 'banana', 'blueberries', 'mango', 'pineapple', 'black_beans',
      ],
      vegetables: [
        'roma_tomato', 'red_onion', 'yellow_onion', 'garlic', 'red_bell_pepper',
        'green_bell_pepper', 'zucchini', 'spinach', 'romaine', 'red_cabbage',
        'green_beans', 'cauliflower', 'cilantro', 'jalapeno', 'scallions',
      ],
      fats: ['avocado', 'olive_oil', 'pb2', 'peanut_butter', 'walnuts', 'feta_cheese'],
      saucesSeasonings: [
        'cooking_spray', 'paprika', 'smoked_paprika', 'garlic_powder', 'onion_powder',
        'salt', 'black_pepper', 'lime_juice', 'yellow_mustard', 'goya_tomato_sauce',
        'sazon', 'adobo', 'soy_sauce', 'cinnamon', 'vanilla_extract',
        'sugar_free_syrup', 'monkfruit_sweetener', 'cocoa_powder', 'pesto',
      ],
    },

    expansionPool: {
      proteins: ['tofu', 'lentils', 'chickpeas', 'casein_protein'],
      carbs: ['brown_rice', 'quinoa', 'chickpea_pasta', 'beans_pinto'],
      vegetables: ['asparagus', 'mushrooms', 'kale', 'arugula', 'snap_peas'],
      fruits: ['strawberries', 'raspberries', 'apple', 'orange', 'kiwi', 'grapes', 'peach'],
      fats: ['almond_butter', 'chia_seeds', 'flax_seeds', 'pumpkin_seeds', 'goat_cheese'],
    },

    mealTemplates: {
      breakfast: [
        { name: 'pescatarian_egg_scramble', proteinOptions: ['egg_whites', 'eggs', 'smoked_salmon'], carbOptions: ['keto_bread', 'oats', 'sweet_potato'], vegOptions: ['spinach', 'roma_tomato', 'red_onion'], fatOptions: ['avocado', 'feta_cheese'], styleTags: ['savory_breakfast', 'high_protein'] },
        { name: 'pescatarian_protein_oats', proteinOptions: ['whey_protein', 'vanilla_protein_powder', 'greek_yogurt_nonfat'], carbOptions: ['oats', 'banana', 'blueberries'], fatOptions: ['pb2', 'peanut_butter'], styleTags: ['sweet_breakfast', 'macro_friendly'] },
        { name: 'pescatarian_protein_shake', proteinOptions: ['whey_protein', 'chocolate_protein_powder', 'fairlife_milk'], carbOptions: ['banana', 'oats', 'mixed_berries_frozen'], fatOptions: ['pb2'], styleTags: ['quick', 'post_workout'] },
      ],
      lunch: [
        { name: 'pescatarian_fish_rice_bowl', proteinOptions: ['salmon', 'shrimp', 'tuna', 'cod'], carbOptions: ['white_rice', 'jasmine_rice', 'sweet_potato'], vegOptions: ['red_cabbage', 'romaine', 'cucumber', 'red_onion', 'cilantro'], fatOptions: ['avocado'], styleTags: ['bowl', 'high_protein'] },
        { name: 'pescatarian_fish_tacos', proteinOptions: ['shrimp', 'cod', 'tilapia'], carbOptions: ['corn_tortillas', 'low_carb_tortillas'], vegOptions: ['red_cabbage', 'cilantro', 'roma_tomato'], fatOptions: ['avocado', 'feta_cheese'], styleTags: ['latin_high_protein', 'macro_friendly'] },
      ],
      dinner: [
        { name: 'pescatarian_grilled_fish_plate', proteinOptions: ['salmon', 'cod', 'tilapia', 'shrimp'], carbOptions: ['white_rice', 'sweet_potato', 'russet_potato'], vegOptions: ['broccoli', 'zucchini', 'asparagus', 'green_beans'], fatOptions: ['olive_oil', 'avocado'], styleTags: ['home_style', 'high_protein'] },
        { name: 'pescatarian_shrimp_stir_fry', proteinOptions: ['shrimp', 'tofu', 'eggs'], carbOptions: ['white_rice', 'jasmine_rice'], vegOptions: ['broccoli', 'red_bell_pepper', 'snap_peas', 'scallions'], fatOptions: ['olive_oil'], styleTags: ['asian_seafood', 'high_protein'] },
      ],
      snacks: [
        { name: 'pescatarian_yogurt_parfait', proteinOptions: ['greek_yogurt_nonfat', 'high_protein_yogurt', 'skyr'], carbOptions: ['blueberries', 'banana', 'mixed_berries_frozen'], fatOptions: ['pb2', 'peanut_butter'], styleTags: ['easy', 'sweet', 'high_protein'] },
        { name: 'pescatarian_protein_shake', proteinOptions: ['whey_protein', 'fairlife_milk'], carbOptions: ['banana', 'oats'], fatOptions: ['pb2'], styleTags: ['fast', 'portable'] },
        { name: 'pescatarian_protein_ice_cream_bowl', proteinOptions: ['halo_top_ice_cream', 'greek_yogurt_nonfat'], carbOptions: ['banana', 'blueberries'], fatOptions: ['pb2', 'dark_chocolate_squares'], styleTags: ['dessert', 'macro_friendly'] },
      ],
    },

    treatFoods: ['frozen_pizza', 'chocolate_syrup', 'goober', 'high_sugar_spreads'],
    treatFoodRules: { allowed: true, maxPerDay: 1, preferHigherProteinAlternativeFirst: true },
  },

  // ─────────────────────────────────────────────────────────────────────────────
  // KETO
  // ─────────────────────────────────────────────────────────────────────────────
  keto: {
    dietType: 'keto',
    label: 'Ketogenic',
    description:
      'Ketogenic physique-focused pool — very low carb (<50g/day), high fat, moderate protein. Prioritizes fatty proteins, low-carb vegetables, and healthy fats.',
    isDefault: false,

    rules: {
      excludeIngredients: [
        'oats', 'oat_flour', 'rice', 'white_rice', 'brown_rice', 'jasmine_rice',
        'basmati_rice', 'quinoa', 'pasta', 'chickpea_pasta', 'bread', 'whole_wheat_bread',
        'tortillas', 'whole_wheat_tortilla', 'corn_tortillas',
        'sweet_potato', 'russet_potato', 'plantain_ripe', 'plantain_green',
        'banana', 'mango', 'pineapple', 'grapes', 'watermelon',
        'black_beans', 'beans_pinto', 'beans_refried', 'lentils', 'chickpeas',
        'granola', 'english_muffin', 'bagel_thins', 'rice_cakes', 'rice_noodles',
        'sugar_free_syrup', 'orange_juice', 'chocolate_syrup',
      ],
      requiredProteinWithMainMeals: true,
      minimumProteinGramsPerMainMeal: 30,
      minimumProteinGramsPerSnack: 15,
      prioritizeTopTierFoods: true,
      avoidRepeatingPrimaryProteinInConsecutiveMeals: true,
      avoidRepeatingExactMealWithinDays: 5,
      maxTreatMealsPerDay: 1,
      allowProteinPowderRecipes: true,
      notes: [
        'Keep net carbs under 50g per day across all meals.',
        'Build meals fat-first then protein: fatty cuts, cheese, avocado, olive oil, nuts.',
        'Use topTier foods by default. Vegetables must be low-carb only.',
        'Keto bread, low-carb tortillas, and almond flour are the primary carb vehicles.',
      ],
    },

    ingredientStrategy: {
      selectionOrder: ['top_tier', 'middle_tier', 'bottom_tier'],
      rotationStrategy: {
        rotateProteins: true, rotateCarbBases: true, rotateVegetables: true,
        rotateFlavorProfiles: true, rotateCookingMethods: true,
      },
      cookingMethodPool: [
        'scramble', 'skillet', 'air_fryer', 'baked', 'grilled', 'stovetop',
        'blended', 'omelette', 'seared', 'roasted',
      ],
      flavorProfiles: [
        'american_high_protein', 'savory_breakfast', 'creamy_cheese',
        'spicy_tomato_garlic', 'butter_garlic', 'bacon_ranch',
      ],
    },

    ingredientHierarchy: {
      topTier: {
        proteins: [
          'egg_whites', 'eggs', 'chicken_breast', 'chicken_thigh', 'salmon',
          'shrimp', 'sirloin_steak', 'lean_ground_beef_93_7', 'ground_beef',
          'greek_yogurt_nonfat', 'cottage_cheese_low_fat', 'whey_protein',
          'vanilla_protein_powder', 'chocolate_protein_powder', 'fairlife_milk',
        ],
        carbs: [
          'keto_bread', 'keto_buns', 'low_carb_tortillas', 'almond_flour',
          'coconut_flour', 'blueberries', 'mixed_berries_frozen',
        ],
        vegetables: [
          'spinach', 'mixed_greens', 'lettuce', 'romaine', 'zucchini',
          'broccoli', 'cauliflower', 'cucumber', 'green_beans', 'celery',
          'mushrooms', 'red_bell_pepper', 'asparagus',
        ],
        fats: [
          'avocado', 'olive_oil', 'butter', 'coconut_oil', 'heavy_cream',
          'cream_cheese', 'pb2', 'peanut_butter', 'walnuts', 'pecans',
          'macadamia_nuts', 'MCT_oil',
        ],
      },
      middleTier: {
        proteins: [
          'turkey_bacon', 'turkey_sausage', 'sausage', 'deli_turkey', 'deli_chicken',
          'tuna', 'cod', 'tilapia', 'reduced_fat_mozzarella', 'light_cheddar',
          'feta_cheese', 'parmesan', 'casein_protein',
        ],
        carbs: ['strawberries', 'raspberries', 'blackberries'],
        vegetables: [
          'red_cabbage', 'roma_tomato', 'yellow_onion', 'red_onion',
          'jalapeno', 'scallions', 'yellow_squash',
        ],
        fats: [
          'queso_seco', 'goat_cheese', 'laughing_cow_cheese', 'almond_butter',
          'cashew_butter', 'chia_seeds', 'flax_seeds', 'pumpkin_seeds',
        ],
      },
      bottomTier: {
        proteins: ['ham_deli'],
        carbs: ['apple'],
        vegetables: [],
        fats: ['shredded_mozzarella', 'mayonnaise'],
        condimentsAndExtras: ['ketchup', 'bbq_sauce'],
      },
    },

    dessertsAndSnacks: {
      topTier: [
        'greek_yogurt_nonfat', 'cottage_cheese_low_fat', 'blueberries',
        'mixed_berries_frozen', 'pb2', 'whey_protein', 'cream_cheese', 'walnuts', 'pecans',
      ],
      middleTier: [
        'halo_top_ice_cream', 'sugar_free_jello', 'dark_chocolate_squares',
        'keto_fat_bombs', 'protein_mug_cake', 'protein_brownie',
      ],
      bottomTier: ['regular_ice_cream', 'cookies', 'candy'],
    },

    housePriority: {
      proteins: ['egg_whites', 'eggs', 'chicken_breast', 'ground_beef', 'salmon', 'greek_yogurt_nonfat', 'fairlife_milk', 'whey_protein'],
      carbs: ['keto_bread', 'keto_buns', 'low_carb_tortillas', 'blueberries', 'mixed_berries_frozen'],
      fats: ['avocado', 'olive_oil', 'butter', 'pb2', 'peanut_butter', 'cream_cheese'],
      vegetables: ['spinach', 'mixed_greens', 'broccoli', 'cauliflower', 'cucumber'],
    },

    cookbookCore: {
      proteins: [
        'eggs', 'egg_whites', 'chicken_breast', 'chicken_thigh', 'salmon', 'shrimp',
        'sirloin_steak', 'lean_ground_beef_93_7', 'ground_beef', 'turkey_bacon',
        'greek_yogurt_nonfat', 'cottage_cheese_low_fat', 'feta_cheese', 'parmesan',
        'reduced_fat_mozzarella', 'whey_protein', 'vanilla_protein_powder',
      ],
      carbs: ['keto_bread', 'keto_buns', 'low_carb_tortillas', 'almond_flour', 'coconut_flour', 'blueberries', 'mixed_berries_frozen'],
      vegetables: [
        'spinach', 'romaine', 'zucchini', 'broccoli', 'cauliflower', 'cucumber',
        'green_beans', 'mushrooms', 'red_bell_pepper', 'asparagus', 'celery',
        'roma_tomato', 'yellow_onion', 'red_onion', 'garlic', 'jalapeno',
      ],
      fats: ['avocado', 'olive_oil', 'butter', 'coconut_oil', 'heavy_cream', 'cream_cheese', 'pb2', 'peanut_butter', 'walnuts', 'pecans'],
      saucesSeasonings: [
        'cooking_spray', 'paprika', 'smoked_paprika', 'garlic_powder', 'onion_powder',
        'salt', 'black_pepper', 'lime_juice', 'yellow_mustard', 'hot_sauce',
        'soy_sauce', 'cinnamon', 'vanilla_extract', 'monkfruit_sweetener', 'cocoa_powder',
      ],
    },

    expansionPool: {
      proteins: ['tuna', 'cod', 'tilapia', 'sausage', 'casein_protein'],
      carbs: ['strawberries', 'raspberries', 'blackberries'],
      vegetables: ['kale', 'arugula', 'snap_peas', 'radish'],
      fats: ['macadamia_nuts', 'MCT_oil', 'almond_butter', 'cashew_butter', 'chia_seeds', 'flax_seeds'],
    },

    mealTemplates: {
      breakfast: [
        { name: 'keto_egg_scramble', proteinOptions: ['egg_whites', 'eggs', 'turkey_bacon', 'sausage'], carbOptions: ['keto_bread'], vegOptions: ['spinach', 'mushrooms', 'red_bell_pepper'], fatOptions: ['avocado', 'butter', 'feta_cheese'], styleTags: ['savory_breakfast', 'high_fat', 'keto'] },
        { name: 'keto_protein_shake', proteinOptions: ['whey_protein', 'fairlife_milk'], carbOptions: ['blueberries'], fatOptions: ['pb2', 'peanut_butter', 'heavy_cream', 'MCT_oil'], styleTags: ['quick', 'keto'] },
      ],
      lunch: [
        { name: 'keto_chicken_salad_plate', proteinOptions: ['chicken_breast', 'salmon', 'eggs'], carbOptions: ['keto_bread'], vegOptions: ['romaine', 'cucumber', 'roma_tomato', 'red_onion'], fatOptions: ['avocado', 'olive_oil', 'feta_cheese'], styleTags: ['lighter_meal', 'keto'] },
        { name: 'keto_burger_plate', proteinOptions: ['lean_ground_beef_93_7', 'ground_beef', 'chicken_breast'], carbOptions: ['keto_buns', 'low_carb_tortillas'], vegOptions: ['lettuce', 'roma_tomato', 'red_onion', 'cucumber'], fatOptions: ['avocado', 'reduced_fat_mozzarella'], styleTags: ['comfort_food', 'keto'] },
      ],
      dinner: [
        { name: 'keto_steak_and_veg', proteinOptions: ['sirloin_steak', 'salmon', 'chicken_thigh'], carbOptions: [], vegOptions: ['broccoli', 'asparagus', 'zucchini', 'cauliflower'], fatOptions: ['butter', 'olive_oil', 'cream_cheese'], styleTags: ['home_style', 'high_fat', 'keto'] },
        { name: 'keto_skillet', proteinOptions: ['chicken_breast', 'ground_beef', 'shrimp'], carbOptions: ['low_carb_tortillas'], vegOptions: ['zucchini', 'mushrooms', 'red_bell_pepper', 'spinach'], fatOptions: ['olive_oil', 'avocado', 'parmesan'], styleTags: ['skillet', 'keto'] },
      ],
      snacks: [
        { name: 'keto_yogurt_bowl', proteinOptions: ['greek_yogurt_nonfat', 'cottage_cheese_low_fat'], carbOptions: ['blueberries', 'mixed_berries_frozen'], fatOptions: ['pb2', 'walnuts', 'pecans'], styleTags: ['easy', 'keto'] },
        { name: 'keto_protein_shake', proteinOptions: ['whey_protein', 'fairlife_milk'], carbOptions: ['blueberries'], fatOptions: ['pb2', 'heavy_cream'], styleTags: ['fast', 'keto'] },
        { name: 'keto_fat_bomb_snack', proteinOptions: ['cream_cheese', 'whey_protein'], carbOptions: ['dark_chocolate_squares'], fatOptions: ['peanut_butter', 'coconut_oil', 'cocoa_powder'], styleTags: ['dessert', 'keto', 'high_fat'] },
      ],
    },

    treatFoods: ['regular_ice_cream', 'cookies', 'candy'],
    treatFoodRules: { allowed: true, maxPerDay: 1, preferHigherProteinAlternativeFirst: true },
  },

  // ─────────────────────────────────────────────────────────────────────────────
  // DAIRY-FREE
  // ─────────────────────────────────────────────────────────────────────────────
  dairy_free: {
    dietType: 'dairy_free',
    label: 'Dairy-Free',
    description:
      'Dairy-free physique-focused pool — no milk, cheese, yogurt, whey, or casein. Includes meat, fish, eggs. Uses plant milk and plant-based protein powder.',
    isDefault: false,

    rules: {
      excludeIngredients: [
        'greek_yogurt_nonfat', 'cottage_cheese', 'cottage_cheese_low_fat',
        'feta_cheese', 'queso_seco', 'reduced_fat_mozzarella', 'shredded_mozzarella',
        'light_cheddar', 'laughing_cow_cheese', 'goat_cheese', 'parmesan',
        'cream_cheese', 'heavy_cream',
        'whey_protein', 'casein_protein', 'fairlife_milk', 'fairlife_elite_shake',
        'high_protein_yogurt', 'skyr', 'butter',
        'halo_top_ice_cream', 'yasso_bars',
      ],
      requiredProteinWithMainMeals: true,
      minimumProteinGramsPerMainMeal: 30,
      minimumProteinGramsPerSnack: 20,
      prioritizeTopTierFoods: true,
      avoidRepeatingPrimaryProteinInConsecutiveMeals: true,
      avoidRepeatingExactMealWithinDays: 5,
      maxTreatMealsPerDay: 1,
      allowProteinPowderRecipes: true,
      allowCulturalMeals: true,
      notes: [
        'Build meals protein-first using chicken, turkey, beef, fish, eggs, and plant-based protein powder.',
        'Use topTier foods by default. Replace dairy with avocado, nutritional yeast, dairy-free cheese where needed.',
        'Use oat milk, almond milk, or coconut milk for shakes and smoothies.',
      ],
    },

    ingredientStrategy: {
      selectionOrder: ['top_tier', 'middle_tier', 'cookbook_core', 'bottom_tier'],
      rotationStrategy: {
        rotateProteins: true, rotateCarbBases: true, rotateVegetables: true,
        rotateFlavorProfiles: true, rotateCookingMethods: true,
      },
      cookingMethodPool: [
        'scramble', 'skillet', 'air_fryer', 'baked', 'grilled', 'stovetop',
        'blended', 'wrap', 'bowl', 'tacos', 'taquitos', 'omelette', 'smoothie', 'baked_oats',
      ],
      flavorProfiles: [
        'american_high_protein', 'latin_high_protein', 'sweet_breakfast',
        'savory_breakfast', 'macro_friendly_comfort', 'spicy_tomato_garlic',
      ],
    },

    ingredientHierarchy: {
      topTier: {
        proteins: [
          'egg_whites', 'eggs', 'chicken_breast', 'lean_ground_turkey',
          'lean_ground_beef_93_7', 'salmon', 'shrimp', 'tuna',
          'pea_protein_powder', 'plant_protein_powder',
        ],
        carbs: [
          'white_rice', 'jasmine_rice', 'oats', 'oat_flour', 'sweet_potato',
          'russet_potato', 'rice_cakes', 'keto_bread', 'low_carb_tortillas',
          'corn_tortillas', 'banana', 'blueberries', 'mixed_berries_frozen', 'pineapple',
        ],
        vegetables: [
          'spinach', 'mixed_greens', 'lettuce', 'romaine', 'zucchini', 'broccoli',
          'green_beans', 'cauliflower', 'cucumber', 'red_cabbage', 'roma_tomato',
          'red_bell_pepper', 'green_bell_pepper', 'yellow_onion', 'red_onion', 'cilantro',
        ],
        fats: ['avocado', 'olive_oil', 'pb2', 'peanut_butter', 'walnuts', 'coconut_oil'],
      },
      middleTier: {
        proteins: [
          'ground_chicken', 'chicken_thigh', 'sirloin_steak', 'turkey_bacon',
          'turkey_sausage', 'deli_turkey', 'deli_chicken', 'cod', 'tilapia',
          'nutritional_yeast',
        ],
        carbs: [
          'brown_rice', 'basmati_rice', 'quinoa', 'whole_wheat_tortilla',
          'whole_wheat_bread', 'keto_buns', 'black_beans', 'beans_pinto',
          'lentils', 'chickpeas', 'mango', 'watermelon', 'apple', 'orange',
          'strawberries', 'raspberries',
        ],
        vegetables: [
          'yellow_squash', 'jalapeno', 'scallions', 'carrots', 'asparagus',
          'mushrooms', 'snap_peas', 'kale', 'arugula',
        ],
        fats: ['almond_butter', 'cashew_butter', 'chia_seeds', 'flax_seeds', 'pumpkin_seeds', 'tahini'],
      },
      bottomTier: {
        proteins: ['ground_beef', 'sausage', 'ham_deli'],
        carbs: ['bread', 'tortillas', 'pasta', 'granola', 'plantain_ripe', 'plantain_green'],
        vegetables: [],
        fats: ['mayonnaise'],
        condimentsAndExtras: ['ketchup', 'bbq_sauce', 'salad_dressing'],
      },
    },

    dessertsAndSnacks: {
      topTier: ['rice_cakes', 'banana', 'blueberries', 'mixed_berries_frozen', 'pb2', 'pea_protein_powder', 'plant_protein_powder'],
      middleTier: ['dairy_free_ice_cream', 'dark_chocolate_squares', 'sugar_free_pudding_vegan', 'protein_brownie_dairy_free', 'nice_cream'],
      bottomTier: ['regular_ice_cream', 'cookies', 'candy', 'high_sugar_pastries'],
    },

    housePriority: {
      proteins: ['egg_whites', 'eggs', 'chicken_breast', 'lean_ground_beef_93_7', 'deli_turkey', 'pea_protein_powder', 'plant_protein_powder'],
      carbs: ['oats', 'white_rice', 'keto_bread', 'low_carb_tortillas', 'banana', 'blueberries', 'mixed_berries_frozen'],
      fats: ['pb2', 'peanut_butter', 'avocado', 'olive_oil'],
      vegetables: ['lettuce', 'mixed_greens', 'spinach', 'carrots', 'red_cabbage'],
    },

    cookbookCore: {
      proteins: [
        'eggs', 'egg_whites', 'chicken_breast', 'lean_ground_beef_93_7', 'lean_ground_turkey',
        'turkey_bacon', 'salmon', 'shrimp', 'tuna', 'pea_protein_powder', 'plant_protein_powder',
        'nutritional_yeast',
      ],
      carbs: [
        'oats', 'oat_flour', 'corn_tortillas', 'whole_wheat_tortilla', 'low_carb_tortillas',
        'white_rice', 'sweet_potato', 'russet_potato', 'whole_wheat_bread', 'keto_bread',
        'keto_buns', 'banana', 'blueberries', 'mango', 'pineapple', 'black_beans',
      ],
      vegetables: [
        'roma_tomato', 'red_onion', 'yellow_onion', 'garlic', 'red_bell_pepper',
        'green_bell_pepper', 'zucchini', 'spinach', 'romaine', 'red_cabbage',
        'green_beans', 'cauliflower', 'cilantro', 'jalapeno', 'scallions',
      ],
      fats: ['avocado', 'olive_oil', 'pb2', 'peanut_butter', 'walnuts', 'coconut_oil', 'tahini'],
      saucesSeasonings: [
        'cooking_spray', 'paprika', 'smoked_paprika', 'garlic_powder', 'onion_powder',
        'salt', 'black_pepper', 'lime_juice', 'yellow_mustard', 'goya_tomato_sauce',
        'sazon', 'adobo', 'soy_sauce', 'cinnamon', 'vanilla_extract',
        'sugar_free_syrup', 'monkfruit_sweetener', 'cocoa_powder', 'pesto',
      ],
    },

    expansionPool: {
      proteins: ['cod', 'tilapia', 'ground_chicken', 'tofu', 'tempeh'],
      carbs: ['quinoa', 'brown_rice', 'chickpea_pasta', 'lentils'],
      vegetables: ['asparagus', 'mushrooms', 'kale', 'arugula', 'snap_peas'],
      fruits: ['strawberries', 'raspberries', 'apple', 'orange', 'kiwi', 'grapes', 'peach'],
      fats: ['almond_butter', 'cashew_butter', 'chia_seeds', 'flax_seeds', 'pumpkin_seeds'],
    },

    mealTemplates: {
      breakfast: [
        { name: 'dairy_free_egg_scramble', proteinOptions: ['egg_whites', 'eggs', 'turkey_bacon', 'lean_ground_turkey'], carbOptions: ['keto_bread', 'oats', 'sweet_potato', 'corn_tortillas'], vegOptions: ['spinach', 'red_bell_pepper', 'yellow_onion', 'roma_tomato'], fatOptions: ['avocado', 'olive_oil'], styleTags: ['savory_breakfast', 'high_protein', 'dairy_free'] },
        { name: 'dairy_free_protein_oats', proteinOptions: ['pea_protein_powder', 'plant_protein_powder'], carbOptions: ['oats', 'banana', 'blueberries'], fatOptions: ['pb2', 'peanut_butter'], styleTags: ['sweet_breakfast', 'dairy_free'] },
        { name: 'dairy_free_protein_shake', proteinOptions: ['pea_protein_powder', 'plant_protein_powder'], carbOptions: ['banana', 'oats', 'mixed_berries_frozen'], fatOptions: ['pb2'], styleTags: ['quick', 'post_workout', 'dairy_free'] },
      ],
      lunch: [
        { name: 'dairy_free_protein_rice_bowl', proteinOptions: ['chicken_breast', 'lean_ground_beef_93_7', 'salmon', 'shrimp'], carbOptions: ['white_rice', 'jasmine_rice', 'sweet_potato'], vegOptions: ['red_cabbage', 'romaine', 'red_bell_pepper', 'red_onion', 'cilantro'], fatOptions: ['avocado'], styleTags: ['bowl', 'high_protein', 'dairy_free'] },
        { name: 'dairy_free_tacos', proteinOptions: ['chicken_breast', 'lean_ground_beef_93_7', 'shrimp'], carbOptions: ['corn_tortillas', 'low_carb_tortillas'], vegOptions: ['red_cabbage', 'cilantro', 'roma_tomato'], fatOptions: ['avocado'], styleTags: ['latin_high_protein', 'dairy_free'] },
      ],
      dinner: [
        { name: 'dairy_free_skillet', proteinOptions: ['chicken_breast', 'lean_ground_beef_93_7', 'salmon'], carbOptions: ['white_rice', 'sweet_potato', 'russet_potato'], vegOptions: ['zucchini', 'broccoli', 'red_bell_pepper', 'yellow_onion'], fatOptions: ['olive_oil', 'avocado'], styleTags: ['home_style', 'high_protein', 'dairy_free'] },
      ],
      snacks: [
        { name: 'dairy_free_protein_shake', proteinOptions: ['pea_protein_powder', 'plant_protein_powder'], carbOptions: ['banana', 'oats', 'mixed_berries_frozen'], fatOptions: ['pb2', 'peanut_butter'], styleTags: ['fast', 'portable', 'dairy_free'] },
        { name: 'dairy_free_rice_cake_snack', proteinOptions: ['pea_protein_powder', 'deli_turkey', 'eggs'], carbOptions: ['rice_cakes', 'banana', 'blueberries'], fatOptions: ['pb2', 'peanut_butter'], styleTags: ['quick', 'simple', 'dairy_free'] },
        { name: 'dairy_free_nice_cream_bowl', proteinOptions: ['pea_protein_powder', 'plant_protein_powder'], carbOptions: ['banana', 'mixed_berries_frozen'], fatOptions: ['pb2', 'dark_chocolate_squares'], styleTags: ['dessert', 'macro_friendly', 'dairy_free'] },
      ],
    },

    treatFoods: ['frozen_pizza', 'chocolate_syrup', 'goober', 'high_sugar_spreads'],
    treatFoodRules: { allowed: true, maxPerDay: 1, preferHigherProteinAlternativeFirst: true },
  },

  // ─────────────────────────────────────────────────────────────────────────────
  // GLUTEN-FREE
  // ─────────────────────────────────────────────────────────────────────────────
  gluten_free: {
    dietType: 'gluten_free',
    label: 'Gluten-Free',
    description:
      'Gluten-free physique-focused pool — no wheat, barley, rye, or regular oats. Includes all meats, fish, dairy, eggs. Uses rice, potatoes, corn tortillas, and certified GF alternatives.',
    isDefault: false,

    rules: {
      excludeIngredients: [
        'bread', 'whole_wheat_bread', 'whole_wheat_tortilla', 'tortillas',
        'pasta', 'oats', 'oat_flour', 'english_muffin', 'bagel_thins',
        'flour_tortillas', 'pita', 'couscous', 'barley',
      ],
      requiredProteinWithMainMeals: true,
      minimumProteinGramsPerMainMeal: 30,
      minimumProteinGramsPerSnack: 20,
      prioritizeTopTierFoods: true,
      avoidRepeatingPrimaryProteinInConsecutiveMeals: true,
      avoidRepeatingExactMealWithinDays: 5,
      maxTreatMealsPerDay: 1,
      allowProteinPowderRecipes: true,
      allowCulturalMeals: true,
      notes: [
        'Build meals using naturally GF carbs: rice, potatoes, corn tortillas, rice cakes, banana, berries.',
        'Use topTier foods by default. Use GF oats or oat flour if labeled certified gluten-free.',
        'Keto bread and low-carb tortillas must be certified GF brands.',
        'Chickpea pasta is GF and can replace regular pasta.',
      ],
    },

    ingredientStrategy: {
      selectionOrder: ['top_tier', 'middle_tier', 'cookbook_core', 'bottom_tier'],
      rotationStrategy: {
        rotateProteins: true, rotateCarbBases: true, rotateVegetables: true,
        rotateFlavorProfiles: true, rotateCookingMethods: true,
      },
      cookingMethodPool: [
        'scramble', 'skillet', 'air_fryer', 'baked', 'grilled', 'stovetop',
        'blended', 'wrap', 'bowl', 'tacos', 'taquitos', 'omelette', 'smoothie',
      ],
      flavorProfiles: [
        'american_high_protein', 'latin_high_protein', 'sweet_breakfast',
        'savory_breakfast', 'macro_friendly_comfort', 'spicy_tomato_garlic', 'creamy_yogurt_based',
      ],
    },

    ingredientHierarchy: {
      topTier: {
        proteins: [
          'egg_whites', 'eggs', 'chicken_breast', 'lean_ground_turkey',
          'lean_ground_beef_93_7', 'salmon', 'shrimp', 'tuna',
          'greek_yogurt_nonfat', 'cottage_cheese_low_fat', 'fairlife_milk',
          'whey_protein', 'vanilla_protein_powder', 'chocolate_protein_powder',
          'fairlife_elite_shake',
        ],
        carbs: [
          'white_rice', 'jasmine_rice', 'sweet_potato', 'russet_potato',
          'rice_cakes', 'keto_bread', 'low_carb_tortillas', 'corn_tortillas',
          'banana', 'blueberries', 'mixed_berries_frozen', 'pineapple',
          'certified_gf_oats',
        ],
        vegetables: [
          'spinach', 'mixed_greens', 'lettuce', 'romaine', 'zucchini', 'broccoli',
          'green_beans', 'cauliflower', 'cucumber', 'red_cabbage', 'roma_tomato',
          'red_bell_pepper', 'green_bell_pepper', 'yellow_onion', 'red_onion', 'cilantro',
        ],
        fats: ['avocado', 'olive_oil', 'pb2', 'peanut_butter', 'walnuts'],
      },
      middleTier: {
        proteins: [
          'ground_chicken', 'chicken_thigh', 'sirloin_steak', 'turkey_bacon',
          'turkey_sausage', 'deli_turkey', 'deli_chicken', 'cottage_cheese',
          'reduced_fat_mozzarella', 'light_cheddar', 'high_protein_yogurt',
          'skyr', 'casein_protein', 'cod', 'tilapia',
        ],
        carbs: [
          'brown_rice', 'basmati_rice', 'quinoa', 'keto_buns',
          'black_beans', 'beans_pinto', 'lentils', 'chickpeas', 'chickpea_pasta',
          'mango', 'watermelon', 'apple', 'orange', 'strawberries', 'raspberries',
        ],
        vegetables: [
          'yellow_squash', 'jalapeno', 'scallions', 'carrots', 'asparagus',
          'mushrooms', 'snap_peas', 'kale', 'arugula',
        ],
        fats: [
          'feta_cheese', 'queso_seco', 'laughing_cow_cheese', 'almond_butter',
          'cashew_butter', 'chia_seeds', 'flax_seeds', 'pumpkin_seeds', 'goat_cheese', 'parmesan',
        ],
      },
      bottomTier: {
        proteins: ['ground_beef', 'sausage', 'ham_deli'],
        carbs: ['granola', 'plantain_ripe', 'plantain_green', 'kiwi', 'grapes', 'peach'],
        vegetables: [],
        fats: ['shredded_mozzarella', 'mayonnaise'],
        condimentsAndExtras: ['ketchup', 'bbq_sauce', 'salad_dressing', 'chocolate_syrup'],
      },
    },

    dessertsAndSnacks: {
      topTier: [
        'greek_yogurt_nonfat', 'high_protein_yogurt', 'skyr', 'cottage_cheese_low_fat',
        'rice_cakes', 'banana', 'blueberries', 'mixed_berries_frozen', 'pb2', 'whey_protein', 'fairlife_milk',
      ],
      middleTier: ['halo_top_ice_cream', 'yasso_bars', 'sugar_free_pudding', 'dark_chocolate_squares', 'protein_mug_cake_gf', 'protein_brownie_gf'],
      bottomTier: ['regular_ice_cream', 'gf_cookies', 'candy', 'high_sugar_pastries'],
    },

    housePriority: {
      proteins: ['egg_whites', 'eggs', 'chicken_breast', 'lean_ground_beef_93_7', 'greek_yogurt_nonfat', 'fairlife_milk', 'whey_protein'],
      carbs: ['white_rice', 'rice_cakes', 'keto_bread', 'low_carb_tortillas', 'corn_tortillas', 'banana', 'blueberries', 'mixed_berries_frozen'],
      fats: ['pb2', 'peanut_butter', 'avocado'],
      vegetables: ['lettuce', 'mixed_greens', 'spinach', 'carrots', 'red_cabbage'],
    },

    cookbookCore: {
      proteins: [
        'eggs', 'egg_whites', 'chicken_breast', 'lean_ground_beef_93_7', 'lean_ground_turkey',
        'turkey_bacon', 'salmon', 'shrimp', 'greek_yogurt_nonfat', 'cottage_cheese_low_fat',
        'feta_cheese', 'reduced_fat_mozzarella', 'whey_protein', 'vanilla_protein_powder',
      ],
      carbs: [
        'corn_tortillas', 'low_carb_tortillas', 'white_rice', 'sweet_potato',
        'russet_potato', 'keto_bread', 'keto_buns', 'rice_cakes', 'certified_gf_oats',
        'banana', 'blueberries', 'mango', 'pineapple', 'black_beans', 'chickpea_pasta',
      ],
      vegetables: [
        'roma_tomato', 'red_onion', 'yellow_onion', 'garlic', 'red_bell_pepper',
        'green_bell_pepper', 'zucchini', 'spinach', 'romaine', 'red_cabbage',
        'green_beans', 'cauliflower', 'cilantro', 'jalapeno', 'scallions',
      ],
      fats: ['avocado', 'olive_oil', 'pb2', 'peanut_butter', 'walnuts', 'feta_cheese'],
      saucesSeasonings: [
        'cooking_spray', 'paprika', 'smoked_paprika', 'garlic_powder', 'onion_powder',
        'salt', 'black_pepper', 'lime_juice', 'yellow_mustard', 'goya_tomato_sauce',
        'sazon', 'adobo', 'hot_sauce', 'soy_sauce', 'cinnamon', 'vanilla_extract',
        'sugar_free_syrup', 'monkfruit_sweetener', 'cocoa_powder', 'pesto',
      ],
    },

    expansionPool: {
      proteins: ['cod', 'tilapia', 'ground_chicken', 'sirloin_steak', 'casein_protein'],
      carbs: ['quinoa', 'brown_rice', 'basmati_rice', 'lentils'],
      vegetables: ['asparagus', 'mushrooms', 'kale', 'arugula', 'snap_peas'],
      fruits: ['strawberries', 'raspberries', 'apple', 'orange', 'kiwi', 'grapes', 'peach'],
      fats: ['almond_butter', 'cashew_butter', 'chia_seeds', 'flax_seeds', 'pumpkin_seeds', 'goat_cheese'],
    },

    mealTemplates: {
      breakfast: [
        { name: 'gf_egg_scramble', proteinOptions: ['egg_whites', 'eggs', 'turkey_bacon'], carbOptions: ['corn_tortillas', 'sweet_potato', 'keto_bread'], vegOptions: ['spinach', 'red_bell_pepper', 'yellow_onion'], fatOptions: ['avocado', 'feta_cheese'], styleTags: ['savory_breakfast', 'gluten_free'] },
        { name: 'gf_protein_oats', proteinOptions: ['whey_protein', 'greek_yogurt_nonfat'], carbOptions: ['certified_gf_oats', 'banana', 'blueberries'], fatOptions: ['pb2', 'peanut_butter'], styleTags: ['sweet_breakfast', 'gluten_free'] },
        { name: 'gf_protein_shake', proteinOptions: ['whey_protein', 'fairlife_milk'], carbOptions: ['banana', 'mixed_berries_frozen'], fatOptions: ['pb2'], styleTags: ['quick', 'gluten_free'] },
      ],
      lunch: [
        { name: 'gf_protein_rice_bowl', proteinOptions: ['chicken_breast', 'salmon', 'lean_ground_beef_93_7', 'shrimp'], carbOptions: ['white_rice', 'jasmine_rice', 'sweet_potato'], vegOptions: ['red_cabbage', 'romaine', 'red_bell_pepper', 'cilantro'], fatOptions: ['avocado', 'feta_cheese'], styleTags: ['bowl', 'high_protein', 'gluten_free'] },
        { name: 'gf_tacos', proteinOptions: ['chicken_breast', 'lean_ground_beef_93_7', 'shrimp'], carbOptions: ['corn_tortillas', 'low_carb_tortillas'], vegOptions: ['red_cabbage', 'cilantro', 'roma_tomato'], fatOptions: ['avocado', 'queso_seco'], styleTags: ['latin_high_protein', 'gluten_free'] },
      ],
      dinner: [
        { name: 'gf_skillet_plate', proteinOptions: ['chicken_breast', 'lean_ground_beef_93_7', 'salmon', 'sirloin_steak'], carbOptions: ['white_rice', 'sweet_potato', 'russet_potato'], vegOptions: ['zucchini', 'broccoli', 'red_bell_pepper', 'cauliflower'], fatOptions: ['olive_oil', 'avocado'], styleTags: ['home_style', 'gluten_free'] },
      ],
      snacks: [
        { name: 'gf_yogurt_parfait', proteinOptions: ['greek_yogurt_nonfat', 'high_protein_yogurt'], carbOptions: ['blueberries', 'banana', 'mixed_berries_frozen'], fatOptions: ['pb2', 'peanut_butter'], styleTags: ['easy', 'gluten_free'] },
        { name: 'gf_protein_shake', proteinOptions: ['whey_protein', 'fairlife_milk'], carbOptions: ['banana', 'mixed_berries_frozen'], fatOptions: ['pb2'], styleTags: ['fast', 'gluten_free'] },
        { name: 'gf_protein_ice_cream_bowl', proteinOptions: ['halo_top_ice_cream', 'greek_yogurt_nonfat'], carbOptions: ['banana', 'blueberries'], fatOptions: ['pb2', 'dark_chocolate_squares'], styleTags: ['dessert', 'gluten_free'] },
      ],
    },

    treatFoods: ['gf_cookies', 'chocolate_syrup', 'candy', 'high_sugar_spreads'],
    treatFoodRules: { allowed: true, maxPerDay: 1, preferHigherProteinAlternativeFirst: true },
  },

  // ─────────────────────────────────────────────────────────────────────────────
  // HIGH PROTEIN
  // ─────────────────────────────────────────────────────────────────────────────
  high_protein: {
    dietType: 'high_protein',
    label: 'High Protein',
    description:
      'Aggressive high-protein physique-focused pool — no dietary exclusions but protein is king. Targets 35g+ per main meal, 25g+ per snack. Leanest cuts, double protein sources, protein in every slot.',
    isDefault: false,

    rules: {
      excludeIngredients: [],
      requiredProteinWithMainMeals: true,
      minimumProteinGramsPerMainMeal: 35,
      minimumProteinGramsPerSnack: 25,
      prioritizeTopTierFoods: true,
      avoidRepeatingPrimaryProteinInConsecutiveMeals: true,
      avoidRepeatingExactMealWithinDays: 5,
      maxTreatMealsPerDay: 1,
      allowProteinPowderRecipes: true,
      allowCulturalMeals: true,
      notes: [
        'Protein is the #1 priority in every meal. Build every meal around 1-2 protein sources first.',
        'Use topTier lean proteins by default. Double-stack proteins when possible (e.g. egg whites + chicken).',
        'Use middleTier foods only after protein target is met.',
        'bottomTier foods should never displace protein. Keep fats controlled and carbs functional.',
        'Target 35g+ protein per main meal and 25g+ per snack. Higher is always better.',
      ],
    },

    ingredientStrategy: {
      selectionOrder: ['top_tier', 'middle_tier', 'cookbook_core', 'bottom_tier'],
      rotationStrategy: {
        rotateProteins: true, rotateCarbBases: true, rotateVegetables: true,
        rotateFlavorProfiles: true, rotateCookingMethods: true,
      },
      cookingMethodPool: [
        'scramble', 'skillet', 'air_fryer', 'baked', 'grilled', 'stovetop',
        'blended', 'wrap', 'bowl', 'tacos', 'taquitos', 'omelette', 'smoothie', 'baked_oats',
      ],
      flavorProfiles: [
        'american_high_protein', 'latin_high_protein', 'sweet_breakfast',
        'savory_breakfast', 'macro_friendly_comfort', 'spicy_tomato_garlic', 'creamy_yogurt_based',
      ],
    },

    ingredientHierarchy: {
      topTier: {
        proteins: [
          'egg_whites', 'eggs', 'chicken_breast', 'lean_ground_turkey',
          'lean_ground_beef_93_7', 'salmon', 'shrimp', 'tuna', 'cod', 'tilapia',
          'greek_yogurt_nonfat', 'cottage_cheese_low_fat', 'fairlife_milk',
          'whey_protein', 'vanilla_protein_powder', 'chocolate_protein_powder',
          'fairlife_elite_shake', 'casein_protein',
        ],
        carbs: [
          'white_rice', 'jasmine_rice', 'oats', 'oat_flour', 'sweet_potato',
          'russet_potato', 'rice_cakes', 'keto_bread', 'low_carb_tortillas',
          'corn_tortillas', 'banana', 'blueberries', 'mixed_berries_frozen',
        ],
        vegetables: [
          'spinach', 'mixed_greens', 'lettuce', 'romaine', 'zucchini', 'broccoli',
          'green_beans', 'cauliflower', 'cucumber', 'red_cabbage', 'roma_tomato',
          'red_bell_pepper', 'green_bell_pepper', 'yellow_onion', 'red_onion', 'cilantro',
        ],
        fats: ['avocado', 'olive_oil', 'pb2', 'peanut_butter', 'walnuts'],
      },
      middleTier: {
        proteins: [
          'ground_chicken', 'chicken_thigh', 'sirloin_steak', 'turkey_bacon',
          'turkey_sausage', 'deli_turkey', 'deli_chicken', 'cottage_cheese',
          'reduced_fat_mozzarella', 'light_cheddar', 'high_protein_yogurt',
          'skyr',
        ],
        carbs: [
          'brown_rice', 'quinoa', 'whole_wheat_tortilla', 'whole_wheat_bread',
          'keto_buns', 'black_beans', 'beans_pinto', 'lentils', 'chickpeas',
          'mango', 'watermelon', 'apple', 'orange', 'strawberries',
        ],
        vegetables: [
          'yellow_squash', 'jalapeno', 'scallions', 'carrots', 'asparagus',
          'mushrooms', 'snap_peas', 'kale', 'arugula',
        ],
        fats: [
          'feta_cheese', 'queso_seco', 'laughing_cow_cheese', 'almond_butter',
          'chia_seeds', 'flax_seeds', 'goat_cheese', 'parmesan',
        ],
      },
      bottomTier: {
        proteins: ['ground_beef', 'sausage', 'ham_deli'],
        carbs: ['bread', 'tortillas', 'pasta', 'granola', 'plantain_ripe', 'plantain_green'],
        vegetables: [],
        fats: ['shredded_mozzarella', 'mayonnaise'],
        condimentsAndExtras: ['ketchup', 'bbq_sauce', 'salad_dressing', 'chocolate_syrup'],
      },
    },

    dessertsAndSnacks: {
      topTier: [
        'greek_yogurt_nonfat', 'high_protein_yogurt', 'skyr', 'cottage_cheese_low_fat',
        'rice_cakes', 'banana', 'blueberries', 'mixed_berries_frozen', 'pb2',
        'whey_protein', 'casein_protein', 'fairlife_milk', 'fairlife_elite_shake',
      ],
      middleTier: ['halo_top_ice_cream', 'yasso_bars', 'sugar_free_pudding', 'protein_mug_cake', 'protein_brownie', 'dark_chocolate_squares'],
      bottomTier: ['regular_ice_cream', 'cookies', 'brownies', 'candy', 'high_sugar_pastries'],
    },

    housePriority: {
      proteins: [
        'egg_whites', 'eggs', 'chicken_breast', 'lean_ground_beef_93_7', 'lean_ground_turkey',
        'deli_turkey', 'deli_chicken', 'greek_yogurt_nonfat', 'cottage_cheese_low_fat',
        'fairlife_milk', 'whey_protein', 'vanilla_protein_powder', 'chocolate_protein_powder',
        'casein_protein', 'fairlife_elite_shake',
      ],
      carbs: ['oats', 'white_rice', 'keto_bread', 'low_carb_tortillas', 'banana', 'blueberries', 'mixed_berries_frozen'],
      fats: ['pb2', 'peanut_butter', 'avocado'],
      vegetables: ['lettuce', 'mixed_greens', 'spinach', 'broccoli', 'red_cabbage'],
    },

    cookbookCore: {
      proteins: [
        'eggs', 'egg_whites', 'chicken_breast', 'lean_ground_beef_93_7', 'lean_ground_turkey',
        'turkey_bacon', 'turkey_sausage', 'salmon', 'shrimp', 'tuna', 'cod', 'tilapia',
        'greek_yogurt_nonfat', 'cottage_cheese', 'cottage_cheese_low_fat', 'feta_cheese',
        'reduced_fat_mozzarella', 'light_cheddar', 'whey_protein', 'vanilla_protein_powder',
        'chocolate_protein_powder', 'casein_protein', 'fairlife_elite_shake',
      ],
      carbs: [
        'oats', 'oat_flour', 'corn_tortillas', 'low_carb_tortillas', 'white_rice',
        'sweet_potato', 'russet_potato', 'keto_bread', 'keto_buns', 'rice_cakes',
        'banana', 'blueberries', 'black_beans',
      ],
      vegetables: [
        'roma_tomato', 'red_onion', 'yellow_onion', 'garlic', 'red_bell_pepper',
        'green_bell_pepper', 'zucchini', 'spinach', 'romaine', 'red_cabbage',
        'green_beans', 'cauliflower', 'broccoli', 'cilantro', 'jalapeno', 'scallions',
      ],
      fats: ['avocado', 'olive_oil', 'pb2', 'peanut_butter', 'walnuts', 'feta_cheese'],
      saucesSeasonings: [
        'cooking_spray', 'paprika', 'smoked_paprika', 'garlic_powder', 'onion_powder',
        'salt', 'black_pepper', 'lime_juice', 'yellow_mustard', 'goya_tomato_sauce',
        'sazon', 'adobo', 'hot_sauce', 'soy_sauce', 'cinnamon', 'vanilla_extract',
        'sugar_free_syrup', 'monkfruit_sweetener', 'cocoa_powder', 'pesto',
      ],
    },

    expansionPool: {
      proteins: ['ground_chicken', 'sirloin_steak', 'high_protein_yogurt', 'skyr'],
      carbs: ['quinoa', 'brown_rice', 'lentils', 'chickpeas'],
      vegetables: ['asparagus', 'mushrooms', 'kale', 'arugula', 'snap_peas'],
      fruits: ['strawberries', 'raspberries', 'apple', 'orange'],
      fats: ['almond_butter', 'chia_seeds', 'flax_seeds', 'goat_cheese', 'parmesan'],
    },

    mealTemplates: {
      breakfast: [
        { name: 'hp_double_protein_scramble', proteinOptions: ['egg_whites', 'eggs', 'lean_ground_turkey', 'turkey_sausage', 'chicken_breast'], carbOptions: ['keto_bread', 'oats', 'sweet_potato', 'corn_tortillas'], vegOptions: ['spinach', 'red_bell_pepper', 'yellow_onion', 'roma_tomato'], fatOptions: ['avocado', 'light_cheddar'], styleTags: ['savory_breakfast', 'double_protein', 'high_protein'] },
        { name: 'hp_protein_oats', proteinOptions: ['whey_protein', 'vanilla_protein_powder', 'greek_yogurt_nonfat', 'egg_whites'], carbOptions: ['oats', 'banana', 'blueberries'], fatOptions: ['pb2'], styleTags: ['sweet_breakfast', 'high_protein'] },
        { name: 'hp_mega_protein_shake', proteinOptions: ['whey_protein', 'fairlife_milk', 'greek_yogurt_nonfat'], carbOptions: ['banana', 'oats', 'mixed_berries_frozen'], fatOptions: ['pb2'], styleTags: ['quick', 'post_workout', 'double_protein'] },
      ],
      lunch: [
        { name: 'hp_double_protein_rice_bowl', proteinOptions: ['chicken_breast', 'lean_ground_beef_93_7', 'salmon', 'shrimp', 'eggs'], carbOptions: ['white_rice', 'jasmine_rice', 'sweet_potato'], vegOptions: ['red_cabbage', 'romaine', 'red_bell_pepper', 'cilantro'], fatOptions: ['avocado'], styleTags: ['bowl', 'double_protein', 'high_protein'] },
        { name: 'hp_protein_tacos', proteinOptions: ['chicken_breast', 'lean_ground_beef_93_7', 'lean_ground_turkey', 'shrimp'], carbOptions: ['corn_tortillas', 'low_carb_tortillas'], vegOptions: ['red_cabbage', 'cilantro', 'roma_tomato'], fatOptions: ['avocado', 'reduced_fat_mozzarella'], styleTags: ['latin_high_protein', 'double_protein'] },
      ],
      dinner: [
        { name: 'hp_stacked_protein_plate', proteinOptions: ['chicken_breast', 'lean_ground_beef_93_7', 'sirloin_steak', 'salmon'], carbOptions: ['white_rice', 'sweet_potato', 'russet_potato'], vegOptions: ['broccoli', 'zucchini', 'asparagus', 'green_beans'], fatOptions: ['olive_oil', 'avocado'], styleTags: ['home_style', 'double_protein', 'high_protein'] },
        { name: 'hp_comfort_macro_plate', proteinOptions: ['lean_ground_beef_93_7', 'chicken_breast', 'turkey_sausage', 'salmon'], carbOptions: ['white_rice', 'corn_tortillas', 'russet_potato'], vegOptions: ['red_cabbage', 'roma_tomato', 'red_onion', 'cilantro'], fatOptions: ['avocado', 'feta_cheese'], styleTags: ['comfort_food', 'high_protein'] },
      ],
      snacks: [
        { name: 'hp_protein_shake', proteinOptions: ['whey_protein', 'casein_protein', 'fairlife_milk', 'fairlife_elite_shake'], carbOptions: ['banana', 'oats', 'mixed_berries_frozen'], fatOptions: ['pb2'], styleTags: ['fast', 'portable', 'high_protein'] },
        { name: 'hp_yogurt_protein_bowl', proteinOptions: ['greek_yogurt_nonfat', 'high_protein_yogurt', 'cottage_cheese_low_fat', 'whey_protein'], carbOptions: ['blueberries', 'banana', 'rice_cakes'], fatOptions: ['pb2', 'peanut_butter'], styleTags: ['easy', 'double_protein'] },
        { name: 'hp_deli_protein_plate', proteinOptions: ['deli_turkey', 'deli_chicken', 'hard_boiled_eggs', 'cottage_cheese_low_fat'], carbOptions: ['rice_cakes', 'keto_bread', 'apple'], fatOptions: ['reduced_fat_mozzarella', 'mustard'], styleTags: ['savory', 'quick', 'high_protein'] },
        { name: 'hp_protein_ice_cream_bowl', proteinOptions: ['halo_top_ice_cream', 'greek_yogurt_nonfat', 'whey_protein'], carbOptions: ['banana', 'blueberries'], fatOptions: ['pb2', 'dark_chocolate_squares'], styleTags: ['dessert', 'macro_friendly', 'high_protein'] },
      ],
    },

    treatFoods: ['frozen_pizza', 'frozen_chicken_bites', 'chocolate_syrup', 'goober', 'full_fat_sausage', 'high_sugar_spreads'],
    treatFoodRules: { allowed: true, maxPerDay: 1, preferHigherProteinAlternativeFirst: true },
  },
};

/**
 * Get the diet baseline for a given dietary preference.
 * Falls back to `no_restrictions` if the preference has no dedicated baseline.
 */
function getDietBaseline(dietaryPreference) {
  return DIET_BASELINES[dietaryPreference] || DIET_BASELINES.no_restrictions;
}

module.exports = { DIET_BASELINES, getDietBaseline };
