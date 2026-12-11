import { useState, useEffect, useCallback, useRef } from 'react';
import { Sparkles, Loader2, Mic, MicOff, X, CheckCheck, Send, Check, ScanLine, RotateCcw, ShoppingBag, ChefHat, BookOpen, Beaker, ChevronRight, Camera, UtensilsCrossed, Copy } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import type { FoodItem, Meal } from '../types';
import { localDateString, sazonService, type DaySlot, type Macros, type SazonToday } from '../services/sazonService';
import { rememberDayBefore } from '../components/sazon';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { Input } from '../components/ui/input';
import { Button } from '../components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { toast } from 'sonner';
import { searchFoods, getFoodByBarcode } from '../services/foodService';
import { aiService, ParsedMealItem, ChatMessage } from '../services/aiService';
import { DescribeModePanel } from '../components/log-food/DescribeModePanel';
import { LogFoodHeader } from '../components/log-food/LogFoodHeader';
import { LogFoodModeTabs } from '../components/log-food/LogFoodModeTabs';
import { MacroTileGrid } from '../components/log-food/MacroTileGrid';
import { RemainingMacrosCard } from '../components/log-food/RemainingMacrosCard';
import { MealTypeSelectorCard } from '../components/log-food/MealTypeSelectorCard';
import { SearchModePanel } from '../components/log-food/SearchModePanel';
import { TodaysLogSection } from '../components/log-food/TodaysLogSection';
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
  'bg-white rounded-[22px] border border-[var(--sazon-border)] shadow-[0_12px_26px_rgba(26,26,26,0.06)] p-4';
const STAGGER_CONTAINER = staggerContainer(0.06, 0.03);
const FADE_UP = fadeUp();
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

interface LogFeedbackBubble {
  id: number;
  text: string;
}

