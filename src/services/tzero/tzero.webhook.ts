/**
 * tZERO Webhook Handler
 *
 * Handles incoming webhooks from tZERO for:
 * - KYC/AML status updates
 * - Token events (mint, burn, transfer)
 * - Trading events (orders, trades)
 * - Dividend distributions
 * - Compliance alerts
 */

import * as crypto from 'crypto';
import { PrismaClient, OrderStatus, NotificationType, OrderSide } from '@prisma/client';
import TZERO_CONFIG from './tzero.config.js';

const prisma = new PrismaClient();

export interface TZeroWebhookPayload {
  id: string;
  event: string;
  timestamp: string;
  data: any;
}

export class TZeroWebhookHandler {
  private webhookSecret: string;

  constructor() {
    this.webhookSecret = process.env.TZERO_WEBHOOK_SECRET || '';
  }

  /**
   * Verify webhook signature
   */
  verifySignature(payload: string, signature: string, timestamp: string): boolean {
    const expectedSignature = crypto
      .createHmac('sha256', this.webhookSecret)
      .update(`${timestamp}.${payload}`)
      .digest('hex');

    return crypto.timingSafeEqual(
      Buffer.from(signature),
      Buffer.from(expectedSignature)
    );
  }

  /**
   * Process incoming webhook
   */
  async processWebhook(payload: TZeroWebhookPayload): Promise<void> {
    console.log(`[tZERO Webhook] Received event: ${payload.event}`);

    switch (payload.event) {
      // ==================== Investor Events ====================
      case TZERO_CONFIG.webhookEvents.INVESTOR_CREATED:
        await this.handleInvestorCreated(payload.data);
        break;

      case TZERO_CONFIG.webhookEvents.INVESTOR_VERIFIED:
        await this.handleInvestorVerified(payload.data);
        break;

      case TZERO_CONFIG.webhookEvents.INVESTOR_KYC_APPROVED:
        await this.handleKYCApproved(payload.data);
        break;

      case TZERO_CONFIG.webhookEvents.INVESTOR_KYC_REJECTED:
        await this.handleKYCRejected(payload.data);
        break;

      case TZERO_CONFIG.webhookEvents.INVESTOR_ACCREDITED:
        await this.handleInvestorAccredited(payload.data);
        break;

      // ==================== Token Events ====================
      case TZERO_CONFIG.webhookEvents.TOKEN_MINTED:
        await this.handleTokenMinted(payload.data);
        break;

      case TZERO_CONFIG.webhookEvents.TOKEN_BURNED:
        await this.handleTokenBurned(payload.data);
        break;

      case TZERO_CONFIG.webhookEvents.TOKEN_TRANSFERRED:
        await this.handleTokenTransferred(payload.data);
        break;

      case TZERO_CONFIG.webhookEvents.TOKEN_FROZEN:
        await this.handleTokenFrozen(payload.data);
        break;

      case TZERO_CONFIG.webhookEvents.TOKEN_UNFROZEN:
        await this.handleTokenUnfrozen(payload.data);
        break;

      // ==================== Trading Events ====================
      case TZERO_CONFIG.webhookEvents.ORDER_CREATED:
        await this.handleOrderCreated(payload.data);
        break;

      case TZERO_CONFIG.webhookEvents.ORDER_FILLED:
        await this.handleOrderFilled(payload.data);
        break;

      case TZERO_CONFIG.webhookEvents.ORDER_PARTIALLY_FILLED:
        await this.handleOrderPartiallyFilled(payload.data);
        break;

      case TZERO_CONFIG.webhookEvents.ORDER_CANCELLED:
        await this.handleOrderCancelled(payload.data);
        break;

      case TZERO_CONFIG.webhookEvents.TRADE_EXECUTED:
        await this.handleTradeExecuted(payload.data);
        break;

      // ==================== Corporate Actions ====================
      case TZERO_CONFIG.webhookEvents.DIVIDEND_DECLARED:
        await this.handleDividendDeclared(payload.data);
        break;

      case TZERO_CONFIG.webhookEvents.DIVIDEND_DISTRIBUTED:
        await this.handleDividendDistributed(payload.data);
        break;

      // ==================== Compliance Events ====================
      case TZERO_CONFIG.webhookEvents.TRANSFER_BLOCKED:
        await this.handleTransferBlocked(payload.data);
        break;

      case TZERO_CONFIG.webhookEvents.COMPLIANCE_ALERT:
        await this.handleComplianceAlert(payload.data);
        break;

      default:
        console.log(`[tZERO Webhook] Unknown event: ${payload.event}`);
    }

    // Log webhook for audit
    await this.logWebhook(payload);
  }

