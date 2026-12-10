const Recipe = require('../models/Recipe');
const { normalizeFoodLineItem } = require('../utils/foodSnapshot');

function normalizeRecipeData(recipeData = {}) {
  const normalizedIngredients = Array.isArray(recipeData.ingredients)
    ? recipeData.ingredients.map(normalizeFoodLineItem)
    : recipeData.ingredients;

  return {
    ...recipeData,
    ingredients: normalizedIngredients,
  };
}

// Create recipe
const createRecipe = async (userId, tenantId, recipeData) => {
  const recipe = await Recipe.create({
    ...normalizeRecipeData(recipeData),
    userId,
    tenantId,
  });

  return recipe;
};

// Get user recipes
const getRecipes = async (userId, tenantId) => {
  const recipes = await Recipe.find({ userId, tenantId }).sort({ createdAt: -1 });
  return recipes;
};

// Get single recipe by id
const getRecipeById = async (recipeId, userId, tenantId) => {
  const recipe = await Recipe.findOne({ _id: recipeId, userId, tenantId });

  if (!recipe) {
    throw new Error('Recipe not found');
  }

  return recipe;
};

// Update recipe
const updateRecipe = async (recipeId, userId, tenantId, updateData) => {
  const recipe = await Recipe.findOneAndUpdate(
    { _id: recipeId, userId, tenantId },
    normalizeRecipeData(updateData),
    { new: true, runValidators: true }
  );

  if (!recipe) {
    throw new Error('Recipe not found');
  }

  return recipe;
};

// Delete recipe
const deleteRecipe = async (recipeId, userId, tenantId) => {
  const recipe = await Recipe.findOneAndDelete({ _id: recipeId, userId, tenantId });

  if (!recipe) {
    throw new Error('Recipe not found');
  }

  return recipe;
};

// Get all preset (cookbook) recipes, optionally filtered by category or source
const getPresetRecipes = async ({ category, source } = {}) => {
  const query = { isPreset: true };
  if (category) query.category = category;
  if (source) query.source = source;
  return Recipe.find(query).sort({ source: 1, category: 1, name: 1 });
};

module.exports = {
  createRecipe,
  getRecipes,
  getRecipeById,
  updateRecipe,
  deleteRecipe,
  getPresetRecipes,
};
