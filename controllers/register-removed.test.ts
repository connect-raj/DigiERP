import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { authController } from './auth.controller';

describe('public registration removal', () => {
  it('has no route file or controller export', () => {
    expect(existsSync(`${process.cwd()}/app/api/auth/register/route.ts`)).toBe(false);
    expect('register' in authController).toBe(false);
  });
});
