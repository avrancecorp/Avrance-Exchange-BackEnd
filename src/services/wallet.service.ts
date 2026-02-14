/**
 * Wallet Service
 *
 * Handles all wallet operations:
 * - Balance management
 * - Deposits & Withdrawals
 * - Transaction history
 */

import { PrismaClient, WalletTransactionType, WalletTransactionStatus, Prisma } from '@prisma/client';

const prisma = new PrismaClient();

export interface WalletBalance {
  available: number;
  pending: number;
  locked: number;
  total: number;
  pendingWithdrawals: number;
}

export interface WithdrawLimits {
  dailyLimit: number;
  monthlyLimit: number;
  dailyRemaining: number;
  monthlyRemaining: number;
}

export interface WalletTransactionData {
  id: string;
  type: string;
  status: string;
  amount: number;
  fee: number;
  netAmount: number;
  balanceAfter: number;
  referenceCode: string | null;
  description: string | null;
  bankName: string | null;
  accountLast4: string | null;
  createdAt: Date;
  completedAt: Date | null;
}

class WalletService {
  /**
   * Get or create wallet for user
   */
  async getOrCreateWallet(userId: string) {
    let wallet = await prisma.wallet.findUnique({
      where: { userId },
    });

    if (!wallet) {
      wallet = await prisma.wallet.create({
        data: {
          userId,
          availableBalance: 0,
          pendingDeposits: 0,
          pendingWithdrawals: 0,
          lockedBalance: 0,
        },
      });
    }

    return wallet;
  }

  /**
   * Get wallet balance
   */
  async getBalance(userId: string): Promise<WalletBalance> {
    const wallet = await this.getOrCreateWallet(userId);

    const available = Number(wallet.availableBalance);
    const pending = Number(wallet.pendingDeposits);
    const locked = Number(wallet.lockedBalance);
    const pendingWithdrawals = Number(wallet.pendingWithdrawals);

    return {
      available,
      pending,
      locked,
      total: available + pending + locked,
      pendingWithdrawals,
    };
  }

  /**
   * Get withdrawal limits
   */
  async getWithdrawLimits(userId: string): Promise<WithdrawLimits> {
    const wallet = await this.getOrCreateWallet(userId);

    // Reset daily limits if needed
    const now = new Date();
    const lastReset = new Date(wallet.lastWithdrawReset);
    if (now.toDateString() !== lastReset.toDateString()) {
      await prisma.wallet.update({
        where: { id: wallet.id },
        data: {
          dailyWithdrawn: 0,
          lastWithdrawReset: now,
        },
      });
      wallet.dailyWithdrawn = new Prisma.Decimal(0);
    }

    // Reset monthly limits if needed
    const lastMonthlyReset = new Date(wallet.lastMonthlyReset);
    if (now.getMonth() !== lastMonthlyReset.getMonth() || now.getFullYear() !== lastMonthlyReset.getFullYear()) {
      await prisma.wallet.update({
        where: { id: wallet.id },
        data: {
          monthlyWithdrawn: 0,
          lastMonthlyReset: now,
        },
      });
      wallet.monthlyWithdrawn = new Prisma.Decimal(0);
    }

    const dailyLimit = Number(wallet.dailyWithdrawLimit);
    const monthlyLimit = Number(wallet.monthlyWithdrawLimit);
    const dailyWithdrawn = Number(wallet.dailyWithdrawn);
    const monthlyWithdrawn = Number(wallet.monthlyWithdrawn);

    return {
      dailyLimit,
      monthlyLimit,
      dailyRemaining: Math.max(0, dailyLimit - dailyWithdrawn),
      monthlyRemaining: Math.max(0, monthlyLimit - monthlyWithdrawn),
    };
  }

