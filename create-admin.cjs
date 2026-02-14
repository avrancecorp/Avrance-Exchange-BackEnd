const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcrypt');

const prisma = new PrismaClient();

async function main() {
  const hash = await bcrypt.hash('Admin@123', 10);

  const admin = await prisma.user.upsert({
    where: { email: 'admin@avrxchange.com' },
    update: { role: 'ADMIN', isActive: true, emailVerified: true },
    create: {
      email: 'admin@avrxchange.com',
      passwordHash: hash,
      firstName: 'Admin',
      lastName: 'User',
      role: 'ADMIN',
      isActive: true,
      emailVerified: true
    }
  });

  console.log('✅ Admin created successfully!');
  console.log('Email:', admin.email);
  console.log('Password: Admin@123');
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
