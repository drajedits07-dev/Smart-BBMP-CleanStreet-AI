import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Plus,
  Search,
  Upload,
} from 'lucide-react';
import { apiFetch, uploadImage } from '../lib/api.ts';
import type { Complaint, ComplaintStatus, User, Ward, WorkerSummary } from '../types.ts';

interface ComplaintsViewProps {
  user: User;
  wards: Ward[];
}

const STATUSES: Array<'all' | ComplaintStatus> = [
  'all',
  'Submitted',
  'Verified',
  'Assigned',
  'In Progress',
  'Resolved',
  'Rejected',
];

const CATEGORIES = [
  'Overflowing Public Bin',
  'Illegal Dumping',
  'Missed Door-to-Door Pickup',
  'Drainage Blockage',
  'Garden Waste Pile',
  'Construction Debris',
];

export const ComplaintsView: React.FC<ComplaintsViewProps> = ({ user, wards }) => {
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [workers, setWorkers] = useState<WorkerSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'all' | ComplaintStatus>('all');
  const [wardFilter, setWardFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [showForm, setShowForm] = useState(false);

  // New complaint form
  const [wardId, setWardId] = useState<number>(user.ward_id || wards[0]?.id || 1);
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [title, setTitle] = useState('');
  const [locationAddress, setLocationAddress] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<'Low' | 'Medium' | 'High' | 'Critical'>('Medium');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Officer update state
  const [nextStatus, setNextStatus] = useState<ComplaintStatus>('Verified');
  const [assignWorkerId, setAssignWorkerId] = useState<string>('');
  const [assignTeam, setAssignTeam] = useState('');
  const [updateNote, setUpdateNote] = useState('');

  const isStaff = ['worker', 'supervisor', 'officer', 'admin'].includes(user.role);
  const isOfficer = ['supervisor', 'officer', 'admin'].includes(user.role);

  const loadComplaints = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (statusFilter !== 'all') qs.set('status', statusFilter);
      if (wardFilter !== 'all') qs.set('ward_id', wardFilter);
      if (searchQuery.trim()) qs.set('q', searchQuery.trim());
      const res = await apiFetch<{ complaints: Complaint[] }>(`/api/complaints?${qs.toString()}`);
      setComplaints(res.complaints);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to load complaints.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadComplaints();
  }, [statusFilter, wardFilter]);

  useEffect(() => {
    if (isOfficer) {
      apiFetch<{ workers: WorkerSummary[] }>('/api/workers')
        .then((res) => setWorkers(res.workers))
        .catch(() => {});
    }
  }, [isOfficer]);

  const handleSubmitComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      let imageUrl: string | null = null;
      if (photoFile) {
        imageUrl = await uploadImage(photoFile);
      }
      const res = await apiFetch<{ complaint_code: string }>('/api/complaints', {
        method: 'POST',
        body: JSON.stringify({
          ward_id: wardId,
          category,
          title,
          location_address: locationAddress,
          description,
          priority,
          image_url: imageUrl,
        }),
      });
      setFeedback({
        type: 'ok',
        text: `Complaint ${res.complaint_code} submitted successfully. You can track all status updates below.`,
      });
      setTitle('');
      setLocationAddress('');
      setDescription('');
      setPhotoFile(null);
      setShowForm(false);
      await loadComplaints();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not submit complaint.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateStatus = async (complaintId: number) => {
    setFeedback(null);
    try {
      await apiFetch(`/api/complaints/${complaintId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: nextStatus,
          note: updateNote || `Status updated to ${nextStatus}.`,
          assigned_worker_id: assignWorkerId ? Number(assignWorkerId) : undefined,
          assigned_team: assignTeam || undefined,
          resolution_note: nextStatus === 'Resolved' ? updateNote || 'Resolved on site.' : undefined,
        }),
      });
      setFeedback({ type: 'ok', text: `Complaint updated to ${nextStatus}.` });
      setUpdateNote('');
      await loadComplaints();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to update complaint.',
      });
    }
  };

  const statusTone = (status: ComplaintStatus) => {
    switch (status) {
      case 'Resolved':
        return 'text-[#116B45]';
      case 'In Progress':
      case 'Assigned':
        return 'text-blue-700';
      case 'Rejected':
        return 'text-red-700';
      case 'Verified':
        return 'text-amber-700';
      default:
        return 'text-slate-700';
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#101B2D]">
            Smart Citizen Complaint System
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {isOfficer
              ? 'Verify citizen reports, assign BBMP sanitation teams, and monitor resolution timelines.'
              : 'Submit street cleanliness complaints with photos and track live resolution milestones.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-2 rounded-lg bg-[#116B45] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0d5436] whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          <span>{showForm ? 'Close Form' : 'Report New Issue'}</span>
        </button>
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-lg border px-4 py-3 text-sm ${
            feedback.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-[#116B45]'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {feedback.type === 'ok' && <CheckCircle2 className="h-4 w-4 shrink-0" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* New Complaint Form */}
      {showForm && (
        <form
          onSubmit={handleSubmitComplaint}
          className="space-y-4 rounded-xl border border-slate-200 bg-white p-6"
        >
          <h2 className="font-display text-lg font-bold text-[#101B2D]">
            File a Cleanliness Complaint
          </h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Ward</label>
              <select
                value={wardId}
                onChange={(e) => setWardId(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#16A36A] focus:outline-none"
              >
                {wards.map((w) => (
                  <option key={w.id} value={w.id}>
                    Ward {w.ward_number} · {w.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#16A36A] focus:outline-none"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Urgency</label>
              <select
                value={priority}
                onChange={(e) =>
                  setPriority(e.target.value as 'Low' | 'Medium' | 'High' | 'Critical')
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#16A36A] focus:outline-none"
              >
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
                <option value="Critical">Critical</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Issue Title</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Uncollected waste pile near bus stop"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#16A36A] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Street Location / Landmark
              </label>
              <input
                type="text"
                required
                value={locationAddress}
                onChange={(e) => setLocationAddress(e.target.value)}
                placeholder="e.g. 12th Main, HAL 2nd Stage"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#16A36A] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Description</label>
            <textarea
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the waste accumulation, access restrictions, or bin condition..."
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#16A36A] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-[#101B2D] hover:border-[#16A36A]">
              <Upload className="h-3.5 w-3.5" />
              <span>{photoFile ? photoFile.name : 'Attach Photo Evidence (Optional)'}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => setPhotoFile(e.target.files?.[0] || null)}
                className="hidden"
              />
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-[#116B45] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0d5436] disabled:opacity-60"
            >
              {submitting ? 'Submitting...' : 'Submit Complaint'}
            </button>
          </div>
        </form>
      )}

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
          {STATUSES.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                statusFilter === st
                  ? 'bg-white text-[#101B2D] shadow-xs'
                  : 'text-slate-600 hover:text-[#101B2D]'
              }`}
            >
              {st === 'all' ? 'All' : st}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={wardFilter}
            onChange={(e) => setWardFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-[#101B2D] focus:border-[#16A36A] focus:outline-none"
          >
            <option value="all">All Wards</option>
            {wards.map((w) => (
              <option key={w.id} value={String(w.id)}>
                Ward {w.ward_number} · {w.name}
              </option>
            ))}
          </select>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              loadComplaints();
            }}
            className="flex items-center gap-1"
          >
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search ID or street..."
                className="rounded-lg border border-slate-300 py-1.5 pl-8 pr-3 text-xs focus:border-[#16A36A] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-[#101B2D] hover:bg-slate-50"
            >
              Find
            </button>
          </form>
        </div>
      </div>

      {/* Complaint List */}
      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-500">
          Loading complaints...
        </div>
      ) : complaints.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white px-6 py-14 text-center">
          <ClipboardList className="h-8 w-8 text-slate-400" />
          <p className="mt-3 text-sm font-semibold text-[#101B2D]">No matching complaints found</p>
          <p className="mt-1 text-xs text-slate-500">
            Adjust your filters or submit a new street cleanliness complaint.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {complaints.map((c) => {
            const isOpen = expandedId === c.id;
            return (
              <div key={c.id} className="rounded-xl border border-slate-200 bg-white">
                <button
                  type="button"
                  onClick={() => {
                    setExpandedId(isOpen ? null : c.id);
                    setNextStatus(c.status);
                    setAssignWorkerId(c.assigned_worker_id ? String(c.assigned_worker_id) : '');
                    setAssignTeam(c.assigned_team || '');
                  }}
                  className="flex w-full items-center justify-between gap-4 p-5 text-left"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-slate-500">
                      <span className="font-mono font-semibold text-[#101B2D]">
                        {c.complaint_code}
                      </span>{' '}
                      · Ward {c.ward_number} {c.ward_name} · {c.category} · {c.priority} Priority
                    </p>
                    <h3 className="mt-1 truncate text-base font-bold text-[#101B2D]">{c.title}</h3>
                    <p className="mt-0.5 truncate text-xs text-slate-600">{c.location_address}</p>
                  </div>

                  <div className="flex shrink-0 items-center gap-4">
                    <div className="text-right">
                      <p className={`text-sm font-semibold ${statusTone(c.status)}`}>{c.status}</p>
                      <p className="text-xs text-slate-500">
                        {c.assigned_team || c.assigned_worker_name || 'Awaiting assignment'}
                      </p>
                    </div>
                    {isOpen ? (
                      <ChevronUp className="h-4 w-4 text-slate-500" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-slate-500" />
                    )}
                  </div>
                </button>

                {isOpen && (
                  <div className="border-t border-slate-200 px-5 py-5">
                    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                      <div className="space-y-4 lg:col-span-7">
                        <p className="text-sm leading-relaxed text-slate-700">{c.description}</p>
                        {c.image_url && (
                          <div className="max-w-md overflow-hidden rounded-lg border border-slate-200 bg-slate-100 aspect-[4/3]">
                            <img
                              src={c.image_url}
                              alt={c.title}
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover"
                            />
                          </div>
                        )}
                        {c.resolution_note && (
                          <div className="rounded-lg bg-emerald-50 px-3.5 py-2.5 text-xs text-[#116B45]">
                            Resolution Note: {c.resolution_note}
                          </div>
                        )}
                      </div>

                      <div className="space-y-4 lg:col-span-5">
                        <div>
                          <h4 className="text-xs font-semibold text-slate-500">
                            Status &amp; Dispatch History
                          </h4>
                          <ol className="mt-2.5 space-y-2.5 border-l border-slate-200 pl-3.5">
                            {c.history.map((h) => (
                              <li key={h.id} className="text-xs">
                                <p className="font-semibold text-[#101B2D]">
                                  {h.status} · {h.updated_by_name}
                                </p>
                                <p className="text-slate-600">{h.note}</p>
                                <p className="font-mono text-[11px] text-slate-400">
                                  {h.created_at}
                                </p>
                              </li>
                            ))}
                          </ol>
                        </div>

                        {isStaff && (
                          <div className="space-y-3 border-t border-slate-200 pt-4">
                            <h4 className="text-xs font-semibold text-[#101B2D]">
                              Update Complaint Workflow
                            </h4>
                            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                              <select
                                value={nextStatus}
                                onChange={(e) => setNextStatus(e.target.value as ComplaintStatus)}
                                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                              >
                                {STATUSES.filter((s) => s !== 'all').map((s) => (
                                  <option key={s} value={s}>
                                    {s}
                                  </option>
                                ))}
                              </select>

                              {isOfficer && (
                                <select
                                  value={assignWorkerId}
                                  onChange={(e) => setAssignWorkerId(e.target.value)}
                                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                                >
                                  <option value="">Assign Worker...</option>
                                  {workers.map((w) => (
                                    <option key={w.id} value={String(w.id)}>
                                      {w.name} ({w.employee_code})
                                    </option>
                                  ))}
                                </select>
                              )}
                            </div>

                            {isOfficer && (
                              <input
                                type="text"
                                value={assignTeam}
                                onChange={(e) => setAssignTeam(e.target.value)}
                                placeholder="Cleaning squad name (e.g. East Zone Squad A)"
                                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                              />
                            )}

                            <input
                              type="text"
                              value={updateNote}
                              onChange={(e) => setUpdateNote(e.target.value)}
                              placeholder="Add verification or resolution note..."
                              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                            />

                            <button
                              type="button"
                              onClick={() => handleUpdateStatus(c.id)}
                              className="w-full rounded-lg bg-[#116B45] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0d5436]"
                            >
                              Save Status Update
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
