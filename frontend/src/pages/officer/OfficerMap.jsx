import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import * as officerApi from '../../api/officer';
import ComplaintMap from '../../components/ComplaintMap';
import LoadingState from '../../components/LoadingState';
import ErrorState from '../../components/ErrorState';
import FilterPanel from '../../components/FilterPanel';
import { CHENNAI_CENTER, PUBLIC_STATUS_LIST, SEVERITY_LIST, CATEGORY_LIST } from '../../utils/constants';
import { complaintId } from '../../utils/complaint';

export default function OfficerMap() {
  const navigate = useNavigate();
  const [complaints, setComplaints] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [filters, setFilters] = useState({
    status: '',
    severity: '',
    category: '',
  });

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const result = await officerApi.listComplaints({
        ...filters,
        limit: 200,
        page: 1,
      });
      setComplaints(result.items || []);
    } catch (err) {
      setError(err.message || 'Failed to load map data');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => { load(); }, [load]);

  const filterOptions = [
    {
      key: 'status',
      label: 'Status',
      options: [{ value: '', label: 'All statuses' }, ...PUBLIC_STATUS_LIST.map((s) => ({ value: s, label: s.replace('_', ' ') }))],
    },
    {
      key: 'severity',
      label: 'Severity',
      options: [{ value: '', label: 'All severities' }, ...SEVERITY_LIST.map((s) => ({ value: s, label: s }))],
    },
    {
      key: 'category',
      label: 'Category',
      options: [{ value: '', label: 'All categories' }, ...CATEGORY_LIST.map((c) => ({ value: c, label: c.replace(/_/g, ' ') }))],
    },
  ];

  const handleMarkerClick = (complaint) => {
    const id = complaintId(complaint);
    if (id) navigate(`/officer/complaints/${id}`);
  };

  if (error) return <ErrorState message={error} onRetry={load} />;

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-stone-900">Map View</h1>

      <FilterPanel
        filters={filters}
        onChange={(key, value) => setFilters((prev) => ({ ...prev, [key]: value }))}
        options={filterOptions}
      />

      <div className="relative h-[calc(100vh-16rem)] rounded-xl border border-stone-200 overflow-hidden">
        {loading && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/70">
            <LoadingState message="Loading map…" />
          </div>
        )}
        <ComplaintMap
          complaints={complaints}
          center={CHENNAI_CENTER}
          zoom={12}
          onMarkerClick={handleMarkerClick}
          className="h-full w-full"
        />
      </div>

      <p className="text-center text-xs text-stone-400">
        {complaints.length} complaints plotted
      </p>
    </div>
  );
}
