import { useEffect, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  KeyRound,
  Laptop,
  Loader2,
  Lock,
  LogOut,
  Mail,
  Send,
} from 'lucide-react';
import { apiRequest } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';

export default function WebAccessCard() {
  const {
    user,
    isTelegramMiniApp,
    isOfflinePreview,
    updateUserProfile,
    applyWebSession,
    logout,
  } = useAuth();

  const [expanded, setExpanded] = useState(false);
  const [generatedCode, setGeneratedCode] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [generatingCode, setGeneratingCode] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const [email, setEmail] = useState(user?.email || '');
  const [password, setPassword] = useState('');
  const [savingCreds, setSavingCreds] = useState(false);
  const [credsFeedback, setCredsFeedback] = useState(null); // { type: 'ok' | 'err', text: string }

  const [linkingTelegram, setLinkingTelegram] = useState(false);
  const [pendingTgLinkToken, setPendingTgLinkToken] = useState(null);

  useEffect(() => {
    if (user?.email) {
      setEmail(user.email);
    }
  }, [user?.email]);

  useEffect(() => {
    if (secondsLeft <= 0) return undefined;
    const t = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setGeneratedCode('');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [secondsLeft]);

  useEffect(() => {
    if (!pendingTgLinkToken) return undefined;
    let cancelled = false;
    const interval = setInterval(async () => {
      try {
        const res = await apiRequest(
          `/api/auth/telegram/web-session/${pendingTgLinkToken}`
        );
        if (cancelled) return;
        if (res?.status === 'approved' && res.token && res.user) {
          clearInterval(interval);
          setPendingTgLinkToken(null);
          applyWebSession(res);
          setCredsFeedback({
            type: 'ok',
            text: 'Telegram account linked and synced!',
          });
        }
      } catch (err) {
        if (!cancelled && err?.status === 404) {
          clearInterval(interval);
          setPendingTgLinkToken(null);
        }
      }
    }, 2000);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [pendingTgLinkToken, applyWebSession]);

  async function handleGenerateCode() {
    if (generatingCode) return;
    setCredsFeedback(null);

    if (isOfflinePreview) {
      setGeneratedCode('482915');
      setSecondsLeft(300);
      return;
    }

    setGeneratingCode(true);
    try {
      const data = await apiRequest('/api/auth/web-code/generate', {
        method: 'POST',
      });
      setGeneratedCode(data.code);
      setSecondsLeft(data.expiresInSeconds || 300);
      setCopiedCode(false);
    } catch (err) {
      setCredsFeedback({
        type: 'err',
        text: err.message || 'Could not generate web login code',
      });
    } finally {
      setGeneratingCode(false);
    }
  }

  async function handleCopyCode() {
    if (!generatedCode) return;
    try {
      await navigator.clipboard.writeText(generatedCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // Ignore
    }
  }

  async function handleSaveCredentials(e) {
    e.preventDefault();
    if (savingCreds) return;
    setCredsFeedback(null);

    if (isOfflinePreview) {
      updateUserProfile({ email: email.trim(), hasPassword: true });
      setPassword('');
      setCredsFeedback({
        type: 'ok',
        text: 'Preview mode: Web login email & password saved!',
      });
      return;
    }

    setSavingCreds(true);
    try {
      const data = await apiRequest('/api/auth/link-credentials', {
        method: 'POST',
        body: { email: email.trim(), password },
      });
      updateUserProfile(data.user);
      setPassword('');
      setCredsFeedback({
        type: 'ok',
        text: data.message || 'Web login email & password saved!',
      });
    } catch (err) {
      setCredsFeedback({
        type: 'err',
        text: err.message || 'Could not save credentials',
      });
    } finally {
      setSavingCreds(false);
    }
  }

  async function handleLinkTelegram() {
    if (linkingTelegram || isOfflinePreview) return;
    setCredsFeedback(null);
    setLinkingTelegram(true);
    try {
      const data = await apiRequest('/api/auth/telegram/web-session', {
        method: 'POST',
      });
      if (!data?.botLoginUrl) {
        setCredsFeedback({
          type: 'err',
          text: 'Telegram Bot link is not configured yet.',
        });
        return;
      }
      setPendingTgLinkToken(data.sessionToken);
      window.open(data.botLoginUrl, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setCredsFeedback({
        type: 'err',
        text: err.message || 'Could not start Telegram link',
      });
    } finally {
      setLinkingTelegram(false);
    }
  }

  const mins = Math.floor(secondsLeft / 60);
  const secs = String(secondsLeft % 60).padStart(2, '0');

  return (
    <div className="mb-5 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white">
            <Laptop className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <p className="text-xs font-extrabold text-slate-900">
                Web Access &amp; Password
              </p>
              {user?.hasTelegramLinked && (
                <span className="rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[9px] font-extrabold text-sky-800 uppercase">
                  Telegram Synced
                </span>
              )}
              {user?.hasPassword && (
                <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[9px] font-extrabold text-emerald-800 uppercase">
                  Email Linked
                </span>
              )}
            </div>
            <p className="mt-0.5 truncate text-[11px] text-slate-500">
              {user?.email
                ? `Web sign-in: ${user.email}`
                : 'Use this same account on wide-screen desktop browsers'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-bold text-slate-800 transition hover:bg-slate-100 active:scale-95"
          >
            <span>{expanded ? 'Hide' : 'Manage'}</span>
            {expanded ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>

          {!isTelegramMiniApp && (
            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-3 py-1.5 text-[11px] font-bold text-rose-700 transition hover:bg-rose-100 active:scale-95"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign Out</span>
            </button>
          )}
        </div>
      </div>

      {expanded && (
        <div className="mt-3.5 grid grid-cols-1 gap-3 border-t border-slate-100 pt-3.5 md:grid-cols-2">
          {/* Card A: Instant 6-Digit Web Login Code */}
          <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-3">
            <div>
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
                <KeyRound className="h-3.5 w-3.5 text-slate-700" />
                <span>6-Digit Desktop Login Code</span>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                Opening Quiz-Gram on your laptop? Generate a one-time 6-digit
                code and enter it under the <strong>Telegram</strong> tab on the
                web login page.
              </p>
            </div>

            {generatedCode ? (
              <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2">
                <div>
                  <span className="font-mono text-base font-extrabold tracking-[0.28em] text-slate-900">
                    {generatedCode}
                  </span>
                  <span className="ml-2 text-[10px] font-semibold text-amber-700">
                    {mins}:{secs}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-slate-800"
                >
                  {copiedCode ? (
                    <>
                      <Check className="h-3 w-3" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={generatingCode}
                onClick={handleGenerateCode}
                className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white shadow-2xs transition hover:bg-slate-800 disabled:opacity-60"
              >
                {generatingCode ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <KeyRound className="h-3.5 w-3.5" />
                )}
                <span>Generate 6-Digit Code</span>
              </button>
            )}

            {!user?.hasTelegramLinked && (
              <div className="mt-2.5 border-t border-slate-200/80 pt-2.5">
                {pendingTgLinkToken ? (
                  <p className="flex items-center gap-1.5 text-[11px] font-bold text-sky-700">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Tap Start in Telegram to finish linking...</span>
                  </p>
                ) : (
                  <button
                    type="button"
                    disabled={linkingTelegram}
                    onClick={handleLinkTelegram}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-[11px] font-extrabold text-sky-800 hover:bg-sky-100"
                  >
                    <Send className="h-3 w-3" />
                    <span>Link Telegram Account</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Card B: Link / Update Email & Password */}
          <form
            onSubmit={handleSaveCredentials}
            className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-3"
          >
            <div>
              <p className="text-xs font-extrabold text-slate-900">
                {user?.hasPassword
                  ? 'Update Web Email & Password'
                  : 'Set Email & Password for Web Login'}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Sign in directly from any browser using email &amp; password.
              </p>

              <div className="mt-2.5 flex flex-col gap-2">
                <div className="relative">
                  <Mail className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="email"
                    required
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pr-2.5 pl-8 text-xs font-medium text-slate-900 outline-none focus:border-slate-900"
                  />
                </div>
                <div className="relative">
                  <Lock className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    placeholder="New password (min 6 chars)"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pr-2.5 pl-8 text-xs font-medium text-slate-900 outline-none focus:border-slate-900"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={savingCreds}
              className="mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-900 bg-white px-3 py-2 text-xs font-extrabold text-slate-900 transition hover:bg-slate-900 hover:text-white disabled:opacity-60"
            >
              {savingCreds ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <span>Save Email &amp; Password</span>
              )}
            </button>
          </form>

          {credsFeedback && (
            <div
              className={`rounded-xl border px-3 py-2 text-xs font-semibold md:col-span-2 ${
                credsFeedback.type === 'ok'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-rose-200 bg-rose-50 text-rose-800'
              }`}
            >
              {credsFeedback.text}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
