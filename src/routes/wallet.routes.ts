/**
 * Wallet API Routes
 *
 * Endpoints for wallet management:
 * - Balance retrieval
 * - Deposits & Withdrawals
 * - Transaction history
 */

import { Router, Request, Response } from 'express';
import { walletService } from '../services/wallet.service.js';
import { authenticate } from '../middlewares/index.js';

const router = Router();

/**
 * GET /api/wallet/balance
 * Get wallet balance for current user
 */
router.get('/balance', authenticate, async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.userId;
    const balance = await walletService.getBalance(userId);

    res.json({
      success: true,
      data: balance,
    });
  } catch (error) {
    console.error('Get wallet balance error:', error);
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

/**
 * GET /api/wallet/limits
 * Get withdrawal limits for current user
 */
router.get('/limits', authenticate, async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.userId;
    const limits = await walletService.getWithdrawLimits(userId);

    res.json({
      success: true,
      data: limits,
    });
  } catch (error) {
    console.error('Get wallet limits error:', error);
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

/**
 * POST /api/wallet/deposit
 * Initiate a deposit
 */
router.post('/deposit', authenticate, async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = (req as any).user.userId;
    const { amount, type, bankName, accountLast4, routingNumber } = req.body;

    if (!amount || amount <= 0) {
      res.status(400).json({
        success: false,
        error: 'Invalid deposit amount',
      });
      return;
    }

    if (!type || !['ACH', 'WIRE'].includes(type)) {
      res.status(400).json({
        success: false,
        error: 'Invalid deposit type. Must be ACH or WIRE',
      });
      return;
    }

    const result = await walletService.initiateDeposit(userId, amount, type, {
      bankName,
      accountLast4,
      routingNumber,
    });

    res.json({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error('Initiate deposit error:', error);
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

/**
 * POST /api/wallet/withdraw
 * Initiate a withdrawal
 */
router.post('/withdraw', authenticate, async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = (req as any).user.userId;
    const { amount, bankName, accountLast4, routingNumber } = req.body;

    if (!amount || amount <= 0) {
      res.status(400).json({
        success: false,
        error: 'Invalid withdrawal amount',
      });
      return;
    }

    const result = await walletService.initiateWithdrawal(userId, amount, {
      bankName,
      accountLast4,
      routingNumber,
    });

    res.json({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error('Initiate withdrawal error:', error);
    res.status(400).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

/**
 * POST /api/wallet/withdraw/:transactionId/cancel
 * Cancel a pending withdrawal
 */
router.post('/withdraw/:transactionId/cancel', authenticate, async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.userId;
    const { transactionId } = req.params;

    const result = await walletService.cancelWithdrawal(transactionId, userId);

    res.json({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error('Cancel withdrawal error:', error);
    res.status(400).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

/**
 * GET /api/wallet/transactions
 * Get wallet transaction history
 */
router.get('/transactions', authenticate, async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.userId;
    const { type, status, limit, offset } = req.query;

    const result = await walletService.getTransactionHistory(userId, {
      type: type as any,
      status: status as any,
      limit: limit ? parseInt(limit as string) : undefined,
      offset: offset ? parseInt(offset as string) : undefined,
    });

    res.json({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error('Get wallet transactions error:', error);
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

/**
 * GET /api/wallet/summary
 * Get complete wallet summary (balance + limits + recent transactions)
 */
router.get('/summary', authenticate, async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.userId;

    const [balance, limits, transactions] = await Promise.all([
      walletService.getBalance(userId),
      walletService.getWithdrawLimits(userId),
      walletService.getTransactionHistory(userId, { limit: 5 }),
    ]);

    res.json({
      success: true,
      data: {
        balance,
        limits,
        recentTransactions: transactions.transactions,
      },
    });
  } catch (error) {
    console.error('Get wallet summary error:', error);
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

export default router;
