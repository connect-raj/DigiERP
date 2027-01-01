import { NextRequest } from 'next/server';
import { userService } from '@/services/user.service';
import { createUserSchema, updateUserSchema } from '@/validations/user';
import { successResponse, BadRequestError, ForbiddenError } from '@/lib/errors';
import { requireAdmin, requireSession } from '@/lib/session';

async function readBody(req: NextRequest) {
  try {
    return await req.json();
  } catch {
    throw new BadRequestError('Invalid JSON body');
  }
}

export class UserController {
  async create(req: NextRequest) {
    await requireAdmin(req);
    const parsed = createUserSchema.safeParse(await readBody(req));
    if (!parsed.success)
      throw new BadRequestError(parsed.error.issues[0]?.message ?? 'Validation error');
    return successResponse(await userService.createUser(parsed.data), 201);
  }

  async getAllUsers(req: NextRequest) {
    const current = await requireSession(req);
    return successResponse(
      current.role === 'admin'
        ? await userService.getAllUsers()
        : [await userService.getUserById(current.id)]
    );
  }

  async getUserById(req: NextRequest, id: string) {
    const current = await requireSession(req);
    if (current.role !== 'admin' && current.id !== id)
      throw new ForbiddenError('You are not authorized to view this user');
    return successResponse(await userService.getUserById(id));
  }

  async updateUser(req: NextRequest, id: string) {
    const current = await requireSession(req);
    const parsed = updateUserSchema.safeParse(await readBody(req));
    if (!parsed.success)
      throw new BadRequestError(parsed.error.issues[0]?.message ?? 'Validation error');
    return successResponse(await userService.updateUser(id, parsed.data, current));
  }

  async deleteUser(req: NextRequest, id: string) {
    const current = await requireAdmin(req);
    return successResponse(await userService.deleteUser(id, current.id));
  }
}

export const userController = new UserController();
