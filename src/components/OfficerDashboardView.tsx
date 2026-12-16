import React, { useEffect, useState } from 'react';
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
} from 'recharts';
import { apiFetch } from '../lib/api.ts';
import type { User, UserRole, Ward } from '../types.ts';

interface OfficerDashboardViewProps {
  user: User;
  wards: Ward[];
}

interface AnalyticsData {
  kpis: {
    totalComplaints: number;
    pendingComplaints: number;
    verifiedComplaints: number;
    assignedComplaints: number;
    inProgressComplaints: number;
    resolvedComplaints: number;
    rejectedComplaints: number;
    totalWorkers: number;
    activeTeams: number;
    totalVehicles: number;
    activeVehicles: number;
    totalEvents: number;
    totalVolunteers: number;
  };
  statusBreakdown: Array<{ name: string; value: number }>;
  wardComparison: Array<{
    id: number;
    ward_number: number;
    name: string;
    cleanliness_score: number;
    complaints_total: number;
    complaints_resolved: number;
    ai_detections: number;
    waste_collected_tons_monthly: number;
  }>;
  complaintTrend: Array<{ day: string; total: number; resolved: number }>;
  workerPerformance: Array<{
    id: number;
    name: string;
    employee_code: string;
    total_tasks: number;
    completed_tasks: number;
  }>;
  communityStats: {
    postsCount: number;
    likesCount: number;
    commentsCount: number;
  };
}

interface AdminUserRow {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  ward_id: number | null;
  ward_name: string | null;
  employee_code: string | null;
}

