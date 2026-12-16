import React, { useEffect, useState } from 'react';
import { Info, RefreshCw, Truck, Wrench } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import type { User, Vehicle, Ward } from '../types.ts';

interface VehiclesViewProps {
  user: User;
  wards: Ward[];
}

export const VehiclesView: React.FC<VehiclesViewProps> = ({ user, wards }) => {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [telemetryNotice, setTelemetryNotice] = useState('');
  const [wardFilter, setWardFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [simulating, setSimulating] = useState(false);

  const isOfficer = ['supervisor', 'officer', 'admin'].includes(user.role);

  const loadVehicles = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (wardFilter !== 'all') qs.set('ward_id', wardFilter);
      if (statusFilter !== 'all') qs.set('status', statusFilter);
      const res = await apiFetch<{ vehicles: Vehicle[]; telemetryNotice: string }>(
        `/api/vehicles?${qs.toString()}`
      );
      setVehicles(res.vehicles);
      setTelemetryNotice(res.telemetryNotice);
    } catch {
      // handled
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadVehicles();
  }, [wardFilter, statusFilter]);

  const handleSimulateStep = async () => {
    setSimulating(true);
    try {
      await apiFetch('/api/vehicles/simulate-step', { method: 'POST' });
      await loadVehicles();
    } finally {
      setSimulating(false);
    }
  };

  const handleStatusChange = async (
    id: number,
    operational_status: Vehicle['operational_status']
  ) => {
    await apiFetch(`/api/vehicles/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ operational_status }),
    });
    await loadVehicles();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#101B2D]">
            Smart Vehicle &amp; Cleaning Equipment Tracking
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Monitor waste collection tippers, compactors, road sweepers, and maintenance status
            across BBMP wards.
          </p>
        </div>

        {isOfficer && (
          <button
            type="button"
            onClick={handleSimulateStep}
            disabled={simulating}
            className="inline-flex items-center gap-2 rounded-lg bg-[#116B45] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0d5436] whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${simulating ? 'animate-spin' : ''}`} />
            <span>{simulating ? 'Updating...' : 'Simulate GPS Route Tick'}</span>
          </button>
        )}
      </div>

      {/* Mandatory Demo Telemetry Disclosure */}
      <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-sm text-amber-950">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
        <div>
          <span className="font-semibold">Simulated GPS Notice:</span>{' '}
          {telemetryNotice ||
            'Vehicle GPS coordinates shown below are clearly labelled Simulated GPS (Demo Mode) because physical fleet telematics hardware is not connected.'}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
          {(['all', 'Active', 'En Route', 'Idle', 'Maintenance'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                statusFilter === st ? 'bg-white text-[#101B2D] shadow-xs' : 'text-slate-600'
              }`}
            >
              {st === 'all' ? 'All Fleet' : st}
            </button>
          ))}
        </div>

        <select
          value={wardFilter}
          onChange={(e) => setWardFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-[#101B2D]"
        >
          <option value="all">All Wards</option>
          {wards.map((w) => (
            <option key={w.id} value={String(w.id)}>
              Ward {w.ward_number} · {w.name}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-500">
          Loading fleet directory...
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-[#F5F8F6] text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Registration &amp; Type</th>
                  <th className="px-4 py-3">Equipment</th>
                  <th className="px-4 py-3">Ward &amp; Route</th>
                  <th className="px-4 py-3">Driver</th>
                  <th className="px-4 py-3">Last Location (Simulated GPS)</th>
                  <th className="px-4 py-3">Maintenance</th>
                  <th className="px-4 py-3">Operational Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {vehicles.map((v) => (
                  <tr key={v.id} className="hover:bg-[#F5F8F6]/60">
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2 font-mono text-xs font-bold text-[#101B2D]">
                        <Truck className="h-4 w-4 text-[#116B45]" />
                        <span>{v.registration_number}</span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-600">{v.vehicle_type}</p>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-700">{v.equipment_info}</td>
                    <td className="px-4 py-3.5 text-xs">
                      <p className="font-semibold text-[#101B2D]">
                        Ward {v.ward_number} · {v.ward_name}
                      </p>
                      <p className="text-slate-500">{v.route_name}</p>
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      <p className="font-medium text-[#101B2D]">{v.driver_name}</p>
                      <p className="font-mono text-slate-500">{v.driver_phone}</p>
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      <p className="font-medium text-[#101B2D]">{v.last_location}</p>
                      <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                        {v.sim_lat.toFixed(4)}, {v.sim_lng.toFixed(4)} · {v.data_source}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                        <Wrench className="h-3.5 w-3.5 text-slate-400" />
                        {v.maintenance_status}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      {isOfficer ? (
                        <select
                          value={v.operational_status}
                          onChange={(e) =>
                            handleStatusChange(
                              v.id,
                              e.target.value as Vehicle['operational_status']
                            )
                          }
                          className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-[#101B2D]"
                        >
                          <option value="Active">Active</option>
                          <option value="En Route">En Route</option>
                          <option value="Idle">Idle</option>
                          <option value="Maintenance">Maintenance</option>
                        </select>
                      ) : (
                        <span className="font-semibold text-[#116B45]">{v.operational_status}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
