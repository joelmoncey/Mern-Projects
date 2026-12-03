import crypto from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(crypto.scrypt);
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normalizeEmail(rawEmail) {
  const cleaned = String(rawEmail || '')
    .trim()
    .toLowerCase();
  if (!cleaned || cleaned.length > 160 || !EMAIL_REGEX.test(cleaned)) {
    return null;
  }
  return cleaned;
}

export function validatePasswordInput(rawPassword) {
  if (typeof rawPassword !== 'string' || rawPassword.length < 6) {
    return 'Password must be at least 6 characters long';
  }
  if (rawPassword.length > 128) {
    return 'Password must be 128 characters or fewer';
  }
  return null;
}

export async function hashPassword(plainPassword) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derivedKey = await scryptAsync(plainPassword, salt, 64);
  return `scrypt$${salt}$${Buffer.from(derivedKey).toString('hex')}`;
}

export async function verifyPassword(plainPassword, storedHash) {
  if (
    typeof plainPassword !== 'string' ||
    typeof storedHash !== 'string' ||
    !storedHash.startsWith('scrypt$')
  ) {
    return false;
  }
  const parts = storedHash.split('$');
  if (parts.length !== 3) return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;

  const derivedKey = await scryptAsync(plainPassword, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const actualBuf = Buffer.from(derivedKey);

  if (expectedBuf.length !== actualBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

/**
 * Validates Telegram Login Widget payload (web browser OAuth widget).
 * Unlike Mini App initData (which uses HMAC-SHA256("WebAppData", botToken)),
 * Telegram Login Widget uses SHA256(botToken) directly as the HMAC key.
 */
export function validateTelegramWidgetPayload(
  payload,
  botToken,
  { maxAgeSeconds = 86400 } = {}
) {
  if (!payload || typeof payload !== 'object') {
    throw new Error('Missing Telegram login payload');
  }
  if (!botToken || typeof botToken !== 'string') {
    throw new Error('TELEGRAM_BOT_TOKEN is not configured on the server');
  }

  const hash = String(payload.hash || '').trim();
  if (!/^[a-f0-9]{64}$/i.test(hash)) {
    throw new Error('Invalid or missing Telegram widget hash');
  }

  const allowedKeys = [
    'id',
    'first_name',
    'last_name',
    'username',
    'photo_url',
    'auth_date',
  ];

  const dataCheckString = allowedKeys
    .filter(
      (k) =>
        payload[k] !== undefined && payload[k] !== null && payload[k] !== ''
    )
    .sort((a, b) => a.localeCompare(b))
    .map((k) => `${k}=${payload[k]}`)
    .join('\n');

  const secretKey = crypto.createHash('sha256').update(botToken).digest();
  const computedHash = crypto
    .createHmac('sha256', secretKey)
    .update(dataCheckString)
    .digest('hex');

  const receivedBuf = Buffer.from(hash.toLowerCase(), 'hex');
  const computedBuf = Buffer.from(computedHash, 'hex');

  if (
    receivedBuf.length !== computedBuf.length ||
    !crypto.timingSafeEqual(receivedBuf, computedBuf)
  ) {
    throw new Error('Invalid Telegram widget signature');
  }

  const authDate = Number(payload.auth_date) || 0;
  if (maxAgeSeconds > 0 && authDate > 0) {
    const nowSeconds = Math.floor(Date.now() / 1000);
    if (nowSeconds - authDate > maxAgeSeconds) {
      throw new Error('Telegram login session has expired');
    }
  }

  if (!payload.id) {
    throw new Error('Telegram widget payload is missing user id');
  }

  return {
    telegramId: String(payload.id).trim(),
    firstName: String(
      payload.first_name || payload.username || 'Aspirant'
    ).trim(),
    username: payload.username ? String(payload.username).trim() : '',
    photoUrl: payload.photo_url ? String(payload.photo_url).trim() : '',
    authDate,
  };
}
