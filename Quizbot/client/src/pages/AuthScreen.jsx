import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  Flame,
  KeyRound,
  Layers,
  Loader2,
  Lock,
  Mail,
  Send,
  Smartphone,
  Timer,
  User as UserIcon,
} from 'lucide-react';
import { apiRequest } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';

export default function AuthScreen() {
  const {
    loginWithEmail,
    registerWithEmail,
    loginWithWebCode,
    applyWebSession,
    enterOfflinePreview,
  } = useAuth();

  // 'signin' | 'signup' | 'telegram'
  const [mode, setMode] = useState('signin');
  const [firstName, setFirstName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [sixDigitCode, setSixDigitCode] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // 1-Tap Telegram Bot Web Session state
  const [tgSession, setTgSession] = useState(null); // { sessionToken, botLoginUrl, botUsername }
  const [startingTgSession, setStartingTgSession] = useState(false);

  useEffect(() => {
    setError('');
  }, [mode]);

  // Poll pending Telegram Bot web login session until confirmed or expired
  useEffect(() => {
    if (!tgSession?.sessionToken) return undefined;

    let cancelled = false;
    const interval = setInterval(async () => {
      try {
        const res = await apiRequest(
          `/api/auth/telegram/web-session/${tgSession.sessionToken}`
        );
        if (cancelled) return;
        if (res?.status === 'approved' && res.token && res.user) {
          clearInterval(interval);
          applyWebSession(res);
        }
      } catch (err) {
        if (!cancelled && err?.status === 404) {
          clearInterval(interval);
          setTgSession(null);
          setError(
            'Telegram login request expired. Click "Continue with Telegram" again.'
          );
        }
      }
    }, 2000);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [tgSession, applyWebSession]);

  async function handleEmailSubmit(e) {
    e.preventDefault();
    if (submitting) return;
    setError('');
    setSubmitting(true);

    try {
      if (mode === 'signup') {
        await registerWithEmail({
          firstName: firstName.trim(),
          email: email.trim(),
          password,
        });
      } else {
        await loginWithEmail({
          email: email.trim(),
          password,
        });
      }
    } catch (err) {
      setError(err.message || 'Authentication failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStartTelegramWebLogin() {
    if (startingTgSession) return;
    setError('');
    setStartingTgSession(true);

    try {
      const data = await apiRequest('/api/auth/telegram/web-session', {
        method: 'POST',
      });
      if (!data?.botLoginUrl) {
        setError(
          'Bot link is not configured yet. Use your 6-Digit Code from Telegram Profile -> Web Access, or sign in with your linked Email & Password.'
        );
        return;
      }
      setTgSession(data);
      window.open(data.botLoginUrl, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setError(
        err.message || 'Could not start Telegram login. Try the 6-digit code below.'
      );
    } finally {
      setStartingTgSession(false);
    }
  }

  async function handleVerifyCodeSubmit(e) {
    e.preventDefault();
    const cleaned = sixDigitCode.replace(/\D+/g, '');
    if (cleaned.length !== 6 || submitting) return;

    setError('');
    setSubmitting(true);
    try {
      await loginWithWebCode(cleaned);
    } catch (err) {
      setError(err.message || 'Invalid or expired 6-digit login code.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-dvh w-full flex-col bg-[#F8FAFC] text-slate-900 lg:flex-row">
      {/* Left Wide-Screen Brand & Feature Showcase */}
      <section className="hidden flex-col justify-between border-r border-slate-200 bg-white p-10 lg:flex lg:w-[52%] xl:p-14">
        <div>
          <div className="inline-flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-slate-900 text-white shadow-xs">
              <Flame className="h-5 w-5 fill-amber-400 text-amber-400" />
            </div>
            <div>
              <span className="text-lg font-extrabold tracking-tight text-slate-900">
                Quiz-Gram
              </span>
              <span className="ml-2 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[10px] font-extrabold tracking-wider text-emerald-800 uppercase">
                Web + Telegram Sync
              </span>
            </div>
          </div>

          <h1 className="mt-10 max-w-xl text-3xl leading-tight font-extrabold tracking-tight text-slate-900 xl:text-4xl">
            Practice Daily Competitive Quizzes &amp; Full-Screen CBT Mock Tests.
          </h1>
          <p className="mt-3 max-w-lg text-sm leading-relaxed text-slate-600">
            Built for UPSC, SSC, RRB &amp; State PSC aspirants. Start on your phone
            inside Telegram and seamlessly switch to wide-screen desktop anytime
            with 100% synced streaks, accuracy stats, and saved attempts.
          </p>

          <div className="mt-8 grid max-w-xl grid-cols-2 gap-3.5">
            <div className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4">
              <div className="mb-2 flex h-8 w-8 items-center justify-center rounded-xl bg-slate-900 text-white">
                <Layers className="h-4 w-4" />
              </div>
              <h3 className="text-xs font-extrabold text-slate-900">
                210+ Official Exam Topics
              </h3>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                5-level syllabus filter across SSC, UPSC, RRB &amp; Kerala PSC in
                English, Hindi &amp; Malayalam.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4">
              <div className="mb-2 flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-600 text-white">
                <Timer className="h-4 w-4" />
              </div>
              <h3 className="text-xs font-extrabold text-slate-900">
                Real Exam-Hall Mock Tests
              </h3>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                Wide-screen CBT layout with live timer, question palette, negative
                marking &amp; detailed solutions.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4">
              <div className="mb-2 flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-600 text-white">
                <BookOpen className="h-4 w-4" />
              </div>
              <h3 className="text-xs font-extrabold text-slate-900">
                Maths, Tables &amp; Figures
              </h3>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                Crisp LaTeX formulas, reasoning number boxes, data tables &amp;
                zero same-day question repeats.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4">
              <div className="mb-2 flex h-8 w-8 items-center justify-center rounded-xl bg-sky-600 text-white">
                <Smartphone className="h-4 w-4" />
              </div>
              <h3 className="text-xs font-extrabold text-slate-900">
                Unified Telegram + Web Account
              </h3>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                Already using Quiz-Gram in Telegram? Sign in with 1 tap or a
                6-digit code to continue right where you left off.
              </p>
            </div>
          </div>
        </div>

        <p className="text-xs font-medium text-slate-400">
          Quiz-Gram &middot; Clean, distraction-free preparation across Phone &amp;
          Desktop
        </p>
      </section>

      {/* Right Column: Auth Card (Scrollable on small viewports) */}
      <section className="flex flex-1 flex-col items-center justify-center overflow-y-auto px-4 py-8 sm:px-8">
        {/* Compact Brand Header on Mobile / Tablet */}
        <div className="mb-5 flex flex-col items-center text-center lg:hidden">
          <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-900 text-white shadow-xs">
            <Flame className="h-5 w-5 fill-amber-400 text-amber-400" />
          </div>
          <h1 className="text-xl font-extrabold tracking-tight text-slate-900">
            Quiz-Gram
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Daily Competitive Quizzes &amp; Timed Mock Tests
          </p>
        </div>

        <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
          <div className="mb-5">
            <h2 className="text-lg font-extrabold tracking-tight text-slate-900">
              {mode === 'signup'
                ? 'Create your Web Account'
                : mode === 'telegram'
                  ? 'Continue from Telegram'
                  : 'Welcome back to Quiz-Gram'}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {mode === 'signup'
                ? 'Sign up with email to practice on wide screen & mobile.'
                : mode === 'telegram'
                  ? 'Use the exact same account you already have inside Telegram.'
                  : 'Sign in with email & password, or sync your Telegram account.'}
            </p>
          </div>

          {/* 3-Tab Mode Switcher */}
          <div className="mb-5 grid grid-cols-3 gap-1 rounded-2xl border border-slate-200 bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setMode('signin')}
              className={`rounded-xl py-2 text-xs font-bold transition ${
                mode === 'signin'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => setMode('signup')}
              className={`rounded-xl py-2 text-xs font-bold transition ${
                mode === 'signup'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Sign Up
            </button>
            <button
              type="button"
              onClick={() => setMode('telegram')}
              className={`inline-flex items-center justify-center gap-1 rounded-xl py-2 text-xs font-bold transition ${
                mode === 'telegram'
                  ? 'bg-sky-600 text-white shadow-2xs'
                  : 'text-sky-700 hover:text-sky-900'
              }`}
            >
              <Send className="h-3 w-3" />
              <span>Telegram</span>
            </button>
          </div>

          {error && (
            <div className="mb-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          {mode === 'telegram' ? (
            <div className="flex flex-col gap-4">
              {/* Method 1: 1-Tap Bot Confirmation */}
              <div className="rounded-2xl border border-sky-200 bg-sky-50/70 p-4">
                <p className="text-xs font-extrabold text-slate-900">
                  Option 1: One-Tap Telegram Login
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                  Opens our Telegram Bot — tap <strong>Start</strong> once and this
                  browser window will sign you in automatically.
                </p>

                {tgSession ? (
                  <div className="mt-3 flex flex-col gap-2">
                    <div className="flex items-center gap-2 rounded-xl border border-sky-200 bg-white px-3 py-2.5 text-xs font-bold text-sky-800">
                      <Loader2 className="h-4 w-4 shrink-0 animate-spin text-sky-600" />
                      <span>Waiting for you to tap Start in Telegram...</span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <a
                        href={tgSession.botLoginUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-700 hover:underline"
                      >
                        <span>Re-open Telegram link</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                      <button
                        type="button"
                        onClick={() => setTgSession(null)}
                        className="text-[11px] font-semibold text-slate-500 hover:text-slate-800"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={startingTgSession}
                    onClick={handleStartTelegramWebLogin}
                    className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 py-2.5 text-xs font-extrabold text-white shadow-xs transition hover:bg-sky-500 active:scale-[0.99] disabled:opacity-60"
                  >
                    {startingTgSession ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-3.5 w-3.5" />
                    )}
                    <span>Continue with Telegram</span>
                  </button>
                )}
              </div>

              <div className="relative flex items-center py-0.5">
                <div className="flex-grow border-t border-slate-200" />
                <span className="mx-3 shrink-0 text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                  Or use 6-digit code from phone
                </span>
                <div className="flex-grow border-t border-slate-200" />
              </div>

              {/* Method 2: 6-Digit Code from Telegram Mini App */}
              <form
                onSubmit={handleVerifyCodeSubmit}
                className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4"
              >
                <label className="block text-xs font-extrabold text-slate-900">
                  Option 2: 6-Digit Code from Telegram Mini App
                </label>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                  Open Quiz-Gram on Telegram &rarr; <strong>Profile</strong> &rarr;{' '}
                  <strong>Web Access &amp; Password</strong> &rarr; tap{' '}
                  <strong>Generate 6-Digit Code</strong>.
                </p>

                <div className="mt-3 flex gap-2">
                  <div className="relative flex-1">
                    <KeyRound className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      placeholder="123456"
                      value={sixDigitCode}
                      onChange={(e) =>
                        setSixDigitCode(e.target.value.replace(/\D+/g, '').slice(0, 6))
                      }
                      className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-3 pl-9 font-mono text-sm font-extrabold tracking-[0.25em] text-slate-900 outline-none focus:border-slate-900"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={sixDigitCode.length !== 6 || submitting}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-extrabold text-white shadow-xs transition hover:bg-slate-800 disabled:opacity-50"
                  >
                    {submitting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    )}
                    <span>Verify</span>
                  </button>
                </div>
              </form>
            </div>
          ) : (
            <form onSubmit={handleEmailSubmit} className="flex flex-col gap-3.5">
              {mode === 'signup' && (
                <div>
                  <label className="mb-1 block text-[11px] font-bold tracking-wider text-slate-600 uppercase">
                    Your Name
                  </label>
                  <div className="relative">
                    <UserIcon className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={60}
                      placeholder="e.g. Rahul Nair"
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pr-3.5 pl-10 text-xs font-medium text-slate-900 transition outline-none focus:border-slate-900 focus:bg-white"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1 block text-[11px] font-bold tracking-wider text-slate-600 uppercase">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pr-3.5 pl-10 text-xs font-medium text-slate-900 transition outline-none focus:border-slate-900 focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-bold tracking-wider text-slate-600 uppercase">
                  Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    autoComplete={
                      mode === 'signup' ? 'new-password' : 'current-password'
                    }
                    placeholder="Minimum 6 characters"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pr-3.5 pl-10 text-xs font-medium text-slate-900 transition outline-none focus:border-slate-900 focus:bg-white"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="mt-1 flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-xs font-extrabold text-white shadow-xs transition hover:bg-slate-800 active:scale-[0.99] disabled:opacity-60"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <>
                    <span>
                      {mode === 'signup' ? 'Create Account' : 'Sign In'}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </>
                )}
              </button>

              {/* Quick prompt for Telegram users */}
              <div className="mt-1 rounded-2xl border border-slate-200 bg-slate-50 p-3 text-center">
                <p className="text-[11px] font-medium text-slate-600">
                  Already using Quiz-Gram inside Telegram?
                </p>
                <button
                  type="button"
                  onClick={() => setMode('telegram')}
                  className="mt-1 inline-flex items-center gap-1 text-xs font-extrabold text-sky-700 hover:text-sky-800 hover:underline"
                >
                  <Send className="h-3 w-3" />
                  <span>Sign in with your Telegram account &rarr;</span>
                </button>
              </div>
            </form>
          )}

          {import.meta.env.DEV && (
            <div className="mt-4 border-t border-slate-100 pt-3 text-center">
              <button
                type="button"
                onClick={enterOfflinePreview}
                className="text-[11px] font-semibold text-slate-400 hover:text-slate-700"
              >
                Dev Mode: Preview UI Offline
              </button>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
