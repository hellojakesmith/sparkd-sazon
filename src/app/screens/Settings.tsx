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
import { Capacitor } from '@capacitor/core';
import { useAuth } from '../context/AuthContext';
import { useApp } from '../context/AppContext';
import { communityService } from '../services/communityService';
import { authService } from '../services/authService';
import { iapService } from '../services/iapService';
import { biometricService } from '../services/biometricService';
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
import { UserProfile } from '../data/mockData';
import { formatHeight, formatWeight, cmToFtIn, ftInToCm, kgToLbs, lbsToKg } from '../utils/units';
import { motion } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { ProgressSection } from '../components/ProgressSection';
import { spring, tap, staggerContainer as staggerContainerFactory } from '../lib/motion';
import { caloriesFromMacros } from '../lib/macros';
import { recalculateNutritionTargets } from '../lib/nutritionTargets';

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
      <Icon className="w-4 h-4 text-[#2F5D50]" />
      <h2 className="text-xs font-semibold text-gray-500 uppercase tracking-widest">{title}</h2>
    </div>
  );
}

function SettingsCard({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      whileHover={{ y: -2 }}
      transition={spring.snappy}
      className="bg-white rounded-[20px] border border-[#EDE6DF] overflow-hidden shadow-[0_10px_24px_rgba(26,26,26,0.05)]"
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
        onPress ? 'hover:bg-[#F5F5F5] active:bg-[#EDE6DF]' : 'cursor-default'
      } ${!last ? 'border-b border-[#EDE6DF]' : ''}`}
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
        !last ? 'border-b border-[#EDE6DF]' : ''
      }`}
    >
      <span className="text-gray-900 text-sm font-medium">{label}</span>
      <motion.button
        whileTap={tap.button}
        animate={{
          backgroundColor: enabled ? '#2F5D50' : '#e5e7eb',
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
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [biometricEnabled, setBiometricEnabled] = useState(false);
  const [biometricLabel, setBiometricLabel] = useState<'Face ID' | 'Touch ID' | 'Biometric'>('Biometric');
  const [biometricBusy, setBiometricBusy] = useState(false);
  const [cancellingSubscription, setCancellingSubscription] = useState(false);
  const [showCancelSubWarning, setShowCancelSubWarning] = useState(false);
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

  // Check whether Face ID / Touch ID is available and whether the user has
  // already enrolled for biometric sign-in on this device.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const available = await biometricService.isAvailable();
      if (cancelled) return;
      setBiometricAvailable(available);
      if (available) {
        const label = await biometricService.label();
        const enrolled = await biometricService.hasStoredCredentials();
        if (!cancelled) {
          setBiometricLabel(label);
          setBiometricEnabled(enrolled);
        }
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const handleToggleBiometric = async () => {
    if (biometricBusy) return;
    setBiometricBusy(true);
    try {
      if (biometricEnabled) {
        await biometricService.disable();
        setBiometricEnabled(false);
        toast.success(`${biometricLabel} sign-in disabled`);
      } else {
        const refreshToken = localStorage.getItem('refreshToken');
        if (!refreshToken || !user?.email) {
          toast.error('Please sign out and back in to enable biometric sign-in.');
          return;
        }
        await biometricService.enable(user.email, refreshToken);
        setBiometricEnabled(true);
        toast.success(`${biometricLabel} sign-in enabled`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update biometric setting');
    } finally {
      setBiometricBusy(false);
    }
  };

  useEffect(() => {
    if (editingProfile && profileDraft.height && profileDraft.weight && units === 'imperial') {
      const { ft, inches } = cmToFtIn(profileDraft.height);
      setImpFt(ft);
      setImpIn(inches);
      setImpLbs(kgToLbs(profileDraft.weight));
    }
  }, [editingProfile]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (userProfile) {
      setProfileDraft({
        height: userProfile.height,
        weight: userProfile.weight,
        age: userProfile.age,
        dietaryPreference: userProfile.dietaryPreference ?? 'no_restrictions',
        mealPreferences: {
          breakfast: userProfile.mealPreferences?.breakfast ?? 1,
          lunch: userProfile.mealPreferences?.lunch ?? 1,
          dinner: userProfile.mealPreferences?.dinner ?? 1,
          snacks: userProfile.mealPreferences?.snacks ?? 1,
        },
        gender: userProfile.gender,
        activityLevel: userProfile.activityLevel,
        goal: userProfile.goal,
      });
      setMacrosDraft({
        dailyCalories: userProfile.dailyCalories,
        protein: userProfile.macros.protein,
        carbs: userProfile.macros.carbs,
        fat: userProfile.macros.fat,
        fiber: userProfile.macros.fiber ?? 0,
      });
    }
  }, [userProfile]);

  const patchSettings = async (patch: Partial<UserSettings>) => {
    const merged = { ...appSettings, ...patch };
    setAppSettings(merged);
    try {
      await userSettingsService.updateSettings(patch);
    } catch {
      toast.error(t('settings.errorPreference'));
      setAppSettings(appSettings);
    }
  };

  const handleSaveProfile = async () => {
    if (!userProfile) return;
    setSavingProfile(true);
    try {
      const updated = await profileService.saveProfile({ ...userProfile, ...profileDraft });
      setUserProfile(updated);
      setEditingProfile(false);
      toast.success(t('settings.profileUpdated'));
    } catch {
      toast.error(t('settings.errorProfile'));
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSaveDietaryPreference = async (pref: string) => {
    if (!userProfile) return;
    setSavingDietaryPref(true);
    setProfileDraft((d) => ({ ...d, dietaryPreference: pref as UserProfile['dietaryPreference'] }));
    try {
      const updated = await profileService.saveProfile({
        ...userProfile,
        dietaryPreference: pref as UserProfile['dietaryPreference'],
      });
      setUserProfile(updated);
      toast.success('Dietary preference saved');
    } catch {
      toast.error('Failed to save dietary preference');
    } finally {
      setSavingDietaryPref(false);
    }
  };

  const handleSaveMacros = async () => {
    if (!userProfile) return;
    setSavingMacros(true);
    try {
      const dailyCalories = caloriesFromMacros(
        macrosDraft.protein,
        macrosDraft.carbs,
        macrosDraft.fat,
      );
      const updated = await profileService.saveProfile({
        ...userProfile,
        dailyCalories,
        macros: {
          protein: macrosDraft.protein,
          carbs: macrosDraft.carbs,
          fat: macrosDraft.fat,
          fiber: macrosDraft.fiber,
        },
      });
      setUserProfile(updated);
      setEditingMacros(false);
      toast.success(t('settings.targetsUpdated'));
    } catch {
      toast.error(t('settings.errorTargets'));
    } finally {
      setSavingMacros(false);
    }
  };

  const handleMealPreferenceInput = (
    mealType: 'breakfast' | 'lunch' | 'dinner' | 'snacks',
    value: string,
  ) => {
    const parsed = Number.parseInt(value, 10);
    const bounded = Number.isNaN(parsed) ? 0 : Math.max(0, Math.min(6, parsed));
    setProfileDraft((draft) => ({
      ...draft,
      mealPreferences: {
        breakfast: draft.mealPreferences?.breakfast ?? 1,
        lunch: draft.mealPreferences?.lunch ?? 1,
        dinner: draft.mealPreferences?.dinner ?? 1,
        snacks: draft.mealPreferences?.snacks ?? 1,
        [mealType]: bounded,
      },
    }));
  };

  const handleSaveMealPreferences = async () => {
    if (!userProfile) return;
    setSavingMealPreferences(true);
    try {
      const updated = await profileService.saveProfile({
        ...userProfile,
        mealPreferences: {
          breakfast: profileDraft.mealPreferences?.breakfast ?? 1,
          lunch: profileDraft.mealPreferences?.lunch ?? 1,
          dinner: profileDraft.mealPreferences?.dinner ?? 1,
          snacks: profileDraft.mealPreferences?.snacks ?? 1,
        },
      });
      setUserProfile(updated);
      toast.success('Meal preferences saved');
    } catch {
      toast.error('Failed to save meal preferences');
    } finally {
      setSavingMealPreferences(false);
    }
  };

  const handleChangePassword = async () => {
    setPasswordErrors({});

    const newErrors: { current?: string; newPassword?: string; confirm?: string } = {};
    if (!passwordForm.current) newErrors.current = 'Current password is required';
    if (!passwordForm.next) newErrors.newPassword = 'New password is required';
    else if (passwordForm.next.length < 6) newErrors.newPassword = 'Must be at least 6 characters';
    if (passwordForm.next && passwordForm.next !== passwordForm.confirm) {
      newErrors.confirm = 'Passwords don\'t match';
    }

    if (Object.keys(newErrors).length > 0) {
      setPasswordErrors(newErrors);
      if (newErrors.current || (newErrors.newPassword && newErrors.newPassword === 'New password is required')) {
        toast.error(t('settings.fillPasswordFields'));
      } else if (newErrors.confirm) {
        toast.error(t('settings.passwordMismatch'));
      } else if (newErrors.newPassword) {
        toast.error(t('settings.passwordTooShort'));
      }
      return;
    }
    setSavingPassword(true);
    try {
      await userSettingsService.changePassword(passwordForm.current, passwordForm.next);
      // Stored biometric credentials authenticate via the old refresh token —
      // it's safer to wipe them after a password change so the user re-enrolls
      // intentionally.
      if (biometricEnabled) {
        try { await biometricService.disable(); } catch { /* non-fatal */ }
        setBiometricEnabled(false);
      }
      toast.success(t('settings.passwordChanged'));
      setPasswordForm({ current: '', next: '', confirm: '' });
      setPasswordErrors({});
      setShowPasswordForm(false);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : t('settings.errorPassword'));
    } finally {
      setSavingPassword(false);
    }
  };

  const handleLogout = async () => {
    try {
      await logout();
      navigate('/login');
    } catch {
      // ignore
    }
  };

  const handleCancelSubscription = async () => {
    setShowCancelSubWarning(false);
    setCancellingSubscription(true);
    try {
      const result = await userSettingsService.cancelSubscription();
      const effectiveDate = result.currentPeriodEnd
        ? new Date(result.currentPeriodEnd).toLocaleDateString()
        : null;

      toast.success(
        effectiveDate
          ? `Subscription cancellation scheduled. Access remains until ${effectiveDate}.`
          : 'Subscription cancellation scheduled for the end of your current billing period.',
      );
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to cancel subscription');
    } finally {
      setCancellingSubscription(false);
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
      await communityService.uploadAvatar(file);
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
      className="pb-32 px-6 pt-10 bg-white min-h-screen"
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
        <motion.div variants={fadeUp} className="flex items-center gap-4 bg-white border border-[#EDE6DF] rounded-[20px] px-3 py-3 shadow-[0_8px_18px_rgba(26,26,26,0.04)]">
          <motion.button
            whileTap={tap.icon}
            transition={spring.snappy}
            onClick={() => navigate('/')}
            className="w-10 h-10 rounded-full bg-[#F5F5F5] text-[#8E8E8E] hover:text-[#1A1A1A] transition-colors flex items-center justify-center"
          >
            <ArrowLeft className="w-5 h-5" />
          </motion.button>
          <div>
            <h1 className="text-[24px] font-bold text-[#1A1A1A] leading-tight">{t('settings.title')}</h1>
            <p className="text-[#8E8E8E] text-sm">{t('settings.subtitle')}</p>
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
                  <div className="w-16 h-16 rounded-full bg-[#2F5D50] flex items-center justify-center shadow-[0_12px_24px_rgba(47,93,80,0.18)]">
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

                <div className="absolute -bottom-0.5 -right-0.5 w-6 h-6 rounded-full bg-[#B06A4E] border-2 border-white flex items-center justify-center shadow-[0_8px_16px_rgba(176,106,78,0.22)]">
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
                  <p className="text-[#2F5D50] text-sm font-semibold mt-0.5 truncate">@{user.username}</p>
                )}
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="mt-1 text-[12px] font-medium text-[#2F5D50] active:opacity-70 transition-opacity"
                >
                  Change photo
                </button>
              </div>
            </div>
          </SettingsCard>
        </motion.div>

        <motion.div variants={fadeUp}>
          <SectionHeader icon={User} title="Your Handle" />
          <SettingsCard>
            <div className="px-5 py-5">
              <p className="text-sm text-gray-600">Share this username so other members can find you.</p>
              <div className="mt-3 flex items-center gap-3">
                <div className="flex-1 rounded-[14px] bg-[#F7FAF9] border border-[#E6F0EC] px-4 py-3">
                  <p className="text-base font-bold text-[#1A1A1A]">
                    {user?.username ? `@${user.username}` : 'Generating...'}
                  </p>
                </div>
                <motion.button
                  type="button"
                  whileTap={tap.button}
                  transition={spring.snappy}
                  disabled={!user?.username}
                  onClick={handleCopyUsername}
                  className="h-[46px] px-4 rounded-[14px] bg-[#2F5D50] text-white font-semibold text-sm disabled:opacity-60 flex items-center gap-2 shadow-[0_10px_20px_rgba(47,93,80,0.18)]"
                >
                  {copiedHandle ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  {copiedHandle ? 'Copied' : 'Copy'}
                </motion.button>
              </div>
              <div className="mt-4 flex items-end gap-3">
                <div className="flex-1">
                  <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Change username</label>
                  <Input
                    value={usernameDraft}
                    onChange={(e) => setUsernameDraft(e.target.value)}
                    placeholder="your_username"
                    className="mt-1 focus:border-[#2F5D50] focus:ring-2 focus:ring-[#2F5D50]/20 transition-all"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    maxLength={30}
                  />
                  <p className="mt-1 text-xs text-gray-500">No spaces. Use letters, numbers, underscores, or hyphens.</p>
                </div>
                <motion.div whileTap={tap.button} transition={spring.snappy}>
                  <Button
                    type="button"
                    onClick={handleUpdateUsername}
                    disabled={savingUsername}
                    className="rounded-[14px] bg-[#2F5D50] hover:bg-[#274E43] shadow-[0_10px_20px_rgba(47,93,80,0.18)]"
                  >
                    {savingUsername ? 'Saving…' : 'Save'}
                  </Button>
                </motion.div>
              </div>
            </div>
          </SettingsCard>
        </motion.div>

        <motion.div variants={fadeUp}>
          <SectionHeader icon={Share2} title="Social Profiles" />
          <SettingsCard>
            <div className="p-5 space-y-4">
              <p className="text-sm text-gray-600">
                Add your social handles so other members can follow you off-platform. Enter a username or full URL.
              </p>

              {[
                { key: 'instagram' as const, label: 'Instagram', icon: Instagram, placeholder: 'your.handle' },
                { key: 'tiktok'    as const, label: 'TikTok',    icon: Music2,    placeholder: 'your.handle' },
                { key: 'facebook'  as const, label: 'Facebook',  icon: Facebook,  placeholder: 'your.handle or full URL' },
              ].map(({ key, label, icon: Icon, placeholder }) => (
                <div key={key}>
                  <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider flex items-center gap-1.5">
                    <Icon className="w-3.5 h-3.5" /> {label}
                  </label>
                  <Input
                    value={socialDraft[key]}
                    onChange={(e) => setSocialDraft(prev => ({ ...prev, [key]: e.target.value }))}
                    placeholder={placeholder}
                    className="mt-1 focus:border-[#2F5D50] focus:ring-2 focus:ring-[#2F5D50]/20 transition-all"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    maxLength={200}
                  />
                </div>
              ))}

              <motion.div whileTap={tap.button} transition={spring.snappy}>
                <Button
                  type="button"
                  onClick={handleSaveSocialLinks}
                  disabled={savingSocial}
                  className="w-full rounded-[14px] bg-[#2F5D50] hover:bg-[#274E43] shadow-[0_10px_20px_rgba(47,93,80,0.18)]"
                >
                  {savingSocial ? 'Saving…' : 'Save social profiles'}
                </Button>
              </motion.div>
            </div>
          </SettingsCard>
        </motion.div>

        <motion.div variants={fadeUp}>
          <SectionHeader icon={Utensils} title="Dietary Preference" />
          <SettingsCard>
            <div className="p-5 space-y-3">
              <p className="text-sm text-gray-600">
                Select your dietary preference. The AI coach will tailor all meal plans and suggestions to match.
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
                          ? 'bg-[#2F5D50] text-white border-[#2F5D50]'
                          : 'bg-white text-gray-700 border-[#EDE6DF] hover:border-[#2F5D50] hover:text-[#2F5D50]'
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
          <SectionHeader icon={Utensils} title="Daily Meal Preferences" />
          <SettingsCard>
            <div className="p-5 space-y-4">
              <p className="text-sm text-gray-600">
                Set how many breakfasts, lunches, dinners, and snacks you want each day.
              </p>
              <div className="grid grid-cols-2 gap-3">
                {([
                  { key: 'breakfast', label: 'Breakfasts' },
                  { key: 'lunch', label: 'Lunches' },
                  { key: 'dinner', label: 'Dinners' },
                  { key: 'snacks', label: 'Snacks' },
                ] as const).map(({ key, label }) => (
                  <div key={key}>
                    <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">{label}</label>
                    <Input
                      type="number"
                      min={0}
                      max={6}
                      value={profileDraft.mealPreferences?.[key] ?? 1}
                      onChange={(e) => handleMealPreferenceInput(key, e.target.value)}
                      className="mt-1 focus:border-[#2F5D50] focus:ring-2 focus:ring-[#2F5D50]/20 transition-all"
                    />
                  </div>
                ))}
              </div>
              <motion.div whileTap={tap.button} transition={spring.snappy}>
                <Button
                  type="button"
                  onClick={handleSaveMealPreferences}
                  disabled={!userProfile || savingMealPreferences}
                  className="w-full rounded-[14px] bg-[#2F5D50] hover:bg-[#274E43] shadow-[0_10px_20px_rgba(47,93,80,0.18)]"
                >
                  {savingMealPreferences ? 'Saving…' : 'Save meal preferences'}
                </Button>
              </motion.div>
            </div>
          </SettingsCard>
        </motion.div>

        <motion.div variants={fadeUp}>
          <SectionHeader icon={Ruler} title={t('settings.physicalStats')} />
          <SettingsCard>
            {!editingProfile ? (
              <>
                <SettingsRow label={t('settings.height')} value={userProfile ? formatHeight(userProfile.height, units) : '—'} />
                <SettingsRow label={t('settings.weight')} value={userProfile ? formatWeight(userProfile.weight, units) : '—'} />
                <SettingsRow label={t('settings.age')} value={userProfile ? `${userProfile.age} yrs` : '—'} />
                <SettingsRow label={t('settings.gender')} value={userProfile ? t(`common.${userProfile.gender}` as any) : '—'} last />
                <div className="px-5 pb-4 pt-2">
                  <motion.button
                    whileTap={tap.button}
                    transition={spring.snappy}
                    onClick={() => setEditingProfile(true)}
                    className="w-full py-2.5 rounded-[16px] border border-[#2F5D50] text-[#2F5D50] text-sm font-semibold hover:bg-[#2F5D50]/5 transition-colors"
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
                          className="bg-[#F5F5F5] border-[#EDE6DF] rounded-[12px] h-11 focus:border-[#2F5D50] focus:ring-2 focus:ring-[#2F5D50]/20 transition-all"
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
                          className="bg-[#F5F5F5] border-[#EDE6DF] rounded-[12px] h-11 focus:border-[#2F5D50] focus:ring-2 focus:ring-[#2F5D50]/20 transition-all"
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
                          className="bg-[#F5F5F5] border-[#EDE6DF] rounded-[12px] h-11 focus:border-[#2F5D50] focus:ring-2 focus:ring-[#2F5D50]/20 transition-all"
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
                          className="bg-[#F5F5F5] border-[#EDE6DF] rounded-[12px] h-11 focus:border-[#2F5D50] focus:ring-2 focus:ring-[#2F5D50]/20 transition-all"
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
                          className="bg-[#F5F5F5] border-[#EDE6DF] rounded-[12px] h-11 focus:border-[#2F5D50] focus:ring-2 focus:ring-[#2F5D50]/20 transition-all"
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
                      className="bg-[#F5F5F5] border-[#EDE6DF] rounded-[12px] h-11 focus:border-[#2F5D50] focus:ring-2 focus:ring-[#2F5D50]/20 transition-all"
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
                      className="w-full h-11 bg-[#F5F5F5] border border-[#EDE6DF] rounded-[12px] px-3 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#2F5D50]/30"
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
                    className="flex-1 py-2.5 rounded-[16px] border border-[#EDE6DF] text-gray-600 text-sm font-semibold hover:bg-[#F5F5F5] transition-colors"
                  >
                    {t('common.cancel')}
                  </motion.button>
                  <motion.div whileTap={tap.button} transition={spring.snappy} className="flex-1">
                    <Button
                      onClick={handleSaveProfile}
                      disabled={savingProfile}
                      className="w-full bg-[#2F5D50] hover:bg-[#1F3D35] text-white font-bold rounded-[16px] h-10 shadow-[0_10px_20px_rgba(47,93,80,0.18)]"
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
                          ? 'bg-[#2F5D50] text-white border-[#2F5D50]'
                          : 'bg-[#F5F5F5] text-gray-700 border-[#EDE6DF] hover:border-[#2F5D50]/40'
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
                          ? 'bg-[#2F5D50] text-white border-[#2F5D50]'
                          : 'bg-[#F5F5F5] text-gray-700 border-[#EDE6DF] hover:border-[#2F5D50]/40'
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
          <SectionHeader icon={Scale} title={t('settings.dailyTargets')} />
          <SettingsCard>
            {!editingMacros ? (
              <>
                <SettingsRow label={t('common.calories')} value={userProfile ? `${userProfile.dailyCalories} kcal` : '—'} />
                <SettingsRow label={t('common.protein')} value={userProfile ? `${userProfile.macros.protein}g` : '—'} />
                <SettingsRow label={t('common.carbs')} value={userProfile ? `${userProfile.macros.carbs}g` : '—'} />
                <SettingsRow label={t('common.fat')} value={userProfile ? `${userProfile.macros.fat}g` : '—'} />
                <SettingsRow label={t('common.fiber')} value={userProfile ? `${userProfile.macros.fiber ?? 0}g` : '—'} last />
                <div className="px-5 pb-4 pt-2">
                  <motion.button
                    whileTap={tap.button}
                    transition={spring.snappy}
                    onClick={() => setEditingMacros(true)}
                    className="w-full py-2.5 rounded-[16px] border border-[#2F5D50] text-[#2F5D50] text-sm font-semibold hover:bg-[#2F5D50]/5 transition-colors"
                  >
                    {t('settings.editTargets')}
                  </motion.button>
                </div>
              </>
            ) : (
              <div className="p-5 space-y-4">
                {(() => {
                  const derivedCalories = caloriesFromMacros(
                    macrosDraft.protein,
                    macrosDraft.carbs,
                    macrosDraft.fat,
                  );
                  return (
                    <div className="rounded-[14px] bg-[#F5F5F5] border border-[#EDE6DF] px-4 py-3 flex items-center justify-between">
                      <div>
                        <p className="text-xs text-gray-500 uppercase tracking-wide">
                          {t('settings.caloriesKcal')}
                        </p>
                        <p className="text-[10px] text-gray-400 mt-0.5">
                          4·P + 4·C + 9·F
                        </p>
                      </div>
                      <div className="flex items-baseline gap-1">
                        <span className="text-2xl font-bold text-[#2F5D50]">{derivedCalories}</span>
                        <span className="text-xs text-gray-500">kcal</span>
                      </div>
                    </div>
                  );
                })()}
                <div className="grid grid-cols-3 gap-3">
                  {(
                    [
                      { key: 'protein', label: t('settings.proteinG') },
                      { key: 'carbs', label: t('settings.carbsG') },
                      { key: 'fat', label: t('settings.fatG') },
                      { key: 'fiber', label: t('common.fiber') },
                    ] as { key: 'protein' | 'carbs' | 'fat' | 'fiber'; label: string }[]
                  ).map(({ key, label }) => (
                    <div key={key}>
                      <label className="text-xs text-gray-500 uppercase tracking-wide mb-1 block">
                        {label}
                      </label>
                      <Input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        value={macrosDraft[key]}
                        onChange={(e) =>
                          setMacrosDraft((d) => ({
                            ...d,
                            [key]: Math.max(0, Number(e.target.value) || 0),
                          }))
                        }
                        className="bg-[#F5F5F5] border-[#EDE6DF] rounded-[12px] h-11 focus:border-[#2F5D50] focus:ring-2 focus:ring-[#2F5D50]/20 transition-all"
                      />
                    </div>
                  ))}
                </div>
                <div className="flex gap-3">
                  <motion.button
                    whileTap={tap.button}
                    transition={spring.snappy}
                    onClick={() => setEditingMacros(false)}
                    className="flex-1 py-2.5 rounded-[16px] border border-[#EDE6DF] text-gray-600 text-sm font-semibold"
                  >
                    {t('common.cancel')}
                  </motion.button>
                  <motion.div whileTap={tap.button} transition={spring.snappy} className="flex-1">
                    <Button
                      onClick={handleSaveMacros}
                      disabled={savingMacros}
                      className="w-full bg-[#2F5D50] hover:bg-[#1F3D35] text-white font-bold rounded-[16px] h-10 shadow-[0_10px_20px_rgba(47,93,80,0.18)]"
                    >
                      {savingMacros ? t('common.saving') : t('common.save')}
                    </Button>
                  </motion.div>
                </div>
              </div>
            )}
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
            <div className="px-5 py-4 border-b border-[#EDE6DF]">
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
                        ? 'bg-[#2F5D50] text-white border-[#2F5D50]'
                        : 'bg-[#F5F5F5] text-gray-700 border-[#EDE6DF]'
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
                  privacy: { shareData: !appSettings.privacy.shareData },
                })
              }
              last
            />
          </SettingsCard>
        </motion.div>

        <motion.div variants={fadeUp}>
          <SectionHeader icon={Lock} title={t('settings.security')} />

          {biometricAvailable && (
            <SettingsCard>
              <div className="flex items-center justify-between gap-3 p-5">
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  {biometricLabel === 'Face ID' ? (
                    <ScanFace className="w-5 h-5 text-[#2F5D50] flex-shrink-0" />
                  ) : (
                    <Fingerprint className="w-5 h-5 text-[#2F5D50] flex-shrink-0" />
                  )}
                  <div className="min-w-0">
                    <p className="text-[15px] font-semibold text-gray-900">
                      Sign in with {biometricLabel}
                    </p>
                    <p className="text-[12px] text-gray-500 leading-snug mt-0.5">
                      {biometricEnabled
                        ? `${biometricLabel} is enabled for this device.`
                        : `Use ${biometricLabel} to sign in faster next time.`}
                    </p>
                  </div>
                </div>
                <motion.button
                  type="button"
                  role="switch"
                  aria-checked={biometricEnabled}
                  onClick={handleToggleBiometric}
                  disabled={biometricBusy}
                  whileTap={tap.button}
                  transition={spring.snappy}
                  className={`relative w-[46px] h-[28px] rounded-full flex-shrink-0 transition-colors ${
                    biometricEnabled ? 'bg-[#2F5D50]' : 'bg-gray-300'
                  } ${biometricBusy ? 'opacity-60' : ''}`}
                >
                  <motion.span
                    animate={{ x: biometricEnabled ? 20 : 2 }}
                    transition={spring.snappy}
                    className="absolute top-[2px] w-6 h-6 bg-white rounded-full shadow-sm"
                  />
                </motion.button>
              </div>
            </SettingsCard>
          )}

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
                    className={`bg-[#F5F5F5] border-[#EDE6DF] rounded-[12px] h-11 pr-10 focus:border-[#2F5D50] focus:ring-2 focus:ring-[#2F5D50]/20 transition-all${passwordErrors.current ? ' border-red-400 ring-red-400/20' : ''}`}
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
                    className={`bg-[#F5F5F5] border-[#EDE6DF] rounded-[12px] h-11 focus:border-[#2F5D50] focus:ring-2 focus:ring-[#2F5D50]/20 transition-all${passwordErrors.newPassword ? ' border-red-400 ring-red-400/20' : ''}`}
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
                    className={`bg-[#F5F5F5] border-[#EDE6DF] rounded-[12px] h-11 focus:border-[#2F5D50] focus:ring-2 focus:ring-[#2F5D50]/20 transition-all${passwordErrors.confirm ? ' border-red-400 ring-red-400/20' : ''}`}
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
                    className="flex-1 py-2.5 rounded-[16px] border border-[#EDE6DF] text-gray-600 text-sm font-semibold"
                  >
                    {t('common.cancel')}
                  </motion.button>
                  <motion.div whileTap={tap.button} transition={spring.snappy} className="flex-1">
                    <Button
                      onClick={handleChangePassword}
                      disabled={savingPassword}
                      className="w-full bg-[#2F5D50] hover:bg-[#1F3D35] text-white font-bold rounded-[16px] h-10 shadow-[0_10px_20px_rgba(47,93,80,0.18)]"
                    >
                      {savingPassword ? t('common.saving') : t('settings.update')}
                    </Button>
                  </motion.div>
                </div>
              </div>
            )}
          </SettingsCard>
        </motion.div>

        <motion.div variants={fadeUp}>
          <SectionHeader icon={CreditCard} title="Billing" />
          <SettingsCard>
            <div className="p-5 space-y-3">
              {Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'ios' ? (
                <>
                  <p className="text-sm text-gray-600 leading-relaxed">
                    Manage or cancel your subscription through the App Store. Canceling stops future renewals — you'll keep access until the end of your current paid period.
                  </p>
                  <motion.div whileTap={tap.button} transition={spring.snappy}>
                    <Button
                      onClick={async () => {
                        try {
                          await iapService.manageSubscriptions();
                        } catch (err) {
                          toast.error(err instanceof Error ? err.message : 'Could not open subscription management');
                        }
                      }}
                      className="w-full bg-[#2F5D50] hover:bg-[#1F3D35] text-white font-semibold rounded-[16px] h-11"
                    >
                      Manage Subscription
                    </Button>
                  </motion.div>
                </>
              ) : (
                <>
                  <p className="text-sm text-gray-600 leading-relaxed">
                    Canceling stops future renewals. You will keep access through the end of your current paid period.
                  </p>
                  <motion.div whileTap={tap.button} transition={spring.snappy}>
                    <Button
                      onClick={() => setShowCancelSubWarning(true)}
                      disabled={cancellingSubscription}
                      className="w-full bg-red-500 hover:bg-red-600 text-white font-semibold rounded-[16px] h-11"
                    >
                      {cancellingSubscription ? 'Scheduling cancellation…' : 'Cancel Subscription'}
                    </Button>
                  </motion.div>
                </>
              )}
            </div>
          </SettingsCard>
        </motion.div>

        <motion.div variants={fadeUp}>
          <SectionHeader icon={Trash2} title="Delete Account" />
          <SettingsCard>
            <div className="p-5 space-y-3">
              <p className="text-sm text-gray-600 leading-relaxed">
                Permanently delete your account and all associated data including meal plans, recipes, community posts, and subscription. This action cannot be undone.
              </p>
              <p className="text-xs text-gray-500 leading-relaxed">
                If you subscribed through the App Store, deleting your account does not automatically cancel your Apple subscription. Please cancel it in your device's Settings &gt; Apple ID &gt; Subscriptions before deleting your account.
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
                    className={`bg-[#F5F5F5] border-[#EDE6DF] rounded-[12px] h-11 focus:border-red-400 focus:ring-2 focus:ring-red-400/20 transition-all${deleteError ? ' border-red-400' : ''}`}
                  />
                  {deleteError && <p className="text-[12px] text-red-500 px-1">{deleteError}</p>}
                  <div className="flex gap-3">
                    <motion.button
                      whileTap={tap.button}
                      transition={spring.snappy}
                      onClick={() => { setShowDeleteConfirm(false); setDeletePassword(''); setDeleteError(''); }}
                      className="flex-1 py-2.5 rounded-[16px] border border-[#EDE6DF] text-gray-600 text-sm font-semibold"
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

        <motion.div variants={fadeUp}>
          <SectionHeader icon={TrendingUp} title="Progress" />
          <ProgressSection />
        </motion.div>

        <motion.p variants={fadeUp} className="text-center text-xs text-gray-400 pb-2">
          {t('settings.version')}
        </motion.p>
      </motion.div>

      {/* Cancel Subscription — warning dialog */}
      <Dialog open={showCancelSubWarning} onOpenChange={(v) => !v && setShowCancelSubWarning(false)}>
        <DialogContent className="max-w-[360px] sm:max-w-[360px] rounded-[24px] sm:rounded-[24px]">
          <DialogHeader>
            <DialogTitle className="text-[18px] font-bold text-center">
              Cancel your subscription?
            </DialogTitle>
            <DialogDescription className="text-[13px] text-center text-[#6B7280] mt-2 leading-relaxed">
              Your subscription will be scheduled to end at your current billing
              period. After that, you will be signed out of the app and will
              need to resubscribe to continue using Nutra Vida.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-2 text-left text-[13px] text-gray-700 bg-red-50 border border-red-100 rounded-[14px] p-3 space-y-1">
            <p className="font-semibold text-red-600">You will lose access to:</p>
            <ul className="list-disc list-inside space-y-0.5 text-gray-700">
              <li>AI meal plans &amp; recipe generation</li>
              <li>Food logging &amp; macro tracking</li>
              <li>Community posts &amp; following</li>
              <li>AI coaching chatbot</li>
            </ul>
          </div>
          <DialogFooter className="flex-row gap-3 mt-4 sm:flex-row">
            <Button
              variant="secondary"
              onClick={() => setShowCancelSubWarning(false)}
              disabled={cancellingSubscription}
              className="flex-1 h-12 rounded-[16px] text-[15px] font-semibold"
            >
              Keep Subscription
            </Button>
            <Button
              onClick={handleCancelSubscription}
              disabled={cancellingSubscription}
              className="flex-1 h-12 rounded-[16px] text-[15px] font-semibold bg-red-500 hover:bg-red-600 text-white shadow-[0_4px_14px_rgba(239,68,68,0.25)]"
            >
              {cancellingSubscription ? 'Canceling…' : 'Cancel Subscription'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Account — warning dialog (shown before password entry) */}
      <Dialog open={showDeleteWarning} onOpenChange={(v) => !v && setShowDeleteWarning(false)}>
        <DialogContent className="max-w-[360px] sm:max-w-[360px] rounded-[24px] sm:rounded-[24px]">
          <DialogHeader>
            <DialogTitle className="text-[18px] font-bold text-center text-red-600">
              Permanently delete your account?
            </DialogTitle>
            <DialogDescription className="text-[13px] text-center text-[#6B7280] mt-2 leading-relaxed">
              This action is permanent and cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-2 text-left text-[13px] text-gray-700 bg-red-50 border border-red-100 rounded-[14px] p-3 space-y-1">
            <p className="font-semibold text-red-600">The following will be deleted:</p>
            <ul className="list-disc list-inside space-y-0.5 text-gray-700">
              <li>Your profile, username and login</li>
              <li>All meal plans, logs and recipes you created</li>
              <li>Community posts, comments, likes and saves</li>
              <li>Progress history, streaks and goals</li>
              <li>All uploaded photos</li>
            </ul>
            <p className="pt-2 font-semibold text-red-600">Your subscription:</p>
            <ul className="list-disc list-inside space-y-0.5 text-gray-700">
              <li>Any Stripe subscription will be canceled immediately.</li>
              {Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'ios' ? (
                <li>
                  Apple subscriptions must be canceled in your App Store
                  settings — we cannot cancel them on your behalf.
                </li>
              ) : null}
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
