import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Eye,
  Info,
  ShieldCheck,
  Upload,
  XCircle,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import type { AiDetection, User, Ward } from '../types.ts';

interface AiDetectionViewProps {
  user: User | null;
  wards: Ward[];
  onRequireAuth: () => void;
  onComplaintCreated?: () => void;
}

const SAMPLE_IMAGES = [
  {
    label: 'Overflowing Sidewalk Bin (Sample)',
    url: '/src/assets/images/ai_waste_sample_1797415292716.jpg',
    defaultLocation: '100 Feet Road Sidewalk, Indiranagar',
  },
  {
    label: 'Roadside Dumping Blackspot (Sample)',
    url: '/src/assets/images/park_before_spot_1797415290936.jpg',
    defaultLocation: '80 Feet Road Perimeter Wall, Koramangala',
  },
];

export const AiDetectionView: React.FC<AiDetectionViewProps> = ({
  user,
  wards,
  onRequireAuth,
  onComplaintCreated,
}) => {
  const [detections, setDetections] = useState<AiDetection[]>([]);
  const [geminiLiveAvailable, setGeminiLiveAvailable] = useState(false);
  const [loadingList, setLoadingList] = useState(true);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [sampleUrl, setSampleUrl] = useState<string>(SAMPLE_IMAGES[0].url);
  const [previewUrl, setPreviewUrl] = useState<string>(SAMPLE_IMAGES[0].url);
  const [wardId, setWardId] = useState<number>(wards[0]?.id || 1);
  const [locationLabel, setLocationLabel] = useState<string>(SAMPLE_IMAGES[0].defaultLocation);
  const [requestedMode, setRequestedMode] = useState<'auto' | 'demo'>('auto');
  const [analyzing, setAnalyzing] = useState(false);
  const [latestResult, setLatestResult] = useState<AiDetection | null>(null);
  const [error, setError] = useState('');
  const [actionMsg, setActionMsg] = useState('');

  const loadDetections = async () => {
    setLoadingList(true);
    try {
      const res = await apiFetch<{
        detections: AiDetection[];
        geminiLiveAvailable: boolean;
      }>('/api/ai/detections');
      setDetections(res.detections);
      setGeminiLiveAvailable(res.geminiLiveAvailable);
    } catch {
      // handled gracefully
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    loadDetections();
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setError('Image must be smaller than 5 MB.');
      return;
    }
    setSelectedFile(file);
    setSampleUrl('');
    setPreviewUrl(URL.createObjectURL(file));
    setError('');
  };

  const handleSelectSample = (sample: (typeof SAMPLE_IMAGES)[number]) => {
    setSelectedFile(null);
    setSampleUrl(sample.url);
    setPreviewUrl(sample.url);
    setLocationLabel(sample.defaultLocation);
    setError('');
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    setError('');
    setActionMsg('');
    setAnalyzing(true);
    try {
      const form = new FormData();
      if (selectedFile) {
        form.append('image', selectedFile);
      } else if (sampleUrl) {
        form.append('sample_image_url', sampleUrl);
      }
      form.append('ward_id', String(wardId));
      form.append('location_label', locationLabel);
      form.append('requested_mode', requestedMode);

      const res = await apiFetch<{ detection: AiDetection }>('/api/ai/analyze', {
        method: 'POST',
        body: form,
      });
      setLatestResult(res.detection);
      await loadDetections();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Waste image analysis failed.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleVerify = async (id: number, action: 'escalate' | 'dismiss') => {
    setError('');
    setActionMsg('');
    try {
      const res = await apiFetch<{ status: string; complaint_code?: string }>(
        `/api/ai/detections/${id}/verify`,
        {
          method: 'POST',
          body: JSON.stringify({ action }),
        }
      );
      setActionMsg(
        action === 'escalate'
          ? `Verified and escalated to official complaint ${res.complaint_code}.`
          : 'Detection dismissed after officer review.'
      );
      await loadDetections();
      if (action === 'escalate' && onComplaintCreated) {
        onComplaintCreated();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    }
  };

  const canVerify = user && ['supervisor', 'officer', 'admin'].includes(user.role);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#101B2D]">
            AI-Assisted Waste Detection
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Analyze uploaded street waste photos to classify garbage categories, detect bin
            overflow, and require human verification before creating official complaints.
          </p>
        </div>
        <div className="text-xs text-slate-600">
          Model Engine:{' '}
          <span className="font-semibold text-[#101B2D]">
            {geminiLiveAvailable
              ? 'Gemini Vision Ready (with Demo Mode option)'
              : 'Demo Simulation Mode (No live vision API key active)'}
          </span>
        </div>
      </div>

      {/* Clear Disclosure Banner */}
      <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-sm text-amber-950">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
        <div>
          <span className="font-semibold">Human-in-the-Loop Policy:</span> No physical street CCTV
          cameras or IoT bin sensors are connected. Confidence scores are displayed only when
          supplied by a live Gemini Vision analysis; Demo Mode omits confidence scores and clearly
          labels simulated results.
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}
      {actionMsg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-[#116B45]">
          {actionMsg}
        </div>
      )}

      {/* Upload & Analysis Workspace */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <form
          onSubmit={handleAnalyze}
          className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 lg:col-span-6"
        >
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-display text-lg font-bold text-[#101B2D]">
              Submit Inspection Image
            </h2>
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setRequestedMode('auto')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                  requestedMode === 'auto'
                    ? 'bg-white text-[#101B2D] shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                {geminiLiveAvailable ? 'Live AI' : 'Auto'}
              </button>
              <button
                type="button"
                onClick={() => setRequestedMode('demo')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                  requestedMode === 'demo'
                    ? 'bg-white text-[#101B2D] shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                Demo Mode
              </button>
            </div>
          </div>

          <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-100 aspect-[4/3]">
            {previewUrl ? (
              <img
                src={previewUrl}
                alt="Waste inspection preview"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-slate-500">
                Select or upload an inspection photo
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#101B2D] hover:border-[#16A36A]">
              <Upload className="h-3.5 w-3.5" />
              <span>Upload Photo (JPG/PNG/WEBP, max 5MB)</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
            {SAMPLE_IMAGES.map((sample) => (
              <button
                key={sample.url}
                type="button"
                onClick={() => handleSelectSample(sample)}
                className={`rounded-lg border px-3 py-2 text-xs font-medium ${
                  !selectedFile && sampleUrl === sample.url
                    ? 'border-[#16A36A] bg-emerald-50 text-[#116B45]'
                    : 'border-slate-200 bg-[#F5F8F6] text-slate-700 hover:border-slate-300'
                }`}
              >
                {sample.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Bengaluru Ward</label>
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
              <label className="block text-xs font-semibold text-slate-700">Location Label</label>
              <input
                type="text"
                required
                value={locationLabel}
                onChange={(e) => setLocationLabel(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#16A36A] focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={analyzing}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#116B45] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0d5436] disabled:opacity-60"
          >
            <Camera className="h-4 w-4" />
            <span>
              {analyzing
                ? 'Analyzing Street Image...'
                : user
                  ? 'Run Waste Detection & Save Record'
                  : 'Sign In to Run Waste Detection'}
            </span>
          </button>
        </form>

        {/* Latest Detection Output */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-6">
          <h2 className="font-display text-lg font-bold text-[#101B2D]">
            Latest Detection Output
          </h2>

          {latestResult ? (
            <div className="mt-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 text-xs text-slate-600">
                <span className="font-mono font-semibold text-[#101B2D]">
                  {latestResult.detection_code}
                </span>
                <span>
                  {latestResult.analysis_mode === 'gemini_live'
                    ? 'Gemini Live Vision'
                    : 'Demo Simulation Mode'}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-4 border-b border-slate-100 pb-4">
                <div>
                  <p className="text-xs text-slate-500">Overflow Status</p>
                  <p className="mt-1 text-sm font-semibold text-[#101B2D]">
                    {latestResult.overflow_detected ? 'Overflow Detected' : 'No Bin Overflow'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Severity</p>
                  <p className="mt-1 text-sm font-semibold text-[#101B2D]">
                    {latestResult.severity}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Model Confidence</p>
                  <p className="mt-1 font-mono text-sm font-semibold text-[#101B2D] tabular-nums">
                    {latestResult.analysis_mode === 'gemini_live' && latestResult.confidence !== null
                      ? `${Math.round(latestResult.confidence * 100)}%`
                      : 'N/A (Demo)'}
                  </p>
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-slate-500">Identified Waste Categories</p>
                <p className="mt-1 text-sm font-medium text-[#101B2D]">
                  {latestResult.waste_categories.join(' · ')}
                </p>
              </div>

              <div>
                <p className="text-xs font-semibold text-slate-500">Inspection Summary</p>
                <p className="mt-1 text-sm leading-relaxed text-slate-700">{latestResult.summary}</p>
              </div>

              <div>
                <p className="text-xs font-semibold text-slate-500">Recommended Dispatch Action</p>
                <p className="mt-1 text-sm text-slate-700">{latestResult.recommended_action}</p>
              </div>

              {latestResult.disclaimer && (
                <p className="rounded-lg bg-[#F5F8F6] px-3.5 py-2.5 text-xs text-slate-600">
                  {latestResult.disclaimer}
                </p>
              )}
            </div>
          ) : (
            <div className="mt-6 flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-[#F5F8F6] px-6 py-14 text-center">
              <Eye className="h-8 w-8 text-slate-400" />
              <p className="mt-3 text-sm font-semibold text-[#101B2D]">
                No new inspection run in this session
              </p>
              <p className="mt-1 max-w-sm text-xs text-slate-600">
                Upload a waste photograph or select one of the built-in samples on the left to
                generate and save an inspection record.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Saved Detection Records & Human Verification Queue */}
      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="font-display text-lg font-bold text-[#101B2D]">
              Saved Detection Incident Log
            </h2>
            <p className="text-xs text-slate-500">
              Officers and supervisors review pending detections before escalating to official
              complaints.
            </p>
          </div>
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            {detections.length} records
          </span>
        </div>

        {loadingList ? (
          <div className="p-6 text-sm text-slate-500">Loading detection records...</div>
        ) : (
          <div className="divide-y divide-slate-100">
            {detections.map((det) => (
              <div
                key={det.id}
                className="flex flex-col gap-4 p-5 md:flex-row md:items-center md:justify-between"
              >
                <div className="flex items-start gap-4">
                  <div className="h-20 w-28 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                    <img
                      src={det.image_url}
                      alt={det.location_label}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">
                      <span className="font-mono font-semibold text-[#101B2D]">
                        {det.detection_code}
                      </span>{' '}
                      · Ward {det.ward_number ?? '-'} {det.ward_name ?? ''} ·{' '}
                      {det.analysis_mode === 'gemini_live' ? 'Gemini Vision' : 'Demo Simulation'} ·{' '}
                      {det.severity} Severity
                      {det.analysis_mode === 'gemini_live' && det.confidence !== null
                        ? ` · ${Math.round(det.confidence * 100)}% confidence`
                        : ''}
                    </p>
                    <h3 className="mt-1 text-sm font-bold text-[#101B2D]">{det.location_label}</h3>
                    <p className="mt-1 text-xs text-slate-600">{det.summary}</p>
                    <p className="mt-1 text-xs font-medium text-[#116B45]">
                      Categories: {det.waste_categories.join(', ')}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 flex-col items-start gap-2 md:items-end">
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#101B2D]">
                    {det.verification_status === 'Verified & Escalated' ? (
                      <CheckCircle2 className="h-4 w-4 text-[#16A36A]" />
                    ) : det.verification_status === 'Dismissed' ? (
                      <XCircle className="h-4 w-4 text-slate-400" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 text-amber-600" />
                    )}
                    <span>{det.verification_status}</span>
                  </div>

                  {det.linked_complaint_code && (
                    <span className="font-mono text-xs text-[#116B45]">
                      Complaint: {det.linked_complaint_code}
                    </span>
                  )}

                  {canVerify && det.verification_status === 'Pending Review' && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleVerify(det.id, 'escalate')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#116B45] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0d5436]"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" />
                        <span>Verify &amp; Create Complaint</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleVerify(det.id, 'dismiss')}
                        className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Dismiss
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
