import { beforeEach, describe, expect, it, vi } from 'vitest';
import { userService } from './user.service';
import { userRepository } from '@/repositories/user.repository';
import { ConflictError, ForbiddenError, BadRequestError } from '@/lib/errors';
import { hashPassword } from '@/lib/auth-utils';

const admin = {
  id: 'a1',
  username: 'admin',
  passwordHash: hashPassword('admin current password'),
  role: 'admin',
  status: 'active',
  createdAt: new Date(),
  updatedAt: new Date(),
};
const staff = {
  id: 'u1',
  username: 'alice',
  passwordHash: hashPassword('alice current password'),
  role: 'user',
  status: 'active',
  createdAt: new Date(),
  updatedAt: new Date(),
};
const safe = (u: typeof admin) => ({
  id: u.id,
  username: u.username,
  role: u.role,
  status: u.status,
  createdAt: u.createdAt,
  updatedAt: u.updatedAt,
});

describe('UserService rules', () => {
  beforeEach(() => vi.restoreAllMocks());

  it('returns safe user projections and normalizes usernames on create', async () => {
    vi.spyOn(userRepository, 'findAll').mockResolvedValue([safe(admin)] as never);
    expect(JSON.stringify(await userService.getAllUsers())).not.toContain('passwordHash');
    vi.spyOn(userRepository, 'findByUsername').mockResolvedValue(null);
    const create = vi.spyOn(userRepository, 'create').mockResolvedValue(safe(staff) as never);
    await userService.createUser({ username: ' Alice ', password: 'long password', role: 'user' });
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ username: 'alice' }));
  });

  it('rejects case-insensitive duplicate usernames', async () => {
    vi.spyOn(userRepository, 'findByUsername').mockResolvedValue(staff as never);
    await expect(
      userService.createUser({ username: 'ALICE', password: 'long password', role: 'user' })
    ).rejects.toThrow(ConflictError);
  });

  it('rejects self demotion and deactivation, and protects the last active admin', async () => {
    vi.spyOn(userRepository, 'findById').mockResolvedValue(admin as never);
    vi.spyOn(userRepository, 'countActiveAdmins').mockResolvedValue(1);
    await expect(
      userService.updateUser('a1', { role: 'user' }, { id: 'a1', role: 'admin' })
    ).rejects.toThrow(ForbiddenError);
    await expect(
      userService.updateUser('a1', { status: 'inactive' }, { id: 'other', role: 'admin' })
    ).rejects.toThrow(ConflictError);
    await expect(userService.deleteUser('a1', 'other')).rejects.toThrow(ConflictError);
  });

  it('rejects self delete and deletion of users with audit references', async () => {
    vi.spyOn(userRepository, 'findById').mockResolvedValue(staff as never);
    await expect(userService.deleteUser('u1', 'u1')).rejects.toThrow(/own account/);
    vi.spyOn(userRepository, 'hasReferences').mockResolvedValue(true);
    await expect(userService.deleteUser('u1', 'a1')).rejects.toThrow(/Deactivate the user instead/);
  });

  it('requires current password for self password updates and forbids non-admin role/status changes', async () => {
    vi.spyOn(userRepository, 'findById').mockResolvedValue(staff as never);
    await expect(
      userService.updateUser(
        'u1',
        { password: 'a sufficiently long new password' },
        { id: 'u1', role: 'user' }
      )
    ).rejects.toThrow(BadRequestError);
    await expect(
      userService.updateUser('u1', { role: 'admin' }, { id: 'u1', role: 'user' })
    ).rejects.toThrow(ForbiddenError);
    await expect(
      userService.updateUser('u1', { status: 'inactive' }, { id: 'u1', role: 'user' })
    ).rejects.toThrow(ForbiddenError);
    await expect(
      userService.updateUser(
        'u1',
        { currentPassword: 'wrong password', password: 'a sufficiently long new password' },
        { id: 'u1', role: 'user' }
      )
    ).rejects.toThrow(/Current password is incorrect/);
  });

  it('accepts a correct current password and stores a scrypt replacement', async () => {
    vi.spyOn(userRepository, 'findById').mockResolvedValue(staff as never);
    const update = vi.spyOn(userRepository, 'update').mockResolvedValue(safe(staff) as never);
    await userService.updateUser(
      'u1',
      { currentPassword: 'alice current password', password: 'a sufficiently long new password' },
      { id: 'u1', role: 'user' }
    );
    expect(update).toHaveBeenCalledWith('u1', { passwordHash: expect.stringMatching(/^scrypt\$/) });
  });
});
