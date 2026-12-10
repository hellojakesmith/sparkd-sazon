import { Link, useNavigate } from 'react-router-dom';
import { ChefHat, ChevronRight, Settings as SettingsIcon, ShoppingBasket, Target } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useApp } from '../context/AppContext';
import { Button } from '../components/ui/button';
import { CARD, MacroNumbers, SLOT_LABELS } from '../components/sazon';
import { type SlotType } from '../services/sazonService';
/**
 * The client's own profile — no public page, no feed. Targets and meals,
 * targets and meals.
 */

export function Profile() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { sazonSetup } = useApp();
  const initials = user?.firstName
    ? (user.firstName[0] + (user.lastName?.[0] ?? '')).toUpperCase()
    : 'ME';
  const counts = sazonSetup?.mealCounts;
  const rows = [
    { icon: ShoppingBasket, label: 'Planner', body: 'Your grocery list for a day, week or month', to: '/planner' },
    { icon: SettingsIcon, label: 'Settings', body: 'Account, units, notifications', to: '/settings' },
  ];

  return (
    <div className="min-h-screen bg-[var(--sazon-cream)] px-5 pt-10 pb-32">
      <div className="max-w-sm md:max-w-[640px] mx-auto space-y-5">
        <div className="flex items-center gap-4">
          <span className="w-16 h-16 rounded-full bg-[var(--sazon-burgundy)] text-white text-[20px] font-black flex items-center justify-center flex-shrink-0">
            {initials}
          </span>
          <div className="min-w-0">
            <h1 className="text-[24px] font-black tracking-tight text-[var(--sazon-espresso)] leading-tight truncate">
              {[user?.firstName, user?.lastName].filter(Boolean).join(' ') || 'Your profile'}
            </h1>
            <p className="text-sm text-[var(--sazon-faint)] truncate">{user?.email}</p>
          </div>
        </div>

        {user?.role === 'coach' && (
          <Link to="/coach" className="block rounded-[24px] bg-[var(--sazon-burgundy)] text-white p-6">
            <span className="flex items-center gap-4">
              <ChefHat className="w-8 h-8 flex-shrink-0" />
              <span className="flex-1">
                <span className="block font-black text-[17px]">Coach panel</span>
                <span className="block text-sm text-white/80">Your recipes and the menu your clients see.</span>
              </span>
              <ChevronRight className="w-5 h-5" />
            </span>
          </Link>
        )}

        <section className={`${CARD} p-6 space-y-4`}>
          <div className="flex items-center gap-2">
            <Target className="w-5 h-5 text-[var(--sazon-gold)]" />
            <h2 className="flex-1 text-[17px] font-black text-[var(--sazon-espresso)]">My targets & meals</h2>
          </div>
          {sazonSetup?.targets ? (
            <>
              <MacroNumbers macros={sazonSetup.targets} />
              {counts && (
                <p className="text-sm text-[var(--sazon-muted)]">
                  {(Object.keys(counts) as SlotType[])
                    .filter((t) => counts[t] > 0)
                    .map((t) => `${counts[t]} ${SLOT_LABELS[t].toLowerCase()}${counts[t] > 1 ? 's' : ''}`)
                    .join(' · ')} a day
                </p>
              )}
            </>
          ) : (
            <p className="text-sm text-[var(--sazon-muted)]">No targets entered yet.</p>
          )}
          <Button variant="exotic" className="w-full" onClick={() => navigate('/onboarding?edit=1')}>
            Set up my day
          </Button>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" onClick={() => navigate('/onboarding?edit=1&step=1')}>Daily targets</Button>
            <Button variant="outline" onClick={() => navigate('/onboarding?edit=1&step=2')}>Meals per day</Button>
          </div>
        </section>

        <section className={`${CARD} divide-y divide-[var(--sazon-border-soft)] overflow-hidden`}>
          {rows.map(({ icon: Icon, label, body, to }) => (
            <Link key={to} to={to} className="flex items-center gap-4 p-5">
              <span className="w-11 h-11 rounded-full bg-[var(--sazon-taupe-soft)] flex items-center justify-center flex-shrink-0">
                <Icon className="w-5 h-5 text-[var(--sazon-burgundy)]" />
              </span>
              <span className="flex-1">
                <span className="block text-[15px] font-black text-[var(--sazon-espresso)]">{label}</span>
                <span className="block text-sm text-[var(--sazon-faint)]">{body}</span>
              </span>
              <ChevronRight className="w-5 h-5 text-[var(--sazon-faint)]" />
            </Link>
          ))}
        </section>
      </div>
    </div>
  );
}
