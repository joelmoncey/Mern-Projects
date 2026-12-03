import crypto from 'node:crypto';
import User from '../models/User.js';
import Notification from '../models/Notification.js';
import { validateTelegramInitData } from '../utils/telegramAuth.js';
import {
  normalizeEmail,
  validatePasswordInput,
  hashPassword,
  verifyPassword,
  validateTelegramWidgetPayload,
} from '../utils/passwordAuth.js';
import { signAuthToken } from '../middleware/auth.js';
import { getCache, setCache, delCache } from '../utils/cache.js';

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const WEB_CODE_PREFIX = 'auth:webcode:';
const TG_WEB_SESSION_PREFIX = 'auth:tgwebsession:';
const BOT_USERNAME_CACHE_KEY = 'auth:bot_username';

/**
 * Pure helper to determine whether to trigger the Welcome / 7-Day Refresher Guide:
 * - New user (!existingUser) -> 'new_user'
 * - Existing user inactive from quizzes for >= 7 days (and guide not already shown in last 7 days) -> 'weekly_comeback'
 */
export function evaluateGuideTrigger(existingUser, now = new Date()) {
  if (!existingUser) {
    return { shouldShowGuide: true, reason: 'new_user' };
  }

  const nowMs = now.getTime();
  const lastQuizMs = existingUser.lastActiveDate
    ? new Date(existingUser.lastActiveDate).getTime()
    : existingUser.createdAt
      ? new Date(existingUser.createdAt).getTime()
      : nowMs;

  const lastGuideMs = existingUser.lastGuideShownAt
    ? new Date(existingUser.lastGuideShownAt).getTime()
    : 0;

  const inactiveForOneWeek = nowMs - lastQuizMs >= SEVEN_DAYS_MS;
  const guideCooldownElapsed = !lastGuideMs || nowMs - lastGuideMs >= SEVEN_DAYS_MS;

  if (inactiveForOneWeek && guideCooldownElapsed) {
    return { shouldShowGuide: true, reason: 'weekly_comeback' };
  }

  return { shouldShowGuide: false, reason: null };
}

function getAdminTelegramIdSet() {
  const raw = process.env.ADMIN_TELEGRAM_IDS || '';
  return new Set(
    raw
      .split(',')
      .map((id) => id.trim())
      .filter(Boolean)
  );
}

function getBotToken() {
  return (process.env.TELEGRAM_BOT_TOKEN || process.env.BOT_TOKEN || '').trim();
}

