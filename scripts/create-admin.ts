import { userService } from '@/services/user.service';
import { createUserSchema } from '@/validations/user';
import prisma from '@/lib/prisma';

async function main() {
  const parsed = createUserSchema.safeParse({
    username: process.env.ADMIN_USERNAME,
    password: process.env.ADMIN_PASSWORD,
    role: 'admin',
  });
  if (!parsed.success) {
    throw new Error(
      `Set ADMIN_USERNAME and ADMIN_PASSWORD (10–128 characters). ${parsed.error.issues[0]?.message ?? ''}`
    );
  }
  const admin = await userService.createUser(parsed.data);
  console.log(`Created administrator ${admin.username} (${admin.id}).`);
}

main()
  .catch((error) => {
    console.error(
      'Could not create administrator:',
      error instanceof Error ? error.message : error
    );
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
