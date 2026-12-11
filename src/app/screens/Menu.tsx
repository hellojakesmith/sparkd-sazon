import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Clock, Info, PenLine } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '../components/ui/button';
import {
  BestFitBadge, BrandMark, CARD, CoachAvatar, EmptyCard, ErrorState, GUIDANCE_TONE, LoadingState, MENU_TABS, MacroLine, MacroNumbers, MacroTiles, rememberDayBefore,
  RecipePhoto, SLOT_LABELS, fitLabel, fmtAmount, r0, slotTypesForCategory, tabForSlotType,
} from '../components/sazon';
import {
  localDateString, sazonService,
  type DaySlot, type MenuTab, type ScaledRecipe, type SazonGuidance, type SazonMenu, type SazonToday,
} from '../services/sazonService';

function timeLabel(r: ScaledRecipe): string | null {
  const total = (r.prepTimeMinutes || 0) + (r.cookTimeMinutes || 0);
  if (!total) return null;
  return r.cookTimeMinutes
    ? `${r.prepTimeMinutes} min prep · ${r.cookTimeMinutes} min cook`
    : `${total} min`;
}

/** Fit, stated honestly and kindly: the server's label, no colour-coding of "bad" food. */
function FitNote({ recipe }: { recipe: ScaledRecipe }) {
  if (!recipe.fit) return null;
  return <span className="text-xs font-semibold text-[var(--sazon-faint)]">{fitLabel(recipe.fit.label)}</span>;
}

/** A gentle heads-up before adding, in warm gold — never a block, never red. */
function CautionNote({ text }: { text: string }) {
  return (
    <p className="flex items-start gap-2 rounded-[14px] bg-[#FAF3E3] px-3 py-2 text-[12.5px] text-[#6A5643] leading-snug">
      <Info className="w-3.5 h-3.5 mt-[1px] text-[var(--sazon-gold-deep)] flex-shrink-0" />
      <span>{text}</span>
    </p>
  );
}

