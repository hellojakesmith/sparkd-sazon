const recipeService = require('../services/recipeService');
const mixpanel = require('../config/mixpanel');

// @desc    Get all recipes for user
// @route   GET /api/v1/recipes
// @access  Private
const getRecipes = async (req, res, next) => {
  try {
    const recipes = await recipeService.getRecipes(req.user._id, req.tenantId);

    res.status(200).json({
      success: true,
      count: recipes.length,
      data: recipes,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get single recipe
// @route   GET /api/v1/recipes/:id
// @access  Private
const getRecipe = async (req, res, next) => {
  try {
    const recipe = await recipeService.getRecipeById(
      req.params.id,
      req.user._id,
      req.tenantId
    );

    res.status(200).json({
      success: true,
      data: recipe,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Create recipe
// @route   POST /api/v1/recipes
// @access  Private
const createRecipe = async (req, res, next) => {
  try {
    const recipe = await recipeService.createRecipe(
      req.user._id,
      req.tenantId,
      req.body
    );

    mixpanel.track(req.user, 'recipe_created', {
      recipeId: String(recipe._id),
      recipeName: recipe.name,
      servings: recipe.servings,
    });

    res.status(201).json({
      success: true,
      data: recipe,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update recipe
// @route   PUT /api/v1/recipes/:id
// @access  Private
const updateRecipe = async (req, res, next) => {
  try {
    const recipe = await recipeService.updateRecipe(
      req.params.id,
      req.user._id,
      req.tenantId,
      req.body
    );

    res.status(200).json({
      success: true,
      data: recipe,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete recipe
// @route   DELETE /api/v1/recipes/:id
// @access  Private
const deleteRecipe = async (req, res, next) => {
  try {
    await recipeService.deleteRecipe(req.params.id, req.user._id, req.tenantId);

    res.status(200).json({
      success: true,
      message: 'Recipe deleted successfully',
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get all preset (cookbook) recipes
// @route   GET /api/v1/recipes/preset
// @access  Private
const getPresetRecipes = async (req, res, next) => {
  try {
    const { category, source } = req.query;
    const recipes = await recipeService.getPresetRecipes({ category, source });
    res.status(200).json({ success: true, count: recipes.length, data: recipes });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getRecipes,
  getRecipe,
  createRecipe,
  updateRecipe,
  deleteRecipe,
  getPresetRecipes,
};
