import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { ImageIcon, Film, Heart, MessageCircle, Bookmark, Play, Mic, Send, X, UtensilsCrossed, MoreHorizontal, Pencil, Trash2, Plus, Minus, BarChart2, Check, Loader2, ChevronLeft, ChevronRight, ChefHat, Share2, Search, ScanLine, Sparkles, Camera, ImagePlus } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import { useApp } from '../context/AppContext';
import { Link, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { spring, tap } from '../lib/motion';
import { ConfirmDialog } from '../components/ui/confirm-dialog';
import {
  communityService,
  type CommunityPost as ApiPost,
  type CommunityComment as ApiComment,
  type CommunityPoll as ApiPoll,
} from '../services/communityService';
import { searchFoods, getFoodByBarcode } from '../services/foodService';
import { aiService } from '../services/aiService';
import type { FoodItem } from '../data/mockData';

// ─── Types ────────────────────────────────────────────────────────────────────

type FeedTab = 'Posts' | 'Meals' | 'Polls';

// Local aliases — the API shapes are used directly
type Post    = ApiPost & { comments?: ApiComment[] };
type Comment = ApiComment;
type Poll    = ApiPoll;

// ─── Colour palette for avatar fallbacks (cycles by first char of name) ────────
const AVATAR_COLOURS = ['#2F5D50', '#B06A4E', '#7A8F6A', '#6B4F3A', '#8A9A5B'];
function avatarColour(name: string) {
  return AVATAR_COLOURS[(name.charCodeAt(0) || 0) % AVATAR_COLOURS.length];
}

// ─── Relative-time helper ─────────────────────────────────────────────────────
function timeAgo(iso: string) {
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60)    return 'just now';
  if (s < 3600)  return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

// ─── Ends-in helper ───────────────────────────────────────────────────────────
function endsIn(iso: string) {
  const ms = new Date(iso).getTime() - Date.now();
  if (ms <= 0) return 'Ended';
  const h = Math.floor(ms / 3600000);
  if (h < 24) return `${h}h left`;
  return `${Math.floor(h / 24)}d left`;
}

function publicUsername(username?: string | null) {
  return username ? `@${username}` : 'User';
}

function usernameInitials(username?: string | null, fallback = 'U') {
  const sanitized = String(username || '').replace(/[^a-z0-9]/gi, '');
  return sanitized.slice(0, 2).toUpperCase() || fallback;
}

// ─── Avatar ───────────────────────────────────────────────────────────────────

function Avatar({ name, initials, photoUrl, size = 40 }: {
  name: string;
  initials: string;
  photoUrl?: string | null;
  size?: number;
}) {
  const ringSize = size + 6;
  const inner = (
    <div
      className="rounded-full flex items-center justify-center flex-shrink-0 overflow-hidden border-2 border-white"
      style={{ width: size, height: size, backgroundColor: photoUrl ? undefined : avatarColour(name) }}
    >
      {photoUrl
        ? <img src={photoUrl} alt={name} className="w-full h-full object-cover" />
        : <span className="text-white font-bold" style={{ fontSize: size * 0.35 }}>{initials}</span>
      }
    </div>
  );
  return (
    <div
      className="rounded-full flex items-center justify-center flex-shrink-0 p-[2px]"
      style={{
        width: ringSize,
        height: ringSize,
        background: 'linear-gradient(135deg, #2F5D50 0%, #7A8F6A 50%, #B06A4E 100%)',
      }}
    >
      {inner}
    </div>
  );
}

// Tinted macro pill matching FoodListItem / LoggedMealRow style
function MacroPill({ label, value, color, bg }: { label: string; value: number; color: string; bg: string }) {
  return (
    <span className="flex items-center gap-1 rounded-full px-2.5 py-0.5" style={{ backgroundColor: bg }}>
      <span className="text-[11px] font-black" style={{ color }}>{value}g</span>
      <span className="text-[9px] font-bold" style={{ color, opacity: 0.6 }}>{label}</span>
    </span>
  );
}

function formatMealItemQuantity(quantity: number, servingUnit?: string) {
  const roundedQuantity = Number.isInteger(quantity) ? quantity.toString() : quantity.toFixed(2).replace(/\.?0+$/, '');
  return `${roundedQuantity}${servingUnit ?? ''}`.trim();
}

function parseMealCaption(caption?: string | null) {
  if (!caption) return { summary: '', ingredients: [] as string[] };

  const normalized = caption.replace(/\r\n/g, '\n');
  const marker = '\nIngredients:\n';
  const markerIndex = normalized.indexOf(marker);
  if (markerIndex === -1) {
    return { summary: normalized.trim(), ingredients: [] as string[] };
  }

  const summary = normalized.slice(0, markerIndex).trim();
  const ingredientsBlock = normalized.slice(markerIndex + marker.length).trim();
  const ingredients = ingredientsBlock
    .split('\n')
    .map((line) => line.trim().replace(/^•\s*/, ''))
    .filter(Boolean);

  return { summary, ingredients };
}

// ─── Social brand icons (module-level so they are stable references) ─────────

// ─── Bottom Sheet wrapper ─────────────────────────────────────────────────────

function Sheet({ onClose, children, maxH = '90vh' }: {
  onClose: () => void;
  children: React.ReactNode;
  maxH?: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[70] bg-black/40 flex items-end"
      onClick={onClose}
    >
      <motion.div
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={spring.smooth}
        className="w-full bg-white rounded-t-[28px] flex flex-col pointer-events-auto pb-[env(safe-area-inset-bottom)]"
        style={{ maxHeight: maxH }}
        onClick={e => e.stopPropagation()}
      >
        <div className="w-10 h-1 bg-[#E5E5E5] rounded-full mx-auto mt-4 mb-1 flex-shrink-0" />
        {children}
      </motion.div>
    </motion.div>
  );
}

// ─── Voice Note Bubble ────────────────────────────────────────────────────────

function VoiceNoteBubble({ duration, isPlaying, onToggle }: {
  duration: string;
  isPlaying: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="flex items-center gap-2 bg-[#EDE6DF] rounded-[14px] px-3 py-2 max-w-[220px]">
      <motion.button
        whileTap={tap.icon}
        onClick={onToggle}
        className="w-7 h-7 rounded-full bg-[#2F5D50] flex items-center justify-center flex-shrink-0"
      >
        {isPlaying
          ? <span className="w-2 h-2 bg-white rounded-sm" />
          : <Play className="w-3 h-3 text-white fill-white ml-0.5" />
        }
      </motion.button>
      <div className="flex items-center gap-[2px] flex-1">
        {[4, 8, 14, 10, 16, 6, 12, 8, 14, 5, 10, 7, 13, 9, 5, 11, 7, 15, 8, 4].map((h, i) => (
          <div
            key={i}
            className="rounded-full flex-shrink-0 transition-all duration-150"
            style={{
              width: 2,
              height: h,
              backgroundColor: isPlaying && i < 10 ? '#2F5D50' : '#B06A4E',
              opacity: isPlaying && i < 10 ? 1 : 0.55,
            }}
          />
        ))}
      </div>
      <span className="text-[11px] text-[#7A8F6A] font-medium flex-shrink-0">{duration}</span>
    </div>
  );
}

// ─── Create / Compose Sheet ───────────────────────────────────────────────────

// ─── Helpers ──────────────────────────────────────────────────────────────────

const MAX_VIDEO_BYTES = 100 * 1024 * 1024; // 100 MB hard cap

/** Capture a JPEG Blob from a video element at its current time */
function captureFrameBlob(video: HTMLVideoElement, canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise(resolve => {
    const scale  = Math.min(1, 1280 / (video.videoWidth || 1280));
    canvas.width  = Math.round((video.videoWidth  || 640) * scale);
    canvas.height = Math.round((video.videoHeight || 360) * scale);
    canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(b => resolve(b), 'image/jpeg', 0.72);
  });
}

// ── Film-strip frame generator ────────────────────────────────────────────────
// Generates N evenly-spaced frame thumbnails from a video file (object-URL)
// and returns them one-by-one via a callback as they become ready.
function useVideoFrames(srcUrl: string | null, duration: number, count = 9) {
  const [frames, setFrames] = useState<Array<{ time: number; url: string | null }>>([]);

  useEffect(() => {
    if (!srcUrl || duration <= 0) { setFrames([]); return; }

    const times: number[] = Array.from({ length: count }, (_, i) =>
      Math.min(duration - 0.05, (i / (count - 1)) * duration)
    );
    // Initialise with nulls so the strip renders immediately with placeholders
    setFrames(times.map(time => ({ time, url: null })));

    const video  = document.createElement('video');
    const canvas = document.createElement('canvas');
    video.muted      = true;
    video.playsInline = true;
    video.preload    = 'auto';
    video.src        = srcUrl;
    let i = 0;
    const urls: string[] = [];

    const seekNext = () => {
      if (i >= times.length) return;
      video.currentTime = times[i];
    };

    video.onloadeddata = seekNext;
    video.onseeked = async () => {
      const blob = await captureFrameBlob(video, canvas);
      const url  = blob ? URL.createObjectURL(blob) : null;
      if (url) urls.push(url);
      const idx = i;
      setFrames(prev => prev.map((f, j) => j === idx ? { ...f, url } : f));
      i++;
      seekNext();
    };

    return () => {
      urls.forEach(u => URL.revokeObjectURL(u));
    };
  }, [srcUrl, duration, count]);

  return frames;
}

// ── Edit Cover sheet (Instagram-style film strip) ─────────────────────────────
function EditCoverSheet({ srcUrl, duration, currentThumb, onSelect, onClose }: {
  srcUrl:       string;
  duration:     number;
  currentThumb: string | null;
  onSelect:     (blob: Blob, url: string) => void;
  onClose:      () => void;
}) {
  const frames      = useVideoFrames(srcUrl, duration, 9);
  const [sel, setSel] = useState<string | null>(currentThumb);
  const canvasRef   = useRef<HTMLCanvasElement>(null);
  const videoRef    = useRef<HTMLVideoElement>(null);

  function handleSelect(frame: { time: number; url: string | null }) {
    if (!frame.url) return;
    setSel(frame.url);
    // Re-capture a full-res blob at this time
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;
    video.currentTime = frame.time;
    video.onseeked = async () => {
      const blob = await captureFrameBlob(video, canvas);
      if (blob) {
        const url = URL.createObjectURL(blob);
        onSelect(blob, url);
        setSel(url);
      }
    };
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="absolute inset-0 z-10 bg-black flex flex-col rounded-t-[28px] overflow-hidden"
      onClick={e => e.stopPropagation()}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4 flex-shrink-0">
        <button onClick={onClose} className="text-white/70 text-[15px]">Cancel</button>
        <p className="text-white text-[15px] font-bold">Edit cover</p>
        <button onClick={onClose} className="text-[#2F5D50] text-[15px] font-bold bg-[#2F5D50]/20 px-3 py-1 rounded-full">Done</button>
      </div>

      {/* Large preview */}
      <div className="flex-1 flex items-center justify-center px-10 min-h-0">
        {sel ? (
          <img src={sel} alt="cover" className="w-full rounded-[20px] object-cover shadow-2xl" style={{ maxHeight: '60vh' }} />
        ) : (
          <div className="w-full rounded-[20px] bg-white/10 flex items-center justify-center" style={{ aspectRatio: '4/5', maxHeight: '60vh' }}>
            <Film className="w-10 h-10 text-white/30" />
          </div>
        )}
      </div>

      {/* Film strip */}
      <div className="flex-shrink-0 px-4 pt-4 pb-6">
        <p className="text-white/50 text-[11px] font-medium text-center mb-3 uppercase tracking-widest">Tap a frame to set as cover</p>
        <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-hide">
          {frames.map((frame, idx) => (
            <button
              key={idx}
              onClick={() => handleSelect(frame)}
              className={`flex-shrink-0 rounded-[8px] overflow-hidden transition-all ${
                frame.url && sel === frame.url
                  ? 'ring-2 ring-[#2F5D50] ring-offset-1 ring-offset-black scale-105'
                  : 'opacity-80'
              }`}
              style={{ width: 62, height: 88 }}
            >
              {frame.url ? (
                <img src={frame.url} alt={`frame ${idx}`} className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full bg-white/10 animate-pulse" />
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Hidden elements for frame capture */}
      <video ref={videoRef} src={srcUrl} muted playsInline preload="auto" className="hidden" />
      <canvas ref={canvasRef} className="hidden" />
    </motion.div>
  );
}

// ── Meal item helpers ─────────────────────────────────────────────────────────

type MealItem = NonNullable<Post['mealItems']>[number];

function foodItemToMealItem(food: FoodItem): MealItem {
  return {
    foodItem: {
      id: food.id,
      name: food.name,
      brand: food.brand,
      calories: food.calories,
      protein: food.protein,
      carbs: food.carbs,
      fat: food.fat,
      fiber: food.fiber ?? 0,
      servingSize: food.servingSize,
      servingUnit: food.servingUnit,
    },
    quantity: food.servingSize,
  };
}

type ParsedFoodItem = { name: string; quantity: number; unit: string; calories: number; protein: number; carbs: number; fat: number; fiber?: number };

// Hidden two-turn conversation that coaxes the backend chatAndParseLog
// endpoint (which is mandated to reply conversationally on a photo's first
// turn) into returning structured items in a single user-facing action.
async function parsePhotoWithAI(file: File, firstPrompt: string, confirmPrompt: string): Promise<ParsedFoodItem[]> {
  const first = await aiService.logChat(firstPrompt, [], 'snack', [file]);
  if (first.items && first.items.length > 0) return first.items;
  if (!first.reply || !first.reply.trim()) return [];

  const second = await aiService.logChat(
    confirmPrompt,
    [
      { role: 'user',      content: firstPrompt },
      { role: 'assistant', content: first.reply },
    ],
    'snack',
  );
  return second.items ?? [];
}

function parsedItemToMealItem(item: ParsedFoodItem): MealItem {
  const qty = item.quantity > 0 ? item.quantity : 1;
  return {
    foodItem: {
      id: `ai-${item.name.toLowerCase().replace(/\s+/g, '-')}-${Math.random().toString(36).slice(2, 8)}`,
      name: item.name,
      calories: item.calories,
      protein: item.protein,
      carbs: item.carbs,
      fat: item.fat,
      fiber: item.fiber ?? 0,
      servingSize: qty,
      servingUnit: item.unit || 'g',
    },
    quantity: qty,
  };
}

function sumMealMacros(items: MealItem[]) {
  return items.reduce((acc, item) => {
    const fi = item.foodItem;
    const ss = Number(fi.servingSize) || 0;
    const qty = Number(item.quantity) || 0;
    const factor = ss > 0 ? qty / ss : 0;
    return {
      calories: acc.calories + (fi.calories || 0) * factor,
      protein:  acc.protein  + (fi.protein  || 0) * factor,
      carbs:    acc.carbs    + (fi.carbs    || 0) * factor,
      fat:      acc.fat      + (fi.fat      || 0) * factor,
      fiber:    acc.fiber    + (fi.fiber    || 0) * factor,
    };
  }, { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 });
}

// ── Ingredient Picker — 4-mode sheet ─────────────────────────────────────────
type PickerMode = 'menu' | 'search' | 'ai' | 'ai-image' | 'scan';

function IngredientPickerSheet({ onClose, onAdd }: {
  onClose: () => void;
  onAdd: (items: MealItem[]) => void;
}) {
  const [mode, setMode] = useState<PickerMode>('menu');
  const [pendingItem, setPendingItem] = useState<MealItem | null>(null);

  function finishWith(items: MealItem[]) {
    if (items.length > 0) onAdd(items);
    onClose();
  }

  return (
    <Sheet onClose={onClose} maxH="92vh">
      <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#EDE6DF] flex-shrink-0">
        {mode === 'menu' ? (
          <button onClick={onClose} className="text-[#7A8F6A] text-[15px] font-medium w-16 text-left">Cancel</button>
        ) : (
          <button onClick={() => { setMode('menu'); setPendingItem(null); }} className="text-[#7A8F6A] text-[15px] font-medium w-16 text-left">Back</button>
        )}
        <h3 className="text-[16px] font-bold text-[#1A1A1A]">
          {mode === 'menu' ? 'Add ingredient' :
           mode === 'search' ? 'Search foods' :
           mode === 'ai' ? 'Describe ingredient' :
           mode === 'ai-image' ? 'AI photo' :
           'Scan barcode'}
        </h3>
        <div className="w-16" />
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4 pb-8">
        {mode === 'menu' && !pendingItem && (
          <div className="grid grid-cols-2 gap-3">
            {[
              { id: 'search',   label: 'Search',   sub: 'Foods database',   icon: Search,    color: '#2F5D50', bg: '#EDF4F2' },
              { id: 'ai',       label: 'AI',       sub: 'Describe in words',icon: Sparkles,  color: '#B06A4E', bg: '#FDF1EC' },
              { id: 'ai-image', label: 'AI photo', sub: 'Snap an image',    icon: Camera,    color: '#8A9A5B', bg: '#EEF4E8' },
              { id: 'scan',     label: 'Scan',     sub: 'Barcode',          icon: ScanLine,  color: '#6B4F3A', bg: '#F4ECE4' },
            ].map(opt => (
              <motion.button
                key={opt.id}
                whileTap={tap.card}
                onClick={() => setMode(opt.id as PickerMode)}
                className="rounded-[20px] border border-[#EDE6DF] bg-white p-4 flex flex-col items-start gap-2 text-left shadow-[0_4px_12px_rgba(26,26,26,0.04)]"
              >
                <div className="w-10 h-10 rounded-[14px] flex items-center justify-center" style={{ backgroundColor: opt.bg }}>
                  <opt.icon className="w-5 h-5" style={{ color: opt.color }} strokeWidth={2} />
                </div>
                <div>
                  <p className="text-[14px] font-black text-[#1A1A1A]">{opt.label}</p>
                  <p className="text-[11px] text-[#8E8E8E]">{opt.sub}</p>
                </div>
              </motion.button>
            ))}
          </div>
        )}

        {mode === 'search' && !pendingItem && (
          <IngredientSearchView onPick={(food) => setPendingItem(foodItemToMealItem(food))} />
        )}
        {mode === 'ai' && (
          <IngredientAIView onParsed={(items) => finishWith(items.map(parsedItemToMealItem))} />
        )}
        {mode === 'ai-image' && (
          <IngredientAIImageView onParsed={(items) => finishWith(items.map(parsedItemToMealItem))} />
        )}
        {mode === 'scan' && !pendingItem && (
          <IngredientScanView onPick={(food) => setPendingItem(foodItemToMealItem(food))} />
        )}

        {pendingItem && (
          <IngredientConfigView
            item={pendingItem}
            onCancel={() => setPendingItem(null)}
            onConfirm={(item) => finishWith([item])}
          />
        )}
      </div>
    </Sheet>
  );
}

function IngredientSearchView({ onPick }: { onPick: (food: FoodItem) => void }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<FoodItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const debounced = useDebounceCommunity(query, 350);

  useEffect(() => {
    if (!debounced.trim()) { setResults([]); setHasSearched(false); return; }
    let cancelled = false;
    setSearching(true);
    searchFoods(debounced, 20).then(r => {
      if (cancelled) return;
      setResults(r.foods);
      setHasSearched(true);
    }).catch(() => { /* ignore */ }).finally(() => {
      if (!cancelled) setSearching(false);
    });
    return () => { cancelled = true; };
  }, [debounced]);

  return (
    <div>
      <div className="relative mb-3">
        {searching ? (
          <Loader2 className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#2F5D50] animate-spin" />
        ) : (
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#ADADAD]" />
        )}
        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search foods…"
          className="w-full pl-10 pr-3 h-11 bg-[#F5F5F5] border border-[#EDE6DF] rounded-[14px] text-[14px] focus:outline-none focus:bg-white focus:border-[#2F5D50]/30"
        />
      </div>
      {!hasSearched && !searching && (
        <p className="text-center text-[12px] text-[#ADADAD] py-8">Start typing to search</p>
      )}
      <div className="space-y-2">
        {results.map(food => (
          <button
            key={food.id}
            onClick={() => onPick(food)}
            className="w-full flex items-center gap-3 p-3 rounded-[14px] bg-white border border-[#EDE6DF] active:bg-[#F5F5F5] text-left"
          >
            <div className="flex-1 min-w-0">
              <p className="text-[14px] font-semibold text-[#1A1A1A] truncate">{food.name}</p>
              <p className="text-[11px] text-[#8E8E8E]">
                {food.brand ? `${food.brand} · ` : ''}{food.servingSize}{food.servingUnit} · {Math.round(food.calories)} kcal
              </p>
            </div>
            <Plus className="w-4 h-4 text-[#2F5D50] flex-shrink-0" />
          </button>
        ))}
        {hasSearched && !searching && results.length === 0 && (
          <p className="text-center text-[12px] text-[#ADADAD] py-8">No matches</p>
        )}
      </div>
    </div>
  );
}

function IngredientAIView({ onParsed }: { onParsed: (items: { name: string; quantity: number; unit: string; calories: number; protein: number; carbs: number; fat: number }[]) => void }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function run() {
    if (!text.trim() || busy) return;
    setBusy(true);
    setErr(null);
    try {
      const items = await aiService.logFromDescription(text.trim(), 'snack');
      if (!items.length) { setErr('AI couldn\'t parse that. Try being more specific.'); return; }
      onParsed(items);
    } catch {
      setErr('Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <p className="text-[13px] text-[#6B7280]">Type your ingredient — AI will fill in the macros. You can adjust them later.</p>
      <textarea
        autoFocus
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); run(); } }}
        placeholder="e.g. 1 cup of cooked quinoa"
        rows={3}
        className="w-full bg-[#F5F5F5] border border-[#EDE6DF] rounded-[14px] px-3 py-3 text-[14px] focus:outline-none focus:bg-white focus:border-[#2F5D50]/30 resize-none"
      />
      {err && <p className="text-[12px] text-[#B06A4E]">{err}</p>}
      <motion.button
        whileTap={tap.button}
        onClick={run}
        disabled={!text.trim() || busy}
        className="w-full h-12 rounded-[14px] bg-[#2F5D50] text-white font-bold text-[14px] disabled:opacity-50 flex items-center justify-center gap-2"
      >
        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
        {busy ? 'Parsing…' : 'Add with AI'}
      </motion.button>
    </div>
  );
}

function IngredientAIImageView({ onParsed }: { onParsed: (items: { name: string; quantity: number; unit: string; calories: number; protein: number; carbs: number; fat: number }[]) => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!file) { setPreview(null); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  async function run() {
    if (!file || busy) return;
    setBusy(true);
    setErr(null);
    try {
      const items = await parsePhotoWithAI(
        file,
        'Identify the food in this photo and propose a typical single-serving portion.',
        'Yes — log it now with a typical single-serving portion. Do not ask any more questions.',
      );
      if (items.length === 0) {
        setErr('AI couldn\'t identify food in this photo.');
        return;
      }
      onParsed(items);
    } catch {
      setErr('Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <p className="text-[13px] text-[#6B7280]">Snap or upload a photo — AI will identify the ingredient and fill in macros.</p>

      {preview ? (
        <div className="relative rounded-[14px] overflow-hidden border border-[#EDE6DF]">
          <img src={preview} alt="preview" className="w-full max-h-72 object-cover" />
          <button
            onClick={() => setFile(null)}
            className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/60 flex items-center justify-center"
          >
            <X className="w-4 h-4 text-white" />
          </button>
        </div>
      ) : (
        <motion.button
          whileTap={tap.card}
          onClick={() => inputRef.current?.click()}
          className="w-full h-40 rounded-[14px] border-2 border-dashed border-[#EDE6DF] flex flex-col items-center justify-center gap-2 text-[#8E8E8E] active:bg-[#F5F5F5]"
        >
          <ImagePlus className="w-7 h-7" />
          <span className="text-[13px] font-semibold">Tap to add photo</span>
        </motion.button>
      )}

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) setFile(f); }}
      />

      {err && <p className="text-[12px] text-[#B06A4E]">{err}</p>}

      <motion.button
        whileTap={tap.button}
        onClick={run}
        disabled={!file || busy}
        className="w-full h-12 rounded-[14px] bg-[#2F5D50] text-white font-bold text-[14px] disabled:opacity-50 flex items-center justify-center gap-2"
      >
        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
        {busy ? 'Analyzing…' : 'Identify with AI'}
      </motion.button>
    </div>
  );
}

function IngredientScanView({ onPick }: { onPick: (food: FoodItem) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const ctrlRef = useRef<{ stop: () => void } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [lookingUp, setLookingUp] = useState(false);

  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl) return;
    let cancelled = false;

    const onCode = async (code: string) => {
      const normalised = code.replace(/\D/g, '');
      if (!/^\d{6,14}$/.test(normalised)) { setErr('Could not read barcode clearly.'); return; }
      ctrlRef.current?.stop();
      ctrlRef.current = null;
      setLookingUp(true);
      try {
        const food = await getFoodByBarcode(normalised);
        if (!cancelled) onPick(food);
      } catch {
        if (!cancelled) setErr('Product not found.');
      } finally {
        if (!cancelled) setLookingUp(false);
      }
    };

    const constraints = { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } };

    (async () => {
      try {
        if ('BarcodeDetector' in window) {
          const stream = await navigator.mediaDevices.getUserMedia({ video: constraints });
          videoEl.srcObject = stream;
          await videoEl.play();
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const detector = new (window as any).BarcodeDetector({
            formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39'],
          });
          let stopped = false;
          ctrlRef.current = {
            stop: () => { stopped = true; stream.getTracks().forEach(t => t.stop()); videoEl.srcObject = null; },
          };
          const scanFrame = async () => {
            if (stopped) return;
            if (videoEl.readyState >= 2) {
              try {
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const codes: any[] = await detector.detect(videoEl);
                if (codes.length > 0) {
                  ctrlRef.current?.stop();
                  ctrlRef.current = null;
                  await onCode(codes[0].rawValue);
                  return;
                }
              } catch { /* ignore */ }
            }
            requestAnimationFrame(scanFrame);
          };
          requestAnimationFrame(scanFrame);
          return;
        }

        const [{ BrowserMultiFormatReader }, { DecodeHintType, BarcodeFormat }] = await Promise.all([
          import('@zxing/browser'),
          import('@zxing/library'),
        ]);
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const hints = new Map<any, any>([
          [DecodeHintType.POSSIBLE_FORMATS, [
            BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E, BarcodeFormat.CODE_128,
          ]],
        ]);
        const reader = new BrowserMultiFormatReader(hints);
        const controls = await reader.decodeFromConstraints(
          { video: constraints },
          videoEl,
          async (result) => {
            if (!result) return;
            controls.stop();
            ctrlRef.current = null;
            await onCode(result.getText());
          }
        );
        ctrlRef.current = controls;
      } catch {
        setErr('Camera access denied.');
      }
    })();

    return () => {
      cancelled = true;
      ctrlRef.current?.stop();
      ctrlRef.current = null;
    };
  }, [onPick]);

  return (
    <div className="space-y-3">
      <div className="relative rounded-[16px] overflow-hidden bg-black aspect-[4/3]">
        <video ref={videoRef} muted playsInline className="w-full h-full object-cover" />
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="w-3/4 h-1/2 border-2 border-white/70 rounded-[14px]" />
        </div>
        {lookingUp && (
          <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
            <Loader2 className="w-8 h-8 text-white animate-spin" />
          </div>
        )}
      </div>
      {err && <p className="text-[12px] text-[#B06A4E] text-center">{err}</p>}
      <p className="text-[12px] text-[#8E8E8E] text-center">Point the camera at a barcode to scan.</p>
    </div>
  );
}