  // ==================== Investor Event Handlers ====================

  private async handleInvestorCreated(data: any): Promise<void> {
    console.log('[tZERO] Investor created:', data.investorId);
    // Usually handled by our onboarding flow
  }

  private async handleInvestorVerified(data: any): Promise<void> {
    console.log('[tZERO] Investor verified:', data.investorId);

    await prisma.user.updateMany({
      where: { tzeroInvestorId: data.investorId },
      data: {
        isVerified: true,
        verifiedAt: new Date(),
      },
    });
  }

  private async handleKYCApproved(data: any): Promise<void> {
    console.log('[tZERO] KYC approved:', data.investorId);

    const user = await prisma.user.findFirst({
      where: { tzeroInvestorId: data.investorId },
    });

    if (user) {
      await prisma.kYCSubmission.updateMany({
        where: { userId: user.id },
        data: {
          status: 'APPROVED',
          reviewedAt: new Date(),
        },
      });

      // Send notification to user
      await this.sendNotification(user.id, {
        type: NotificationType.KYC_APPROVED,
        title: 'KYC Verification Approved',
        message: 'Your identity has been verified. You can now invest in tokenized securities.',
      });
    }
  }

  private async handleKYCRejected(data: any): Promise<void> {
    console.log('[tZERO] KYC rejected:', data.investorId, data.reason);

    const user = await prisma.user.findFirst({
      where: { tzeroInvestorId: data.investorId },
    });

    if (user) {
      await prisma.kYCSubmission.updateMany({
        where: { userId: user.id },
        data: {
          status: 'REJECTED',
          reviewedAt: new Date(),
        },
      });

      // Send notification to user
      await this.sendNotification(user.id, {
        type: NotificationType.KYC_REJECTED,
        title: 'KYC Verification Rejected',
        message: `Your verification was not approved. Reason: ${data.reason}`,
      });
    }
  }

  private async handleInvestorAccredited(data: any): Promise<void> {
    console.log('[tZERO] Investor accredited:', data.investorId);

    const user = await prisma.user.findFirst({
      where: { tzeroInvestorId: data.investorId },
    });

    if (user) {
      await prisma.user.update({
        where: { id: user.id },
        data: {
          isVerified: true,
        },
      });

      // Send notification
      await this.sendNotification(user.id, {
        type: NotificationType.SYSTEM,
        title: 'Accredited Investor Status Verified',
        message: 'You are now verified as an accredited investor.',
      });
    }
  }

  // ==================== Token Event Handlers ====================

  private async handleTokenMinted(data: any): Promise<void> {
    console.log('[tZERO] Tokens minted:', data);

    const user = await prisma.user.findFirst({
      where: { tzeroInvestorId: data.recipientId },
    });

    const project = await prisma.project.findFirst({
      where: { tzeroOfferingId: data.tokenId },
    });

    if (user && project) {
      const symbol = (project.tokenSymbol || project.code || 'UNKNOWN') || project.code || 'UNKNOWN';

      // Update or create token holding record
      await prisma.tokenHolding.upsert({
        where: {
          userId_projectId: {
            userId: user.id,
            projectId: project.id,
          },
        },
        create: {
          userId: user.id,
          projectId: project.id,
          symbol,
          balance: data.amount,
          availableBalance: data.amount,
        },
        update: {
          balance: { increment: data.amount },
          availableBalance: { increment: data.amount },
        },
      });

      // Log transaction
      await prisma.tokenTransaction.create({
        data: {
          userId: user.id,
          projectId: project.id,
          type: 'MINT',
          symbol,
          quantity: data.amount,
          description: 'Tokens minted via tZERO',
        },
      });

      // Send notification
      await this.sendNotification(user.id, {
        type: NotificationType.TOKEN_RECEIVED,
        title: 'Tokens Received',
        message: `You received ${data.amount} ${(project.tokenSymbol || project.code || 'UNKNOWN')} tokens.`,
      });
    }
  }

