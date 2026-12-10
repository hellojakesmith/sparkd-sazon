import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useParams, useNavigate, Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Settings, ChefHat, UtensilsCrossed, Grid3X3, SquarePen, BookPlus, Search, UserPlus, UserCheck, Trash2, BookmarkPlus, Share2, X, ChevronLeft, ChevronRight, Plus, Camera, Sparkles, Heart, AlertCircle, Instagram, Facebook, Music2, Scale, Lock, Check, Footprints, Flame, Dumbbell, Timer, RefreshCw, Clock, TrendingDown, TrendingUp } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip as ChartTooltip, XAxis, YAxis } from 'recharts';
import { motion, AnimatePresence, LayoutGroup, useMotionValue, useScroll, useSpring, useTransform, type PanInfo } from 'motion/react';
import { useAuth } from '../context/AuthContext';
import { useApp } from '../context/AppContext';
import { userService, type PublicProfile, type StreakData } from '../services/userService';
import { recipeService, recipePhotoUrl } from '../services/recipeService';
import { communityService } from '../services/communityService';
import { searchFoods } from '../services/foodService';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '../components/ui/dialog';
import { ConfirmDialog } from '../components/ui/confirm-dialog';
import { Input } from '../components/ui/input';
import { Button } from '../components/ui/button';
import { FoodListItem } from '../components/FoodListItem';
import type { FoodItem } from '../data/mockData';
import { toast } from 'sonner';

// ─── Helpers ──────────────────────────────────────────────────────────────────

const AVATAR_COLOURS = ['#2F5D50', '#B06A4E', '#7A8F6A', '#6B4F3A', '#8A9A5B'];
function avatarColour(name: string) {
  return AVATAR_COLOURS[(name.charCodeAt(0) || 0) % AVATAR_COLOURS.length];
}

function formatMemberSince(iso: string) {
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

function socialLinkUrl(platform: 'instagram' | 'tiktok' | 'facebook', value: string): string {
  const v = value.trim();
  if (!v) return '';
  if (/^https?:\/\//i.test(v)) return v;
  const handle = v.replace(/^@/, '');
  switch (platform) {
    case 'instagram': return `https://instagram.com/${handle}`;
    case 'tiktok':    return `https://tiktok.com/@${handle}`;
    case 'facebook':  return `https://facebook.com/${handle}`;
  }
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

type RecipeIngredientFormItem = {
  foodItem: FoodItem;
  quantity: number;
  unit: string;
};

const toRecipeIngredientFormItem = (ingredient: { foodItem: FoodItem; quantity: number }): RecipeIngredientFormItem => ({
  foodItem: ingredient.foodItem,
  quantity: ingredient.quantity,
  unit: ingredient.foodItem.servingUnit || 'serving',
});

const toRecipeIngredientPayload = (ingredient: RecipeIngredientFormItem): { foodItem: FoodItem; quantity: number } => ({
  foodItem: {
    ...ingredient.foodItem,
    servingUnit: ingredient.unit || ingredient.foodItem.servingUnit || 'serving',
  },
  quantity: ingredient.quantity,
});

import { spring, tap, triggerHaptic, staggeredItemTransition } from '../lib/motion';
import { kgToLbs, lbsToKg } from '../utils/units';
import { recalculateNutritionTargets } from '../lib/nutritionTargets';
import { Switch } from '../components/ui/switch';
import { healthService, type HealthConnectionState, type HealthPermissions } from '../services/healthService';
import { activityService, type ActivityEntry } from '../services/activityService';
import { weightService } from '../services/weightService';
import { userSettingsService } from '../services/userSettingsService';

type MetricKey = 'weight' | 'steps' | 'activeCal' | 'exercise' | 'sleep';

const ACTIVITY_DEFAULTS: Record<UserProfile['activityLevel'], { steps: number; cal: number; exerciseMin: number }> = {
  sedentary:    { steps:  6_000, cal: 300, exerciseMin: 20 },
  light:        { steps:  8_000, cal: 400, exerciseMin: 30 },
  moderate:     { steps: 10_000, cal: 600, exerciseMin: 45 },
  active:       { steps: 12_000, cal: 750, exerciseMin: 60 },
  'very-active':{ steps: 14_000, cal: 900, exerciseMin: 75 },
};
const DEFAULT_SLEEP_GOAL_MIN = 8 * 60;
// How many days of Apple Health history each sync trigger pulls
const HEALTHKIT_ON_CONNECT_DAYS = 90; // (re)enable backfills 90 days
const HEALTHKIT_ON_SYNC_CLICK_DAYS = 30; // Sync now button catches up the last month
import type { UserProfile } from '../data/mockData';

const SPRING_SMOOTH = spring.smooth;
const SPRING_SNAPPY = spring.snappy;
const listItemTransition = staggeredItemTransition;

const getRecipeLayoutIds = (id: string) => ({
  card: `recipe-card-${id}`,
  image: `recipe-image-${id}`,
  title: `recipe-title-${id}`,
  meta: `recipe-meta-${id}`,
});

const HEART_PARTICLE_COLORS = ['#EF6A8A', '#FF6B8A', '#FF8FAB', '#D63B5C', '#FFB3C6'];
const HEART_PARTICLE_SIZES = ['w-1 h-1', 'w-1.5 h-1.5', 'w-2 h-2'];

function HeartBurstButton({ className = '' }: { className?: string }) {
  const [liked, setLiked] = useState(false);
  const [burst, setBurst] = useState(0);
  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setLiked((prev) => !prev);
        setBurst((prev) => prev + 1);
        triggerHaptic('medium');
      }}
      className={`relative w-9 h-9 rounded-full border border-[#EDE6DF] bg-white/90 backdrop-blur-sm flex items-center justify-center ${className}`}
      aria-label={liked ? 'Unlike recipe' : 'Like recipe'}
    >
      <AnimatePresence>
        {burst > 0 && (
          <>
            <motion.span
              key={`ripple-${burst}`}
              initial={{ scale: 0.4, opacity: 0.35 }}
              animate={{ scale: 1.8, opacity: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.5, ease: 'easeOut' }}
              className="absolute inset-0 rounded-full border-2 border-[#EF6A8A]/50"
            />
            {Array.from({ length: 10 }).map((_, i) => {
              const angle = (i / 10) * Math.PI * 2 + (i % 2 === 0 ? 0.15 : -0.15);
              const radius = 14 + (i % 3) * 5;
              const color = HEART_PARTICLE_COLORS[i % HEART_PARTICLE_COLORS.length];
              const size = HEART_PARTICLE_SIZES[i % HEART_PARTICLE_SIZES.length];
              return (
                <motion.span
                  key={`particle-${burst}-${i}`}
                  initial={{ x: 0, y: 0, opacity: 0.95, scale: 1 }}
                  animate={{
                    x: Math.cos(angle) * radius,
                    y: Math.sin(angle) * radius,
                    opacity: 0,
                    scale: 0.3,
                    rotate: (i % 2 === 0 ? 1 : -1) * 120,
                  }}
                  transition={{ duration: 0.55, ease: 'easeOut' }}
                  className={`absolute ${size} rounded-full`}
                  style={{ backgroundColor: color }}
                />
              );
            })}
          </>
        )}
      </AnimatePresence>
      <motion.span
        animate={liked ? { scale: [1, 1.35, 0.9, 1.08, 1], rotate: [0, -10, 10, -4, 0] } : { scale: [1, 0.92, 1] }}
        transition={spring.bouncy}
      >
        <Heart className={`w-4 h-4 ${liked ? 'text-[#EF6A8A] fill-[#EF6A8A]' : 'text-[#6B7280]'}`} />
      </motion.span>
    </button>
  );
}

// ─── Streak banner (matches Home.tsx) ──────────────────────────────────────────
function StreakBanner({ streak }: { streak: number }) {
  if (streak === 0) return null;

  const fireCount = streak >= 30 ? 4 : streak >= 14 ? 3 : streak >= 7 ? 2 : 1;
  const fires = '🔥'.repeat(fireCount);

  const glowColor =
    streak >= 30 ? '#FF4500' :
    streak >= 14 ? '#FF6B00' :
    streak >= 7  ? '#FF8C00' :
                   '#FFA500';

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ type: 'spring', damping: 18, stiffness: 280 }}
      className="w-full max-w-[420px] mt-4 rounded-[20px] overflow-hidden relative"
      style={{
        background: 'linear-gradient(135deg, #111111 0%, #1a1a1a 100%)',
        boxShadow: `0 0 24px 2px ${glowColor}30, 0 2px 12px rgba(0,0,0,0.3)`,
      }}
    >
      <div className="flex items-center gap-3 px-5 py-4">
        <motion.span
          animate={{ scale: [1, 1.08, 1] }}
          transition={{ repeat: Infinity, duration: 2.4, ease: 'easeInOut' }}
          className="text-[28px] leading-none select-none"
          aria-hidden="true"
        >
          {fires}
        </motion.span>

        <div className="flex-1">
          <span
            className="text-[34px] font-black leading-none"
            style={{ color: glowColor }}
          >
            {streak}
          </span>
        </div>

        <div className="flex gap-1 opacity-20">
          {Array.from({ length: Math.min(streak, 7) }).map((_, i) => (
            <div
              key={i}
              className="w-1.5 h-1.5 rounded-full"
              style={{ backgroundColor: glowColor }}
            />
          ))}
        </div>
      </div>
    </motion.div>
  );
}

// ─── Post card ────────────────────────────────────────────────────────────────
function PostCard({ post, mealLabel, motionIndex = 0 }: {
  post: PublicProfile['posts'][0];
  mealLabel?: string;
  motionIndex?: number;
}) {
  const thumb = post.thumbnailUrl ?? post.mediaUrl ?? (post.mediaUrls?.[0] ?? null);
  const isVideo = post.mediaType === 'video';
  const [isThumbLoaded, setIsThumbLoaded] = useState(false);
  const thumbRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    setIsThumbLoaded(false);
  }, [thumb, post._id]);

  useEffect(() => {
    if (!thumb) return;
    if (thumbRef.current?.complete) {
      setIsThumbLoaded(true);
    }
  }, [thumb]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      whileTap={{ scale: 0.988 }}
      viewport={{ once: true, margin: '-8% 0px -8% 0px' }}
      transition={listItemTransition(motionIndex)}
      className="rounded-[22px] overflow-hidden bg-white border border-[#EDE6DF] shadow-[0_4px_16px_rgba(0,0,0,0.07)]"
    >
      <div className="px-4 pt-3.5 pb-2">
        <p className="text-[10px] font-bold text-[#6B7280] uppercase tracking-widest">
          {mealLabel ? 'Shared meal' : 'Post'}
        </p>
      </div>
      <div className="relative mx-3 rounded-[18px] overflow-hidden bg-[#F0EEEB]" style={{ aspectRatio: '4/4.4' }}>
        {thumb ? (
          <motion.img
            ref={thumbRef}
            key={thumb}
            src={thumb}
            alt={post.caption}
            onLoad={() => setIsThumbLoaded(true)}
            initial={false}
            animate={{ scale: isThumbLoaded ? 1 : 1.07, opacity: isThumbLoaded ? 1 : 0 }}
            transition={{ duration: 0.45, ease: 'easeOut' }}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <UtensilsCrossed className="w-8 h-8 text-gray-300" />
          </div>
        )}
        {isVideo && (
          <div className="absolute top-2 right-2 w-6 h-6 rounded-full bg-black/50 flex items-center justify-center">
            <span className="text-white text-[9px]">▶</span>
          </div>
        )}
        {(post.mediaUrls?.length ?? 0) > 1 && (
          <div className="absolute top-2 right-2 w-6 h-6 rounded-full bg-black/50 flex items-center justify-center">
            <Grid3X3 className="w-3 h-3 text-white" />
          </div>
        )}
      </div>
      {(post.caption || mealLabel) && (
        <div className="px-3.5 py-2.5">
          {mealLabel && <p className="text-[12px] font-semibold text-[#2F5D50] mb-1">{mealLabel}</p>}
          {post.caption && <p className="text-[13px] text-[#2E2E2E] leading-snug line-clamp-2">{post.caption}</p>}
        </div>
      )}
    </motion.div>
  );
}

// ─── Recipe card ──────────────────────────────────────────────────────────────
// ─── Recipe Detail Sheet ──────────────────────────────────────────────────────

