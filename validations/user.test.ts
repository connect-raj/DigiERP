import { describe, expect, it } from 'vitest';
import { loginSchema } from './auth';
import { createUserSchema, updateUserSchema } from './user';

describe('user validation', () => {
  it('normalizes usernames on create, update, and login and rejects invalid characters', () => {
    expect(
      createUserSchema.parse({ username: ' Alice_1 ', password: '1234567890', role: 'user' })
        .username
    ).toBe('alice_1');
    expect(updateUserSchema.parse({ username: ' ADMIN ' }).username).toBe('admin');
    expect(loginSchema.parse({ username: ' Admin ', password: 'legacy' }).username).toBe('admin');
    expect(
      createUserSchema.safeParse({ username: 'a*bc', password: '1234567890', role: 'user' }).success
    ).toBe(false);
  });

  it('requires 10–128 character new passwords and constrains status', () => {
    expect(
      createUserSchema.safeParse({ username: 'new-user', password: 'short', role: 'user' }).success
    ).toBe(false);
    expect(
      createUserSchema.safeParse({
        username: 'new-user',
        password: '1234567890'.repeat(13),
        role: 'user',
      }).success
    ).toBe(false);
    expect(updateUserSchema.safeParse({ status: 'pending' }).success).toBe(false);
    expect(
      updateUserSchema.safeParse({ password: '1234567890', currentPassword: 'old' }).success
    ).toBe(true);
  });
});