  private async handleTokenBurned(data: any): Promise<void> {
    console.log('[tZERO] Tokens burned:', data);

    const user = await prisma.user.findFirst({
      where: { tzeroInvestorId: data.holderId },
    });

    const project = await prisma.project.findFirst({
      where: { tzeroOfferingId: data.tokenId },
    });

    if (user && project) {
      await prisma.tokenHolding.update({
        where: {
          userId_projectId: {
            userId: user.id,
            projectId: project.id,
          },
        },
        data: {
          balance: { decrement: data.amount },
          availableBalance: { decrement: data.amount },
        },
      });

      await prisma.tokenTransaction.create({
        data: {
          userId: user.id,
          projectId: project.id,
          type: 'BURN',
          symbol: (project.tokenSymbol || project.code || 'UNKNOWN'),
          quantity: data.amount,
          description: 'Tokens burned via tZERO',
        },
      });
    }
  }

  private async handleTokenTransferred(data: any): Promise<void> {
    console.log('[tZERO] Tokens transferred:', data);

    const [fromUser, toUser, project] = await Promise.all([
      prisma.user.findFirst({ where: { tzeroInvestorId: data.fromId } }),
      prisma.user.findFirst({ where: { tzeroInvestorId: data.toId } }),
      prisma.project.findFirst({ where: { tzeroOfferingId: data.tokenId } }),
    ]);

    if (fromUser && toUser && project) {
      // Update sender balance
      await prisma.tokenHolding.update({
        where: {
          userId_projectId: {
            userId: fromUser.id,
            projectId: project.id,
          },
        },
        data: {
          balance: { decrement: data.amount },
          availableBalance: { decrement: data.amount },
        },
      });

      // Update receiver balance
      await prisma.tokenHolding.upsert({
        where: {
          userId_projectId: {
            userId: toUser.id,
            projectId: project.id,
          },
        },
        create: {
          userId: toUser.id,
          projectId: project.id,
          symbol: (project.tokenSymbol || project.code || 'UNKNOWN'),
          balance: data.amount,
          availableBalance: data.amount,
        },
        update: {
          balance: { increment: data.amount },
          availableBalance: { increment: data.amount },
        },
      });

      // Log transactions for both parties
      await prisma.tokenTransaction.createMany({
        data: [
          {
            userId: fromUser.id,
            projectId: project.id,
            type: 'TRANSFER_OUT',
            symbol: (project.tokenSymbol || project.code || 'UNKNOWN'),
            quantity: data.amount,
            toAddress: toUser.id,
            description: `Transfer to ${toUser.email}`,
          },
          {
            userId: toUser.id,
            projectId: project.id,
            type: 'TRANSFER_IN',
            symbol: (project.tokenSymbol || project.code || 'UNKNOWN'),
            quantity: data.amount,
            fromAddress: fromUser.id,
            description: `Transfer from ${fromUser.email}`,
          },
        ],
      });

      // Send notifications
      await this.sendNotification(fromUser.id, {
        type: NotificationType.TOKEN_SENT,
        title: 'Tokens Sent',
        message: `You sent ${data.amount} ${(project.tokenSymbol || project.code || 'UNKNOWN')} tokens.`,
      });

      await this.sendNotification(toUser.id, {
        type: NotificationType.TOKEN_RECEIVED,
        title: 'Tokens Received',
        message: `You received ${data.amount} ${(project.tokenSymbol || project.code || 'UNKNOWN')} tokens.`,
      });
    }
  }

