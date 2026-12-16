import React, { useEffect, useState } from 'react';
import { Info, Layers, MapPin, ZoomIn, ZoomOut } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import type { Hotspot, User, Vehicle, Ward } from '../types.ts';

interface WardHotspotMapViewProps {
  user: User | null;
  wards: Ward[];
  onRefreshWards: () => void;
}

export const WardHotspotMapView: React.FC<WardHotspotMapViewProps> = ({
  user,
  wards,
  onRefreshWards,
}) => {
  const [hotspots, setHotspots] = useState<Hotspot[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [selectedWardId, setSelectedWardId] = useState<number | null>(wards[0]?.id || null);
  const [showHotspots, setShowHotspots] = useState(true);
  const [showVehicles, setShowVehicles] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'all' | 'Active' | 'Monitoring' | 'Resolved'>('all');
  const [zoom, setZoom] = useState(1);

  const isOfficer = user && ['supervisor', 'officer', 'admin'].includes(user.role);

  const loadData = async () => {
    const qs = new URLSearchParams();
    if (statusFilter !== 'all') qs.set('status', statusFilter);
    const hRes = await apiFetch<{ hotspots: Hotspot[] }>(`/api/hotspots?${qs.toString()}`);
    setHotspots(hRes.hotspots);

    if (user) {
      apiFetch<{ vehicles: Vehicle[] }>('/api/vehicles')
        .then((vRes) => setVehicles(vRes.vehicles))
        .catch(() => {});
    }
  };

  useEffect(() => {
    loadData();
  }, [statusFilter, user?.id]);

  const handleHotspotStatus = async (id: number, status: Hotspot['status']) => {
    await apiFetch(`/api/hotspots/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    await loadData();
    onRefreshWards();
  };

  const selectedWard = wards.find((w) => w.id === selectedWardId) || wards[0];

  const latLngToSvg = (lat: number, lng: number) => {
    // Map Bengaluru bounding box (lat 12.88-13.13, lng 77.52-77.72) into 0-100 SVG space
    const x = ((lng - 77.52) / (77.72 - 77.52)) * 100;
    const y = 100 - ((lat - 12.88) / (13.13 - 12.88)) * 100;
    return {
      x: Math.min(92, Math.max(8, x)),
      y: Math.min(92, Math.max(8, y)),
    };
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#101B2D]">
            Ward Cleanliness &amp; Garbage Hotspot Map
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Interactive Bengaluru BBMP ward map showing cleanliness scores, active waste
            hotspots, and ward comparison metrics.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowHotspots((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium ${
              showHotspots
                ? 'border-[#16A36A] bg-emerald-50 text-[#116B45]'
                : 'border-slate-300 bg-white text-slate-600'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>Hotspots</span>
          </button>

          {user && (
            <button
              type="button"
              onClick={() => setShowVehicles((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium ${
                showVehicles
                  ? 'border-[#101B2D] bg-slate-100 text-[#101B2D]'
                  : 'border-slate-300 bg-white text-slate-600'
              }`}
            >
              <span>Simulated Fleet</span>
            </button>
          )}
        </div>
      </div>

      <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs text-amber-950">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
        <span>
          <strong>Demo Civic Coordinates:</strong> Ward centroids, hotspot pins, and vehicle route
          positions use representative Bengaluru demo coordinates when live GPS hardware is not
          attached.
        </span>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Interactive Vector GIS Map */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-8">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <div className="text-xs text-slate-600">
              <span className="font-semibold text-[#101B2D]">Bengaluru BBMP Zone Canvas</span> ·
              Click any ward node to inspect metrics
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.9, Number((z - 0.15).toFixed(2))))}
                className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
                aria-label="Zoom out map"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(1.6, Number((z + 0.15).toFixed(2))))}
                className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
                aria-label="Zoom in map"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="mt-4 overflow-hidden rounded-lg border border-slate-200 bg-[#F5F8F6]">
            <svg
              viewBox="0 0 100 100"
              className="h-[380px] w-full select-none transition-transform duration-200"
              style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}
              role="img"
              aria-label="Interactive Bengaluru BBMP ward and hotspot map"
            >
              {/* Grid lines */}
              {[20, 40, 60, 80].map((g) => (
                <g key={g}>
                  <line x1={g} y1={0} x2={g} y2={100} stroke="#E2E8F0" strokeWidth="0.3" />
                  <line x1={0} y1={g} x2={100} y2={g} stroke="#E2E8F0" strokeWidth="0.3" />
                </g>
              ))}

              {/* Outer Ring Road stylized civic boundary */}
              <ellipse
                cx="54"
                cy="52"
                rx="34"
                ry="38"
                fill="none"
                stroke="#CBD5E1"
                strokeDasharray="1.5 1.5"
                strokeWidth="0.5"
              />

              {/* Ward Zones */}
              {wards.map((w) => {
                const isSelected = selectedWard?.id === w.id;
                const fill =
                  w.cleanliness_score >= 88
                    ? '#16A36A'
                    : w.cleanliness_score >= 80
                      ? '#F4C542'
                      : '#DC2626';
                return (
                  <g
                    key={w.id}
                    className="cursor-pointer"
                    onClick={() => setSelectedWardId(w.id)}
                  >
                    <circle
                      cx={w.map_x}
                      cy={w.map_y}
                      r={isSelected ? 7.5 : 6}
                      fill={fill}
                      fillOpacity={isSelected ? 0.25 : 0.14}
                      stroke={isSelected ? '#101B2D' : fill}
                      strokeWidth={isSelected ? 0.8 : 0.45}
                    />
                    <circle cx={w.map_x} cy={w.map_y} r={1.8} fill={fill} />
                    <text
                      x={w.map_x}
                      y={w.map_y - 3.2}
                      textAnchor="middle"
                      fontSize="2.6"
                      fontWeight="700"
                      fill="#101B2D"
                    >
                      {w.name}
                    </text>
                    <text
                      x={w.map_x}
                      y={w.map_y + 4.8}
                      textAnchor="middle"
                      fontSize="2.1"
                      fill="#475569"
                    >
                      W{w.ward_number} · {w.cleanliness_score}
                    </text>
                  </g>
                );
              })}

              {/* Hotspot Markers */}
              {showHotspots &&
                hotspots.map((h) => {
                  const color =
                    h.status === 'Resolved'
                      ? '#16A36A'
                      : h.severity === 'Critical'
                        ? '#DC2626'
                        : '#D97706';
                  return (
                    <g key={`hs-${h.id}`}>
                      <rect
                        x={h.map_x + 2.4}
                        y={h.map_y - 1.5}
                        width="2.4"
                        height="2.4"
                        rx="0.4"
                        fill={color}
                        stroke="#FFFFFF"
                        strokeWidth="0.35"
                      >
                        <title>{`${h.name} (${h.status} · ${h.severity})`}</title>
                      </rect>
                    </g>
                  );
                })}

              {/* Simulated Fleet GPS Markers */}
              {showVehicles &&
                vehicles.map((v) => {
                  const pt = latLngToSvg(v.sim_lat, v.sim_lng);
                  return (
                    <g key={`veh-${v.id}`}>
                      <polygon
                        points={`${pt.x},${pt.y - 1.6} ${pt.x + 1.4},${pt.y + 1.2} ${pt.x - 1.4},${pt.y + 1.2}`}
                        fill="#101B2D"
                        stroke="#FFFFFF"
                        strokeWidth="0.3"
                      >
                        <title>{`${v.registration_number} · ${v.operational_status} (${v.data_source})`}</title>
                      </polygon>
                    </g>
                  );
                })}
            </svg>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-5 text-xs text-slate-600">
            <span>Circles: Ward Score (Green 88+, Yellow 80-87, Red &lt;80)</span>
            <span>Squares: Waste Hotspots</span>
            {user && <span>Triangles: Simulated Fleet GPS</span>}
          </div>
        </div>

        {/* Selected Ward Inspector */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-4">
          {selectedWard ? (
            <div className="space-y-4">
              <div>
                <p className="text-xs text-slate-500">
                  Ward {selectedWard.ward_number} · {selectedWard.zone}
                </p>
                <h2 className="mt-1 font-display text-xl font-bold text-[#101B2D]">
                  {selectedWard.name}
                </h2>
                <p className="mt-1 font-mono text-xs text-slate-500 tabular-nums">
                  Demo Coords: {selectedWard.lat.toFixed(4)}, {selectedWard.lng.toFixed(4)}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 border-t border-b border-slate-200 py-4">
                <div>
                  <p className="text-xs text-slate-500">Cleanliness Score</p>
                  <p className="font-mono text-2xl font-bold text-[#116B45] tabular-nums">
                    {selectedWard.cleanliness_score}/100
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Monthly Waste</p>
                  <p className="font-mono text-2xl font-bold text-[#101B2D] tabular-nums">
                    {selectedWard.waste_collected_tons_monthly}t
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Active Hotspots</p>
                  <p className="font-mono text-lg font-bold text-red-700 tabular-nums">
                    {selectedWard.active_hotspots}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Resolved Hotspots</p>
                  <p className="font-mono text-lg font-bold text-[#116B45] tabular-nums">
                    {selectedWard.resolved_hotspots}
                  </p>
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-slate-500">
                  Ward Hotspots ({hotspots.filter((h) => h.ward_id === selectedWard.id).length})
                </p>
                <div className="mt-2 space-y-2">
                  {hotspots
                    .filter((h) => h.ward_id === selectedWard.id)
                    .map((h) => (
                      <div
                        key={h.id}
                        className="rounded-lg border border-slate-200 bg-[#F5F8F6] p-3 text-xs"
                      >
                        <p className="font-bold text-[#101B2D]">{h.name}</p>
                        <p className="text-slate-600">
                          {h.category} · {h.severity} · {h.status}
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                          {h.complaint_density} reports · Cleaned: {h.last_cleaned_at || 'Pending'}
                        </p>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          ) : (
            <p className="text-sm text-slate-500">Select a ward on the map to inspect details.</p>
          )}
        </div>
      </div>

      {/* Hotspot Directory & Resolution Table */}
      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-[#116B45]" />
            <h2 className="font-display text-base font-bold text-[#101B2D]">
              Garbage Hotspot Registry
            </h2>
          </div>

          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            {(['all', 'Active', 'Monitoring', 'Resolved'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-md px-3 py-1 text-xs font-medium ${
                  statusFilter === st ? 'bg-white text-[#101B2D] shadow-xs' : 'text-slate-600'
                }`}
              >
                {st === 'all' ? 'All' : st}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-[#F5F8F6] text-slate-600">
              <tr>
                <th className="px-4 py-3">Hotspot Location</th>
                <th className="px-4 py-3">Ward</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Severity</th>
                <th className="px-4 py-3 text-right">Complaint Density</th>
                <th className="px-4 py-3">Status</th>
                {isOfficer && <th className="px-4 py-3 text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {hotspots.map((h) => (
                <tr key={h.id} className="hover:bg-[#F5F8F6]/60">
                  <td className="px-4 py-3 font-medium text-[#101B2D]">{h.name}</td>
                  <td className="px-4 py-3 text-slate-600">
                    Ward {h.ward_number} · {h.ward_name}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{h.category}</td>
                  <td className="px-4 py-3 font-semibold text-[#101B2D]">{h.severity}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">
                    {h.complaint_density}
                  </td>
                  <td className="px-4 py-3 font-semibold text-[#116B45]">{h.status}</td>
                  {isOfficer && (
                    <td className="px-4 py-3 text-right">
                      {h.status !== 'Resolved' && (
                        <button
                          type="button"
                          onClick={() => handleHotspotStatus(h.id, 'Resolved')}
                          className="rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-semibold text-[#116B45] hover:bg-emerald-100"
                        >
                          Mark Resolved
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
