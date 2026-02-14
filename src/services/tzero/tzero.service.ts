/**
 * tZERO Service
 *
 * High-level service integrating tZERO with our platform:
 * - Investor onboarding & KYC
 * - Token issuance & management
 * - Trading operations
 * - Compliance management
 * - Dividend distribution
 */

import { PrismaClient, OrderSide, OrderStatus, OrderType } from '@prisma/client';
import TZeroClient from './tzero.client.js';
import TZERO_CONFIG, {
  TZeroInvestor,
  TZeroOffering,
  TZeroOrder,
  TZeroMarketData,
} from './tzero.config.js';
import { cacheService, CACHE_TTL, CACHE_KEYS } from '../cache.service.js';

const prisma = new PrismaClient();

export class TZeroService {
  private client: TZeroClient;

  constructor() {
    const credentials = {
      apiKey: process.env.TZERO_API_KEY || '',
      apiSecret: process.env.TZERO_API_SECRET || '',
      partnerId: process.env.TZERO_PARTNER_ID || '',
    };

    const environment = (process.env.TZERO_ENVIRONMENT as 'sandbox' | 'production') || 'sandbox';
    this.client = new TZeroClient(credentials, environment);
  }

  // ==================== Investor Onboarding ====================

  /**
   * Onboard a new investor to tZERO
   * Creates investor in tZERO and syncs with our database
   */
  async onboardInvestor(userId: string): Promise<TZeroInvestor> {
    // Get user from our database
    const user = await prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new Error('User not found');
    }

    // Get latest KYC submission
    const kycData = await prisma.kYCSubmission.findFirst({
      where: { userId },
      orderBy: { submittedAt: 'desc' },
    });

    // Create investor in tZERO
    const tzeroInvestor = await this.client.createInvestor({
      email: user.email,
      firstName: user.firstName || '',
      lastName: user.lastName || '',
      phone: user.phone || undefined,
      dateOfBirth: kycData?.dateOfBirth?.toISOString(),
      address: {
        street1: kycData?.address || '',
        city: kycData?.city || '',
        state: '', // Not in our KYC schema
        postalCode: kycData?.postalCode || '',
        country: kycData?.country || 'US',
      },
      investorType: TZERO_CONFIG.investorTypes.INDIVIDUAL,
      externalId: userId,
    });

    // Store tZERO investor ID in our database
    await prisma.user.update({
      where: { id: userId },
      data: {
        tzeroInvestorId: tzeroInvestor.id,
        tzeroOnboardedAt: new Date(),
      },
    });