async function resolveBotUsername() {
  const envName = (
    process.env.TELEGRAM_BOT_USERNAME ||
    process.env.VITE_BOT_USERNAME ||
    ''
  )
    .trim()
    .replace(/^@/, '');
  if (envName) return envName;

  const cached = await getCache(BOT_USERNAME_CACHE_KEY);
  if (cached && typeof cached === 'string') {
    return cached;
  }

  const token = getBotToken();
  if (!token) return '';

  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/getMe`);
    const data = await res.json();
    const uname = data?.ok && data?.result?.username ? String(data.result.username).trim() : '';
    if (uname) {
      await setCache(BOT_USERNAME_CACHE_KEY, uname, 86400);
      return uname;
    }
  } catch {
    // Ignore network errors
  }
  return '';
}

export function serializeUser(user) {
  const isAdmin = user.role === 'admin';
  const tgId = String(user.telegramId || '');
  const hasTelegramLinked = Boolean(tgId && !tgId.startsWith('web_'));

  return {
    _id: user._id,
    telegramId: user.telegramId,
    email: user.email || '',
    hasPassword: Boolean(user.passwordHash),
    hasTelegramLinked,
    username: user.username || '',
    telegramUsername: user.telegramUsername || '',
    firstName: user.firstName,
    photoUrl: user.photoUrl,
    role: user.role,
    canCreateQuiz: isAdmin || Boolean(user.canCreateQuiz),
    followersCount: Array.isArray(user.followers) ? user.followers.length : 0,
    followingCount: Array.isArray(user.following) ? user.following.length : 0,
    following: (user.following || []).map((id) => String(id)),
    streakCount: user.streakCount,
    lastActiveDate: user.lastActiveDate,
    totalSolved: user.totalSolved,
    correctSolved: user.correctSolved,
    isSupporter: Boolean(user.isSupporter),
    starsContributed: user.starsContributed || 0,
  };
}

async function createGuideNotificationIfNeeded(userId, welcomeGuideReason) {
  if (!userId || !welcomeGuideReason) return;
  const notifType =
    welcomeGuideReason === 'weekly_comeback'
      ? 'weekly_comeback'
      : 'welcome_guide';
  const notifMessage =
    welcomeGuideReason === 'weekly_comeback'
      ? 'Welcome back! It has been over a week since your last quiz. Tap Filter to adjust your Exam & Language, try a Timed Mock Test, or Contact Admin to request new exams!'
      : 'Welcome to Quiz-Gram! Use Filter to pick your Exam & Language, practice Timed Mock Tests in the Mocks tab, and Contact Admin to add new exams or request Creator access.';

  await Notification.create({
    recipient: userId,
    type: notifType,
    quiz: null,
    message: notifMessage,
    isRead: false,
  }).catch(() => {});
}

async function upsertTelegramUserAndIssueSession(profile) {
  const adminIds = getAdminTelegramIdSet();
  const isAdmin = adminIds.has(profile.telegramId);

  const existingUser = await User.findOne({
    telegramId: profile.telegramId,
  })
    .select('role lastActiveDate lastGuideShownAt createdAt')
    .lean();

  const now = new Date();
  const { shouldShowGuide, reason: welcomeGuideReason } =
    evaluateGuideTrigger(existingUser, now);

  // Preserve admin role if already granted in DB or listed in ADMIN_TELEGRAM_IDS
  const role =
    isAdmin || existingUser?.role === 'admin' ? 'admin' : 'user';

  const updateFields = {
    firstName: profile.firstName,
    telegramUsername: profile.username || '',
    ...(profile.photoUrl ? { photoUrl: profile.photoUrl } : {}),
    role,
    ...(role === 'admin' ? { canCreateQuiz: true } : {}),
    ...(shouldShowGuide ? { lastGuideShownAt: now } : {}),
  };

  const user = await User.findOneAndUpdate(
    { telegramId: profile.telegramId },
    {
      $set: updateFields,
      $setOnInsert: {
        telegramId: profile.telegramId,
        username: '',
        ...(role === 'admin' ? {} : { canCreateQuiz: false }),
      },
    },
    {
      new: true,
      upsert: true,
      runValidators: true,
    }
  ).select('+passwordHash');

  if (shouldShowGuide && user?._id) {
    await createGuideNotificationIfNeeded(user._id, welcomeGuideReason);
  }

  const token = signAuthToken(user);
  return {
    token,
    user: serializeUser(user),
    showWelcomeGuide: shouldShowGuide,
    welcomeGuideReason,
  };
}

/**
 * POST /api/auth/telegram
 * Native Telegram Mini App automatic login via initData.
 */
export async function telegramLogin(req, res, next) {
  try {
    const { initData, devUser } = req.body || {};
    const isProduction = process.env.NODE_ENV === 'production';

    let profile;

    if (initData) {
      try {
        profile = validateTelegramInitData(initData, getBotToken());
      } catch (validationError) {
        return res.status(401).json({ error: validationError.message });
      }
    } else if (!isProduction && devUser && devUser.telegramId) {
      profile = {
        telegramId: String(devUser.telegramId).trim(),
        firstName: String(devUser.firstName || 'Dev User').trim(),
        username: devUser.username ? String(devUser.username).trim() : '',
        photoUrl: devUser.photoUrl ? String(devUser.photoUrl).trim() : '',
      };
    } else {
      return res.status(400).json({
        error: isProduction
          ? 'Telegram initData is required'
          : 'Provide Telegram initData or devUser in development mode',
      });
    }

    const session = await upsertTelegramUserAndIssueSession(profile);
    return res.status(200).json(session);
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/auth/telegram-widget
 * Official Telegram Login Widget callback verification for web browsers.
 */
export async function telegramWidgetLogin(req, res, next) {
  try {
    let profile;
    try {
      profile = validateTelegramWidgetPayload(req.body || {}, getBotToken());
    } catch (validationError) {
      return res.status(401).json({ error: validationError.message });
    }

    const session = await upsertTelegramUserAndIssueSession(profile);
    return res.status(200).json(session);
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/auth/register
 * Direct Web App account registration (Name + Email + Password).
 */
export async function registerWebUser(req, res, next) {
  try {
    const { firstName, email, password } = req.body || {};

    const cleanName = String(firstName || '').trim();
    if (cleanName.length < 2 || cleanName.length > 60) {
      return res.status(400).json({
        error: 'Name must be between 2 and 60 characters',
      });
    }

    const normalizedEmail = normalizeEmail(email);
    if (!normalizedEmail) {
      return res.status(400).json({
        error: 'Please enter a valid email address',
      });
    }

    const passwordErr = validatePasswordInput(password);
    if (passwordErr) {
      return res.status(400).json({ error: passwordErr });
    }

    const existing = await User.exists({ email: normalizedEmail });
    if (existing) {
      return res.status(409).json({
        error: 'An account with this email already exists. Please sign in instead.',
      });
    }

    const hashed = await hashPassword(password);
    const now = new Date();
    const syntheticTelegramId = `web_${crypto.randomBytes(12).toString('hex')}`;

    const user = await User.create({
      telegramId: syntheticTelegramId,
      email: normalizedEmail,
      passwordHash: hashed,
      firstName: cleanName,
      username: '',
      role: 'user',
      canCreateQuiz: false,
      lastGuideShownAt: now,
    });

    await createGuideNotificationIfNeeded(user._id, 'new_user');

    const token = signAuthToken(user);
    return res.status(201).json({
      token,
      user: serializeUser({ ...user.toObject(), passwordHash: hashed }),
      showWelcomeGuide: true,
      welcomeGuideReason: 'new_user',
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({
        error: 'An account with this email already exists. Please sign in instead.',
      });
    }
    return next(error);
  }
}

/**
 * POST /api/auth/login
 * Direct Web App login using Email + Password (works for both web accounts and
 * Telegram accounts that linked an email/password in Profile).
 */
export async function loginWebUser(req, res, next) {
  try {
    const { email, password } = req.body || {};

    const normalizedEmail = normalizeEmail(email);
    if (!normalizedEmail || typeof password !== 'string' || !password) {
      return res.status(400).json({
        error: 'Email and password are required',
      });
    }

    const user = await User.findOne({ email: normalizedEmail }).select(
      '+passwordHash'
    );
    if (!user || !user.passwordHash) {
      return res.status(401).json({
        error: 'Invalid email or password',
      });
    }

    const ok = await verifyPassword(password, user.passwordHash);
    if (!ok) {
      return res.status(401).json({
        error: 'Invalid email or password',
      });
    }

    const now = new Date();
    const { shouldShowGuide, reason: welcomeGuideReason } =
      evaluateGuideTrigger(user, now);

    if (shouldShowGuide) {
      user.lastGuideShownAt = now;
      await user.save();
      await createGuideNotificationIfNeeded(user._id, welcomeGuideReason);
    }

    const token = signAuthToken(user);
    return res.status(200).json({
      token,
      user: serializeUser(user),
      showWelcomeGuide: shouldShowGuide,
      welcomeGuideReason,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/auth/link-credentials (Protected)
 * Allows any logged-in Telegram user (or web user) to attach/update an Email + Password
 * so they can sign in directly on any desktop/mobile browser using the exact same account.
 */
export async function linkWebCredentials(req, res, next) {
  try {
    const { email, password } = req.body || {};

    const normalizedEmail = normalizeEmail(email);
    if (!normalizedEmail) {
      return res.status(400).json({
        error: 'Please enter a valid email address',
      });
    }

    const passwordErr = validatePasswordInput(password);
    if (passwordErr) {
      return res.status(400).json({ error: passwordErr });
    }

    const takenByOther = await User.exists({
      email: normalizedEmail,
      _id: { $ne: req.user._id },
    });
    if (takenByOther) {
      return res.status(409).json({
        error: 'This email is already linked to another Quiz-Gram account.',
      });
    }

    const hashed = await hashPassword(password);
    const updatedUser = await User.findByIdAndUpdate(
      req.user._id,
      {
        $set: {
          email: normalizedEmail,
          passwordHash: hashed,
        },
      },
      { new: true, runValidators: true }
    ).select('+passwordHash');

    return res.status(200).json({
      user: serializeUser(updatedUser),
      message: 'Web login email & password saved successfully.',
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({
        error: 'This email is already linked to another Quiz-Gram account.',
      });
    }
    return next(error);
  }
}

/**
 * POST /api/auth/web-code/generate (Protected)
 * Generates a single-use 6-digit login code valid for 5 minutes so a Telegram Mini App
 * user can sign into the exact same account on any desktop/wide-screen browser.
 */
export async function generateWebLoginCode(req, res, next) {
  try {
    let code = '';
    for (let i = 0; i < 5; i += 1) {
      const candidate = String(crypto.randomInt(100000, 1000000));
      const existing = await getCache(`${WEB_CODE_PREFIX}${candidate}`);
      if (!existing) {
        code = candidate;
        break;
      }
    }

    if (!code) {
      code = String(crypto.randomInt(100000, 1000000));
    }

    const ttlSeconds = 300;
    await setCache(
      `${WEB_CODE_PREFIX}${code}`,
      {
        userId: String(req.user._id),
        createdAt: Date.now(),
      },
      ttlSeconds
    );

    return res.status(200).json({
      code,
      expiresInSeconds: ttlSeconds,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/auth/web-code/verify
 * Exchanges a 6-digit code from the Telegram Mini App for a 30-day web JWT session.
 */
export async function verifyWebLoginCode(req, res, next) {
  try {
    const cleanCode = String(req.body?.code || '')
      .replace(/\D+/g, '')
      .trim();

    if (cleanCode.length !== 6) {
      return res.status(400).json({
        error: 'Enter the 6-digit login code from your Telegram Quiz-Gram Profile.',
      });
    }

    const cacheKey = `${WEB_CODE_PREFIX}${cleanCode}`;
    const entry = await getCache(cacheKey);
    if (!entry || !entry.userId) {
      return res.status(401).json({
        error:
          'Invalid or expired 6-digit code. Open Quiz-Gram in Telegram -> Profile -> Web Access to get a fresh code.',
      });
    }

    // Strictly single-use
    await delCache(cacheKey);

    const user = await User.findById(entry.userId).select('+passwordHash');
    if (!user) {
      return res.status(401).json({ error: 'Account no longer exists' });
    }

    const token = signAuthToken(user);
    return res.status(200).json({
      token,
      user: serializeUser(user),
      showWelcomeGuide: false,
      welcomeGuideReason: null,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/auth/telegram/web-session
 * Creates a pending 1-tap Telegram Bot login session (`https://t.me/<bot>?start=weblogin_<token>`).
 * When the user taps Start in Telegram, our Bot Webhook approves this session automatically!
 */
export async function createTelegramWebSession(req, res, next) {
  try {
    const botUsername = await resolveBotUsername();
    const sessionToken = crypto.randomBytes(16).toString('hex');
    const ttlSeconds = 300;

    const linkUserId =
      req.user && String(req.user.telegramId || '').startsWith('web_')
        ? String(req.user._id)
        : null;

    await setCache(
      `${TG_WEB_SESSION_PREFIX}${sessionToken}`,
      {
        status: 'pending',
        linkUserId,
        createdAt: Date.now(),
      },
      ttlSeconds
    );

    const botLoginUrl = botUsername
      ? `https://t.me/${botUsername}?start=weblogin_${sessionToken}`
      : null;

    return res.status(200).json({
      sessionToken,
      botUsername: botUsername || null,
      botLoginUrl,
      expiresInSeconds: ttlSeconds,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/auth/telegram/web-session/:sessionToken
 * Polled by the browser while waiting for the user to confirm `/start weblogin_<token>` in Telegram.
 */
export async function pollTelegramWebSession(req, res, next) {
  try {
    const sessionToken = String(req.params.sessionToken || '').trim();
    if (!/^[a-f0-9]{32}$/i.test(sessionToken)) {
      return res.status(400).json({ error: 'Invalid session token' });
    }

    const cacheKey = `${TG_WEB_SESSION_PREFIX}${sessionToken}`;
    const session = await getCache(cacheKey);
    if (!session) {
      return res.status(404).json({ status: 'expired' });
    }

    if (session.status !== 'approved' || !session.token) {
      return res.status(200).json({ status: 'pending' });
    }

    // Consume approved session once
    await delCache(cacheKey);

    return res.status(200).json({
      status: 'approved',
      token: session.token,
      user: session.user,
      showWelcomeGuide: Boolean(session.showWelcomeGuide),
      welcomeGuideReason: session.welcomeGuideReason || null,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * Called by `POST /api/telegram/webhook` when Telegram sends `/start weblogin_<sessionToken>`.
 */
export async function approveTelegramWebSessionFromBot({
  sessionToken,
  from,
}) {
  const cleanToken = String(sessionToken || '').trim();
  if (!/^[a-f0-9]{32}$/i.test(cleanToken) || !from?.id) {
    return { approved: false };
  }

  const cacheKey = `${TG_WEB_SESSION_PREFIX}${cleanToken}`;
  const pending = await getCache(cacheKey);
  if (!pending || pending.status !== 'pending') {
    return { approved: false };
  }

  const telegramId = String(from.id).trim();
  const firstName = String(
    from.first_name || from.username || 'Aspirant'
  ).trim();
  const username = from.username ? String(from.username).trim() : '';

  // Optional: If a web-only user initiated "Link Telegram" and this Telegram ID isn't taken yet, attach it!
  if (pending.linkUserId) {
    const existingTgUser = await User.findOne({ telegramId }).lean();
    if (!existingTgUser) {
      const adminIds = getAdminTelegramIdSet();
      const isAdmin = adminIds.has(telegramId);
      const linked = await User.findByIdAndUpdate(
        pending.linkUserId,
        {
          $set: {
            telegramId,
            telegramUsername: username,
            ...(isAdmin ? { role: 'admin', canCreateQuiz: true } : {}),
          },
        },
        { new: true }
      ).select('+passwordHash');

      if (linked) {
        const token = signAuthToken(linked);
        await setCache(
          cacheKey,
          {
            status: 'approved',
            token,
            user: serializeUser(linked),
            showWelcomeGuide: false,
            welcomeGuideReason: null,
          },
          120
        );
        return { approved: true, firstName: linked.firstName };
      }
    }
  }

  const issued = await upsertTelegramUserAndIssueSession({
    telegramId,
    firstName,
    username,
    photoUrl: '',
  });

  await setCache(
    cacheKey,
    {
      status: 'approved',
      ...issued,
    },
    120
  );

  return { approved: true, firstName: issued.user.firstName };
}

export async function getMe(req, res, next) {
  try {
    const freshUser = await User.findById(req.user._id).select('+passwordHash');
    if (!freshUser) {
      return res.status(401).json({ error: 'User no longer exists' });
    }
    return res.status(200).json({
      user: serializeUser(freshUser),
    });
  } catch (error) {
    return next(error);
  }
}
