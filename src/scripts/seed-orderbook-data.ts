/**
 * Seed Order Book Data
 *
 * Creates sample buy and sell orders for demo/development purposes
 * Run with: npx tsx src/scripts/seed-orderbook-data.ts
 */

import { PrismaClient, OrderSide, OrderType, OrderStatus } from '@prisma/client';

const prisma = new PrismaClient();

// Sample order book data for AVR-GBH
const sampleBids = [
  { price: 1.32, quantity: 5000 },
  { price: 1.31, quantity: 8500 },
  { price: 1.30, quantity: 12000 },
  { price: 1.29, quantity: 15000 },
  { price: 1.28, quantity: 20000 },
  { price: 1.27, quantity: 25000 },
  { price: 1.26, quantity: 18000 },
  { price: 1.25, quantity: 30000 },
];

const sampleAsks = [
  { price: 1.35, quantity: 4500 },
  { price: 1.36, quantity: 7000 },
  { price: 1.37, quantity: 10000 },
  { price: 1.38, quantity: 14000 },
  { price: 1.39, quantity: 18000 },
  { price: 1.40, quantity: 22000 },
  { price: 1.41, quantity: 16000 },
  { price: 1.42, quantity: 28000 },
];

// Sample recent trades
const sampleTrades = [
  { side: 'BUY' as const, price: 1.34, quantity: 1200, executedMinutesAgo: 5 },
  { side: 'SELL' as const, price: 1.33, quantity: 800, executedMinutesAgo: 12 },
  { side: 'BUY' as const, price: 1.34, quantity: 2500, executedMinutesAgo: 18 },
  { side: 'SELL' as const, price: 1.33, quantity: 1500, executedMinutesAgo: 25 },
  { side: 'BUY' as const, price: 1.35, quantity: 3000, executedMinutesAgo: 32 },
  { side: 'SELL' as const, price: 1.34, quantity: 950, executedMinutesAgo: 45 },
  { side: 'BUY' as const, price: 1.33, quantity: 1800, executedMinutesAgo: 60 },
  { side: 'SELL' as const, price: 1.32, quantity: 2200, executedMinutesAgo: 75 },
];

