import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';

const prisma = new PrismaClient();

const TEAM_USER = {
  email: 'it@avrancecorp.com',
  password: 'itAvrance@98',
  firstName: 'IT',
  lastName: 'Team',
};

async function createTeamUser() {
  console.log('🚀 Creating team user...\n');

  // Check if user already exists
  const existingUser = await prisma.user.findUnique({
    where: { email: TEAM_USER.email },
  });

  if (existingUser) {
    console.log(`⚠️  User ${TEAM_USER.email} already exists.`);
    console.log('   Updating to verified status...');

    await prisma.user.update({
      where: { id: existingUser.id },
      data: {
        emailVerified: true,
        phoneVerified: true,
        isVerified: true,
        verifiedAt: new Date(),
      },
    });

    console.log('✅ User updated to verified status.\n');

    // Seed demo data for this user
    await seedUserData(existingUser.id);
    return;
  }

  // Hash password
  const hashedPassword = await bcrypt.hash(TEAM_USER.password, 10);

  // Create user
  const user = await prisma.user.create({
    data: {
      email: TEAM_USER.email,
      passwordHash: hashedPassword,
      firstName: TEAM_USER.firstName,
      lastName: TEAM_USER.lastName,
      emailVerified: true,
      phoneVerified: true,
      isVerified: true,
      verifiedAt: new Date(),
    },
  });

  console.log(`✅ User created: ${user.email}`);
  console.log(`   ID: ${user.id}`);
  console.log(`   Email Verified: ✅`);
  console.log(`   Phone Verified: ✅\n`);

  // Seed demo data
  await seedUserData(user.id);

  console.log('═══════════════════════════════════════════');
  console.log('✅ TEAM USER CREATED SUCCESSFULLY!');
  console.log('═══════════════════════════════════════════');
  console.log(`Email: ${TEAM_USER.email}`);
  console.log(`Password: ${TEAM_USER.password}`);
  console.log('═══════════════════════════════════════════\n');
}

async function seedUserData(userId: string) {
  console.log('📊 Seeding demo data for team user...\n');

  // Get projects
  const projects = await prisma.project.findMany({ take: 4 });

  if (projects.length === 0) {
    console.log('⚠️  No projects found. Run seed:all first.');
    return;
  }

  // Create/Update KYC
  console.log('   📋 Setting up KYC...');
  await prisma.kYCSubmission.deleteMany({ where: { userId } });
  await prisma.kYCSubmission.create({
    data: {
      userId,
      type: 'KYC',
      status: 'APPROVED',
      fullName: `${TEAM_USER.firstName} ${TEAM_USER.lastName}`,
      dateOfBirth: new Date('1990-01-15'),
      nationality: 'Canadian',
      address: '100 Avrance Tower',
      city: 'Toronto',
      country: 'Canada',
      postalCode: 'M5V 1A1',
      phone: '+14161234567',
      employmentStatus: 'Employed',
      annualIncome: '$250,000+',
      sourceOfFunds: 'Employment',
      investmentGoals: 'Platform testing',
      riskTolerance: 'High',
      reviewedBy: 'System',
      reviewedAt: new Date(),
      submittedAt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
    },
  });

  // Create Wallet
  console.log('   💰 Creating wallet...');
  await prisma.wallet.deleteMany({ where: { userId } });
  const wallet = await prisma.wallet.create({
    data: {
      userId,
      availableBalance: 100000.00,
      pendingDeposits: 0,
      pendingWithdrawals: 0,
      lockedBalance: 0,
      dailyWithdrawLimit: 100000,
      monthlyWithdrawLimit: 1000000,
      dailyWithdrawn: 0,
      monthlyWithdrawn: 0,
    },
  });

  // Create Holdings
  console.log('   🪙 Creating holdings...');
  await prisma.tokenHolding.deleteMany({ where: { userId } });
  await prisma.userHolding.deleteMany({ where: { userId } });

  const holdingsData = [
    { project: projects[0], balance: 2000, averageCost: 10.50, lastPrice: 11.25 },
    { project: projects[1], balance: 1000, averageCost: 25.00, lastPrice: 28.50 },
    { project: projects[2], balance: 3000, averageCost: 8.25, lastPrice: 8.75 },
  ];

  for (const holding of holdingsData) {
    if (!holding.project) continue;
    const marketValue = holding.balance * holding.lastPrice;
    const totalCost = holding.balance * holding.averageCost;

    await prisma.tokenHolding.create({
      data: {
        userId,
        projectId: holding.project.id,
        symbol: holding.project.code || holding.project.name,
        balance: holding.balance,
        lockedBalance: 0,
        availableBalance: holding.balance,
        averageCost: holding.averageCost,
        totalCost,
        lastPrice: holding.lastPrice,
        marketValue,
        unrealizedPnL: marketValue - totalCost,
      },
    });

    await prisma.userHolding.create({
      data: {
        userId,
        projectId: holding.project.id,
        tokenAmount: holding.balance,
        purchasePrice: holding.averageCost,
        currentValue: marketValue,
      },
    });
  }

  // Create Transactions
  console.log('   📊 Creating transactions...');
  await prisma.walletTransaction.deleteMany({ where: { walletId: wallet.id } });
  await prisma.transaction.deleteMany({ where: { userId } });

  await prisma.walletTransaction.create({
    data: {
      walletId: wallet.id,
      userId: userId,
      type: 'DEPOSIT_ACH',
      status: 'COMPLETED',
      amount: 150000,
      fee: 0,
      netAmount: 150000,
      balanceAfter: 150000,
      referenceCode: 'AVR-TEAM-001',
      description: 'Team test funding',
      createdAt: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
      completedAt: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
    },
  });

  await prisma.transaction.create({
    data: {
      userId,
      type: 'DEPOSIT',
      status: 'COMPLETED',
      amount: 150000,
      currency: 'USD',
      description: 'Team test funding',
      createdAt: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
      completedAt: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
    },
  });

  // Create Notifications
  console.log('   🔔 Creating notifications...');
  await prisma.notification.deleteMany({ where: { userId } });
  await prisma.notification.create({
    data: {
      userId,
      type: 'KYC_APPROVED',
      title: 'Welcome to TradeREA!',
      message: 'Your team account is ready. You have full access to test all platform features.',
      isRead: false,
      createdAt: new Date(),
    },
  });

  console.log('   ✅ Demo data seeded!\n');
}

createTeamUser()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
