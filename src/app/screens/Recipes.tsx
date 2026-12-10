import { useState, useEffect, useCallback, useRef, useMemo, useTransition, useDeferredValue } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Plus, Minus, Trash2, BookOpen, ChefHat, X, ChevronRight, Sparkles, Camera, ChevronLeft } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { FoodListItem } from '../components/FoodListItem';
import { toast } from 'sonner';
import { searchFoods } from '../services/foodService';
import type { FoodItem, Recipe } from '../data/mockData';
import {
  getPresetRecipes,
  CATEGORY_LABELS,
  SOURCE_COLORS,
  type PresetRecipe,
} from '../services/presetRecipeService';
import { recipeService, recipePhotoUrl } from '../services/recipeService';
import { RecipePhoto } from '../components/ui/RecipePhoto';
import { useAuth } from '../context/AuthContext';
import { communityService } from '../services/communityService';

type Tab = 'my' | 'cookbook';
type CookbookCategory = 'all' | 'breakfast' | 'lunch_dinner' | 'cocktails' | 'desserts';
type BookFilter = 'all' | 'Protein Girl Summer' | 'Strong con Sazón';
type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack';
type RecipeCategory = 'breakfast' | 'lunch' | 'dinner' | 'snack';

type RecipeIngredientLike = {
  foodItem: {
    id?: string;
    name: string;
    brand?: string;
    calories?: number;
    protein?: number;
    carbs?: number;
    fat?: number;
    fiber?: number;
    servingSize: number;
    servingUnit: string;
  };
  quantity: number;
};

function buildIngredientMeals(
  recipeName: string,
  ingredients: RecipeIngredientLike[],
  mealType: MealType,
  fallbackNutritionPerServing: { calories: number; protein: number; carbs: number; fat: number; fiber: number }
) {
  const totalQuantity = ingredients.reduce(
    (sum, ingredient) => sum + (Number.isFinite(ingredient.quantity) ? ingredient.quantity : 0),
    0
  ) || 1;

  return ingredients.map((ingredient, index) => {
    const { foodItem } = ingredient;
    const servingSize = foodItem.servingSize || 1;
    const quantity = ingredient.quantity || servingSize;
    const hasMacros = [foodItem.calories, foodItem.protein, foodItem.carbs, foodItem.fat].every(
      (value) => typeof value === 'number'
    );

    const multiplier = quantity / servingSize;
    const quantityShare = quantity / totalQuantity;

    return {
      type: mealType,
      foodItem: {
        id: foodItem.id ?? `${recipeName}-${index}-${foodItem.name}`,
        name: foodItem.name,
        calories: hasMacros ? (foodItem.calories as number) * multiplier : fallbackNutritionPerServing.calories * quantityShare,
        protein: hasMacros ? (foodItem.protein as number) * multiplier : fallbackNutritionPerServing.protein * quantityShare,
        carbs: hasMacros ? (foodItem.carbs as number) * multiplier : fallbackNutritionPerServing.carbs * quantityShare,
        fat: hasMacros ? (foodItem.fat as number) * multiplier : fallbackNutritionPerServing.fat * quantityShare,
        fiber: (foodItem.fiber ?? 0) * multiplier,
        servingSize,
        servingUnit: foodItem.servingUnit,
      },
      quantity,
      timestamp: new Date(),
    };
  });
}

async function createMealPostFromRecipe(args: {
  recipeName: string;
  ingredients: RecipeIngredientLike[];
  macros: { calories: number; protein: number; carbs: number; fat: number; fiber: number };
  caption?: string;
  mediaFiles?: File[];
  recipeId?: string;
}) {
  const ingredientsSummary = args.ingredients
    .map((ingredient) => {
      const roundedQuantity = Number.isInteger(ingredient.quantity)
        ? ingredient.quantity.toString()
        : ingredient.quantity.toFixed(2).replace(/\.?0+$/, '');
      const brandSuffix = ingredient.foodItem.brand ? ` — ${ingredient.foodItem.brand}` : '';
      return `• ${ingredient.foodItem.name}${brandSuffix} (${roundedQuantity}${ingredient.foodItem.servingUnit ?? ''})`;
    })
    .join('\n');
  const captionBase = args.caption?.trim() || `${args.recipeName} • shared from Recipes`;
  const caption = ingredientsSummary
    ? `${captionBase}\n\nIngredients:\n${ingredientsSummary}`
    : captionBase;

  await communityService.createPost({
    caption,
    tab: 'Meals',
    mediaType: args.mediaFiles && args.mediaFiles.length > 0 ? 'photo' : undefined,
    mediaFiles: args.mediaFiles,
    recipeId: args.recipeId,
    mealName: args.recipeName,
    macros: {
      calories: Math.round(args.macros.calories),
      protein: Math.round(args.macros.protein),
      carbs: Math.round(args.macros.carbs),
      fat: Math.round(args.macros.fat),
      fiber: Math.round(args.macros.fiber ?? 0),
    },
    mealItems: args.ingredients.map((ingredient, index) => ({
      foodItem: {
        id: ingredient.foodItem.id ?? `${args.recipeName}-${index}-${ingredient.foodItem.name}`,
        name: ingredient.foodItem.name,
        brand: ingredient.foodItem.brand,
        calories: ingredient.foodItem.calories ?? 0,
        protein: ingredient.foodItem.protein ?? 0,
        carbs: ingredient.foodItem.carbs ?? 0,
        fat: ingredient.foodItem.fat ?? 0,
        fiber: ingredient.foodItem.fiber ?? 0,
        servingSize: ingredient.foodItem.servingSize || 1,
        servingUnit: ingredient.foodItem.servingUnit,
      },
      quantity: ingredient.quantity || ingredient.foodItem.servingSize || 1,
    })),
  });
}

function calculateNutritionFromIngredients(
  ingredients: Array<{ foodItem: FoodItem; quantity: number }>,
  servings: number
) {
  const total = ingredients.reduce((acc, ing) => {
    const servingSize = Math.max(ing.foodItem.servingSize || 1, 1);
    const multiplier = ing.quantity / servingSize;
    return {
      calories: acc.calories + ing.foodItem.calories * multiplier,
      protein: acc.protein + ing.foodItem.protein * multiplier,
      carbs: acc.carbs + ing.foodItem.carbs * multiplier,
      fat: acc.fat + ing.foodItem.fat * multiplier,
      fiber: acc.fiber + (ing.foodItem.fiber ?? 0) * multiplier,
    };
  }, { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 });

  const safeServings = Math.max(servings || 1, 1);
  return {
    total,
    perServing: {
      calories: total.calories / safeServings,
      protein: total.protein / safeServings,
      carbs: total.carbs / safeServings,
      fat: total.fat / safeServings,
      fiber: total.fiber / safeServings,
    },
  };
}

function formatIngredientQuantity(quantity: number) {
  return Number.isInteger(quantity) ? String(quantity) : quantity.toFixed(1).replace(/\.0$/, '');
}

function getIngredientMacros(ingredient: { foodItem: FoodItem; quantity: number }) {
  const servingSize = Math.max(ingredient.foodItem.servingSize || 1, 1);
  const multiplier = ingredient.quantity / servingSize;
  return {
    calories: ingredient.foodItem.calories * multiplier,
    protein: ingredient.foodItem.protein * multiplier,
    carbs: ingredient.foodItem.carbs * multiplier,
    fat: ingredient.foodItem.fat * multiplier,
  };
}

