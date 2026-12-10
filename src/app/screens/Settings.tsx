import { useState, useEffect, useRef } from 'react';
import {
  ArrowLeft,
  User,
  Lock,
  ScanFace,
  Fingerprint,
  Bell,
  Scale,
  Target,
  LogOut,
  ChevronRight,
  Eye,
  EyeOff,
  Check,
  Ruler,
  CreditCard,
  Utensils,
  Camera,
  Copy,
  TrendingUp,
  Trash2,
  Instagram,
  Facebook,
  Music2,
  Share2,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useApp } from '../context/AppContext';
import { authService } from '../services/authService';
import { Input } from '../components/ui/input';
import { Button } from '../components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '../components/ui/dialog';
import { toast } from 'sonner';
import { profileService } from '../services/profileService';
import { userSettingsService, UserSettings } from '../services/userSettingsService';
import { UserProfile } from '../types';
import { formatHeight, formatWeight, cmToFtIn, ftInToCm, kgToLbs, lbsToKg } from '../utils/units';
import { motion } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { spring, tap, staggerContainer as staggerContainerFactory } from '../lib/motion';
import { caloriesFromMacros } from '../lib/macros';
import { subscriptionService } from '../services/subscriptionService';
import { PAYWALL_ENABLED } from '../lib/paywall';

const staggerContainer = staggerContainerFactory(0.06);

const fadeUp = {
  hidden: { opacity: 0, y: 16 },
  visible: {
    opacity: 1,
    y: 0,
    transition: spring.snappy,
  },
};

function SectionHeader({ icon: Icon, title }: { icon: React.ElementType; title: string }) {
  return (
    <div className="flex items-center gap-2 mb-3">
      <Icon className="w-4 h-4 text-[var(--sazon-burgundy)]" />
      <h2 className="text-xs font-semibold text-gray-500 uppercase tracking-widest">{title}</h2>
    </div>
  );
}

function SettingsCard({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      whileHover={{ y: -2 }}
      transition={spring.snappy}
      className="bg-white rounded-[20px] border border-[var(--sazon-border)] overflow-hidden shadow-[0_10px_24px_rgba(26,26,26,0.05)]"
    >
      {children}
    </motion.div>
  );
}

function SettingsRow({
  label,
  value,
  onPress,
  last = false,
}: {
  label: string;
  value?: string;
  onPress?: () => void;
  last?: boolean;
}) {
  return (
    <motion.button
      whileTap={onPress ? tap.subtle : undefined}
      transition={spring.snappy}
      onClick={onPress}
      disabled={!onPress}
      className={`w-full flex items-center justify-between px-5 py-4 text-left transition-colors ${
        onPress ? 'hover:bg-[var(--sazon-surface)] active:bg-[var(--sazon-border)]' : 'cursor-default'
      } ${!last ? 'border-b border-[var(--sazon-border)]' : ''}`}
    >
      <span className="text-gray-900 text-sm font-medium">{label}</span>
      <div className="flex items-center gap-2">
        {value && <span className="text-gray-500 text-sm">{value}</span>}
        {onPress && <ChevronRight className="w-4 h-4 text-gray-400" />}
      </div>
    </motion.button>
  );
}

function Toggle({
  enabled,
  onToggle,
  label,
  last = false,
}: {
  enabled: boolean;
  onToggle: () => void;
  label: string;
  last?: boolean;
}) {
  return (
    <div
      className={`flex items-center justify-between px-5 py-4 ${
        !last ? 'border-b border-[var(--sazon-border)]' : ''
      }`}
    >
      <span className="text-gray-900 text-sm font-medium">{label}</span>
      <motion.button
        whileTap={tap.button}
        animate={{
          backgroundColor: enabled ? 'var(--sazon-burgundy)' : 'var(--sazon-border)',
        }}
        transition={{ duration: 0.2 }}
        onClick={onToggle}
        className="relative inline-flex h-6 w-11 items-center rounded-full focus:outline-none"
      >
        <motion.span
          animate={{ x: enabled ? 20 : 0 }}
          transition={spring.snappy}
          className="inline-block h-4 w-4 rounded-full bg-white shadow ml-1"
        />
      </motion.button>
    </div>
  );
}

