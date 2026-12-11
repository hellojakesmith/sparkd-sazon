import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Check, Minus, Plus, Search, ShoppingBasket } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import {
  CARD, ErrorState, LoadingState, MacroLine, ProfileAvatar, RecipePhoto, SLOT_LABELS, ScalingNote,
  allDeltasText, fitLabel, materiallyOff, offText,
} from '../components/sazon';
import { sazonService, type PlannerRecipe, type SazonPlanner, type SlotType } from '../services/sazonService';
import { captureAnchor, restoreAnchor } from '../lib/keepInPlace';

const PERIODS = [{ days: 1, name: '1 day' }, { days: 3, name: '3 days' }, { days: 7, name: '7 days' }] as const;
const TABS: Array<{ key: string; label: string; kinds: SlotType[] }> = [
  { key: 'breakfasts', label: 'Breakfasts', kinds: ['breakfast'] },
  { key: 'lunch_dinners', label: 'Lunch / Dinners', kinds: ['lunch', 'dinner'] },
  { key: 'snacks', label: 'Snacks', kinds: ['snack'] },
];

/** Grocery Planner: pick as many menu recipes as you want; server portions and shops them. */
export function Planner() {
  const [plan, setPlan] = useState<SazonPlanner | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState('breakfasts');
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);

  const load = async () => {
    try { setPlan(await sazonService.getPlanner()); setError(null); }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not load your planner'); }
  };
  useEffect(() => { void load(); }, []);

  // Adding a recipe re-solves the whole plan — banners, counts and card
  // heights move. The tapped card is put back under her thumb, with the
  // tab and search exactly as they were, so she can keep adding.
  const save = async (fn: () => Promise<SazonPlanner>, el?: Element | null) => {
    const anchor = captureAnchor(el);
    setBusy(true);
    try { setPlan(await fn()); }
    catch (err) { toast.error(err instanceof Error ? err.message : 'Could not save'); }
    finally { setBusy(false); restoreAnchor(anchor); }
  };
  const selected = useMemo(() => new Map(plan?.selections.map((s) => [s.recipeId, s]) ?? []), [plan]);

  // Selection/duration changes re-split that kind's defaults (times: null);
  // stepper edits send explicit counts.
  const toggle = (recipe: PlannerRecipe, el?: Element | null) => {
    if (!plan) return;
    const next = selected.has(recipe.id)
      ? plan.selections.filter((s) => s.recipeId !== recipe.id)
      : [...plan.selections, { recipeId: recipe.id, times: 0, recipe }];
    void save(() => sazonService.savePlanner(plan.days, next.map((s) => ({
      recipeId: s.recipeId, times: s.recipe.category === recipe.category ? null : s.times }))), el);
  };
  const setTimes = (id: string, times: number, el?: Element | null) => {
    if (!plan) return;
    void save(() => sazonService.savePlanner(plan.days,
      plan.selections.map((s) => ({ recipeId: s.recipeId, times: s.recipeId === id ? Math.max(0, times) : s.times }))), el);
  };

  if (error) return <div className="px-5 pt-10"><ErrorState message={error} onRetry={() => void load()} /></div>;
  if (!plan) return <div className="px-5 pt-10"><LoadingState label="Loading your planner…" /></div>;

  const needle = query.trim().toLowerCase();
  const matches = (r: PlannerRecipe) => !needle || r.name.toLowerCase().includes(needle)
    || r.category.includes(needle) || r.ingredientNames.some((n) => n.toLowerCase().includes(needle));
  const kinds = TABS.find((t) => t.key === tab)!.kinds;
  const visible = needle ? plan.catalog.filter(matches) : plan.catalog.filter((r) => (r.eligibleCategories ?? [r.category]).some((k) => kinds.includes(k)));
  const recents = plan.recentIds.map((id) => plan.catalog.find((r) => r.id === id)).filter(Boolean) as PlannerRecipe[];
  const groups = ['Produce', 'Protein & dairy', 'Bakery', 'Frozen', 'Pantry', 'Alcohol'];
  const overCoverage = plan.coverage.filter((c) => c.over > 0);
  const unplanned = plan.coverage.reduce((a, c) => a + c.unplanned, 0);
  const avgOff = materiallyOff(plan.averageDailyMacros, plan.targets);

  const card = (r: PlannerRecipe) => {
    const sel = selected.get(r.id);
    return (
      <div key={r.id} data-planner-card className={`${CARD} p-3 flex gap-3 ${sel ? 'border-[var(--sazon-espresso)]' : ''}`}>
        <RecipePhoto photoUrl={r.photoUrl} name={r.name} className="w-20 h-20 rounded-[18px] flex-shrink-0" />
        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-2">
            <div className="flex-1 min-w-0">
              <p className="text-[10px] font-extrabold uppercase tracking-widest text-[var(--sazon-faint)]">{(r.eligibleCategories?.length ?? 0) > 1 ? 'Lunch / Dinner' : SLOT_LABELS[r.category]}{r.alcohol ? ' · Alcohol' : ''} · {fitLabel(r.fit.label)}</p>
              <h3 className="font-extrabold text-[15px] leading-tight">{r.name}</h3>
            </div>
            <button aria-pressed={Boolean(sel)} aria-label={sel ? `${r.name} added — tap to remove` : `Add ${r.name}`} disabled={busy}
              onClick={(e) => toggle(r, e.currentTarget.closest('[data-planner-card]'))}
              className={`w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 ${sel ? 'bg-[var(--sazon-espresso)] text-white' : 'border border-[var(--sazon-border)]'}`}>
              {sel ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            </button>
          </div>
          <p className="text-[12px] text-[var(--sazon-muted)] mt-1">
            <MacroLine macros={r.macros} /> · {r.budgetKind === 'slot' ? 'your portion' : 'typical portion'}
          </p>
          <ScalingNote recipe={r} className="mt-1" />
          {sel && (
            <div className="flex items-center gap-2 mt-2">
              <span className="text-[12px] font-bold text-[#435437] flex-1">Added · times</span>
              <button disabled={busy} onClick={(e) => setTimes(r.id, sel.times - 1, e.currentTarget.closest('[data-planner-card]'))} className="w-8 h-8 rounded-full border border-[var(--sazon-border)] flex items-center justify-center"><Minus className="w-3.5 h-3.5" /></button>
              <span className="w-7 text-center font-extrabold">{sel.times}</span>
              <button disabled={busy} onClick={(e) => setTimes(r.id, sel.times + 1, e.currentTarget.closest('[data-planner-card]'))} className="w-8 h-8 rounded-full bg-[var(--sazon-espresso)] text-white flex items-center justify-center"><Plus className="w-3.5 h-3.5" /></button>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[var(--sazon-cream)] px-5 pt-8 pb-32">
      <div className="max-w-sm md:max-w-[640px] mx-auto space-y-5">
        <div className="flex items-start gap-3">
          <div className="flex-1">
            <p className="sazon-eyebrow">Grocery Planner</p>
            <h1 className="sazon-display text-[36px] leading-tight">Plan it. Shop it.</h1>
            <p className="text-sm text-[var(--sazon-muted)]">Add as many recipes as you want. Your grocery list builds itself from typical
              portions for your targets — a real day's portions may differ as it rebalances.</p>
          </div>
          <ProfileAvatar />
        </div>

        <section className={`${CARD} p-4`}>
          <h2 className="font-extrabold">How long are you planning for?</h2>
          <div className="grid grid-cols-3 gap-2 mt-3">
            {PERIODS.map((p) => (
              <button key={p.days} disabled={busy} aria-pressed={plan.days === p.days}
                onClick={() => void save(() => sazonService.savePlanner(p.days,
                  plan.selections.map((s) => ({ recipeId: s.recipeId, times: null }))))}
                className={`rounded-[18px] border py-3 text-center ${plan.days === p.days ? 'border-[var(--sazon-espresso)] bg-[var(--sazon-cream)]' : 'border-[var(--sazon-border)]'}`}>
                <span className="block font-extrabold">{p.name}</span>
              </button>
            ))}
          </div>
          <p className="text-[12px] text-[var(--sazon-muted)] mt-3">
            {plan.summary.portions} {plan.summary.portions === 1 ? 'portion' : 'portions'} added
            {(() => { const ld = plan.coverage.filter((c) => c.kind === 'lunch' || c.kind === 'dinner');
              const rows = [...plan.coverage.filter((c) => c.kind === 'breakfast'),
                ...(ld.some((c) => c.occasions || c.planned) ? [{ kind: 'lunch' as SlotType,
                  occasions: ld.reduce((a, c) => a + c.occasions, 0), planned: ld.reduce((a, c) => a + c.planned, 0) }] : []),
                ...plan.coverage.filter((c) => c.kind === 'snack')];
              return rows.filter((c) => c.occasions || c.planned)
                .map((c) => ` · ${c.kind === 'lunch' ? 'Lunch / Dinner' : SLOT_LABELS[c.kind]} ${c.planned}/${c.occasions}`).join(''); })()}
          </p>
        </section>

        {overCoverage.length > 0 && (
          <p className="text-sm font-semibold text-[#6A5643] bg-[#FAF3E3] border border-[var(--sazon-border)] rounded-[18px] p-3">
            More planned than this stretch holds: {overCoverage.map((c) =>
              `${SLOT_LABELS[c.kind]} ${c.planned} of ${c.occasions}`).join(' · ')}.
            The grocery list shops every portion you picked, extra ones included.
          </p>
        )}

        {plan.unavailable.map((u) => (
          <p key={u.recipeId} className="text-sm font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-[18px] p-3">{u.message}</p>
        ))}

        <div className="relative">
          <Search className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-[var(--sazon-faint)]" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search recipes or ingredients…"
            className="h-12 pl-11 rounded-full bg-white border-[var(--sazon-border)]" />
        </div>

        {!needle && recents.length > 0 && (
          <section className="space-y-2.5">
            <h2 className="sazon-display text-[22px]">Recently used</h2>
            {recents.slice(0, 4).map(card)}
          </section>
        )}

        <section className="space-y-2.5">
          <div className="flex items-center gap-2">
            <h2 className="sazon-display text-[24px] flex-1">{needle ? 'Search results' : 'Pick your recipes'}</h2>
            {plan.selections.length > 0 && (
              <button disabled={busy} className="text-sm font-bold text-[var(--sazon-muted)]"
                onClick={() => void save(() => sazonService.savePlanner(plan.days, []))}>Clear choices</button>
            )}
          </div>
          {!needle && (
            <div className="grid grid-cols-3 gap-1 p-1 rounded-full bg-white border border-[var(--sazon-border)]">
              {TABS.map((t) => (
                <button key={t.key} onClick={() => setTab(t.key)}
                  className={`rounded-full py-2 text-[12px] font-extrabold ${tab === t.key ? 'bg-[var(--sazon-espresso)] text-white' : 'text-[var(--sazon-muted)]'}`}>{t.label}</button>
              ))}
            </div>
          )}
          {visible.length ? visible.map(card)
            : <p className="text-sm text-[var(--sazon-muted)] bg-white rounded-[20px] border border-[var(--sazon-border)] p-4">No published recipes match.</p>}
        </section>

        <section className={`${CARD} p-4 text-sm`}>
          <p className="font-extrabold">Average daily macros from this plan</p>
          <p className="mt-1 text-[var(--sazon-muted)]"><MacroLine macros={plan.averageDailyMacros} /></p>
          <p className="mt-2 text-[var(--sazon-muted)]">Daily targets: <MacroLine macros={plan.targets} />. Unplanned meals aren't included or shopped.</p>
          {plan.summary.portions > 0 && (
            <p className="mt-2 text-[var(--sazon-muted)]">
              Average against targets: {allDeltasText(plan.averageDailyMacros, plan.targets)}.
            </p>
          )}
          {plan.summary.portions > 0 && avgOff.length > 0 && (
            <p className="mt-3 rounded-[14px] bg-[#FAF3E3] px-3.5 py-3 text-[13px] text-[#6A5643] leading-relaxed">
              {unplanned > 0
                ? `So far this plan averages ${offText(plan.averageDailyMacros, plan.targets)} — ${unplanned} ${unplanned === 1 ? 'meal is' : 'meals are'} still unplanned, so the average will change as you add them.`
                : `Heads up: even fully planned, this stretch averages ${offText(plan.averageDailyMacros, plan.targets)}. Typical portions and fixed servings don't always land on target — swap a recipe or two if you'd like it closer.`}
            </p>
          )}
        </section>

        <a href="#grocery-list" className="block lg:hidden">
          <Button variant="exotic" className="w-full" size="lg">View grocery list <ArrowRight className="w-4 h-4" /></Button>
        </a>

        <section id="grocery-list" className={`${CARD} overflow-hidden scroll-mt-4`}>
          <div className="p-5 border-b border-[var(--sazon-border)]">
            <span className="inline-flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-widest text-[var(--sazon-burgundy)]">
              <ShoppingBasket className="w-4 h-4" /> Shopping list</span>
            <h2 className="sazon-display text-[32px] mt-1">Your grocery list</h2>
            <p className="text-sm text-[var(--sazon-muted)]">
              {plan.summary.days} {plan.summary.days === 1 ? 'day' : 'days'} · {plan.summary.portions} {plan.summary.portions === 1 ? 'portion' : 'portions'} · {plan.summary.ingredients} {plan.summary.ingredients === 1 ? 'ingredient' : 'ingredients'}
            </p>
            {plan.selections.some((s) => s.recipe.photoUrl && s.times > 0) && (
              <div className="flex gap-2 mt-4 overflow-x-auto pb-1" aria-label="Recipes in this plan">
                {plan.selections.filter((s) => s.recipe.photoUrl && s.times > 0).map((s) => (
                  <figure key={s.recipeId} className="w-20 flex-shrink-0">
                    <RecipePhoto photoUrl={s.recipe.photoUrl} name={s.recipe.name} className="w-20 h-16 rounded-[14px]" />
                    <figcaption className="text-[10px] font-bold leading-tight mt-1 line-clamp-2">{s.recipe.name} ×{s.times}</figcaption>
                  </figure>
                ))}
              </div>
            )}
          </div>
          {plan.groceries.length ? (
            <div className="p-5">
              <p className="text-sm font-extrabold">{plan.summary.checked} of {plan.summary.ingredients} checked</p>
              {groups.filter((g) => plan.groceries.some((x) => x.group === g)).map((g) => (
                <div key={g} className="mt-4">
                  <h3 className="text-sm font-extrabold border-b border-[var(--sazon-border)] pb-1.5">{g}</h3>
                  {plan.groceries.filter((x) => x.group === g).map((x) => {
                    const photos = x.contributors.filter((c) => c.photoUrl);
                    const open = expanded === x.key;
                    return (
                    <div key={x.key} className="py-1.5 text-sm">
                      <div className="flex min-h-11 items-center gap-2.5">
                        <input type="checkbox" checked={x.checked} disabled={busy} aria-label={`Check off ${x.name}`}
                          className="w-[18px] h-[18px] accent-[var(--sazon-burgundy)] flex-shrink-0"
                          onChange={(e) => { const el = e.currentTarget; void save(() => sazonService.savePlannerChecks(
                            plan.groceries.filter((y) => y.key === x.key ? e.target.checked : y.checked).map((y) => y.key)), el); }} />
                        <span className={`flex-1 min-w-0 break-words ${x.checked ? 'line-through text-[var(--sazon-faint)]' : 'font-semibold'}`}>
                          {x.name}
                          {(x.checkPantry || x.gramsOnly || x.purchaseNote) && (
                            <span className="block text-[11px] font-normal text-[var(--sazon-faint)]">
                              {[x.checkPantry ? 'Check pantry first' : null,
                                x.gramsOnly ? 'No standard package known — amount as portioned' : null,
                                x.purchaseNote].filter(Boolean).join(' · ')}
                            </span>)}
                        </span>
                        {photos.length > 0 && (
                          <button type="button" aria-expanded={open} aria-label={`Recipes using ${x.name}`}
                            onClick={() => setExpanded(open ? null : x.key)} className="flex items-center flex-shrink-0">
                            {photos.slice(0, 3).map((c, i) => (
                              <RecipePhoto key={c.recipeId} photoUrl={c.photoUrl} name={c.name}
                                className={`w-8 h-8 rounded-full border-2 border-white ${i ? '-ml-2.5' : ''}`} />
                            ))}
                            {photos.length > 3 && <span className="text-[11px] font-extrabold ml-1">+{photos.length - 3}</span>}
                          </button>
                        )}
                        <span className="text-right w-[40%] flex-shrink-0"><span className="font-extrabold tabular-nums block leading-snug">{x.display}</span>
                          {(x.buy || x.count) && <span className="text-[11px] text-[var(--sazon-faint)] tabular-nums block">need {x.exact}{x.buy && x.buy.leftover > 0 ? ` · ${x.buy.leftover} ${x.buy.packageUnit} left` : ''}</span>}</span>
                      </div>
                      {open && (
                        <ul className="ml-8 mt-1 space-y-1 text-[12px] text-[var(--sazon-muted)]">
                          {x.contributors.map((c) => (
                            <li key={c.recipeId} className="flex items-center gap-2">
                              {c.photoUrl && <RecipePhoto photoUrl={c.photoUrl} name={c.name} className="w-7 h-7 rounded-[8px]" />}
                              <span className="flex-1">{c.name} ×{c.times}</span>
                              <span className="font-bold tabular-nums">{c.display}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                    );
                  })}
                </div>
              ))}
              <p className="mt-4 text-[12px] text-[var(--sazon-muted)]">
                Shopped from typical portions for your targets, which may differ from both
                the book serving and a real day's portion; fixed servings shop as written.
                Cooked ingredients shop as the raw or dry form you buy; packages round up with
                the amount needed and leftover shown, and anything without a standard package
                stays the amount as portioned. Amounts without a quantity in a recipe are not
                included. No prices.
              </p>
            </div>
          ) : (
            <div className="p-5"><p className="font-extrabold">Nothing to shop for yet.</p>
              <p className="text-sm text-[var(--sazon-muted)] mt-1">Choose a menu recipe to start your list.</p></div>
          )}
        </section>
      </div>
    </div>
  );
}