  /**
   * Generate reference code
   */
  private generateReferenceCode(): string {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let code = 'AVR-';
    for (let i = 0; i < 8; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
  }

  /**
   * Initiate a deposit
   */
  async initiateDeposit(
    userId: string,
    amount: number,
    type: 'ACH' | 'WIRE',
    metadata?: {
      bankName?: string;
      accountLast4?: string;
      routingNumber?: string;
    }
  ) {
    const wallet = await this.getOrCreateWallet(userId);
    const referenceCode = this.generateReferenceCode();

    const txType = type === 'ACH' ? WalletTransactionType.DEPOSIT_ACH : WalletTransactionType.DEPOSIT_WIRE;

    // Create transaction record
    const transaction = await prisma.walletTransaction.create({
      data: {
        walletId: wallet.id,
        userId: userId,
        type: txType,
        status: WalletTransactionStatus.PENDING,
        amount: amount,
        fee: 0,
        netAmount: amount,
        balanceAfter: Number(wallet.availableBalance), // Will be updated when completed
        referenceCode,
        bankName: metadata?.bankName,
        accountLast4: metadata?.accountLast4,
        routingNumber: metadata?.routingNumber,
        description: `${type} Deposit`,
      },
    });

    // Update pending deposits
    await prisma.wallet.update({
      where: { id: wallet.id },
      data: {
        pendingDeposits: {
          increment: amount,
        },
      },
    });

    return {
      transactionId: transaction.id,
      referenceCode,
      amount,
      status: 'PENDING',
      estimatedCompletion: type === 'ACH' ? '3-5 business days' : '1-3 business days',
    };
  }

  /**
   * Complete a deposit (called by webhook or admin)
   */
  async completeDeposit(transactionId: string) {
    const transaction = await prisma.walletTransaction.findUnique({
      where: { id: transactionId },
      include: { wallet: true },
    });

    if (!transaction) {
      throw new Error('Transaction not found');
    }

    if (transaction.status !== WalletTransactionStatus.PENDING) {
      throw new Error('Transaction is not pending');
    }

    const amount = Number(transaction.amount);
    const newBalance = Number(transaction.wallet.availableBalance) + amount;

    // Update wallet and transaction atomically
    await prisma.$transaction([
      prisma.wallet.update({
        where: { id: transaction.walletId },
        data: {
          availableBalance: { increment: amount },
          pendingDeposits: { decrement: amount },
        },
      }),
      prisma.walletTransaction.update({
        where: { id: transactionId },
        data: {
          status: WalletTransactionStatus.COMPLETED,
          balanceAfter: newBalance,
          completedAt: new Date(),
        },
      }),
    ]);

    return { success: true, newBalance };
  }

  /**
   * Initiate a withdrawal
   */
  async initiateWithdrawal(
    userId: string,
    amount: number,
    metadata?: {
      bankName?: string;
      accountLast4?: string;
      routingNumber?: string;
    }
  ) {
    const wallet = await this.getOrCreateWallet(userId);
    const limits = await this.getWithdrawLimits(userId);

    // Validate amount
    if (amount <= 0) {
      throw new Error('Invalid withdrawal amount');
    }

    if (amount > Number(wallet.availableBalance)) {
      throw new Error('Insufficient balance');
    }

    if (amount > limits.dailyRemaining) {
      throw new Error(`Exceeds daily withdrawal limit. Remaining: $${limits.dailyRemaining.toLocaleString()}`);
    }

    if (amount > limits.monthlyRemaining) {
      throw new Error(`Exceeds monthly withdrawal limit. Remaining: $${limits.monthlyRemaining.toLocaleString()}`);
    }

    const referenceCode = this.generateReferenceCode();
    const newBalance = Number(wallet.availableBalance) - amount;

    // Create transaction and update wallet atomically
    const [transaction] = await prisma.$transaction([
      prisma.walletTransaction.create({
        data: {
          walletId: wallet.id,
          userId: userId,
          type: WalletTransactionType.WITHDRAWAL_ACH,
          status: WalletTransactionStatus.PENDING,
          amount: amount,
          fee: 0,
          netAmount: amount,
          balanceAfter: newBalance,
          referenceCode,
          bankName: metadata?.bankName,
          accountLast4: metadata?.accountLast4,
          routingNumber: metadata?.routingNumber,
          description: 'ACH Withdrawal',
        },
      }),
      prisma.wallet.update({
        where: { id: wallet.id },
        data: {
          availableBalance: { decrement: amount },
          pendingWithdrawals: { increment: amount },
          dailyWithdrawn: { increment: amount },
          monthlyWithdrawn: { increment: amount },
        },
      }),
    ]);

    return {
      transactionId: transaction.id,
      referenceCode,
      amount,
      status: 'PENDING',
      estimatedCompletion: '1-3 business days',
    };
  }

  /**
   * Complete a withdrawal (called by webhook or admin)
   */
  async completeWithdrawal(transactionId: string) {
    const transaction = await prisma.walletTransaction.findUnique({
      where: { id: transactionId },
      include: { wallet: true },
    });

    if (!transaction) {
      throw new Error('Transaction not found');
    }

    if (transaction.status !== WalletTransactionStatus.PENDING) {
      throw new Error('Transaction is not pending');
    }

    const amount = Number(transaction.amount);

    await prisma.$transaction([
      prisma.wallet.update({
        where: { id: transaction.walletId },
        data: {
          pendingWithdrawals: { decrement: amount },
        },
      }),
      prisma.walletTransaction.update({
        where: { id: transactionId },
        data: {
          status: WalletTransactionStatus.COMPLETED,
          completedAt: new Date(),
        },
      }),
    ]);

    return { success: true };
  }

  /**
   * Cancel a withdrawal
   */
  async cancelWithdrawal(transactionId: string, userId: string) {
    const transaction = await prisma.walletTransaction.findUnique({
      where: { id: transactionId },
      include: { wallet: true },
    });

    if (!transaction) {
      throw new Error('Transaction not found');
    }

    if (transaction.wallet.userId !== userId) {
      throw new Error('Unauthorized');
    }

    if (transaction.status !== WalletTransactionStatus.PENDING) {
      throw new Error('Cannot cancel non-pending transaction');
    }

    if (!transaction.type.startsWith('WITHDRAWAL')) {
      throw new Error('Can only cancel withdrawals');
    }

    const amount = Number(transaction.amount);

    await prisma.$transaction([
      prisma.wallet.update({
        where: { id: transaction.walletId },
        data: {
          availableBalance: { increment: amount },
          pendingWithdrawals: { decrement: amount },
          dailyWithdrawn: { decrement: amount },
          monthlyWithdrawn: { decrement: amount },
        },
      }),
      prisma.walletTransaction.update({
        where: { id: transactionId },
        data: {
          status: WalletTransactionStatus.CANCELLED,
        },
      }),
    ]);

    return { success: true };
  }

  /**
   * Get transaction history
   */
  async getTransactionHistory(
    userId: string,
    options?: {
      type?: WalletTransactionType;
      status?: WalletTransactionStatus;
      limit?: number;
      offset?: number;
    }
  ): Promise<{ transactions: WalletTransactionData[]; total: number }> {
    const wallet = await this.getOrCreateWallet(userId);

    const where: Prisma.WalletTransactionWhereInput = {
      walletId: wallet.id,
      ...(options?.type && { type: options.type }),
      ...(options?.status && { status: options.status }),
    };

    const [transactions, total] = await Promise.all([
      prisma.walletTransaction.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: options?.limit || 50,
        skip: options?.offset || 0,
      }),
      prisma.walletTransaction.count({ where }),
    ]);

