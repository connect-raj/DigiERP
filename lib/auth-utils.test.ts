import crypto from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  hashPassword,
  needsPasswordUpgrade,
  signToken,
  verifyPassword,
  verifyToken,
} from './auth-utils';

describe('auth utilities', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('creates and verifies scrypt hashes', () => {
    const hash = hashPassword('correct horse battery staple');
    expect(hash).toMatch(/^scrypt\$16384\$8\$1\$/);
    expect(verifyPassword('correct horse battery staple', hash)).toBe(true);
    expect(verifyPassword('wrong password', hash)).toBe(false);
    expect(needsPasswordUpgrade(hash)).toBe(false);
  });

  it('verifies legacy PBKDF2 hashes', () => {
    const salt = 'deadbeef';
    const hash = crypto.pbkdf2Sync('legacy password', salt, 1000, 64, 'sha512').toString('hex');
    expect(verifyPassword('legacy password', `${salt}:${hash}`)).toBe(true);
    expect(verifyPassword('wrong', `${salt}:${hash}`)).toBe(false);
    expect(needsPasswordUpgrade(`${salt}:${hash}`)).toBe(true);
  });

  it('adds iat and exp and rejects expired or malformed tokens', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
    const token = signToken({ id: '1', username: 'admin', role: 'admin' });
    const payload = verifyToken(token)!;
    expect(payload.iat).toBe(Math.floor(Date.now() / 1000));
    expect(payload.exp).toBe(Number(payload.iat) + 30 * 24 * 60 * 60);
    vi.setSystemTime(new Date('2026-02-01T00:00:00Z'));
    expect(verifyToken(token)).toBeNull();
    expect(verifyToken('broken')).toBeNull();
  });

  it('rejects a tampered signature using the timing safe comparison path', () => {
    const timingSafeEqual = vi.spyOn(crypto, 'timingSafeEqual');
    const token = signToken({ id: '1', username: 'admin', role: 'admin' });
    const [header, body, signature] = token.split('.');
    const replacement = signature[0] === 'a' ? 'b' : 'a';
    const changed = `${header}.${body}.${replacement}${signature.slice(1)}`;
    expect(verifyToken(changed)).toBeNull();
    expect(timingSafeEqual).toHaveBeenCalled();
  });

  it('throws at token use in production without a valid secret', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('JWT_SECRET', 'short');
    expect(() => signToken({ id: '1', username: 'admin', role: 'admin' })).toThrow(/JWT_SECRET/);
    expect(() => verifyToken('a.b.c')).toThrow(/JWT_SECRET/);
  });
});
