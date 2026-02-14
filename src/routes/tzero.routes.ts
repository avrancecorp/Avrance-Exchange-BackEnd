/**
 * tZERO API Routes
 *
 * Endpoints for tZERO integration:
 * - Investor onboarding & KYC
 * - Trading operations
 * - Market data
 * - Webhooks
 */

import { Router, Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { tzeroService, tzeroWebhookHandler, TZERO_CONFIG } from '../services/tzero/index.js';
import { authenticate, requireAdmin } from '../middlewares/index.js';
import { cacheService } from '../services/cache.service.js';

const prisma = new PrismaClient();

// Alias for route handlers
const authenticateToken = authenticate;

const router = Router();

// ==================== Investor/KYC Routes ====================

/**
 * GET /api/tzero/status
 * Get current user's tZERO onboarding status
 */
router.get('/status', authenticateToken, async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.userId;

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        tzeroInvestorId: true,
        tzeroOnboardedAt: true,
        isVerified: true,
      },
    });

    if (!user) {
      res.status(404).json({ success: false, error: 'User not found' });
      return;
    }

    const isOnboarded = !!user.tzeroInvestorId;

    // Get latest KYC submission status
    let kycStatus: 'NONE' | 'PENDING' | 'APPROVED' | 'REJECTED' = 'NONE';
    const latestKyc = await prisma.kYCSubmission.findFirst({
      where: { userId },
      orderBy: { submittedAt: 'desc' },
      select: { status: true },
    });

    if (latestKyc) {
      kycStatus = latestKyc.status as 'PENDING' | 'APPROVED' | 'REJECTED';
    }

    res.json({
      success: true,
      data: {
        isOnboarded,
        tzeroInvestorId: user.tzeroInvestorId || undefined,
        onboardedAt: user.tzeroOnboardedAt?.toISOString() || undefined,
        kycStatus,
        accreditationStatus: 'NONE',
      },
    });
  } catch (error) {
    console.error('tZERO status error:', error);
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

/**
 * POST /api/tzero/onboard
 * Onboard current user to tZERO
 */
router.post('/onboard', authenticateToken, async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.userId;
    const investor = await tzeroService.onboardInvestor(userId);

    res.json({
      success: true,
      data: {
        investorId: investor.id,
        status: investor.kycStatus,
      },
    });
  } catch (error) {
    console.error('tZERO onboard error:', error);
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

/**
 * POST /api/tzero/kyc/initiate
 * Initiate KYC verification
 */
router.post('/kyc/initiate', authenticateToken, async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.userId;
    const { kycLevel, documents } = req.body;

    const result = await tzeroService.initiateKYCVerification(userId, kycLevel, documents);

    res.json({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error('tZERO KYC initiate error:', error);
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

/**
 * GET /api/tzero/kyc/status
 * Get KYC status for current user
 */
router.get('/kyc/status', authenticateToken, async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.userId;
    const status = await tzeroService.syncKYCStatus(userId);

    res.json({
      success: true,
      data: status,
    });
  } catch (error) {
    console.error('tZERO KYC status error:', error);
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

// ==================== Trading Routes ====================

/**
 * POST /api/tzero/orders
 * Place a new order
 */
router.post('/orders', authenticateToken, async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.userId;
    const { symbol, side, type, quantity, price, stopPrice, timeInForce } = req.body;

    const order = await tzeroService.placeOrder({
      userId,
      symbol,
      side,
      type: type || TZERO_CONFIG.orderTypes.LIMIT,
      quantity,
      price,
      stopPrice,
      timeInForce: timeInForce || TZERO_CONFIG.timeInForce.GTC,
    });

    // Invalidate caches after placing order
    await Promise.all([
      cacheService.invalidateUserCache(userId),
      cacheService.invalidateMarketCache(symbol),
    ]);

    res.json({
      success: true,
      data: order,
    });
  } catch (error) {
    console.error('tZERO place order error:', error);
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

/**
 * DELETE /api/tzero/orders/:orderId
 * Cancel an order
 */
router.delete('/orders/:orderId', authenticateToken, async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.userId;
    const { orderId } = req.params;

    const result = await tzeroService.cancelOrder(orderId, userId);

    // Invalidate user cache after cancelling order
    await cacheService.invalidateUserCache(userId);

    res.json({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error('tZERO cancel order error:', error);
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

/**
 * GET /api/tzero/orders
 * Get user's orders
 */
router.get('/orders', authenticateToken, async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.userId;
    const { status, symbol, limit } = req.query;

    const orders = await tzeroService.getUserOrders(userId, status as string);

    // Filter by symbol if provided
    let filteredOrders = orders;
    if (symbol) {
      filteredOrders = orders.filter((o: any) => o.symbol === symbol);
    }

    // Limit results if specified
    if (limit) {
      filteredOrders = filteredOrders.slice(0, parseInt(limit as string));
    }

    res.json({
      success: true,
      data: {
        orders: filteredOrders,
        total: filteredOrders.length,
      },
    });
  } catch (error) {
    console.error('tZERO get orders error:', error);
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

/**
 * GET /api/tzero/trades
 * Get user's trade history
 */
router.get('/trades', authenticateToken, async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.userId;
    const { symbol, limit } = req.query;

    const trades = await tzeroService.getUserTrades(userId, symbol as string);

    // Limit results if specified
    let limitedTrades = trades;
    if (limit) {
      limitedTrades = trades.slice(0, parseInt(limit as string));
    }

    res.json({
      success: true,
      data: {
        trades: limitedTrades,
        total: limitedTrades.length,
      },
    });
  } catch (error) {
    console.error('tZERO get trades error:', error);
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

// ==================== Market Data Routes ====================

/**
 * GET /api/tzero/market/:symbol
 * Get market data for a symbol
 */
router.get('/market/:symbol', async (req: Request, res: Response) => {
  try {
    const { symbol } = req.params;
    const data = await tzeroService.getMarketData(symbol);

    res.json({
      success: true,
      data,
    });
  } catch (error) {
    console.error('tZERO market data error:', error);
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

/**
 * GET /api/tzero/market/:symbol/ticker
 * Get ticker data for a symbol (alias for market data)
 */
router.get('/market/:symbol/ticker', async (req: Request, res: Response) => {
  try {
    const { symbol } = req.params;
    const data = await tzeroService.getMarketData(symbol);

    // Transform to ticker format expected by frontend
    res.json({
      success: true,
      data: {
        symbol: data.symbol,
        lastPrice: String(data.lastPrice),
        change24h: String(data.change24h),
        changePercent24h: String(data.changePercent24h.toFixed(2)),
        high24h: String(data.high24h),
        low24h: String(data.low24h),
        volume24h: String(data.volume24h),
        bid: String(data.bid),
        ask: String(data.ask),
        timestamp: data.timestamp,
      },
    });
  } catch (error) {
    console.error('tZERO ticker error:', error);
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

/**
 * GET /api/tzero/market/:symbol/orderbook
 * Get order book for a symbol
 */
router.get('/market/:symbol/orderbook', async (req: Request, res: Response) => {
  try {
    const { symbol } = req.params;
    const orderBook = await tzeroService.getOrderBook(symbol);

    res.json({
      success: true,
      data: orderBook,
    });
  } catch (error) {
    console.error('tZERO order book error:', error);
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

/**
 * GET /api/tzero/market/:symbol/history
 * Get price history
 */
router.get('/market/:symbol/history', async (req: Request, res: Response) => {
  try {
    const { symbol } = req.params;
    const { interval, limit } = req.query;

    const history = await tzeroService.getPriceHistory(
      symbol,
      (interval as any) || '1d',
      parseInt(limit as string) || 100
    );

    res.json({
      success: true,
      data: history,
    });
  } catch (error) {
    console.error('tZERO price history error:', error);
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

/**
 * GET /api/tzero/market/:symbol/trades
 * Get recent trades
 */
router.get('/market/:symbol/trades', async (req: Request, res: Response) => {
  try {
    const { symbol } = req.params;
    const { limit } = req.query;

    const trades = await tzeroService.getRecentTrades(
      symbol,
      parseInt(limit as string) || 50
    );

    res.json({
      success: true,
      data: trades,
    });
  } catch (error) {
    console.error('tZERO trades error:', error);
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

/**
 * GET /api/tzero/market/:symbol/bbo
 * Get best bid/offer
 */
router.get('/market/:symbol/bbo', async (req: Request, res: Response) => {
  try {
    const { symbol } = req.params;
    const bbo = await tzeroService.getBestBidOffer(symbol);

    res.json({
      success: true,
      data: bbo,
    });
  } catch (error) {
    console.error('tZERO BBO error:', error);
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

// ==================== Token Balance Routes ====================

/**
 * GET /api/tzero/balance/:projectId
 * Get token balance for a project
 */
router.get('/balance/:projectId', authenticateToken, async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.userId;
    const { projectId } = req.params;

    const balance = await tzeroService.getUserTokenBalance(userId, projectId);

    res.json({
      success: true,
      data: balance,
    });
  } catch (error) {
    console.error('tZERO balance error:', error);
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

// ==================== Dividend Routes ====================

/**
 * GET /api/tzero/dividends
 * Get user's dividends and claimable amounts
 */
router.get('/dividends', authenticateToken, async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.userId;

    // Get all dividend payments for this user
    const payments = await prisma.dividendPayment.findMany({
      where: { userId },
      include: {
        dividend: {
          include: {
            project: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    // Transform to frontend format
    const dividends = payments.map((payment) => ({
      id: payment.id,
      dividendId: payment.dividendId,
      symbol: payment.dividend.symbol,
      projectName: payment.dividend.project?.name || payment.dividend.symbol,
      totalAmount: payment.dividend.totalAmount.toString(),
      amountPerToken: payment.dividend.amountPerToken.toString(),
      paymentToken: payment.dividend.paymentToken,
      declarationDate: payment.dividend.declarationDate.toISOString(),
      recordDate: payment.dividend.recordDate.toISOString(),
      paymentDate: payment.dividend.paymentDate.toISOString(),
      status: payment.dividend.status,
      claimableAmount: payment.amount.toString(),
      tokenBalance: payment.tokenBalance.toString(),
      isClaimed: payment.status === 'PAID',
      claimedAt: payment.paidAt?.toISOString() || null,
    }));

    // Calculate total claimable (unclaimed PAID dividends)
    const totalClaimable = payments
      .filter((p) => p.dividend.status === 'PAID' && p.status !== 'PAID')
      .reduce((sum, p) => sum + Number(p.amount), 0);

    res.json({
      success: true,
      data: {
        dividends,
        totalClaimable: totalClaimable.toFixed(2),
      },
    });
  } catch (error) {
    console.error('Get dividends error:', error);
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

/**
 * POST /api/tzero/dividends/:paymentId/claim
 * Claim a dividend payment
 */
router.post('/dividends/:paymentId/claim', authenticateToken, async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = (req as any).user.userId;
    const { paymentId } = req.params;

    // Find the payment
    const payment = await prisma.dividendPayment.findFirst({
      where: {
        id: paymentId,
        userId,
      },
      include: {
        dividend: true,
      },
    });

    if (!payment) {
      res.status(404).json({
        success: false,
        error: 'Dividend payment not found',
      });
      return;
    }

    if (payment.status === 'PAID') {
      res.status(400).json({
        success: false,
        error: 'Dividend already claimed',
      });
      return;
    }

    if (payment.dividend.status !== 'PAID') {
      res.status(400).json({
        success: false,
        error: 'Dividend not yet available for claiming',
      });
      return;
    }

    // Update payment to claimed
    const updatedPayment = await prisma.dividendPayment.update({
      where: { id: paymentId },
      data: {
        status: 'PAID',
        paidAt: new Date(),
        txHash: `0x${Date.now().toString(16)}${Math.random().toString(16).slice(2, 10)}`, // Demo tx hash
      },
    });

    // Update user's wallet balance (add dividend to available balance)
    await prisma.wallet.update({
      where: { userId },
      data: {
        availableBalance: {
          increment: Number(payment.amount),
        },
      },
    });

    // Create notification
    await prisma.notification.create({
      data: {
        userId,
        type: 'DIVIDEND_PAID',
        title: 'Dividend Claimed',
        message: `You claimed $${Number(payment.amount).toFixed(2)} ${payment.dividend.paymentToken} dividend`,
        actionUrl: '/dividends',
      },
    });

    res.json({
      success: true,
      data: {
        txHash: updatedPayment.txHash,
        amount: payment.amount.toString(),
        paymentToken: payment.paymentToken,
      },
    });
  } catch (error) {
    console.error('Claim dividend error:', error);
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

// ==================== Admin Routes ====================

/**
 * POST /api/tzero/admin/offering
 * Create a new token offering (Admin only)
 */
router.post('/admin/offering', authenticateToken, requireAdmin, async (req: Request, res: Response) => {
  try {
    const offering = await tzeroService.createTokenOffering(req.body);

    res.json({
      success: true,
      data: offering,
    });
  } catch (error) {
    console.error('tZERO create offering error:', error);
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

/**
 * POST /api/tzero/admin/offering/:projectId/submit
 * Submit offering for review (Admin only)
 */
router.post('/admin/offering/:projectId/submit', authenticateToken, requireAdmin, async (req: Request, res: Response) => {
  try {
    const { projectId } = req.params;
    const result = await tzeroService.submitOfferingForReview(projectId);

    res.json({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error('tZERO submit offering error:', error);
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

/**
 * POST /api/tzero/admin/issue-tokens
 * Issue tokens to an investor (Admin only)
 */
router.post('/admin/issue-tokens', authenticateToken, requireAdmin, async (req: Request, res: Response) => {
  try {
    const result = await tzeroService.issueTokensToInvestor(req.body);

    res.json({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error('tZERO issue tokens error:', error);
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

/**
 * POST /api/tzero/admin/freeze-tokens
 * Freeze tokens for a user (Admin only)
 */
router.post('/admin/freeze-tokens', authenticateToken, requireAdmin, async (req: Request, res: Response) => {
  try {
    const result = await tzeroService.freezeUserTokens(req.body);

    res.json({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error('tZERO freeze tokens error:', error);
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

/**
 * POST /api/tzero/admin/unfreeze-tokens
 * Unfreeze tokens for a user (Admin only)
 */
router.post('/admin/unfreeze-tokens', authenticateToken, requireAdmin, async (req: Request, res: Response) => {
  try {
    const result = await tzeroService.unfreezeUserTokens(req.body);

    res.json({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error('tZERO unfreeze tokens error:', error);
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

/**
 * POST /api/tzero/admin/dividend
 * Declare a dividend (Admin only)
 */
router.post('/admin/dividend', authenticateToken, requireAdmin, async (req: Request, res: Response) => {
  try {
    const dividend = await tzeroService.declareDividend({
      ...req.body,
      recordDate: new Date(req.body.recordDate),
      paymentDate: new Date(req.body.paymentDate),
    });

    res.json({
      success: true,
      data: dividend,
    });
  } catch (error) {
    console.error('tZERO declare dividend error:', error);
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

/**
 * POST /api/tzero/admin/dividend/:dividendId/distribute
 * Process dividend distribution (Admin only)
 */
router.post('/admin/dividend/:dividendId/distribute', authenticateToken, requireAdmin, async (req: Request, res: Response) => {
  try {
    const { dividendId } = req.params;
    const result = await tzeroService.processDividendDistribution(dividendId);

    res.json({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error('tZERO distribute dividend error:', error);
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

/**
 * POST /api/tzero/admin/compliance/check
 * Check transfer compliance (Admin only)
 */
router.post('/admin/compliance/check', authenticateToken, requireAdmin, async (req: Request, res: Response) => {
  try {
    const result = await tzeroService.checkTransferCompliance(req.body);

    res.json({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error('tZERO compliance check error:', error);
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

// ==================== Webhook Route ====================

/**
 * POST /api/tzero/webhook
 * Handle incoming tZERO webhooks
 */
router.post('/webhook', async (req: Request, res: Response): Promise<void> => {
  try {
    const signature = req.headers['x-tzero-signature'] as string;
    const timestamp = req.headers['x-tzero-timestamp'] as string;
    const rawBody = JSON.stringify(req.body);

    // Verify webhook signature
    if (!tzeroWebhookHandler.verifySignature(rawBody, signature, timestamp)) {
      res.status(401).json({
        success: false,
        error: 'Invalid webhook signature',
      });
      return;
    }

    // Process webhook asynchronously
    tzeroWebhookHandler.processWebhook(req.body).catch((error: Error) => {
      console.error('Webhook processing error:', error);
    });

    // Return 200 immediately to acknowledge receipt
    res.status(200).json({ received: true });
  } catch (error) {
    console.error('tZERO webhook error:', error);
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

// ==================== Notification Routes ====================

/**
 * GET /api/tzero/notifications
 * Get user's notifications
 */
router.get('/notifications', authenticateToken, async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      res.status(401).json({ success: false, error: 'Unauthorized' });
      return;
    }

    const unreadOnly = req.query.unreadOnly === 'true';
    const limit = parseInt(req.query.limit as string) || 20;
    const offset = parseInt(req.query.offset as string) || 0;

    const where: any = { userId };
    if (unreadOnly) where.isRead = false;

    const [notifications, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: limit,
        skip: offset,
      }),
      prisma.notification.count({
        where: { userId, isRead: false },
      }),
    ]);

    res.json({
      success: true,
      data: { notifications, unreadCount },
    });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

/**
 * PUT /api/tzero/notifications/:id/read
 * Mark a notification as read
 */
router.put('/notifications/:id/read', authenticateToken, async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    const { id } = req.params;

    if (!userId) {
      res.status(401).json({ success: false, error: 'Unauthorized' });
      return;
    }

    await prisma.notification.updateMany({
      where: { id, userId },
      data: { isRead: true, readAt: new Date() },
    });

    res.json({ success: true, data: null });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

/**
 * PUT /api/tzero/notifications/read-all
 * Mark all notifications as read
 */
router.put('/notifications/read-all', authenticateToken, async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;

    if (!userId) {
      res.status(401).json({ success: false, error: 'Unauthorized' });
      return;
    }

    await prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true, readAt: new Date() },
    });

    res.json({ success: true, data: null });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

export default router;
