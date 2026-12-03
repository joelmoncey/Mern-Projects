import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  normalizeEmail,
  validatePasswordInput,
  hashPassword,
  verifyPassword,
  validateTelegramWidgetPayload,
} from '../utils/passwordAuth.js';
import { serializeUser } from '../controllers/authController.js';
import {
  resolvePublicWebAppUrl,
  buildBotStartWelcomePayload,
} from '../controllers/paymentController.js';
import authRoutes from '../routes/authRoutes.js';

test('normalizeEmail and validatePasswordInput enforce clean web credentials', () => {
  assert.equal(normalizeEmail('  Aspirant@Example.COM '), 'aspirant@example.com');
  assert.equal(normalizeEmail('not-an-email'), null);
  assert.equal(normalizeEmail(''), null);

  assert.ok(validatePasswordInput('12345')); // too short -> returns error message
  assert.equal(validatePasswordInput('StrongPass123'), null);
});

test('hashPassword and verifyPassword hash with scrypt and verify timing-safely', async () => {
  const hash = await hashPassword('MyExamSecret99');
  assert.ok(hash.startsWith('scrypt$'));
  assert.equal(await verifyPassword('MyExamSecret99', hash), true);
  assert.equal(await verifyPassword('WrongSecret99', hash), false);
  assert.equal(await verifyPassword('MyExamSecret99', ''), false);
});

test('validateTelegramWidgetPayload verifies official Telegram Login Widget HMAC-SHA256', () => {
  const botToken = '123456:ABC-DEF1234ghIkl-zyx57W2v1u123ew11';
  const authDate = Math.floor(Date.now() / 1000);
  const widgetData = {
    id: 987654321,
    first_name: 'Joel',
    username: 'joel_aspirant',
    auth_date: authDate,
  };

  const checkString = Object.keys(widgetData)
    .sort((a, b) => a.localeCompare(b))
    .map((k) => `${k}=${widgetData[k]}`)
    .join('\n');

  const secretKey = crypto.createHash('sha256').update(botToken).digest();
  const hash = crypto
    .createHmac('sha256', secretKey)
    .update(checkString)
    .digest('hex');

  const verified = validateTelegramWidgetPayload(
    { ...widgetData, hash },
    botToken
  );
  assert.equal(verified.telegramId, '987654321');
  assert.equal(verified.firstName, 'Joel');
  assert.equal(verified.username, 'joel_aspirant');

  assert.throws(
    () =>
      validateTelegramWidgetPayload(
        { ...widgetData, first_name: 'Tampered', hash },
        botToken
      ),
    /Invalid Telegram widget signature/
  );
});

test('serializeUser distinguishes linked Telegram accounts from web-only accounts', () => {
  const tgUser = serializeUser({
    _id: 'u1',
    telegramId: '55443322',
    email: 'joel@example.com',
    passwordHash: 'scrypt$aa$bb',
    firstName: 'Joel',
    role: 'admin',
  });
  assert.equal(tgUser.hasTelegramLinked, true);
  assert.equal(tgUser.hasPassword, true);
  assert.equal(tgUser.email, 'joel@example.com');

  const webOnlyUser = serializeUser({
    _id: 'u2',
    telegramId: 'web_aabbccddeeff001122334455',
    email: 'webuser@example.com',
    passwordHash: 'scrypt$cc$dd',
    firstName: 'Web Aspirant',
    role: 'user',
  });
  assert.equal(webOnlyUser.hasTelegramLinked, false);
  assert.equal(webOnlyUser.hasPassword, true);
});

test('authRoutes mounts register, login, link-credentials, web-code, and telegram web-session endpoints', () => {
  const paths = authRoutes.stack
    .filter((layer) => layer.route)
    .map((layer) => layer.route.path);

  assert.ok(paths.includes('/telegram'));
  assert.ok(paths.includes('/register'));
  assert.ok(paths.includes('/login'));
  assert.ok(paths.includes('/link-credentials'));
  assert.ok(paths.includes('/web-code/generate'));
  assert.ok(paths.includes('/web-code/verify'));
  assert.ok(paths.includes('/telegram/web-session'));
  assert.ok(paths.includes('/telegram/web-session/:sessionToken'));
});

test('buildBotStartWelcomePayload builds /start message with Open in Telegram (web_app) and Open in Web (url) buttons', () => {
  const url = resolvePublicWebAppUrl({
    CLIENT_URL: 'http://localhost:5173, https://quizagram.vercel.app/',
    CORS_ORIGIN: 'https://*.vercel.app',
  });
  assert.equal(url, 'https://quizagram.vercel.app');

  const payload = buildBotStartWelcomePayload({
    chatId: 112233,
    firstName: 'Joel',
    startParam: '',
    baseWebUrl: url,
  });

  assert.equal(payload.chat_id, 112233);
  assert.ok(payload.text.includes('Welcome to Quiz-Gram, Joel!'));
  const rows = payload.reply_markup.inline_keyboard;
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0][0], {
    text: '📱 Open in Telegram',
    web_app: { url: 'https://quizagram.vercel.app' },
  });
  assert.deepEqual(rows[1][0], {
    text: '🌐 Open in Web',
    url: 'https://quizagram.vercel.app',
  });

  // Deep-linked mock test parameter forwards ?mock=<id> to both buttons
  const mockPayload = buildBotStartWelcomePayload({
    chatId: 112233,
    firstName: 'Joel',
    startParam: 'mock_67f123abc',
    baseWebUrl: url,
  });
  assert.equal(
    mockPayload.reply_markup.inline_keyboard[0][0].web_app.url,
    'https://quizagram.vercel.app/?mock=67f123abc'
  );
  assert.equal(
    mockPayload.reply_markup.inline_keyboard[1][0].url,
    'https://quizagram.vercel.app/?mock=67f123abc'
  );
});
