import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import * as officerApi from '../../api/officer';
import DashboardCard from '../../components/DashboardCard';
import ComplaintCard from '../../components/ComplaintCard';
import LoadingState from '../../components/LoadingState';
import ErrorState from '../../components/ErrorState';
import EmptyState from '../../components/EmptyState';
import Icon from '../../components/Icon';
import { useAuth } from '../../contexts/AuthContext';
import { statusLabel, departmentShortLabel } from '../../utils/format';

export default function OfficerDashboard() {
  const { department } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const result = await officerApi.dashboard();
      setData(result);
    } catch (err) {
      setError(err.message || 'Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  if (loading) return <LoadingState message="Loading dashboard…" />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!data) return <EmptyState icon="chart" title="No data" />;

  const { counts, recent } = data;

  const cards = [
    { label: 'Total', value: counts.total, icon: 'layers', color: 'text-teal-600' },
    { label: 'New', value: counts.new, icon: 'inbox', color: 'text-amber-600' },
    { label: 'Acknowledged', value: counts.acknowledged, icon: 'eye', color: 'text-blue-600' },
    { label: 'In Progress', value: counts.inProgress, icon: 'wrench', color: 'text-cyan-600' },
    { label: 'Resolved', value: counts.resolved, icon: 'check', color: 'text-emerald-600' },
    { label: 'High Priority', value: counts.highPriority, icon: 'alert', color: 'text-red-600' },
  ];

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-stone-900">
          Officer Dashboard
        </h1>
        {department && (
          <p className="mt-1 text-sm text-stone-500">
            {departmentShortLabel(department)}
          </p>
        )}
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {cards.map((card) => (
          <DashboardCard
            key={card.label}
            label={card.label}
            value={card.value}
            icon={card.icon}
            className={card.color}
          />
        ))}
      </div>

      {/* Recent complaints */}
      <section>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-stone-800">Recent Reports</h2>
          <Link
            to="/officer/complaints"
            className="text-sm font-medium text-teal-600 hover:text-teal-700"
          >
            View all →
          </Link>
        </div>

        {recent?.length > 0 ? (
          <div className="space-y-3">
            {recent.map((complaint) => (
              <ComplaintCard
                key={complaint.id || complaint._id}
                complaint={complaint}
                detailBase="/officer/complaints"
              />
            ))}
          </div>
        ) : (
          <EmptyState icon="inbox" title="No reports yet" subtitle="Reports assigned to your department will appear here." />
        )}
      </section>
    </div>
  );
}
