import { userRepository } from '@/repositories/user.repository';
import { hashPassword, verifyPassword, signToken, needsPasswordUpgrade } from '@/lib/auth-utils';
import { UnauthorizedError } from '@/lib/errors';
import { LoginInput } from '@/validations/auth';

export class AuthService {
  async login(input: LoginInput) {
    const user = await userRepository.findByUsername(input.username.trim().toLowerCase());
    if (!user) {
      throw new UnauthorizedError('Invalid username or password');
    }

    const isPasswordValid = verifyPassword(input.password, user.passwordHash);
    if (!isPasswordValid) {
      throw new UnauthorizedError('Invalid username or password');
    }

    if (user.status !== 'active') {
      throw new UnauthorizedError('Your account status is not active');
    }

    if (needsPasswordUpgrade(user.passwordHash)) {
      await userRepository.update(user.id, { passwordHash: hashPassword(input.password) });
    }

    const tokenPayload = {
      id: user.id,
      username: user.username,
      role: user.role,
    };

    const token = signToken(tokenPayload);
    const safeUser = await userRepository.findSafeById(user.id);

    return {
      user: safeUser,
      token,
    };
  }
}

export const authService = new AuthService();
