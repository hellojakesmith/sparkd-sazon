import { useState, useEffect, useCallback, useRef } from 'react';
import { Sparkles, Loader2, Mic, MicOff, X, CheckCheck, Send, Check, ScanLine, RotateCcw, ShoppingBag, ChefHat, BookOpen, Beaker, ChevronRight, Camera, UtensilsCrossed, Copy } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { FoodItem, MealPlan, MealPlanItem } from '../data/mockData';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { Input } from '../components/ui/input';
import { Button } from '../components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { toast } from 'sonner';
import { searchFoods, getFoodByBarcode } from '../services/foodService';
import { aiService, ParsedMealItem, ChatMessage } from '../services/aiService';
import { communityService, type CommunityMacros } from '../services/communityService';
import { mealService } from '../services/mealService';
import { recipeService } from '../services/recipeService';
import { DescribeModePanel } from '../components/log-food/DescribeModePanel';
import { LogFoodHeader } from '../components/log-food/LogFoodHeader';
import { LogFoodModeTabs } from '../components/log-food/LogFoodModeTabs';
import { MacroTileGrid } from '../components/log-food/MacroTileGrid';
import { RemainingMacrosCard } from '../components/log-food/RemainingMacrosCard';
import { MealTypeSelectorCard } from '../components/log-food/MealTypeSelectorCard';
import { SearchModePanel } from '../components/log-food/SearchModePanel';
import { TodaysLogSection } from '../components/log-food/TodaysLogSection';
import { PlannedMealCard } from '../components/log-food/PlannedMealCard';
import { ProteinShakeCard } from '../components/log-food/ProteinShakeCard';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'motion/react';
import { spring, staggerContainer, fadeUp } from '../lib/motion';

function useDebounce<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

const SR =
  typeof window !== 'undefined'
    ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    : null;

type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack';
type Mode = 'search' | 'describe' | 'scan' | 'quick-add';
type QuantityMode = 'amount' | 'servings';
const LOG_MEAL_TYPE_OPTIONS: Array<{ value: MealType; label: string; emoji: string }> = [
  { value: 'breakfast', label: 'Breakfast', emoji: '🌅' },
  { value: 'lunch', label: 'Lunch', emoji: '☀️' },
  { value: 'dinner', label: 'Dinner', emoji: '🌙' },
  { value: 'snack', label: 'Snacks', emoji: '🍎' },
];
const SURFACE_CARD_CLASS =
  'bg-white rounded-[22px] border border-[#EDE6DF] shadow-[0_12px_26px_rgba(26,26,26,0.06)] p-4';
const STAGGER_CONTAINER = staggerContainer(0.06, 0.03);
const FADE_UP = fadeUp();
type GeneratedShake = {
  name: string;
  timing: 'Breakfast' | 'Lunch' | 'Dinner' | 'Snack';
  description: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  ingredients: Array<{ name: string; quantity: number; unit: string }>;
  instructions: string;
};

interface ChatMsg {
  role: 'user' | 'assistant';
  content: string;
  imagePreviews?: string[];
}

interface QuickAddForm {
  name: string;
  quantity: string;
  unit: string;
  calories: string;
  protein: string;
  carbs: string;
  fat: string;
}

interface LoggedMealMacroForm {
  mealId: string;
  name: string;
  brand: string;
  mealType: 'breakfast' | 'lunch' | 'dinner' | 'snack';
  quantity: string;
  calories: string;
  protein: string;
  carbs: string;
  fat: string;
}

interface LoggedMealMacroBase {
  caloriesPerUnit: number;
  proteinPerUnit: number;
  carbsPerUnit: number;
  fatPerUnit: number;
}

interface MealPostDraft {
  itemCount: number;
  mealName: string;
  macros: CommunityMacros;
  mealItems: Array<{
    foodItem: FoodItem;
    quantity: number;
  }>;
}

interface LogFeedbackBubble {
  id: number;
  text: string;
}

function formatMealShareQuantity(quantity: number, unit?: string): string {
  const roundedQuantity = Number.isInteger(quantity) ? quantity.toString() : quantity.toFixed(1).replace(/\.0$/, '');
  return `${roundedQuantity}${unit ?? ''}`.trim();
}

function buildMealIngredientsSummary(items: MealPostDraft['mealItems']): string {
  return items
    .map((item) => `• ${item.foodItem.name} — ${formatMealShareQuantity(item.quantity, item.foodItem.servingUnit)}`)
    .join('\n');
}

