import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { authController } from './auth.controller';
import { authService } from '@/services/auth.service';
import { __resetRateLimitStore } from '@/lib/rate-limit';

describe('login throttling', () => {
  beforeEach(() => {
    __resetRateLimitStore();
    vi.restoreAllMocks();
  });
  it('blocks the 11th username attempt in 15 minutes, including successful attempts', async () => {
    const login = vi
      .spyOn(authService, 'login')
      .mockResolvedValue({
        user: { id: 'u', username: 'admin', role: 'admin', status: 'active' } as never,
        token: 'token',
      });
    let last: Response | undefined;
    for (let i = 0; i < 11; i++) {
      last = await authController.login(
        new NextRequest('http://localhost/api/auth/login', {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-forwarded-for': '198.51.100.2' },
          body: JSON.stringify({ username: ' Admin ', password: 'validpass' }),
        })
      );
    }
    expect(last?.status).toBe(429);
    expect(last?.headers.get('Retry-After')).toBeTruthy();
    expect(login).toHaveBeenCalledTimes(10);
  });
});