function RecipeDetailModal({
  recipe,
  onClose,
  onLogRecipe,
  onCreateMealPost,
}: {
  recipe: PresetRecipe;
  onClose: () => void;
  onLogRecipe: (mealType: MealType) => Promise<void>;
  onCreateMealPost: () => Promise<void>;
}) {
  const colors = SOURCE_COLORS[recipe.source] ?? SOURCE_COLORS['Protein Girl Summer'];
  const [mealType, setMealType] = useState<MealType>('lunch');
  const [logging, setLogging] = useState(false);
  const [posting, setPosting] = useState(false);

  const handleLog = async () => {
    if (logging) return;
    setLogging(true);
    try {
      await onLogRecipe(mealType);
    } finally {
      setLogging(false);
    }
  };

  const handleCreateMealPost = async () => {
    if (posting) return;
    setPosting(true);
    try {
      await onCreateMealPost();
    } finally {
      setPosting(false);
    }
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="bg-white border-gray-200 text-gray-900 max-w-sm max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-lg font-bold leading-tight pr-6">{recipe.name}</DialogTitle>
        </DialogHeader>
        <div className="flex items-center gap-2 -mt-1">
          <span className={`text-xs font-semibold px-2 py-0.5 rounded-full border ${colors.bg} ${colors.text} ${colors.border}`}>
            {recipe.source}
          </span>
          <span className="text-xs text-gray-400">{CATEGORY_LABELS[recipe.category]}</span>
        </div>
        {recipe.description && <p className="text-sm text-gray-600 leading-relaxed">{recipe.description}</p>}
        <div className="bg-[#F5F5F5] rounded-[16px] p-4 grid grid-cols-5 gap-3 text-center">
          <div><div className="text-xl font-bold text-gray-900">{Math.round(recipe.perServingNutrition.calories)}</div><div className="text-xs text-gray-500">Cal</div></div>
          <div><div className="text-xl font-bold text-[#2F5D50]">{Math.round(recipe.perServingNutrition.protein)}g</div><div className="text-xs text-gray-500">Protein</div></div>
          <div><div className="text-xl font-bold text-[#B06A4E]">{Math.round(recipe.perServingNutrition.carbs)}g</div><div className="text-xs text-gray-500">Carbs</div></div>
          <div><div className="text-xl font-bold text-[#8A9A5B]">{Math.round(recipe.perServingNutrition.fat)}g</div><div className="text-xs text-gray-500">Fat</div></div>
          <div><div className="text-xl font-bold text-[#8A6B3F]">{Math.round(recipe.perServingNutrition.fiber ?? 0)}g</div><div className="text-xs text-gray-500">Fiber</div></div>
        </div>
        <div>
          <h3 className="font-semibold text-gray-900 mb-2 text-sm uppercase tracking-wide">Ingredients</h3>
          <ul className="space-y-1.5">
            {recipe.ingredients.map((ing, i) => (
              <li key={i} className="flex items-start gap-2 text-sm text-gray-700">
                <span className="w-1.5 h-1.5 rounded-full bg-[#2F5D50] mt-1.5 flex-shrink-0" />
                <span>{ing.quantity}{!['pieces','piece','slices','leaves','bottle','scoop','can'].includes(ing.foodItem.servingUnit) ? ing.foodItem.servingUnit : ''} {ing.foodItem.name}</span>
              </li>
            ))}
          </ul>
        </div>
        {recipe.cookingInstructions?.length > 0 && (
          <div>
            <h3 className="font-semibold text-gray-900 mb-2 text-sm uppercase tracking-wide">Instructions</h3>
            <ol className="space-y-2.5">
              {recipe.cookingInstructions.map((step, i) => (
                <li key={i} className="flex gap-3 text-sm text-gray-700">
                  <span className="flex-shrink-0 w-5 h-5 rounded-full bg-[#2F5D50] text-white text-xs flex items-center justify-center font-bold">{i + 1}</span>
                  <span className="leading-relaxed">{step}</span>
                </li>
              ))}
            </ol>
          </div>
        )}
        {recipe.tags?.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {recipe.tags.map((tag) => (
              <span key={tag} className="text-xs bg-gray-100 text-gray-500 px-2 py-0.5 rounded-full">{tag}</span>
            ))}
          </div>
        )}
        <div>
          <h3 className="font-semibold text-gray-900 mb-2 text-sm uppercase tracking-wide">Log to Today</h3>
          <div className="grid grid-cols-4 gap-2">
            {(['breakfast', 'lunch', 'dinner', 'snack'] as MealType[]).map((type) => (
              <button
                key={type}
                onClick={() => setMealType(type)}
                className={`py-1.5 rounded-full text-xs font-semibold border transition-all ${
                  mealType === type
                    ? 'bg-[#2F5D50] text-white border-[#2F5D50]'
                    : 'bg-white text-gray-500 border-gray-200'
                }`}
              >
                {type.charAt(0).toUpperCase() + type.slice(1)}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <Button onClick={handleLog} disabled={logging} className="bg-[#2F5D50] hover:bg-[#1F3D35] text-white font-bold rounded-[20px]">
            {logging ? 'Logging...' : 'Log Recipe'}
          </Button>
          <Button onClick={handleCreateMealPost} disabled={posting} variant="outline" className="border-[#2F5D50]/30 text-[#2F5D50] font-bold rounded-[20px]">
            {posting ? 'Sharing...' : 'Share Recipe'}
          </Button>
          <Button onClick={onClose} variant="outline" className="border-gray-200 text-gray-700 font-bold rounded-[20px]">Done</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function CookbookTab() {
  const { addMeal } = useApp();
  const [apiRecipes, setApiRecipes] = useState<PresetRecipe[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState<CookbookCategory>('all');
  const [bookFilter, setBookFilter] = useState<BookFilter>('all');
  const [selected, setSelected] = useState<PresetRecipe | null>(null);
  const [isFilterPending, startFilterTransition] = useTransition();

  useEffect(() => {
    setLoading(true);
    getPresetRecipes().then(setApiRecipes).catch(() => toast.error('Failed to load cookbook')).finally(() => setLoading(false));
  }, []);

  const logPresetRecipe = async (recipe: PresetRecipe, mealType: MealType) => {
    const mealsToLog = buildIngredientMeals(
      recipe.name,
      recipe.ingredients,
      mealType,
      recipe.perServingNutrition
    );
    await Promise.all(mealsToLog.map((meal) => addMeal(meal)));
    toast.success(`${recipe.name} logged to ${mealType}!`);
  };

  const sharePresetAsMealPost = async (recipe: PresetRecipe) => {
    try {
      await createMealPostFromRecipe({
        recipeName: recipe.name,
        ingredients: recipe.ingredients,
        macros: recipe.perServingNutrition,
      });
      toast.success('Meal post created from recipe.');
    } catch {
      toast.error('Failed to create meal post.');
    }
  };

  const allRecipes: PresetRecipe[] = useMemo(() => (
    apiRecipes.filter((r) => {
      if (category !== 'all' && r.category !== category) return false;
      if (bookFilter !== 'all' && r.source !== bookFilter) return false;
      return true;
    })
  ), [apiRecipes, category, bookFilter]);
  const deferredRecipes = useDeferredValue(allRecipes);

  const catOptions: { key: CookbookCategory; label: string }[] = [
    { key: 'all', label: 'All' }, { key: 'breakfast', label: 'Breakfast' },
    { key: 'lunch_dinner', label: 'Lunch & Dinner' }, { key: 'cocktails', label: 'Cocktails' },
    { key: 'desserts', label: 'Desserts' },
  ];

  const handleBookFilter = (b: BookFilter) => {
    if (b === bookFilter) return;
    startFilterTransition(() => {
      setBookFilter(b);
    });
  };

  const handleCategoryFilter = (nextCategory: CookbookCategory) => {
    if (nextCategory === category) return;
    startFilterTransition(() => {
      setCategory(nextCategory);
    });
  };

  return (
    <div className="space-y-4">
      {/* Book filter */}
      <div className="flex gap-2">
        {(['all', 'Protein Girl Summer', 'Strong con Sazón'] as BookFilter[]).map((b) => (
          <button key={b} onClick={() => handleBookFilter(b)}
            className={`flex-1 text-xs font-semibold py-1.5 px-2 rounded-full border transition-all ${bookFilter === b ? 'bg-[#2F5D50] text-white border-[#2F5D50]' : 'bg-white text-gray-500 border-gray-200 hover:border-[#2F5D50]/40'}`}>
            {b === 'all' ? 'All Books' : b === 'Protein Girl Summer' ? '🌿 PGS' : '🌶️ SCS'}
          </button>
        ))}
      </div>

      {/* Category filter */}
      <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
        {catOptions.map((c) => (
          <button key={c.key} onClick={() => handleCategoryFilter(c.key)}
            className={`whitespace-nowrap text-xs font-semibold py-1.5 px-3 rounded-full border transition-all ${category === c.key ? 'bg-[#2F5D50] text-white border-[#2F5D50]' : 'bg-white text-gray-500 border-gray-200 hover:border-[#2F5D50]/40'}`}>
            {c.label}
          </button>
        ))}
      </div>
      {isFilterPending && (
        <div className="text-[11px] text-gray-400 -mt-2">Updating recipes…</div>
      )}

      {loading ? (
        <div className="text-center py-12 text-gray-400">Loading cookbook...</div>
      ) : deferredRecipes.length === 0 ? (
        <div className="text-center py-12 text-gray-400">No recipes found</div>
      ) : (
        <div className="space-y-3">
          {deferredRecipes.map((recipe) => {
            const colors = SOURCE_COLORS[recipe.source] ?? SOURCE_COLORS['Protein Girl Summer'];
            return (
              <button key={recipe._id} onClick={() => setSelected(recipe)}
                className="w-full bg-white rounded-[20px] p-4 border border-gray-100 transition-all text-left active:scale-[0.98]">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 mb-1">
                      <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${colors.bg} ${colors.text}`}>
                        {recipe.source === 'Protein Girl Summer' ? 'PGS' : 'SCS'}
                      </span>
                      <span className="text-[10px] text-gray-400">{CATEGORY_LABELS[recipe.category]}</span>
                    </div>
                    <h3 className="font-semibold text-gray-900 text-sm leading-tight">{recipe.name}</h3>
                    {recipe.description && <p className="text-xs text-gray-400 mt-0.5 line-clamp-1">{recipe.description}</p>}
                  </div>
                  <ChevronRight className="w-4 h-4 text-gray-300 flex-shrink-0 mt-1" />
                </div>
                <div className="flex gap-3 mt-3">
                  <div><span className="text-sm font-bold text-gray-900">{Math.round(recipe.perServingNutrition.calories)}</span><span className="text-[10px] text-gray-400 ml-0.5">cal</span></div>
                  <div><span className="text-sm font-bold text-[#2F5D50]">{Math.round(recipe.perServingNutrition.protein)}g</span><span className="text-[10px] text-gray-400 ml-0.5">P</span></div>
                  <div><span className="text-sm font-bold text-[#B06A4E]">{Math.round(recipe.perServingNutrition.carbs)}g</span><span className="text-[10px] text-gray-400 ml-0.5">C</span></div>
                  <div><span className="text-sm font-bold text-[#8A9A5B]">{Math.round(recipe.perServingNutrition.fat)}g</span><span className="text-[10px] text-gray-400 ml-0.5">F</span></div>
                  <div><span className="text-sm font-bold text-[#8A6B3F]">{Math.round(recipe.perServingNutrition.fiber ?? 0)}g</span><span className="text-[10px] text-gray-400 ml-0.5">Fi</span></div>
                </div>
              </button>
            );
          })}
        </div>
      )}
      {selected && (
        <RecipeDetailModal
          recipe={selected}
          onClose={() => setSelected(null)}
          onLogRecipe={async (mealType) => logPresetRecipe(selected, mealType)}
          onCreateMealPost={() => sharePresetAsMealPost(selected)}
        />
      )}
    </div>
  );
}

function MyRecipesTab({
  createSignal,
  shareSignal,
  editRecipeId,
  launchedFromProfile,
  onActionComplete,
}: {
  createSignal: number;
  shareSignal: number;
  editRecipeId: string | null;
  launchedFromProfile: boolean;
  onActionComplete: () => void;
}) {
  const { recipes, recipesLoading, meals, mealsLoading, addMeal, addRecipe, removeRecipe, refreshRecipes, updateRecipe } = useApp();
  const [isCreating, setIsCreating] = useState(false);
  const [recipeName, setRecipeName] = useState('');
  const [servings, setServings] = useState('1');
  const [ingredients, setIngredients] = useState<Array<{ foodItem: FoodItem; quantity: number }>>([]);
  const [showFoodSearch, setShowFoodSearch] = useState(false);
  const [foodSearchMode, setFoodSearchMode] = useState<'create' | 'selectedEdit'>('create');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<FoodItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sharingRecipeId, setSharingRecipeId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [loggingRecipeId, setLoggingRecipeId] = useState<string | null>(null);
  const [selectedRecipe, setSelectedRecipe] = useState<Recipe | null>(null);
  const [isEditingSelectedRecipe, setIsEditingSelectedRecipe] = useState(false);
  const [editingSelectedName, setEditingSelectedName] = useState('');
  const [editingSelectedDescription, setEditingSelectedDescription] = useState('');
  const [editingSelectedInstructions, setEditingSelectedInstructions] = useState('');
  const [editingSelectedCategory, setEditingSelectedCategory] = useState<RecipeCategory>('lunch');
  const [editingSelectedServings, setEditingSelectedServings] = useState('1');
  const [editingSelectedIngredients, setEditingSelectedIngredients] = useState<Array<{ foodItem: FoodItem; quantity: number }>>([]);
  const [editingSelectedCalories, setEditingSelectedCalories] = useState('0');
  const [editingSelectedProtein, setEditingSelectedProtein] = useState('0');
  const [editingSelectedCarbs, setEditingSelectedCarbs] = useState('0');
  const [editingSelectedFat, setEditingSelectedFat] = useState('0');
  const [savingSelectedEdit, setSavingSelectedEdit] = useState(false);
  const [uploadingPhotoFor, setUploadingPhotoFor] = useState<string | null>(null);
  const [deletingPhotoIdx, setDeletingPhotoIdx] = useState<{ id: string; idx: number } | null>(null);
  const [replacingPhotoIdx, setReplacingPhotoIdx] = useState<{ id: string; idx: number } | null>(null);
  const [createPhotoFiles, setCreatePhotoFiles] = useState<File[]>([]);
  const createPhotoPreviews = useMemo(
    () => createPhotoFiles.map((file) => URL.createObjectURL(file)),
    [createPhotoFiles]
  );

  useEffect(() => {
    if (createSignal === 0) return;
    setIsCreating(true);
  }, [createSignal]);
  const [isSharePickerOpen, setIsSharePickerOpen] = useState(false);
  const [editingForShareRecipe, setEditingForShareRecipe] = useState<Recipe | null>(null);
  const [editingForShareName, setEditingForShareName] = useState('');
  const [editingForShareServings, setEditingForShareServings] = useState('1');
  const [editingForShareCaption, setEditingForShareCaption] = useState('');
  const [editingForSharePhotoFiles, setEditingForSharePhotoFiles] = useState<File[]>([]);
  const [isSavingEditedShare, setIsSavingEditedShare] = useState(false);
  const [loadedRecipeThumbs, setLoadedRecipeThumbs] = useState<Record<string, boolean>>({});
  const [recipeSearch, setRecipeSearch] = useState('');
  const [visibleRecipeCount, setVisibleRecipeCount] = useState(24);
  useEffect(() => {
    if (shareSignal === 0) return;
    setIsSharePickerOpen(true);
  }, [shareSignal]);

  function preloadSelectedRecipeEditor(recipe: Recipe) {
    setPhotoIndex(0);
    setIsEditingSelectedRecipe(true);
    setEditingSelectedName(recipe.name);
    setEditingSelectedDescription(recipe.description ?? '');
    setEditingSelectedInstructions(recipe.instructions ?? '');
    setEditingSelectedCategory(recipe.category ?? 'lunch');
    setEditingSelectedServings(String(recipe.servings || 1));
    setEditingSelectedIngredients(recipe.ingredients.map((ingredient) => ({ ...ingredient })));
    setEditingSelectedCalories(String(Math.round(recipe.perServingNutrition.calories || 0)));
    setEditingSelectedProtein(String(Math.round(recipe.perServingNutrition.protein || 0)));
    setEditingSelectedCarbs(String(Math.round(recipe.perServingNutrition.carbs || 0)));
    setEditingSelectedFat(String(Math.round(recipe.perServingNutrition.fat || 0)));
    // Fiber is read-only in this editor for now; it is derived from ingredients.
  }

  useEffect(() => {
    if (!editRecipeId || recipes.length === 0) return;
    const toEdit = recipes.find((recipe) => recipe.id === editRecipeId);
    if (!toEdit) return;
    setSelectedRecipe(toEdit);
    preloadSelectedRecipeEditor(toEdit);
  }, [editRecipeId, recipes]);
  useEffect(() => {
    setLoadedRecipeThumbs({});
  }, [recipes]);
  useEffect(() => {
    setVisibleRecipeCount(24);
  }, [recipeSearch]);
  const [photoIndex, setPhotoIndex] = useState(0);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const replacePhotoInputRef = useRef<HTMLInputElement>(null);
  const createPhotoInputRef = useRef<HTMLInputElement>(null);
  const editSharePhotoInputRef = useRef<HTMLInputElement>(null);
  const editSharePhotoPreviews = useMemo(
    () => editingForSharePhotoFiles.map((file) => URL.createObjectURL(file)),
    [editingForSharePhotoFiles]
  );

  useEffect(() => () => {
    createPhotoPreviews.forEach((url) => URL.revokeObjectURL(url));
  }, [createPhotoPreviews]);
  useEffect(() => () => {
    editSharePhotoPreviews.forEach((url) => URL.revokeObjectURL(url));
  }, [editSharePhotoPreviews]);

  const updateIngredientQuantity = (
    index: number,
    value: number,
    target: 'create' | 'selectedEdit'
  ) => {
    const safeValue = Number.isFinite(value) ? Math.max(0, Number(value.toFixed(2))) : 0;
    if (target === 'selectedEdit') {
      setEditingSelectedIngredients((prev) =>
        prev.map((item, idx) => (idx === index ? { ...item, quantity: safeValue } : item))
      );
      return;
    }

    setIngredients((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, quantity: safeValue } : item))
    );
  };

  const changeIngredientQuantityByStep = (
    index: number,
    currentValue: number,
    step: number,
    target: 'create' | 'selectedEdit'
  ) => {
    updateIngredientQuantity(index, currentValue + step, target);
  };

  const handleSearch = useCallback(async (q: string) => {
    if (!q.trim()) {
      setSearchResults([]);
      setSearchError(null);
      return;
    }

    setSearching(true);
    setSearchError(null);
    try {
      const res = await searchFoods(q, 20);
      setSearchResults(res.foods);
    } catch {
      setSearchResults([]);
      setSearchError('Unable to search foods right now. Please try again.');
    } finally {
      setSearching(false);
    }
  }, []);

  useEffect(() => {
    if (!showFoodSearch) return;
    const t = setTimeout(() => handleSearch(searchQuery), 250);
    return () => clearTimeout(t);
  }, [showFoodSearch, searchQuery, handleSearch]);

  const openFoodSearch = (mode: 'create' | 'selectedEdit') => {
    setFoodSearchMode(mode);
    setSearchQuery('');
    setSearchResults([]);
    setSearchError(null);
    setShowFoodSearch(true);
  };

  const logUserRecipe = async (recipe: Recipe, mealType: MealType = 'lunch') => {
    setLoggingRecipeId(recipe.id);
    try {
      const perServingIngredients = recipe.ingredients.map((ingredient) => ({
        ...ingredient,
        quantity: ingredient.quantity / Math.max(recipe.servings || 1, 1),
      }));
      const mealsToLog = buildIngredientMeals(
        recipe.name,
        perServingIngredients,
        mealType,
        recipe.perServingNutrition
      );
      await Promise.all(mealsToLog.map((meal) => addMeal(meal)));
      toast.success(`${recipe.name} logged to ${mealType}!`);
    } catch {
      toast.error('Failed to log recipe');
    } finally {
      setLoggingRecipeId(null);
    }
  };

  const handlePhotoUpload = async (recipeId: string, files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploadingPhotoFor(recipeId);
    try {
      const updated = await recipeService.uploadPhotos(recipeId, Array.from(files));
      if (selectedRecipe?.id === recipeId) {
        setSelectedRecipe({ ...selectedRecipe, photoUrls: updated.photoUrls });
      }
      await refreshRecipes();
      toast.success('Photo added!');
    } catch {
      toast.error('Failed to upload photo');
    } finally {
      setUploadingPhotoFor(null);
      if (photoInputRef.current) photoInputRef.current.value = '';
    }
  };

  const handlePhotoDelete = async (recipeId: string, idx: number) => {
    setDeletingPhotoIdx({ id: recipeId, idx });
    try {
      const updated = await recipeService.deletePhoto(recipeId, idx);
      if (selectedRecipe?.id === recipeId) {
        setSelectedRecipe({ ...selectedRecipe, photoUrls: updated.photoUrls });
        setPhotoIndex(prev => Math.min(prev, Math.max(0, (updated.photoUrls?.length ?? 1) - 1)));
      }
      await refreshRecipes();
      toast.success('Photo removed');
    } catch {
      toast.error('Failed to remove photo');
    } finally {
      setDeletingPhotoIdx(null);
    }
  };

  const handlePhotoReplace = async (recipeId: string, idx: number, file: File | null) => {
    if (!file) return;
    setReplacingPhotoIdx({ id: recipeId, idx });
    try {
      await recipeService.deletePhoto(recipeId, idx);
      const updated = await recipeService.uploadPhotos(recipeId, [file]);
      if (selectedRecipe?.id === recipeId) {
        setSelectedRecipe({ ...selectedRecipe, photoUrls: updated.photoUrls });
        setPhotoIndex(Math.min(idx, Math.max(0, (updated.photoUrls?.length ?? 1) - 1)));
      }
      await refreshRecipes();
      toast.success('Photo replaced');
    } catch {
      toast.error('Failed to replace photo');
    } finally {
      setReplacingPhotoIdx(null);
      if (replacePhotoInputRef.current) replacePhotoInputRef.current.value = '';
    }
  };

  const calcNutrition = () => {
    return calculateNutritionFromIngredients(ingredients, parseInt(servings) || 1);
  };

  const handleSaveSelectedRecipeEdits = async () => {
    if (!selectedRecipe) return;
    const trimmedName = editingSelectedName.trim();
    const nextServings = Math.max(parseInt(editingSelectedServings) || 1, 1);
    if (!trimmedName) {
      toast.error('Recipe name is required.');
      return;
    }
    if (editingSelectedIngredients.length === 0) {
      toast.error('Add at least one ingredient.');
      return;
    }
    setSavingSelectedEdit(true);
    try {
      const perServing = {
        calories: Math.max(Number(editingSelectedCalories) || 0, 0),
        protein: Math.max(Number(editingSelectedProtein) || 0, 0),
        carbs: Math.max(Number(editingSelectedCarbs) || 0, 0),
        fat: Math.max(Number(editingSelectedFat) || 0, 0),
      };
      const total = {
        calories: perServing.calories * nextServings,
        protein: perServing.protein * nextServings,
        carbs: perServing.carbs * nextServings,
        fat: perServing.fat * nextServings,
      };
      const updated = await updateRecipe(selectedRecipe.id, {
        name: trimmedName,
        description: editingSelectedDescription.trim(),
        instructions: editingSelectedInstructions.trim(),
        category: editingSelectedCategory,
        servings: nextServings,
        ingredients: editingSelectedIngredients,
        totalNutrition: total,
        perServingNutrition: perServing,
      });
      setSelectedRecipe(updated);
      setIsEditingSelectedRecipe(false);
      toast.success('Recipe updated.');
      if (launchedFromProfile) {
        onActionComplete();
      }
    } catch {
      toast.error('Failed to update recipe.');
    } finally {
      setSavingSelectedEdit(false);
    }
  };

  const handleSave = async () => {
    if (!recipeName || ingredients.length === 0) { toast.error('Add a name and at least one ingredient'); return; }
    setSubmitting(true);
    try {
      const { total, perServing } = calcNutrition();
      const createdRecipe = await addRecipe({ name: recipeName, ingredients, servings: parseInt(servings) || 1, totalNutrition: total, perServingNutrition: perServing });
      if (createPhotoFiles.length > 0) {
        await recipeService.uploadPhotos(createdRecipe.id, createPhotoFiles);
        await refreshRecipes();
      }
      await createMealPostFromRecipe({ recipeName, ingredients, macros: perServing, recipeId: createdRecipe.id });
      toast.success('Recipe saved + meal post shared!');
      setIsCreating(false); setRecipeName(''); setServings('1'); setIngredients([]); setCreatePhotoFiles([]);
      if (launchedFromProfile) {
        onActionComplete();
      }
    } catch { toast.error('Failed to save recipe and create meal post'); }
    finally { setSubmitting(false); }
  };

  const shareUserRecipe = async (recipe: Recipe) => {
    setSharingRecipeId(recipe.id);
    try {
      await createMealPostFromRecipe({
        recipeName: recipe.name,
        ingredients: recipe.ingredients,
        macros: recipe.perServingNutrition,
        recipeId: recipe.id,
      });
      toast.success('Meal post created from recipe.');
      if (launchedFromProfile) {
        onActionComplete();
      }
    } catch {
      toast.error('Failed to create meal post.');
    } finally {
      setSharingRecipeId(null);
    }
  };

  const openEditForShare = (recipe: Recipe) => {
    const defaultCaption = `${recipe.name} • ${recipe.ingredients.length} ingredient${recipe.ingredients.length > 1 ? 's' : ''}`;
    setEditingForShareRecipe(recipe);
    setEditingForShareName(recipe.name);
    setEditingForShareServings(String(recipe.servings || 1));
    setEditingForShareCaption(defaultCaption);
    setEditingForSharePhotoFiles([]);
  };

  const saveEditsAndShare = async () => {
    if (!editingForShareRecipe) return;
    const trimmedName = editingForShareName.trim();
    const nextServings = Math.max(parseInt(editingForShareServings) || 1, 1);
    if (!trimmedName) {
      toast.error('Recipe name is required.');
      return;
    }

    setIsSavingEditedShare(true);
    setSharingRecipeId(editingForShareRecipe.id);
    try {
      const { total, perServing } = calculateNutritionFromIngredients(editingForShareRecipe.ingredients, nextServings);
      const updatedRecipe = await updateRecipe(editingForShareRecipe.id, {
        name: trimmedName,
        servings: nextServings,
        ingredients: editingForShareRecipe.ingredients,
        totalNutrition: total,
        perServingNutrition: perServing,
      });

      await createMealPostFromRecipe({
        recipeName: updatedRecipe.name,
        ingredients: updatedRecipe.ingredients,
        macros: updatedRecipe.perServingNutrition,
        caption: editingForShareCaption,
        mediaFiles: editingForSharePhotoFiles,
        recipeId: editingForShareRecipe.id,
      });
      toast.success('Recipe updated and shared.');
      setEditingForShareRecipe(null);
      setIsSharePickerOpen(false);
      setEditingForSharePhotoFiles([]);
    } catch {
      toast.error('Failed to update and share recipe.');
    } finally {
      setIsSavingEditedShare(false);
      setSharingRecipeId(null);
    }
  };

  const addRecipeFromTodaysLoggedItems = () => {
    if (meals.length === 0) {
      toast.error('No logged items found for today.');
      return;
    }

    setIngredients(
      meals.map((meal) => ({
        foodItem: meal.foodItem,
        quantity: meal.quantity,
      }))
    );

    if (!recipeName.trim()) {
      const now = new Date();
      const month = now.toLocaleDateString(undefined, { month: 'short' });
      const day = now.getDate();
      setRecipeName(`Today's Shared Recipe (${month} ${day})`);
    }
    toast.success("Loaded today's logged items.");
  };

  const { perServing } = ingredients.length > 0 ? calcNutrition() : { perServing: { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 } };
  const editedSelectedNutrition = useMemo(() => {
    if (!isEditingSelectedRecipe) return null;
    return {
      calories: Math.max(Number(editingSelectedCalories) || 0, 0),
      protein: Math.max(Number(editingSelectedProtein) || 0, 0),
      carbs: Math.max(Number(editingSelectedCarbs) || 0, 0),
      fat: Math.max(Number(editingSelectedFat) || 0, 0),
    };
  }, [
    isEditingSelectedRecipe,
    editingSelectedCalories,
    editingSelectedProtein,
    editingSelectedCarbs,
    editingSelectedFat,
  ]);
  const filteredRecipes = useMemo(() => {
    const trimmedSearch = recipeSearch.trim().toLowerCase();
    if (!trimmedSearch) return recipes;

    return recipes.filter((recipe) => {
      const ingredientNames = recipe.ingredients.map((ingredient) => ingredient.foodItem.name).join(' ');
      return [
        recipe.name,
        recipe.description ?? '',
        recipe.category ?? '',
        ingredientNames,
      ].join(' ').toLowerCase().includes(trimmedSearch);
    });
  }, [recipeSearch, recipes]);
  const visibleRecipes = useMemo(
    () => filteredRecipes.slice(0, visibleRecipeCount),
    [filteredRecipes, visibleRecipeCount]
  );
  const hasMoreRecipes = filteredRecipes.length > visibleRecipeCount;

  return (
    <>
      <div className="flex items-center justify-between mb-2">
        <p className="text-sm text-gray-500">{filteredRecipes.length} saved recipe{filteredRecipes.length !== 1 ? 's' : ''}</p>
        <button onClick={() => setIsCreating(true)} className="bg-[#2F5D50] hover:bg-[#1F3D35] text-white rounded-full p-2 transition-all hover:scale-105 active:scale-95">
          <Plus className="w-5 h-5" />
        </button>
      </div>
      <Input
        value={recipeSearch}
        onChange={(event) => setRecipeSearch(event.target.value)}
        placeholder="Search recipes or ingredients..."
        className="bg-white border-gray-200 h-11 rounded-[16px] mb-3"
      />

      {recipesLoading ? (
        <div className="bg-white rounded-[20px] p-8 text-center border border-gray-100"><p className="text-gray-400">Loading...</p></div>
      ) : filteredRecipes.length === 0 ? (
        <div className="bg-white rounded-[20px] p-8 text-center border border-gray-100">
          <ChefHat className="w-10 h-10 text-gray-200 mx-auto mb-3" />
          <p className="text-gray-500 mb-4 font-medium">{recipeSearch.trim() ? 'No recipes match your search' : 'No recipes yet'}</p>
          {!recipeSearch.trim() && (
            <Button onClick={() => setIsCreating(true)} className="bg-[#2F5D50] hover:bg-[#1F3D35] text-white font-semibold rounded-[20px]">Create Your First Recipe</Button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {visibleRecipes.map((recipe) => (
            <button
              key={recipe.id}
              type="button"
              onClick={() => {
                setSelectedRecipe(recipe);
                setIsEditingSelectedRecipe(false);
                setEditingSelectedName(recipe.name);
                setEditingSelectedDescription(recipe.description ?? '');
                setEditingSelectedInstructions(recipe.instructions ?? '');
                setEditingSelectedCategory(recipe.category ?? 'lunch');
                setEditingSelectedServings(String(recipe.servings || 1));
                setEditingSelectedIngredients(recipe.ingredients.map((ingredient) => ({ ...ingredient })));
                setEditingSelectedCalories(String(Math.round(recipe.perServingNutrition.calories || 0)));
                setEditingSelectedProtein(String(Math.round(recipe.perServingNutrition.protein || 0)));
                setEditingSelectedCarbs(String(Math.round(recipe.perServingNutrition.carbs || 0)));
                setEditingSelectedFat(String(Math.round(recipe.perServingNutrition.fat || 0)));
                setPhotoIndex(0);
              }}
              className="w-full text-left bg-white rounded-[20px] overflow-hidden border border-gray-100 transition-all active:scale-[0.99]"
            >
              {/* Photo thumbnail strip */}
              {recipe.photoUrls && recipe.photoUrls.length > 0 && (
                <div className="relative mx-3 mt-3 w-auto overflow-hidden rounded-[18px] bg-[#EDE6DF]" style={{ aspectRatio: '16/9' }}>
                  <RecipePhoto
                    src={recipe.photoUrls[0]}
                    alt={recipe.name}
                    loading="lazy"
                    decoding="async"
                    onLoad={() =>
                      setLoadedRecipeThumbs((prev) =>
                        prev[recipe.id] ? prev : { ...prev, [recipe.id]: true }
                      )
                    }
                    className="w-full h-full object-cover transition-all duration-500 ease-out"
                    style={{
                      transform: loadedRecipeThumbs[recipe.id] ? 'scale(1)' : 'scale(1.06)',
                      opacity: loadedRecipeThumbs[recipe.id] ? 1 : 0,
                    }}
                  />
                  {recipe.photoUrls.length > 1 && (
                    <span className="absolute top-2 right-2 bg-black/60 text-white text-[11px] font-semibold px-2 py-0.5 rounded-full">
                      {recipe.photoUrls.length} photos
                    </span>
                  )}
                </div>
              )}
              <div className="p-5">
              <div className="flex items-start justify-between mb-1">
                <h3 className="font-semibold text-gray-900">{recipe.name}</h3>
                <button
                  type="button"
                  onClick={async (e) => {
                    e.stopPropagation();
                    setDeletingId(recipe.id);
                    try { await removeRecipe(recipe.id); toast.success('Deleted'); } catch { toast.error('Failed to delete'); } finally { setDeletingId(null); }
                  }}
                  disabled={deletingId === recipe.id}
                  className="text-gray-300 hover:text-red-400 transition-colors ml-2 disabled:opacity-40"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-gray-400 mb-3">{recipe.ingredients.length} ingredients · {recipe.servings} serving{recipe.servings > 1 ? 's' : ''}</p>
              <div className="grid grid-cols-5 gap-2 text-center">
                {[{ val: recipe.perServingNutrition.calories, label: 'Cal', color: 'text-gray-900', unit: '' },{ val: recipe.perServingNutrition.protein, label: 'Protein', color: 'text-[#2F5D50]', unit: 'g' },{ val: recipe.perServingNutrition.carbs, label: 'Carbs', color: 'text-[#B06A4E]', unit: 'g' },{ val: recipe.perServingNutrition.fat, label: 'Fat', color: 'text-[#8A9A5B]', unit: 'g' },{ val: recipe.perServingNutrition.fiber ?? 0, label: 'Fiber', color: 'text-[#8A6B3F]', unit: 'g' }].map(({ val, label, color, unit }) => (
                  <div key={label}><div className={`text-lg font-bold ${color}`}>{Math.round(val)}{unit}</div><div className="text-xs text-gray-400">{label}</div></div>
                ))}
              </div>
              <div className="mt-3 flex justify-end">
                <Button
                  onClick={(e) => {
                    e.stopPropagation();
                    logUserRecipe(recipe);
                  }}
                  disabled={loggingRecipeId === recipe.id}
                  size="sm"
                  className="bg-[#2F5D50]/10 text-[#2F5D50] border border-[#2F5D50]/20 rounded-[12px] hover:bg-[#2F5D50]/20"
                >
                  {loggingRecipeId === recipe.id ? 'Logging...' : 'Log to Today'}
                </Button>
              </div>
              </div>
            </button>
          ))}
          {hasMoreRecipes && (
            <Button
              type="button"
              variant="outline"
              className="w-full rounded-[16px] border-gray-200 text-gray-600"
              onClick={() => setVisibleRecipeCount((count) => count + 24)}
            >
              Show 24 more recipes
            </Button>
          )}
        </div>
      )}

      <Dialog open={!!selectedRecipe} onOpenChange={(open) => {
        if (!open) {
          setSelectedRecipe(null);
          setIsEditingSelectedRecipe(false);
          if (launchedFromProfile) {
            onActionComplete();
          }
        }
      }}>
        <DialogContent className="bg-white border-gray-200 text-gray-900 w-full sm:max-w-2xl sm:max-h-[92vh]">
          {selectedRecipe && (
            <>
              <DialogHeader>
                <DialogTitle className="text-xl font-bold leading-tight">{selectedRecipe.name}</DialogTitle>
                <p className="text-xs text-gray-500">{selectedRecipe.ingredients.length} ingredients · {selectedRecipe.servings} servings</p>
                {!isEditingSelectedRecipe && selectedRecipe.category && (
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#2F5D50]">
                    {selectedRecipe.category}
                  </p>
                )}
                {!isEditingSelectedRecipe && selectedRecipe.description && (
                  <p className="text-sm text-gray-600">{selectedRecipe.description}</p>
                )}
              </DialogHeader>

              {isEditingSelectedRecipe && (
                <div className="space-y-3 rounded-[16px] border border-[#E8ECEA] bg-[#FAFCFB] p-3">
                  <div>
                    <label className="text-xs text-gray-400 uppercase tracking-wide mb-1.5 block">Recipe Name</label>
                    <Input
                      value={editingSelectedName}
                      onChange={(e) => setEditingSelectedName(e.target.value)}
                      className="bg-white border-gray-200 h-11 rounded-[12px]"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-gray-400 uppercase tracking-wide mb-1.5 block">Servings</label>
                    <Input
                      type="number"
                      min="1"
                      value={editingSelectedServings}
                      onChange={(e) => setEditingSelectedServings(e.target.value)}
                      className="bg-white border-gray-200 h-11 rounded-[12px]"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-gray-400 uppercase tracking-wide mb-1.5 block">Category</label>
                    <div className="grid grid-cols-4 gap-2">
                      {(['breakfast', 'lunch', 'dinner', 'snack'] as RecipeCategory[]).map((category) => (
                        <button
                          key={category}
                          type="button"
                          onClick={() => setEditingSelectedCategory(category)}
                          className={`h-9 rounded-[10px] text-[11px] font-semibold capitalize border transition-colors ${
                            editingSelectedCategory === category
                              ? 'bg-[#2F5D50] text-white border-[#2F5D50]'
                              : 'bg-white text-[#6B6B6B] border-gray-200'
                          }`}
                        >
                          {category}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="text-xs text-gray-400 uppercase tracking-wide mb-1.5 block">Description</label>
                    <textarea
                      value={editingSelectedDescription}
                      onChange={(e) => setEditingSelectedDescription(e.target.value)}
                      rows={3}
                      className="w-full bg-white border border-gray-200 rounded-[12px] px-3 py-2 text-sm text-gray-900"
                      placeholder="Short recipe description"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-gray-400 uppercase tracking-wide mb-1.5 block">Instructions</label>
                    <textarea
                      value={editingSelectedInstructions}
                      onChange={(e) => setEditingSelectedInstructions(e.target.value)}
                      rows={4}
                      className="w-full bg-white border border-gray-200 rounded-[12px] px-3 py-2 text-sm text-gray-900"
                      placeholder="Step-by-step instructions"
                    />
                  </div>
                </div>
              )}

              {/* Photos gallery */}
              {(() => {
                const photos = selectedRecipe.photoUrls ?? [];
                const safeIdx = Math.min(photoIndex, Math.max(0, photos.length - 1));
                return (
                  <div>
                    {photos.length > 0 ? (
                      <div className="relative rounded-[16px] overflow-hidden bg-[#EDE6DF]" style={{ aspectRatio: '4/3' }}>
                        <RecipePhoto
                          src={photos[safeIdx]}
                          alt={`${selectedRecipe.name} photo ${safeIdx + 1}`}
                          className="w-full h-full object-cover"
                        />
                        {photos.length > 1 && (
                          <>
                            <div className="absolute top-2 right-2 bg-black/60 text-white text-[11px] font-semibold px-2 py-0.5 rounded-full">
                              {safeIdx + 1}/{photos.length}
                            </div>
                            <button
                              onClick={() => setPhotoIndex(i => Math.max(0, i - 1))}
                              disabled={safeIdx === 0}
                              className="absolute left-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-black/45 flex items-center justify-center text-white disabled:opacity-0"
                            >
                              <ChevronLeft className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => setPhotoIndex(i => Math.min(photos.length - 1, i + 1))}
                              disabled={safeIdx >= photos.length - 1}
                              className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-black/45 flex items-center justify-center text-white disabled:opacity-0"
                            >
                              <ChevronRight className="w-4 h-4" />
                            </button>
                          </>
                        )}
                        {isEditingSelectedRecipe && (
                          <div className="absolute bottom-2 right-2 flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setReplacingPhotoIdx({ id: selectedRecipe.id, idx: safeIdx });
                                replacePhotoInputRef.current?.click();
                              }}
                              disabled={!!deletingPhotoIdx || (replacingPhotoIdx?.id === selectedRecipe.id && replacingPhotoIdx?.idx === safeIdx)}
                              className="h-7 px-2 rounded-full bg-black/60 text-white text-[11px] font-semibold hover:bg-black/70 transition-colors disabled:opacity-50"
                              title="Replace photo"
                            >
                              Replace
                            </button>
                            <button
                              onClick={() => handlePhotoDelete(selectedRecipe.id, safeIdx)}
                              disabled={!!deletingPhotoIdx}
                              className="w-7 h-7 rounded-full bg-black/60 flex items-center justify-center text-white hover:bg-red-500/80 transition-colors"
                              title="Remove photo"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    ) : null}
                    {/* Add photos button */}
                    {isEditingSelectedRecipe && (
                      <>
                        <button
                          onClick={() => photoInputRef.current?.click()}
                          disabled={uploadingPhotoFor === selectedRecipe.id}
                          className="mt-2 w-full flex items-center justify-center gap-2 py-2.5 rounded-[12px] border-2 border-dashed border-[#E5E5E5] text-[13px] text-[#8E8E8E] font-medium hover:border-[#2F5D50]/40 hover:text-[#2F5D50] transition-colors disabled:opacity-50"
                        >
                          <Camera className="w-4 h-4" />
                          {uploadingPhotoFor === selectedRecipe.id
                            ? 'Uploading...'
                            : photos.length === 0 ? 'Add photos' : 'Add more photos'}
                        </button>
                        <input
                          ref={photoInputRef}
                          type="file"
                          accept="image/*"
                          multiple
                          className="hidden"
                          onChange={e => handlePhotoUpload(selectedRecipe.id, e.target.files)}
                        />
                        <input
                          ref={replacePhotoInputRef}
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0] ?? null;
                            const replaceTarget = replacingPhotoIdx;
                            if (!replaceTarget || replaceTarget.id !== selectedRecipe.id) return;
                            void handlePhotoReplace(selectedRecipe.id, replaceTarget.idx, file);
                          }}
                        />
                      </>
                    )}
                  </div>
                );
              })()}

              <div className="bg-[#F5F5F5] rounded-[16px] p-4 grid grid-cols-5 gap-2 text-center">
                {[{ val: (editedSelectedNutrition ?? selectedRecipe.perServingNutrition).calories, label: 'Cal', color: 'text-gray-900', unit: '' },{ val: (editedSelectedNutrition ?? selectedRecipe.perServingNutrition).protein, label: 'Protein', color: 'text-[#2F5D50]', unit: 'g' },{ val: (editedSelectedNutrition ?? selectedRecipe.perServingNutrition).carbs, label: 'Carbs', color: 'text-[#B06A4E]', unit: 'g' },{ val: (editedSelectedNutrition ?? selectedRecipe.perServingNutrition).fat, label: 'Fat', color: 'text-[#8A9A5B]', unit: 'g' },{ val: (editedSelectedNutrition ?? selectedRecipe.perServingNutrition).fiber ?? 0, label: 'Fiber', color: 'text-[#8A6B3F]', unit: 'g' }].map(({ val, label, color, unit }) => (
                  <div key={label}><div className={`text-lg font-bold ${color}`}>{Math.round(val)}{unit}</div><div className="text-xs text-gray-400">{label}</div></div>
                ))}
              </div>
              {isEditingSelectedRecipe && (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[11px] text-gray-500 mb-1 block">Calories / serving</label>
                    <Input type="number" min="0" value={editingSelectedCalories} onChange={(e) => setEditingSelectedCalories(e.target.value)} className="h-10 rounded-[10px] bg-white border-gray-200" />
                  </div>
                  <div>
                    <label className="text-[11px] text-gray-500 mb-1 block">Protein (g)</label>
                    <Input type="number" min="0" value={editingSelectedProtein} onChange={(e) => setEditingSelectedProtein(e.target.value)} className="h-10 rounded-[10px] bg-white border-gray-200" />
                  </div>
                  <div>
                    <label className="text-[11px] text-gray-500 mb-1 block">Carbs (g)</label>
                    <Input type="number" min="0" value={editingSelectedCarbs} onChange={(e) => setEditingSelectedCarbs(e.target.value)} className="h-10 rounded-[10px] bg-white border-gray-200" />
                  </div>
                  <div>
                    <label className="text-[11px] text-gray-500 mb-1 block">Fat (g)</label>
                    <Input type="number" min="0" value={editingSelectedFat} onChange={(e) => setEditingSelectedFat(e.target.value)} className="h-10 rounded-[10px] bg-white border-gray-200" />
                  </div>
                </div>
              )}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="font-semibold text-gray-900 text-sm uppercase tracking-wide">Ingredients</h3>
                  {isEditingSelectedRecipe && (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => {
                        openFoodSearch('selectedEdit');
                      }}
                      className="bg-[#2F5D50]/10 text-[#2F5D50] border border-[#2F5D50]/20 rounded-[12px] hover:bg-[#2F5D50]/20"
                    >
                      <Plus className="w-4 h-4 mr-1" />
                      Add
                    </Button>
                  )}
                </div>
                {isEditingSelectedRecipe ? (
                  <div className="space-y-2">
                    {editingSelectedIngredients.map((ing, i) => {
                      const ingredientMacros = getIngredientMacros(ing);
                      return (
                        <div key={`${selectedRecipe.id}-editing-ingredient-${i}`} className="bg-gray-50 rounded-[12px] p-3 border border-gray-100">
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <p className="text-sm font-medium text-gray-800">{ing.foodItem.name}</p>
                              {ing.foodItem.brand && (
                                <p className="text-xs text-gray-500">{ing.foodItem.brand}</p>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => setEditingSelectedIngredients((prev) => prev.filter((_, idx) => idx !== i))}
                              className="text-gray-300 hover:text-red-400"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                          <div className="mt-2 flex items-center gap-2">
                            <Button
                              type="button"
                              size="icon"
                              variant="outline"
                              onClick={() => changeIngredientQuantityByStep(i, ing.quantity, -1, 'selectedEdit')}
                              className="h-9 w-9 rounded-[10px] border-gray-200 text-gray-600"
                            >
                              <Minus className="w-4 h-4" />
                            </Button>
                            <Input
                              type="number"
                              min="0"
                              step="0.1"
                              value={String(ing.quantity)}
                              onChange={(e) => {
                                const next = Number(e.target.value);
                                updateIngredientQuantity(i, next, 'selectedEdit');
                              }}
                              className="h-9 rounded-[10px] bg-white border-gray-200"
                            />
                            <Button
                              type="button"
                              size="icon"
                              variant="outline"
                              onClick={() => changeIngredientQuantityByStep(i, ing.quantity, 1, 'selectedEdit')}
                              className="h-9 w-9 rounded-[10px] border-gray-200 text-gray-600"
                            >
                              <Plus className="w-4 h-4" />
                            </Button>
                            <span className="text-xs text-gray-500 min-w-10">{ing.foodItem.servingUnit}</span>
                          </div>
                          <p className="mt-2 text-[11px] text-gray-500">
                            Base serving: {formatIngredientQuantity(ing.foodItem.servingSize)}{ing.foodItem.servingUnit}
                          </p>
                          <div className="mt-2 grid grid-cols-4 gap-1.5 text-[11px]">
                            <span className="rounded-full bg-white border border-gray-200 px-2 py-1 text-center text-gray-700">
                              {Math.round(ingredientMacros.calories)} cal
                            </span>
                            <span className="rounded-full bg-white border border-[#2F5D50]/20 px-2 py-1 text-center text-[#2F5D50]">
                              P {Math.round(ingredientMacros.protein)}g
                            </span>
                            <span className="rounded-full bg-white border border-[#B06A4E]/20 px-2 py-1 text-center text-[#B06A4E]">
                              C {Math.round(ingredientMacros.carbs)}g
                            </span>
                            <span className="rounded-full bg-white border border-[#8A9A5B]/20 px-2 py-1 text-center text-[#8A9A5B]">
                              F {Math.round(ingredientMacros.fat)}g
                            </span>
                          </div>
                        </div>
                      );
                    })}
                    {editingSelectedIngredients.length === 0 && (
                      <p className="text-sm text-gray-400 text-center py-2">No ingredients added</p>
                    )}
                  </div>
                ) : (
                  <ul className="space-y-2">
                    {selectedRecipe.ingredients.map((ing, i) => (
                      <li key={`${selectedRecipe.id}-ingredient-${i}`} className="flex items-start gap-2 text-sm text-gray-700">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#2F5D50] mt-1.5 flex-shrink-0" />
                        <span>{ing.quantity}{ing.foodItem.servingUnit} {ing.foodItem.name}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              {!isEditingSelectedRecipe && selectedRecipe.instructions && (
                <div className="rounded-[14px] border border-gray-100 bg-[#FAFAFA] p-3">
                  <h3 className="font-semibold text-gray-900 text-sm uppercase tracking-wide mb-1.5">Instructions</h3>
                  <p className="text-sm text-gray-700 whitespace-pre-wrap">{selectedRecipe.instructions}</p>
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <Button
                  onClick={() => logUserRecipe(selectedRecipe)}
                  disabled={loggingRecipeId === selectedRecipe.id}
                  className="bg-[#2F5D50] hover:bg-[#1F3D35] text-white font-bold rounded-[20px]"
                >
                  {loggingRecipeId === selectedRecipe.id ? 'Logging...' : 'Log to Today'}
                </Button>
                <Button onClick={() => shareUserRecipe(selectedRecipe)} variant="outline" className="border-[#2F5D50]/30 text-[#2F5D50] rounded-[20px]">Share Recipe</Button>
                {isEditingSelectedRecipe ? (
                  <>
                    <Button
                      onClick={() => {
                        setIsEditingSelectedRecipe(false);
                        setEditingSelectedName(selectedRecipe.name);
                        setEditingSelectedDescription(selectedRecipe.description ?? '');
                        setEditingSelectedInstructions(selectedRecipe.instructions ?? '');
                        setEditingSelectedCategory(selectedRecipe.category ?? 'lunch');
                        setEditingSelectedServings(String(selectedRecipe.servings || 1));
                        setEditingSelectedIngredients(selectedRecipe.ingredients.map((ingredient) => ({ ...ingredient })));
                        setEditingSelectedCalories(String(Math.round(selectedRecipe.perServingNutrition.calories || 0)));
                        setEditingSelectedProtein(String(Math.round(selectedRecipe.perServingNutrition.protein || 0)));
                        setEditingSelectedCarbs(String(Math.round(selectedRecipe.perServingNutrition.carbs || 0)));
                        setEditingSelectedFat(String(Math.round(selectedRecipe.perServingNutrition.fat || 0)));
                      }}
                      variant="outline"
                      className="border-gray-200 text-gray-700 rounded-[20px]"
                    >
                      Cancel Edit
                    </Button>
                    <Button
                      onClick={handleSaveSelectedRecipeEdits}
                      disabled={savingSelectedEdit}
                      className="bg-[#2F5D50] hover:bg-[#1F3D35] text-white rounded-[20px]"
                    >
                      {savingSelectedEdit ? 'Saving...' : 'Save Edit'}
                    </Button>
                  </>
                ) : (
                  <>
                    <Button
                      onClick={() => {
                        preloadSelectedRecipeEditor(selectedRecipe);
                      }}
                      variant="outline"
                      className="border-[#2F5D50]/30 text-[#2F5D50] rounded-[20px]"
                    >
                      Edit Recipe
                    </Button>
                    <Button
                      onClick={() => {
                        setSelectedRecipe(null);
                        if (launchedFromProfile) {
                          onActionComplete();
                        }
                      }}
                      variant="outline"
                      className="border-gray-200 text-gray-700 rounded-[20px]"
                    >
                      Done
                    </Button>
                  </>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={isCreating} onOpenChange={setIsCreating}>
        <DialogContent className="bg-white border-gray-200 text-gray-900 max-w-sm max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle className="text-xl font-bold">CREATE RECIPE</DialogTitle></DialogHeader>
          <div className="space-y-5">
            <div><label className="text-xs text-gray-400 uppercase tracking-wide mb-2 block">Recipe Name</label><Input value={recipeName} onChange={(e) => setRecipeName(e.target.value)} placeholder="High Protein Breakfast Bowl" className="bg-white border-gray-200 h-12 rounded-[16px]" /></div>
            <div><label className="text-xs text-gray-400 uppercase tracking-wide mb-2 block">Servings</label><Input type="number" value={servings} onChange={(e) => setServings(e.target.value)} min="1" className="bg-white border-gray-200 h-12 rounded-[16px]" /></div>
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs text-gray-400 uppercase tracking-wide">Photos</label>
                {createPhotoFiles.length > 0 && (
                  <span className="text-[11px] text-gray-500">{createPhotoFiles.length} selected</span>
                )}
              </div>
              <button
                type="button"
                onClick={() => createPhotoInputRef.current?.click()}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-[12px] border-2 border-dashed border-[#E5E5E5] text-[13px] text-[#8E8E8E] font-medium hover:border-[#2F5D50]/40 hover:text-[#2F5D50] transition-colors"
              >
                <Camera className="w-4 h-4" />
                {createPhotoFiles.length === 0 ? 'Add photos (optional)' : 'Update photos'}
              </button>
              <input
                ref={createPhotoInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => setCreatePhotoFiles(Array.from(e.target.files ?? []))}
              />
              {createPhotoFiles.length > 0 && (
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {createPhotoPreviews.map((previewUrl, idx) => (
                    <div key={`${createPhotoFiles[idx].name}-${idx}`} className="rounded-[10px] overflow-hidden bg-[#EDE6DF]" style={{ aspectRatio: '1 / 1' }}>
                      <img
                        src={previewUrl}
                        alt={`Recipe upload preview ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div>
              <div className="flex items-center justify-between mb-2"><label className="text-xs text-gray-400 uppercase tracking-wide">Ingredients</label><Button onClick={() => openFoodSearch('create')} size="sm" className="bg-[#2F5D50]/10 text-[#2F5D50] border border-[#2F5D50]/20 rounded-[12px] hover:bg-[#2F5D50]/20"><Plus className="w-4 h-4 mr-1" /> Add</Button></div>
              <Button
                type="button"
                variant="outline"
                onClick={addRecipeFromTodaysLoggedItems}
                disabled={mealsLoading}
                className="w-full mb-2 border-[#2F5D50]/25 text-[#2F5D50] rounded-[12px]"
              >
                {mealsLoading ? 'Loading today...' : "Use today's logged items"}
              </Button>
              {ingredients.length === 0 ? <p className="text-gray-400 text-sm text-center py-4">No ingredients added</p> : (
                <div className="space-y-2">
                  {ingredients.map((ing, i) => {
                    const ingredientMacros = getIngredientMacros(ing);
                    return (
                      <div key={i} className="bg-gray-50 rounded-[12px] p-3 border border-gray-100">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <div className="font-medium text-sm">{ing.foodItem.name}</div>
                            {ing.foodItem.brand && <p className="text-xs text-gray-500">{ing.foodItem.brand}</p>}
                          </div>
                          <button onClick={() => setIngredients(ingredients.filter((_, j) => j !== i))} className="text-gray-300 hover:text-red-400">
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                        <div className="mt-2 flex items-center gap-2">
                          <Button
                            type="button"
                            size="icon"
                            variant="outline"
                            onClick={() => changeIngredientQuantityByStep(i, ing.quantity, -1, 'create')}
                            className="h-9 w-9 rounded-[10px] border-gray-200 text-gray-600"
                          >
                            <Minus className="w-4 h-4" />
                          </Button>
                          <Input
                            type="number"
                            min="0"
                            step="0.1"
                            value={String(ing.quantity)}
                            onChange={(e) => {
                              const next = Number(e.target.value);
                              updateIngredientQuantity(i, next, 'create');
                            }}
                            className="h-9 rounded-[10px] bg-white border-gray-200"
                          />
                          <Button
                            type="button"
                            size="icon"
                            variant="outline"
                            onClick={() => changeIngredientQuantityByStep(i, ing.quantity, 1, 'create')}
                            className="h-9 w-9 rounded-[10px] border-gray-200 text-gray-600"
                          >
                            <Plus className="w-4 h-4" />
                          </Button>
                          <span className="text-xs text-gray-500 min-w-10">{ing.foodItem.servingUnit}</span>
                        </div>
                        <p className="mt-2 text-[11px] text-gray-500">
                          Base serving: {formatIngredientQuantity(ing.foodItem.servingSize)}{ing.foodItem.servingUnit}
                        </p>
                        <div className="mt-2 grid grid-cols-4 gap-1.5 text-[11px]">
                          <span className="rounded-full bg-white border border-gray-200 px-2 py-1 text-center text-gray-700">
                            {Math.round(ingredientMacros.calories)} cal
                          </span>
                          <span className="rounded-full bg-white border border-[#2F5D50]/20 px-2 py-1 text-center text-[#2F5D50]">
                            P {Math.round(ingredientMacros.protein)}g
                          </span>
                          <span className="rounded-full bg-white border border-[#B06A4E]/20 px-2 py-1 text-center text-[#B06A4E]">
                            C {Math.round(ingredientMacros.carbs)}g
                          </span>
                          <span className="rounded-full bg-white border border-[#8A9A5B]/20 px-2 py-1 text-center text-[#8A9A5B]">
                            F {Math.round(ingredientMacros.fat)}g
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            {ingredients.length > 0 && (
              <>
                <div className="bg-[#F5F5F5] rounded-[16px] p-4 grid grid-cols-4 gap-2 text-center">
                  {[{v: perServing.calories, l: 'Cal', c: 'text-gray-900', u: ''},{v: perServing.protein, l: 'Protein', c: 'text-[#2F5D50]', u: 'g'},{v: perServing.carbs, l: 'Carbs', c: 'text-[#B06A4E]', u: 'g'},{v: perServing.fat, l: 'Fat', c: 'text-[#8A9A5B]', u: 'g'}].map(({v,l,c,u}) => (<div key={l}><div className={`text-lg font-bold ${c}`}>{Math.round(v)}{u}</div><div className="text-xs text-gray-400">{l}</div></div>))}
                </div>
                <div className="bg-[#F2F7F5] rounded-[16px] p-4 border border-[#E0EDE9]">
                  <div className="flex items-center gap-2 mb-1"><Sparkles className="w-4 h-4 text-[#2F5D50]" /><span className="text-sm font-semibold text-gray-900">Suggestion</span></div>
                  <p className="text-xs text-gray-600">{perServing.protein < 25 ? 'Consider adding more protein — chicken, Greek yogurt, or protein powder work great.' : perServing.calories > 600 ? 'High-calorie meal. Great for post-workout or bulking phases!' : 'Well-balanced! Good protein and macro distribution.'}</p>
                </div>
              </>
            )}
            <div className="flex gap-3">
              <Button onClick={() => { setIsCreating(false); setRecipeName(''); setServings('1'); setIngredients([]); setCreatePhotoFiles([]); }} variant="outline" className="flex-1 border-gray-200 text-gray-700 rounded-[20px]">Cancel</Button>
              <Button onClick={handleSave} disabled={submitting} className="flex-1 bg-[#2F5D50] hover:bg-[#1F3D35] text-white font-bold rounded-[20px]">{submitting ? 'Saving...' : 'Save Recipe'}</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={showFoodSearch} onOpenChange={(open) => {
        setShowFoodSearch(open);
        if (!open) {
          setSearchQuery('');
          setSearchResults([]);
          setSearchError(null);
        }
      }}>
        <DialogContent className="bg-white border-gray-200 text-gray-900 max-w-sm max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle className="text-xl font-bold">ADD INGREDIENT</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <Input value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Search foods..." className="bg-white border-gray-200 h-12 rounded-[16px]" autoFocus />
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {searching ? <p className="text-center text-gray-400 text-sm py-4">Searching...</p>
                : searchError ? <p className="text-center text-red-400 text-sm py-4">{searchError}</p>
                : searchResults.length === 0 && searchQuery.trim() ? <p className="text-center text-gray-400 text-sm py-4">No foods found</p>
                : searchResults.map((food) => (<FoodListItem key={food.id} food={food} onClick={() => {
                  if (foodSearchMode === 'selectedEdit') {
                    setEditingSelectedIngredients((prev) => [...prev, { foodItem: food, quantity: food.servingSize }]);
                  } else {
                    setIngredients([...ingredients, { foodItem: food, quantity: food.servingSize }]);
                  }
                  setShowFoodSearch(false);
                  setSearchQuery('');
                  setSearchResults([]);
                }} />))}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={isSharePickerOpen}
        onOpenChange={(open) => {
          setIsSharePickerOpen(open);
          if (!open && launchedFromProfile) {
            onActionComplete();
          }
        }}
      >
        <DialogContent className="bg-white border-gray-200 text-gray-900 w-[calc(100vw-1rem)] max-w-[calc(100vw-1rem)] sm:max-w-sm max-h-[90vh] overflow-x-hidden overflow-y-auto px-4 sm:px-6">
          <DialogHeader className="pr-8">
            <DialogTitle className="text-xl font-bold break-words">SHARE RECIPES</DialogTitle>
          </DialogHeader>
          {recipes.length === 0 ? (
            <div className="text-center py-6">
              <p className="text-sm text-gray-500 mb-3">Create a recipe first, then share it to the community as a meal post.</p>
              <Button
                onClick={() => {
                  setIsSharePickerOpen(false);
                  if (launchedFromProfile) {
                    onActionComplete();
                  }
                }}
                variant="outline"
                className="rounded-[20px]"
              >
                Close
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-gray-500">Choose a saved recipe to share as a meal post.</p>
              {recipes.map((recipe) => (
                <div key={`${recipe.id}-share`} className="border border-gray-100 rounded-[14px] p-3 flex items-center justify-between gap-3 min-w-0">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-sm text-gray-900 break-words line-clamp-2">{recipe.name}</p>
                    <p className="text-xs text-gray-400">{Math.round(recipe.perServingNutrition.calories)} cal · {Math.round(recipe.perServingNutrition.protein)}g protein</p>
                  </div>
                  <Button
                    onClick={() => openEditForShare(recipe)}
                    disabled={sharingRecipeId === recipe.id}
                    className="bg-[#2F5D50] hover:bg-[#1F3D35] text-white rounded-[12px] shrink-0"
                  >
                    {sharingRecipeId === recipe.id ? 'Sharing...' : 'Edit & Share'}
                  </Button>
                </div>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!editingForShareRecipe} onOpenChange={(open) => { if (!open) setEditingForShareRecipe(null); }}>
        <DialogContent className="bg-white border-gray-200 text-gray-900 max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold">EDIT BEFORE SHARING</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <label className="text-xs text-gray-400 uppercase tracking-wide mb-2 block">Recipe Name</label>
              <Input
                value={editingForShareName}
                onChange={(e) => setEditingForShareName(e.target.value)}
                placeholder="Recipe name"
                className="bg-white border-gray-200 h-12 rounded-[16px]"
              />
            </div>
            <div>
              <label className="text-xs text-gray-400 uppercase tracking-wide mb-2 block">Servings</label>
              <Input
                type="number"
                value={editingForShareServings}
                onChange={(e) => setEditingForShareServings(e.target.value)}
                min="1"
                className="bg-white border-gray-200 h-12 rounded-[16px]"
              />
            </div>
            <div>
              <label className="text-xs text-gray-400 uppercase tracking-wide mb-2 block">Caption</label>
              <textarea
                value={editingForShareCaption}
                onChange={(e) => setEditingForShareCaption(e.target.value)}
                placeholder="Add a caption to your recipe post..."
                rows={3}
                className="w-full bg-white border border-gray-200 rounded-[16px] px-4 py-3 text-sm text-gray-900 placeholder:text-gray-400 resize-none focus:outline-none focus:ring-2 focus:ring-[#2F5D50]/25"
              />
            </div>
            {editingForShareRecipe && (
              <div className="rounded-[16px] bg-[#FAFAFA] border border-[#EDE6DF] px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#8E8E8E] mb-1.5">Ingredients & measurements</p>
                <ul className="space-y-1">
                  {editingForShareRecipe.ingredients.map((item, idx) => (
                    <li key={`${item.foodItem.id ?? item.foodItem.name}-${idx}`} className="text-sm text-[#1A1A1A] leading-snug">
                      <span className="font-medium">{item.foodItem.name}</span>
                      <span className="text-[#8E8E8E]"> · {Number.isInteger(item.quantity) ? item.quantity : item.quantity.toFixed(2).replace(/\.?0+$/, '')}{item.foodItem.servingUnit}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <input
              ref={editSharePhotoInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => setEditingForSharePhotoFiles(Array.from(e.target.files ?? []))}
            />
            <Button
              type="button"
              variant="outline"
              onClick={() => editSharePhotoInputRef.current?.click()}
              className="w-full border-dashed border-[#D9ECE5] text-[#2F5D50] rounded-[16px]"
            >
              <Camera className="w-4 h-4 mr-1" />
              {editingForSharePhotoFiles.length > 0
                ? `${editingForSharePhotoFiles.length} new photo${editingForSharePhotoFiles.length > 1 ? 's' : ''} selected`
                : (editingForShareRecipe?.photoUrls?.length ?? 0) > 0
                  ? 'Change photos'
                  : 'Add recipe photos'}
            </Button>
            {(() => {
              const previews = editingForSharePhotoFiles.length > 0
                ? editSharePhotoPreviews
                : (editingForShareRecipe?.photoUrls ?? []);
              return previews.length > 0 ? (
                <div className="rounded-[16px] bg-[#FAFAFA] border border-[#EDE6DF] p-3">
                  <div className="grid grid-cols-3 gap-2">
                    {previews.map((src, idx) => (
                      <img
                        key={`${src}-${idx}`}
                        src={src.startsWith('blob:') || src.startsWith('data:') ? src : recipePhotoUrl(src)}
                        alt={`Recipe preview ${idx + 1}`}
                        className="w-full aspect-square object-cover rounded-xl border border-[#EDE6DF]"
                      />
                    ))}
                  </div>
                </div>
              ) : null;
            })()}
            <div className="flex gap-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditingForShareRecipe(null)}
                className="flex-1 border-gray-200 text-gray-700 rounded-[20px]"
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={saveEditsAndShare}
                disabled={isSavingEditedShare}
                className="flex-1 bg-[#2F5D50] hover:bg-[#1F3D35] text-white rounded-[20px]"
              >
                {isSavingEditedShare ? 'Saving...' : 'Save & Share'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function Recipes() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const launchedFromProfile = searchParams.get('source') === 'profile';
  const [tab, setTab] = useState<Tab>(searchParams.get('tab') === 'my' ? 'my' : 'cookbook');
  const [createSignal, setCreateSignal] = useState(0);
  const [shareSignal, setShareSignal] = useState(0);
  const [editRecipeId, setEditRecipeId] = useState<string | null>(null);

  useEffect(() => {
    const nextTab = searchParams.get('tab') === 'my' ? 'my' : 'cookbook';
    if (nextTab !== tab) {
      setTab(nextTab);
    }

    if (searchParams.get('create') === '1') {
      setCreateSignal((value) => value + 1);
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('create');
      setSearchParams(nextParams, { replace: true });
    }

    if (searchParams.get('share') === '1') {
      setShareSignal((value) => value + 1);
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('share');
      if (nextTab !== 'my') {
        nextParams.set('tab', 'my');
      }
      setSearchParams(nextParams, { replace: true });
      setTab('my');
    }

    const requestedEditRecipeId = searchParams.get('editRecipe');
    if (requestedEditRecipeId) {
      setEditRecipeId(requestedEditRecipeId);
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('editRecipe');
      if (nextTab !== 'my') {
        nextParams.set('tab', 'my');
      }
      setSearchParams(nextParams, { replace: true });
      setTab('my');
    }
  }, [searchParams, setSearchParams, tab]);

  const handleReturnToProfile = () => {
    navigate('/profile', { replace: true });
  };

  const handleTabChange = (nextTab: Tab) => {
    setTab(nextTab);
    const nextParams = new URLSearchParams(searchParams);
    if (nextTab === 'my') {
      nextParams.set('tab', 'my');
    } else {
      nextParams.delete('tab');
    }
    setSearchParams(nextParams, { replace: true });
  };

  return (
    <div className="pb-24 px-5 pt-10 bg-white min-h-screen">
      <div className="max-w-sm md:max-w-[640px] mx-auto space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-[26px] font-bold text-[#1A1A1A] leading-tight">Recipes</h1>
            <p className="text-[#8E8E8E] text-sm">Cookbook &amp; your saved meals</p>
          </div>
          <Link
            to="/settings"
            className="flex-shrink-0 w-10 h-10 rounded-full flex items-center justify-center bg-[#2F5D50] active:scale-95 transition-transform"
            aria-label="Profile"
          >
            <span className="text-white font-bold text-[13px]">
              {user?.firstName
                ? (user.firstName[0] + (user.lastName?.[0] ?? '')).toUpperCase()
                : 'ME'}
            </span>
          </Link>
        </div>
        <div className="flex bg-[#F5F5F5] rounded-[18px] p-1 border border-[#EDE6DF]">
          <button onClick={() => handleTabChange('cookbook')} className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-[14px] text-sm font-semibold transition-all ${tab === 'cookbook' ? 'bg-[#2F5D50] text-white' : 'text-[#8E8E8E] hover:text-[#1A1A1A]'}`}><BookOpen className="w-4 h-4" />Cookbook</button>
          <button onClick={() => handleTabChange('my')} className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-[14px] text-sm font-semibold transition-all ${tab === 'my' ? 'bg-[#2F5D50] text-white' : 'text-[#8E8E8E] hover:text-[#1A1A1A]'}`}><ChefHat className="w-4 h-4" />My Recipes</button>
        </div>
        {tab === 'cookbook' ? (
          <CookbookTab />
        ) : (
          <MyRecipesTab
            createSignal={createSignal}
            shareSignal={shareSignal}
            editRecipeId={editRecipeId}
            launchedFromProfile={launchedFromProfile}
            onActionComplete={handleReturnToProfile}
          />
        )}
      </div>
    </div>
  );
}
