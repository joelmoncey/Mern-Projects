import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { apiRequest, setAuthToken } from '../lib/api.js';
import { getTelegramInitData } from '../lib/telegram.js';

const AuthContext = createContext(null);

const WEB_TOKEN_STORAGE_KEY = 'quiz_gram_web_token_v1';
const GUIDE_STORAGE_KEY = 'quiz_gram_welcome_guide_v1';
const ONE_WEEK_MS = 7 * 24 * 60 * 60 * 1000;

const OFFLINE_MOCK_USER = {
  _id: 'offline-dev-user',
  telegramId: '123456789',
  email: 'dev@quizgram.local',
  hasPassword: true,
  hasTelegramLinked: true,
  firstName: 'Dev Aspirant',
  username: 'dev_aspirant',
  photoUrl: '',
  role: 'admin',
  canCreateQuiz: true,
  followersCount: 12,
  followingCount: 4,
  following: [],
  streakCount: 3,
  totalSolved: 24,
  correctSolved: 19,
};

function readStoredWebToken() {
  try {
    return localStorage.getItem(WEB_TOKEN_STORAGE_KEY) || null;
  } catch {
    return null;
  }
}

function writeStoredWebToken(nextToken) {
  try {
    if (nextToken) {
      localStorage.setItem(WEB_TOKEN_STORAGE_KEY, nextToken);
    } else {
      localStorage.removeItem(WEB_TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

function checkLocalGuideFallback(userObj) {
  try {
    const raw = localStorage.getItem(GUIDE_STORAGE_KEY);
    const now = Date.now();
    if (!raw) {
      return { open: true, reason: 'new_user' };
    }
    const parsed = JSON.parse(raw);
    const lastShownMs = Number(parsed?.lastShownAt) || 0;
    const lastActiveMs = userObj?.lastActiveDate
      ? new Date(userObj.lastActiveDate).getTime()
      : Number(parsed?.lastQuizAt) || lastShownMs;

    if (
      now - lastActiveMs >= ONE_WEEK_MS &&
      now - lastShownMs >= ONE_WEEK_MS
    ) {
      return { open: true, reason: 'weekly_comeback' };
    }
  } catch {
    // Ignore storage errors
  }
  return { open: false, reason: 'new_user' };
}

function persistLocalGuideShown(userObj) {
  try {
    const now = Date.now();
    const raw = localStorage.getItem(GUIDE_STORAGE_KEY);
    const prev = raw ? JSON.parse(raw) : {};
    localStorage.setItem(
      GUIDE_STORAGE_KEY,
      JSON.stringify({
        ...prev,
        lastShownAt: now,
        lastQuizAt: userObj?.lastActiveDate
          ? new Date(userObj.lastActiveDate).getTime()
          : prev.lastQuizAt || now,
      })
    );
  } catch {
    // Ignore
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);
  // 'loading' | 'telegram' | 'web' | 'unauthenticated' | 'offline-preview' | 'error'
  const [authMode, setAuthMode] = useState('loading');
  const [isTelegramMiniApp, setIsTelegramMiniApp] = useState(() =>
    Boolean(getTelegramInitData())
  );
  const [error, setError] = useState(null);
  const [welcomeGuide, setWelcomeGuide] = useState({
    open: false,
    reason: 'new_user',
  });

  const handleGuideAfterAuth = useCallback((sessionData) => {
    if (!sessionData?.user) return;
    if (sessionData.showWelcomeGuide) {
      persistLocalGuideShown(sessionData.user);
      setWelcomeGuide({
        open: true,
        reason: sessionData.welcomeGuideReason || 'new_user',
      });
    } else {
      const fallback = checkLocalGuideFallback(sessionData.user);
      if (fallback.open) {
        persistLocalGuideShown(sessionData.user);
        setWelcomeGuide(fallback);
      }
    }
  }, []);

  const applyWebSession = useCallback(
    (sessionData) => {
      if (!sessionData?.token || !sessionData?.user) return;
      writeStoredWebToken(sessionData.token);
      setAuthToken(sessionData.token);
      setToken(sessionData.token);
      setUser(sessionData.user);
      setError(null);
      setAuthMode('web');
      handleGuideAfterAuth(sessionData);
    },
    [handleGuideAfterAuth]
  );

  const authenticate = useCallback(async () => {
    setLoading(true);
    setError(null);

    const initData = getTelegramInitData();
    const insideTelegram = Boolean(initData);
    setIsTelegramMiniApp(insideTelegram);

    // 1. Inside Telegram Mini App -> automatic cryptographic initData sign-in
    if (insideTelegram) {
      try {
        const data = await apiRequest('/api/auth/telegram', {
          method: 'POST',
          body: { initData },
        });
        setAuthToken(data.token);
        setToken(data.token);
        setUser(data.user);
        setAuthMode('telegram');
        handleGuideAfterAuth(data);
      } catch (err) {
        setError(err.message || 'Telegram authentication failed');
        setAuthMode('error');
      } finally {
        setLoading(false);
      }
      return;
    }

    // 2. Direct Website -> restore saved web JWT if present, otherwise show AuthScreen
    const savedWebToken = readStoredWebToken();
    if (!savedWebToken) {
      setAuthToken(null);
      setToken(null);
      setUser(null);
      setAuthMode('unauthenticated');
      setLoading(false);
      return;
    }

    try {
      setAuthToken(savedWebToken);
      const data = await apiRequest('/api/auth/me');
      setToken(savedWebToken);
      setUser(data.user);
      setAuthMode('web');
      const fallback = checkLocalGuideFallback(data.user);
      if (fallback.open) {
        persistLocalGuideShown(data.user);
        setWelcomeGuide(fallback);
      }
    } catch (err) {
      if (err?.status === 401 || err?.status === 403) {
        // Token expired or revoked -> return cleanly to sign-in screen
        writeStoredWebToken(null);
        setAuthToken(null);
        setToken(null);
        setUser(null);
        setAuthMode('unauthenticated');
      } else {
        setError(err?.message || 'Unable to reach Quiz-Gram server right now.');
        setAuthMode('error');
      }
    } finally {
      setLoading(false);
    }
  }, [handleGuideAfterAuth]);

  useEffect(() => {
    authenticate();
  }, [authenticate]);

  // Auto-recover if the device regains internet while stuck on an error state
  useEffect(() => {
    if (authMode !== 'error') return;
    const handleOnline = () => {
      authenticate();
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [authMode, authenticate]);

  const loginWithEmail = useCallback(
    async ({ email, password }) => {
      const data = await apiRequest('/api/auth/login', {
        method: 'POST',
        body: { email, password },
      });
      applyWebSession(data);
      return data;
    },
    [applyWebSession]
  );

  const registerWithEmail = useCallback(
    async ({ firstName, email, password }) => {
      const data = await apiRequest('/api/auth/register', {
        method: 'POST',
        body: { firstName, email, password },
      });
      applyWebSession(data);
      return data;
    },
    [applyWebSession]
  );

  const loginWithWebCode = useCallback(
    async (code) => {
      const data = await apiRequest('/api/auth/web-code/verify', {
        method: 'POST',
        body: { code },
      });
      applyWebSession(data);
      return data;
    },
    [applyWebSession]
  );

  const logout = useCallback(() => {
    writeStoredWebToken(null);
    setAuthToken(null);
    setToken(null);
    setUser(null);
    setError(null);
    setAuthMode('unauthenticated');
  }, []);

  const enterOfflinePreview = useCallback(() => {
    setAuthToken(null);
    setToken(null);
    setUser(OFFLINE_MOCK_USER);
    setAuthMode('offline-preview');
  }, []);

  const updateUserStats = useCallback((userStats) => {
    if (!userStats) return;
    try {
      const raw = localStorage.getItem(GUIDE_STORAGE_KEY);
      const prev = raw ? JSON.parse(raw) : {};
      localStorage.setItem(
        GUIDE_STORAGE_KEY,
        JSON.stringify({ ...prev, lastQuizAt: Date.now() })
      );
    } catch {
      // Ignore
    }
    setUser((prev) =>
      prev
        ? {
            ...prev,
            streakCount: userStats.streakCount ?? prev.streakCount,
            totalSolved: userStats.totalSolved ?? prev.totalSolved,
            correctSolved: userStats.correctSolved ?? prev.correctSolved,
          }
        : prev
    );
  }, []);

  const openWelcomeGuide = useCallback((reason = 'manual') => {
    setWelcomeGuide({ open: true, reason });
  }, []);

  const dismissWelcomeGuide = useCallback(() => {
    setWelcomeGuide((prev) => ({ ...prev, open: false }));
  }, []);

  const updateUserProfile = useCallback((partial) => {
    if (!partial) return;
    setUser((prev) => (prev ? { ...prev, ...partial } : prev));
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        authMode,
        isTelegramMiniApp,
        error,
        isOfflinePreview: authMode === 'offline-preview',
        reauthenticate: authenticate,
        applyWebSession,
        loginWithEmail,
        registerWithEmail,
        loginWithWebCode,
        logout,
        enterOfflinePreview,
        updateUserStats,
        updateUserProfile,
        welcomeGuide,
        openWelcomeGuide,
        dismissWelcomeGuide,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
