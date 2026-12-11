import { useCallback, useEffect, useState } from 'react';
import * as adminApi from '../../api/admin';
import ComplaintCard from '../../components/ComplaintCard';
import FilterPanel from '../../components/FilterPanel';
import LoadingState from '../../components/LoadingState';
import ErrorState from '../../components/ErrorState';
import EmptyState from '../../components/EmptyState';
import { usePagePagination } from '../../hooks/usePagePagination';
import {
  STATUS_LIST,
  SEVERITY_LIST,
  CATEGORY_LIST,
  OFFICER_SORT_OPTIONS,
} from '../../utils/constants';

export default function AdminComplaints() {
  const [items, setItems] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [filters, setFilters] = useState({
    status: '',
    severity: '',
    category: '',
    departmentId: '',
    sort: '-createdAt',
  });

  const pagination = usePagePagination();

  // Load departments once for filter dropdown
  useEffect(() => {
    adminApi.listDepartments?.()
      .then((res) => setDepartments(res.items || []))
      .catch(() => {});
  }, []);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const result = await adminApi.listComplaints({
        ...filters,
        page: pagination.page,
        limit: pagination.limit,
      });
      setItems(result.items || []);
      pagination.setTotal(result.total || 0);
    } catch (err) {
      setError(err.message || 'Failed to load complaints');
    } finally {
      setLoading(false);
    }
  }, [filters, pagination.page, pagination.limit]);

  useEffect(() => { load(); }, [load]);

  const filterOptions = [
    {
      key: 'status',
      label: 'Status',
      options: [{ value: '', label: 'All statuses' }, ...STATUS_LIST.map((s) => ({ value: s, label: s.replace('_', ' ') }))],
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
    {
      key: 'departmentId',
      label: 'Department',
      options: [
        { value: '', label: 'All departments' },
        ...departments.map((d) => ({ value: d.id || d._id, label: d.code || d.name })),
      ],
    },
    {
      key: 'sort',
      label: 'Sort',
      options: OFFICER_SORT_OPTIONS,
    },
  ];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-stone-900">All Complaints</h1>

      <FilterPanel
        filters={filters}
        onChange={(key, value) => {
          setFilters((prev) => ({ ...prev, [key]: value }));
          pagination.reset();
        }}
        options={filterOptions}
      />

      {loading ? (
        <LoadingState message="Loading complaints…" />
      ) : error ? (
        <ErrorState error={error} onRetry={load} />
      ) : items.length === 0 ? (
        <EmptyState icon="inbox" title="No complaints found" />
      ) : (
        <>
          <div className="space-y-3">
            {items.map((complaint) => (
              <ComplaintCard
                key={complaint.id || complaint._id}
                complaint={complaint}
                detailBase="/admin/complaints"
                showDepartment
              />
            ))}
          </div>
          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 pt-4">
              <button
                onClick={() => pagination.prev()}
                disabled={pagination.page <= 1}
                className="rounded-lg border border-stone-200 px-3 py-1.5 text-sm font-medium text-stone-600 hover:bg-stone-50 disabled:opacity-40"
              >
                Previous
              </button>
              <span className="text-sm text-stone-500">
                Page {pagination.page} of {pagination.totalPages}
              </span>
              <button
                onClick={() => pagination.next()}
                disabled={!pagination.hasMore}
                className="rounded-lg border border-stone-200 px-3 py-1.5 text-sm font-medium text-stone-600 hover:bg-stone-50 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
