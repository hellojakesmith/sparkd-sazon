import { useMemo, useState } from 'react';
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
  ReferenceLine,
} from 'recharts';
import { spring, tap } from '../lib/motion';

const SPRING_SNAPPY = spring.snappy;

type MetricKey = 'steps' | 'exercise' | 'activeCal' | 'sleep' | 'weight';
type PeriodKey = 'day' | 'week' | 'month' | 'year';

interface MetricMeta {
  key: MetricKey;
  label: string;
  unit: string;
  icon: React.ElementType;
  color: string;
  bg: string;
  goal: number;
  chart: 'bar' | 'area';
  format: (n: number) => string;
}

const METRICS: MetricMeta[] = [
  { key: 'weight',    label: 'Weight',     unit: ' kg',   icon: Scale,      color: '#2F5D50', bg: '#EDF4F2', goal: 72,     chart: 'area', format: (n) => `${n.toFixed(1)} kg` },
  { key: 'steps',     label: 'Steps',      unit: '',      icon: Footprints, color: '#B06A4E', bg: '#FDF1EC', goal: 10_000, chart: 'bar',  format: (n) => n.toLocaleString() },
  { key: 'activeCal', label: 'Active Cal', unit: ' kcal', icon: Flame,      color: '#8A9A5B', bg: '#EEF4E8', goal: 600,    chart: 'bar',  format: (n) => `${Math.round(n)} kcal` },
  { key: 'exercise',  label: 'Exercise',   unit: ' min',  icon: Dumbbell,   color: '#2F5D50', bg: '#EDF4F2', goal: 45,     chart: 'bar',  format: (n) => `${Math.round(n)} min` },
  { key: 'sleep',     label: 'Sleep',      unit: '',      icon: Timer,      color: '#6B4F9A', bg: '#EEEAF4', goal: 480,    chart: 'bar',  format: (n) => `${Math.floor(n / 60)}h ${Math.round(n % 60)}m` },
];

const PERIODS: { key: PeriodKey; label: string; days: number }[] = [
  { key: 'day',   label: 'Day',   days: 1   },
  { key: 'week',  label: 'Week',  days: 7   },
  { key: 'month', label: 'Month', days: 30  },
  { key: 'year',  label: 'Year',  days: 365 },
];

