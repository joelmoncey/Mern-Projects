import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { apiRequest } from './lib/api.js';
import BottomNav from './components/BottomNav.jsx';
import DesktopSidebar from './components/DesktopSidebar.jsx';
import AuthScreen from './pages/AuthScreen.jsx';
import FeedView from './pages/FeedView.jsx';
import CreateQuizView from './pages/CreateQuizView.jsx';
import NotificationsView from './pages/NotificationsView.jsx';
import LeaderboardView from './pages/LeaderboardView.jsx';
import ProfileView from './pages/ProfileView.jsx';
import AdminHashtagsView from './pages/AdminHashtagsView.jsx';
import BuyMeAChaiModal from './components/BuyMeAChaiModal.jsx';
import WelcomeGuideModal from './components/WelcomeGuideModal.jsx';

const EXAM_FILTER_STORAGE_KEY = 'quiz_gram_exam_filter_v1';

function loadSavedExamFilter() {
  try {
    const raw = localStorage.getItem(EXAM_FILTER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function AppShell() {
  const {
    user,
    loading,
    authMode,
    isTelegramMiniApp,
    error,
    isOfflinePreview,
    reauthenticate,
    logout,
    welcomeGuide,
    openWelcomeGuide,
    dismissWelcomeGuide,
  } = useAuth();
  const [activeTab, setActiveTab] = useState('feed');
  const [viewingCreatorId, setViewingCreatorId] = useState(null);
  const [creatorBackTab, setCreatorBackTab] = useState(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [examFilter, setExamFilter] = useState(() => loadSavedExamFilter());
  const [showChaiModal, setShowChaiModal] = useState(false);
  const [feedActionSignal, setFeedActionSignal] = useState(null);

  function handleUpdateExamFilter(nextFilter) {
    setExamFilter(nextFilter);
    try {
      if (nextFilter) {
        localStorage.setItem(
          EXAM_FILTER_STORAGE_KEY,
          JSON.stringify(nextFilter)
        );
      } else {
        localStorage.removeItem(EXAM_FILTER_STORAGE_KEY);
      }
    } catch {
      // Ignore storage quota errors
    }
  }

  useEffect(() => {
    if (!user || isOfflinePreview) return;
    let cancelled = false;
    apiRequest('/api/notifications')
      .then((data) => {
        if (!cancelled) setUnreadCount(data.unreadCount || 0);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user, isOfflinePreview, activeTab]);

  if (loading) {
    return (
      <main className="flex h-dvh w-full flex-col items-center justify-center gap-3 bg-[#F8FAFC] text-slate-600">
        <Loader2 className="h-5 w-5 animate-spin text-slate-900" />
        <p className="text-xs font-semibold tracking-wide">
          Signing in to Quiz-Gram...
        </p>
      </main>
    );
  }

  if (authMode === 'unauthenticated') {
    return <AuthScreen />;
  }

  if (authMode === 'error') {
    return (
      <main className="flex h-dvh w-full flex-col items-center justify-center gap-3 bg-[#F8FAFC] px-6 text-center">
        <p className="text-sm font-bold text-slate-900">
          Connection Interrupted
        </p>
        <p className="max-w-xs text-xs leading-relaxed text-slate-500">
          {error || 'Unable to reach Quiz-Gram server right now.'}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={reauthenticate}
            className="rounded-full bg-slate-900 px-5 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-slate-800 active:scale-95"
          >
            Retry Connection
          </button>
          {!isTelegramMiniApp && (
            <button
              type="button"
              onClick={logout}
              className="rounded-full border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              Back to Sign In
            </button>
          )}
        </div>
      </main>
    );
  }

  const isAdmin = user?.role === 'admin';
  const currentTab = activeTab === 'admin' && !isAdmin ? 'feed' : activeTab;

  function handleChangeTab(nextTab) {
    setViewingCreatorId(null);
    setCreatorBackTab(null);
    setActiveTab(nextTab);
  }

  function handleOpenCreatorProfile(creatorId, sourceTab = null) {
    if (!creatorId) return;
    if (sourceTab === 'admin') {
      setCreatorBackTab('admin');
      setViewingCreatorId(String(creatorId));
      return;
    }
    if (user && String(creatorId) === String(user._id)) {
      setViewingCreatorId(null);
      setCreatorBackTab(null);
      setActiveTab('profile');
      return;
    }
    setCreatorBackTab(currentTab);
    setViewingCreatorId(String(creatorId));
  }

  const navActiveTab = viewingCreatorId ? creatorBackTab || 'profile' : currentTab;

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-[#F8FAFC]">
      <DesktopSidebar
        activeTab={navActiveTab}
        onChangeTab={handleChangeTab}
        unreadCount={unreadCount}
        onOpenChaiModal={() => setShowChaiModal(true)}
        onOpenGuide={() => openWelcomeGuide('manual')}
      />

      <main className="relative h-dvh min-w-0 flex-1 overflow-hidden bg-[#F8FAFC]">
        {viewingCreatorId ? (
          <ProfileView
            targetUserId={viewingCreatorId}
            examFilter={examFilter}
            onUpdateExamFilter={handleUpdateExamFilter}
            onBack={() => {
              const backTarget = creatorBackTab;
              setViewingCreatorId(null);
              setCreatorBackTab(null);
              if (backTarget) {
                setActiveTab(backTarget);
              }
            }}
            onOpenAdmin={
              isAdmin
                ? () => {
                    setViewingCreatorId(null);
                    setCreatorBackTab(null);
                    setActiveTab('admin');
                  }
                : null
            }
          />
        ) : (
          <>
            {currentTab === 'feed' && (
              <FeedView
                examFilter={examFilter}
                onUpdateExamFilter={handleUpdateExamFilter}
                onOpenCreate={() => handleChangeTab('create')}
                onOpenCreatorProfile={handleOpenCreatorProfile}
                onOpenChaiModal={() => setShowChaiModal(true)}
                onOpenGuide={() => openWelcomeGuide('manual')}
                suppressAutoFilterModal={Boolean(welcomeGuide?.open)}
                feedActionSignal={feedActionSignal}
                onConsumedFeedAction={() => setFeedActionSignal(null)}
              />
            )}
            {currentTab === 'create' && (
              <CreateQuizView
                onCreated={() => handleChangeTab('feed')}
                onBackToFeed={() => handleChangeTab('feed')}
              />
            )}
            {currentTab === 'alerts' && (
              <NotificationsView
                onUnreadChanged={setUnreadCount}
                onOpenAdmin={isAdmin ? () => handleChangeTab('admin') : undefined}
                onOpenGuide={() => openWelcomeGuide('manual')}
              />
            )}
            {currentTab === 'leaderboard' && (
              <LeaderboardView
                onOpenCreatorProfile={handleOpenCreatorProfile}
                onOpenChaiModal={() => setShowChaiModal(true)}
              />
            )}
            {currentTab === 'profile' && (
              <ProfileView
                targetUserId={null}
                examFilter={examFilter}
                onUpdateExamFilter={handleUpdateExamFilter}
                onOpenAdmin={isAdmin ? () => handleChangeTab('admin') : null}
                onOpenChaiModal={() => setShowChaiModal(true)}
              />
            )}
            {currentTab === 'admin' && isAdmin && (
              <AdminHashtagsView
                onOpenCreatorProfile={handleOpenCreatorProfile}
              />
            )}
          </>
        )}

        <BottomNav
          activeTab={navActiveTab}
          onChangeTab={handleChangeTab}
          unreadCount={unreadCount}
        />

        {showChaiModal && (
          <BuyMeAChaiModal onClose={() => setShowChaiModal(false)} />
        )}

        {welcomeGuide?.open && (
          <WelcomeGuideModal
            reason={welcomeGuide.reason}
            firstName={user?.firstName || ''}
            onClose={dismissWelcomeGuide}
            onOpenFilter={() => {
              setViewingCreatorId(null);
              setCreatorBackTab(null);
              setActiveTab('feed');
              setFeedActionSignal({ type: 'openFilter', ts: Date.now() });
            }}
            onOpenMocks={() => {
              setViewingCreatorId(null);
              setCreatorBackTab(null);
              setActiveTab('feed');
              setFeedActionSignal({ type: 'openMocks', ts: Date.now() });
            }}
          />
        )}
      </main>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppShell />
    </AuthProvider>
  );
}