async function seedOrderBookData() {
  console.log('Starting order book seed...\n');

  // Get or create demo users for orders
  let demoUser1 = await prisma.user.findFirst({
    where: { email: 'demo.trader1@avrance.com' },
  });

  let demoUser2 = await prisma.user.findFirst({
    where: { email: 'demo.trader2@avrance.com' },
  });

  // Create demo users if they don't exist
  if (!demoUser1) {
    demoUser1 = await prisma.user.create({
      data: {
        email: 'demo.trader1@avrance.com',
        passwordHash: '$2b$10$dummy.hash.for.demo.user1.placeholder',
        firstName: 'Demo',
        lastName: 'Trader One',
        emailVerified: true,
        isVerified: true,
        verifiedAt: new Date(),
      },
    });
    console.log('Created demo user 1:', demoUser1.email);
  }

  if (!demoUser2) {
    demoUser2 = await prisma.user.create({
      data: {
        email: 'demo.trader2@avrance.com',
        passwordHash: '$2b$10$dummy.hash.for.demo.user2.placeholder',
        firstName: 'Demo',
        lastName: 'Trader Two',
        emailVerified: true,
        isVerified: true,
        verifiedAt: new Date(),
      },
    });
    console.log('Created demo user 2:', demoUser2.email);
  }

  const symbol = 'AVR-GBH';

  // Delete existing demo orders for this symbol
  await prisma.order.deleteMany({
    where: {
      symbol,
      userId: { in: [demoUser1.id, demoUser2.id] },
    },
  });
  console.log('\nCleared existing demo orders for', symbol);

  // Create BUY orders (bids)
  console.log('\nCreating BUY orders (bids)...');
  for (let i = 0; i < sampleBids.length; i++) {
    const bid = sampleBids[i];
    await prisma.order.create({
      data: {
        userId: demoUser1.id,
        symbol,
        orderType: OrderType.LIMIT,
        side: OrderSide.BUY,
        status: OrderStatus.OPEN,
        quantity: bid.quantity,
        filledQuantity: 0,
        remainingQty: bid.quantity,
        price: bid.price,
        timeInForce: 'GTC',
        submittedAt: new Date(Date.now() - Math.random() * 3600000), // Random time in last hour
      },
    });
    console.log(`  BID: ${bid.quantity.toLocaleString()} @ $${bid.price.toFixed(2)}`);
  }

  // Create SELL orders (asks)
  console.log('\nCreating SELL orders (asks)...');
  for (let i = 0; i < sampleAsks.length; i++) {
    const ask = sampleAsks[i];
    await prisma.order.create({
      data: {
        userId: demoUser2.id,
        symbol,
        orderType: OrderType.LIMIT,
        side: OrderSide.SELL,
        status: OrderStatus.OPEN,
        quantity: ask.quantity,
        filledQuantity: 0,
        remainingQty: ask.quantity,
        price: ask.price,
        timeInForce: 'GTC',
        submittedAt: new Date(Date.now() - Math.random() * 3600000), // Random time in last hour
      },
    });
    console.log(`  ASK: ${ask.quantity.toLocaleString()} @ $${ask.price.toFixed(2)}`);
  }

  // Create filled orders for trade history
  console.log('\nCreating trade history...');
  for (const trade of sampleTrades) {
    const userId = trade.side === 'BUY' ? demoUser1.id : demoUser2.id;
    const executedAt = new Date(Date.now() - trade.executedMinutesAgo * 60000);

    // Create a filled order
    const order = await prisma.order.create({
      data: {
        userId,
        symbol,
        orderType: OrderType.LIMIT,
        side: trade.side === 'BUY' ? OrderSide.BUY : OrderSide.SELL,
        status: OrderStatus.FILLED,
        quantity: trade.quantity,
        filledQuantity: trade.quantity,
        remainingQty: 0,
        price: trade.price,
        avgFillPrice: trade.price,
        timeInForce: 'GTC',
        submittedAt: executedAt,
        filledAt: executedAt,
      },
    });

    // Create corresponding trade record
    await prisma.trade.create({
      data: {
        userId,
        orderId: order.id,
        symbol,
        side: trade.side === 'BUY' ? OrderSide.BUY : OrderSide.SELL,
        quantity: trade.quantity,
        price: trade.price,
        totalValue: trade.quantity * trade.price,
        fee: trade.quantity * trade.price * 0.001, // 0.1% fee
        feeToken: 'USD',
        isSettled: true,
        settlementDate: executedAt,
        executedAt,
      },
    });

    console.log(`  TRADE: ${trade.side} ${trade.quantity.toLocaleString()} @ $${trade.price.toFixed(2)} (${trade.executedMinutesAgo} mins ago)`);
  }

  // =====================================================
  // Create orders and trades for REAL users (for demo)
  // =====================================================
  console.log('\nCreating orders for real users...');

  // Find all real users (not demo users)
  const realUsers = await prisma.user.findMany({
    where: {
      email: {
        notIn: ['demo.trader1@avrance.com', 'demo.trader2@avrance.com'],
      },
      role: 'USER',
    },
    take: 5, // Limit to first 5 real users
  });

  for (const user of realUsers) {
    console.log(`\n  Adding orders for user: ${user.email}`);

    // Delete existing orders for this user for this symbol
    await prisma.trade.deleteMany({
      where: { userId: user.id, symbol },
    });
    await prisma.order.deleteMany({
      where: { userId: user.id, symbol },
    });

    // Create some open orders for the user
    const userOpenOrders = [
      { side: OrderSide.BUY, price: 1.30, quantity: 500, status: OrderStatus.OPEN },
      { side: OrderSide.BUY, price: 1.28, quantity: 1000, status: OrderStatus.OPEN },
      { side: OrderSide.SELL, price: 1.38, quantity: 300, status: OrderStatus.OPEN },
      { side: OrderSide.BUY, price: 1.31, quantity: 750, status: OrderStatus.PARTIALLY_FILLED, filled: 250 },
    ];

    for (const orderData of userOpenOrders) {
      await prisma.order.create({
        data: {
          userId: user.id,
          symbol,
          orderType: OrderType.LIMIT,
          side: orderData.side,
          status: orderData.status,
          quantity: orderData.quantity,
          filledQuantity: orderData.filled || 0,
          remainingQty: orderData.quantity - (orderData.filled || 0),
          price: orderData.price,
          timeInForce: 'GTC',
          submittedAt: new Date(Date.now() - Math.random() * 86400000), // Random time in last 24h
        },
      });
      console.log(`    ${orderData.status}: ${orderData.side} ${orderData.quantity} @ $${orderData.price.toFixed(2)}`);
    }

    // Create order history (filled and cancelled orders)
    const userOrderHistory = [
      { side: OrderSide.BUY, price: 1.32, quantity: 1500, status: OrderStatus.FILLED, daysAgo: 1 },
      { side: OrderSide.SELL, price: 1.36, quantity: 800, status: OrderStatus.FILLED, daysAgo: 2 },
      { side: OrderSide.BUY, price: 1.29, quantity: 2000, status: OrderStatus.FILLED, daysAgo: 3 },
      { side: OrderSide.BUY, price: 1.25, quantity: 500, status: OrderStatus.CANCELLED, daysAgo: 4 },
      { side: OrderSide.SELL, price: 1.40, quantity: 1200, status: OrderStatus.FILLED, daysAgo: 5 },
      { side: OrderSide.BUY, price: 1.33, quantity: 3000, status: OrderStatus.FILLED, daysAgo: 7 },
    ];

    for (const histOrder of userOrderHistory) {
      const orderDate = new Date(Date.now() - histOrder.daysAgo * 86400000);

      const order = await prisma.order.create({
        data: {
          userId: user.id,
          symbol,
          orderType: OrderType.LIMIT,
          side: histOrder.side,
          status: histOrder.status,
          quantity: histOrder.quantity,
          filledQuantity: histOrder.status === OrderStatus.FILLED ? histOrder.quantity : 0,
          remainingQty: histOrder.status === OrderStatus.FILLED ? 0 : histOrder.quantity,
          price: histOrder.price,
          avgFillPrice: histOrder.status === OrderStatus.FILLED ? histOrder.price : null,
          timeInForce: 'GTC',
          submittedAt: orderDate,
          filledAt: histOrder.status === OrderStatus.FILLED ? orderDate : null,
        },
      });

      // Create trade record for filled orders
      if (histOrder.status === OrderStatus.FILLED) {
        await prisma.trade.create({
          data: {
            userId: user.id,
            orderId: order.id,
            symbol,
            side: histOrder.side,
            quantity: histOrder.quantity,
            price: histOrder.price,
            totalValue: histOrder.quantity * histOrder.price,
            fee: histOrder.quantity * histOrder.price * 0.001,
            feeToken: 'USD',
            isSettled: true,
            settlementDate: orderDate,
            executedAt: orderDate,
          },
        });
      }

      console.log(`    HISTORY: ${histOrder.status} ${histOrder.side} ${histOrder.quantity} @ $${histOrder.price.toFixed(2)} (${histOrder.daysAgo}d ago)`);
    }
  }

  // Summary
  const bidCount = await prisma.order.count({
    where: { symbol, side: OrderSide.BUY, status: OrderStatus.OPEN },
  });
  const askCount = await prisma.order.count({
    where: { symbol, side: OrderSide.SELL, status: OrderStatus.OPEN },
  });
  const tradeCount = await prisma.trade.count({
    where: { symbol },
  });
  const totalOrders = await prisma.order.count({
    where: { symbol },
  });

  console.log('\n========================================');
  console.log('Order Book Seed Complete!');
  console.log('========================================');
  console.log(`Symbol: ${symbol}`);
  console.log(`Open BUY orders (bids): ${bidCount}`);
  console.log(`Open SELL orders (asks): ${askCount}`);
  console.log(`Total orders: ${totalOrders}`);
  console.log(`Trade history: ${tradeCount}`);
  console.log(`Real users with orders: ${realUsers.length}`);
  console.log('========================================\n');
}

seedOrderBookData()
  .catch((error) => {
    console.error('Seed error:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
