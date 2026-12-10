import { useState, useMemo, useEffect } from 'react';
import { Calendar, ChefHat, Sparkles, Trash2, Loader2, ShoppingCart, RefreshCw, X, Copy, Check, Eye, ChevronLeft, ChevronRight, ChevronDown, Beaker, BookOpen, Pencil, Plus, Lock, Unlock, Search, Minus, Wand2, Camera, Image as ImageIcon } from 'lucide-react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { MealPlan, MealPlanItem, Meal, Recipe } from '../data/mockData';
import { recipeService } from '../services/recipeService';
import { RecipePhoto } from '../components/ui/RecipePhoto';
import { aiService, AIMealPlanResponse, AIMeal, MealPlanStyle, ProteinShake } from '../services/aiService';
import { motion, AnimatePresence } from 'motion/react';
import { tap } from '../lib/motion';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { Input } from '../components/ui/input';
import { Button } from '../components/ui/button';
import { Checkbox } from '../components/ui/checkbox';

// ─── Types ────────────────────────────────────────────────────────────────────

type SectionKey = 'breakfast' | 'lunch' | 'dinner' | 'snack_0' | 'snack_1';

interface SerializedIngredient { name: string; quantity: number; unit: string }
interface SerializedMeal { name: string; ingredients: SerializedIngredient[] }
interface SerializedPlan {
  breakfast?: SerializedMeal;
  lunch?: SerializedMeal;
  dinner?: SerializedMeal;
  snacks?: SerializedMeal[];
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function aiMealToMealPlanItem(aiMeal: AIMeal): MealPlanItem {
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
      fiber: acc.fiber + foodItem.fiber,
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 }
  );

  return { name: aiMeal.name, ingredients, nutrition };
}

function startOfDay(d: Date): Date {
  const s = new Date(d);
  s.setHours(0, 0, 0, 0);
  return s;
}

