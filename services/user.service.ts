import { userRepository } from '@/repositories/user.repository';
import { hashPassword, verifyPassword } from '@/lib/auth-utils';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '@/lib/errors';
import type { CreateUserInput, UpdateUserInput } from '@/validations/user';

export class UserService {
  async getAllUsers() {
    return userRepository.findAll();
  }

  async getUserById(id: string) {
    const user = await userRepository.findSafeById(id);
    if (!user) throw new NotFoundError('User not found');
    return user;
  }

  async createUser(input: CreateUserInput) {
    const username = input.username.trim().toLowerCase();
    if (await userRepository.findByUsername(username))
      throw new ConflictError('Username is already taken');
    return userRepository.create({
      username,
      passwordHash: hashPassword(input.password),
      role: input.role,
    });
  }

  async updateUser(id: string, input: UpdateUserInput, actor: { id: string; role: string }) {
    const user = await userRepository.findById(id);
    if (!user) throw new NotFoundError('User not found');
    const self = actor.id === id;
    const isAdmin = actor.role === 'admin';
    if (!isAdmin && !self) throw new ForbiddenError('You are not authorized to update this user');
    if (self && (input.role !== undefined || input.status !== undefined))
      throw new ForbiddenError('You cannot change your own role or status');
    if (!isAdmin && input.username !== undefined)
      throw new ForbiddenError('Only administrators can change usernames');
    if (!isAdmin && (!input.password || !input.currentPassword)) {
      throw new BadRequestError(
        'Changing your password requires your current password and a new password'
      );
    }
    if (!isAdmin && input.password && !verifyPassword(input.currentPassword!, user.passwordHash)) {
      throw new BadRequestError('Current password is incorrect');
    }

    const updateData: Parameters<typeof userRepository.update>[1] = {};
    if (input.username) {
      const normalizedUsername = input.username.trim().toLowerCase();
      if (normalizedUsername !== user.username) {
        if (await userRepository.findByUsername(normalizedUsername))
          throw new ConflictError('Username is already taken');
        updateData.username = normalizedUsername;
      }
    }
    if (input.password) updateData.passwordHash = hashPassword(input.password);
    if (input.role) updateData.role = input.role;
    if (input.status) updateData.status = input.status;

    const removesLastAdmin =
      user.role === 'admin' &&
      user.status === 'active' &&
      ((updateData.role !== undefined && updateData.role !== 'admin') ||
        updateData.status === 'inactive');
    if (removesLastAdmin && (await userRepository.countActiveAdmins()) <= 1) {
      throw new ConflictError('Cannot demote or deactivate the last active administrator');
    }
    return userRepository.update(id, updateData);
  }

  async deleteUser(id: string, actorId: string) {
    const user = await userRepository.findById(id);
    if (!user) throw new NotFoundError('User not found');
    if (id === actorId) throw new ConflictError('You cannot delete your own account');
    if (
      user.role === 'admin' &&
      user.status === 'active' &&
      (await userRepository.countActiveAdmins()) <= 1
    ) {
      throw new ConflictError('Cannot delete the last active administrator');
    }
    if (await userRepository.hasReferences(id)) {
      throw new ConflictError(
        'This user is referenced by payment, vendor payment, or stock transaction records. Deactivate the user instead.'
      );
    }
    await userRepository.deleteUser(id);
    return { success: true };
  }
}

export const userService = new UserService();