    return {
      transactions: transactions.map((tx) => ({
        id: tx.id,
        type: tx.type,
        status: tx.status,
        amount: Number(tx.amount),
        fee: Number(tx.fee),
        netAmount: Number(tx.netAmount),
        balanceAfter: Number(tx.balanceAfter),
        referenceCode: tx.referenceCode,
        description: tx.description,
        bankName: tx.bankName,
        accountLast4: tx.accountLast4,
        createdAt: tx.createdAt,
        completedAt: tx.completedAt,
      })),
      total,
    };
  }

  /**
   * Lock balance for order (called when placing buy order)
   */
  async lockBalanceForOrder(userId: string, amount: number): Promise<boolean> {
    const wallet = await this.getOrCreateWallet(userId);

    if (Number(wallet.availableBalance) < amount) {
      return false;
    }

    await prisma.wallet.update({
      where: { id: wallet.id },
      data: {
        availableBalance: { decrement: amount },
        lockedBalance: { increment: amount },
      },
    });

    return true;
  }

  /**
   * Unlock balance (called when order is cancelled)
   */
  async unlockBalance(userId: string, amount: number): Promise<void> {
    const wallet = await this.getOrCreateWallet(userId);

    await prisma.wallet.update({
      where: { id: wallet.id },
      data: {
        availableBalance: { increment: amount },
        lockedBalance: { decrement: amount },
      },
    });
  }

  /**
   * Execute trade debit (called when buy order fills)
   */
  async executeTradeDebit(userId: string, amount: number, orderId: string): Promise<void> {
    const wallet = await this.getOrCreateWallet(userId);
    const newBalance = Number(wallet.availableBalance);

    await prisma.$transaction([
      prisma.wallet.update({
        where: { id: wallet.id },
        data: {
          lockedBalance: { decrement: amount },
        },
      }),
      prisma.walletTransaction.create({
        data: {
          walletId: wallet.id,
          userId: userId,
          type: WalletTransactionType.TRADE_BUY,
          status: WalletTransactionStatus.COMPLETED,
          amount: amount,
          fee: 0,
          netAmount: amount,
          balanceAfter: newBalance,
          externalId: orderId,
          description: 'Token Purchase',
          completedAt: new Date(),
        },
      }),
    ]);
  }

  /**
   * Execute trade credit (called when sell order fills)
   */
  async executeTradeCredit(userId: string, amount: number, orderId: string): Promise<void> {
    const wallet = await this.getOrCreateWallet(userId);
    const newBalance = Number(wallet.availableBalance) + amount;

    await prisma.$transaction([
      prisma.wallet.update({
        where: { id: wallet.id },
        data: {
          availableBalance: { increment: amount },
        },
      }),
      prisma.walletTransaction.create({
        data: {
          walletId: wallet.id,
          userId: userId,
          type: WalletTransactionType.TRADE_SELL,
          status: WalletTransactionStatus.COMPLETED,
          amount: amount,
          fee: 0,
          netAmount: amount,
          balanceAfter: newBalance,
          externalId: orderId,
          description: 'Token Sale',
          completedAt: new Date(),
        },
      }),
    ]);
  }

  /**
   * Credit dividend payout
   */
  async creditDividend(userId: string, amount: number, dividendId: string, projectSymbol: string): Promise<void> {
    const wallet = await this.getOrCreateWallet(userId);
    const newBalance = Number(wallet.availableBalance) + amount;

    await prisma.$transaction([
      prisma.wallet.update({
        where: { id: wallet.id },
        data: {
          availableBalance: { increment: amount },
        },
      }),
      prisma.walletTransaction.create({
        data: {
          walletId: wallet.id,
          userId: userId,
          type: WalletTransactionType.DIVIDEND_PAYOUT,
          status: WalletTransactionStatus.COMPLETED,
          amount: amount,
          fee: 0,
          netAmount: amount,
          balanceAfter: newBalance,
          externalId: dividendId,
          description: `Dividend from ${projectSymbol}`,
          completedAt: new Date(),
        },
      }),
    ]);
  }
}

export const walletService = new WalletService();
export default WalletService;
