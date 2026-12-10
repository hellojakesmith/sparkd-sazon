import { useState, useEffect } from 'react';
import { TrendingUp, Calendar } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { motion } from 'motion/react';
import { spring } from '../lib/motion';
import { useApp } from '../context/AppContext';
import { analyticsService, WeeklySummary } from '../services/analyticsService';
import { useTranslation } from 'react-i18next';

/**
 * Self-contained progress section — renders weekly charts + insights.
 * Used inside Settings/Profile page (no page shell needed).
 */
export function ProgressSection() {
  const { userProfile } = useApp();
  const { t, i18n } = useTranslation();
  const [summary, setSummary] = useState<WeeklySummary | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const data = await analyticsService.getWeeklySummary();
        setSummary(data);
      } catch {
        // empty state handled below
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  if (!userProfile) return null;

  const last7Days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    return d;
  });

  const breakdownMap = new Map(
    (summary?.dailyBreakdown ?? []).map((d) => [d._id, d]),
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
  const avgCalories = daysLogged > 0 ? Math.round((summary?.weekTotals.calories ?? 0) / 7) : 0;
  const avgProtein = daysLogged > 0 ? Math.round((summary?.weekTotals.protein ?? 0) / 7) : 0;
  const avgFiber = daysLogged > 0 ? Math.round((summary?.weekTotals.fiber ?? 0) / 7) : 0;

  if (loading) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={spring.snappy}
        className="bg-[#FFFFFF] rounded-[22px] p-6 text-center border border-[#EDE6DF] shadow-[0_10px_24px_rgba(26,26,26,0.05)]"
      >
        <div className="w-10 h-10 border-4 border-[#2F5D50] border-t-transparent rounded-full animate-spin mx-auto mb-4" />
        <p className="text-gray-400 text-sm">{t('progress.loading')}</p>
      </motion.div>
    );
  }

  return (
    <div className="space-y-4">
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={spring.snappy}
        className="bg-gradient-to-br from-[#7A8F6A]/10 to-[#7A8F6A]/5 rounded-[22px] p-5 border border-[#7A8F6A]/20 shadow-[0_12px_24px_rgba(122,143,106,0.08)]"
      >
        <div className="flex items-center gap-2 mb-4">
          <TrendingUp className="w-4 h-4 text-[#7A8F6A]" />
          <span className="font-semibold text-gray-900 uppercase tracking-wide text-xs">
            {t('progress.sevenDaySummary')}
          </span>
        </div>

        <div className="grid grid-cols-4 gap-3">
          <div className="text-center">
            <p className="text-2xl font-bold text-gray-900">{adherenceRate}%</p>
            <p className="text-xs text-gray-500 mt-0.5">{t('progress.adherence')}</p>
          </div>
          <div className="text-center">
            <p className="text-2xl font-bold text-gray-900">{avgCalories}</p>
            <p className="text-xs text-gray-500 mt-0.5">{t('progress.avgCalories')}</p>
          </div>
          <div className="text-center">
            <p className="text-2xl font-bold text-[#2F5D50]">{avgProtein}g</p>
            <p className="text-xs text-gray-500 mt-0.5">{t('progress.avgProtein')}</p>
          </div>
          <div className="text-center">
            <p className="text-2xl font-bold text-[#8A6B3F]">{avgFiber}g</p>
            <p className="text-xs text-gray-500 mt-0.5">{t('common.fiber')}</p>
          </div>
        </div>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ ...spring.snappy, delay: 0.03 }}
        className="bg-[#FFFFFF] rounded-[22px] p-5 border border-[#EDE6DF] shadow-[0_10px_24px_rgba(26,26,26,0.05)]"
      >
        <div className="flex items-center justify-between mb-4">
          <span className="font-semibold text-gray-900 uppercase tracking-wide text-xs">
            {t('progress.calorieIntake')}
          </span>
          <div className="flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-gray-400" />
            <span className="text-xs text-gray-400">{t('progress.last7Days')}</span>
          </div>
        </div>

        <div className="h-44">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={weeklyData}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(0,0,0,0.05)" />
              <XAxis dataKey="day" stroke="rgba(0,0,0,0.3)" style={{ fontSize: '11px' }} />
              <YAxis stroke="rgba(0,0,0,0.3)" style={{ fontSize: '11px' }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#FFFFFF',
                  border: '1px solid #EDE6DF',
                  borderRadius: '14px',
                  boxShadow: '0 10px 24px rgba(26,26,26,0.08)',
                }}
              />
              <Line
                type="monotone"
                dataKey="target"
                stroke="rgba(0,0,0,0.15)"
                strokeDasharray="5 5"
                dot={false}
                name={t('progress.target')}
              />
              <Line
                type="monotone"
                dataKey="calories"
                stroke="#7A8F6A"
                strokeWidth={2.5}
                dot={{ fill: '#7A8F6A', r: 3 }}
                activeDot={{ r: 5 }}
                name={t('progress.actual')}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>

        <div className="flex justify-center gap-5 mt-3 text-xs">
          <div className="flex items-center gap-1.5">
            <div className="w-3 h-3 rounded-full bg-[#7A8F6A]" />
            <span className="text-gray-500">{t('progress.actual')}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-3 h-0.5 bg-gray-300" />
            <span className="text-gray-500">{t('progress.target')}</span>
          </div>
        </div>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ ...spring.snappy, delay: 0.06 }}
        className="bg-[#FFFFFF] rounded-[22px] p-5 border border-[#EDE6DF] shadow-[0_10px_24px_rgba(26,26,26,0.05)]"
      >
        <span className="font-semibold text-gray-900 uppercase tracking-wide text-xs block mb-4">
          {t('progress.proteinIntake')}
        </span>

        <div className="h-44">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={weeklyData}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(0,0,0,0.05)" />
              <XAxis dataKey="day" stroke="rgba(0,0,0,0.3)" style={{ fontSize: '11px' }} />
              <YAxis stroke="rgba(0,0,0,0.3)" style={{ fontSize: '11px' }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#FFFFFF',
                  border: '1px solid #EDE6DF',
                  borderRadius: '14px',
                  boxShadow: '0 10px 24px rgba(26,26,26,0.08)',
                }}
              />
              <Line
                type="monotone"
                dataKey="proteinTarget"
                stroke="rgba(47,93,80,0.25)"
                strokeDasharray="5 5"
                dot={false}
                name={t('progress.target')}
              />
              <Line
                type="monotone"
                dataKey="protein"
                stroke="#2F5D50"
                strokeWidth={2.5}
                dot={{ fill: '#2F5D50', r: 3 }}
                activeDot={{ r: 5 }}
                name={t('common.protein')}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ ...spring.snappy, delay: 0.06 }}
        className="bg-[#FFFFFF] rounded-[22px] p-5 border border-[#EDE6DF] shadow-[0_10px_24px_rgba(26,26,26,0.05)]"
      >
        <span className="font-semibold text-gray-900 uppercase tracking-wide text-xs block mb-4">
          {t('common.fiber')}
        </span>

        <div className="space-y-3 text-sm">
          <div className="flex items-start gap-3">
            <div className="rounded-full p-1 mt-0.5 flex-shrink-0" style={{ backgroundColor: '#8A6B3F20' }}>
              <div className="w-2 h-2 rounded-full" style={{ backgroundColor: '#8A6B3F' }} />
            </div>
            <p className="text-gray-700 flex-1">
              {userProfile.macros.fiber && userProfile.macros.fiber > 0
                ? (avgFiber >= userProfile.macros.fiber * 0.9
                    ? `Fiber is on track at about ${avgFiber}g/day.`
                    : `Fiber is behind target. Aim for about ${Math.round(userProfile.macros.fiber)}g/day with beans, vegetables, berries, oats, and chia.`)
                : 'Fiber target not set yet.'}
            </p>
          </div>
        </div>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ ...spring.snappy, delay: 0.09 }}
        className="bg-[#FFFFFF] rounded-[22px] p-5 border border-[#EDE6DF] shadow-[0_10px_24px_rgba(26,26,26,0.05)]"
      >
        <span className="font-semibold text-gray-900 uppercase tracking-wide text-xs block mb-3">
          {t('progress.weeklyInsights')}
        </span>

        <div className="space-y-3 text-sm">
          {[
            {
              color: '#7A8F6A',
              text:
                adherenceRate >= 80
                  ? t('progress.insightConsistency1')
                  : adherenceRate >= 50
                    ? t('progress.insightConsistency2')
                    : t('progress.insightConsistency3'),
            },
            {
              color: '#2F5D50',
              text:
                avgProtein >= userProfile.macros.protein * 0.9
                  ? t('progress.insightProtein1')
                  : avgProtein >= userProfile.macros.protein * 0.7
                    ? t('progress.insightProtein2')
                    : t('progress.insightProtein3'),
            },
            {
              color: '#8A6B3F',
              text:
                userProfile.macros.fiber && userProfile.macros.fiber > 0
                  ? (avgFiber >= userProfile.macros.fiber * 0.9
                      ? `Fiber intake is on track.`
                      : `Increase fiber with legumes, vegetables, berries, oats, and chia.`)
                  : `Fiber target not set yet.`,
            },
            {
              color: '#B06A4E',
              text:
                Math.abs(avgCalories - userProfile.dailyCalories) < 200
                  ? t('progress.insightCalories1')
                  : avgCalories < userProfile.dailyCalories * 0.8
                    ? t('progress.insightCalories2')
                    : t('progress.insightCalories3'),
            },
          ].map((insight, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ ...spring.snappy, delay: 0.12 + i * 0.03 }}
              className="flex items-start gap-3"
            >
              <div
                className="rounded-full p-1 mt-0.5 flex-shrink-0"
                style={{ backgroundColor: `${insight.color}20` }}
              >
                <div className="w-2 h-2 rounded-full" style={{ backgroundColor: insight.color }} />
              </div>
              <p className="text-gray-700 flex-1">{insight.text}</p>
            </motion.div>
          ))}
        </div>
      </motion.div>
    </div>
  );
}
