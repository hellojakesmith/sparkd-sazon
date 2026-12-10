import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Footprints,
  Dumbbell,
  Flame,
  Timer,
  Scale,
  TrendingDown,
  TrendingUp,
  Minus,
} from 'lucide-react';
import { motion } from 'motion/react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { spring, tap } from '../lib/motion';
import { activityService, type ActivityEntry } from '../services/activityService';
import { weightService, type WeightEntry } from '../services/weightService';
import { useApp } from '../context/AppContext';
import { kgToLbs } from '../utils/units';

const SPRING_SNAPPY = spring.snappy;

type MetricKey = 'weight' | 'steps' | 'activeCal' | 'exercise' | 'sleep';
type PeriodKey = 'day' | 'week' | 'month' | 'year';

interface MetricMeta {
  key: MetricKey;
  label: string;
  icon: React.ElementType;
  color: string;
  bg: string;
  chart: 'bar' | 'area';
}

const METRICS: MetricMeta[] = [
  { key: 'weight',    label: 'Weight',     icon: Scale,      color: '#2F5D50', bg: '#EDF4F2', chart: 'area' },
  { key: 'steps',     label: 'Steps',      icon: Footprints, color: '#B06A4E', bg: '#FDF1EC', chart: 'bar' },
  { key: 'activeCal', label: 'Active Cal', icon: Flame,      color: '#8A9A5B', bg: '#EEF4E8', chart: 'bar' },
  { key: 'exercise',  label: 'Exercise',   icon: Dumbbell,   color: '#2F5D50', bg: '#EDF4F2', chart: 'bar' },
  { key: 'sleep',     label: 'Sleep',      icon: Timer,      color: '#6B4F9A', bg: '#EEEAF4', chart: 'bar' },
];

const PERIODS: { key: PeriodKey; label: string; days: number }[] = [
  { key: 'day',   label: 'Day',   days: 1   },
  { key: 'week',  label: 'Week',  days: 7   },
  { key: 'month', label: 'Month', days: 30  },
  { key: 'year',  label: 'Year',  days: 365 },
];