function aiMealToMealPlanItem(aiMeal: { name: string; ingredients: Array<{ name: string; quantity: number; unit: string; calories: number; protein: number; carbs: number; fat: number; fiber?: number; }>; }): MealPlanItem {
  const ingredients = (aiMeal?.ingredients ?? []).map((ing) => ({
    foodItem: {
      id: `ai-${ing.name.toLowerCase().replace(/\s+/g, '-')}`,
      name: ing.name,
      calories: ing.calories,
      protein: ing.protein,
      carbs: ing.carbs,
      fat: ing.fat,
        fiber: ing.fiber ?? 0,
      sugar: 0,
      sodium: 0,
      servingSize: ing.quantity,
      servingUnit: ing.unit,
    },
    quantity: ing.quantity,
  }));

  const nutrition = ingredients.reduce(
    (acc, { foodItem }) => ({
      calories: acc.calories + foodItem.calories,
      protein: acc.protein + foodItem.protein,
      carbs: acc.carbs + foodItem.carbs,
      fat: acc.fat + foodItem.fat,
      fiber: acc.fiber + (foodItem.fiber ?? 0),
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 }
  );

  return { name: aiMeal.name, ingredients, nutrition };
}

function buildMealStructureFromPlan(plan: MealPlan) {
  return plan.mealStructure?.length
    ? plan.mealStructure
    : [
        { key: 'breakfast', mealType: 'breakfast' as const, label: 'Breakfast', meal: plan.breakfast },
        { key: 'lunch', mealType: 'lunch' as const, label: 'Lunch', meal: plan.lunch },
        { key: 'dinner', mealType: 'dinner' as const, label: 'Dinner', meal: plan.dinner },
        ...(plan.snacks ?? []).map((snack, idx) => ({
          key: `snack-${idx}`,
          mealType: 'snack' as const,
          label: `Snack ${idx + 1}`,
          meal: snack,
        })),
      ];
}

export function LogFood() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { addMeal, addRecipe, userProfile, meals, updateMeal, removeMeal, mealPlans } = useApp();
  const { user } = useAuth();
  const { t } = useTranslation();

  const [mode, setMode] = useState<Mode>('search');
  const [mealType, setMealType] = useState<MealType>('breakfast');

  // ── Search state ──
  const [searchQuery, setSearchQuery] = useState('');
  const [foods, setFoods] = useState<FoodItem[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [selectedFood, setSelectedFood] = useState<FoodItem | null>(null);
  const [quantity, setQuantity] = useState('');
  const [quantityMode, setQuantityMode] = useState<QuantityMode>('amount');
  const [submitting, setSubmitting] = useState(false);
  const [quickAddSubmitting, setQuickAddSubmitting] = useState(false);
  const [removingMealId, setRemovingMealId] = useState<string | null>(null);
  const [editingMealId, setEditingMealId] = useState<string | null>(null);
  const [updatingMealId, setUpdatingMealId] = useState<string | null>(null);
  const [loggedMealMacroDialogOpen, setLoggedMealMacroDialogOpen] = useState(false);
  const [loggedMealMacroDialogMode, setLoggedMealMacroDialogMode] = useState<'view' | 'edit'>('view');
  const [loggedMealMacroForm, setLoggedMealMacroForm] = useState<LoggedMealMacroForm | null>(null);
  const [loggedMealMacroBase, setLoggedMealMacroBase] = useState<LoggedMealMacroBase | null>(null);
  const [convertOpen, setConvertOpen] = useState(false);
  const [recipeName, setRecipeName] = useState('');
  const [recipeServings, setRecipeServings] = useState('1');
  const [recipePhotoFiles, setRecipePhotoFiles] = useState<File[]>([]);
  const recipePhotoInputRef = useRef<HTMLInputElement>(null);
  const [selectedMealIds, setSelectedMealIds] = useState<string[]>([]);
  const [selectedLogMealIds, setSelectedLogMealIds] = useState<string[]>([]);
  const [logFeedbacks, setLogFeedbacks] = useState<LogFeedbackBubble[]>([]);
  const [createdMealName, setCreatedMealName] = useState('');
  const [creatingRecipe, setCreatingRecipe] = useState(false);
  const [mealPostOpen, setMealPostOpen] = useState(false);
  const [mealPostDraft, setMealPostDraft] = useState<MealPostDraft | null>(null);
  const [mealPostCaption, setMealPostCaption] = useState('');
  const [mealPostPhotos, setMealPostPhotos] = useState<File[]>([]);
  const [mealPostPhotoPreviews, setMealPostPhotoPreviews] = useState<string[]>([]);
  const [mealPostSubmitting, setMealPostSubmitting] = useState(false);
  const mealPostInputRef = useRef<HTMLInputElement>(null);
  const [quickAddForm, setQuickAddForm] = useState<QuickAddForm>({
    name: '',
    quantity: '1',
    unit: 'serving',
    calories: '',
    protein: '',
    carbs: '',
    fat: '',
  });

  // ── Chat/describe state ──
  const [chatMessages, setChatMessages] = useState<ChatMsg[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [aiThinking, setAiThinking] = useState(false);
  const [logItems, setLogItems] = useState<ParsedMealItem[] | null>(null);
  const [loggingAll, setLoggingAll] = useState(false);
  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  const chatBottomRef = useRef<HTMLDivElement>(null);
  // Per-unit macro values so we can scale correctly when quantity changes
  const perUnitRef = useRef<{ cal: number; pro: number; car: number; fat: number }[]>([]);

  // ── Scan state ──────────────────────────────────────────────────────────────
  const [scanActive,   setScanActive]   = useState(false);
  const [scanError,    setScanError]    = useState<string | null>(null);
  const [scannedFood,  setScannedFood]  = useState<FoodItem | null>(null);
  const [scanLookingUp, setScanLookingUp] = useState(false);
  const videoRef    = useRef<HTMLVideoElement>(null);
  const scanCtrlRef = useRef<{ stop: () => void } | null>(null);

  // ── Voice recording ──
  const [recording, setRecording] = useState(false);
  const recognitionRef = useRef<any>(null);

  const [proteinShakes, setProteinShakes] = useState<GeneratedShake[] | null>(null);
  const [shakesLoading, setShakesLoading] = useState(false);
  const [planListCopied, setPlanListCopied] = useState(false);
  const [shakeListCopied, setShakeListCopied] = useState(false);
  const [selectedPlanSection, setSelectedPlanSection] = useState<{
    label: string;
    mealType: MealType;
    meal: MealPlanItem;
  } | null>(null);
  const [selectedShake, setSelectedShake] = useState<GeneratedShake | null>(null);
  const [savingGeneratedRecipe, setSavingGeneratedRecipe] = useState(false);
  const [loggingGeneratedMeal, setLoggingGeneratedMeal] = useState(false);
  const [aiCapturePending, setAiCapturePending] = useState(false);
  const aiCameraInputRef = useRef<HTMLInputElement>(null);
  const aiGalleryInputRef = useRef<HTMLInputElement>(null);

  const debouncedQuery = useDebounce(searchQuery, 400);
  const shouldShowSearchStatus =
    searchQuery.trim().length > 0 || isSearching || hasSearched || foods.length > 0;

  const performSearch = useCallback(async (query: string) => {
    if (!query.trim()) { setFoods([]); setHasSearched(false); return; }
    setIsSearching(true);
    setHasSearched(true);
    try {
      const result = await searchFoods(query);
      setFoods(result.foods);
    } catch {
      toast.error(t('logFood.errorDatabase'));
      setFoods([]);
    } finally {
      setIsSearching(false);
    }
  }, [t]);

  useEffect(() => { performSearch(debouncedQuery); }, [debouncedQuery, performSearch]);

  useEffect(() => {
    const shouldOpenQuickAdd = searchParams.get('quickAdd') === '1' || searchParams.get('create') === '1';
    if (!shouldOpenQuickAdd) return;

    setMode('quick-add');

    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('quickAdd');
    nextParams.delete('create');
    setSearchParams(nextParams, { replace: true });
  }, [searchParams, setSearchParams]);

  // Auto-scroll chat to bottom
  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages, aiThinking]);

  // Reset chat when switching to describe mode
  useEffect(() => {
    if (mode === 'describe') {
      setChatMessages([]);
      setLogItems(null);
      setChatInput('');
    }
  }, [mode]);

  useEffect(() => {
    if (mode !== 'describe' && aiCapturePending) {
      setAiCapturePending(false);
    }
  }, [mode, aiCapturePending]);

  // ── Search handlers ──
  const queueLogFeedback = useCallback((text: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setLogFeedbacks((prev) => [...prev.slice(-2), { id, text }]);
    window.setTimeout(() => {
      setLogFeedbacks((prev) => prev.filter((entry) => entry.id !== id));
    }, 1500);
  }, []);

  const emitMealFeedback = useCallback((payload: { mealType: MealType; calories: number; protein: number }) => {
    queueLogFeedback(`Logged to ${payload.mealType[0].toUpperCase()}${payload.mealType.slice(1)}`);
    if (payload.protein > 0) queueLogFeedback(`+${Math.round(payload.protein)}g protein`);
    if (payload.calories > 0) queueLogFeedback(`+${Math.round(payload.calories)} cal`);
  }, [queueLogFeedback]);

  const handleAddMeal = useCallback(async () => {
    if (!selectedFood || !quantity || !userProfile || submitting) return;
    const enteredQuantity = parseFloat(quantity);
    if (!Number.isFinite(enteredQuantity) || enteredQuantity <= 0) return;

    const quantityToLog =
      quantityMode === 'servings'
        ? enteredQuantity * selectedFood.servingSize
        : enteredQuantity;

    setSubmitting(true);
    try {
      await addMeal({
        type: mealType,
        foodItem: selectedFood,
        quantity: quantityToLog,
        timestamp: new Date(),
      });
      const macroScale = selectedFood.servingSize > 0 ? quantityToLog / selectedFood.servingSize : 1;
      emitMealFeedback({
        mealType,
        calories: selectedFood.calories * macroScale,
        protein: selectedFood.protein * macroScale,
      });
      toast.success(`${selectedFood.name} logged to ${mealType}.`);
      setSelectedFood(null);
      setQuantity('');
      setQuantityMode('amount');
      setSearchQuery('');
      setFoods([]);
      setHasSearched(false);
    } catch {
      toast.error(t('logFood.errorLog'));
    } finally {
      setSubmitting(false);
    }
  }, [selectedFood, quantity, quantityMode, userProfile, submitting, addMeal, mealType, emitMealFeedback]);

  const handleQuickAddChange = (field: keyof QuickAddForm, value: string) => {
    setQuickAddForm((prev) => ({ ...prev, [field]: value }));
  };

  const resetQuickAddForm = () => {
    setQuickAddForm({
      name: '',
      quantity: '1',
      unit: 'serving',
      calories: '',
      protein: '',
      carbs: '',
      fat: '',
    });
  };

  const handleQuickAdd = useCallback(async () => {
    if (!userProfile || quickAddSubmitting) return;

    const name = quickAddForm.name.trim();
    const quantity = parseFloat(quickAddForm.quantity) || 0;
    const calories = parseFloat(quickAddForm.calories) || 0;
    const protein = parseFloat(quickAddForm.protein) || 0;
    const carbs = parseFloat(quickAddForm.carbs) || 0;
    const fat = parseFloat(quickAddForm.fat) || 0;
    const unit = quickAddForm.unit.trim() || 'serving';

    if (!name || quantity <= 0) {
      toast.error('Add a food name and quantity greater than zero.');
      return;
    }

    setQuickAddSubmitting(true);
    try {
      await addMeal({
        type: mealType,
        foodItem: {
          id: `quick-add-${name.toLowerCase().replace(/\s+/g, '-')}-${Date.now()}`,
          name,
          calories,
          protein,
          carbs,
          fat,
          fiber: 0,
          sugar: 0,
          sodium: 0,
          servingSize: quantity,
          servingUnit: unit,
        },
        quantity,
        timestamp: new Date(),
      });
      emitMealFeedback({ mealType, calories, protein });
      toast.success(`${name} added to ${mealType}.`);
      setMode('search');
      resetQuickAddForm();
    } catch {
      toast.error(t('logFood.errorLog'));
    } finally {
      setQuickAddSubmitting(false);
    }
  }, [userProfile, quickAddSubmitting, quickAddForm, addMeal, t, mealType, emitMealFeedback]);

  const handleRemoveMeal = useCallback(async (mealId: string) => {
    if (removingMealId) return;
    setRemovingMealId(mealId);
    try {
      await removeMeal(mealId);
      toast.success('Removed logged item.');
    } catch {
      toast.error('Failed to remove item. Please try again.');
    } finally {
      setRemovingMealId(null);
    }
  }, [removeMeal, removingMealId]);

  const hydrateLoggedMealMacroForm = useCallback((mealId: string) => {
    const meal = meals.find((entry) => entry.id === mealId);
    if (!meal) return null;
    return {
      mealId: meal.id,
      name: meal.foodItem.name,
      brand: meal.foodItem.brand ?? '',
      mealType: meal.type,
      quantity: String(meal.quantity),
      calories: String(meal.foodItem.calories),
      protein: String(meal.foodItem.protein),
      carbs: String(meal.foodItem.carbs),
      fat: String(meal.foodItem.fat),
    };
  }, [meals]);

  const hydrateLoggedMealMacroBase = useCallback((mealId: string): LoggedMealMacroBase | null => {
    const meal = meals.find((entry) => entry.id === mealId);
    if (!meal) return null;
    const quantity = meal.quantity > 0 ? meal.quantity : 1;
    return {
      caloriesPerUnit: meal.foodItem.calories / quantity,
      proteinPerUnit: meal.foodItem.protein / quantity,
      carbsPerUnit: meal.foodItem.carbs / quantity,
      fatPerUnit: meal.foodItem.fat / quantity,
    };
  }, [meals]);

  const handleStartMealEdit = (mealId: string) => {
    const form = hydrateLoggedMealMacroForm(mealId);
    const macroBase = hydrateLoggedMealMacroBase(mealId);
    if (!form || !macroBase) {
      toast.error('Unable to find logged item to edit.');
      return;
    }
    setEditingMealId(mealId);
    setLoggedMealMacroForm(form);
    setLoggedMealMacroBase(macroBase);
    setLoggedMealMacroDialogMode('edit');
    setLoggedMealMacroDialogOpen(true);
  };

  const handleOpenMealView = (mealId: string) => {
    const form = hydrateLoggedMealMacroForm(mealId);
    const macroBase = hydrateLoggedMealMacroBase(mealId);
    if (!form || !macroBase) {
      toast.error('Unable to find logged item.');
      return;
    }
    setEditingMealId(mealId);
    setLoggedMealMacroForm(form);
    setLoggedMealMacroBase(macroBase);
    setLoggedMealMacroDialogMode('view');
    setLoggedMealMacroDialogOpen(true);
  };

  const handleCloseMealMacroDialog = () => {
    setLoggedMealMacroDialogOpen(false);
    setEditingMealId(null);
    setLoggedMealMacroForm(null);
    setLoggedMealMacroBase(null);
  };

  const handleSaveMealEdit = useCallback(async () => {
    if (!editingMealId || !loggedMealMacroForm || updatingMealId) return;
    const parsedQuantity = parseFloat(loggedMealMacroForm.quantity);
    const parsedCalories = parseFloat(loggedMealMacroForm.calories);
    const parsedProtein = parseFloat(loggedMealMacroForm.protein);
    const parsedCarbs = parseFloat(loggedMealMacroForm.carbs);
    const parsedFat = parseFloat(loggedMealMacroForm.fat);
    const mealToEdit = meals.find((meal) => meal.id === editingMealId);
    if (!mealToEdit) {
      toast.error('Unable to find logged item to update.');
      return;
    }
    if (!Number.isFinite(parsedQuantity) || parsedQuantity <= 0) {
      toast.error('Please enter a quantity greater than zero.');
      return;
    }
    if (
      !Number.isFinite(parsedCalories) ||
      !Number.isFinite(parsedProtein) ||
      !Number.isFinite(parsedCarbs) ||
      !Number.isFinite(parsedFat) ||
      parsedCalories < 0 ||
      parsedProtein < 0 ||
      parsedCarbs < 0 ||
      parsedFat < 0
    ) {
      toast.error('Please enter valid macro values (0 or greater).');
      return;
    }

    setUpdatingMealId(editingMealId);
    try {
      await updateMeal(editingMealId, {
        quantity: parsedQuantity,
        type: loggedMealMacroForm.mealType,
        foodItem: {
          ...mealToEdit.foodItem,
          calories: parsedCalories,
          protein: parsedProtein,
          carbs: parsedCarbs,
          fat: parsedFat,
        },
        timestamp: mealToEdit.timestamp,
      });
      toast.success('Logged item updated.');
      handleCloseMealMacroDialog();
    } catch {
      toast.error('Failed to update item. Please try again.');
    } finally {
      setUpdatingMealId(null);
    }
  }, [editingMealId, loggedMealMacroForm, meals, updatingMealId, updateMeal]);


  const handleGenerateShakes = useCallback(async () => {
    if (shakesLoading) return;
    setShakesLoading(true);
    try {
      const shakes = await aiService.generateProteinShakes();
      setProteinShakes(shakes);
      toast.success('Protein shake ideas are ready.');
    } catch {
      toast.error('Failed to generate protein shakes.');
    } finally {
      setShakesLoading(false);
    }
  }, [shakesLoading]);

  // ── Voice recording ──

  const stopRecording = useCallback(() => {
    recognitionRef.current?.stop();
    recognitionRef.current = null;
    setRecording(false);
  }, []);

  const toggleRecording = useCallback(() => {
    if (!SR) return;
    if (recording) { stopRecording(); return; }

    const recognition = new SR();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = 'en-US';
    setChatInput('');
    recognition.onresult = (e: any) => {
      let transcript = '';
      for (let i = 0; i < e.results.length; i++) {
        transcript += e.results[i][0].transcript;
      }
      setChatInput(transcript);
    };
    recognition.onend = () => setRecording(false);
    recognition.onerror = () => setRecording(false);
    recognition.start();
    recognitionRef.current = recognition;
    setRecording(true);
  }, [recording, stopRecording]);

  useEffect(() => {
    if (mode !== 'describe' && recording) stopRecording();
  }, [mode, recording, stopRecording]);

  // ── Scanner lifecycle ───────────────────────────────────────────────────────
  const stopScanner = useCallback(() => {
    scanCtrlRef.current?.stop();
    scanCtrlRef.current = null;
    setScanActive(false);
  }, []);

  const startScanner = useCallback(async () => {
    if (!videoRef.current) return;
    setScanError(null);
    setScannedFood(null);
    setScanActive(true);

    const videoEl = videoRef.current;

    // Shared handler once a barcode is decoded
    const handleCode = async (code: string) => {
      const normalisedCode = code.replace(/\D/g, '');
      if (!/^\d{6,14}$/.test(normalisedCode)) {
        setScanActive(false);
        setScanError('Could not read barcode clearly. Try scanning again.');
        return;
      }

      setScanActive(false);
      setScanLookingUp(true);
      try {
        const food = await getFoodByBarcode(normalisedCode);
        setScannedFood(food);
      } catch {
        setScanError('Product not found — try searching by name instead.');
      } finally {
        setScanLookingUp(false);
      }
    };

    // Back camera at high resolution — closer pixels = faster barcode lock
    const videoConstraints = {
      facingMode: { ideal: 'environment' },
      width: { ideal: 1920 },
      height: { ideal: 1080 },
    };

    try {
      // ── Fast path: native BarcodeDetector API (Chrome / Android) ────────────
      if ('BarcodeDetector' in window) {
        let stopped = false;
        let stream: MediaStream | null = null;
        try {
          stream = await navigator.mediaDevices.getUserMedia({ video: videoConstraints });
          videoEl.srcObject = stream;
          await videoEl.play();

          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const detector = new (window as any).BarcodeDetector({
            formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39'],
          });

          scanCtrlRef.current = {
            stop: () => {
              stopped = true;
              stream?.getTracks().forEach(t => t.stop());
              videoEl.srcObject = null;
            },
          };

          const scanFrame = async () => {
            if (stopped) return;
            if (videoEl.readyState >= 2) {
              try {
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const codes: any[] = await detector.detect(videoEl);
                if (codes.length > 0) {
                  scanCtrlRef.current?.stop();
                  scanCtrlRef.current = null;
                  await handleCode(codes[0].rawValue);
                  return;
                }
              } catch { /* ignore per-frame errors */ }
            }
            requestAnimationFrame(scanFrame);
          };
          requestAnimationFrame(scanFrame);
          return;
        } catch {
          // BarcodeDetector unavailable or camera denied — fall through to zxing
          stopped = true;
          stream?.getTracks().forEach(t => t.stop());
          videoEl.srcObject = null;
        }
      }

      // ── Fallback: zxing restricted to EAN/UPC only (skips QR, Aztec, etc.) ──
      const [{ BrowserMultiFormatReader }, { DecodeHintType, BarcodeFormat }] = await Promise.all([
        import('@zxing/browser'),
        import('@zxing/library'),
      ]);

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const hints = new Map<any, any>([
        [DecodeHintType.POSSIBLE_FORMATS, [
          BarcodeFormat.EAN_13,
          BarcodeFormat.EAN_8,
          BarcodeFormat.UPC_A,
          BarcodeFormat.UPC_E,
          BarcodeFormat.CODE_128,
        ]],
      ]);

      const reader = new BrowserMultiFormatReader(hints);
      const controls = await reader.decodeFromConstraints(
        { video: videoConstraints },
        videoEl,
        async (result, _err) => {
          if (!result) return;
          controls.stop();
          scanCtrlRef.current = null;
          await handleCode(result.getText());
        }
      );
      scanCtrlRef.current = controls;
    } catch {
      setScanActive(false);
      setScanError('Camera access denied. Please allow camera permissions and try again.');
    }
  }, []);

  // Auto-start when entering scan mode, stop when leaving
  useEffect(() => {
    if (mode === 'scan') {
      startScanner();
    } else {
      stopScanner();
    }
    return () => stopScanner();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  // ── Chat handlers ──

  const handleSend = async (attachments?: File[]) => {
    const msg = chatInput.trim();
    const hasFiles = attachments && attachments.length > 0;
    if ((!msg && !hasFiles) || aiThinking) return;
    if (recording) stopRecording();

    setChatInput('');
    const imagePreviews = hasFiles ? attachments!.map((f) => URL.createObjectURL(f)) : undefined;
    const newUserMsg: ChatMsg = { role: 'user', content: msg, imagePreviews };
    setChatMessages(prev => [...prev, newUserMsg]);
    setAiThinking(true);

    try {
      // history = all prior turns (not the new message we just added)
      const history: ChatMessage[] = chatMessages.map(m => ({ role: m.role, content: m.content }));
      const result = await aiService.logChat(msg, history, mealType, attachments);

      setChatMessages(prev => [...prev, { role: 'assistant', content: result.reply }]);
      if (result.done && result.items) {
        perUnitRef.current = result.items.map((item) => ({
          cal: item.quantity > 0 ? item.calories / item.quantity : 0,
          pro: item.quantity > 0 ? item.protein  / item.quantity : 0,
          car: item.quantity > 0 ? item.carbs    / item.quantity : 0,
          fat: item.quantity > 0 ? item.fat      / item.quantity : 0,
        }));
        setLogItems(result.items);
        setEditingIdx(null);
      }
    } catch {
      toast.error('Something went wrong. Try again.');
    } finally {
      setAiThinking(false);
    }
  };

  const handleAiModeClick = () => {
    setAiCapturePending(true);
    setMode('describe');
    aiCameraInputRef.current?.click();
  };

  const handleAiPhotoCapture = (files: FileList | null) => {
    const imageFiles = files ? Array.from(files).filter((file) => file.type.startsWith('image/')) : [];
    if (aiCameraInputRef.current) {
      aiCameraInputRef.current.value = '';
    }
    if (aiGalleryInputRef.current) {
      aiGalleryInputRef.current.value = '';
    }

    if (imageFiles.length === 0) {
      setAiCapturePending(false);
      return;
    }

    setMode('describe');
    setChatMessages([]);
    setLogItems(null);
    setChatInput('');
    setAiThinking(true);
    setAiCapturePending(false);
    void (async () => {
      try {
        const result = await aiService.logPhoto(mealType, imageFiles);
        if (result.done && result.items) {
          perUnitRef.current = result.items.map((item) => ({
            cal: item.quantity > 0 ? item.calories / item.quantity : 0,
            pro: item.quantity > 0 ? item.protein / item.quantity : 0,
            car: item.quantity > 0 ? item.carbs / item.quantity : 0,
            fat: item.quantity > 0 ? item.fat / item.quantity : 0,
          }));
          setLogItems(result.items);
          setEditingIdx(null);
          toast.success(result.reply || 'Meal identified.');
        }
      } catch {
        toast.error('Something went wrong. Try again.');
      } finally {
        setAiThinking(false);
      }
    })();
  };

  const handleAiGalleryClick = () => {
    setAiCapturePending(true);
    setMode('describe');
    aiGalleryInputRef.current?.click();
  };

  const handleLogAll = useCallback(async () => {
    if (!logItems || loggingAll) return;
    setLoggingAll(true);
    try {
      for (const item of logItems) {
        await addMeal({
          type: mealType,
          foodItem: {
            id: `ai-log-${item.name.toLowerCase().replace(/\s+/g, '-')}-${Date.now()}`,
            name: item.name,
            calories: item.calories,
            protein: item.protein,
            carbs: item.carbs,
            fat: item.fat,
            fiber: 0,
            sugar: 0,
            sodium: 0,
            servingSize: item.quantity,
            servingUnit: item.unit,
          },
          quantity: item.quantity,
          timestamp: new Date(),
        });
      }
      const loggedTotals = logItems.reduce(
        (acc, item) => ({
          calories: acc.calories + item.calories,
          protein: acc.protein + item.protein,
        }),
        { calories: 0, protein: 0 }
      );
      emitMealFeedback({ mealType, calories: loggedTotals.calories, protein: loggedTotals.protein });
      toast.success(`${logItems.length} item${logItems.length > 1 ? 's' : ''} logged.`);
      handleChatReset();
    } catch {
      toast.error('Failed to log items');
    } finally {
      setLoggingAll(false);
    }
  }, [logItems, loggingAll, addMeal, mealType, emitMealFeedback]);

  const handleChatReset = () => {
    setChatMessages([]);
    setLogItems(null);
    setChatInput('');
    setEditingIdx(null);
  };

  const handleUpdateLogItems = useCallback((updater: (items: ParsedMealItem[]) => ParsedMealItem[]) => {
    setLogItems((prev) => (prev ? updater(prev) : prev));
  }, []);

  const handleRemoveLogItem = useCallback((index: number) => {
    setLogItems((prev) => prev?.filter((_, idx) => idx !== index) ?? null);
    perUnitRef.current = perUnitRef.current.filter((_, idx) => idx !== index);
    if (editingIdx === index) setEditingIdx(null);
  }, [editingIdx]);

  const totals = (logItems ?? []).reduce(
    (acc, item) => ({
      calories: acc.calories + item.calories,
      protein: acc.protein + item.protein,
      carbs: acc.carbs + item.carbs,
      fat: acc.fat + item.fat,
      fiber: acc.fiber + (item.fiber ?? 0),
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 }
  );

  const enteredQuantity = quantity ? parseFloat(quantity) : 0;
  const effectiveQuantity =
    selectedFood && Number.isFinite(enteredQuantity)
      ? quantityMode === 'servings'
        ? enteredQuantity * selectedFood.servingSize
        : enteredQuantity
      : 0;
  const multiplier =
    selectedFood && selectedFood.servingSize > 0
      ? effectiveQuantity / selectedFood.servingSize
      : 1;

  // Remaining macros for today
  const todaysMeals = meals.filter(
    (m) => new Date(m.timestamp).toDateString() === new Date().toDateString()
  );
  const consumed = todaysMeals.reduce(
    (acc, m) => {
      const mult = m.quantity / m.foodItem.servingSize;
      return {
        calories: acc.calories + m.foodItem.calories * mult,
        protein: acc.protein + m.foodItem.protein * mult,
        carbs: acc.carbs + m.foodItem.carbs * mult,
        fat: acc.fat + m.foodItem.fat * mult,
        fiber: acc.fiber + (m.foodItem.fiber ?? 0) * mult,
      };
    },
    { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 }
  );
  const remaining = userProfile
    ? {
        calories: Math.max(0, Math.round(userProfile.dailyCalories - consumed.calories)),
        protein: Math.max(0, Math.round(userProfile.macros.protein - consumed.protein)),
        carbs: Math.max(0, Math.round(userProfile.macros.carbs - consumed.carbs)),
        fat: Math.max(0, Math.round(userProfile.macros.fat - consumed.fat)),
        fiber: Math.max(0, Math.round(userProfile.macros.fiber - consumed.fiber)),
      }
    : null;
  const remainingTargets = userProfile
    ? {
        calories: userProfile.dailyCalories,
        protein: userProfile.macros.protein,
        carbs: userProfile.macros.carbs,
        fat: userProfile.macros.fat,
        fiber: userProfile.macros.fiber,
      }
    : undefined;
  const selectedLoggedMeals = todaysMeals.filter((meal) => selectedLogMealIds.includes(meal.id));
  const todaysMealsByType = LOG_MEAL_TYPE_OPTIONS.map((option) => {
    const items = todaysMeals.filter((meal) => meal.type === option.value);
    const totals = items.reduce(
      (acc, meal) => {
        const mealServingSize = meal.foodItem.servingSize > 0 ? meal.foodItem.servingSize : 1;
        const mealMultiplier = meal.quantity / mealServingSize;
        return {
          calories: acc.calories + meal.foodItem.calories * mealMultiplier,
          protein: acc.protein + meal.foodItem.protein * mealMultiplier,
          carbs: acc.carbs + meal.foodItem.carbs * mealMultiplier,
          fat: acc.fat + meal.foodItem.fat * mealMultiplier,
          fiber: acc.fiber + (meal.foodItem.fiber ?? 0) * mealMultiplier,
        };
      },
      { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 }
    );
    return {
      ...option,
      items,
      totals,
    };
  });
  const totalCalories = Math.round(consumed.calories);
  const createdMealItems = todaysMeals.filter((meal) => selectedMealIds.includes(meal.id));
  const selectedMeals = createdMealItems.filter((meal) => selectedMealIds.includes(meal.id));
  const selectedMealNutrition = selectedMeals.reduce(
    (acc, meal) => {
      const multiplier = meal.quantity / meal.foodItem.servingSize;
      return {
        calories: acc.calories + meal.foodItem.calories * multiplier,
        protein: acc.protein + meal.foodItem.protein * multiplier,
        carbs: acc.carbs + meal.foodItem.carbs * multiplier,
        fat: acc.fat + meal.foodItem.fat * multiplier,
        fiber: acc.fiber + (meal.foodItem.fiber ?? 0) * multiplier,
      };
    },
    { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 }
  );
  const mealEditQuantity = loggedMealMacroForm ? parseFloat(loggedMealMacroForm.quantity) || 0 : 0;
  const mealEditMacroPreview = loggedMealMacroForm
    ? {
        calories: parseFloat(loggedMealMacroForm.calories) || 0,
        protein: parseFloat(loggedMealMacroForm.protein) || 0,
        carbs: parseFloat(loggedMealMacroForm.carbs) || 0,
        fat: parseFloat(loggedMealMacroForm.fat) || 0,
      }
    : null;
  const latestStoredPlan = mealPlans.length
    ? [...mealPlans].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())[0]
    : null;
  const displayedPlan = latestStoredPlan;
  const displayedPlanSections = displayedPlan
    ? buildMealStructureFromPlan(displayedPlan).map((section) => ({
        key: section.key,
        label: section.label,
        emoji: section.mealType === 'breakfast' ? '🌅' : section.mealType === 'lunch' ? '☀️' : section.mealType === 'dinner' ? '🌙' : '🍪',
        mealType: (section.mealType === 'snack' ? 'snack' : section.mealType) as MealType,
        meal: section.meal,
        accent: section.mealType === 'breakfast' ? 'text-[#B06A4E]' : section.mealType === 'lunch' ? 'text-[#7A8F6A]' : section.mealType === 'dinner' ? 'text-[#2F5D50]' : 'text-[#8A9A5B]',
      }))
    : [];

  const buildShoppingTextFromMeals = (items: MealPlanItem[]) => {
    const merged = new Map<string, { name: string; quantity: number; unit: string }>();
    for (const item of items) {
      for (const ing of item.ingredients ?? []) {
        const unit = ing.foodItem.servingUnit || '';
        const key = `${ing.foodItem.name.toLowerCase().trim()}|${unit.toLowerCase().trim()}`;
        const current = merged.get(key);
        if (current) {
          current.quantity += ing.quantity;
        } else {
          merged.set(key, { name: ing.foodItem.name, quantity: ing.quantity, unit });
        }
      }
    }
    return Array.from(merged.values())
      .map((item) => `• ${item.name} — ${Math.round(item.quantity)}${item.unit}`)
      .join('\n');
  };

  const copyPlannedMealsShoppingList = async () => {
    if (!displayedPlan) return;
    const mealItems: MealPlanItem[] = buildMealStructureFromPlan(displayedPlan).map((section) => section.meal);
    const text = buildShoppingTextFromMeals(mealItems);
    if (!text) {
      toast.error('No ingredients available to copy yet.');
      return;
    }
    await navigator.clipboard.writeText(text);
    setPlanListCopied(true);
    setTimeout(() => setPlanListCopied(false), 1800);
    toast.success('Planned meals shopping list copied.');
  };

  const copyShakeShoppingList = async () => {
    if (!proteinShakes || proteinShakes.length === 0) return;
    const merged = new Map<string, { name: string; quantity: number; unit: string }>();
    for (const shake of proteinShakes) {
      for (const ing of shake.ingredients ?? []) {
        const unit = ing.unit || '';
        const key = `${ing.name.toLowerCase().trim()}|${unit.toLowerCase().trim()}`;
        const current = merged.get(key);
        if (current) current.quantity += ing.quantity;
        else merged.set(key, { name: ing.name, quantity: ing.quantity, unit });
      }
    }
    const text = Array.from(merged.values())
      .map((item) => `• ${item.name} — ${Math.round(item.quantity)}${item.unit}`)
      .join('\n');
    if (!text) {
      toast.error('No shake ingredients available to copy yet.');
      return;
    }
    await navigator.clipboard.writeText(text);
    setShakeListCopied(true);
    setTimeout(() => setShakeListCopied(false), 1800);
    toast.success('Protein shake shopping list copied.');
  };

  const openConvertMeals = () => {
    if (selectedMealIds.length === 0) return;
    const dateLabel = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    setRecipeName(`${createdMealName || dateLabel} recipe`);
    setRecipeServings('1');
    setConvertOpen(true);
  };

  const openMealPostComposer = (items: typeof todaysMeals, mealName: string) => {
    if (!items.length) return;

    const totals = items.reduce(
      (acc, meal) => {
        const multiplier = meal.quantity / meal.foodItem.servingSize;
        return {
          calories: acc.calories + meal.foodItem.calories * multiplier,
          protein: acc.protein + meal.foodItem.protein * multiplier,
          carbs: acc.carbs + meal.foodItem.carbs * multiplier,
          fat: acc.fat + meal.foodItem.fat * multiplier,
          fiber: acc.fiber + (meal.foodItem.fiber ?? 0) * multiplier,
        };
      },
      { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 }
    );

    setMealPostDraft({
      itemCount: items.length,
      mealName,
      mealItems: items.map((item) => ({
        foodItem: item.foodItem,
        quantity: item.quantity,
      })),
        macros: {
          calories: Math.round(totals.calories),
          protein: Math.round(totals.protein),
          carbs: Math.round(totals.carbs),
          fat: Math.round(totals.fat),
          fiber: Math.round(totals.fiber),
        },
      });
    setMealPostCaption('');
    setMealPostPhotos([]);
    setMealPostOpen(true);
  };

  const handleMealPostPhotos = (e: React.ChangeEvent<HTMLInputElement>) => {
    setMealPostPhotos(e.target.files ? Array.from(e.target.files) : []);
  };

  useEffect(() => {
    const urls = mealPostPhotos.map((photo) => URL.createObjectURL(photo));
    setMealPostPhotoPreviews(urls);
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [mealPostPhotos]);

  const handleShareMealPost = async () => {
    if (!mealPostDraft || mealPostSubmitting) return;

    setMealPostSubmitting(true);
    try {
      const captionBase = mealPostCaption.trim() || `${mealPostDraft.mealName} • ${mealPostDraft.itemCount} item${mealPostDraft.itemCount > 1 ? 's' : ''}`;
      const ingredientsSummary = buildMealIngredientsSummary(mealPostDraft.mealItems);
      const caption = ingredientsSummary
        ? `${captionBase}\n\nIngredients:\n${ingredientsSummary}`
        : captionBase;
      await communityService.createPost({
        caption,
        tab: 'Meals',
        mediaType: mealPostPhotos.length > 0 ? 'photo' : undefined,
        mediaFiles: mealPostPhotos.length > 0 ? mealPostPhotos : undefined,
        mealName: mealPostDraft.mealName,
        macros: mealPostDraft.macros,
        mealItems: mealPostDraft.mealItems,
      });
      toast.success('Meal shared to Community.');
      setMealPostOpen(false);
      setMealPostDraft(null);
      setMealPostCaption('');
      setMealPostPhotos([]);
      setMealPostPhotoPreviews([]);
      navigate('/community');
    } catch {
      toast.error('Failed to share meal post. Please try again.');
    } finally {
      setMealPostSubmitting(false);
    }
  };

  const closeConvertDialog = () => {
    setConvertOpen(false);
    setRecipeName('');
    setRecipeServings('1');
    setRecipePhotoFiles([]);
  };

  const toggleMealSelection = (mealId: string, checked: boolean) => {
    setSelectedMealIds((prev) => {
      if (checked) return prev.includes(mealId) ? prev : [...prev, mealId];
      return prev.filter((id) => id !== mealId);
    });
  };

  const toggleLoggedMealSelection = (mealId: string, checked: boolean) => {
    setSelectedLogMealIds((prev) => {
      if (checked) return prev.includes(mealId) ? prev : [...prev, mealId];
      return prev.filter((id) => id !== mealId);
    });
  };

  const handleSelectAll = () => {
    setSelectedLogMealIds(todaysMeals.map((meal) => meal.id));
  };

  const handleClearSelection = () => {
    setSelectedLogMealIds([]);
  };

  const handleCreateRecipeFromLoggedItems = () => {
    if (selectedLoggedMeals.length === 0) {
      toast.error('Select at least one logged item.');
      return;
    }
    const dateLabel = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    setSelectedMealIds(selectedLoggedMeals.map((meal) => meal.id));
    setRecipeName(`Recipe • ${dateLabel}`);
    setRecipeServings('1');
    setConvertOpen(true);
  };

  const handleCreateRecipeFromLog = async () => {
    if (!recipeName.trim()) {
      toast.error('Please add a recipe name.');
      return;
    }
    if (selectedMeals.length === 0) {
      toast.error('Select at least one logged item to include.');
      return;
    }

    const servings = Number(recipeServings);
    if (!Number.isFinite(servings) || servings <= 0) {
      toast.error('Servings must be greater than 0.');
      return;
    }

    setCreatingRecipe(true);
    try {
      const created = await addRecipe({
        name: recipeName.trim(),
        ingredients: selectedMeals.map((meal) => ({
          foodItem: meal.foodItem,
          quantity: meal.quantity,
        })),
        servings,
        totalNutrition: selectedMealNutrition,
        perServingNutrition: {
          calories: selectedMealNutrition.calories / servings,
          protein: selectedMealNutrition.protein / servings,
          carbs: selectedMealNutrition.carbs / servings,
          fat: selectedMealNutrition.fat / servings,
        },
      });
      if (recipePhotoFiles.length > 0) {
        await recipeService.uploadPhotos(created.id, recipePhotoFiles);
      }
      toast.success('Recipe created from selected items.');
      closeConvertDialog();
    } catch {
      toast.error('Failed to create recipe from selected items.');
    } finally {
      setCreatingRecipe(false);
    }
  };

  const logGeneratedMeal = async (meal: MealPlanItem, mealType: MealType) => {
    if (loggingGeneratedMeal) return;
    setLoggingGeneratedMeal(true);
    try {
      const entries = meal.ingredients.map(({ foodItem, quantity }, index) => ({
        type: mealType,
        foodItem: {
          ...foodItem,
          id: foodItem.id || `planned-${mealType}-${Date.now()}-${index}`,
          servingSize: foodItem.servingSize || quantity || 1,
          servingUnit: foodItem.servingUnit || 'serving',
          fiber: foodItem.fiber ?? 0,
          sugar: foodItem.sugar ?? 0,
          sodium: foodItem.sodium ?? 0,
        },
        quantity: quantity || 1,
        timestamp: new Date(),
      }));
      await Promise.all(entries.map((entry) => addMeal(entry)));
      emitMealFeedback({
        mealType,
        calories: meal.nutrition.calories,
        protein: meal.nutrition.protein,
      });
      toast.success(`${meal.name} logged to ${mealType}.`);
      setSelectedPlanSection(null);
    } catch {
      toast.error('Failed to log generated meal.');
    } finally {
      setLoggingGeneratedMeal(false);
    }
  };

  const saveGeneratedMealRecipe = async (meal: MealPlanItem, mealType: MealType) => {
    if (savingGeneratedRecipe) return;
    setSavingGeneratedRecipe(true);
    try {
      await addRecipe({
        name: `${meal.name} (${mealType})`,
        ingredients: meal.ingredients.map((ingredient) => ({
          foodItem: ingredient.foodItem,
          quantity: ingredient.quantity,
        })),
        servings: 1,
        totalNutrition: meal.nutrition,
        perServingNutrition: meal.nutrition,
      });
      toast.success(`${meal.name} saved as recipe.`);
      setSelectedPlanSection(null);
    } catch {
      toast.error('Failed to save recipe.');
    } finally {
      setSavingGeneratedRecipe(false);
    }
  };

  const logGeneratedShake = async (shake: GeneratedShake) => {
    if (loggingGeneratedMeal) return;
    setLoggingGeneratedMeal(true);
    try {
      const mealType = shake.timing.toLowerCase() as MealType;
      await addMeal({
        type: mealType,
        foodItem: {
          id: `shake-${shake.timing.toLowerCase()}-${Date.now()}`,
          name: shake.name,
          calories: Math.round(shake.calories),
          protein: Math.round(shake.protein * 10) / 10,
          carbs: Math.round(shake.carbs * 10) / 10,
          fat: Math.round(shake.fat * 10) / 10,
          fiber: 0,
          sugar: 0,
          sodium: 0,
          servingSize: 1,
          servingUnit: 'serving',
        },
        quantity: 1,
        timestamp: new Date(),
      });
      emitMealFeedback({ mealType, calories: shake.calories, protein: shake.protein });
      toast.success(`${shake.name} logged to ${mealType}.`);
      setSelectedShake(null);
    } catch {
      toast.error('Failed to log protein shake.');
    } finally {
      setLoggingGeneratedMeal(false);
    }
  };

  const saveGeneratedShakeRecipe = async (shake: GeneratedShake) => {
    if (savingGeneratedRecipe) return;
    setSavingGeneratedRecipe(true);
    try {
      await addRecipe({
        name: `${shake.name} (${shake.timing})`,
        ingredients: shake.ingredients.map((ingredient) => ({
          foodItem: {
            id: `shake-ingredient-${ingredient.name.toLowerCase().replace(/\s+/g, '-')}`,
            name: ingredient.name,
            calories: 0,
            protein: 0,
            carbs: 0,
            fat: 0,
            fiber: 0,
            sugar: 0,
            sodium: 0,
            servingSize: ingredient.quantity || 1,
            servingUnit: ingredient.unit || 'serving',
          },
          quantity: ingredient.quantity || 1,
        })),
        servings: 1,
        totalNutrition: {
          calories: shake.calories,
          protein: shake.protein,
          carbs: shake.carbs,
          fat: shake.fat,
          fiber: shake.fiber ?? 0,
        },
        perServingNutrition: {
          calories: shake.calories,
          protein: shake.protein,
          carbs: shake.carbs,
          fat: shake.fat,
          fiber: shake.fiber ?? 0,
        },
      });
      toast.success(`${shake.name} saved as recipe.`);
      setSelectedShake(null);
    } catch {
      toast.error('Failed to save shake recipe.');
    } finally {
      setSavingGeneratedRecipe(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="pb-24 px-4 pt-10 bg-[#F5F5F5] min-h-screen"
      onFocusCapture={(e: React.FocusEvent) => {
        const target = e.target;
        if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
          setTimeout(() => target.scrollIntoView({ behavior: 'smooth', block: 'center' }), 300);
        }
      }}
    >
      <motion.div
        variants={STAGGER_CONTAINER}
        initial="hidden"
        animate="show"
        className="max-w-sm md:max-w-[640px] mx-auto space-y-4"
      >
        {/* Header */}
        <motion.div variants={FADE_UP}>
          <LogFoodHeader
            title={t('logFood.title')}
            subtitle="Track what you eat today"
            userFirstName={user?.firstName}
            userLastName={user?.lastName}
            onBack={() => navigate('/')}
            settingsHref="/settings"
          />
        </motion.div>

        {/* Remaining Macros */}
        {remaining && (
          <motion.div variants={FADE_UP}>
            <RemainingMacrosCard
              remaining={remaining}
              targets={remainingTargets}
            />
          </motion.div>
        )}

        <motion.div variants={FADE_UP}>
          <MealTypeSelectorCard
          mealType={mealType}
          options={LOG_MEAL_TYPE_OPTIONS}
          onMealTypeChange={setMealType}
        />
        </motion.div>

        {/* Mode tabs */}
        <motion.div variants={FADE_UP}>
          <LogFoodModeTabs
          mode={mode}
          onSearchClick={() => setMode('search')}
          onDescribeClick={handleAiModeClick}
          onScanClick={() => setMode('scan')}
          onRecipesClick={() => navigate('/profile?tab=recipes')}
          onQuickAddClick={() => setMode('quick-add')}
          className={SURFACE_CARD_CLASS}
        />
        </motion.div>

        {/* ── Search mode ── */}
        <AnimatePresence mode="wait">
          <input
            ref={aiCameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => handleAiPhotoCapture(e.target.files)}
          />
          <input
            ref={aiGalleryInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => handleAiPhotoCapture(e.target.files)}
          />

          {mode === 'search' && (
            <motion.div
              key="search"
              initial={{ opacity: 0, x: -12, scale: 0.99 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: -12, scale: 0.99 }}
              transition={spring.smooth}
              className={SURFACE_CARD_CLASS}
            >
              <SearchModePanel
                searchQuery={searchQuery}
                isSearching={isSearching}
                hasSearched={hasSearched}
                foods={foods}
                shouldShowSearchStatus={shouldShowSearchStatus}
                searchPlaceholder={t('logFood.searchPlaceholder')}
                typeToSearchText={t('logFood.typeToSearch')}
                searchingText={t('logFood.searching')}
                resultsText={t('logFood.results', { count: foods.length })}
                noResultsText={t('logFood.noResults')}
                onSearchQueryChange={setSearchQuery}
                onFoodSelect={(food) => {
                  setSelectedFood(food);
                  setQuantityMode('amount');
                  setQuantity(String(food.servingSize));
                }}
              />
            </motion.div>
          )}

          {/* ── Describe / AI chat mode ── */}
          {mode === 'describe' && (
            <DescribeModePanel
              chatMessages={chatMessages}
              chatInput={chatInput}
              aiThinking={aiThinking}
              logItems={logItems}
              loggingAll={loggingAll}
              editingIdx={editingIdx}
              recording={recording}
              canUseSpeechRecognition={Boolean(SR)}
              totals={totals}
              chatBottomRef={chatBottomRef}
              perUnitRef={perUnitRef}
              onChatInputChange={setChatInput}
              onSend={handleSend}
              onToggleRecording={toggleRecording}
              onStartOver={handleChatReset}
              onLogAll={handleLogAll}
              onSetEditingIdx={setEditingIdx}
              onUpdateLogItems={handleUpdateLogItems}
              onRemoveLogItem={handleRemoveLogItem}
              onTakePhoto={handleAiModeClick}
              onChooseExisting={handleAiGalleryClick}
            />
          )}

          {/* ── Scan mode (placeholder to keep AnimatePresence happy) ── */}
          {mode === 'scan' && (
            <motion.div key="scan" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={spring.smooth} />
          )}

          {/* ── Quick Add mode ── */}
          {mode === 'quick-add' && (
            <motion.div
              key="quick-add"
              initial={{ opacity: 0, x: -12, scale: 0.99 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: -12, scale: 0.99 }}
              transition={spring.smooth}
              className={SURFACE_CARD_CLASS}
            >
              <h3 className="text-xl font-bold text-[#1A1A1A] mb-1">Quick Add Food</h3>
              <p className="text-[#6B7280] text-sm mb-4">Enter the item and its macros per serving.</p>

              <div className="space-y-4">
                <Input
                  value={quickAddForm.name}
                  onChange={(e) => handleQuickAddChange('name', e.target.value)}
                  placeholder="Food name"
                  className="bg-white border-[#EDE6DF] text-[#1A1A1A] h-11 rounded-[14px]"
                />

                <div className="grid grid-cols-2 gap-3">
                  <Input
                    type="number"
                    min={0.1}
                    step="0.1"
                    value={quickAddForm.quantity}
                    onChange={(e) => handleQuickAddChange('quantity', e.target.value)}
                    placeholder="Quantity"
                    className="bg-white border-[#EDE6DF] text-[#1A1A1A] h-11 rounded-[14px]"
                  />
                  <Input
                    value={quickAddForm.unit}
                    onChange={(e) => handleQuickAddChange('unit', e.target.value)}
                    placeholder="Unit"
                    className="bg-white border-[#EDE6DF] text-[#1A1A1A] h-11 rounded-[14px]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <Input
                    type="number"
                    min={0}
                    step="1"
                    value={quickAddForm.calories}
                    onChange={(e) => handleQuickAddChange('calories', e.target.value)}
                    placeholder="Calories"
                    className="bg-white border-[#EDE6DF] text-[#1A1A1A] h-11 rounded-[14px]"
                  />
                  <Input
                    type="number"
                    min={0}
                    step="0.1"
                    value={quickAddForm.protein}
                    onChange={(e) => handleQuickAddChange('protein', e.target.value)}
                    placeholder="Protein (g)"
                    className="bg-white border-[#EDE6DF] text-[#1A1A1A] h-11 rounded-[14px]"
                  />
                  <Input
                    type="number"
                    min={0}
                    step="0.1"
                    value={quickAddForm.carbs}
                    onChange={(e) => handleQuickAddChange('carbs', e.target.value)}
                    placeholder="Carbs (g)"
                    className="bg-white border-[#EDE6DF] text-[#1A1A1A] h-11 rounded-[14px]"
                  />
                  <Input
                    type="number"
                    min={0}
                    step="0.1"
                    value={quickAddForm.fat}
                    onChange={(e) => handleQuickAddChange('fat', e.target.value)}
                    placeholder="Fat (g)"
                    className="bg-white border-[#EDE6DF] text-[#1A1A1A] h-11 rounded-[14px]"
                  />
                </div>

                <Button
                  onClick={handleQuickAdd}
                  disabled={quickAddSubmitting}
                  className="w-full h-12 bg-[#2F5D50] hover:bg-[#1F3D35] text-white font-bold rounded-[20px]"
                >
                  {quickAddSubmitting ? 'ADDING...' : 'ADD TO LOG'}
                </Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <TodaysLogSection
          todaysMealsByType={todaysMealsByType}
          totalCalories={totalCalories}
          selectedLogMealIds={selectedLogMealIds}
          onSelectAll={handleSelectAll}
          onClearSelection={handleClearSelection}
          onCreateRecipe={handleCreateRecipeFromLoggedItems}
          removingMealId={removingMealId}
          updatingMealId={updatingMealId}
          onToggleLoggedMealSelection={toggleLoggedMealSelection}
          onOpenMealView={handleOpenMealView}
          onStartMealEdit={handleStartMealEdit}
          onRemoveMeal={handleRemoveMeal}
          logFeedbacks={logFeedbacks}
        />


      </motion.div>

      <Dialog open={mealPostOpen} onOpenChange={(open) => {
        setMealPostOpen(open);
        if (!open) {
          setMealPostDraft(null);
          setMealPostCaption('');
          setMealPostPhotos([]);
          setMealPostPhotoPreviews([]);
        }
      }}>
        <DialogContent className="max-w-md rounded-[28px] bg-white border border-[#EDE6DF] p-0 overflow-hidden">
          <DialogHeader>
            <DialogTitle className="px-6 pt-6 text-center text-4xl leading-none">Create Meal Post</DialogTitle>
          </DialogHeader>
          {mealPostDraft && (
            <div className="space-y-4 px-5 pb-6">
              <div className="rounded-[26px] bg-white border border-[#EDE6DF] p-4 space-y-2">
                <p className="text-[28px] leading-none font-bold text-[#111827]">{mealPostDraft.mealName}</p>
                <p className="text-sm text-[#6B7280]">{mealPostDraft.itemCount} logged item{mealPostDraft.itemCount > 1 ? 's' : ''}</p>
                <div className="flex flex-wrap gap-2 text-sm">
                  <span className="px-3 py-1 rounded-full bg-[#E6F3EE] text-[#2F5D50] font-semibold">P {mealPostDraft.macros.protein}g</span>
                  <span className="px-3 py-1 rounded-full bg-[#FDF1E9] text-[#B06A4E] font-semibold">C {mealPostDraft.macros.carbs}g</span>
                  <span className="px-3 py-1 rounded-full bg-[#EEF4E8] text-[#7A8F6A] font-semibold">F {mealPostDraft.macros.fat}g</span>
                  <span className="px-3 py-1 rounded-full bg-[#F3EDE1] text-[#8A6B3F] font-semibold">Fi {mealPostDraft.macros.fiber}g</span>
                  <span className="px-3 py-1 rounded-full bg-white text-[#3A3A3A] font-semibold border border-[#E5DDD5]">{mealPostDraft.macros.calories} cal</span>
                </div>
              </div>

              <textarea
                value={mealPostCaption}
                onChange={(e) => setMealPostCaption(e.target.value)}
                placeholder="Add a caption to your meal post..."
                rows={3}
                className="w-full bg-white border border-[#EDE6DF] rounded-[22px] px-5 py-4 text-base text-[#1A1A1A] placeholder:text-[#ADADAD] resize-none focus:outline-none focus:ring-2 focus:ring-[#2F5D50]/25"
              />

              <div className="rounded-[20px] bg-white border border-[#EDE6DF] px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#8E8E8E] mb-1.5">Ingredients & measurements</p>
                <ul className="space-y-1">
                  {mealPostDraft.mealItems.map((item, idx) => (
                    <li key={`${item.foodItem.id ?? item.foodItem.name}-${idx}`} className="text-sm text-[#1A1A1A] leading-snug">
                      <span className="font-medium">{item.foodItem.name}</span>
                      <span className="text-[#8E8E8E]"> · {formatMealShareQuantity(item.quantity, item.foodItem.servingUnit)}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <input
                ref={mealPostInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={handleMealPostPhotos}
              />
              <button
                type="button"
                onClick={() => mealPostInputRef.current?.click()}
                className="w-full rounded-[22px] border border-dashed border-[#D9ECE5] bg-[#EDF4F2] px-3 py-4 text-lg text-[#2F5D50] font-semibold flex items-center justify-center gap-2 hover:bg-[#E7F2EC] transition-colors"
              >
                <Camera className="w-4 h-4" />
                {mealPostPhotos.length > 0 ? `${mealPostPhotos.length} photo${mealPostPhotos.length > 1 ? 's' : ''} selected` : 'Add meal photos'}
              </button>

              {mealPostPhotoPreviews.length > 0 && (
                <div className="rounded-[20px] bg-white border border-[#EDE6DF] p-3">
                  <div className="grid grid-cols-3 gap-2">
                    {mealPostPhotoPreviews.map((src, idx) => (
                      <img
                        key={`${src}-${idx}`}
                        src={src}
                        alt={`Meal preview ${idx + 1}`}
                        className="w-full aspect-square object-cover rounded-xl border border-[#EDE6DF]"
                      />
                    ))}
                  </div>
                </div>
              )}

              <Button
                onClick={handleShareMealPost}
                disabled={mealPostSubmitting}
                className="w-full h-14 rounded-full bg-[#2F5D50] hover:bg-[#1F3D35] text-white text-lg font-semibold"
              >
                {mealPostSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Share to Community'}
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!selectedPlanSection} onOpenChange={(open) => { if (!open) setSelectedPlanSection(null); }}>
        <DialogContent className="bg-white border-[#EDE6DF] text-[#1A1A1A] max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold">{selectedPlanSection?.meal.name}</DialogTitle>
          </DialogHeader>
          {selectedPlanSection && (
            <div className="space-y-4">
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#6B7280] uppercase tracking-wide">Ingredients</p>
                {selectedPlanSection.meal.ingredients.map((ing, idx) => (
                  <div key={`${ing.foodItem.id}-${idx}`} className="flex items-center justify-between text-sm bg-[#F5F5F5] rounded-[12px] px-3 py-2">
                    <span className="text-[#1A1A1A]">{ing.foodItem.name}</span>
                    <span className="text-[#6B7280]">{ing.quantity}{ing.foodItem.servingUnit}</span>
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2 text-sm">
                <div className="bg-[#F5F5F5] rounded-[12px] p-2.5 text-center">
                  <p className="text-xs text-[#6B7280]">Calories</p>
                  <p className="font-bold text-[#1A1A1A]">{Math.round(selectedPlanSection.meal.nutrition.calories)}</p>
                </div>
                <div className="bg-[#F5F5F5] rounded-[12px] p-2.5 text-center">
                  <p className="text-xs text-[#6B7280]">Protein</p>
                  <p className="font-bold text-[#2F5D50]">{Math.round(selectedPlanSection.meal.nutrition.protein)}g</p>
                </div>
                <div className="bg-[#F5F5F5] rounded-[12px] p-2.5 text-center">
                  <p className="text-xs text-[#6B7280]">Carbs</p>
                  <p className="font-bold text-[#B06A4E]">{Math.round(selectedPlanSection.meal.nutrition.carbs)}g</p>
                </div>
                <div className="bg-[#F5F5F5] rounded-[12px] p-2.5 text-center">
                  <p className="text-xs text-[#6B7280]">Fat</p>
                  <p className="font-bold text-[#8A9A5B]">{Math.round(selectedPlanSection.meal.nutrition.fat)}g</p>
                </div>
                <div className="bg-[#F5F5F5] rounded-[12px] p-2.5 text-center">
                  <p className="text-xs text-[#8A6B3F]">Fiber</p>
                  <p className="font-bold text-[#8A6B3F]">{Math.round(selectedPlanSection.meal.nutrition.fiber ?? 0)}g</p>
                </div>
              </div>
              <div className="flex gap-2">
                <Button
                  onClick={() => logGeneratedMeal(selectedPlanSection.meal, selectedPlanSection.mealType)}
                  disabled={loggingGeneratedMeal || savingGeneratedRecipe}
                  className="flex-1 bg-[#2F5D50] hover:bg-[#1F3D35] text-white rounded-[12px]"
                >
                  {loggingGeneratedMeal ? 'Logging…' : `Log to ${selectedPlanSection.label}`}
                </Button>
                <Button
                  onClick={() => saveGeneratedMealRecipe(selectedPlanSection.meal, selectedPlanSection.mealType)}
                  disabled={savingGeneratedRecipe || loggingGeneratedMeal}
                  className="flex-1 bg-[#B06A4E] hover:bg-[#91563F] text-white rounded-[12px]"
                >
                  {savingGeneratedRecipe ? 'Saving…' : 'Save Recipe'}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!selectedShake} onOpenChange={(open) => { if (!open) setSelectedShake(null); }}>
        <DialogContent className="bg-white border-[#EDE6DF] text-[#1A1A1A] max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold">{selectedShake?.name}</DialogTitle>
          </DialogHeader>
          {selectedShake && (
            <div className="space-y-4">
              <p className="text-sm text-[#6B7280]">{selectedShake.description}</p>
              <div className="flex gap-3 text-xs">
                <span className="font-bold text-[#1A1A1A]">{Math.round(selectedShake.calories)} cal</span>
                <span className="text-[#2F5D50] font-medium">P: {Math.round(selectedShake.protein)}g</span>
                <span className="text-[#B06A4E] font-medium">C: {Math.round(selectedShake.carbs)}g</span>
                <span className="text-[#8A9A5B] font-medium">F: {Math.round(selectedShake.fat)}g</span>
              </div>
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#6B7280] uppercase tracking-wide">Ingredients</p>
                <div className="flex flex-wrap gap-1.5">
                  {selectedShake.ingredients.map((ing, idx) => (
                    <span key={`${ing.name}-${idx}`} className="text-xs bg-[#F5F5F5] text-[#3A3A3A] rounded-full px-2.5 py-1">
                      {ing.quantity}{ing.unit} {ing.name}
                    </span>
                  ))}
                </div>
              </div>
              <p className="text-xs text-[#6B7280] italic">{selectedShake.instructions}</p>
              <div className="flex gap-2">
                <Button
                  onClick={() => logGeneratedShake(selectedShake)}
                  disabled={loggingGeneratedMeal || savingGeneratedRecipe}
                  className="flex-1 bg-[#2F5D50] hover:bg-[#1F3D35] text-white rounded-[12px]"
                >
                  {loggingGeneratedMeal ? 'Logging…' : `Log to ${selectedShake.timing}`}
                </Button>
                <Button
                  onClick={() => saveGeneratedShakeRecipe(selectedShake)}
                  disabled={savingGeneratedRecipe || loggingGeneratedMeal}
                  className="flex-1 bg-[#B06A4E] hover:bg-[#91563F] text-white rounded-[12px]"
                >
                  {savingGeneratedRecipe ? 'Saving…' : 'Save Recipe'}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={loggedMealMacroDialogOpen} onOpenChange={(open) => { if (!open) handleCloseMealMacroDialog(); }}>
        <DialogContent className="bg-white border-[#EDE6DF] text-[#1A1A1A] max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-[11px] font-black tracking-widest uppercase text-[#6B7280]">
              {loggedMealMacroDialogMode === 'edit' ? 'Edit Logged Item' : 'Logged Item'}
            </DialogTitle>
          </DialogHeader>

          {loggedMealMacroForm && (
            <div className="space-y-4">

              {/* Food identity */}
              <div>
                <h2 className="text-[22px] font-black text-[#1A1A1A] leading-tight tracking-tight">
                  {loggedMealMacroForm.name}
                </h2>
                {loggedMealMacroForm.brand && (
                  <p className="text-[13px] text-[#6B7280] font-medium mt-0.5">{loggedMealMacroForm.brand}</p>
                )}
              </div>

              {/* Meal type selector */}
              <div>
                <p className="text-[10px] font-black text-[#6B7280] uppercase tracking-widest mb-2">Log to</p>
                <div className="grid grid-cols-4 gap-1.5">
                  {LOG_MEAL_TYPE_OPTIONS.map((option) => {
                    const isActive = loggedMealMacroForm.mealType === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        disabled={loggedMealMacroDialogMode === 'view'}
                        onClick={() => setLoggedMealMacroForm((prev) => prev ? { ...prev, mealType: option.value } : prev)}
                        className={`flex flex-col items-center gap-1 py-2 px-1 rounded-[12px] border transition-all disabled:pointer-events-none ${
                          isActive
                            ? 'bg-[#2F5D50] border-[#2F5D50] text-white shadow-[0_3px_10px_rgba(47,93,80,0.28)]'
                            : 'bg-white border-[#EDE6DF] text-[#6B7280]'
                        }`}
                      >
                        <span className="text-[16px] leading-none">{option.emoji}</span>
                        <span className={`text-[9px] font-bold leading-none ${isActive ? 'text-white' : 'text-[#6B7280]'}`}>{option.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Macro summary tiles */}
              {mealEditMacroPreview && (
                <div>
                  <p className="text-[10px] font-black text-[#6B7280] uppercase tracking-widest mb-2">Macro Summary</p>
                  <MacroTileGrid values={mealEditMacroPreview} />
                </div>
              )}

              {/* Quantity input */}
              <div>
                <p className="text-[10px] font-black text-[#6B7280] uppercase tracking-widest mb-2">Quantity</p>
                <Input
                  type="number"
                  min={0}
                  step="any"
                  value={loggedMealMacroForm.quantity}
                  disabled={loggedMealMacroDialogMode === 'view'}
                  onChange={(e) => {
                    const nextQuantityRaw = e.target.value;
                    const nextQuantity = parseFloat(nextQuantityRaw);
                    setLoggedMealMacroForm((prev) => {
                      if (!prev) return prev;
                      if (!loggedMealMacroBase || !Number.isFinite(nextQuantity) || nextQuantity < 0) {
                        return { ...prev, quantity: nextQuantityRaw };
                      }
                      return {
                        ...prev,
                        quantity: nextQuantityRaw,
                        calories: String(Math.round(loggedMealMacroBase.caloriesPerUnit * nextQuantity)),
                        protein: String(Math.round(loggedMealMacroBase.proteinPerUnit * nextQuantity * 10) / 10),
                        carbs: String(Math.round(loggedMealMacroBase.carbsPerUnit * nextQuantity * 10) / 10),
                        fat: String(Math.round(loggedMealMacroBase.fatPerUnit * nextQuantity * 10) / 10),
                      };
                    });
                  }}
                  className="bg-[#F5F5F5] border border-transparent text-[#1A1A1A] h-14 rounded-[14px] text-[24px] font-black tracking-tight text-center focus:border-[#EDE6DF] disabled:opacity-60"
                />
                {loggedMealMacroDialogMode === 'edit' && (
                  <p className="mt-1.5 text-center text-[11px] font-medium text-[#6B7280]">
                    Adjust quantity — macros scale in real time
                  </p>
                )}
              </div>

              {/* Individual macro fields */}
              <div className="grid grid-cols-2 gap-3">
                {[
                  { key: 'calories', label: 'Calories', step: '1' },
                  { key: 'protein', label: 'Protein (g)', step: '0.1' },
                  { key: 'carbs', label: 'Carbs (g)', step: '0.1' },
                  { key: 'fat', label: 'Fat (g)', step: '0.1' },
                ].map(({ key, label, step }) => (
                  <div key={key}>
                    <p className="text-[10px] font-black text-[#6B7280] uppercase tracking-widest mb-1.5">{label}</p>
                    <Input
                      type="number"
                      min={0}
                      step={step}
                      value={loggedMealMacroForm[key as keyof LoggedMealMacroForm] as string}
                      disabled={loggedMealMacroDialogMode === 'view'}
                      onChange={(e) =>
                        setLoggedMealMacroForm((prev) =>
                          prev ? { ...prev, [key]: e.target.value } as LoggedMealMacroForm : prev
                        )
                      }
                      className="bg-[#F5F5F5] border border-transparent text-[#1A1A1A] h-12 rounded-[14px] focus:border-[#EDE6DF] disabled:opacity-60"
                    />
                  </div>
                ))}
              </div>

              {/* Action buttons */}
              <div className="flex gap-2">
                <Button
                  type="button"
                  onClick={handleCloseMealMacroDialog}
                  className="flex-1 h-12 bg-white border border-[#EDE6DF] text-[#3A3A3A] active:bg-[#F5F5F5] rounded-full text-[15px] font-bold"
                >
                  Close
                </Button>
                {loggedMealMacroDialogMode === 'view' ? (
                  <Button
                    type="button"
                    onClick={() => setLoggedMealMacroDialogMode('edit')}
                    className="flex-1 h-12 bg-[#2F5D50] text-white rounded-full shadow-[0_4px_14px_rgba(47,93,80,0.28)] text-[15px] font-black"
                  >
                    Edit
                  </Button>
                ) : (
                  <Button
                    type="button"
                    onClick={handleSaveMealEdit}
                    disabled={updatingMealId === editingMealId}
                    className="flex-1 h-12 bg-[#2F5D50] text-white rounded-full shadow-[0_4px_14px_rgba(47,93,80,0.28)] text-[15px] font-black disabled:opacity-50"
                  >
                    {updatingMealId === editingMealId ? (
                      <span className="flex items-center justify-center gap-2"><Loader2 className="w-4 h-4 animate-spin" />Saving…</span>
                    ) : (
                      'Save'
                    )}
                  </Button>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Food detail modal */}
      <Dialog
        open={!!selectedFood}
        onOpenChange={() => {
          setSelectedFood(null);
          setQuantityMode('amount');
        }}
      >
        <DialogContent className="bg-white border-[#EDE6DF] text-[#1A1A1A] max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold">{selectedFood?.name}</DialogTitle>
            {selectedFood?.brand && <p className="text-[#6B7280] text-sm">{selectedFood.brand}</p>}
          </DialogHeader>

          {selectedFood && (
            <div className="space-y-6">
              <div>
                {/* Unit selector chips */}
                <div className="flex flex-wrap gap-2 mb-4">
                  {/* Native unit chip (e.g. g, oz, slice, cup, bottle) */}
                  {selectedFood.servingUnit.toLowerCase() !== 'serving' && (
                    <button
                      type="button"
                      onClick={() => {
                        setQuantityMode('amount');
                        setQuantity(String(selectedFood.servingSize));
                      }}
                      className={`px-4 py-1.5 rounded-full text-sm font-semibold transition-colors border ${
                        quantityMode === 'amount'
                          ? 'bg-[#2F5D50] text-white border-[#2F5D50]'
                          : 'bg-white text-[#6B7280] border-[#E0E0E0]'
                      }`}
                    >
                      {selectedFood.servingUnit}
                    </button>
                  )}
                  {/* Serving chip */}
                  <button
                    type="button"
                    onClick={() => {
                      setQuantityMode('servings');
                      setQuantity('1');
                    }}
                    className={`px-4 py-1.5 rounded-full text-sm font-semibold transition-colors border ${
                      quantityMode === 'servings'
                        ? 'bg-[#2F5D50] text-white border-[#2F5D50]'
                        : 'bg-white text-[#6B7280] border-[#E0E0E0]'
                    }`}
                  >
                    Serving
                  </button>
                </div>

                <label className="text-sm text-[#6B7280] uppercase tracking-wide mb-2 block">
                  {quantityMode === 'servings'
                    ? 'Number of servings'
                    : t('logFood.quantity', { unit: selectedFood.servingUnit })}
                </label>
                <Input
                  type="number"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  placeholder={quantityMode === 'servings' ? '1' : selectedFood.servingSize.toString()}
                  className="bg-white border-[#EDE6DF] text-[#1A1A1A] text-lg h-12 rounded-[16px]"
                />
                {quantityMode === 'servings' && (
                  <p className="text-xs text-[#6B7280] mt-2">
                    1 serving = {selectedFood.servingSize}{selectedFood.servingUnit}
                  </p>
                )}
              </div>

              <div className="bg-white rounded-[20px] p-5 border border-[#EDE6DF]">
                <h3 className="text-sm text-[#6B7280] uppercase tracking-wide mb-4">{t('logFood.nutritionFacts')}</h3>
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[#3A3A3A]">{t('common.calories')}</span>
                    <span className="text-2xl font-bold text-[#1A1A1A]">{Math.round((selectedFood.calories || 0) * multiplier)}</span>
                  </div>
                  <div className="h-px bg-gray-200" />
                  <div className="grid grid-cols-4 gap-4 text-center">
                    {[
                      { label: t('common.protein'), value: selectedFood.protein, color: 'text-[#2F5D50]' },
                      { label: t('common.carbs'),   value: selectedFood.carbs,   color: 'text-[#B06A4E]' },
                      { label: t('common.fat'),     value: selectedFood.fat,     color: 'text-[#8A9A5B]' },
                      { label: t('common.fiber'),   value: selectedFood.fiber ?? 0, color: 'text-[#8A6B3F]' },
                    ].map(({ label, value, color }) => (
                      <div key={label}>
                        <div className={`text-xl font-bold ${color}`}>{Math.round((value || 0) * multiplier)}g</div>
                        <div className="text-xs text-[#6B7280] mt-1">{label}</div>
                      </div>
                    ))}
                  </div>
                  {(selectedFood.fiber ?? 0) > 0 && (
                    <>
                      <div className="h-px bg-gray-200" />
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-[#6B7280]">{t('common.fiber')}</span>
                        <span className="text-[#1A1A1A]">{Math.round((selectedFood.fiber || 0) * multiplier * 10) / 10}g</span>
                      </div>
                    </>
                  )}
                  {(selectedFood.sugar ?? 0) > 0 && (
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-[#6B7280]">{t('common.sugar')}</span>
                      <span className="text-[#1A1A1A]">{Math.round((selectedFood.sugar || 0) * multiplier * 10) / 10}g</span>
                    </div>
                  )}
                  {(selectedFood.sodium ?? 0) > 0 && (
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-[#6B7280]">{t('common.sodium')}</span>
                      <span className="text-[#1A1A1A]">{Math.round((selectedFood.sodium || 0) * multiplier)}mg</span>
                    </div>
                  )}
                </div>
              </div>

              <Button
                onClick={handleAddMeal}
                disabled={!quantity || submitting}
                className="w-full h-12 bg-[#2F5D50] hover:bg-[#1F3D35] text-white font-bold rounded-[20px] "
              >
                {submitting ? t('logFood.adding') : 'Add to Log'}
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={convertOpen} onOpenChange={(open) => { if (!open) closeConvertDialog(); }}>
        <DialogContent className="bg-white border-[#EDE6DF] text-[#1A1A1A] max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold">
              Create Recipe from Meal
            </DialogTitle>
            <p className="text-[#6B7280] text-sm">Select items from your created meal and save them as a reusable recipe.</p>
          </DialogHeader>

          <div className="space-y-4">
            <div>
              <label className="text-xs text-[#6B7280] uppercase tracking-wide mb-2 block">Recipe Name</label>
              <Input
                value={recipeName}
                onChange={(e) => setRecipeName(e.target.value)}
                placeholder="My recipe"
                className="bg-white border-[#EDE6DF] text-[#1A1A1A] h-11 rounded-[14px]"
              />
            </div>

            <div>
              <label className="text-xs text-[#6B7280] uppercase tracking-wide mb-2 block">Servings</label>
              <Input
                type="number"
                min={1}
                step="1"
                value={recipeServings}
                onChange={(e) => setRecipeServings(e.target.value)}
                className="bg-white border-[#EDE6DF] text-[#1A1A1A] h-11 rounded-[14px]"
              />
            </div>

            <div>
              <label className="text-xs text-[#6B7280] uppercase tracking-wide mb-2 block">Photo (optional)</label>
              <button
                type="button"
                onClick={() => recipePhotoInputRef.current?.click()}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-[14px] border-2 border-dashed border-[#E5E5E5] text-[13px] text-[#8E8E8E] font-medium hover:border-[#2F5D50]/40 hover:text-[#2F5D50] transition-colors"
              >
                <Camera className="w-4 h-4" />
                {recipePhotoFiles.length === 0 ? 'Add photo' : `${recipePhotoFiles.length} photo${recipePhotoFiles.length > 1 ? 's' : ''} selected`}
              </button>
              <input
                ref={recipePhotoInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => setRecipePhotoFiles(Array.from(e.target.files ?? []))}
              />
              {recipePhotoFiles.length > 0 && (
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {recipePhotoFiles.map((file, idx) => (
                    <div key={idx} className="relative rounded-[10px] overflow-hidden bg-[#F5F5F5]" style={{ aspectRatio: '1/1' }}>
                      <img src={URL.createObjectURL(file)} alt="" className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => setRecipePhotoFiles(prev => prev.filter((_, i) => i !== idx))}
                        className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/60 flex items-center justify-center"
                      >
                        <X className="w-3 h-3 text-white" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <p className="text-xs text-[#6B7280] uppercase tracking-wide">Select Items</p>
              <div className="max-h-52 overflow-y-auto space-y-2 pr-1">
                {createdMealItems.map((meal) => (
                  <label
                    key={meal.id}
                    className="flex items-center gap-3 bg-[#F5F5F5] border border-[#EDE6DF] rounded-[14px] p-3 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={selectedMealIds.includes(meal.id)}
                      onChange={(e) => toggleMealSelection(meal.id, e.target.checked)}
                      className="w-4 h-4 rounded border-[#DCCFC3] text-[#2F5D50] focus:ring-[#2F5D50]/30"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[#1A1A1A] truncate">{meal.foodItem.name}</p>
                      {meal.foodItem.brand && (
                        <p className="text-xs text-[#6B7280] mt-0.5 truncate">{meal.foodItem.brand}</p>
                      )}
                      <p className="text-xs text-[#6B7280]">
                        {meal.quantity}
                        {meal.foodItem.servingUnit}
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-[#3A3A3A]">
                      {Math.round(meal.foodItem.calories * (meal.quantity / meal.foodItem.servingSize))} cal
                    </span>
                  </label>
                ))}
              </div>
            </div>

            <div className="bg-[#F5F5F5] border border-[#EDE6DF] rounded-[14px] p-3">
              <p className="text-xs text-[#6B7280] uppercase tracking-wide mb-2">Selected Totals</p>
              <div className="grid grid-cols-5 gap-2 text-center">
                <div>
                  <p className="text-sm font-bold text-[#1A1A1A]">{Math.round(selectedMealNutrition.calories)}</p>
                  <p className="text-[10px] text-[#6B7280]">Cal</p>
                </div>
                <div>
                  <p className="text-sm font-bold text-[#2F5D50]">{Math.round(selectedMealNutrition.protein)}g</p>
                  <p className="text-[10px] text-[#6B7280]">Protein</p>
                </div>
                <div>
                  <p className="text-sm font-bold text-[#B06A4E]">{Math.round(selectedMealNutrition.carbs)}g</p>
                  <p className="text-[10px] text-[#6B7280]">Carbs</p>
                </div>
                <div>
                  <p className="text-sm font-bold text-[#8A9A5B]">{Math.round(selectedMealNutrition.fat)}g</p>
                  <p className="text-[10px] text-[#6B7280]">Fat</p>
                </div>
                <div>
                  <p className="text-sm font-bold text-[#8A6B3F]">{Math.round(selectedMealNutrition.fiber)}g</p>
                  <p className="text-[10px] text-[#6B7280]">Fiber</p>
                </div>
              </div>
            </div>

            <div className="flex gap-2">
              <Button
                type="button"
                onClick={closeConvertDialog}
                className="flex-1 h-11 bg-[#F5F5F5] border border-[#EDE6DF] text-[#3A3A3A] active:bg-[#EDE6DF] rounded-[14px]"
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={handleCreateRecipeFromLog}
                disabled={creatingRecipe}
                className="flex-1 h-11 bg-[#2F5D50] hover:bg-[#1F3D35] text-white rounded-[14px]"
              >
                {creatingRecipe ? (
                  <span className="flex items-center justify-center gap-2"><Loader2 className="w-4 h-4 animate-spin" />Saving…</span>
                ) : (
                  'Save Recipe'
                )}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Full-screen barcode scanner overlay ── */}
      <AnimatePresence>
        {mode === 'scan' && (
          <motion.div
            key="scan-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[110] bg-black flex flex-col"
          >
            {/* Full-screen video */}
            <video
              ref={videoRef}
              className="absolute inset-0 w-full h-full object-cover"
              autoPlay
              muted
              playsInline
            />

            {/* Dark vignette overlay */}
            <div className="absolute inset-0 bg-black/30 pointer-events-none" />

            {/* Close button */}
            <button
              onClick={() => setMode('search')}
              className="absolute top-14 left-4 z-10 w-11 h-11 rounded-full bg-black/50 flex items-center justify-center"
            >
              <X className="w-5 h-5 text-white" />
            </button>

            {/* Title */}
            <div className="absolute top-14 left-0 right-0 flex justify-center z-10 pointer-events-none">
              <span className="text-white font-semibold text-base">Scan Barcode</span>
            </div>

            {/* Scan frame — centered in the upper 60% of the screen */}
            <div className="absolute inset-0 flex items-center justify-center" style={{ marginBottom: '30%' }}>
              <div className="relative w-[78%]" style={{ aspectRatio: '3/2' }}>
                {/* Corner accents */}
                {[
                  'top-0 left-0 border-t-[3px] border-l-[3px] rounded-tl-xl',
                  'top-0 right-0 border-t-[3px] border-r-[3px] rounded-tr-xl',
                  'bottom-0 left-0 border-b-[3px] border-l-[3px] rounded-bl-xl',
                  'bottom-0 right-0 border-b-[3px] border-r-[3px] rounded-br-xl',
                ].map((cls) => (
                  <div key={cls} className={`absolute w-8 h-8 border-white ${cls}`} />
                ))}

                {/* Animated scan line */}
                {scanActive && (
                  <motion.div
                    className="absolute left-2 right-2 h-[2px] bg-[#4CAF87] shadow-[0_0_10px_3px_rgba(76,175,135,0.8)]"
                    animate={{ top: ['0%', '100%', '0%'] }}
                    transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
                  />
                )}
              </div>
            </div>

            {/* Lookup spinner */}
            {scanLookingUp && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60 gap-3 z-20">
                <Loader2 className="w-10 h-10 text-white animate-spin" />
                <p className="text-white font-semibold text-base">Looking up product…</p>
              </div>
            )}

            {/* Bottom sheet */}
            <div
              className="absolute bottom-0 left-0 right-0 z-10 bg-[#111] rounded-t-3xl px-5 pt-5"
              style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 34px) + 24px)' }}
            >
              {/* Error state */}
              {scanError && (
                <div className="flex items-start gap-3 bg-red-900/40 border border-red-800 rounded-2xl p-4 mb-4">
                  <X className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-red-300">{scanError}</p>
                    <button
                      onClick={() => { setScanError(null); startScanner(); }}
                      className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-red-400"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Try again
                    </button>
                  </div>
                </div>
              )}

              {/* Scanned result */}
              {scannedFood && !scanLookingUp && (
                <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
                  <div className="flex items-start gap-3 mb-4">
                    <div className="w-10 h-10 rounded-full bg-[#2F5D50]/30 flex items-center justify-center flex-shrink-0">
                      <ShoppingBag className="w-5 h-5 text-[#4CAF87]" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-white leading-tight">{scannedFood.name}</p>
                      {scannedFood.brand && <p className="text-xs text-[#ADADAD] mt-0.5">{scannedFood.brand}</p>}
                      <p className="text-xs text-[#6B7280] mt-0.5">
                        Per {scannedFood.servingSize}{scannedFood.servingUnit}
                      </p>
                    </div>
                    <span className="text-lg font-bold text-white flex-shrink-0">{scannedFood.calories} cal</span>
                  </div>
                  <div className="grid grid-cols-3 gap-3 text-center mb-4">
                    <div><p className="text-sm font-bold text-[#4CAF87]">{scannedFood.protein}g</p><p className="text-xs text-[#6B7280]">Protein</p></div>
                    <div><p className="text-sm font-bold text-[#E8A87C]">{scannedFood.carbs}g</p><p className="text-xs text-[#6B7280]">Carbs</p></div>
                    <div><p className="text-sm font-bold text-[#A8C57A]">{scannedFood.fat}g</p><p className="text-xs text-[#6B7280]">Fat</p></div>
                  </div>
                  <div className="flex gap-3">
                    <button
                      onClick={() => { setScanError(null); setScannedFood(null); startScanner(); }}
                      className="flex items-center justify-center gap-1.5 px-4 py-3 rounded-2xl border border-white/20 text-white/70 text-sm font-semibold"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Scan Again
                    </button>
                    <button
                      onClick={() => {
                        setMode('search');
                        setSelectedFood(scannedFood);
                        setQuantityMode('amount');
                        setQuantity(String(scannedFood.servingSize));
                      }}
                      className="flex-1 flex items-center justify-center gap-2 py-3 rounded-2xl bg-[#2F5D50] text-white text-sm font-bold"
                    >
                      <CheckCheck className="w-4 h-4" />
                      Add to Log
                    </button>
                  </div>
                </motion.div>
              )}

              {/* Hint when idle */}
              {!scannedFood && !scanError && (
                <div className="py-2 text-center">
                  {!scanActive && !scanLookingUp ? (
                    <button
                      onClick={startScanner}
                      className="w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl bg-[#2F5D50] text-white font-semibold text-sm"
                    >
                      <ScanLine className="w-4 h-4" /> Start Camera
                    </button>
                  ) : (
                    <p className="text-[#ADADAD] text-sm">Point camera at a barcode</p>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
   </motion.div>
  );
}
