import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  // Seed Georgian Bay Harbour project
  const project = await prisma.project.upsert({
    where: { id: 'georgian-bay-harbour' },
    update: {},
    create: {
      id: 'georgian-bay-harbour',
      name: 'Georgian Bay Harbour',
      description: 'Premium waterfront real estate development',
      imageUrl: 'https://i0.wp.com/avrancecorp.com/wp-content/uploads/2025/03/GBH-Revised-Site-Plan-Renderings_Elevations-Set-2024-08-26_-Page-1-e1741678332268.jpg?fit=1352%2C713&ssl=1',
      assetType: 'REAL ESTATE',
      status: 'ZONING APPROVED',
      term: '3 yr Term',
      totalSupply: '106M',
      apy: '6%',
      amount: '11,523.003',
      issuerName: 'avrancecorp',
      issuerAvatar: null,
    },
  });

  console.log('Seeded project:', project.name);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
