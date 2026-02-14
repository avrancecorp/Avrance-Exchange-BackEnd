/**
 * Seed Dividend Data
 *
 * Creates sample dividend records for demo/development purposes
 * Run with: npx tsx src/scripts/seed-dividend-data.ts
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function seedDividendData() {
  console.log('Starting dividend seed...\n');

  // Get projects
  const projects = await prisma.project.findMany({
    take: 3,
  });

  if (projects.length === 0) {
    console.log('No projects found. Please run seed-demo-data.ts first.');
    return;
  }

  // Get real users
  const users = await prisma.user.findMany({
    where: {
      role: 'USER',
      email: {
        notIn: ['demo.trader1@avrance.com', 'demo.trader2@avrance.com'],
      },
    },
    take: 5,
  });

  if (users.length === 0) {
    console.log('No users found. Please register some users first.');
    return;
  }

  console.log(`Found ${projects.length} projects and ${users.length} users\n`);

  // Sample dividend data
  const dividendData = [
    {
      projectIndex: 0,
      symbol: 'AVR-GBH',
      totalAmount: 150000,
      amountPerToken: 0.025,
      paymentToken: 'USDC',
      status: 'PAID',
      daysAgo: 5,
      description: 'Q4 2024 Current Income Distribution',
    },
    {
      projectIndex: 0,
      symbol: 'AVR-GBH',
      totalAmount: 145000,
      amountPerToken: 0.024,
      paymentToken: 'USDC',
      status: 'PAID',
      daysAgo: 95,
      description: 'Q3 2024 Current Income Distribution',
    },
    {
      projectIndex: 0,
      symbol: 'AVR-GBH',
      totalAmount: 160000,
      amountPerToken: 0.027,
      paymentToken: 'USDC',
      status: 'DECLARED',
      daysAgo: -25, // Future date
      description: 'Q1 2025 Current Income Distribution',
    },
    {
      projectIndex: 1,
      symbol: 'AVR-TTH',
      totalAmount: 250000,
      amountPerToken: 0.032,
      paymentToken: 'USDC',
      status: 'PAID',
      daysAgo: 30,
      description: 'Q4 2024 Operating Income Distribution',
    },
    {
      projectIndex: 1,
      symbol: 'AVR-TTH',
      totalAmount: 275000,
      amountPerToken: 0.035,
      paymentToken: 'USDT',
      status: 'PROCESSING',
      daysAgo: -5, // Future payment
      description: 'Q1 2025 Operating Income Distribution',
    },
  ];

  // Delete existing dividends and payments
  await prisma.dividendPayment.deleteMany({});
  await prisma.dividend.deleteMany({});
  console.log('Cleared existing dividend data\n');

  // Create dividends
  console.log('Creating dividends...');
  for (const data of dividendData) {
    const project = projects[data.projectIndex % projects.length];
    const declarationDate = new Date(Date.now() - (data.daysAgo + 30) * 86400000);
    const recordDate = new Date(Date.now() - (data.daysAgo + 15) * 86400000);
    const paymentDate = new Date(Date.now() - data.daysAgo * 86400000);

    const dividend = await prisma.dividend.create({
      data: {
        projectId: project.id,
        symbol: data.symbol,
        totalAmount: data.totalAmount,
        amountPerToken: data.amountPerToken,
        paymentToken: data.paymentToken,
        declarationDate,
        recordDate,
        paymentDate,
        status: data.status,
        description: data.description,
        totalPaid: data.status === 'PAID' ? data.totalAmount : 0,
        totalRecipients: data.status === 'PAID' ? users.length : 0,
      },
    });

    console.log(`  Created: ${data.symbol} - ${data.description} (${data.status})`);

    // Create dividend payments for each user
    for (const user of users) {
      // Simulate different token holdings per user
      const tokenBalance = Math.floor(500 + Math.random() * 4500);
      const paymentAmount = tokenBalance * data.amountPerToken;

      const isPaid = data.status === 'PAID';
      const isClaimed = isPaid && Math.random() > 0.3; // 70% claimed rate for paid dividends

      await prisma.dividendPayment.create({
        data: {
          dividendId: dividend.id,
          userId: user.id,
          tokenBalance,
          amount: paymentAmount,
          paymentToken: data.paymentToken,
          status: isClaimed ? 'PAID' : (data.status === 'PAID' ? 'PENDING' : data.status),
          paidAt: isClaimed ? paymentDate : null,
        },
      });
    }

    console.log(`    Added payments for ${users.length} users`);
  }

  // Summary
  const dividendCount = await prisma.dividend.count();
  const paymentCount = await prisma.dividendPayment.count();
  const paidPayments = await prisma.dividendPayment.count({
    where: { status: 'PAID' },
  });

  console.log('\n========================================');
  console.log('Dividend Seed Complete!');
  console.log('========================================');
  console.log(`Total dividends: ${dividendCount}`);
  console.log(`Total payments: ${paymentCount}`);
  console.log(`Claimed payments: ${paidPayments}`);
  console.log(`Unclaimed payments: ${paymentCount - paidPayments}`);
  console.log('========================================\n');
}

seedDividendData()
  .catch((error) => {
    console.error('Seed error:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
