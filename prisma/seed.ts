import prisma from '@/lib/prisma';
import { COMPANY_STATE } from '@/lib/constants';
import { hashPassword } from '@/lib/auth-utils';

async function main(): Promise<void> {
  const production = process.env.NODE_ENV === 'production';
  console.log('Seeding settings...');

  const existingSettings = await prisma.settings.findFirst();
  if (!existingSettings && !production) {
    await prisma.settings.create({
      data: {
        companyName: 'DigiERP Ink Distributors',
        companyAddress: 'Ahmedabad, Gujarat',
        companyState: COMPANY_STATE,
        companyGstin: '24AAAAA0000A1Z5',
        companyPan: 'AAAAA0000A',
      },
    });
    console.log('Seeded default settings row.');
  } else if (existingSettings) {
    console.log('Settings row already exists, skipping.');
  } else {
    console.log(
      'Skipping placeholder company settings in production. Fill in Settings before the first invoice.'
    );
  }

  console.log('Seeding admin user...');

  const adminUsername = (process.env.ADMIN_USERNAME || (production ? '' : 'admin'))
    .trim()
    .toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD || (production ? '' : 'Admin@12345');
  const existingAdmin = adminUsername
    ? await prisma.user.findUnique({ where: { username: adminUsername } })
    : null;
  if (!existingAdmin) {
    const knownDefaults = new Set([
      'admin@123',
      'admin@12345',
      'password',
      'password123',
      'changeme',
      'admin123',
      'admin',
    ]);
    if (
      !adminPassword ||
      adminPassword.length < 10 ||
      adminPassword.length > 128 ||
      (production && knownDefaults.has(adminPassword.toLowerCase()))
    ) {
      throw new Error(
        'Production admin seeding requires ADMIN_PASSWORD (10–128 chars, not a known default) and ADMIN_USERNAME.'
      );
    }
    if (!adminUsername || !/^[a-z0-9._-]{3,50}$/.test(adminUsername))
      throw new Error(
        'ADMIN_USERNAME must be 3–50 lowercase letters, numbers, dots, underscores, or hyphens.'
      );
    await prisma.user.create({
      data: {
        username: adminUsername,
        passwordHash: hashPassword(adminPassword),
        role: 'admin',
      },
    });
    console.log('Seeded admin user.');
  } else {
    console.log(`Admin user ${adminUsername} already exists, skipping.`);
  }

  console.log('Seeding complete.');
}

main()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