function IngredientConfigView({ item, onCancel, onConfirm }: {
  item: MealItem;
  onCancel: () => void;
  onConfirm: (item: MealItem) => void;
}) {
  const [qty, setQty] = useState(String(item.quantity));
  const qtyNum = Number(qty) || 0;
  const factor = item.foodItem.servingSize > 0 ? qtyNum / item.foodItem.servingSize : 0;
  const cal = Math.round((item.foodItem.calories || 0) * factor);
  const pro = Math.round((item.foodItem.protein  || 0) * factor);
  const car = Math.round((item.foodItem.carbs    || 0) * factor);
  const fat = Math.round((item.foodItem.fat      || 0) * factor);

  return (
    <div className="space-y-4">
      <div className="rounded-[16px] border border-[#EDE6DF] bg-white p-4">
        <p className="text-[15px] font-bold text-[#1A1A1A]">{item.foodItem.name}</p>
        {item.foodItem.brand && <p className="text-[12px] text-[#8E8E8E] mt-0.5">{item.foodItem.brand}</p>}
      </div>

      <div>
        <label className="text-[12px] font-semibold uppercase tracking-wide text-[#8E8E8E]">Quantity ({item.foodItem.servingUnit})</label>
        <input
          type="number"
          inputMode="decimal"
          value={qty}
          onChange={(e) => setQty(e.target.value)}
          className="mt-1 w-full h-12 px-3 bg-[#F5F5F5] border border-[#EDE6DF] rounded-[14px] text-[15px] focus:outline-none focus:bg-white focus:border-[#2F5D50]/30"
        />
      </div>

      <div className="grid grid-cols-4 gap-2 text-center">
        {[
          { label: 'kcal', value: cal },
          { label: 'P', value: `${pro}g` },
          { label: 'C', value: `${car}g` },
          { label: 'F', value: `${fat}g` },
        ].map(s => (
          <div key={s.label} className="rounded-[12px] bg-[#F5F5F5] py-2">
            <p className="text-[14px] font-black text-[#1A1A1A]">{s.value}</p>
            <p className="text-[10px] font-semibold text-[#8E8E8E] uppercase tracking-wide">{s.label}</p>
          </div>
        ))}
      </div>

      <div className="flex gap-3 pt-2">
        <button onClick={onCancel} className="flex-1 h-11 rounded-full border border-[#EDE6DF] text-[14px] font-semibold text-[#6B7280]">Cancel</button>
        <button
          onClick={() => onConfirm({ ...item, quantity: qtyNum > 0 ? qtyNum : item.foodItem.servingSize })}
          className="flex-1 h-11 rounded-full bg-[#2F5D50] text-white text-[14px] font-bold"
        >
          Add ingredient
        </button>
      </div>
    </div>
  );
}