function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function formatDateLabel(d: Date): string {
  const today = startOfDay(new Date());
  const target = startOfDay(d);
  const diff = Math.round((target.getTime() - today.getTime()) / 86400000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

/** Downsize/compress kitchen photos before upload (max edge 2048px, JPEG q0.82). */
async function normalizeKitchenPhoto(file: File): Promise<File> {
  if (!file.type.startsWith('image/')) return file;
  let bitmap: ImageBitmap;
  try { bitmap = await createImageBitmap(file); } catch { return file; }
  try {
    const maxEdge = 2048;
    const scale = Math.max(bitmap.width, bitmap.height) > maxEdge
      ? maxEdge / Math.max(bitmap.width, bitmap.height) : 1;
    const canvas = document.createElement('canvas');
    canvas.width  = Math.max(1, Math.round(bitmap.width  * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.82));
    if (!blob) return file;
    const normalized = new File([blob], file.name.replace(/\.[^.]+$/, '.jpg'), { type: 'image/jpeg' });
    return normalized.size < file.size ? normalized : file;
  } finally { bitmap.close(); }
}

const MAX_KITCHEN_PHOTOS = 5;
const MAX_KITCHEN_PHOTO_BYTES = 20 * 1024 * 1024;

function aiResponseToMealPlan(data: AIMealPlanResponse, targetDate: Date): Omit<MealPlan, 'id'> {
  const fallbackMeal = aiMealToMealPlanItem({
    name: 'Meal',
    ingredients: [],
  });
  const mealStructure = (data.mealStructure ?? []).map((section) => ({
    key: section.key,
    mealType: section.mealType,
    label: section.label,
    meal: aiMealToMealPlanItem(section.meal),
  }));
  const breakfast = data.breakfast ? aiMealToMealPlanItem(data.breakfast) : mealStructure.find((s) => s.mealType === 'breakfast')?.meal ?? mealStructure[0]?.meal ?? fallbackMeal;
  const lunch = data.lunch ? aiMealToMealPlanItem(data.lunch) : mealStructure.find((s) => s.mealType === 'lunch')?.meal ?? breakfast;
  const dinner = data.dinner ? aiMealToMealPlanItem(data.dinner) : mealStructure.find((s) => s.mealType === 'dinner')?.meal ?? lunch;
  const snacks = (data.snacks ?? mealStructure.filter((s) => s.mealType === 'snack').map((s) => s.meal)).map(aiMealToMealPlanItem);
  const totalNutrition = (mealStructure.length ? mealStructure.map((s) => s.meal) : [breakfast, lunch, dinner, ...snacks]).reduce(
    (acc, m) => ({
      calories: acc.calories + m.nutrition.calories,
      protein: acc.protein + m.nutrition.protein,
      carbs: acc.carbs + m.nutrition.carbs,
      fat: acc.fat + m.nutrition.fat,
      fiber: acc.fiber + m.nutrition.fiber,
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 }
  );
  return { name: data.planName, date: targetDate, mealStructure, breakfast, lunch, dinner, snacks, totalNutrition };
}

function recalcTotals(plan: Omit<MealPlan, 'id'>): Omit<MealPlan, 'id'> {
  const all = plan.mealStructure?.length ? plan.mealStructure.map((section) => section.meal) : [plan.breakfast, plan.lunch, plan.dinner, ...plan.snacks];
  const totalNutrition = all.reduce(
    (acc, m) => ({
      calories: acc.calories + m.nutrition.calories,
      protein: acc.protein + m.nutrition.protein,
      carbs: acc.carbs + m.nutrition.carbs,
      fat: acc.fat + m.nutrition.fat,
      fiber: acc.fiber + m.nutrition.fiber,
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 }
  );
  return { ...plan, totalNutrition };
}

function serializePlan(plan: Omit<MealPlan, 'id'>): SerializedPlan {
  const serializeMeal = (m: MealPlanItem): SerializedMeal => ({
    name: m.name,
    ingredients: m.ingredients.map((i) => ({
      name: i.foodItem.name,
      quantity: i.quantity,
      unit: i.foodItem.servingUnit,
    })),
  });
  const fromStructure = (plan.mealStructure ?? []).reduce<SerializedPlan>((acc, section) => {
    const meal = serializeMeal(section.meal);
    if (section.mealType === 'breakfast' && !acc.breakfast) acc.breakfast = meal;
    else if (section.mealType === 'lunch' && !acc.lunch) acc.lunch = meal;
    else if (section.mealType === 'dinner' && !acc.dinner) acc.dinner = meal;
    else if (section.mealType === 'snack') acc.snacks = [...(acc.snacks ?? []), meal];
    return acc;
  }, {});

  return {
    breakfast: fromStructure.breakfast ?? serializeMeal(plan.breakfast),
    lunch: fromStructure.lunch ?? serializeMeal(plan.lunch),
    dinner: fromStructure.dinner ?? serializeMeal(plan.dinner),
    snacks: fromStructure.snacks ?? plan.snacks.map(serializeMeal),
  };
}

// ─── Shopping list helpers ─────────────────────────────────────────────────────

interface ShoppingItem { name: string; quantity: number; unit: string }

function buildShoppingList(plan: Omit<MealPlan, 'id'> | MealPlan): ShoppingItem[] {
  const all = plan.mealStructure?.length ? plan.mealStructure.map((section) => section.meal) : [plan.breakfast, plan.lunch, plan.dinner, ...plan.snacks];
  const map = new Map<string, ShoppingItem>();

  for (const meal of all) {
    for (const { foodItem, quantity } of meal.ingredients) {
      if (!foodItem.name || quantity <= 0) continue;
      const key = `${foodItem.name.toLowerCase()}__${foodItem.servingUnit}`;
      const existing = map.get(key);
      if (existing) {
        existing.quantity += quantity;
      } else {
        map.set(key, { name: foodItem.name, quantity, unit: foodItem.servingUnit });
      }
    }
  }

  return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
}

// ─── Loading skeleton ─────────────────────────────────────────────────────────

function PlanSkeleton() {
  return (
    <div className="space-y-4 animate-pulse">
      <div className="bg-[#2F5D50]/10 rounded-[24px] p-6 border border-[#2F5D50]/20">
        <div className="h-5 bg-gray-200 rounded-full w-2/3 mb-4" />
        <div className="grid grid-cols-4 gap-3">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="text-center space-y-2">
              <div className="h-7 bg-gray-200 rounded-full mx-auto w-10" />
              <div className="h-3 bg-gray-100 rounded-full" />
            </div>
          ))}
        </div>
      </div>
      {['🌅', '☀️', '🌙', '🍪'].map((emoji, i) => (
        <div key={i} className="bg-[#FFFFFF] rounded-[20px] p-4 border border-[#EDE6DF] space-y-3">
          <div className="flex items-center gap-2">
            <span className="text-xl">{emoji}</span>
            <div className="h-4 bg-gray-200 rounded-full w-24" />
          </div>
          <div className="space-y-2">
            {[...Array(3)].map((_, j) => (
              <div key={j} className="flex justify-between">
                <div className="h-3 bg-gray-100 rounded-full w-1/2" />
                <div className="h-3 bg-gray-100 rounded-full w-12" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

// ─── Shared ingredient row ────────────────────────────────────────────────────

const MEAL_TINTS: Record<string, { bg: string; lightBg: string }> = {
  breakfast: { bg: '#FDF1EC', lightBg: '#FDF8F5' },
  lunch:     { bg: '#EEF4E8', lightBg: '#F6FAF3' },
  dinner:    { bg: '#EDF4F2', lightBg: '#F4FAF8' },
  snack:     { bg: '#F3F5EE', lightBg: '#F8F9F4' },
};

function IngredientRow({ name, quantity, unit, calories, index }: { name: string; quantity: number; unit: string; calories: number; index: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, x: -6 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.15, delay: index * 0.03 }}
      className="flex items-center justify-between py-3 px-0.5"
      style={index > 0 ? { borderTop: '1px solid rgba(0,0,0,0.04)' } : undefined}
    >
      <span className="text-[13px] text-[#1A1A1A] tracking-tight flex-1 min-w-0 truncate">{name}</span>
      <div className="flex items-center gap-4 flex-shrink-0 ml-3">
        <span className="text-[12px] text-[#ADADAD] tabular-nums">{quantity}{unit}</span>
        <span className="text-[12px] text-[#1A1A1A] font-semibold tabular-nums w-14 text-right">{Math.round(calories)}<span className="text-[#ADADAD] font-normal ml-0.5">cal</span></span>
      </div>
    </motion.div>
  );
}

// ─── Card toolbar ─────────────────────────────────────────────────────────────

function CardToolbar({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between px-5 py-3 border-t border-black/[0.04]">
      {children}
    </div>
  );
}

// ─── Meal card with swap ───────────────────────────────────────────────────────

function MealCard({
  title,
  emoji,
  meal,
  color,
  mealType,
  isExpanded,
  onToggle,
  onSwap,
  onLog,
  onSaveRecipe,
}: {
  title: string;
  emoji: string;
  meal: MealPlanItem;
  color: string;
  mealType: string;
  isExpanded: boolean;
  onToggle: () => void;
  onSwap?: (instructions: string) => Promise<void>;
  onLog?: () => Promise<void>;
  onSaveRecipe?: () => Promise<void>;
}) {
  const tint = MEAL_TINTS[mealType] ?? MEAL_TINTS.snack;
  const [showSwap, setShowSwap] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [swapNote, setSwapNote] = useState('');
  const [swapping, setSwapping] = useState(false);
  const [logging, setLogging] = useState(false);
  const [savingRecipe, setSavingRecipe] = useState(false);

  const handleSwap = async () => {
    if (!onSwap || swapping) return;
    setSwapping(true);
    try {
      await onSwap(swapNote);
      setShowSwap(false);
      setSwapNote('');
    } finally {
      setSwapping(false);
    }
  };

  const handleLog = async () => {
    if (!onLog || logging) return;
    setLogging(true);
    try {
      await onLog();
    } finally {
      setLogging(false);
    }
  };

  const handleSaveRecipe = async () => {
    if (!onSaveRecipe || savingRecipe) return;
    setSavingRecipe(true);
    try {
      await onSaveRecipe();
    } finally {
      setSavingRecipe(false);
    }
  };

  return (
    <motion.div
      layout
      className={`relative bg-white/80 backdrop-blur-xl rounded-[24px] shadow-[0_2px_24px_rgba(0,0,0,0.08)] overflow-hidden transition-all ${swapping ? 'opacity-60' : ''}`}
      style={{ border: '1px solid rgba(0,0,0,0.06)' }}
    >
      {/* Minimal accent — top gradient line */}
      <div className="h-[3px]" style={{ background: `linear-gradient(90deg, ${color}, ${color}00)` }} />

      {/* Header — always visible */}
      <button
        type="button"
        onClick={onToggle}
        className="w-full flex items-center justify-between px-5 py-4 text-left active:bg-black/[0.02] transition-colors"
      >
        <div className="flex items-center gap-3.5 min-w-0 flex-1">
          <span className="text-2xl flex-shrink-0">{emoji}</span>
          <div className="min-w-0 flex-1">
            <h3 className="text-[11px] font-black text-[#ADADAD] uppercase tracking-[0.12em]">{title}</h3>
            <p className="text-[15px] font-semibold text-[#1A1A1A] truncate mt-0.5 tracking-tight">{meal.name}</p>
          </div>
        </div>
        <div className="flex items-center gap-3 flex-shrink-0">
          <div className="text-right">
            <span className="text-[20px] font-black text-[#1A1A1A] tabular-nums tracking-tight">{Math.round(meal.nutrition.calories)}</span>
            <div className="text-[10px] text-[#ADADAD] font-medium -mt-0.5">kcal</div>
          </div>
          <div className="w-7 h-7 rounded-full bg-black/[0.04] flex items-center justify-center">
            <ChevronDown className={`w-3.5 h-3.5 text-[#ADADAD] transition-transform duration-300 ${isExpanded ? 'rotate-180' : ''}`} />
          </div>
        </div>
      </button>

      {/* Expandable content */}
      <AnimatePresence>
        {isExpanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: [0.25, 0.46, 0.45, 0.94] }}
            className="overflow-hidden"
          >
            <div className="px-5 pb-0">
              {/* Ingredient list */}
              <div className="mb-4">
                {meal.ingredients.map((ing, index) => (
                  <IngredientRow
                    key={index}
                    name={ing.foodItem.name}
                    quantity={ing.quantity}
                    unit={ing.foodItem.servingUnit}
                    calories={ing.foodItem.calories}
                    index={index}
                  />
                ))}
              </div>

              {/* Macro tiles — minimal & bold */}
              <div className="flex gap-2.5 pb-4">
                {[
                  { label: 'Protein', value: Math.round(meal.nutrition.protein), color: '#2F5D50' },
                  { label: 'Carbs', value: Math.round(meal.nutrition.carbs), color: '#B06A4E' },
                  { label: 'Fat', value: Math.round(meal.nutrition.fat), color: '#8A9A5B' },
                ].map((m) => (
                  <div key={m.label} className="flex-1 rounded-[16px] py-3 text-center bg-black/[0.03]">
                    <div className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#ADADAD]">{m.label}</div>
                    <div className="text-[18px] font-black leading-tight tracking-tight mt-0.5" style={{ color: m.color }}>{m.value}<span className="text-[12px] font-semibold text-[#ADADAD]">g</span></div>
                  </div>
                ))}
              </div>
            </div>

            {/* Bottom toolbar — minimal */}
            <CardToolbar>
              <div className="flex items-center gap-1">
                <button
                  onClick={(e) => { e.stopPropagation(); setShowDetails(true); }}
                  disabled={swapping || logging || savingRecipe}
                  className="text-[12px] font-semibold px-3 py-1.5 rounded-full text-[#ADADAD] hover:text-[#1A1A1A] hover:bg-black/[0.04] transition-all disabled:opacity-60"
                >
                  Details
                </button>
                {onSaveRecipe && (
                  <button
                    onClick={(e) => { e.stopPropagation(); handleSaveRecipe(); }}
                    disabled={savingRecipe || logging || swapping}
                    className="text-[12px] font-semibold px-3 py-1.5 rounded-full text-[#ADADAD] hover:text-[#1A1A1A] hover:bg-black/[0.04] transition-all disabled:opacity-60"
                  >
                    {savingRecipe ? 'Saving…' : 'Save'}
                  </button>
                )}
                {onSwap && (
                  <button
                    onClick={(e) => { e.stopPropagation(); setShowSwap((s) => !s); }}
                    disabled={swapping || logging || savingRecipe}
                    className={`text-[12px] font-semibold px-3 py-1.5 rounded-full transition-all ${
                      showSwap ? 'bg-[#1A1A1A] text-white' : 'text-[#ADADAD] hover:text-[#1A1A1A] hover:bg-black/[0.04]'
                    }`}
                  >
                    {swapping ? 'Swapping…' : 'Swap'}
                  </button>
                )}
              </div>
              {onLog && (
                <motion.button
                  whileTap={{ scale: 0.95 }}
                  onClick={(e) => { e.stopPropagation(); handleLog(); }}
                  disabled={logging || swapping || savingRecipe}
                  className="text-[12px] font-bold px-5 py-2 rounded-full bg-[#1A1A1A] text-white disabled:opacity-60 transition-all"
                >
                  {logging ? 'Logging…' : 'Log Meal'}
                </motion.button>
              )}
            </CardToolbar>

            {/* Inline swap form */}
            <AnimatePresence>
              {showSwap && !swapping && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="border-t border-[#EDE6DF] bg-[#F5F5F5] px-4 pb-4 pt-3 space-y-3"
                >
                  <p className="text-xs text-gray-500">Any requests for this swap? <span className="text-gray-400">(optional)</span></p>
                  <textarea
                    value={swapNote}
                    onChange={(e) => setSwapNote(e.target.value)}
                    placeholder="e.g. No eggs, higher protein, something quick…"
                    rows={2}
                    className="w-full bg-white border border-[#EDE6DF] rounded-[12px] px-3 py-2 text-sm text-gray-900 placeholder:text-gray-400 resize-none focus:outline-none focus:ring-2 focus:ring-[#2F5D50]/30"
                  />
                  <div className="flex gap-2">
                    <button
                      onClick={() => { setShowSwap(false); setSwapNote(''); }}
                      className="flex-1 py-2 rounded-[12px] border border-[#EDE6DF] text-sm text-gray-600 font-medium hover:bg-[#EDE6DF]"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handleSwap}
                      className="flex-1 py-2 rounded-[12px] bg-[#2F5D50] text-white text-sm font-semibold hover:bg-[#1F3D35] flex items-center justify-center gap-1.5"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Swap Meal
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>

      <Dialog open={showDetails} onOpenChange={setShowDetails}>
        <DialogContent className="bg-[#FFFFFF] border-[#EDE6DF] text-gray-900 max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold">{meal.name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-0.5">
              {meal.ingredients.map((ing, idx) => (
                <IngredientRow
                  key={idx}
                  name={ing.foodItem.name}
                  quantity={ing.quantity}
                  unit={ing.foodItem.servingUnit}
                  calories={ing.foodItem.calories}
                  index={idx}
                />
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2 text-sm">
              <div className="bg-[#F5F5F5] rounded-[12px] p-2.5 text-center">
                <p className="text-xs text-gray-500">Calories</p>
                <p className="font-bold text-gray-900">{Math.round(meal.nutrition.calories)}</p>
              </div>
              <div className="bg-[#F5F5F5] rounded-[12px] p-2.5 text-center">
                <p className="text-xs text-gray-500">Protein</p>
                <p className="font-bold text-[#2F5D50]">{Math.round(meal.nutrition.protein)}g</p>
              </div>
              <div className="bg-[#F5F5F5] rounded-[12px] p-2.5 text-center">
                <p className="text-xs text-gray-500">Carbs</p>
                <p className="font-bold text-[#B06A4E]">{Math.round(meal.nutrition.carbs)}g</p>
              </div>
              <div className="bg-[#F5F5F5] rounded-[12px] p-2.5 text-center">
                <p className="text-xs text-gray-500">Fat</p>
                <p className="font-bold text-[#8A9A5B]">{Math.round(meal.nutrition.fat)}g</p>
              </div>
            </div>
            <div className="flex gap-2">
              <Button
                onClick={handleLog}
                disabled={!onLog || logging || savingRecipe}
                className="flex-1 bg-[#2F5D50] hover:bg-[#1F3D35] text-white rounded-[12px]"
              >
                {logging ? 'Logging…' : 'Log Meal'}
              </Button>
              <Button
                onClick={handleSaveRecipe}
                disabled={!onSaveRecipe || savingRecipe || logging}
                className="flex-1 bg-[#B06A4E] hover:bg-[#91563F] text-white rounded-[12px]"
              >
                {savingRecipe ? 'Saving…' : 'Save Recipe'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </motion.div>
  );
}

function SnackCard({
  snack,
  sectionKey,
  isSwapping,
  isExpanded,
  onToggle,
  onSwap,
  onLog,
  onSaveRecipe,
}: {
  snack: MealPlanItem;
  sectionKey: SectionKey;
  isSwapping: boolean;
  isExpanded: boolean;
  onToggle: () => void;
  onSwap: (section: SectionKey, instructions: string) => Promise<void>;
  onLog: () => Promise<void>;
  onSaveRecipe: () => Promise<void>;
}) {
  const [showForm, setShowForm] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [note, setNote] = useState('');
  const [logging, setLogging] = useState(false);
  const [savingRecipe, setSavingRecipe] = useState(false);

  const handleLog = async () => {
    if (logging || isSwapping) return;
    setLogging(true);
    try {
      await onLog();
    } finally {
      setLogging(false);
    }
  };

  const handleSaveRecipe = async () => {
    if (savingRecipe || isSwapping) return;
    setSavingRecipe(true);
    try {
      await onSaveRecipe();
    } finally {
      setSavingRecipe(false);
    }
  };

  return (
    <div className={`relative bg-[#FFFFFF] rounded-[20px] border border-[#EDE6DF] shadow-sm overflow-hidden transition-opacity ${isSwapping ? 'opacity-60' : ''}`}>
      {/* Olive accent strip */}
      <div className="absolute left-0 top-0 bottom-0 w-1 rounded-l-[20px]" style={{ backgroundColor: '#8A9A5B' }} />

      {/* Collapsible header */}
      <button type="button" onClick={onToggle} className="w-full flex items-center justify-between px-4 pl-5 py-3 text-left">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <span className="text-lg flex-shrink-0">🍪</span>
          <div className="min-w-0 flex-1">
            <h4 className="text-sm font-semibold text-gray-900 uppercase tracking-wide">Snack</h4>
            <p className="text-xs text-gray-500 truncate">{snack.name}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <span className="text-xs font-semibold text-[#8A9A5B]">{Math.round(snack.nutrition.calories)} cal</span>
          <ChevronDown className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`} />
        </div>
      </button>

      {/* Expandable content */}
      <AnimatePresence>
        {isExpanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="px-4 pl-5 pb-0">
              <div className="space-y-0.5 mb-2">
                {snack.ingredients.map((ing, idx) => (
                  <IngredientRow
                    key={idx}
                    name={ing.foodItem.name}
                    quantity={ing.quantity}
                    unit={ing.foodItem.servingUnit}
                    calories={ing.foodItem.calories}
                    index={idx}
                  />
                ))}
              </div>
              <div className="flex items-center gap-3 pt-2 pb-3 border-t border-[#EDE6DF]">
                <span className="text-xs text-[#2F5D50]">P: {Math.round(snack.nutrition.protein)}g</span>
                <span className="text-xs text-[#B06A4E]">C: {Math.round(snack.nutrition.carbs)}g</span>
                <span className="text-xs text-[#8A9A5B]">F: {Math.round(snack.nutrition.fat)}g</span>
              </div>
            </div>

            {/* Bottom toolbar */}
            <CardToolbar>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={(e) => { e.stopPropagation(); setShowDetails(true); }}
                  disabled={isSwapping || logging || savingRecipe}
                  className="flex items-center gap-1 text-xs font-medium px-2.5 py-1.5 rounded-full text-gray-500 hover:bg-gray-100 transition-all"
                >
                  <Eye className="w-3.5 h-3.5" />
                  View
                </button>
                <button
                  onClick={(e) => { e.stopPropagation(); handleSaveRecipe(); }}
                  disabled={savingRecipe || logging || isSwapping}
                  className="flex items-center gap-1 text-xs font-medium px-2.5 py-1.5 rounded-full text-gray-500 hover:bg-gray-100 transition-all disabled:opacity-60"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  {savingRecipe ? 'Saving…' : 'Save'}
                </button>
                <button
                  onClick={(e) => { e.stopPropagation(); setShowForm((s) => !s); }}
                  disabled={isSwapping || logging || savingRecipe}
                  className={`flex items-center gap-1 text-xs font-medium px-2.5 py-1.5 rounded-full transition-all ${
                    showForm ? 'bg-[#2F5D50] text-white' : 'text-gray-500 hover:bg-gray-100'
                  }`}
                >
                  {isSwapping ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                  Swap
                </button>
              </div>
              <motion.button
                whileTap={tap.icon}
                onClick={(e) => { e.stopPropagation(); handleLog(); }}
                disabled={isSwapping || logging || savingRecipe}
                className="flex items-center gap-1.5 text-[12px] font-semibold px-3 py-1.5 rounded-full bg-[#2F5D50] text-white shadow-sm disabled:opacity-60 transition-all"
              >
                {logging
                  ? <Loader2 className="w-3 h-3 animate-spin" />
                  : <Plus className="w-3 h-3" strokeWidth={2.5} />
                }
                {logging ? 'Logging…' : 'Log'}
              </motion.button>
            </CardToolbar>

            {/* Inline swap form */}
            <AnimatePresence>
              {showForm && !isSwapping && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="border-t border-[#EDE6DF] bg-[#F5F5F5] px-3 pb-3 pt-2 space-y-2"
                >
                  <textarea
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Any requests? (optional)"
                    rows={1}
                    className="w-full bg-white border border-[#EDE6DF] rounded-[10px] px-3 py-2 text-xs resize-none focus:outline-none focus:ring-2 focus:ring-[#2F5D50]/30"
                  />
                  <div className="flex gap-2">
                    <button onClick={() => { setShowForm(false); setNote(''); }} className="flex-1 py-1.5 rounded-[10px] border border-[#EDE6DF] text-xs text-gray-600">Cancel</button>
                    <button
                      onClick={async () => { await onSwap(sectionKey, note); setShowForm(false); setNote(''); }}
                      className="flex-1 py-1.5 rounded-[10px] bg-[#2F5D50] text-white text-xs font-semibold flex items-center justify-center gap-1"
                    >
                      <RefreshCw className="w-3 h-3" /> Swap
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>

      <Dialog open={showDetails} onOpenChange={setShowDetails}>
        <DialogContent className="bg-[#FFFFFF] border-[#EDE6DF] text-gray-900 max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold">{snack.name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-0.5">
              {snack.ingredients.map((ing, idx) => (
                <IngredientRow
                  key={idx}
                  name={ing.foodItem.name}
                  quantity={ing.quantity}
                  unit={ing.foodItem.servingUnit}
                  calories={ing.foodItem.calories}
                  index={idx}
                />
              ))}
            </div>
            <div className="flex gap-2">
              <Button
                onClick={handleLog}
                disabled={isSwapping || logging || savingRecipe}
                className="flex-1 bg-[#2F5D50] hover:bg-[#1F3D35] text-white rounded-[12px]"
              >
                {logging ? 'Logging…' : 'Log Meal'}
              </Button>
              <Button
                onClick={handleSaveRecipe}
                disabled={isSwapping || savingRecipe || logging}
                className="flex-1 bg-[#B06A4E] hover:bg-[#91563F] text-white rounded-[12px]"
              >
                {savingRecipe ? 'Saving…' : 'Save Recipe'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ─── Shopping list modal ───────────────────────────────────────────────────────

function ShoppingListModal({
  plan,
  onClose,
}: {
  plan: Omit<MealPlan, 'id'> | MealPlan;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const items = buildShoppingList(plan);

  const handleCopy = async () => {
    const text = items.map((i) => `• ${i.name} — ${Math.round(i.quantity)}${i.unit}`).join('\n');
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 backdrop-blur-sm px-4 pb-6">
      <motion.div
        initial={{ y: 80, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 80, opacity: 0 }}
        className="w-full max-w-sm bg-[#FFFFFF] rounded-[24px] shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 pt-5 pb-4 border-b border-[#EDE6DF]">
          <div className="flex items-center gap-2">
            <ShoppingCart className="w-5 h-5 text-[#2F5D50]" />
            <h2 className="text-base font-bold text-gray-900">Shopping List</h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleCopy}
              className={`flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full transition-all ${
                copied ? 'bg-[#2F5D50] text-white' : 'bg-[#F5F5F5] text-gray-600 hover:bg-[#EDE6DF]'
              }`}
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied!' : 'Copy'}
            </button>
            <button
              onClick={onClose}
              className="p-1.5 text-gray-400 hover:text-gray-700 rounded-full hover:bg-[#EDE6DF] transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Plan name */}
        <p className="px-5 pt-3 text-xs text-gray-500 font-medium">{plan.name}</p>

        {/* Ingredient list */}
        <div className="px-5 py-3 max-h-[55vh] overflow-y-auto space-y-1">
          {items.length === 0 ? (
            <p className="text-sm text-gray-400 py-4 text-center">No ingredients found.</p>
          ) : (
            items.map((item, i) => (
              <div
                key={i}
                className="flex items-center justify-between py-2.5 border-b border-[#F5F5F5] last:border-0"
              >
                <span className="text-sm text-gray-800 font-medium">{item.name}</span>
                <span className="text-sm text-gray-500 tabular-nums">
                  {Math.round(item.quantity)}{item.unit}
                </span>
              </div>
            ))
          )}
        </div>

        <div className="px-5 pb-5 pt-2">
          <button
            onClick={onClose}
            className="w-full py-3 bg-[#2F5D50] hover:bg-[#1F3D35] text-white font-semibold rounded-[16px] transition-all text-sm"
          >
            Done
          </button>
        </div>
      </motion.div>
    </div>
  );
}

// ─── Templates ────────────────────────────────────────────────────────────────

const TEMPLATES: { key: MealPlanStyle; name: string; description: string }[] = [
  { key: 'balanced', name: 'Generate Meal Plans', description: 'Well-rounded meals hitting all macros evenly' },
];

// ─── Recipe picker dialog ─────────────────────────────────────────────────────

type PickerMealType = 'breakfast' | 'lunch' | 'dinner' | 'snack';

function RecipePickerDialog({
  open,
  onClose,
  recipes,
  recipesLoading,
  selectedDate,
  onLogRecipe,
  defaultMealType = 'lunch',
}: {
  open: boolean;
  onClose: () => void;
  recipes: Recipe[];
  recipesLoading: boolean;
  selectedDate: Date;
  onLogRecipe: (recipe: Recipe, mealType: PickerMealType, servings: number) => Promise<void>;
  defaultMealType?: PickerMealType;
}) {
  const [search, setSearch] = useState('');
  const [selectedRecipe, setSelectedRecipe] = useState<Recipe | null>(null);
  const [mealType, setMealType] = useState<PickerMealType>(defaultMealType);
  const [servings, setServings] = useState(1);
  const [logging, setLogging] = useState(false);

  const filtered = useMemo(() => {
    if (!search.trim()) return recipes;
    const q = search.toLowerCase();
    return recipes.filter((r) => {
      const ingredientNames = r.ingredients.map((i) => i.foodItem.name).join(' ');
      return [r.name, r.description ?? '', r.category ?? '', ingredientNames]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [recipes, search]);

  const handleBack = () => {
    setSelectedRecipe(null);
    setServings(1);
    setMealType(defaultMealType);
  };

  const handleSelect = (recipe: Recipe) => {
    setSelectedRecipe(recipe);
    setServings(recipe.servings || 1);
    if (recipe.category) setMealType(recipe.category);
  };

  const handleLog = async () => {
    if (!selectedRecipe || logging) return;
    setLogging(true);
    try {
      await onLogRecipe(selectedRecipe, mealType, servings);
      setSelectedRecipe(null);
      setServings(1);
      setSearch('');
      onClose();
    } finally {
      setLogging(false);
    }
  };

  // Reset state when dialog opens/closes
  useEffect(() => {
    if (open) {
      setMealType(defaultMealType);
    } else {
      setSelectedRecipe(null);
      setSearch('');
      setServings(1);
    }
  }, [open, defaultMealType]);

  const mealTypeOptions: { key: PickerMealType; label: string; emoji: string }[] = [
    { key: 'breakfast', label: 'Breakfast', emoji: '🌅' },
    { key: 'lunch', label: 'Lunch', emoji: '☀️' },
    { key: 'dinner', label: 'Dinner', emoji: '🌙' },
    { key: 'snack', label: 'Snack', emoji: '🍪' },
  ];

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="bg-white border-gray-200 text-gray-900 max-w-sm max-h-[85vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle className="text-lg font-bold">
            {selectedRecipe ? selectedRecipe.name : 'Add from Recipes'}
          </DialogTitle>
        </DialogHeader>

        {!selectedRecipe ? (
          /* ── Recipe list ── */
          <div className="flex flex-col gap-3 overflow-hidden flex-1">
            {/* Search */}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search recipes…"
                className="pl-9 bg-[#F5F5F5] border-[#EDE6DF] rounded-[14px]"
              />
            </div>

            {/* List */}
            <div className="overflow-y-auto flex-1 -mx-1 px-1 space-y-2">
              {recipesLoading ? (
                <div className="py-8 text-center text-gray-400 text-sm">Loading recipes…</div>
              ) : filtered.length === 0 ? (
                <div className="py-8 text-center">
                  <ChefHat className="w-8 h-8 text-gray-200 mx-auto mb-2" />
                  <p className="text-gray-400 text-sm">
                    {search.trim() ? 'No recipes match your search' : 'No saved recipes yet'}
                  </p>
                </div>
              ) : (
                filtered.map((recipe) => (
                  <button
                    key={recipe.id}
                    onClick={() => handleSelect(recipe)}
                    className="w-full text-left bg-[#F5F5F5] hover:bg-[#EDE6DF] rounded-[16px] overflow-hidden border border-[#EDE6DF] transition-all active:scale-[0.99]"
                  >
                    <div className="flex gap-3 p-3">
                      {/* Thumbnail */}
                      {recipe.photoUrls && recipe.photoUrls.length > 0 ? (
                        <div className="w-16 h-16 rounded-[12px] overflow-hidden bg-[#EDE6DF] flex-shrink-0">
                          <RecipePhoto
                            src={recipe.photoUrls[0]}
                            alt={recipe.name}
                            loading="lazy"
                            className="w-full h-full object-cover"
                          />
                        </div>
                      ) : (
                        <div className="w-16 h-16 rounded-[12px] bg-[#2F5D50]/10 flex items-center justify-center flex-shrink-0">
                          <ChefHat className="w-6 h-6 text-[#2F5D50]/40" />
                        </div>
                      )}
                      {/* Info */}
                      <div className="flex-1 min-w-0">
                        <h4 className="text-sm font-semibold text-gray-900 truncate">{recipe.name}</h4>
                        <p className="text-xs text-gray-400 mt-0.5">
                          {recipe.ingredients.length} ingredients · {recipe.servings} serving{recipe.servings > 1 ? 's' : ''}
                        </p>
                        <div className="flex gap-2 mt-1">
                          <span className="text-[11px] font-medium text-gray-500">{Math.round(recipe.perServingNutrition.calories)} cal</span>
                          <span className="text-[11px] font-medium text-[#2F5D50]">P: {Math.round(recipe.perServingNutrition.protein)}g</span>
                          <span className="text-[11px] font-medium text-[#B06A4E]">C: {Math.round(recipe.perServingNutrition.carbs)}g</span>
                          <span className="text-[11px] font-medium text-[#8A9A5B]">F: {Math.round(recipe.perServingNutrition.fat)}g</span>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-gray-300 flex-shrink-0 self-center" />
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        ) : (
          /* ── Selected recipe: meal type + servings ── */
          <div className="space-y-4">
            {/* Back button */}
            <button
              onClick={handleBack}
              className="flex items-center gap-1 text-xs font-medium text-[#2F5D50] hover:text-[#1F3D35] transition-colors"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              Back to recipes
            </button>

            {/* Photo + macros summary */}
            <div className="flex gap-3">
              {selectedRecipe.photoUrls && selectedRecipe.photoUrls.length > 0 ? (
                <div className="w-20 h-20 rounded-[14px] overflow-hidden bg-[#EDE6DF] flex-shrink-0">
                  <RecipePhoto src={selectedRecipe.photoUrls[0]} alt={selectedRecipe.name} className="w-full h-full object-cover" />
                </div>
              ) : (
                <div className="w-20 h-20 rounded-[14px] bg-[#2F5D50]/10 flex items-center justify-center flex-shrink-0">
                  <ChefHat className="w-8 h-8 text-[#2F5D50]/40" />
                </div>
              )}
              <div className="flex-1">
                <p className="text-xs text-gray-400 mb-1">Per serving</p>
                <div className="grid grid-cols-4 gap-1.5 text-center">
                  <div><div className="text-sm font-bold text-gray-900">{Math.round(selectedRecipe.perServingNutrition.calories)}</div><div className="text-[10px] text-gray-400">Cal</div></div>
                  <div><div className="text-sm font-bold text-[#2F5D50]">{Math.round(selectedRecipe.perServingNutrition.protein)}g</div><div className="text-[10px] text-gray-400">Protein</div></div>
                  <div><div className="text-sm font-bold text-[#B06A4E]">{Math.round(selectedRecipe.perServingNutrition.carbs)}g</div><div className="text-[10px] text-gray-400">Carbs</div></div>
                  <div><div className="text-sm font-bold text-[#8A9A5B]">{Math.round(selectedRecipe.perServingNutrition.fat)}g</div><div className="text-[10px] text-gray-400">Fat</div></div>
                </div>
              </div>
            </div>

            {/* Meal type picker */}
            <div>
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Log as</p>
              <div className="grid grid-cols-4 gap-2">
                {mealTypeOptions.map((opt) => (
                  <button
                    key={opt.key}
                    onClick={() => setMealType(opt.key)}
                    className={`flex flex-col items-center gap-1 py-2.5 rounded-[12px] border text-xs font-medium transition-all ${
                      mealType === opt.key
                        ? 'bg-[#2F5D50] text-white border-[#2F5D50]'
                        : 'bg-[#F5F5F5] text-gray-600 border-[#EDE6DF] hover:bg-[#EDE6DF]'
                    }`}
                  >
                    <span className="text-base">{opt.emoji}</span>
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Servings stepper */}
            <div>
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Servings</p>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => setServings((s) => Math.max(1, s - 1))}
                  disabled={servings <= 1}
                  className="w-9 h-9 rounded-full border border-[#EDE6DF] flex items-center justify-center hover:bg-[#EDE6DF] disabled:opacity-30 transition-all"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="text-lg font-bold text-gray-900 w-8 text-center">{servings}</span>
                <button
                  onClick={() => setServings((s) => s + 1)}
                  className="w-9 h-9 rounded-full border border-[#EDE6DF] flex items-center justify-center hover:bg-[#EDE6DF] transition-all"
                >
                  <Plus className="w-4 h-4" />
                </button>
                <span className="text-xs text-gray-400 ml-1">
                  = {Math.round(selectedRecipe.perServingNutrition.calories * servings)} cal
                </span>
              </div>
            </div>

            {/* Ingredients preview */}
            <div>
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Ingredients</p>
              <div className="space-y-1 max-h-32 overflow-y-auto">
                {selectedRecipe.ingredients.map((ing, i) => (
                  <div key={i} className="flex justify-between text-xs text-gray-600">
                    <span>{ing.foodItem.name}</span>
                    <span className="text-gray-400">{Math.round(ing.quantity * (servings / (selectedRecipe.servings || 1)))}{ing.foodItem.servingUnit}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Add to log button */}
            <Button
              onClick={handleLog}
              disabled={logging}
              className="w-full bg-[#2F5D50] hover:bg-[#1F3D35] text-white font-semibold rounded-[16px] py-3"
            >
              {logging ? (
                <span className="flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" />Logging…</span>
              ) : (
                <span className="flex items-center gap-2"><Plus className="w-4 h-4" />Add to {mealTypeOptions.find((o) => o.key === mealType)?.label}</span>
              )}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ─── Main screen ──────────────────────────────────────────────────────────────

export function MealPlanner() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { userProfile, meals, mealPlans, mealPlansLoading, addMeal, updateMeal, removeMeal, addRecipe, addMealPlan, removeMealPlan, recipes, recipesLoading } = useApp();
  const { user } = useAuth();

  const [selectedDate, setSelectedDate]       = useState<Date>(() => startOfDay(new Date()));
  const [selectedStyle, setSelectedStyle]     = useState<MealPlanStyle | null>(null);
  const [customNote, setCustomNote]           = useState('');
  const [lockedMealTypes, setLockedMealTypes] = useState<Set<string>>(new Set());
  const [generatedPlan, setGeneratedPlan]     = useState<Omit<MealPlan, 'id'> | null>(null);
  const [proteinShakes, setProteinShakes]     = useState<ProteinShake[] | null>(null);
  const [shakesLoading, setShakesLoading]     = useState(false);
  const [shakesOpen, setShakesOpen]           = useState(false);
  const [generating, setGenerating]           = useState(false);
  const [saving, setSaving]                   = useState(false);
  const [deletingId, setDeletingId]           = useState<string | null>(null);
  const [shoppingPlan, setShoppingPlan]       = useState<Omit<MealPlan, 'id'> | MealPlan | null>(null);
  const [showSourcesModal, setShowSourcesModal] = useState(false);
  const [swappingSection, setSwappingSection] = useState<SectionKey | null>(null);
  const [editingMeal, setEditingMeal]         = useState<Meal | null>(null);
  const [editType, setEditType]               = useState<Meal['type']>('snack');
  const [editQuantity, setEditQuantity]       = useState('');
  const [editName, setEditName]               = useState('');
  const [editUnit, setEditUnit]               = useState('');
  const [editCalories, setEditCalories]       = useState('');
  const [editProtein, setEditProtein]         = useState('');
  const [editCarbs, setEditCarbs]             = useState('');
  const [editFat, setEditFat]                 = useState('');
  const [savingMealEdit, setSavingMealEdit]   = useState(false);
  const [removingMealId, setRemovingMealId]   = useState<string | null>(null);
  const [convertOpen, setConvertOpen]         = useState(false);
  const [convertMealType, setConvertMealType] = useState<Meal['type']>('snack');
  const [recipeName, setRecipeName]           = useState('');
  const [recipeServings, setRecipeServings]   = useState('1');
  const [selectedMealIds, setSelectedMealIds] = useState<string[]>([]);
  const [creatingRecipe, setCreatingRecipe]   = useState(false);
  const [recipePickerOpen, setRecipePickerOpen]       = useState(false);
  const [recipePickerMealType, setRecipePickerMealType] = useState<PickerMealType>('lunch');
  const [customNoteOpen, setCustomNoteOpen]   = useState(false);
  const [expandedMealCards, setExpandedMealCards] = useState<Set<string>>(new Set());

  // Use My Kitchen
  const [kitchenOpen, setKitchenOpen]         = useState(false);
  const [kitchenStep, setKitchenStep]         = useState<'intro' | 'capture'>('intro');
  const [kitchenPhotos, setKitchenPhotos]     = useState<File[]>([]);
  const [analyzingKitchen, setAnalyzingKitchen] = useState(false);
  const [saveRecipeData, setSaveRecipeData] = useState<{ meal: MealPlanItem; mealType: Meal['type'] } | null>(null);
  const [saveRecipePhotoFiles, setSaveRecipePhotoFiles] = useState<File[]>([]);
  const [saveRecipeName, setSaveRecipeName] = useState('');
  const [saveRecipeServings, setSaveRecipeServings] = useState(1);
  const [saveRecipeSaving, setSaveRecipeSaving] = useState(false);

  const toggleMealCard = (key: string) => {
    setExpandedMealCards((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  // Auto-trigger generation when navigated from Log screen
  useEffect(() => {
    if (searchParams.get('generate') === 'true' && userProfile && !generating) {
      handleGenerate('balanced');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userProfile]);

  if (!userProfile) return null;

  const plansForDate = useMemo(
    () => mealPlans.filter((p) => isSameDay(new Date(p.date), selectedDate)),
    [mealPlans, selectedDate]
  );

  const navigateDate = (delta: number) => {
    setSelectedDate((prev) => {
      const next = new Date(prev);
      next.setDate(next.getDate() + delta);
      return next;
    });
    setGeneratedPlan(null);
    setSelectedStyle(null);
    setLockedMealTypes(new Set());
  };

  // ── Full plan generation ──
  // Auto-lock any meal types that already have logged food
  const handleGenerate = async (style: MealPlanStyle) => {
    const autoLocked = (['breakfast', 'lunch', 'dinner', 'snack'] as const)
      .filter((t) => (loggedByType[t]?.length ?? 0) > 0);
    setLockedMealTypes(new Set(autoLocked));
    setSelectedStyle(style);
    setGeneratedPlan(null);
    setGenerating(true);
    try {
      const data = await aiService.generateMealPlan(style, customNote, autoLocked);
      const plan = aiResponseToMealPlan(data, selectedDate);
      setGeneratedPlan(plan);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to generate plan');
      setSelectedStyle(null);
    } finally {
      setGenerating(false);
    }
  };

  const handleGenerateShakes = async () => {
    if (shakesLoading) return;
    setShakesLoading(true);
    setShakesOpen(true);
    try {
      const shakes = await aiService.generateProteinShakes();
      setProteinShakes(shakes);
    } catch {
      toast.error('Failed to generate protein shakes. Please try again.');
      setShakesOpen(false);
    } finally {
      setShakesLoading(false);
    }
  };

  // ── Use My Kitchen: photo intake + AI ingredient extraction ──
  const addKitchenPhotos = (files: FileList | null) => {
    if (!files?.length) return;
    const incoming = Array.from(files);
    const validated: File[] = [];
    for (const f of incoming) {
      if (!f.type.startsWith('image/')) {
        toast.error(`${f.name} isn't an image`);
        continue;
      }
      if (f.size > MAX_KITCHEN_PHOTO_BYTES) {
        toast.error(`${f.name} is larger than 20MB`);
        continue;
      }
      validated.push(f);
    }
    setKitchenPhotos((prev) => {
      const combined = [...prev, ...validated];
      if (combined.length > MAX_KITCHEN_PHOTOS) {
        toast.error(`You can upload up to ${MAX_KITCHEN_PHOTOS} photos`);
      }
      return combined.slice(0, MAX_KITCHEN_PHOTOS);
    });
  };

  const removeKitchenPhoto = (index: number) => {
    setKitchenPhotos((prev) => prev.filter((_, i) => i !== index));
  };

  const closeKitchenModal = () => {
    if (analyzingKitchen) return;
    setKitchenOpen(false);
    setKitchenStep('intro');
    setKitchenPhotos([]);
  };

  const handleAnalyzeKitchen = async () => {
    if (analyzingKitchen || kitchenPhotos.length === 0) return;
    setAnalyzingKitchen(true);
    try {
      const normalized = await Promise.all(kitchenPhotos.map(normalizeKitchenPhoto));
      const ingredientList = await aiService.analyzeKitchen(normalized);

      if (!ingredientList || ingredientList.trim() === 'NO_FOOD_DETECTED') {
        toast.error("We couldn't spot any food in those photos. Try a closer shot of your fridge or pantry.");
        return;
      }

      const header = 'MAGIC MACROS — INGREDIENTS I HAVE (prefer these, do not suggest meals that require items not listed here):';
      const kitchenBlock = `${header}\n${ingredientList}`;
      setCustomNote((prev) => {
        const trimmed = prev.trim();
        if (!trimmed) return kitchenBlock;
        if (trimmed.includes(header)) {
          // Replace the existing kitchen block so re-running gives the latest
          return `${trimmed.split(header)[0].trimEnd()}\n\n${kitchenBlock}`.trim();
        }
        return `${trimmed}\n\n${kitchenBlock}`;
      });
      setCustomNoteOpen(true);
      toast.success('Magic Macros added your ingredients to the plan.');
      setKitchenOpen(false);
      setKitchenStep('intro');
      setKitchenPhotos([]);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to analyze photos');
    } finally {
      setAnalyzingKitchen(false);
    }
  };

  // Logged meals for the currently selected date, grouped by type
  const loggedMealsForDate = useMemo(() => {
    return meals.filter((m) => isSameDay(new Date(m.timestamp), selectedDate));
  }, [meals, selectedDate]);

  const loggedByType = useMemo(() => {
    const grouped: Record<string, Meal[]> = { breakfast: [], lunch: [], dinner: [], snack: [] };
    loggedMealsForDate.forEach((m) => {
      if (grouped[m.type]) grouped[m.type].push(m);
    });
    return grouped;
  }, [loggedMealsForDate]);

  const hasLoggedMeals = loggedMealsForDate.length > 0;
  const mealsForConvertType = loggedByType[convertMealType] ?? [];

  const openEditMeal = (meal: Meal) => {
    setEditingMeal(meal);
    setEditType(meal.type);
    setEditQuantity(String(meal.quantity));
    setEditName(meal.foodItem.name);
    setEditUnit(meal.foodItem.servingUnit);
    setEditCalories(String(meal.foodItem.calories));
    setEditProtein(String(meal.foodItem.protein));
    setEditCarbs(String(meal.foodItem.carbs));
    setEditFat(String(meal.foodItem.fat));
  };

  const closeEditMeal = () => {
    setEditingMeal(null);
    setEditQuantity('');
    setEditName('');
    setEditUnit('');
    setEditCalories('');
    setEditProtein('');
    setEditCarbs('');
    setEditFat('');
  };

  const handleSaveMealEdit = async () => {
    if (!editingMeal || !editQuantity || savingMealEdit) return;
    const quantity = Number(editQuantity);
    if (!Number.isFinite(quantity) || quantity <= 0) {
      toast.error('Please enter a valid quantity.');
      return;
    }
    const calories = Number(editCalories);
    const protein = Number(editProtein);
    const carbs = Number(editCarbs);
    const fat = Number(editFat);
    if ([calories, protein, carbs, fat].some((value) => !Number.isFinite(value) || value < 0)) {
      toast.error('Calories and macros must be valid numbers.');
      return;
    }
    if (!editName.trim()) {
      toast.error('Please enter a food name.');
      return;
    }
    if (!editUnit.trim()) {
      toast.error('Please enter a serving unit.');
      return;
    }

    setSavingMealEdit(true);
    try {
      await updateMeal(editingMeal.id, {
        type: editType,
        quantity,
        foodItem: {
          ...editingMeal.foodItem,
          name: editName.trim(),
          servingUnit: editUnit.trim(),
          calories,
          protein,
          carbs,
          fat,
        },
      });
      toast.success('Logged item updated.');
      closeEditMeal();
    } catch {
      toast.error('Failed to update logged item.');
    } finally {
      setSavingMealEdit(false);
    }
  };

  const handleRemoveLoggedMeal = async (meal: Meal) => {
    if (removingMealId === meal.id) return;

    setRemovingMealId(meal.id);
    try {
      await removeMeal(meal.id);
      toast.success('Logged item removed.');
      if (editingMeal?.id === meal.id) {
        closeEditMeal();
      }
    } catch {
      toast.error('Failed to remove logged item.');
    } finally {
      setRemovingMealId(null);
    }
  };

  const toggleMealSelection = (mealId: string, checked: boolean) => {
    setSelectedMealIds((prev) => {
      if (checked) return prev.includes(mealId) ? prev : [...prev, mealId];
      return prev.filter((id) => id !== mealId);
    });
  };

  const openConvertMeals = (mealType: Meal['type']) => {
    const mealsForType = loggedByType[mealType] ?? [];
    if (mealsForType.length === 0) return;
    setConvertMealType(mealType);
    setSelectedMealIds(mealsForType.map((meal) => meal.id));
    const dateLabel = selectedDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    setRecipeName(`${dateLabel} ${mealType} recipe`);
    setRecipeServings('1');
    setConvertOpen(true);
  };

  const closeConvertDialog = () => {
    setConvertOpen(false);
    setSelectedMealIds([]);
    setRecipeName('');
    setRecipeServings('1');
    setConvertMealType('snack');
  };

  const selectedMeals = mealsForConvertType.filter((meal) => selectedMealIds.includes(meal.id));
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

  const handleCreateRecipeFromSnacks = async () => {
    if (!recipeName.trim()) {
      toast.error('Please add a recipe name.');
      return;
    }
    if (selectedMeals.length === 0) {
      toast.error(`Select at least one ${convertMealType} item to include.`);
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
        category: convertMealType === 'snack' ? 'snack' : convertMealType,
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
      toast.success(`Recipe created! Opening editor to add photos & details…`);
      closeConvertDialog();
      // Navigate to recipe editor so user can add photos, description, instructions
      navigate(`/profile?tab=recipes&editRecipe=${created.id}`);
    } catch {
      toast.error(`Failed to create recipe from selected ${convertMealType} items.`);
    } finally {
      setCreatingRecipe(false);
    }
  };

  // ── Single-section swap ──
  const handleSwapSection = async (section: SectionKey, instructions: string) => {
    if (!generatedPlan) return;
    setSwappingSection(section);
    try {
      const newMeal = await aiService.regenerateMealSection(
        section,
        serializePlan(generatedPlan),
        instructions
      );
      const item = aiMealToMealPlanItem(newMeal);
      let updated = { ...generatedPlan };
      if (section === 'breakfast') updated = { ...updated, breakfast: item };
      else if (section === 'lunch') updated = { ...updated, lunch: item };
      else if (section === 'dinner') updated = { ...updated, dinner: item };
      else if (section === 'snack_0') updated = { ...updated, snacks: [item, generatedPlan.snacks[1]] };
      else if (section === 'snack_1') updated = { ...updated, snacks: [generatedPlan.snacks[0], item] };
      if (updated.mealStructure?.length) {
        updated = {
          ...updated,
          mealStructure: updated.mealStructure.map((entry) => {
            if (section === 'breakfast' && (entry.key === 'breakfast' || entry.key === 'breakfast_1')) return { ...entry, meal: item };
            if (section === 'lunch' && (entry.key === 'lunch' || entry.key === 'lunch_1')) return { ...entry, meal: item };
            if (section === 'dinner' && (entry.key === 'dinner' || entry.key === 'dinner_1')) return { ...entry, meal: item };
            if (section === 'snack_0' && (entry.key === 'snack_0' || entry.key === 'snack_1')) return { ...entry, meal: item };
            if (section === 'snack_1' && (entry.key === 'snack_1' || entry.key === 'snack_2')) return { ...entry, meal: item };
            return entry;
          }),
        };
      }
      setGeneratedPlan(recalcTotals(updated));
      toast.success(`${section.replace('_', ' ')} swapped!`);
    } catch {
      toast.error('Failed to swap meal. Try again.');
    } finally {
      setSwappingSection(null);
    }
  };

  // ── Save ──
  const handleSavePlan = async () => {
    if (!generatedPlan || saving) return;
    setSaving(true);
    try {
      // Log all generated meals as individual food items so they appear as logged/locked
      const sections = generatedPlan.mealStructure?.length
        ? generatedPlan.mealStructure
        : [
            { key: 'breakfast', mealType: 'breakfast' as const, label: 'Breakfast', meal: generatedPlan.breakfast },
            { key: 'lunch', mealType: 'lunch' as const, label: 'Lunch', meal: generatedPlan.lunch },
            { key: 'dinner', mealType: 'dinner' as const, label: 'Dinner', meal: generatedPlan.dinner },
            ...generatedPlan.snacks.map((meal, i) => ({ key: `snack_${i + 1}`, mealType: 'snack' as const, label: `Snack ${i + 1}`, meal })),
          ];

      const logPromises: Promise<void>[] = [];
      for (const section of sections) {
        // Skip sections that are already logged (locked slots won't be in generatedPlan.mealStructure)
        const mealType = section.mealType;
        for (const { foodItem, quantity } of section.meal.ingredients) {
          logPromises.push(
            addMeal({
              type: mealType,
              foodItem: {
                id: foodItem.id || `plan-${mealType}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                name: foodItem.name,
                calories: foodItem.calories,
                protein: foodItem.protein,
                carbs: foodItem.carbs,
                fat: foodItem.fat,
                fiber: foodItem.fiber ?? 0,
                sugar: foodItem.sugar ?? 0,
                sodium: foodItem.sodium ?? 0,
                servingSize: foodItem.servingSize || quantity || 1,
                servingUnit: foodItem.servingUnit || 'serving',
              },
              quantity: quantity || 1,
              timestamp: new Date(selectedDate),
            }).then(() => {})
          );
        }
      }
      await Promise.all(logPromises);
      // Also save as a plan for reference
      await addMealPlan(generatedPlan);
      toast.success('Plan saved and meals logged!');
      setGeneratedPlan(null);
      setSelectedStyle(null);
    } catch {
      toast.error('Failed to save meal plan.');
    } finally {
      setSaving(false);
    }
  };

  // ── Delete ──
  const handleDeletePlan = async (planId: string) => {
    setDeletingId(planId);
    try {
      await removeMealPlan(planId);
      toast.success('Meal plan deleted');
    } catch {
      toast.error('Failed to delete meal plan');
    } finally {
      setDeletingId(null);
    }
  };

  // ── Open saved ──
  const handleOpenSavedPlan = (plan: MealPlan) => {
    const { id: _id, ...planWithoutId } = plan;
    setGeneratedPlan(planWithoutId);
    setSelectedStyle(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const logShake = async (shake: ProteinShake) => {
    const mealType = (shake.timing.toLowerCase() as 'breakfast' | 'lunch' | 'dinner' | 'snack');
    await addMeal({
      type: mealType,
      foodItem: {
        id: `shake-${shake.timing.toLowerCase()}-${Date.now()}`,
        name: shake.name,
        calories: Math.round(shake.calories),
        protein: Math.round(shake.protein * 10) / 10,
        carbs:   Math.round(shake.carbs   * 10) / 10,
        fat:     Math.round(shake.fat     * 10) / 10,
        fiber: 0,
        sugar: 0,
        sodium: 0,
        servingSize: 1,
        servingUnit: 'serving',
      },
      quantity: 1,
      timestamp: new Date(selectedDate),
    });
    toast.success(`${shake.name} logged to ${mealType}!`);
  };

  const logPlannedMeal = async (
    meal: MealPlanItem,
    mealType: 'breakfast' | 'lunch' | 'dinner' | 'snack'
  ) => {
    const mealsToLog = meal.ingredients.map(({ foodItem, quantity }, index) => ({
      type: mealType,
      foodItem: {
        id: foodItem.id || `planned-${mealType}-${Date.now()}-${index}`,
        name: foodItem.name,
        calories: foodItem.calories,
        protein: foodItem.protein,
        carbs: foodItem.carbs,
        fat: foodItem.fat,
        fiber: foodItem.fiber ?? 0,
        sugar: foodItem.sugar ?? 0,
        sodium: foodItem.sodium ?? 0,
        servingSize: foodItem.servingSize || quantity || 1,
        servingUnit: foodItem.servingUnit || 'serving',
      },
      quantity: quantity || 1,
      timestamp: new Date(selectedDate),
    }));
    await Promise.all(mealsToLog.map((item) => addMeal(item)));
    toast.success(`${meal.name} logged to ${mealType}!`);
  };

  const logRecipeToMeals = async (recipe: Recipe, mealType: PickerMealType, servings: number) => {
    const scale = servings / (recipe.servings || 1);
    const mealsToLog = recipe.ingredients.map(({ foodItem, quantity }, index) => ({
      type: mealType,
      foodItem: {
        id: foodItem.id || `recipe-${recipe.id}-${index}`,
        name: foodItem.name,
        calories: foodItem.calories,
        protein: foodItem.protein,
        carbs: foodItem.carbs,
        fat: foodItem.fat,
        fiber: foodItem.fiber ?? 0,
        sugar: foodItem.sugar ?? 0,
        sodium: foodItem.sodium ?? 0,
        servingSize: foodItem.servingSize || quantity || 1,
        servingUnit: foodItem.servingUnit || 'g',
      },
      quantity: Math.round(quantity * scale),
      timestamp: new Date(selectedDate),
    }));
    await Promise.all(mealsToLog.map((item) => addMeal(item)));
    toast.success(`${recipe.name} logged to ${mealType}!`);
  };

  const openSaveRecipeDialog = (meal: MealPlanItem, mealType: Meal['type']) => {
    setSaveRecipeData({ meal, mealType });
    setSaveRecipeName(`${meal.name} (${mealType})`);
    setSaveRecipeServings(1);
    setSaveRecipePhotoFiles([]);
  };

  const handleSaveRecipeConfirm = async () => {
    if (!saveRecipeData || saveRecipeSaving) return;
    setSaveRecipeSaving(true);
    try {
      const { meal } = saveRecipeData;
      const created = await addRecipe({
        name: saveRecipeName,
        ingredients: meal.ingredients.map((ingredient) => ({
          foodItem: ingredient.foodItem,
          quantity: ingredient.quantity,
        })),
        servings: saveRecipeServings,
        totalNutrition: meal.nutrition,
        perServingNutrition: {
          calories: Math.round(meal.nutrition.calories / saveRecipeServings),
          protein: Math.round(meal.nutrition.protein / saveRecipeServings),
          carbs: Math.round(meal.nutrition.carbs / saveRecipeServings),
          fat: Math.round(meal.nutrition.fat / saveRecipeServings),
        },
      });
      if (saveRecipePhotoFiles.length > 0) {
        await recipeService.uploadPhotos(created.id, saveRecipePhotoFiles);
      }
      toast.success(`${saveRecipeName} saved to recipes!`);
      setSaveRecipeData(null);
    } catch {
      toast.error('Failed to save recipe.');
    } finally {
      setSaveRecipeSaving(false);
    }
  };

  return (
    <div className="pb-32 px-5 pt-10 bg-[#FAFAFA] min-h-screen">
      <div className="max-w-sm md:max-w-[640px] mx-auto space-y-5">

        {/* Header — minimal */}
        <div className="flex items-center gap-3">
          <div className="flex-1 min-w-0">
            <h1 className="text-[28px] font-black text-[#1A1A1A] tracking-tight leading-none">Meal Planner</h1>
            <p className="text-[#ADADAD] text-[13px] font-medium mt-1">Your daily nutrition, simplified</p>
          </div>
          <Link
            to="/settings"
            className="flex-shrink-0 w-10 h-10 rounded-full flex items-center justify-center bg-[#2F5D50] shadow-md active:scale-95 transition-transform"
            aria-label="Profile"
          >
            {user?.firstName ? (
              <span className="text-white font-bold text-[13px]">
                {(user.firstName[0] + (user.lastName?.[0] ?? '')).toUpperCase()}
              </span>
            ) : (
              <ChefHat className="w-4 h-4 text-white" />
            )}
          </Link>
        </div>

        {/* Date navigator */}
        <div className="bg-white/80 backdrop-blur-xl rounded-[20px] shadow-[0_2px_24px_rgba(0,0,0,0.06)] flex items-center justify-between px-4 py-2.5" style={{ border: '1px solid rgba(0,0,0,0.06)' }}>
          <button
            onClick={() => navigateDate(-1)}
            className="p-2 rounded-full hover:bg-[#EDE6DF] text-gray-500 hover:text-gray-900 transition-colors"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            onClick={() => { setSelectedDate(startOfDay(new Date())); setGeneratedPlan(null); setSelectedStyle(null); }}
            className="flex flex-col items-center"
          >
            <span className="text-base font-bold text-gray-900">{formatDateLabel(selectedDate)}</span>
            <span className="text-xs text-gray-400">
              {selectedDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
            </span>
          </button>
          <button
            onClick={() => navigateDate(1)}
            className="p-2 rounded-full hover:bg-[#EDE6DF] text-gray-500 hover:text-gray-900 transition-colors"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>

        {/* Daily macro targets with progress */}
        {(() => {
          const loggedTotals = loggedMealsForDate.reduce(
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
          const macros = [
            { label: 'Cal', current: Math.round(loggedTotals.calories), target: userProfile.dailyCalories, color: '#1A1A1A', barColor: '#1A1A1A' },
            { label: 'Protein', current: Math.round(loggedTotals.protein), target: userProfile.macros.protein, color: '#2F5D50', barColor: '#2F5D50', unit: 'g' },
            { label: 'Carbs', current: Math.round(loggedTotals.carbs), target: userProfile.macros.carbs, color: '#B06A4E', barColor: '#B06A4E', unit: 'g' },
            { label: 'Fat', current: Math.round(loggedTotals.fat), target: userProfile.macros.fat, color: '#8A9A5B', barColor: '#8A9A5B', unit: 'g' },
            { label: 'Fiber', current: Math.round(loggedTotals.fiber), target: userProfile.macros.fiber, color: '#8A6B3F', barColor: '#8A6B3F', unit: 'g' },
          ];
          return (
            <div className="bg-white/80 backdrop-blur-xl rounded-[24px] p-5 shadow-[0_2px_24px_rgba(0,0,0,0.08)]" style={{ border: '1px solid rgba(0,0,0,0.06)' }}>
              {/* Calorie hero */}
              <div className="flex items-center justify-between mb-5">
                <div>
                  <div className="text-[11px] font-black text-[#ADADAD] uppercase tracking-[0.12em] mb-2">Calories</div>
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-[36px] font-black text-[#1A1A1A] leading-none tabular-nums tracking-tight">{macros[0].current}</span>
                    <span className="text-[14px] text-[#ADADAD] font-medium">/ {macros[0].target}</span>
                  </div>
                </div>
                <div className="w-[68px] h-[68px] relative">
                  <svg width={68} height={68} style={{ transform: 'rotate(-90deg)' }}>
                    <circle cx={34} cy={34} r={28} fill="none" stroke="rgba(0,0,0,0.06)" strokeWidth={5} />
                    <motion.circle
                      cx={34} cy={34} r={28}
                      fill="none" stroke="#1A1A1A" strokeWidth={5}
                      strokeLinecap="round"
                      strokeDasharray={2 * Math.PI * 28}
                      initial={{ strokeDashoffset: 2 * Math.PI * 28 }}
                      animate={{ strokeDashoffset: 2 * Math.PI * 28 * (1 - Math.min(1, macros[0].current / macros[0].target)) }}
                      transition={{ type: 'spring', damping: 28, stiffness: 120 }}
                    />
                  </svg>
                  <div className="absolute inset-0 flex items-center justify-center">
                    <span className="text-[13px] font-black text-[#1A1A1A] tabular-nums">{Math.min(100, Math.round((macros[0].current / macros[0].target) * 100))}%</span>
                  </div>
                </div>
              </div>

              {/* Macro row — minimal */}
              <div className="flex gap-2 overflow-x-auto">
                {[
                  { ...macros[1] },
                  { ...macros[2] },
                  { ...macros[3] },
                  { ...macros[4] },
                ].map((m, i) => {
                  const pct = Math.min(100, Math.round((m.current / m.target) * 100));
                  return (
                    <motion.div
                      key={m.label}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ type: 'spring', damping: 22, stiffness: 320, delay: 0.1 + i * 0.07 }}
                      className="flex-1 min-w-[64px] rounded-[16px] py-3 px-2 flex flex-col items-center gap-2 bg-black/[0.03]"
                    >
                      <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#ADADAD]">{m.label}</span>
                      <span className="text-[20px] font-black leading-none tracking-tight" style={{ color: m.color }}>{m.current}<span className="text-[12px] font-semibold text-[#ADADAD]">{m.unit}</span></span>
                      <div className="w-full h-[3px] rounded-full overflow-hidden bg-black/[0.06]">
                        <motion.div
                          className="h-full rounded-full origin-left"
                          style={{ backgroundColor: m.color }}
                          initial={{ scaleX: 0 }}
                          animate={{ scaleX: pct / 100 }}
                          transition={{ type: 'spring', damping: 28, stiffness: 180, delay: 0.15 + i * 0.07 }}
                        />
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </div>
          );
        })()}

        {/* Magic Macros (kitchen photos) + Custom instructions + Generate */}
        <div className="space-y-3">
          <motion.button
            whileTap={{ scale: 0.97 }}
            onClick={() => {
              setKitchenPhotos([]);
              setKitchenStep('intro');
              setKitchenOpen(true);
            }}
            disabled={analyzingKitchen}
            className="relative w-full flex items-center gap-3 rounded-[16px] px-4 py-3.5 text-left overflow-hidden text-white disabled:opacity-70 shadow-[0_4px_24px_rgba(180,140,40,0.25)]"
            style={{
              background: 'linear-gradient(135deg, #B8860B 0%, #2F5D50 50%, #B8860B 100%)',
              backgroundSize: '200% 200%',
            }}
          >
            <span className="flex items-center justify-center w-9 h-9 rounded-[12px] bg-white/15 backdrop-blur-sm flex-shrink-0">
              {analyzingKitchen
                ? <Loader2 className="w-4 h-4 animate-spin" />
                : <Wand2 className="w-4 h-4" />}
            </span>
            <span className="flex-1 min-w-0">
              <span className="block text-[14px] font-bold">
                {analyzingKitchen ? 'Analyzing your kitchen…' : 'Magic Macros'}
              </span>
              <span className="block text-[11px] text-white/80 truncate">
                Snap your fridge, pantry, or counter — we'll plan around what you have
              </span>
            </span>
            <ChevronRight className="w-4 h-4 text-white/80 flex-shrink-0" />
          </motion.button>

          <button
            onClick={() => setCustomNoteOpen((o) => !o)}
            className="w-full flex items-center justify-between bg-white/60 backdrop-blur-sm rounded-[16px] px-4 py-3 text-left transition-all active:bg-black/[0.02]"
            style={{ border: '1px solid rgba(0,0,0,0.06)' }}
          >
            <span className="text-[11px] font-bold text-[#ADADAD] uppercase tracking-[0.1em]">Custom Instructions</span>
            <ChevronRight className={`w-4 h-4 text-[#ADADAD] transition-transform ${customNoteOpen ? 'rotate-90' : ''}`} />
          </button>
          {customNoteOpen && (
            <div className="bg-white/60 backdrop-blur-sm rounded-[16px] px-4 py-3 -mt-1" style={{ border: '1px solid rgba(0,0,0,0.06)' }}>
              <textarea
                value={customNote}
                onChange={(e) => setCustomNote(e.target.value)}
                placeholder="e.g. No gluten, Mediterranean-style, avoid dairy, quick to prep…"
                rows={2}
                className="w-full bg-black/[0.03] rounded-[12px] px-3 py-2.5 text-[13px] text-[#1A1A1A] placeholder:text-[#C4C4C4] resize-none focus:outline-none focus:ring-2 focus:ring-[#1A1A1A]/10 border-0"
              />
            </div>
          )}
          <motion.button
            whileTap={{ scale: 0.96 }}
            onClick={() => handleGenerate('balanced')}
            disabled={generating || !!swappingSection}
            className="w-full flex items-center justify-center gap-2 py-3.5 rounded-full bg-[#1A1A1A] text-white font-bold text-[13px] tracking-wide disabled:opacity-60 transition-all shadow-[0_4px_20px_rgba(0,0,0,0.2)]"
          >
            {generating
              ? <><Loader2 className="w-4 h-4 animate-spin" />Generating…</>
              : <><Sparkles className="w-4 h-4" />Generate Plan</>
            }
          </motion.button>
        </div>

        {/* ── Meal Slots ── */}
        {(() => {
          const mealPrefs = userProfile.mealPreferences ?? { breakfast: 1, lunch: 1, dinner: 1, snacks: 1 };
          const emojiByType: Record<string, string> = { breakfast: '🌅', lunch: '☀️', dinner: '🌙', snack: '🍪' };
          const colorByType: Record<string, string> = { breakfast: '#B06A4E', lunch: '#7A8F6A', dinner: '#2F5D50', snack: '#8A9A5B' };
          const slots: { key: string; mealType: 'breakfast' | 'lunch' | 'dinner' | 'snack'; label: string }[] = [
            ...Array.from({ length: mealPrefs.breakfast }, (_, i) => ({ key: `breakfast_${i + 1}`, mealType: 'breakfast' as const, label: mealPrefs.breakfast > 1 ? `Breakfast ${i + 1}` : 'Breakfast' })),
            ...Array.from({ length: mealPrefs.lunch }, (_, i) => ({ key: `lunch_${i + 1}`, mealType: 'lunch' as const, label: mealPrefs.lunch > 1 ? `Lunch ${i + 1}` : 'Lunch' })),
            ...Array.from({ length: mealPrefs.dinner }, (_, i) => ({ key: `dinner_${i + 1}`, mealType: 'dinner' as const, label: mealPrefs.dinner > 1 ? `Dinner ${i + 1}` : 'Dinner' })),
            ...Array.from({ length: mealPrefs.snacks }, (_, i) => ({ key: `snack_${i + 1}`, mealType: 'snack' as const, label: mealPrefs.snacks > 1 ? `Snack ${i + 1}` : 'Snack' })),
          ];

          // Match each slot to its state
          const generatedSections = generatedPlan?.mealStructure ?? [];

          return (
            <div className="space-y-3">
              {slots.map((slot, slotIndex) => {
                // Distribute logged items across multiple slots of the same type (e.g. snack_1, snack_2)
                const slotsOfType = slots.filter((s) => s.mealType === slot.mealType);
                const indexWithinType = slotsOfType.findIndex((s) => s.key === slot.key);
                const allLogged = loggedByType[slot.mealType] ?? [];
                let logged: Meal[];
                if (slotsOfType.length <= 1) {
                  logged = allLogged;
                } else {
                  // Split items: each slot gets ceil(total/slotCount) items
                  const perSlot = Math.ceil(allLogged.length / slotsOfType.length);
                  const start = indexWithinType * perSlot;
                  logged = allLogged.slice(start, start + perSlot);
                }
                const hasLogged = logged.length > 0;
                const genSection = generatedSections.find(
                  (s) => s.key === slot.key || s.key === slot.mealType || s.key === `${slot.mealType}_1`
                );
                const isGenerating = generating;

                // ── Generating state: show skeleton with accent strip ──
                if (isGenerating && !hasLogged) {
                  return (
                    <motion.div
                      key={slot.key}
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ type: 'spring', damping: 22, stiffness: 300, delay: slotIndex * 0.06 }}
                      className="bg-white/60 backdrop-blur-sm rounded-[24px] p-5 shadow-[0_2px_24px_rgba(0,0,0,0.06)] animate-pulse"
                      style={{ border: '1px solid rgba(0,0,0,0.04)' }}
                    >
                      <div className="flex items-center gap-3.5 mb-4">
                        <span className="text-2xl">{emojiByType[slot.mealType]}</span>
                        <div>
                          <div className="h-3 bg-black/[0.06] rounded-full w-16 mb-2" />
                          <div className="h-4 bg-black/[0.04] rounded-full w-28" />
                        </div>
                      </div>
                      <div className="space-y-3">
                        {[...Array(3)].map((_, j) => (
                          <div key={j} className="flex justify-between">
                            <div className="h-3 bg-black/[0.04] rounded-full w-1/2" />
                            <div className="h-3 bg-black/[0.04] rounded-full w-14" />
                          </div>
                        ))}
                      </div>
                    </motion.div>
                  );
                }

                // ── Logged/Locked state ──
                if (hasLogged) {
                  const totalNutrition = logged.reduce(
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

                  const logExpanded = expandedMealCards.has(slot.key);
                  return (
                    <div key={slot.key} className="relative bg-white/80 backdrop-blur-xl rounded-[24px] shadow-[0_2px_24px_rgba(0,0,0,0.08)] overflow-hidden" style={{ border: '1px solid rgba(0,0,0,0.06)' }}>
                      {/* Accent — top gradient line */}
                      <div className="h-[3px]" style={{ background: `linear-gradient(90deg, ${colorByType[slot.mealType]}, ${colorByType[slot.mealType]}00)` }} />

                      {/* Collapsible header */}
                      <button
                        type="button"
                        onClick={() => toggleMealCard(slot.key)}
                        className="w-full flex items-center justify-between px-5 py-4 text-left active:bg-black/[0.02] transition-colors"
                      >
                        <div className="flex items-center gap-3.5 min-w-0 flex-1">
                          <span className="text-2xl flex-shrink-0">{emojiByType[slot.mealType]}</span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <h3 className="text-[11px] font-black text-[#ADADAD] uppercase tracking-[0.12em]">{slot.label}</h3>
                              <span className="text-[9px] font-bold text-[#1A1A1A] bg-black/[0.06] px-1.5 py-0.5 rounded-full uppercase tracking-wider">Logged</span>
                            </div>
                            <p className="text-[15px] font-semibold text-[#1A1A1A] mt-0.5 tracking-tight">{logged.length} item{logged.length !== 1 ? 's' : ''}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-3 flex-shrink-0">
                          <div className="text-right">
                            <span className="text-[20px] font-black text-[#1A1A1A] tabular-nums tracking-tight">{Math.round(totalNutrition.calories)}</span>
                            <div className="text-[10px] text-[#ADADAD] font-medium -mt-0.5">kcal</div>
                          </div>
                          <div className="w-7 h-7 rounded-full bg-black/[0.04] flex items-center justify-center">
                            <ChevronDown className={`w-3.5 h-3.5 text-[#ADADAD] transition-transform duration-300 ${logExpanded ? 'rotate-180' : ''}`} />
                          </div>
                        </div>
                      </button>

                      {/* Expandable content */}
                      <AnimatePresence>
                        {logExpanded && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.2 }}
                            className="overflow-hidden"
                          >
                            <div className="px-4 pl-5 pb-0">
                              {/* Ingredient rows */}
                              <div className="space-y-0.5 mb-3">
                                {logged.map((m, idx) => {
                                  const mult = m.quantity / m.foodItem.servingSize;
                                  const isRemoving = removingMealId === m.id;
                                  return (
                                    <div
                                      key={m.id}
                                      role="button"
                                      tabIndex={0}
                                      onClick={(e) => { e.stopPropagation(); openEditMeal(m); }}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter' || e.key === ' ') {
                                          e.preventDefault();
                                          e.stopPropagation();
                                          openEditMeal(m);
                                        }
                                      }}
                                      className={`flex items-center justify-between text-sm group px-3 py-2 rounded-[10px] cursor-pointer ${idx % 2 === 0 ? 'bg-[#F9F7F5]' : ''} ${isRemoving ? 'opacity-40' : ''}`}
                                    >
                                      <span className="text-gray-700 font-medium flex-1 min-w-0 truncate">{m.foodItem.name}</span>
                                      <div className="flex items-center gap-2 flex-shrink-0">
                                        <span className="text-gray-400 text-xs">{m.quantity}{m.foodItem.servingUnit}</span>
                                        <span className="text-gray-500 text-xs font-medium w-12 text-right">{Math.round(m.foodItem.calories * mult)} cal</span>
                                        <button
                                          onClick={(e) => { e.stopPropagation(); openEditMeal(m); }}
                                          className="p-1 text-gray-400 hover:text-[#2F5D50] transition-all"
                                          title="Edit"
                                        >
                                          <Pencil className="w-3 h-3" />
                                        </button>
                                        <button
                                          onClick={(e) => { e.stopPropagation(); handleRemoveLoggedMeal(m); }}
                                          disabled={isRemoving}
                                          className="opacity-0 group-hover:opacity-100 p-1 text-gray-400 hover:text-red-500 transition-all disabled:opacity-40"
                                          title="Remove"
                                        >
                                          <X className="w-3 h-3" />
                                        </button>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                              {/* Macro tiles */}
                              <div className="flex gap-2.5 pb-4">
                                {[
                                  { label: 'Protein', value: Math.round(totalNutrition.protein), color: '#2F5D50' },
                                  { label: 'Carbs', value: Math.round(totalNutrition.carbs), color: '#B06A4E' },
                                  { label: 'Fat', value: Math.round(totalNutrition.fat), color: '#8A9A5B' },
                                ].map((m) => (
                                  <div key={m.label} className="flex-1 rounded-[16px] py-3 text-center bg-black/[0.03]">
                                    <div className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#ADADAD]">{m.label}</div>
                                    <div className="text-[18px] font-black leading-tight tracking-tight mt-0.5" style={{ color: m.color }}>{m.value}<span className="text-[12px] font-semibold text-[#ADADAD]">g</span></div>
                                  </div>
                                ))}
                              </div>
                            </div>

                            {/* Bottom toolbar */}
                            <CardToolbar>
                              <div className="flex items-center gap-1">
                                <button
                                  onClick={(e) => { e.stopPropagation(); openEditMeal(logged[0]); }}
                                  className="text-[12px] font-semibold px-3 py-1.5 rounded-full text-[#ADADAD] hover:text-[#1A1A1A] hover:bg-black/[0.04] transition-all"
                                >
                                  Edit
                                </button>
                                <button
                                  onClick={(e) => { e.stopPropagation(); openConvertMeals(slot.mealType); }}
                                  className="text-[12px] font-semibold px-3 py-1.5 rounded-full text-[#ADADAD] hover:text-[#1A1A1A] hover:bg-black/[0.04] transition-all"
                                >
                                  Save Recipe
                                </button>
                              </div>
                              <button
                                onClick={async (e) => {
                                  e.stopPropagation();
                                  await Promise.all(logged.map((m) => handleRemoveLoggedMeal(m)));
                                }}
                                className="text-[12px] font-semibold px-3 py-1.5 rounded-full text-red-400 hover:text-red-600 hover:bg-red-50 transition-all"
                              >
                                Clear
                              </button>
                            </CardToolbar>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                }

                // ── Generated state ──
                if (genSection && !isGenerating) {
                  const swapKey: SectionKey | null =
                    slot.key === 'breakfast_1' || slot.key === 'breakfast' ? 'breakfast'
                      : slot.key === 'lunch_1' || slot.key === 'lunch' ? 'lunch'
                      : slot.key === 'dinner_1' || slot.key === 'dinner' ? 'dinner'
                      : slot.key === 'snack_1' ? 'snack_0'
                      : slot.key === 'snack_2' ? 'snack_1'
                      : null;
                  const logType = slot.mealType;
                  return (
                    <MealCard
                      key={slot.key}
                      title={slot.label}
                      emoji={emojiByType[slot.mealType]}
                      meal={genSection.meal}
                      color={colorByType[slot.mealType]}
                      mealType={slot.mealType}
                      isExpanded={expandedMealCards.has(slot.key)}
                      onToggle={() => toggleMealCard(slot.key)}
                      onSwap={swapKey ? async (inst) => handleSwapSection(swapKey, inst) : undefined}
                      onLog={() => logPlannedMeal(genSection.meal, logType)}
                      onSaveRecipe={() => openSaveRecipeDialog(genSection.meal, logType)}
                    />
                  );
                }

                // ── Empty state with structured placeholder ──
                return (
                  <motion.div
                    key={slot.key}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ type: 'spring', damping: 24, stiffness: 320, delay: slotIndex * 0.04 }}
                    className="rounded-[24px] overflow-hidden"
                    style={{ border: '1px dashed rgba(0,0,0,0.1)', backgroundColor: 'rgba(255,255,255,0.5)' }}
                  >
                    <div className="px-5 py-4 flex items-center gap-3.5">
                      <span className="text-2xl opacity-30">{emojiByType[slot.mealType]}</span>
                      <div className="flex-1 min-w-0">
                        <h3 className="text-[11px] font-black text-[#CDCDCD] uppercase tracking-[0.12em]">{slot.label}</h3>
                        <p className="text-[13px] text-[#CDCDCD] font-medium mt-0.5 tracking-tight">Tap Generate or add a recipe</p>
                      </div>
                      <motion.button
                        whileTap={{ scale: 0.95 }}
                        onClick={() => {
                          setRecipePickerMealType(slot.mealType);
                          setRecipePickerOpen(true);
                        }}
                        className="text-[12px] font-bold px-4 py-2 rounded-full bg-black/[0.04] text-[#ADADAD] hover:bg-black/[0.08] hover:text-[#1A1A1A] transition-all"
                      >
                        + Add
                      </motion.button>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          );
        })()}

        {/* Generated plan action buttons */}
        {generatedPlan && !generating && (() => {
          // Combine generated plan totals with logged meal totals for a full-day summary
          const loggedTotals = loggedMealsForDate.reduce(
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
          const plannedTotal = {
            calories: generatedPlan.totalNutrition.calories + loggedTotals.calories,
            protein: generatedPlan.totalNutrition.protein + loggedTotals.protein,
            carbs: generatedPlan.totalNutrition.carbs + loggedTotals.carbs,
            fat: generatedPlan.totalNutrition.fat + loggedTotals.fat,
            fiber: generatedPlan.totalNutrition.fiber + loggedTotals.fiber,
          };

          return (
          <div className="space-y-3">
            {/* Nutrition summary */}
            <div className="bg-gradient-to-br from-[#2F5D50]/10 to-transparent rounded-[20px] p-5 border border-[#2F5D50]/20 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#2F5D50]" />
                  <h3 className="text-sm font-bold text-gray-900">{generatedPlan.name}</h3>
                </div>
                <button
                  onClick={() => setShoppingPlan(generatedPlan)}
                  className="flex items-center gap-1.5 text-xs font-semibold text-[#2F5D50] bg-[#2F5D50]/10 hover:bg-[#2F5D50]/20 px-3 py-1.5 rounded-full transition-all"
                >
                  <ShoppingCart className="w-3.5 h-3.5" />
                  Shopping List
                </button>
              </div>
              <p className="text-[10px] text-gray-400 uppercase tracking-wide mb-2">Full Day Total (logged + planned)</p>
              <div className="grid grid-cols-4 gap-2 text-center">
                {[
                  { label: 'Cal', value: Math.round(plannedTotal.calories), color: 'text-gray-900' },
                  { label: 'Protein', value: `${Math.round(plannedTotal.protein)}g`, color: 'text-[#2F5D50]' },
                  { label: 'Carbs', value: `${Math.round(plannedTotal.carbs)}g`, color: 'text-[#B06A4E]' },
                  { label: 'Fat', value: `${Math.round(plannedTotal.fat)}g`, color: 'text-[#8A9A5B]' },
                ].map(({ label, value, color }) => (
                  <div key={label}>
                    <div className={`text-lg font-bold ${color}`}>{value}</div>
                    <div className="text-[10px] text-gray-500">{label}</div>
                  </div>
                ))}
              </div>
              <div className="mt-3 pt-3 border-t border-[#2F5D50]/10">
                <p className="text-xs text-gray-500 text-center">
                  Target: {userProfile.dailyCalories} kcal · {userProfile.macros.protein}g P · {userProfile.macros.carbs}g C · {userProfile.macros.fat}g F
                </p>
              </div>
              <div className="mt-3 pt-3 border-t border-[#2F5D50]/10">
                <button
                  onClick={() => setShowSourcesModal(true)}
                  className="w-full flex items-center justify-center gap-2 text-xs text-[#2F5D50] font-semibold hover:underline py-1"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  View Sources & Medical Disclaimer
                </button>
                <p className="mt-2 text-[11px] text-gray-500 text-center leading-relaxed">
                  AI-generated meal plans are for informational purposes only and do not constitute medical or dietary advice.
                </p>
              </div>
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => { setGeneratedPlan(null); setSelectedStyle(null); setLockedMealTypes(new Set()); }}
                className="flex-1 border border-[#EDE6DF] bg-[#FFFFFF] text-gray-600 font-semibold py-3 rounded-[16px] hover:bg-[#EDE6DF] text-sm"
              >
                Start Over
              </button>
              <button
                onClick={handleSavePlan}
                disabled={saving}
                className="flex-1 bg-[#2F5D50] hover:bg-[#1F3D35] text-white font-semibold py-3 rounded-[16px] shadow-lg disabled:opacity-60 text-sm"
              >
                {saving ? 'Saving…' : 'Save Plan'}
              </button>
            </div>
          </div>
          );
        })()}

        {/* ── Protein Shakes Panel ── */}
        {shakesOpen && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-3"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Beaker className="w-4 h-4 text-[#2F5D50]" />
                <h2 className="text-base font-bold text-gray-900">Protein Shakes</h2>
              </div>
              <button onClick={() => setShakesOpen(false)} className="p-1 text-gray-400 hover:text-gray-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            {shakesLoading ? (
              <div className="space-y-3">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="bg-[#FFFFFF] rounded-[16px] border border-[#EDE6DF] p-4 animate-pulse">
                    <div className="h-4 bg-gray-200 rounded w-2/3 mb-2" />
                    <div className="h-3 bg-gray-100 rounded w-1/2" />
                  </div>
                ))}
              </div>
            ) : proteinShakes ? (
              <div className="space-y-3">
                {proteinShakes.map((shake, i) => {
                  const timingEmoji: Record<string, string> = {
                    Breakfast: '🌅',
                    Lunch: '☀️',
                    Dinner: '🌙',
                    Snack: '⚡',
                  };
                  return (
                    <div key={i} className="bg-[#FFFFFF] rounded-[20px] border border-[#EDE6DF] overflow-hidden">
                      <div className="px-4 pt-4 pb-2">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-base">{timingEmoji[shake.timing] || '🥤'}</span>
                          <span className="text-xs font-semibold text-[#2F5D50] uppercase tracking-wide">{shake.timing}</span>
                        </div>
                        <p className="font-bold text-gray-900 text-sm">{shake.name}</p>
                        <p className="text-xs text-gray-500 mt-0.5">{shake.description}</p>
                      </div>
                      <div className="px-4 pb-2">
                        <div className="flex gap-3 text-xs">
                          <span className="font-bold text-gray-900">{Math.round(shake.calories)} cal</span>
                          <span className="text-[#2F5D50] font-medium">P: {Math.round(shake.protein)}g</span>
                          <span className="text-[#B06A4E] font-medium">C: {Math.round(shake.carbs)}g</span>
                          <span className="text-[#8A9A5B] font-medium">F: {Math.round(shake.fat)}g</span>
                        </div>
                      </div>
                      <div className="px-4 pb-3">
                        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1.5">Ingredients</p>
                        <div className="flex flex-wrap gap-1.5">
                          {shake.ingredients.map((ing, j) => (
                            <span key={j} className="text-xs bg-[#EDE6DF] text-gray-700 rounded-full px-2.5 py-1">
                              {ing.quantity}{ing.unit} {ing.name}
                            </span>
                          ))}
                        </div>
                      </div>
                      <div className="bg-[#EDE6DF]/40 px-4 py-2.5">
                        <p className="text-xs text-gray-600 italic">{shake.instructions}</p>
                      </div>
                      <div className="px-4 py-3 border-t border-[#EDE6DF]">
                        <button
                          onClick={() => logShake(shake)}
                          className="w-full flex items-center justify-center gap-2 py-2.5 rounded-[12px] bg-[#2F5D50] text-white text-sm font-semibold hover:bg-[#1F3D35] transition-colors active:scale-95"
                        >
                          <Check className="w-4 h-4" />
                          Log to {shake.timing}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : null}
          </motion.div>
        )}

        {/* Saved plans for selected date */}
        {mealPlansLoading && (
          <div className="bg-[#FFFFFF] rounded-[20px] p-6 text-center border border-[#EDE6DF] shadow-sm">
            <p className="text-gray-500 text-sm">Loading saved plans…</p>
          </div>
        )}
        {!mealPlansLoading && plansForDate.length > 0 && (
          <div>
            <h2 className="text-sm text-gray-500 uppercase tracking-wide mb-4 flex items-center gap-2">
              <Calendar className="w-4 h-4" />
              {formatDateLabel(selectedDate)}'s Plans ({plansForDate.length})
            </h2>
            <div className="space-y-3">
              {plansForDate.map((plan) => (
                <motion.div
                  key={plan.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="bg-[#FFFFFF] rounded-[20px] p-4 border border-[#EDE6DF] shadow-sm"
                >
                  <div className="flex items-start justify-between mb-3">
                    <div>
                      <h3 className="text-gray-900 font-semibold">{plan.name}</h3>
                      <p className="text-gray-500 text-xs mt-0.5">
                        {new Date(plan.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button onClick={() => handleOpenSavedPlan(plan)} className="text-[#2F5D50] hover:bg-[#2F5D50]/10 p-1.5 rounded-full transition-colors" title="Open plan"><Eye className="w-4 h-4" /></button>
                      <button onClick={() => setShoppingPlan(plan)} className="text-[#2F5D50] hover:bg-[#2F5D50]/10 p-1.5 rounded-full transition-colors" title="Shopping list"><ShoppingCart className="w-4 h-4" /></button>
                      <button onClick={() => handleDeletePlan(plan.id)} disabled={deletingId === plan.id} className="text-gray-400 hover:text-red-500 transition-colors disabled:opacity-40 p-1.5"><Trash2 className="w-4 h-4" /></button>
                    </div>
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {[
                      { label: 'Cal', value: Math.round(plan.totalNutrition.calories), color: 'text-gray-900' },
                      { label: 'P', value: `${Math.round(plan.totalNutrition.protein)}g`, color: 'text-[#2F5D50]' },
                      { label: 'C', value: `${Math.round(plan.totalNutrition.carbs)}g`, color: 'text-[#B06A4E]' },
                      { label: 'F', value: `${Math.round(plan.totalNutrition.fat)}g`, color: 'text-[#8A9A5B]' },
                    ].map(({ label, value, color }) => (
                      <div key={label} className="bg-[#F5F5F5] rounded-[12px] p-2 text-center">
                        <div className={`text-sm font-bold ${color}`}>{value}</div>
                        <div className="text-xs text-gray-500">{label}</div>
                      </div>
                    ))}
                  </div>
                </motion.div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Shopping list modal */}
      <AnimatePresence>
        {shoppingPlan && (
          <ShoppingListModal plan={shoppingPlan} onClose={() => setShoppingPlan(null)} />
        )}
      </AnimatePresence>

      {/* Magic Macros — kitchen photo flow */}
      <AnimatePresence>
        {kitchenOpen && (
          <motion.div
            key="kitchen-backdrop"
            className="fixed inset-0 z-[60] bg-black/50 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={closeKitchenModal}
          >
            <motion.div
              key="kitchen-sheet"
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 30, stiffness: 280 }}
              onClick={(e) => e.stopPropagation()}
              className="absolute inset-x-0 bottom-0 bg-white rounded-t-[28px] flex flex-col overflow-hidden shadow-[0_-10px_40px_rgba(0,0,0,0.25)]"
              style={{ maxHeight: '92vh', paddingBottom: 'env(safe-area-inset-bottom)' }}
            >
              {/* Header */}
              <div className="relative flex items-center justify-between px-5 pt-5 pb-3">
                <div className="absolute left-1/2 -translate-x-1/2 top-2 w-10 h-1 rounded-full bg-black/10" />
                <div className="flex items-center gap-2">
                  <span
                    className="flex items-center justify-center w-8 h-8 rounded-full text-white"
                    style={{ background: 'linear-gradient(135deg, #B8860B 0%, #2F5D50 100%)' }}
                  >
                    <Wand2 className="w-4 h-4" />
                  </span>
                  <span className="text-lg font-bold text-gray-900">Magic Macros</span>
                </div>
                <button
                  onClick={closeKitchenModal}
                  disabled={analyzingKitchen}
                  className="w-9 h-9 rounded-full flex items-center justify-center bg-black/5 hover:bg-black/10 disabled:opacity-40"
                >
                  <X className="w-4 h-4 text-gray-700" />
                </button>
              </div>

              {/* Body */}
              <div className="flex-1 overflow-y-auto px-5 pb-4">
                {kitchenStep === 'intro' ? (
                  <div className="space-y-5">
                    <div
                      className="rounded-[20px] p-5 text-white"
                      style={{ background: 'linear-gradient(135deg, #2F5D50 0%, #7A8F6A 100%)' }}
                    >
                      <div className="flex items-center gap-2 mb-2">
                        <Camera className="w-5 h-5" />
                        <span className="text-sm font-bold uppercase tracking-wide">How it works</span>
                      </div>
                      <p className="text-[15px] leading-snug text-white/95">
                        Take <b>1–5 photos</b> of the food in your kitchen. We'll build an ingredient
                        list and plan meals around what you already have.
                      </p>
                    </div>

                    <div className="space-y-3">
                      {[
                        { n: 1, t: 'Open your fridge, freezer, or pantry', d: 'Wide shot — make sure labels and packaging are readable.' },
                        { n: 2, t: 'Snap 1 to 5 photos', d: 'Produce bowls, the counter, or a spice shelf all work.' },
                        { n: 3, t: 'We turn them into ingredients', d: "You can edit or remove anything before generating a plan." },
                      ].map((s) => (
                        <div key={s.n} className="flex gap-3 items-start">
                          <span
                            className="flex items-center justify-center w-7 h-7 rounded-full text-white text-xs font-bold flex-shrink-0"
                            style={{ background: 'linear-gradient(135deg, #B8860B 0%, #2F5D50 100%)' }}
                          >
                            {s.n}
                          </span>
                          <div className="flex-1 pt-[2px]">
                            <p className="text-sm font-semibold text-gray-900">{s.t}</p>
                            <p className="text-xs text-gray-500 leading-relaxed">{s.d}</p>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="rounded-[16px] bg-[#F5F5F5] border border-[#EDE6DF] p-4">
                      <p className="text-xs text-gray-600 leading-relaxed">
                        <b>Privacy:</b> Photos are sent securely to our AI to identify ingredients and
                        are not stored on your profile. Avoid capturing anything private in frame.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <p className="text-sm text-gray-600 leading-relaxed">
                      Take photos of your <b>fridge, pantry, freezer,</b> or <b>counter</b>.
                      You can add up to {MAX_KITCHEN_PHOTOS}.
                    </p>

                    {kitchenPhotos.length > 0 ? (
                      <div className="grid grid-cols-3 gap-2">
                        {kitchenPhotos.map((file, idx) => (
                          <div key={idx} className="relative aspect-square rounded-[14px] overflow-hidden bg-[#F5F5F5]">
                            <img
                              src={URL.createObjectURL(file)}
                              alt={`Kitchen photo ${idx + 1}`}
                              className="w-full h-full object-cover"
                            />
                            <button
                              onClick={() => removeKitchenPhoto(idx)}
                              disabled={analyzingKitchen}
                              aria-label="Remove photo"
                              className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/60 text-white flex items-center justify-center active:bg-black/80 disabled:opacity-50"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="rounded-[16px] border border-dashed border-[#D8D8D8] bg-[#FAFAFA] p-6 text-center">
                        <Camera className="w-8 h-8 text-[#C4C4C4] mx-auto mb-2" />
                        <p className="text-sm text-gray-500">No photos yet — add one below.</p>
                      </div>
                    )}

                    {kitchenPhotos.length < MAX_KITCHEN_PHOTOS && !analyzingKitchen && (
                      <div className="grid grid-cols-2 gap-2">
                        <label className="flex items-center justify-center gap-2 rounded-[14px] border border-[#EDE6DF] bg-white px-3 py-3 text-sm font-semibold text-[#2F5D50] active:bg-[#F5F5F5] cursor-pointer">
                          <Camera className="w-4 h-4" />
                          Take photo
                          <input
                            type="file"
                            accept="image/*"
                            capture="environment"
                            className="hidden"
                            onChange={(e) => {
                              addKitchenPhotos(e.target.files);
                              e.currentTarget.value = '';
                            }}
                          />
                        </label>
                        <label className="flex items-center justify-center gap-2 rounded-[14px] border border-[#EDE6DF] bg-white px-3 py-3 text-sm font-semibold text-[#2F5D50] active:bg-[#F5F5F5] cursor-pointer">
                          <ImageIcon className="w-4 h-4" />
                          From gallery
                          <input
                            type="file"
                            accept="image/*"
                            multiple
                            className="hidden"
                            onChange={(e) => {
                              addKitchenPhotos(e.target.files);
                              e.currentTarget.value = '';
                            }}
                          />
                        </label>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Sticky CTA */}
              <div className="px-5 pt-3 pb-4 border-t border-black/5 bg-white/95 backdrop-blur-sm">
                {kitchenStep === 'intro' ? (
                  <Button
                    onClick={() => setKitchenStep('capture')}
                    className="w-full h-12 rounded-full text-white font-semibold text-[14px]"
                    style={{ background: 'linear-gradient(135deg, #B8860B 0%, #2F5D50 100%)' }}
                  >
                    <Camera className="w-4 h-4 mr-2" /> I'm ready — let's shoot
                  </Button>
                ) : (
                  <div className="flex gap-3">
                    <Button
                      variant="outline"
                      onClick={() => setKitchenStep('intro')}
                      disabled={analyzingKitchen}
                      className="flex-1 h-12 rounded-full border-[#EDE6DF]"
                    >
                      Back
                    </Button>
                    <Button
                      onClick={handleAnalyzeKitchen}
                      disabled={kitchenPhotos.length === 0 || analyzingKitchen}
                      className="flex-[1.4] h-12 rounded-full text-white font-semibold text-[14px] disabled:opacity-50"
                      style={{ background: 'linear-gradient(135deg, #B8860B 0%, #2F5D50 100%)' }}
                    >
                      {analyzingKitchen ? (
                        <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Analyzing…</>
                      ) : (
                        <><Sparkles className="w-4 h-4 mr-2" />Done — analyze</>
                      )}
                    </Button>
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Sources & Disclaimer modal */}
      <Dialog open={showSourcesModal} onOpenChange={(open) => { if (!open) setShowSourcesModal(false); }}>
        <DialogContent className="bg-white border-gray-200 text-gray-900 max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-[#2F5D50]" />
              Sources & Disclaimer
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div className="space-y-3">
              <div>
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Calorie & Macro Calculations</p>
                <a href="https://pubmed.ncbi.nlm.nih.gov/2305711/" target="_blank" rel="noopener noreferrer" className="text-sm text-[#2F5D50] hover:underline block">
                  Mifflin MD et al. Am J Clin Nutr. 1990;51(2):241-247
                </a>
              </div>
              <div>
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Protein Guidelines</p>
                <a href="https://pubmed.ncbi.nlm.nih.gov/28642676/" target="_blank" rel="noopener noreferrer" className="text-sm text-[#2F5D50] hover:underline block">
                  Jäger R et al. J Int Soc Sports Nutr. 2017;14:20
                </a>
              </div>
              <div>
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Food Composition Data</p>
                <a href="https://fdc.nal.usda.gov/" target="_blank" rel="noopener noreferrer" className="text-sm text-[#2F5D50] hover:underline block">
                  USDA FoodData Central — U.S. Department of Agriculture
                </a>
              </div>
            </div>
            <div className="bg-[#F5F5F5] rounded-2xl p-4">
              <p className="text-xs text-gray-500 leading-relaxed">
                Nutrition values are estimates based on published research and USDA data. AI-generated meal plans are for general informational purposes only and do not constitute medical, dietary, or clinical advice. Consult a healthcare provider or registered dietitian for personalized dietary guidance.
              </p>
            </div>
            <Button
              onClick={() => setShowSourcesModal(false)}
              className="w-full bg-[#2F5D50] hover:bg-[#274E43] text-white font-semibold rounded-[16px] h-11"
            >
              Close
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Recipe picker dialog */}
      {/* Save Recipe Dialog */}
      <Dialog open={!!saveRecipeData} onOpenChange={(open) => { if (!open) setSaveRecipeData(null); }}>
        <DialogContent className="bg-[#FFFFFF] border-[#EDE6DF] text-gray-900 max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold">Save as Recipe</DialogTitle>
          </DialogHeader>
          {saveRecipeData && (
            <div className="space-y-4">
              {/* Recipe name */}
              <div>
                <label className="text-xs text-gray-500 uppercase tracking-wide mb-1.5 block">Recipe Name</label>
                <Input
                  value={saveRecipeName}
                  onChange={(e) => setSaveRecipeName(e.target.value)}
                  className="bg-[#FFFFFF] border-[#EDE6DF] h-11 rounded-[14px]"
                  placeholder="Recipe name"
                />
              </div>

              {/* Servings stepper */}
              <div>
                <label className="text-xs text-gray-500 uppercase tracking-wide mb-1.5 block">Servings</label>
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => setSaveRecipeServings((s) => Math.max(1, s - 1))}
                    className="w-8 h-8 rounded-full border border-[#EDE6DF] flex items-center justify-center text-gray-500 hover:bg-[#F5F5F5]"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-lg font-bold text-gray-900 w-6 text-center">{saveRecipeServings}</span>
                  <button
                    onClick={() => setSaveRecipeServings((s) => s + 1)}
                    className="w-8 h-8 rounded-full border border-[#EDE6DF] flex items-center justify-center text-gray-500 hover:bg-[#F5F5F5]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Ingredients */}
              <div>
                <label className="text-xs text-gray-500 uppercase tracking-wide mb-1.5 block">Ingredients</label>
                <div className="space-y-0.5 max-h-48 overflow-y-auto">
                  {saveRecipeData.meal.ingredients.map((ing, idx) => (
                    <IngredientRow
                      key={idx}
                      name={ing.foodItem.name}
                      quantity={ing.quantity}
                      unit={ing.foodItem.servingUnit}
                      calories={ing.foodItem.calories}
                      index={idx}
                    />
                  ))}
                </div>
              </div>

              {/* Nutrition totals */}
              <div className="grid grid-cols-4 gap-2 text-center text-xs">
                <div className="bg-[#F5F5F5] rounded-[10px] py-2">
                  <p className="text-gray-400">Cal</p>
                  <p className="font-bold text-gray-900">{Math.round(saveRecipeData.meal.nutrition.calories)}</p>
                </div>
                <div className="bg-[#F5F5F5] rounded-[10px] py-2">
                  <p className="text-gray-400">Protein</p>
                  <p className="font-bold text-[#2F5D50]">{Math.round(saveRecipeData.meal.nutrition.protein)}g</p>
                </div>
                <div className="bg-[#F5F5F5] rounded-[10px] py-2">
                  <p className="text-gray-400">Carbs</p>
                  <p className="font-bold text-[#B06A4E]">{Math.round(saveRecipeData.meal.nutrition.carbs)}g</p>
                </div>
                <div className="bg-[#F5F5F5] rounded-[10px] py-2">
                  <p className="text-gray-400">Fat</p>
                  <p className="font-bold text-[#8A9A5B]">{Math.round(saveRecipeData.meal.nutrition.fat)}g</p>
                </div>
              </div>

              {/* Photo upload */}
              <div>
                <label className="text-xs text-gray-500 uppercase tracking-wide mb-1.5 block">Photos (optional)</label>
                {saveRecipePhotoFiles.length > 0 ? (
                  <div className="grid grid-cols-3 gap-2 mb-2">
                    {saveRecipePhotoFiles.map((file, idx) => (
                      <div key={idx} className="relative aspect-square rounded-[12px] overflow-hidden bg-[#F5F5F5]">
                        <img src={URL.createObjectURL(file)} alt="" className="w-full h-full object-cover" />
                        <button
                          onClick={() => setSaveRecipePhotoFiles((prev) => prev.filter((_, i) => i !== idx))}
                          className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/50 text-white flex items-center justify-center"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : null}
                <label className="flex items-center gap-2 text-xs font-medium px-3 py-2.5 rounded-[12px] border border-dashed border-[#EDE6DF] text-gray-400 hover:text-[#2F5D50] hover:border-[#2F5D50]/30 cursor-pointer transition-all">
                  <Camera className="w-4 h-4" />
                  Add photos
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(e) => setSaveRecipePhotoFiles((prev) => [...prev, ...Array.from(e.target.files ?? [])])}
                  />
                </label>
              </div>

              {/* Save button */}
              <Button
                onClick={handleSaveRecipeConfirm}
                disabled={saveRecipeSaving || !saveRecipeName.trim()}
                className="w-full bg-[#2F5D50] hover:bg-[#1F3D35] text-white rounded-[12px] h-11"
              >
                {saveRecipeSaving ? (
                  <><Loader2 className="w-4 h-4 animate-spin mr-2" />Saving…</>
                ) : (
                  <><BookOpen className="w-4 h-4 mr-2" />Save Recipe</>
                )}
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <RecipePickerDialog
        open={recipePickerOpen}
        onClose={() => setRecipePickerOpen(false)}
        recipes={recipes}
        recipesLoading={recipesLoading}
        selectedDate={selectedDate}
        onLogRecipe={logRecipeToMeals}
        defaultMealType={recipePickerMealType}
      />

      <Dialog open={!!editingMeal} onOpenChange={(open) => { if (!open) closeEditMeal(); }}>
        <DialogContent className="bg-[#FFFFFF] border-[#EDE6DF] text-gray-900 max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold">Edit Logged Item</DialogTitle>
          </DialogHeader>
          {editingMeal && (
            <div className="space-y-5">
              <div>
                <label className="text-sm text-gray-500 uppercase tracking-wide mb-2 block">Food Name</label>
                <Input
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="bg-[#FFFFFF] border-[#EDE6DF] h-11 rounded-[14px]"
                  placeholder="Food name"
                />
              </div>
              <div>
                <label className="text-sm text-gray-500 uppercase tracking-wide mb-2 block">Meal Type</label>
                <div className="grid grid-cols-4 gap-2">
                  {(['breakfast', 'lunch', 'dinner', 'snack'] as const).map((type) => (
                    <button
                      key={type}
                      onClick={() => setEditType(type)}
                      className={`py-2 rounded-[20px] font-medium text-sm transition-all shadow-sm ${
                        editType === type
                          ? 'bg-[#2F5D50] text-white'
                          : 'bg-[#FFFFFF] text-gray-900 hover:bg-[#EDE6DF] border border-[#EDE6DF]'
                      }`}
                    >
                      {type}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="text-sm text-gray-500 uppercase tracking-wide mb-2 block">
                  Quantity ({editUnit || editingMeal.foodItem.servingUnit})
                </label>
                <Input
                  type="number"
                  min="0.1"
                  step="0.1"
                  value={editQuantity}
                  onChange={(e) => setEditQuantity(e.target.value)}
                  className="bg-[#FFFFFF] border-[#EDE6DF] text-gray-900 text-lg h-12 rounded-[16px]"
                />
              </div>
              <div>
                <label className="text-sm text-gray-500 uppercase tracking-wide mb-2 block">Serving Unit</label>
                <Input
                  value={editUnit}
                  onChange={(e) => setEditUnit(e.target.value)}
                  className="bg-[#FFFFFF] border-[#EDE6DF] h-11 rounded-[14px]"
                  placeholder="g, oz, serving"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-gray-500 uppercase tracking-wide mb-2 block">Calories</label>
                  <Input type="number" min="0" step="1" value={editCalories} onChange={(e) => setEditCalories(e.target.value)} className="bg-[#FFFFFF] border-[#EDE6DF] h-11 rounded-[14px]" />
                </div>
                <div>
                  <label className="text-xs text-gray-500 uppercase tracking-wide mb-2 block">Protein (g)</label>
                  <Input type="number" min="0" step="0.1" value={editProtein} onChange={(e) => setEditProtein(e.target.value)} className="bg-[#FFFFFF] border-[#EDE6DF] h-11 rounded-[14px]" />
                </div>
                <div>
                  <label className="text-xs text-gray-500 uppercase tracking-wide mb-2 block">Carbs (g)</label>
                  <Input type="number" min="0" step="0.1" value={editCarbs} onChange={(e) => setEditCarbs(e.target.value)} className="bg-[#FFFFFF] border-[#EDE6DF] h-11 rounded-[14px]" />
                </div>
                <div>
                  <label className="text-xs text-gray-500 uppercase tracking-wide mb-2 block">Fat (g)</label>
                  <Input type="number" min="0" step="0.1" value={editFat} onChange={(e) => setEditFat(e.target.value)} className="bg-[#FFFFFF] border-[#EDE6DF] h-11 rounded-[14px]" />
                </div>
              </div>
              <Button
                onClick={handleSaveMealEdit}
                disabled={!editQuantity || !editName.trim() || !editUnit.trim() || savingMealEdit}
                className="w-full h-12 bg-[#2F5D50] hover:bg-[#1F3D35] text-white font-bold rounded-[20px] shadow-lg"
              >
                {savingMealEdit ? 'Saving…' : 'Save Changes'}
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={convertOpen} onOpenChange={(open) => { if (!open) closeConvertDialog(); }}>
        <DialogContent className="bg-[#FFFFFF] border-[#EDE6DF] text-gray-900 max-w-sm max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold">
              Create Recipe from Logged {convertMealType.charAt(0).toUpperCase() + convertMealType.slice(1)}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <label className="text-xs text-gray-500 uppercase tracking-wide mb-2 block">Recipe Name</label>
              <Input
                value={recipeName}
                onChange={(e) => setRecipeName(e.target.value)}
                placeholder={`${convertMealType.charAt(0).toUpperCase() + convertMealType.slice(1)} recipe`}
                className="bg-[#FFFFFF] border-[#EDE6DF] h-11 rounded-[14px]"
              />
            </div>
            <div>
              <label className="text-xs text-gray-500 uppercase tracking-wide mb-2 block">Servings</label>
              <Input
                type="number"
                min="1"
                step="1"
                value={recipeServings}
                onChange={(e) => setRecipeServings(e.target.value)}
                className="bg-[#FFFFFF] border-[#EDE6DF] h-11 rounded-[14px]"
              />
            </div>

            <div>
              <p className="text-xs text-gray-500 uppercase tracking-wide mb-2">
                Select {convertMealType.charAt(0).toUpperCase() + convertMealType.slice(1)} Items
              </p>
              <div className="space-y-2">
                {mealsForConvertType.map((meal) => (
                  <label key={meal.id} className="flex items-center gap-3 bg-[#F5F5F5] rounded-[12px] p-3 border border-[#EDE6DF]">
                    <Checkbox
                      checked={selectedMealIds.includes(meal.id)}
                      onCheckedChange={(checked) => toggleMealSelection(meal.id, !!checked)}
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-gray-900 truncate">{meal.foodItem.name}</p>
                      <p className="text-xs text-gray-500">{meal.quantity}{meal.foodItem.servingUnit}</p>
                    </div>
                    <p className="text-xs font-semibold text-gray-700">
                      {Math.round((meal.foodItem.calories * meal.quantity) / meal.foodItem.servingSize)} cal
                    </p>
                  </label>
                ))}
              </div>
            </div>

            <div className="bg-[#EDE6DF] rounded-[16px] p-4 grid grid-cols-4 gap-2 text-center">
              {[
                { label: 'Cal', value: selectedMealNutrition.calories, unit: '', color: 'text-gray-900' },
                { label: 'P', value: selectedMealNutrition.protein, unit: 'g', color: 'text-[#2F5D50]' },
                { label: 'C', value: selectedMealNutrition.carbs, unit: 'g', color: 'text-[#B06A4E]' },
                { label: 'F', value: selectedMealNutrition.fat, unit: 'g', color: 'text-[#8A9A5B]' },
              ].map(({ label, value, unit, color }) => (
                <div key={label}>
                  <div className={`text-base font-bold ${color}`}>{Math.round(value)}{unit}</div>
                  <div className="text-[11px] text-gray-500">{label}</div>
                </div>
              ))}
            </div>

            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                className="flex-1 rounded-[14px]"
                onClick={closeConvertDialog}
              >
                Cancel
              </Button>
              <Button
                type="button"
                className="flex-1 bg-[#2F5D50] hover:bg-[#1F3D35] text-white rounded-[14px]"
                disabled={creatingRecipe}
                onClick={handleCreateRecipeFromSnacks}
              >
                {creatingRecipe ? 'Saving…' : 'Create Recipe'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
