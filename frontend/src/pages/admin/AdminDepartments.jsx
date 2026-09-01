import { useCallback, useEffect, useState } from 'react';
import * as adminApi from '../../api/admin';
import LoadingState from '../../components/LoadingState';
import ErrorState from '../../components/ErrorState';
import EmptyState from '../../components/EmptyState';
import ConfirmDialog from '../../components/ConfirmDialog';
import { useToast } from '../../contexts/ToastContext';
import { CATEGORY_LIST } from '../../utils/constants';

export default function AdminDepartments() {
  const toast = useToast();
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [editDept, setEditDept] = useState(null);
  const [isNew, setIsNew] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const result = await adminApi.listDepartments();
      setDepartments(result.items || []);
    } catch (err) {
      setError(err.message || 'Failed to load departments');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleSave = async () => {
    if (!editDept) return;
    try {
      setSaving(true);
      if (isNew) {
        await adminApi.createDepartment({
          name: editDept.name,
          code: editDept.code,
          supportedCategories: editDept.supportedCategories,
          contactEmail: editDept.contactEmail,
          contactPhone: editDept.contactPhone,
          active: editDept.active,
        });
        toast.success('Department created');
      } else {
        await adminApi.updateDepartment(editDept.id || editDept._id, {
          name: editDept.name,
          supportedCategories: editDept.supportedCategories,
          contactEmail: editDept.contactEmail,
          contactPhone: editDept.contactPhone,
          active: editDept.active,
        });
        toast.success('Department updated');
      }
      setEditDept(null);
      load();
    } catch (err) {
      toast.error(err.message || 'Failed to save department');
    } finally {
      setSaving(false);
    }
  };

  const openNew = () => {
    setIsNew(true);
    setEditDept({
      name: '',
      code: '',
      supportedCategories: [],
      contactEmail: '',
      contactPhone: '',
      active: true,
    });
  };

  const openEdit = (dept) => {
    setIsNew(false);
    setEditDept({
      ...dept,
      id: dept.id || dept._id,
      supportedCategories: dept.supportedCategories || [],
    });
  };

  const toggleCategory = (cat) => {
    setEditDept((prev) => {
      const cats = prev.supportedCategories || [];
      return {
        ...prev,
        supportedCategories: cats.includes(cat)
          ? cats.filter((c) => c !== cat)
          : [...cats, cat],
      };
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-stone-900">Departments</h1>
        <button
          onClick={openNew}
          className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700"
        >
          + Add Department
        </button>
      </div>

      {loading ? (
        <LoadingState message="Loading departments…" />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : departments.length === 0 ? (
        <EmptyState icon="building" title="No departments yet" subtitle="Create your first department." />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {departments.map((dept) => (
            <div
              key={dept.id || dept._id}
              className="rounded-xl border border-stone-200 bg-white p-5 hover:shadow-sm transition-shadow"
            >
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="font-semibold text-stone-800">{dept.name}</h3>
                  <p className="mt-0.5 text-xs font-mono text-stone-500">{dept.code}</p>
                </div>
                <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                  dept.active ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600'
                }`}>
                  {dept.active ? 'Active' : 'Inactive'}
                </span>
              </div>

              <div className="mt-3">
                <p className="text-xs text-stone-500">Categories:</p>
                <div className="mt-1 flex flex-wrap gap-1">
                  {(dept.supportedCategories || []).map((cat) => (
                    <span
                      key={cat}
                      className="rounded-full bg-stone-100 px-2 py-0.5 text-xs text-stone-600"
                    >
                      {cat.replace(/_/g, ' ')}
                    </span>
                  ))}
                  {(!dept.supportedCategories || dept.supportedCategories.length === 0) && (
                    <span className="text-xs text-stone-400">None specified</span>
                  )}
                </div>
              </div>

              {(dept.contactEmail || dept.contactPhone) && (
                <div className="mt-3 text-xs text-stone-500">
                  {dept.contactEmail && <p>📧 {dept.contactEmail}</p>}
                  {dept.contactPhone && <p>📞 {dept.contactPhone}</p>}
                </div>
              )}

              <button
                onClick={() => openEdit(dept)}
                className="mt-4 w-full rounded-lg border border-stone-200 py-1.5 text-sm font-medium text-stone-600 hover:bg-stone-50"
              >
                Edit
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Edit / Create modal */}
      {editDept && (
        <ConfirmDialog
          open
          title={isNew ? 'Create Department' : `Edit ${editDept.code}`}
          confirmLabel={saving ? 'Saving…' : (isNew ? 'Create' : 'Save Changes')}
          onConfirm={handleSave}
          onCancel={() => setEditDept(null)}
          loading={saving}
        >
          <div className="mt-4 space-y-4 max-h-[60vh] overflow-y-auto">
            <div>
              <label className="mb-1 block text-sm font-medium text-stone-700">Name</label>
              <input
                type="text"
                value={editDept.name}
                onChange={(e) => setEditDept((prev) => ({ ...prev, name: e.target.value }))}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                placeholder="Department name"
              />
            </div>

            {isNew && (
              <div>
                <label className="mb-1 block text-sm font-medium text-stone-700">Code</label>
                <input
                  type="text"
                  value={editDept.code}
                  onChange={(e) => setEditDept((prev) => ({ ...prev, code: e.target.value.toUpperCase() }))}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm font-mono focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                  placeholder="DEPT_CODE"
                />
              </div>
            )}

            <div>
              <label className="mb-1 block text-sm font-medium text-stone-700">Contact Email</label>
              <input
                type="email"
                value={editDept.contactEmail || ''}
                onChange={(e) => setEditDept((prev) => ({ ...prev, contactEmail: e.target.value }))}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-stone-700">Contact Phone</label>
              <input
                type="text"
                value={editDept.contactPhone || ''}
                onChange={(e) => setEditDept((prev) => ({ ...prev, contactPhone: e.target.value }))}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium text-stone-700">Supported Categories</label>
              <div className="grid grid-cols-2 gap-1.5">
                {CATEGORY_LIST.map((cat) => (
                  <label key={cat} className="flex items-center gap-2 text-xs text-stone-600">
                    <input
                      type="checkbox"
                      checked={(editDept.supportedCategories || []).includes(cat)}
                      onChange={() => toggleCategory(cat)}
                      className="rounded border-stone-300 text-teal-600 focus:ring-teal-500"
                    />
                    {cat.replace(/_/g, ' ')}
                  </label>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="dept-active"
                checked={editDept.active}
                onChange={(e) => setEditDept((prev) => ({ ...prev, active: e.target.checked }))}
                className="rounded border-stone-300 text-teal-600 focus:ring-teal-500"
              />
              <label htmlFor="dept-active" className="text-sm text-stone-700">Active</label>
            </div>
          </div>
        </ConfirmDialog>
      )}
    </div>
  );
}