function useDebounceCommunity<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}

// ── Main Compose Sheet ────────────────────────────────────────────────────────
function ComposeSheet({ onClose, onBeginUpload, autoPickType }: {
  onClose:        () => void;
  onBeginUpload:  (p: Promise<Post>, hasMedia: boolean) => void;
  autoPickType?:  'photo';
}) {
  const { user } = useAuth();
  const myInitials  = usernameInitials(user?.username);
  const myPhotoUrl  = user?.profilePhotoUrl ?? null;
  const myName      = publicUsername(user?.username);

  const [mealName, setMealName] = useState('');
  const [servings, setServings] = useState('');
  const [caption, setCaption]   = useState('');
  const [mealItems, setMealItems] = useState<MealItem[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [mediaFiles, setMediaFiles] = useState<File[]>([]);
  const [mediaSrcUrls, setMediaSrcUrls] = useState<string[]>([]);
  const [sizeError, setSizeError] = useState(false);
  const [aiGenerating, setAiGenerating] = useState(false);
  const fileInputRef  = useRef<HTMLInputElement>(null);

  async function handleAIGenerateFromPhoto() {
    const photo = mediaFiles[0];
    if (!photo || aiGenerating) return;
    setAiGenerating(true);
    try {
      const items = await parsePhotoWithAI(
        photo,
        'This photo shows a meal. Identify every visible ingredient or component, estimate portion size, and propose macros for each.',
        'Yes — log every component you can see with your best portion estimate. Do not ask any more questions.',
      );
      if (items.length === 0) {
        toast.error('AI couldn\'t identify ingredients in this photo.');
        return;
      }
      setMealItems(prev => [...prev, ...items.map(parsedItemToMealItem)]);
      toast.success(`Added ${items.length} ingredient${items.length === 1 ? '' : 's'} from photo`);
    } catch {
      toast.error('Something went wrong. Try again.');
    } finally {
      setAiGenerating(false);
    }
  }

  const hasMealContent = mealName.trim().length > 0 || mealItems.length > 0 || servings.trim().length > 0;
  const canPost = caption.trim().length > 0 || mediaFiles.length > 0 || hasMealContent;

  const macros = useMemo(() => {
    const s = sumMealMacros(mealItems);
    return {
      calories: Math.round(s.calories),
      protein: Math.round(s.protein),
      carbs: Math.round(s.carbs),
      fat: Math.round(s.fat),
      fiber: Math.round(s.fiber),
    };
  }, [mealItems]);

  // Auto-open file picker when launched from Photo button
  useEffect(() => {
    if (autoPickType) {
      const t = setTimeout(() => pickFile(), 300);
      return () => clearTimeout(t);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    return () => {
      mediaSrcUrls.forEach(url => URL.revokeObjectURL(url));
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function pickFile() {
    if (fileInputRef.current) {
      fileInputRef.current.accept = 'image/*';
      fileInputRef.current.multiple = true;
      fileInputRef.current.click();
    }
  }

  function onFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files ? Array.from(e.target.files) : [];
    setSizeError(false);
    mediaSrcUrls.forEach(url => URL.revokeObjectURL(url));
    setMediaSrcUrls([]);
    if (!files.length) { setMediaFiles([]); return; }
    const srcUrls = files.map(file => URL.createObjectURL(file));
    setMediaSrcUrls(srcUrls);
    setMediaFiles(files);
  }

  function clearMedia() {
    mediaSrcUrls.forEach(url => URL.revokeObjectURL(url));
    setMediaSrcUrls([]);
    setMediaFiles([]);
    setSizeError(false);
  }

  function removeIngredient(idx: number) {
    setMealItems(prev => prev.filter((_, i) => i !== idx));
  }

  function handlePost() {
    if (!canPost) return;
    const servingsNum = Number(servings);
    const isMeal = hasMealContent;
    const snap = {
      caption:    caption.trim(),
      tab:        (isMeal ? 'Meals' : 'Posts') as 'Posts' | 'Meals',
      mediaType:  mediaFiles.length > 0 ? ('photo' as const) : undefined,
      mediaFiles: mediaFiles.length ? mediaFiles : undefined,
      mealName:   mealName.trim() || undefined,
      servings:   Number.isFinite(servingsNum) && servingsNum > 0 ? servingsNum : null,
      macros:     mealItems.length > 0 ? macros : undefined,
      mealItems:  mealItems.length > 0 ? mealItems : undefined,
    };
    onClose();
    onBeginUpload(communityService.createPost(snap), mediaFiles.length > 0);
  }

  return (
    <>
      <Sheet onClose={onClose} maxH="96vh">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#EDE6DF] flex-shrink-0">
          <button onClick={onClose} className="text-[#7A8F6A] text-[15px] font-medium w-16 text-left">Cancel</button>
          <h3 className="text-[16px] font-bold text-[#1A1A1A]">Share a meal</h3>
          <div className="w-16 flex justify-end">
            <motion.button
              whileTap={tap.icon}
              onClick={handlePost}
              disabled={!canPost}
              className="text-[14px] font-bold px-4 py-1.5 rounded-full transition-all"
              style={{ backgroundColor: canPost ? '#2F5D50' : '#EDE6DF', color: canPost ? 'white' : '#B0A89E' }}
            >
              Share
            </motion.button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          {/* User row */}
          <div className="flex items-center gap-3">
            <Avatar name={myName} initials={myInitials} photoUrl={myPhotoUrl} size={40} />
            <p className="text-[15px] font-semibold text-[#1A1A1A]">{myName}</p>
          </div>

          {/* Meal title */}
          <div>
            <label className="text-[12px] font-semibold uppercase tracking-wide text-[#8E8E8E]">Meal title</label>
            <input
              value={mealName}
              onChange={(e) => setMealName(e.target.value)}
              placeholder="e.g. Chicken & quinoa bowl"
              className="mt-1 w-full h-11 px-3 bg-[#F5F5F5] border border-[#EDE6DF] rounded-[14px] text-[14px] focus:outline-none focus:bg-white focus:border-[#2F5D50]/30"
            />
          </div>

          {/* Servings */}
          <div>
            <label className="text-[12px] font-semibold uppercase tracking-wide text-[#8E8E8E]">Servings</label>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              value={servings}
              onChange={(e) => setServings(e.target.value)}
              placeholder="e.g. 4"
              className="mt-1 w-full h-11 px-3 bg-[#F5F5F5] border border-[#EDE6DF] rounded-[14px] text-[14px] focus:outline-none focus:bg-white focus:border-[#2F5D50]/30"
            />
          </div>

          {/* Photo */}
          <div>
            <label className="text-[12px] font-semibold uppercase tracking-wide text-[#8E8E8E]">Photo</label>
            {mediaSrcUrls.length > 0 ? (
              <div className="mt-1 space-y-2">
                <div className="flex gap-2 overflow-x-auto">
                  {mediaSrcUrls.map((url, i) => (
                    <img key={i} src={url} className="h-24 w-24 rounded-[12px] object-cover flex-shrink-0 border border-[#EDE6DF]" />
                  ))}
                </div>
                <div className="flex gap-2">
                  <button onClick={pickFile} className="flex items-center gap-1.5 text-[13px] font-semibold text-[#2F5D50]">
                    <ImageIcon className="w-3.5 h-3.5" />Change
                  </button>
                  <button onClick={clearMedia} className="flex items-center gap-1.5 text-[13px] font-medium text-[#B06A4E]">
                    <X className="w-3.5 h-3.5" />Remove
                  </button>
                </div>
                <motion.button
                  whileTap={tap.button}
                  onClick={handleAIGenerateFromPhoto}
                  disabled={aiGenerating}
                  className="w-full h-11 rounded-[14px] bg-[#2F5D50] text-white text-[13px] font-bold flex items-center justify-center gap-2 disabled:opacity-60 shadow-[0_4px_12px_rgba(47,93,80,0.18)]"
                >
                  {aiGenerating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                  {aiGenerating ? 'Analyzing photo…' : 'AI generate ingredients & macros'}
                </motion.button>
              </div>
            ) : (
              <motion.button
                whileTap={tap.card}
                onClick={pickFile}
                className="mt-1 w-full h-24 rounded-[14px] border-2 border-dashed border-[#EDE6DF] flex flex-col items-center justify-center gap-1 text-[#7A8F6A] active:bg-[#F5F5F5]"
              >
                <ImageIcon className="w-5 h-5" />
                <span className="text-[12px] font-semibold">Add photo</span>
              </motion.button>
            )}
            {sizeError && <p className="mt-1 text-[12px] text-[#B06A4E]">Photo too large.</p>}
          </div>

          {/* Ingredients */}
          <div>
            <div className="flex items-center justify-between">
              <label className="text-[12px] font-semibold uppercase tracking-wide text-[#8E8E8E]">Ingredients</label>
              {mealItems.length > 0 && (
                <span className="text-[11px] text-[#8E8E8E]">
                  {macros.calories} kcal · {macros.protein}P · {macros.carbs}C · {macros.fat}F · {macros.fiber}Fi
                </span>
              )}
            </div>
            <div className="mt-2 space-y-2">
              {mealItems.map((it, idx) => (
                <div key={idx} className="flex items-center gap-2 p-3 rounded-[14px] bg-white border border-[#EDE6DF]">
                  <div className="flex-1 min-w-0">
                    <p className="text-[13px] font-semibold text-[#1A1A1A] truncate">{it.foodItem.name}</p>
                    <p className="text-[11px] text-[#8E8E8E]">
                      {formatMealItemQuantity(it.quantity, it.foodItem.servingUnit)}
                    </p>
                  </div>
                  <button onClick={() => removeIngredient(idx)} className="text-[#8E8E8E] hover:text-[#B06A4E] flex-shrink-0">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}
              <motion.button
                whileTap={tap.card}
                onClick={() => setPickerOpen(true)}
                className="w-full h-12 rounded-[14px] border-2 border-dashed border-[#EDE6DF] flex items-center justify-center gap-2 text-[#2F5D50] active:bg-[#EBF2EF] font-semibold text-[13px]"
              >
                <Plus className="w-4 h-4" />Add ingredient
              </motion.button>
            </div>
          </div>

          {/* Caption */}
          <div>
            <label className="text-[12px] font-semibold uppercase tracking-wide text-[#8E8E8E]">Caption</label>
            <textarea
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Write a caption…"
              rows={3}
              className="mt-1 w-full bg-[#F5F5F5] border border-[#EDE6DF] rounded-[14px] px-3 py-3 text-[14px] focus:outline-none focus:bg-white focus:border-[#2F5D50]/30 resize-none"
            />
          </div>
        </div>

        <input ref={fileInputRef} type="file" className="hidden" onChange={onFileChange} />
      </Sheet>

      <AnimatePresence>
        {pickerOpen && (
          <IngredientPickerSheet
            key="ingredient-picker"
            onClose={() => setPickerOpen(false)}
            onAdd={(items) => setMealItems(prev => [...prev, ...items])}
          />
        )}
      </AnimatePresence>
    </>
  );
}

// ─── Post Options Menu ────────────────────────────────────────────────────────

function PostOptionsSheet({ post, onClose, onEdit, onDelete }: {
  post: Post;
  onClose: () => void;
  onEdit: (post: Post) => void;
  onDelete: (id: string) => void;
}) {
  return (
    <Sheet onClose={onClose} maxH="40vh">
      <div className="px-5 pb-8 pt-3 space-y-2">
        {/* Edit */}
        <motion.button
          whileTap={tap.button}
          onClick={() => { onEdit(post); onClose(); }}
          className="w-full flex items-center gap-3 px-4 py-4 rounded-[16px] bg-[#F5F5F5] text-left"
        >
          <div className="w-9 h-9 rounded-[12px] bg-[#EBF2EF] flex items-center justify-center flex-shrink-0">
            <Pencil className="w-4 h-4 text-[#2F5D50]" strokeWidth={2} />
          </div>
          <p className="text-[15px] font-semibold text-[#1A1A1A]">Edit post</p>
        </motion.button>

        {/* Delete */}
        <motion.button
          whileTap={tap.button}
          onClick={() => { onDelete(post._id); onClose(); }}
          className="w-full flex items-center gap-3 px-4 py-4 rounded-[16px] bg-[#FFF0F0] text-left"
        >
          <div className="w-9 h-9 rounded-[12px] bg-[#FFE0E0] flex items-center justify-center flex-shrink-0">
            <Trash2 className="w-4 h-4 text-[#E83939]" strokeWidth={2} />
          </div>
          <p className="text-[15px] font-semibold text-[#E83939]">Delete post</p>
        </motion.button>
      </div>
    </Sheet>
  );
}

// ─── Edit Post Sheet ──────────────────────────────────────────────────────────

function EditPostSheet({ post, onClose, onSaved }: {
  post: Post;
  onClose: () => void;
  onSaved: (updated: Post) => void;
}) {
  const [caption,   setCaption]   = useState(post.caption);
  const [mealName,  setMealName]  = useState(post.mealName ?? '');
  const [servings,  setServings]  = useState(post.servings != null ? String(post.servings) : '');
  const [mealItems, setMealItems] = useState<NonNullable<Post['mealItems']>>(post.mealItems ?? []);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [newPhotos, setNewPhotos] = useState<File[]>([]);
  const [photoPreviews, setPhotoPreviews] = useState<string[]>(post.mediaUrls ?? (post.mediaUrl ? [post.mediaUrl] : []));
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [saving, setSaving] = useState(false);
  const isMeal = post.tab === 'Meals';

  const macros = useMemo(() => {
    if (mealItems.length === 0) {
      return post.macros ?? { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 };
    }
    const s = sumMealMacros(mealItems);
    return {
      calories: Math.round(s.calories),
      protein: Math.round(s.protein),
      carbs: Math.round(s.carbs),
      fat: Math.round(s.fat),
      fiber: Math.round(s.fiber),
    };
  }, [mealItems, post.macros]);

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (!files.length) return;
    setNewPhotos(files);
    setPhotoPreviews(files.map(f => URL.createObjectURL(f)));
  };

  const updateItemQty = (idx: number, val: string) => {
    setMealItems(prev => prev.map((item, i) =>
      i === idx ? { ...item, quantity: Number(val) || item.quantity } : item
    ));
  };

  const removeItem = (idx: number) => setMealItems(prev => prev.filter((_, i) => i !== idx));

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const servingsNum = Number(servings);
      const updated = await communityService.updatePost(post._id, {
        caption:    caption.trim(),
        mealName:   isMeal ? mealName.trim() || null : undefined,
        servings:   isMeal ? (Number.isFinite(servingsNum) && servingsNum > 0 ? servingsNum : null) : undefined,
        macros:     isMeal ? macros : undefined,
        mealItems:  isMeal ? mealItems : undefined,
        mediaFiles: newPhotos.length ? newPhotos : undefined,
      });
      onSaved({
        ...post,
        caption: caption.trim(),
        ...(isMeal && {
          mealName: mealName.trim() || null,
          servings: Number.isFinite(servingsNum) && servingsNum > 0 ? servingsNum : null,
          macros,
          mealItems,
        }),
        ...updated,
      });
      onClose();
    } catch {
      // silent — keep sheet open
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet onClose={onClose} maxH="90vh">
      <div className="px-5 pb-8 pt-3 space-y-4 overflow-y-auto">
        <p className="text-[16px] font-bold text-[#1A1A1A]">Edit post</p>

        {/* Photo */}
        {(photoPreviews.length > 0 || post.mediaType === 'photo') && (
          <div className="space-y-2">
            {photoPreviews.length > 0 && (
              <div className="flex gap-2 overflow-x-auto">
                {photoPreviews.map((url, i) => (
                  <img key={i} src={url} className="h-24 w-24 rounded-[12px] object-cover flex-shrink-0" />
                ))}
              </div>
            )}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full h-10 rounded-full border border-[#2F5D50] text-[13px] font-semibold text-[#2F5D50]"
            >
              Replace photo
            </button>
            <input ref={fileInputRef} type="file" accept="image/*" multiple className="hidden" onChange={handlePhotoChange} />
          </div>
        )}

        {/* Caption */}
        <textarea
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          rows={3}
          className="w-full bg-[#F8F5F1] border border-[#ECE9E4] rounded-[16px] px-4 py-3 text-[14px] text-[#1A1A1A] placeholder:text-gray-400 resize-none focus:outline-none focus:ring-2 focus:ring-[#2F5D50]/25"
          placeholder="Caption"
        />

        {/* Meal fields */}
        {isMeal && (
          <>
            <input
              value={mealName}
              onChange={(e) => setMealName(e.target.value)}
              className="w-full bg-[#F8F5F1] border border-[#ECE9E4] rounded-[14px] px-4 py-3 text-[14px] text-[#1A1A1A] placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-[#2F5D50]/25"
              placeholder="Meal name"
            />

            <input
              type="number"
              inputMode="numeric"
              min={1}
              value={servings}
              onChange={(e) => setServings(e.target.value)}
              className="w-full bg-[#F8F5F1] border border-[#ECE9E4] rounded-[14px] px-4 py-3 text-[14px] text-[#1A1A1A] placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-[#2F5D50]/25"
              placeholder="Servings"
            />

            {/* Auto-derived macros */}
            <div className="grid grid-cols-5 gap-2 text-center">
              {[
                { label: 'kcal', value: macros.calories },
                { label: 'P', value: `${macros.protein}g` },
                { label: 'C', value: `${macros.carbs}g` },
                { label: 'F', value: `${macros.fat}g` },
                { label: 'Fi', value: `${macros.fiber}g` },
              ].map(s => (
                <div key={s.label} className="rounded-[10px] bg-[#F8F5F1] py-2">
                  <p className="text-[14px] font-black text-[#1A1A1A]">{s.value}</p>
                  <p className="text-[10px] font-semibold text-[#8E8E8E] uppercase tracking-wide">{s.label}</p>
                </div>
              ))}
            </div>

            {/* Ingredients */}
            <div className="space-y-2">
              <p className="text-[12px] font-semibold uppercase tracking-wide text-[#8E8E8E]">Ingredients</p>
              {mealItems.map((item, idx) => (
                <div key={idx} className="flex items-center gap-2 p-3 rounded-[12px] bg-white border border-[#EDE6DF]">
                  <div className="flex-1 min-w-0">
                    <p className="text-[13px] font-semibold text-[#1A1A1A] truncate">{item.foodItem.name}</p>
                    <p className="text-[11px] text-[#8E8E8E]">{item.foodItem.servingUnit}</p>
                  </div>
                  <input
                    type="number"
                    inputMode="decimal"
                    value={item.quantity}
                    onChange={(e) => updateItemQty(idx, e.target.value)}
                    className="w-16 h-8 px-2 text-[12px] text-center bg-[#F5F5F5] border border-[#EDE6DF] rounded-[8px] focus:outline-none"
                  />
                  <button type="button" onClick={() => removeItem(idx)} className="text-[#8E8E8E] hover:text-red-500 flex-shrink-0">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}
              <motion.button
                whileTap={tap.card}
                onClick={() => setPickerOpen(true)}
                className="w-full h-11 rounded-[12px] border-2 border-dashed border-[#EDE6DF] flex items-center justify-center gap-2 text-[#2F5D50] font-semibold text-[13px]"
              >
                <Plus className="w-4 h-4" />Add ingredient
              </motion.button>
            </div>
          </>
        )}

        <div className="flex gap-3">
          <button type="button" onClick={onClose} className="flex-1 h-11 rounded-full border border-gray-200 text-[14px] font-semibold text-gray-600">
            Cancel
          </button>
          <button type="button" onClick={handleSave} disabled={saving} className="flex-1 h-11 rounded-full bg-[#2F5D50] text-white text-[14px] font-semibold disabled:opacity-60">
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {pickerOpen && (
          <IngredientPickerSheet
            key="edit-ingredient-picker"
            onClose={() => setPickerOpen(false)}
            onAdd={(items) => setMealItems(prev => [...prev, ...items])}
          />
        )}
      </AnimatePresence>
    </Sheet>
  );
}

// ─── Share Sheet ──────────────────────────────────────────────────────────────

// ─── Comments Sheet ───────────────────────────────────────────────────────────

function CommentsSheet({ post, userInitials, userPhotoUrl, onClose }: {
  post: Post;
  userInitials: string;
  userPhotoUrl?: string | null;
  onClose: () => void;
}) {
  const [comments, setComments]     = useState<Comment[]>([]);
  const [loading, setLoading]       = useState(true);
  const [text, setText]             = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [playingId, setPlayingId]   = useState<string | null>(null);
  const holdTimer        = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef   = useRef<Blob[]>([]);

  useEffect(() => {
    communityService.getComments(post._id).then(({ comments: c }) => {
      setComments(c);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, [post._id]);

  async function submitText() {
    if (!text.trim() || submitting) return;
    setSubmitting(true);
    try {
      const c = await communityService.addTextComment(post._id, text.trim());
      setComments(prev => [...prev, c]);
      setText('');
    } finally { setSubmitting(false); }
  }

  function startRecording() {
    holdTimer.current = setTimeout(async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        audioChunksRef.current = [];
        const mr = new MediaRecorder(stream);
        mr.ondataavailable = e => { if (e.data.size > 0) audioChunksRef.current.push(e.data); };
        mr.start();
        mediaRecorderRef.current = mr;
        setIsRecording(true);
      } catch (_) { /* mic denied */ }
    }, 200);
  }

  async function stopRecording() {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    if (!isRecording || !mediaRecorderRef.current) { setIsRecording(false); return; }

    await new Promise<void>(resolve => {
      mediaRecorderRef.current!.onstop = () => resolve();
      mediaRecorderRef.current!.stop();
      mediaRecorderRef.current!.stream.getTracks().forEach(t => t.stop());
    });
    setIsRecording(false);

    const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
    if (blob.size < 100) return;

    try {
      const c = await communityService.addVoiceComment(post._id, blob, '0:06');
      setComments(prev => [...prev, c]);
    } catch (_) { /* silent */ }
  }

  return (
    <Sheet onClose={onClose} maxH="75vh">
      <div className="px-5 pt-2 pb-3 border-b border-[#EDE6DF] flex items-center justify-between flex-shrink-0">
        <h3 className="text-[17px] font-bold text-[#1A1A1A]">
          Comments <span className="text-[#7A8F6A] font-normal text-[15px]">({comments.length})</span>
        </h3>
        <button onClick={onClose} className="w-8 h-8 rounded-full bg-[#EDE6DF] flex items-center justify-center">
          <X className="w-4 h-4 text-[#1A1A1A]" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4" onFocusCapture={(e) => {
        const target = e.target;
        if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
          setTimeout(() => target.scrollIntoView({ behavior: 'smooth', block: 'center' }), 300);
        }
      }}>
        {loading && <div className="flex justify-center py-8"><Loader2 className="w-6 h-6 animate-spin text-[#7A8F6A]" /></div>}
        {!loading && comments.length === 0 && (
          <p className="text-center text-[14px] text-[#7A8F6A] py-8">No comments yet. Be the first!</p>
        )}
        {comments.map(c => (
          <div key={c._id} className="flex gap-3">
            {c.userUsername ? (
              <Link to={`/profile/${c.userUsername}`} className="flex-shrink-0 active:opacity-70">
                <Avatar name={publicUsername(c.userUsername)} initials={c.userInitials} photoUrl={c.userPhotoUrl} size={34} />
              </Link>
            ) : (
              <Avatar name={publicUsername(c.userUsername)} initials={c.userInitials} photoUrl={c.userPhotoUrl} size={34} />
            )}
            <div className="flex-1 min-w-0">
              <div className="flex items-baseline gap-2 mb-1">
                {c.userUsername ? (
                  <Link to={`/profile/${c.userUsername}`} className="text-[13px] font-semibold text-[#1A1A1A] hover:underline active:opacity-70">{publicUsername(c.userUsername)}</Link>
                ) : (
                  <span className="text-[13px] font-semibold text-[#1A1A1A]">{publicUsername(c.userUsername)}</span>
                )}
                <span className="text-[11px] text-[#7A8F6A]">{timeAgo(c.createdAt)}</span>
              </div>
              {c.type === 'text'
                ? <p className="text-[14px] text-[#1A1A1A] leading-snug">{c.text}</p>
                : <VoiceNoteBubble
                    duration={c.voiceDuration ?? '0:00'}
                    isPlaying={playingId === c._id}
                    onToggle={() => setPlayingId(p => p === c._id ? null : c._id)}
                  />
              }
              <button className={`mt-1.5 flex items-center gap-1 text-[11px] font-medium ${c.isLiked ? 'text-[#E83939]' : 'text-[#7A8F6A]'}`}>
                <Heart className={`w-3 h-3 ${c.isLiked ? 'fill-[#E83939]' : ''}`} strokeWidth={2} />
                {c.likeCount > 0 ? c.likeCount : 'Like'}
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="px-4 py-3 border-t border-[#EDE6DF] flex-shrink-0 pb-8">
        <AnimatePresence>
          {isRecording && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 6 }}
              className="flex items-center justify-center gap-2 mb-3 bg-[#FFF0F0] rounded-[14px] py-2"
            >
              <motion.div
                animate={{ scale: [1, 1.25, 1] }}
                transition={{ repeat: Infinity, duration: 0.8 }}
                className="w-2 h-2 rounded-full bg-[#E83939]"
              />
              <span className="text-[13px] font-medium text-[#E83939]">Recording… release to send</span>
            </motion.div>
          )}
        </AnimatePresence>
        <div className="flex items-center gap-2">
          <Avatar name="You" initials={userInitials} photoUrl={userPhotoUrl} size={34} />
          <div className="flex-1 flex items-center bg-[#F5F5F5] rounded-[20px] px-4 h-[44px] gap-2">
            <input
              value={text}
              onChange={e => setText(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && submitText()}
              placeholder="Write a comment..."
              className="flex-1 bg-transparent text-[14px] text-[#1A1A1A] placeholder-[#ADADAD] outline-none"
            />
            {text.trim() ? (
              <motion.button whileTap={tap.icon} onClick={submitText} disabled={submitting}>
                {submitting
                  ? <Loader2 className="w-[18px] h-[18px] animate-spin text-[#2F5D50]" />
                  : <Send className="w-[18px] h-[18px] text-[#2F5D50]" strokeWidth={2} />
                }
              </motion.button>
            ) : (
              <motion.button
                whileTap={tap.icon}
                onPointerDown={startRecording}
                onPointerUp={stopRecording}
                onPointerLeave={stopRecording}
                className={`transition-colors ${isRecording ? 'text-[#E83939]' : 'text-[#7A8F6A]'}`}
              >
                <Mic className="w-[18px] h-[18px]" strokeWidth={1.75} />
              </motion.button>
            )}
          </div>
        </div>
        <p className="text-center text-[10px] text-[#ADADAD] mt-2">Hold 🎤 to record a voice note</p>
      </div>
    </Sheet>
  );
}

// ─── Post Card ────────────────────────────────────────────────────────────────

function PostCard({ id, post, onLike, onSave, onComment, onOptions, onSaveAsRecipe, onShare, motionIndex = 0, animateEntry = true }: {
  id: string;
  post: Post;
  onLike: (id: string) => void;
  onSave: (id: string) => void;
  onComment: (post: Post) => void;
  onOptions: (post: Post) => void;
  onSaveAsRecipe: (post: Post) => void;
  onShare: (post: Post) => void;
  motionIndex?: number;
  animateEntry?: boolean;
}) {
  const photoUrls = post.mediaType === 'photo'
    ? (post.mediaUrls?.length ? post.mediaUrls : (post.mediaUrl ? [post.mediaUrl] : []))
    : [];
  const [photoIndex, setPhotoIndex] = useState(0);
  const [loadedPhotoIndexes, setLoadedPhotoIndexes] = useState<Record<number, boolean>>({});
  const photoRailRef = useRef<HTMLDivElement>(null);
  const mealCaption = post.tab === 'Meals' ? parseMealCaption(post.caption) : null;

  useEffect(() => {
    setPhotoIndex(0);
    setLoadedPhotoIndexes({});
  }, [post._id]);

  function scrollToPhoto(nextIndex: number) {
    if (!photoRailRef.current) return;
    const boundedIndex = Math.max(0, Math.min(nextIndex, photoUrls.length - 1));
    const width = photoRailRef.current.clientWidth;
    photoRailRef.current.scrollTo({ left: boundedIndex * width, behavior: 'smooth' });
    setPhotoIndex(boundedIndex);
  }

  const CardRoot = animateEntry ? motion.div : 'div';
  const cardMotionProps = animateEntry
    ? {
        initial: { opacity: 0, y: 18 },
        whileInView: { opacity: 1, y: 0 },
        viewport: { once: true, margin: '-8% 0px -8% 0px' },
        transition: { duration: 0.35, ease: 'easeOut', delay: Math.min(motionIndex * 0.05, 0.24) },
      }
    : {};

  return (
    <CardRoot
      id={id}
      {...cardMotionProps}
      className="bg-white rounded-[24px] overflow-hidden border border-[#EDE6DF] shadow-[0_2px_10px_rgba(26,26,26,0.06)]"
    >
      {/* Header */}
      <div className="flex items-center gap-3 px-4 pt-4 pb-3">
        {post.userUsername ? (
          <Link to={`/profile/${post.userUsername}`} className="flex items-center gap-3 flex-1 min-w-0 active:opacity-70">
            <Avatar name={publicUsername(post.userUsername)} initials={post.userInitials} photoUrl={post.userPhotoUrl} size={36} />
            <div className="min-w-0">
              <p className="font-black text-[#1A1A1A] text-[14px] leading-tight">{publicUsername(post.userUsername)}</p>
              <p className="text-[11px] text-[#ADADAD] font-medium">{timeAgo(post.createdAt)}</p>
            </div>
          </Link>
        ) : (
          <>
            <Avatar name={publicUsername(post.userUsername)} initials={post.userInitials} photoUrl={post.userPhotoUrl} size={36} />
            <div className="flex-1 min-w-0">
              <p className="font-black text-[#1A1A1A] text-[14px] leading-tight">{publicUsername(post.userUsername)}</p>
              <p className="text-[11px] text-[#ADADAD] font-medium">{timeAgo(post.createdAt)}</p>
            </div>
          </>
        )}
        {/* Tab badge */}
        <span className={`flex items-center gap-1 text-[10px] font-black uppercase tracking-wide px-2.5 py-1 rounded-full ${post.tab === 'Meals' ? 'bg-[#EDF4F2] text-[#2F5D50]' : 'bg-[#F5F5F5] text-[#6B7280]'}`}>
          {post.tab === 'Meals' && <UtensilsCrossed className="w-3 h-3" />}
          {post.tab}
        </span>
        {/* ··· menu — own posts only */}
        {post.isOwn && (
          <motion.button
            whileTap={tap.icon}
            onClick={() => onOptions(post)}
            className="w-8 h-8 rounded-full flex items-center justify-center text-[#ADADAD] active:bg-[#F5F5F5] transition-colors"
          >
            <MoreHorizontal className="w-5 h-5" strokeWidth={1.75} />
          </motion.button>
        )}
      </div>

      {/* Media — edge-to-edge within card (Instagram style) */}
      {post.mediaType === 'video' ? (
        <div className="relative mx-3 overflow-hidden rounded-[18px] bg-[#1F3D35]" style={{ aspectRatio: '6/5' }}>
          {post.mediaUrl ? (
            <video
              src={post.mediaUrl}
              poster={post.thumbnailUrl ?? undefined}
              controls
              playsInline
              preload="none"
              className="absolute inset-0 w-full h-full object-cover"
            />
          ) : post.thumbnailUrl ? (
            <img src={post.thumbnailUrl} alt="video" loading="lazy" className="absolute inset-0 w-full h-full object-cover opacity-70" />
          ) : null}
          {!post.mediaUrl && (
            <motion.button whileTap={tap.button} className="absolute inset-0 flex items-center justify-center">
              <div className="w-14 h-14 rounded-full bg-[#2F5D50]/80 flex items-center justify-center">
                <Play className="w-6 h-6 text-white fill-white ml-1" />
              </div>
            </motion.button>
          )}
          {post.mediaDuration && (
            <span className="absolute bottom-3 right-3 bg-black/60 text-white text-[11px] font-semibold px-2 py-0.5 rounded-md">
              {post.mediaDuration}
            </span>
          )}
        </div>
      ) : post.mediaType === 'photo' ? (
        <div className="relative mx-3 overflow-hidden rounded-[18px] bg-[#EDE6DF]" style={{ aspectRatio: '6/5' }}>
          {photoUrls.length > 0 ? (
            <>
              <div
                ref={photoRailRef}
                onScroll={e => {
                  const el = e.currentTarget;
                  const next = Math.round(el.scrollLeft / Math.max(el.clientWidth, 1));
                  if (next !== photoIndex) setPhotoIndex(next);
                }}
                className="w-full h-full overflow-x-auto flex snap-x snap-mandatory scrollbar-hide"
              >
                {photoUrls.map((url, idx) => (
                  <motion.img
                    key={`${post._id}-${idx}`}
                    src={url}
                    alt={`${post.mealName ?? 'post'} ${idx + 1}`}
                    loading={idx === 0 ? 'eager' : 'lazy'}
                    onLoad={() => setLoadedPhotoIndexes(prev => ({ ...prev, [idx]: true }))}
                    initial={false}
                    animate={{ scale: loadedPhotoIndexes[idx] ? 1 : 1.08, opacity: loadedPhotoIndexes[idx] ? 1 : 0 }}
                    transition={{ duration: 0.45, ease: 'easeOut' }}
                    className="w-full h-full object-cover flex-shrink-0 snap-center"
                  />
                ))}
              </div>
              {photoUrls.length > 1 && (
                <>
                  <div className="absolute top-3 right-3 bg-black/60 text-white text-[11px] font-semibold px-2 py-0.5 rounded-full">
                    {photoIndex + 1}/{photoUrls.length}
                  </div>
                  <div className="absolute left-0 right-0 bottom-3 flex items-center justify-center gap-1.5 pointer-events-none">
                    {photoUrls.map((_, idx) => (
                      <span
                        key={`${post._id}-dot-${idx}`}
                        className={`w-1.5 h-1.5 rounded-full transition-colors ${idx === photoIndex ? 'bg-white' : 'bg-white/45'}`}
                      />
                    ))}
                  </div>
                  <button
                    onClick={() => scrollToPhoto(photoIndex - 1)}
                    disabled={photoIndex === 0}
                    className="absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/45 flex items-center justify-center text-white disabled:opacity-0 transition-opacity"
                    aria-label="Previous photo"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => scrollToPhoto(photoIndex + 1)}
                    disabled={photoIndex >= photoUrls.length - 1}
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/45 flex items-center justify-center text-white disabled:opacity-0 transition-opacity"
                    aria-label="Next photo"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </>
              )}
            </>
          ) : (
            <div className="flex flex-col items-center justify-center gap-2 h-full min-h-[200px]">
              <ImageIcon className="w-8 h-8 text-[#B06A4E]" strokeWidth={1.5} />
              {post.mealName && <p className="text-[13px] font-semibold text-[#6B4F3A]">{post.mealName}</p>}
            </div>
          )}
        </div>
      ) : null}

      {post.tab === 'Meals' ? (
        <div className="px-4 pt-3 pb-1">
          <div className="rounded-[18px] border border-[#EDE6DF] bg-white p-3.5">
            {post.mealName && (
              <div className="flex items-baseline justify-between gap-2 mb-2">
                <p className="text-[15px] font-black text-[#1A1A1A] leading-tight">{post.mealName}</p>
                {post.servings != null && post.servings > 0 && (
                  <span className="text-[11px] font-semibold text-[#6B7280] flex-shrink-0">
                    Serves {post.servings}
                  </span>
                )}
              </div>
            )}
            {mealCaption?.summary && (
              <p className="text-[14px] text-[#1A1A1A] leading-snug mb-2">
                <span className="font-semibold">{publicUsername(post.userUsername)} </span>
                {mealCaption.summary}
              </p>
            )}
            {(!post.mealItems?.length && mealCaption.ingredients.length > 0) && (
              <div className="mb-2 rounded-[10px] border border-[#EBEBEB] bg-white/75 px-3 py-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#8E8E8E] mb-1">Ingredients</p>
                <ul className="space-y-1">
                  {mealCaption.ingredients.map((ingredient, idx) => (
                    <li key={`${post._id}-caption-ingredient-${idx}`} className="text-[13px] text-[#1A1A1A] leading-snug">
                      • {ingredient}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {post.macros && (
              <div className="flex flex-wrap items-center gap-1.5">
                <MacroPill label="P" value={post.macros.protein} color="#2F5D50" bg="#EDF4F2" />
                <MacroPill label="C" value={post.macros.carbs}   color="#B06A4E" bg="#FDF1EC" />
                <MacroPill label="F" value={post.macros.fat}     color="#8A9A5B" bg="#EEF4E8" />
                <MacroPill label="Fi" value={post.macros.fiber ?? 0} color="#8A6B3F" bg="#F3EDE1" />
                <span className="text-[11px] font-bold text-[#6B7280] ml-0.5">{post.macros.calories} kcal</span>
              </div>
            )}
            {post.mealItems && post.mealItems.length > 0 && (
              <div className="mt-2.5 rounded-[12px] border border-[#EBEBEB] bg-white/70 px-3 py-2.5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#8E8E8E] mb-1.5">Logged items</p>
                <ul className="space-y-1">
                  {post.mealItems.map((mealItem, idx) => (
                    <li key={`${post._id}-meal-item-${idx}`} className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[13px] font-semibold text-[#1A1A1A] leading-snug break-words">
                          {mealItem.foodItem.name}
                        </p>
                        {mealItem.foodItem.brand && (
                          <p className="text-[11px] text-[#6B7280] leading-snug break-words">
                            {mealItem.foodItem.brand}
                          </p>
                        )}
                      </div>
                      <span className="text-[12px] text-[#8E8E8E] whitespace-nowrap mt-0.5">
                        {formatMealItemQuantity(mealItem.quantity, mealItem.foodItem.servingUnit)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Save as Recipe button — visible to all users on meal posts */}
            <motion.button
              whileTap={tap.button}
              onClick={() => onSaveAsRecipe(post)}
              className="mt-3 w-full flex items-center justify-center gap-2 h-11 rounded-full bg-[#2F5D50] text-white font-black text-[13px] shadow-[0_4px_12px_rgba(47,93,80,0.28)] active:opacity-90 transition-all"
            >
              <ChefHat className="w-4 h-4" strokeWidth={2} />
              Save as Recipe
            </motion.button>
          </div>
        </div>
      ) : (
        <>
          {/* Caption — below media (Instagram style) */}
          {post.caption && (
            <p className="px-4 pt-3 pb-1 text-[14px] text-[#1A1A1A] leading-snug">
              <span className="font-semibold">{publicUsername(post.userUsername)} </span>
              {post.caption}
            </p>
          )}

          {/* Macro pills */}
          {post.macros && (
            <div className="flex flex-wrap items-center gap-1.5 px-4 pt-2 pb-1">
              <MacroPill label="P" value={post.macros.protein} color="#2F5D50" bg="#EDF4F2" />
              <MacroPill label="C" value={post.macros.carbs}   color="#B06A4E" bg="#FDF1EC" />
              <MacroPill label="F" value={post.macros.fat}     color="#8A9A5B" bg="#EEF4E8" />
              <MacroPill label="Fi" value={post.macros.fiber ?? 0} color="#8A6B3F" bg="#F3EDE1" />
              <span className="text-[11px] font-bold text-[#6B7280] ml-0.5">{post.macros.calories} kcal</span>
            </div>
          )}
        </>
      )}

      {/* Engagement bar — Instagram layout: icons left, save far right */}
      <div className="flex items-center px-4 pt-2 pb-3 gap-1">
        {/* Left cluster: like + comment */}
        <div className="flex items-center gap-3 flex-1">
          <motion.button
            whileTap={tap.icon}
            onClick={() => onLike(post._id)}
            className="flex items-center gap-1 text-[#1A1A1A]"
          >
            <Heart className={`w-[22px] h-[22px] ${post.isLiked ? 'fill-[#E83939] text-[#E83939]' : 'text-[#1A1A1A]'}`} strokeWidth={1.75} />
            {post.likeCount > 0 && (
              <span className="text-[13px] font-semibold text-[#1A1A1A]">{post.likeCount.toLocaleString()}</span>
            )}
          </motion.button>

          <motion.button
            whileTap={tap.icon}
            onClick={() => onComment(post)}
            className="flex items-center gap-1 text-[#1A1A1A]"
          >
            <MessageCircle className="w-[22px] h-[22px]" strokeWidth={1.75} />
            {post.commentCount > 0 && (
              <span className="text-[13px] font-semibold text-[#1A1A1A]">{post.commentCount}</span>
            )}
          </motion.button>

        </div>
      </div>
    </CardRoot>
  );
}

// ─── Poll Card ────────────────────────────────────────────────────────────────

function PollCard({ poll, onVote }: {
  poll: Poll;
  onVote: (pollId: string, optionId: string) => void;
}) {
  const hasVoted = poll.votedOptionId !== null;
  const maxVotes = poll.options.length > 0 ? Math.max(...poll.options.map(o => o.voteCount)) : 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-white rounded-[24px] overflow-hidden border border-[#EDE6DF] shadow-[0_2px_10px_rgba(26,26,26,0.06)]"
    >
      {/* Header */}
      <div className="flex items-center gap-3 px-4 pt-4 pb-3">
        {poll.userUsername ? (
          <Link to={`/profile/${poll.userUsername}`} className="flex items-center gap-3 flex-1 min-w-0 active:opacity-70">
            <Avatar name={poll.userName} initials={poll.userInitials} photoUrl={poll.userPhotoUrl} size={40} />
            <div className="min-w-0">
              <p className="font-semibold text-[#1A1A1A] text-[15px] leading-tight">{poll.userName}</p>
              <p className="text-[11px] text-[#ADADAD]">{timeAgo(poll.createdAt)}</p>
            </div>
          </Link>
        ) : (
          <>
            <Avatar name={poll.userName} initials={poll.userInitials} photoUrl={poll.userPhotoUrl} size={40} />
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-[#1A1A1A] text-[15px] leading-tight">{poll.userName}</p>
              <p className="text-[11px] text-[#ADADAD]">{timeAgo(poll.createdAt)}</p>
            </div>
          </>
        )}
        <span className="flex items-center gap-1 bg-[#EBF2EF] text-[#2F5D50] text-[11px] font-semibold px-2.5 py-1 rounded-full flex-shrink-0">
          <BarChart2 className="w-3 h-3" />
          Poll
        </span>
      </div>

      {/* Question */}
      <p className="px-4 pb-4 text-[15px] font-semibold text-[#1A1A1A] leading-snug">{poll.question}</p>

      {/* Options */}
      <div className="px-4 pb-3 space-y-2.5">
        {poll.options.map(opt => {
          const pct       = poll.totalVotes > 0 ? Math.round((opt.voteCount / poll.totalVotes) * 100) : 0;
          const isChosen  = poll.votedOptionId === opt._id;
          const isWinning = hasVoted && opt.voteCount === maxVotes && maxVotes > 0;

          return (
            <motion.button
              key={opt._id}
              whileTap={!hasVoted ? tap.card : {}}
              onClick={() => !hasVoted && poll.isOpen && onVote(poll._id, opt._id)}
              disabled={hasVoted || !poll.isOpen}
              className="w-full text-left relative rounded-[14px] overflow-hidden"
            >
              {/* Bar fill */}
              {hasVoted && (
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${pct}%` }}
                  transition={{ duration: 0.6, ease: 'easeOut', delay: 0.1 }}
                  className="absolute inset-y-0 left-0 rounded-[14px]"
                  style={{ backgroundColor: isChosen ? '#2F5D50' : isWinning ? '#EDE6DF' : '#F5F5F5' }}
                />
              )}
              {/* Option content */}
              <div
                className={`relative flex items-center justify-between px-4 py-3 rounded-[14px] transition-colors ${
                  hasVoted ? '' : 'hover:bg-[#F0F7F4] border border-[#EDE6DF]'
                } ${!hasVoted ? 'bg-[#F5F5F5]' : ''}`}
              >
                <span className={`text-[14px] font-medium ${isChosen ? 'text-white' : 'text-[#1A1A1A]'}`}>
                  {opt.label}
                </span>
                <div className="flex items-center gap-2 flex-shrink-0">
                  {hasVoted && (
                    <span className={`text-[13px] font-semibold ${isChosen ? 'text-white' : 'text-[#7A8F6A]'}`}>
                      {pct}%
                    </span>
                  )}
                  {isChosen && (
                    <div className="w-5 h-5 rounded-full bg-white/30 flex items-center justify-center">
                      <Check className="w-3 h-3 text-white" strokeWidth={2.5} />
                    </div>
                  )}
                </div>
              </div>
            </motion.button>
          );
        })}
      </div>

      {/* Footer */}
      <div className="px-4 pb-4 flex items-center gap-2 text-[12px] text-[#8E8E8E]">
        <BarChart2 className="w-3.5 h-3.5" />
        <span>{poll.totalVotes} votes</span>
        <span className="mx-1">·</span>
        <span>{endsIn(poll.endsAt)}</span>
        {!hasVoted && poll.isOpen && <span className="ml-auto text-[#2F5D50] font-medium">Tap to vote</span>}
      </div>
    </motion.div>
  );
}

// ─── Create Poll Sheet ────────────────────────────────────────────────────────

function CreatePollSheet({ onClose, onPost }: {
  onClose: () => void;
  onPost: (poll: Poll) => void;
}) {
  const [question, setQuestion]   = useState('');
  const [options, setOptions]     = useState(['', '']);
  const [duration, setDuration]   = useState<'1d' | '3d' | '7d'>('1d');
  const [submitting, setSubmitting] = useState(false);

  function addOption() {
    if (options.length < 6) setOptions(prev => [...prev, '']);
  }

  function removeOption(i: number) {
    if (options.length <= 2) return;
    setOptions(prev => prev.filter((_, idx) => idx !== i));
  }

  function updateOption(i: number, val: string) {
    setOptions(prev => prev.map((o, idx) => idx === i ? val : o));
  }

  const validOptions = options.filter(o => o.trim().length > 0);
  const canPost = question.trim().length > 0 && validOptions.length >= 2;

  const durations: { label: string; value: '1d' | '3d' | '7d' }[] = [
    { label: '1 day',  value: '1d' },
    { label: '3 days', value: '3d' },
    { label: '1 week', value: '7d' },
  ];

  async function handlePost() {
    if (!canPost || submitting) return;
    setSubmitting(true);
    try {
      const created = await communityService.createPoll({
        question: question.trim(),
        options: validOptions,
        duration,
      });
      onPost(created);
      onClose();
    } catch (err) {
      console.error('Failed to create poll:', err);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Sheet onClose={onClose} maxH="92vh">
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-3 border-b border-[#EDE6DF] flex-shrink-0">
        <button onClick={onClose} className="text-[#7A8F6A] text-[15px] font-medium">Cancel</button>
        <h3 className="text-[16px] font-bold text-[#1A1A1A]">Create Poll</h3>
        <motion.button
          whileTap={tap.icon}
          onClick={handlePost}
          disabled={!canPost || submitting}
          className="text-[15px] font-semibold px-4 py-1.5 rounded-full transition-colors flex items-center gap-1.5"
          style={{ backgroundColor: canPost ? '#2F5D50' : '#EDE6DF', color: canPost ? 'white' : '#B0A89E' }}
        >
          {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          Post
        </motion.button>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5 pb-8">
        {/* Question */}
        <div>
          <p className="text-[11px] font-semibold text-[#7A8F6A] uppercase tracking-wide mb-2">Your question</p>
          <textarea
            autoFocus
            value={question}
            onChange={e => setQuestion(e.target.value)}
            placeholder="Ask the community something..."
            rows={2}
            className="w-full bg-[#F5F5F5] rounded-[16px] px-4 py-3 text-[15px] text-[#1A1A1A] placeholder-[#ADADAD] outline-none resize-none leading-relaxed"
          />
        </div>

        {/* Options */}
        <div>
          <p className="text-[11px] font-semibold text-[#7A8F6A] uppercase tracking-wide mb-2">
            Answer options <span className="normal-case font-normal">(min 2, max 6)</span>
          </p>
          <div className="space-y-2">
            {options.map((opt, i) => (
              <div key={i} className="flex items-center gap-2">
                <input
                  value={opt}
                  onChange={e => updateOption(i, e.target.value)}
                  placeholder={`Option ${i + 1}`}
                  className="flex-1 bg-[#F5F5F5] rounded-[14px] px-4 h-[46px] text-[14px] text-[#1A1A1A] placeholder-[#ADADAD] outline-none"
                />
                {options.length > 2 && (
                  <motion.button
                    whileTap={tap.icon}
                    onClick={() => removeOption(i)}
                    className="w-9 h-9 rounded-full bg-[#FFF0F0] flex items-center justify-center flex-shrink-0"
                  >
                    <Minus className="w-4 h-4 text-[#E83939]" strokeWidth={2.5} />
                  </motion.button>
                )}
              </div>
            ))}
            {options.length < 6 && (
              <motion.button
                whileTap={tap.button}
                onClick={addOption}
                className="w-full h-[46px] rounded-[14px] border-2 border-dashed border-[#E5E5E5] flex items-center justify-center gap-2 text-[13px] text-[#8E8E8E] font-medium"
              >
                <Plus className="w-4 h-4" strokeWidth={2} />
                Add option
              </motion.button>
            )}
          </div>
        </div>

        {/* Duration */}
        <div>
          <p className="text-[11px] font-semibold text-[#7A8F6A] uppercase tracking-wide mb-2">Poll length</p>
          <div className="flex gap-2">
            {durations.map(d => (
              <motion.button
                key={d.value}
                whileTap={tap.icon}
                onClick={() => setDuration(d.value)}
                className={`flex-1 py-2.5 rounded-[12px] text-[13px] font-semibold border transition-colors ${
                  duration === d.value
                    ? 'bg-[#2F5D50] text-white border-[#2F5D50]'
                    : 'bg-transparent text-[#7A8F6A] border-[#EDE6DF]'
                }`}
              >
                {d.label}
              </motion.button>
            ))}
          </div>
        </div>
      </div>
    </Sheet>
  );
}

// ─── Create Bar ───────────────────────────────────────────────────────────────

function CreateBar({ userInitials, userPhotoUrl, onOpen }: {
  userInitials: string;
  userPhotoUrl?: string | null;
  onOpen: (type?: 'photo') => void;
}) {
  return (
    <div
      className="bg-white rounded-[20px] overflow-hidden"
      style={{ border: '1px solid #EDE6DF' }}
    >
      {/* Tap-to-compose row */}
      <motion.button
        whileTap={tap.card}
        onClick={() => onOpen()}
        className="w-full flex items-center gap-3 px-4 pt-4 pb-3"
      >
        <Avatar name="You" initials={userInitials} photoUrl={userPhotoUrl} size={42} />
        <div className="flex-1 bg-[#F5F5F5] rounded-full px-4 h-[42px] flex items-center text-left">
          <p className="text-[14px] text-[#ADADAD]">Share a meal or moment…</p>
        </div>
      </motion.button>

      {/* Photo quick-launch row */}
      <div className="flex border-t border-[#F0EDE9]">
        <motion.button
          whileTap={tap.button}
          onClick={() => onOpen('photo')}
          className="flex-1 flex items-center justify-center gap-2 py-3 text-[#2F5D50] active:bg-[#EBF2EF] transition-colors"
        >
          <ImageIcon className="w-4 h-4" />
          <span className="text-[13px] font-semibold">Photo</span>
        </motion.button>
      </div>
    </div>
  );
}

const FEED_CARD_GAP_PX = 16;
const FEED_ESTIMATED_CARD_HEIGHT_PX = 640;
const FEED_OVERSCAN_PX = 900;
const ANIMATED_CARD_LIMIT = 8;

type VirtualFeedItem = {
  index: number;
  top: number;
};

function VirtualizedFeed({
  posts,
  renderItem,
  onEndReached,
}: {
  posts: Post[];
  renderItem: (post: Post, index: number) => React.ReactNode;
  onEndReached: () => void;
}) {
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(0);
  const [measuredHeights, setMeasuredHeights] = useState<Record<string, number>>({});

  const measurements = useMemo(() => {
    let runningTop = 0;
    const items: VirtualFeedItem[] = [];
    const bottoms: number[] = [];

    posts.forEach((post, index) => {
      items.push({ index, top: runningTop });
      const itemHeight = measuredHeights[post._id] ?? FEED_ESTIMATED_CARD_HEIGHT_PX;
      runningTop += itemHeight + (index === posts.length - 1 ? 0 : FEED_CARD_GAP_PX);
      bottoms.push(runningTop);
    });

    return {
      items,
      bottoms,
      totalHeight: Math.max(0, runningTop),
    };
  }, [measuredHeights, posts]);

  useEffect(() => {
    const updateScrollMetrics = () => {
      setScrollTop(window.scrollY || window.pageYOffset || 0);
      setViewportHeight(window.innerHeight || 0);
    };

    updateScrollMetrics();
    window.addEventListener('scroll', updateScrollMetrics, { passive: true });
    window.addEventListener('resize', updateScrollMetrics);
    return () => {
      window.removeEventListener('scroll', updateScrollMetrics);
      window.removeEventListener('resize', updateScrollMetrics);
    };
  }, []);

  const viewportTop = Math.max(0, scrollTop - FEED_OVERSCAN_PX);
  const viewportBottom = scrollTop + viewportHeight + FEED_OVERSCAN_PX;

  const startIndex = useMemo(() => {
    const idx = measurements.bottoms.findIndex((bottom) => bottom >= viewportTop);
    return idx === -1 ? 0 : idx;
  }, [measurements.bottoms, viewportTop]);

  const endIndex = useMemo(() => {
    const idx = measurements.items.findIndex((item, itemIndex) => {
      const bottom = measurements.bottoms[itemIndex] ?? 0;
      return item.top <= viewportBottom && bottom >= viewportBottom;
    });
    if (idx === -1) {
      return Math.min(posts.length - 1, startIndex + 8);
    }
    return Math.min(posts.length - 1, idx + 2);
  }, [measurements.bottoms, measurements.items, posts.length, startIndex, viewportBottom]);

  useEffect(() => {
    if (posts.length === 0) return;
    if (endIndex >= posts.length - 2) onEndReached();
  }, [endIndex, onEndReached, posts.length]);

  const visibleItems = useMemo(() => {
    if (posts.length === 0) return [];
    return measurements.items.slice(startIndex, endIndex + 1);
  }, [endIndex, measurements.items, posts.length, startIndex]);

  return (
    <div className="px-4 pt-4 max-w-sm md:max-w-[640px] mx-auto">
      <div style={{ height: measurements.totalHeight, position: 'relative' }}>
        {visibleItems.map(({ index, top }) => {
          const post = posts[index];
          return (
            <div
              key={post._id}
              style={{
                position: 'absolute',
                top,
                left: 0,
                right: 0,
                paddingBottom: index === posts.length - 1 ? 0 : FEED_CARD_GAP_PX,
              }}
              ref={(node) => {
                if (!node) return;
                const height = Math.ceil(node.getBoundingClientRect().height);
                setMeasuredHeights((prev) => {
                  if (prev[post._id] === height) return prev;
                  return { ...prev, [post._id]: height };
                });
              }}
            >
              {renderItem(post, index)}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── Main Screen ──────────────────────────────────────────────────────────────

export function Community() {
  const { user } = useAuth();
  const { refreshRecipes } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();

  const [posts, setPosts]               = useState<Post[]>([]);
  const [loadingPosts, setLoadingPosts] = useState(true);
  const [loadingMorePosts, setLoadingMorePosts] = useState(false);
  const [hasMorePosts, setHasMorePosts] = useState(true);
  const [postsPage, setPostsPage] = useState(1);
  const [mealsPage, setMealsPage] = useState(1);
  const [hasMorePostsTab, setHasMorePostsTab] = useState(true);
  const [hasMoreMealsTab, setHasMoreMealsTab] = useState(true);
  const [composeOpen, setComposeOpen]         = useState(false);
  const [composePickType, setComposePickType] = useState<'photo' | undefined>();
  const [commentPost, setCommentPost]   = useState<Post | null>(null);
  const [optionsPost, setOptionsPost]   = useState<Post | null>(null);
  const [confirmDeletePostId, setConfirmDeletePostId] = useState<string | null>(null);
  const [editingPost, setEditingPost]   = useState<Post | null>(null);
  const [mediaUploading, setMediaUploading]   = useState(false);
  const [uploadError, setUploadError] = useState(false);
  const PAGE_SIZE = 8;

  const mergeFeed = useCallback((existing: Post[], next: Post[]) => {
    if (next.length === 0) return existing;

    const existingIds = new Set(existing.map((post) => post._id));
    const filteredNext = next.filter((post) => !existingIds.has(post._id));
    if (filteredNext.length === 0) return existing;

    const nextSorted = [...filteredNext].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

    const merged: Post[] = [];
    let i = 0;
    let j = 0;
    while (i < existing.length && j < nextSorted.length) {
      const existingTime = new Date(existing[i].createdAt).getTime();
      const nextTime = new Date(nextSorted[j].createdAt).getTime();
      if (existingTime >= nextTime) {
        merged.push(existing[i]);
        i++;
      } else {
        merged.push(nextSorted[j]);
        j++;
      }
    }
    if (i < existing.length) merged.push(...existing.slice(i));
    if (j < nextSorted.length) merged.push(...nextSorted.slice(j));
    return merged;
  }, []);

  useEffect(() => {
    const shouldOpenCompose = searchParams.get('compose') === '1';
    if (!shouldOpenCompose) return;

    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('compose');
    setSearchParams(nextParams, { replace: true });
    setComposeOpen(true);
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    const focusPostId = searchParams.get('focusPost');
    if (!focusPostId || loadingPosts || posts.length === 0) return;

    const target = document.getElementById(`community-post-${focusPostId}`);
    if (!target) {
      const postIndex = posts.findIndex((post) => post._id === focusPostId);
      if (postIndex >= 0) {
        const estimatedTop = Math.max(0, postIndex * (FEED_ESTIMATED_CARD_HEIGHT_PX + FEED_CARD_GAP_PX));
        window.scrollTo({ top: estimatedTop, behavior: 'auto' });
      }
      return;
    }

    target.scrollIntoView({ behavior: 'auto', block: 'start' });

    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('focusPost');
    setSearchParams(nextParams, { replace: true });
  }, [loadingPosts, posts, searchParams, setSearchParams]);

  // Derive user display info
  const userInitials = usernameInitials(user?.username);
  const userPhotoUrl = user?.profilePhotoUrl ?? null;

  // ── Load both Posts + Meals tabs and merge into one feed ─────────────────
  useEffect(() => {
    setLoadingPosts(true);
    Promise.all([
      communityService.getPosts('Posts', 1, PAGE_SIZE),
      communityService.getPosts('Meals', 1, PAGE_SIZE),
    ]).then(([postsRes, mealsRes]) => {
      const combined = mergeFeed(postsRes.posts, mealsRes.posts);
      setPosts(combined);
      setPostsPage(1);
      setMealsPage(1);
      const postsHasMore = postsRes.pagination.page < postsRes.pagination.pages;
      const mealsHasMore = mealsRes.pagination.page < mealsRes.pagination.pages;
      setHasMorePostsTab(postsHasMore);
      setHasMoreMealsTab(mealsHasMore);
      setHasMorePosts(postsHasMore || mealsHasMore);
    }).catch(() => {}).finally(() => setLoadingPosts(false));
  }, [PAGE_SIZE, mergeFeed]);

  const loadMorePosts = useCallback(async () => {
    if (loadingPosts || loadingMorePosts || !hasMorePosts) return;
    setLoadingMorePosts(true);
    try {
      const requests: Promise<{ tab: FeedTab; res: { posts: Post[]; pagination: { page: number; pages: number } } }>[] = [];
      if (hasMorePostsTab) {
        requests.push(
          communityService.getPosts('Posts', postsPage + 1, PAGE_SIZE).then((res) => ({ tab: 'Posts' as const, res }))
        );
      }
      if (hasMoreMealsTab) {
        requests.push(
          communityService.getPosts('Meals', mealsPage + 1, PAGE_SIZE).then((res) => ({ tab: 'Meals' as const, res }))
        );
      }
      if (requests.length === 0) return;

      const results = await Promise.all(requests);
      let mergedBatch: Post[] = [];
      let nextPostsHasMore = hasMorePostsTab;
      let nextMealsHasMore = hasMoreMealsTab;
      let updatedPostsPage = postsPage;
      let updatedMealsPage = mealsPage;

      results.forEach(({ tab, res }) => {
        mergedBatch = mergedBatch.concat(res.posts);
        const tabHasMore = res.pagination.page < res.pagination.pages;
        if (tab === 'Posts') {
          updatedPostsPage = res.pagination.page;
          nextPostsHasMore = tabHasMore;
        } else if (tab === 'Meals') {
          updatedMealsPage = res.pagination.page;
          nextMealsHasMore = tabHasMore;
        }
      });

      setPosts((prev) => mergeFeed(prev, mergedBatch));
      setPostsPage(updatedPostsPage);
      setMealsPage(updatedMealsPage);
      setHasMorePostsTab(nextPostsHasMore);
      setHasMoreMealsTab(nextMealsHasMore);
      setHasMorePosts(nextPostsHasMore || nextMealsHasMore);
    } finally {
      setLoadingMorePosts(false);
    }
  }, [hasMoreMealsTab, hasMorePosts, hasMorePostsTab, loadingMorePosts, loadingPosts, mealsPage, mergeFeed, postsPage, PAGE_SIZE]);

  // ── Background upload handler ─────────────────────────────────────────────
  function handleBeginUpload(uploadPromise: Promise<Post>, hasMedia: boolean) {
    if (hasMedia) setMediaUploading(true);
    setUploadError(false);
    uploadPromise
      .then(post => {
        setPosts(prev => [post, ...prev]);
        setMediaUploading(false);
      })
      .catch(() => {
        setMediaUploading(false);
        setUploadError(true);
        setTimeout(() => setUploadError(false), 5000);
      });
  }

  // ── Like ─────────────────────────────────────────────────────────────────
  async function handleLike(id: string) {
    setPosts(prev => prev.map(p =>
      p._id === id
        ? { ...p, isLiked: !p.isLiked, likeCount: p.isLiked ? p.likeCount - 1 : p.likeCount + 1 }
        : p
    ));
    try {
      const result = await communityService.toggleLike(id);
      setPosts(prev => prev.map(p => p._id === id ? { ...p, isLiked: result.liked, likeCount: result.likeCount } : p));
    } catch {
      setPosts(prev => prev.map(p =>
        p._id === id
          ? { ...p, isLiked: !p.isLiked, likeCount: p.isLiked ? p.likeCount - 1 : p.likeCount + 1 }
          : p
      ));
    }
  }

  // ── Save ─────────────────────────────────────────────────────────────────
  async function handleSave(id: string) {
    setPosts(prev => prev.map(p => p._id === id ? { ...p, isSaved: !p.isSaved } : p));
    try {
      const result = await communityService.toggleSave(id);
      setPosts(prev => prev.map(p => p._id === id ? { ...p, isSaved: result.saved } : p));
      if (result.saved && result.recipeId) {
        await refreshRecipes();
      }
    } catch {
      setPosts(prev => prev.map(p => p._id === id ? { ...p, isSaved: !p.isSaved } : p));
    }
  }

  // ── Delete ───────────────────────────────────────────────────────────────
  async function handleDelete(id: string) {
    setPosts(prev => prev.filter(p => p._id !== id));
    try { await communityService.deletePost(id); } catch { /* silent */ }
  }

  function confirmDeletePost() {
    if (confirmDeletePostId) {
      handleDelete(confirmDeletePostId);
      setConfirmDeletePostId(null);
    }
  }

  // ── Save as Recipe ───────────────────────────────────────────────────────
  async function handleSaveAsRecipe(post: Post) {
    try {
      await communityService.savePostAsRecipe(post._id, post.mealName ?? undefined);
      await refreshRecipes();
      toast.success(`"${post.mealName ?? 'Meal'}" saved to your recipes!`);
    } catch {
      toast.error('Failed to save recipe. Try again.');
    }
  }

  async function handleShare(post: Post) {
    const postUrl = `${window.location.origin}/community?focusPost=${post._id}`;
    const shareTitle = post.tab === 'Meals'
      ? (post.mealName ? `Recipe: ${post.mealName}` : 'Shared recipe')
      : 'Community post';
    const shareText = post.tab === 'Meals'
      ? `Check out this recipe on Nutra Vida: ${post.mealName ?? 'Community recipe'}`
      : `Check out this post from ${publicUsername(post.userUsername)} on Nutra Vida`;

    if (navigator.share) {
      try {
        await navigator.share({
          title: shareTitle,
          text: shareText,
          url: postUrl,
        });
        return;
      } catch {
        // If native share is dismissed or fails, continue to clipboard fallback.
      }
    }

    try {
      await navigator.clipboard.writeText(postUrl);
      toast.success('Link copied. Share it anywhere.');
    } catch {
      toast.error('Could not share post link. Please try again.');
    }
  }

  return (
    <div className="min-h-screen bg-[#F5F5F5] pb-32">

      {/* ── Upload status banner ── */}
      <AnimatePresence>
        {(mediaUploading || uploadError) && (
          <motion.div
            initial={{ y: -56 }}
            animate={{ y: 0 }}
            exit={{ y: -56 }}
            transition={spring.smooth}
            className={`fixed top-0 left-0 right-0 z-[60] flex items-center gap-3 px-5 py-3 ${uploadError ? 'bg-[#B06A4E]' : 'bg-[#2F5D50]'}`}
          >
            {mediaUploading
              ? <Loader2 className="w-4 h-4 text-white animate-spin flex-shrink-0" />
              : <X className="w-4 h-4 text-white flex-shrink-0" />
            }
            <p className="text-white text-[13px] font-semibold">
              {mediaUploading ? "Posting… don't close the app" : 'Post failed — please try again'}
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Header ── */}
      <div className="bg-white border-b border-[#EDE6DF] px-5 pt-14 pb-4">
        <div className="max-w-sm md:max-w-[640px] mx-auto flex items-center justify-between mb-4">
          <h1 className="text-[26px] font-black text-[#1A1A1A] tracking-tight">Community</h1>
          <Link
            to="/settings"
            className="flex-shrink-0 w-10 h-10 rounded-full flex items-center justify-center bg-[#2F5D50] active:scale-95 transition-transform"
            aria-label="Profile"
          >
            <span className="text-white font-bold text-[13px]">
              {userInitials.slice(0, 2)}
            </span>
          </Link>
        </div>

        {/* Create bar */}
        <div className="max-w-sm md:max-w-[640px] mx-auto">
          <CreateBar
            userInitials={userInitials}
            userPhotoUrl={userPhotoUrl}
            onOpen={(type) => { setComposePickType(type); setComposeOpen(true); }}
          />
        </div>
      </div>

      {/* ── Feed ── */}
      <div>
        {loadingPosts && (
          <div className="px-4 pt-4 space-y-4 max-w-sm md:max-w-[640px] mx-auto">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div key={idx} className="rounded-[24px] bg-white border border-[#EDE6DF] shadow-[0_2px_12px_rgba(0,0,0,0.05)] overflow-hidden">
                <div className="px-4 pt-4 pb-3 flex items-center gap-3">
                  <div className="w-11 h-11 rounded-full bg-[#F2EFEC] animate-pulse" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3.5 w-24 rounded-full bg-[#F2EFEC] animate-pulse" />
                    <div className="h-3 w-16 rounded-full bg-[#F2EFEC] animate-pulse" />
                  </div>
                </div>
                <div className="h-72 bg-[#F2EFEC] animate-pulse" />
              </div>
            ))}
          </div>
        )}
        {!loadingPosts && (
          <VirtualizedFeed
            posts={posts}
            onEndReached={loadMorePosts}
            renderItem={(post, idx) => (
              <PostCard
                key={post._id}
                id={`community-post-${post._id}`}
                post={post}
                motionIndex={idx}
                animateEntry={idx < ANIMATED_CARD_LIMIT}
                onLike={handleLike}
                onSave={handleSave}
                onComment={setCommentPost}
                onOptions={setOptionsPost}
                onSaveAsRecipe={handleSaveAsRecipe}
                onShare={handleShare}
              />
            )}
          />
        )}
        {!loadingPosts && posts.length === 0 && (
          <div className="text-center py-20 text-[#8E8E8E]">
            <UtensilsCrossed className="w-12 h-12 mx-auto mb-4 opacity-30" />
            <p className="text-[16px] font-semibold">No posts yet</p>
            <p className="text-[13px] mt-1 text-[#ADADAD]">Be the first to share something!</p>
          </div>
        )}
        {!loadingPosts && posts.length > 0 && (
          <div className="px-3 py-4">
            {loadingMorePosts && (
              <div className="flex justify-center py-3">
                <Loader2 className="w-5 h-5 animate-spin text-[#7A8F6A]" />
              </div>
            )}
            {!hasMorePosts && (
              <p className="text-center text-[12px] text-[#A8A29E] py-2">You&apos;re all caught up.</p>
            )}
          </div>
        )}
      </div>

      {/* ── Sheets ── */}
      <AnimatePresence>
        {composeOpen && (
          <ComposeSheet
            key="compose"
            onClose={() => { setComposeOpen(false); setComposePickType(undefined); }}
            onBeginUpload={handleBeginUpload}
            autoPickType={composePickType}
          />
        )}
        {commentPost && (
          <CommentsSheet
            key="comments"
            post={commentPost}
            userInitials={userInitials}
            userPhotoUrl={userPhotoUrl}
            onClose={() => setCommentPost(null)}
          />
        )}
        {optionsPost && (
          <PostOptionsSheet
            key="options"
            post={optionsPost}
            onClose={() => setOptionsPost(null)}
            onEdit={(post) => setEditingPost(post)}
            onDelete={(id) => setConfirmDeletePostId(id)}
          />
        )}
        {editingPost && (
          <EditPostSheet
            key="edit"
            post={editingPost}
            onClose={() => setEditingPost(null)}
            onSaved={(updated) => {
              setPosts(prev => prev.map(p => p._id === updated._id ? updated : p));
              setEditingPost(null);
            }}
          />
        )}
      </AnimatePresence>

      <ConfirmDialog
        open={!!confirmDeletePostId}
        onConfirm={confirmDeletePost}
        onCancel={() => setConfirmDeletePostId(null)}
        title="Delete this post?"
        description="This can't be undone."
        confirmLabel="Delete"
        variant="danger"
      />
    </div>
  );
}