function seededRand(seed: number) {
  let s = seed;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

function generateSeries(metric: MetricKey, period: PeriodKey): { label: string; value: number }[] {
  const rand = seededRand(metric.length * 17 + period.length * 31);
  const sample = (base: number, jitter: number, floor = 0) =>
    Math.max(floor, Math.round(base + (rand() - 0.5) * jitter));

  const days = PERIODS.find((p) => p.key === period)!.days;
  const today = new Date();

  if (period === 'day') {
    return Array.from({ length: 24 }, (_, h) => ({
      label: `${h}h`,
      value:
        metric === 'steps'     ? sample(420, 600) :
        metric === 'exercise'  ? (h >= 7 && h <= 19 && rand() < 0.15 ? sample(20, 25, 5) : 0) :
        metric === 'activeCal' ? sample(22, 40) :
        metric === 'sleep'     ? (h < 7 ? sample(50, 20, 0) : 0) :
                                  sample(0, 0),
    }));
  }

  return Array.from({ length: days }, (_, i) => {
    const d = new Date(today);
    d.setDate(d.getDate() - (days - 1 - i));
    const label =
      period === 'week'  ? d.toLocaleDateString(undefined, { weekday: 'short' }) :
      period === 'month' ? d.toLocaleDateString(undefined, { day: 'numeric' }) :
                            d.toLocaleDateString(undefined, { month: 'short' });
    const value =
      metric === 'steps'     ? sample(8500, 4500) :
      metric === 'exercise'  ? (rand() < 0.7 ? sample(35, 30, 0) : 0) :
      metric === 'activeCal' ? sample(450, 350, 0) :
      metric === 'sleep'     ? sample(440, 90, 240) :
      /* weight */              +(77.5 + (rand() - 0.5) * 0.6 - i * 0.04).toFixed(1);
    return { label, value };
  });
}

function computeStats(data: { value: number }[]) {
  const values = data.map((d) => d.value).filter((v) => v > 0);
  if (values.length === 0) return { avg: 0, min: 0, max: 0, total: 0 };
  const total = values.reduce((s, v) => s + v, 0);
  return {
    avg: total / values.length,
    min: Math.min(...values),
    max: Math.max(...values),
    total,
  };
}

export function MetricsMockup() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialMetric = (searchParams.get('metric') as MetricKey) || 'weight';
  const [metricKey, setMetricKey] = useState<MetricKey>(initialMetric);
  const [periodKey, setPeriodKey] = useState<PeriodKey>('week');

  const metric = METRICS.find((m) => m.key === metricKey)!;
  const period = PERIODS.find((p) => p.key === periodKey)!;
  const Icon = metric.icon;

  const data = useMemo(() => generateSeries(metric.key, period.key), [metric.key, period.key]);
  const stats = useMemo(() => computeStats(data), [data]);

  const isWeight = metric.key === 'weight';
  const isSleep = metric.key === 'sleep';
  const currentValue = isWeight ? data[data.length - 1]?.value ?? 0 : stats.avg;
  const trendValue = isWeight ? +(data[data.length - 1].value - data[0].value).toFixed(1) : 0;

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
                  selected
                    ? 'bg-[#111111] shadow-[0_8px_20px_rgba(0,0,0,0.18)]'
                    : 'bg-[#F5F5F5]'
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
                    ? currentValue.toFixed(1)
                    : isSleep
                    ? Math.floor(currentValue / 60)
                    : Math.round(currentValue).toLocaleString()}
                </p>
                {isSleep ? (
                  <>
                    <span className="text-[18px] font-bold opacity-70" style={{ color: metric.color }}>h</span>
                    {Math.round(currentValue % 60) > 0 && (
                      <>
                        <span className="text-[20px] font-black ml-1" style={{ color: metric.color }}>
                          {Math.round(currentValue % 60)}
                        </span>
                        <span className="text-[18px] font-bold opacity-70" style={{ color: metric.color }}>m</span>
                      </>
                    )}
                  </>
                ) : (
                  <span className="text-[18px] font-bold opacity-70" style={{ color: metric.color }}>{metric.unit}</span>
                )}
              </div>
              <p className="text-[11px] mt-1.5 font-semibold" style={{ color: metric.color, opacity: 0.7 }}>
                Goal: {metric.format(metric.goal)}
                {!isWeight && stats.avg > 0 && (
                  <>
                    {' · '}
                    {Math.round((stats.avg / metric.goal) * 100)}% of goal
                  </>
                )}
              </p>
            </div>
            <div className="rounded-full p-2.5" style={{ backgroundColor: `${metric.color}22` }}>
              <Icon className="w-5 h-5" style={{ color: metric.color }} />
            </div>
          </div>

          {isWeight && (
            <div className="mt-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/60">
              {trendValue < 0 ? (
                <TrendingDown className="w-3 h-3" style={{ color: metric.color }} strokeWidth={2.5} />
              ) : trendValue > 0 ? (
                <TrendingUp className="w-3 h-3 text-[#B06A4E]" strokeWidth={2.5} />
              ) : (
                <Minus className="w-3 h-3 text-[#8E8E8E]" />
              )}
              <span className="text-[11px] font-black" style={{ color: trendValue < 0 ? metric.color : trendValue > 0 ? '#B06A4E' : '#8E8E8E' }}>
                {trendValue > 0 ? '+' : ''}{trendValue} kg this {period.label.toLowerCase()}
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
              {period.label === 'Day' ? 'Last 24 hours' : `Last ${period.days} days`}
            </p>
            <p className="text-[10px] font-bold text-[#8E8E8E]">
              {data.length} data point{data.length === 1 ? '' : 's'}
            </p>
          </div>
          <div style={{ height: 220 }}>
            <ResponsiveContainer width="100%" height="100%">
              {metric.chart === 'area' ? (
                <AreaChart data={data} margin={{ top: 8, right: 10, bottom: 0, left: 0 }}>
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
                    formatter={(value: number) => [metric.format(value), metric.label]}
                  />
                  <Area type="monotone" dataKey="value" stroke={metric.color} strokeWidth={2.5} fill={`url(#grad-${metric.key})`} dot={{ r: 0 }} activeDot={{ r: 5, fill: metric.color, stroke: 'white', strokeWidth: 2 }} />
                  <ReferenceLine y={metric.goal} stroke={metric.color} strokeDasharray="3 3" strokeOpacity={0.4} />
                </AreaChart>
              ) : (
                <BarChart data={data} margin={{ top: 8, right: 10, bottom: 0, left: 0 }}>
                  <CartesianGrid strokeDasharray="2 4" stroke="#EDE6DF" vertical={false} />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: '#8E8E8E' }} interval="preserveStartEnd" />
                  <YAxis hide />
                  <Tooltip
                    contentStyle={{ borderRadius: 12, border: '1px solid #EDE6DF', boxShadow: '0 8px 18px rgba(26,26,26,0.08)', fontSize: 12 }}
                    labelStyle={{ color: '#6B7280', fontWeight: 600 }}
                    formatter={(value: number) => [metric.format(value), metric.label]}
                  />
                  <Bar dataKey="value" radius={[6, 6, 0, 0]} fill={metric.color} />
                  <ReferenceLine y={metric.goal} stroke={metric.color} strokeDasharray="3 3" strokeOpacity={0.4} />
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>

        {/* Stats grid */}
        <div className="mt-5 grid grid-cols-2 gap-2">
          <StatCard label="Average"      value={metric.format(stats.avg)}      color={metric.color} bg={metric.bg} />
          <StatCard label={isWeight ? 'Lowest' : 'Best day'} value={isWeight ? metric.format(stats.min) : metric.format(stats.max)} color={metric.color} bg={metric.bg} />
          <StatCard label={isWeight ? 'Highest' : 'Total'}   value={isWeight ? metric.format(stats.max) : metric.format(stats.total)} color={metric.color} bg={metric.bg} />
          <StatCard label="Days tracked" value={`${data.filter((d) => d.value > 0).length} / ${data.length}`} color={metric.color} bg={metric.bg} />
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
                  {entry.value > 0 ? metric.format(entry.value) : '—'}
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
