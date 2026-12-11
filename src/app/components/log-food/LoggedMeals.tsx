import { useState } from 'react';
import { Bookmark, Loader2, Pencil, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { CARD, MacroLine, SLOT_LABELS, fmtQty, r0 } from '../sazon';
import { Button } from '../ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../ui/dialog';
import { AmountInput } from './StagedMeal';
import { MealTypeChips } from './MyRecipes';
import { useApp } from '../../context/AppContext';
import type { Meal } from '../../types';
import { itemMacros, sumMacros } from '../../services/myRecipeService';
import { localDateString, type DaySlot, type Macros, type SazonToday, type SlotType } from '../../services/sazonService';

/**
 * What she already logged that day, grouped by the SAME slots Today and My
 * Day show — not a separate tracker list with its own meal types. Each food
 * can be corrected, moved to another meal, or removed, and a whole group
 * can become one of her recipes.
 */

interface Group {
  key: string;
  label: string;
  type: SlotType;
  meals: Meal[];
}

function groupsFor(day: SazonToday | null, meals: Meal[]): Group[] {
  const byId = new Map(meals.map((m) => [m.id, m]));
  if (day?.slots.length) {
    const groups: Group[] = [];
    const seen = new Set<string>();
    for (const slot of day.slots) {
      const fromDay = (slot.selection?.items ?? [])
        .map((i) => byId.get(i.mealId)).filter((m): m is Meal => !!m);
      const items = fromDay.length ? fromDay : meals.filter((m) => m.sazonSlotId === slot.id);
      items.forEach((m) => seen.add(m.id));
      if (items.length) groups.push({ key: slot.id, label: slot.label, type: slot.type, meals: items });
    }
    const rest = meals.filter((m) => !seen.has(m.id));
    if (rest.length) groups.push({ key: 'also', label: 'Also logged', type: rest[0].type, meals: rest });
    return groups;
  }
  return (Object.keys(SLOT_LABELS) as SlotType[])
    .map((type) => ({ key: type, label: SLOT_LABELS[type], type, meals: meals.filter((m) => m.type === type) }))
    .filter((g) => g.meals.length > 0);
}

function EditMeal({ meal, slots, onClose, onChanged }: {
  meal: Meal;
  slots: DaySlot[];
  onClose: () => void;
  onChanged: () => void;
}) {
  const { updateMeal, removeMeal } = useApp();
  const [quantity, setQuantity] = useState(meal.quantity);
  const [macros, setMacros] = useState<Macros>(itemMacros(meal));
  const [macrosTouched, setMacrosTouched] = useState(false);
  const [slotId, setSlotId] = useState<string | null>(
    slots.find((s) => s.id === meal.sazonSlotId)?.id
    ?? slots.find((s) => (s.selection?.items ?? []).some((i) => i.mealId === meal.id))?.id
    ?? null);
  const [type, setType] = useState<SlotType>(meal.type);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Until she edits a macro by hand, the numbers follow the amount.
  const shown = macrosTouched ? macros : itemMacros({ foodItem: meal.foodItem, quantity });
  const slot = slots.find((s) => s.id === slotId) ?? null;

  const save = async () => {
    if (!(quantity > 0)) { setError('Give it an amount greater than zero.'); return; }
    setBusy(true); setError(null);
    try {
      await updateMeal(meal.id, {
        quantity,
        type: slot?.type ?? type,
        ...(slot ? { sazonSlotId: slot.id } : {}),
        foodItem: macrosTouched
          ? { ...meal.foodItem, servingSize: quantity, ...shown }
          : meal.foodItem,
        timestamp: meal.timestamp,
      });
      toast.success('Updated — your day has adjusted around it.');
      onChanged(); onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update that food. Try again.');
      setBusy(false);
    }
  };
  const remove = async () => {
    setBusy(true); setError(null);
    try { await removeMeal(meal.id); onChanged(); onClose(); }
    catch (e) {
      setError(e instanceof Error ? e.message : 'Could not remove that food. Try again.');
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <p className="text-[11px] font-black uppercase tracking-widest text-[var(--sazon-muted)] mb-2">Meal</p>
        {slots.length ? (
          <div className="flex flex-wrap gap-1.5">
            {slots.map((s) => (
              <button key={s.id} onClick={() => setSlotId(s.id)}
                className={`rounded-full px-3 py-2 text-[13px] font-extrabold border ${slotId === s.id
                  ? 'sazon-leopard-cta border-transparent'
                  : 'bg-white text-[var(--sazon-muted)] border-[var(--sazon-border)]'}`}>
                {s.label}
              </button>
            ))}
          </div>
        ) : <MealTypeChips value={type} onChange={setType} />}
      </div>
      <div>
        <p className="text-[11px] font-black uppercase tracking-widest text-[var(--sazon-muted)] mb-2">Amount</p>
        <div className="flex items-center gap-2">
          <AmountInput value={quantity} onCommit={(n) => { if (n > 0) setQuantity(n); }} label="Amount"
            className="w-28 h-12 px-3 text-center text-[18px] font-extrabold tabular-nums bg-[var(--sazon-surface)] border-[var(--sazon-border-soft)] rounded-[16px]" />
          <span className="text-sm font-bold text-[var(--sazon-muted)]">{meal.foodItem.servingUnit}</span>
        </div>
      </div>
      <div>
        <p className="text-[11px] font-black uppercase tracking-widest text-[var(--sazon-muted)] mb-2">
          Macros for this amount
        </p>
        <div className="grid grid-cols-4 gap-2">
          {([['calories', 'Cal'], ['protein', 'Protein'], ['carbs', 'Carbs'], ['fat', 'Fat']] as Array<[keyof Macros, string]>)
            .map(([key, label]) => (
              <label key={key} className="min-w-0">
                <AmountInput value={r0(shown[key])} label={label}
                  onCommit={(n) => { if (n >= 0) { setMacros({ ...shown, [key]: n }); setMacrosTouched(true); } }}
                  className="h-11 px-2 text-center font-extrabold tabular-nums bg-[var(--sazon-surface)] border-[var(--sazon-border-soft)] rounded-[12px]" />
                <span className="block text-center text-[10px] font-bold uppercase tracking-wider text-[var(--sazon-faint)] mt-1">{label}</span>
              </label>
            ))}
        </div>
      </div>
      {error && <p className="text-sm font-semibold text-[var(--sazon-burgundy)]">{error}</p>}
      <Button className="w-full" disabled={busy} onClick={() => void save()}>
        {busy ? <><Loader2 className="w-4 h-4 animate-spin" /> Saving…</> : 'Save changes'}
      </Button>
      <button onClick={() => void remove()} disabled={busy}
        className="inline-flex items-center gap-1.5 text-sm font-bold text-[var(--sazon-muted)]">
        <Trash2 className="w-4 h-4" /> Remove from my day
      </button>
    </div>
  );
}

export function LoggedMeals({ day, meals, date, onlySlotId, onSaveGroup, onChanged }: {
  day: SazonToday | null;
  meals: Meal[];
  date: string;
  /** The logged-meal detail shows just this slot's foods. */
  onlySlotId?: string | null;
  onSaveGroup: (group: { label: string; type: SlotType; meals: Meal[] }) => void;
  onChanged: () => void;
}) {
  const [editing, setEditing] = useState<Meal | null>(null);
  const groups = groupsFor(day, meals).filter((g) => !onlySlotId || g.key === onlySlotId);
  if (groups.length === 0) return null;

  return (
    <section aria-label="Logged" className="space-y-3">
      <h2 className="sazon-display text-[21px] text-[var(--sazon-espresso)] px-1">
        {date === localDateString() ? 'Logged today' : 'Logged that day'}
      </h2>
      {groups.map((group) => (
        <div key={group.key} className={`${CARD} p-4`}>
          <div className="flex items-center gap-2">
            <h3 className="flex-1 text-[15px] font-extrabold text-[var(--sazon-espresso)]">{group.label}</h3>
            <span className="rounded-full bg-[#EDF1E9] px-2.5 py-1 text-[11px] font-bold text-[#435437]">Logged · Off menu</span>
          </div>
          <p className="mt-0.5"><MacroLine macros={sumMacros(group.meals)} /></p>
          <ul className="mt-1 divide-y divide-[var(--sazon-border-soft)]">
            {group.meals.map((meal) => (
              <li key={meal.id} className="py-2.5 flex items-center gap-2">
                <div className="flex-1 min-w-0">
                  <p className="text-[14px] font-bold text-[var(--sazon-espresso)] leading-snug">{meal.foodItem.name}</p>
                  <p className="text-[12px] text-[var(--sazon-muted)]">
                    {fmtQty(meal.quantity, meal.foodItem.servingUnit)} · {r0(itemMacros(meal).calories)} cal
                  </p>
                </div>
                <button onClick={() => setEditing(meal)} aria-label={`Edit ${meal.foodItem.name}`}
                  className="w-9 h-9 grid place-items-center text-[var(--sazon-muted)] flex-shrink-0">
                  <Pencil className="w-4 h-4" />
                </button>
              </li>
            ))}
          </ul>
          <button onClick={() => onSaveGroup(group)}
            className="mt-2 inline-flex items-center gap-1.5 text-sm font-bold text-[var(--sazon-burgundy)]">
            <Bookmark className="w-4 h-4" /> Save as my recipe
          </button>
        </div>
      ))}

      <Dialog open={!!editing} onOpenChange={(o) => { if (!o) setEditing(null); }}>
        <DialogContent className="bg-white border-[var(--sazon-border)] max-w-sm">
          {editing && (
            <>
              <DialogHeader>
                <p className="sazon-eyebrow text-[var(--sazon-gold-deep)]">Logged food</p>
                <DialogTitle className="sazon-display text-[24px] text-[var(--sazon-espresso)]">{editing.foodItem.name}</DialogTitle>
              </DialogHeader>
              <EditMeal key={editing.id} meal={editing} slots={day?.slots ?? []}
                onClose={() => setEditing(null)} onChanged={onChanged} />
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
