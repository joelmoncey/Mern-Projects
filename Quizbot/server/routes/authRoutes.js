import { Router } from 'express';
import {
  telegramLogin,
  telegramWidgetLogin,
  registerWebUser,
  loginWebUser,
  linkWebCredentials,
  generateWebLoginCode,
  verifyWebLoginCode,
  createTelegramWebSession,
  pollTelegramWebSession,
  getMe,
} from '../controllers/authController.js';
import { protect, optionalAuth } from '../middleware/auth.js';
import { authLimiter } from '../middleware/rateLimiter.js';

const router = Router();

// Telegram Mini App & Login Widget
router.post('/telegram', authLimiter, telegramLogin);
router.post('/telegram-widget', authLimiter, telegramWidgetLogin);

// Direct Web Email + Password Auth
router.post('/register', authLimiter, registerWebUser);
router.post('/login', authLimiter, loginWebUser);
router.post('/link-credentials', protect, authLimiter, linkWebCredentials);

// Cross-Device Telegram -> Web 6-Digit Code
router.post('/web-code/generate', protect, authLimiter, generateWebLoginCode);
router.post('/web-code/verify', authLimiter, verifyWebLoginCode);

// 1-Tap Telegram Bot Web Login Session
router.post(
  '/telegram/web-session',
  optionalAuth,
  authLimiter,
  createTelegramWebSession
);
router.get('/telegram/web-session/:sessionToken', pollTelegramWebSession);

router.get('/me', protect, getMe);

export default router;
