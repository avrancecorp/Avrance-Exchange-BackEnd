/**
 * Blockchain API Routes
 *
 * Endpoints for blockchain operations:
 * - Token info and balances
 * - Minting and burning
 * - Transfers and compliance
 * - Freeze operations
 * - Dividend management
 */

import { Router, Request, Response } from 'express';
import { blockchainService, DividendType } from '../services/blockchain/index.js';
import { authenticate, requireAdmin } from '../middlewares/auth.middleware.js';

const router = Router();

// All blockchain routes require authentication
router.use(authenticate);

// ==================== Token Info ====================

router.get('/token/info', async (_req: Request, res: Response): Promise<void> => {
  try {
    if (!blockchainService.isConfigured()) {
      res.status(503).json({ success: false, error: 'Blockchain service not configured' });
      return;
    }
    const info = await blockchainService.getTokenInfo();
    res.json({ success: true, data: info });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

router.get('/token/balance/:address', async (req: Request, res: Response): Promise<void> => {
  try {
    const { address } = req.params;
    const balance = await blockchainService.getBalance(address);
    res.json({ success: true, data: balance });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

router.get('/network', async (_req: Request, res: Response): Promise<void> => {
  try {
    const info = await blockchainService.getNetworkInfo();
    res.json({ success: true, data: info });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

// ==================== Admin Token Operations ====================

router.post('/token/mint', requireAdmin, async (req: Request, res: Response): Promise<void> => {
  try {
    const { toAddress, amount } = req.body;
    if (!toAddress || !amount) {
      res.status(400).json({ success: false, error: 'Missing required fields: toAddress, amount' });
      return;
    }
    const result = await blockchainService.mintTokens(toAddress, parseFloat(amount), req.user?.userId);
    res.json({ success: true, data: result });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

router.post('/token/batch-mint', requireAdmin, async (req: Request, res: Response): Promise<void> => {
  try {
    const { recipients } = req.body;
    if (!recipients || !Array.isArray(recipients) || recipients.length === 0) {
      res.status(400).json({ success: false, error: 'Missing required field: recipients array' });
      return;
    }
    const result = await blockchainService.batchMintTokens(recipients);
    res.json({ success: true, data: result });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

router.post('/token/burn', requireAdmin, async (req: Request, res: Response): Promise<void> => {
  try {
    const { fromAddress, amount } = req.body;
    if (!fromAddress || !amount) {
      res.status(400).json({ success: false, error: 'Missing required fields: fromAddress, amount' });
      return;
    }
    const result = await blockchainService.burnTokens(fromAddress, parseFloat(amount), req.user?.userId);
    res.json({ success: true, data: result });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

router.post('/token/forced-transfer', requireAdmin, async (req: Request, res: Response): Promise<void> => {
  try {
    const { fromAddress, toAddress, amount, reason } = req.body;
    if (!fromAddress || !toAddress || !amount || !reason) {
      res.status(400).json({ success: false, error: 'Missing required fields: fromAddress, toAddress, amount, reason' });
      return;
    }
    const result = await blockchainService.forcedTransfer(fromAddress, toAddress, parseFloat(amount), reason);
    res.json({ success: true, data: result });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

// ==================== Freeze Operations ====================

router.post('/freeze/address', requireAdmin, async (req: Request, res: Response): Promise<void> => {
  try {
    const { address, freeze, reason } = req.body;
    if (!address || freeze === undefined || !reason) {
      res.status(400).json({ success: false, error: 'Missing required fields: address, freeze, reason' });
      return;
    }
    const result = await blockchainService.setAddressFrozen(address, freeze, reason);
    res.json({ success: true, data: result });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

router.post('/freeze/tokens', requireAdmin, async (req: Request, res: Response): Promise<void> => {
  try {
    const { address, amount, reason } = req.body;
    if (!address || !amount || !reason) {
      res.status(400).json({ success: false, error: 'Missing required fields: address, amount, reason' });
      return;
    }
    const result = await blockchainService.freezePartialTokens(address, parseFloat(amount), reason);
    res.json({ success: true, data: result });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

router.post('/unfreeze/tokens', requireAdmin, async (req: Request, res: Response): Promise<void> => {
  try {
    const { address, amount, reason } = req.body;
    if (!address || !amount || !reason) {
      res.status(400).json({ success: false, error: 'Missing required fields: address, amount, reason' });
      return;
    }
    const result = await blockchainService.unfreezePartialTokens(address, parseFloat(amount), reason);
    res.json({ success: true, data: result });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

router.get('/freeze/status/:address', async (req: Request, res: Response): Promise<void> => {
  try {
    const { address } = req.params;
    const isFrozen = await blockchainService.isAddressFrozen(address);
    res.json({ success: true, data: { address, isFrozen } });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

// ==================== Identity Registry ====================

router.post('/identity/register', requireAdmin, async (req: Request, res: Response): Promise<void> => {
  try {
    const { walletAddress, identityAddress, countryCode } = req.body;
    if (!walletAddress || !identityAddress || !countryCode) {
      res.status(400).json({ success: false, error: 'Missing required fields: walletAddress, identityAddress, countryCode' });
      return;
    }
    const result = await blockchainService.registerIdentity(walletAddress, identityAddress, countryCode);
    res.json({ success: true, data: result });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

router.get('/identity/verified/:address', async (req: Request, res: Response): Promise<void> => {
  try {
    const { address } = req.params;
    const isVerified = await blockchainService.isAddressVerified(address);
    res.json({ success: true, data: { address, isVerified } });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

router.get('/identity/count', async (_req: Request, res: Response): Promise<void> => {
  try {
    const count = await blockchainService.getInvestorCount();
    res.json({ success: true, data: { count } });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

// ==================== Compliance ====================

router.get('/compliance/can-transfer', async (req: Request, res: Response): Promise<void> => {
  try {
    const { from, to, amount } = req.query;
    if (!from || !to || !amount) {
      res.status(400).json({ success: false, error: 'Missing required query params: from, to, amount' });
      return;
    }
    const canTransfer = await blockchainService.canTransfer(from as string, to as string, parseFloat(amount as string));
    res.json({ success: true, data: { canTransfer } });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

router.get('/compliance/stats', async (_req: Request, res: Response): Promise<void> => {
  try {
    const stats = await blockchainService.getComplianceStats();
    res.json({ success: true, data: stats });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

router.post('/compliance/restrict-country', requireAdmin, async (req: Request, res: Response): Promise<void> => {
  try {
    const { countryCode } = req.body;
    if (!countryCode) {
      res.status(400).json({ success: false, error: 'Missing required field: countryCode' });
      return;
    }
    const result = await blockchainService.addRestrictedCountry(countryCode);
    res.json({ success: true, data: result });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

router.post('/compliance/investment-limits', requireAdmin, async (req: Request, res: Response): Promise<void> => {
  try {
    const { minInvestment, maxInvestment } = req.body;
    if (minInvestment === undefined || maxInvestment === undefined) {
      res.status(400).json({ success: false, error: 'Missing required fields: minInvestment, maxInvestment' });
      return;
    }
    const result = await blockchainService.setInvestmentLimits(parseFloat(minInvestment), parseFloat(maxInvestment));
    res.json({ success: true, data: result });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

// ==================== Dividends ====================

router.post('/dividend/snapshot', requireAdmin, async (_req: Request, res: Response): Promise<void> => {
  try {
    const result = await blockchainService.createDividendSnapshot();
    res.json({ success: true, data: result });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

router.post('/dividend/record-balances', requireAdmin, async (req: Request, res: Response): Promise<void> => {
  try {
    const { investors, snapshotId } = req.body;
    if (!investors || !snapshotId) {
      res.status(400).json({ success: false, error: 'Missing required fields: investors, snapshotId' });
      return;
    }
    const result = await blockchainService.recordBalancesForSnapshot(investors, parseInt(snapshotId));
    res.json({ success: true, data: result });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

router.post('/dividend/declare', requireAdmin, async (req: Request, res: Response): Promise<void> => {
  try {
    const { snapshotId, amount, paymentToken, dividendType, description } = req.body;
    if (!snapshotId || !amount || dividendType === undefined || !description) {
      res.status(400).json({ success: false, error: 'Missing required fields: snapshotId, amount, dividendType, description' });
      return;
    }

    let result;
    if (!paymentToken || paymentToken === 'ETH') {
      result = await blockchainService.declareDividendETH(parseInt(snapshotId), amount, dividendType as DividendType, description);
    } else {
      result = await blockchainService.declareDividendToken(amount, paymentToken, parseInt(snapshotId), dividendType as DividendType, description);
    }
    res.json({ success: true, data: result });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

router.get('/dividend/claimable/:address', async (req: Request, res: Response): Promise<void> => {
  try {
    const { address } = req.params;
    const claimable = await blockchainService.getClaimableDividends(address);
    res.json({ success: true, data: claimable });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

router.get('/dividend/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const dividend = await blockchainService.getDividendInfo(parseInt(id));
    res.json({ success: true, data: dividend });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

// ==================== Pause/Unpause ====================

router.post('/token/pause', requireAdmin, async (_req: Request, res: Response): Promise<void> => {
  try {
    const result = await blockchainService.pauseToken();
    res.json({ success: true, data: result });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

router.post('/token/unpause', requireAdmin, async (_req: Request, res: Response): Promise<void> => {
  try {
    const result = await blockchainService.unpauseToken();
    res.json({ success: true, data: result });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

// ==================== Recovery ====================

router.post('/recovery/wallet', requireAdmin, async (req: Request, res: Response): Promise<void> => {
  try {
    const { lostWallet, newWallet, identityAddress, reason } = req.body;
    if (!lostWallet || !newWallet || !identityAddress || !reason) {
      res.status(400).json({ success: false, error: 'Missing required fields: lostWallet, newWallet, identityAddress, reason' });
      return;
    }
    const result = await blockchainService.recoverWallet(lostWallet, newWallet, identityAddress, reason);
    res.json({ success: true, data: result });
  } catch (error) {
    res.status(500).json({ success: false, error: (error as Error).message });
  }
});

export default router;
