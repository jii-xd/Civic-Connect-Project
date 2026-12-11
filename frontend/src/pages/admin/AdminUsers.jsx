import { useCallback, useEffect, useState } from 'react';
import * as adminApi from '../../api/admin';
import LoadingState from '../../components/LoadingState';
import ErrorState from '../../components/ErrorState';
import EmptyState from '../../components/EmptyState';
import ConfirmDialog from '../../components/ConfirmDialog';
import { useToast } from '../../contexts/ToastContext';
import { usePagePagination } from '../../hooks/usePagePagination';
import { ROLE_LIST } from '../../utils/constants';
import { relativeTime } from '../../utils/format';

const ROLE_BADGE_COLORS = {
  ADMIN: 'bg-purple-100 text-purple-700',
  OFFICER: 'bg-blue-100 text-blue-700',
  CITIZEN: 'bg-stone-100 text-stone-600',
};

export default function AdminUsers() {
  const toast = useToast();
  const [users, setUsers] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [roleFilter, setRoleFilter] = useState('');
  const [editUser, setEditUser] = useState(null);
  const [saving, setSaving] = useState(false);

  const pagination = usePagePagination();

  useEffect(() => {
    adminApi.listDepartments?.()
      .then((res) => setDepartments(res.items || []))
      .catch(() => {});
  }, []);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const result = await adminApi.listUsers({
        role: roleFilter || undefined,
        page: pagination.page,
        limit: pagination.limit,
      });
      setUsers(result.items || []);
      pagination.setTotal(result.total || 0);
    } catch (err) {
      setError(err.message || 'Failed to load users');
    } finally {
      setLoading(false);
    }
  }, [roleFilter, pagination.page, pagination.limit]);

  useEffect(() => { load(); }, [load]);

  const handleSave = async () => {
    if (!editUser) return;
    try {
      setSaving(true);
      await adminApi.updateUser(editUser.id || editUser._id, {
        role: editUser.role,
        departmentId: editUser.departmentId || null,
        active: editUser.active,
      });
      toast.success('User updated');
      setEditUser(null);
      load();
    } catch (err) {
      toast.error(err.message || 'Failed to update user');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-stone-900">User Management</h1>

      {/* Role filter */}
      <div className="flex items-center gap-2">
        <label className="text-sm font-medium text-stone-600">Filter by role:</label>
        <select
          value={roleFilter}
          onChange={(e) => { setRoleFilter(e.target.value); pagination.reset(); }}
          className="rounded-lg border border-stone-200 px-3 py-1.5 text-sm"
        >
          <option value="">All roles</option>
          {ROLE_LIST.map((r) => (
            <option key={r} value={r}>{r}</option>
          ))}
        </select>
      </div>

      {loading ? (
        <LoadingState message="Loading users…" />
      ) : error ? (
        <ErrorState error={error} onRetry={load} />
      ) : users.length === 0 ? (
        <EmptyState icon="users" title="No users found" />
      ) : (
        <>
          {/* Users table */}
          <div className="overflow-hidden rounded-xl border border-stone-200 bg-white">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-stone-100 bg-stone-50 text-left">
                  <th className="px-4 py-3 font-semibold text-stone-600">Name</th>
                  <th className="px-4 py-3 font-semibold text-stone-600">Email</th>
                  <th className="px-4 py-3 font-semibold text-stone-600">Role</th>
                  <th className="px-4 py-3 font-semibold text-stone-600">Department</th>
                  <th className="px-4 py-3 font-semibold text-stone-600">Status</th>
                  <th className="px-4 py-3 font-semibold text-stone-600">Joined</th>
                  <th className="px-4 py-3 font-semibold text-stone-600">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {users.map((user) => (
                  <tr key={user.id || user._id} className="hover:bg-stone-50/50">
                    <td className="px-4 py-3 font-medium text-stone-800">{user.name}</td>
                    <td className="px-4 py-3 text-stone-600">{user.email}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${ROLE_BADGE_COLORS[user.role] || 'bg-stone-100 text-stone-600'}`}>
                        {user.role}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-stone-600">
                      {user.department?.code || user.department?.name || '—'}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                        user.active ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600'
                      }`}>
                        {user.active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-stone-500 text-xs">
                      {relativeTime(user.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        onClick={() => setEditUser({
                          ...user,
                          id: user.id || user._id,
                          departmentId: user.department?.id || user.department?._id || '',
                        })}
                        className="rounded-lg border border-stone-200 px-3 py-1 text-xs font-medium text-stone-600 hover:bg-stone-50"
                      >
                        Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 pt-2">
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

      {/* Edit modal */}
      {editUser && (
        <ConfirmDialog
          open
          title={`Edit ${editUser.name}`}
          confirmLabel={saving ? 'Saving…' : 'Save Changes'}
          onConfirm={handleSave}
          onCancel={() => setEditUser(null)}
          loading={saving}
        >
          <div className="mt-4 space-y-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-stone-700">Role</label>
              <select
                value={editUser.role}
                onChange={(e) => setEditUser((prev) => ({ ...prev, role: e.target.value }))}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              >
                {ROLE_LIST.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </div>

            {editUser.role === 'OFFICER' && (
              <div>
                <label className="mb-1 block text-sm font-medium text-stone-700">Department</label>
                <select
                  value={editUser.departmentId || ''}
                  onChange={(e) => setEditUser((prev) => ({ ...prev, departmentId: e.target.value }))}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                >
                  <option value="">None</option>
                  {departments.map((d) => (
                    <option key={d.id || d._id} value={d.id || d._id}>
                      {d.code} — {d.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="user-active"
                checked={editUser.active}
                onChange={(e) => setEditUser((prev) => ({ ...prev, active: e.target.checked }))}
                className="rounded border-stone-300 text-teal-600 focus:ring-teal-500"
              />
              <label htmlFor="user-active" className="text-sm text-stone-700">Active</label>
            </div>
          </div>
        </ConfirmDialog>
      )}
    </div>
  );
}