function toLocalDateString(d: Date): string {
  // YYYY-MM-DD in local time
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function rangeStart(period: PeriodKey): Date {
  const d = new Date();
  d.setDate(d.getDate() - (PERIODS.find((p) => p.key === period)!.days - 1));
  d.setHours(0, 0, 0, 0);
  return d;
}

function fillRange(period: PeriodKey, byDate: Record<string, number>): { label: string; value: number; date: string }[] {
  const days = PERIODS.find((p) => p.key === period)!.days;
  const today = new Date();
  return Array.from({ length: days }, (_, i) => {
    const d = new Date(today);
    d.setDate(d.getDate() - (days - 1 - i));
    const iso = toLocalDateString(d);
    const label =
      period === 'day'   ? 'Today' :
      period === 'week'  ? d.toLocaleDateString(undefined, { weekday: 'short' }) :
      period === 'month' ? d.toLocaleDateString(undefined, { day: 'numeric' }) :
                            d.toLocaleDateString(undefined, { month: 'short' });
    return { label, value: byDate[iso] ?? 0, date: iso };
  });
}

function computeStats(data: { value: number }[]) {
  const values = data.map((d) => d.value).filter((v) => v > 0);
  if (values.length === 0) return { avg: 0, min: 0, max: 0, total: 0, daysWithData: 0 };
  const total = values.reduce((s, v) => s + v, 0);
  return {
    avg: total / values.length,
    min: Math.min(...values),
    max: Math.max(...values),
    total,
    daysWithData: values.length,
  };
}

export function Metrics() {
  const navigate = useNavigate();
  const { units } = useApp();
  const isImperial = units === 'imperial';
  const [searchParams, setSearchParams] = useSearchParams();
  const initialMetric = (searchParams.get('metric') as MetricKey) || 'weight';
  const [metricKey, setMetricKey] = useState<MetricKey>(initialMetric);
  const [periodKey, setPeriodKey] = useState<PeriodKey>('week');
  const [activityData, setActivityData] = useState<ActivityEntry[]>([]);
  const [weightData, setWeightData] = useState<WeightEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const metric = METRICS.find((m) => m.key === metricKey)!;
  const period = PERIODS.find((p) => p.key === periodKey)!;
  const Icon = metric.icon;

  // Display helpers per metric
  const displayWeight = (kg: number) => (isImperial ? kgToLbs(kg) : Math.round(kg * 10) / 10);
  const weightUnit = isImperial ? 'lbs' : 'kg';
  const formatValue = (n: number): string => {
    switch (metricKey) {
      case 'weight':    return `${displayWeight(n).toFixed(1)} ${weightUnit}`;
      case 'steps':     return n.toLocaleString();
      case 'activeCal': return `${Math.round(n)} kcal`;
      case 'exercise':  return `${Math.round(n)} min`;
      case 'sleep':     return `${Math.floor(n / 60)}h ${Math.round(n % 60)}m`;
    }
  };

  // Pull a range from backend whenever metric or period changes
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const start = toLocalDateString(rangeStart(periodKey));
    const end = toLocalDateString(new Date());
    (async () => {
      try {
        if (metricKey === 'weight') {
          const rows = await weightService.getRange(start, end);
          if (!cancelled) setWeightData(rows);
        } else {
          const rows = await activityService.getRange(start, end);
          if (!cancelled) setActivityData(rows);
        }
      } catch {
        if (!cancelled) {
          setWeightData([]);
          setActivityData([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [metricKey, periodKey]);

  // Project the backend rows down to one numeric value per day for this metric
  const data = useMemo(() => {
    const byDate: Record<string, number> = {};
    if (metricKey === 'weight') {
      for (const w of weightData) {
        byDate[w.date] = w.weightKg;
      }
    } else {
      for (const a of activityData) {
        const v =
          metricKey === 'steps'     ? a.steps :
          metricKey === 'activeCal' ? a.activeCalories :
          metricKey === 'exercise'  ? a.workoutMinutes :
          metricKey === 'sleep'     ? a.sleepMinutes :
          null;
        if (v != null) byDate[a.date] = v;
      }
    }
    return fillRange(periodKey, byDate);
  }, [metricKey, periodKey, activityData, weightData]);

  // For weight, display kg→user unit on the chart
  const chartData = useMemo(() => {
    if (metricKey === 'weight') {
      return data.map((d) => ({ ...d, value: d.value > 0 ? displayWeight(d.value) : 0 }));
    }
    return data;
  }, [data, metricKey, isImperial]); // eslint-disable-line react-hooks/exhaustive-deps

  const stats = useMemo(() => computeStats(data), [data]);

  const isWeight = metricKey === 'weight';
  const isSleep = metricKey === 'sleep';

  // For weight: "latest" non-zero value; for others: period average
  const latestValue = isWeight
    ? [...data].reverse().find((d) => d.value > 0)?.value ?? 0
    : stats.avg;
  const firstValue = isWeight
    ? data.find((d) => d.value > 0)?.value ?? latestValue
    : 0;
  const trendValue = isWeight ? +(latestValue - firstValue).toFixed(1) : 0;
  const trendDisplay = isImperial && isWeight ? +(trendValue * 2.20462).toFixed(1) : trendValue;

  // Goal from current profile — for now use null since this page isn't gated on userProfile being loaded.
  // The recent entries list still shows raw values.

  const setMetric = (k: MetricKey) => {
    setMetricKey(k);
    setSearchParams({ metric: k }, { replace: true });
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={SPRING_SNAPPY}
      className="pb-32 bg-white min-h-screen"
    >
      <div className="max-w-sm md:max-w-[640px] mx-auto px-5 pt-8">
        {/* Header */}
        <div className="flex items-center gap-3 mb-6">
          <motion.button
            whileTap={tap.icon}
            transition={SPRING_SNAPPY}
            onClick={() => navigate(-1)}
            className="w-11 h-11 rounded-full bg-white shadow-[0_4px_12px_rgba(0,0,0,0.05)] flex items-center justify-center"
          >
            <ArrowLeft className="w-5 h-5 text-[#1A1A1A]" />
          </motion.button>
          <div>
            <h1 className="text-[28px] font-black text-[#1A1A1A] leading-none tracking-tight">
              Metrics
            </h1>
            <p className="text-[#8E8E8E] text-[12px] mt-1">Track everything · drill into your trends</p>
          </div>
        </div>

        {/* Metric chips */}
        <div className="flex gap-2 overflow-x-auto -mx-5 px-5 pb-3 no-scrollbar">
          {METRICS.map((m) => {
            const selected = m.key === metricKey;
            const MIcon = m.icon;
            return (
              <motion.button
                key={m.key}
                whileTap={tap.button}
                transition={SPRING_SNAPPY}
                onClick={() => setMetric(m.key)}
                className={`shrink-0 px-3.5 py-2 rounded-full flex items-center gap-1.5 transition-colors ${
                  selected ? 'bg-[#111111] shadow-[0_8px_20px_rgba(0,0,0,0.18)]' : 'bg-[#F5F5F5]'
                }`}
              >
                <MIcon className={`w-3.5 h-3.5 ${selected ? 'text-white' : 'text-[#3A3A3A]'}`} />
                <span className={`text-[12px] font-bold ${selected ? 'text-white' : 'text-[#1A1A1A]'}`}>
                  {m.label}
                </span>
              </motion.button>
            );
          })}
        </div>

        {/* Hero stat */}
        <div className="mt-3 rounded-[24px] px-5 pt-5 pb-5" style={{ backgroundColor: metric.bg }}>
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest" style={{ color: metric.color, opacity: 0.7 }}>
                {isWeight ? 'Latest' : `${period.label} average`}
              </p>
              <div className="flex items-baseline gap-1 mt-1.5">
                <p className="text-[44px] font-black leading-none tracking-tight" style={{ color: metric.color }}>
                  {isWeight
                    ? displayWeight(latestValue).toFixed(1)
                    : isSleep
                    ? Math.floor(latestValue / 60)
                    : Math.round(latestValue).toLocaleString()}
                </p>
                {isSleep ? (
                  <>
                    <span className="text-[18px] font-bold opacity-70" style={{ color: metric.color }}>h</span>
                    {Math.round(latestValue % 60) > 0 && (
                      <>
                        <span className="text-[20px] font-black ml-1" style={{ color: metric.color }}>
                          {Math.round(latestValue % 60)}
                        </span>
                        <span className="text-[18px] font-bold opacity-70" style={{ color: metric.color }}>m</span>
                      </>
                    )}
                  </>
                ) : isWeight ? (
                  <span className="text-[18px] font-bold opacity-70" style={{ color: metric.color }}> {weightUnit}</span>
                ) : metricKey === 'activeCal' ? (
                  <span className="text-[18px] font-bold opacity-70" style={{ color: metric.color }}> kcal</span>
                ) : metricKey === 'exercise' ? (
                  <span className="text-[18px] font-bold opacity-70" style={{ color: metric.color }}> min</span>
                ) : null}
              </div>
              <p className="text-[11px] mt-1.5 font-semibold" style={{ color: metric.color, opacity: 0.7 }}>
                {stats.daysWithData} {stats.daysWithData === 1 ? 'day' : 'days'} tracked in this {period.label.toLowerCase()}
              </p>
            </div>
            <div className="rounded-full p-2.5" style={{ backgroundColor: `${metric.color}22` }}>
              <Icon className="w-5 h-5" style={{ color: metric.color }} />
            </div>
          </div>

          {isWeight && stats.daysWithData > 0 && (
            <div className="mt-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/60">
              {trendValue < 0 ? (
                <TrendingDown className="w-3 h-3" style={{ color: metric.color }} strokeWidth={2.5} />
              ) : trendValue > 0 ? (
                <TrendingUp className="w-3 h-3 text-[#B06A4E]" strokeWidth={2.5} />
              ) : (
                <Minus className="w-3 h-3 text-[#8E8E8E]" />
              )}
              <span className="text-[11px] font-black" style={{ color: trendValue < 0 ? metric.color : trendValue > 0 ? '#B06A4E' : '#8E8E8E' }}>
                {trendDisplay > 0 ? '+' : ''}{trendDisplay} {weightUnit} this {period.label.toLowerCase()}
              </span>
            </div>
          )}
        </div>

        {/* Period selector */}
        <div className="mt-5 grid grid-cols-4 gap-1.5">
          {PERIODS.map((p) => {
            const selected = p.key === periodKey;
            return (
              <motion.button
                key={p.key}
                whileTap={tap.button}
                transition={SPRING_SNAPPY}
                onClick={() => setPeriodKey(p.key)}
                className={`py-2 rounded-full text-[11px] font-black uppercase tracking-widest transition-colors ${
                  selected ? 'bg-[#111111] text-white' : 'bg-[#F5F5F5] text-[#6B7280]'
                }`}
              >
                {p.label}
              </motion.button>
            );
          })}
        </div>

        {/* Chart */}
        <div className="mt-5 rounded-[24px] bg-white border border-[#EDE6DF] shadow-[0_2px_12px_rgba(0,0,0,0.04)] px-3 pt-5 pb-3">
          <div className="flex items-baseline justify-between px-2 mb-2">
            <p className="text-[10px] font-black uppercase tracking-widest text-[#6B7280]">
              {period.label === 'Day' ? 'Today' : `Last ${period.days} days`}
            </p>
            <p className="text-[10px] font-bold text-[#8E8E8E]">
              {loading ? 'Loading…' : `${stats.daysWithData} data point${stats.daysWithData === 1 ? '' : 's'}`}
            </p>
          </div>
          <div style={{ height: 220 }}>
            <ResponsiveContainer width="100%" height="100%">
              {metric.chart === 'area' ? (
                <AreaChart data={chartData} margin={{ top: 8, right: 10, bottom: 0, left: 0 }}>
                  <defs>
                    <linearGradient id={`grad-${metric.key}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={metric.color} stopOpacity={0.25} />
                      <stop offset="100%" stopColor={metric.color} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="2 4" stroke="#EDE6DF" vertical={false} />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: '#8E8E8E' }} interval="preserveStartEnd" />
                  <YAxis hide domain={['dataMin - 0.5', 'dataMax + 0.5']} />
                  <Tooltip
                    contentStyle={{ borderRadius: 12, border: '1px solid #EDE6DF', boxShadow: '0 8px 18px rgba(26,26,26,0.08)', fontSize: 12 }}
                    labelStyle={{ color: '#6B7280', fontWeight: 600 }}
                    formatter={(value: number) => [`${value.toFixed(1)} ${weightUnit}`, metric.label]}
                  />
                  <Area type="monotone" dataKey="value" stroke={metric.color} strokeWidth={2.5} fill={`url(#grad-${metric.key})`} dot={{ r: 0 }} activeDot={{ r: 5, fill: metric.color, stroke: 'white', strokeWidth: 2 }} />
                </AreaChart>
              ) : (
                <BarChart data={chartData} margin={{ top: 8, right: 10, bottom: 0, left: 0 }}>
                  <CartesianGrid strokeDasharray="2 4" stroke="#EDE6DF" vertical={false} />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: '#8E8E8E' }} interval="preserveStartEnd" />
                  <YAxis hide />
                  <Tooltip
                    contentStyle={{ borderRadius: 12, border: '1px solid #EDE6DF', boxShadow: '0 8px 18px rgba(26,26,26,0.08)', fontSize: 12 }}
                    labelStyle={{ color: '#6B7280', fontWeight: 600 }}
                    formatter={(value: number) => [formatValue(value), metric.label]}
                  />
                  <Bar dataKey="value" radius={[6, 6, 0, 0]} fill={metric.color} />
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>

        {/* Stats grid */}
        <div className="mt-5 grid grid-cols-2 gap-2">
          <StatCard label="Average"      value={stats.daysWithData ? formatValue(stats.avg) : '—'}    color={metric.color} bg={metric.bg} />
          <StatCard label={isWeight ? 'Lowest' : 'Best day'} value={stats.daysWithData ? formatValue(isWeight ? stats.min : stats.max) : '—'} color={metric.color} bg={metric.bg} />
          <StatCard label={isWeight ? 'Highest' : 'Total'}   value={stats.daysWithData ? formatValue(isWeight ? stats.max : stats.total) : '—'} color={metric.color} bg={metric.bg} />
          <StatCard label="Days tracked" value={`${stats.daysWithData} / ${data.length}`} color={metric.color} bg={metric.bg} />
        </div>

        {/* Recent entries */}
        <div className="mt-6">
          <p className="text-[10px] font-black uppercase tracking-widest text-[#6B7280] mb-2.5 px-1">
            Recent Entries
          </p>
          <div className="rounded-[18px] bg-white border border-[#EDE6DF] shadow-[0_2px_12px_rgba(0,0,0,0.04)] divide-y divide-[#F0EFEC]">
            {data.slice(-5).reverse().map((entry, i) => (
              <div key={i} className="flex items-center justify-between px-4 py-3">
                <span className="text-[12px] font-bold text-[#1A1A1A]">{entry.label}</span>
                <span className="text-[14px] font-bold" style={{ color: metric.color }}>
                  {entry.value > 0 ? formatValue(entry.value) : '—'}
                </span>
              </div>
            ))}
          </div>
        </div>

        <p className="mt-4 text-center text-[10px] text-[#8E8E8E]">
          Daily history preserved · Updates whenever you log or sync
        </p>
      </div>
    </motion.div>
  );
}

function StatCard({ label, value, color, bg }: { label: string; value: string; color: string; bg: string }) {
  return (
    <div className="rounded-[18px] px-4 py-3" style={{ backgroundColor: bg }}>
      <p className="text-[9px] font-black uppercase tracking-widest opacity-70" style={{ color }}>{label}</p>
      <p className="text-[20px] font-black leading-tight mt-1" style={{ color }}>{value}</p>
    </div>
  );
}