export const OfficerDashboardView: React.FC<OfficerDashboardViewProps> = ({ user, wards }) => {
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [adminUsers, setAdminUsers] = useState<AdminUserRow[]>([]);
  const [wardFilter, setWardFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [loading, setLoading] = useState(true);

  const loadAnalytics = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (wardFilter !== 'all') qs.set('ward_id', wardFilter);
      if (statusFilter !== 'all') qs.set('status', statusFilter);
      if (dateFrom) qs.set('date_from', dateFrom);
      if (dateTo) qs.set('date_to', dateTo);
      const data = await apiFetch<AnalyticsData>(`/api/officer/analytics?${qs.toString()}`);
      setAnalytics(data);

      if (user.role === 'admin' || user.role === 'officer') {
        const uRes = await apiFetch<{ users: AdminUserRow[] }>('/api/admin/users');
        setAdminUsers(uRes.users);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAnalytics();
  }, [wardFilter, statusFilter, dateFrom, dateTo]);

  const handleRoleChange = async (targetUserId: number, role: UserRole) => {
    await apiFetch(`/api/admin/users/${targetUserId}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    });
    await loadAnalytics();
  };

  const k = analytics?.kpis;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#101B2D]">
            BBMP Officer Operations Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Real-time ward cleanliness performance, complaint lifecycle metrics, workforce output,
            and fleet utilization.
          </p>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={wardFilter}
            onChange={(e) => setWardFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium"
          >
            <option value="all">All Wards</option>
            {wards.map((w) => (
              <option key={w.id} value={String(w.id)}>
                Ward {w.ward_number} · {w.name}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium"
          >
            <option value="all">All Statuses</option>
            <option value="Submitted">Submitted</option>
            <option value="Verified">Verified</option>
            <option value="Assigned">Assigned</option>
            <option value="In Progress">In Progress</option>
            <option value="Resolved">Resolved</option>
            <option value="Rejected">Rejected</option>
          </select>

          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            aria-label="Filter from date"
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
          />
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            aria-label="Filter to date"
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
          />
        </div>
      </div>

      {loading || !k ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-500">
          Loading BBMP operational metrics...
        </div>
      ) : (
        <>
          {/* Operational KPIs */}
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Total Complaints</p>
              <p className="mt-1 font-mono text-2xl font-bold text-[#101B2D] tabular-nums">
                {k.totalComplaints}
              </p>
              <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
                {k.pendingComplaints} Submitted · {k.verifiedComplaints} Verified
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Active Dispatch</p>
              <p className="mt-1 font-mono text-2xl font-bold text-blue-700 tabular-nums">
                {k.assignedComplaints + k.inProgressComplaints}
              </p>
              <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
                {k.assignedComplaints} Assigned · {k.inProgressComplaints} In Progress
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Resolved Cases</p>
              <p className="mt-1 font-mono text-2xl font-bold text-[#116B45] tabular-nums">
                {k.resolvedComplaints}
              </p>
              <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
                {k.rejectedComplaints} Rejected
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Sanitation Workforce</p>
              <p className="mt-1 font-mono text-2xl font-bold text-[#101B2D] tabular-nums">
                {k.activeTeams}/{k.totalWorkers}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">Checked in today</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Fleet Readiness</p>
              <p className="mt-1 font-mono text-2xl font-bold text-[#101B2D] tabular-nums">
                {k.activeVehicles}/{k.totalVehicles}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">Active / En Route units</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Civic Engagement</p>
              <p className="mt-1 font-mono text-2xl font-bold text-[#116B45] tabular-nums">
                {k.totalVolunteers}
              </p>
              <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
                Across {k.totalEvents} campaigns
              </p>
            </div>
          </div>

          {/* Charts Grid */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
              <h2 className="font-display text-base font-bold text-[#101B2D]">
                Ward-Wise Cleanliness Score Comparison
              </h2>
              <p className="text-xs text-slate-500">
                Cleanliness index (0–100) across monitored Bengaluru BBMP wards
              </p>
              <div className="mt-4 h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analytics.wardComparison}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#475569' }} />
                    <Tooltip />
                    <Bar dataKey="cleanliness_score" name="Cleanliness Score" fill="#16A36A" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
              <h2 className="font-display text-base font-bold text-[#101B2D]">
                Complaint Lifecycle Breakdown
              </h2>
              <p className="text-xs text-slate-500">
                Distribution across Submitted, Verified, Assigned, In Progress, Resolved
              </p>
              <div className="mt-4 h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analytics.statusBreakdown} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                    <YAxis dataKey="name" type="category" width={85} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="value" name="Complaints" fill="#101B2D" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-6">
              <h2 className="font-display text-base font-bold text-[#101B2D]">
                Complaint &amp; Resolution Trend
              </h2>
              <div className="mt-4 h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={analytics.complaintTrend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="total"
                      name="Reported"
                      stroke="#101B2D"
                      fill="#101B2D"
                      fillOpacity={0.12}
                    />
                    <Area
                      type="monotone"
                      dataKey="resolved"
                      name="Resolved"
                      stroke="#16A36A"
                      fill="#16A36A"
                      fillOpacity={0.22}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-6">
              <h2 className="font-display text-base font-bold text-[#101B2D]">
                Worker Task Completion &amp; Community Pulse
              </h2>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-[#F5F8F6] text-slate-600">
                    <tr>
                      <th className="px-3 py-2.5">Worker</th>
                      <th className="px-3 py-2.5">Code</th>
                      <th className="px-3 py-2.5 text-right">Assigned</th>
                      <th className="px-3 py-2.5 text-right">Completed</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {analytics.workerPerformance.map((wp) => (
                      <tr key={wp.id}>
                        <td className="px-3 py-2.5 font-medium text-[#101B2D]">{wp.name}</td>
                        <td className="px-3 py-2.5 font-mono text-slate-500">{wp.employee_code}</td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                          {wp.total_tasks}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono font-semibold text-[#116B45] tabular-nums">
                          {wp.completed_tasks}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="mt-5 grid grid-cols-3 gap-3 border-t border-slate-200 pt-4 text-xs">
                <div>
                  <p className="text-slate-500">Community Posts</p>
                  <p className="font-mono text-lg font-bold text-[#101B2D] tabular-nums">
                    {analytics.communityStats.postsCount}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Total Likes</p>
                  <p className="font-mono text-lg font-bold text-[#116B45] tabular-nums">
                    {analytics.communityStats.likesCount}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Comments</p>
                  <p className="font-mono text-lg font-bold text-[#101B2D] tabular-nums">
                    {analytics.communityStats.commentsCount}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Admin Role Governance */}
          {user.role === 'admin' && adminUsers.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <h2 className="font-display text-base font-bold text-[#101B2D]">
                Administrator Role &amp; Access Governance
              </h2>
              <p className="text-xs text-slate-500">
                Manage platform user roles across Citizen, Worker, Supervisor, Officer, and Admin.
              </p>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-[#F5F8F6] text-slate-600">
                    <tr>
                      <th className="px-3 py-2.5">Name</th>
                      <th className="px-3 py-2.5">Email</th>
                      <th className="px-3 py-2.5">Ward</th>
                      <th className="px-3 py-2.5">Role Assignment</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {adminUsers.map((u) => (
                      <tr key={u.id}>
                        <td className="px-3 py-2.5 font-medium text-[#101B2D]">{u.name}</td>
                        <td className="px-3 py-2.5 text-slate-600">{u.email}</td>
                        <td className="px-3 py-2.5 text-slate-600">{u.ward_name || '-'}</td>
                        <td className="px-3 py-2.5">
                          <select
                            value={u.role}
                            onChange={(e) => handleRoleChange(u.id, e.target.value as UserRole)}
                            className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium"
                          >
                            <option value="citizen">citizen</option>
                            <option value="worker">worker</option>
                            <option value="supervisor">supervisor</option>
                            <option value="officer">officer</option>
                            <option value="admin">admin</option>
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
