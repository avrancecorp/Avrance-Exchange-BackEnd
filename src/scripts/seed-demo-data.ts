import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function seedDemoData() {
  console.log('Seeding demo data...');

  // Get a user to add demo data for
  const user = await prisma.user.findFirst({
    where: { role: 'USER' },
  });

  if (!user) {
    console.log('No user found. Please register a user first.');
    return;
  }

  console.log(`Adding demo data for user: ${user.email}`);

  // Create demo projects if they don't exist
  const projectsData = [
    {
      name: 'Georgian Bay Harbour',
      description: 'Premium waterfront residential development in Georgian Bay',
      imageUrl: 'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?w=800',
      assetType: 'REAL ESTATE',
      status: 'ACTIVE',
      term: '3 yr Term',
      totalSupply: '106M',
      apy: '6.5%',
      amount: '11,523.003',
      issuerName: 'Avrance Capital',
      issuerAvatar: 'https://ui-avatars.com/api/?name=Avrance+Capital&background=8b5cf6&color=fff',
    },
    {
      name: 'Toronto Tech Hub',
      description: 'Commercial office space in downtown Toronto tech corridor',
      imageUrl: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=800',
      assetType: 'COMMERCIAL',
      status: 'ACTIVE',
      term: '5 yr Term',
      totalSupply: '250M',
      apy: '8.2%',
      amount: '45,000.00',
      issuerName: 'Urban Developments',
      issuerAvatar: 'https://ui-avatars.com/api/?name=Urban+Dev&background=06b6d4&color=fff',
    },
    {
      name: 'Vancouver Green Living',
      description: 'Eco-friendly residential complex with solar integration',
      imageUrl: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=800',
      assetType: 'RESIDENTIAL',
      status: 'ZONING APPROVED',
      term: '4 yr Term',
      totalSupply: '80M',
      apy: '5.8%',
      amount: '8,250.50',
      issuerName: 'Green Properties Inc',
      issuerAvatar: 'https://ui-avatars.com/api/?name=Green+Prop&background=10b981&color=fff',
    },
    {
      name: 'Calgary Infrastructure Fund',
      description: 'Municipal infrastructure and utility projects',
      imageUrl: 'https://images.unsplash.com/photo-1541888946425-d81bb19240f5?w=800',
      assetType: 'INFRASTRUCTURE',
      status: 'ACTIVE',
      term: '10 yr Term',
      totalSupply: '500M',
      apy: '4.5%',
      amount: '125,000.00',
      issuerName: 'Alberta Municipal',
      issuerAvatar: 'https://ui-avatars.com/api/?name=Alberta+Muni&background=f59e0b&color=fff',
    },
  ];

  const projects = [];
  for (const projectData of projectsData) {
    const existing = await prisma.project.findFirst({
      where: { name: projectData.name },
    });

    if (existing) {
      projects.push(existing);
    } else {
      const project = await prisma.project.create({
        data: projectData,
      });
      projects.push(project);
      console.log(`Created project: ${project.name}`);
    }
  }

  // Create holdings for user
  const holdingsData = [
    { projectIndex: 0, tokenAmount: 1500, purchasePrice: 10.5, currentValue: 16500 },
    { projectIndex: 1, tokenAmount: 800, purchasePrice: 25.0, currentValue: 22400 },
    { projectIndex: 2, tokenAmount: 2000, purchasePrice: 8.25, currentValue: 17500 },
  ];

  for (const holdingData of holdingsData) {
    const project = projects[holdingData.projectIndex];

    const existingHolding = await prisma.userHolding.findUnique({
      where: {
        userId_projectId: {
          userId: user.id,
          projectId: project.id,
        },
      },
    });

    if (!existingHolding) {
      await prisma.userHolding.create({
        data: {
          userId: user.id,
          projectId: project.id,
          tokenAmount: holdingData.tokenAmount,
          purchasePrice: holdingData.purchasePrice,
          currentValue: holdingData.currentValue,
        },
      });
      console.log(`Created holding: ${project.name}`);
    }
  }

  // Create demo transactions
  const transactionsData = [
    {
      type: 'DEPOSIT' as const,
      status: 'COMPLETED' as const,
      amount: 50000,
      currency: 'USD' as const,
      description: 'Initial deposit via bank transfer',
    },
    {
      type: 'BUY' as const,
      status: 'COMPLETED' as const,
      amount: 15750,
      currency: 'USD' as const,
      projectId: projects[0].id,
      description: `Purchased 1500 tokens of ${projects[0].name}`,
    },
    {
      type: 'BUY' as const,
      status: 'COMPLETED' as const,
      amount: 20000,
      currency: 'USD' as const,
      projectId: projects[1].id,
      description: `Purchased 800 tokens of ${projects[1].name}`,
    },
    {
      type: 'DIVIDEND' as const,
      status: 'COMPLETED' as const,
      amount: 487.50,
      currency: 'USD' as const,
      projectId: projects[0].id,
      description: `Quarterly dividend from ${projects[0].name}`,
    },
    {
      type: 'BUY' as const,
      status: 'COMPLETED' as const,
      amount: 16500,
      currency: 'USD' as const,
      projectId: projects[2].id,
      description: `Purchased 2000 tokens of ${projects[2].name}`,
    },
    {
      type: 'DIVIDEND' as const,
      status: 'COMPLETED' as const,
      amount: 412.00,
      currency: 'USD' as const,
      projectId: projects[1].id,
      description: `Quarterly dividend from ${projects[1].name}`,
    },
  ];

  const existingTxCount = await prisma.transaction.count({
    where: { userId: user.id },
  });

  if (existingTxCount === 0) {
    for (let i = 0; i < transactionsData.length; i++) {
      const txData = transactionsData[i];
      const createdAt = new Date();
      createdAt.setDate(createdAt.getDate() - (transactionsData.length - i) * 7);

      await prisma.transaction.create({
        data: {
          userId: user.id,
          ...txData,
          createdAt,
          completedAt: createdAt,
        },
      });
      console.log(`Created transaction: ${txData.type} - $${txData.amount}`);
    }
  }

  console.log('Demo data seeding complete!');
}

seedDemoData()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
