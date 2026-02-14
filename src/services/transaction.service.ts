import { PrismaClient, TransactionType, TransactionStatus, CurrencyType } from '@prisma/client';

const prisma = new PrismaClient();

interface TransactionFilters {
  type?: TransactionType;
  status?: TransactionStatus;
  currency?: CurrencyType;
  isFlagged?: boolean;
  userId?: string;
  projectId?: string;
  startDate?: Date;
  endDate?: Date;
  search?: string;
  page?: number;
  limit?: number;
}

export const transactionService = {
  // Get all transactions with filters
  async getAll(filters: TransactionFilters = {}) {
    const {
      type, status, currency, isFlagged, userId, projectId,
      startDate, endDate, search, page = 1, limit = 10
    } = filters;
    const skip = (page - 1) * limit;

    const where: any = {};

    if (type) where.type = type;
    if (status) where.status = status;
    if (currency) where.currency = currency;
    if (typeof isFlagged === 'boolean') where.isFlagged = isFlagged;
    if (userId) where.userId = userId;
    if (projectId) where.projectId = projectId;

    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt.gte = startDate;
      if (endDate) where.createdAt.lte = endDate;
    }

    if (search) {
      where.OR = [
        { txHash: { contains: search, mode: 'insensitive' } },
        { user: { email: { contains: search, mode: 'insensitive' } } },
        { description: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [transactions, total] = await Promise.all([
      prisma.transaction.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          user: {
            select: {
              id: true,
              email: true,
              firstName: true,
              lastName: true,
            },
          },
          project: {
            select: {
              id: true,
              name: true,
              assetType: true,
            },
          },
        },
      }),
      prisma.transaction.count({ where }),
    ]);

    return {
      transactions,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  },

  // Get transaction by ID
  async getById(id: string) {
    return prisma.transaction.findUnique({
      where: { id },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
          },
        },
        project: {
          select: {
            id: true,
            name: true,
            assetType: true,
            status: true,
          },
        },
      },
    });
  },

  // Get transactions by user ID
  async getByUserId(userId: string, page = 1, limit = 10) {
    const skip = (page - 1) * limit;
    const where = { userId };

    const [transactions, total] = await Promise.all([
      prisma.transaction.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          project: {
            select: {
              id: true,
              name: true,
            },
          },
        },
      }),
      prisma.transaction.count({ where }),
    ]);

    return {
      transactions,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  },

  // Flag transaction
  async flag(id: string, adminId: string, reason: string) {
    return prisma.transaction.update({
      where: { id },
      data: {
        isFlagged: true,
        flagReason: reason,
        flaggedBy: adminId,
        flaggedAt: new Date(),
      },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
          },
        },
      },
    });
  },

  // Unflag transaction
  async unflag(id: string) {
    return prisma.transaction.update({
      where: { id },
      data: {
        isFlagged: false,
        flagReason: null,
        flaggedBy: null,
        flaggedAt: null,
      },
    });
  },

  // Update transaction status
  async updateStatus(id: string, status: TransactionStatus) {
    const data: any = { status };
    if (status === 'COMPLETED') {
      data.completedAt = new Date();
    }
    return prisma.transaction.update({
      where: { id },
      data,
    });
  },

  // Get stats
  async getStats() {
    const [
      totalCount,
      pendingCount,
      completedCount,
      flaggedCount,
      totalVolume,
    ] = await Promise.all([
      prisma.transaction.count(),
      prisma.transaction.count({ where: { status: 'PENDING' } }),
      prisma.transaction.count({ where: { status: 'COMPLETED' } }),
      prisma.transaction.count({ where: { isFlagged: true } }),
      prisma.transaction.aggregate({
        _sum: { amount: true },
        where: { status: 'COMPLETED' },
      }),
    ]);

    return {
      total: totalCount,
      pending: pendingCount,
      completed: completedCount,
      flagged: flaggedCount,
      totalVolume: totalVolume._sum.amount || 0,
    };
  },

  // Create transaction
  async create(data: {
    userId: string;
    type: TransactionType;
    amount: number;
    currency?: CurrencyType;
    projectId?: string;
    txHash?: string;
    fromAddress?: string;
    toAddress?: string;
    fee?: number;
    description?: string;
    metadata?: any;
  }) {
    return prisma.transaction.create({
      data: {
        ...data,
        amount: data.amount,
        fee: data.fee,
        status: 'PENDING',
      } as any,
      include: {
        user: {
          select: {
            id: true,
            email: true,
          },
        },
      },
    });
  },
};
