import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  MapPin,
  Menu,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import type { CleanEvent, ParkConversion, User, Ward } from '../types.ts';

interface OverviewResponse {
  stats: {
    complaintsTotal: number;
    complaintsResolved: number;
    wardsCount: number;
    avgCleanliness: number;
    activeVehicles: number;
    volunteersTotal: number;
    completedParksCount: number;
    wasteClearedTons: number;
  };
  wards: Ward[];
  featuredEvents: Array<
    CleanEvent & {
      ward_name: string;
      ward_number: number;
      registered_count: number;
    }
  >;
  completedParks: ParkConversion[];
}

interface LandingPageProps {
  user: User | null;
  onOpenAuth: (tab?: 'login' | 'register') => void;
  onNavigateApp: (tab: string) => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  user,
  onOpenAuth,
  onNavigateApp,
}) => {
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactWard, setContactWard] = useState('Indiranagar (Ward 82)');
  const [contactSubject, setContactSubject] = useState('');
  const [contactMessage, setContactMessage] = useState('');
  const [contactStatus, setContactStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [submittingContact, setSubmittingContact] = useState(false);

  useEffect(() => {
    apiFetch<OverviewResponse>('/api/public/overview')
      .then(setOverview)
      .catch(() => {});
  }, []);

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setContactStatus(null);
    setSubmittingContact(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/contact', {
        method: 'POST',
        body: JSON.stringify({
          name: contactName,
          email: contactEmail,
          ward_name: contactWard,
          subject: contactSubject,
          message: contactMessage,
        }),
      });
      setContactStatus({ type: 'ok', text: res.message });
      setContactName('');
      setContactEmail('');
      setContactSubject('');
      setContactMessage('');
    } catch (err) {
      setContactStatus({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to send message.',
      });
    } finally {
      setSubmittingContact(false);
    }
  };

  const stats = overview?.stats;

  return (
    <div className="min-h-screen bg-[#F5F8F6] text-[#101B2D]">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-4">
          <a
            href="#top"
            className="font-display text-lg font-bold tracking-tight text-[#101B2D] whitespace-nowrap shrink-0"
          >
            Smart BBMP
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a
              href="#how-it-works"
              className="hover:text-[#116B45] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Platform
            </a>
            <a
              href="#wards"
              className="hover:text-[#116B45] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Wards
            </a>
            <button
              type="button"
              onClick={() => onNavigateApp('community')}
              className="hover:text-[#116B45] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Community
            </button>
            <button
              type="button"
              onClick={() => onNavigateApp('events')}
              className="hover:text-[#116B45] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Campaigns
            </button>
            <a
              href="#contact"
              className="hover:text-[#116B45] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Contact
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            {user ? (
              <button
                type="button"
                onClick={() => onNavigateApp(user.role === 'worker' ? 'worker' : user.role === 'officer' || user.role === 'admin' || user.role === 'supervisor' ? 'officer-dashboard' : 'complaints')}
                className="rounded-lg bg-[#116B45] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#0d5436] whitespace-nowrap shrink-0"
              >
                Open Workspace
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="rounded-lg bg-[#116B45] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#0d5436] whitespace-nowrap shrink-0"
              >
                Sign In
              </button>
            )}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 md:hidden"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="border-t border-slate-200 bg-white px-6 py-4 md:hidden">
            <div className="flex flex-col gap-3 text-sm font-medium text-slate-700">
              <a href="#how-it-works" onClick={() => setMobileMenuOpen(false)}>
                Platform
              </a>
              <a href="#wards" onClick={() => setMobileMenuOpen(false)}>
                Wards
              </a>
              <button
                type="button"
                className="text-left"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onNavigateApp('community');
                }}
              >
                Community
              </button>
              <button
                type="button"
                className="text-left"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onNavigateApp('events');
                }}
              >
                Campaigns
              </button>
              <a href="#contact" onClick={() => setMobileMenuOpen(false)}>
                Contact
              </a>
            </div>
          </div>
        )}
      </header>

      {/* Hero Section */}
      <section id="top" className="mx-auto max-w-7xl px-6 pt-10 pb-12 lg:pt-14 lg:pb-16">
        <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12">
          <div className="flex flex-col justify-between lg:col-span-6">
            <div>
              <p className="text-xs font-medium tracking-wide text-[#116B45]">
                Bengaluru Municipal Sanitation &amp; Civic Platform
              </p>
              <h1
                className="mt-3 font-display font-bold tracking-tight text-[#101B2D]"
                style={{ fontSize: 'clamp(2.25rem, 4vw, 3.5rem)', lineHeight: 1.08, textWrap: 'balance' }}
              >
                CleanStreet AI for cleaner wards across Bengaluru
              </h1>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600">
                Smart BBMP unites citizen street reporting, AI-assisted waste image inspection,
                ward hotspot mapping, sanitation workforce coordination, and volunteer park
                restoration in one accountable municipal platform.
              </p>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => (user ? onNavigateApp('complaints') : onOpenAuth('register'))}
                className="inline-flex items-center gap-2 rounded-lg bg-[#116B45] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#0d5436] whitespace-nowrap shrink-0"
              >
                <span>{user ? 'Report a Street Issue' : 'Register as Citizen'}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigateApp('map')}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-[#101B2D] transition-colors hover:border-[#16A36A] whitespace-nowrap shrink-0"
              >
                <MapPin className="h-4 w-4 text-[#116B45]" />
                <span>Explore Ward Map</span>
              </button>
              {!user && (
                <button
                  type="button"
                  onClick={() => onOpenAuth('login')}
                  className="text-sm font-medium text-[#116B45] hover:underline underline-offset-4 whitespace-nowrap shrink-0"
                >
                  Staff &amp; Officer Login
                </button>
              )}
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative h-full min-h-[280px] overflow-hidden rounded-xl border border-slate-200 bg-slate-900">
              {!heroImgFailed ? (
                <img
                  src="/src/assets/images/hero_bengaluru_cleanstreet_1797415289552.jpg"
                  alt="Clean tree-lined Bengaluru avenue with municipal waste segregation bins and electric collection vehicle"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full min-h-[280px] flex-col items-center justify-center bg-[#101B2D] p-8 text-center text-white">
                  <p className="font-display text-xl font-bold">Smart BBMP CleanStreet AI</p>
                  <p className="mt-2 text-sm text-slate-300">
                    Urban Cleanliness &amp; Citizen Participation Network
                  </p>
                </div>
              )}
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#101B2D]/90 via-[#101B2D]/45 to-transparent p-5 text-white">
                <p className="text-xs text-slate-200">
                  Indiranagar · Koramangala · Jayanagar · Bellandur · Malleshwaram
                </p>
                <p className="mt-1 text-sm font-semibold">
                  Source-segregated ward collection paired with citizen verification
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Full-Width 4-Column Civic KPI Strip */}
        <div className="mt-10 grid grid-cols-2 gap-4 border-t border-b border-slate-200 bg-white px-6 py-6 rounded-xl md:grid-cols-4">
          <div>
            <p className="text-xs text-slate-500">Average Ward Score</p>
            <p className="mt-1 font-display text-3xl font-bold text-[#101B2D] tabular-nums">
              {stats ? `${stats.avgCleanliness}/100` : '--'}
            </p>
            <p className="mt-1 text-xs text-[#116B45]">Across {stats?.wardsCount ?? 8} monitored wards</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Complaints Tracked</p>
            <p className="mt-1 font-display text-3xl font-bold text-[#101B2D] tabular-nums">
              {stats ? stats.complaintsTotal : '--'}
            </p>
            <p className="mt-1 text-xs text-slate-600 tabular-nums">
              {stats ? `${stats.complaintsResolved} resolved with proof` : 'Live database records'}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Active Fleet Units</p>
            <p className="mt-1 font-display text-3xl font-bold text-[#101B2D] tabular-nums">
              {stats ? stats.activeVehicles : '--'}
            </p>
            <p className="mt-1 text-xs text-slate-600">Simulated GPS demo routes</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Restored Pocket Parks</p>
            <p className="mt-1 font-display text-3xl font-bold text-[#101B2D] tabular-nums">
              {stats ? stats.completedParksCount : '--'}
            </p>
            <p className="mt-1 text-xs text-[#116B45] tabular-nums">
              {stats ? `${stats.wasteClearedTons} tons waste cleared` : 'Verified projects'}
            </p>
          </div>
        </div>
      </section>

      {/* How the Platform Works */}
      <section id="how-it-works" className="mx-auto max-w-7xl px-6 py-12">
        <div className="max-w-2xl">
          <h2 className="font-display text-2xl font-bold text-[#101B2D] sm:text-3xl">
            How CleanStreet AI coordinates every ward
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            From photo inspection to worker dispatch and public space restoration, every stage is
            tracked in the database with human officer verification.
          </p>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <p className="font-mono text-xs font-semibold text-[#116B45]">01. Detect &amp; Report</p>
            <h3 className="mt-2 font-display text-lg font-bold text-[#101B2D]">
              AI Waste Inspection
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Upload street waste images for Gemini Vision classification or test with transparent
              Demo Mode before human officer verification.
            </p>
            <button
              type="button"
              onClick={() => onNavigateApp('ai-detection')}
              className="mt-4 text-sm font-semibold text-[#116B45] hover:underline"
            >
              Open AI Inspector →
            </button>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <p className="font-mono text-xs font-semibold text-[#116B45]">02. Verify &amp; Assign</p>
            <h3 className="mt-2 font-display text-lg font-bold text-[#101B2D]">
              Complaint Lifecycle
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Citizens receive unique BBMP tracking IDs and follow every step from Submitted to
              Verified, Assigned, In Progress, and Resolved.
            </p>
            <button
              type="button"
              onClick={() => (user ? onNavigateApp('complaints') : onOpenAuth('login'))}
              className="mt-4 text-sm font-semibold text-[#116B45] hover:underline"
            >
              Track Complaints →
            </button>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <p className="font-mono text-xs font-semibold text-[#116B45]">03. Crew &amp; Fleet</p>
            <h3 className="mt-2 font-display text-lg font-bold text-[#101B2D]">
              Worker Safety &amp; PPE
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Sanitation workers verify 5-point PPE compliance, update task progress with photos,
              and manage private preventive health appointments.
            </p>
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="mt-4 text-sm font-semibold text-[#116B45] hover:underline"
            >
              Staff Portal →
            </button>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <p className="font-mono text-xs font-semibold text-[#116B45]">04. Reclaim Space</p>
            <h3 className="mt-2 font-display text-lg font-bold text-[#101B2D]">
              Community &amp; Parks
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Residents join ward cleanup drives, share neighborhood updates, and convert chronic
              blackspots into verified pocket parks.
            </p>
            <button
              type="button"
              onClick={() => onNavigateApp('parks')}
              className="mt-4 text-sm font-semibold text-[#116B45] hover:underline"
            >
              View Restorations →
            </button>
          </div>
        </div>
      </section>

      {/* Environmental Impact Before/After & Verified Restoration Proof */}
      <section className="mx-auto max-w-7xl px-6 py-12">
        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:p-8">
          <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 md:flex-row md:items-end">
            <div>
              <p className="text-xs font-medium text-[#116B45]">
                Verified Environmental Impact · Koramangala Ward 151
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold text-[#101B2D]">
                From roadside dumping blackspot to neighborhood pocket park
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigateApp('parks')}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-[#101B2D] hover:border-[#16A36A] whitespace-nowrap shrink-0"
            >
              <span>All Restoration Records</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2">
            <div>
              <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-100 aspect-[4/3]">
                <img
                  src="/src/assets/images/park_before_spot_1797415290936.jpg"
                  alt="Roadside dumping blackspot before BBMP cleanup restoration"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
              <p className="mt-2.5 text-sm font-semibold text-[#101B2D]">
                Before Restoration · Chronic Dumping Corner
              </p>
              <p className="mt-0.5 text-xs text-slate-600">
                14.5 tons of mixed plastic and roadside debris cleared before curb masonry began.
              </p>
            </div>
            <div>
              <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-100 aspect-[4/3]">
                <img
                  src="/src/assets/images/park_after_restored_1797415291497.jpg"
                  alt="Restored Bengaluru pocket park with brick planters, native shrubs, and timber bench"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
              <p className="mt-2.5 text-sm font-semibold text-[#101B2D]">
                After Verified Restoration · 4th Block Pocket Park
              </p>
              <p className="mt-0.5 text-xs text-slate-600">
                2,400 sq ft paved public walkway with 42 native saplings · Completed Dec 2026.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Ward Cleanliness Information & Featured Campaigns */}
      <section id="wards" className="mx-auto max-w-7xl px-6 py-12">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <div className="flex items-end justify-between gap-4">
              <div>
                <h2 className="font-display text-2xl font-bold text-[#101B2D]">
                  Ward Cleanliness Directory
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Live database cleanliness scores and active hotspot counts across Bengaluru zones.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateApp('map')}
                className="text-sm font-semibold text-[#116B45] hover:underline whitespace-nowrap shrink-0"
              >
                Interactive Ward Map →
              </button>
            </div>

            <div className="mt-5 overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-[#F5F8F6] text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="px-4 py-3">Ward</th>
                      <th className="px-4 py-3">Zone</th>
                      <th className="px-4 py-3 text-right">Score</th>
                      <th className="px-4 py-3 text-right">Active Hotspots</th>
                      <th className="px-4 py-3 text-right">Monthly Tons</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(overview?.wards || []).map((w) => (
                      <tr key={w.id} className="hover:bg-[#F5F8F6]/70">
                        <td className="px-4 py-3 font-medium text-[#101B2D]">
                          Ward {w.ward_number} · {w.name}
                        </td>
                        <td className="px-4 py-3 text-slate-600">{w.zone}</td>
                        <td className="px-4 py-3 text-right font-mono font-semibold text-[#116B45] tabular-nums">
                          {w.cleanliness_score}/100
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-slate-700 tabular-nums">
                          {w.active_hotspots}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-slate-700 tabular-nums">
                          {w.waste_collected_tons_monthly.toFixed(1)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="flex items-end justify-between gap-4">
              <div>
                <h2 className="font-display text-2xl font-bold text-[#101B2D]">
                  Cleanliness Campaigns
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Join citizen volunteer drives across BBMP wards.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateApp('events')}
                className="text-sm font-semibold text-[#116B45] hover:underline whitespace-nowrap shrink-0"
              >
                All Campaigns →
              </button>
            </div>

            <div className="mt-5 space-y-4">
              {(overview?.featuredEvents || []).map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-xl border border-slate-200 bg-white p-5"
                >
                  <p className="text-xs text-slate-500">
                    Ward {ev.ward_number} · {ev.ward_name} · {ev.event_date} · {ev.status}
                  </p>
                  <h3 className="mt-1.5 font-display text-base font-bold text-[#101B2D]">
                    {ev.title}
                  </h3>
                  <p className="mt-1 text-sm text-slate-600 line-clamp-2">{ev.description}</p>
                  <div className="mt-3 flex items-center justify-between text-xs text-slate-600">
                    <span className="tabular-nums">
                      {ev.registered_count}/{ev.capacity} volunteers registered
                    </span>
                    <button
                      type="button"
                      onClick={() => onNavigateApp('events')}
                      className="font-semibold text-[#116B45] hover:underline"
                    >
                      View &amp; Join
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Testimonials */}
      <section className="mx-auto max-w-7xl px-6 py-12">
        <h2 className="font-display text-2xl font-bold text-[#101B2D]">
          Community &amp; Field Feedback
        </h2>
        <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <p className="text-sm leading-relaxed text-slate-700">
              “Before CleanStreet AI, our complaints had no tracking trail. Last week our report on
              100 Feet Road received a BBMP ID immediately and was cleared by East Zone Squad A the
              next morning.”
            </p>
            <p className="mt-4 text-xs font-semibold text-[#101B2D]">
              Kavitha Subramanian · Resident Welfare Association, Indiranagar
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <p className="text-sm leading-relaxed text-slate-700">
              “Having daily PPE checklists and scheduled clinic checkups inside the worker portal
              keeps our sanitation teams safer and gives supervisors clear shift visibility.”
            </p>
            <p className="mt-4 text-xs font-semibold text-[#101B2D]">
              Suresh Kulkarni · Sanitation Supervisor, BBMP East Zone
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <p className="text-sm leading-relaxed text-slate-700">
              “Volunteer signups and attendance logs helped our Koramangala neighborhood organize 45
              residents and turn a recurring garbage corner into a shaded garden.”
            </p>
            <p className="mt-4 text-xs font-semibold text-[#101B2D]">
              Arjun Deshmukh · Civic Volunteer Coordinator, Ward 151
            </p>
          </div>
        </div>
      </section>

      {/* Contact Section */}
      <section id="contact" className="mx-auto max-w-7xl px-6 py-12">
        <div className="grid grid-cols-1 gap-8 rounded-xl border border-slate-200 bg-white p-6 lg:grid-cols-12 lg:p-8">
          <div className="lg:col-span-5">
            <h2 className="font-display text-2xl font-bold text-[#101B2D]">
              Contact BBMP CleanStreet Desk
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Reach out for resident association partnerships, bulk waste generator compliance, or
              ward cleanliness campaign coordination.
            </p>
            <div className="mt-6 space-y-3 text-sm text-slate-700">
              <p>Civic Control Room: N.R. Square, Hudson Circle, Bengaluru 560002</p>
              <p>Citizen Helpline: 1533 (24/7 Solid Waste Control Desk)</p>
              <p>Portal Support: cleanstreet-support@smartbbmp.in</p>
            </div>
          </div>

          <form onSubmit={handleContactSubmit} className="space-y-4 lg:col-span-7">
            {contactStatus && (
              <div
                className={`flex items-center gap-2 rounded-lg border px-4 py-3 text-sm ${
                  contactStatus.type === 'ok'
                    ? 'border-emerald-200 bg-emerald-50 text-[#116B45]'
                    : 'border-red-200 bg-red-50 text-red-700'
                }`}
              >
                {contactStatus.type === 'ok' && <CheckCircle2 className="h-4 w-4 shrink-0" />}
                <span>{contactStatus.text}</span>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-sm font-medium text-slate-700">Your Name</label>
                <input
                  type="text"
                  required
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-[#16A36A] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">Email Address</label>
                <input
                  type="email"
                  required
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-[#16A36A] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-sm font-medium text-slate-700">Ward / Neighborhood</label>
                <input
                  type="text"
                  value={contactWard}
                  onChange={(e) => setContactWard(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-[#16A36A] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">Subject</label>
                <input
                  type="text"
                  required
                  value={contactSubject}
                  onChange={(e) => setContactSubject(e.target.value)}
                  placeholder="RWA cleanup collaboration"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-[#16A36A] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">Message</label>
              <textarea
                required
                rows={3}
                value={contactMessage}
                onChange={(e) => setContactMessage(e.target.value)}
                placeholder="Share details of your ward request or suggestion..."
                className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-[#16A36A] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submittingContact}
              className="rounded-lg bg-[#116B45] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0d5436] disabled:opacity-60"
            >
              {submittingContact ? 'Sending...' : 'Send Message'}
            </button>
          </form>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-6 py-8 text-xs text-slate-500 sm:flex-row sm:items-center">
          <p>Smart BBMP – CleanStreet AI · Civic Sanitation &amp; Community Operations Platform</p>
          <div className="flex flex-wrap gap-5">
            <button type="button" onClick={() => onNavigateApp('map')} className="hover:text-[#101B2D]">
              Ward Map
            </button>
            <button type="button" onClick={() => onNavigateApp('community')} className="hover:text-[#101B2D]">
              Community Feed
            </button>
            <button type="button" onClick={() => onNavigateApp('parks')} className="hover:text-[#101B2D]">
              Park Conversions
            </button>
            <button type="button" onClick={() => onOpenAuth('login')} className="hover:text-[#101B2D]">
              Sign In
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
