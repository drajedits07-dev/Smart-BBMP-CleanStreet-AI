import React, { useEffect, useState } from 'react';
import { CheckCircle2, Leaf, Plus, Trees } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import type { ParkConversion, User, Ward } from '../types.ts';

interface ImpactParksViewProps {
  user: User | null;
  wards: Ward[];
}

export const ImpactParksView: React.FC<ImpactParksViewProps> = ({ user, wards }) => {
  const [projects, setProjects] = useState<ParkConversion[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);

  const [title, setTitle] = useState('');
  const [wardId, setWardId] = useState<number>(wards[0]?.id || 1);
  const [locationName, setLocationName] = useState('');
  const [projectType, setProjectType] = useState<'Verified Completed' | 'Proposed Restoration'>(
    'Proposed Restoration'
  );
  const [areaSqFt, setAreaSqFt] = useState(1800);
  const [wasteTons, setWasteTons] = useState(4.5);
  const [saplings, setSaplings] = useState(20);
  const [description, setDescription] = useState('');

  const isOfficer = user && ['officer', 'admin'].includes(user.role);

  const loadParks = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ projects: ParkConversion[] }>('/api/parks');
      setProjects(res.projects);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadParks();
  }, []);

  const handleAddProject = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/parks', {
      method: 'POST',
      body: JSON.stringify({
        title,
        ward_id: wardId,
        location_name: locationName,
        project_type: projectType,
        area_sq_ft: areaSqFt,
        waste_cleared_tons: wasteTons,
        saplings_planted: saplings,
        progress_percent: projectType === 'Verified Completed' ? 100 : 25,
        description,
      }),
    });
    setTitle('');
    setLocationName('');
    setDescription('');
    setShowAdd(false);
    await loadParks();
  };

  const verifiedCompleted = projects.filter((p) => p.project_type === 'Verified Completed');
  const proposedProjects = projects.filter((p) => p.project_type === 'Proposed Restoration');

  const totalCleared = verifiedCompleted.reduce((s, p) => s + p.waste_cleared_tons, 0);
  const totalArea = verifiedCompleted.reduce((s, p) => s + p.area_sq_ft, 0);
  const totalSaplings = verifiedCompleted.reduce((s, p) => s + p.saplings_planted, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#101B2D]">
            Environmental Impact &amp; Park Conversion
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Verified public-space restorations completed by BBMP &amp; citizen teams, separated
            clearly from proposed restoration candidates.
          </p>
        </div>

        {isOfficer && (
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#116B45] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0d5436] whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>{showAdd ? 'Cancel' : 'Add Restoration Record'}</span>
          </button>
        )}
      </div>

      {/* Verified Cumulative Totals */}
      <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:grid-cols-3">
        <div>
          <p className="text-xs text-slate-500">Verified Waste Cleared</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#116B45] tabular-nums">
            {totalCleared.toFixed(1)} tons
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-500">Reclaimed Public Space</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#101B2D] tabular-nums">
            {totalArea.toLocaleString()} sq ft
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-500">Native Saplings Planted</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#116B45] tabular-nums">
            {totalSaplings}
          </p>
        </div>
      </div>

      {showAdd && isOfficer && (
        <form
          onSubmit={handleAddProject}
          className="space-y-4 rounded-xl border border-slate-200 bg-white p-6"
        >
          <h2 className="font-display text-lg font-bold text-[#101B2D]">
            Log Restoration Project
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Project title"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <select
              value={wardId}
              onChange={(e) => setWardId(Number(e.target.value))}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {wards.map((w) => (
                <option key={w.id} value={w.id}>
                  Ward {w.ward_number} · {w.name}
                </option>
              ))}
            </select>
            <select
              value={projectType}
              onChange={(e) =>
                setProjectType(
                  e.target.value as 'Verified Completed' | 'Proposed Restoration'
                )
              }
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="Proposed Restoration">Proposed Restoration</option>
              <option value="Verified Completed">Verified Completed</option>
            </select>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <input
              type="text"
              required
              value={locationName}
              onChange={(e) => setLocationName(e.target.value)}
              placeholder="Street / corner"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="number"
              required
              value={areaSqFt}
              onChange={(e) => setAreaSqFt(Number(e.target.value))}
              placeholder="Area (sq ft)"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="number"
              step="0.1"
              required
              value={wasteTons}
              onChange={(e) => setWasteTons(Number(e.target.value))}
              placeholder="Waste cleared (tons)"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="number"
              required
              value={saplings}
              onChange={(e) => setSaplings(Number(e.target.value))}
              placeholder="Saplings"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <textarea
            required
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Restoration scope and verification notes..."
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="rounded-lg bg-[#116B45] px-5 py-2 text-sm font-semibold text-white hover:bg-[#0d5436]"
          >
            Save Project
          </button>
        </form>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-500">
          Loading restoration records...
        </div>
      ) : (
        <>
          {/* Verified Completed Restorations */}
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-[#116B45]" />
              <h2 className="font-display text-lg font-bold text-[#101B2D]">
                Verified Completed Park Conversions ({verifiedCompleted.length})
              </h2>
            </div>

            {verifiedCompleted.map((proj) => (
              <div key={proj.id} className="rounded-xl border border-slate-200 bg-white p-6">
                <div className="flex flex-col justify-between gap-2 border-b border-slate-200 pb-4 sm:flex-row sm:items-end">
                  <div>
                    <p className="text-xs text-[#116B45] font-semibold">
                      Verified Completed · Ward {proj.ward_number} {proj.ward_name} ·{' '}
                      {proj.completed_date}
                    </p>
                    <h3 className="mt-1 font-display text-lg font-bold text-[#101B2D]">
                      {proj.title}
                    </h3>
                    <p className="mt-1 text-sm text-slate-600">{proj.description}</p>
                  </div>
                  <div className="shrink-0 text-left sm:text-right font-mono text-xs text-slate-700 tabular-nums">
                    <p>{proj.area_sq_ft.toLocaleString()} sq ft reclaimed</p>
                    <p>{proj.waste_cleared_tons} tons cleared · {proj.saplings_planted} saplings</p>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div>
                    <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-100 aspect-[4/3]">
                      <img
                        src={proj.before_image_url || '/src/assets/images/park_before_spot_1797415290936.jpg'}
                        alt={`${proj.title} before restoration`}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <p className="mt-1.5 text-xs font-medium text-slate-600">
                      Before: Roadside waste hotspot at {proj.location_name}
                    </p>
                  </div>
                  <div>
                    <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-100 aspect-[4/3]">
                      <img
                        src={proj.after_image_url || '/src/assets/images/park_after_restored_1797415291497.jpg'}
                        alt={`${proj.title} after restoration`}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <p className="mt-1.5 text-xs font-medium text-[#116B45]">
                      After: Verified pocket park &amp; native planters
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Proposed Restorations (Explicitly Separated) */}
          <div className="space-y-4 pt-2">
            <div className="flex items-center gap-2">
              <Trees className="h-5 w-5 text-amber-700" />
              <h2 className="font-display text-lg font-bold text-[#101B2D]">
                Proposed Hotspot-to-Park Restorations ({proposedProjects.length})
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {proposedProjects.map((proj) => (
                <div key={proj.id} className="rounded-xl border border-slate-200 bg-white p-5">
                  <p className="text-xs font-semibold text-amber-700">
                    Proposed Project (In Progress) · Ward {proj.ward_number} {proj.ward_name}
                  </p>
                  <h3 className="mt-1 font-display text-base font-bold text-[#101B2D]">
                    {proj.title}
                  </h3>
                  <p className="mt-1 text-sm text-slate-600">{proj.description}</p>
                  <div className="mt-4">
                    <div className="flex justify-between text-xs text-slate-600 tabular-nums">
                      <span>Site preparation progress</span>
                      <span className="font-mono font-semibold">{proj.progress_percent}%</span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full bg-[#F4C542]"
                        style={{ width: `${proj.progress_percent}%` }}
                      />
                    </div>
                  </div>
                  <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-slate-500 tabular-nums">
                    <Leaf className="h-3.5 w-3.5 text-[#116B45]" />
                    <span>
                      Target {proj.area_sq_ft.toLocaleString()} sq ft · {proj.waste_cleared_tons}t
                      clearance estimated
                    </span>
                  </p>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