export function LogFood() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { addMeal: addMealRaw, targets, meals, updateMeal, removeMeal } = useApp();

  // Off-menu logging: opened from a slot on Today, everything logged here
  // fills that slot and the rest of the day rebalances around it.
  const sazonSlotId = searchParams.get('slotId');
  const sazonDate = searchParams.get('date') || localDateString();
  const sazonLabel = searchParams.get('label');
  const dayBeforeRef = useRef<SazonToday | null>(null);
  const { user } = useAuth();
  // Remaining comes from the Sazon day ledger (chosen recipes + logged food),
  // not logged meals alone — otherwise this card disagrees with Today.
  const [ledgerRemaining, setLedgerRemaining] = useState<Macros | null>(null);
  // Slots keyed by the date they were read for, so "not loaded yet" (or a
  // failed read) is distinguishable from a day that truly has no slots,
  // and a date change can never resolve against the previous day's slots.
  const [loadedDay, setLoadedDay] = useState<{ date: string; slots: DaySlot[] } | null>(null);
  const slotsLoaded = loadedDay?.date === sazonDate;
  const daySlots = slotsLoaded ? loadedDay.slots : [];
  useEffect(() => {
    let live = true;
    sazonService.getToday(sazonDate)
      .then((d) => { if (!dayBeforeRef.current || dayBeforeRef.current.date !== d.date) dayBeforeRef.current = d; if (live) { setLedgerRemaining(d.remaining); setLoadedDay({ date: sazonDate, slots: d.slots }); } })
      .catch(() => { if (live) setLedgerRemaining(null); });
    return () => { live = false; };
  }, [sazonDate, meals]);
  const { t } = useTranslation();

  /**
   * The slot a meal of this type belongs in. The URL slot (a chip, or the
   * slot Today sent us from) wins only while it is still a slot of that
   * type — so Breakfast 2 stays Breakfast 2 — otherwise the day's first
   * slot of the type, and no slot at all when the day has none. Before the
   * slots load the URL slot is taken as given; with no URL slot either,
   * the server maps the slotless meal by meal type when it reads the day.
   * One resolver for saving and for the meal-type selector, so the chips,
   * the selector and what is actually saved can never disagree.
   */
  const effectiveSlotId = useCallback((type: MealType): string | null => {
    if (!slotsLoaded) return sazonSlotId;
    const urlSlot = daySlots.find((s) => s.id === sazonSlotId);
    if (urlSlot?.type === type) return urlSlot.id;
    return daySlots.find((s) => s.type === type)?.id ?? null;
  }, [slotsLoaded, daySlots, sazonSlotId]);
  // Where the last save really landed (undefined = nothing saved yet), so
  // the adjustment reveal excludes that meal, not a stale URL slot.
  const lastLoggedSlotRef = useRef<string | null | undefined>(undefined);
  const addMeal = useCallback(async (meal: Omit<Meal, 'id'>) => {
    // Always carry the client's local date, slot or not: without it the
    // server falls back to the timestamp's UTC date, so an evening snack
    // logged off-slot would deduct from tomorrow instead of today. The
    // slot comes from the meal's own type, never the raw URL: logging
    // Breakfast from the Log tab with no chip tapped used to save slotless,
    // deduct from the day, and show nowhere on Today's plan.
    const slotId = effectiveSlotId(meal.type);
    lastLoggedSlotRef.current = slotId;
    await addMealRaw({ ...meal, sazonDate, sazonSlotId: slotId ?? undefined });
  }, [addMealRaw, effectiveSlotId, sazonDate]);
  const finishSlotLog = useCallback(() => {
    rememberDayBefore(dayBeforeRef.current,
      lastLoggedSlotRef.current !== undefined ? lastLoggedSlotRef.current : sazonSlotId);
    if (sazonSlotId) navigate(`/today?date=${sazonDate}&adjusted=1`);
  }, [sazonSlotId, sazonDate, navigate]);

  const [mode, setMode] = useState<Mode>('search');
  const [mealType, setMealType] = useState<MealType>(() => {
    const q = searchParams.get('mealType');
    return q === 'lunch' || q === 'dinner' || q === 'snack' ? q : 'breakfast';
  });
  // Picking a meal type moves the slot chip and the "logging for…" banner
  // with it (and clears both when the day has no slot of that type), so
  // what is lit up is always where the food will go.
  const handleMealTypeChange = useCallback((type: MealType) => {
    setMealType(type);
    if (!slotsLoaded) return;
    const slot = daySlots.find((s) => s.id === effectiveSlotId(type));
    const p = new URLSearchParams(searchParams);
    p.set('mealType', type); p.set('date', sazonDate);
    if (slot) { p.set('slotId', slot.id); p.set('label', slot.label); }
    else { p.delete('slotId'); p.delete('label'); }
    setSearchParams(p);
  }, [slotsLoaded, daySlots, effectiveSlotId, searchParams, sazonDate, setSearchParams]);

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
  const [selectedLogMealIds, setSelectedLogMealIds] = useState<string[]>([]);
  const [logFeedbacks, setLogFeedbacks] = useState<LogFeedbackBubble[]>([]);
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
    if (!selectedFood || !quantity || submitting) return;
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
      finishSlotLog();
    } catch {
      toast.error(t('logFood.errorLog'));
    } finally {
      setSubmitting(false);
    }
  }, [selectedFood, quantity, quantityMode, submitting, addMeal, mealType, emitMealFeedback, finishSlotLog]);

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
    if (quickAddSubmitting) return;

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
      finishSlotLog();
    } catch {
      toast.error(t('logFood.errorLog'));
    } finally {
      setQuickAddSubmitting(false);
    }
  }, [quickAddSubmitting, quickAddForm, addMeal, t, mealType, emitMealFeedback, finishSlotLog]);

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
      finishSlotLog();
    } catch {
      toast.error('Failed to log items');
    } finally {
      setLoggingAll(false);
    }
  }, [logItems, loggingAll, addMeal, mealType, emitMealFeedback, finishSlotLog]);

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
  const todaysMeals = meals.filter((m) =>
    m.sazonDate ? m.sazonDate === localDateString()
      : new Date(m.timestamp).toDateString() === new Date().toDateString()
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
  const remaining = targets
    ? {
        calories: Math.max(0, Math.round(ledgerRemaining?.calories ?? targets.calories - consumed.calories)),
        protein: Math.max(0, Math.round(ledgerRemaining?.protein ?? targets.protein - consumed.protein)),
        carbs: Math.max(0, Math.round(ledgerRemaining?.carbs ?? targets.carbs - consumed.carbs)),
        fat: Math.max(0, Math.round(ledgerRemaining?.fat ?? targets.fat - consumed.fat)),
        fiber: Math.max(0, Math.round((targets.fiber ?? 0) - consumed.fiber)),
      }
    : null;
  const remainingTargets = targets
    ? { calories: targets.calories, protein: targets.protein, carbs: targets.carbs,
        fat: targets.fat, fiber: targets.fiber ?? 0 }
    : undefined;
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
  const mealEditQuantity = loggedMealMacroForm ? parseFloat(loggedMealMacroForm.quantity) || 0 : 0;
  const mealEditMacroPreview = loggedMealMacroForm
    ? {
        calories: parseFloat(loggedMealMacroForm.calories) || 0,
        protein: parseFloat(loggedMealMacroForm.protein) || 0,
        carbs: parseFloat(loggedMealMacroForm.carbs) || 0,
        fat: parseFloat(loggedMealMacroForm.fat) || 0,
      }
    : null;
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

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="pb-24 px-4 pt-10 bg-[var(--sazon-surface)] min-h-screen"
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

        {sazonSlotId && (
          <motion.div variants={FADE_UP} className="rounded-[20px] bg-[var(--sazon-taupe-soft)] border border-[var(--sazon-border)] px-4 py-3">
            <p className="text-sm font-bold text-[var(--sazon-burgundy-deep)]">
              Logging for {sazonLabel ? sazonLabel.toLowerCase() : 'this meal'} — off menu is fine.
            </p>
            <p className="text-xs text-[var(--sazon-muted)] mt-0.5">
              Check the amounts before you save — they're exactly what will be deducted, and the rest of your day adjusts around it.
            </p>
          </motion.div>
        )}

        {daySlots.length > 0 && (
          <motion.div variants={FADE_UP} className="flex flex-wrap gap-2" aria-label="Log to meal">
            {daySlots.map((s) => (
              <button key={s.id} onClick={() => {
                const p = new URLSearchParams(searchParams);
                p.set('slotId', s.id); p.set('label', s.label); p.set('mealType', s.type); p.set('date', sazonDate);
                setSearchParams(p); setMealType(s.type);
              }}
                className={`rounded-full px-3.5 py-2 text-[13px] font-extrabold border ${sazonSlotId === s.id ? 'bg-[var(--sazon-espresso)] text-white border-[var(--sazon-espresso)]' : 'bg-white text-[var(--sazon-muted)] border-[var(--sazon-border)]'}`}>
                {s.label}
              </button>
            ))}
          </motion.div>
        )}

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
          onMealTypeChange={handleMealTypeChange}
        />
        </motion.div>

        {/* Mode tabs */}
        <motion.div variants={FADE_UP}>
          <LogFoodModeTabs
          mode={mode}
          onSearchClick={() => setMode('search')}
          onDescribeClick={handleAiModeClick}
          onScanClick={() => setMode('scan')}
          onRecipesClick={() => navigate('/menu')}
          onQuickAddClick={() => setMode('quick-add')}
          className={SURFACE_CARD_CLASS}
        />
        </motion.div>

        {/* ── Search mode ── */}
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
        <AnimatePresence mode="wait">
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
              <h3 className="text-xl font-bold text-[var(--sazon-espresso)] mb-1">Quick Add Food</h3>
              <p className="text-[var(--sazon-muted)] text-sm mb-4">Enter the item and its macros per serving.</p>

              <div className="space-y-4">
                <Input
                  value={quickAddForm.name}
                  onChange={(e) => handleQuickAddChange('name', e.target.value)}
                  placeholder="Food name"
                  className="bg-white border-[var(--sazon-border)] text-[var(--sazon-espresso)] h-11 rounded-[14px]"
                />

                <div className="grid grid-cols-2 gap-3">
                  <Input
                    type="number"
                    min={0.1}
                    step="0.1"
                    value={quickAddForm.quantity}
                    onChange={(e) => handleQuickAddChange('quantity', e.target.value)}
                    placeholder="Quantity"
                    className="bg-white border-[var(--sazon-border)] text-[var(--sazon-espresso)] h-11 rounded-[14px]"
                  />
                  <Input
                    value={quickAddForm.unit}
                    onChange={(e) => handleQuickAddChange('unit', e.target.value)}
                    placeholder="Unit"
                    className="bg-white border-[var(--sazon-border)] text-[var(--sazon-espresso)] h-11 rounded-[14px]"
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
                    className="bg-white border-[var(--sazon-border)] text-[var(--sazon-espresso)] h-11 rounded-[14px]"
                  />
                  <Input
                    type="number"
                    min={0}
                    step="0.1"
                    value={quickAddForm.protein}
                    onChange={(e) => handleQuickAddChange('protein', e.target.value)}
                    placeholder="Protein (g)"
                    className="bg-white border-[var(--sazon-border)] text-[var(--sazon-espresso)] h-11 rounded-[14px]"
                  />
                  <Input
                    type="number"
                    min={0}
                    step="0.1"
                    value={quickAddForm.carbs}
                    onChange={(e) => handleQuickAddChange('carbs', e.target.value)}
                    placeholder="Carbs (g)"
                    className="bg-white border-[var(--sazon-border)] text-[var(--sazon-espresso)] h-11 rounded-[14px]"
                  />
                  <Input
                    type="number"
                    min={0}
                    step="0.1"
                    value={quickAddForm.fat}
                    onChange={(e) => handleQuickAddChange('fat', e.target.value)}
                    placeholder="Fat (g)"
                    className="bg-white border-[var(--sazon-border)] text-[var(--sazon-espresso)] h-11 rounded-[14px]"
                  />
                </div>

                <Button
                  onClick={handleQuickAdd}
                  disabled={quickAddSubmitting}
                  className="w-full h-12 bg-[var(--sazon-burgundy)] hover:bg-[var(--sazon-burgundy-deep)] text-white font-bold rounded-[20px]"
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
          removingMealId={removingMealId}
          updatingMealId={updatingMealId}
          onToggleLoggedMealSelection={toggleLoggedMealSelection}
          onOpenMealView={handleOpenMealView}
          onStartMealEdit={handleStartMealEdit}
          onRemoveMeal={handleRemoveMeal}
          logFeedbacks={logFeedbacks}
        />


      </motion.div>

      <Dialog open={loggedMealMacroDialogOpen} onOpenChange={(open) => { if (!open) handleCloseMealMacroDialog(); }}>
        <DialogContent className="bg-white border-[var(--sazon-border)] text-[var(--sazon-espresso)] max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-[11px] font-black tracking-widest uppercase text-[var(--sazon-muted)]">
              {loggedMealMacroDialogMode === 'edit' ? 'Edit Logged Item' : 'Logged Item'}
            </DialogTitle>
          </DialogHeader>

          {loggedMealMacroForm && (
            <div className="space-y-4">

              {/* Food identity */}
              <div>
                <h2 className="text-[22px] font-black text-[var(--sazon-espresso)] leading-tight tracking-tight">
                  {loggedMealMacroForm.name}
                </h2>
                {loggedMealMacroForm.brand && (
                  <p className="text-[13px] text-[var(--sazon-muted)] font-medium mt-0.5">{loggedMealMacroForm.brand}</p>
                )}
              </div>

              {/* Meal type selector */}
              <div>
                <p className="text-[10px] font-black text-[var(--sazon-muted)] uppercase tracking-widest mb-2">Log to</p>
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
                            ? 'bg-[var(--sazon-burgundy)] border-[var(--sazon-burgundy)] text-white shadow-[0_3px_10px_rgb(var(--sazon-burgundy-rgb)/0.28)]'
                            : 'bg-white border-[var(--sazon-border)] text-[var(--sazon-muted)]'
                        }`}
                      >
                        <span className="text-[16px] leading-none">{option.emoji}</span>
                        <span className={`text-[9px] font-bold leading-none ${isActive ? 'text-white' : 'text-[var(--sazon-muted)]'}`}>{option.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Macro summary tiles */}
              {mealEditMacroPreview && (
                <div>
                  <p className="text-[10px] font-black text-[var(--sazon-muted)] uppercase tracking-widest mb-2">Macro Summary</p>
                  <MacroTileGrid values={mealEditMacroPreview} />
                </div>
              )}

              {/* Quantity input */}
              <div>
                <p className="text-[10px] font-black text-[var(--sazon-muted)] uppercase tracking-widest mb-2">Quantity</p>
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
                  className="bg-[var(--sazon-surface)] border border-transparent text-[var(--sazon-espresso)] h-14 rounded-[14px] text-[24px] font-black tracking-tight text-center focus:border-[var(--sazon-border)] disabled:opacity-60"
                />
                {loggedMealMacroDialogMode === 'edit' && (
                  <p className="mt-1.5 text-center text-[11px] font-medium text-[var(--sazon-muted)]">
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
                    <p className="text-[10px] font-black text-[var(--sazon-muted)] uppercase tracking-widest mb-1.5">{label}</p>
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
                      className="bg-[var(--sazon-surface)] border border-transparent text-[var(--sazon-espresso)] h-12 rounded-[14px] focus:border-[var(--sazon-border)] disabled:opacity-60"
                    />
                  </div>
                ))}
              </div>

              {/* Action buttons */}
              <div className="flex gap-2">
                <Button
                  type="button"
                  onClick={handleCloseMealMacroDialog}
                  className="flex-1 h-12 bg-white border border-[var(--sazon-border)] text-[var(--sazon-cocoa)] active:bg-[var(--sazon-surface)] rounded-full text-[15px] font-bold"
                >
                  Close
                </Button>
                {loggedMealMacroDialogMode === 'view' ? (
                  <Button
                    type="button"
                    onClick={() => setLoggedMealMacroDialogMode('edit')}
                    className="flex-1 h-12 bg-[var(--sazon-burgundy)] text-white rounded-full shadow-[0_4px_14px_rgb(var(--sazon-burgundy-rgb)/0.28)] text-[15px] font-black"
                  >
                    Edit
                  </Button>
                ) : (
                  <Button
                    type="button"
                    onClick={handleSaveMealEdit}
                    disabled={updatingMealId === editingMealId}
                    className="flex-1 h-12 bg-[var(--sazon-burgundy)] text-white rounded-full shadow-[0_4px_14px_rgb(var(--sazon-burgundy-rgb)/0.28)] text-[15px] font-black disabled:opacity-50"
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
        <DialogContent className="bg-white border-[var(--sazon-border)] text-[var(--sazon-espresso)] max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold">{selectedFood?.name}</DialogTitle>
            {selectedFood?.brand && <p className="text-[var(--sazon-muted)] text-sm">{selectedFood.brand}</p>}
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
                          ? 'bg-[var(--sazon-burgundy)] text-white border-[var(--sazon-burgundy)]'
                          : 'bg-white text-[var(--sazon-muted)] border-[#E0E0E0]'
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
                        ? 'bg-[var(--sazon-burgundy)] text-white border-[var(--sazon-burgundy)]'
                        : 'bg-white text-[var(--sazon-muted)] border-[#E0E0E0]'
                    }`}
                  >
                    Serving
                  </button>
                </div>

                <label className="text-sm text-[var(--sazon-muted)] uppercase tracking-wide mb-2 block">
                  {quantityMode === 'servings'
                    ? 'Number of servings'
                    : t('logFood.quantity', { unit: selectedFood.servingUnit })}
                </label>
                <Input
                  type="number"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  placeholder={quantityMode === 'servings' ? '1' : selectedFood.servingSize.toString()}
                  className="bg-white border-[var(--sazon-border)] text-[var(--sazon-espresso)] text-lg h-12 rounded-[16px]"
                />
                {quantityMode === 'servings' && (
                  <p className="text-xs text-[var(--sazon-muted)] mt-2">
                    1 serving = {selectedFood.servingSize}{selectedFood.servingUnit}
                  </p>
                )}
              </div>

              <div className="bg-white rounded-[20px] p-5 border border-[var(--sazon-border)]">
                <h3 className="text-sm text-[var(--sazon-muted)] uppercase tracking-wide mb-4">{t('logFood.nutritionFacts')}</h3>
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--sazon-cocoa)]">{t('common.calories')}</span>
                    <span className="text-2xl font-bold text-[var(--sazon-espresso)]">{Math.round((selectedFood.calories || 0) * multiplier)}</span>
                  </div>
                  <div className="h-px bg-gray-200" />
                  <div className="grid grid-cols-4 gap-4 text-center">
                    {[
                      { label: t('common.protein'), value: selectedFood.protein, color: 'text-[var(--sazon-burgundy)]' },
                      { label: t('common.carbs'),   value: selectedFood.carbs,   color: 'text-[var(--sazon-gold)]' },
                      { label: t('common.fat'),     value: selectedFood.fat,     color: 'text-[var(--sazon-tan)]' },
                      { label: t('common.fiber'),   value: selectedFood.fiber ?? 0, color: 'text-[var(--sazon-gold-deep)]' },
                    ].map(({ label, value, color }) => (
                      <div key={label}>
                        <div className={`text-xl font-bold ${color}`}>{Math.round((value || 0) * multiplier)}g</div>
                        <div className="text-xs text-[var(--sazon-muted)] mt-1">{label}</div>
                      </div>
                    ))}
                  </div>
                  {(selectedFood.fiber ?? 0) > 0 && (
                    <>
                      <div className="h-px bg-gray-200" />
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-[var(--sazon-muted)]">{t('common.fiber')}</span>
                        <span className="text-[var(--sazon-espresso)]">{Math.round((selectedFood.fiber || 0) * multiplier * 10) / 10}g</span>
                      </div>
                    </>
                  )}
                  {(selectedFood.sugar ?? 0) > 0 && (
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-[var(--sazon-muted)]">{t('common.sugar')}</span>
                      <span className="text-[var(--sazon-espresso)]">{Math.round((selectedFood.sugar || 0) * multiplier * 10) / 10}g</span>
                    </div>
                  )}
                  {(selectedFood.sodium ?? 0) > 0 && (
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-[var(--sazon-muted)]">{t('common.sodium')}</span>
                      <span className="text-[var(--sazon-espresso)]">{Math.round((selectedFood.sodium || 0) * multiplier)}mg</span>
                    </div>
                  )}
                </div>
              </div>

              <Button
                onClick={handleAddMeal}
                disabled={!quantity || submitting}
                className="w-full h-12 bg-[var(--sazon-burgundy)] hover:bg-[var(--sazon-burgundy-deep)] text-white font-bold rounded-[20px] "
              >
                {submitting ? t('logFood.adding') : 'Add to Log'}
              </Button>
            </div>
          )}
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
                    className="absolute left-2 right-2 h-[2px] bg-[var(--sazon-taupe)] shadow-[0_0_10px_3px_rgba(76,175,135,0.8)]"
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
                    <div className="w-10 h-10 rounded-full bg-[var(--sazon-burgundy)]/30 flex items-center justify-center flex-shrink-0">
                      <ShoppingBag className="w-5 h-5 text-[var(--sazon-taupe)]" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-white leading-tight">{scannedFood.name}</p>
                      {scannedFood.brand && <p className="text-xs text-[var(--sazon-faint)] mt-0.5">{scannedFood.brand}</p>}
                      <p className="text-xs text-[var(--sazon-muted)] mt-0.5">
                        Per {scannedFood.servingSize}{scannedFood.servingUnit}
                      </p>
                    </div>
                    <span className="text-lg font-bold text-white flex-shrink-0">{scannedFood.calories} cal</span>
                  </div>
                  <div className="grid grid-cols-3 gap-3 text-center mb-4">
                    <div><p className="text-sm font-bold text-[var(--sazon-taupe)]">{scannedFood.protein}g</p><p className="text-xs text-[var(--sazon-muted)]">Protein</p></div>
                    <div><p className="text-sm font-bold text-[#E8A87C]">{scannedFood.carbs}g</p><p className="text-xs text-[var(--sazon-muted)]">Carbs</p></div>
                    <div><p className="text-sm font-bold text-[#A8C57A]">{scannedFood.fat}g</p><p className="text-xs text-[var(--sazon-muted)]">Fat</p></div>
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
                      className="flex-1 flex items-center justify-center gap-2 py-3 rounded-2xl bg-[var(--sazon-burgundy)] text-white text-sm font-bold"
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
                      className="w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl bg-[var(--sazon-burgundy)] text-white font-semibold text-sm"
                    >
                      <ScanLine className="w-4 h-4" /> Start Camera
                    </button>
                  ) : (
                    <p className="text-[var(--sazon-faint)] text-sm">Point camera at a barcode</p>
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