  private async handleTokenFrozen(data: any): Promise<void> {
    console.log('[tZERO] Tokens frozen:', data);

    const user = await prisma.user.findFirst({
      where: { tzeroInvestorId: data.holderId },
    });

    const project = await prisma.project.findFirst({
      where: { tzeroOfferingId: data.tokenId },
    });

    if (user && project) {
      await prisma.tokenHolding.update({
        where: {
          userId_projectId: {
            userId: user.id,
            projectId: project.id,
          },
        },
        data: {
          lockedBalance: { increment: data.amount || 0 },
          availableBalance: { decrement: data.amount || 0 },
        },
      });

      await this.sendNotification(user.id, {
        type: NotificationType.COMPLIANCE_ALERT,
        title: 'Tokens Frozen',
        message: `${data.amount || 'Some'} tokens have been frozen. Reason: ${data.reason}`,
      });
    }
  }

  private async handleTokenUnfrozen(data: any): Promise<void> {
    console.log('[tZERO] Tokens unfrozen:', data);

    const user = await prisma.user.findFirst({
      where: { tzeroInvestorId: data.holderId },
    });

    const project = await prisma.project.findFirst({
      where: { tzeroOfferingId: data.tokenId },
    });

    if (user && project) {
      await prisma.tokenHolding.update({
        where: {
          userId_projectId: {
            userId: user.id,
            projectId: project.id,
          },
        },
        data: {
          lockedBalance: { decrement: data.amount || 0 },
          availableBalance: { increment: data.amount || 0 },
        },
      });

      await this.sendNotification(user.id, {
        type: NotificationType.SYSTEM,
        title: 'Tokens Unfrozen',
        message: `${data.amount || 'Your'} tokens have been unfrozen.`,
      });
    }
  }

  // ==================== Trading Event Handlers ====================

  private async handleOrderCreated(data: any): Promise<void> {
    console.log('[tZERO] Order created:', data.orderId);
    // Usually handled by our order placement flow
  }

  private async handleOrderFilled(data: any): Promise<void> {
    console.log('[tZERO] Order filled:', data.orderId);

    await prisma.order.updateMany({
      where: { tzeroOrderId: data.orderId },
      data: {
        status: OrderStatus.FILLED,
        filledQuantity: data.filledQuantity,
        avgFillPrice: data.averagePrice,
        filledAt: new Date(),
      },
    });

    const order = await prisma.order.findFirst({
      where: { tzeroOrderId: data.orderId },
    });

    if (order) {
      await this.sendNotification(order.userId, {
        type: NotificationType.ORDER_FILLED,
        title: 'Order Filled',
        message: `Your ${order.side} order for ${order.quantity} ${order.symbol} has been filled at ${data.averagePrice}.`,
      });
    }
  }

  private async handleOrderPartiallyFilled(data: any): Promise<void> {
    console.log('[tZERO] Order partially filled:', data.orderId);

    await prisma.order.updateMany({
      where: { tzeroOrderId: data.orderId },
      data: {
        status: OrderStatus.PARTIALLY_FILLED,
        filledQuantity: data.filledQuantity,
      },
    });
  }

  private async handleOrderCancelled(data: any): Promise<void> {
    console.log('[tZERO] Order cancelled:', data.orderId);

    await prisma.order.updateMany({
      where: { tzeroOrderId: data.orderId },
      data: {
        status: OrderStatus.CANCELLED,
        cancelledAt: new Date(),
      },
    });
  }

