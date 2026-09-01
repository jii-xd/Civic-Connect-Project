import { useCallback, useEffect, useState } from 'react';
import * as adminApi from '../../api/admin';
import DashboardCard from '../../components/DashboardCard';
import LoadingState from '../../components/LoadingState';
import ErrorState from '../../components/ErrorState';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  LineChart,
  Line,
} from 'recharts';

const STATUS_COLORS = {
  SUBMITTED: '#f59e0b',
  ACKNOWLEDGED: '#3b82f6',
  IN_PROGRESS: '#06b6d4',
  RESOLVED: '#10b981',
  CLOSED: '#6b7280',
  MERGED: '#a78bfa',
  FAILED: '#ef4444',
  PROCESSING: '#d1d5db',
};

const CHART_PALETTE = [
  '#0d9488', '#0ea5e9', '#f59e0b', '#ef4444', '#8b5cf6',
  '#ec4899', '#14b8a6', '#f97316', '#6366f1', '#84cc16',
  '#64748b', '#22d3ee', '#e11d48', '#a3e635',
];

export default function AdminDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const result = await adminApi.dashboard();
      setData(result);
    } catch (err) {
      setError(err.message || 'Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  if (loading) return <LoadingState message="Loading analytics…" />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!data) return null;

  const {
    totals,
    byStatus,
    byCategory,
    byDepartment,
    overTime,
    resolutionRate,
    avgResolutionHours,
  } = data;

  const topCards = [
    { label: 'Total Reports', value: totals, icon: 'layers', color: 'text-teal-600' },
    {
      label: 'Resolution Rate',
      value: `${Math.round(resolutionRate * 100)}%`,
      icon: 'check',
      color: 'text-emerald-600',
    },
    {
      label: 'Avg. Resolution',
      value: `${avgResolutionHours}h`,
      icon: 'clock',
      color: 'text-blue-600',
    },
  ];

  const statusData = (byStatus || []).map((s) => ({
    name: s.status?.replace('_', ' ') || 'Unknown',
    value: s.count,
    fill: STATUS_COLORS[s.status] || '#94a3b8',
  }));

  const categoryData = (byCategory || []).slice(0, 10).map((c) => ({
    name: c.category?.replace(/_/g, ' ') || 'OTHER',
    count: c.count,
  }));

  const deptData = (byDepartment || []).slice(0, 10).map((d) => ({
    name: d.code || d.department?.split(' - ')[0] || 'Unknown',
    count: d.count,
  }));

  const timeData = (overTime || []).map((d) => ({
    date: d.date?.slice(5) || '',
    count: d.count,
  }));

  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-bold text-stone-900">Admin Dashboard</h1>

      {/* Top stat cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {topCards.map((card) => (
          <DashboardCard key={card.label} {...card} />
        ))}
      </div>

      {/* Charts grid */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Status donut */}
        <section className="rounded-xl border border-stone-200 bg-white p-6">
          <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-stone-500">
            By Status
          </h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={statusData}
                  cx="50%"
                  cy="50%"
                  innerRadius={50}
                  outerRadius={90}
                  paddingAngle={2}
                  dataKey="value"
                  label={({ name, value }) => `${name} (${value})`}
                  labelLine={false}
                >
                  {statusData.map((entry, i) => (
                    <Cell key={i} fill={entry.fill} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Category bar */}
        <section className="rounded-xl border border-stone-200 bg-white p-6">
          <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-stone-500">
            By Category
          </h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryData} layout="vertical" margin={{ left: 80 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
                <XAxis type="number" />
                <YAxis dataKey="name" type="category" tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#0d9488" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Department bar */}
        <section className="rounded-xl border border-stone-200 bg-white p-6">
          <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-stone-500">
            By Department
          </h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={deptData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} angle={-30} textAnchor="end" height={60} />
                <YAxis />
                <Tooltip />
                <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                  {deptData.map((_entry, i) => (
                    <Cell key={i} fill={CHART_PALETTE[i % CHART_PALETTE.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Over-time line chart */}
        <section className="rounded-xl border border-stone-200 bg-white p-6">
          <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-stone-500">
            Last 30 Days
          </h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={timeData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis />
                <Tooltip />
                <Line
                  type="monotone"
                  dataKey="count"
                  stroke="#0d9488"
                  strokeWidth={2}
                  dot={{ r: 3, fill: '#0d9488' }}
                  activeDot={{ r: 5 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>
    </div>
  );
}
