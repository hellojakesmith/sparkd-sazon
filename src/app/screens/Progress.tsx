import { useState, useEffect } from 'react';
import { TrendingUp, Calendar } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { Link } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { analyticsService, WeeklySummary } from '../services/analyticsService';
import { useTranslation } from 'react-i18next';

export function Progress() {
  const { userProfile } = useApp();
  const { user } = useAuth();
  const { t, i18n } = useTranslation();
  const [summary, setSummary] = useState<WeeklySummary | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadSummary = async () => {
      setLoading(true);
      try {
        const data = await analyticsService.getWeeklySummary();
        setSummary(data);
      } catch {
        // Leave summary null — empty state handled below
      } finally {
        setLoading(false);
      }
    };

    loadSummary();
  }, []);

  if (!userProfile) {
    return null;
  }

  const last7Days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    return d;
  });

  const breakdownMap = new Map(
    (summary?.dailyBreakdown ?? []).map((d) => [d._id, d])
  );

  const weeklyData = last7Days.map((date) => {
    const key = date.toISOString().slice(0, 10);
    const day = breakdownMap.get(key);
    return {
      day: date.toLocaleDateString(i18n.language, { weekday: 'short' }),
      calories: day?.calories ?? 0,
      protein: day?.protein ?? 0,
      fiber: day?.fiber ?? 0,
      target: userProfile.dailyCalories,
      proteinTarget: userProfile.macros.protein,
      fiberTarget: userProfile.macros.fiber ?? 0,
    };
  });

  const adherenceRate = summary?.adherence?.rate ?? 0;
  const daysLogged = summary?.daysLogged ?? 0;
  const avgCalories =
    daysLogged > 0 ? Math.round((summary?.weekTotals.calories ?? 0) / 7) : 0;
  const avgProtein =
    daysLogged > 0 ? Math.round((summary?.weekTotals.protein ?? 0) / 7) : 0;
  const avgFiber =
    daysLogged > 0 ? Math.round((summary?.weekTotals.fiber ?? 0) / 7) : 0;

  return (
    <div className="pb-32 px-6 pt-10 bg-white min-h-screen">
      <div className="max-w-sm md:max-w-[640px] mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-[26px] font-bold text-[#1A1A1A] leading-tight mb-1">{t('progress.title')}</h1>
            <p className="text-[#8E8E8E] text-sm">{t('progress.subtitle')}</p>
          </div>
          <Link
            to="/settings"
            className="flex-shrink-0 w-10 h-10 rounded-full flex items-center justify-center bg-[#2F5D50] active:scale-95 transition-transform"
            aria-label="Profile"
          >
            <span className="text-white font-bold text-[13px]">
              {user?.firstName
                ? (user.firstName[0] + (user.lastName?.[0] ?? '')).toUpperCase()
                : 'ME'}
            </span>
          </Link>
        </div>

        {loading ? (
          <div className="bg-white rounded-[24px] p-8 text-center border border-[#EDE6DF]">
            <p className="text-gray-500">{t('progress.loading')}</p>
          </div>
        ) : (
          <>
            {/* Weekly Summary */}
            <div className="bg-[#F2F7F5] rounded-[24px] p-6 border border-[#E0EDE9]">
              <div className="flex items-center gap-2 mb-6">
                <TrendingUp className="w-5 h-5 text-[#7A8F6A]" />
                <h2 className="font-semibold text-[#1A1A1A] text-sm tracking-wide">
                  {t('progress.sevenDaySummary')}
                </h2>
              </div>

              <div className="grid grid-cols-4 gap-4">
                <div className="text-center">
                  <div className="text-3xl font-bold text-gray-900 mb-1">
                    {adherenceRate}%
                  </div>
                  <div className="text-xs text-gray-500">{t('progress.adherence')}</div>
                </div>
                <div className="text-center">
                  <div className="text-3xl font-bold text-gray-900 mb-1">
                    {avgCalories}
                  </div>
                  <div className="text-xs text-gray-500">{t('progress.avgCalories')}</div>
                </div>
                <div className="text-center">
                  <div className="text-3xl font-bold text-[#2F5D50] mb-1">
                    {avgProtein}g
                  </div>
                  <div className="text-xs text-gray-500">{t('progress.avgProtein')}</div>
                </div>
                <div className="text-center">
                  <div className="text-3xl font-bold text-[#8A6B3F] mb-1">
                    {avgFiber}g
                  </div>
                  <div className="text-xs text-gray-500">{t('common.fiber')}</div>
                </div>
              </div>
            </div>

            {/* Calories Chart */}
            <div className="bg-white rounded-[24px] p-6 border border-[#EDE6DF] ">
              <div className="flex items-center justify-between mb-6">
                <h3 className="font-semibold text-[#1A1A1A] text-sm tracking-wide">
                  {t('progress.calorieIntake')}
                </h3>
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-gray-400" />
                  <span className="text-xs text-gray-500">{t('progress.last7Days')}</span>
                </div>
              </div>

              <div className="h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={weeklyData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(0,0,0,0.05)" />
                    <XAxis dataKey="day" stroke="rgba(0,0,0,0.3)" style={{ fontSize: '12px' }} />
                    <YAxis stroke="rgba(0,0,0,0.3)" style={{ fontSize: '12px' }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        border: '1px solid #EDE6DF',
                        borderRadius: '12px',
                        color: '#1A1A1A',
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="target"
                      stroke="rgba(0,0,0,0.2)"
                      strokeDasharray="5 5"
                      dot={false}
                      name={t('progress.target')}
                    />
                    <Line
                      type="monotone"
                      dataKey="calories"
                      stroke="#7A8F6A"
                      strokeWidth={3}
                      dot={{ fill: '#7A8F6A', r: 4 }}
                      activeDot={{ r: 6 }}
                      name={t('progress.actual')}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>

              <div className="flex items-center justify-center gap-6 mt-4 text-xs">
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full bg-[#7A8F6A]" />
                  <span className="text-gray-500">{t('progress.actual')}</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-3 h-0.5 bg-gray-300" />
                  <span className="text-gray-500">{t('progress.target')}</span>
                </div>
              </div>
            </div>

            {/* Protein Chart */}
            <div className="bg-white rounded-[24px] p-6 border border-[#EDE6DF] ">
              <h3 className="font-semibold text-[#1A1A1A] text-sm tracking-wide mb-6">
                {t('progress.proteinIntake')}
              </h3>

              <div className="h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={weeklyData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(0,0,0,0.05)" />
                    <XAxis dataKey="day" stroke="rgba(0,0,0,0.3)" style={{ fontSize: '12px' }} />
                    <YAxis stroke="rgba(0,0,0,0.3)" style={{ fontSize: '12px' }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        border: '1px solid #EDE6DF',
                        borderRadius: '12px',
                        color: '#1A1A1A',
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="proteinTarget"
                      stroke="rgba(47,93,80,0.3)"
                      strokeDasharray="5 5"
                      dot={false}
                      name={t('progress.target')}
                    />
                    <Line
                      type="monotone"
                      dataKey="protein"
                      stroke="#2F5D50"
                      strokeWidth={3}
                      dot={{ fill: '#2F5D50', r: 4 }}
                      activeDot={{ r: 6 }}
                      name={t('common.protein')}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Insights */}
            <div className="bg-white rounded-[20px] p-5 border border-[#EDE6DF] ">
              <h3 className="font-semibold text-[#1A1A1A] text-sm tracking-wide mb-4">
                {t('progress.weeklyInsights')}
              </h3>
              <div className="space-y-3 text-sm">
                <div className="flex items-start gap-3">
                  <div className="bg-[#7A8F6A]/20 rounded-full p-1 mt-0.5">
                    <div className="w-2 h-2 rounded-full bg-[#7A8F6A]" />
                  </div>
                  <p className="text-gray-700 flex-1">
                    {adherenceRate >= 80
                      ? t('progress.insightConsistency1')
                      : adherenceRate >= 50
                      ? t('progress.insightConsistency2')
                      : t('progress.insightConsistency3')}
                  </p>
                </div>
                <div className="flex items-start gap-3">
                  <div className="bg-[#2F5D50]/20 rounded-full p-1 mt-0.5">
                    <div className="w-2 h-2 rounded-full bg-[#2F5D50]" />
                  </div>
                  <p className="text-gray-700 flex-1">
                    {avgProtein >= userProfile.macros.protein * 0.9
                      ? t('progress.insightProtein1')
                      : avgProtein >= userProfile.macros.protein * 0.7
                      ? t('progress.insightProtein2')
                      : t('progress.insightProtein3')}
                  </p>
                </div>
                <div className="flex items-start gap-3">
                  <div className="bg-[#8A6B3F]/20 rounded-full p-1 mt-0.5">
                    <div className="w-2 h-2 rounded-full bg-[#8A6B3F]" />
                  </div>
                  <p className="text-gray-700 flex-1">
                    {userProfile.macros.fiber && userProfile.macros.fiber > 0
                      ? (avgFiber >= userProfile.macros.fiber * 0.9
                        ? 'Fiber intake is on track.'
                        : 'Increase fiber with legumes, vegetables, berries, oats, and chia.')
                      : 'Fiber target not set yet.'}
                  </p>
                </div>
                <div className="flex items-start gap-3">
                  <div className="bg-[#B06A4E]/20 rounded-full p-1 mt-0.5">
                    <div className="w-2 h-2 rounded-full bg-[#B06A4E]" />
                  </div>
                  <p className="text-gray-700 flex-1">
                    {Math.abs(avgCalories - userProfile.dailyCalories) < 200
                      ? t('progress.insightCalories1')
                      : avgCalories < userProfile.dailyCalories * 0.8
                      ? t('progress.insightCalories2')
                      : t('progress.insightCalories3')}
                  </p>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
