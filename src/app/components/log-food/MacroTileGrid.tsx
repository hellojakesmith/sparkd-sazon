import { animate, motion } from 'motion/react';
import { spring, tap, useMotionPreferences } from '../../lib/motion';
import { useEffect, useRef, useState } from 'react';

type MacroKey = 'calories' | 'protein' | 'carbs' | 'fat' | 'fiber';
type MacroValues = Record<MacroKey, number>;
type EnergyState = 'under' | 'onTrack' | 'over';

const MEAL_MACRO_TILES = [
  {
    key: 'calories',
    label: 'Cal',
    unit: 'kcal',
    bg: 'bg-[var(--sazon-espresso)]',
    valueColor: 'text-white',
    labelColor: 'text-white/60',
  },
  {
    key: 'protein',
    label: 'Protein',
    unit: 'g',
    bg: 'bg-[var(--sazon-taupe-soft)]',
    valueColor: 'text-[var(--sazon-burgundy)]',
    labelColor: 'text-[var(--sazon-burgundy)]/70',
  },
  {
    key: 'carbs',
    label: 'Carbs',
    unit: 'g',
    bg: 'bg-[var(--sazon-blush)]',
    valueColor: 'text-[var(--sazon-gold)]',
    labelColor: 'text-[var(--sazon-gold)]/70',
  },
  {
    key: 'fat',
    label: 'Fat',
    unit: 'g',
    bg: 'bg-[var(--sazon-taupe-soft)]',
    valueColor: 'text-[var(--sazon-tan)]',
    labelColor: 'text-[var(--sazon-tan)]/80',
  },
  {
    key: 'fiber',
    label: 'Fiber',
    unit: 'g',
    bg: 'bg-[var(--sazon-blush)]',
    valueColor: 'text-[var(--sazon-gold-deep)]',
    labelColor: 'text-[var(--sazon-gold-deep)]/80',
  },
] as const;

function getMacroEnergyState(value: number, target?: number): EnergyState {
  if (typeof target !== 'number' || target <= 0) return 'under';
  const ratio = value / target;
  if (ratio > 1.05) return 'over';
  if (ratio >= 0.88) return 'onTrack';
  return 'under';
}

const ENERGY_ACCENTS: Record<EnergyState, string> = {
  under: 'ring-[var(--sazon-burgundy)]/20',
  onTrack: 'ring-[#4E8F68]/35',
  over: 'ring-[#C4845A]/30',
};

export function MacroTileGrid({
  values,
  targets,
  emphasizeMacroKey,
}: {
  values: MacroValues;
  targets?: Partial<MacroValues>;
  emphasizeMacroKey?: MacroKey | null;
}) {
  const { reduceMotion: shouldReduceMotion } = useMotionPreferences();
  const [animatedValues, setAnimatedValues] = useState<MacroValues>(values);
  const previousValuesRef = useRef<MacroValues>(values);

  useEffect(() => {
    if (shouldReduceMotion) {
      setAnimatedValues(values);
      previousValuesRef.current = values;
      return;
    }

    const controls = (Object.keys(values) as MacroKey[]).map((key) =>
      animate(previousValuesRef.current[key], values[key], {
        duration: 0.38,
        ease: 'easeOut',
        onUpdate: (latest) => {
          setAnimatedValues((prev) => ({ ...prev, [key]: latest }));
        },
      }),
    );

    previousValuesRef.current = values;
    return () => controls.forEach((control) => control.stop());
  }, [values, shouldReduceMotion]);

  return (
    <div className="grid grid-cols-5 gap-2">
      {MEAL_MACRO_TILES.map((macro, i) => {
        const state = getMacroEnergyState(values[macro.key], targets?.[macro.key]);

        return (
          <motion.div
            key={macro.label}
            initial={shouldReduceMotion ? false : { opacity: 0, y: 12, scale: 0.94 }}
            animate={
              emphasizeMacroKey === macro.key && !shouldReduceMotion
                ? {
                    opacity: 1,
                    y: 0,
                    scale: [1, 1.04, 1],
                    boxShadow: [
                      '0 0 0 rgba(0,0,0,0)',
                      '0 10px 24px rgb(var(--sazon-burgundy-rgb)/0.14)',
                      '0 0 0 rgba(0,0,0,0)',
                    ],
                  }
                : {
                    opacity: 1,
                    y: 0,
                    scale: 1,
                    boxShadow: '0 0 0 rgba(0,0,0,0)',
                  }
            }
            transition={
              emphasizeMacroKey === macro.key
                ? { duration: 0.48, ease: 'easeOut' }
                : {
                    ...spring.snappy,
                    delay: shouldReduceMotion ? 0 : i * 0.05,
                  }
            }
            whileTap={shouldReduceMotion ? undefined : tap.card}
            className={`${macro.bg} rounded-[16px] px-2 py-3 ring-1 ${ENERGY_ACCENTS[state]} shadow-[inset_0_1px_0_rgba(255,255,255,0.35)]`}
          >
            <div className="flex items-end justify-center gap-0.5">
              <span className={`text-[20px] leading-none font-black ${macro.valueColor}`}>
                {Math.round(animatedValues[macro.key])}
              </span>
              <span className={`text-[9px] font-bold mb-0.5 ${macro.labelColor}`}>{macro.unit}</span>
            </div>

            <p className={`mt-1.5 text-center text-[9px] font-black uppercase tracking-widest ${macro.labelColor}`}>
              {macro.label}
            </p>
          </motion.div>
        );
      })}
    </div>
  );
}
