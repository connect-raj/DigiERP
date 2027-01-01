import { NextRequest } from 'next/server';
import { authService } from '@/services/auth.service';
import { loginSchema } from '@/validations/auth';
import { successResponse, BadRequestError } from '@/lib/errors';
import { rateLimit, clientKeyFromHeaders } from '@/lib/rate-limit';
import { NextResponse } from 'next/server';
import { requireSession } from '@/lib/session';
import { userRepository } from '@/repositories/user.repository';
import { UnauthorizedError } from '@/lib/errors';

export class AuthController {
  async me(req: NextRequest) {
    const current = await requireSession(req);
    const user = await userRepository.findSafeById(current.id);
    if (!user) throw new UnauthorizedError('Your account is not active');
    return successResponse(user);
  }

  async login(req: NextRequest) {
    let body;
    try {
      body = await req.json();
    } catch {
      throw new BadRequestError('Invalid JSON body');
    }

    const validated = loginSchema.safeParse(body);
    if (!validated.success) {
      throw new BadRequestError(validated.error.issues[0]?.message || 'Validation error');
    }

    const ip = clientKeyFromHeaders(req.headers);
    const userLimit = rateLimit(`login:user:${ip}:${validated.data.username}`, 10, 15 * 60_000);
    const ipLimit = rateLimit(`login:ip:${ip}`, 60, 15 * 60_000);
    const blocked = !userLimit.allowed ? userLimit : ipLimit;
    if (!blocked.allowed) {
      return NextResponse.json(
        {
          error: {
            code: 'RATE_LIMITED',
            message: 'Too many login attempts. Please try again later.',
          },
        },
        {
          status: 429,
          headers: {
            'Retry-After': String(Math.max(1, Math.ceil((blocked.resetAt - Date.now()) / 1000))),
          },
        }
      );
    }

    const result = await authService.login(validated.data);

    const response = successResponse({ user: result.user });

    // Set cookie on response
    response.cookies.set('session-token', result.token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 30 * 24 * 60 * 60, // 30 days
    });

    return response;
  }

  async logout() {
    const response = successResponse({ message: 'Logged out successfully' });
    response.cookies.set('session-token', '', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 0,
    });
    return response;
  }
}

export const authController = new AuthController();