export function Settings() {
  const navigate = useNavigate();
  const { user, logout, refreshUser } = useAuth();
  const { userProfile, setUserProfile, units, updateUnits } = useApp();
  const { t } = useTranslation();

  const [appSettings, setAppSettings] = useState<UserSettings>({
    units: 'metric',
    theme: 'system',
    language: 'en',
    notifications: { email: true, push: true, mealReminders: false },
    privacy: { shareData: false },
  });
  const [settingsLoading, setSettingsLoading] = useState(true);

  const [editingProfile, setEditingProfile] = useState(false);
  const [profileDraft, setProfileDraft] = useState<Partial<UserProfile>>({});
  const [savingProfile, setSavingProfile] = useState(false);
  const [impFt, setImpFt] = useState(0);
  const [impIn, setImpIn] = useState(0);
  const [impLbs, setImpLbs] = useState(0);
  const [savingDietaryPref, setSavingDietaryPref] = useState(false);
  const [savingMealPreferences, setSavingMealPreferences] = useState(false);

  const [editingMacros, setEditingMacros] = useState(false);
  const [macrosDraft, setMacrosDraft] = useState({
    dailyCalories: 0,
    protein: 0,
    carbs: 0,
    fat: 0,
    fiber: 0,
  });
  const [savingMacros, setSavingMacros] = useState(false);

  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [passwordForm, setPasswordForm] = useState({
    current: '',
    next: '',
    confirm: '',
  });
  const [showPasswords, setShowPasswords] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordErrors, setPasswordErrors] = useState<{ current?: string; newPassword?: string; confirm?: string }>({});
  const [showDeleteWarning, setShowDeleteWarning] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [copiedHandle, setCopiedHandle] = useState(false);
  const [usernameDraft, setUsernameDraft] = useState(user?.username ?? '');
  const [savingUsername, setSavingUsername] = useState(false);
  const [socialDraft, setSocialDraft] = useState({
    instagram: user?.socialLinks?.instagram ?? '',
    tiktok:    user?.socialLinks?.tiktok    ?? '',
    facebook:  user?.socialLinks?.facebook  ?? '',
  });
  const [savingSocial, setSavingSocial] = useState(false);

  useEffect(() => {
    setSocialDraft({
      instagram: user?.socialLinks?.instagram ?? '',
      tiktok:    user?.socialLinks?.tiktok    ?? '',
      facebook:  user?.socialLinks?.facebook  ?? '',
    });
  }, [user?.socialLinks?.instagram, user?.socialLinks?.tiktok, user?.socialLinks?.facebook]);

  useEffect(() => {
    userSettingsService
      .getSettings()
      .then(setAppSettings)
      .catch(() => {})
      .finally(() => setSettingsLoading(false));
  }, []);

  const handleLogout = async () => {
    try {
      await logout();
      navigate('/login');
    } catch {
      // ignore
    }
  };

  const handleDeleteAccount = async () => {
    if (!deletePassword) {
      setDeleteError('Password is required');
      return;
    }
    setDeletingAccount(true);
    setDeleteError('');
    try {
      await authService.deleteAccount(deletePassword);
      toast.success('Your account has been deleted.');
      await logout();
      navigate('/login');
    } catch (err: unknown) {
      setDeleteError(err instanceof Error ? err.message : 'Failed to delete account');
    } finally {
      setDeletingAccount(false);
    }
  };

  const handleCopyUsername = async () => {
    if (!user?.username) return;

    const handle = `@${user.username}`;
    try {
      await navigator.clipboard.writeText(handle);
      setCopiedHandle(true);
      toast.success('Handle copied');
      window.setTimeout(() => setCopiedHandle(false), 1800);
    } catch {
      toast.error('Could not copy handle');
    }
  };

  const activityLabels: Record<string, string> = {
    sedentary: t('settings.sedentary'),
    light: t('settings.lightlyActive'),
    moderate: t('settings.moderatelyActive'),
    active: t('settings.active'),
    'very-active': t('settings.veryActive'),
  };

  const goalLabels: Record<string, string> = {
    lose: t('settings.loseWeight'),
    maintain: t('settings.maintainWeight'),
    build: t('settings.buildMuscle'),
  };

  const initials =
    user
      ? `${user.firstName?.[0] ?? ''}${user.lastName?.[0] ?? ''}`.toUpperCase() || user.email[0].toUpperCase()
      : '?';

  const [photoURL, setPhotoURL] = useState<string | null>(user?.profilePhotoUrl ?? null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setPhotoURL(user?.profilePhotoUrl ?? null);
  }, [user?.profilePhotoUrl]);

  useEffect(() => {
    setUsernameDraft(user?.username ?? '');
  }, [user?.username]);

  async function handlePhotoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoURL(URL.createObjectURL(file));
    setUploadingPhoto(true);
    try {
      await authService.uploadAvatar(file);
      await refreshUser();
      toast.success('Profile photo updated!');
    } catch (err) {
      toast.error('Failed to upload photo. Please try again.');
      setPhotoURL(user?.profilePhotoUrl ?? null);
    } finally {
      setUploadingPhoto(false);
    }
  }

  const handleUpdateUsername = async () => {
    const normalized = usernameDraft.trim().toLowerCase();

    if (!normalized) {
      toast.error('Username is required');
      return;
    }

    if (normalized.includes(' ')) {
      toast.error('Username cannot contain spaces');
      return;
    }

    if (!/^[a-z0-9_-]{3,30}$/.test(normalized)) {
      toast.error('Use 3-30 letters, numbers, underscores, or hyphens');
      return;
    }

    if (normalized === (user?.username ?? '')) {
      toast.message('Username is unchanged');
      return;
    }

    setSavingUsername(true);
    try {
      await authService.updateUsername(normalized);
      await refreshUser();
      toast.success('Username updated');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update username');
    } finally {
      setSavingUsername(false);
    }
  };

  const handleSaveSocialLinks = async () => {
    setSavingSocial(true);
    try {
      await authService.updateSocialLinks({
        instagram: socialDraft.instagram.trim() || null,
        tiktok:    socialDraft.tiktok.trim()    || null,
        facebook:  socialDraft.facebook.trim()  || null,
      });
      await refreshUser();
      toast.success('Social links updated');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update social links');
    } finally {
      setSavingSocial(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={spring.snappy}
      className="pb-32 px-6 pt-10 bg-[var(--sazon-cream)] min-h-screen"
      onFocusCapture={(e: React.FocusEvent) => {
        const target = e.target;
        if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
          setTimeout(() => target.scrollIntoView({ behavior: 'smooth', block: 'center' }), 300);
        }
      }}
    >
      <motion.div
        variants={staggerContainer}
        initial="hidden"
        animate="visible"
        className="max-w-sm md:max-w-[640px] mx-auto space-y-6"
      >
        <motion.div variants={fadeUp} className="flex items-center gap-4 bg-white border border-[var(--sazon-border)] rounded-[20px] px-3 py-3 shadow-[0_8px_18px_rgba(26,26,26,0.04)]">
          <motion.button
            whileTap={tap.icon}
            transition={spring.snappy}
            onClick={() => navigate('/')}
            className="w-10 h-10 rounded-full bg-[var(--sazon-surface)] text-[var(--sazon-faint)] hover:text-[var(--sazon-espresso)] transition-colors flex items-center justify-center"
          >
            <ArrowLeft className="w-5 h-5" />
          </motion.button>
          <div>
            <h1 className="text-[24px] font-bold text-[var(--sazon-espresso)] leading-tight">{t('settings.title')}</h1>
            <p className="text-[var(--sazon-faint)] text-sm">{t('settings.subtitle')}</p>
          </div>
        </motion.div>

        <motion.div variants={fadeUp}>
          <SettingsCard>
            <div className="flex items-center gap-4 px-5 py-5">
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={tap.button}
                transition={spring.snappy}
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadingPhoto}
                className="relative w-16 h-16 rounded-full flex-shrink-0 group"
              >
                {photoURL ? (
                  <img
                    src={photoURL}
                    alt="Profile"
                    className="w-16 h-16 rounded-full object-cover"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-full bg-[var(--sazon-burgundy)] flex items-center justify-center shadow-[0_12px_24px_rgb(var(--sazon-burgundy-rgb)/0.18)]">
                    <span className="text-white text-lg font-bold">{initials}</span>
                  </div>
                )}

                {uploadingPhoto && (
                  <div className="absolute inset-0 rounded-full bg-black/40 flex items-center justify-center">
                    <svg className="animate-spin w-5 h-5 text-white" viewBox="0 0 24 24" fill="none">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
                    </svg>
                  </div>
                )}

                <div className="absolute -bottom-0.5 -right-0.5 w-6 h-6 rounded-full bg-[var(--sazon-gold)] border-2 border-white flex items-center justify-center shadow-[0_8px_16px_rgb(var(--sazon-gold-rgb)/0.22)]">
                  <Camera className="w-3 h-3 text-white" strokeWidth={2.5} />
                </div>
              </motion.button>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handlePhotoChange}
              />

              <div className="flex-1 min-w-0">
                <p className="text-gray-900 font-semibold text-base truncate">
                  {user?.firstName && user?.lastName
                    ? `${user.firstName} ${user.lastName}`
                    : user?.email ?? 'User'}
                </p>
                <p className="text-gray-500 text-sm truncate">{user?.email}</p>
                {user?.username && (
                  <p className="text-[var(--sazon-burgundy)] text-sm font-semibold mt-0.5 truncate">@{user.username}</p>
                )}
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="mt-1 text-[12px] font-medium text-[var(--sazon-burgundy)] active:opacity-70 transition-opacity"
                >
                  Change photo
                </button>
              </div>
            </div>
          </SettingsCard>
        </motion.div>

        <motion.div variants={fadeUp}>
          <SectionHeader icon={Target} title="My Targets & Meals" />
          <SettingsCard>
            <div className="px-5 py-5 space-y-3">
              <p className="text-sm text-gray-600">
                The targets Diana gave you, and how many breakfasts, lunches, dinners and snacks
                you eat. Every portion in the app comes from these.
              </p>
              <Button variant="outline" className="w-full" onClick={() => navigate('/onboarding?edit=1')}>
                Edit targets & meals
              </Button>
              {user?.role === 'coach' && (
                <Button className="w-full" onClick={() => navigate('/coach')}>Coach panel</Button>
              )}
            </div>
          </SettingsCard>
        </motion.div>

        <motion.div variants={fadeUp}>
          <SectionHeader icon={Utensils} title="Dietary Preference" />
          <SettingsCard>
            <div className="p-5 space-y-3">
              <p className="text-sm text-gray-600">
                Select your dietary preference, so Diana knows how you eat.
              </p>
              <div className="flex flex-wrap gap-2">
                {([
                  { value: 'no_restrictions', label: 'No Restrictions' },
                  { value: 'vegetarian', label: 'Vegetarian' },
                  { value: 'vegan', label: 'Vegan' },
                  { value: 'pescatarian', label: 'Pescatarian' },
                  { value: 'keto', label: 'Keto' },
                  { value: 'dairy_free', label: 'Dairy-Free' },
                  { value: 'gluten_free', label: 'Gluten-Free' },
                  { value: 'high_protein', label: 'High-Protein' },
                ] as const).map(({ value, label }) => {
                  const selected = (profileDraft.dietaryPreference ?? 'no_restrictions') === value;
                  return (
                    <motion.button
                      key={value}
                      type="button"
                      whileTap={tap.button}
                      transition={spring.snappy}
                      disabled={savingDietaryPref || !userProfile}
                      onClick={() => handleSaveDietaryPreference(value)}
                      className={`px-4 py-2 rounded-full text-sm font-semibold border transition-colors ${
                        selected
                          ? 'bg-[var(--sazon-burgundy)] text-white border-[var(--sazon-burgundy)]'
                          : 'bg-white text-gray-700 border-[var(--sazon-border)] hover:border-[var(--sazon-burgundy)] hover:text-[var(--sazon-burgundy)]'
                      } disabled:opacity-50`}
                    >
                      {label}
                    </motion.button>
                  );
                })}
              </div>
              {savingDietaryPref && (
                <p className="text-xs text-gray-500">Saving…</p>
              )}
            </div>
          </SettingsCard>
        </motion.div>

        <motion.div variants={fadeUp}>
          <SectionHeader icon={Ruler} title={t('settings.physicalStats')} />
          <SettingsCard>
            {!editingProfile ? (
              <>
                <SettingsRow label={t('settings.height')} value={userProfile?.height ? formatHeight(userProfile.height, units) : '—'} />
                <SettingsRow label={t('settings.weight')} value={userProfile?.weight ? formatWeight(userProfile.weight, units) : '—'} />
                <SettingsRow label={t('settings.age')} value={userProfile?.age ? `${userProfile.age} yrs` : '—'} />
                <SettingsRow label={t('settings.gender')} value={userProfile?.gender ? t(`common.${userProfile.gender}` as any) : '—'} last />
                <div className="px-5 pb-4 pt-2">
                  <motion.button
                    whileTap={tap.button}
                    transition={spring.snappy}
                    onClick={() => setEditingProfile(true)}
                    className="w-full py-2.5 rounded-[16px] border border-[var(--sazon-burgundy)] text-[var(--sazon-burgundy)] text-sm font-semibold hover:bg-[var(--sazon-burgundy)]/5 transition-colors"
                  >
                    {t('settings.editStats')}
                  </motion.button>
                </div>
              </>
            ) : (
              <div className="p-5 space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  {units === 'imperial' ? (
                    <>
                      <div>
                        <label className="text-xs text-gray-500 uppercase tracking-wide mb-1 block">
                          Height (ft)
                        </label>
                        <Input
                          type="number"
                          min={0}
                          value={impFt}
                          onChange={(e) => {
                            const ft = Number(e.target.value);
                            setImpFt(ft);
                            setProfileDraft((d) => ({ ...d, height: ftInToCm(ft, impIn) }));
                          }}
                          className="bg-[var(--sazon-surface)] border-[var(--sazon-border)] rounded-[12px] h-11 focus:border-[var(--sazon-burgundy)] focus:ring-2 focus:ring-[var(--sazon-burgundy)]/20 transition-all"
                        />
                      </div>
                      <div>
                        <label className="text-xs text-gray-500 uppercase tracking-wide mb-1 block">
                          Height (in)
                        </label>
                        <Input
                          type="number"
                          min={0}
                          max={11}
                          value={impIn}
                          onChange={(e) => {
                            const inches = Number(e.target.value);
                            setImpIn(inches);
                            setProfileDraft((d) => ({ ...d, height: ftInToCm(impFt, inches) }));
                          }}
                          className="bg-[var(--sazon-surface)] border-[var(--sazon-border)] rounded-[12px] h-11 focus:border-[var(--sazon-burgundy)] focus:ring-2 focus:ring-[var(--sazon-burgundy)]/20 transition-all"
                        />
                      </div>
                      <div className="col-span-2">
                        <label className="text-xs text-gray-500 uppercase tracking-wide mb-1 block">
                          Weight (lbs)
                        </label>
                        <Input
                          type="number"
                          min={0}
                          value={impLbs}
                          onChange={(e) => {
                            const lbs = Number(e.target.value);
                            setImpLbs(lbs);
                            setProfileDraft((d) => ({ ...d, weight: lbsToKg(lbs) }));
                          }}
                          className="bg-[var(--sazon-surface)] border-[var(--sazon-border)] rounded-[12px] h-11 focus:border-[var(--sazon-burgundy)] focus:ring-2 focus:ring-[var(--sazon-burgundy)]/20 transition-all"
                        />
                      </div>
                    </>
                  ) : (
                    <>
                      <div>
                        <label className="text-xs text-gray-500 uppercase tracking-wide mb-1 block">
                          {t('settings.heightCm')}
                        </label>
                        <Input
                          type="number"
                          value={profileDraft.height ?? ''}
                          onChange={(e) => setProfileDraft((d) => ({ ...d, height: Number(e.target.value) }))}
                          className="bg-[var(--sazon-surface)] border-[var(--sazon-border)] rounded-[12px] h-11 focus:border-[var(--sazon-burgundy)] focus:ring-2 focus:ring-[var(--sazon-burgundy)]/20 transition-all"
                        />
                      </div>
                      <div>
                        <label className="text-xs text-gray-500 uppercase tracking-wide mb-1 block">
                          {t('settings.weightKg')}
                        </label>
                        <Input
                          type="number"
                          value={profileDraft.weight ?? ''}
                          onChange={(e) => setProfileDraft((d) => ({ ...d, weight: Number(e.target.value) }))}
                          className="bg-[var(--sazon-surface)] border-[var(--sazon-border)] rounded-[12px] h-11 focus:border-[var(--sazon-burgundy)] focus:ring-2 focus:ring-[var(--sazon-burgundy)]/20 transition-all"
                        />
                      </div>
                    </>
                  )}
                  <div>
                    <label className="text-xs text-gray-500 uppercase tracking-wide mb-1 block">
                      {t('settings.age')}
                    </label>
                    <Input
                      type="number"
                      value={profileDraft.age ?? ''}
                      onChange={(e) => setProfileDraft((d) => ({ ...d, age: Number(e.target.value) }))}
                      className="bg-[var(--sazon-surface)] border-[var(--sazon-border)] rounded-[12px] h-11 focus:border-[var(--sazon-burgundy)] focus:ring-2 focus:ring-[var(--sazon-burgundy)]/20 transition-all"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-gray-500 uppercase tracking-wide mb-1 block">
                      {t('settings.gender')}
                    </label>
                    <select
                      value={profileDraft.gender ?? 'other'}
                      onChange={(e) =>
                        setProfileDraft((d) => ({
                          ...d,
                          gender: e.target.value as UserProfile['gender'],
                        }))
                      }
                      className="w-full h-11 bg-[var(--sazon-surface)] border border-[var(--sazon-border)] rounded-[12px] px-3 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-[var(--sazon-burgundy)]/30"
                    >
                      <option value="male">{t('common.male')}</option>
                      <option value="female">{t('common.female')}</option>
                      <option value="other">{t('common.other')}</option>
                    </select>
                  </div>
                </div>
                <div className="flex gap-3">
                  <motion.button
                    whileTap={tap.button}
                    transition={spring.snappy}
                    onClick={() => setEditingProfile(false)}
                    className="flex-1 py-2.5 rounded-[16px] border border-[var(--sazon-border)] text-gray-600 text-sm font-semibold hover:bg-[var(--sazon-surface)] transition-colors"
                  >
                    {t('common.cancel')}
                  </motion.button>
                  <motion.div whileTap={tap.button} transition={spring.snappy} className="flex-1">
                    <Button
                      onClick={handleSaveProfile}
                      disabled={savingProfile}
                      className="w-full bg-[var(--sazon-burgundy)] hover:bg-[var(--sazon-burgundy-deep)] text-white font-bold rounded-[16px] h-10 shadow-[0_10px_20px_rgb(var(--sazon-burgundy-rgb)/0.18)]"
                    >
                      {savingProfile ? t('common.saving') : t('common.save')}
                    </Button>
                  </motion.div>
                </div>
              </div>
            )}
          </SettingsCard>
        </motion.div>

        <motion.div variants={fadeUp}>
          <SectionHeader icon={Target} title={t('settings.goals')} />
          <SettingsCard>
            <div className="p-5 space-y-4">
              <div>
                <label className="text-xs text-gray-500 uppercase tracking-wide mb-2 block">
                  {t('settings.activityLevel')}
                </label>
                <div className="grid grid-cols-1 gap-2">
                  {(
                    ['sedentary', 'light', 'moderate', 'active', 'very-active'] as UserProfile['activityLevel'][]
                  ).map((level) => (
                    <motion.button
                      key={level}
                      whileTap={tap.card}
                      transition={spring.snappy}
                      onClick={async () => {
                        if (!userProfile) return;
                        try {
                          const updated = await profileService.saveProfile({
                            ...userProfile,
                            activityLevel: level,
                          });
                          setUserProfile(updated);
                          toast.success(t('settings.activityUpdated'));
                        } catch {
                          toast.error(t('settings.errorUpdate'));
                        }
                      }}
                      className={`flex items-center justify-between px-4 py-3 rounded-[14px] text-sm font-medium transition-all border ${
                        userProfile?.activityLevel === level
                          ? 'bg-[var(--sazon-burgundy)] text-white border-[var(--sazon-burgundy)]'
                          : 'bg-[var(--sazon-surface)] text-gray-700 border-[var(--sazon-border)] hover:border-[var(--sazon-burgundy)]/40'
                      }`}
                    >
                      {activityLabels[level]}
                      {userProfile?.activityLevel === level && <Check className="w-4 h-4" />}
                    </motion.button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs text-gray-500 uppercase tracking-wide mb-2 block">
                  {t('settings.goal')}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['lose', 'maintain', 'build'] as UserProfile['goal'][]).map((g) => (
                    <motion.button
                      key={g}
                      whileTap={tap.card}
                      transition={spring.snappy}
                      onClick={async () => {
                        if (!userProfile) return;
                        try {
                          const updated = await profileService.saveProfile({
                            ...userProfile,
                            goal: g,
                          });
                          setUserProfile(updated);
                          toast.success(t('settings.goalUpdated'));
                        } catch {
                          toast.error(t('settings.errorUpdate'));
                        }
                      }}
                      className={`py-3 rounded-[14px] text-sm font-medium transition-all border ${
                        userProfile?.goal === g
                          ? 'bg-[var(--sazon-burgundy)] text-white border-[var(--sazon-burgundy)]'
                          : 'bg-[var(--sazon-surface)] text-gray-700 border-[var(--sazon-border)] hover:border-[var(--sazon-burgundy)]/40'
                      }`}
                    >
                      {goalLabels[g]}
                    </motion.button>
                  ))}
                </div>
              </div>
            </div>
          </SettingsCard>
        </motion.div>

        <motion.div variants={fadeUp}>
          <SectionHeader icon={Bell} title={t('settings.notifications')} />
          <SettingsCard>
            {settingsLoading ? (
              <div className="px-5 py-6 text-gray-400 text-sm text-center">{t('common.loading')}</div>
            ) : (
              <>
                <Toggle
                  label={t('settings.emailNotifications')}
                  enabled={appSettings.notifications.email}
                  onToggle={() =>
                    patchSettings({
                      notifications: {
                        ...appSettings.notifications,
                        email: !appSettings.notifications.email,
                      },
                    })
                  }
                />
                <Toggle
                  label={t('settings.pushNotifications')}
                  enabled={appSettings.notifications.push}
                  onToggle={() =>
                    patchSettings({
                      notifications: {
                        ...appSettings.notifications,
                        push: !appSettings.notifications.push,
                      },
                    })
                  }
                />
                <Toggle
                  label={t('settings.mealReminders')}
                  enabled={appSettings.notifications.mealReminders}
                  onToggle={() =>
                    patchSettings({
                      notifications: {
                        ...appSettings.notifications,
                        mealReminders: !appSettings.notifications.mealReminders,
                      },
                    })
                  }
                  last
                />
              </>
            )}
          </SettingsCard>
        </motion.div>

        <motion.div variants={fadeUp}>
          <SectionHeader icon={User} title={t('settings.preferences')} />
          <SettingsCard>
            <div className="px-5 py-4 border-b border-[var(--sazon-border)]">
              <p className="text-sm font-medium text-gray-900 mb-2">{t('settings.units')}</p>
              <div className="flex gap-2">
                {(['metric', 'imperial'] as const).map((u) => (
                  <motion.button
                    key={u}
                    whileTap={tap.button}
                    transition={spring.snappy}
                    onClick={() => {
                      patchSettings({ units: u });
                      updateUnits(u);
                    }}
                    className={`flex-1 py-2 rounded-[12px] text-sm font-medium transition-all border ${
                      units === u
                        ? 'bg-[var(--sazon-burgundy)] text-white border-[var(--sazon-burgundy)]'
                        : 'bg-[var(--sazon-surface)] text-gray-700 border-[var(--sazon-border)]'
                    }`}
                  >
                    {u === 'metric' ? t('settings.metric') : t('settings.imperial')}
                  </motion.button>
                ))}
              </div>
            </div>

            <Toggle
              label={t('settings.shareData')}
              enabled={appSettings.privacy.shareData}
              onToggle={() =>
                patchSettings({
                  privacy: { ...appSettings.privacy, shareData: !appSettings.privacy.shareData },
                })
              }
              last
            />
          </SettingsCard>
        </motion.div>

        <motion.div variants={fadeUp}>
          <SectionHeader icon={Lock} title="Coach & Privacy" />
          <SettingsCard>
            <p className="px-5 pt-4 text-[13px] text-[var(--sazon-muted)] leading-relaxed">
              Diana can view your app activity — meals you choose and log, targets,
              and how your days are going — so she can coach you. Your data is never
              used for advertising.
            </p>
          </SettingsCard>
        </motion.div>

        <motion.div variants={fadeUp}>
          <SectionHeader icon={Lock} title={t('settings.security')} />

          <SettingsCard>
            {!showPasswordForm ? (
              <SettingsRow
                label={t('settings.changePassword')}
                onPress={() => setShowPasswordForm(true)}
                last
              />
            ) : (
              <div className="p-5 space-y-3">
                <div className="relative">
                  <label className="text-xs text-gray-500 uppercase tracking-wide mb-1 block">
                    {t('settings.currentPassword')}
                  </label>
                  <Input
                    type={showPasswords ? 'text' : 'password'}
                    value={passwordForm.current}
                    onChange={(e) => {
                      setPasswordForm((f) => ({ ...f, current: e.target.value }));
                      setPasswordErrors((prev) => ({ ...prev, current: undefined }));
                    }}
                    aria-invalid={!!passwordErrors.current}
                    className={`bg-[var(--sazon-surface)] border-[var(--sazon-border)] rounded-[12px] h-11 pr-10 focus:border-[var(--sazon-burgundy)] focus:ring-2 focus:ring-[var(--sazon-burgundy)]/20 transition-all${passwordErrors.current ? ' border-red-400 ring-red-400/20' : ''}`}
                    placeholder="••••••••"
                  />
                  {passwordErrors.current && <p className="text-[12px] text-red-500 mt-1 px-1">{passwordErrors.current}</p>}
                  <motion.button
                    type="button"
                    whileTap={tap.icon}
                    transition={spring.snappy}
                    onClick={() => setShowPasswords((s) => !s)}
                    className="absolute right-3 top-8 text-gray-400"
                  >
                    {showPasswords ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </motion.button>
                </div>
                <div>
                  <label className="text-xs text-gray-500 uppercase tracking-wide mb-1 block">
                    {t('settings.newPassword')}
                  </label>
                  <Input
                    type={showPasswords ? 'text' : 'password'}
                    value={passwordForm.next}
                    onChange={(e) => {
                      setPasswordForm((f) => ({ ...f, next: e.target.value }));
                      setPasswordErrors((prev) => ({ ...prev, newPassword: undefined }));
                    }}
                    aria-invalid={!!passwordErrors.newPassword}
                    className={`bg-[var(--sazon-surface)] border-[var(--sazon-border)] rounded-[12px] h-11 focus:border-[var(--sazon-burgundy)] focus:ring-2 focus:ring-[var(--sazon-burgundy)]/20 transition-all${passwordErrors.newPassword ? ' border-red-400 ring-red-400/20' : ''}`}
                    placeholder="••••••••"
                  />
                  {passwordErrors.newPassword && <p className="text-[12px] text-red-500 mt-1 px-1">{passwordErrors.newPassword}</p>}
                </div>
                <div>
                  <label className="text-xs text-gray-500 uppercase tracking-wide mb-1 block">
                    {t('settings.confirmNewPassword')}
                  </label>
                  <Input
                    type={showPasswords ? 'text' : 'password'}
                    value={passwordForm.confirm}
                    onChange={(e) => {
                      setPasswordForm((f) => ({ ...f, confirm: e.target.value }));
                      setPasswordErrors((prev) => ({ ...prev, confirm: undefined }));
                    }}
                    aria-invalid={!!passwordErrors.confirm}
                    className={`bg-[var(--sazon-surface)] border-[var(--sazon-border)] rounded-[12px] h-11 focus:border-[var(--sazon-burgundy)] focus:ring-2 focus:ring-[var(--sazon-burgundy)]/20 transition-all${passwordErrors.confirm ? ' border-red-400 ring-red-400/20' : ''}`}
                    placeholder="••••••••"
                  />
                  {passwordErrors.confirm && <p className="text-[12px] text-red-500 mt-1 px-1">{passwordErrors.confirm}</p>}
                </div>
                <div className="flex gap-3 pt-1">
                  <motion.button
                    whileTap={tap.button}
                    transition={spring.snappy}
                    onClick={() => {
                      setShowPasswordForm(false);
                      setPasswordForm({ current: '', next: '', confirm: '' });
                      setPasswordErrors({});
                    }}
                    className="flex-1 py-2.5 rounded-[16px] border border-[var(--sazon-border)] text-gray-600 text-sm font-semibold"
                  >
                    {t('common.cancel')}
                  </motion.button>
                  <motion.div whileTap={tap.button} transition={spring.snappy} className="flex-1">
                    <Button
                      onClick={handleChangePassword}
                      disabled={savingPassword}
                      className="w-full bg-[var(--sazon-burgundy)] hover:bg-[var(--sazon-burgundy-deep)] text-white font-bold rounded-[16px] h-10 shadow-[0_10px_20px_rgb(var(--sazon-burgundy-rgb)/0.18)]"
                    >
                      {savingPassword ? t('common.saving') : t('settings.update')}
                    </Button>
                  </motion.div>
                </div>
              </div>
            )}
          </SettingsCard>
        </motion.div>

        {PAYWALL_ENABLED && (
        <motion.div variants={fadeUp}>
          <SectionHeader icon={CreditCard} title="Billing" />
          <SettingsCard>
            <div className="p-5 space-y-3">
              <p className="text-sm text-gray-600 leading-relaxed">
                Manage or cancel your subscription in the Stripe Billing Portal. Canceling stops
                future renewals — you'll keep access until the end of your current paid period.
              </p>
              <motion.div whileTap={tap.button} transition={spring.snappy}>
                <Button onClick={async () => {
                    try { window.location.assign((await subscriptionService.portal()).url); }
                    catch (err) { toast.error(err instanceof Error ? err.message : 'Billing is unavailable'); }
                  }}
                  className="w-full bg-[var(--sazon-burgundy)] hover:bg-[var(--sazon-burgundy-deep)] text-white font-semibold rounded-[16px] h-11">
                  Manage Subscription
                </Button>
              </motion.div>
            </div>
          </SettingsCard>
        </motion.div>

        )}
        <motion.div variants={fadeUp}>
          <SectionHeader icon={Trash2} title="Delete Account" />
          <SettingsCard>
            <div className="p-5 space-y-3">
              <p className="text-sm text-gray-600 leading-relaxed">
                Permanently delete your account and all associated data, including your targets, logged meals, and subscription. This action cannot be undone.
              </p>
              <p className="text-xs text-gray-500 leading-relaxed">
                Please cancel your Stripe subscription in the Billing Portal before deleting your account.
              </p>
              {!showDeleteConfirm ? (
                <motion.div whileTap={tap.button} transition={spring.snappy}>
                  <Button
                    onClick={() => setShowDeleteWarning(true)}
                    className="w-full bg-white hover:bg-red-50 text-red-500 font-semibold rounded-[16px] h-11 border border-red-300"
                  >
                    Delete My Account
                  </Button>
                </motion.div>
              ) : (
                <div className="space-y-3 pt-1">
                  <p className="text-sm text-red-600 font-medium">Enter your password to confirm account deletion:</p>
                  <Input
                    type="password"
                    value={deletePassword}
                    onChange={(e) => { setDeletePassword(e.target.value); setDeleteError(''); }}
                    placeholder="Your password"
                    className={`bg-[var(--sazon-surface)] border-[var(--sazon-border)] rounded-[12px] h-11 focus:border-red-400 focus:ring-2 focus:ring-red-400/20 transition-all${deleteError ? ' border-red-400' : ''}`}
                  />
                  {deleteError && <p className="text-[12px] text-red-500 px-1">{deleteError}</p>}
                  <div className="flex gap-3">
                    <motion.button
                      whileTap={tap.button}
                      transition={spring.snappy}
                      onClick={() => { setShowDeleteConfirm(false); setDeletePassword(''); setDeleteError(''); }}
                      className="flex-1 py-2.5 rounded-[16px] border border-[var(--sazon-border)] text-gray-600 text-sm font-semibold"
                    >
                      Cancel
                    </motion.button>
                    <motion.div whileTap={tap.button} transition={spring.snappy} className="flex-1">
                      <Button
                        onClick={handleDeleteAccount}
                        disabled={deletingAccount}
                        className="w-full bg-red-500 hover:bg-red-600 text-white font-bold rounded-[16px] h-10"
                      >
                        {deletingAccount ? 'Deleting…' : 'Permanently Delete'}
                      </Button>
                    </motion.div>
                  </div>
                </div>
              )}
            </div>
          </SettingsCard>
        </motion.div>

        <motion.div variants={fadeUp}>
          <SettingsCard>
            <motion.button
              whileTap={tap.subtle}
              transition={spring.snappy}
              onClick={handleLogout}
              className="w-full flex items-center justify-center gap-2 px-5 py-4 text-red-500 font-semibold text-sm hover:bg-red-50 transition-colors rounded-[20px]"
            >
              <LogOut className="w-4 h-4" />
              {t('settings.signOut')}
            </motion.button>
          </SettingsCard>
        </motion.div>

        <motion.p variants={fadeUp} className="text-center text-xs text-gray-400 pb-2">
          {t('settings.version')}
        </motion.p>
      </motion.div>

      {/* Delete Account — warning dialog (shown before password entry) */}
      <Dialog open={showDeleteWarning} onOpenChange={(v) => !v && setShowDeleteWarning(false)}>
        <DialogContent className="max-w-[360px] sm:max-w-[360px] rounded-[24px] sm:rounded-[24px]">
          <DialogHeader>
            <DialogTitle className="text-[18px] font-bold text-center text-red-600">
              Permanently delete your account?
            </DialogTitle>
            <DialogDescription className="text-[13px] text-center text-[var(--sazon-muted)] mt-2 leading-relaxed">
              This action is permanent and cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-2 text-left text-[13px] text-gray-700 bg-red-50 border border-red-100 rounded-[14px] p-3 space-y-1">
            <p className="font-semibold text-red-600">The following will be deleted:</p>
            <ul className="list-disc list-inside space-y-0.5 text-gray-700">
              <li>Your profile, username and login</li>
              <li>All meal plans, logs and recipes you created</li>
              <li>Your planner, targets and goals</li>
              <li>All uploaded photos</li>
            </ul>
            <p className="pt-2 font-semibold text-red-600">Your subscription:</p>
            <ul className="list-disc list-inside space-y-0.5 text-gray-700">
              <li>Cancel your Stripe subscription in the Billing Portal first.</li>
            </ul>
          </div>
          <DialogFooter className="flex-row gap-3 mt-4 sm:flex-row">
            <Button
              variant="secondary"
              onClick={() => setShowDeleteWarning(false)}
              className="flex-1 h-12 rounded-[16px] text-[15px] font-semibold"
            >
              Keep Account
            </Button>
            <Button
              onClick={() => { setShowDeleteWarning(false); setShowDeleteConfirm(true); }}
              className="flex-1 h-12 rounded-[16px] text-[15px] font-semibold bg-red-500 hover:bg-red-600 text-white shadow-[0_4px_14px_rgba(239,68,68,0.25)]"
            >
              Continue
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </motion.div>
  );
}
