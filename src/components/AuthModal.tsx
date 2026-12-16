import React, { useState } from 'react';
import { ShieldCheck, X } from 'lucide-react';
import { apiFetch, setAuthToken } from '../lib/api.ts';
import type { User, Ward } from '../types.ts';

interface AuthModalProps {
  isOpen: boolean;
  initialTab?: 'login' | 'register';
  wards: Ward[];
  onClose: () => void;
  onAuthenticated: (user: User) => void;
}

const DEMO_ACCOUNTS = [
  { label: 'Citizen', email: 'citizen@cleanstreet.in', pass: 'Citizen@123' },
  { label: 'Worker', email: 'worker@cleanstreet.in', pass: 'Worker@123' },
  { label: 'Supervisor', email: 'supervisor@cleanstreet.in', pass: 'Supervisor@123' },
  { label: 'BBMP Officer', email: 'officer@cleanstreet.in', pass: 'Officer@123' },
  { label: 'Admin', email: 'admin@cleanstreet.in', pass: 'Admin@123' },
];

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  initialTab = 'login',
  wards,
  onClose,
  onAuthenticated,
}) => {
  const [tab, setTab] = useState<'login' | 'register'>(initialTab);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [wardId, setWardId] = useState<number>(wards[0]?.id || 1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (tab === 'login') {
        const res = await apiFetch<{ token: string; user: User }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        setAuthToken(res.token);
        onAuthenticated(res.user);
        onClose();
      } else {
        const res = await apiFetch<{ token: string; user: User }>('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({ name, email, password, phone, ward_id: wardId }),
        });
        setAuthToken(res.token);
        onAuthenticated(res.user);
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#101B2D]/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="auth-modal-title" className="text-xl font-bold text-[#101B2D]">
              {tab === 'login' ? 'Sign in to Smart BBMP' : 'Citizen Registration'}
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              {tab === 'login'
                ? 'Access citizen reporting, community drives, or BBMP operations.'
                : 'Create a citizen account to report waste issues and volunteer.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-2 focus-visible:outline-[#16A36A]"
            aria-label="Close authentication modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => {
              setTab('login');
              setError('');
            }}
            className={`rounded-md py-2 text-sm font-medium transition-colors ${
              tab === 'login'
                ? 'bg-white text-[#101B2D] shadow-xs'
                : 'text-slate-600 hover:text-[#101B2D]'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('register');
              setError('');
            }}
            className={`rounded-md py-2 text-sm font-medium transition-colors ${
              tab === 'register'
                ? 'bg-white text-[#101B2D] shadow-xs'
                : 'text-slate-600 hover:text-[#101B2D]'
            }`}
          >
            Citizen Sign Up
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {tab === 'register' && (
            <div>
              <label className="block text-sm font-medium text-slate-700">Full Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Priya Sharma"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-[#101B2D] focus:border-[#16A36A] focus:outline-none"
              />
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700">Email Address</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-[#101B2D] focus:border-[#16A36A] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">Password</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-[#101B2D] focus:border-[#16A36A] focus:outline-none"
            />
          </div>

          {tab === 'register' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-sm font-medium text-slate-700">Bengaluru Ward</label>
                <select
                  value={wardId}
                  onChange={(e) => setWardId(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-[#101B2D] focus:border-[#16A36A] focus:outline-none"
                >
                  {wards.map((w) => (
                    <option key={w.id} value={w.id}>
                      Ward {w.ward_number} · {w.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">Phone (Optional)</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98450 XXXXX"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-[#101B2D] focus:border-[#16A36A] focus:outline-none"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-[#116B45] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0d5436] disabled:opacity-60"
          >
            {loading
              ? 'Authenticating...'
              : tab === 'login'
                ? 'Sign In'
                : 'Create Citizen Account'}
          </button>
        </form>

        {tab === 'login' && (
          <div className="mt-5 border-t border-slate-200 pt-4">
            <div className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
              <ShieldCheck className="h-4 w-4 text-[#16A36A]" />
              <span>Quick-fill demo role credentials</span>
            </div>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.label}
                  type="button"
                  onClick={() => {
                    setEmail(acc.email);
                    setPassword(acc.pass);
                    setError('');
                  }}
                  className="rounded-md border border-slate-200 bg-[#F5F8F6] px-2.5 py-1.5 text-xs font-medium text-[#101B2D] transition-colors hover:border-[#16A36A] hover:bg-emerald-50"
                >
                  {acc.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
