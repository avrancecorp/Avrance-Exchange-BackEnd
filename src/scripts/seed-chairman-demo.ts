import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const DEMO_USER_EMAIL = 'mahmudurrahmanarif20@gmail.com';

async function seedChairmanDemo() {
  console.log('🚀 Starting Chairman Demo Seed...\n');

  // Find the demo user
  const user = await prisma.user.findUnique({
    where: { email: DEMO_USER_EMAIL },
  });

  if (!user) {
    console.log(`❌ User ${DEMO_USER_EMAIL} not found. Please register first.`);
    return;
  }

  console.log(`✅ Found user: ${user.email}\n`);

  // ============ 1. UPDATE USER VERIFICATION STATUS ============
  console.log('📧 Updating user verification status...');
  await prisma.user.update({
    where: { id: user.id },
    data: {
      firstName: 'Mahmudur Rahman',
      lastName: 'Arif',
      emailVerified: true,
      phoneVerified: true,
      isVerified: true,
      verifiedAt: new Date(),
      phone: '+8801712345678',
      address: '123 Demo Street',
      city: 'Dhaka',
      state: 'Dhaka',
      postalCode: '1205',
      country: 'Bangladesh',
    },
  });
  console.log('✅ User verification updated\n');

  // ============ 2. CREATE/UPDATE KYC SUBMISSION AS APPROVED ============
  console.log('📋 Setting up KYC as APPROVED...');

  // Delete existing KYC submissions for clean state
  await prisma.kYCSubmission.deleteMany({
    where: { userId: user.id },
  });

  await prisma.kYCSubmission.create({
    data: {
      userId: user.id,
      type: 'KYC',
      status: 'APPROVED',
      fullName: 'Mahmudur Rahman Arif',
      dateOfBirth: new Date('1995-01-15'),
      nationality: 'Bangladeshi',
      address: '123 Demo Street',
      city: 'Dhaka',
      country: 'Bangladesh',
      postalCode: '1205',
      phone: '+8801712345678',
      employmentStatus: 'Employed',
      annualIncome: '$100,000 - $250,000',
      sourceOfFunds: 'Salary & Investments',
      investmentGoals: 'Long-term wealth building',
      riskTolerance: 'Moderate',
      reviewedBy: 'Admin',
      reviewedAt: new Date(),
      submittedAt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000), // 7 days ago
      documents: {
        create: [
          {
            type: 'PASSPORT',
            fileName: 'passport.pdf',
            fileUrl: 'kyc/demo-passport.pdf',
            isVerified: true,
            verifiedAt: new Date(),
            verifiedBy: 'Admin',
          },
          {
            type: 'PROOF_OF_ADDRESS',
            fileName: 'utility_bill.pdf',
            fileUrl: 'kyc/demo-utility-bill.pdf',
            isVerified: true,
            verifiedAt: new Date(),
            verifiedBy: 'Admin',
          },
        ],
      },
    },
  });
  console.log('✅ KYC submission created and APPROVED\n');

  // ============ 3. CREATE PROJECTS ============
  console.log('🏢 Creating demo projects...');

  const projectsData = [
    {
      name: 'Georgian Bay Harbour',
      code: 'AVR-GBH',
      description: 'Premium waterfront residential development featuring 100 luxury suites overlooking Georgian Bay. This eco-friendly development combines modern architecture with sustainable living, offering residents breathtaking views and premium amenities.',
      imageUrl: 'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?w=800',
      gallery: [
        'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?w=800',
        'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?w=800',
        'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=800',
      ],
      assetType: 'REAL ESTATE',
      status: 'ZONING APPROVED',
      term: '3 yr',
      totalSupply: '106M',
      apy: '6%',
      projectedApy: '6% - 8%',
      amount: '11,523.003',
      location: '23 & 37 Trowbridge Street East, Meaford, ON',
      suites: '100 Suites',
      estimatedOccupancy: 'December 2028',
      fundedAmount: 68500000,
      fundingGoal: 106000000,
      statusLines: ['SEC Reg D 506(c)', 'ERC-3643 Compliant', 'tZERO Registered'],
      youPayToken: 'AVXs',
      youGetToken: 'AVR-GBH',
      tokenSymbol: 'AVR-GBH',
      issuerName: 'Avrance Capital',
      issuerAvatar: 'https://ui-avatars.com/api/?name=Avrance+Capital&background=8b5cf6&color=fff',
    },
    {
      name: 'Toronto Tech Hub Tower',
      code: 'AVR-TTH',
      description: 'Class A commercial office space in downtown Toronto\'s technology corridor. 45-story tower featuring state-of-the-art amenities, LEED Platinum certification, and anchor tenants from major tech companies.',
      imageUrl: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=800',
      gallery: [
        'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=800',
        'https://images.unsplash.com/photo-1497366216548-37526070297c?w=800',
        'https://images.unsplash.com/photo-1497366811353-6870744d04b2?w=800',
      ],
      assetType: 'COMMERCIAL',
      status: 'ACTIVE',
      term: '5 yr',
      totalSupply: '250M',
      apy: '8.2%',
      projectedApy: '8% - 10%',
      amount: '45,000.00',
      location: '100 King Street West, Toronto, ON',
      suites: '45 Floors',
      estimatedOccupancy: 'Q2 2025',
      fundedAmount: 187500000,
      fundingGoal: 250000000,
      statusLines: ['SEC Reg D 506(c)', 'ERC-3643 Compliant', 'LEED Platinum'],
      youPayToken: 'AVXs',
      youGetToken: 'AVR-TTH',
      tokenSymbol: 'AVR-TTH',
      issuerName: 'Urban Developments Inc',
      issuerAvatar: 'https://ui-avatars.com/api/?name=Urban+Dev&background=06b6d4&color=fff',
    },
    {
      name: 'Vancouver Green Living',
      code: 'AVR-VGL',
      description: 'Eco-friendly residential complex with integrated solar power, rainwater harvesting, and electric vehicle charging. 200 units designed for sustainable modern living in Vancouver\'s growing tech district.',
      imageUrl: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=800',
      gallery: [
        'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=800',
        'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?w=800',
        'https://images.unsplash.com/photo-1600566753086-00f18fb6b3ea?w=800',
      ],
      assetType: 'RESIDENTIAL',
      status: 'FUNDING',
      term: '4 yr',
      totalSupply: '80M',
      apy: '5.8%',
      projectedApy: '5.5% - 7%',
      amount: '8,250.50',
      location: '1500 Main Street, Vancouver, BC',
      suites: '200 Units',
      estimatedOccupancy: 'March 2027',
      fundedAmount: 32000000,
      fundingGoal: 80000000,
      statusLines: ['SEC Reg D 506(c)', 'ERC-3643 Compliant', 'Net Zero Carbon'],
      youPayToken: 'AVXs',
      youGetToken: 'AVR-VGL',
      tokenSymbol: 'AVR-VGL',
      issuerName: 'Green Properties Inc',
      issuerAvatar: 'https://ui-avatars.com/api/?name=Green+Prop&background=10b981&color=fff',
    },
    {
      name: 'Calgary Infrastructure Fund',
      code: 'AVR-CIF',
      description: 'Municipal infrastructure fund investing in essential utilities, roads, and public facilities across Alberta. Backed by long-term government contracts providing stable, predictable returns.',
      imageUrl: 'https://images.unsplash.com/photo-1541888946425-d81bb19240f5?w=800',
      gallery: [
        'https://images.unsplash.com/photo-1541888946425-d81bb19240f5?w=800',
        'https://images.unsplash.com/photo-1590674899484-d5640e854abe?w=800',
        'https://images.unsplash.com/photo-1584438784894-089d6a62b8fa?w=800',
      ],
      assetType: 'INFRASTRUCTURE',
      status: 'ACTIVE',
      term: '10 yr',
      totalSupply: '500M',
      apy: '4.5%',
      projectedApy: '4.5% - 5.5%',
      amount: '125,000.00',
      location: 'Province of Alberta, Canada',
      suites: '15 Projects',
      estimatedOccupancy: 'Ongoing',
      fundedAmount: 425000000,
      fundingGoal: 500000000,
      statusLines: ['SEC Reg D 506(c)', 'ERC-3643 Compliant', 'Government Backed'],
      youPayToken: 'AVXs',
      youGetToken: 'AVR-CIF',
      tokenSymbol: 'AVR-CIF',
      issuerName: 'Alberta Municipal Holdings',
      issuerAvatar: 'https://ui-avatars.com/api/?name=Alberta+Muni&background=f59e0b&color=fff',
    },
  ];

  const projects: any[] = [];
  for (const projectData of projectsData) {
    const existing = await prisma.project.findFirst({
      where: { name: projectData.name },
    });

    if (existing) {
      const updated = await prisma.project.update({
        where: { id: existing.id },
        data: projectData,
      });
      projects.push(updated);
      console.log(`   Updated: ${projectData.name}`);
    } else {
      const project = await prisma.project.create({
        data: projectData,
      });
      projects.push(project);
      console.log(`   Created: ${projectData.name}`);
    }
  }
  console.log('✅ Projects created/updated\n');

  // ============ 4. CREATE WALLET WITH BALANCE ============
  console.log('💰 Setting up wallet...');

  // Delete existing wallet
  await prisma.wallet.deleteMany({
    where: { userId: user.id },
  });

  const wallet = await prisma.wallet.create({
    data: {
      userId: user.id,
      availableBalance: 47500.00,
      pendingDeposits: 0,
      pendingWithdrawals: 0,
      lockedBalance: 0,
      dailyWithdrawLimit: 50000,
      monthlyWithdrawLimit: 500000,
      dailyWithdrawn: 0,
      monthlyWithdrawn: 0,
    },
  });
  console.log('✅ Wallet created with $47,500.00 balance\n');

  // ============ 5. CREATE TOKEN HOLDINGS ============
  console.log('🪙 Creating token holdings...');

  // Delete existing holdings
  await prisma.tokenHolding.deleteMany({
    where: { userId: user.id },
  });
  await prisma.userHolding.deleteMany({
    where: { userId: user.id },
  });

  const holdingsData = [
    {
      project: projects[0], // Georgian Bay Harbour
      balance: 1500,
      averageCost: 10.50,
      lastPrice: 11.25,
    },
    {
      project: projects[1], // Toronto Tech Hub
      balance: 800,
      averageCost: 25.00,
      lastPrice: 28.50,
    },
    {
      project: projects[2], // Vancouver Green Living
      balance: 2000,
      averageCost: 8.25,
      lastPrice: 8.75,
    },
  ];

  for (const holding of holdingsData) {
    const marketValue = holding.balance * holding.lastPrice;
    const totalCost = holding.balance * holding.averageCost;
    const unrealizedPnL = marketValue - totalCost;

    await prisma.tokenHolding.create({
      data: {
        userId: user.id,
        projectId: holding.project.id,
        symbol: holding.project.code || holding.project.name,
        balance: holding.balance,
        lockedBalance: 0,
        availableBalance: holding.balance,
        averageCost: holding.averageCost,
        totalCost: totalCost,
        lastPrice: holding.lastPrice,
        marketValue: marketValue,
        unrealizedPnL: unrealizedPnL,
      },
    });

    await prisma.userHolding.create({
      data: {
        userId: user.id,
        projectId: holding.project.id,
        tokenAmount: holding.balance,
        purchasePrice: holding.averageCost,
        currentValue: marketValue,
      },
    });

    console.log(`   ${holding.project.code}: ${holding.balance} tokens @ $${holding.lastPrice} = $${marketValue.toFixed(2)}`);
  }
  console.log('✅ Token holdings created\n');

  // ============ 6. CREATE WALLET TRANSACTIONS ============
  console.log('📊 Creating wallet transactions...');

  await prisma.walletTransaction.deleteMany({
    where: { walletId: wallet.id },
  });

  const walletTransactionsData = [
    {
      type: 'DEPOSIT_ACH' as const,
      status: 'COMPLETED' as const,
      amount: 100000,
      fee: 0,
      netAmount: 100000,
      balanceAfter: 100000,
      referenceCode: 'AVR-DEP-001',
      bankName: 'Chase Bank',
      accountLast4: '4567',
      description: 'Initial funding via ACH',
      createdAt: new Date(Date.now() - 60 * 24 * 60 * 60 * 1000), // 60 days ago
      completedAt: new Date(Date.now() - 59 * 24 * 60 * 60 * 1000),
    },
    {
      type: 'TRADE_BUY' as const,
      status: 'COMPLETED' as const,
      amount: 15750,
      fee: 15.75,
      netAmount: 15765.75,
      balanceAfter: 84234.25,
      referenceCode: 'AVR-TRD-001',
      description: 'Purchase 1500 AVR-GBH tokens',
      createdAt: new Date(Date.now() - 45 * 24 * 60 * 60 * 1000),
      completedAt: new Date(Date.now() - 45 * 24 * 60 * 60 * 1000),
    },
    {
      type: 'TRADE_BUY' as const,
      status: 'COMPLETED' as const,
      amount: 20000,
      fee: 20.00,
      netAmount: 20020.00,
      balanceAfter: 64214.25,
      referenceCode: 'AVR-TRD-002',
      description: 'Purchase 800 AVR-TTH tokens',
      createdAt: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
      completedAt: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
    },
    {
      type: 'DIVIDEND_PAYOUT' as const,
      status: 'COMPLETED' as const,
      amount: 487.50,
      fee: 0,
      netAmount: 487.50,
      balanceAfter: 64701.75,
      referenceCode: 'AVR-DIV-001',
      description: 'Q4 2024 Dividend - AVR-GBH',
      createdAt: new Date(Date.now() - 21 * 24 * 60 * 60 * 1000),
      completedAt: new Date(Date.now() - 21 * 24 * 60 * 60 * 1000),
    },
    {
      type: 'TRADE_BUY' as const,
      status: 'COMPLETED' as const,
      amount: 16500,
      fee: 16.50,
      netAmount: 16516.50,
      balanceAfter: 48185.25,
      referenceCode: 'AVR-TRD-003',
      description: 'Purchase 2000 AVR-VGL tokens',
      createdAt: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000),
      completedAt: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000),
    },
    {
      type: 'DIVIDEND_PAYOUT' as const,
      status: 'COMPLETED' as const,
      amount: 570.00,
      fee: 0,
      netAmount: 570.00,
      balanceAfter: 48755.25,
      referenceCode: 'AVR-DIV-002',
      description: 'Q4 2024 Dividend - AVR-TTH',
      createdAt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
      completedAt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
    },
    {
      type: 'WITHDRAWAL_ACH' as const,
      status: 'COMPLETED' as const,
      amount: 1255.25,
      fee: 0,
      netAmount: 1255.25,
      balanceAfter: 47500.00,
      referenceCode: 'AVR-WTH-001',
      bankName: 'Chase Bank',
      accountLast4: '4567',
      description: 'Withdrawal to bank account',
      createdAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000),
      completedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
    },
  ];

  for (const txData of walletTransactionsData) {
    await prisma.walletTransaction.create({
      data: {
        walletId: wallet.id,
        userId: user.id,
        ...txData,
      },
    });
    console.log(`   ${txData.type}: $${txData.amount} - ${txData.referenceCode}`);
  }
  console.log('✅ Wallet transactions created\n');

  // ============ 7. CREATE REGULAR TRANSACTIONS ============
  console.log('📝 Creating transaction history...');

  await prisma.transaction.deleteMany({
    where: { userId: user.id },
  });

  const transactionsData = [
    {
      type: 'DEPOSIT' as const,
      status: 'COMPLETED' as const,
      amount: 100000,
      currency: 'USD' as const,
      description: 'Initial deposit via ACH transfer',
      createdAt: new Date(Date.now() - 60 * 24 * 60 * 60 * 1000),
    },
    {
      type: 'BUY' as const,
      status: 'COMPLETED' as const,
      amount: 15750,
      currency: 'USD' as const,
      projectId: projects[0].id,
      description: 'Purchased 1500 AVR-GBH tokens',
      createdAt: new Date(Date.now() - 45 * 24 * 60 * 60 * 1000),
    },
    {
      type: 'BUY' as const,
      status: 'COMPLETED' as const,
      amount: 20000,
      currency: 'USD' as const,
      projectId: projects[1].id,
      description: 'Purchased 800 AVR-TTH tokens',
      createdAt: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
    },
    {
      type: 'DIVIDEND' as const,
      status: 'COMPLETED' as const,
      amount: 487.50,
      currency: 'USD' as const,
      projectId: projects[0].id,
      description: 'Q4 2024 Dividend - Georgian Bay Harbour',
      createdAt: new Date(Date.now() - 21 * 24 * 60 * 60 * 1000),
    },
    {
      type: 'BUY' as const,
      status: 'COMPLETED' as const,
      amount: 16500,
      currency: 'USD' as const,
      projectId: projects[2].id,
      description: 'Purchased 2000 AVR-VGL tokens',
      createdAt: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000),
    },
    {
      type: 'DIVIDEND' as const,
      status: 'COMPLETED' as const,
      amount: 570.00,
      currency: 'USD' as const,
      projectId: projects[1].id,
      description: 'Q4 2024 Dividend - Toronto Tech Hub',
      createdAt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
    },
    {
      type: 'WITHDRAWAL' as const,
      status: 'COMPLETED' as const,
      amount: 1255.25,
      currency: 'USD' as const,
      description: 'Withdrawal to Chase Bank ****4567',
      createdAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000),
    },
  ];

  for (const txData of transactionsData) {
    await prisma.transaction.create({
      data: {
        userId: user.id,
        ...txData,
        completedAt: txData.createdAt,
      },
    });
    console.log(`   ${txData.type}: $${txData.amount}`);
  }
  console.log('✅ Transaction history created\n');

  // ============ 8. CREATE NOTIFICATIONS ============
  console.log('🔔 Creating notifications...');

  await prisma.notification.deleteMany({
    where: { userId: user.id },
  });

  const notificationsData = [
    {
      type: 'KYC_APPROVED' as const,
      title: 'KYC Verification Approved',
      message: 'Congratulations! Your identity verification has been approved. You now have full access to all TradeREA features.',
      isRead: true,
      readAt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
      createdAt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
    },
    {
      type: 'TRADE_EXECUTED' as const,
      title: 'Trade Executed Successfully',
      message: 'Your order to purchase 1500 AVR-GBH tokens has been executed at $10.50 per token.',
      isRead: true,
      readAt: new Date(Date.now() - 45 * 24 * 60 * 60 * 1000),
      createdAt: new Date(Date.now() - 45 * 24 * 60 * 60 * 1000),
    },
    {
      type: 'DIVIDEND_PAID' as const,
      title: 'Dividend Payment Received',
      message: 'You received $487.50 in Q4 2024 dividends from Georgian Bay Harbour (AVR-GBH).',
      isRead: true,
      readAt: new Date(Date.now() - 21 * 24 * 60 * 60 * 1000),
      createdAt: new Date(Date.now() - 21 * 24 * 60 * 60 * 1000),
    },
    {
      type: 'DIVIDEND_PAID' as const,
      title: 'Dividend Payment Received',
      message: 'You received $570.00 in Q4 2024 dividends from Toronto Tech Hub (AVR-TTH).',
      isRead: false,
      createdAt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
    },
    {
      type: 'PRICE_ALERT' as const,
      title: 'Price Increase Alert',
      message: 'AVR-TTH has increased by 14% this month. Your holdings are now worth $22,800.',
      isRead: false,
      createdAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
    },
    {
      type: 'SYSTEM' as const,
      title: 'New Investment Opportunity',
      message: 'Calgary Infrastructure Fund is now open for investment with projected 4.5% APY backed by government contracts.',
      isRead: false,
      actionUrl: '/projects',
      actionLabel: 'View Projects',
      createdAt: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000),
    },
  ];

  for (const notifData of notificationsData) {
    await prisma.notification.create({
      data: {
        userId: user.id,
        ...notifData,
      },
    });
    console.log(`   ${notifData.type}: ${notifData.title}`);
  }
  console.log('✅ Notifications created\n');

  // ============ SUMMARY ============
  const totalHoldingsValue = holdingsData.reduce((sum, h) => sum + (h.balance * h.lastPrice), 0);
  const totalPortfolioValue = totalHoldingsValue + 47500;

  console.log('═══════════════════════════════════════════');
  console.log('📊 CHAIRMAN DEMO SEED COMPLETE!');
  console.log('═══════════════════════════════════════════');
  console.log(`User: ${user.email}`);
  console.log(`KYC Status: APPROVED ✅`);
  console.log(`Email Verified: ✅`);
  console.log(`Phone Verified: ✅`);
  console.log(`Wallet Balance: $47,500.00`);
  console.log(`Token Holdings: $${totalHoldingsValue.toFixed(2)}`);
  console.log(`Total Portfolio: $${totalPortfolioValue.toFixed(2)}`);
  console.log(`Projects: ${projects.length}`);
  console.log(`Transactions: ${transactionsData.length}`);
  console.log(`Notifications: ${notificationsData.length}`);
  console.log('═══════════════════════════════════════════\n');
}

seedChairmanDemo()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
