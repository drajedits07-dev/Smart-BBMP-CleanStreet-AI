import React, { useEffect, useState } from 'react';
import { Calendar, CheckCircle2, MapPin, Plus, Users } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import type { CleanEvent, User, Ward } from '../types.ts';

interface EventsViewProps {
  user: User | null;
  wards: Ward[];
  onRequireAuth: () => void;
}

export const EventsView: React.FC<EventsViewProps> = ({
  user,
  wards,
  onRequireAuth,
}) => {
  const [events, setEvents] = useState<CleanEvent[]>([]);
  const [volunteerProfile, setVolunteerProfile] = useState<{
    totalHours: number;
    attendedCount: number;
    registeredCount: number;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'all' | 'Upcoming' | 'Completed'>('all');
  const [showCreate, setShowCreate] = useState(false);
  const [feedback, setFeedback] = useState('');

  // Create form state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [wardId, setWardId] = useState<number>(wards[0]?.id || 1);
  const [venue, setVenue] = useState('');
  const [eventDate, setEventDate] = useState('2026-12-27');
  const [startTime, setStartTime] = useState('07:30 AM');
  const [capacity, setCapacity] = useState(50);

  const isStaff = user && ['supervisor', 'officer', 'admin'].includes(user.role);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ events: CleanEvent[] }>('/api/events');
      setEvents(res.events);
      if (user) {
        const vp = await apiFetch<{
          profile: { totalHours: number; attendedCount: number; registeredCount: number };
        }>('/api/volunteers/me');
        setVolunteerProfile(vp.profile);
      }
    } catch {
      // handled gracefully
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [user?.id]);

  const handleRegister = async (eventId: number, currentlyRegistered: boolean) => {
    if (!user) {
      onRequireAuth();
      return;
    }
    setFeedback('');
    try {
      if (currentlyRegistered) {
        await apiFetch(`/api/events/${eventId}/register`, { method: 'DELETE' });
        setFeedback('Volunteer registration cancelled.');
      } else {
        await apiFetch(`/api/events/${eventId}/register`, {
          method: 'POST',
          body: JSON.stringify({ role_preference: 'Cleanup Volunteer' }),
        });
        setFeedback('You are registered for the cleanliness campaign.');
      }
      await loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to update registration.');
    }
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback('');
    try {
      await apiFetch('/api/events', {
        method: 'POST',
        body: JSON.stringify({
          title,
          description,
          ward_id: wardId,
          venue,
          event_date: eventDate,
          start_time: startTime,
          capacity,
        }),
      });
      setTitle('');
      setDescription('');
      setVenue('');
      setShowCreate(false);
      setFeedback('New cleanliness campaign published.');
      await loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to create campaign.');
    }
  };

  const handleMarkAttendance = async (
    eventId: number,
    volunteerUserId: number,
    status: 'Registered' | 'Attended' | 'Absent'
  ) => {
    try {
      await apiFetch(`/api/events/${eventId}/attendance`, {
        method: 'PATCH',
        body: JSON.stringify({
          user_id: volunteerUserId,
          attendance_status: status,
          hours_contributed: status === 'Attended' ? 3.5 : 0,
        }),
      });
      await loadData();
    } catch {
      // ignore
    }
  };

  const handleCompleteEvent = async (eventId: number) => {
    try {
      await apiFetch(`/api/events/${eventId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'Completed', waste_collected_kg: 320 }),
      });
      setFeedback('Campaign marked as completed.');
      await loadData();
    } catch {
      // ignore
    }
  };

  const filteredEvents = events.filter(
    (e) => statusFilter === 'all' || e.status === statusFilter
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#101B2D]">
            Volunteer &amp; Cleanliness Campaigns
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Register for upcoming Bengaluru ward cleanup drives, track volunteer hours, and view
            completed campaign records.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            {(['all', 'Upcoming', 'Completed'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                  statusFilter === tab ? 'bg-white text-[#101B2D] shadow-xs' : 'text-slate-600'
                }`}
              >
                {tab === 'all' ? 'All Campaigns' : tab}
              </button>
            ))}
          </div>

          {isStaff && (
            <button
              type="button"
              onClick={() => setShowCreate((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#116B45] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0d5436] whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span>{showCreate ? 'Cancel' : 'Create Campaign'}</span>
            </button>
          )}
        </div>
      </div>

      {user && volunteerProfile && (
        <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:grid-cols-3">
          <div>
            <p className="text-xs text-slate-500">Your Volunteer Profile</p>
            <p className="mt-1 text-base font-bold text-[#101B2D]">{user.name}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Campaigns Joined / Attended</p>
            <p className="mt-1 font-mono text-xl font-bold text-[#116B45] tabular-nums">
              {volunteerProfile.registeredCount} / {volunteerProfile.attendedCount}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Verified Contribution Hours</p>
            <p className="mt-1 font-mono text-xl font-bold text-[#101B2D] tabular-nums">
              {volunteerProfile.totalHours} hrs
            </p>
          </div>
        </div>
      )}

      {feedback && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-[#116B45]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {showCreate && isStaff && (
        <form
          onSubmit={handleCreateEvent}
          className="space-y-4 rounded-xl border border-slate-200 bg-white p-6"
        >
          <h2 className="font-display text-lg font-bold text-[#101B2D]">
            Schedule Cleanliness Campaign
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Campaign Title</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. HSR Layout Sector 2 Zero-Waste Walk"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Ward</label>
              <select
                value={wardId}
                onChange={(e) => setWardId(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {wards.map((w) => (
                  <option key={w.id} value={w.id}>
                    Ward {w.ward_number} · {w.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Venue</label>
              <input
                type="text"
                required
                value={venue}
                onChange={(e) => setVenue(e.target.value)}
                placeholder="Assembly point"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Date</label>
              <input
                type="date"
                required
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Start Time &amp; Cap</label>
              <div className="mt-1 flex gap-2">
                <input
                  type="text"
                  required
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-1/2 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  type="number"
                  min={10}
                  max={500}
                  value={capacity}
                  onChange={(e) => setCapacity(Number(e.target.value))}
                  className="w-1/2 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Description</label>
            <textarea
              required
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <button
            type="submit"
            className="rounded-lg bg-[#116B45] px-5 py-2 text-sm font-semibold text-white hover:bg-[#0d5436]"
          >
            Publish Campaign
          </button>
        </form>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-500">
          Loading campaigns...
        </div>
      ) : (
        <div className="space-y-4">
          {filteredEvents.map((ev) => (
            <div key={ev.id} className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
                <div className="flex flex-col gap-4 sm:flex-row">
                  {ev.image_url && (
                    <div className="h-32 w-48 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                      <img
                        src={ev.image_url}
                        alt={ev.title}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    </div>
                  )}
                  <div>
                    <p className="text-xs text-slate-500">
                      Ward {ev.ward_number} {ev.ward_name} · {ev.status} · Organized by{' '}
                      {ev.organizer_name}
                    </p>
                    <h3 className="mt-1 font-display text-lg font-bold text-[#101B2D]">
                      {ev.title}
                    </h3>
                    <p className="mt-1.5 text-sm text-slate-600">{ev.description}</p>
                    <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5 text-[#116B45]" />
                        {ev.event_date} at {ev.start_time}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-[#116B45]" />
                        {ev.venue}
                      </span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Users className="h-3.5 w-3.5 text-[#116B45]" />
                        {ev.registered_count}/{ev.capacity} registered
                      </span>
                      {ev.status === 'Completed' && (
                        <span className="font-semibold text-[#116B45] tabular-nums">
                          {ev.waste_collected_kg} kg waste cleared
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {ev.status === 'Upcoming' && (
                    <button
                      type="button"
                      onClick={() => handleRegister(ev.id, ev.is_registered)}
                      className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                        ev.is_registered
                          ? 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                          : 'bg-[#116B45] text-white hover:bg-[#0d5436]'
                      }`}
                    >
                      {ev.is_registered ? 'Cancel Registration' : 'Join as Volunteer'}
                    </button>
                  )}

                  {isStaff && ev.status === 'Upcoming' && (
                    <button
                      type="button"
                      onClick={() => handleCompleteEvent(ev.id)}
                      className="rounded-lg border border-[#16A36A] px-3 py-2 text-xs font-semibold text-[#116B45] hover:bg-emerald-50 whitespace-nowrap"
                    >
                      Mark Completed
                    </button>
                  )}
                </div>
              </div>

              {isStaff && ev.registrations && ev.registrations.length > 0 && (
                <div className="mt-5 border-t border-slate-200 pt-4">
                  <p className="text-xs font-semibold text-slate-500">
                    Registered Volunteer Attendance Roster
                  </p>
                  <div className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200">
                    {ev.registrations.map((reg) => (
                      <div
                        key={reg.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-xs"
                      >
                        <div>
                          <span className="font-semibold text-[#101B2D]">
                            {reg.volunteer_name}
                          </span>{' '}
                          <span className="text-slate-500">
                            · {reg.role_preference} · {reg.attendance_status} ({reg.hours_contributed}h)
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleMarkAttendance(ev.id, reg.user_id, 'Attended')}
                            className="rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-medium text-[#116B45] hover:bg-emerald-100"
                          >
                            Mark Attended
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMarkAttendance(ev.id, reg.user_id, 'Absent')}
                            className="rounded-md border border-slate-200 px-2.5 py-1 font-medium text-slate-600 hover:bg-slate-50"
                          >
                            Absent
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
