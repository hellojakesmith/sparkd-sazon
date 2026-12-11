import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Clock, Info, PenLine } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '../components/ui/button';
import { MyRecipesMenu } from '../components/MyRecipesMenu';
import {
  BestFitBadge, BrandMark, CARD, CoachAvatar, EmptyCard, ErrorState, GUIDANCE_TONE, LoadingState, MEAL_OFF, MENU_TABS, MacroLine, MacroNumbers, MacroTiles, ScalingNote, rememberDayBefore,
  RecipePhoto, SLOT_LABELS, displayedDelta, fitLabel, fmtAmount, fmtQty, isAlcohol, offText, r0, slotTypesForCategory, tabForSlotType,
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
  // Her own tab, beside Diana's three (Jake, 2026-12-11).
  const mine = params.get('tab') === 'mine';

  const [menu, setMenu] = useState<SazonMenu | null>(null);
  const [slot, setSlot] = useState<DaySlot | null>(null);
  const [allSlots, setAllSlots] = useState<DaySlot[]>([]);
  const [guidance, setGuidance] = useState<SazonGuidance | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      if (mine) {
        const today = await sazonService.getToday(date).catch(() => null);
        setMenu(null);
        setSlot(today?.slots.find((s) => s.id === slotId) ?? null);
        setAllSlots(today?.slots ?? []);
        setGuidance(null);
        return;
      }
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
  }, [tab, date, slotId, mine]);

  useEffect(() => { void load(); }, [load]);

  const setTab = (next: MenuTab | 'mine') => {
    const p = new URLSearchParams(params);
    p.set('tab', next);
    if (next === 'mine') { setParams(p); return; }
    // A slot from another tab must not keep reserving its budget here
    // (breakfast's budget on the lunch menu, lunch added to breakfast):
    // drop it and let the server resolve this tab's first open meal.
    if (slot && tabForSlotType(slot.type) !== next) p.delete('slotId');
    setParams(p);
  };

  const effectiveSlotId = slotId || menu?.slotId || null;
  const budget = menu?.budget ?? slot?.budget ?? null;
  // A representative budget (no real meal behind it) must not read as reserved.
  const typical = menu?.budgetKind ? menu.budgetKind === 'typical' : !effectiveSlotId;
  const unavailableCount = Array.isArray(menu?.unavailable) ? menu.unavailable.length : menu?.unavailable ?? 0;
  // Diana's order, with alcohol last.
  const recipes = [...(menu?.recipes ?? [])].sort((a, b) => Number(isAlcohol(a)) - Number(isAlcohol(b)));

  return (
    <div className="min-h-screen bg-[var(--sazon-cream)] px-5 pt-10 pb-32">
      <div className="max-w-sm md:max-w-[640px] mx-auto space-y-5">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate(`/today?date=${date}`)} aria-label="Back to your day"
            className="w-10 h-10 rounded-full bg-white border border-[var(--sazon-border)] flex items-center justify-center flex-shrink-0">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <p className="text-[11px] font-black uppercase tracking-widest text-[var(--sazon-muted)] flex items-center gap-2"><BrandMark className="h-6 w-auto" /> Diana's menu</p>
            <h1 className="sazon-display text-[30px] text-[var(--sazon-espresso)] leading-tight">
              {mine ? 'My Recipes' : slot ? `Choosing for ${slot.label}` : 'Menu'}
            </h1>
          </div>
        </div>

        {budget && (
          <div className="rounded-[24px] bg-[var(--sazon-taupe-soft)] border border-[var(--sazon-border)] p-5">
            <p className="text-[11px] font-black uppercase tracking-widest text-[var(--sazon-burgundy)] mb-2">
              {typical ? 'Typical meal budget' : slot ? `Reserved for ${slot.label.toLowerCase()}` : 'Reserved for this meal'}
            </p>
            <MacroNumbers macros={budget} />
            <p className="text-xs text-[var(--sazon-muted)] mt-2">
              {typical
                ? 'A representative meal, not a specific day — pick a meal on your day for its real budget.'
                : "Pick what sounds good. We'll take care of the portions."}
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

        <div className="grid grid-cols-2 gap-1.5 bg-white border border-[var(--sazon-border)] rounded-[22px] p-1.5" role="tablist">
          {MENU_TABS.map(({ key, label }) => (
            <button
              key={key} role="tab" aria-selected={!mine && tab === key}
              onClick={() => setTab(key)}
              className={`h-12 rounded-[18px] text-[12.5px] font-black px-1 whitespace-nowrap transition-colors ${
                !mine && tab === key ? 'sazon-leopard-cta' : 'text-[var(--sazon-muted)]'
              }`}
            >
              {label}
            </button>
          ))}
          <button role="tab" aria-selected={mine} onClick={() => setTab('mine')}
            className={`h-12 rounded-[18px] text-[12.5px] font-black px-1 whitespace-nowrap transition-colors ${
              mine ? 'sazon-leopard-cta' : 'text-[var(--sazon-muted)]'}`}>
            My Recipes
          </button>
        </div>

        {mine ? (
          loading ? <LoadingState label="Getting your recipes…" />
            : <MyRecipesMenu date={date} slots={allSlots} preferredSlotId={slotId} />
        ) : (
        <>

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
        {!slot && !loading && <p className="text-sm text-[var(--sazon-muted)] px-1">Browsing Diana's menu — pick a meal on your day to see a portion for that meal.</p>}

        {/* Off menu from here too: same slot, same date, back to this menu after. */}
        <button
          onClick={() => navigate(slot
            ? `/log?slotId=${encodeURIComponent(slot.id)}&date=${date}&mealType=${slot.type}&label=${encodeURIComponent(slot.label)}&from=menu`
            : `/log?date=${date}&from=menu`)}
          className="flex w-full items-center gap-2.5 rounded-[20px] border border-[var(--sazon-border-soft)] bg-[#F5F4F1] px-4 py-3.5 text-left text-sm text-[var(--sazon-muted)]">
          <PenLine className="w-4 h-4 text-[var(--sazon-burgundy)] flex-shrink-0" />
          <span>Eating something else?{' '}
            <span className="font-extrabold text-[var(--sazon-espresso)]">
              Log it{slot ? ` for ${slot.label.toLowerCase()}` : ''} — your day adjusts around it.
            </span>
          </span>
        </button>

        {!loading && !error && unavailableCount > 0 && (
          <p className="text-[13px] text-[var(--sazon-muted)] px-1">
            {unavailableCount} {unavailableCount === 1 ? 'recipe is' : 'recipes are'} temporarily unavailable and not shown here.
          </p>
        )}

        {loading ? (
          <LoadingState label="Portioning the menu for you…" />
        ) : error ? (
          <ErrorState message={error} onRetry={() => void load()} />
        ) : !menu || recipes.length === 0 ? (
          <EmptyCard
            title="Nothing here just yet"
            body="Diana hasn't added recipes to this part of the menu. You can log something else from your day, and your open meals will rebalance."
          />
        ) : (
          <div className="space-y-4 md:grid md:grid-cols-2 md:gap-4 md:space-y-0">
            {recipes.map((recipe) => {
              const current = !!slot?.selection?.recipeId && slot.selection.recipeId === recipe.id;
              // The meal already in the day shows its saved portion, never a
              // fresh hypothetical re-portion of the same recipe.
              const macros = current ? slot!.selection!.macros : recipe.macros;
              const recipeTypical = recipe.budgetKind ? recipe.budgetKind === 'typical' : typical;
              const off = !current && recipe.budget ? offText(recipe.macros, recipe.budget, MEAL_OFF) : '';
              return (
              <Link
                key={recipe.id}
                to={`/menu/${encodeURIComponent(recipe.id)}?date=${date}${effectiveSlotId ? `&slotId=${encodeURIComponent(effectiveSlotId)}` : ''}`}
                className={`${CARD} block overflow-hidden active:scale-[0.99] transition-transform ${current ? 'border-[var(--sazon-espresso)]' : ''}`}
              >
                <div className="relative">
                  <RecipePhoto photoUrl={recipe.photoUrl} name={recipe.name} className="h-40 w-full" />
                  {current
                    ? <span className="absolute top-3 left-3 rounded-full bg-[var(--sazon-espresso)] text-white text-[10px] font-black uppercase tracking-widest px-2.5 py-1">In your day</span>
                    : recipe.isBestFit && <span className="absolute top-3 left-3"><BestFitBadge /></span>}
                  {isAlcohol(recipe) && <span className="absolute top-3 right-3 rounded-full bg-[var(--sazon-espresso)] text-white text-[10px] font-black uppercase tracking-widest px-2.5 py-1">Alcohol</span>}
                </div>
                <div className="p-5 space-y-2.5">
                  <h2 className="sazon-display text-[21px] text-[var(--sazon-espresso)] leading-tight">{recipe.name}</h2>
                  {recipe.description && (
                    <p className="text-sm text-[var(--sazon-muted)] leading-relaxed line-clamp-2">{recipe.description}</p>
                  )}
                  <p className="text-[11px] font-black uppercase tracking-widest text-[var(--sazon-faint)]">
                    {current ? 'Portion counted in your day' : recipeTypical ? 'Typical portion' : 'Your portion'}
                  </p>
                  <MacroNumbers macros={macros} size="sm" />
                  {!current && !recipe.caution && <ScalingNote recipe={recipe} />}
                  {off && (
                    <p className="text-[12.5px] text-[var(--sazon-muted)] leading-snug">
                      Against {recipeTypical ? 'a typical budget' : 'this meal’s budget'}: {off}.
                    </p>
                  )}
                  {!current && recipe.caution && <CautionNote text={recipe.caution} />}
                  <div className="flex items-center gap-3 pt-1">
                    {timeLabel(recipe) && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--sazon-faint)]">
                        <Clock className="w-3.5 h-3.5" /> {timeLabel(recipe)}
                      </span>
                    )}
                    {!current && <FitNote recipe={recipe} />}
                    <span className="ml-auto text-[13px] font-extrabold text-[var(--sazon-burgundy)]">
                      {current ? 'Your current meal' : slot?.selection ? 'Swap to this' : slot ? 'Choose' : 'View'}
                    </span>
                  </div>
                </div>
              </Link>
              );
            })}
          </div>
        )}
        </>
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
  const [snapshot, setSnapshot] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError(null); setSnapshot(false);
    try {
      // The day first: if this slot already holds this recipe, the saved
      // snapshot IS the portion counted in the day. Refetching the recipe
      // would re-portion it against a hypothetical swap budget (and 404
      // outright once Diana unpublishes it), so it is never fetched here.
      // Older snapshots may lack description/times; nothing is invented,
      // and the pick-time budget is not shown as today's reserve.
      const today = await sazonService.getToday(date).catch(() => null);
      const held = slotId ? today?.slots.find((s) => s.id === slotId) : undefined;
      if (today && held?.status === 'recipe' && held.selection?.recipeId === recipeId) {
        const sel = held.selection;
        setRecipe({
          id: recipeId, name: sel.name, description: sel.description ?? '', category: held.type,
          photoUrl: sel.photoUrl, prepTimeMinutes: sel.prepTimeMinutes ?? 0,
          cookTimeMinutes: sel.cookTimeMinutes ?? 0, servingDefinition: sel.servingDefinition,
          instructions: sel.instructions ?? [], budget: null, macros: sel.macros,
          fit: null, isBestFit: false, ingredients: sel.ingredients ?? [],
          scaling: sel.scaling, alcohol: sel.alcohol, tags: sel.tags,
          unquantifiedIngredients: sel.unquantifiedIngredients,
        });
        setDayBefore(today);
        setSlot(held);
        setSnapshot(true);
        return;
      }
      const r = await sazonService.getRecipe(recipeId, date, slotId);
      if (r.unavailable) throw new Error(r.message || 'This recipe is temporarily unavailable.');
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
  const typical = recipe?.budgetKind ? recipe.budgetKind === 'typical' : !slotId;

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
                  {isAlcohol(recipe) && <span className="absolute top-3 right-3 rounded-full bg-[var(--sazon-espresso)] text-white text-[10px] font-black uppercase tracking-widest px-2.5 py-1">Alcohol</span>}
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
                    {snapshot
                      ? `Portion counted in your day${slot ? ` · ${slot.label}` : ''}`
                      : typical ? 'Typical portion' : `Your portion${slot ? ` for ${slot.label.toLowerCase()}` : ''}`}
                  </p>
                  <MacroTiles macros={recipe.macros} targets={recipe.budget} />
                  {!recipe.caution && <ScalingNote recipe={recipe} className="mt-2.5" />}
                  {snapshot && (
                    <p className="text-[12.5px] text-[var(--sazon-muted)] leading-snug mt-2.5">
                      This is the portion saved on your day — it stays as chosen even if
                      Diana later edits or unpublishes the recipe.
                    </p>
                  )}
                  {!snapshot && typical && (
                    <p className="text-[12.5px] text-[var(--sazon-muted)] leading-snug mt-2.5">
                      Portioned to a typical meal, not a specific day.
                    </p>
                  )}
                  {!snapshot && slot?.status === 'logged' && (
                    <p className="text-[12.5px] text-[var(--sazon-muted)] leading-snug mt-2.5">
                      You've logged food for {slot.label.toLowerCase()}. Choosing this moves
                      that food to “Also logged” — it still counts in your day.
                    </p>
                  )}
                </div>
                {(recipe.budget || recipe.caution) && (
                  <div className="rounded-[18px] bg-[var(--sazon-cream)] p-4 space-y-1.5 text-sm">
                    {recipe.budget && (
                      <p><span className="font-bold text-[var(--sazon-espresso)]">{typical ? 'Typical budget' : 'Reserved'}: </span><MacroLine macros={recipe.budget} /></p>
                    )}
                    {recipe.budget && (
                      <p className="text-[var(--sazon-muted)]">
                        {/* From the rounded numbers above, so this line can
                            never disagree with the tiles by a gram. */}
                        This portion lands {signed(displayedDelta(recipe.macros, recipe.budget, 'calories'))} cal,{' '}
                        {signed(displayedDelta(recipe.macros, recipe.budget, 'protein'))}g protein,{' '}
                        {signed(displayedDelta(recipe.macros, recipe.budget, 'carbs'))}g carbs and{' '}
                        {signed(displayedDelta(recipe.macros, recipe.budget, 'fat'))}g fat from that
                        {typical ? '.' : ' — add it and your day rebalances around it.'}
                      </p>
                    )}
                    {/* Heads-up only — the Add button below is never held back. */}
                    {recipe.caution && <CautionNote text={recipe.caution} />}
                  </div>
                )}
              </div>
            </div>

            <section className={`${CARD} p-6`}>
              <h2 className="sazon-display text-[23px] text-[var(--sazon-espresso)]">{snapshot ? 'Ingredients in your portion' : recipe.scaling === 'fixed' ? 'Ingredients' : 'Ingredients, adjusted for you'}</h2>
              <div className="mt-3 divide-y divide-[var(--sazon-border-soft)]">
                {recipe.ingredients.map((ing, i) => (
                  <div key={`${ing.foodId}-${i}`} className="py-3 flex items-baseline gap-3">
                    <div className="flex-1 min-w-0">
                      <p className="text-[15px] font-bold text-[var(--sazon-espresso)]">{ing.name}</p>
                      {ing.servingNote && <p className="text-xs text-[var(--sazon-faint)]">{ing.servingNote}</p>}
                    </div>
                    <span className="text-[15px] font-black text-[var(--sazon-burgundy)] whitespace-nowrap">
                      {fmtQty(ing.amount, ing.unit)}
                      {fmtAmount(ing.baseAmount) !== fmtAmount(ing.amount) && (
                        <span className="block text-[11px] font-semibold text-[var(--sazon-faint)] text-right">base {fmtQty(ing.baseAmount, ing.unit)}</span>
                      )}
                    </span>
                  </div>
                ))}
              </div>
              {recipe.unquantifiedIngredients && recipe.unquantifiedIngredients.length > 0 && (
                <p className="mt-3 text-[13px] text-[var(--sazon-muted)] leading-relaxed">
                  <span className="font-bold text-[var(--sazon-espresso)]">Also, as written: </span>
                  {recipe.unquantifiedIngredients.join(' · ')}
                  <span className="block text-[12px] text-[var(--sazon-faint)] mt-1">Not included in macros or groceries.</span>
                </p>
              )}
            </section>

            {recipe.instructions.length > 0 && (
              <section className={`${CARD} p-6`}>
                <h2 className="sazon-display text-[23px] text-[var(--sazon-espresso)]">How to make it</h2>
                <p className="text-[12.5px] text-[var(--sazon-muted)] leading-snug mt-1.5">
                  Use the adjusted amounts above; the method may mention Diana's original quantities.
                </p>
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
                {adding ? 'Adding…'
                  : slotId ? (slot?.selection ? `Swap ${mealName.toLowerCase()} to this` : `Add to ${mealName.toLowerCase()}`)
                  : `No open meal for this ${date === localDateString() ? 'today' : 'that day'}`}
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
