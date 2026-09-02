import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import * as officerApi from '../../api/officer';
import StatusBadge from '../../components/StatusBadge';
import SeverityBadge from '../../components/SeverityBadge';
import ComplaintTimeline from '../../components/ComplaintTimeline';
import CommentSection from '../../components/CommentSection';
import ComplaintMap from '../../components/ComplaintMap';
import ConfirmDialog from '../../components/ConfirmDialog';
import LoadingState from '../../components/LoadingState';
import ErrorState from '../../components/ErrorState';
import Icon from '../../components/Icon';
import ImageUploader from '../../components/ImageUploader';
import { useToast } from '../../contexts/ToastContext';
import {
  complaintId as getComplaintId,
  categoryOf,
  severityOf,
  statusOf,
  addressOf,
  latLngOf,
  imageUrlOf,
  departmentOf,
  reporterOf,
  transcriptOf,
} from '../../utils/complaint';
import {
  categoryLabel,
  subcategoryLabel,
  departmentLabel,
  relativeTime,
  dateTime,
  mediaUrl,
} from '../../utils/format';
import {
  ALLOWED_TRANSITIONS,
  STATUS_ACTIONS,
} from '../../utils/constants';

export default function OfficerComplaintDetail() {
  const { id } = useParams();
  const toast = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionDialog, setActionDialog] = useState(null);
  const [remark, setRemark] = useState('');
  const [resolutionImage, setResolutionImage] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const result = await officerApi.getComplaint(id);
      setData(result);
    } catch (err) {
      setError(err.message || 'Failed to load complaint');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const handleStatusChange = async (targetStatus) => {
    try {
      setSubmitting(true);
      const result = await officerApi.updateStatus(id, {
        status: targetStatus,
        remark,
        image: resolutionImage,
      });
      setData((prev) => ({
        ...prev,
        ...result.complaint,
        statusHistory: result.statusHistory || prev?.statusHistory,
      }));
      setActionDialog(null);
      setRemark('');
      setResolutionImage(null);
      toast.success(`Status updated to ${targetStatus.replace('_', ' ').toLowerCase()}`);
    } catch (err) {
      toast.error(err.message || 'Failed to update status');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <LoadingState message="Loading complaint…" />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!data) return <ErrorState message="Complaint not found" />;

  const complaint = data.complaint || data;
  const status = statusOf(complaint);
  const transitions = ALLOWED_TRANSITIONS[status] || [];
  const point = latLngOf(complaint);
  const reporter = reporterOf(complaint);
  const dept = departmentOf(complaint);
  const imgUrl = imageUrlOf(complaint);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex-1">
          <h1 className="text-2xl font-bold text-stone-900">{complaint.title}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <StatusBadge status={status} />
            <SeverityBadge severity={severityOf(complaint)} />
            <span className="text-sm text-stone-500">
              {categoryLabel(categoryOf(complaint))}
            </span>
          </div>
        </div>
      </div>

      {/* Action bar */}
      {transitions.length > 0 && (
        <div className="flex flex-wrap gap-2 rounded-xl border border-stone-200 bg-white p-4">
          {transitions.map((targetStatus) => {
            const action = STATUS_ACTIONS[targetStatus];
            if (!action) return null;
            return (
              <button
                key={targetStatus}
                onClick={() => setActionDialog(targetStatus)}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
                  action.tone === 'primary'
                    ? 'bg-teal-600 text-white hover:bg-teal-700'
                    : action.tone === 'accent'
                    ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                    : 'border border-stone-300 bg-white text-stone-700 hover:bg-stone-50'
                }`}
              >
                <Icon name={action.icon} size={16} />
                {action.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Details grid */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Left: info */}
        <div className="space-y-6 lg:col-span-2">
          {/* Description */}
          <section className="rounded-xl border border-stone-200 bg-white p-6">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-stone-500">Description</h2>
            <p className="whitespace-pre-wrap text-stone-700">{complaint.description}</p>

            {transcriptOf(complaint) && (
              <div className="mt-4 rounded-lg bg-stone-50 p-4">
                <h3 className="mb-1 text-xs font-semibold uppercase text-stone-500">Voice transcript</h3>
                <p className="text-sm text-stone-600">{transcriptOf(complaint)}</p>
              </div>
            )}
          </section>

          {/* Image */}
          {imgUrl && (
            <section className="rounded-xl border border-stone-200 bg-white p-4">
              <img
                src={mediaUrl(imgUrl)}
                alt="Complaint"
                className="max-h-96 w-full rounded-lg object-cover"
              />
            </section>
          )}

          {/* Timeline */}
          {data.statusHistory?.length > 0 && (
            <section className="rounded-xl border border-stone-200 bg-white p-6">
              <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-stone-500">Timeline</h2>
              <ComplaintTimeline history={data.statusHistory} complaintId={complaint.id || complaint._id} />
            </section>
          )}

          {/* Comments */}
          <CommentSection complaintId={getComplaintId(complaint)} />
        </div>

        {/* Right: meta + map */}
        <div className="space-y-6">
          <section className="rounded-xl border border-stone-200 bg-white p-6">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-stone-500">Details</h2>
            <dl className="space-y-3 text-sm">
              <div>
                <dt className="text-stone-500">Reporter</dt>
                <dd className="font-medium text-stone-800">{reporter?.name || 'Anonymous'}</dd>
              </div>
              <div>
                <dt className="text-stone-500">Department</dt>
                <dd className="font-medium text-stone-800">{departmentLabel(dept)}</dd>
              </div>
              <div>
                <dt className="text-stone-500">Category</dt>
                <dd className="font-medium text-stone-800">{categoryLabel(categoryOf(complaint))}</dd>
              </div>
              <div>
                <dt className="text-stone-500">Address</dt>
                <dd className="font-medium text-stone-800">{addressOf(complaint) || 'N/A'}</dd>
              </div>
              <div>
                <dt className="text-stone-500">Filed</dt>
                <dd className="font-medium text-stone-800">{dateTime(complaint.createdAt)}</dd>
              </div>
              <div>
                <dt className="text-stone-500">Last updated</dt>
                <dd className="font-medium text-stone-800">{relativeTime(complaint.updatedAt)}</dd>
              </div>
            </dl>
          </section>

          {point && (
            <section className="rounded-xl border border-stone-200 bg-white p-2">
              <div className="h-64 rounded-lg overflow-hidden">
                <ComplaintMap
                  complaints={[complaint]}
                  center={point}
                  zoom={16}
                  className="h-full w-full"
                />
              </div>
            </section>
          )}
        </div>
      </div>

      {/* Action dialog */}
      {actionDialog && (
        <ConfirmDialog
          open
          title={STATUS_ACTIONS[actionDialog]?.label || actionDialog}
          message={STATUS_ACTIONS[actionDialog]?.prompt || 'Confirm this action?'}
          confirmLabel={submitting ? (STATUS_ACTIONS[actionDialog]?.running || 'Updating…') : (STATUS_ACTIONS[actionDialog]?.label || 'Confirm')}
          onConfirm={() => handleStatusChange(actionDialog)}
          onCancel={() => { setActionDialog(null); setRemark(''); setResolutionImage(null); }}
          loading={submitting}
        >
          <div className="mt-4 space-y-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-stone-700">
                Remark (optional)
              </label>
              <textarea
                value={remark}
                onChange={(e) => setRemark(e.target.value)}
                rows={3}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
                placeholder="Add a note for the reporter…"
              />
            </div>
            {actionDialog === 'RESOLVED' && (
              <div>
                <label className="mb-1 block text-sm font-medium text-stone-700">
                  Resolution photo (optional)
                </label>
                <ImageUploader
                  onFile={setResolutionImage}
                  file={resolutionImage}
                  compact
                />
              </div>
            )}
          </div>
        </ConfirmDialog>
      )}
    </div>
  );
}
