import crypto from 'crypto';

const DEV_SECRET = 'fallback-secret-for-development-only-123456';
const TOKEN_TTL_SECONDS = 30 * 24 * 60 * 60;
let warnedAboutDevSecret = false;

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (process.env.NODE_ENV === 'production') {
    if (!secret || secret.length < 32) {
      throw new Error('JWT_SECRET must be set to at least 32 characters in production');
    }
    return secret;
  }
  if (!secret) {
    if (!warnedAboutDevSecret) {
      console.warn('JWT_SECRET is missing; using a development-only fallback secret.');
      warnedAboutDevSecret = true;
    }
    return DEV_SECRET;
  }
  return secret;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16);
  const N = 16_384;
  const r = 8;
  const p = 1;
  const hash = crypto.scryptSync(password, salt, 64, { N, r, p, maxmem: 64 * 1024 * 1024 });
  return `scrypt$${N}$${r}$${p}$${salt.toString('hex')}$${hash.toString('hex')}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  try {
    if (storedHash.startsWith('scrypt$')) {
      const [version, nRaw, rRaw, pRaw, saltHex, hashHex, extra] = storedHash.split('$');
      if (version !== 'scrypt' || extra !== undefined || !saltHex || !hashHex) return false;
      const N = Number(nRaw);
      const r = Number(rRaw);
      const p = Number(pRaw);
      const expected = Buffer.from(hashHex, 'hex');
      const salt = Buffer.from(saltHex, 'hex');
      if (
        !Number.isInteger(N) ||
        !Number.isInteger(r) ||
        !Number.isInteger(p) ||
        expected.length !== 64 ||
        salt.length < 8
      )
        return false;
      const actual = crypto.scryptSync(password, salt, expected.length, {
        N,
        r,
        p,
        maxmem: 64 * 1024 * 1024,
      });
      return crypto.timingSafeEqual(actual, expected);
    }
    const [salt, originalHash, extra] = storedHash.split(':');
    if (!salt || !originalHash || extra !== undefined) return false;
    const expected = Buffer.from(originalHash, 'hex');
    if (expected.length !== 64) return false;
    const actual = crypto.pbkdf2Sync(password, salt, 1000, 64, 'sha512');
    return crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

export function needsPasswordUpgrade(storedHash: string): boolean {
  return !storedHash.startsWith('scrypt$');
}

export function signToken(payload: object): string {
  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(
    JSON.stringify({ ...payload, iat: now, exp: now + TOKEN_TTL_SECONDS })
  ).toString('base64url');
  const signature = crypto
    .createHmac('sha256', getJwtSecret())
    .update(`${header}.${body}`)
    .digest('base64url');
  return `${header}.${body}.${signature}`;
}

export function verifyToken(token: string): Record<string, unknown> | null {
  const secret = getJwtSecret();
  try {
    const parts = token.split('.');
    if (parts.length !== 3 || parts.some((part) => !part)) return null;
    const [headerPart, bodyPart, signaturePart] = parts;
    const header = JSON.parse(Buffer.from(headerPart, 'base64url').toString('utf8')) as Record<
      string,
      unknown
    >;
    if (header.alg !== 'HS256' || header.typ !== 'JWT') return null;
    const expected = crypto
      .createHmac('sha256', secret)
      .update(`${headerPart}.${bodyPart}`)
      .digest();
    const actual = Buffer.from(signaturePart, 'base64url');
    if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return null;
    const payload = JSON.parse(Buffer.from(bodyPart, 'base64url').toString('utf8')) as Record<
      string,
      unknown
    >;
    const now = Math.floor(Date.now() / 1000);
    if (
      !Number.isFinite(payload.iat) ||
      !Number.isFinite(payload.exp) ||
      Number(payload.exp) <= now ||
      Number(payload.iat) > now + 60
    )
      return null;
    if (
      typeof payload.id !== 'string' ||
      typeof payload.username !== 'string' ||
      typeof payload.role !== 'string'
    )
      return null;
    return payload;
  } catch {
    return null;
  }
}

export function omitPassword<T extends { passwordHash: string }>(user: T): Omit<T, 'passwordHash'> {
  const copy = { ...user } as Omit<T, 'passwordHash'> & { passwordHash?: string };
  delete copy.passwordHash;
  return copy;
}
