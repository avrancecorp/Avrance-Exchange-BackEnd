import { PrismaClient, AuditAction, AuditEntityType } from '@prisma/client';

const prisma = new PrismaClient();

interface AuditFilters {
  action?: AuditAction;
  entityType?: AuditEntityType;
  entityId?: string;
  adminId?: string;
  startDate?: Date;
  endDate?: Date;
  page?: number;
  limit?: number;
}

export const auditService = {
  // Get all audit logs with filters
  async getAll(filters: AuditFilters = {}) {
    const {
      action, entityType, entityId, adminId,
      startDate, endDate, page = 1, limit = 20
    } = filters;
    const skip = (page - 1) * limit;

    const where: any = {};

    if (action) where.action = action;
    if (entityType) where.entityType = entityType;
    if (entityId) where.entityId = entityId;
    if (adminId) where.adminId = adminId;

    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt.gte = startDate;
      if (endDate) where.createdAt.lte = endDate;
    }

    const [logs, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.auditLog.count({ where }),
    ]);

    return {
      logs,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  },

  // Get audit logs by entity
  async getByEntity(entityType: AuditEntityType, entityId: string, limit = 50) {
    return prisma.auditLog.findMany({
      where: { entityType, entityId },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
  },

  // Get recent audit logs
  async getRecent(limit = 10) {
    return prisma.auditLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
  },

  // Create audit log
  async create(data: {
    adminId?: string;
    adminEmail?: string;
    action: AuditAction;
    entityType: AuditEntityType;
    entityId?: string;
    description: string;
    oldValue?: any;
    newValue?: any;
    metadata?: any;
    ipAddress?: string;
    userAgent?: string;
  }) {
    return prisma.auditLog.create({
      data: {
        ...data,
        oldValue: data.oldValue ? JSON.parse(JSON.stringify(data.oldValue)) : null,
        newValue: data.newValue ? JSON.parse(JSON.stringify(data.newValue)) : null,
        metadata: data.metadata ? JSON.parse(JSON.stringify(data.metadata)) : null,
      },
    });
  },

  // Log admin login
  async logLogin(adminId: string, adminEmail: string, ipAddress?: string, userAgent?: string) {
    return this.create({
      adminId,
      adminEmail,
      action: 'LOGIN',
      entityType: 'SYSTEM',
      description: `Admin ${adminEmail} logged in`,
      ipAddress,
      userAgent,
    });
  },

  // Log user action
  async logUserAction(
    adminId: string,
    adminEmail: string,
    action: AuditAction,
    userId: string,
    description: string,
    oldValue?: any,
    newValue?: any
  ) {
    return this.create({
      adminId,
      adminEmail,
      action,
      entityType: 'USER',
      entityId: userId,
      description,
      oldValue,
      newValue,
    });
  },

  // Log KYC action
  async logKYCAction(
    adminId: string,
    adminEmail: string,
    action: AuditAction,
    kycId: string,
    description: string,
    metadata?: any
  ) {
    return this.create({
      adminId,
      adminEmail,
      action,
      entityType: 'KYC',
      entityId: kycId,
      description,
      metadata,
    });
  },

  // Log transaction action
  async logTransactionAction(
    adminId: string,
    adminEmail: string,
    action: AuditAction,
    transactionId: string,
    description: string,
    metadata?: any
  ) {
    return this.create({
      adminId,
      adminEmail,
      action,
      entityType: 'TRANSACTION',
      entityId: transactionId,
      description,
      metadata,
    });
  },

  // Log project action
  async logProjectAction(
    adminId: string,
    adminEmail: string,
    action: AuditAction,
    projectId: string,
    description: string,
    oldValue?: any,
    newValue?: any
  ) {
    return this.create({
      adminId,
      adminEmail,
      action,
      entityType: 'PROJECT',
      entityId: projectId,
      description,
      oldValue,
      newValue,
    });
  },

  // Get stats
  async getStats() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const [totalLogs, todayLogs, loginCount, actionsByType] = await Promise.all([
      prisma.auditLog.count(),
      prisma.auditLog.count({
        where: { createdAt: { gte: today } },
      }),
      prisma.auditLog.count({
        where: { action: 'LOGIN' },
      }),
      prisma.auditLog.groupBy({
        by: ['action'],
        _count: { action: true },
      }),
    ]);

    return {
      total: totalLogs,
      today: todayLogs,
      logins: loginCount,
      byAction: actionsByType.reduce((acc, item) => {
        acc[item.action] = item._count.action;
        return acc;
      }, {} as Record<string, number>),
    };
  },
};