    return tzeroInvestor;
  }

  /**
   * Initiate KYC verification through tZERO
   */
  async initiateKYCVerification(
    userId: string,
    kycLevel: string = TZERO_CONFIG.kycLevels.STANDARD,
    documents?: {
      idFront?: string;
      idBack?: string;
      selfie?: string;
      proofOfAddress?: string;
    }
  ): Promise<any> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user?.tzeroInvestorId) {
      throw new Error('User not onboarded to tZERO');
    }

    const result = await this.client.initiateKYC(user.tzeroInvestorId, {
      kycLevel,
      documents,
    });

    // Update KYC status in our database
    await prisma.kYCSubmission.updateMany({
      where: { userId },
      data: {
        status: 'PENDING',
      },
    });

    return result;
  }

  /**
   * Sync KYC status from tZERO
   */
  async syncKYCStatus(userId: string): Promise<any> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user?.tzeroInvestorId) {
      throw new Error('User not onboarded to tZERO');
    }

    const kycStatus = await this.client.getKYCStatus(user.tzeroInvestorId);
    const amlStatus = await this.client.checkAML(user.tzeroInvestorId);
    const accreditationStatus = await this.client.getAccreditationStatus(user.tzeroInvestorId);

    // Map tZERO status to our status
    let status: 'PENDING' | 'APPROVED' | 'REJECTED' = 'PENDING';
    if (kycStatus.status === 'approved' && amlStatus.status === 'cleared') {
      status = 'APPROVED';
    } else if (kycStatus.status === 'rejected' || amlStatus.status === 'blocked') {
      status = 'REJECTED';
    }

    // Update our database
    await prisma.kYCSubmission.updateMany({
      where: { userId },
      data: {
        status,
      },
    });

    // Update user verification status if accredited
    if (accreditationStatus.status === 'verified') {
      await prisma.user.update({
        where: { id: userId },
        data: {
          isVerified: true,
        },
      });
    }

    return {
      kyc: kycStatus,
      aml: amlStatus,
      accreditation: accreditationStatus,
    };
  }

  // ==================== Token Issuance ====================

  /**
   * Create a new token offering on tZERO
   */
  async createTokenOffering(data: {
    projectId: string;
    name: string;
    symbol: string;
    description: string;
    offeringType: string;
    totalShares: number;
    pricePerShare: number;
    minInvestment: number;
    maxInvestment?: number;
    startDate: Date;
    endDate?: Date;
    accreditedOnly: boolean;
    maxInvestors?: number;
    blockedCountries?: string[];
    lockupPeriodDays?: number;
  }): Promise<TZeroOffering> {
    // Create offering in tZERO
    const offering = await this.client.createOffering({
      name: data.name,
      symbol: data.symbol,
      description: data.description,
      offeringType: data.offeringType,
      totalShares: data.totalShares,
      pricePerShare: data.pricePerShare,
      minInvestment: data.minInvestment,
      maxInvestment: data.maxInvestment,
      startDate: data.startDate.toISOString(),
      endDate: data.endDate?.toISOString(),
      compliance: {
        accreditedOnly: data.accreditedOnly,
        maxInvestors: data.maxInvestors,
        blockedCountries: data.blockedCountries,
        lockupPeriod: data.lockupPeriodDays,
      },
    });

    // Store tZERO offering ID in our project
    await prisma.project.update({
      where: { id: data.projectId },
      data: {
        tzeroOfferingId: offering.id,
        tzeroOfferingStatus: offering.status,
        tokenSymbol: data.symbol,
      },
    });

    return offering;
  }

  /**
   * Submit offering for tZERO review
   */
  async submitOfferingForReview(projectId: string): Promise<any> {
    const project = await prisma.project.findUnique({
      where: { id: projectId },
    });

    if (!project?.tzeroOfferingId) {
      throw new Error('Project not linked to tZERO offering');
    }

    const result = await this.client.submitOfferingForReview(project.tzeroOfferingId);

    await prisma.project.update({
      where: { id: projectId },
      data: {
        tzeroOfferingStatus: result.status,
      },
    });

    return result;
  }

  /**
   * Issue tokens to an investor (after investment)
   */
  async issueTokensToInvestor(data: {
    projectId: string;
    userId: string;
    quantity: number;
    pricePerToken: number;
    investmentId: string;
  }): Promise<any> {
    const [project, user] = await Promise.all([
      prisma.project.findUnique({ where: { id: data.projectId } }),
      prisma.user.findUnique({ where: { id: data.userId } }),
    ]);

    if (!project?.tzeroOfferingId) {
      throw new Error('Project not linked to tZERO offering');
    }

    if (!user?.tzeroInvestorId) {
      throw new Error('User not onboarded to tZERO');
    }

    // Issue tokens through tZERO
    const result = await this.client.issueTokens(project.tzeroOfferingId, {
      investorId: user.tzeroInvestorId,
      quantity: data.quantity,
      price: data.pricePerToken,
    });

    // Update investment record
    await prisma.investment.update({
      where: { id: data.investmentId },
      data: {
        txHash: result.transactionId,
        tokensIssued: true,
        issuedAt: new Date(),
      },
    });

    return result;
  }

  // ==================== Trading ====================

  /**
   * Place a trade order
   * In development mode, creates order directly in local database
   */
  async placeOrder(data: {
    userId: string;
    symbol: string;
    side: 'buy' | 'sell';
    type: string;
    quantity: number;
    price?: number;
    stopPrice?: number;
    timeInForce: string;
  }): Promise<TZeroOrder> {
    const user = await prisma.user.findUnique({
      where: { id: data.userId },
    });

    if (!user) {
      throw new Error('User not found');
    }

    // Map order type string to enum
    const orderTypeMap: Record<string, OrderType> = {
      'limit': OrderType.LIMIT,
      'market': OrderType.MARKET,
      'stop': OrderType.STOP,
      'stop_limit': OrderType.STOP_LIMIT,
    };

    // In development mode, skip tZERO API and create order locally
    if (process.env.NODE_ENV === 'development' || !user.tzeroInvestorId) {
      const localOrderId = `local-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

      // Store order in our database
      const dbOrder = await prisma.order.create({
        data: {
          userId: data.userId,
          tzeroOrderId: localOrderId,
          symbol: data.symbol,
          side: data.side === 'buy' ? OrderSide.BUY : OrderSide.SELL,
          orderType: orderTypeMap[data.type.toLowerCase()] || OrderType.LIMIT,
          quantity: data.quantity,
          price: data.price,
          status: OrderStatus.OPEN,
          remainingQty: data.quantity,
          filledQuantity: 0,
          timeInForce: data.timeInForce,
        },
      });

      return {
        id: dbOrder.id,
        investorId: data.userId,
        symbol: data.symbol,
        side: data.side,
        type: data.type,
        quantity: data.quantity,
        price: data.price,
        status: 'open',
        createdAt: dbOrder.createdAt.toISOString(),
      } as TZeroOrder;
    }

    // Production mode - use tZERO API
    const order = await this.client.createOrder({
      investorId: user.tzeroInvestorId,
      symbol: data.symbol,
      side: data.side,
      type: data.type,
      quantity: data.quantity,
      price: data.price,
      stopPrice: data.stopPrice,
      timeInForce: data.timeInForce,
    });

    // Store order in our database
    await prisma.order.create({
      data: {
        userId: data.userId,
        tzeroOrderId: order.id,
        symbol: data.symbol,
        side: data.side === 'buy' ? OrderSide.BUY : OrderSide.SELL,
        orderType: orderTypeMap[data.type.toLowerCase()] || OrderType.LIMIT,
        quantity: data.quantity,
        price: data.price,
        status: OrderStatus.PENDING,
        remainingQty: data.quantity,
        filledQuantity: 0,
        timeInForce: data.timeInForce,
      },
    });

    return order;
  }

  /**
   * Cancel an order
   */
  async cancelOrder(orderId: string, userId: string): Promise<any> {
    const order = await prisma.order.findFirst({
      where: { id: orderId, userId },
    });

    if (!order?.tzeroOrderId) {
      throw new Error('Order not found');
    }

    const result = await this.client.cancelOrder(order.tzeroOrderId);

    await prisma.order.update({
      where: { id: orderId },
      data: { status: OrderStatus.CANCELLED },
    });

    return result;
  }

  /**
   * Get order book for a token (CACHED)
   * In development mode, returns data from local database
   * In production, calls tZERO API
   */
  async getOrderBook(symbol: string): Promise<any> {
    const cacheKey = cacheService.buildKey(CACHE_KEYS.ORDER_BOOK, symbol);

    return cacheService.getOrSet(
      cacheKey,
      async () => {
        // In development/sandbox, return local order book from database
        if (process.env.NODE_ENV !== 'production' || !process.env.TZERO_API_KEY) {
          return this.getLocalOrderBook(symbol);
        }
        return this.client.getOrderBook(symbol);
      },
      CACHE_TTL.ORDER_BOOK
    );
  }

  /**
   * Get order book from local database (for development/demo)
   * Optimized: parallel queries, limited results, only needed fields
   */
  private async getLocalOrderBook(symbol: string): Promise<{
    symbol: string;
    bids: Array<{ price: string; quantity: string; orders: number }>;
    asks: Array<{ price: string; quantity: string; orders: number }>;
    timestamp: string;
  }> {
    // Run both queries in parallel with limits and select only needed fields
    const [buyOrders, sellOrders] = await Promise.all([
      // Get open BUY orders (bids) - highest price first, limit to 100
      prisma.order.findMany({
        where: {
          symbol,
          side: OrderSide.BUY,
          status: { in: [OrderStatus.OPEN, OrderStatus.PARTIALLY_FILLED] },
        },
        orderBy: { price: 'desc' },
        take: 100,
        select: {
          price: true,
          remainingQty: true,
        },
      }),
      // Get open SELL orders (asks) - lowest price first, limit to 100
      prisma.order.findMany({
        where: {
          symbol,
          side: OrderSide.SELL,
          status: { in: [OrderStatus.OPEN, OrderStatus.PARTIALLY_FILLED] },
        },
        orderBy: { price: 'asc' },
        take: 100,
        select: {
          price: true,
          remainingQty: true,
        },
      }),
    ]);

    // Aggregate bids by price level
    const bidMap = new Map<string, { quantity: number; orders: number }>();
    for (const order of buyOrders) {
      const priceKey = order.price?.toString() || '0';
      const existing = bidMap.get(priceKey) || { quantity: 0, orders: 0 };
      existing.quantity += Number(order.remainingQty);
      existing.orders += 1;
      bidMap.set(priceKey, existing);
    }

    // Aggregate asks by price level
    const askMap = new Map<string, { quantity: number; orders: number }>();
    for (const order of sellOrders) {
      const priceKey = order.price?.toString() || '0';
      const existing = askMap.get(priceKey) || { quantity: 0, orders: 0 };
      existing.quantity += Number(order.remainingQty);
      existing.orders += 1;
      askMap.set(priceKey, existing);
    }

    // Convert to array format (already sorted from DB, just slice to top 20 price levels)
    const bids = Array.from(bidMap.entries())
      .map(([price, data]) => ({
        price,
        quantity: data.quantity.toString(),
        orders: data.orders,
      }))
      .sort((a, b) => parseFloat(b.price) - parseFloat(a.price))
      .slice(0, 20);

    const asks = Array.from(askMap.entries())
      .map(([price, data]) => ({
        price,
        quantity: data.quantity.toString(),
        orders: data.orders,
      }))
      .sort((a, b) => parseFloat(a.price) - parseFloat(b.price))
      .slice(0, 20);

    return {
      symbol,
      bids,
      asks,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Get user's orders
   * In development mode, returns data from local database
   */
  async getUserOrders(userId: string, status?: string): Promise<any[]> {
    // In development/sandbox, return local orders from database
    if (process.env.NODE_ENV !== 'production' || !process.env.TZERO_API_KEY) {
      return this.getLocalUserOrders(userId, status);
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user?.tzeroInvestorId) {
      throw new Error('User not onboarded to tZERO');
    }

    return this.client.listOrders({
      investorId: user.tzeroInvestorId,
      status,
    });
  }

  /**
   * Get user's orders from local database (for development/demo)
   */
  private async getLocalUserOrders(userId: string, status?: string): Promise<any[]> {
    const whereClause: any = { userId };

    if (status) {
      whereClause.status = status;
    }

    const orders = await prisma.order.findMany({
      where: whereClause,
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    return orders.map((order) => ({
      id: order.id,
      symbol: order.symbol,
      side: order.side,
      orderType: order.orderType,
      status: order.status,
      quantity: String(order.quantity),
      filledQuantity: String(order.filledQuantity),
      remainingQuantity: String(order.remainingQty),
      price: order.price ? String(order.price) : null,
      avgFillPrice: order.avgFillPrice ? String(order.avgFillPrice) : null,
      timeInForce: order.timeInForce,
      createdAt: order.createdAt.toISOString(),
      updatedAt: order.updatedAt.toISOString(),
      filledAt: order.filledAt?.toISOString() || null,
    }));
  }

  /**
   * Get user's trades from local database (for development/demo)
   */
  async getUserTrades(userId: string, symbol?: string): Promise<any[]> {
    // In development/sandbox, return local trades from database
    if (process.env.NODE_ENV !== 'production' || !process.env.TZERO_API_KEY) {
      return this.getLocalUserTrades(userId, symbol);
    }

    // In production, this would call tZERO API
    return [];
  }

  /**
   * Get user's trades from local database
   */
  private async getLocalUserTrades(userId: string, symbol?: string): Promise<any[]> {
    const whereClause: any = { userId };

    if (symbol) {
      whereClause.symbol = symbol;
    }

    const trades = await prisma.trade.findMany({
      where: whereClause,
      orderBy: { executedAt: 'desc' },
      take: 50,
    });

    return trades.map((trade) => ({
      id: trade.id,
      orderId: trade.orderId,
      symbol: trade.symbol,
      side: trade.side,
      quantity: String(trade.quantity),
      price: String(trade.price),
      totalValue: String(trade.totalValue),
      fee: String(trade.fee),
      feeToken: trade.feeToken,
      isSettled: trade.isSettled,
      settlementDate: trade.settlementDate?.toISOString() || null,
      executedAt: trade.executedAt.toISOString(),
    }));
  }

  // ==================== Market Data ====================

  /**
   * Get market data for a token (CACHED)
   * In development mode, returns data from local database
   * In production, calls tZERO API
   */
  async getMarketData(symbol: string): Promise<TZeroMarketData> {
    const cacheKey = cacheService.buildKey(CACHE_KEYS.MARKET_DATA, symbol);

    return cacheService.getOrSet(
      cacheKey,
      async () => {
        // In development/sandbox, return local market data
        if (process.env.NODE_ENV !== 'production' || !process.env.TZERO_API_KEY) {
          return this.getLocalMarketData(symbol);
        }
        return this.client.getTicker(symbol);
      },
      CACHE_TTL.MARKET_DATA
    );
  }

  /**
   * Get market data from local database (for development/demo)
   * Optimized: reduced queries, select only needed fields
   */
  private async getLocalMarketData(symbol: string): Promise<TZeroMarketData> {
    const now = new Date();
    const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    // Run all queries in parallel for better performance
    const [recentTrades, bestBidOrder, bestAskOrder] = await Promise.all([
      // Get recent trades (reduced from 100 to 50, only needed fields)
      prisma.trade.findMany({
        where: { symbol },
        orderBy: { executedAt: 'desc' },
        take: 50,
        select: {
          price: true,
          quantity: true,
          executedAt: true,
        },
      }),
      // Get best bid directly (instead of full order book)
      prisma.order.findFirst({
        where: {
          symbol,
          side: OrderSide.BUY,
          status: { in: [OrderStatus.OPEN, OrderStatus.PARTIALLY_FILLED] },
        },
        orderBy: { price: 'desc' },
        select: { price: true, remainingQty: true },
      }),
      // Get best ask directly (instead of full order book)
      prisma.order.findFirst({
        where: {
          symbol,
          side: OrderSide.SELL,
          status: { in: [OrderStatus.OPEN, OrderStatus.PARTIALLY_FILLED] },
        },
        orderBy: { price: 'asc' },
        select: { price: true, remainingQty: true },
      }),
    ]);

    // Filter 24h trades in memory (more efficient than separate query)
    const trades24h = recentTrades.filter(
      (t) => new Date(t.executedAt) >= oneDayAgo
    );

    // Calculate stats
    const lastPrice = recentTrades[0]?.price || 1.34;
    const firstPrice24h = trades24h[trades24h.length - 1]?.price || lastPrice;

    // Calculate high/low/volume in single pass
    let high24h = Number(lastPrice) * 1.02;
    let low24h = Number(lastPrice) * 0.98;
    let volume24h = 0;

    if (trades24h.length > 0) {
      high24h = Number(lastPrice);
      low24h = Number(lastPrice);
      for (const t of trades24h) {
        const price = Number(t.price);
        if (price > high24h) high24h = price;
        if (price < low24h) low24h = price;
        volume24h += Number(t.quantity);
      }
    }

    const change24h = Number(lastPrice) - Number(firstPrice24h);
    const changePercent24h = Number(firstPrice24h) > 0
      ? (change24h / Number(firstPrice24h)) * 100
      : 0;

    // Get best bid/ask from direct queries
    const bestBid = bestBidOrder?.price?.toString() || String(Number(lastPrice) * 0.99);
    const bestAsk = bestAskOrder?.price?.toString() || String(Number(lastPrice) * 1.01);
    const bidSize = bestBidOrder?.remainingQty?.toString() || '0';
    const askSize = bestAskOrder?.remainingQty?.toString() || '0';

    return {
      symbol,
      lastPrice: Number(lastPrice),
      bid: parseFloat(bestBid),
      ask: parseFloat(bestAsk),
      bidSize: parseFloat(bidSize),
      askSize: parseFloat(askSize),
      volume24h: volume24h || 15000,
      high24h,
      low24h,
      change24h: change24h || 0.02,
      changePercent24h: changePercent24h || 1.5,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Get price history (OHLCV)
   */
  async getPriceHistory(
    symbol: string,
    interval: '1m' | '5m' | '15m' | '1h' | '4h' | '1d' | '1w' = '1d',
    limit: number = 100
  ): Promise<any[]> {
    return this.client.getOHLCV(symbol, { interval, limit });
  }

  /**
   * Get best bid/offer
   */
  async getBestBidOffer(symbol: string): Promise<any> {
    return this.client.getBestBidOffer(symbol);
  }

  /**
   * Get recent trades
   */
  async getRecentTrades(symbol: string, limit: number = 50): Promise<any[]> {
    return this.client.getTrades(symbol, { limit });
  }

  // ==================== Compliance ====================

  /**
   * Check if a transfer is compliant
   */
  async checkTransferCompliance(data: {
    projectId: string;
    fromUserId: string;
    toUserId: string;
    amount: number;
  }): Promise<{ compliant: boolean; reason?: string }> {
    const [project, fromUser, toUser] = await Promise.all([
      prisma.project.findUnique({ where: { id: data.projectId } }),
      prisma.user.findUnique({ where: { id: data.fromUserId } }),
      prisma.user.findUnique({ where: { id: data.toUserId } }),
    ]);

    if (!project?.tzeroOfferingId || !fromUser?.tzeroInvestorId || !toUser?.tzeroInvestorId) {
      throw new Error('Missing tZERO integration data');
    }

    const result = await this.client.checkTransferCompliance({
      tokenId: project.tzeroOfferingId,
      fromId: fromUser.tzeroInvestorId,
      toId: toUser.tzeroInvestorId,
      amount: data.amount,
    });

    return {
      compliant: result.compliant,
      reason: result.reason,
    };
  }

  // ==================== Dividends ====================

  /**
   * Declare a dividend distribution
   */
  async declareDividend(data: {
    projectId: string;
    totalAmount: number;
    paymentToken: string;
    recordDate: Date;
    paymentDate: Date;
    description: string;
  }): Promise<any> {
    const project = await prisma.project.findUnique({
      where: { id: data.projectId },
    });

    if (!project?.tzeroOfferingId) {
      throw new Error('Project not linked to tZERO offering');
    }

    const dividend = await this.client.declareDividend({
      tokenId: project.tzeroOfferingId,
      totalAmount: data.totalAmount,
      paymentToken: data.paymentToken,
      recordDate: data.recordDate.toISOString(),
      paymentDate: data.paymentDate.toISOString(),
      description: data.description,
    });

    // Store dividend in our database
    await prisma.dividend.create({
      data: {
        projectId: data.projectId,
        tzeroDividendId: dividend.id,
        symbol: project.tokenSymbol || project.code || 'UNKNOWN',
        totalAmount: data.totalAmount,
        amountPerToken: data.totalAmount / 1000000, // Estimated tokens
        paymentToken: data.paymentToken,
        recordDate: data.recordDate,
        paymentDate: data.paymentDate,
        description: data.description,
        status: dividend.status,
      },
    });

    return dividend;
  }

  /**
   * Process dividend distribution
   */
  async processDividendDistribution(dividendId: string): Promise<any> {
    const dividend = await prisma.dividend.findUnique({
      where: { id: dividendId },
    });

    if (!dividend?.tzeroDividendId) {
      throw new Error('Dividend not found');
    }

    const result = await this.client.processDistribution(dividend.tzeroDividendId);

    await prisma.dividend.update({
      where: { id: dividendId },
      data: {
        status: result.status,
      },
    });

    return result;
  }

  // ==================== Token Operations ====================

  /**
   * Get token balance for a user
   */
  async getUserTokenBalance(userId: string, projectId: string): Promise<any> {
    const [user, project] = await Promise.all([
      prisma.user.findUnique({ where: { id: userId } }),
      prisma.project.findUnique({ where: { id: projectId } }),
    ]);

    if (!user?.tzeroInvestorId || !project?.tzeroOfferingId) {
      throw new Error('Missing tZERO integration data');
    }

    return this.client.getTokenBalance(project.tzeroOfferingId, user.tzeroInvestorId);
  }

  /**
   * Freeze user's tokens (for compliance)
   */
  async freezeUserTokens(data: {
    userId: string;
    projectId: string;
    amount?: number;
    reason: string;
  }): Promise<any> {
    const [user, project] = await Promise.all([
      prisma.user.findUnique({ where: { id: data.userId } }),
      prisma.project.findUnique({ where: { id: data.projectId } }),
    ]);

    if (!user?.tzeroInvestorId || !project?.tzeroOfferingId) {
      throw new Error('Missing tZERO integration data');
    }

    return this.client.freezeTokens(project.tzeroOfferingId, {
      holderId: user.tzeroInvestorId,
      amount: data.amount,
      reason: data.reason,
    });
  }

  /**
   * Unfreeze user's tokens
   */
  async unfreezeUserTokens(data: {
    userId: string;
    projectId: string;
    amount?: number;
    reason: string;
  }): Promise<any> {
    const [user, project] = await Promise.all([
      prisma.user.findUnique({ where: { id: data.userId } }),
      prisma.project.findUnique({ where: { id: data.projectId } }),
    ]);

    if (!user?.tzeroInvestorId || !project?.tzeroOfferingId) {
      throw new Error('Missing tZERO integration data');
    }

    return this.client.unfreezeTokens(project.tzeroOfferingId, {
      holderId: user.tzeroInvestorId,
      amount: data.amount,
      reason: data.reason,
    });
  }

  // ==================== Transfer Agent Services ====================

  /**
   * Execute a transfer between two investors with full compliance checks
   * Acts as a digital transfer agent managing token transfers
   */
  async executeTransfer(data: {
    fromUserId: string;
    toUserId: string;
    projectId: string;
    amount: number;
    transferType: 'STANDARD' | 'GIFT' | 'INHERITANCE' | 'COURT_ORDER' | 'REGULATORY';
    reason?: string;
  }): Promise<any> {
    const [fromUser, toUser, project] = await Promise.all([
      prisma.user.findUnique({ where: { id: data.fromUserId } }),
      prisma.user.findUnique({ where: { id: data.toUserId } }),
      prisma.project.findUnique({ where: { id: data.projectId } }),
    ]);

    if (!fromUser?.tzeroInvestorId || !toUser?.tzeroInvestorId || !project?.tzeroOfferingId) {
      throw new Error('Missing tZERO integration data');
    }

    // Check compliance before transfer
    const complianceCheck = await this.checkTransferCompliance({
      fromUserId: data.fromUserId,
      toUserId: data.toUserId,
      projectId: data.projectId,
      amount: data.amount,
    });

    if (!complianceCheck.compliant) {
      throw new Error(`Transfer blocked: ${complianceCheck.reason}`);
    }

    // Execute the transfer through tZERO
    const transferResult = await this.client.transferTokens(project.tzeroOfferingId, {
      fromId: fromUser.tzeroInvestorId,
      toId: toUser.tzeroInvestorId,
      amount: data.amount,
      reason: data.reason,
    });

    return transferResult;
  }

  /**
   * Get transfer history for a user or project
   */
  async getTransferHistory(params: {
    userId?: string;
    projectId?: string;
    startDate?: Date;
    endDate?: Date;
    page?: number;
    limit?: number;
  }): Promise<any> {
    const { userId, projectId, startDate, endDate, page = 1, limit = 20 } = params;

    const where: any = {
      type: { in: ['TRANSFER_IN', 'TRANSFER_OUT'] },
    };

    if (userId) where.userId = userId;
    if (projectId) where.projectId = projectId;
    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt.gte = startDate;
      if (endDate) where.createdAt.lte = endDate;
    }

    const [transfers, total] = await Promise.all([
      prisma.tokenTransaction.findMany({
        where,
        include: {
          user: { select: { id: true, email: true, firstName: true, lastName: true } },
          project: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.tokenTransaction.count({ where }),
    ]);

    return {
      transfers,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  // ==================== Custody Solution ====================

  /**
   * Create custody account for a user
   */
  async createCustodyAccount(userId: string): Promise<any> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) throw new Error('User not found');
    if (!user.tzeroInvestorId) throw new Error('User not onboarded to tZERO');

    // Create custody account through tZERO
    const custodyAccount = await this.client.createCustodyAccount({
      investorId: user.tzeroInvestorId,
      accountType: 'INDIVIDUAL',
    });

    return custodyAccount;
  }

  /**
   * Get custody account details and holdings
   */
  async getCustodyAccountDetails(userId: string): Promise<any> {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user?.tzeroInvestorId) {
      throw new Error('No tZERO investor ID found');
    }

    // Get custody info from tZERO
    const accountDetails = await this.client.getCustodyAccount(user.tzeroInvestorId);
    const holdings = await this.client.getCustodyHoldings(user.tzeroInvestorId);

    return {
      account: accountDetails,
      holdings: holdings,
      totalValue: Array.isArray(holdings)
        ? holdings.reduce((sum: number, h: any) => sum + (h.marketValue || 0), 0)
        : 0,
    };
  }

  /**
   * Initiate deposit to custody account
   */
  async initiateCustodyDeposit(data: {
    userId: string;
    amount: number;
    currency: string;
    method: 'WIRE' | 'ACH';
  }): Promise<any> {
    const user = await prisma.user.findUnique({ where: { id: data.userId } });
    if (!user?.tzeroInvestorId) {
      throw new Error('User not onboarded to tZERO');
    }

    const deposit = await this.client.initiateCustodyDeposit({
      accountId: user.tzeroInvestorId,
      amount: data.amount,
      currency: data.currency,
      method: data.method,
    });

    return deposit;
  }

  /**
   * Initiate withdrawal from custody account
   */
  async initiateCustodyWithdrawal(data: {
    userId: string;
    amount: number;
    currency: string;
    method: 'WIRE' | 'ACH';
    bankDetails: {
      bankName: string;
      accountNumber: string;
      routingNumber: string;
      accountType: 'CHECKING' | 'SAVINGS';
    };
  }): Promise<any> {
    const user = await prisma.user.findUnique({
      where: { id: data.userId },
      include: { wallet: true },
    });

    if (!user?.tzeroInvestorId) {
      throw new Error('User not onboarded to tZERO');
    }

    // Check withdrawal limits
    const dailyLimit = Number(user.wallet?.dailyWithdrawLimit) || 50000;
    if (data.amount > dailyLimit) {
      throw new Error(`Withdrawal would exceed daily limit of $${dailyLimit}`);
    }

    const withdrawal = await this.client.initiateCustodyWithdrawal({
      accountId: user.tzeroInvestorId,
      amount: data.amount,
      currency: data.currency,
      method: data.method,
      bankDetails: data.bankDetails,
    });

    return withdrawal;
  }

  // ==================== Broker-Dealer Integration ====================

  /**
   * Verify accredited investor status (Reg D 506(c) requirement)
   */
  async verifyAccreditedInvestor(userId: string, method: 'INCOME' | 'NET_WORTH' | 'PROFESSIONAL'): Promise<any> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user?.tzeroInvestorId) {
      throw new Error('User not onboarded to tZERO');
    }

    // Submit accreditation verification request to tZERO
    const verification = await this.client.submitAccreditationVerification({
      investorId: user.tzeroInvestorId,
      method,
    });

    return verification;
  }

  /**
   * Get accreditation status for a user
   */
  async getAccreditationStatus(userId: string): Promise<any> {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user?.tzeroInvestorId) {
      return { status: 'NOT_VERIFIED', verified: false };
    }

    const tzeroStatus = await this.client.getAccreditationStatus(user.tzeroInvestorId);

    return {
      status: tzeroStatus.status,
      verified: tzeroStatus.status === 'VERIFIED',
      expiresAt: tzeroStatus.expiresAt,
      method: tzeroStatus.method,
    };
  }

  /**
   * Check if user can invest in a Reg D 506(c) offering
   */
  async checkRegD506cEligibility(userId: string, projectId: string): Promise<{
    eligible: boolean;
    reason?: string;
    requirements?: string[];
  }> {
    const [user, project, accreditation] = await Promise.all([
      prisma.user.findUnique({ where: { id: userId } }),
      prisma.project.findUnique({ where: { id: projectId } }),
      this.getAccreditationStatus(userId),
    ]);

    if (!user) return { eligible: false, reason: 'User not found' };
    if (!project) return { eligible: false, reason: 'Project not found' };

    const requirements: string[] = [];

    // Check KYC status
    if (!user.isVerified) {
      requirements.push('Complete KYC verification');
    }

    // Check accreditation
    if (!accreditation.verified) {
      requirements.push('Verify accredited investor status');
    } else if (accreditation.expiresAt && new Date(accreditation.expiresAt) < new Date()) {
      requirements.push('Renew accredited investor verification (expired)');
    }

    if (requirements.length > 0) {
      return {
        eligible: false,
        reason: 'Missing requirements for Reg D 506(c) investment',
        requirements,
      };
    }

    return { eligible: true };
  }

  /**
   * Generate Form D filing data for an offering
   */
  async generateFormDData(projectId: string): Promise<any> {
    const project = await prisma.project.findUnique({
      where: { id: projectId },
    });

    if (!project) throw new Error('Project not found');

    return {
      offeringName: project.name,
      totalOffering: project.totalSupply,
      offeringStartDate: project.createdAt,
      industryGroup: 'Real Estate',
      issuerInfo: {
        name: 'AVRXchange Inc.',
      },
      generatedAt: new Date(),
    };
  }
}

// Export singleton instance
export const tzeroService = new TZeroService();
export default TZeroService;