  private async handleTradeExecuted(data: any): Promise<void> {
    console.log('[tZERO] Trade executed:', data.tradeId);

    // Find the order to get userId
    const order = await prisma.order.findFirst({
      where: { tzeroOrderId: data.orderId },
    });

    if (order) {
      await prisma.trade.create({
        data: {
          userId: order.userId,
          orderId: order.id,
          tzeroTradeId: data.tradeId,
          symbol: data.symbol,
          side: data.side === 'buy' ? OrderSide.BUY : OrderSide.SELL,
          quantity: data.quantity,
          price: data.price,
          totalValue: data.quantity * data.price,
          fee: data.fee || 0,
          executedAt: new Date(data.executedAt),
          settlementDate: data.settlementDate ? new Date(data.settlementDate) : undefined,
        },
      });

      await this.sendNotification(order.userId, {
        type: NotificationType.TRADE_EXECUTED,
        title: 'Trade Executed',
        message: `Your ${data.side} trade for ${data.quantity} ${data.symbol} at $${data.price} was executed.`,
      });
    }
  }

  // ==================== Corporate Action Handlers ====================

  private async handleDividendDeclared(data: any): Promise<void> {
    console.log('[tZERO] Dividend declared:', data.dividendId);
    // Usually handled by our dividend declaration flow
  }

  private async handleDividendDistributed(data: any): Promise<void> {
    console.log('[tZERO] Dividend distributed:', data.dividendId);

    await prisma.dividend.updateMany({
      where: { tzeroDividendId: data.dividendId },
      data: {
        status: 'PAID',
      },
    });

    // Create dividend payment records for each recipient
    for (const payment of data.payments || []) {
      const user = await prisma.user.findFirst({
        where: { tzeroInvestorId: payment.investorId },
      });

      if (user) {
        const dividend = await prisma.dividend.findFirst({
          where: { tzeroDividendId: data.dividendId },
        });

        if (dividend) {
          await prisma.dividendPayment.create({
            data: {
              dividendId: dividend.id,
              userId: user.id,
              tokenBalance: payment.tokenBalance || 0,
              amount: payment.amount,
              paymentToken: data.paymentToken || 'USDC',
              status: 'PAID',
              paidAt: new Date(),
            },
          });

          await this.sendNotification(user.id, {
            type: NotificationType.DIVIDEND_PAID,
            title: 'Dividend Payment Received',
            message: `You received a dividend payment of $${payment.amount}.`,
          });
        }
      }
    }
  }

  // ==================== Compliance Event Handlers ====================

  private async handleTransferBlocked(data: any): Promise<void> {
    console.log('[tZERO] Transfer blocked:', data);

    // Log compliance event
    await prisma.complianceEvent.create({
      data: {
        type: 'TRANSFER_BLOCKED',
        entityType: 'TRANSFER',
        entityId: data.tokenId,
        eventType: 'TRANSFER_RESTRICTION',
        status: 'FAILED',
        details: {
          fromId: data.fromId,
          toId: data.toId,
          amount: data.amount,
          reason: data.reason,
        },
        source: 'TZERO',
      },
    });
  }

  private async handleComplianceAlert(data: any): Promise<void> {
    console.log('[tZERO] Compliance alert:', data);

    // Log compliance alert
    await prisma.complianceEvent.create({
      data: {
        type: 'AML_CHECK',
        entityType: 'USER',
        entityId: data.investorId || 'unknown',
        eventType: 'COMPLIANCE_ALERT',
        status: 'FLAGGED',
        details: {
          severity: data.severity,
          description: data.description,
        },
        source: 'TZERO',
      },
    });

    // Notify compliance team
    // This would typically send an email/slack notification to compliance officers
  }

  // ==================== Utility Methods ====================

  private async sendNotification(userId: string, notification: {
    type: NotificationType;
    title: string;
    message: string;
  }): Promise<void> {
    await prisma.notification.create({
      data: {
        userId,
        type: notification.type,
        title: notification.title,
        message: notification.message,
        isRead: false,
      },
    });

    // TODO: Send push notification / email if enabled
  }

  private async logWebhook(payload: TZeroWebhookPayload): Promise<void> {
    await prisma.webhookLog.create({
      data: {
        source: 'tzero',
        eventId: payload.id,
        eventType: payload.event,
        payload: JSON.stringify(payload.data),
        receivedAt: new Date(payload.timestamp),
      },
    });
  }
}

export const tzeroWebhookHandler = new TZeroWebhookHandler();
export default TZeroWebhookHandler;
