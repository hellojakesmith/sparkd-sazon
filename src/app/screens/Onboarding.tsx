import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { RefreshCw, Pencil, CheckCircle2, ChevronRight, Sparkles } from 'lucide-react';
import logo from '../../assets/logo.png';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { UserProfile } from '../data/mockData';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { toast } from 'sonner';
import { aiService, MacroRecommendation } from '../services/aiService';
import { apiClient } from '../services/api';
import { userSettingsService } from '../services/userSettingsService';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'motion/react';
import { spring } from '../lib/motion';
import { caloriesFromMacros } from '../lib/macros';

// ─── Helpers ──────────────────────────────────────────────────────────────────

const ACTIVITY_MULTIPLIERS: Record<string, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  'very-active': 1.9,
};

function estimateTDEE(
  heightCm: number,
  weightKg: number,
  age: number,
  gender: string,
  activityLevel: string
): number {
  const offset = gender === 'male' ? 5 : gender === 'female' ? -161 : -78;
  const bmr = 10 * weightKg + 6.25 * heightCm - 5 * age + offset;
  return Math.round(bmr * (ACTIVITY_MULTIPLIERS[activityLevel] ?? 1.55));
}

// ─── Component ────────────────────────────────────────────────────────────────

export function Onboarding() {
  const navigate = useNavigate();
  const { setUserProfile, setOnboardingComplete } = useApp();
  const { user } = useAuth();
  const { t } = useTranslation();

  const [step, setStep] = useState(1);
  const [unit, setUnit] = useState<'imperial' | 'metric'>('imperial');
  const [submitting, setSubmitting] = useState(false);
  const [calculating, setCalculating] = useState(false);
  const [calcError, setCalcError] = useState(false);
  const [recommendation, setRecommendation] = useState<MacroRecommendation | null>(null);
  const [editedRec, setEditedRec] = useState<MacroRecommendation | null>(null);
  const [editingMacros, setEditingMacros] = useState(false);

  const [formData, setFormData] = useState({
    // imperial
    heightFeet: '',
    heightInches: '',
    weightLbs: '',
    // metric
    heightCm: '',
    weightKg: '',
    // shared
    gender: 'male' as 'male' | 'female' | 'other',
    age: '',
    activityLevel: 'moderate' as UserProfile['activityLevel'],
    goal: 'maintain' as UserProfile['goal'],
  });

  const patch = (p: Partial<typeof formData>) => setFormData((d) => ({ ...d, ...p }));

  const toMetric = () => {
    if (unit === 'metric') {
      return {
        heightCm: parseFloat(formData.heightCm || '0'),
        weightKg: parseFloat(formData.weightKg || '0'),
      };
    }
    const totalInches =
      parseFloat(formData.heightFeet || '0') * 12 + parseFloat(formData.heightInches || '0');
    return {
      heightCm: totalInches * 2.54,
      weightKg: parseFloat(formData.weightLbs || '0') * 0.453592,
    };
  };

  const step1Valid =
    unit === 'imperial'
      ? formData.heightFeet && formData.heightInches && formData.weightLbs && formData.age
      : formData.heightCm && formData.weightKg && formData.age;

  // ── Deficit/surplus context ──────────────────────────────────────────────────
  const getDeficitContext = () => {
    if (!editedRec) return null;
    const { heightCm, weightKg } = toMetric();
    const tdee = estimateTDEE(
      heightCm,
      weightKg,
      parseInt(formData.age || '0'),
      formData.gender,
      formData.activityLevel
    );
    const diff = editedRec.dailyCalories - tdee;
    if (Math.abs(diff) < 50) return { label: t('onboarding.atMaintenance'), type: 'neutral' as const };
    if (diff < 0)
      return { label: `~${Math.abs(diff)} ${t('onboarding.caloricDeficit')}`, type: 'deficit' as const };
    return { label: `~${diff} ${t('onboarding.caloricSurplus')}`, type: 'surplus' as const };
  };

  // ── Handlers ─────────────────────────────────────────────────────────────────
  const handleCalculate = async () => {
    setCalculating(true);
    setCalcError(false);
    try {
      const { heightCm, weightKg } = toMetric();
      const rec = await aiService.calculateMacros({
        heightCm,
        weightKg,
        age: parseInt(formData.age),
        gender: formData.gender,
        activityLevel: formData.activityLevel,
        goal: formData.goal,
        dietaryPreference: user?.dietaryPreference,
      });
      setRecommendation(rec);
      setEditedRec({ ...rec, macros: { ...rec.macros } });
      setStep(3);
    } catch {
      setCalcError(true);
    } finally {
      setCalculating(false);
    }
  };

  const handleSubmit = async () => {
    if (submitting || !editedRec) return;
    setSubmitting(true);
    try {
      const { heightCm, weightKg } = toMetric();
      const dailyCalories = caloriesFromMacros(
        editedRec.macros.protein,
        editedRec.macros.carbs,
        editedRec.macros.fat,
      );
      const response = await apiClient.post('/ai/macros', {
        height: heightCm,
        weight: weightKg,
        age: parseInt(formData.age),
        gender: formData.gender,
        activityLevel: formData.activityLevel,
        goal: formData.goal,
        dailyCalories,
        macros: {
          ...editedRec.macros,
          fiber: editedRec.macros.fiber ?? 0,
        },
      });

      if (!response.success) throw new Error();

      await setUserProfile({
        height: heightCm,
        weight: weightKg,
        age: parseInt(formData.age),
        gender: formData.gender,
        activityLevel: formData.activityLevel,
        goal: formData.goal,
        dailyCalories,
        macros: {
          ...editedRec.macros,
          fiber: editedRec.macros.fiber ?? 0,
        },
        dietaryPreference: (user?.dietaryPreference as UserProfile['dietaryPreference']) ?? 'no_restrictions',
      });

      setOnboardingComplete(true);
      // Persist the unit preference chosen during onboarding
      userSettingsService.updateSettings({ units: unit }).catch(() => {});
      setStep(4);
    } catch {
      toast.error(t('onboarding.errorProfile'));
    } finally {
      setSubmitting(false);
    }
  };

  const activityOptions = [
    { value: 'sedentary', label: t('onboarding.sedentary'), desc: t('onboarding.sedentarySub') },
    { value: 'light', label: t('onboarding.light'), desc: t('onboarding.lightSub') },
    { value: 'moderate', label: t('onboarding.moderate'), desc: t('onboarding.moderateSub') },
    { value: 'active', label: t('onboarding.active'), desc: t('onboarding.activeSub') },
    { value: 'very-active', label: t('onboarding.veryActive'), desc: t('onboarding.veryActiveSub') },
  ];

  const goalOptions = [
    { value: 'lose', label: t('onboarding.loseFat') },
    { value: 'maintain', label: t('onboarding.maintain') },
    { value: 'build', label: t('onboarding.buildMuscle') },
  ];

  const deficitCtx = step === 3 ? getDeficitContext() : null;

  // ── Step progress indicator ───────────────────────────────────────────────────
  const visibleSteps = [1, 2, 3] as const;

  return (
    <div className="min-h-screen bg-white text-gray-900 flex flex-col">
      <div className="flex-1 max-w-sm md:max-w-[640px] mx-auto w-full px-6 py-8">

        {/* Header (hidden on celebration step) */}
        {step < 4 && (
          <div className="mb-6">
            <div className="flex items-center gap-2 mb-4">
              <img src={logo} alt="Nutra Vida" className="w-10 h-10 rounded-xl" />
              <h1 className="text-2xl font-bold">{t('common.appName')}</h1>
            </div>

            {/* Step dots */}
            <div className="flex items-center gap-2 mb-3">
              {visibleSteps.map((s, i) => (
                <div key={s} className="flex items-center gap-2 flex-1">
                  <div
                    className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 transition-colors ${
                      step > s
                        ? 'bg-[#2F5D50] text-white'
                        : step === s
                        ? 'bg-[#2F5D50] text-white ring-2 ring-[#2F5D50]/30'
                        : 'bg-[#EDE6DF] text-gray-400'
                    }`}
                  >
                    {step > s ? <CheckCircle2 className="w-3.5 h-3.5" /> : s}
                  </div>
                  {i < visibleSteps.length - 1 && (
                    <div
                      className={`flex-1 h-0.5 rounded-full transition-colors ${
                        step > s ? 'bg-[#2F5D50]' : 'bg-[#EDE6DF]'
                      }`}
                    />
                  )}
                </div>
              ))}
            </div>

            <p className="text-gray-500 text-sm">
              {step === 1 && t('onboarding.step1Title')}
              {step === 2 && t('onboarding.step2Title')}
              {step === 3 && t('onboarding.step3Title')}
            </p>
          </div>
        )}

        <AnimatePresence mode="wait">

          {/* ── Step 1: Basic Info ─────────────────────────────────────────── */}
          {step === 1 && (
            <motion.div
              key="step1"
              initial={{ opacity: 0, x: 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -24 }}
              transition={{ duration: 0.2 }}
              className="space-y-5"
            >
              {/* Unit toggle */}
              <div className="flex items-center gap-1 bg-[#EDE6DF] rounded-[14px] p-1 w-fit">
                {(['imperial', 'metric'] as const).map((u) => (
                  <button
                    key={u}
                    onClick={() => setUnit(u)}
                    className={`px-4 py-1.5 rounded-[10px] text-sm font-semibold transition-all ${
                      unit === u
                        ? 'bg-white text-gray-900'
                        : 'text-gray-500 hover:text-gray-700'
                    }`}
                  >
                    {u === 'imperial' ? t('onboarding.imperial') : t('onboarding.metric')}
                  </button>
                ))}
              </div>

              {/* Height inputs */}
              {unit === 'imperial' ? (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label htmlFor="heightFeet" className="text-gray-700 mb-2 block text-xs uppercase tracking-wide">
                      {t('onboarding.heightFt')}
                    </Label>
                    <Input
                      id="heightFeet"
                      type="number"
                      value={formData.heightFeet}
                      onChange={(e) => patch({ heightFeet: e.target.value })}
                      className="bg-white border-[#EDE6DF] text-gray-900 text-lg h-14 rounded-[16px]"
                      placeholder="5"
                    />
                  </div>
                  <div>
                    <Label htmlFor="heightInches" className="text-gray-700 mb-2 block text-xs uppercase tracking-wide">
                      {t('onboarding.heightIn')}
                    </Label>
                    <Input
                      id="heightInches"
                      type="number"
                      value={formData.heightInches}
                      onChange={(e) => patch({ heightInches: e.target.value })}
                      className="bg-white border-[#EDE6DF] text-gray-900 text-lg h-14 rounded-[16px]"
                      placeholder="10"
                    />
                  </div>
                </div>
              ) : (
                <div>
                  <Label htmlFor="heightCm" className="text-gray-700 mb-2 block text-xs uppercase tracking-wide">
                    {t('onboarding.heightCm')}
                  </Label>
                  <Input
                    id="heightCm"
                    type="number"
                    value={formData.heightCm}
                    onChange={(e) => patch({ heightCm: e.target.value })}
                    className="bg-white border-[#EDE6DF] text-gray-900 text-lg h-14 rounded-[16px]"
                    placeholder="178"
                  />
                </div>
              )}

              {/* Weight */}
              <div>
                <Label htmlFor="weight" className="text-gray-700 mb-2 block text-xs uppercase tracking-wide">
                  {unit === 'imperial' ? t('onboarding.weight') : t('onboarding.weightKg')}
                </Label>
                <Input
                  id="weight"
                  type="number"
                  value={unit === 'imperial' ? formData.weightLbs : formData.weightKg}
                  onChange={(e) =>
                    unit === 'imperial' ? patch({ weightLbs: e.target.value }) : patch({ weightKg: e.target.value })
                  }
                  className="bg-white border-[#EDE6DF] text-gray-900 text-lg h-14 rounded-[16px]"
                  placeholder={unit === 'imperial' ? '165' : '75'}
                />
              </div>

              {/* Age */}
              <div>
                <Label htmlFor="age" className="text-gray-700 mb-2 block text-xs uppercase tracking-wide">
                  {t('onboarding.age')}
                </Label>
                <Input
                  id="age"
                  type="number"
                  value={formData.age}
                  onChange={(e) => patch({ age: e.target.value })}
                  className="bg-white border-[#EDE6DF] text-gray-900 text-lg h-14 rounded-[16px]"
                  placeholder="30"
                />
              </div>

              {/* Gender */}
              <div>
                <Label className="text-gray-700 mb-3 block text-xs uppercase tracking-wide">
                  {t('onboarding.gender')}
                </Label>
                <div className="grid grid-cols-3 gap-3">
                  {(['male', 'female', 'other'] as const).map((g) => (
                    <button
                      key={g}
                      onClick={() => patch({ gender: g })}
                      className={`py-3 rounded-[20px] font-medium transition-all ${
                        formData.gender === g
                          ? 'bg-[#2F5D50] text-white'
                          : 'bg-[#F5F5F5] text-gray-900 hover:bg-[#EDE6DF] border border-[#EDE6DF]'
                      }`}
                    >
                      {t(`common.${g}` as any)}
                    </button>
                  ))}
                </div>
              </div>

              <Button
                onClick={() => setStep(2)}
                className="w-full h-14 bg-[#2F5D50] hover:bg-[#1F3D35] text-white font-bold text-lg rounded-[20px]"
                disabled={!step1Valid}
              >
                {t('onboarding.continue')}
              </Button>
            </motion.div>
          )}

          {/* ── Step 2: Activity & Goals ───────────────────────────────────── */}
          {step === 2 && (
            <motion.div
              key="step2"
              initial={{ opacity: 0, x: 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -24 }}
              transition={{ duration: 0.2 }}
              className="space-y-6"
            >
              {/* Activity level */}
              <div>
                <Label className="text-gray-700 mb-3 block text-xs uppercase tracking-wide">
                  {t('onboarding.activityLevel')}
                </Label>
                <div className="space-y-2">
                  {activityOptions.map((activity) => (
                    <button
                      key={activity.value}
                      onClick={() => patch({ activityLevel: activity.value as UserProfile['activityLevel'] })}
                      className={`w-full p-4 rounded-[20px] text-left transition-all ${
                        formData.activityLevel === activity.value
                          ? 'bg-[#2F5D50] text-white'
                          : 'bg-[#F5F5F5] text-gray-900 hover:bg-[#EDE6DF] border border-[#EDE6DF]'
                      }`}
                    >
                      <div className="font-semibold mb-0.5">{activity.label}</div>
                      <div className={`text-sm ${formData.activityLevel === activity.value ? 'text-white/80' : 'text-gray-500'}`}>
                        {activity.desc}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Goal */}
              <div>
                <Label className="text-gray-700 mb-3 block text-xs uppercase tracking-wide">
                  {t('onboarding.goal')}
                </Label>
                <div className="grid grid-cols-3 gap-3">
                  {goalOptions.map((goal) => (
                    <button
                      key={goal.value}
                      onClick={() => patch({ goal: goal.value as UserProfile['goal'] })}
                      className={`py-3 rounded-[20px] font-medium transition-all text-sm ${
                        formData.goal === goal.value
                          ? 'bg-[#2F5D50] text-white'
                          : 'bg-[#F5F5F5] text-gray-900 hover:bg-[#EDE6DF] border border-[#EDE6DF]'
                      }`}
                    >
                      {goal.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Error / retry */}
              {calcError && (
                <div className="bg-red-50 border border-red-200 rounded-[16px] p-4 flex items-center gap-3">
                  <div className="flex-1">
                    <p className="text-sm font-semibold text-red-800">{t('onboarding.calcFailed')}</p>
                    <p className="text-xs text-red-600 mt-0.5">{t('onboarding.calcFailedHint')}</p>
                  </div>
                  <button
                    onClick={handleCalculate}
                    disabled={calculating}
                    className="flex items-center gap-1.5 text-sm font-semibold text-red-700 hover:text-red-900"
                  >
                    <RefreshCw className={`w-4 h-4 ${calculating ? 'animate-spin' : ''}`} />
                    {t('onboarding.tryAgain')}
                  </button>
                </div>
              )}

              <div className="flex gap-3">
                <Button
                  onClick={() => setStep(1)}
                  variant="outline"
                  className="flex-1 h-14 border-[#EDE6DF] text-gray-900 hover:bg-[#F5F5F5] rounded-[20px]"
                >
                  {t('common.back')}
                </Button>
                <Button
                  onClick={handleCalculate}
                  disabled={calculating}
                  className="flex-1 h-14 bg-[#2F5D50] hover:bg-[#1F3D35] text-white font-bold rounded-[20px]"
                >
                  {calculating ? (
                    <span className="flex items-center gap-2">
                      <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      {t('onboarding.analysing')}
                    </span>
                  ) : (
                    t('onboarding.calculate')
                  )}
                </Button>
              </div>
            </motion.div>
          )}

          {/* ── Step 3: Results ────────────────────────────────────────────── */}
          {step === 3 && editedRec && (
            <motion.div
              key="step3"
              initial={{ opacity: 0, x: 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -24 }}
              transition={{ duration: 0.2 }}
              className="space-y-5"
            >
              {/* Coach explanation */}
              <div className="bg-[#F2F7F5] rounded-[24px] p-5 border border-[#E0EDE9]">
                <div className="flex items-center gap-2 mb-3">
                  <Sparkles className="w-4 h-4 text-[#2F5D50]" />
                  <h3 className="font-semibold text-gray-900 text-sm">{t('onboarding.yourCoachSays')}</h3>
                </div>
                <p className="text-gray-700 text-sm leading-relaxed">{recommendation?.explanation}</p>
              </div>

              {/* Sources & Disclaimer — prominently displayed per App Store Guideline 1.4.1 */}
              <div className="bg-white rounded-[24px] p-5 border-2 border-[#2F5D50]/20 shadow-sm">
                <div className="flex items-center gap-2 mb-3">
                  <svg className="w-5 h-5 text-[#2F5D50]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
                    <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
                  </svg>
                  <h3 className="font-bold text-gray-900 text-sm">Sources & Scientific References</h3>
                </div>
                <p className="text-xs text-gray-600 mb-3">
                  Your targets are calculated using peer-reviewed formulas and USDA nutrition data:
                </p>
                {recommendation?.sources && recommendation.sources.length > 0 ? (
                  <ul className="space-y-2 mb-3">
                    {recommendation.sources.map((s, i) => (
                      <li key={i} className="text-xs leading-relaxed">
                        <a href={s.url} target="_blank" rel="noopener noreferrer"
                           className="text-[#2F5D50] font-semibold hover:underline">
                          {s.label}
                        </a>
                        <span className="text-gray-500"> — {s.ref}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <ul className="space-y-2 mb-3 text-xs leading-relaxed">
                    <li>
                      <a href="https://pubmed.ncbi.nlm.nih.gov/2305711/" target="_blank" rel="noopener noreferrer" className="text-[#2F5D50] font-semibold hover:underline">
                        Mifflin-St Jeor Equation
                      </a>
                      <span className="text-gray-500"> — Mifflin MD et al. Am J Clin Nutr. 1990;51(2):241-247</span>
                    </li>
                    <li>
                      <a href="https://pubmed.ncbi.nlm.nih.gov/28642676/" target="_blank" rel="noopener noreferrer" className="text-[#2F5D50] font-semibold hover:underline">
                        ISSN Protein Guidelines
                      </a>
                      <span className="text-gray-500"> — Jäger R et al. J Int Soc Sports Nutr. 2017;14:20</span>
                    </li>
                    <li>
                      <a href="https://fdc.nal.usda.gov/" target="_blank" rel="noopener noreferrer" className="text-[#2F5D50] font-semibold hover:underline">
                        USDA FoodData Central
                      </a>
                      <span className="text-gray-500"> — U.S. Department of Agriculture</span>
                    </li>
                  </ul>
                )}
                <div className="bg-amber-50 border border-amber-200 rounded-[12px] p-3">
                  <p className="text-xs text-amber-900 leading-relaxed">
                    <span className="font-bold">Medical Disclaimer:</span> This is general nutrition information for wellness purposes only and does not constitute medical, clinical, or dietary advice. Consult a healthcare provider or registered dietitian for personalized guidance.
                  </p>
                </div>
              </div>

              {/* Deficit/surplus banner */}
              {deficitCtx && (
                <div
                  className={`flex items-center justify-between px-4 py-3 rounded-[16px] border text-sm font-semibold ${
                    deficitCtx.type === 'deficit'
                      ? 'bg-blue-50 border-blue-200 text-blue-800'
                      : deficitCtx.type === 'surplus'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-gray-50 border-gray-200 text-gray-700'
                  }`}
                >
                  <span>{t('onboarding.forYourGoal')}</span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                      deficitCtx.type === 'deficit'
                        ? 'bg-blue-100 text-blue-900'
                        : deficitCtx.type === 'surplus'
                        ? 'bg-emerald-100 text-emerald-900'
                        : 'bg-gray-100 text-gray-800'
                    }`}
                  >
                    {deficitCtx.label}
                  </span>
                </div>
              )}

              {/* Daily targets card */}
              <div className="bg-white rounded-[24px] p-5 border border-[#EDE6DF]">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-xs text-gray-500 uppercase tracking-wide">
                    {t('onboarding.dailyTargets')}
                  </h3>
                  <button
                    onClick={() => setEditingMacros((v) => !v)}
                    className="flex items-center gap-1.5 text-xs font-semibold text-[#2F5D50] hover:text-[#1F3D35]"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    {editingMacros ? t('onboarding.doneEditing') : t('onboarding.editTargets')}
                  </button>
                </div>

                <div className="space-y-4">
                  {/* Calories — always derived from macros (4·P + 4·C + 9·F) */}
                  {(() => {
                    const derivedCalories = caloriesFromMacros(
                      editedRec.macros.protein,
                      editedRec.macros.carbs,
                      editedRec.macros.fat,
                    );
                    return (
                      <div className="flex items-center justify-between">
                        <div>
                          <span className="text-gray-700 text-sm">{t('common.calories')}</span>
                          {editingMacros && (
                            <p className="text-[10px] text-gray-400 mt-0.5">
                              4·P + 4·C + 9·F
                            </p>
                          )}
                        </div>
                        <div className="flex items-baseline gap-1">
                          <span className="text-3xl font-bold text-gray-900">{derivedCalories}</span>
                          <span className="text-gray-500 text-sm">kcal</span>
                        </div>
                      </div>
                    );
                  })()}

                  <div className="h-px bg-[#EDE6DF]" />

                  {/* Protein */}
                  <div className="flex items-center justify-between">
                    <span className="text-gray-700 text-sm">{t('common.protein')}</span>
                    {editingMacros ? (
                      <div className="flex items-baseline gap-1">
                        <Input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          value={editedRec.macros.protein}
                          onChange={(e) =>
                            setEditedRec((r) =>
                              r && { ...r, macros: { ...r.macros, protein: Math.max(0, parseInt(e.target.value) || 0) } }
                            )
                          }
                          className="w-20 h-9 text-right text-base font-bold bg-white border-[#EDE6DF] rounded-[10px] px-2"
                        />
                        <span className="text-gray-500 text-sm">g</span>
                      </div>
                    ) : (
                      <div className="flex items-baseline gap-1">
                        <span className="text-2xl font-bold text-[#2F5D50]">{editedRec.macros.protein}</span>
                        <span className="text-gray-500 text-sm">g</span>
                      </div>
                    )}
                  </div>

                  {/* Carbs */}
                  <div className="flex items-center justify-between">
                    <span className="text-gray-700 text-sm">{t('common.carbs')}</span>
                    {editingMacros ? (
                      <div className="flex items-baseline gap-1">
                        <Input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          value={editedRec.macros.carbs}
                          onChange={(e) =>
                            setEditedRec((r) =>
                              r && { ...r, macros: { ...r.macros, carbs: Math.max(0, parseInt(e.target.value) || 0) } }
                            )
                          }
                          className="w-20 h-9 text-right text-base font-bold bg-white border-[#EDE6DF] rounded-[10px] px-2"
                        />
                        <span className="text-gray-500 text-sm">g</span>
                      </div>
                    ) : (
                      <div className="flex items-baseline gap-1">
                        <span className="text-2xl font-bold text-[#B06A4E]">{editedRec.macros.carbs}</span>
                        <span className="text-gray-500 text-sm">g</span>
                      </div>
                    )}
                  </div>

                  {/* Fat */}
                  <div className="flex items-center justify-between">
                    <span className="text-gray-700 text-sm">{t('common.fat')}</span>
                    {editingMacros ? (
                      <div className="flex items-baseline gap-1">
                        <Input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          value={editedRec.macros.fat}
                          onChange={(e) =>
                            setEditedRec((r) =>
                              r && { ...r, macros: { ...r.macros, fat: Math.max(0, parseInt(e.target.value) || 0) } }
                            )
                          }
                          className="w-20 h-9 text-right text-base font-bold bg-white border-[#EDE6DF] rounded-[10px] px-2"
                        />
                        <span className="text-gray-500 text-sm">g</span>
                      </div>
                    ) : (
                      <div className="flex items-baseline gap-1">
                        <span className="text-2xl font-bold text-[#8A9A5B]">{editedRec.macros.fat}</span>
                        <span className="text-gray-500 text-sm">g</span>
                      </div>
                    )}
                  </div>

                  {/* Fiber */}
                  <div className="flex items-center justify-between">
                    <span className="text-gray-700 text-sm">{t('common.fiber')}</span>
                    {editingMacros ? (
                      <div className="flex items-baseline gap-1">
                        <Input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          value={editedRec.macros.fiber ?? 0}
                          onChange={(e) =>
                            setEditedRec((r) =>
                              r && { ...r, macros: { ...r.macros, fiber: Math.max(0, parseInt(e.target.value) || 0) } }
                            )
                          }
                          className="w-20 h-9 text-right text-base font-bold bg-white border-[#EDE6DF] rounded-[10px] px-2"
                        />
                        <span className="text-gray-500 text-sm">g</span>
                      </div>
                    ) : (
                      <div className="flex items-baseline gap-1">
                        <span className="text-2xl font-bold text-[#8A6B3F]">{editedRec.macros.fiber ?? 0}</span>
                        <span className="text-gray-500 text-sm">g</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex gap-3">
                <Button
                  onClick={() => { setStep(2); setRecommendation(null); setEditedRec(null); setCalcError(false); }}
                  variant="outline"
                  className="flex-1 h-14 border-[#EDE6DF] text-gray-900 hover:bg-[#F5F5F5] rounded-[20px]"
                >
                  {t('common.back')}
                </Button>
                <Button
                  onClick={handleSubmit}
                  disabled={submitting}
                  className="flex-1 h-14 bg-[#2F5D50] hover:bg-[#1F3D35] text-white font-bold rounded-[20px]"
                >
                  {submitting ? (
                    <span className="flex items-center gap-2">
                      <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      {t('onboarding.saving')}
                    </span>
                  ) : (
                    t('onboarding.startTracking')
                  )}
                </Button>
              </div>
            </motion.div>
          )}

          {/* ── Step 4: Celebration ────────────────────────────────────────── */}
          {step === 4 && editedRec && (
            <motion.div
              key="step4"
              initial={{ opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.35, ease: 'easeOut' }}
              className="flex flex-col items-center text-center gap-6 pt-4"
            >
              {/* Icon */}
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ delay: 0.15, ...spring.bouncy }}
                className="w-20 h-20 rounded-2xl overflow-hidden flex items-center justify-center"
              >
                <img src={logo} alt="Nutra Vida" className="w-20 h-20" />
              </motion.div>

              {/* Heading */}
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.3 }}
              >
                <h2 className="text-3xl font-bold text-gray-900 mb-2">{t('onboarding.welcomeTitle')}</h2>
                <p className="text-gray-500 text-sm leading-relaxed">{t('onboarding.welcomeSubtitle')}</p>
              </motion.div>

              {/* Stats summary */}
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.45 }}
                className="w-full bg-white rounded-[24px] border border-[#EDE6DF] p-5"
              >
                <p className="text-xs text-gray-500 uppercase tracking-wide mb-4">
                  {t('onboarding.yourPlan')}
                </p>
                <div className="flex items-baseline justify-center gap-1 mb-4">
                  <span className="text-4xl font-bold text-gray-900">{editedRec.dailyCalories}</span>
                  <span className="text-gray-500">kcal / day</span>
                </div>
                <div className="grid grid-cols-4 gap-3">
                  {[
                    { label: t('common.protein'), value: editedRec.macros.protein, color: 'text-[#2F5D50]' },
                    { label: t('common.carbs'), value: editedRec.macros.carbs, color: 'text-[#B06A4E]' },
                    { label: t('common.fat'), value: editedRec.macros.fat, color: 'text-[#8A9A5B]' },
                    { label: t('common.fiber'), value: editedRec.macros.fiber ?? 0, color: 'text-[#8A6B3F]' },
                  ].map(({ label, value, color }) => (
                    <div key={label} className="bg-white rounded-[14px] border border-[#EDE6DF] p-3 text-center">
                      <p className={`text-xl font-bold ${color}`}>{value}g</p>
                      <p className="text-xs text-gray-500 mt-0.5">{label}</p>
                    </div>
                  ))}
                </div>
              </motion.div>

              {/* CTA */}
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.6 }}
                className="w-full"
              >
                <Button
                  onClick={() => navigate('/')}
                  className="w-full h-14 bg-[#2F5D50] hover:bg-[#1F3D35] text-white font-bold text-lg rounded-[20px]"
                >
                  <span className="flex items-center gap-2">
                    {t('onboarding.startTracking')}
                    <ChevronRight className="w-5 h-5" />
                  </span>
                </Button>
                <p className="text-xs text-gray-400 mt-3">{t('onboarding.welcomeHint')}</p>
              </motion.div>
            </motion.div>
          )}

        </AnimatePresence>
      </div>
    </div>
  );
}
