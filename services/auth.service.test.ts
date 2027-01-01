import { beforeEach, describe, expect, it, vi } from 'vitest';
import { authService } from './auth.service';
import { userRepository } from '@/repositories/user.repository';
import { hashPassword } from '@/lib/auth-utils';
import { UnauthorizedError } from '@/lib/errors';
import { Role } from '@prisma/client';

describe('AuthService', () => {
  beforeEach(() => vi.restoreAllMocks());

  it('logs in with a legacy hash and upgrades it to scrypt', async () => {
    const salt = 'legacy-salt';
    const legacy = `${salt}:${(await import('node:crypto')).default.pbkdf2Sync('Admin@123', salt, 1000, 64, 'sha512').toString('hex')}`;
    const user = {
      id: 'u1',
      username: 'admin',
      passwordHash: legacy,
      role: Role.admin,
      status: 'active',
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const safeUser = {
      id: 'u1',
      username: 'admin',
      role: Role.admin,
      status: 'active',
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
    vi.spyOn(userRepository, 'findByUsername').mockResolvedValue(user);
    const update = vi
      .spyOn(userRepository, 'update')
      .mockResolvedValue({ ...safeUser, passwordHash: 'upgraded' } as never);
    vi.spyOn(userRepository, 'findSafeById').mockResolvedValue(safeUser);
    const result = await authService.login({ username: ' ADMIN ', password: 'Admin@123' });
    expect(update).toHaveBeenCalledWith('u1', { passwordHash: expect.stringMatching(/^scrypt\$/) });
    expect(result.user).toEqual(safeUser);
    expect(JSON.stringify(result.user)).not.toContain('passwordHash');
  });

  it('returns the same credential error for missing users and wrong passwords', async () => {
    vi.spyOn(userRepository, 'findByUsername').mockResolvedValue(null);
    await expect(authService.login({ username: 'missing', password: 'whatever' })).rejects.toThrow(
      new UnauthorizedError('Invalid username or password')
    );
    vi.spyOn(userRepository, 'findByUsername').mockResolvedValue({
      id: 'u1',
      username: 'known',
      passwordHash: hashPassword('right password'),
      role: Role.user,
      status: 'active',
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    await expect(
      authService.login({ username: 'known', password: 'wrong password' })
    ).rejects.toThrow(new UnauthorizedError('Invalid username or password'));
  });
});