export function Menu() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const date = params.get('date') || localDateString();
  const slotId = params.get('slotId');
  const tab = (MENU_TABS.some((t) => t.key === params.get('tab')) ? params.get('tab') : 'breakfasts') as MenuTab;

  const [menu, setMenu] = useState<SazonMenu | null>(null);
  const [slot, setSlot] = useState<DaySlot | null>(null);
  const [allSlots, setAllSlots] = useState<DaySlot[]>([]);
  const [guidance, setGuidance] = useState<SazonGuidance | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const [m, today] = await Promise.all([
        sazonService.getMenu(tab, date, slotId),
        // Names the slot we're choosing for and carries any at-risk guidance;
        // budgets themselves come from the menu.
        sazonService.getToday(date).catch(() => null),
      ]);
      setMenu(m);
      const effective = slotId || m.slotId;
      setSlot(today?.slots.find((s) => s.id === effective) ?? null);
      setAllSlots(today?.slots ?? []);
      setGuidance(today?.guidance ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load the menu');
    } finally {
      setLoading(false);
    }
  }, [tab, date, slotId]);

  useEffect(() => { void load(); }, [load]);

  const setTab = (next: MenuTab) => {
    const p = new URLSearchParams(params);
    p.set('tab', next);
    // A slot from another tab must not keep reserving its budget here
    // (breakfast's budget on the lunch menu, lunch added to breakfast):
    // drop it and let the server resolve this tab's first open meal.
    if (slot && tabForSlotType(slot.type) !== next) p.delete('slotId');
    setParams(p);
  };

  const effectiveSlotId = slotId || menu?.slotId || null;
  const budget = menu?.budget ?? slot?.budget ?? null;

  return (
    <div className="min-h-screen bg-[var(--sazon-cream)] px-5 pt-10 pb-32">
      <div className="max-w-sm md:max-w-[640px] mx-auto space-y-5">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate(`/today?date=${date}`)} aria-label="Back to today"
            className="w-10 h-10 rounded-full bg-white border border-[var(--sazon-border)] flex items-center justify-center flex-shrink-0">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <p className="text-[11px] font-black uppercase tracking-widest text-[var(--sazon-muted)] flex items-center gap-2"><BrandMark className="h-6 w-auto" /> Diana's menu</p>
            <h1 className="sazon-display text-[30px] text-[var(--sazon-espresso)] leading-tight">
              {slot ? `Choosing for ${slot.label}` : 'Menu'}
            </h1>
          </div>
        </div>

        {budget && (
          <div className="rounded-[24px] bg-[var(--sazon-taupe-soft)] border border-[var(--sazon-border)] p-5">
            <p className="text-[11px] font-black uppercase tracking-widest text-[var(--sazon-burgundy)] mb-2">
              {slot ? `Reserved for ${slot.label.toLowerCase()}` : 'Reserved for this meal'}
            </p>
            <MacroNumbers macros={budget} />
            <p className="text-xs text-[var(--sazon-muted)] mt-2">
              Pick what sounds good. We'll take care of the portions.
            </p>
          </div>
        )}

        {/* At risk only: guidance is null on a blank or on-track day, and a
            complete day has nothing left to steer here. */}
        {guidance && guidance.state !== 'complete' && (
          <div className={`flex items-start gap-3 rounded-[20px] border border-[var(--sazon-border)] px-4 py-3.5 ${GUIDANCE_TONE[guidance.tone] ?? GUIDANCE_TONE.calm}`}>
            <CoachAvatar className="w-9 h-9 text-[16px]" />
            <div className="min-w-0">
              <p className="text-[15px] font-extrabold leading-snug text-[var(--sazon-espresso)]">{guidance.headline}</p>
              {guidance.detail && (
                <p className="text-[13px] text-[var(--sazon-muted)] leading-snug mt-0.5">{guidance.detail}</p>
              )}
            </div>
          </div>
        )}

        <div className="grid grid-cols-3 gap-1.5 bg-white border border-[var(--sazon-border)] rounded-[22px] p-1.5" role="tablist">
          {MENU_TABS.map(({ key, label }) => (
            <button
              key={key} role="tab" aria-selected={tab === key}
              onClick={() => setTab(key)}
              className={`h-12 rounded-[18px] text-[12px] font-black px-1 whitespace-nowrap transition-colors ${
                tab === key ? 'sazon-leopard-cta' : 'text-[var(--sazon-muted)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {allSlots.filter((s) => tabForSlotType(s.type) === tab).length > 1 && (
          <div className="flex flex-wrap gap-2" aria-label="Choosing for">
            {allSlots.filter((s) => tabForSlotType(s.type) === tab).map((s) => (
              <button key={s.id} onClick={() => { const p = new URLSearchParams(params); p.set('slotId', s.id); setParams(p); }}
                className={`rounded-full px-3.5 py-2 text-[13px] font-extrabold border ${effectiveSlotId === s.id ? 'bg-[var(--sazon-espresso)] text-white border-[var(--sazon-espresso)]' : 'bg-white text-[var(--sazon-muted)] border-[var(--sazon-border)]'}`}>
                {s.label}{s.status !== 'empty' ? ' · filled' : ''}
              </button>
            ))}
          </div>
        )}
        {!slot && !loading && <p className="text-sm text-[var(--sazon-muted)] px-1">Browsing Diana's menu — pick a meal on your day to see your exact portion.</p>}

        {/* Off menu from here too: same slot, same date, back to this menu after. */}
        <button
          onClick={() => navigate(slot
            ? `/log?slotId=${encodeURIComponent(slot.id)}&date=${date}&mealType=${slot.type}&label=${encodeURIComponent(slot.label)}&from=menu`
            : `/log?date=${date}&from=menu`)}
          className="flex w-full items-center gap-2.5 rounded-[20px] border border-[var(--sazon-border-soft)] bg-[#F5F4F1] px-4 py-3.5 text-left text-sm text-[var(--sazon-muted)]">
          <PenLine className="w-4 h-4 text-[var(--sazon-burgundy)] flex-shrink-0" />
          <span>Eating something else?{' '}
            <span className="font-extrabold text-[var(--sazon-espresso)]">
              Log it{slot ? ` for ${slot.label.toLowerCase()}` : ''} — the rest of your day adjusts.
            </span>
          </span>
        </button>

        {loading ? (
          <LoadingState label="Portioning the menu for you…" />
        ) : error ? (
          <ErrorState message={error} onRetry={() => void load()} />
        ) : !menu || menu.recipes.length === 0 ? (
          <EmptyCard
            title="Nothing here just yet"
            body="Diana hasn't added recipes to this part of the menu. You can log something else from your day, and the rest will still adjust."
          />
        ) : (
          <div className="space-y-4 md:grid md:grid-cols-2 md:gap-4 md:space-y-0">
            {menu.recipes.map((recipe) => (
              <Link
                key={recipe.id}
                to={`/menu/${encodeURIComponent(recipe.id)}?date=${date}${effectiveSlotId ? `&slotId=${encodeURIComponent(effectiveSlotId)}` : ''}`}
                className={`${CARD} block overflow-hidden active:scale-[0.99] transition-transform`}
              >
                <div className="relative">
                  <RecipePhoto photoUrl={recipe.photoUrl} name={recipe.name} className="h-40 w-full" />
                  {recipe.isBestFit && <span className="absolute top-3 left-3"><BestFitBadge /></span>}
                  {recipe.alcohol && <span className="absolute top-3 right-3 rounded-full bg-[var(--sazon-espresso)] text-white text-[10px] font-black uppercase tracking-widest px-2.5 py-1">Alcohol</span>}
                </div>
                <div className="p-5 space-y-2.5">
                  <h2 className="sazon-display text-[21px] text-[var(--sazon-espresso)] leading-tight">{recipe.name}</h2>
                  {recipe.description && (
                    <p className="text-sm text-[var(--sazon-muted)] leading-relaxed line-clamp-2">{recipe.description}</p>
                  )}
                  <p className="text-[11px] font-black uppercase tracking-widest text-[var(--sazon-faint)]">Your portion</p>
                  <MacroNumbers macros={recipe.macros} size="sm" />
                  {recipe.caution && <CautionNote text={recipe.caution} />}
                  <div className="flex items-center gap-3 pt-1">
                    {timeLabel(recipe) && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--sazon-faint)]">
                        <Clock className="w-3.5 h-3.5" /> {timeLabel(recipe)}
                      </span>
                    )}
                    <FitNote recipe={recipe} />
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function RecipeDetail() {
  const { recipeId = '' } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const date = params.get('date') || localDateString();
  const slotId = params.get('slotId');

  const [recipe, setRecipe] = useState<ScaledRecipe | null>(null);
  const [slot, setSlot] = useState<DaySlot | null>(null);
  const [noSlot, setNoSlot] = useState(false);
  const [dayBefore, setDayBefore] = useState<SazonToday | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const [r, today] = await Promise.all([
        sazonService.getRecipe(recipeId, date, slotId),
        sazonService.getToday(date).catch(() => null),
      ]);
      if (!slotId && today) {
        // Opened without a slot: take the first empty one this recipe can fill,
        // then reload so the portion is scaled for that actual meal.
        const match = today.slots.find(
          (s) => s.status === 'empty' && slotTypesForCategory(r.category).includes(s.type),
        );
        if (match) {
          const p = new URLSearchParams(params);
          p.set('slotId', match.id);
          setParams(p, { replace: true });
          return;
        }
        setNoSlot(true);
      }
      setRecipe(r);
      setDayBefore(today);
      setSlot(today?.slots.find((s) => s.id === slotId) ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load that recipe');
    } finally {
      setLoading(false);
    }
    // params/setParams intentionally out: slotId is the trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recipeId, date, slotId]);

  useEffect(() => { void load(); }, [load]);

  const add = async () => {
    if (!recipe || !slotId) return;
    setAdding(true);
    try {
      rememberDayBefore(dayBefore, slotId);
      await sazonService.chooseRecipe(slotId, date, recipe.id);
      navigate(`/today?date=${date}&adjusted=1`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not add that meal');
      setAdding(false);
    }
  };

  const remove = async () => {
    if (!slotId) return;
    setAdding(true);
    try {
      rememberDayBefore(dayBefore, slotId);
      await sazonService.clearSlot(slotId, date);
      navigate(`/today?date=${date}&adjusted=1`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not remove that meal');
      setAdding(false);
    }
  };

  const mealName = slot?.label ?? (recipe ? SLOT_LABELS[recipe.category] : 'your day');
  const alreadyChosen = !!slot?.selection?.recipeId && slot.selection.recipeId === recipe?.id;

  return (
    <div className="min-h-screen bg-[var(--sazon-cream)] px-5 pt-10 pb-44">
      <div className="max-w-sm md:max-w-[640px] mx-auto space-y-5">
        <button onClick={() => (location.key === 'default' ? navigate('/menu') : navigate(-1))} aria-label="Back"
          className="w-10 h-10 rounded-full bg-white border border-[var(--sazon-border)] flex items-center justify-center">
          <ArrowLeft className="w-5 h-5" />
        </button>

        {loading ? (
          <LoadingState label="Portioning this for you…" />
        ) : error ? (
          <ErrorState message={error} onRetry={() => void load()} />
        ) : !recipe ? null : (
          <>
            <div className={`${CARD} overflow-hidden`}>
              <div className="relative">
                <RecipePhoto photoUrl={recipe.photoUrl} name={recipe.name} className="h-52 w-full" />
                {recipe.isBestFit && <span className="absolute top-3 left-3"><BestFitBadge /></span>}
                  {recipe.alcohol && <span className="absolute top-3 right-3 rounded-full bg-[var(--sazon-espresso)] text-white text-[10px] font-black uppercase tracking-widest px-2.5 py-1">Alcohol</span>}
              </div>
              <div className="p-6 space-y-3">
                <h1 className="sazon-display text-[29px] text-[var(--sazon-espresso)] leading-tight">{recipe.name}</h1>
                {recipe.description && <p className="text-sm text-[var(--sazon-muted)] leading-relaxed">{recipe.description}</p>}
                <div className="flex items-center gap-3">
                  {timeLabel(recipe) && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--sazon-faint)]">
                      <Clock className="w-3.5 h-3.5" /> {timeLabel(recipe)}
                    </span>
                  )}
                  <FitNote recipe={recipe} />
                </div>
                <div className="pt-3 border-t border-[var(--sazon-border-soft)]">
                  <p className="text-[11px] font-black uppercase tracking-widest text-[var(--sazon-faint)] mb-2">
                    Your portion{slot ? ` for ${slot.label.toLowerCase()}` : ''}
                  </p>
                  <MacroTiles macros={recipe.macros} targets={recipe.budget} />
                </div>
                {(recipe.budget || recipe.caution) && (
                  <div className="rounded-[18px] bg-[var(--sazon-cream)] p-4 space-y-1.5 text-sm">
                    {recipe.budget && (
                      <p><span className="font-bold text-[var(--sazon-espresso)]">Reserved: </span><MacroLine macros={recipe.budget} /></p>
                    )}
                    {recipe.budget && recipe.fit && (
                      <p className="text-[var(--sazon-muted)]">
                        This portion lands {signed(recipe.fit.deltas.calories)} cal, {signed(recipe.fit.deltas.protein)}g protein,{' '}
                        {signed(recipe.fit.deltas.carbs)}g carbs and {signed(recipe.fit.deltas.fat)}g fat from that —
                        add it and we'll adjust your other meals around it.
                      </p>
                    )}
                    {/* Heads-up only — the Add button below is never held back. */}
                    {recipe.caution && <CautionNote text={recipe.caution} />}
                  </div>
                )}
              </div>
            </div>

            <section className={`${CARD} p-6`}>
              <h2 className="sazon-display text-[23px] text-[var(--sazon-espresso)]">Ingredients, adjusted for you</h2>
              <div className="mt-3 divide-y divide-[var(--sazon-border-soft)]">
                {recipe.ingredients.map((ing, i) => (
                  <div key={`${ing.foodId}-${i}`} className="py-3 flex items-baseline gap-3">
                    <div className="flex-1 min-w-0">
                      <p className="text-[15px] font-bold text-[var(--sazon-espresso)]">{ing.name}</p>
                      {ing.servingNote && <p className="text-xs text-[var(--sazon-faint)]">{ing.servingNote}</p>}
                    </div>
                    <span className="text-[15px] font-black text-[var(--sazon-burgundy)] whitespace-nowrap">
                      {fmtAmount(ing.amount)} {ing.unit}
                      {fmtAmount(ing.baseAmount) !== fmtAmount(ing.amount) && (
                        <span className="block text-[11px] font-semibold text-[var(--sazon-faint)] text-right">base {fmtAmount(ing.baseAmount)} {ing.unit}</span>
                      )}
                    </span>
                  </div>
                ))}
              </div>
              {recipe.unquantifiedIngredients && recipe.unquantifiedIngredients.length > 0 && (
                <p className="mt-3 text-[13px] text-[var(--sazon-muted)] leading-relaxed">
                  <span className="font-bold text-[var(--sazon-espresso)]">Also, as written: </span>
                  {recipe.unquantifiedIngredients.join(' · ')}
                </p>
              )}
            </section>

            {recipe.instructions.length > 0 && (
              <section className={`${CARD} p-6`}>
                <h2 className="sazon-display text-[23px] text-[var(--sazon-espresso)]">How to make it</h2>
                <ol className="mt-4 space-y-4">
                  {recipe.instructions.map((step, i) => (
                    <li key={i} className="flex gap-3">
                      <span className="w-7 h-7 rounded-full bg-[#F3E6E9] text-[var(--sazon-burgundy)] text-sm font-black flex items-center justify-center flex-shrink-0">
                        {i + 1}
                      </span>
                      <p className="text-sm text-[var(--sazon-cocoa)] leading-relaxed pt-0.5">{step}</p>
                    </li>
                  ))}
                </ol>
              </section>
            )}
          </>
        )}
      </div>

      {recipe && !loading && (
        <div
          className="fixed left-0 right-0 z-40 px-5 pt-3 bg-[var(--sazon-cream)]/95 backdrop-blur-md border-t border-[var(--sazon-border)]"
          style={{ bottom: 'calc(72px + env(safe-area-inset-bottom, 0px))', paddingBottom: 12 }}
        >
          <div className="max-w-sm md:max-w-[640px] mx-auto">
            {alreadyChosen && slot ? (
              <div className="flex gap-2">
                <Button variant="exotic" className="flex-1" size="lg"
                  onClick={() => navigate(`/menu?tab=${tabForSlotType(slot.type)}&slotId=${encodeURIComponent(slot.id)}&date=${date}`)}>
                  Swap meal
                </Button>
                <Button variant="outline" className="flex-1" size="lg" disabled={adding} onClick={() => void remove()}>
                  {adding ? 'Removing…' : 'Remove meal'}
                </Button>
              </div>
            ) : (
              <Button variant="exotic" className="w-full" size="lg" disabled={!slotId || adding} onClick={() => void add()}>
                {adding ? 'Adding…' : slotId ? `Add to ${mealName.toLowerCase()}` : 'No open meal for this today'}
              </Button>
            )}
            {noSlot && !slotId && (
              <p className="text-center text-xs text-[var(--sazon-faint)] mt-2">
                Every matching meal is already chosen. Remove one on your day, or swap it for this.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function signed(n: number): string {
  const v = r0(n);
  return v > 0 ? `+${v}` : String(v);
}
