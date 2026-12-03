import {
  Bell,
  Coffee,
  Flame,
  HelpCircle,
  LogOut,
  PlusSquare,
  Shield,
  Trophy,
  User,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

export default function DesktopSidebar({
  activeTab,
  onChangeTab,
  unreadCount = 0,
  onOpenChaiModal,
  onOpenGuide,
}) {
  const { user, isTelegramMiniApp, logout } = useAuth();
  const isAdmin = user?.role === 'admin';

  const navItems = [
    { id: 'feed', label: 'Quiz Feed & Mocks', icon: Flame },
    { id: 'create', label: 'Create Quiz', icon: PlusSquare },
    { id: 'alerts', label: 'Alerts & My Quizzes', icon: Bell, badge: unreadCount },
    { id: 'leaderboard', label: 'Leaderboard', icon: Trophy },
    { id: 'profile', label: 'My Profile', icon: User },
    ...(isAdmin
      ? [{ id: 'admin', label: 'Admin Console', icon: Shield }]
      : []),
  ];

  const initial = (user?.firstName || user?.username || 'A')
    .charAt(0)
    .toUpperCase();

  return (
    <aside
      aria-label="Desktop navigation"
      className="hidden h-dvh w-64 shrink-0 flex-col justify-between border-r border-slate-200 bg-white px-4 py-5 md:flex"
    >
      <div>
        {/* Brand Header */}
        <div className="mb-6 flex items-center justify-between px-2">
          <button
            type="button"
            onClick={() => onChangeTab('feed')}
            className="flex items-center gap-2.5 text-left"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white shadow-2xs">
              <Flame className="h-4.5 w-4.5 fill-amber-400 text-amber-400" />
            </div>
            <div>
              <span className="block text-sm font-extrabold tracking-tight text-slate-900">
                Quiz-Gram
              </span>
              <span className="block text-[10px] font-semibold text-slate-400">
                Exam Prep &amp; Mocks
              </span>
            </div>
          </button>

          {user && (
            <span
              title="Daily quiz streak"
              className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-700"
            >
              <Flame className="h-3 w-3 fill-amber-500 text-amber-500" />
              {user.streakCount || 0}d
            </span>
          )}
        </div>

        {/* Navigation Links */}
        <nav className="flex flex-col gap-1">
          {navItems.map(({ id, label, icon: Icon, badge }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onChangeTab(id)}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-xs font-bold transition ${
                  isActive
                    ? 'bg-slate-900 text-white shadow-2xs'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{label}</span>
                </span>
                {badge > 0 && (
                  <span
                    className={`flex h-5 min-w-[20px] items-center justify-center rounded-full px-1.5 text-[10px] font-extrabold ${
                      isActive
                        ? 'bg-rose-500 text-white'
                        : 'bg-rose-600 text-white'
                    }`}
                  >
                    {badge > 99 ? '99+' : badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Shortcuts & Account Card */}
      <div className="flex flex-col gap-2.5 border-t border-slate-100 pt-4">
        <div className="grid grid-cols-2 gap-1.5">
          {onOpenGuide && (
            <button
              type="button"
              onClick={onOpenGuide}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-[11px] font-bold text-slate-700 transition hover:bg-slate-100 hover:text-slate-900"
            >
              <HelpCircle className="h-3.5 w-3.5" />
              <span>Guide</span>
            </button>
          )}
          {onOpenChaiModal && (
            <button
              type="button"
              onClick={onOpenChaiModal}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-gradient-to-r from-amber-50 to-orange-50 px-2.5 py-2 text-[11px] font-extrabold text-amber-900 transition hover:from-amber-100 hover:to-orange-100"
            >
              <Coffee className="h-3.5 w-3.5 text-amber-600" />
              <span>Buy Chai</span>
            </button>
          )}
        </div>

        {user && (
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-slate-50/80 p-2.5">
            <button
              type="button"
              onClick={() => onChangeTab('profile')}
              className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white">
                {initial}
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-extrabold text-slate-900">
                  {user.firstName}
                </p>
                <p className="truncate text-[10px] font-medium text-slate-500">
                  {user.username
                    ? `@${user.username}`
                    : user.email || `${user.totalSolved || 0} solved`}
                </p>
              </div>
            </button>

            {!isTelegramMiniApp && (
              <button
                type="button"
                onClick={logout}
                title="Sign out"
                aria-label="Sign out"
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
              >
                <LogOut className="h-4 w-4" />
              </button>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
