import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  HeartPulse,
  Lock,
  Plus,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { apiFetch, uploadImage } from '../lib/api.ts';
import type {
  HealthRecord,
  PpeChecklist,
  SafetyIncident,
  User,
  Ward,
  WorkerAttendance,
  WorkerSummary,
  WorkerTask,
} from '../types.ts';

interface WorkerPortalViewProps {
  user: User;
  wards: Ward[];
}

export const WorkerPortalView: React.FC<WorkerPortalViewProps> = ({ user, wards }) => {
  const [subTab, setSubTab] = useState<'tasks' | 'attendance' | 'health'>('tasks');
  const [tasks, setTasks] = useState<WorkerTask[]>([]);
  const [attendance, setAttendance] = useState<WorkerAttendance[]>([]);
  const [workers, setWorkers] = useState<WorkerSummary[]>([]);
  const [healthRecords, setHealthRecords] = useState<HealthRecord[]>([]);
  const [incidents, setIncidents] = useState<SafetyIncident[]>([]);
  const [safetyStats, setSafetyStats] = useState<{
    ppeComplianceRate: number;
    completedCheckups: number;
    scheduledCheckups: number;
    openIncidents: number;
  } | null>(null);

  const [ppe, setPpe] = useState<PpeChecklist>({
    reflectiveVest: true,
    heavyGloves: true,
    safetyBoots: true,
    dustMask: true,
    sanitizerKit: true,
  });
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  // Supervisor task assignment form
  const [showNewTask, setShowNewTask] = useState(false);
  const [newWorkerId, setNewWorkerId] = useState<number>(3);
  const [newWardId, setNewWardId] = useState<number>(1);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskLocation, setNewTaskLocation] = useState('');
  const [newTaskDesc, setNewTaskDesc] = useState('');
  const [newTaskPriority, setNewTaskPriority] = useState<'Low' | 'Medium' | 'High' | 'Critical'>('High');

  // Incident form
  const [incType, setIncType] = useState('Hazardous Sharp Object');
  const [incSeverity, setIncSeverity] = useState<'Minor' | 'Moderate' | 'Severe'>('Minor');
  const [incDesc, setIncDesc] = useState('');

  // Schedule health appointment form (Supervisor/Officer)
  const [apptWorkerId, setApptWorkerId] = useState<number>(3);
  const [apptDate, setApptDate] = useState('2026-12-28');
  const [apptClinic, setApptClinic] = useState('BBMP Urban Primary Health Centre, Indiranagar');
  const [apptType, setApptType] = useState('Quarterly Preventive Screening');

  const isSupervisorOrOfficer = ['supervisor', 'officer', 'admin'].includes(user.role);

  const loadAll = async () => {
    try {
      const dash = await apiFetch<{
        tasks: WorkerTask[];
        attendance: WorkerAttendance[];
        todayShift: WorkerAttendance | null;
      }>('/api/worker/dashboard');
      setTasks(dash.tasks);
      setAttendance(dash.attendance);
      if (dash.todayShift?.ppe_checklist) {
        setPpe(dash.todayShift.ppe_checklist);
      }

      const health = await apiFetch<{
        records: HealthRecord[];
        incidents: SafetyIncident[];
        safetyStats: {
          ppeComplianceRate: number;
          completedCheckups: number;
          scheduledCheckups: number;
          openIncidents: number;
        };
      }>('/api/worker/health');
      setHealthRecords(health.records);
      setIncidents(health.incidents);
      setSafetyStats(health.safetyStats);

      if (isSupervisorOrOfficer) {
        const wRes = await apiFetch<{ workers: WorkerSummary[] }>('/api/workers');
        setWorkers(wRes.workers);
        if (wRes.workers[0]) {
          setNewWorkerId(wRes.workers[0].id);
          setApptWorkerId(wRes.workers[0].id);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load worker portal.');
    }
  };

  useEffect(() => {
    loadAll();
  }, [user.id]);

  const handleTaskProgress = async (
    task: WorkerTask,
    status: WorkerTask['status'],
    progress_percent: number,
    photoFile?: File
  ) => {
    setFeedback('');
    setError('');
    try {
      let completion_photo_url: string | undefined;
      if (photoFile) {
        completion_photo_url = await uploadImage(photoFile);
      }
      await apiFetch(`/api/worker/tasks/${task.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          progress_percent,
          ppe_verified: true,
          completion_photo_url,
          notes:
            status === 'Completed'
              ? 'Task completed and site sanitized.'
              : `Progress updated to ${progress_percent}%`,
        }),
      });
      setFeedback(`Task ${task.task_code} updated.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update task.');
    }
  };

  const handleAttendanceSubmit = async (shiftStatus: 'Checked In' | 'Shift Completed') => {
    setFeedback('');
    setError('');
    try {
      const res = await apiFetch<{ safety_compliant: boolean }>('/api/worker/attendance', {
        method: 'POST',
        body: JSON.stringify({
          status: shiftStatus,
          ppe_checklist: ppe,
        }),
      });
      setFeedback(
        res.safety_compliant
          ? `${shiftStatus} recorded with full 5-point PPE compliance.`
          : `${shiftStatus} recorded. Warning: Complete all PPE items for full safety compliance.`
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to log attendance.');
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/worker/tasks', {
        method: 'POST',
        body: JSON.stringify({
          worker_id: newWorkerId,
          ward_id: newWardId,
          title: newTaskTitle,
          location: newTaskLocation,
          description: newTaskDesc,
          priority: newTaskPriority,
          deadline: '2026-12-17 16:00',
        }),
      });
      setNewTaskTitle('');
      setNewTaskLocation('');
      setNewTaskDesc('');
      setShowNewTask(false);
      setFeedback('Task assigned to worker.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to assign task.');
    }
  };

  const handleReportIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/worker/safety-incidents', {
        method: 'POST',
        body: JSON.stringify({
          ward_id: user.ward_id || 1,
          incident_type: incType,
          severity: incSeverity,
          description: incDesc,
        }),
      });
      setIncDesc('');
      setFeedback('Safety incident logged confidentially.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to report incident.');
    }
  };

  const handleScheduleHealth = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/worker/health', {
        method: 'POST',
        body: JSON.stringify({
          worker_id: apptWorkerId,
          appointment_date: apptDate,
          clinic_name: apptClinic,
          checkup_type: apptType,
        }),
      });
      setFeedback('Health checkup appointment scheduled.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to schedule appointment.');
    }
  };

  const handleCompleteCheckup = async (id: number) => {
    await apiFetch(`/api/worker/health/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        status: 'Completed',
        clearance_status: 'Fit for Duty',
        notes: 'Checkup completed and cleared by BBMP medical officer.',
      }),
    });
    await loadAll();
  };

  const completedCount = tasks.filter((t) => t.status === 'Completed').length;
  const pendingCount = tasks.filter((t) => t.status !== 'Completed').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#101B2D]">
            Sanitation Worker &amp; Safety Portal
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage cleaning assignments, shift attendance, daily PPE checklists, and private
            worker health records.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setSubTab('tasks')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium ${
              subTab === 'tasks' ? 'bg-white text-[#101B2D] shadow-xs' : 'text-slate-600'
            }`}
          >
            Cleaning Tasks ({tasks.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('attendance')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium ${
              subTab === 'attendance' ? 'bg-white text-[#101B2D] shadow-xs' : 'text-slate-600'
            }`}
          >
            Attendance &amp; PPE
          </button>
          <button
            type="button"
            onClick={() => setSubTab('health')}
            className={`inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-xs font-medium ${
              subTab === 'health' ? 'bg-white text-[#101B2D] shadow-xs' : 'text-slate-600'
            }`}
          >
            <Lock className="h-3 w-3" />
            <span>Private Health &amp; Safety</span>
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:grid-cols-4">
        <div>
          <p className="text-xs text-slate-500">Pending / Active Tasks</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#101B2D] tabular-nums">
            {pendingCount}
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-500">Completed Tasks</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#116B45] tabular-nums">
            {completedCount}
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-500">PPE Compliance Rate</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#101B2D] tabular-nums">
            {safetyStats?.ppeComplianceRate ?? 100}%
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-500">Completed Checkups</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#101B2D] tabular-nums">
            {safetyStats?.completedCheckups ?? 0}
          </p>
        </div>
      </div>

      {feedback && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-[#116B45]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* SUBTAB 1: TASKS */}
      {subTab === 'tasks' && (
        <div className="space-y-4">
          {isSupervisorOrOfficer && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setShowNewTask((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#116B45] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0d5436]"
              >
                <Plus className="h-4 w-4" />
                <span>{showNewTask ? 'Cancel' : 'Assign Worker Task'}</span>
              </button>
            </div>
          )}

          {showNewTask && isSupervisorOrOfficer && (
            <form
              onSubmit={handleCreateTask}
              className="space-y-4 rounded-xl border border-slate-200 bg-white p-6"
            >
              <h2 className="font-display text-lg font-bold text-[#101B2D]">
                Assign Cleaning Task
              </h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <select
                  value={newWorkerId}
                  onChange={(e) => setNewWorkerId(Number(e.target.value))}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {workers.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({w.employee_code})
                    </option>
                  ))}
                </select>
                <select
                  value={newWardId}
                  onChange={(e) => setNewWardId(Number(e.target.value))}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {wards.map((w) => (
                    <option key={w.id} value={w.id}>
                      Ward {w.ward_number} · {w.name}
                    </option>
                  ))}
                </select>
                <select
                  value={newTaskPriority}
                  onChange={(e) =>
                    setNewTaskPriority(e.target.value as 'Low' | 'Medium' | 'High' | 'Critical')
                  }
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="Low">Low Priority</option>
                  <option value="Medium">Medium Priority</option>
                  <option value="High">High Priority</option>
                  <option value="Critical">Critical Priority</option>
                </select>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <input
                  type="text"
                  required
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  placeholder="Task title"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  required
                  value={newTaskLocation}
                  onChange={(e) => setNewTaskLocation(e.target.value)}
                  placeholder="Street or landmark"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <textarea
                required
                rows={2}
                value={newTaskDesc}
                onChange={(e) => setNewTaskDesc(e.target.value)}
                placeholder="Work instructions and equipment notes..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="rounded-lg bg-[#116B45] px-5 py-2 text-sm font-semibold text-white hover:bg-[#0d5436]"
              >
                Dispatch Task
              </button>
            </form>
          )}

          {tasks.map((t) => (
            <div key={t.id} className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
                <div>
                  <p className="text-xs text-slate-500">
                    <span className="font-mono font-semibold text-[#101B2D]">{t.task_code}</span> ·{' '}
                    Assigned to {t.worker_name} · Ward {t.ward_number} {t.ward_name} ·{' '}
                    {t.priority} Priority · Due {t.deadline}
                  </p>
                  <h3 className="mt-1 text-base font-bold text-[#101B2D]">{t.title}</h3>
                  <p className="mt-1 text-xs text-slate-600">
                    {t.location} — {t.description}
                  </p>
                  {t.notes && (
                    <p className="mt-1.5 text-xs font-medium text-[#116B45]">Note: {t.notes}</p>
                  )}
                </div>

                <div className="flex shrink-0 flex-col items-start gap-2 md:items-end">
                  <span className="font-mono text-xs font-semibold text-[#101B2D] tabular-nums">
                    {t.status} · {t.progress_percent}%
                  </span>
                  <div className="h-2 w-40 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full bg-[#16A36A]"
                      style={{ width: `${t.progress_percent}%` }}
                    />
                  </div>

                  {t.status !== 'Completed' && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleTaskProgress(t, 'In Progress', 60)}
                        className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-[#101B2D] hover:bg-slate-50"
                      >
                        Mark In Progress (60%)
                      </button>
                      <label className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-[#101B2D] hover:bg-slate-50">
                        <Upload className="h-3 w-3" />
                        <span>Complete with Photo</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleTaskProgress(t, 'Completed', 100, f);
                          }}
                          className="hidden"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => handleTaskProgress(t, 'Completed', 100)}
                        className="rounded-md bg-[#116B45] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#0d5436]"
                      >
                        Complete
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {t.completion_photo_url && (
                <div className="mt-4 max-w-xs overflow-hidden rounded-lg border border-slate-200 aspect-[4/3]">
                  <img
                    src={t.completion_photo_url}
                    alt="Task completion proof"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* SUBTAB 2: ATTENDANCE & PPE CHECKLIST */}
      {subTab === 'attendance' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
            <div className="flex items-center gap-2">
              <ClipboardCheck className="h-5 w-5 text-[#116B45]" />
              <h2 className="font-display text-lg font-bold text-[#101B2D]">
                Daily Safety PPE Checklist
              </h2>
            </div>
            <p className="text-xs text-slate-600">
              Confirm personal protective equipment before shift check-in.
            </p>

            <div className="space-y-2.5 pt-2">
              {[
                { key: 'reflectiveVest', label: 'High-Visibility Reflective Vest' },
                { key: 'heavyGloves', label: 'Puncture-Resistant Heavy Gloves' },
                { key: 'safetyBoots', label: 'Steel-Toe Waterproof Safety Boots' },
                { key: 'dustMask', label: 'N95 / Respirator Dust Mask' },
                { key: 'sanitizerKit', label: 'Hand Sanitizer & First-Aid Pouch' },
              ].map((item) => {
                const k = item.key as keyof PpeChecklist;
                return (
                  <label
                    key={item.key}
                    className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm"
                  >
                    <span className="text-[#101B2D]">{item.label}</span>
                    <input
                      type="checkbox"
                      checked={ppe[k]}
                      onChange={(e) => setPpe((prev) => ({ ...prev, [k]: e.target.checked }))}
                      className="h-4 w-4 accent-[#116B45]"
                    />
                  </label>
                );
              })}
            </div>

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => handleAttendanceSubmit('Checked In')}
                className="flex-1 rounded-lg bg-[#116B45] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#0d5436]"
              >
                Check In for Shift
              </button>
              <button
                type="button"
                onClick={() => handleAttendanceSubmit('Shift Completed')}
                className="flex-1 rounded-lg border border-slate-300 px-4 py-2.5 text-xs font-semibold text-[#101B2D] hover:bg-slate-50"
              >
                Complete Shift
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
            <h2 className="font-display text-lg font-bold text-[#101B2D]">
              Shift Attendance &amp; Compliance Log
            </h2>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-[#F5F8F6] text-slate-600">
                  <tr>
                    <th className="px-3 py-2.5">Date</th>
                    <th className="px-3 py-2.5">Worker</th>
                    <th className="px-3 py-2.5">Shift Status</th>
                    <th className="px-3 py-2.5">Check In / Out</th>
                    <th className="px-3 py-2.5">PPE Compliance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {attendance.map((a) => (
                    <tr key={a.id}>
                      <td className="px-3 py-2.5 font-mono tabular-nums">{a.shift_date}</td>
                      <td className="px-3 py-2.5 font-medium text-[#101B2D]">{a.worker_name}</td>
                      <td className="px-3 py-2.5">{a.status}</td>
                      <td className="px-3 py-2.5 font-mono text-slate-600">
                        {a.check_in_time || '-'} / {a.check_out_time || '-'}
                      </td>
                      <td className="px-3 py-2.5">
                        <span
                          className={`inline-flex items-center gap-1 font-semibold ${
                            a.safety_compliant ? 'text-[#116B45]' : 'text-amber-700'
                          }`}
                        >
                          {a.safety_compliant ? (
                            <ShieldCheck className="h-3.5 w-3.5" />
                          ) : (
                            <AlertTriangle className="h-3.5 w-3.5" />
                          )}
                          {a.safety_compliant ? 'Full PPE Verified' : 'Incomplete PPE'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB 3: PRIVATE HEALTH & SAFETY */}
      {subTab === 'health' && (
        <div className="space-y-6">
          <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-700">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#116B45]" />
            <span>
              <strong className="text-[#101B2D]">Privacy Protected Module:</strong> Worker medical
              appointments and clearance statuses are strictly restricted to the individual worker
              and authorized BBMP safety officers. They are never exposed on citizen or public
              dashboards.
            </span>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <HeartPulse className="h-5 w-5 text-[#116B45]" />
                  <h2 className="font-display text-lg font-bold text-[#101B2D]">
                    Health Checkup Appointments
                  </h2>
                </div>
              </div>

              <div className="divide-y divide-slate-100">
                {healthRecords.map((rec) => (
                  <div
                    key={rec.id}
                    className="flex flex-col justify-between gap-3 py-3.5 sm:flex-row sm:items-center"
                  >
                    <div>
                      <p className="text-xs text-slate-500">
                        {rec.worker_name} ({rec.employee_code}) ·{' '}
                        <span className="font-mono">{rec.appointment_date}</span>
                      </p>
                      <p className="mt-0.5 text-sm font-bold text-[#101B2D]">{rec.checkup_type}</p>
                      <p className="text-xs text-slate-600">{rec.clinic_name}</p>
                      {rec.notes && <p className="mt-1 text-xs text-slate-500">{rec.notes}</p>}
                    </div>

                    <div className="flex shrink-0 flex-col items-start gap-1.5 sm:items-end">
                      <span className="text-xs font-semibold text-[#116B45]">
                        {rec.status} · {rec.clearance_status}
                      </span>
                      {isSupervisorOrOfficer && rec.status === 'Scheduled' && (
                        <button
                          type="button"
                          onClick={() => handleCompleteCheckup(rec.id)}
                          className="rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-[#116B45] hover:bg-emerald-100"
                        >
                          Mark Completed
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {isSupervisorOrOfficer && (
                <form
                  onSubmit={handleScheduleHealth}
                  className="space-y-3 border-t border-slate-200 pt-4"
                >
                  <p className="text-xs font-semibold text-[#101B2D]">
                    Schedule Preventive Checkup
                  </p>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <select
                      value={apptWorkerId}
                      onChange={(e) => setApptWorkerId(Number(e.target.value))}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                    >
                      {workers.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.name} ({w.employee_code})
                        </option>
                      ))}
                    </select>
                    <input
                      type="date"
                      value={apptDate}
                      onChange={(e) => setApptDate(e.target.value)}
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <input
                      type="text"
                      required
                      value={apptType}
                      onChange={(e) => setApptType(e.target.value)}
                      placeholder="Checkup type"
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      required
                      value={apptClinic}
                      onChange={(e) => setApptClinic(e.target.value)}
                      placeholder="Clinic name"
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                    />
                  </div>
                  <button
                    type="submit"
                    className="rounded-lg bg-[#116B45] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0d5436]"
                  >
                    Schedule Appointment
                  </button>
                </form>
              )}
            </div>

            <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
              <h2 className="font-display text-lg font-bold text-[#101B2D]">
                Safety Incident Reporting
              </h2>
              <form onSubmit={handleReportIncident} className="space-y-3">
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    required
                    value={incType}
                    onChange={(e) => setIncType(e.target.value)}
                    placeholder="Incident type"
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                  <select
                    value={incSeverity}
                    onChange={(e) =>
                      setIncSeverity(e.target.value as 'Minor' | 'Moderate' | 'Severe')
                    }
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                  >
                    <option value="Minor">Minor</option>
                    <option value="Moderate">Moderate</option>
                    <option value="Severe">Severe</option>
                  </select>
                </div>
                <textarea
                  required
                  rows={2}
                  value={incDesc}
                  onChange={(e) => setIncDesc(e.target.value)}
                  placeholder="Describe any hazard, sharp object injury, or equipment issue..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
                <button
                  type="submit"
                  className="w-full rounded-lg bg-[#101B2D] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  Log Safety Incident
                </button>
              </form>

              <div className="divide-y divide-slate-100 border-t border-slate-200 pt-3">
                {incidents.map((inc) => (
                  <div key={inc.id} className="py-2.5 text-xs">
                    <p className="font-semibold text-[#101B2D]">
                      {inc.incident_type} · {inc.severity} ({inc.status})
                    </p>
                    <p className="mt-0.5 text-slate-600">{inc.description}</p>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      {inc.worker_name} · {inc.ward_name}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