function RecipeDetailSheet({ recipe, isOwn, onClose, onShare, sharing, onSave, saving, onLog, logging, onSaved }: {
  recipe: PublicProfile['recipes'][0];
  isOwn: boolean;
  onClose: () => void;
  onShare?: () => void;
  sharing?: boolean;
  onSave?: () => void;
  saving?: boolean;
  onLog?: () => void;
  logging?: boolean;
  onSaved?: (updated: PublicProfile['recipes'][0]) => void;
}) {
  const [photoIdx, setPhotoIdx] = useState(0);
  const [sheetDragging, setSheetDragging] = useState(false);
  const photos = recipe.photoUrls ?? [];
  const layoutIds = getRecipeLayoutIds(recipe._id);
  const dragY = useMotionValue(0);
  const sheetScale = useTransform(dragY, [0, 240], [1, 0.965]);
  const sheetRadius = useTransform(dragY, [0, 240], [0, 24]);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const { scrollYProgress } = useScroll({ container: scrollContainerRef });
  const heroParallax = useSpring(useTransform(scrollYProgress, [0, 1], [0, -24]), SPRING_SMOOTH);
  const heroScale = useSpring(useTransform(scrollYProgress, [0, 1], [1, 1.05]), SPRING_SMOOTH);

  // Edit mode state — own recipes open directly in edit mode
  const [isEditing, setIsEditing] = useState(isOwn);
  const [editName, setEditName] = useState(recipe.name);
  const [editServings, setEditServings] = useState(String(recipe.servings || 1));
  const [editCategory, setEditCategory] = useState(recipe.category ?? 'lunch');
  const [editDescription, setEditDescription] = useState(recipe.description ?? '');
  const [editInstructions, setEditInstructions] = useState(recipe.instructions ?? '');
  const [editIngredients, setEditIngredients] = useState<RecipeIngredientFormItem[]>(
    (recipe.ingredients ?? []).map(toRecipeIngredientFormItem)
  );
  const [editShowFoodSearch, setEditShowFoodSearch] = useState(false);
  const [editIngredientSearchIndex, setEditIngredientSearchIndex] = useState<number | null>(null);
  const [editSearchQuery, setEditSearchQuery] = useState('');
  const [editSearchResults, setEditSearchResults] = useState<FoodItem[]>([]);
  const [editSearching, setEditSearching] = useState(false);
  const [editPhotoFiles, setEditPhotoFiles] = useState<File[]>([]);
  const [removedPhotoIndexes, setRemovedPhotoIndexes] = useState<number[]>([]);
  const editPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const editPhotoPreviews = useMemo(
    () => editPhotoFiles.map((file) => URL.createObjectURL(file)),
    [editPhotoFiles]
  );
  const editVisibleExistingPhotos = useMemo(
    () =>
      photos
        .map((url, index) => ({ url, index }))
        .filter((item) => !removedPhotoIndexes.includes(item.index)),
    [photos, removedPhotoIndexes]
  );
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    return () => {
      editPhotoPreviews.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [editPhotoPreviews]);

  useEffect(() => {
    if (!editShowFoodSearch) return;
    const timer = setTimeout(async () => {
      if (!editSearchQuery.trim()) {
        setEditSearchResults([]);
        return;
      }
      setEditSearching(true);
      try {
        const response = await searchFoods(editSearchQuery, 20);
        setEditSearchResults(response.foods);
      } catch {
        setEditSearchResults([]);
        toast.error('Search failed. Check your connection.');
      } finally {
        setEditSearching(false);
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [editShowFoodSearch, editSearchQuery]);

  const handleEditFoodSelect = (food: FoodItem) => {
    setEditIngredients((prev) => {
      if (editIngredientSearchIndex === null) {
        return [...prev, { foodItem: food, quantity: food.servingSize || 1, unit: food.servingUnit || 'serving' }];
      }
      return prev.map((ingredient, index) =>
        index === editIngredientSearchIndex
          ? { ...ingredient, foodItem: food, unit: food.servingUnit || ingredient.unit || 'serving' }
          : ingredient
      );
    });
    setEditShowFoodSearch(false);
    setEditIngredientSearchIndex(null);
    setEditSearchQuery('');
    setEditSearchResults([]);
  };

  const handleSave = async () => {
    if (!editName.trim()) return;
    setIsSaving(true);
    try {
      const servingsValue = Math.max(1, parseInt(editServings) || 1);
      const payloadIngredients = editIngredients
        .filter((ingredient) => ingredient.foodItem?.name && ingredient.quantity > 0)
        .map(toRecipeIngredientPayload);
      const { total, perServing } = calculateNutritionFromIngredients(payloadIngredients, servingsValue);
      let updatedRecipe = await recipeService.updateRecipe(recipe._id, {
        name: editName.trim(),
        servings: servingsValue,
        category: editCategory as any,
        description: editDescription.trim() || undefined,
        instructions: editInstructions.trim() || undefined,
        ingredients: payloadIngredients,
        totalNutrition: total,
        perServingNutrition: perServing,
      });

      if (removedPhotoIndexes.length > 0) {
        const sortedDescending = [...removedPhotoIndexes].sort((a, b) => b - a);
        for (const photoIndex of sortedDescending) {
          updatedRecipe = await recipeService.deletePhoto(recipe._id, photoIndex);
        }
      }

      if (editPhotoFiles.length > 0) {
        updatedRecipe = await recipeService.uploadPhotos(recipe._id, editPhotoFiles);
      }

      toast.success('Recipe saved!');
      onSaved?.({
        ...recipe,
        ...updatedRecipe,
        ingredients: payloadIngredients,
        description: editDescription.trim(),
        instructions: editInstructions.trim(),
      });
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save changes. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const onSheetDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    const shouldClose = info.offset.y > 160 || info.velocity.y > 780;
    if (shouldClose) {
      onClose();
      return;
    }
    setSheetDragging(false);
  };

  const onHeroDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (photos.length <= 1) return;
    if (info.offset.x < -42 && photoIdx < photos.length - 1) setPhotoIdx((i) => Math.min(photos.length - 1, i + 1));
    if (info.offset.x > 42 && photoIdx > 0) setPhotoIdx((i) => Math.max(0, i - 1));
  };

  const macroConfig = [
    { label: 'Calories', key: 'calories' as const, unit: 'kcal', color: '#B06A4E', bg: '#FDF1EC' },
    { label: 'Protein',  key: 'protein' as const,  unit: 'g',    color: '#2F5D50', bg: '#EDF4F2' },
    { label: 'Carbs',    key: 'carbs' as const,    unit: 'g',    color: '#8A7A4E', bg: '#F7F4EC' },
    { label: 'Fat',      key: 'fat' as const,      unit: 'g',    color: '#7A6A8A', bg: '#F2EFF7' },
  ];

  return (
    <motion.div
      layoutId={layoutIds.card}
      drag="y"
      dragDirectionLock
      dragElastic={0.2}
      dragConstraints={{ top: 0, bottom: 280 }}
      onDragStart={() => setSheetDragging(true)}
      onDragEnd={onSheetDragEnd}
      style={{ y: dragY, scale: sheetScale, borderTopLeftRadius: sheetRadius, borderTopRightRadius: sheetRadius, paddingBottom: 'env(safe-area-inset-bottom)' }}
      transition={SPRING_SMOOTH}
      className="fixed inset-0 z-50 flex flex-col bg-white overflow-hidden"
    >
      {/* ── Floating header ── */}
      <motion.div
        initial={{ opacity: 0.6 }}
        animate={{ opacity: 1 }}
        className="absolute top-0 left-0 right-0 z-10 flex items-center justify-between px-4 pt-4 pb-3 pointer-events-none bg-white/40 backdrop-blur-md"
      >
        <motion.button whileTap={{ scale: 0.94 }} transition={SPRING_SNAPPY} type="button" onClick={onClose} className="pointer-events-auto w-10 h-10 rounded-full bg-white/90 backdrop-blur-sm border border-[#EDE6DF] flex items-center justify-center shadow-[0_2px_12px_rgba(0,0,0,0.12)]">
          <X className="w-4 h-4 text-[#1A1A1A]" />
        </motion.button>
        <div className="pointer-events-auto">
          {isEditing ? (
            <div className="bg-white/90 backdrop-blur-sm border border-[#EDE6DF] rounded-full px-4 h-9 flex items-center shadow-[0_2px_12px_rgba(0,0,0,0.12)]">
              <span className="text-[13px] font-bold text-[#1A1A1A]">Edit Recipe</span>
            </div>
          ) : isOwn ? (
            <motion.button whileTap={{ scale: 0.94 }} transition={SPRING_SNAPPY} type="button" onClick={() => setIsEditing(true)} className="w-10 h-10 rounded-full bg-white/90 backdrop-blur-sm border border-[#EDE6DF] flex items-center justify-center shadow-[0_2px_12px_rgba(0,0,0,0.12)]">
              <SquarePen className="w-4 h-4 text-[#1A1A1A]" />
            </motion.button>
          ) : (
            <div className="w-10" />
          )}
        </div>
      </motion.div>

      <div ref={scrollContainerRef} className="flex-1 overflow-y-auto" onFocusCapture={(e) => {
        const target = e.target;
        if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
          setTimeout(() => target.scrollIntoView({ behavior: 'smooth', block: 'center' }), 300);
        }
      }}>
        {/* ── Hero photo (edge-to-edge) ── */}
        <motion.div layoutId={layoutIds.image} className="relative w-full bg-[#EDE6DF]" style={{ aspectRatio: '4/3', y: heroParallax }}>
          {photos.length > 0 ? (
            <motion.img
              key={photos[photoIdx]}
              src={recipePhotoUrl(photos[photoIdx])}
              alt={recipe.name}
              drag="x"
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.16}
              onDragEnd={onHeroDragEnd}
              initial={{ scale: 1.08, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={SPRING_SMOOTH}
              style={{ scale: heroScale }}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center gap-3">
              <div className="w-16 h-16 rounded-full bg-[#D4CEC7] flex items-center justify-center">
                <ChefHat className="w-8 h-8 text-[#B06A4E]" />
              </div>
              <span className="text-[13px] text-[#6B7280] font-medium">No photo yet</span>
            </div>
          )}
          {!isEditing && <div className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-black/65 to-transparent" />}
          {photos.length > 1 && (
            <>
              <motion.button whileTap={{ scale: 0.92 }} transition={SPRING_SNAPPY} type="button" onClick={() => setPhotoIdx(i => Math.max(0, i - 1))} disabled={photoIdx === 0}
                className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/30 backdrop-blur-sm flex items-center justify-center disabled:opacity-0 transition-opacity">
                <ChevronLeft className="w-5 h-5 text-white" />
              </motion.button>
              <motion.button whileTap={{ scale: 0.92 }} transition={SPRING_SNAPPY} type="button" onClick={() => setPhotoIdx(i => Math.min(photos.length - 1, i + 1))} disabled={photoIdx === photos.length - 1}
                className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/30 backdrop-blur-sm flex items-center justify-center disabled:opacity-0 transition-opacity">
                <ChevronRight className="w-5 h-5 text-white" />
              </motion.button>
              <div className="absolute bottom-3 left-0 right-0 flex justify-center gap-1.5">
                {photos.map((_, i) => (
                  <div key={i} className={`rounded-full transition-all ${i === photoIdx ? 'w-4 h-1.5 bg-white' : 'w-1.5 h-1.5 bg-white/50'}`} />
                ))}
              </div>
            </>
          )}
          {!isEditing && (
            <div className="absolute bottom-0 left-0 right-0 px-5 pb-4">
              <div className="flex items-end justify-between gap-3">
                <div className="min-w-0">
                  {recipe.category && (
                    <span className="inline-block text-[10px] font-bold uppercase tracking-widest text-white/75 mb-1">{recipe.category}</span>
                  )}
                  <motion.h2 layoutId={layoutIds.title} className="text-[22px] font-black text-white leading-tight drop-shadow-sm line-clamp-2">{recipe.name}</motion.h2>
                </div>
                <motion.div layoutId={layoutIds.meta} className="flex-shrink-0 bg-white/20 backdrop-blur-sm rounded-[10px] px-2.5 py-1.5 border border-white/30">
                  <span className="text-[11px] font-bold text-white">{recipe.servings}</span>
                  <span className="text-[9px] text-white/75 block leading-none">serving{recipe.servings !== 1 ? 's' : ''}</span>
                </motion.div>
              </div>
            </div>
          )}
        </motion.div>

                {isEditing ? (
          /* ══ EDIT MODE ══ */
          <div className="px-4 pt-5 pb-32 space-y-3">

            {/* Name */}
            <div className="bg-white rounded-[20px] border border-[#EDE6DF] px-4 py-3.5 shadow-[0_2px_8px_rgba(0,0,0,0.04)]">
              <label className="text-[10px] font-bold uppercase tracking-widest text-[#B06A4E] mb-2 block">Recipe Name</label>
              <Input value={editName} onChange={e => setEditName(e.target.value)}
                className="bg-[#F5F5F5] border-[#EDE6DF] h-11 rounded-[12px] text-[15px] font-semibold text-[#1A1A1A]" />
            </div>

            {/* Servings + Category */}
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-white rounded-[20px] border border-[#EDE6DF] px-4 py-3.5 shadow-[0_2px_8px_rgba(0,0,0,0.04)]">
                <label className="text-[10px] font-bold uppercase tracking-widest text-[#6B7280] mb-2 block">Servings</label>
                <Input type="number" min="1" value={editServings} onChange={e => setEditServings(e.target.value)}
                  className="bg-[#F5F5F5] border-[#EDE6DF] h-11 rounded-[12px] text-[15px] font-semibold text-[#1A1A1A]" />
              </div>
              <div className="bg-white rounded-[20px] border border-[#EDE6DF] px-4 py-3.5 shadow-[0_2px_8px_rgba(0,0,0,0.04)]">
                <label className="text-[10px] font-bold uppercase tracking-widest text-[#6B7280] mb-2 block">Category</label>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['breakfast', 'lunch', 'dinner', 'snack'] as const).map(cat => (
                    <button key={cat} type="button" onClick={() => setEditCategory(cat)}
                      className={`h-8 rounded-[10px] text-[10px] font-bold capitalize transition-all ${editCategory === cat ? 'bg-[#2F5D50] text-white shadow-sm' : 'bg-[#EDE6DF] text-[#3A3A3A]'}`}>
                      {cat}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Photos */}
            <div className="bg-white rounded-[20px] border border-[#EDE6DF] px-4 py-3.5 shadow-[0_2px_8px_rgba(0,0,0,0.04)]">
              <div className="flex items-center justify-between mb-3">
                <label className="text-[10px] font-bold uppercase tracking-widest text-[#6B7280]">Photos</label>
                {editPhotoFiles.length > 0 && (
                  <span className="text-[11px] text-[#2F5D50] font-bold">{editPhotoFiles.length} new</span>
                )}
              </div>
              {(editVisibleExistingPhotos.length > 0 || editPhotoFiles.length > 0) && (
                <div className="mb-3 grid grid-cols-3 gap-2">
                  {editVisibleExistingPhotos.map((photo, visibleIndex) => (
                    <div key={`${photo.url}-${photo.index}-${visibleIndex}`} className="relative rounded-[14px] overflow-hidden bg-[#EDE6DF]" style={{ aspectRatio: '1 / 1' }}>
                      <img src={photo.url} alt={`Recipe photo ${visibleIndex + 1}`} className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => setRemovedPhotoIndexes((prev) => (prev.includes(photo.index) ? prev : [...prev, photo.index]))}
                        className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/60 backdrop-blur-sm text-white flex items-center justify-center"
                        aria-label="Remove photo"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                  {editPhotoPreviews.map((previewUrl, idx) => (
                    <div key={`${editPhotoFiles[idx].name}-${idx}`} className="relative rounded-[14px] overflow-hidden bg-[#EDE6DF]" style={{ aspectRatio: '1 / 1' }}>
                      <img src={previewUrl} alt={`New photo ${idx + 1}`} className="w-full h-full object-cover" />
                      <div className="absolute top-1.5 right-1.5 h-5 rounded-full bg-[#2F5D50] px-1.5 flex items-center">
                        <span className="text-[8px] text-white font-bold">NEW</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <button
                type="button"
                onClick={() => editPhotoInputRef.current?.click()}
                className="w-full flex items-center justify-center gap-2 py-3 rounded-[14px] border-2 border-dashed border-[#D1C9C0] text-[13px] text-[#6B7280] font-semibold active:bg-[#EDE6DF] transition-colors"
              >
                <Camera className="w-4 h-4" />
                {editVisibleExistingPhotos.length === 0 && editPhotoFiles.length === 0 ? 'Add photos' : 'Add more photos'}
              </button>
              <input ref={editPhotoInputRef} type="file" accept="image/*" multiple className="hidden"
                onChange={(e) => setEditPhotoFiles(Array.from(e.target.files ?? []))} />
            </div>

            {/* Description */}
            <div className="bg-white rounded-[20px] border border-[#EDE6DF] px-4 py-3.5 shadow-[0_2px_8px_rgba(0,0,0,0.04)]">
              <label className="text-[10px] font-bold uppercase tracking-widest text-[#6B7280] mb-2 block">Description</label>
              <textarea value={editDescription} onChange={e => setEditDescription(e.target.value)} rows={3}
                className="w-full bg-[#F5F5F5] border border-[#EDE6DF] rounded-[12px] px-3.5 py-2.5 text-[14px] text-[#1A1A1A] resize-none focus:outline-none focus:border-[#2F5D50]/40"
                placeholder="What makes this recipe special?" />
            </div>

            {/* Instructions */}
            <div className="bg-white rounded-[20px] border border-[#EDE6DF] px-4 py-3.5 shadow-[0_2px_8px_rgba(0,0,0,0.04)]">
              <label className="text-[10px] font-bold uppercase tracking-widest text-[#6B7280] mb-2 block">Instructions</label>
              <textarea value={editInstructions} onChange={e => setEditInstructions(e.target.value)} rows={5}
                className="w-full bg-[#F5F5F5] border border-[#EDE6DF] rounded-[12px] px-3.5 py-2.5 text-[14px] text-[#1A1A1A] resize-none focus:outline-none focus:border-[#2F5D50]/40"
                placeholder="Step 1: ..." />
            </div>

            {/* Ingredients */}
            <div className="bg-white rounded-[20px] border border-[#EDE6DF] overflow-hidden shadow-[0_2px_8px_rgba(0,0,0,0.04)]">
              <div className="flex items-center justify-between px-4 py-3.5 border-b border-[#EDE6DF]">
                <span className="text-[10px] font-bold uppercase tracking-widest text-[#6B7280]">Ingredients</span>
                <button
                  type="button"
                  onClick={() => { setEditIngredientSearchIndex(null); setEditShowFoodSearch(true); }}
                  className="h-8 px-3.5 rounded-full bg-[#2F5D50] text-white text-[11px] font-bold flex items-center gap-1.5 shadow-sm active:opacity-80 transition-opacity"
                >
                  <Plus className="w-3 h-3" /> Add
                </button>
              </div>
              {editIngredients.length === 0 ? (
                <div className="py-8 flex flex-col items-center gap-2 text-center px-4">
                  <div className="w-10 h-10 rounded-full bg-[#EDE6DF] flex items-center justify-center mb-1">
                    <UtensilsCrossed className="w-5 h-5 text-[#B06A4E]/50" />
                  </div>
                  <p className="text-[13px] text-[#6B7280]">No ingredients added yet</p>
                </div>
              ) : (
                <div className="divide-y divide-[#EDE6DF]">
                  {editIngredients.map((ingredient, index) => (
                    <div key={`${ingredient.foodItem.id}-${index}`} className="px-4 py-3">
                      <div className="flex items-start justify-between gap-2 mb-2.5">
                        <button
                          type="button"
                          onClick={() => { setEditIngredientSearchIndex(index); setEditShowFoodSearch(true); }}
                          className="text-left min-w-0 flex-1"
                        >
                          <p className="text-[14px] text-[#1A1A1A] font-semibold leading-snug">{ingredient.foodItem.name}</p>
                          <p className="text-[11px] text-[#2F5D50] font-medium mt-0.5">Tap to replace</p>
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditIngredients((prev) => prev.filter((_, idx) => idx !== index))}
                          className="w-7 h-7 rounded-full bg-[#EDE6DF] text-[#6B7280] flex items-center justify-center flex-shrink-0 mt-0.5 active:bg-[#D1C9C0] transition-colors"
                          aria-label="Remove ingredient"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="flex-1">
                          <Input
                            type="number" min="0" step="any"
                            value={ingredient.quantity}
                            onChange={(event) => {
                              const value = Math.max(0, parseFloat(event.target.value) || 0);
                              setEditIngredients((prev) => prev.map((item, idx) => (idx === index ? { ...item, quantity: value } : item)));
                            }}
                            className="bg-[#F5F5F5] border-[#EDE6DF] h-10 rounded-[10px] text-center text-[14px] font-semibold"
                          />
                        </div>
                        <div className="flex-1">
                          <Input
                            value={ingredient.unit}
                            onChange={(event) => {
                              setEditIngredients((prev) => prev.map((item, idx) => (idx === index ? { ...item, unit: event.target.value } : item)));
                            }}
                            className="bg-[#F5F5F5] border-[#EDE6DF] h-10 rounded-[10px] text-[13px] text-[#3A3A3A]"
                            placeholder="unit"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          /* ══ VIEW MODE ══ */
          <div className="px-4 pt-5 pb-32 space-y-4">
            {recipe.description && (
              <p className="text-[14px] text-[#3A3A3A] leading-relaxed">{recipe.description}</p>
            )}

            {/* Macro cards */}
            <div className="grid grid-cols-4 gap-2">
              {macroConfig.map(({ label, key, unit, color, bg }) => (
                <div key={label} className="rounded-[18px] border border-[#EDE6DF] px-1.5 py-3.5 flex flex-col items-center gap-1" style={{ backgroundColor: bg }}>
                  <span className="text-[17px] font-black leading-none" style={{ color }}>{Math.round(recipe.perServingNutrition[key])}</span>
                  <span className="text-[9px] font-medium" style={{ color: color + 'AA' }}>{unit}</span>
                  <span className="text-[8px] font-black uppercase tracking-widest" style={{ color }}>{label}</span>
                </div>
              ))}
            </div>

            {/* Ingredients */}
            {recipe.ingredients && recipe.ingredients.length > 0 && (
              <div className="bg-white rounded-[20px] border border-[#EDE6DF] overflow-hidden shadow-[0_2px_8px_rgba(0,0,0,0.04)]">
                <div className="px-4 py-3.5 border-b border-[#EDE6DF]">
                  <span className="text-[10px] font-black uppercase tracking-widest text-[#6B7280]">Ingredients</span>
                </div>
                <ul>
                  {recipe.ingredients.map((ing, i) => (
                    <li key={i} className={`flex items-center justify-between gap-3 px-4 py-3 ${i < recipe.ingredients.length - 1 ? 'border-b border-[#F5F5F5]' : ''}`}>
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-1.5 h-1.5 rounded-full bg-[#2F5D50]/40 flex-shrink-0" />
                        <span className="text-[14px] text-[#1A1A1A] font-medium leading-snug">{ing.foodItem.name}</span>
                      </div>
                      <span className="text-[12px] text-[#6B7280] font-semibold flex-shrink-0 bg-[#EDE6DF] rounded-full px-2.5 py-0.5">
                        {ing.quantity}{ing.foodItem.servingUnit ? ` ${ing.foodItem.servingUnit}` : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Instructions */}
            {recipe.instructions && (
              <div className="bg-white rounded-[20px] border border-[#EDE6DF] overflow-hidden shadow-[0_2px_8px_rgba(0,0,0,0.04)]">
                <div className="px-4 py-3.5 border-b border-[#EDE6DF]">
                  <span className="text-[10px] font-black uppercase tracking-widest text-[#6B7280]">Instructions</span>
                </div>
                <div className="px-4 py-4">
                  <p className="text-[14px] text-[#1A1A1A] whitespace-pre-wrap leading-relaxed">{recipe.instructions}</p>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Sticky bottom action bar ── */}
      <div className="flex-shrink-0 px-4 pb-5 pt-3 bg-white/95 backdrop-blur-sm border-t border-[#EDE6DF]">
        {isEditing ? (
          <div className="space-y-2.5">
            <div className="flex gap-2.5">
              <button type="button" onClick={onClose} disabled={isSaving}
                className="flex-1 h-12 rounded-full border-2 border-[#EDE6DF] bg-[#FFFFFF] text-[#1A1A1A] text-[14px] font-bold disabled:opacity-50 active:bg-[#EDE6DF] transition-colors">
                Cancel
              </button>
              <button type="button" onClick={handleSave} disabled={isSaving || !editName.trim()}
                className="flex-[2] h-12 rounded-full bg-[#2F5D50] text-white text-[14px] font-bold disabled:opacity-50 shadow-[0_4px_16px_rgba(47,93,80,0.30)] active:opacity-90 transition-opacity">
                {isSaving ? 'Saving…' : 'Save Recipe'}
              </button>
            </div>
            <div className="flex gap-2.5">
              <button type="button" onClick={onLog} disabled={logging}
                className="flex-1 h-11 rounded-full border border-[#2F5D50]/30 bg-[#FFFFFF] text-[#2F5D50] text-[13px] font-bold flex items-center justify-center gap-1.5 disabled:opacity-50 active:bg-[#EDE6DF] transition-colors">
                <UtensilsCrossed className="w-4 h-4" />
                {logging ? 'Logging…' : 'Log'}
              </button>
              <button type="button" onClick={onShare} disabled={sharing}
                className="flex-1 h-11 rounded-full border border-[#2F5D50]/30 bg-[#FFFFFF] text-[#2F5D50] text-[13px] font-bold flex items-center justify-center gap-1.5 disabled:opacity-50 active:bg-[#EDE6DF] transition-colors">
                <Share2 className="w-4 h-4" />
                {sharing ? 'Sharing…' : 'Share'}
              </button>
            </div>
          </div>
        ) : (
          <button type="button" onClick={onSave} disabled={saving}
            className="w-full h-14 rounded-full bg-[#2F5D50] text-white text-[15px] font-black flex items-center justify-center gap-2 disabled:opacity-50 shadow-[0_4px_20px_rgba(47,93,80,0.32)] active:opacity-90 transition-opacity">
            <BookmarkPlus className="w-5 h-5" />
            {saving ? 'Saving…' : 'Save Recipe'}
          </button>
        )}
      </div>

      <Dialog open={editShowFoodSearch} onOpenChange={setEditShowFoodSearch}>
        <DialogContent className="bg-[#FFFFFF] border-[#EDE6DF] text-[#1A1A1A] max-w-sm max-h-[90vh] overflow-y-auto rounded-[24px]">
          <DialogHeader>
            <DialogTitle className="text-[16px] font-black text-[#1A1A1A]">
              {editIngredientSearchIndex === null ? 'Add Ingredient' : 'Replace Ingredient'}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <Input
              value={editSearchQuery}
              onChange={(event) => setEditSearchQuery(event.target.value)}
              placeholder="Search foods..."
              className="bg-[#F5F5F5] border-[#EDE6DF] h-12 rounded-[14px] text-[14px]"
              autoFocus
            />
            <div className="space-y-1.5 max-h-72 overflow-y-auto">
              {editSearching ? (
                <p className="text-center text-[#6B7280] text-[13px] py-6">Searching...</p>
              ) : editSearchResults.length === 0 && editSearchQuery.trim() ? (
                <p className="text-center text-[#6B7280] text-[13px] py-6">No foods found</p>
              ) : (
                editSearchResults.map((food) => (
                  <FoodListItem key={food.id} food={food} onClick={() => handleEditFoodSelect(food)} />
                ))
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
      {!isEditing && !sheetDragging && <HeartBurstButton className="absolute right-5 bottom-28 shadow-[0_8px_24px_rgba(0,0,0,0.14)]" />}
    </motion.div>
  );
}

// ─── Recipe Card ──────────────────────────────────────────────────────────────

function RecipeCard({ recipe, onShare, sharing, onSave, saving, onLog, logging, onClick, motionIndex = 0, isFeatured = false, featuredLabel, intelligenceLabel }: {
  recipe: PublicProfile['recipes'][0];
  onShare?: () => void;
  sharing?: boolean;
  onSave?: () => void;
  saving?: boolean;
  onLog?: () => void;
  logging?: boolean;
  onClick?: () => void;
  motionIndex?: number;
  isFeatured?: boolean;
  featuredLabel?: string;
  intelligenceLabel?: string;
}) {
  const layoutIds = getRecipeLayoutIds(recipe._id);
  const photoCandidates = (recipe.photoUrls ?? []).filter((url): url is string => Boolean(url));
  const [thumbIndex, setThumbIndex] = useState(0);
  const thumb = photoCandidates[thumbIndex] ?? null;
  const [isThumbLoaded, setIsThumbLoaded] = useState(false);
  const thumbRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    setIsThumbLoaded(false);
    setThumbIndex(0);
  }, [recipe._id, recipe.photoUrls]);

  useEffect(() => {
    if (!thumb) return;
    if (thumbRef.current?.complete) {
      setIsThumbLoaded(true);
    }
  }, [thumb]);

  return (
    <motion.div
      layoutId={layoutIds.card}
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      whileTap={{ scale: 0.986 }}
      viewport={{ once: true, margin: '-8% 0px -8% 0px' }}
      transition={listItemTransition(motionIndex)}
      className="rounded-[22px] overflow-hidden bg-white border border-[#EDE6DF] shadow-[0_4px_16px_rgba(0,0,0,0.07)] cursor-pointer transition-transform motion-reduce:transform-none"
      onClick={onClick}
    >
      {/* Photo */}
      <motion.div
        layoutId={layoutIds.image}
        whileTap={{ scale: 0.992 }}
        className="relative mx-3 mt-3 rounded-[18px] overflow-hidden bg-[#F5F5F5]"
        style={{ aspectRatio: isFeatured ? '4/3.2' : '4/3' }}
      >
        {thumb ? (
          <motion.img
            ref={thumbRef}
            key={thumb}
            src={recipePhotoUrl(thumb)}
            alt={recipe.name}
            onLoad={() => setIsThumbLoaded(true)}
            onError={() => {
              setIsThumbLoaded(false);
              setThumbIndex((prev) => prev + 1);
            }}
            initial={false}
            animate={{ scale: isThumbLoaded ? 1 : 1.07, opacity: isThumbLoaded ? 1 : 0 }}
            whileTap={{ scale: 1.02 }}
            transition={{ duration: 0.45, ease: 'easeOut' }}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center gap-2">
            <ChefHat className="w-8 h-8 text-[#B06A4E]" />
            <span className="text-[12px] font-medium text-[#6B7280] text-center leading-tight px-4 line-clamp-2">{recipe.name}</span>
          </div>
        )}
        {/* Gradient + calorie pill */}
        <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/50 to-transparent" />
        <div className="absolute bottom-2 left-3">
          <span className="text-[11px] font-bold text-white/90">
            {Math.round(recipe.perServingNutrition.calories)} kcal / serving
          </span>
        </div>
        {recipe.category && (
          <div className="absolute top-2.5 right-2.5">
            <span className="text-[10px] font-bold text-white bg-black/40 backdrop-blur-sm rounded-full px-2.5 py-1 capitalize">
              {recipe.category}
            </span>
          </div>
        )}
      </motion.div>

      <div className="px-4 pt-3 pb-3.5">
        <div className="flex items-center gap-2 mb-1.5">
          {featuredLabel && (
            <span className="inline-flex items-center rounded-full bg-[#2F5D50]/12 text-[#2F5D50] text-[10px] font-bold px-2.5 py-1">
              {featuredLabel}
            </span>
          )}
          {intelligenceLabel && (
            <span className="text-[11px] text-[#6B7280] font-medium truncate">{intelligenceLabel}</span>
          )}
        </div>
        <motion.p layoutId={layoutIds.title} className={`${isFeatured ? 'text-[18px] font-extrabold' : 'text-[16px] font-bold'} text-[#1A1A1A] line-clamp-2 mb-2 leading-snug`}>{recipe.name}</motion.p>

        {/* Macro row */}
        <motion.div layoutId={layoutIds.meta} className="flex items-center gap-3 mb-2.5">
          {[
            { label: 'kcal', val: Math.round(recipe.perServingNutrition.calories), color: '#1A1A1A' },
            { label: 'protein', val: Math.round(recipe.perServingNutrition.protein), color: '#2F5D50' },
          ].map(({ label, val, color }) => (
            <div key={label} className="flex items-center gap-1">
              <span className="text-[13px] font-black" style={{ color }}>{val}{label === 'protein' ? 'g' : ''}</span>
              <span className="text-[11px] text-[#6B7280] font-medium">{label}</span>
            </div>
          ))}
        </motion.div>

        {/* Own profile: Log + Share side by side */}
        {(onLog || onShare) && (
          <div className="flex gap-2">
            {onLog && (
              <button type="button" onClick={(e) => { e.preventDefault(); e.stopPropagation(); onLog(); }} disabled={logging}
                className="flex-1 h-9 rounded-full bg-[#2F5D50] text-white text-[12px] font-bold flex items-center justify-center gap-1.5 disabled:opacity-60 active:scale-[0.97] transition-all shadow-[0_3px_10px_rgba(47,93,80,0.26)]">
                <UtensilsCrossed className="w-3.5 h-3.5" />
                {logging ? 'Logging…' : 'Log'}
              </button>
            )}
            {onShare && (
              <button type="button" onClick={(e) => { e.preventDefault(); e.stopPropagation(); onShare(); }} disabled={sharing}
                className="flex-1 h-9 rounded-full border border-[#EDE6DF] bg-white text-[#1A1A1A] text-[12px] font-bold flex items-center justify-center gap-1.5 disabled:opacity-60 active:scale-[0.97] transition-all">
                <Share2 className="w-3.5 h-3.5" />
                {sharing ? 'Sharing…' : 'Share'}
              </button>
            )}
          </div>
        )}
        {/* Other user's profile: Save */}
      {onSave && (
        <button type="button" onClick={(e) => { e.preventDefault(); e.stopPropagation(); onSave(); }} disabled={saving}
            className="w-full h-9 rounded-full bg-[#2F5D50] text-white text-[12px] font-bold flex items-center justify-center gap-1.5 disabled:opacity-60 active:scale-[0.98] transition-all shadow-[0_2px_8px_rgba(47,93,80,0.20)]">
            <BookmarkPlus className="w-3.5 h-3.5" />
            {saving ? 'Saving…' : 'Save recipe'}
          </button>
        )}
      </div>
    </motion.div>
  );
}

// ─── Main screen ──────────────────────────────────────────────────────────────

type ProfileTab = 'Posts' | 'Recipes';
const PROFILE_TAB_QUERY_BY_KEY: Record<ProfileTab, string> = {
  Posts: 'posts',
  Recipes: 'recipes',
};

const getProfileTabFromQuery = (value: string | null): ProfileTab =>
  value?.toLowerCase() === PROFILE_TAB_QUERY_BY_KEY.Recipes ? 'Recipes' : 'Posts';

const PROFILE_PAGE_SIZE = 8;

type FeedState<T> = {
  items: T[];
  page: number;
  hasMore: boolean;
  loadingMore: boolean;
};

type ProfileCacheEntry = {
  profileMeta: PublicProfile | null;
  postsFeed: FeedState<PublicProfile['posts'][0]>;
  recipesFeed: FeedState<PublicProfile['recipes'][0]>;
  recipeSearchQuery: string;
  activeRecipeFilter: RecipeFilterChip;
  scrollY: number;
};

const profileFeedCache = new Map<string, ProfileCacheEntry>();
type RecipeFilterChip = 'all' | 'high-protein' | 'breakfast' | 'lunch' | 'dinner' | 'snacks' | 'recent';

const RECIPE_FILTER_OPTIONS: Array<{ key: RecipeFilterChip; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'high-protein', label: 'High Protein' },
  { key: 'breakfast', label: 'Breakfast' },
  { key: 'lunch', label: 'Lunch' },
  { key: 'dinner', label: 'Dinner' },
  { key: 'snacks', label: 'Snacks' },
  { key: 'recent', label: 'Recently Used' },
];

export function Profile() {
  const { username: paramUsername } = useParams<{ username: string }>();
  const { user } = useAuth();
  const { addMeal, addRecipe, refreshRecipes, meals, userProfile, setUserProfile, units } = useApp();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const isOwnProfile = !paramUsername || paramUsername === user?.username;
  const targetUsername = paramUsername ?? user?.username ?? null;

  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [postsFeed, setPostsFeed] = useState<FeedState<PublicProfile['posts'][0]>>({
    items: [],
    page: 0,
    hasMore: true,
    loadingMore: false,
  });
  const [recipesFeed, setRecipesFeed] = useState<FeedState<PublicProfile['recipes'][0]>>({
    items: [],
    page: 0,
    hasMore: true,
    loadingMore: false,
  });
  const [activeTab, setActiveTab] = useState<ProfileTab>(() => getProfileTabFromQuery(searchParams.get('tab')));
  const [followLoading, setFollowLoading] = useState(false);
  const [deletingRecipeId, setDeletingRecipeId] = useState<string | null>(null);
  const [confirmDeleteRecipeId, setConfirmDeleteRecipeId] = useState<string | null>(null);
  const [sharingRecipeId, setSharingRecipeId] = useState<string | null>(null);
  const [savingRecipeId, setSavingRecipeId] = useState<string | null>(null);
  const [loggingRecipeId, setLoggingRecipeId] = useState<string | null>(null);
  const [recipeSearchQuery, setRecipeSearchQuery] = useState('');
  const [activeRecipeFilter, setActiveRecipeFilter] = useState<RecipeFilterChip>('all');
  const [viewingRecipe, setViewingRecipe] = useState<PublicProfile['recipes'][0] | null>(null);
  const [isCreatingRecipe, setIsCreatingRecipe] = useState(false);
  const [recipeName, setRecipeName] = useState('');
  const [servings, setServings] = useState('1');
  const [ingredients, setIngredients] = useState<RecipeIngredientFormItem[]>([]);
  const [showFoodSearch, setShowFoodSearch] = useState(false);
  const [createIngredientSearchIndex, setCreateIngredientSearchIndex] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<FoodItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [createSubmitting, setCreateSubmitting] = useState(false);
  const [createPhotoFiles, setCreatePhotoFiles] = useState<File[]>([]);
  const createPhotoInputRef = useRef<HTMLInputElement>(null);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  const createPhotoPreviews = useMemo(
    () => createPhotoFiles.map((file) => URL.createObjectURL(file)),
    [createPhotoFiles]
  );

  useEffect(() => () => {
    createPhotoPreviews.forEach((url) => URL.revokeObjectURL(url));
  }, [createPhotoPreviews]);

  // ── Health section state (own profile only) ────────────────────────────────
  const isImperial = units === 'imperial';
  const weightUnit = isImperial ? 'lbs' : 'kg';
  const toDisplayWeight = useCallback(
    (kg: number) => (isImperial ? kgToLbs(kg) : Math.round(kg * 10) / 10),
    [isImperial]
  );
  const fromDisplayWeight = useCallback(
    (display: number) => (isImperial ? lbsToKg(display) : Math.round(display * 10) / 10),
    [isImperial]
  );

  const [goalDraft, setGoalDraft] = useState<UserProfile['goal']>('lose');
  const [activityDraft, setActivityDraft] = useState<UserProfile['activityLevel']>('moderate');
  const [targetWeightDraft, setTargetWeightDraft] = useState<string>('');
  const [savingGoals, setSavingGoals] = useState(false);
  const [logWeightOpen, setLogWeightOpen] = useState(false);
  const [weightInput, setWeightInput] = useState('');
  const [savingWeight, setSavingWeight] = useState(false);

  // Keep drafts in sync with userProfile (initial load + after recalc updates)
  useEffect(() => {
    if (!userProfile) return;
    setGoalDraft(userProfile.goal);
    setActivityDraft(userProfile.activityLevel);
    setTargetWeightDraft(
      userProfile.targetWeight != null ? String(toDisplayWeight(userProfile.targetWeight)) : ''
    );
  }, [userProfile, toDisplayWeight]);

  const goalsChanged =
    !!userProfile &&
    (goalDraft !== userProfile.goal ||
      activityDraft !== userProfile.activityLevel ||
      (targetWeightDraft === ''
        ? userProfile.targetWeight != null
        : fromDisplayWeight(Number(targetWeightDraft)) !== userProfile.targetWeight));

  const handleSaveGoals = useCallback(async () => {
    if (!userProfile || !goalsChanged) return;
    setSavingGoals(true);
    try {
      const nextTargetKg =
        targetWeightDraft.trim() === ''
          ? undefined
          : fromDisplayWeight(Number(targetWeightDraft));
      const draftProfile: UserProfile = {
        ...userProfile,
        goal: goalDraft,
        activityLevel: activityDraft,
        targetWeight: nextTargetKg,
      };
      await setUserProfile(draftProfile);
      toast.success('Goals saved — targets updated');
    } catch {
      toast.error('Couldn’t save your goals. Please try again.');
    } finally {
      setSavingGoals(false);
    }
  }, [
    userProfile,
    goalsChanged,
    goalDraft,
    activityDraft,
    targetWeightDraft,
    fromDisplayWeight,
    setUserProfile,
  ]);

  // ── Phase 2 state: HealthKit + activity + card-swap ─────────────────────────
  const platform = useMemo(() => Capacitor.getPlatform(), []);
  const isIOSPlatform = platform === 'ios';

  const [healthConnState, setHealthConnState] = useState<HealthConnectionState>('none');
  const [healthPerms, setHealthPerms] = useState<HealthPermissions>({
    weight: false, steps: false, activeEnergy: false, exercise: false, sleep: false,
  });
  const [syncingHealth, setSyncingHealth] = useState(false);
  const [manualActivityOn, setManualActivityOn] = useState(false);
  const [todayActivity, setTodayActivity] = useState<ActivityEntry | null>(null);
  const [focusedMetric, setFocusedMetric] = useState<MetricKey>('weight');
  const [secondaryOrder, setSecondaryOrder] = useState<MetricKey[]>(['steps', 'activeCal', 'exercise', 'sleep']);

  // Derived goals (override or activity-level default)
  const activityDefaults = ACTIVITY_DEFAULTS[userProfile?.activityLevel ?? 'moderate'];
  const stepGoal = userProfile?.stepGoal ?? activityDefaults.steps;
  const activeCalGoal = userProfile?.activeCalorieGoal ?? activityDefaults.cal;
  const exerciseGoalMin = userProfile?.exerciseGoalMinutes ?? activityDefaults.exerciseMin;
  const sleepGoalMin = userProfile?.sleepGoalMinutes ?? DEFAULT_SLEEP_GOAL_MIN;

  // Per-metric manual flag — when not on iOS or HealthKit isn't providing that data type
  const stepsManual = !isIOSPlatform || healthConnState === 'none' || !healthPerms.steps;
  const calManual = !isIOSPlatform || healthConnState === 'none' || !healthPerms.activeEnergy;
  const exerciseManual = !isIOSPlatform || healthConnState === 'none' || !healthPerms.exercise;
  const sleepManual = !isIOSPlatform || healthConnState === 'none' || !healthPerms.sleep;

  const showActivitySection =
    isOwnProfile &&
    ((isIOSPlatform && (healthConnState === 'full' || healthConnState === 'partial' || manualActivityOn)) ||
      (!isIOSPlatform && manualActivityOn));

  // Manual entry dialogs
  const [stepsLogOpen, setStepsLogOpen] = useState(false);
  const [stepsInput, setStepsInput] = useState('');
  const [savingSteps, setSavingSteps] = useState(false);
  const [activeCalLogOpen, setActiveCalLogOpen] = useState(false);
  const [activeCalInput, setActiveCalInput] = useState('');
  const [savingActiveCal, setSavingActiveCal] = useState(false);
  const [exerciseLogOpen, setExerciseLogOpen] = useState(false);
  const [exerciseDurationInput, setExerciseDurationInput] = useState('');
  const [savingExercise, setSavingExercise] = useState(false);
  const [sleepLogOpen, setSleepLogOpen] = useState(false);
  const [sleepHoursInput, setSleepHoursInput] = useState('');
  const [sleepMinutesInput, setSleepMinutesInput] = useState('');
  const [savingSleep, setSavingSleep] = useState(false);

  // Edit Activity Goals dialog
  const [editActivityGoalsOpen, setEditActivityGoalsOpen] = useState(false);
  const [stepGoalDraft, setStepGoalDraft] = useState(String(stepGoal));
  const [calGoalDraft, setCalGoalDraft] = useState(String(activeCalGoal));
  const [exerciseGoalDraft, setExerciseGoalDraft] = useState(String(exerciseGoalMin));
  const [sleepGoalHoursDraft, setSleepGoalHoursDraft] = useState(String(Math.floor(sleepGoalMin / 60)));

  // Swap focused metric with one of the secondary cards
  const swapFocusTo = useCallback((next: MetricKey) => {
    if (next === focusedMetric) return;
    setSecondaryOrder((order) => {
      const idx = order.indexOf(next);
      if (idx === -1) return order;
      const newOrder = [...order];
      newOrder[idx] = focusedMetric;
      return newOrder;
    });
    setFocusedMetric(next);
  }, [focusedMetric]);

  // Load today's activity from backend (always — even if HealthKit not connected)
  useEffect(() => {
    if (!isOwnProfile) return;
    let cancelled = false;
    activityService.getToday()
      .then((entry) => { if (!cancelled) setTodayActivity(entry); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [isOwnProfile]);

  // Load user settings (manual activity opt-in)
  useEffect(() => {
    if (!isOwnProfile) return;
    let cancelled = false;
    userSettingsService.getSettings()
      .then((s) => { if (!cancelled) setManualActivityOn(Boolean(s.manualActivityTracking)); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [isOwnProfile]);

  // Three-tier HealthKit sync strategy:
  //
  //  1. On every Profile mount (if already connected) → fast "today only" sync
  //     using single-day reads. Lowest latency, keeps the cards fresh.
  //  2. On manual "Sync now" button tap → 30-day catch-up via bulk endpoints.
  //     Covers users who've been away for a few weeks.
  //  3. On (re)enable toggle → 90-day backfill so the Metrics charts have
  //     enough data to render trend views right after connect / reconnect.
  //
  // Bulk upserts are idempotent so re-running any tier is safe; nothing
  // duplicates server-side.

  // Tier 1 — fast today-only sync (single-day reads)
  const syncTodayFromHealthKit = useCallback(async () => {
    if (!isIOSPlatform) return;
    setSyncingHealth(true);
    try {
      const perms = await healthService.checkAuthorization();
      const state = healthService.connectionStateFromPerms(perms);
      setHealthPerms(perms);
      setHealthConnState(state);
      if (state === 'none') return;

      const [latestWeightKg, steps, calories, exercise, sleepMinutes] = await Promise.all([
        perms.weight       ? healthService.readLatestWeightKg()        : Promise.resolve(null),
        perms.steps        ? healthService.readTodayStepCount()        : Promise.resolve(null),
        perms.activeEnergy ? healthService.readTodayActiveCalories()   : Promise.resolve(null),
        perms.exercise     ? healthService.readTodayExercise()         : Promise.resolve(null),
        perms.sleep        ? healthService.readLastNightSleepMinutes() : Promise.resolve(null),
      ]);

      const hasAnyActivity = steps != null || calories != null || exercise != null || sleepMinutes != null;
      if (hasAnyActivity) {
        const entry = await activityService.upsert({
          source: 'healthkit',
          steps: steps != null ? Math.round(steps) : undefined,
          activeCalories: calories != null ? Math.round(calories) : undefined,
          workoutMinutes: exercise != null ? Math.round(exercise.minutes) : undefined,
          workoutSessions: exercise != null ? exercise.sessions : undefined,
          sleepMinutes: sleepMinutes != null ? Math.round(sleepMinutes) : undefined,
        });
        setTodayActivity(entry);
      }

      if (latestWeightKg != null && userProfile) {
        const diff = Math.abs(latestWeightKg - userProfile.weight);
        if (diff >= 0.1) {
          await weightService.upsert({ weightKg: latestWeightKg, source: 'healthkit' });
          const draft: UserProfile = { ...userProfile, weight: latestWeightKg };
          const next = await recalculateNutritionTargets(draft, user?.dietaryPreference);
          await setUserProfile(next);
        }
      }
    } catch {
      // Silently swallow — user can retry via Sync now
    } finally {
      setSyncingHealth(false);
    }
  }, [isIOSPlatform, userProfile, setUserProfile, user?.dietaryPreference]);

  // Tiers 2 + 3 — range sync via bulk endpoints
  const syncRangeFromHealthKit = useCallback(async (daysBack: number) => {
    if (!isIOSPlatform) return;
    setSyncingHealth(true);
    try {
      const perms = await healthService.checkAuthorization();
      const state = healthService.connectionStateFromPerms(perms);
      setHealthPerms(perms);
      setHealthConnState(state);
      if (state === 'none') return;

      const yearsToRead = Math.max(1, Math.ceil(daysBack / 365));
      const [weightHistory, activitySummaries] = await Promise.all([
        perms.weight
          ? healthService.readWeightHistory(yearsToRead)
          : Promise.resolve([] as { date: string; weightKg: number }[]),
        healthService.readDailyActivitySummaries(yearsToRead),
      ]);

      const cutoff = new Date();
      cutoff.setDate(cutoff.getDate() - daysBack);
      const cutoffKey = cutoff.toISOString().slice(0, 10);
      const weightToUpsert = weightHistory.filter((w) => w.date >= cutoffKey);
      const activityToUpsert = activitySummaries.filter((a) => a.date >= cutoffKey);

      if (weightToUpsert.length > 0) {
        await weightService.bulkUpsert(
          weightToUpsert.map((w) => ({ date: w.date, weightKg: w.weightKg, source: 'healthkit' as const })),
        );
      }
      if (activityToUpsert.length > 0) {
        await activityService.bulkUpsert(
          activityToUpsert.map((a) => ({
            date: a.date,
            steps: a.steps,
            activeCalories: a.activeCalories,
            workoutMinutes: a.workoutMinutes,
            workoutSessions: a.workoutSessions,
            sleepMinutes: a.sleepMinutes,
            source: 'healthkit' as const,
          })),
        );
      }

      // Refresh today's activity card from backend
      try {
        const todayEntry = await activityService.getToday();
        setTodayActivity(todayEntry);
      } catch {/* non-fatal */}

      // Sync the cached current weight + recalc macros if Apple Health's latest differs
      const latestWeight = weightHistory.length > 0 ? weightHistory[weightHistory.length - 1] : null;
      if (latestWeight && userProfile) {
        const diff = Math.abs(latestWeight.weightKg - userProfile.weight);
        if (diff >= 0.1) {
          const draft: UserProfile = { ...userProfile, weight: latestWeight.weightKg };
          const next = await recalculateNutritionTargets(draft, user?.dietaryPreference);
          await setUserProfile(next);
        }
      }
    } catch {
      // Silently swallow — user can retry via Sync now
    } finally {
      setSyncingHealth(false);
    }
  }, [isIOSPlatform, userProfile, setUserProfile, user?.dietaryPreference]);

  // On mount: if previously connected, do the fast today-only sync
  useEffect(() => {
    if (!isOwnProfile || !isIOSPlatform) return;
    if (!healthService.getStoredPreference()) return;
    syncTodayFromHealthKit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOwnProfile, isIOSPlatform]);

  const handleConnectHealthKit = useCallback(async () => {
    if (!isIOSPlatform) return;
    setSyncingHealth(true);
    try {
      const perms = await healthService.requestAuthorization();
      const state = healthService.connectionStateFromPerms(perms);
      setHealthPerms(perms);
      setHealthConnState(state);
      if (state === 'none') {
        toast.error('Apple Health access was not granted');
        return;
      }
      // Tier 3: 90-day backfill on (re)enable
      await syncRangeFromHealthKit(HEALTHKIT_ON_CONNECT_DAYS);
      toast.success('Apple Health connected · synced last 90 days');
    } catch {
      toast.error('Couldn’t connect Apple Health');
    } finally {
      setSyncingHealth(false);
    }
  }, [isIOSPlatform, syncRangeFromHealthKit]);

  const handleDisconnectHealthKit = useCallback(() => {
    healthService.setStoredPreference(false);
    setHealthConnState('none');
    setHealthPerms({ weight: false, steps: false, activeEnergy: false, exercise: false, sleep: false });
    toast.success('Apple Health disconnected — past entries preserved');
  }, []);

  // Tier 2 — manual Sync now click pulls last 30 days
  const handleSyncNow = useCallback(() => {
    syncRangeFromHealthKit(HEALTHKIT_ON_SYNC_CLICK_DAYS);
  }, [syncRangeFromHealthKit]);

  const handleToggleManualActivity = useCallback(async (next: boolean) => {
    setManualActivityOn(next);
    try {
      await userSettingsService.updateSettings({ manualActivityTracking: next });
    } catch {
      setManualActivityOn(!next);
      toast.error('Couldn’t update activity tracking');
    }
  }, []);

  const handleSaveSteps = useCallback(async () => {
    const parsed = Number(stepsInput.replace(/[^0-9]/g, ''));
    if (!Number.isFinite(parsed) || parsed < 0) { toast.error('Enter a valid step count'); return; }
    setSavingSteps(true);
    try {
      const entry = await activityService.upsert({
        source: 'manual',
        steps: Math.round(parsed),
        activeCalories: todayActivity?.activeCalories ?? undefined,
        workoutMinutes: todayActivity?.workoutMinutes ?? undefined,
        workoutSessions: todayActivity?.workoutSessions ?? undefined,
        sleepMinutes: todayActivity?.sleepMinutes ?? undefined,
      });
      setTodayActivity(entry);
      setStepsLogOpen(false);
      setStepsInput('');
      toast.success('Steps saved');
    } catch {
      toast.error('Couldn’t save steps');
    } finally {
      setSavingSteps(false);
    }
  }, [stepsInput, todayActivity]);

  const handleSaveActiveCal = useCallback(async () => {
    const parsed = Number(activeCalInput.replace(/[^0-9]/g, ''));
    if (!Number.isFinite(parsed) || parsed < 0) { toast.error('Enter a valid calorie amount'); return; }
    setSavingActiveCal(true);
    try {
      const entry = await activityService.upsert({
        source: 'manual',
        steps: todayActivity?.steps ?? undefined,
        activeCalories: Math.round(parsed),
        workoutMinutes: todayActivity?.workoutMinutes ?? undefined,
        workoutSessions: todayActivity?.workoutSessions ?? undefined,
        sleepMinutes: todayActivity?.sleepMinutes ?? undefined,
      });
      setTodayActivity(entry);
      setActiveCalLogOpen(false);
      setActiveCalInput('');
      toast.success('Active calories saved');
    } catch {
      toast.error('Couldn’t save active calories');
    } finally {
      setSavingActiveCal(false);
    }
  }, [activeCalInput, todayActivity]);

  const handleSaveExercise = useCallback(async () => {
    const parsed = Number(exerciseDurationInput.replace(/[^0-9]/g, ''));
    if (!Number.isFinite(parsed) || parsed <= 0) { toast.error('Enter a session duration'); return; }
    setSavingExercise(true);
    try {
      const entry = await activityService.upsert({
        source: 'manual',
        steps: todayActivity?.steps ?? undefined,
        activeCalories: todayActivity?.activeCalories ?? undefined,
        workoutMinutes: (todayActivity?.workoutMinutes ?? 0) + Math.round(parsed),
        workoutSessions: (todayActivity?.workoutSessions ?? 0) + 1,
        sleepMinutes: todayActivity?.sleepMinutes ?? undefined,
      });
      setTodayActivity(entry);
      setExerciseLogOpen(false);
      setExerciseDurationInput('');
      toast.success('Exercise session logged');
    } catch {
      toast.error('Couldn’t save exercise');
    } finally {
      setSavingExercise(false);
    }
  }, [exerciseDurationInput, todayActivity]);

  const handleSaveSleep = useCallback(async () => {
    const h = Number(sleepHoursInput.replace(/[^0-9]/g, '')) || 0;
    const m = Number(sleepMinutesInput.replace(/[^0-9]/g, '')) || 0;
    const total = h * 60 + m;
    if (total <= 0) { toast.error('Enter how long you slept'); return; }
    setSavingSleep(true);
    try {
      const entry = await activityService.upsert({
        source: 'manual',
        steps: todayActivity?.steps ?? undefined,
        activeCalories: todayActivity?.activeCalories ?? undefined,
        workoutMinutes: todayActivity?.workoutMinutes ?? undefined,
        workoutSessions: todayActivity?.workoutSessions ?? undefined,
        sleepMinutes: total,
      });
      setTodayActivity(entry);
      setSleepLogOpen(false);
      setSleepHoursInput('');
      setSleepMinutesInput('');
      toast.success('Sleep logged');
    } catch {
      toast.error('Couldn’t save sleep');
    } finally {
      setSavingSleep(false);
    }
  }, [sleepHoursInput, sleepMinutesInput, todayActivity]);

  const handleSaveActivityGoals = useCallback(async () => {
    if (!userProfile) return;
    const next: UserProfile = {
      ...userProfile,
      stepGoal: Number(stepGoalDraft) || null,
      activeCalorieGoal: Number(calGoalDraft) || null,
      exerciseGoalMinutes: Number(exerciseGoalDraft) || null,
      sleepGoalMinutes: (Number(sleepGoalHoursDraft) || 8) * 60,
    };
    try {
      await setUserProfile(next);
      setEditActivityGoalsOpen(false);
      toast.success('Activity goals updated');
    } catch {
      toast.error('Couldn’t save goals');
    }
  }, [userProfile, stepGoalDraft, calGoalDraft, exerciseGoalDraft, sleepGoalHoursDraft, setUserProfile]);

  // ── Override handleLogWeight to ALSO persist history and write back to HealthKit ──
  const handleLogWeight = useCallback(async () => {
    if (!userProfile) return;
    const parsed = Number(weightInput);
    if (!parsed || parsed <= 0) { toast.error('Enter a valid weight'); return; }
    setSavingWeight(true);
    try {
      const weightKg = fromDisplayWeight(parsed);
      // Persist to weight history (always, no matter the source)
      await weightService.upsert({ weightKg, source: 'manual' });
      // Update cached current + recalc macros
      const draftProfile: UserProfile = { ...userProfile, weight: weightKg };
      const next = await recalculateNutritionTargets(draftProfile, user?.dietaryPreference);
      await setUserProfile(next);
      // Best-effort write back to Apple Health when scope granted
      if (healthPerms.weight) {
        healthService.writeWeightKg(weightKg);
      }
      setLogWeightOpen(false);
      setWeightInput('');
      toast.success('Weight logged — targets updated');
    } catch {
      toast.error('Couldn’t save weight. Please try again.');
    } finally {
      setSavingWeight(false);
    }
  }, [userProfile, weightInput, fromDisplayWeight, setUserProfile, user?.dietaryPreference, healthPerms.weight]);

  useEffect(() => {
    setActiveTab(getProfileTabFromQuery(searchParams.get('tab')));
  }, [searchParams]);

  useEffect(() => {
    if (searchParams.get('create') !== '1' || !isOwnProfile) return;
    setIsCreatingRecipe(true);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('create');
    nextParams.delete('source');
    setSearchParams(nextParams, { replace: true });
  }, [isOwnProfile, searchParams, setSearchParams]);

  const handleSearch = useCallback(async (q: string) => {
    if (!q.trim()) {
      setSearchResults([]);
      return;
    }
    setSearching(true);
    try {
      const res = await searchFoods(q, 20);
      setSearchResults(res.foods);
    } catch {
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  }, []);

  useEffect(() => {
    if (!showFoodSearch) return;
    const t = setTimeout(() => handleSearch(searchQuery), 400);
    return () => clearTimeout(t);
  }, [searchQuery, showFoodSearch, handleSearch]);

  const clearCreateRecipeForm = () => {
    setRecipeName('');
    setServings('1');
    setIngredients([]);
    setCreatePhotoFiles([]);
    setCreateIngredientSearchIndex(null);
    setSearchQuery('');
    setSearchResults([]);
  };

  const fetchProfile = useCallback(() => {
    if (!targetUsername) {
      setError('No username found. Visit Settings to set up your profile.');
      setLoading(false);
      return;
    }

    const cache = profileFeedCache.get(targetUsername);
    if (cache && cache.recipeSearchQuery === recipeSearchQuery && cache.activeRecipeFilter === activeRecipeFilter) {
      setProfile(cache.profileMeta);
      setPostsFeed(cache.postsFeed);
      setRecipesFeed(cache.recipesFeed);
      setLoading(false);
      setError(null);
      requestAnimationFrame(() => window.scrollTo({ top: cache.scrollY, behavior: 'auto' }));
      return;
    }

    setLoading(true);
    setError(null);
    userService.getProfile(targetUsername, {
      postsPage: 1,
      postsLimit: PROFILE_PAGE_SIZE,
      recipesPage: 1,
      recipesLimit: PROFILE_PAGE_SIZE,
      recipeSearch: recipeSearchQuery,
      recipeFilter: activeRecipeFilter,
    })
      .then((data) => {
        setProfile(data);
        setPostsFeed({
          items: data.posts ?? [],
          page: data.postsPagination?.page ?? 1,
          hasMore: (data.postsPagination?.page ?? 1) < (data.postsPagination?.pages ?? 1),
          loadingMore: false,
        });
        setRecipesFeed({
          items: data.recipes ?? [],
          page: data.recipesPagination?.page ?? 1,
          hasMore: (data.recipesPagination?.page ?? 1) < (data.recipesPagination?.pages ?? 1),
          loadingMore: false,
        });
      })
      .catch((err) => setError(err.message ?? 'Failed to load profile.'))
      .finally(() => setLoading(false));
  }, [activeRecipeFilter, recipeSearchQuery, targetUsername]);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  useEffect(() => {
    if (!targetUsername || loading || error) return;
    profileFeedCache.set(targetUsername, {
      profileMeta: profile,
      postsFeed,
      recipesFeed,
      recipeSearchQuery,
      activeRecipeFilter,
      scrollY: window.scrollY,
    });
  }, [targetUsername, loading, error, profile, postsFeed, recipesFeed, recipeSearchQuery, activeRecipeFilter]);

  const toggleFollow = async () => {
    if (!profile || isOwnProfile || followLoading) return;
    setFollowLoading(true);
    try {
      const action = profile.relationship?.isFollowing
        ? userService.unfollowUser(profile.user.username)
        : userService.followUser(profile.user.username);
      const result = await action;
      setProfile((prev) => prev ? ({ ...prev, relationship: result.relationship, social: result.counts }) : prev);
    } catch {
      toast.error(profile.relationship?.isFollowing ? 'Failed to unfollow' : 'Failed to follow');
    } finally {
      setFollowLoading(false);
    }
  };

  const confirmDeleteRecipe = async () => {
    const recipeId = confirmDeleteRecipeId;
    if (!recipeId || !isOwnProfile || deletingRecipeId) return;
    setDeletingRecipeId(recipeId);
    try {
      await recipeService.deleteRecipe(recipeId);
      setRecipesFeed((prev) => ({ ...prev, items: prev.items.filter((r) => r._id !== recipeId) }));
      toast.success('Recipe deleted.');
    } catch {
      toast.error('Failed to delete recipe.');
    } finally {
      setDeletingRecipeId(null);
      setConfirmDeleteRecipeId(null);
    }
  };

  const shareRecipe = async (recipe: PublicProfile['recipes'][0]) => {
    if (sharingRecipeId) return;
    setSharingRecipeId(recipe._id);
    try {
      // Fetch photo blobs from the client-side URLs so we can re-upload them.
      // This handles recipes whose GridFS files were lost — the cached URL is the source of truth.
      let mediaFiles: File[] | undefined;
      if (recipe.photoUrls?.length) {
        const blobs = await Promise.allSettled(
          recipe.photoUrls.map(async (url) => {
            const res = await fetch(url);
            if (!res.ok) throw new Error('fetch failed');
            const blob = await res.blob();
            return new File([blob], 'photo.jpg', { type: blob.type || 'image/jpeg' });
          })
        );
        const files = blobs.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
        if (files.length > 0) mediaFiles = files;
      }

      await communityService.createPost({
        caption: `${recipe.name} • shared from my recipes`,
        tab: 'Meals',
        recipeId: recipe._id,
        mediaType: mediaFiles?.length ? 'photo' : undefined,
        mediaFiles,
        mealName: recipe.name,
        macros: {
          calories: Math.round(recipe.perServingNutrition.calories),
          protein: Math.round(recipe.perServingNutrition.protein),
          carbs: Math.round(recipe.perServingNutrition.carbs),
          fat: Math.round(recipe.perServingNutrition.fat),
          fiber: Math.round(recipe.perServingNutrition.fiber ?? 0),
        },
      });
      toast.success(`"${recipe.name}" shared to community!`);
    } catch {
      toast.error('Failed to share recipe.');
    } finally {
      setSharingRecipeId(null);
    }
  };

  const logRecipe = async (recipe: PublicProfile['recipes'][0]) => {
    if (loggingRecipeId) return;
    setLoggingRecipeId(recipe._id);
    try {
      const servings = Math.max(recipe.servings || 1, 1);
      const ingredients = recipe.ingredients ?? [];
      if (ingredients.length === 0) {
        // No ingredients — log as a single food item using per-serving nutrition
        await addMeal({
          type: 'lunch',
          foodItem: {
            id: recipe._id,
            name: recipe.name,
            calories: recipe.perServingNutrition.calories,
            protein: recipe.perServingNutrition.protein,
            carbs: recipe.perServingNutrition.carbs,
            fat: recipe.perServingNutrition.fat,
            fiber: recipe.perServingNutrition.fiber ?? 0,
            servingSize: 1,
            servingUnit: 'serving',
          },
          quantity: 1,
          timestamp: new Date(),
        });
        toast.success(`${recipe.name} logged to lunch!`);
      } else {
        const perServingIngredients = ingredients.map(ing => ({
          ...ing,
          quantity: ing.quantity / servings,
        }));
        const results = await Promise.allSettled(perServingIngredients.map((ing, idx) => addMeal({
          type: 'lunch',
          foodItem: {
            id: ing.foodItem.id ?? `${recipe._id}-${idx}`,
            name: ing.foodItem.name,
            calories: ing.foodItem.calories ?? 0,
            protein: ing.foodItem.protein ?? 0,
            carbs: ing.foodItem.carbs ?? 0,
            fat: ing.foodItem.fat ?? 0,
            fiber: ing.foodItem.fiber ?? 0,
            servingSize: ing.foodItem.servingSize ?? 1,
            servingUnit: ing.foodItem.servingUnit ?? 'g',
          },
          quantity: ing.quantity,
          timestamp: new Date(),
        })));
        const failures = results.filter(r => r.status === 'rejected').length;
        if (failures > 0) {
          toast.error(`${failures} ingredient${failures > 1 ? 's' : ''} failed to log`);
        } else {
          toast.success(`${recipe.name} logged to lunch!`);
        }
      }
      setViewingRecipe(null);
    } catch {
      toast.error('Failed to log recipe.');
    } finally {
      setLoggingRecipeId(null);
    }
  };

  const saveRecipe = async (recipe: PublicProfile['recipes'][0]) => {
    if (isOwnProfile || savingRecipeId) return;
    setSavingRecipeId(recipe._id);
    try {
      const fallbackPhotoUrls = (recipe.photoUrls ?? []).filter((url): url is string =>
        typeof url === 'string' && /^https?:\/\//i.test(url),
      );
      await recipeService.saveExternalRecipe(recipe._id, {
        name: recipe.name,
        fallbackPhotoUrls,
      });
      toast.success(`"${recipe.name}" saved to your recipes.`);
    } catch {
      toast.error('Failed to save recipe.');
    } finally {
      setSavingRecipeId(null);
    }
  };

  const handleCreateRecipe = async () => {
    if (!recipeName.trim() || ingredients.length === 0) {
      toast.error('Add a name and at least one ingredient');
      return;
    }
    setCreateSubmitting(true);
    try {
      const payloadIngredients = ingredients.map(toRecipeIngredientPayload);
      const servingsValue = parseInt(servings) || 1;
      const { total, perServing } = calculateNutritionFromIngredients(payloadIngredients, servingsValue);
      const createdRecipe = await addRecipe({
        name: recipeName.trim(),
        ingredients: payloadIngredients,
        servings: servingsValue,
        totalNutrition: total,
        perServingNutrition: perServing,
      });
      if (createPhotoFiles.length > 0) {
        await recipeService.uploadPhotos(createdRecipe.id, createPhotoFiles);
      }
      await refreshRecipes();
      setIsCreatingRecipe(false);
      clearCreateRecipeForm();
      if (targetUsername) {
        const refreshed = await userService.getProfile(targetUsername, {
          postsPage: 1,
          postsLimit: PROFILE_PAGE_SIZE,
          recipesPage: 1,
          recipesLimit: PROFILE_PAGE_SIZE,
          recipeSearch: recipeSearchQuery,
          recipeFilter: activeRecipeFilter,
        });
        setProfile(refreshed);
        setPostsFeed({
          items: refreshed.posts ?? [],
          page: refreshed.postsPagination?.page ?? 1,
          hasMore: (refreshed.postsPagination?.page ?? 1) < (refreshed.postsPagination?.pages ?? 1),
          loadingMore: false,
        });
        setRecipesFeed({
          items: refreshed.recipes ?? [],
          page: refreshed.recipesPagination?.page ?? 1,
          hasMore: (refreshed.recipesPagination?.page ?? 1) < (refreshed.recipesPagination?.pages ?? 1),
          loadingMore: false,
        });
      }
      toast.success('Recipe saved!');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save recipe. Please try again.');
    } finally {
      setCreateSubmitting(false);
    }
  };

  const streak: StreakData | null = profile?.streak ?? null;
  const relationship = profile?.relationship ?? { isFollowing: false, followsYou: false, isFriend: false };

  // Combine posts + meal posts, sorted by newest first
  const allPosts = [...postsFeed.items].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  const recipes = recipesFeed.items;
  const filteredRecipes = useMemo(() => recipes, [recipes]);
  const availableRecipeFilters = useMemo(() => {
    const availableCategories = new Set(
      recipes
        .map((recipe) => recipe.category?.toLowerCase())
        .filter((category): category is string => Boolean(category))
    );

    return RECIPE_FILTER_OPTIONS.filter((filter) => {
      if (filter.key === 'breakfast') return availableCategories.has('breakfast');
      if (filter.key === 'lunch') return availableCategories.has('lunch');
      if (filter.key === 'dinner') return availableCategories.has('dinner');
      if (filter.key === 'snacks') return availableCategories.has('snack');
      return true;
    });
  }, [recipes]);

  useEffect(() => {
    const activeFilterIsAvailable = availableRecipeFilters.some((filter) => filter.key === activeRecipeFilter);
    if (!activeFilterIsAvailable) {
      setActiveRecipeFilter('all');
    }
  }, [activeRecipeFilter, availableRecipeFilters]);

  const featuredRecipeId = useMemo(() => {
    if (filteredRecipes.length === 0) return null;
    return [...filteredRecipes]
      .sort((a, b) => (b.perServingNutrition.protein + b.perServingNutrition.calories * 0.01) - (a.perServingNutrition.protein + a.perServingNutrition.calories * 0.01))[0]?._id ?? filteredRecipes[0]?._id;
  }, [filteredRecipes]);

  const recipeIntelligenceLabel = (recipe: PublicProfile['recipes'][0], idx: number) => {
    if (idx === 0) return 'Most used this week';
    if (Math.round(recipe.perServingNutrition.protein) >= 30) return 'High protein';
    const daysSinceCreate = Math.floor((Date.now() - new Date(recipe.createdAt).getTime()) / (1000 * 60 * 60 * 24));
    if (daysSinceCreate <= 10) return 'Recently added';
    if ((recipe.ingredients ?? []).length <= 5) return 'Quick meal';
    return `Logged ${Math.max(2, (recipe.ingredients?.length ?? 2) + 2)} times`;
  };

  const tabItems: Array<{ key: ProfileTab; label: string }> = [
    { key: 'Posts', label: 'Posts' },
    { key: 'Recipes', label: 'Recipes' },
  ];

  const handleTabChange = (tab: ProfileTab) => {
    setActiveTab(tab);
    const next = new URLSearchParams(searchParams);
    next.set('tab', PROFILE_TAB_QUERY_BY_KEY[tab]);
    setSearchParams(next, { replace: true });
  };

  const loadMorePosts = useCallback(async () => {
    if (!targetUsername || postsFeed.loadingMore || !postsFeed.hasMore) return;
    setPostsFeed((prev) => ({ ...prev, loadingMore: true }));
    try {
      const nextPage = postsFeed.page + 1;
      const next = await userService.getProfile(targetUsername, {
        postsPage: nextPage,
        postsLimit: PROFILE_PAGE_SIZE,
        recipesPage: 1,
        recipesLimit: 1,
      });
      setPostsFeed((prev) => ({
        items: [...prev.items, ...(next.posts ?? [])],
        page: next.postsPagination?.page ?? nextPage,
        hasMore: (next.postsPagination?.page ?? nextPage) < (next.postsPagination?.pages ?? nextPage),
        loadingMore: false,
      }));
    } catch {
      setPostsFeed((prev) => ({ ...prev, loadingMore: false }));
      toast.error('Failed to load more posts');
    }
  }, [postsFeed.hasMore, postsFeed.loadingMore, postsFeed.page, targetUsername]);

  const loadMoreRecipes = useCallback(async () => {
    if (!targetUsername || recipesFeed.loadingMore || !recipesFeed.hasMore) return;
    setRecipesFeed((prev) => ({ ...prev, loadingMore: true }));
    try {
      const nextPage = recipesFeed.page + 1;
      const next = await userService.getProfile(targetUsername, {
        postsPage: 1,
        postsLimit: 1,
        recipesPage: nextPage,
        recipesLimit: PROFILE_PAGE_SIZE,
        recipeSearch: recipeSearchQuery,
        recipeFilter: activeRecipeFilter,
      });
      setRecipesFeed((prev) => ({
        items: [...prev.items, ...(next.recipes ?? [])],
        page: next.recipesPagination?.page ?? nextPage,
        hasMore: (next.recipesPagination?.page ?? nextPage) < (next.recipesPagination?.pages ?? nextPage),
        loadingMore: false,
      }));
    } catch {
      setRecipesFeed((prev) => ({ ...prev, loadingMore: false }));
      toast.error('Failed to load more recipes');
    }
  }, [activeRecipeFilter, recipeSearchQuery, recipesFeed.hasMore, recipesFeed.loadingMore, recipesFeed.page, targetUsername]);

  useEffect(() => {
    const node = loadMoreRef.current;
    if (!node) return;
    const observer = new IntersectionObserver((entries) => {
      if (!entries[0]?.isIntersecting) return;
      if (activeTab === 'Posts') loadMorePosts();
      if (activeTab === 'Recipes') loadMoreRecipes();
    }, { rootMargin: '320px 0px' });
    observer.observe(node);
    return () => observer.disconnect();
  }, [activeTab, loadMorePosts, loadMoreRecipes]);

  const u = profile?.user;
  const displayName = u?.username ?? targetUsername ?? '';
  const bg = avatarColour(displayName);
  const createRecipeNutrition = useMemo(() => {
    if (ingredients.length === 0) return { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 };
    return calculateNutritionFromIngredients(
      ingredients.map(toRecipeIngredientPayload),
      Math.max(parseInt(servings) || 1, 1)
    ).perServing;
  }, [ingredients, servings]);
  return (
    <LayoutGroup>
    <div className="pb-32 bg-white min-h-screen">
      <div className="max-w-sm md:max-w-[640px] mx-auto">

        {/* ── Header bar ── */}
        <div className="flex items-center justify-between px-4 pt-10 pb-2">
          {isOwnProfile ? (
            <span className="text-[22px] font-black tracking-tight text-[#2F5D50]">
              nutra <span className="text-[#7BA05B]">vida</span>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="w-9 h-9 rounded-full flex items-center justify-center text-gray-700 hover:bg-gray-100 active:scale-95 transition-transform"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}

          {isOwnProfile ? (
            <div className="flex items-center gap-1">
              <Link
                to="/people/search"
                className="w-9 h-9 rounded-full flex items-center justify-center text-gray-500 hover:bg-gray-100 active:scale-95 transition-transform"
              >
                <Search className="w-5 h-5" />
              </Link>
              <Link
                to="/settings"
                className="w-9 h-9 rounded-full flex items-center justify-center text-gray-500 hover:bg-gray-100 active:scale-95 transition-transform"
              >
                <Settings className="w-5 h-5" />
              </Link>
            </div>
          ) : (
            <Link
              to="/people/search"
              className="w-9 h-9 rounded-full flex items-center justify-center text-gray-500 hover:bg-gray-100 active:scale-95 transition-transform"
            >
              <Search className="w-5 h-5" />
            </Link>
          )}
        </div>

        {/* ── Profile hero ── */}
        {loading && (
          <div className="px-4 pt-16 pb-8 flex flex-col items-center">
            <div className="w-20 h-20 rounded-full bg-[#F5F5F5] animate-shimmer mb-4" />
            <div className="h-5 w-32 rounded-full bg-[#F5F5F5] animate-shimmer mb-2" />
            <div className="h-3 w-24 rounded-full bg-[#F5F5F5] animate-shimmer mb-6" />
            <div className="flex gap-3 w-full max-w-[280px]">
              <div className="flex-1 h-10 rounded-[16px] bg-[#F5F5F5] animate-shimmer" />
              <div className="flex-1 h-10 rounded-[16px] bg-[#F5F5F5] animate-shimmer" />
            </div>
            <div className="grid grid-cols-2 gap-3 w-full mt-8">
              {[0,1,2,3].map(i => (
                <div key={i} className="aspect-square rounded-[20px] bg-[#F5F5F5] animate-shimmer" />
              ))}
            </div>
          </div>
        )}

        {!loading && error && (
          <div className="mx-4 mt-8 p-6 rounded-[24px] bg-white border border-[#EDE6DF] shadow-[0_2px_12px_rgba(0,0,0,0.06)] text-center">
            <div className="w-12 h-12 rounded-full bg-[#F5F5F5] flex items-center justify-center mx-auto mb-3">
              <AlertCircle className="w-6 h-6 text-[#ADADAD]" />
            </div>
            <p className="text-[15px] font-semibold text-[#1A1A1A] mb-1">
              {error.includes('404') || error.includes('not found') ? 'User not found' : 'Couldn\'t load profile'}
            </p>
            <p className="text-[13px] text-[#6B7280] mb-4">{error}</p>
            <button
              type="button"
              onClick={fetchProfile}
              className="h-10 px-5 rounded-full bg-[#2F5D50] text-white text-[14px] font-bold active:scale-[0.97] transition-transform"
            >
              Try again
            </button>
            {isOwnProfile && (
              <Link to="/settings" className="mt-3 block text-[13px] font-bold text-[#2F5D50]">
                Go to Settings →
              </Link>
            )}
          </div>
        )}

        {!loading && !error && profile && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={SPRING_SMOOTH}
          >
            {/* Avatar + bio */}
            <motion.div className="flex flex-col items-center px-4 pt-6 pb-5" initial="hidden" animate="show" variants={{ hidden: {}, show: { transition: { staggerChildren: 0.05 } } }}>
              {/* Avatar with ring */}
              <motion.div variants={{ hidden: { opacity: 0, y: 8 }, show: { opacity: 1, y: 0 } }} transition={SPRING_SMOOTH} className="relative">
                <div className="w-[86px] h-[86px] rounded-full p-[3px]" style={{ background: 'linear-gradient(135deg, #2F5D50 0%, #7A8F6A 50%, #B06A4E 100%)' }}>
                  {u?.profilePhotoUrl ? (
                    <img
                      src={u.profilePhotoUrl}
                      alt={displayName}
                      className="w-full h-full rounded-full object-cover border-2 border-white"
                    />
                  ) : (
                    <div
                      className="w-full h-full rounded-full flex items-center justify-center border-2 border-white"
                      style={{ backgroundColor: bg }}
                    >
                      <span className="text-white font-black text-2xl">
                        {displayName[0]?.toUpperCase() ?? '?'}
                      </span>
                    </div>
                  )}
                </div>
              </motion.div>

              {/* Username */}
              <motion.h1 variants={{ hidden: { opacity: 0, y: 8 }, show: { opacity: 1, y: 0 } }} transition={SPRING_SMOOTH} className="mt-3 text-[21px] font-black text-[#1A1A1A] tracking-tight">
                @{displayName}
              </motion.h1>

              {/* Member since */}
              {u?.createdAt && (
                <span className="text-[11px] text-[#6B7280] mt-0.5 font-medium">
                  Member since {formatMemberSince(u.createdAt)}
                </span>
              )}

              {/* Social profile icons */}
              {(() => {
                const sl = u?.socialLinks;
                if (!sl) return null;
                const items = [
                  { key: 'instagram' as const, value: sl.instagram, icon: Instagram, label: 'Instagram', tint: '#B06A4E' },
                  { key: 'tiktok'    as const, value: sl.tiktok,    icon: Music2,    label: 'TikTok',    tint: '#1A1A1A' },
                  { key: 'facebook'  as const, value: sl.facebook,  icon: Facebook,  label: 'Facebook',  tint: '#2F5D50' },
                ].filter(it => typeof it.value === 'string' && it.value!.trim().length > 0);
                if (items.length === 0) return null;
                return (
                  <div className="mt-3 flex items-center gap-2">
                    {items.map(({ key, value, icon: Icon, label, tint }) => (
                      <a
                        key={key}
                        href={socialLinkUrl(key, value!)}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={label}
                        className="w-9 h-9 rounded-full bg-[#F5F5F5] border border-[#EDE6DF] flex items-center justify-center active:scale-[0.95] transition-transform"
                      >
                        <Icon className="w-4 h-4" style={{ color: tint }} strokeWidth={2} />
                      </a>
                    ))}
                  </div>
                );
              })()}

              {streak && streak.currentStreak > 0 && (
                <StreakBanner streak={streak.currentStreak} />
              )}

              {!isOwnProfile && (
                <button
                  type="button"
                  onClick={toggleFollow}
                  disabled={followLoading}
                  className={`mt-4 h-11 px-7 rounded-full text-[14px] font-bold flex items-center gap-2 transition-all active:scale-[0.97] shadow-sm ${relationship.isFollowing ? 'bg-[#F5F5F5] text-[#1A1A1A] border border-[#EDE6DF]' : 'bg-[#2F5D50] text-white shadow-[0_4px_14px_rgba(47,93,80,0.25)]'}`}
                >
                  {relationship.isFollowing ? <UserCheck className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
                  {followLoading ? 'Working...' : (relationship.isFollowing ? 'Following' : 'Follow')}
                </button>
              )}

              {isOwnProfile && (
                <Link
                  to="/settings"
                  className="mt-4 w-full max-w-[260px] h-11 rounded-full border border-[#EDE6DF] bg-white flex items-center justify-center gap-2 text-[13px] font-bold text-[#1A1A1A] active:bg-[#F5F5F5] transition-colors shadow-sm"
                >
                  <SquarePen className="w-4 h-4" />
                  Edit profile settings
                </Link>
              )}

              {/* ── Today's Macros (own profile only) ── */}
              {isOwnProfile && userProfile && (() => {
                const todayDateString = new Date().toDateString();
                const todaysMeals = meals.filter(m => new Date(m.timestamp).toDateString() === todayDateString);
                const consumed = {
                  calories: todaysMeals.reduce((s, m) => s + m.foodItem.calories * (m.quantity / m.foodItem.servingSize), 0),
                  protein: todaysMeals.reduce((s, m) => s + m.foodItem.protein * (m.quantity / m.foodItem.servingSize), 0),
                  carbs: todaysMeals.reduce((s, m) => s + m.foodItem.carbs * (m.quantity / m.foodItem.servingSize), 0),
                  fat: todaysMeals.reduce((s, m) => s + m.foodItem.fat * (m.quantity / m.foodItem.servingSize), 0),
                  fiber: todaysMeals.reduce((s, m) => s + (m.foodItem.fiber ?? 0) * (m.quantity / m.foodItem.servingSize), 0),
                };
                const target = {
                  calories: userProfile.dailyCalories,
                  protein: userProfile.macros.protein,
                  carbs: userProfile.macros.carbs,
                  fat: userProfile.macros.fat,
                  fiber: userProfile.macros.fiber,
                };
                const macroItems = [
                  { label: 'Calories', current: consumed.calories, target: target.calories, unit: 'cal', color: '#1A1A1A', bg: '#F5F5F5' },
                  { label: 'Protein', current: consumed.protein, target: target.protein, unit: 'g', color: '#2F5D50', bg: '#EDF4F2' },
                  { label: 'Carbs', current: consumed.carbs, target: target.carbs, unit: 'g', color: '#B06A4E', bg: '#FDF1EC' },
                  { label: 'Fat', current: consumed.fat, target: target.fat, unit: 'g', color: '#8A9A5B', bg: '#EEF4E8' },
                  { label: 'Fiber', current: consumed.fiber, target: target.fiber, unit: 'g', color: '#7A6A8A', bg: '#F2EFF7' },
                ];
                return (
                  <div className="mt-5 w-full px-1">
                    <p className="text-[10px] font-black text-[#6B7280] uppercase tracking-widest mb-2">Today&apos;s Nutrition</p>
                    <div className="flex gap-1.5">
                      {macroItems.map((m) => {
                        const remainingRaw = m.target - m.current;
                        const remaining = Math.max(0, Math.round(remainingRaw));
                        const over = remainingRaw < 0;
                        const pct = m.target > 0 ? Math.min(100, Math.round((m.current / m.target) * 100)) : 0;
                        return (
                          <div
                            key={m.label}
                            className="flex-1 rounded-[14px] px-2 py-3 flex flex-col items-center gap-1.5"
                            style={{ backgroundColor: m.bg }}
                          >
                            <span className="text-[9px] font-black uppercase tracking-widest" style={{ color: m.color, opacity: 0.7 }}>{m.label}</span>
                            <span className="text-[18px] font-black leading-none" style={{ color: m.color }}>
                              {over ? '0' : remaining}{m.unit}
                            </span>
                            <span className="text-[8px] font-black uppercase tracking-widest" style={{ color: m.color, opacity: 0.55 }}>
                              {over ? `${Math.round(Math.abs(remainingRaw))}${m.unit} over` : 'left'}
                            </span>
                            <div className="w-full h-1 rounded-full overflow-hidden" style={{ backgroundColor: m.color + '22' }}>
                              <div
                                className="h-full rounded-full"
                                style={{ backgroundColor: m.color, width: `${pct}%` }}
                              />
                            </div>
                            <span className="text-[10px] font-bold" style={{ color: m.color, opacity: 0.6 }}>
                              {Math.round(m.current)} / {Math.round(m.target)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

            </motion.div>

            {/* ── Health section (own profile only) ── */}
            {isOwnProfile && userProfile && (() => {
              const currentDisplay = toDisplayWeight(userProfile.weight);
              const targetDisplay = userProfile.targetWeight != null
                ? toDisplayWeight(userProfile.targetWeight)
                : null;
              const togo = targetDisplay != null ? +(currentDisplay - targetDisplay).toFixed(1) : null;

              const GOAL_OPTIONS = [
                { key: 'lose'     as const, emoji: '⚖️', label: 'Lose Weight'  },
                { key: 'maintain' as const, emoji: '🌱', label: 'Maintain'     },
                { key: 'build'    as const, emoji: '💪', label: 'Build Muscle' },
              ];
              const ACTIVITY_OPTIONS = [
                { key: 'sedentary'   as const, label: 'Sedentary',   hint: 'Desk job, little exercise' },
                { key: 'light'       as const, label: 'Light',       hint: '1–3 workouts/week' },
                { key: 'moderate'   as const, label: 'Moderate',     hint: '3–5 workouts/week' },
                { key: 'active'      as const, label: 'Active',      hint: '6–7 workouts/week' },
                { key: 'very-active' as const, label: 'Very Active', hint: 'Intense daily training' },
              ];

              // Activity values from today's backend entry (null/0 if nothing logged yet)
              const todaySteps = todayActivity?.steps ?? 0;
              const todayCal = todayActivity?.activeCalories ?? 0;
              const todayExerciseMin = todayActivity?.workoutMinutes ?? 0;
              const todayExerciseSessions = todayActivity?.workoutSessions ?? 0;
              const lastNightSleepMin = todayActivity?.sleepMinutes ?? 0;
              const sleepHoursDisplay = Math.floor(lastNightSleepMin / 60);
              const sleepMinutesDisplay = lastNightSleepMin % 60;
              const stepPct = stepGoal > 0 ? Math.min(100, Math.round((todaySteps / stepGoal) * 100)) : 0;
              const activeCalPct = activeCalGoal > 0 ? Math.min(100, Math.round((todayCal / activeCalGoal) * 100)) : 0;
              const exercisePct = exerciseGoalMin > 0 ? Math.min(100, Math.round((todayExerciseMin / exerciseGoalMin) * 100)) : 0;
              const sleepPct = sleepGoalMin > 0 ? Math.min(100, Math.round((lastNightSleepMin / sleepGoalMin) * 100)) : 0;

              type MetricCfg = {
                label: string;
                sectionLabel: string;
                icon: React.ElementType;
                color: string;
                bg: string;
                isManual: boolean;
                hasData: boolean;
                bigValue: React.ReactNode;
                smallValue: React.ReactNode;
                progressPct: number;
                goalLine: string;
                openLog: () => void;
                logLabel: string;
              };
              const metricConfig: Record<MetricKey, MetricCfg> = {
                weight: {
                  label: 'Weight', sectionLabel: 'Current Weight',
                  icon: Scale, color: '#2F5D50', bg: '#EDF4F2',
                  isManual: false, hasData: true,
                  bigValue: (<>{currentDisplay}<span className="text-[18px] font-bold text-[#8E8E8E] ml-1">{weightUnit}</span></>),
                  smallValue: (<>{currentDisplay}<span className="text-[11px] text-[#8E8E8E] ml-0.5">{weightUnit}</span></>),
                  progressPct: 0, goalLine: targetDisplay != null ? `Target ${targetDisplay} ${weightUnit}${togo !== 0 ? ` · ${Math.abs(togo!)} ${weightUnit} ${togo! > 0 ? 'to go' : 'past'}` : ''}` : '',
                  openLog: () => { setWeightInput(String(currentDisplay)); setLogWeightOpen(true); },
                  logLabel: 'Log Weight',
                },
                steps: {
                  label: 'Steps', sectionLabel: "Today's Steps",
                  icon: Footprints, color: '#B06A4E', bg: '#FDF1EC',
                  isManual: stepsManual, hasData: todaySteps > 0,
                  bigValue: todaySteps.toLocaleString(),
                  smallValue: todaySteps.toLocaleString(),
                  progressPct: stepPct, goalLine: `${todaySteps.toLocaleString()} / ${stepGoal.toLocaleString()} steps`,
                  openLog: () => { setStepsInput(String(todaySteps)); setStepsLogOpen(true); },
                  logLabel: 'Log Steps',
                },
                activeCal: {
                  label: 'Active Cal', sectionLabel: "Today's Active Calories",
                  icon: Flame, color: '#8A9A5B', bg: '#EEF4E8',
                  isManual: calManual, hasData: todayCal > 0,
                  bigValue: (<>{todayCal}<span className="text-[18px] font-bold text-[#8E8E8E] ml-1">kcal</span></>),
                  smallValue: todayCal,
                  progressPct: activeCalPct, goalLine: `${todayCal} / ${activeCalGoal} kcal`,
                  openLog: () => { setActiveCalInput(String(todayCal)); setActiveCalLogOpen(true); },
                  logLabel: 'Log Active Cal',
                },
                exercise: {
                  label: 'Exercise', sectionLabel: "Today's Exercise",
                  icon: Dumbbell, color: '#2F5D50', bg: '#EDF4F2',
                  isManual: exerciseManual, hasData: todayExerciseMin > 0,
                  bigValue: (<>{todayExerciseMin}<span className="text-[18px] font-bold text-[#8E8E8E] ml-1">min</span></>),
                  smallValue: (<>{todayExerciseMin}<span className="text-[11px] text-[#8E8E8E] ml-0.5">m</span></>),
                  progressPct: exercisePct,
                  goalLine: `${todayExerciseSessions} session${todayExerciseSessions === 1 ? '' : 's'} · ${exerciseGoalMin}m goal`,
                  openLog: () => { setExerciseDurationInput(''); setExerciseLogOpen(true); },
                  logLabel: 'Log Exercise',
                },
                sleep: {
                  label: 'Sleep', sectionLabel: "Last Night's Sleep",
                  icon: Timer, color: '#6B4F9A', bg: '#EEEAF4',
                  isManual: sleepManual, hasData: lastNightSleepMin > 0,
                  bigValue: (<>{sleepHoursDisplay}<span className="text-[18px] font-bold text-[#8E8E8E] ml-1">h</span>{sleepMinutesDisplay > 0 && (<> {sleepMinutesDisplay}<span className="text-[18px] font-bold text-[#8E8E8E] ml-1">m</span></>)}</>),
                  smallValue: (<>{sleepHoursDisplay}<span className="text-[11px] text-[#8E8E8E] ml-0.5">h</span></>),
                  progressPct: sleepPct,
                  goalLine: `Last night · ${Math.floor(sleepGoalMin / 60)}h goal`,
                  openLog: () => {
                    setSleepHoursInput(String(sleepHoursDisplay));
                    setSleepMinutesInput(String(sleepMinutesDisplay));
                    setSleepLogOpen(true);
                  },
                  logLabel: 'Log Sleep',
                },
              };
              const focused = metricConfig[focusedMetric];
              const lastUpdatedLabel = todayActivity?.updatedAt
                ? `Updated ${new Date(todayActivity.updatedAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`
                : 'No data yet today';

              return (
                <motion.div
                  initial="hidden"
                  animate="visible"
                  variants={{ hidden: {}, visible: { transition: { staggerChildren: 0.06 } } }}
                  className="px-4 space-y-6 pb-2 mt-2"
                >
                  {/* Apple Health connection (iOS only) / Manual activity opt-in (web) */}
                  {isIOSPlatform ? (
                    <motion.div variants={{ hidden: { opacity: 0, y: 16 }, visible: { opacity: 1, y: 0, transition: SPRING_SNAPPY } }}>
                      {healthConnState === 'full' ? (
                        <div className="w-full rounded-[18px] bg-[#F5F5F5] px-3.5 py-2.5 flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#FF6B6B] to-[#EF6A8A] flex items-center justify-center flex-shrink-0">
                            <Heart className="w-4 h-4 text-white" fill="white" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1">
                              <p className="text-[12px] font-bold text-[#1A1A1A]">Apple Health connected</p>
                              <Check className="w-3 h-3 text-[#2F5D50]" strokeWidth={3} />
                            </div>
                            <p className="text-[10px] text-[#6B7280] truncate">
                              {syncingHealth ? 'Syncing…' : 'Weight, steps, exercise & sleep'}
                            </p>
                          </div>
                          <motion.button
                            whileTap={tap.icon} transition={SPRING_SNAPPY}
                            onClick={handleSyncNow} disabled={syncingHealth}
                            className="w-8 h-8 rounded-full bg-white flex items-center justify-center flex-shrink-0 disabled:opacity-50"
                            aria-label="Sync now"
                          >
                            <RefreshCw className={`w-3.5 h-3.5 text-[#3A3A3A] ${syncingHealth ? 'animate-spin' : ''}`} />
                          </motion.button>
                          <Switch checked={true} onCheckedChange={handleDisconnectHealthKit} className="ml-1" aria-label="Apple Health" />
                        </div>
                      ) : healthConnState === 'partial' ? (
                        <div className="w-full rounded-[18px] bg-[#FFF8E6] border border-[#F0DCA0] px-3.5 py-3">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#FF6B6B] to-[#EF6A8A] flex items-center justify-center flex-shrink-0">
                              <Heart className="w-4 h-4 text-white" fill="white" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-1">
                                <p className="text-[12px] font-bold text-[#1A1A1A]">Apple Health · partial access</p>
                                <AlertCircle className="w-3 h-3 text-[#B08800]" />
                              </div>
                              <p className="text-[10px] text-[#6B7280]">Manual entry kicks in for anything not shared</p>
                            </div>
                            <Switch checked={true} onCheckedChange={handleDisconnectHealthKit} aria-label="Apple Health" />
                          </div>
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {[
                              { k: 'weight', label: 'Weight', granted: healthPerms.weight },
                              { k: 'steps', label: 'Steps', granted: healthPerms.steps },
                              { k: 'cal', label: 'Active Cal', granted: healthPerms.activeEnergy },
                              { k: 'exercise', label: 'Exercise', granted: healthPerms.exercise },
                              { k: 'sleep', label: 'Sleep', granted: healthPerms.sleep },
                            ].map((p) => (
                              <span key={p.k} className={`text-[9px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full ${p.granted ? 'bg-[#E8F2EE] text-[#2F5D50]' : 'bg-[#F0EFEC] text-[#8E8E8E]'}`}>
                                {p.granted ? '✓ ' : '✗ '}{p.label}
                              </span>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <div className="w-full rounded-[18px] bg-[#111111] px-3.5 py-3 flex items-center gap-3 shadow-[0_8px_20px_rgba(0,0,0,0.18)]">
                          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#FF6B6B] to-[#EF6A8A] flex items-center justify-center flex-shrink-0">
                            <Heart className="w-4 h-4 text-white" fill="white" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-[12px] font-bold text-white">Connect Apple Health</p>
                            <p className="text-[10px] text-white/60 truncate">Auto-sync weight, steps, exercise & sleep</p>
                          </div>
                          <Switch checked={false} onCheckedChange={handleConnectHealthKit} disabled={syncingHealth} aria-label="Apple Health" />
                        </div>
                      )}
                    </motion.div>
                  ) : (
                    <motion.div variants={{ hidden: { opacity: 0, y: 16 }, visible: { opacity: 1, y: 0, transition: SPRING_SNAPPY } }}>
                      <div className="w-full rounded-[18px] bg-[#F5F5F5] px-4 py-3 flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-white flex items-center justify-center flex-shrink-0">
                          <Footprints className="w-4 h-4 text-[#2F5D50]" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-[12px] font-bold text-[#1A1A1A]">Track activity manually</p>
                          <p className="text-[10px] text-[#6B7280] truncate">Log steps, exercise & sleep yourself</p>
                        </div>
                        <Switch checked={manualActivityOn} onCheckedChange={handleToggleManualActivity} aria-label="Manual activity tracking" />
                      </div>
                    </motion.div>
                  )}

                  {/* Focused metric card — content rotates based on which secondary card was tapped */}
                  <motion.div variants={{ hidden: { opacity: 0, y: 16 }, visible: { opacity: 1, y: 0, transition: SPRING_SNAPPY } }}>
                    <p className="text-[10px] font-black uppercase tracking-widest text-[#6B7280] mb-2.5 px-1">
                      {focused.sectionLabel}
                    </p>
                    <div className="rounded-[24px] bg-white border border-[#EDE6DF] shadow-[0_2px_12px_rgba(0,0,0,0.04)] px-5 pt-5 pb-4">
                      <div className="flex items-start justify-between">
                        <div>
                          <div className="flex items-baseline gap-1">
                            <p className="text-[44px] font-black text-[#1A1A1A] leading-none tracking-tight">
                              {focused.bigValue}
                            </p>
                          </div>
                          {focusedMetric !== 'weight' && (
                            <p className="text-[11px] text-[#6B7280] mt-2 flex items-center gap-1">
                              <Clock className="w-2.5 h-2.5" />
                              {lastUpdatedLabel}
                            </p>
                          )}
                          {focused.goalLine && (
                            <p className="text-[11px] text-[#6B7280] mt-0.5">{focused.goalLine}</p>
                          )}
                        </div>
                        {focusedMetric !== 'weight' && (
                          <div className="flex items-center gap-1 px-2.5 py-1 rounded-full" style={{ backgroundColor: focused.bg }}>
                            <span className="text-[10px] font-black" style={{ color: focused.color }}>
                              {focused.progressPct}% of goal
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Prominent Log [Metric] CTA */}
                      <motion.button
                        whileTap={tap.button} transition={SPRING_SNAPPY}
                        onClick={focused.openLog}
                        className="w-full mt-3 h-[48px] rounded-full bg-[#111111] text-white text-[14px] font-bold flex items-center justify-center gap-2 shadow-[0_10px_24px_rgba(0,0,0,0.18)]"
                      >
                        <Plus className="w-4 h-4" strokeWidth={3} />
                        {focused.logLabel}
                      </motion.button>

                      {/* Drill-in to detailed metrics page */}
                      <button
                        type="button"
                        onClick={() => navigate(`/metrics?metric=${focusedMetric}`)}
                        className="w-full mt-3 pt-3 border-t border-[#F0EFEC] text-[11px] font-black uppercase tracking-widest text-[#2F5D50] active:opacity-60 flex items-center justify-center gap-1"
                      >
                        View detailed metrics
                        <span className="text-[14px] leading-none">→</span>
                      </button>
                    </div>
                  </motion.div>

                  {/* Secondary metrics grid — the 4 metrics not currently focused. Tap to swap. */}
                  {showActivitySection && (
                    <motion.div variants={{ hidden: { opacity: 0, y: 16 }, visible: { opacity: 1, y: 0, transition: SPRING_SNAPPY } }}>
                      <div className="flex items-center justify-between mb-2.5 px-1">
                        <p className="text-[10px] font-black uppercase tracking-widest text-[#6B7280]">
                          Today&apos;s Metrics
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setStepGoalDraft(String(stepGoal));
                            setCalGoalDraft(String(activeCalGoal));
                            setExerciseGoalDraft(String(exerciseGoalMin));
                            setSleepGoalHoursDraft(String(Math.floor(sleepGoalMin / 60)));
                            setEditActivityGoalsOpen(true);
                          }}
                          className="text-[10px] font-black uppercase tracking-widest text-[#2F5D50] active:opacity-60"
                        >
                          Edit goals
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {secondaryOrder.map((key) => {
                          const m = metricConfig[key];
                          const MIcon = m.icon;
                          return (
                            <motion.div
                              key={key}
                              whileTap={tap.button} transition={SPRING_SNAPPY}
                              onClick={() => swapFocusTo(key)}
                              role="button" tabIndex={0}
                              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') swapFocusTo(key); }}
                              className="rounded-[14px] px-3 py-3 flex flex-col items-center gap-1.5 relative cursor-pointer active:opacity-90"
                              style={{ backgroundColor: m.bg }}
                            >
                              {m.isManual && (
                                <button
                                  type="button"
                                  onClick={(e) => { e.stopPropagation(); m.openLog(); }}
                                  className="absolute top-2 right-2 w-6 h-6 rounded-full bg-white/80 flex items-center justify-center active:scale-95 transition-transform"
                                  aria-label={`Log ${m.label}`}
                                >
                                  <SquarePen className="w-3 h-3" style={{ color: m.color }} />
                                </button>
                              )}
                              <div className="flex items-center gap-1">
                                <MIcon className="w-3 h-3" style={{ color: m.color }} />
                                <span className="text-[9px] font-black uppercase tracking-widest opacity-70" style={{ color: m.color }}>
                                  {m.label}
                                </span>
                              </div>
                              <span className="text-[20px] font-black leading-none" style={{ color: m.color }}>
                                {m.hasData ? m.smallValue : '—'}
                              </span>
                              <div className="w-full h-1 rounded-full overflow-hidden" style={{ backgroundColor: `${m.color}22` }}>
                                <motion.div
                                  initial={{ width: 0 }}
                                  animate={{ width: `${m.progressPct}%` }}
                                  transition={SPRING_SMOOTH}
                                  className="h-full rounded-full"
                                  style={{ backgroundColor: m.color }}
                                />
                              </div>
                              <span className="text-[10px] font-bold opacity-60" style={{ color: m.color }}>
                                {m.goalLine}
                              </span>
                              {m.isManual && (
                                <span className="text-[8px] font-black uppercase tracking-widest px-1.5 py-0.5 rounded bg-white/70 text-[#8E8E8E]">
                                  Manual
                                </span>
                              )}
                            </motion.div>
                          );
                        })}
                      </div>
                      <p className="mt-2 text-[10px] text-[#6B7280] flex items-center gap-1 px-1">
                        <Clock className="w-2.5 h-2.5" />
                        Tap any card to swap with the focused metric · Daily history preserved
                      </p>
                    </motion.div>
                  )}

                  {/* Your Goal */}
                  <motion.div variants={{ hidden: { opacity: 0, y: 16 }, visible: { opacity: 1, y: 0, transition: SPRING_SNAPPY } }}>
                    <p className="text-[10px] font-black uppercase tracking-widest text-[#6B7280] mb-2.5 px-1">
                      Your Goal
                    </p>
                    <div className="grid grid-cols-3 gap-2">
                      {GOAL_OPTIONS.map(({ key, emoji, label }) => {
                        const selected = goalDraft === key;
                        return (
                          <motion.button
                            key={key}
                            whileTap={tap.button}
                            transition={SPRING_SNAPPY}
                            onClick={() => setGoalDraft(key)}
                            className={`rounded-[18px] px-2 py-3.5 transition-colors flex flex-col items-center text-center ${
                              selected ? 'bg-[#111111] shadow-[0_8px_20px_rgba(0,0,0,0.18)]' : 'bg-[#F5F5F5]'
                            }`}
                          >
                            <span className="text-[24px] leading-none">{emoji}</span>
                            <p className={`text-[11px] font-black leading-tight mt-1.5 ${selected ? 'text-white' : 'text-[#1A1A1A]'}`}>
                              {label}
                            </p>
                          </motion.button>
                        );
                      })}
                    </div>
                  </motion.div>

                  {/* Activity Level */}
                  <motion.div variants={{ hidden: { opacity: 0, y: 16 }, visible: { opacity: 1, y: 0, transition: SPRING_SNAPPY } }}>
                    <p className="text-[10px] font-black uppercase tracking-widest text-[#6B7280] mb-2.5 px-1">
                      Activity Level
                    </p>
                    <div className="rounded-[18px] bg-[#F5F5F5] divide-y divide-white/80">
                      {ACTIVITY_OPTIONS.map(({ key, label, hint }) => {
                        const selected = activityDraft === key;
                        return (
                          <motion.button
                            key={key}
                            whileTap={tap.button}
                            transition={SPRING_SNAPPY}
                            onClick={() => setActivityDraft(key)}
                            className="w-full flex items-center justify-between px-4 py-3 first:rounded-t-[18px] last:rounded-b-[18px]"
                          >
                            <div className="text-left">
                              <p className="text-[13px] font-bold text-[#1A1A1A]">{label}</p>
                              <p className="text-[10px] text-[#6B7280]">{hint}</p>
                            </div>
                            <div
                              className={`w-5 h-5 rounded-full flex items-center justify-center transition-colors ${
                                selected ? 'bg-[#2F5D50] shadow-[0_4px_10px_rgba(47,93,80,0.30)]' : 'bg-white'
                              }`}
                            >
                              {selected && <Check className="w-3 h-3 text-white" strokeWidth={3} />}
                            </div>
                          </motion.button>
                        );
                      })}
                    </div>
                  </motion.div>

                  {/* Target Weight */}
                  <motion.div variants={{ hidden: { opacity: 0, y: 16 }, visible: { opacity: 1, y: 0, transition: SPRING_SNAPPY } }}>
                    <p className="text-[10px] font-black uppercase tracking-widest text-[#6B7280] mb-2.5 px-1">
                      Target Weight
                    </p>
                    <div className="rounded-[18px] bg-[#F5F5F5] px-4 py-3 flex items-center gap-2.5">
                      <Scale className="w-4 h-4 text-[#2F5D50] flex-shrink-0" />
                      <Input
                        value={targetWeightDraft}
                        onChange={(e) => setTargetWeightDraft(e.target.value.replace(/[^0-9.]/g, ''))}
                        inputMode="decimal"
                        placeholder="Optional"
                        className="flex-1 border-0 bg-transparent text-[16px] font-bold text-[#1A1A1A] focus-visible:ring-0 focus-visible:ring-offset-0 p-0 h-auto"
                      />
                      <span className="text-[13px] font-bold text-[#8E8E8E]">{weightUnit}</span>
                    </div>
                  </motion.div>

                  {/* Save button */}
                  <motion.div variants={{ hidden: { opacity: 0, y: 16 }, visible: { opacity: 1, y: 0, transition: SPRING_SNAPPY } }}>
                    <motion.button
                      whileTap={tap.button}
                      transition={SPRING_SNAPPY}
                      disabled={!goalsChanged || savingGoals}
                      onClick={handleSaveGoals}
                      className="w-full h-[50px] rounded-full bg-[#2F5D50] text-white text-[14px] font-bold shadow-[0_10px_24px_rgba(47,93,80,0.28)] disabled:opacity-50 disabled:shadow-none"
                    >
                      {savingGoals ? 'Saving…' : goalsChanged ? 'Save goals' : 'Goals saved'}
                    </motion.button>
                    <p className="mt-2 text-center text-[10px] text-[#6B7280] flex items-center justify-center gap-1">
                      <Lock className="w-3 h-3" />
                      Health data is private — never shown publicly.
                    </p>
                  </motion.div>
                </motion.div>
              );
            })()}

            {/* ── Tabs ── */}
            <div className="sticky top-0 z-10 bg-white border-b border-[#EDE6DF]">
              <div className="flex px-4 gap-1">
                {tabItems.map((t) => (
                  <motion.button
                    whileTap={{ scale: 0.98 }}
                    transition={SPRING_SNAPPY}
                    key={t.key}
                    type="button"
                    onClick={() => handleTabChange(t.key)}
                    className={`flex-1 py-3.5 text-[13px] font-bold transition-all relative ${
                      activeTab === t.key
                        ? 'text-[#2F5D50]'
                        : 'text-[#6B7280]'
                    }`}
                  >
                    {t.label}
                    {activeTab === t.key && (
                      <motion.span layoutId="profile-tab-indicator" transition={SPRING_SNAPPY} className="absolute bottom-0 left-2 right-2 h-[2.5px] bg-[#2F5D50] rounded-full" />
                    )}
                  </motion.button>
                ))}
              </div>
            </div>

            {/* ── Tab content ── */}
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={SPRING_SMOOTH}
                className="px-3 pt-3"
              >
                {activeTab === 'Posts' && (
                  allPosts.length === 0 ? (
                    <EmptyState label="No posts yet" icon="post" />
                  ) : (
                    <div className="flex flex-col gap-4">
                      {allPosts.map((p, idx) => (
                        <Link key={p._id} to={`/community?focusPost=${p._id}`} className="block active:opacity-80 transition-opacity">
                          <PostCard post={p} motionIndex={idx} mealLabel={p.tab === 'Meals' ? (p.mealName ?? undefined) : undefined} />
                        </Link>
                      ))}
                      <div ref={loadMoreRef} className="h-1" />
                      {postsFeed.loadingMore && (
                        <div className="flex justify-center py-2">
                          <div className="w-5 h-5 border-2 border-[#2F5D50] border-t-transparent rounded-full animate-spin" />
                        </div>
                      )}
                      {!postsFeed.hasMore && (
                        <p className="text-center text-[12px] text-[#A8A29E] py-1">You&apos;ve reached the end.</p>
                      )}
                    </div>
                  )
                )}

                {activeTab === 'Recipes' && (
                  <div className="flex flex-col gap-3">
                    <div className="relative">
                      <Search className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <Input
                        value={recipeSearchQuery}
                        onChange={(e) => setRecipeSearchQuery(e.target.value)}
                        placeholder="Search your recipes"
                        className="bg-[#F5F5F5] border border-transparent h-11 rounded-[14px] pl-10 pr-3 text-[14px] transition-all duration-200 focus:border-[#2F5D50]/35 focus:ring-0 focus-visible:shadow-[0_0_0_3px_rgba(47,93,80,0.12)]"
                      />
                    </div>
                    <div className="flex items-center gap-2 overflow-x-auto pb-1 -mb-1 no-scrollbar">
                      {availableRecipeFilters.map((filter) => {
                        const isActive = activeRecipeFilter === filter.key;
                        return (
                          <motion.button whileTap={{ scale: 0.94 }} transition={SPRING_SNAPPY}
                            key={filter.key}
                            type="button"
                            onClick={() => setActiveRecipeFilter(filter.key)}
                            className={`shrink-0 h-8 px-3.5 rounded-[14px] text-[12px] font-semibold transition-all border ${isActive ? 'bg-[#2F5D50] text-white border-[#2F5D50] shadow-[0_3px_8px_rgba(47,93,80,0.24)]' : 'bg-[#F3F4F6] text-[#4B5563] border-[#EDE6DF]'}`}
                          >
                            {filter.label}
                          </motion.button>
                        );
                      })}
                    </div>
                    {recipes.length === 0 ? (
                      <>
                        {isOwnProfile && (
                          <motion.button whileTap={{ scale: 0.985 }} transition={SPRING_SNAPPY}
                            type="button"
                            onClick={() => setIsCreatingRecipe(true)}
                            className="w-full text-left rounded-[20px] bg-white border border-[#EDE6DF] p-4 flex items-center justify-between gap-3 shadow-[0_2px_12px_rgba(0,0,0,0.06)] active:scale-[0.98] transition-transform"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-11 h-11 rounded-full bg-[#B06A4E]/10 flex items-center justify-center shrink-0">
                                <BookPlus className="w-5 h-5 text-[#B06A4E]" />
                              </div>
                              <div>
                                <p className="text-[14px] font-bold text-[#1A1A1A] leading-tight">Create new recipe</p>
                                <p className="text-[12px] text-[#6B7280] mt-0.5">Save and log your custom meals</p>
                              </div>
                            </div>
                            <div className="w-8 h-8 rounded-full bg-[#2F5D50] flex items-center justify-center">
                              <Plus className="w-4 h-4 text-white" />
                            </div>
                          </motion.button>
                        )}
                        <EmptyState label="No recipes yet" icon="recipe" />
                      </>
                    ) : (
                      <>
                        {isOwnProfile && (
                          <motion.button whileTap={{ scale: 0.985 }} transition={SPRING_SNAPPY}
                            type="button"
                            onClick={() => setIsCreatingRecipe(true)}
                            className="w-full text-left rounded-[20px] bg-white border border-[#EDE6DF] p-4 flex items-center justify-between gap-3 shadow-[0_2px_12px_rgba(0,0,0,0.06)] active:scale-[0.98] transition-transform"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-11 h-11 rounded-full bg-[#B06A4E]/10 flex items-center justify-center shrink-0">
                                <BookPlus className="w-5 h-5 text-[#B06A4E]" />
                              </div>
                              <div>
                                <p className="text-[14px] font-bold text-[#1A1A1A] leading-tight">Create new recipe</p>
                                <p className="text-[12px] text-[#6B7280] mt-0.5">Save and log your custom meals</p>
                              </div>
                            </div>
                            <div className="w-8 h-8 rounded-full bg-[#2F5D50] flex items-center justify-center">
                              <Plus className="w-4 h-4 text-white" />
                            </div>
                          </motion.button>
                        )}
                        {filteredRecipes.length === 0 ? (
                          <div className="rounded-[20px] border border-[#EDE6DF] bg-white px-4 py-7 text-center shadow-[0_2px_8px_rgba(0,0,0,0.04)]">
                            <p className="text-[14px] font-bold text-[#1A1A1A]">No recipes found</p>
                            <p className="text-[12px] text-[#6B7280] mt-1">Try another keyword</p>
                          </div>
                        ) : (
                          filteredRecipes.map((r, idx) => (
                            isOwnProfile ? (
                              <div key={r._id} className="relative">
                                <RecipeCard
                                  recipe={r}
                                  motionIndex={idx}
                                  isFeatured={r._id === featuredRecipeId}
                                  featuredLabel={r._id === featuredRecipeId ? (idx === 0 ? 'Most Used' : 'Featured') : undefined}
                                  intelligenceLabel={recipeIntelligenceLabel(r, idx)}
                                  onClick={() => setViewingRecipe(r)}
                                  onShare={() => { shareRecipe(r); }}
                                  sharing={sharingRecipeId === r._id}
                                  onLog={() => logRecipe(r)}
                                  logging={loggingRecipeId === r._id}
                                />
                                <button
                                  type="button"
                                  onClick={(e) => { e.stopPropagation(); setConfirmDeleteRecipeId(r._id); }}
                                  disabled={deletingRecipeId === r._id}
                                  className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/55 text-white flex items-center justify-center disabled:opacity-60"
                                  aria-label={`Delete ${r.name}`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <RecipeCard
                                key={r._id}
                                recipe={r}
                                motionIndex={idx}
                                isFeatured={r._id === featuredRecipeId}
                                featuredLabel={r._id === featuredRecipeId ? (idx === 0 ? 'Most Used' : 'Featured') : undefined}
                                intelligenceLabel={recipeIntelligenceLabel(r, idx)}
                                onClick={() => setViewingRecipe(r)}
                                onSave={() => saveRecipe(r)}
                                saving={savingRecipeId === r._id}
                              />
                            )
                          ))
                        )}
                        <div ref={loadMoreRef} className="h-1" />
                        {recipesFeed.loadingMore && (
                          <div className="flex justify-center py-2">
                            <div className="w-5 h-5 border-2 border-[#2F5D50] border-t-transparent rounded-full animate-spin" />
                          </div>
                        )}
                        {!recipesFeed.hasMore && filteredRecipes.length > 0 && (
                          <p className="text-center text-[12px] text-[#A8A29E] py-1">You&apos;ve reached the end.</p>
                        )}
                      </>
                    )}
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </motion.div>
        )}
      </div>

      <Dialog open={isCreatingRecipe} onOpenChange={(open) => {
        setIsCreatingRecipe(open);
        if (!open) clearCreateRecipeForm();
      }}>
        <DialogContent className="bg-white border-[#EDE6DF] text-[#1A1A1A] max-w-sm max-h-[90vh] overflow-y-auto rounded-[24px]" onFocusCapture={(e) => {
          const target = e.target;
          if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
            setTimeout(() => target.scrollIntoView({ behavior: 'smooth', block: 'center' }), 300);
          }
        }}>
          <DialogHeader>
            <DialogTitle className="text-[18px] font-black text-[#1A1A1A]">Create Recipe</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <label className="text-[10px] font-bold uppercase tracking-widest text-[#B06A4E] mb-1.5 block">Recipe Name</label>
              <Input value={recipeName} onChange={(e) => setRecipeName(e.target.value)} placeholder="High Protein Breakfast Bowl"
                className="bg-[#F5F5F5] border-[#EDE6DF] h-11 rounded-[14px] text-[14px]" />
            </div>
            <div>
              <label className="text-[10px] font-bold uppercase tracking-widest text-[#6B7280] mb-1.5 block">Servings</label>
              <Input type="number" value={servings} onChange={(e) => setServings(e.target.value)} min="1"
                className="bg-[#F5F5F5] border-[#EDE6DF] h-11 rounded-[14px] text-[14px]" />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[10px] font-bold uppercase tracking-widest text-[#6B7280]">Photos</label>
                {createPhotoFiles.length > 0 && (
                  <span className="text-[11px] text-[#2F5D50] font-bold">{createPhotoFiles.length} selected</span>
                )}
              </div>
              <button
                type="button"
                onClick={() => createPhotoInputRef.current?.click()}
                className="w-full flex items-center justify-center gap-2 py-3 rounded-[14px] border-2 border-dashed border-[#D1C9C0] text-[13px] text-[#6B7280] font-semibold active:bg-[#F5F5F5] transition-colors"
              >
                <Camera className="w-4 h-4" />
                {createPhotoFiles.length === 0 ? 'Add photos (optional)' : 'Update photos'}
              </button>
              <input ref={createPhotoInputRef} type="file" accept="image/*" multiple className="hidden"
                onChange={(e) => setCreatePhotoFiles(Array.from(e.target.files ?? []))} />
              {createPhotoFiles.length > 0 && (
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {createPhotoPreviews.map((previewUrl, idx) => (
                    <div key={`${createPhotoFiles[idx].name}-${idx}`} className="relative rounded-[12px] overflow-hidden bg-[#F5F5F5]" style={{ aspectRatio: '1 / 1' }}>
                      <img src={previewUrl} alt={`Recipe upload preview ${idx + 1}`} className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => setCreatePhotoFiles(prev => prev.filter((_, j) => j !== idx))}
                        className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/60 backdrop-blur-sm text-white flex items-center justify-center"
                        aria-label="Remove photo"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[10px] font-bold uppercase tracking-widest text-[#6B7280]">Ingredients</label>
                <button type="button" onClick={() => { setCreateIngredientSearchIndex(null); setShowFoodSearch(true); }}
                  className="h-8 px-3.5 rounded-full bg-[#2F5D50] text-white text-[11px] font-bold flex items-center gap-1.5 shadow-sm active:opacity-80 transition-opacity">
                  <Plus className="w-3 h-3" /> Add
                </button>
              </div>
              {ingredients.length === 0 ? (
                <div className="py-6 flex flex-col items-center gap-2 text-center">
                  <div className="w-10 h-10 rounded-full bg-[#F5F5F5] flex items-center justify-center">
                    <UtensilsCrossed className="w-5 h-5 text-[#B06A4E]/50" />
                  </div>
                  <p className="text-[13px] text-[#6B7280]">No ingredients added yet</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {ingredients.map((ing, i) => (
                    <div key={`${ing.foodItem.id}-${i}`} className="bg-[#F5F5F5] rounded-[14px] p-3 border border-[#EDE6DF] space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <button type="button" onClick={() => { setCreateIngredientSearchIndex(i); setShowFoodSearch(true); }} className="min-w-0 text-left flex-1">
                          <div className="text-[14px] font-semibold text-[#1A1A1A] truncate">{ing.foodItem.name}</div>
                          <div className="text-[11px] text-[#2F5D50] font-medium mt-0.5">Tap to replace</div>
                        </button>
                        <button onClick={() => setIngredients(ingredients.filter((_, j) => j !== i))}
                          className="w-7 h-7 rounded-full bg-white border border-[#EDE6DF] text-[#6B7280] flex items-center justify-center active:bg-[#EDE6DF] transition-colors">
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <Input type="number" min="0" step="any" value={ing.quantity}
                          onChange={(event) => {
                            const value = Math.max(0, parseFloat(event.target.value) || 0);
                            setIngredients((prev) => prev.map((item, idx) => (idx === i ? { ...item, quantity: value } : item)));
                          }}
                          className="bg-white border-[#EDE6DF] h-10 rounded-[10px] text-center text-[14px] font-semibold" />
                        <Input value={ing.unit}
                          onChange={(event) => {
                            setIngredients((prev) => prev.map((item, idx) => (idx === i ? { ...item, unit: event.target.value } : item)));
                          }}
                          placeholder="unit" className="bg-white border-[#EDE6DF] h-10 rounded-[10px] text-[13px]" />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            {ingredients.length > 0 && (
              <>
                <div className="bg-[#F5F5F5] rounded-[18px] p-4 grid grid-cols-4 gap-2 text-center border border-[#EDE6DF]">
                  {[
                    { v: createRecipeNutrition.calories, l: 'Cal', color: '#1A1A1A', u: '' },
                    { v: createRecipeNutrition.protein, l: 'Protein', color: '#2F5D50', u: 'g' },
                    { v: createRecipeNutrition.carbs, l: 'Carbs', color: '#B06A4E', u: 'g' },
                    { v: createRecipeNutrition.fat, l: 'Fat', color: '#8A9A5B', u: 'g' },
                  ].map(({ v, l, color, u }) => (
                    <div key={l}>
                      <div className="text-[16px] font-black" style={{ color }}>{Math.round(v)}{u}</div>
                      <div className="text-[10px] text-[#6B7280] font-medium mt-0.5">{l}</div>
                    </div>
                  ))}
                </div>
                <div className="bg-[#EDF4F2] rounded-[16px] p-3.5 border border-[#2F5D50]/15">
                  <div className="flex items-center gap-2 mb-1">
                    <Sparkles className="w-4 h-4 text-[#2F5D50]" />
                    <span className="text-[13px] font-bold text-[#1A1A1A]">Suggestion</span>
                  </div>
                  <p className="text-[12px] text-[#3A3A3A] leading-relaxed">
                    {createRecipeNutrition.protein < 25
                      ? 'Consider adding more protein — chicken, Greek yogurt, or protein powder work great.'
                      : createRecipeNutrition.calories > 600
                      ? 'High-calorie meal. Great for post-workout or bulking phases!'
                      : 'Well-balanced! Good protein and macro distribution.'}
                  </p>
                </div>
              </>
            )}
            <div className="flex gap-2.5">
              <button type="button" onClick={() => { setIsCreatingRecipe(false); clearCreateRecipeForm(); }}
                className="flex-1 h-12 rounded-full border-2 border-[#EDE6DF] text-[#1A1A1A] text-[14px] font-bold active:bg-[#F5F5F5] transition-colors">
                Cancel
              </button>
              <button type="button" onClick={handleCreateRecipe} disabled={createSubmitting}
                className="flex-[2] h-12 rounded-full bg-[#2F5D50] text-white text-[14px] font-bold disabled:opacity-50 shadow-[0_4px_14px_rgba(47,93,80,0.28)] active:opacity-90 transition-opacity">
                {createSubmitting ? 'Saving...' : 'Save Recipe'}
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={showFoodSearch} onOpenChange={(open) => {
        setShowFoodSearch(open);
        if (!open) {
          setCreateIngredientSearchIndex(null);
          setSearchQuery('');
          setSearchResults([]);
        }
      }}>
        <DialogContent className="bg-white border-[#EDE6DF] text-[#1A1A1A] max-w-sm max-h-[90vh] overflow-y-auto rounded-[24px]">
          <DialogHeader><DialogTitle className="text-[16px] font-black text-[#1A1A1A]">{createIngredientSearchIndex === null ? 'Add Ingredient' : 'Replace Ingredient'}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <Input value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Search foods..." className="bg-[#F5F5F5] border-[#EDE6DF] h-12 rounded-[14px] text-[14px]" autoFocus />
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {searching ? <p className="text-center text-[#6B7280] text-[13px] py-4">Searching...</p>
                : searchResults.length === 0 && searchQuery.trim() ? <p className="text-center text-[#6B7280] text-[13px] py-4">No foods found</p>
                : searchResults.map((food) => (<FoodListItem key={food.id} food={food} onClick={() => {
                  setIngredients((prev) => {
                    if (createIngredientSearchIndex === null) {
                      return [...prev, { foodItem: food, quantity: food.servingSize || 1, unit: food.servingUnit || 'serving' }];
                    }
                    return prev.map((ingredient, index) =>
                      index === createIngredientSearchIndex
                        ? { ...ingredient, foodItem: food, unit: food.servingUnit || ingredient.unit || 'serving' }
                        : ingredient
                    );
                  });
                  setShowFoodSearch(false);
                  setCreateIngredientSearchIndex(null);
                  setSearchQuery('');
                  setSearchResults([]);
                }} />))}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!confirmDeleteRecipeId}
        onConfirm={confirmDeleteRecipe}
        onCancel={() => setConfirmDeleteRecipeId(null)}
        title="Delete this recipe?"
        description="This can't be undone."
        confirmLabel="Delete"
        variant="danger"
        loading={!!deletingRecipeId}
      />

      {/* Recipe detail overlay */}
      <AnimatePresence>
        {viewingRecipe && (
          <motion.div
            key="recipe-detail"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={SPRING_SMOOTH}
            className="absolute inset-0 z-50"
          >
            <RecipeDetailSheet
              recipe={viewingRecipe}
              isOwn={isOwnProfile}
              onClose={() => setViewingRecipe(null)}
              onShare={() => { shareRecipe(viewingRecipe); setViewingRecipe(null); }}
              sharing={sharingRecipeId === viewingRecipe._id}
              onSave={() => saveRecipe(viewingRecipe)}
              saving={savingRecipeId === viewingRecipe._id}
              onLog={() => logRecipe(viewingRecipe)}
              logging={loggingRecipeId === viewingRecipe._id}
              onSaved={(updated) => {
                setRecipesFeed((prev) => ({
                  ...prev,
                  items: prev.items.map((r) => (r._id === updated._id ? updated : r)),
                }));
                setViewingRecipe(null);
              }}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Log Weight dialog */}
      <Dialog open={logWeightOpen} onOpenChange={setLogWeightOpen}>
        <DialogContent className="rounded-[24px] border-0 max-w-sm p-6">
          <DialogHeader>
            <DialogTitle className="text-[22px] font-black text-[#1A1A1A] tracking-tight">
              Log Weight
            </DialogTitle>
            <DialogDescription className="text-[#6B7280] text-[12px]">
              Your daily calories and macros recalculate automatically.
            </DialogDescription>
          </DialogHeader>
          <div className="py-2">
            <div className="rounded-[18px] bg-[#F5F5F5] px-4 py-3.5 flex items-center gap-2.5">
              <Scale className="w-5 h-5 text-[#2F5D50] flex-shrink-0" />
              <Input
                value={weightInput}
                onChange={(e) => setWeightInput(e.target.value.replace(/[^0-9.]/g, ''))}
                inputMode="decimal"
                autoFocus
                className="flex-1 border-0 bg-transparent text-[22px] font-black text-[#1A1A1A] focus-visible:ring-0 focus-visible:ring-offset-0 p-0 h-auto placeholder:text-[#C7C5C0]"
              />
              <span className="text-[14px] font-bold text-[#8E8E8E]">{weightUnit}</span>
            </div>
            <div className="mt-3 flex items-center gap-1.5">
              <Sparkles className="w-3 h-3 text-[#B06A4E]" />
              <p className="text-[10px] text-[#6B7280]">
                Calories and macros update across the app instantly.
              </p>
            </div>
          </div>
          <DialogFooter className="flex gap-2 mt-2">
            <Button
              variant="outline"
              onClick={() => setLogWeightOpen(false)}
              disabled={savingWeight}
              className="flex-1 rounded-full h-[44px] border-[#EDE6DF] text-[#3A3A3A] font-bold"
            >
              Cancel
            </Button>
            <motion.div whileTap={tap.button} transition={SPRING_SNAPPY} className="flex-1">
              <Button
                onClick={handleLogWeight}
                disabled={savingWeight || !weightInput}
                className="w-full rounded-full h-[44px] bg-[#111111] hover:bg-[#000] text-white font-bold shadow-[0_10px_24px_rgba(0,0,0,0.18)] disabled:opacity-60"
              >
                {savingWeight ? 'Saving…' : 'Save'}
              </Button>
            </motion.div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Log Steps dialog */}
      <Dialog open={stepsLogOpen} onOpenChange={setStepsLogOpen}>
        <DialogContent className="rounded-[24px] border-0 max-w-sm p-6">
          <DialogHeader>
            <DialogTitle className="text-[22px] font-black text-[#1A1A1A] tracking-tight">Today&apos;s Steps</DialogTitle>
            <DialogDescription className="text-[#6B7280] text-[12px]">Set your step count for today.</DialogDescription>
          </DialogHeader>
          <div className="py-2">
            <div className="rounded-[18px] bg-[#FDF1EC] px-4 py-3.5 flex items-center gap-2.5">
              <Footprints className="w-5 h-5 text-[#B06A4E] flex-shrink-0" />
              <Input
                value={stepsInput}
                onChange={(e) => setStepsInput(e.target.value.replace(/[^0-9]/g, ''))}
                inputMode="numeric" placeholder="0" autoFocus
                className="flex-1 border-0 bg-transparent text-[22px] font-black text-[#B06A4E] focus-visible:ring-0 focus-visible:ring-offset-0 p-0 h-auto placeholder:text-[#C7C5C0]"
              />
              <span className="text-[14px] font-bold text-[#B06A4E] opacity-60">steps</span>
            </div>
          </div>
          <DialogFooter className="flex gap-2 mt-2">
            <Button variant="outline" onClick={() => setStepsLogOpen(false)} disabled={savingSteps} className="flex-1 rounded-full h-[44px] border-[#EDE6DF] text-[#3A3A3A] font-bold">Cancel</Button>
            <motion.div whileTap={tap.button} transition={SPRING_SNAPPY} className="flex-1">
              <Button onClick={handleSaveSteps} disabled={savingSteps || !stepsInput} className="w-full rounded-full h-[44px] bg-[#111111] hover:bg-[#000] text-white font-bold shadow-[0_10px_24px_rgba(0,0,0,0.18)] disabled:opacity-60">
                {savingSteps ? 'Saving…' : 'Save'}
              </Button>
            </motion.div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Log Active Calories dialog */}
      <Dialog open={activeCalLogOpen} onOpenChange={setActiveCalLogOpen}>
        <DialogContent className="rounded-[24px] border-0 max-w-sm p-6">
          <DialogHeader>
            <DialogTitle className="text-[22px] font-black text-[#1A1A1A] tracking-tight">Today&apos;s Active Calories</DialogTitle>
            <DialogDescription className="text-[#6B7280] text-[12px]">Calories burned through movement today.</DialogDescription>
          </DialogHeader>
          <div className="py-2">
            <div className="rounded-[18px] bg-[#EEF4E8] px-4 py-3.5 flex items-center gap-2.5">
              <Flame className="w-5 h-5 text-[#8A9A5B] flex-shrink-0" />
              <Input
                value={activeCalInput}
                onChange={(e) => setActiveCalInput(e.target.value.replace(/[^0-9]/g, ''))}
                inputMode="numeric" placeholder="0" autoFocus
                className="flex-1 border-0 bg-transparent text-[22px] font-black text-[#8A9A5B] focus-visible:ring-0 focus-visible:ring-offset-0 p-0 h-auto placeholder:text-[#C7C5C0]"
              />
              <span className="text-[14px] font-bold text-[#8A9A5B] opacity-60">kcal</span>
            </div>
          </div>
          <DialogFooter className="flex gap-2 mt-2">
            <Button variant="outline" onClick={() => setActiveCalLogOpen(false)} disabled={savingActiveCal} className="flex-1 rounded-full h-[44px] border-[#EDE6DF] text-[#3A3A3A] font-bold">Cancel</Button>
            <motion.div whileTap={tap.button} transition={SPRING_SNAPPY} className="flex-1">
              <Button onClick={handleSaveActiveCal} disabled={savingActiveCal || !activeCalInput} className="w-full rounded-full h-[44px] bg-[#111111] hover:bg-[#000] text-white font-bold shadow-[0_10px_24px_rgba(0,0,0,0.18)] disabled:opacity-60">
                {savingActiveCal ? 'Saving…' : 'Save'}
              </Button>
            </motion.div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Log Exercise dialog */}
      <Dialog open={exerciseLogOpen} onOpenChange={setExerciseLogOpen}>
        <DialogContent className="rounded-[24px] border-0 max-w-sm p-6">
          <DialogHeader>
            <DialogTitle className="text-[22px] font-black text-[#1A1A1A] tracking-tight">Log Exercise Session</DialogTitle>
            <DialogDescription className="text-[#6B7280] text-[12px]">Just the duration — we don&apos;t need to know the type.</DialogDescription>
          </DialogHeader>
          <div className="py-2">
            <div className="rounded-[18px] bg-[#EDF4F2] px-4 py-3.5 flex items-center gap-2.5">
              <Dumbbell className="w-5 h-5 text-[#2F5D50] flex-shrink-0" />
              <Input
                value={exerciseDurationInput}
                onChange={(e) => setExerciseDurationInput(e.target.value.replace(/[^0-9]/g, ''))}
                inputMode="numeric" placeholder="30" autoFocus
                className="flex-1 border-0 bg-transparent text-[22px] font-black text-[#2F5D50] focus-visible:ring-0 focus-visible:ring-offset-0 p-0 h-auto placeholder:text-[#C7C5C0]"
              />
              <span className="text-[14px] font-bold text-[#2F5D50] opacity-60">min</span>
            </div>
            <p className="mt-2 text-[10px] text-[#6B7280]">Adds a session to today&apos;s total.</p>
          </div>
          <DialogFooter className="flex gap-2 mt-2">
            <Button variant="outline" onClick={() => setExerciseLogOpen(false)} disabled={savingExercise} className="flex-1 rounded-full h-[44px] border-[#EDE6DF] text-[#3A3A3A] font-bold">Cancel</Button>
            <motion.div whileTap={tap.button} transition={SPRING_SNAPPY} className="flex-1">
              <Button onClick={handleSaveExercise} disabled={savingExercise || !exerciseDurationInput} className="w-full rounded-full h-[44px] bg-[#111111] hover:bg-[#000] text-white font-bold shadow-[0_10px_24px_rgba(0,0,0,0.18)] disabled:opacity-60">
                {savingExercise ? 'Saving…' : 'Save'}
              </Button>
            </motion.div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Log Sleep dialog */}
      <Dialog open={sleepLogOpen} onOpenChange={setSleepLogOpen}>
        <DialogContent className="rounded-[24px] border-0 max-w-sm p-6">
          <DialogHeader>
            <DialogTitle className="text-[22px] font-black text-[#1A1A1A] tracking-tight">Log Last Night&apos;s Sleep</DialogTitle>
            <DialogDescription className="text-[#6B7280] text-[12px]">Total time asleep.</DialogDescription>
          </DialogHeader>
          <div className="py-2">
            <div className="rounded-[18px] bg-[#EEEAF4] px-4 py-3.5 flex items-center gap-2.5">
              <Timer className="w-5 h-5 text-[#6B4F9A] flex-shrink-0" />
              <Input
                value={sleepHoursInput}
                onChange={(e) => setSleepHoursInput(e.target.value.replace(/[^0-9]/g, ''))}
                inputMode="numeric" placeholder="7" autoFocus
                className="flex-1 border-0 bg-transparent text-[22px] font-black text-[#6B4F9A] focus-visible:ring-0 focus-visible:ring-offset-0 p-0 h-auto placeholder:text-[#C7C5C0]"
              />
              <span className="text-[14px] font-bold text-[#6B4F9A] opacity-60 mx-1">h</span>
              <Input
                value={sleepMinutesInput}
                onChange={(e) => setSleepMinutesInput(e.target.value.replace(/[^0-9]/g, ''))}
                inputMode="numeric" placeholder="30"
                className="flex-1 border-0 bg-transparent text-[22px] font-black text-[#6B4F9A] focus-visible:ring-0 focus-visible:ring-offset-0 p-0 h-auto placeholder:text-[#C7C5C0]"
              />
              <span className="text-[14px] font-bold text-[#6B4F9A] opacity-60">m</span>
            </div>
          </div>
          <DialogFooter className="flex gap-2 mt-2">
            <Button variant="outline" onClick={() => setSleepLogOpen(false)} disabled={savingSleep} className="flex-1 rounded-full h-[44px] border-[#EDE6DF] text-[#3A3A3A] font-bold">Cancel</Button>
            <motion.div whileTap={tap.button} transition={SPRING_SNAPPY} className="flex-1">
              <Button onClick={handleSaveSleep} disabled={savingSleep || (!sleepHoursInput && !sleepMinutesInput)} className="w-full rounded-full h-[44px] bg-[#6B4F9A] hover:bg-[#5A4083] text-white font-bold shadow-[0_10px_24px_rgba(107,79,154,0.28)] disabled:opacity-60">
                {savingSleep ? 'Saving…' : 'Save'}
              </Button>
            </motion.div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Activity Goals dialog */}
      <Dialog open={editActivityGoalsOpen} onOpenChange={setEditActivityGoalsOpen}>
        <DialogContent className="rounded-[24px] border-0 max-w-sm p-6">
          <DialogHeader>
            <DialogTitle className="text-[22px] font-black text-[#1A1A1A] tracking-tight">Activity Goals</DialogTitle>
            <DialogDescription className="text-[#6B7280] text-[12px]">Defaults are seeded from your activity level. Override here.</DialogDescription>
          </DialogHeader>
          <div className="py-2 space-y-3">
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-[#6B7280] mb-1.5">Daily Steps</p>
              <div className="rounded-[18px] bg-[#FDF1EC] px-4 py-3 flex items-center gap-2.5">
                <Footprints className="w-5 h-5 text-[#B06A4E] flex-shrink-0" />
                <Input value={stepGoalDraft} onChange={(e) => setStepGoalDraft(e.target.value.replace(/[^0-9]/g, ''))} inputMode="numeric" className="flex-1 border-0 bg-transparent text-[18px] font-black text-[#B06A4E] focus-visible:ring-0 focus-visible:ring-offset-0 p-0 h-auto" />
                <span className="text-[12px] font-bold text-[#B06A4E] opacity-60">steps</span>
              </div>
            </div>
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-[#6B7280] mb-1.5">Daily Active Calories</p>
              <div className="rounded-[18px] bg-[#EEF4E8] px-4 py-3 flex items-center gap-2.5">
                <Flame className="w-5 h-5 text-[#8A9A5B] flex-shrink-0" />
                <Input value={calGoalDraft} onChange={(e) => setCalGoalDraft(e.target.value.replace(/[^0-9]/g, ''))} inputMode="numeric" className="flex-1 border-0 bg-transparent text-[18px] font-black text-[#8A9A5B] focus-visible:ring-0 focus-visible:ring-offset-0 p-0 h-auto" />
                <span className="text-[12px] font-bold text-[#8A9A5B] opacity-60">kcal</span>
              </div>
            </div>
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-[#6B7280] mb-1.5">Daily Exercise (minutes)</p>
              <div className="rounded-[18px] bg-[#EDF4F2] px-4 py-3 flex items-center gap-2.5">
                <Dumbbell className="w-5 h-5 text-[#2F5D50] flex-shrink-0" />
                <Input value={exerciseGoalDraft} onChange={(e) => setExerciseGoalDraft(e.target.value.replace(/[^0-9]/g, ''))} inputMode="numeric" className="flex-1 border-0 bg-transparent text-[18px] font-black text-[#2F5D50] focus-visible:ring-0 focus-visible:ring-offset-0 p-0 h-auto" />
                <span className="text-[12px] font-bold text-[#2F5D50] opacity-60">min</span>
              </div>
            </div>
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-[#6B7280] mb-1.5">Sleep Goal (hours)</p>
              <div className="rounded-[18px] bg-[#EEEAF4] px-4 py-3 flex items-center gap-2.5">
                <Timer className="w-5 h-5 text-[#6B4F9A] flex-shrink-0" />
                <Input value={sleepGoalHoursDraft} onChange={(e) => setSleepGoalHoursDraft(e.target.value.replace(/[^0-9]/g, ''))} inputMode="numeric" className="flex-1 border-0 bg-transparent text-[18px] font-black text-[#6B4F9A] focus-visible:ring-0 focus-visible:ring-offset-0 p-0 h-auto" />
                <span className="text-[12px] font-bold text-[#6B4F9A] opacity-60">h</span>
              </div>
            </div>
          </div>
          <DialogFooter className="flex gap-2 mt-2">
            <Button variant="outline" onClick={() => setEditActivityGoalsOpen(false)} className="flex-1 rounded-full h-[44px] border-[#EDE6DF] text-[#3A3A3A] font-bold">Cancel</Button>
            <motion.div whileTap={tap.button} transition={SPRING_SNAPPY} className="flex-1">
              <Button onClick={handleSaveActivityGoals} className="w-full rounded-full h-[44px] bg-[#2F5D50] hover:bg-[#274E43] text-white font-bold shadow-[0_10px_24px_rgba(47,93,80,0.28)]">Save goals</Button>
            </motion.div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
    </LayoutGroup>
  );
}

// ─── Empty state ──────────────────────────────────────────────────────────────
function EmptyState({ label, icon }: { label: string; icon: 'post' | 'meal' | 'recipe' }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 gap-3">
      <div className="w-14 h-14 rounded-full bg-[#F5F5F5] border border-[#EDE6DF] flex items-center justify-center">
        {icon === 'recipe' ? (
          <ChefHat className="w-6 h-6 text-[#B06A4E]" />
        ) : icon === 'meal' ? (
          <UtensilsCrossed className="w-6 h-6 text-[#2F5D50]" />
        ) : (
          <Grid3X3 className="w-6 h-6 text-[#6B7280]" />
        )}
      </div>
      <p className="text-[13px] font-medium text-[#6B7280]">{label}</p>
    </div>
  );
}
