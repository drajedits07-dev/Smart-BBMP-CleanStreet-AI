import { useEffect, useState } from 'react';
import {
  BarChart3,
  Bell,
  Camera,
  ClipboardList,
  Globe,
  HardHat,
  LogOut,
  MapPin,
  Menu,
  MessageSquare,
  Trees,
  Truck,
  Users,
  X,
} from 'lucide-react';
import { AuthModal } from './components/AuthModal.tsx';
import { AiDetectionView } from './components/AiDetectionView.tsx';
import { CommunityFeedView } from './components/CommunityFeedView.tsx';
import { ComplaintsView } from './components/ComplaintsView.tsx';
import { EventsView } from './components/EventsView.tsx';
import { ImpactParksView } from './components/ImpactParksView.tsx';
import { LandingPage } from './components/LandingPage.tsx';
import { OfficerDashboardView } from './components/OfficerDashboardView.tsx';
import { VehiclesView } from './components/VehiclesView.tsx';
import { WardHotspotMapView } from './components/WardHotspotMapView.tsx';
import { WorkerPortalView } from './components/WorkerPortalView.tsx';
import { apiFetch, getAuthToken, setAuthToken } from './lib/api.ts';
import type { AppNotification, User, Ward } from './types.ts';

type AppTab =
  | 'landing'
  | 'officer-dashboard'
  | 'complaints'
  | 'ai-detection'
  | 'map'
  | 'community'
  | 'events'
  | 'vehicles'
  | 'worker'
  | 'parks';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [wards, setWards] = useState<Ward[]>([]);
  const [activeTab, setActiveTab] = useState<AppTab>('landing');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authInitialTab, setAuthInitialTab] = useState<'login' | 'register'>('login');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Notifications
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifOpen, setNotifOpen] = useState(false);

  const loadWards = () => {
    apiFetch<{ wards: Ward[] }>('/api/wards')
      .then((res) => setWards(res.wards))
      .catch(() => {});
  };

  const loadNotifications = () => {
    if (!getAuthToken()) return;
    apiFetch<{ notifications: AppNotification[]; unreadCount: number }>('/api/notifications')
      .then((res) => {
        setNotifications(res.notifications);
        setUnreadCount(res.unreadCount);
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadWards();
    if (getAuthToken()) {
      apiFetch<{ user: User; unreadNotifications: number }>('/api/auth/me')
        .then((res) => {
          setUser(res.user);
          setUnreadCount(res.unreadNotifications);
          loadNotifications();
        })
        .catch(() => {
          setAuthToken(null);
        });
    }
  }, []);

  const handleOpenAuth = (tab: 'login' | 'register' = 'login') => {
    setAuthInitialTab(tab);
    setAuthModalOpen(true);
  };

  const handleAuthenticated = (loggedUser: User) => {
    setUser(loggedUser);
    loadNotifications();
    if (activeTab === 'landing') {
      if (loggedUser.role === 'worker') setActiveTab('worker');
      else if (['supervisor', 'officer', 'admin'].includes(loggedUser.role))
        setActiveTab('officer-dashboard');
      else setActiveTab('complaints');
    }
  };

  const handleLogout = async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setAuthToken(null);
    setUser(null);
    setNotifications([]);
    setUnreadCount(0);
    setActiveTab('landing');
  };

  const handleMarkRead = async (n: AppNotification) => {
    if (!n.is_read) {
      await apiFetch(`/api/notifications/${n.id}/read`, { method: 'PATCH' }).catch(() => {});
      loadNotifications();
    }
    setNotifOpen(false);
    if (n.related_link) {
      setActiveTab(n.related_link as AppTab);
    }
  };

  const handleMarkAllRead = async () => {
    await apiFetch('/api/notifications/read-all', { method: 'POST' }).catch(() => {});
    loadNotifications();
  };

  const navigateApp = (tab: string) => {
    const target = tab as AppTab;
    const requiresAuthTabs: AppTab[] = ['complaints', 'vehicles', 'worker', 'officer-dashboard'];
    if (requiresAuthTabs.includes(target) && !user) {
      handleOpenAuth('login');
      return;
    }
    setActiveTab(target);
    setSidebarOpen(false);
  };

  // Show Landing Page directly when activeTab === 'landing'
  if (activeTab === 'landing') {
    return (
      <>
        <LandingPage
          user={user}
          onOpenAuth={handleOpenAuth}
          onNavigateApp={navigateApp}
        />
        <AuthModal
          isOpen={authModalOpen}
          initialTab={authInitialTab}
          wards={wards}
          onClose={() => setAuthModalOpen(false)}
          onAuthenticated={handleAuthenticated}
        />
      </>
    );
  }

  const isStaff = user && ['worker', 'supervisor', 'officer', 'admin'].includes(user.role);
  const isOfficer = user && ['supervisor', 'officer', 'admin'].includes(user.role);

  const navItems: Array<{ id: AppTab; label: string; icon: typeof ClipboardList; visible: boolean }> = [
    {
      id: 'officer-dashboard',
      label: 'Officer Analytics',
      icon: BarChart3,
      visible: Boolean(isOfficer),
    },
    {
      id: 'complaints',
      label: 'Complaints',
      icon: ClipboardList,
      visible: Boolean(user),
    },
    {
      id: 'ai-detection',
      label: 'AI Waste Inspector',
      icon: Camera,
      visible: true,
    },
    {
      id: 'map',
      label: 'Ward & Hotspot Map',
      icon: MapPin,
      visible: true,
    },
    {
      id: 'community',
      label: 'Community Feed',
      icon: MessageSquare,
      visible: true,
    },
    {
      id: 'events',
      label: 'Volunteer Drives',
      icon: Users,
      visible: true,
    },
    {
      id: 'vehicles',
      label: 'Fleet & Equipment',
      icon: Truck,
      visible: Boolean(user),
    },
    {
      id: 'worker',
      label: 'Worker & Safety',
      icon: HardHat,
      visible: Boolean(isStaff),
    },
    {
      id: 'parks',
      label: 'Park Conversions',
      icon: Trees,
      visible: true,
    },
  ];

  const activeLabel = navItems.find((n) => n.id === activeTab)?.label || 'Workspace';

  return (
    <div className="flex min-h-screen bg-[#F5F8F6] text-[#101B2D]">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#101B2D]/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Left Sidebar Navigation */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <button
            type="button"
            onClick={() => setActiveTab('landing')}
            className="font-display text-lg font-bold tracking-tight text-[#101B2D]"
          >
            Smart BBMP
          </button>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-1 text-slate-500 lg:hidden"
            aria-label="Close sidebar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          <button
            type="button"
            onClick={() => {
              setActiveTab('landing');
              setSidebarOpen(false);
            }}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-[#F5F8F6] hover:text-[#101B2D]"
          >
            <Globe className="h-4 w-4 text-slate-400" />
            <span>Public Home</span>
          </button>

          <div className="my-2 border-t border-slate-100" />

          {navItems
            .filter((item) => item.visible)
            .map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateApp(item.id)}
                  className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-[#116B45] text-white'
                      : 'text-slate-700 hover:bg-[#F5F8F6] hover:text-[#101B2D]'
                  }`}
                >
                  <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-white' : 'text-slate-500'}`} />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
        </nav>

        <div className="border-t border-slate-200 p-4">
          {user ? (
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[#101B2D]">{user.name}</p>
                <p className="truncate text-xs capitalize text-slate-500">
                  {user.role} {user.employee_code ? `· ${user.employee_code}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-red-700"
                title="Sign out"
                aria-label="Sign out"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => handleOpenAuth('login')}
              className="w-full rounded-lg bg-[#116B45] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0d5436]"
            >
              Sign In / Register
            </button>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-slate-200 bg-white px-6 py-3.5">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="text-sm text-slate-500">
              <span>CleanStreet AI</span>
              <span className="mx-2">/</span>
              <span className="font-semibold text-[#101B2D]">{activeLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {user && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setNotifOpen((v) => !v)}
                  className="relative rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-50"
                  aria-label="Notifications"
                >
                  <Bell className="h-4 w-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#116B45] px-1 font-mono text-[10px] font-bold text-white tabular-nums">
                      {unreadCount}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 rounded-xl border border-slate-200 bg-white shadow-lg">
                    <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
                      <span className="text-xs font-bold text-[#101B2D]">Notifications</span>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={handleMarkAllRead}
                          className="text-xs font-medium text-[#116B45] hover:underline"
                        >
                          Mark all read
                        </button>
                      )}
                    </div>
                    <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
                      {notifications.length === 0 ? (
                        <p className="p-4 text-xs text-slate-500">No notifications yet.</p>
                      ) : (
                        notifications.map((n) => (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => handleMarkRead(n)}
                            className={`block w-full px-4 py-3 text-left text-xs hover:bg-[#F5F8F6] ${
                              n.is_read ? 'opacity-70' : 'bg-emerald-50/40'
                            }`}
                          >
                            <p className="font-semibold text-[#101B2D]">{n.title}</p>
                            <p className="mt-0.5 text-slate-600">{n.message}</p>
                            <p className="mt-1 font-mono text-[10px] text-slate-400">
                              {n.created_at}
                            </p>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {!user && (
              <button
                type="button"
                onClick={() => handleOpenAuth('login')}
                className="rounded-lg bg-[#116B45] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0d5436]"
              >
                Sign In
              </button>
            )}
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-6">
          {activeTab === 'officer-dashboard' && user && isOfficer && (
            <OfficerDashboardView user={user} wards={wards} />
          )}
          {activeTab === 'complaints' && user && (
            <ComplaintsView user={user} wards={wards} />
          )}
          {activeTab === 'ai-detection' && (
            <AiDetectionView
              user={user}
              wards={wards}
              onRequireAuth={() => handleOpenAuth('login')}
              onComplaintCreated={loadNotifications}
            />
          )}
          {activeTab === 'map' && (
            <WardHotspotMapView
              user={user}
              wards={wards}
              onRefreshWards={loadWards}
            />
          )}
          {activeTab === 'community' && (
            <CommunityFeedView
              user={user}
              wards={wards}
              onRequireAuth={() => handleOpenAuth('login')}
            />
          )}
          {activeTab === 'events' && (
            <EventsView
              user={user}
              wards={wards}
              onRequireAuth={() => handleOpenAuth('login')}
            />
          )}
          {activeTab === 'vehicles' && user && (
            <VehiclesView user={user} wards={wards} />
          )}
          {activeTab === 'worker' && user && isStaff && (
            <WorkerPortalView user={user} wards={wards} />
          )}
          {activeTab === 'parks' && <ImpactParksView user={user} wards={wards} />}
        </main>
      </div>

      <AuthModal
        isOpen={authModalOpen}
        initialTab={authInitialTab}
        wards={wards}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={handleAuthenticated}
      />
    </div>
  );
}
